# AGENTS.md — Mini ERP Internal

Panduan ringkas navigasi repo untuk AI agent.

## Arsitektur
- **Backend (`backend/`)**: Go + SQLite (`modernc.org/sqlite`, pure Go tanpa CGO) + JWT HS256 di cookie `HttpOnly` + local API token (`X-API-Key` / `Authorization: Bearer`).
  - `backend/cmd/server/main.go`: Server HTTP port `8080` (sekaligus melayani static `frontend/dist` saat mode ringan).
  - `backend/cmd/mcp/main.go`: Custom MCP stdio server (8 tool: projects, schedules, active session, clock-in/out).
  - `backend/internal/httpx/`: Helper response JSON bersama (`httpx.WriteJSON`).
  - `backend/internal/db/`: Koneksi SQLite (`./data/erp.db`) + migrasi idempotent 6 tabel.
  - `backend/internal/auth/`: Setup akun tunggal, login/logout, JWT secret (`data/.jwt_secret`), API token (`data/.api_token`), middleware `RequireAuth`.
  - `backend/internal/projects/`: CRUD `/api/v1/projects`.
  - `backend/internal/schedules/`: CRUD `/api/v1/schedules`.
  - `backend/internal/sessions/`: Clock-in/out, heartbeat, File/Git Watcher (throttle 20s), auto-idle 10 menit, dan `evdev` counter (`evdev_linux.go`).
  - `backend/internal/reports/`: `/api/v1/dashboard/summary`, `/api/v1/reports/projects/{id}`, dan `/api/v1/projects/{id}/bonuses`.
- **Frontend (`frontend/`)**: React 19 + JavaScript + Vite + Tailwind CSS v4 (light mode polos; desain visual dikelola user).
  - `frontend/src/App.jsx`: Auth routing & shell navigasi.
  - `frontend/src/api.js`: Fetch wrapper ke `/api/v1/*`.
  - `frontend/src/lib/format.js`: Helper format uang dan durasi.
  - `frontend/src/pages/`: `AuthPages.jsx`, `DashboardPage.jsx`, `ProjectsPage.jsx`, `SchedulePage.jsx`, `ReportsPage.jsx`.

## Perintah Penting
- Jalankan mode ringan (1 proses Go, ~15 MB RAM, `http://localhost:8080`): `./dev.sh`
- Jalankan mode dev dengan Vite HMR (`http://localhost:5173`): `./dev.sh --dev`
- Build MCP binary: `cd backend && go build -o bin/internal-erp-mcp ./cmd/mcp`
- Build frontend manual: `cd frontend && npm run build`

## Aturan Teknis Wajib
1. **SQLite `MaxOpenConns(1)`**: Jangan pernah menjalankan query nested (`db.QueryRowContext`) di dalam loop `rows.Next()` sebelum `rows.Close()`. Baca hasil ke slice dulu, tutup `rows`, baru jalankan query lanjutan.
2. **Privasi `evdev`**: Penghitung `/dev/input/event*` hanya boleh membaca dan menyimpan angka agregat jumlah ketikan dan klik mouse. Dilarang menyimpan teks, keycode, atau posisi kursor.
3. **Rahasia Lokal**: Jangan commit `data/*.db*`, `data/.jwt_secret`, atau `data/.api_token`.
4. **Snapshot Tarif**: Perubahan `hourly_rate` project hanya berlaku untuk sesi baru; sesi aktif dan histori selalu memakai `hourly_rate_snapshot`.
