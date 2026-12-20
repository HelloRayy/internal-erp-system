package clients

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"internal-erp/backend/internal/httpx"
)

type Client struct {
	ID               int64     `json:"id"`
	Name             string    `json:"name"`
	Company          string    `json:"company"`
	Email            string    `json:"email"`
	Phone            string    `json:"phone"`
	PaymentTermsDays int       `json:"payment_terms_days"`
	Notes            string    `json:"notes"`
	Status           string    `json:"status"`
	ProjectsCount    int       `json:"projects_count"`
	TotalRevenue     float64   `json:"total_revenue"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

type Handler struct {
	db *sql.DB
}

func NewHandler(db *sql.DB) *Handler {
	return &Handler{db: db}
}

type clientRequest struct {
	Name             string `json:"name"`
	Company          string `json:"company"`
	Email            string `json:"email"`
	Phone            string `json:"phone"`
	PaymentTermsDays int    `json:"payment_terms_days"`
	Notes            string `json:"notes"`
	Status           string `json:"status"`
}

func normalizeAndValidate(req *clientRequest) string {
	req.Name = strings.TrimSpace(req.Name)
	req.Company = strings.TrimSpace(req.Company)
	req.Email = strings.TrimSpace(req.Email)
	req.Phone = strings.TrimSpace(req.Phone)
	req.Notes = strings.TrimSpace(req.Notes)
	req.Status = strings.ToLower(strings.TrimSpace(req.Status))

	if req.Name == "" {
		return "nama client wajib diisi"
	}
	if req.PaymentTermsDays <= 0 {
		req.PaymentTermsDays = 14
	}
	if req.Status == "" {
		req.Status = "active"
	}
	if req.Status != "active" && req.Status != "inactive" {
		return "status client harus active atau inactive"
	}
	return ""
}

const selectClientSQL = `
SELECT c.id, c.name, c.company, c.email, c.phone, c.payment_terms_days, c.notes, c.status,
       (SELECT COUNT(*) FROM projects p WHERE p.client_id = c.id),
       (SELECT COALESCE(SUM(ws.earned_amount), 0)
        FROM work_sessions ws
        JOIN projects p ON p.id = ws.project_id
        WHERE p.client_id = c.id AND ws.ended_at IS NOT NULL)
       +
       (SELECT COALESCE(SUM(mb.amount), 0)
        FROM milestone_bonuses mb
        JOIN projects p ON p.id = mb.project_id
        WHERE p.client_id = c.id),
       c.created_at, c.updated_at
FROM clients c`

func scanClient(scanner interface{ Scan(dest ...any) error }) (Client, error) {
	var c Client
	err := scanner.Scan(
		&c.ID, &c.Name, &c.Company, &c.Email, &c.Phone, &c.PaymentTermsDays,
		&c.Notes, &c.Status, &c.ProjectsCount, &c.TotalRevenue,
		&c.CreatedAt, &c.UpdatedAt,
	)
	return c, err
}

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	statusFilter := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("status")))
	query := selectClientSQL
	var args []any
	if statusFilter != "" {
		if statusFilter != "active" && statusFilter != "inactive" {
			httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "status filter harus active atau inactive"})
			return
		}
		query += ` WHERE c.status = ?`
		args = append(args, statusFilter)
	}
	query += ` ORDER BY CASE c.status WHEN 'active' THEN 0 ELSE 1 END, c.id DESC`

	rows, err := h.db.QueryContext(r.Context(), query, args...)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat daftar client"})
		return
	}
	defer func() { _ = rows.Close() }()

	items := make([]Client, 0)
	for rows.Next() {
		c, err := scanClient(rows)
		if err != nil {
			httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal membaca data client"})
			return
		}
		items = append(items, c)
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"clients": items})
}

func (h *Handler) Get(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id client tidak valid"})
		return
	}
	c, err := scanClient(h.db.QueryRowContext(r.Context(), selectClientSQL+` WHERE c.id = ?`, id))
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "client tidak ditemukan"})
			return
		}
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat client"})
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"client": c})
}

func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	var req clientRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}
	if errMsg := normalizeAndValidate(&req); errMsg != "" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": errMsg})
		return
	}

	res, err := h.db.ExecContext(
		r.Context(),
		`INSERT INTO clients (name, company, email, phone, payment_terms_days, notes, status)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		req.Name, req.Company, req.Email, req.Phone, req.PaymentTermsDays, req.Notes, req.Status,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal membuat client"})
		return
	}
	id, _ := res.LastInsertId()
	c, err := scanClient(h.db.QueryRowContext(r.Context(), selectClientSQL+` WHERE c.id = ?`, id))
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat client baru"})
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, map[string]any{"client": c})
}

func (h *Handler) Update(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id client tidak valid"})
		return
	}
	var req clientRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}
	if errMsg := normalizeAndValidate(&req); errMsg != "" {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": errMsg})
		return
	}

	res, err := h.db.ExecContext(
		r.Context(),
		`UPDATE clients
		 SET name = ?, company = ?, email = ?, phone = ?, payment_terms_days = ?, notes = ?, status = ?, updated_at = CURRENT_TIMESTAMP
		 WHERE id = ?`,
		req.Name, req.Company, req.Email, req.Phone, req.PaymentTermsDays, req.Notes, req.Status, id,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memperbarui client"})
		return
	}
	if affected, _ := res.RowsAffected(); affected == 0 {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "client tidak ditemukan"})
		return
	}
	c, err := scanClient(h.db.QueryRowContext(r.Context(), selectClientSQL+` WHERE c.id = ?`, id))
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat client"})
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"client": c})
}

func (h *Handler) Delete(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id client tidak valid"})
		return
	}
	res, err := h.db.ExecContext(r.Context(), `DELETE FROM clients WHERE id = ?`, id)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal menghapus client"})
		return
	}
	if affected, _ := res.RowsAffected(); affected == 0 {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "client tidak ditemukan"})
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}
