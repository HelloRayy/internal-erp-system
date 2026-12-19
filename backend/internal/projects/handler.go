package projects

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

type Project struct {
	ID            int64     `json:"id"`
	Code          string    `json:"code"`
	Name          string    `json:"name"`
	Description   string    `json:"description"`
	BriefDoc      string    `json:"brief_doc"`
	RepoPath      string    `json:"repo_path"`
	HourlyRate    float64   `json:"hourly_rate"`
	BudgetHours   float64   `json:"budget_hours"`
	UsedHours     float64   `json:"used_hours"`
	Currency      string    `json:"currency"`
	Color         string    `json:"color"`
	Status        string    `json:"status"`
	Priority      string    `json:"priority"`
	DueDate       string    `json:"due_date"`
	InScope       string    `json:"in_scope"`
	OutOfScope    string    `json:"out_of_scope"`
	DodItems      string    `json:"dod_items"`
	ResourceLinks string    `json:"resource_links"`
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
	statusFilter := strings.TrimSpace(r.URL.Query().Get("status"))

	query := `SELECT id, code, name, description, brief_doc, repo_path, hourly_rate, budget_hours, currency, color, status,
	                 priority, due_date, in_scope, out_of_scope, dod_items, resource_links, created_at, updated_at,
	                 COALESCE((SELECT SUM(active_seconds) FROM work_sessions WHERE project_id = projects.id AND ended_at IS NOT NULL), 0) / 3600.0
	          FROM projects`
	var args []any
	if statusFilter != "" {
		if !isValidStatus(statusFilter) {
			httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "status filter tidak valid"})
			return
		}
		query += ` WHERE status = ?`
		args = append(args, statusFilter)
	}
	query += ` ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END, id DESC`

	rows, err := h.db.QueryContext(r.Context(), query, args...)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat daftar project"})
		return
	}
	defer func() { _ = rows.Close() }()

	items := make([]Project, 0)
	for rows.Next() {
		var p Project
		if err := rows.Scan(
			&p.ID, &p.Code, &p.Name, &p.Description, &p.BriefDoc, &p.RepoPath,
			&p.HourlyRate, &p.BudgetHours, &p.Currency, &p.Color, &p.Status,
			&p.Priority, &p.DueDate, &p.InScope, &p.OutOfScope, &p.DodItems, &p.ResourceLinks,
			&p.CreatedAt, &p.UpdatedAt, &p.UsedHours,
		); err != nil {
			httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal membaca data project"})
			return
		}
		items = append(items, p)
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"projects": items})
}

func (h *Handler) Get(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id project tidak valid"})
		return
	}

	p, err := h.getByID(r, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "project tidak ditemukan"})
			return
		}
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat project"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"project": p})
}

type projectRequest struct {
	Code          string  `json:"code"`
	Name          string  `json:"name"`
	Description   string  `json:"description"`
	BriefDoc      string  `json:"brief_doc"`
	RepoPath      string  `json:"repo_path"`
	HourlyRate    float64 `json:"hourly_rate"`
	BudgetHours   float64 `json:"budget_hours"`
	Currency      string  `json:"currency"`
	Color         string  `json:"color"`
	Status        string  `json:"status"`
	Priority      string  `json:"priority"`
	DueDate       string  `json:"due_date"`
	InScope       string  `json:"in_scope"`
	OutOfScope    string  `json:"out_of_scope"`
	DodItems      string  `json:"dod_items"`
	ResourceLinks string  `json:"resource_links"`
}

