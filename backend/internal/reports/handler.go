package reports

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"

	"internal-erp/backend/internal/httpx"
	"strconv"
	"strings"
	"time"

	"internal-erp/backend/internal/auth"
)

type Handler struct {
	db *sql.DB
}

func NewHandler(db *sql.DB) *Handler {
	return &Handler{db: db}
}

type DailyActivity struct {
	Date          string  `json:"date"`
	ActiveSeconds int     `json:"active_seconds"`
	EarnedAmount  float64 `json:"earned_amount"`
	SessionsCount int     `json:"sessions_count"`
}

type ProjectBreakdown struct {
	ID            int64   `json:"id"`
	Code          string  `json:"code"`
	Name          string  `json:"name"`
	Color         string  `json:"color"`
	Currency      string  `json:"currency"`
	HourlyRate    float64 `json:"hourly_rate"`
	ActiveSeconds int     `json:"active_seconds"`
	EarnedAmount  float64 `json:"earned_amount"`
	BonusAmount   float64 `json:"bonus_amount"`
	TotalAmount   float64 `json:"total_amount"`
	SessionsCount int     `json:"sessions_count"`
}

func (h *Handler) DashboardSummary(w http.ResponseWriter, r *http.Request) {
	rangeKey := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("range")))
	if rangeKey == "" {
		rangeKey = "7d"
	}

	var sinceExpr string
	switch rangeKey {
	case "today":
		sinceExpr = time.Now().UTC().Format("2006-01-02") + " 00:00:00"
	case "7d":
		sinceExpr = time.Now().UTC().AddDate(0, 0, -6).Format("2006-01-02") + " 00:00:00"
	case "30d":
		sinceExpr = time.Now().UTC().AddDate(0, 0, -29).Format("2006-01-02") + " 00:00:00"
	case "all":
		sinceExpr = ""
	default:
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "range harus today, 7d, 30d, atau all"})
		return
	}

	var totalEarnings, totalBonuses float64
	var totalSeconds, totalSessions int

	if sinceExpr == "" {
		_ = h.db.QueryRowContext(
			r.Context(),
			`SELECT COALESCE(SUM(earned_amount), 0), COALESCE(SUM(active_seconds), 0), COUNT(*)
			 FROM work_sessions WHERE ended_at IS NOT NULL`,
		).Scan(&totalEarnings, &totalSeconds, &totalSessions)
		_ = h.db.QueryRowContext(
			r.Context(),
			`SELECT COALESCE(SUM(amount), 0) FROM milestone_bonuses`,
		).Scan(&totalBonuses)
	} else {
		_ = h.db.QueryRowContext(
			r.Context(),
			`SELECT COALESCE(SUM(earned_amount), 0), COALESCE(SUM(active_seconds), 0), COUNT(*)
			 FROM work_sessions WHERE ended_at IS NOT NULL AND started_at >= ?`,
			sinceExpr,
		).Scan(&totalEarnings, &totalSeconds, &totalSessions)
		_ = h.db.QueryRowContext(
			r.Context(),
			`SELECT COALESCE(SUM(amount), 0) FROM milestone_bonuses WHERE awarded_at >= ?`,
			sinceExpr,
		).Scan(&totalBonuses)
	}

	// Daily activity aggregation
	daily := make([]DailyActivity, 0)
	var dRows *sql.Rows
	var err error
	if sinceExpr == "" {
		dRows, err = h.db.QueryContext(
			r.Context(),
			`SELECT substr(started_at, 1, 10) AS d,
			        COALESCE(SUM(active_seconds), 0),
			        COALESCE(SUM(earned_amount), 0),
			        COUNT(*)
			 FROM work_sessions
			 WHERE ended_at IS NOT NULL
			 GROUP BY d
			 ORDER BY d ASC`,
		)
	} else {
		dRows, err = h.db.QueryContext(
			r.Context(),
			`SELECT substr(started_at, 1, 10) AS d,
			        COALESCE(SUM(active_seconds), 0),
			        COALESCE(SUM(earned_amount), 0),
			        COUNT(*)
			 FROM work_sessions
			 WHERE ended_at IS NOT NULL AND started_at >= ?
			 GROUP BY d
			 ORDER BY d ASC`,
			sinceExpr,
		)
	}
	if err == nil {
		defer func() { _ = dRows.Close() }()
		for dRows.Next() {
			var item DailyActivity
			if err := dRows.Scan(&item.Date, &item.ActiveSeconds, &item.EarnedAmount, &item.SessionsCount); err == nil {
				daily = append(daily, item)
			}
		}
	}

	// Breakdown per project (read project list first & close rows before nested queries
	// to avoid deadlocking SQLite's MaxOpenConns(1) pool).
	rawProjects := make([]ProjectBreakdown, 0)
	pRows, err := h.db.QueryContext(
		r.Context(),
		`SELECT id, code, name, color, currency, hourly_rate FROM projects ORDER BY id DESC`,
	)
	if err == nil {
		for pRows.Next() {
			var pb ProjectBreakdown
			if err := pRows.Scan(&pb.ID, &pb.Code, &pb.Name, &pb.Color, &pb.Currency, &pb.HourlyRate); err == nil {
				rawProjects = append(rawProjects, pb)
			}
		}
		_ = pRows.Close()
	}

	breakdown := make([]ProjectBreakdown, 0, len(rawProjects))
	for _, pb := range rawProjects {
		if sinceExpr == "" {
			_ = h.db.QueryRowContext(
				r.Context(),
				`SELECT COALESCE(SUM(active_seconds), 0), COALESCE(SUM(earned_amount), 0), COUNT(*)
				 FROM work_sessions WHERE project_id = ? AND ended_at IS NOT NULL`,
				pb.ID,
			).Scan(&pb.ActiveSeconds, &pb.EarnedAmount, &pb.SessionsCount)
			_ = h.db.QueryRowContext(
				r.Context(),
				`SELECT COALESCE(SUM(amount), 0) FROM milestone_bonuses WHERE project_id = ?`,
				pb.ID,
			).Scan(&pb.BonusAmount)
		} else {
			_ = h.db.QueryRowContext(
				r.Context(),
				`SELECT COALESCE(SUM(active_seconds), 0), COALESCE(SUM(earned_amount), 0), COUNT(*)
				 FROM work_sessions WHERE project_id = ? AND ended_at IS NOT NULL AND started_at >= ?`,
				pb.ID, sinceExpr,
			).Scan(&pb.ActiveSeconds, &pb.EarnedAmount, &pb.SessionsCount)
			_ = h.db.QueryRowContext(
				r.Context(),
				`SELECT COALESCE(SUM(amount), 0) FROM milestone_bonuses WHERE project_id = ? AND awarded_at >= ?`,
				pb.ID, sinceExpr,
			).Scan(&pb.BonusAmount)
		}
		pb.TotalAmount = pb.EarnedAmount + pb.BonusAmount
		if pb.SessionsCount > 0 || pb.BonusAmount > 0 || rangeKey == "all" {
			breakdown = append(breakdown, pb)
		}
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"range":                rangeKey,
		"total_earnings":       totalEarnings,
		"total_bonuses":        totalBonuses,
		"grand_total":          totalEarnings + totalBonuses,
		"total_active_seconds": totalSeconds,
		"total_sessions":       totalSessions,
		"daily_activity":       daily,
		"project_breakdown":    breakdown,
	})
}

