package agy

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"sync"
	"time"

	"internal-erp/backend/internal/httpx"
)

type Bucket struct {
	ID                string  `json:"id"`
	Name              string  `json:"name"`
	Description       string  `json:"description,omitempty"`
	Window            string  `json:"window"`
	RemainingFraction float64 `json:"remaining_fraction"`
	ResetTime         string  `json:"reset_time,omitempty"`
}

type Group struct {
	Name        string   `json:"name"`
	Description string   `json:"description,omitempty"`
	Buckets     []Bucket `json:"buckets"`
}

type UsageResponse struct {
	Available bool    `json:"available"`
	FetchedAt string  `json:"fetched_at"`
	Groups    []Group `json:"groups"`
	Error     string  `json:"error,omitempty"`
}

type rawAgyUsage struct {
	Status  string `json:"status"`
	Command struct {
		Name string `json:"name"`
		Data struct {
			Groups []Group `json:"groups"`
		} `json:"data"`
	} `json:"command"`
}

type Handler struct {
	mu       sync.Mutex
	cached   *UsageResponse
	cachedAt time.Time
	ttl      time.Duration
}

func NewHandler() *Handler {
	return &Handler{
		ttl: 60 * time.Second,
	}
}

// Usage returns Antigravity CLI quota/usage metrics via `agy usage --json`.
func (h *Handler) Usage(w http.ResponseWriter, r *http.Request) {
	forceRefresh := r.URL.Query().Get("refresh") == "1"

	h.mu.Lock()
	if !forceRefresh && h.cached != nil && time.Since(h.cachedAt) < h.ttl {
		resp := *h.cached
		h.mu.Unlock()
		httpx.WriteJSON(w, http.StatusOK, resp)
		return
	}
	h.mu.Unlock()

	bin, err := findAgyBinary()
	if err != nil {
		httpx.WriteJSON(w, http.StatusOK, UsageResponse{
			Available: false,
			FetchedAt: time.Now().UTC().Format(time.RFC3339),
			Groups:    []Group{},
			Error:     "agy CLI tidak ditemukan di PATH",
		})
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	out, err := exec.CommandContext(ctx, bin, "usage", "--json").Output()
	if err != nil {
		httpx.WriteJSON(w, http.StatusOK, UsageResponse{
			Available: false,
			FetchedAt: time.Now().UTC().Format(time.RFC3339),
			Groups:    []Group{},
			Error:     "gagal membaca output agy usage",
		})
		return
	}

	var parsed rawAgyUsage
	if err := json.Unmarshal(out, &parsed); err != nil || parsed.Status != "SUCCESS" {
		httpx.WriteJSON(w, http.StatusOK, UsageResponse{
			Available: false,
			FetchedAt: time.Now().UTC().Format(time.RFC3339),
			Groups:    []Group{},
			Error:     "format respons agy usage tidak valid",
		})
		return
	}

	resp := UsageResponse{
		Available: true,
		FetchedAt: time.Now().UTC().Format(time.RFC3339),
		Groups:    parsed.Command.Data.Groups,
	}

	h.mu.Lock()
	h.cached = &resp
	h.cachedAt = time.Now()
	h.mu.Unlock()

	httpx.WriteJSON(w, http.StatusOK, resp)
}

func findAgyBinary() (string, error) {
	if bin, err := exec.LookPath("agy"); err == nil {
		return bin, nil
	}
	home, err := os.UserHomeDir()
	if err == nil {
		candidate := filepath.Join(home, ".local", "bin", "agy")
		if info, statErr := os.Stat(candidate); statErr == nil && !info.IsDir() {
			return candidate, nil
		}
	}
	return "", exec.ErrNotFound
}
