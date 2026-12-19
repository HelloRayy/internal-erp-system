package sessions

import (
	"context"
	"database/sql"
	"io/fs"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const (
	defaultIdleTimeout = 10 * time.Minute
	pollInterval       = 5 * time.Second
	repoScanInterval   = 20 * time.Second
)

type fileSig struct {
	modUnixNano int64
	size        int64
}

type activeTracker struct {
	sessionID    int64
	repoPath     string
	cancel       context.CancelFunc
	lastFiles    map[string]fileSig
	lastCommit   string
	lastRepoScan time.Time

	mu            sync.Mutex
	minuteBucket  time.Time
	pendingKeys   int
	pendingClicks int
	pendingFiles  int
	pendingCommit int
	lastSummary   string
}

type TrackerManager struct {
	db          *sql.DB
	idleTimeout time.Duration
	evdev       *evdevCounter

	mu      sync.Mutex
	current *activeTracker
}

func NewTrackerManager(db *sql.DB, idleTimeout time.Duration) *TrackerManager {
	if idleTimeout <= 0 {
		idleTimeout = defaultIdleTimeout
	}
	return &TrackerManager{
		db:          db,
		idleTimeout: idleTimeout,
		evdev:       startEvdevCounter(),
	}
}

func (m *TrackerManager) PendingCounts(sessionID int64) (keys, clicks, files, commits int) {
	m.mu.Lock()
	t := m.current
	m.mu.Unlock()
	if t == nil || t.sessionID != sessionID {
		return 0, 0, 0, 0
	}
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.pendingKeys, t.pendingClicks, t.pendingFiles, t.pendingCommit
}

func (m *TrackerManager) Close() {
	m.Stop()
	m.evdev.stop()
}

func (m *TrackerManager) IdleTimeout() time.Duration {
	return m.idleTimeout
}

func (m *TrackerManager) Start(sessionID int64, repoPath string) {
	m.Stop()

	ctx, cancel := context.WithCancel(context.Background())
	t := &activeTracker{
		sessionID:    sessionID,
		repoPath:     strings.TrimSpace(repoPath),
		cancel:       cancel,
		minuteBucket: time.Now().UTC().Truncate(time.Minute),
	}

	if t.repoPath != "" {
		if info, err := os.Stat(t.repoPath); err == nil && info.IsDir() {
			t.lastFiles = snapshotRepoFiles(t.repoPath)
			t.lastCommit = readGitHead(t.repoPath)
			t.lastRepoScan = time.Now().UTC()
		}
	}

	// Clear stale input counts captured while idle/clocked-out.
	_, _ = m.evdev.drain()

	m.mu.Lock()
	m.current = t
	m.mu.Unlock()

	go m.loop(ctx, t)
}

func (m *TrackerManager) Stop() {
	m.mu.Lock()
	t := m.current
	m.current = nil
	m.mu.Unlock()

	if t != nil {
		t.cancel()
		m.flushBucket(t)
	}
}

func (m *TrackerManager) RecordHeartbeat(sessionID int64, keystrokes, mouseClicks, fileChanges, gitCommits int, summary string) error {
	now := time.Now().UTC()
	if _, err := m.db.Exec(
		`UPDATE work_sessions SET last_activity_at = ? WHERE id = ? AND ended_at IS NULL`,
		now, sessionID,
	); err != nil {
		return err
	}

	m.mu.Lock()
	t := m.current
	m.mu.Unlock()

	if t != nil && t.sessionID == sessionID {
		t.mu.Lock()
		bucket := now.Truncate(time.Minute)
		if !t.minuteBucket.Equal(bucket) {
			toFlush := drainLocked(t)
			t.minuteBucket = bucket
			t.mu.Unlock()
			m.persistLog(sessionID, toFlush.bucket, toFlush.keys, toFlush.clicks, toFlush.files, toFlush.commits, toFlush.summary)
			t.mu.Lock()
		}
		t.pendingKeys += keystrokes
		t.pendingClicks += mouseClicks
		t.pendingFiles += fileChanges
		t.pendingCommit += gitCommits
		if strings.TrimSpace(summary) != "" {
			t.lastSummary = strings.TrimSpace(summary)
		}
		t.mu.Unlock()
		return nil
	}

	m.persistLog(sessionID, now.Truncate(time.Minute), keystrokes, mouseClicks, fileChanges, gitCommits, strings.TrimSpace(summary))
	return nil
}

func (m *TrackerManager) ResumeActiveIfAny() {
	var sessionID int64
	var repoPath string
	err := m.db.QueryRow(
		`SELECT ws.id, p.repo_path
		 FROM work_sessions ws
		 JOIN projects p ON p.id = ws.project_id
		 WHERE ws.ended_at IS NULL
		 ORDER BY ws.id DESC
		 LIMIT 1`,
	).Scan(&sessionID, &repoPath)
	if err != nil {
		return
	}
	log.Printf("melanjutkan watcher untuk sesi aktif #%d", sessionID)
	m.Start(sessionID, repoPath)
}

func (m *TrackerManager) loop(ctx context.Context, t *activeTracker) {
	ticker := time.NewTicker(m.tickDuration())
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			m.checkOnce(t)
		}
	}
}