type SessionRow struct {
	ID                 int64      `json:"id"`
	StartedAt          time.Time  `json:"started_at"`
	EndedAt            *time.Time `json:"ended_at"`
	EndReason          string     `json:"end_reason"`
	HourlyRateSnapshot float64    `json:"hourly_rate_snapshot"`
	ActiveSeconds      int        `json:"active_seconds"`
	EarnedAmount       float64    `json:"earned_amount"`
	KeystrokeCount     int        `json:"keystroke_count"`
	MouseClicksCount   int        `json:"mouse_clicks_count"`
	FileChangesCount   int        `json:"file_changes_count"`
	GitCommitsCount    int        `json:"git_commits_count"`
	ClosingNote        string     `json:"closing_note"`
}

type BonusRow struct {
	ID        int64     `json:"id"`
	ProjectID int64     `json:"project_id"`
	Title     string    `json:"title"`
	Amount    float64   `json:"amount"`
	Currency  string    `json:"currency"`
	AwardedAt time.Time `json:"awarded_at"`
	Note      string    `json:"note"`
}

func (h *Handler) ProjectReport(w http.ResponseWriter, r *http.Request) {
	projectID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || projectID <= 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id project tidak valid"})
		return
	}

	var proj struct {
		ID          int64   `json:"id"`
		Code        string  `json:"code"`
		Name        string  `json:"name"`
		Currency    string  `json:"currency"`
		HourlyRate  float64 `json:"hourly_rate"`
		BudgetHours float64 `json:"budget_hours"`
		Status      string  `json:"status"`
	}
	err = h.db.QueryRowContext(
		r.Context(),
		`SELECT id, code, name, currency, hourly_rate, budget_hours, status FROM projects WHERE id = ?`,
		projectID,
	).Scan(&proj.ID, &proj.Code, &proj.Name, &proj.Currency, &proj.HourlyRate, &proj.BudgetHours, &proj.Status)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "project tidak ditemukan"})
			return
		}
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat project"})
		return
	}

	from := strings.TrimSpace(r.URL.Query().Get("from"))
	to := strings.TrimSpace(r.URL.Query().Get("to"))

	query := `SELECT ws.id, ws.started_at, ws.ended_at, COALESCE(ws.end_reason, 'manual'),
	                 ws.hourly_rate_snapshot, ws.active_seconds, ws.earned_amount, ws.closing_note,
	                 COALESCE((SELECT SUM(keystroke_count) FROM activity_logs WHERE session_id = ws.id), 0),
	                 COALESCE((SELECT SUM(mouse_clicks_count) FROM activity_logs WHERE session_id = ws.id), 0),
	                 COALESCE((SELECT SUM(file_changes_count) FROM activity_logs WHERE session_id = ws.id), 0),
	                 COALESCE((SELECT SUM(git_commits_count) FROM activity_logs WHERE session_id = ws.id), 0)
	          FROM work_sessions ws
	          WHERE ws.project_id = ? AND ws.ended_at IS NOT NULL`
	args := []any{projectID}
	if from != "" {
		query += ` AND substr(ws.started_at, 1, 10) >= ?`
		args = append(args, from)
	}
	if to != "" {
		query += ` AND substr(ws.started_at, 1, 10) <= ?`
		args = append(args, to)
	}
	query += ` ORDER BY ws.started_at DESC`

	rows, err := h.db.QueryContext(r.Context(), query, args...)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat riwayat sesi"})
		return
	}
	defer func() { _ = rows.Close() }()

	sessionsList := make([]SessionRow, 0)
	var totalSeconds int
	var subtotal float64
	for rows.Next() {
		var sr SessionRow
		var endedAt sql.NullTime
		if err := rows.Scan(
			&sr.ID, &sr.StartedAt, &endedAt, &sr.EndReason,
			&sr.HourlyRateSnapshot, &sr.ActiveSeconds, &sr.EarnedAmount, &sr.ClosingNote,
			&sr.KeystrokeCount, &sr.MouseClicksCount, &sr.FileChangesCount, &sr.GitCommitsCount,
		); err != nil {
			continue
		}
		if endedAt.Valid {
			v := endedAt.Time
			sr.EndedAt = &v
		}
		totalSeconds += sr.ActiveSeconds
		subtotal += sr.EarnedAmount
		sessionsList = append(sessionsList, sr)
	}

	bQuery := `SELECT id, project_id, title, amount, currency, awarded_at, note
	           FROM milestone_bonuses WHERE project_id = ?`
	bArgs := []any{projectID}
	if from != "" {
		bQuery += ` AND substr(awarded_at, 1, 10) >= ?`
		bArgs = append(bArgs, from)
	}
	if to != "" {
		bQuery += ` AND substr(awarded_at, 1, 10) <= ?`
		bArgs = append(bArgs, to)
	}
	bQuery += ` ORDER BY awarded_at DESC`

	bRows, err := h.db.QueryContext(r.Context(), bQuery, bArgs...)
	bonusesList := make([]BonusRow, 0)
	var bonusTotal float64
	if err == nil {
		defer func() { _ = bRows.Close() }()
		for bRows.Next() {
			var br BonusRow
			if err := bRows.Scan(&br.ID, &br.ProjectID, &br.Title, &br.Amount, &br.Currency, &br.AwardedAt, &br.Note); err == nil {
				bonusTotal += br.Amount
				bonusesList = append(bonusesList, br)
			}
		}
	}

	expensesList := make([]ExpenseRow, 0)
	var expenseTotal float64
	eQuery := `SELECT id, project_id, title, amount, currency, incurred_at, note
	           FROM project_expenses WHERE project_id = ?`
	eArgs := []any{projectID}
	if from != "" {
		eQuery += ` AND substr(incurred_at, 1, 10) >= ?`
		eArgs = append(eArgs, from)
	}
	if to != "" {
		eQuery += ` AND substr(incurred_at, 1, 10) <= ?`
		eArgs = append(eArgs, to)
	}
	eQuery += ` ORDER BY incurred_at DESC`
	if eRows, err := h.db.QueryContext(r.Context(), eQuery, eArgs...); err == nil {
		for eRows.Next() {
			var er ExpenseRow
			if err := eRows.Scan(&er.ID, &er.ProjectID, &er.Title, &er.Amount, &er.Currency, &er.IncurredAt, &er.Note); err == nil {
				expenseTotal += er.Amount
				expensesList = append(expensesList, er)
			}
		}
		_ = eRows.Close()
	}

	invoicesList := make([]InvoiceRow, 0)
	if iRows, err := h.db.QueryContext(
		r.Context(),
		`SELECT id, project_id, label, period_from, period_to, total_amount, currency, status, created_at
		 FROM project_invoices WHERE project_id = ? ORDER BY id DESC`,
		projectID,
	); err == nil {
		for iRows.Next() {
			var ir InvoiceRow
			if err := iRows.Scan(&ir.ID, &ir.ProjectID, &ir.Label, &ir.PeriodFrom, &ir.PeriodTo, &ir.TotalAmount, &ir.Currency, &ir.Status, &ir.CreatedAt); err == nil {
				invoicesList = append(invoicesList, ir)
			}
		}
		_ = iRows.Close()
	}

	var employeeName string
	if user, ok := auth.UserFromContext(r.Context()); ok {
		employeeName = user.Name
	}

	grandTotal := subtotal + bonusTotal
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"employee_name":        employeeName,
		"project":              proj,
		"from":                 from,
		"to":                   to,
		"sessions":             sessionsList,
		"bonuses":              bonusesList,
		"expenses":             expensesList,
		"invoices":             invoicesList,
		"total_active_seconds": totalSeconds,
		"subtotal":             subtotal,
		"bonus_total":          bonusTotal,
		"expense_total":        expenseTotal,
		"grand_total":          grandTotal,
		"net_total":            grandTotal - expenseTotal,
	})
}

