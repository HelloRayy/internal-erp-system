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
	httpx.WriteJSON(w, http.StatusOK, h.GetUsage(r.Context(), forceRefresh))
}

// GetUsage fetches and caches Antigravity CLI usage metrics.
func (h *Handler) GetUsage(ctx context.Context, forceRefresh bool) UsageResponse {
	h.mu.Lock()
	if !forceRefresh && h.cached != nil && time.Since(h.cachedAt) < h.ttl {
		resp := *h.cached
		h.mu.Unlock()
		return resp
	}
	h.mu.Unlock()

	bin, err := findAgyBinary()
	if err != nil {
		return UsageResponse{
			Available: false,
			FetchedAt: time.Now().UTC().Format(time.RFC3339),
			Groups:    []Group{},
			Error:     "agy CLI tidak ditemukan di PATH",
		}
	}

	runCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	out, err := exec.CommandContext(runCtx, bin, "usage", "--json").Output()
	if err != nil {
		return UsageResponse{
			Available: false,
			FetchedAt: time.Now().UTC().Format(time.RFC3339),
			Groups:    []Group{},
			Error:     "gagal membaca output agy usage",
		}
	}

	var parsed rawAgyUsage
	if err := json.Unmarshal(out, &parsed); err != nil || parsed.Status != "SUCCESS" {
		return UsageResponse{
			Available: false,
			FetchedAt: time.Now().UTC().Format(time.RFC3339),
			Groups:    []Group{},
			Error:     "format respons agy usage tidak valid",
		}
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

	return resp
}

// SnapshotGemini returns the current Gemini 5-hour and weekly remaining fractions (-1 if unavailable).
func (h *Handler) SnapshotGemini(ctx context.Context, forceRefresh bool) (float64, float64) {
	resp := h.GetUsage(ctx, forceRefresh)
	if !resp.Available {
		return -1, -1
	}
	frac5h, fracWeekly := -1.0, -1.0
	for _, g := range resp.Groups {
		for _, b := range g.Buckets {
			switch b.ID {
			case "gemini-5h":
				frac5h = b.RemainingFraction
			case "gemini-weekly":
				fracWeekly = b.RemainingFraction
			}
		}
	}
	return frac5h, fracWeekly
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
