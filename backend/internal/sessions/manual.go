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
)

type manualSessionRequest struct {
	ProjectID       int64    `json:"project_id"`
	ScheduleID      *int64   `json:"schedule_id"`
	StartedAt       string   `json:"started_at"`
	EndedAt         string   `json:"ended_at"`
	DurationMinutes int      `json:"duration_minutes"`
	HourlyRate      *float64 `json:"hourly_rate"`
	ClosingNote     string   `json:"closing_note"`
}

type ManualSession struct {
	ID                 int64     `json:"id"`
	UserID             int64     `json:"user_id"`
	ProjectID          int64     `json:"project_id"`
	ProjectCode        string    `json:"project_code"`
	ProjectName        string    `json:"project_name"`
	ScheduleID         *int64    `json:"schedule_id"`
	HourlyRateSnapshot float64   `json:"hourly_rate_snapshot"`
	StartedAt          time.Time `json:"started_at"`
	EndedAt            time.Time `json:"ended_at"`
	ActiveSeconds      int       `json:"active_seconds"`
	EarnedAmount       float64   `json:"earned_amount"`
	ClosingNote        string    `json:"closing_note"`
	IsManual           bool      `json:"is_manual"`
}

func parseFlexibleTime(raw string) (time.Time, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return time.Time{}, errors.New("empty time")
	}
	layouts := []string{
		time.RFC3339,
		"2006-01-02T15:04:05",
		"2006-01-02T15:04",
		"2006-01-02 15:04:05",
		"2006-01-02 15:04",
	}
	for _, layout := range layouts {
		if t, err := time.Parse(layout, raw); err == nil {
			return t.UTC(), nil
		}
	}
	return time.Time{}, errors.New("format waktu tidak valid (gunakan RFC3339 atau YYYY-MM-DD HH:MM)")
}

func resolveSessionTimes(startedRaw, endedRaw string, durationMin int) (time.Time, time.Time, int, error) {
	start, err := parseFlexibleTime(startedRaw)
	if err != nil {
		return time.Time{}, time.Time{}, 0, errors.New("started_at tidak valid")
	}

	var end time.Time
	if strings.TrimSpace(endedRaw) != "" {
		end, err = parseFlexibleTime(endedRaw)
		if err != nil {
			return time.Time{}, time.Time{}, 0, errors.New("ended_at tidak valid")
		}
	} else if durationMin > 0 {
		end = start.Add(time.Duration(durationMin) * time.Minute)
	} else {
		return time.Time{}, time.Time{}, 0, errors.New("isi ended_at atau duration_minutes > 0")
	}

	activeSeconds := int(end.Sub(start).Seconds())
	if activeSeconds <= 0 {
		return time.Time{}, time.Time{}, 0, errors.New("ended_at harus lebih besar dari started_at")
	}
	return start, end, activeSeconds, nil
}

func (h *Handler) CreateManual(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	var req manualSessionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}
	if req.ProjectID <= 0 {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "project_id wajib diisi"})
		return
	}

	start, end, activeSeconds, err := resolveSessionTimes(req.StartedAt, req.EndedAt, req.DurationMinutes)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}

	var projRate float64
	var projCode, projName string
	err = h.db.QueryRowContext(
		r.Context(),
		`SELECT hourly_rate, code, name FROM projects WHERE id = ?`,
		req.ProjectID,
	).Scan(&projRate, &projCode, &projName)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "project tidak ditemukan"})
			return
		}
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memeriksa project"})
		return
	}

	rate := projRate
	if req.HourlyRate != nil {
		if *req.HourlyRate < 0 {
			httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "hourly_rate tidak boleh negatif"})
			return
		}
		rate = *req.HourlyRate
	}
	earned := (float64(activeSeconds) / 3600.0) * rate
	note := strings.TrimSpace(req.ClosingNote)

	res, err := h.db.ExecContext(
		r.Context(),
		`INSERT INTO work_sessions (user_id, project_id, schedule_id, hourly_rate_snapshot, started_at, last_activity_at, ended_at, end_reason, active_seconds, earned_amount, closing_note, is_manual)
		 VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?, 1)`,
		user.ID, req.ProjectID, req.ScheduleID, rate, start, end, end, activeSeconds, earned, note,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal menyimpan sesi manual"})
		return
	}
	id, _ := res.LastInsertId()

	httpx.WriteJSON(w, http.StatusCreated, map[string]any{
		"session": ManualSession{
			ID:                 id,
			UserID:             user.ID,
			ProjectID:          req.ProjectID,
			ProjectCode:        projCode,
			ProjectName:        projName,
			ScheduleID:         req.ScheduleID,
			HourlyRateSnapshot: rate,
			StartedAt:          start,
			EndedAt:            end,
			ActiveSeconds:      activeSeconds,
			EarnedAmount:       earned,
			ClosingNote:        note,
			IsManual:           true,
		},
	})
}

