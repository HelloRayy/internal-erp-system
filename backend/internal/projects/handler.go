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
	ID                   int64     `json:"id"`
	ClientID             *int64    `json:"client_id"`
	ClientName           string    `json:"client_name"`
	Code                 string    `json:"code"`
	Name                 string    `json:"name"`
	Description          string    `json:"description"`
	BriefDoc             string    `json:"brief_doc"`
	RepoPath             string    `json:"repo_path"`
	ContractType         string    `json:"contract_type"`
	HourlyRate           float64   `json:"hourly_rate"`
	FixedPrice           float64   `json:"fixed_price"`
	RetainerMonthlyHours float64   `json:"retainer_monthly_hours"`
	RetainerMonthlyFee   float64   `json:"retainer_monthly_fee"`
	BudgetHours          float64   `json:"budget_hours"`
	UsedHours            float64   `json:"used_hours"`
	Currency             string    `json:"currency"`
	Color                string    `json:"color"`
	Status               string    `json:"status"`
	Priority             string    `json:"priority"`
	DueDate              string    `json:"due_date"`
	InScope              string    `json:"in_scope"`
	OutOfScope           string    `json:"out_of_scope"`
	DodItems             string    `json:"dod_items"`
	ResourceLinks        string    `json:"resource_links"`
	CreatedAt            time.Time `json:"created_at"`
	UpdatedAt            time.Time `json:"updated_at"`
}

type Handler struct {
	db *sql.DB
}

func NewHandler(db *sql.DB) *Handler {
	return &Handler{db: db}
}

const selectProjectSQL = `
SELECT p.id, p.client_id, COALESCE(c.name, ''), p.code, p.name, p.description, p.brief_doc, p.repo_path,
       p.contract_type, p.hourly_rate, p.fixed_price, p.retainer_monthly_hours, p.retainer_monthly_fee,
       p.budget_hours, p.currency, p.color, p.status, p.priority, p.due_date, p.in_scope, p.out_of_scope,
       p.dod_items, p.resource_links, p.created_at, p.updated_at,
       COALESCE((SELECT SUM(active_seconds) FROM work_sessions WHERE project_id = p.id AND ended_at IS NOT NULL), 0) / 3600.0
FROM projects p
LEFT JOIN clients c ON c.id = p.client_id`

