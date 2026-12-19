package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

type rpcRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Result  any             `json:"result,omitempty"`
	Error   *rpcError       `json:"error,omitempty"`
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

type toolDef struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
}

type callToolParams struct {
	Name      string         `json:"name"`
	Arguments map[string]any `json:"arguments"`
}

type erpClient struct {
	baseURL  string
	apiToken string
	client   *http.Client
}

func newERPClient() *erpClient {
	baseURL := strings.TrimRight(strings.TrimSpace(os.Getenv("ERP_URL")), "/")
	if baseURL == "" {
		baseURL = "http://localhost:8080"
	}

	token := strings.TrimSpace(os.Getenv("ERP_API_TOKEN"))
	if token == "" {
		tokenPath := strings.TrimSpace(os.Getenv("ERP_API_TOKEN_FILE"))
		if tokenPath == "" {
			if exe, err := os.Executable(); err == nil {
				// backend/bin/internal-erp-mcp -> ../../data/.api_token
				candidate := filepath.Clean(filepath.Join(filepath.Dir(exe), "..", "..", "data", ".api_token"))
				if _, err := os.Stat(candidate); err == nil {
					tokenPath = candidate
				}
			}
		}
		if tokenPath == "" {
			tokenPath = "/home/rayhan/Windows-D/project/internal-erp/data/.api_token"
		}
		if b, err := os.ReadFile(tokenPath); err == nil {
			token = strings.TrimSpace(string(b))
		}
	}

	return &erpClient{
		baseURL:  baseURL,
		apiToken: token,
		client:   &http.Client{Timeout: 10 * time.Second},
	}
}

func (c *erpClient) do(method, path string, body any) (string, bool) {
	if c.apiToken == "" {
		return "ERP API token tidak ditemukan. Pastikan backend sudah dijalankan minimal sekali.", true
	}

	var reader io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return fmt.Sprintf("gagal encode request: %v", err), true
		}
		reader = bytes.NewReader(b)
	}

	req, err := http.NewRequest(method, c.baseURL+path, reader)
	if err != nil {
		return fmt.Sprintf("gagal membuat request: %v", err), true
	}
	req.Header.Set("X-API-Key", c.apiToken)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	resp, err := c.client.Do(req)
	if err != nil {
		return fmt.Sprintf("gagal menghubungi backend ERP (%s): %v", c.baseURL, err), true
	}
	defer func() { _ = resp.Body.Close() }()

	raw, _ := io.ReadAll(resp.Body)
	if resp.StatusCode >= 400 {
		return fmt.Sprintf("HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(raw))), true
	}
	return strings.TrimSpace(string(raw)), false
}