func (m *TrackerManager) tickDuration() time.Duration {
	if m.idleTimeout < 10*time.Second {
		return 500 * time.Millisecond
	}
	return pollInterval
}

func (m *TrackerManager) checkOnce(t *activeTracker) {
	now := time.Now().UTC()

	// 1. Poll aggregate keyboard/mouse input (evdev) every tick;
	// throttle expensive repo filesystem & git scans to repoScanInterval.
	keys, clicks := m.evdev.drain()
	fileChanges := 0
	commitChanges := 0
	shouldScanRepo := m.idleTimeout < 10*time.Second || t.lastRepoScan.IsZero() || now.Sub(t.lastRepoScan) >= repoScanInterval
	if shouldScanRepo && t.repoPath != "" {
		t.lastRepoScan = now
		if info, err := os.Stat(t.repoPath); err == nil && info.IsDir() {
			nextFiles := snapshotRepoFiles(t.repoPath)
			fileChanges = countFileDiffs(t.lastFiles, nextFiles)
			t.lastFiles = nextFiles

			nextCommit := readGitHead(t.repoPath)
			if nextCommit != "" && t.lastCommit != "" && nextCommit != t.lastCommit {
				commitChanges = 1
			}
			if nextCommit != "" {
				t.lastCommit = nextCommit
			}
		}
	}

	if keys > 0 || clicks > 0 || fileChanges > 0 || commitChanges > 0 {
		summaryParts := make([]string, 0, 4)
		if keys > 0 {
			summaryParts = append(summaryParts, "input keyboard")
		}
		if clicks > 0 {
			summaryParts = append(summaryParts, "klik mouse")
		}
		if fileChanges > 0 {
			summaryParts = append(summaryParts, "file berubah")
		}
		if commitChanges > 0 {
			summaryParts = append(summaryParts, "commit baru")
		}
		_ = m.RecordHeartbeat(t.sessionID, keys, clicks, fileChanges, commitChanges, strings.Join(summaryParts, ", "))
	}

	// 2. Rotate & flush minute bucket if needed
	t.mu.Lock()
	if !t.minuteBucket.Equal(now.Truncate(time.Minute)) {
		toFlush := drainLocked(t)
		t.minuteBucket = now.Truncate(time.Minute)
		t.mu.Unlock()
		m.persistLog(t.sessionID, toFlush.bucket, toFlush.keys, toFlush.clicks, toFlush.files, toFlush.commits, toFlush.summary)
	} else {
		t.mu.Unlock()
	}

	// 3. Enforce auto-idle timeout
	var startedAt, lastActivityAt time.Time
	var rate float64
	var endedAt sql.NullTime
	err := m.db.QueryRow(
		`SELECT started_at, last_activity_at, hourly_rate_snapshot, ended_at
		 FROM work_sessions WHERE id = ?`,
		t.sessionID,
	).Scan(&startedAt, &lastActivityAt, &rate, &endedAt)
	if err != nil || endedAt.Valid {
		m.mu.Lock()
		if m.current == t {
			m.current = nil
		}
		m.mu.Unlock()
		t.cancel()
		return
	}

	if now.Sub(lastActivityAt) >= m.idleTimeout {
		activeSeconds := int(lastActivityAt.Sub(startedAt).Seconds())
		if activeSeconds < 0 {
			activeSeconds = 0
		}
		earned := (float64(activeSeconds) / 3600.0) * rate

		if _, err := m.db.Exec(
			`UPDATE work_sessions
			 SET ended_at = ?, end_reason = 'auto_idle', active_seconds = ?, earned_amount = ?,
			     closing_note = CASE WHEN closing_note = '' THEN 'Ditutup otomatis karena idle 10 menit' ELSE closing_note END
			 WHERE id = ? AND ended_at IS NULL`,
			lastActivityAt, activeSeconds, earned, t.sessionID,
		); err == nil {
			log.Printf("sesi #%d ditutup otomatis (auto_idle)", t.sessionID)
		}

		m.flushBucket(t)
		m.mu.Lock()
		if m.current == t {
			m.current = nil
		}
		m.mu.Unlock()
		t.cancel()
	}
}

