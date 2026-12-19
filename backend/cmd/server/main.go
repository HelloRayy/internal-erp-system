package main

import (
	"encoding/json"
	"log"
	"net/http"
	"os"

	"internal-erp/backend/internal/auth"
	"internal-erp/backend/internal/db"
	"internal-erp/backend/internal/projects"
	"internal-erp/backend/internal/schedules"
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

	authHandler := auth.NewHandler(conn, jwtSecret, apiToken)
	projectHandler := projects.NewHandler(conn)
	scheduleHandler := schedules.NewHandler(conn)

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

	mux.Handle("GET /api/v1/projects", authHandler.RequireAuth(http.HandlerFunc(projectHandler.List)))
	mux.Handle("POST /api/v1/projects", authHandler.RequireAuth(http.HandlerFunc(projectHandler.Create)))
	mux.Handle("GET /api/v1/projects/{id}", authHandler.RequireAuth(http.HandlerFunc(projectHandler.Get)))
	mux.Handle("PUT /api/v1/projects/{id}", authHandler.RequireAuth(http.HandlerFunc(projectHandler.Update)))
	mux.Handle("DELETE /api/v1/projects/{id}", authHandler.RequireAuth(http.HandlerFunc(projectHandler.Delete)))

	mux.Handle("GET /api/v1/schedules", authHandler.RequireAuth(http.HandlerFunc(scheduleHandler.List)))
	mux.Handle("POST /api/v1/schedules", authHandler.RequireAuth(http.HandlerFunc(scheduleHandler.Create)))
	mux.Handle("PATCH /api/v1/schedules/{id}", authHandler.RequireAuth(http.HandlerFunc(scheduleHandler.Patch)))
	mux.Handle("DELETE /api/v1/schedules/{id}", authHandler.RequireAuth(http.HandlerFunc(scheduleHandler.Delete)))

	addr := ":" + port
	log.Printf("Backend Mini ERP jalan di http://localhost%s (db: %s)", addr, dbPath)
	if err := http.ListenAndServe(addr, mux); err != nil {
		log.Fatal(err)
	}
}
