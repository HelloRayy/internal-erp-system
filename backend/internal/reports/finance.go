package reports

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"internal-erp/backend/internal/httpx"
)

type ExpenseRow struct {
	ID         int64     `json:"id"`
	ProjectID  int64     `json:"project_id"`
	Title      string    `json:"title"`
	Amount     float64   `json:"amount"`
	Currency   string    `json:"currency"`
	IncurredAt time.Time `json:"incurred_at"`
	Note       string    `json:"note"`
}

type InvoiceRow struct {
	ID          int64     `json:"id"`
	ProjectID   int64     `json:"project_id"`
	Label       string    `json:"label"`
	PeriodFrom  string    `json:"period_from"`
	PeriodTo    string    `json:"period_to"`
	TotalAmount float64   `json:"total_amount"`
	Currency    string    `json:"currency"`
	Status      string    `json:"status"`
	CreatedAt   time.Time `json:"created_at"`
}

type expenseRequest struct {
	Title    string  `json:"title"`
	Amount   float64 `json:"amount"`
	Currency string  `json:"currency"`
	Note     string  `json:"note"`
}

func (h *Handler) CreateExpense(w http.ResponseWriter, r *http.Request) {
	projectID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || projectID <= 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id project tidak valid"})
		return
	}

	var req expenseRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}
	req.Title = strings.TrimSpace(req.Title)
	req.Currency = strings.ToUpper(strings.TrimSpace(req.Currency))
	req.Note = strings.TrimSpace(req.Note)
	if req.Title == "" || req.Amount <= 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "judul biaya wajib diisi dan nominal harus > 0"})
		return
	}
	if req.Currency == "" {
		req.Currency = "IDR"
	}

	res, err := h.db.ExecContext(
		r.Context(),
		`INSERT INTO project_expenses (project_id, title, amount, currency, note) VALUES (?, ?, ?, ?, ?)`,
		projectID, req.Title, req.Amount, req.Currency, req.Note,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "gagal menambahkan biaya"})
		return
	}
	id, _ := res.LastInsertId()
	httpx.WriteJSON(w, http.StatusCreated, map[string]any{"id": id, "status": "created"})
}

func (h *Handler) DeleteExpense(w http.ResponseWriter, r *http.Request) {
	projectID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	expenseID, err2 := strconv.ParseInt(r.PathValue("expenseId"), 10, 64)
	if err != nil || err2 != nil || projectID <= 0 || expenseID <= 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id tidak valid"})
		return
	}

	res, err := h.db.ExecContext(
		r.Context(),
		`DELETE FROM project_expenses WHERE id = ? AND project_id = ?`,
		expenseID, projectID,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal menghapus biaya"})
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "biaya tidak ditemukan"})
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

type invoiceRequest struct {
	Label       string  `json:"label"`
	PeriodFrom  string  `json:"period_from"`
	PeriodTo    string  `json:"period_to"`
	TotalAmount float64 `json:"total_amount"`
	Currency    string  `json:"currency"`
	Status      string  `json:"status"`
}

func (h *Handler) CreateInvoice(w http.ResponseWriter, r *http.Request) {
	projectID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || projectID <= 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id project tidak valid"})
		return
	}

	var req invoiceRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}
	req.Label = strings.TrimSpace(req.Label)
	req.Currency = strings.ToUpper(strings.TrimSpace(req.Currency))
	req.Status = strings.ToLower(strings.TrimSpace(req.Status))
	if req.Label == "" {
		req.Label = "Rekap " + time.Now().Format("2006-01-02")
	}
	if req.Currency == "" {
		req.Currency = "IDR"
	}
	if req.Status == "" {
		req.Status = "unpaid"
	}
	if !isValidInvoiceStatus(req.Status) {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "status harus unpaid, paid, atau locked"})
		return
	}

	res, err := h.db.ExecContext(
		r.Context(),
		`INSERT INTO project_invoices (project_id, label, period_from, period_to, total_amount, currency, status)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		projectID, req.Label, strings.TrimSpace(req.PeriodFrom), strings.TrimSpace(req.PeriodTo),
		req.TotalAmount, req.Currency, req.Status,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "gagal menyimpan rekap/invoice"})
		return
	}
	id, _ := res.LastInsertId()
	httpx.WriteJSON(w, http.StatusCreated, map[string]any{"id": id, "status": "created"})
}

func (h *Handler) PatchInvoice(w http.ResponseWriter, r *http.Request) {
	projectID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	invoiceID, err2 := strconv.ParseInt(r.PathValue("invoiceId"), 10, 64)
	if err != nil || err2 != nil || projectID <= 0 || invoiceID <= 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id tidak valid"})
		return
	}

	var req struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}
	status := strings.ToLower(strings.TrimSpace(req.Status))
	if !isValidInvoiceStatus(status) {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "status harus unpaid, paid, atau locked"})
		return
	}

	res, err := h.db.ExecContext(
		r.Context(),
		`UPDATE project_invoices SET status = ? WHERE id = ? AND project_id = ?`,
		status, invoiceID, projectID,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memperbarui status invoice"})
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "invoice tidak ditemukan"})
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": status})
}

func (h *Handler) DeleteInvoice(w http.ResponseWriter, r *http.Request) {
	projectID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	invoiceID, err2 := strconv.ParseInt(r.PathValue("invoiceId"), 10, 64)
	if err != nil || err2 != nil || projectID <= 0 || invoiceID <= 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id tidak valid"})
		return
	}

	res, err := h.db.ExecContext(
		r.Context(),
		`DELETE FROM project_invoices WHERE id = ? AND project_id = ?`,
		invoiceID, projectID,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal menghapus invoice"})
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "invoice tidak ditemukan"})
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

func isValidInvoiceStatus(status string) bool {
	return status == "unpaid" || status == "paid" || status == "locked"
}