func (h *Handler) UpdateSession(w http.ResponseWriter, r *http.Request) {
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

	var existingProjectID int64
	var existingRate float64
	var endedAt sql.NullTime
	err = h.db.QueryRowContext(
		r.Context(),
		`SELECT project_id, hourly_rate_snapshot, ended_at FROM work_sessions WHERE id = ? AND user_id = ?`,
		id, user.ID,
	).Scan(&existingProjectID, &existingRate, &endedAt)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "sesi tidak ditemukan"})
			return
		}
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat sesi"})
		return
	}
	if !endedAt.Valid {
		httpx.WriteJSON(w, http.StatusConflict, map[string]string{"error": "sesi masih aktif, clock-out dulu sebelum edit"})
		return
	}

	var req manualSessionRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "format request tidak valid"})
		return
	}
	projectID := existingProjectID
	if req.ProjectID > 0 {
		projectID = req.ProjectID
	}

	start, end, activeSeconds, err := resolveSessionTimes(req.StartedAt, req.EndedAt, req.DurationMinutes)
	if err != nil {
		httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}

	rate := existingRate
	if req.HourlyRate != nil {
		if *req.HourlyRate < 0 {
			httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "hourly_rate tidak boleh negatif"})
			return
		}
		rate = *req.HourlyRate
	}
	earned := (float64(activeSeconds) / 3600.0) * rate
	note := strings.TrimSpace(req.ClosingNote)

	_, err = h.db.ExecContext(
		r.Context(),
		`UPDATE work_sessions
		 SET project_id = ?, schedule_id = ?, hourly_rate_snapshot = ?, started_at = ?, last_activity_at = ?, ended_at = ?, active_seconds = ?, earned_amount = ?, closing_note = ?
		 WHERE id = ? AND user_id = ?`,
		projectID, req.ScheduleID, rate, start, end, end, activeSeconds, earned, note, id, user.ID,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memperbarui sesi"})
		return
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"status":         "updated",
		"id":             id,
		"active_seconds": activeSeconds,
		"earned_amount":  earned,
	})
}