func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	var req projectRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}

	req.Code = strings.ToUpper(strings.TrimSpace(req.Code))
	req.Name = strings.TrimSpace(req.Name)
	req.Description = strings.TrimSpace(req.Description)
	req.BriefDoc = strings.TrimSpace(req.BriefDoc)
	req.RepoPath = strings.TrimSpace(req.RepoPath)
	req.Currency = strings.ToUpper(strings.TrimSpace(req.Currency))
	req.Color = strings.TrimSpace(req.Color)
	req.Status = strings.TrimSpace(req.Status)

	if req.Code == "" || req.Name == "" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "kode dan nama project wajib diisi"})
		return
	}
	if req.HourlyRate < 0 || req.BudgetHours < 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "tarif dan budget jam tidak boleh negatif"})
		return
	}
	if req.Currency == "" {
		req.Currency = "IDR"
	}
	if req.Currency != "IDR" && req.Currency != "USD" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "currency harus IDR atau USD"})
		return
	}
	if req.Color == "" {
		req.Color = "#64748b"
	}
	if req.Status == "" {
		req.Status = "active"
	}
	if !isValidStatus(req.Status) {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "status harus active, paused, atau archived"})
		return
	}
	req.Priority = normalizePriority(req.Priority)
	if !isValidPriority(req.Priority) {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "priority harus urgent, high, normal, atau low"})
		return
	}
	req.DueDate = strings.TrimSpace(req.DueDate)
	req.InScope = strings.TrimSpace(req.InScope)
	req.OutOfScope = strings.TrimSpace(req.OutOfScope)
	req.DodItems = strings.TrimSpace(req.DodItems)
	req.ResourceLinks = strings.TrimSpace(req.ResourceLinks)

	res, err := h.db.ExecContext(
		r.Context(),
		`INSERT INTO projects (code, name, description, brief_doc, repo_path, hourly_rate, budget_hours, currency, color, status, priority, due_date, in_scope, out_of_scope, dod_items, resource_links)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		req.Code, req.Name, req.Description, req.BriefDoc, req.RepoPath, req.HourlyRate, req.BudgetHours, req.Currency, req.Color, req.Status,
		req.Priority, req.DueDate, req.InScope, req.OutOfScope, req.DodItems, req.ResourceLinks,
	)
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "unique") {
			httpx.WriteJSON(w, http.StatusConflict, map[string]string{"error": "kode project sudah dipakai"})
			return
		}
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal membuat project"})
		return
	}

	id, _ := res.LastInsertId()
	p, err := h.getByID(r, id)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat project baru"})
		return
	}

	httpx.WriteJSON(w, http.StatusCreated, map[string]any{"project": p})
}

func (h *Handler) Update(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id project tidak valid"})
		return
	}

	var req projectRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}

	req.Code = strings.ToUpper(strings.TrimSpace(req.Code))
	req.Name = strings.TrimSpace(req.Name)
	req.Description = strings.TrimSpace(req.Description)
	req.BriefDoc = strings.TrimSpace(req.BriefDoc)
	req.RepoPath = strings.TrimSpace(req.RepoPath)
	req.Currency = strings.ToUpper(strings.TrimSpace(req.Currency))
	req.Color = strings.TrimSpace(req.Color)
	req.Status = strings.TrimSpace(req.Status)

	if req.Code == "" || req.Name == "" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "kode dan nama project wajib diisi"})
		return
	}
	if req.HourlyRate < 0 || req.BudgetHours < 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "tarif dan budget jam tidak boleh negatif"})
		return
	}
	if req.Currency == "" {
		req.Currency = "IDR"
	}
	if req.Currency != "IDR" && req.Currency != "USD" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "currency harus IDR atau USD"})
		return
	}
	if req.Color == "" {
		req.Color = "#64748b"
	}
	if req.Status == "" {
		req.Status = "active"
	}
	if !isValidStatus(req.Status) {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "status harus active, paused, atau archived"})
		return
	}
	req.Priority = normalizePriority(req.Priority)
	if !isValidPriority(req.Priority) {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "priority harus urgent, high, normal, atau low"})
		return
	}
	req.DueDate = strings.TrimSpace(req.DueDate)
	req.InScope = strings.TrimSpace(req.InScope)
	req.OutOfScope = strings.TrimSpace(req.OutOfScope)
	req.DodItems = strings.TrimSpace(req.DodItems)
	req.ResourceLinks = strings.TrimSpace(req.ResourceLinks)

	res, err := h.db.ExecContext(
		r.Context(),
		`UPDATE projects
		 SET code = ?, name = ?, description = ?, brief_doc = ?, repo_path = ?, hourly_rate = ?, budget_hours = ?, currency = ?, color = ?, status = ?,
		     priority = ?, due_date = ?, in_scope = ?, out_of_scope = ?, dod_items = ?, resource_links = ?, updated_at = CURRENT_TIMESTAMP
		 WHERE id = ?`,
		req.Code, req.Name, req.Description, req.BriefDoc, req.RepoPath, req.HourlyRate, req.BudgetHours, req.Currency, req.Color, req.Status,
		req.Priority, req.DueDate, req.InScope, req.OutOfScope, req.DodItems, req.ResourceLinks, id,
	)
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "unique") {
			httpx.WriteJSON(w, http.StatusConflict, map[string]string{"error": "kode project sudah dipakai"})
			return
		}
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memperbarui project"})
		return
	}
	affected, _ := res.RowsAffected()
	if affected == 0 {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "project tidak ditemukan"})
		return
	}

	p, err := h.getByID(r, id)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat project"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{"project": p})
}

func (h *Handler) Delete(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id project tidak valid"})
		return
	}

	res, err := h.db.ExecContext(r.Context(), `DELETE FROM projects WHERE id = ?`, id)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal menghapus project"})
		return
	}
	affected, _ := res.RowsAffected()
	if affected == 0 {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "project tidak ditemukan"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

func (h *Handler) getByID(r *http.Request, id int64) (*Project, error) {
	var p Project
	err := h.db.QueryRowContext(
		r.Context(),
		`SELECT id, code, name, description, brief_doc, repo_path, hourly_rate, budget_hours, currency, color, status,
		        priority, due_date, in_scope, out_of_scope, dod_items, resource_links, created_at, updated_at,
		        COALESCE((SELECT SUM(active_seconds) FROM work_sessions WHERE project_id = projects.id AND ended_at IS NOT NULL), 0) / 3600.0
		 FROM projects WHERE id = ?`,
		id,
	).Scan(
		&p.ID, &p.Code, &p.Name, &p.Description, &p.BriefDoc, &p.RepoPath,
		&p.HourlyRate, &p.BudgetHours, &p.Currency, &p.Color, &p.Status,
		&p.Priority, &p.DueDate, &p.InScope, &p.OutOfScope, &p.DodItems, &p.ResourceLinks,
		&p.CreatedAt, &p.UpdatedAt, &p.UsedHours,
	)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func parseID(r *http.Request) (int64, error) {
	return strconv.ParseInt(r.PathValue("id"), 10, 64)
}

func isValidStatus(status string) bool {
	return status == "active" || status == "paused" || status == "archived"
}

func normalizePriority(priority string) string {
	p := strings.ToLower(strings.TrimSpace(priority))
	if p == "" {
		return "normal"
	}
	return p
}

func isValidPriority(priority string) bool {
	return priority == "urgent" || priority == "high" || priority == "normal" || priority == "low"
}
