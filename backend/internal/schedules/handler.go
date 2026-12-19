package schedules

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"

	"internal-erp/backend/internal/httpx"
	"strconv"
	"strings"
	"time"
)

type Schedule struct {
	ID            int64     `json:"id"`
	ProjectID     int64     `json:"project_id"`
	ProjectCode   string    `json:"project_code"`
	ProjectName   string    `json:"project_name"`
	ProjectColor  string    `json:"project_color"`
	HourlyRate    float64   `json:"hourly_rate"`
	Currency      string    `json:"currency"`
	Title         string    `json:"title"`
	StandupNote   string    `json:"standup_note"`
	ScheduledDate string    `json:"scheduled_date"`
	TargetMinutes int       `json:"target_minutes"`
	Tag           string    `json:"tag"`
	Status        string    `json:"status"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

type Handler struct {
	db *sql.DB
}

func NewHandler(db *sql.DB) *Handler {
	return &Handler{db: db}
}

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	projectIDStr := strings.TrimSpace(r.URL.Query().Get("project_id"))
	date := strings.TrimSpace(r.URL.Query().Get("date"))

	query := `SELECT s.id, s.project_id, p.code, p.name, p.color, p.hourly_rate, p.currency,
		        s.title, s.standup_note, s.scheduled_date, s.target_minutes, s.tag, s.status,
		        s.created_at, s.updated_at
		 FROM schedules s
		 JOIN projects p ON p.id = s.project_id`
	var args []any

	if projectIDStr != "" {
		pid, err := strconv.ParseInt(projectIDStr, 10, 64)
		if err != nil || pid <= 0 {
			httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "project_id tidak valid"})
			return
		}
		query += ` WHERE s.project_id = ?`
		args = append(args, pid)
	} else {
		if date == "" {
			date = time.Now().Format("2006-01-02")
		}
		query += ` WHERE s.scheduled_date = ?`
		args = append(args, date)
	}

	query += ` ORDER BY CASE s.status WHEN 'in_progress' THEN 0 WHEN 'planned' THEN 1 WHEN 'done' THEN 2 ELSE 3 END, s.id ASC`

	rows, err := h.db.QueryContext(r.Context(), query, args...)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat jadwal"})
		return
	}
	defer func() { _ = rows.Close() }()

	items := make([]Schedule, 0)
	for rows.Next() {
		var s Schedule
		if err := rows.Scan(
			&s.ID, &s.ProjectID, &s.ProjectCode, &s.ProjectName, &s.ProjectColor,
			&s.HourlyRate, &s.Currency, &s.Title, &s.StandupNote,
			&s.ScheduledDate, &s.TargetMinutes, &s.Tag, &s.Status, &s.CreatedAt, &s.UpdatedAt,
		); err != nil {
			httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal membaca jadwal"})
			return
		}
		items = append(items, s)
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"date":      date,
		"schedules": items,
	})
}

type createRequest struct {
	ProjectID     int64  `json:"project_id"`
	Title         string `json:"title"`
	StandupNote   string `json:"standup_note"`
	ScheduledDate string `json:"scheduled_date"`
	TargetMinutes int    `json:"target_minutes"`
	Tag           string `json:"tag"`
	Status        string `json:"status"`
}

func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	var req createRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}

	req.Title = strings.TrimSpace(req.Title)
	req.StandupNote = strings.TrimSpace(req.StandupNote)
	req.ScheduledDate = strings.TrimSpace(req.ScheduledDate)
	req.Status = strings.TrimSpace(req.Status)

	if req.ProjectID <= 0 || req.Title == "" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "project dan judul task wajib diisi"})
		return
	}
	if req.ScheduledDate == "" {
		req.ScheduledDate = time.Now().Format("2006-01-02")
	}
	if req.TargetMinutes <= 0 {
		req.TargetMinutes = 60
	}
	req.Tag = strings.ToLower(strings.TrimSpace(req.Tag))
	if req.Tag == "" {
		req.Tag = "feature"
	}
	if req.Status == "" {
		req.Status = "planned"
	}
	if !isValidStatus(req.Status) {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "status jadwal tidak valid"})
		return
	}

	res, err := h.db.ExecContext(
		r.Context(),
		`INSERT INTO schedules (project_id, title, standup_note, scheduled_date, target_minutes, tag, status)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		req.ProjectID, req.Title, req.StandupNote, req.ScheduledDate, req.TargetMinutes, req.Tag, req.Status,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "gagal membuat jadwal (pastikan project ada)"})
		return
	}

	id, _ := res.LastInsertId()
	s, err := h.getByID(r, id)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat jadwal baru"})
		return
	}

	httpx.WriteJSON(w, http.StatusCreated, map[string]any{"schedule": s})
}