func toolsList() []toolDef {
	return []toolDef{
		{
			Name:        "erp_list_projects",
			Description: "Lihat daftar project yang terdaftar di Mini ERP Internal.",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"status": map[string]any{
						"type":        "string",
						"enum":        []string{"active", "paused", "archived"},
						"description": "Filter status project (opsional).",
					},
				},
			},
		},
		{
			Name:        "erp_create_project",
			Description: "Buat project baru di Mini ERP Internal (simulasi assignment dari atasan/PM).",
			InputSchema: map[string]any{
				"type":     "object",
				"required": []string{"code", "name", "hourly_rate"},
				"properties": map[string]any{
					"code":        map[string]any{"type": "string", "description": "Kode unik singkat, misal PRJ-01."},
					"name":        map[string]any{"type": "string", "description": "Nama project."},
					"description": map[string]any{"type": "string", "description": "Brief atau deskripsi singkat."},
					"brief_doc":   map[string]any{"type": "string", "description": "Dokumen PRD/brief lengkap dari PM (opsional)."},
					"repo_path":   map[string]any{"type": "string", "description": "Path absolut folder repo lokal."},
					"hourly_rate":  map[string]any{"type": "number", "description": "Tarif per jam."},
					"budget_hours": map[string]any{"type": "number", "description": "Target budget jam project (opsional)."},
					"currency":     map[string]any{"type": "string", "enum": []string{"IDR", "USD"}, "description": "Mata uang (default IDR)."},
					"color":          map[string]any{"type": "string", "description": "Hex color label (opsional)."},
					"status":         map[string]any{"type": "string", "enum": []string{"active", "paused", "archived"}},
					"priority":       map[string]any{"type": "string", "enum": []string{"urgent", "high", "normal", "low"}, "description": "Prioritas project (default normal)."},
					"due_date":       map[string]any{"type": "string", "description": "Target deadline format YYYY-MM-DD (opsional)."},
					"in_scope":       map[string]any{"type": "string", "description": "Daftar fitur/pekerjaan yang masuk kontrak (pisahkan baris baru)."},
					"out_of_scope":   map[string]any{"type": "string", "description": "Batasan hal yang tidak termasuk kontrak (pisahkan baris baru)."},
					"dod_items":      map[string]any{"type": "string", "description": "Checklist Definition of Done (pisahkan baris baru)."},
					"resource_links": map[string]any{"type": "string", "description": "Tautan referensi format Label|URL per baris (misal Figma|https://...)."},
				},
			},
		},
		{
			Name:        "erp_list_schedules",
			Description: "Lihat jadwal tugas harian pada tanggal tertentu (default hari ini).",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"date": map[string]any{"type": "string", "description": "Tanggal format YYYY-MM-DD (opsional)."},
				},
			},
		},
		{
			Name:        "erp_create_schedule",
			Description: "Tambahkan tugas harian baru ke jadwal project di Mini ERP Internal.",
			InputSchema: map[string]any{
				"type":     "object",
				"required": []string{"project_id", "title"},
				"properties": map[string]any{
					"project_id":     map[string]any{"type": "integer", "description": "ID project target."},
					"title":          map[string]any{"type": "string", "description": "Judul task."},
					"standup_note":   map[string]any{"type": "string", "description": "Catatan brief/standup singkat."},
					"scheduled_date": map[string]any{"type": "string", "description": "Format YYYY-MM-DD (default hari ini)."},
					"target_minutes": map[string]any{"type": "integer", "description": "Target durasi dalam menit (default 60)."},
					"tag":            map[string]any{"type": "string", "enum": []string{"feature", "bugfix", "refactor", "docs", "ops", "design"}, "description": "Kategori task (default feature)."},
				},
			},
		},
		{
			Name:        "erp_update_schedule",
			Description: "Perbarui status atau detail task jadwal yang sudah ada.",
			InputSchema: map[string]any{
				"type":     "object",
				"required": []string{"id"},
				"properties": map[string]any{
					"id":             map[string]any{"type": "integer", "description": "ID jadwal."},
					"title":          map[string]any{"type": "string"},
					"standup_note":   map[string]any{"type": "string"},
					"target_minutes": map[string]any{"type": "integer"},
					"tag":            map[string]any{"type": "string", "enum": []string{"feature", "bugfix", "refactor", "docs", "ops", "design"}},
					"status":         map[string]any{"type": "string", "enum": []string{"planned", "in_progress", "done", "skipped"}},
				},
			},
		},
		{
			Name:        "erp_get_active_session",
			Description: "Cek apakah ada sesi kerja (shift) yang sedang aktif beserta durasi dan estimasi pendapatan.",
			InputSchema: map[string]any{
				"type":       "object",
				"properties": map[string]any{},
			},
		},
		{
			Name:        "erp_clock_in",
			Description: "Mulai shift kerja (Clock-in) untuk project dan task tertentu. Watcher file/git otomatis berjalan.",
			InputSchema: map[string]any{
				"type":     "object",
				"required": []string{"project_id"},
				"properties": map[string]any{
					"project_id":   map[string]any{"type": "integer", "description": "ID project target."},
					"schedule_id":  map[string]any{"type": "integer", "description": "ID task jadwal (opsional)."},
					"standup_note": map[string]any{"type": "string", "description": "Catatan standup singkat (opsional)."},
				},
			},
		},
		{
			Name:        "erp_clock_out",
			Description: "Akhiri shift kerja yang sedang aktif (Clock-out) beserta catatan hasil singkat.",
			InputSchema: map[string]any{
				"type": "object",
				"properties": map[string]any{
					"closing_note":       map[string]any{"type": "string", "description": "Ringkasan hasil kerja (opsional)."},
					"mark_schedule_done": map[string]any{"type": "boolean", "description": "Tandai task terkait sebagai done (default false)."},
				},
			},
		},
	}
}

