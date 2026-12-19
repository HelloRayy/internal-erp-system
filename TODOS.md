# Todos: Mini ERP & Simulasi Kerja Internal

Sumber spesifikasi: [PRD-Mini-ERP-Internal.md](./PRD-Mini-ERP-Internal.md)

## Fase 1 - Fondasi Repo & Autentikasi
- [x] Inisialisasi repo (`backend/` Go, `frontend/` React Vite + Tailwind, `data/`, `.gitignore`)
- [x] Setup koneksi SQLite (`./data/erp.db`) dan migrasi skema awal (`users`, `projects`, `schedules`, `work_sessions`, `activity_logs`, `milestone_bonuses`)
- [x] Implementasi endpoint `GET /api/v1/auth/status`
- [x] Implementasi endpoint `POST /api/v1/auth/setup` (buat akun tunggal pertama kali dengan hash `bcrypt`)
- [x] Implementasi endpoint `POST /api/v1/auth/login` (verifikasi password + set `HttpOnly` cookie JWT)
- [x] Implementasi endpoint `POST /api/v1/auth/logout` dan middleware auth (`401 Unauthorized` untuk endpoint terproteksi)
- [x] Buat halaman Setup Akun Awal & Login di frontend (light mode barebones tanpa desain kustom) serta proteksi route

## Fase 2 - Project & Daily Schedule (Core CRUD)
- [x] Backend CRUD Projects (`/api/v1/projects`): nama, kode, deskripsi, `repo_path`, `hourly_rate`, `currency`, warna, status
- [x] Frontend halaman **Projects** (tambah, edit, arsipkan project)
- [x] Backend CRUD Schedules (`/api/v1/schedules?date=YYYY-MM-DD`): judul task, project, `target_minutes`, `standup_note`, status (`planned`/`in_progress`/`done`/`skipped`)
- [x] Frontend panel **Today's Schedule** lengkap dengan input standup singkat dan tombol **Clock-in** (disabled menunggu Fase 3)

## Fase 3 - Active Shift, Tracking Engine & Auto-Idle
- [x] Backend `GET /api/v1/sessions/active`, `POST /api/v1/sessions/clock-in`, `POST /api/v1/sessions/clock-out`, `POST /api/v1/sessions/heartbeat`
- [x] Simpan `hourly_rate_snapshot` saat sesi dimulai agar perubahan tarif tidak mengubah histori
- [x] Goroutine **File & Git Watcher** untuk memantau perubahan file dan commit Git pada `repo_path` project aktif
- [x] Pencatatan agregat per menit ke tabel `activity_logs` (tanpa teks mentah atau screenshot)
- [x] Aturan **10 menit auto-idle**: otomatis menutup sesi dengan `end_reason = auto_idle` tanpa menghitung durasi idle
- [x] Frontend **Live Session Panel** (timer berjalan, estimasi pendapatan real-time, tombol **Clock-out** + catatan hasil)

## Fase 4 - Salary Dashboard & Project Earnings Report
- [x] Backend `GET /api/v1/dashboard/summary?range=today|7d|30d|all`
- [x] Backend `GET /api/v1/reports/projects/:id?from=...&to=...`, `POST /api/v1/projects/:id/bonuses`, `DELETE /api/v1/projects/:id/bonuses/:bonusId`
- [x] Frontend **Salary Dashboard**: total earnings, breakdown periode, status shift aktif, grafik aktivitas harian
- [x] Frontend **Project Earnings Report**: daftar sesi, bonus milestone manual, subtotal/total, export print-to-PDF atau CSV

## Fase 5 - Peningkatan Opsional
- [x] Custom MCP server lokal (`backend/cmd/mcp` -> `backend/bin/internal-erp-mcp`) + API token lokal (`data/.api_token`) untuk assign project & jadwal dari agent `agy`
- [x] Tambah tool MCP `erp_clock_in`, `erp_clock_out`, dan `erp_get_active_session`
- [x] Penghitung agregat input keyboard dan klik mouse Linux (`evdev` di `/dev/input/event*`) terintegrasi langsung di backend Go (tanpa baca isi teks)
- [x] Backup/restore satu file database `./data/erp.db` (`./backup.sh`)
