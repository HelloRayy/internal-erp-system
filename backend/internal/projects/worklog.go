package projects

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"strings"
	"time"

	"internal-erp/backend/internal/httpx"
)

type GitCommit struct {
	Hash       string `json:"hash"`
	AuthoredAt string `json:"authored_at"`
	Author     string `json:"author"`
	Message    string `json:"message"`
}

func ReadGitCommits(ctx context.Context, repoPath, since, until string) ([]GitCommit, string, error) {
	repoPath = strings.TrimSpace(repoPath)
	if repoPath == "" {
		return nil, "", errors.New("repo_path project belum diisi")
	}
	info, err := os.Stat(repoPath)
	if err != nil || !info.IsDir() {
		return nil, "", errors.New("direktori repo_path tidak ditemukan")
	}

	cmdCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	args := []string{"-C", repoPath, "log", "--no-merges", "--pretty=format:%h|%aI|%an|%s", "-n", "100"}
	if strings.TrimSpace(since) != "" {
		args = append(args, "--since="+strings.TrimSpace(since))
	}
	if strings.TrimSpace(until) != "" {
		args = append(args, "--until="+strings.TrimSpace(until))
	}

	out, err := exec.CommandContext(cmdCtx, "git", args...).Output()
	if err != nil {
		return nil, "", errors.New("gagal membaca git log (pastikan repo_path adalah git repository)")
	}

	lines := strings.Split(strings.TrimSpace(string(out)), "\n")
	commits := make([]GitCommit, 0, len(lines))
	var mdLines []string
	for _, line := range lines {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		parts := strings.SplitN(line, "|", 4)
		if len(parts) < 4 {
			continue
		}
		c := GitCommit{
			Hash:       parts[0],
			AuthoredAt: parts[1],
			Author:     parts[2],
			Message:    parts[3],
		}
		commits = append(commits, c)
		mdLines = append(mdLines, fmt.Sprintf("- [%s] %s", c.Hash, c.Message))
	}

	return commits, strings.Join(mdLines, "\n"), nil
}

func (h *Handler) GitWorklog(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id project tidak valid"})
		return
	}

	var code, name, repoPath string
	err = h.db.QueryRowContext(
		r.Context(),
		`SELECT code, name, repo_path FROM projects WHERE id = ?`,
		id,
	).Scan(&code, &name, &repoPath)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "project tidak ditemukan"})
			return
		}
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat project"})
		return
	}

	since := strings.TrimSpace(r.URL.Query().Get("since"))
	until := strings.TrimSpace(r.URL.Query().Get("until"))
	if since == "" {
		since = time.Now().UTC().AddDate(0, 0, -7).Format("2006-01-02")
	}

	commits, summaryMD, err := ReadGitCommits(r.Context(), repoPath, since, until)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"project_id":       id,
		"project_code":     code,
		"project_name":     name,
		"since":            since,
		"until":            until,
		"commits_count":    len(commits),
		"commits":          commits,
		"summary_markdown": summaryMD,
	})
}