func (c *erpClient) callTool(name string, args map[string]any) (string, bool) {
	if args == nil {
		args = map[string]any{}
	}

	switch name {
	case "erp_list_projects":
		path := "/api/v1/projects"
		if st, ok := args["status"].(string); ok && strings.TrimSpace(st) != "" {
			path += "?status=" + url.QueryEscape(strings.TrimSpace(st))
		}
		return c.do(http.MethodGet, path, nil)

	case "erp_create_project":
		return c.do(http.MethodPost, "/api/v1/projects", args)

	case "erp_list_schedules":
		path := "/api/v1/schedules"
		if d, ok := args["date"].(string); ok && strings.TrimSpace(d) != "" {
			path += "?date=" + url.QueryEscape(strings.TrimSpace(d))
		}
		return c.do(http.MethodGet, path, nil)

	case "erp_create_schedule":
		return c.do(http.MethodPost, "/api/v1/schedules", args)

	case "erp_update_schedule":
		idFloat, ok := args["id"].(float64)
		if !ok || idFloat <= 0 {
			return "parameter id wajib berupa angka positif", true
		}
		payload := map[string]any{}
		for k, v := range args {
			if k != "id" {
				payload[k] = v
			}
		}
		return c.do(http.MethodPatch, fmt.Sprintf("/api/v1/schedules/%d", int64(idFloat)), payload)

	case "erp_get_active_session":
		return c.do(http.MethodGet, "/api/v1/sessions/active", nil)

	case "erp_clock_in":
		return c.do(http.MethodPost, "/api/v1/sessions/clock-in", args)

	case "erp_clock_out":
		return c.do(http.MethodPost, "/api/v1/sessions/clock-out", args)

	default:
		return fmt.Sprintf("tool tidak dikenal: %s", name), true
	}
}

func writeResponse(resp rpcResponse) {
	b, err := json.Marshal(resp)
	if err != nil {
		return
	}
	_, _ = fmt.Fprintf(os.Stdout, "%s\n", b)
}

func main() {
	erp := newERPClient()
	scanner := bufio.NewScanner(os.Stdin)
	scanner.Buffer(make([]byte, 0, 64*1024), 4*1024*1024)

	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}

		var req rpcRequest
		if err := json.Unmarshal([]byte(line), &req); err != nil {
			continue
		}

		// Notifications have no id and expect no response.
		if len(req.ID) == 0 || string(req.ID) == "null" {
			continue
		}

		switch req.Method {
		case "initialize":
			writeResponse(rpcResponse{
				JSONRPC: "2.0",
				ID:      req.ID,
				Result: map[string]any{
					"protocolVersion": "2024-11-05",
					"capabilities": map[string]any{
						"tools": map[string]any{},
					},
					"serverInfo": map[string]any{
						"name":    "internal-erp-mcp",
						"version": "0.1.0",
					},
				},
			})

		case "ping":
			writeResponse(rpcResponse{
				JSONRPC: "2.0",
				ID:      req.ID,
				Result:  map[string]any{},
			})

		case "tools/list":
			writeResponse(rpcResponse{
				JSONRPC: "2.0",
				ID:      req.ID,
				Result: map[string]any{
					"tools": toolsList(),
				},
			})

		case "tools/call":
			var params callToolParams
			if err := json.Unmarshal(req.Params, &params); err != nil {
				writeResponse(rpcResponse{
					JSONRPC: "2.0",
					ID:      req.ID,
					Error:   &rpcError{Code: -32602, Message: "invalid params"},
				})
				continue
			}
			text, isErr := erp.callTool(params.Name, params.Arguments)
			writeResponse(rpcResponse{
				JSONRPC: "2.0",
				ID:      req.ID,
				Result: map[string]any{
					"content": []map[string]any{
						{"type": "text", "text": text},
					},
					"isError": isErr,
				},
			})

		default:
			writeResponse(rpcResponse{
				JSONRPC: "2.0",
				ID:      req.ID,
				Error:   &rpcError{Code: -32601, Message: "method not found"},
			})
		}
	}
}
