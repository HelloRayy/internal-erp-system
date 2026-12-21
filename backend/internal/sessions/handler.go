package sessions

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"internal-erp/backend/internal/auth"
	"internal-erp/backend/internal/httpx"
)

const (
	typingBonusStep   = 1000
	typingBonusAmount = 10000.0
)

func calcTypingBonus(keystrokes int) float64 {
	if keystrokes < typingBonusStep {
		return 0
	}
	return float64(keystrokes/typingBonusStep) * typingBonusAmount
}

type ActiveSession struct {
	ID                 int64      `json:"id"`
	UserID             int64      `json:"user_id"`
	ProjectID          int64      `json:"project_id"`
	ProjectCode        string     `json:"project_code"`
	ProjectName        string     `json:"project_name"`
	ProjectColor       string     `json:"project_color"`
	RepoPath           string     `json:"repo_path"`
	Currency           string     `json:"currency"`
	ScheduleID         *int64     `json:"schedule_id"`
	ScheduleTitle      string     `json:"schedule_title"`
	StandupNote        string     `json:"standup_note"`
	HourlyRateSnapshot float64    `json:"hourly_rate_snapshot"`
	StartedAt          time.Time  `json:"started_at"`
	LastActivityAt     time.Time  `json:"last_activity_at"`
	EndedAt            *time.Time `json:"ended_at"`
	EndReason          *string    `json:"end_reason"`
	ActiveSeconds      int        `json:"active_seconds"`
	EarnedAmount       float64    `json:"earned_amount"`
	TypingBonus        float64    `json:"typing_bonus"`
	IdleSeconds        int        `json:"idle_seconds"`
	IdleTimeoutSeconds int        `json:"idle_timeout_seconds"`
	KeystrokeCount     int        `json:"keystroke_count"`
	MouseClicksCount   int        `json:"mouse_clicks_count"`
	FileChangesCount   int        `json:"file_changes_count"`
	GitCommitsCount    int        `json:"git_commits_count"`
	ClosingNote        string     `json:"closing_note"`
	AgyStart5h         float64    `json:"agy_start_5h"`
	AgyStartWeekly     float64    `json:"agy_start_weekly"`
	AgyEnd5h           float64    `json:"agy_end_5h"`
	AgyEndWeekly       float64    `json:"agy_end_weekly"`
}

type AgySnapshotter interface {
	SnapshotGemini(ctx context.Context, forceRefresh bool) (float64, float64)
}

type Handler struct {
	db      *sql.DB
	tracker *TrackerManager
	agy     AgySnapshotter
}

func NewHandler(db *sql.DB, tracker *TrackerManager, agy ...AgySnapshotter) *Handler {
	var snap AgySnapshotter
	if len(agy) > 0 {
		snap = agy[0]
	}
	return &Handler{db: db, tracker: tracker, agy: snap}
}

func (h *Handler) Active(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	s, err := h.getActiveSession(r, user.ID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			httpx.WriteJSON(w, http.StatusOK, map[string]any{
				"active":  false,
				"session": nil,
			})
			return
		}
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat sesi aktif"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"active":  true,
		"session": s,
	})
}

type clockInRequest struct {
	ProjectID   int64  `json:"project_id"`
	ScheduleID  *int64 `json:"schedule_id"`
	StandupNote string `json:"standup_note"`
}