type bonusRequest struct {
	Title    string  `json:"title"`
	Amount   float64 `json:"amount"`
	Currency string  `json:"currency"`
	Note     string  `json:"note"`
}

func (h *Handler) CreateBonus(w http.ResponseWriter, r *http.Request) {
	projectID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || projectID <= 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id project tidak valid"})
		return
	}

	var req bonusRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}
	req.Title = strings.TrimSpace(req.Title)
	req.Currency = strings.ToUpper(strings.TrimSpace(req.Currency))
	req.Note = strings.TrimSpace(req.Note)
	if req.Title == "" || req.Amount <= 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "judul bonus wajib diisi dan nominal harus > 0"})
		return
	}
	if req.Currency == "" {
		req.Currency = "IDR"
	}

	res, err := h.db.ExecContext(
		r.Context(),
		`INSERT INTO milestone_bonuses (project_id, title, amount, currency, note) VALUES (?, ?, ?, ?, ?)`,
		projectID, req.Title, req.Amount, req.Currency, req.Note,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "gagal menambahkan bonus milestone"})
		return
	}
	id, _ := res.LastInsertId()
	httpx.WriteJSON(w, http.StatusCreated, map[string]any{"id": id, "status": "created"})
}

func (h *Handler) DeleteBonus(w http.ResponseWriter, r *http.Request) {
	projectID, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	bonusID, err2 := strconv.ParseInt(r.PathValue("bonusId"), 10, 64)
	if err != nil || err2 != nil || projectID <= 0 || bonusID <= 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "id tidak valid"})
		return
	}

	res, err := h.db.ExecContext(
		r.Context(),
		`DELETE FROM milestone_bonuses WHERE id = ? AND project_id = ?`,
		bonusID, projectID,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal menghapus bonus"})
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "bonus tidak ditemukan"})
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}