func scanProject(scanner interface{ Scan(dest ...any) error }) (Project, error) {
	var p Project
	var clientID sql.NullInt64
	err := scanner.Scan(
		&p.ID, &clientID, &p.ClientName, &p.Code, &p.Name, &p.Description, &p.BriefDoc, &p.RepoPath,
		&p.ContractType, &p.HourlyRate, &p.FixedPrice, &p.RetainerMonthlyHours, &p.RetainerMonthlyFee,
		&p.BudgetHours, &p.Currency, &p.Color, &p.Status, &p.Priority, &p.DueDate, &p.InScope, &p.OutOfScope,
		&p.DodItems, &p.ResourceLinks, &p.CreatedAt, &p.UpdatedAt, &p.UsedHours,
	)
	if clientID.Valid {
		v := clientID.Int64
		p.ClientID = &v
	}
	return p, err
}

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	statusFilter := strings.TrimSpace(r.URL.Query().Get("status"))
	clientFilter := strings.TrimSpace(r.URL.Query().Get("client_id"))

	query := selectProjectSQL
	var conditions []string
	var args []any
	if statusFilter != "" {
		if !isValidStatus(statusFilter) {
			httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "status filter tidak valid"})
			return
		}
		conditions = append(conditions, `p.status = ?`)
		args = append(args, statusFilter)
	}
	if clientFilter != "" {
		cid, err := strconv.ParseInt(clientFilter, 10, 64)
		if err != nil || cid <= 0 {
			httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "client_id filter tidak valid"})
			return
		}
		conditions = append(conditions, `p.client_id = ?`)
		args = append(args, cid)
	}
	if len(conditions) > 0 {
		query += ` WHERE ` + strings.Join(conditions, ` AND `)
	}
	query += ` ORDER BY CASE p.status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END, p.id DESC`

	rows, err := h.db.QueryContext(r.Context(), query, args...)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat daftar project"})
		return
	}
	defer func() { _ = rows.Close() }()

	items := make([]Project, 0)
	for rows.Next() {
		p, err := scanProject(rows)
		if err != nil {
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
	ClientID             *int64  `json:"client_id"`
	Code                 string  `json:"code"`
	Name                 string  `json:"name"`
	Description          string  `json:"description"`
	BriefDoc             string  `json:"brief_doc"`
	RepoPath             string  `json:"repo_path"`
	ContractType         string  `json:"contract_type"`
	HourlyRate           float64 `json:"hourly_rate"`
	FixedPrice           float64 `json:"fixed_price"`
	RetainerMonthlyHours float64 `json:"retainer_monthly_hours"`
	RetainerMonthlyFee   float64 `json:"retainer_monthly_fee"`
	BudgetHours          float64 `json:"budget_hours"`
	Currency             string  `json:"currency"`
	Color                string  `json:"color"`
	Status               string  `json:"status"`
	Priority             string  `json:"priority"`
	DueDate              string  `json:"due_date"`
	InScope              string  `json:"in_scope"`
	OutOfScope           string  `json:"out_of_scope"`
	DodItems             string  `json:"dod_items"`
	ResourceLinks        string  `json:"resource_links"`
}

func normalizeAndValidateProject(req *projectRequest) string {
	req.Code = strings.ToUpper(strings.TrimSpace(req.Code))
	req.Name = strings.TrimSpace(req.Name)
	req.Description = strings.TrimSpace(req.Description)
	req.BriefDoc = strings.TrimSpace(req.BriefDoc)
	req.RepoPath = strings.TrimSpace(req.RepoPath)
	req.ContractType = strings.ToLower(strings.TrimSpace(req.ContractType))
	req.Currency = strings.ToUpper(strings.TrimSpace(req.Currency))
	req.Color = strings.TrimSpace(req.Color)
	req.Status = strings.TrimSpace(req.Status)

	if req.Code == "" || req.Name == "" {
		return "kode dan nama project wajib diisi"
	}
	if req.ContractType == "" {
		req.ContractType = "hourly"
	}
	if req.ContractType != "hourly" && req.ContractType != "fixed" && req.ContractType != "retainer" {
		return "contract_type harus hourly, fixed, atau retainer"
	}
	if req.HourlyRate < 0 || req.BudgetHours < 0 || req.FixedPrice < 0 || req.RetainerMonthlyHours < 0 || req.RetainerMonthlyFee < 0 {
		return "tarif, budget, dan nilai kontrak tidak boleh negatif"
	}
	if req.Currency == "" {
		req.Currency = "IDR"
	}
	if req.Currency != "IDR" && req.Currency != "USD" {
		return "currency harus IDR atau USD"
	}
	if req.Color == "" {
		req.Color = "#64748b"
	}
	if req.Status == "" {
		req.Status = "active"
	}
	if !isValidStatus(req.Status) {
		return "status harus active, paused, atau archived"
	}
	req.Priority = normalizePriority(req.Priority)
	if !isValidPriority(req.Priority) {
		return "priority harus urgent, high, normal, atau low"
	}
	req.DueDate = strings.TrimSpace(req.DueDate)
	req.InScope = strings.TrimSpace(req.InScope)
	req.OutOfScope = strings.TrimSpace(req.OutOfScope)
	req.DodItems = strings.TrimSpace(req.DodItems)
	req.ResourceLinks = strings.TrimSpace(req.ResourceLinks)
	return ""
}

func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	var req projectRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}
	if errMsg := normalizeAndValidateProject(&req); errMsg != "" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": errMsg})
		return
	}

	res, err := h.db.ExecContext(
		r.Context(),
		`INSERT INTO projects (client_id, code, name, description, brief_doc, repo_path, contract_type, hourly_rate, fixed_price, retainer_monthly_hours, retainer_monthly_fee, budget_hours, currency, color, status, priority, due_date, in_scope, out_of_scope, dod_items, resource_links)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		req.ClientID, req.Code, req.Name, req.Description, req.BriefDoc, req.RepoPath, req.ContractType, req.HourlyRate, req.FixedPrice, req.RetainerMonthlyHours, req.RetainerMonthlyFee, req.BudgetHours, req.Currency, req.Color, req.Status,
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
	if errMsg := normalizeAndValidateProject(&req); errMsg != "" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": errMsg})
		return
	}

	res, err := h.db.ExecContext(
		r.Context(),
		`UPDATE projects
		 SET client_id = ?, code = ?, name = ?, description = ?, brief_doc = ?, repo_path = ?, contract_type = ?, hourly_rate = ?, fixed_price = ?, retainer_monthly_hours = ?, retainer_monthly_fee = ?, budget_hours = ?, currency = ?, color = ?, status = ?,
		     priority = ?, due_date = ?, in_scope = ?, out_of_scope = ?, dod_items = ?, resource_links = ?, updated_at = CURRENT_TIMESTAMP
		 WHERE id = ?`,
		req.ClientID, req.Code, req.Name, req.Description, req.BriefDoc, req.RepoPath, req.ContractType, req.HourlyRate, req.FixedPrice, req.RetainerMonthlyHours, req.RetainerMonthlyFee, req.BudgetHours, req.Currency, req.Color, req.Status,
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
	p, err := scanProject(h.db.QueryRowContext(r.Context(), selectProjectSQL+` WHERE p.id = ?`, id))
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