type bucketSnapshot struct {
	bucket  time.Time
	keys    int
	clicks  int
	files   int
	commits int
	summary string
}

func drainLocked(t *activeTracker) bucketSnapshot {
	s := bucketSnapshot{
		bucket:  t.minuteBucket,
		keys:    t.pendingKeys,
		clicks:  t.pendingClicks,
		files:   t.pendingFiles,
		commits: t.pendingCommit,
		summary: t.lastSummary,
	}
	t.pendingKeys = 0
	t.pendingClicks = 0
	t.pendingFiles = 0
	t.pendingCommit = 0
	t.lastSummary = ""
	return s
}

func (m *TrackerManager) flushBucket(t *activeTracker) {
	t.mu.Lock()
	toFlush := drainLocked(t)
	t.mu.Unlock()
	m.persistLog(t.sessionID, toFlush.bucket, toFlush.keys, toFlush.clicks, toFlush.files, toFlush.commits, toFlush.summary)
}

func (m *TrackerManager) persistLog(sessionID int64, bucket time.Time, keys, clicks, files, commits int, summary string) {
	if keys == 0 && clicks == 0 && files == 0 && commits == 0 {
		return
	}
	_, _ = m.db.Exec(
		`INSERT INTO activity_logs (session_id, recorded_at, keystroke_count, mouse_clicks_count, file_changes_count, git_commits_count, summary)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		sessionID, bucket, keys, clicks, files, commits, summary,
	)
}

func snapshotRepoFiles(root string) map[string]fileSig {
	result := make(map[string]fileSig)
	_ = filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		name := d.Name()
		if d.IsDir() {
			switch name {
			case ".git", "node_modules", "dist", "bin", ".cache", "target", "build":
				return filepath.SkipDir
			}
			return nil
		}
		if strings.HasSuffix(name, ".db") || strings.HasSuffix(name, ".db-shm") || strings.HasSuffix(name, ".db-wal") || strings.HasSuffix(name, ".log") {
			return nil
		}
		info, err := d.Info()
		if err != nil {
			return nil
		}
		rel, err := filepath.Rel(root, path)
		if err != nil {
			return nil
		}
		result[rel] = fileSig{
			modUnixNano: info.ModTime().UnixNano(),
			size:        info.Size(),
		}
		return nil
	})
	return result
}

func countFileDiffs(prev, next map[string]fileSig) int {
	if prev == nil {
		return 0
	}
	diffs := 0
	for k, v := range next {
		if pv, ok := prev[k]; !ok || pv != v {
			diffs++
		}
	}
	for k := range prev {
		if _, ok := next[k]; !ok {
			diffs++
		}
	}
	return diffs
}

func readGitHead(repoPath string) string {
	cmd := exec.Command("git", "-C", repoPath, "rev-parse", "HEAD")
	out, err := cmd.Output()
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(out))
}
