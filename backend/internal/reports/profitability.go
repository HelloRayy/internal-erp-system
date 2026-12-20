package reports

import (
	"net/http"
	"strings"
	"time"

	"internal-erp/backend/internal/httpx"
)

type ProjectProfitability struct {
	ProjectID            int64    `json:"project_id"`
	Code                 string   `json:"code"`
	Name                 string   `json:"name"`
	ClientName           string   `json:"client_name"`
	Color                string   `json:"color"`
	Status               string   `json:"status"`
	ContractType         string   `json:"contract_type"`
	Currency             string   `json:"currency"`
	DueDate              string   `json:"due_date"`
	HourlyRate           float64  `json:"hourly_rate"`
	BudgetHours          float64  `json:"budget_hours"`
	UsedHours            float64  `json:"used_hours"`
	BudgetUsedPct        float64  `json:"budget_used_pct"`
	HourlyEarned         float64  `json:"hourly_earned"`
	BonusAmount          float64  `json:"bonus_amount"`
	RecognizedRevenue    float64  `json:"recognized_revenue"`
	TotalExpenses        float64  `json:"total_expenses"`
	NetProfit            float64  `json:"net_profit"`
	ProfitMarginPct      float64  `json:"profit_margin_pct"`
	EffectiveHourlyRate  float64  `json:"effective_hourly_rate"`
	BurnAlert            string   `json:"burn_alert"`
	Alerts               []string `json:"alerts"`
}

func (h *Handler) Profitability(w http.ResponseWriter, r *http.Request) {
	statusFilter := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("status")))
	query := `
SELECT p.id, p.code, p.name, COALESCE(c.name, ''), p.color, p.status, p.contract_type, p.currency, p.due_date,
       p.hourly_rate, p.fixed_price, p.retainer_monthly_fee, p.budget_hours,
       COALESCE((SELECT SUM(active_seconds) FROM work_sessions WHERE project_id = p.id AND ended_at IS NOT NULL), 0) / 3600.0,
       COALESCE((SELECT SUM(earned_amount) FROM work_sessions WHERE project_id = p.id AND ended_at IS NOT NULL), 0),
       COALESCE((SELECT SUM(amount) FROM milestone_bonuses WHERE project_id = p.id), 0),
       COALESCE((SELECT SUM(amount) FROM project_expenses WHERE project_id = p.id), 0)
FROM projects p
LEFT JOIN clients c ON c.id = p.client_id`

	var args []any
	if statusFilter != "" && statusFilter != "all" {
		query += ` WHERE p.status = ?`
		args = append(args, statusFilter)
	}
	query += ` ORDER BY CASE p.status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END, p.id DESC`

	rows, err := h.db.QueryContext(r.Context(), query, args...)
	if err != nil {
		httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal memuat analisa profitabilitas"})
		return
	}
	defer func() { _ = rows.Close() }()

	today := time.Now().UTC().Truncate(24 * time.Hour)
	items := make([]ProjectProfitability, 0)
	var totalRevenue, totalExpenses, totalNetProfit float64
	var alertCount int

	for rows.Next() {
		var p ProjectProfitability
		var fixedPrice, retainerFee float64
		if err := rows.Scan(
			&p.ProjectID, &p.Code, &p.Name, &p.ClientName, &p.Color, &p.Status, &p.ContractType, &p.Currency, &p.DueDate,
			&p.HourlyRate, &fixedPrice, &retainerFee, &p.BudgetHours,
			&p.UsedHours, &p.HourlyEarned, &p.BonusAmount, &p.TotalExpenses,
		); err != nil {
			httpx.WriteJSON(w, http.StatusInternalServerError, map[string]string{"error": "gagal membaca data profitabilitas"})
			return
		}

		switch p.ContractType {
		case "fixed":
			if fixedPrice > 0 {
				p.RecognizedRevenue = fixedPrice + p.BonusAmount
			} else {
				p.RecognizedRevenue = p.HourlyEarned + p.BonusAmount
			}
		case "retainer":
			if retainerFee > 0 {
				p.RecognizedRevenue = retainerFee + p.BonusAmount
			} else {
				p.RecognizedRevenue = p.HourlyEarned + p.BonusAmount
			}
		default:
			p.RecognizedRevenue = p.HourlyEarned + p.BonusAmount
		}

		p.NetProfit = p.RecognizedRevenue - p.TotalExpenses
		if p.RecognizedRevenue > 0 {
			p.ProfitMarginPct = (p.NetProfit / p.RecognizedRevenue) * 100
		}
		if p.UsedHours > 0 {
			p.EffectiveHourlyRate = p.NetProfit / p.UsedHours
		}

		p.BurnAlert = "ok"
		p.Alerts = make([]string, 0)

		if p.BudgetHours > 0 {
			p.BudgetUsedPct = (p.UsedHours / p.BudgetHours) * 100
			if p.BudgetUsedPct >= 100 {
				p.BurnAlert = "over"
				p.Alerts = append(p.Alerts, "Budget jam terlampaui (>=100%)")
			} else if p.BudgetUsedPct >= 80 {
				p.BurnAlert = "warning"
				p.Alerts = append(p.Alerts, "Budget jam sudah >=80%")
			}
		}

		if p.DueDate != "" && p.Status == "active" {
			if due, err := time.Parse("2006-01-02", p.DueDate); err == nil {
				daysLeft := int(due.Sub(today).Hours() / 24)
				if daysLeft < 0 {
					p.BurnAlert = "over"
					p.Alerts = append(p.Alerts, "Melewati due date")
				} else if daysLeft <= 3 {
					if p.BurnAlert == "ok" {
						p.BurnAlert = "warning"
					}
					p.Alerts = append(p.Alerts, "Due date <= 3 hari lagi")
				}
			}
		}

		if p.BurnAlert != "ok" {
			alertCount++
		}
		totalRevenue += p.RecognizedRevenue
		totalExpenses += p.TotalExpenses
		totalNetProfit += p.NetProfit
		items = append(items, p)
	}

	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"projects": items,
		"summary": map[string]any{
			"total_revenue":    totalRevenue,
			"total_expenses":   totalExpenses,
			"total_net_profit": totalNetProfit,
			"alert_count":      alertCount,
		},
	})
}