func (h *Handler) ClockIn(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	if _, err := h.getActiveSession(r, user.ID); err == nil {
		httpx.WriteJSON(w, http.StatusConflict, map[string]string{"error": "masih ada sesi aktif, clock-out dulu"})
		return
	}

	var req clockInRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}
	if req.ProjectID <= 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "project_id wajib diisi"})
		return
	}

	var hourlyRate float64
	var repoPath string
	err := h.db.QueryRowContext(
		r.Context(),
		`SELECT hourly_rate, repo_path FROM projects WHERE id = ?`,
		req.ProjectID,
	).Scan(&hourlyRate, &repoPath)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "project tidak ditemukan"})
			return
		}
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat project"})
		return
	}

	if req.ScheduleID != nil && *req.ScheduleID > 0 {
		standup := strings.TrimSpace(req.StandupNote)
		if standup != "" {
			_, _ = h.db.ExecContext(
				r.Context(),
				`UPDATE schedules SET status = 'in_progress', standup_note = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
				standup, *req.ScheduleID,
			)
		} else {
			_, _ = h.db.ExecContext(
				r.Context(),
				`UPDATE schedules SET status = 'in_progress', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
				*req.ScheduleID,
			)
		}
	}

	now := time.Now().UTC()
	var scheduleVal any
	if req.ScheduleID != nil && *req.ScheduleID > 0 {
		scheduleVal = *req.ScheduleID
	}

	start5h, startWeekly := -1.0, -1.0
	if h.agy != nil {
		snapCtx, snapCancel := context.WithTimeout(r.Context(), 3*time.Second)
		start5h, startWeekly = h.agy.SnapshotGemini(snapCtx, true)
		snapCancel()
	}

	res, err := h.db.ExecContext(
		r.Context(),
		`INSERT INTO work_sessions (user_id, project_id, schedule_id, hourly_rate_snapshot, started_at, last_activity_at, active_seconds, earned_amount, closing_note, agy_start_5h, agy_start_weekly)
		 VALUES (?, ?, ?, ?, ?, ?, 0, 0, '', ?, ?)`,
		user.ID, req.ProjectID, scheduleVal, hourlyRate, now, now, start5h, startWeekly,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memulai sesi kerja"})
		return
	}

	sessionID, _ := res.LastInsertId()
	h.tracker.Start(sessionID, repoPath)

	s, err := h.getActiveSession(r, user.ID)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat sesi baru"})
		return
	}

	httpx.WriteJSON(w, http.StatusCreated, map[string]any{
		"active":  true,
		"session": s,
	})
}

type clockOutRequest struct {
	ClosingNote      string `json:"closing_note"`
	MarkScheduleDone bool   `json:"mark_schedule_done"`
}

