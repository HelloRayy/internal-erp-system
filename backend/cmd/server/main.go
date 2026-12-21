package main

import (
	"encoding/json"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"internal-erp/backend/internal/agy"
	"internal-erp/backend/internal/auth"
	"internal-erp/backend/internal/clients"
	"internal-erp/backend/internal/db"
	"internal-erp/backend/internal/projects"
	"internal-erp/backend/internal/reports"
	"internal-erp/backend/internal/schedules"
	"internal-erp/backend/internal/sessions"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		dbPath = "../data/erp.db"
		if _, err := os.Stat("data"); err == nil {
			dbPath = "data/erp.db"
		}
	}

	conn, err := db.Open(dbPath)
	if err != nil {
		log.Fatalf("gagal membuka database: %v", err)
	}
	defer func() { _ = conn.Close() }()

	jwtSecret, err := auth.LoadOrCreateSecret(dbPath)
	if err != nil {
		log.Fatalf("gagal memuat jwt secret: %v", err)
	}

	apiToken, err := auth.LoadOrCreateAPIToken(dbPath)
	if err != nil {
		log.Fatalf("gagal memuat api token: %v", err)
	}

	idleTimeout := 10 * time.Minute
	if raw := os.Getenv("IDLE_TIMEOUT_SECONDS"); raw != "" {
		if sec, err := strconv.Atoi(raw); err == nil && sec > 0 {
			idleTimeout = time.Duration(sec) * time.Second
		}
	}
	tracker := sessions.NewTrackerManager(conn, idleTimeout)
	tracker.ResumeActiveIfAny()
	defer tracker.Close()

	authHandler := auth.NewHandler(conn, jwtSecret, apiToken)
	clientHandler := clients.NewHandler(conn)
	projectHandler := projects.NewHandler(conn)
	scheduleHandler := schedules.NewHandler(conn)
	agyHandler := agy.NewHandler()
	sessionHandler := sessions.NewHandler(conn, tracker, agyHandler)
	reportHandler := reports.NewHandler(conn)

	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]string{
			"status":  "ok",
			"service": "internal-erp-backend",
		})
	})

	// Public auth endpoints
	mux.HandleFunc("GET /api/v1/auth/status", authHandler.Status)
	mux.HandleFunc("POST /api/v1/auth/setup", authHandler.Setup)
	mux.HandleFunc("POST /api/v1/auth/login", authHandler.Login)
	mux.HandleFunc("POST /api/v1/auth/logout", authHandler.Logout)

	// Protected API endpoints
	mux.Handle("GET /api/v1/auth/me", authHandler.RequireAuth(http.HandlerFunc(authHandler.Me)))

	mux.Handle("GET /api/v1/clients", authHandler.RequireAuth(http.HandlerFunc(clientHandler.List)))
	mux.Handle("POST /api/v1/clients", authHandler.RequireAuth(http.HandlerFunc(clientHandler.Create)))
	mux.Handle("GET /api/v1/clients/{id}", authHandler.RequireAuth(http.HandlerFunc(clientHandler.Get)))
	mux.Handle("PUT /api/v1/clients/{id}", authHandler.RequireAuth(http.HandlerFunc(clientHandler.Update)))
	mux.Handle("DELETE /api/v1/clients/{id}", authHandler.RequireAuth(http.HandlerFunc(clientHandler.Delete)))

	mux.Handle("GET /api/v1/projects", authHandler.RequireAuth(http.HandlerFunc(projectHandler.List)))
	mux.Handle("POST /api/v1/projects", authHandler.RequireAuth(http.HandlerFunc(projectHandler.Create)))
	mux.Handle("GET /api/v1/projects/{id}", authHandler.RequireAuth(http.HandlerFunc(projectHandler.Get)))
	mux.Handle("PUT /api/v1/projects/{id}", authHandler.RequireAuth(http.HandlerFunc(projectHandler.Update)))
	mux.Handle("DELETE /api/v1/projects/{id}", authHandler.RequireAuth(http.HandlerFunc(projectHandler.Delete)))
	mux.Handle("GET /api/v1/projects/{id}/git-worklog", authHandler.RequireAuth(http.HandlerFunc(projectHandler.GitWorklog)))

	mux.Handle("GET /api/v1/schedules", authHandler.RequireAuth(http.HandlerFunc(scheduleHandler.List)))
	mux.Handle("POST /api/v1/schedules", authHandler.RequireAuth(http.HandlerFunc(scheduleHandler.Create)))
	mux.Handle("PATCH /api/v1/schedules/{id}", authHandler.RequireAuth(http.HandlerFunc(scheduleHandler.Patch)))
	mux.Handle("DELETE /api/v1/schedules/{id}", authHandler.RequireAuth(http.HandlerFunc(scheduleHandler.Delete)))

	mux.Handle("GET /api/v1/sessions/active", authHandler.RequireAuth(http.HandlerFunc(sessionHandler.Active)))
	mux.Handle("POST /api/v1/sessions/clock-in", authHandler.RequireAuth(http.HandlerFunc(sessionHandler.ClockIn)))
	mux.Handle("POST /api/v1/sessions/clock-out", authHandler.RequireAuth(http.HandlerFunc(sessionHandler.ClockOut)))
	mux.Handle("POST /api/v1/sessions/heartbeat", authHandler.RequireAuth(http.HandlerFunc(sessionHandler.Heartbeat)))
	mux.Handle("POST /api/v1/sessions/manual", authHandler.RequireAuth(http.HandlerFunc(sessionHandler.CreateManual)))
	mux.Handle("PUT /api/v1/sessions/{id}", authHandler.RequireAuth(http.HandlerFunc(sessionHandler.UpdateSession)))
	mux.Handle("DELETE /api/v1/sessions/{id}", authHandler.RequireAuth(http.HandlerFunc(sessionHandler.DeleteSession)))
	mux.Handle("POST /api/v1/sessions/{id}/sync-git-worklog", authHandler.RequireAuth(http.HandlerFunc(sessionHandler.SyncGitWorklog)))
	mux.Handle("GET /api/v1/timesheets/weekly", authHandler.RequireAuth(http.HandlerFunc(sessionHandler.WeeklyTimesheet)))

	mux.Handle("GET /api/v1/dashboard/summary", authHandler.RequireAuth(http.HandlerFunc(reportHandler.DashboardSummary)))
	mux.Handle("GET /api/v1/reports/profitability", authHandler.RequireAuth(http.HandlerFunc(reportHandler.Profitability)))
	mux.Handle("GET /api/v1/reports/projects/{id}", authHandler.RequireAuth(http.HandlerFunc(reportHandler.ProjectReport)))
	mux.Handle("POST /api/v1/projects/{id}/bonuses", authHandler.RequireAuth(http.HandlerFunc(reportHandler.CreateBonus)))
	mux.Handle("DELETE /api/v1/projects/{id}/bonuses/{bonusId}", authHandler.RequireAuth(http.HandlerFunc(reportHandler.DeleteBonus)))
	mux.Handle("POST /api/v1/projects/{id}/expenses", authHandler.RequireAuth(http.HandlerFunc(reportHandler.CreateExpense)))
	mux.Handle("DELETE /api/v1/projects/{id}/expenses/{expenseId}", authHandler.RequireAuth(http.HandlerFunc(reportHandler.DeleteExpense)))
	mux.Handle("POST /api/v1/projects/{id}/invoices", authHandler.RequireAuth(http.HandlerFunc(reportHandler.CreateInvoice)))
	mux.Handle("PATCH /api/v1/projects/{id}/invoices/{invoiceId}", authHandler.RequireAuth(http.HandlerFunc(reportHandler.PatchInvoice)))
	mux.Handle("DELETE /api/v1/projects/{id}/invoices/{invoiceId}", authHandler.RequireAuth(http.HandlerFunc(reportHandler.DeleteInvoice)))
	mux.Handle("GET /api/v1/agy/usage", authHandler.RequireAuth(http.HandlerFunc(agyHandler.Usage)))

	if os.Getenv("SERVE_STATIC") != "0" {
		if distDir := findFrontendDist(); distDir != "" {
			fsHandler := http.FileServer(http.Dir(distDir))
			mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
				if strings.HasPrefix(r.URL.Path, "/api/") {
					http.NotFound(w, r)
					return
				}
				cleaned := filepath.Clean(strings.TrimPrefix(r.URL.Path, "/"))
				target := filepath.Join(distDir, cleaned)
				if cleaned != "." && cleaned != "" {
					if info, err := os.Stat(target); err == nil && !info.IsDir() {
						fsHandler.ServeHTTP(w, r)
						return
					}
				}
				http.ServeFile(w, r, filepath.Join(distDir, "index.html"))
			})
			log.Printf("serving frontend statis dari %s", distDir)
		}
	}

	addr := ":" + port
	log.Printf("Backend Mini ERP jalan di http://localhost%s (db: %s)", addr, dbPath)
	if err := http.ListenAndServe(addr, mux); err != nil {
		log.Fatal(err)
	}
}

func findFrontendDist() string {
	candidates := []string{
		os.Getenv("FRONTEND_DIST"),
		"frontend/dist",
		"../frontend/dist",
		"../../frontend/dist",
	}
	for _, dir := range candidates {
		if strings.TrimSpace(dir) == "" {
			continue
		}
		if info, err := os.Stat(filepath.Join(dir, "index.html")); err == nil && !info.IsDir() {
			return dir
		}
	}
	return ""
}