func (h *Handler) DeleteSession(w http.ResponseWriter, r *http.Request) {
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

	res, err := h.db.ExecContext(
		r.Context(),
		`DELETE FROM work_sessions WHERE id = ? AND user_id = ? AND ended_at IS NOT NULL`,
		id, user.ID,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal menghapus sesi"})
		return
	}
	if affected, _ := res.RowsAffected(); affected == 0 {
		httpx.WriteJSON(w, http.StatusNotFound, map[string]string{"error": "sesi tidak ditemukan atau masih aktif"})
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

type TimesheetDay struct {
	Date          string  `json:"date"`
	ActiveSeconds int     `json:"active_seconds"`
	EarnedAmount  float64 `json:"earned_amount"`
	SessionsCount int     `json:"sessions_count"`
}

type TimesheetProjectRow struct {
	ProjectID    int64          `json:"project_id"`
	ProjectCode  string         `json:"project_code"`
	ProjectName  string         `json:"project_name"`
	ProjectColor string         `json:"project_color"`
	Currency     string         `json:"currency"`
	Days         []TimesheetDay `json:"days"`
	TotalSeconds int            `json:"total_seconds"`
	TotalEarned  float64        `json:"total_earned"`
}

func (h *Handler) WeeklyTimesheet(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		httpx.WriteJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}

	weekStartRaw := strings.TrimSpace(r.URL.Query().Get("week_start"))
	var weekStart time.Time
	if weekStartRaw == "" {
		now := time.Now().UTC()
		offset := (int(now.Weekday()) + 6) % 7 // Monday = 0
		weekStart = time.Date(now.Year(), now.Month(), now.Day()-offset, 0, 0, 0, 0, time.UTC)
	} else {
		parsed, err := time.Parse("2006-01-02", weekStartRaw)
		if err != nil {
			httpx.WriteJSON(w, http.StatusBadRequest, map[string]string{"error": "week_start harus berformat YYYY-MM-DD"})
			return
		}
		weekStart = parsed.UTC()
	}

	dates := make([]string, 7)
	dateIdx := make(map[string]int, 7)
	for i := 0; i < 7; i++ {
		d := weekStart.AddDate(0, 0, i).Format("2006-01-02")
		dates[i] = d
		dateIdx[d] = i
	}
	weekEnd := dates[6]

	rows, err := h.db.QueryContext(
		r.Context(),
		`SELECT p.id, p.code, p.name, p.color, p.currency,
		        substr(ws.started_at, 1, 10) AS d,
		        COALESCE(SUM(ws.active_seconds), 0),
		        COALESCE(SUM(ws.earned_amount), 0),
		        COUNT(*)
		 FROM work_sessions ws
		 JOIN projects p ON p.id = ws.project_id
		 WHERE ws.user_id = ? AND ws.ended_at IS NOT NULL
		   AND substr(ws.started_at, 1, 10) >= ? AND substr(ws.started_at, 1, 10) <= ?
		 GROUP BY p.id, d
		 ORDER BY p.name ASC, d ASC`,
		user.ID, dates[0], weekEnd,
	)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat timesheet mingguan"})
		return
	}
	defer func() { _ = rows.Close() }()

	rowMap := make(map[int64]*TimesheetProjectRow)
	order := make([]int64, 0)
	dailyTotals := make([]TimesheetDay, 7)
	for i, d := range dates {
		dailyTotals[i].Date = d
	}

	var grandSeconds int
	var grandEarned float64

	for rows.Next() {
		var pid int64
		var code, name, color, currency, dateStr string
		var sec, cnt int
		var earned float64
		if err := rows.Scan(&pid, &code, &name, &color, &currency, &dateStr, &sec, &earned, &cnt); err != nil {
			httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal membaca timesheet"})
			return
		}
		pr, exists := rowMap[pid]
		if !exists {
			days := make([]TimesheetDay, 7)
			for i, d := range dates {
				days[i].Date = d
			}
			pr = &TimesheetProjectRow{
				ProjectID:    pid,
				ProjectCode:  code,
				ProjectName:  name,
				ProjectColor: color,
				Currency:     currency,
				Days:         days,
			}
			rowMap[pid] = pr
			order = append(order, pid)
		}
		if idx, ok := dateIdx[dateStr]; ok {
			pr.Days[idx].ActiveSeconds += sec
			pr.Days[idx].EarnedAmount += earned
			pr.Days[idx].SessionsCount += cnt
			dailyTotals[idx].ActiveSeconds += sec
			dailyTotals[idx].EarnedAmount += earned
			dailyTotals[idx].SessionsCount += cnt
		}
		pr.TotalSeconds += sec
		pr.TotalEarned += earned
		grandSeconds += sec
		grandEarned += earned
	}

	projectRows := make([]TimesheetProjectRow, 0, len(order))
	for _, pid := range order {
		projectRows = append(projectRows, *rowMap[pid])
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"week_start":          dates[0],
		"week_end":            weekEnd,
		"dates":               dates,
		"projects":            projectRows,
		"daily_totals":        dailyTotals,
		"grand_total_seconds": grandSeconds,
		"grand_total_earned":  grandEarned,
	})
}
