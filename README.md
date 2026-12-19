# Mini ERP Internal

Portal kerja internal localhost (React + Vite + Go + SQLite).

## Menjalankan Lokal

Cara cepat mode ringan (default, ~15 MB RAM, 1 proses Go di `http://localhost:8080`):
```bash
./dev.sh
```
Build backend + frontend statis otomatis kalau ada perubahan, lalu langsung jalankan satu binary Go yang melayani API dan UI sekaligus.

Mode development dengan Vite HMR (`http://localhost:5173`):
```bash
./dev.sh --dev
```
Tekan `Ctrl+C` untuk mematikan server.

Atau manual terpisah:
1. Backend Go (`http://localhost:8080`):
   ```bash
   cd backend
   go run ./cmd/server
   ```
   Database SQLite otomatis dibuat di `data/erp.db` dan JWT secret disimpan di `data/.jwt_secret` (atau lewat env `JWT_SECRET`).

2. Frontend React (`http://localhost:5173`):
   ```bash
   cd frontend
   npm run dev
   ```
   Proxy `/api` dan `/health` otomatis diarahkan ke `http://localhost:8080`.

## Endpoint Fase 1-2
- `GET /health`
- `GET /api/v1/auth/status`
- `POST /api/v1/auth/setup`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me` (protected, `401` tanpa cookie sesi atau API token valid)
- `GET/POST /api/v1/projects`, `GET/PUT/DELETE /api/v1/projects/:id`
- `GET/POST /api/v1/schedules`, `PATCH/DELETE /api/v1/schedules/:id`

## Custom MCP Server (Lokal)
Build binary MCP stdio (tanpa dependency eksternal):
```bash
cd backend && go build -o bin/internal-erp-mcp ./cmd/mcp
```
Token lokal otomatis dibuat backend di `data/.api_token` (di-ignore git) dan diterima lewat header `X-API-Key` atau `Authorization: Bearer <token>`.

Tool MCP yang tersedia:
- `erp_list_projects`
- `erp_create_project`
- `erp_list_schedules`
- `erp_create_schedule`
- `erp_update_schedule`

Contoh config MCP client:
```json
{
  "mcpServers": {
    "internal-erp": {
      "command": "/home/rayhan/Windows-D/project/internal-erp/backend/bin/internal-erp-mcp"
    }
  }
}
```