func (h *Handler) ClockOut(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	var req clockOutRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil && err.Error() != "EOF" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}

	active, err := h.getActiveSession(r, user.ID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "tidak ada sesi aktif"})
			return
		}
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat sesi aktif"})
		return
	}

	h.tracker.Stop()

	now := time.Now().UTC()
	activeSeconds := int(now.Sub(active.StartedAt).Seconds())
	if activeSeconds < 0 {
		activeSeconds = 0
	}
	earned := (float64(activeSeconds) / 3600.0) * active.HourlyRateSnapshot
	closingNote := strings.TrimSpace(req.ClosingNote)

	end5h, endWeekly := -1.0, -1.0
	if h.agy != nil {
		snapCtx, snapCancel := context.WithTimeout(r.Context(), 3*time.Second)
		end5h, endWeekly = h.agy.SnapshotGemini(snapCtx, true)
		snapCancel()
	}

	if _, err := h.db.ExecContext(
		r.Context(),
		`UPDATE work_sessions
		 SET ended_at = ?, end_reason = 'manual', active_seconds = ?, earned_amount = ?, closing_note = ?, agy_end_5h = ?, agy_end_weekly = ?
		 WHERE id = ?`,
		now, activeSeconds, earned, closingNote, end5h, endWeekly, active.ID,
	); err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal menutup sesi"})
		return
	}

	if req.MarkScheduleDone && active.ScheduleID != nil && *active.ScheduleID > 0 {
		_, _ = h.db.ExecContext(
			r.Context(),
			`UPDATE schedules SET status = 'done', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
			*active.ScheduleID,
		)
	}

	var totalKeys int
	_ = h.db.QueryRowContext(
		r.Context(),
		`SELECT COALESCE(SUM(keystroke_count), 0) FROM activity_logs WHERE session_id = ?`,
		active.ID,
	).Scan(&totalKeys)
	typingBonus := calcTypingBonus(totalKeys)
	if typingBonus > 0 {
		_, _ = h.db.ExecContext(
			r.Context(),
			`INSERT INTO milestone_bonuses (project_id, title, amount, currency, note)
			 VALUES (?, ?, ?, ?, ?)`,
			active.ProjectID,
			"Bonus Produktivitas Ketikan",
			typingBonus,
			active.Currency,
			"Otomatis dari sesi #"+strconv.FormatInt(active.ID, 10)+" ("+strconv.Itoa(totalKeys)+" ketikan)",
		)
	}

	active.EndedAt = &now
	reason := "manual"
	active.EndReason = &reason
	active.ActiveSeconds = activeSeconds
	active.EarnedAmount = earned
	active.TypingBonus = typingBonus
	active.ClosingNote = closingNote

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"active":  false,
		"session": active,
	})
}

type heartbeatRequest struct {
	KeystrokeCount   int    `json:"keystroke_count"`
	MouseClicksCount int    `json:"mouse_clicks_count"`
	FileChangesCount int    `json:"file_changes_count"`
	GitCommitsCount  int    `json:"git_commits_count"`
	Summary          string `json:"summary"`
}

func (h *Handler) Heartbeat(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	active, err := h.getActiveSession(r, user.ID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "tidak ada sesi aktif"})
			return
		}
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat sesi aktif"})
		return
	}

	var req heartbeatRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil && err.Error() != "EOF" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}

	if err := h.tracker.RecordHeartbeat(
		active.ID,
		max(0, req.KeystrokeCount),
		max(0, req.MouseClicksCount),
		max(0, req.FileChangesCount),
		max(0, req.GitCommitsCount),
		req.Summary,
	); err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal mencatat aktivitas"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"status": "recorded", "session_id": active.ID})
}

func (h *Handler) getActiveSession(r *http.Request, userID int64) (*ActiveSession, error) {
	var s ActiveSession
	var schedID sql.NullInt64
	var schedTitle, schedStandup sql.NullString
	var endedAt sql.NullTime
	var endReason sql.NullString

	err := h.db.QueryRowContext(
		r.Context(),
		`SELECT ws.id, ws.user_id, ws.project_id, p.code, p.name, p.color, p.repo_path, p.currency,
		        ws.schedule_id, sc.title, sc.standup_note,
		        ws.hourly_rate_snapshot, ws.started_at, ws.last_activity_at,
		        ws.ended_at, ws.end_reason, ws.closing_note,
		        ws.agy_start_5h, ws.agy_start_weekly, ws.agy_end_5h, ws.agy_end_weekly
		 FROM work_sessions ws
		 JOIN projects p ON p.id = ws.project_id
		 LEFT JOIN schedules sc ON sc.id = ws.schedule_id
		 WHERE ws.user_id = ? AND ws.ended_at IS NULL
		 ORDER BY ws.id DESC
		 LIMIT 1`,
		userID,
	).Scan(
		&s.ID, &s.UserID, &s.ProjectID, &s.ProjectCode, &s.ProjectName, &s.ProjectColor, &s.RepoPath, &s.Currency,
		&schedID, &schedTitle, &schedStandup,
		&s.HourlyRateSnapshot, &s.StartedAt, &s.LastActivityAt,
		&endedAt, &endReason, &s.ClosingNote,
		&s.AgyStart5h, &s.AgyStartWeekly, &s.AgyEnd5h, &s.AgyEndWeekly,
	)
	if err != nil {
		return nil, err
	}

	if schedID.Valid {
		v := schedID.Int64
		s.ScheduleID = &v
	}
	s.ScheduleTitle = schedTitle.String
	s.StandupNote = schedStandup.String
	if endedAt.Valid {
		v := endedAt.Time
		s.EndedAt = &v
	}
	if endReason.Valid {
		v := endReason.String
		s.EndReason = &v
	}

	now := time.Now().UTC()
	activeSeconds := int(now.Sub(s.StartedAt).Seconds())
	if activeSeconds < 0 {
		activeSeconds = 0
	}
	idleSeconds := int(now.Sub(s.LastActivityAt).Seconds())
	if idleSeconds < 0 {
		idleSeconds = 0
	}

	s.ActiveSeconds = activeSeconds
	s.EarnedAmount = (float64(activeSeconds) / 3600.0) * s.HourlyRateSnapshot
	s.IdleSeconds = idleSeconds
	s.IdleTimeoutSeconds = int(h.tracker.IdleTimeout().Seconds())

	_ = h.db.QueryRowContext(
		r.Context(),
		`SELECT COALESCE(SUM(keystroke_count), 0), COALESCE(SUM(mouse_clicks_count), 0), COALESCE(SUM(file_changes_count), 0), COALESCE(SUM(git_commits_count), 0)
		 FROM activity_logs WHERE session_id = ?`,
		s.ID,
	).Scan(&s.KeystrokeCount, &s.MouseClicksCount, &s.FileChangesCount, &s.GitCommitsCount)

	// Add live unflushed counts from the active minute bucket so UI updates immediately.
	pKeys, pClicks, pFiles, pCommits := h.tracker.PendingCounts(s.ID)
	s.KeystrokeCount += pKeys
	s.MouseClicksCount += pClicks
	s.FileChangesCount += pFiles
	s.GitCommitsCount += pCommits
	s.TypingBonus = calcTypingBonus(s.KeystrokeCount)

	return &s, nil
}
