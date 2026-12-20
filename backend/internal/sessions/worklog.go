package sessions

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"internal-erp/backend/internal/auth"
	"internal-erp/backend/internal/httpx"
	"internal-erp/backend/internal/projects"
)

type syncWorklogRequest struct {
	Overwrite bool `json:"overwrite"`
}

func (h *Handler) SyncGitWorklog(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id sesi tidak valid"})
		return
	}

	var req syncWorklogRequest
	_ = json.NewDecoder(r.Body).Decode(&req)

	var repoPath, existingNote string
	var startedAt time.Time
	var endedAt sql.NullTime
	err = h.db.QueryRowContext(
		r.Context(),
		`SELECT p.repo_path, ws.started_at, ws.ended_at, ws.closing_note
		 FROM work_sessions ws
		 JOIN projects p ON p.id = ws.project_id
		 WHERE ws.id = ? AND ws.user_id = ?`,
		id, user.ID,
	).Scan(&repoPath, &startedAt, &endedAt, &existingNote)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "sesi tidak ditemukan"})
			return
		}
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat sesi"})
		return
	}

	until := time.Now().UTC().Format(time.RFC3339)
	if endedAt.Valid {
		until = endedAt.Time.UTC().Format(time.RFC3339)
	}
	since := startedAt.UTC().Format(time.RFC3339)

	commits, summaryMD, err := projects.ReadGitCommits(r.Context(), repoPath, since, until)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}

	newNote := existingNote
	if summaryMD != "" {
		if req.Overwrite || strings.TrimSpace(existingNote) == "" {
			newNote = summaryMD
		} else {
			newNote = strings.TrimSpace(existingNote) + "\n\n" + summaryMD
		}
		if _, err := h.db.ExecContext(
			r.Context(),
			`UPDATE work_sessions SET closing_note = ? WHERE id = ? AND user_id = ?`,
			newNote, id, user.ID,
		); err != nil {
			httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memperbarui closing_note"})
			return
		}
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"session_id":    id,
		"commits_count": len(commits),
		"commits":       commits,
		"closing_note":  newNote,
	})
}