type patchRequest struct {
	ProjectID     *int64  `json:"project_id"`
	Title         *string `json:"title"`
	StandupNote   *string `json:"standup_note"`
	ScheduledDate *string `json:"scheduled_date"`
	TargetMinutes *int    `json:"target_minutes"`
	Tag           *string `json:"tag"`
	Status        *string `json:"status"`
}

func (h *Handler) Patch(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id jadwal tidak valid"})
		return
	}

	existing, err := h.getByID(r, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "jadwal tidak ditemukan"})
			return
		}
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat jadwal"})
		return
	}

	var req patchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}

	projectID := existing.ProjectID
	if req.ProjectID != nil && *req.ProjectID > 0 {
		projectID = *req.ProjectID
	}
	title := existing.Title
	if req.Title != nil {
		title = strings.TrimSpace(*req.Title)
		if title == "" {
			httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "judul task tidak boleh kosong"})
			return
		}
	}
	standupNote := existing.StandupNote
	if req.StandupNote != nil {
		standupNote = strings.TrimSpace(*req.StandupNote)
	}
	scheduledDate := existing.ScheduledDate
	if req.ScheduledDate != nil && strings.TrimSpace(*req.ScheduledDate) != "" {
		scheduledDate = strings.TrimSpace(*req.ScheduledDate)
	}
	targetMinutes := existing.TargetMinutes
	if req.TargetMinutes != nil {
		if *req.TargetMinutes <= 0 {
			httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "target durasi harus lebih dari 0 menit"})
			return
		}
		targetMinutes = *req.TargetMinutes
	}
	tag := existing.Tag
	if req.Tag != nil && strings.TrimSpace(*req.Tag) != "" {
		tag = strings.ToLower(strings.TrimSpace(*req.Tag))
	}
	status := existing.Status
	if req.Status != nil {
		status = strings.TrimSpace(*req.Status)
		if !isValidStatus(status) {
			httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "status jadwal tidak valid"})
			return
		}
	}

	if _, err := h.db.ExecContext(
		r.Context(),
		`UPDATE schedules
		 SET project_id = ?, title = ?, standup_note = ?, scheduled_date = ?, target_minutes = ?, tag = ?, status = ?, updated_at = CURRENT_TIMESTAMP
		 WHERE id = ?`,
		projectID, title, standupNote, scheduledDate, targetMinutes, tag, status, id,
	); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "gagal memperbarui jadwal"})
		return
	}

	updated, err := h.getByID(r, id)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat jadwal terbaru"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"schedule": updated})
}

func (h *Handler) Delete(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id jadwal tidak valid"})
		return
	}

	res, err := h.db.ExecContext(r.Context(), `DELETE FROM schedules WHERE id = ?`, id)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal menghapus jadwal"})
		return
	}
	affected, _ := res.RowsAffected()
	if affected == 0 {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "jadwal tidak ditemukan"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

func (h *Handler) getByID(r *http.Request, id int64) (*Schedule, error) {
	var s Schedule
	err := h.db.QueryRowContext(
		r.Context(),
		`SELECT s.id, s.project_id, p.code, p.name, p.color, p.hourly_rate, p.currency,
		        s.title, s.standup_note, s.scheduled_date, s.target_minutes, s.tag, s.status,
		        s.created_at, s.updated_at
		 FROM schedules s
		 JOIN projects p ON p.id = s.project_id
		 WHERE s.id = ?`,
		id,
	).Scan(
		&s.ID, &s.ProjectID, &s.ProjectCode, &s.ProjectName, &s.ProjectColor,
		&s.HourlyRate, &s.Currency, &s.Title, &s.StandupNote,
		&s.ScheduledDate, &s.TargetMinutes, &s.Tag, &s.Status, &s.CreatedAt, &s.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &s, nil
}

func parseID(r *http.Request) (int64, error) {
	return strconv.ParseInt(r.PathValue("id"), 10, 64)
}

func isValidStatus(status string) bool {
	return status == "planned" || status == "in_progress" || status == "done" || status == "skipped"
}
