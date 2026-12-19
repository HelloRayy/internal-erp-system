# PRD: Mini ERP & Simulasi Kerja Internal (Localhost)

- **Status**: Draft v1.0 (Hasil Interview Scope MVP)
- **Target Lingkungan**: Localhost (Linux)
- **Bahasa**: Indonesia
- **Fokus Utama**: Simulasi sistem internal perusahaan untuk motivasi ngoding harian, tracking aktivitas ringan (terminal & agentic coding), dan pembelajaran arsitektur terpisah (Frontend + Backend Go + Auth).

---

## 1. Latar Belakang & Tujuan

### Masalah
Saat ngoding mandiri di terminal atau menggunakan agentic coding tools, sering kali tidak ada rasa struktur, pencapaian terukur, maupun atmosfer kerja seperti di perusahaan.

### Tujuan Produk
1. Menghadirkan sensasi bekerja di dalam portal internal perusahaan (**Mini ERP**) yang berjalan ringan di `localhost`.
2. Mencatat jadwal ngoding harian, aktivitas kerja secara ringan (hemat RAM dan disk), dan menghitung nilai kerja secara real-time berdasarkan tarif per jam masing-masing project.
3. Menjadi sarana belajar praktis untuk arsitektur terpisah (**Frontend React + Backend Go**), **sistem autentikasi nyata**, dan **SQLite**.

### Non-Goals (Di Luar Scope MVP)
- Multi-user, role admin/HR vs karyawan, atau manajemen tim di tahap awal.
- Siklus *Payday* bulanan atau sistem penggajian korporat kaku (perhitungan murni per project).
- Keylogger mentah yang menyimpan teks ketikan atau auto-screenshot layar (berat dan berisiko terhadap privasi/credential).
- Fitur HR kompleks seperti cuti, reimbursement multi-level, atau social feed internal.

---

## 2. Pengguna & Sistem Autentikasi

### Profil Pengguna
- **Pengguna Tunggal (Solo Developer)**: Berperan sebagai *Employee* di simulasi internal.
- **Mode Akses**: Tetap melalui halaman **Login** agar alur portal perusahaan terasa nyata sekaligus menjadi materi belajar implementasi autentikasi.

### Kebutuhan Autentikasi (MVP)
- **Setup Akun Awal**: Registrasi satu akun lokal pertama kali (atau seeding via CLI/endpoint setup).
- **Login & Logout**: Form email/username dan password.
- **Keamanan Dasar**:
  - Password di-hash menggunakan `bcrypt` atau `argon2id` di backend Go.
  - Sesi menggunakan **JWT** yang disimpan di **HttpOnly Cookie** (atau session token ter-hash di SQLite) dengan masa berlaku yang jelas.
  - Semua endpoint API (kecuali `/auth/login`, `/auth/register` saat belum ada user, dan `/health`) wajib dilindungi middleware autentikasi.

---

## 3. Arsitektur & Tech Stack

Sistem menggunakan **arsitektur terpisah (decoupled)** antara Frontend dan Backend agar menyerupai arsitektur aplikasi perusahaan:

```text
[ Browser: localhost:5173 ]
   React (Vite) + Tailwind CSS
            |
            | HTTP / REST API + Auth Cookie
            v
[ Backend: localhost:8080 ]
   Go (Golang) REST API
   - Auth Middleware (bcrypt + HttpOnly Cookie/JWT)
   - Session & Payroll Calculator
   - Background Tracker Goroutine (File/Git Watcher + evdev counter opsional)
            |
            v
[ Database Lokal: ./data/erp.db ]
   SQLite (1 file, nol setup server DB)
```

### Pertimbangan Performa (Ringan & Optimal)
- **Backend Go**: Binary kecil, konsumsi RAM rendah (puluhan MB), dan sudah punya *goroutine* bawaan untuk menjalankan file watcher tanpa proses tambahan yang berat.
- **Database SQLite**: Tidak butuh Docker/PostgreSQL; data tersimpan dalam satu file lokal dan mudah di-backup.
- **Tanpa Data Mentah Besar**: Tidak menyimpan screenshot, tidak menyimpan isi teks ketikan, hanya menyimpan angka agregat per menit dan ringkasan perubahan file/commit.

---

## 4. Fitur & Modul Inti (MVP)

### Modul 1: Project & Rate Registry
Mengelola daftar project yang menjadi sumber perhitungan pendapatan.
- **Data Project**:
  - Nama project & kode singkat (misal: `PRJ-01`).
  - Deskripsi singkat & label warna.
  - Path folder repo lokal di Linux (opsional, digunakan oleh File/Git Watcher).
  - Tarif per jam (**Hourly Rate**) dan mata uang (`IDR` / `USD`).
  - Status (`active`, `paused`, `archived`).
- **Perilaku**:
  - User dapat membuat, mengedit, dan mengarsipkan project.
  - Perubahan tarif hanya berlaku untuk sesi baru (sesi lama menyimpan *snapshot* tarif saat sesi dibuat agar histori tetap akurat).

### Modul 2: Daily Schedule & Check-in
Penjadwalan kerja harian agar sebelum mulai ngoding ada target jelas.
- **Fitur Utama**:
  - Tambah jadwal tugas hari ini: judul task, pilih project, target durasi (jam/menit), dan urutan prioritas.
  - **Daily Standup Singkat**: Input 1-2 kalimat sebelum mulai (*"Target hari ini beresin X"*).
  - Tombol **Clock-in** langsung dari jadwal yang dipilih.
- **Status Jadwal**: `planned` -> `in_progress` -> `done` (atau `skipped`).

### Modul 3: Active Shift, Lightweight Activity Tracker & Auto-Idle
Inti dari simulasi kerja dan pencatatan waktu secara real-time.
- **Live Session Panel**:
  - Menampilkan project aktif, task aktif, durasi berjalan, dan estimasi pendapatan yang terus bertambah per detik/menit.
  - Tombol **Clock-out** manual untuk menutup sesi dan menyimpan catatan hasil singkat.
- **Mekanisme Tracking Ringan (Optimal untuk Terminal & Agentic Coding)**:
  1. **File & Git Watcher (Default, Paling Ringan)**: Goroutine Go memantau folder repo project aktif untuk mendeteksi file yang berubah/disimpan dan commit Git baru. Saat agentic coding bekerja di background dan mengubah file, sesi tetap terdeteksi aktif meskipun user sedang membaca output.
  2. **Keystroke/Input Counter Agregat (Opsional)**: Mini-reader `/dev/input` (`evdev`) di Linux yang hanya menghitung **jumlah** event ketikan dan aktivitas per menit (tanpa membaca atau menyimpan karakter teks asli).
  3. **Payload Agregat**: Setiap 1 menit, sistem hanya menyimpan satu baris ringkas ke DB: `(session_id, minute_bucket, keystroke_count, file_changes_count, is_active)`.
- **Aturan Idle**:
  - **10 menit tanpa aktivitas** (tidak ada input/keystroke dan tidak ada perubahan file di repo) = sesi **otomatis berhenti (auto clock-out / off)**.
  - Waktu idle 10 menit terakhir tidak dihitung sebagai jam kerja aktif (opsional: batas akhir sesi dikunci pada timestamp aktivitas terakhir).
  - Tidak ada tombol khusus "Reading/Thinking Mode" agar alur tetap simpel.

### Modul 4: Salary & Work Dashboard
Tampilan utama portal internal (ringkasan angka dan grafik).
- **Komponen Utama**:
  - **Total Earnings Akumulatif**: Total nilai kerja dari seluruh project dan per filter periode (hari ini, minggu ini, bulan ini, custom range).
  - **Breakdown per Project**: Perbandingan jam kerja dan pendapatan untuk setiap project.
  - **Status Shift Saat Ini**: Indikator apakah sedang *Active / Clocked-in* atau *Off*.
  - **Grafik Aktivitas Harian**: Durasi kerja aktif per hari selama 7-30 hari terakhir.
  - **Daftar Jadwal Hari Ini**: Akses cepat untuk *Clock-in* atau menyelesaikan task.

### Modul 5: Project Earnings Report (Payslip / Rekap per Project)
Pengganti *Payday* bulanan; laporan resmi per project yang bisa dilihat kapan saja.
- **Isi Laporan**:
  - Nama karyawan (profil lokal), nama project, kode project, dan periode filter.
  - Daftar seluruh sesi kerja: tanggal, jam mulai-selesai, durasi aktif, status penutupan (`manual` / `auto_idle`), jumlah commit/file berubah, dan nominal.
  - **Bonus Milestone Manual**: Opsi menambahkan catatan bonus manual per project (misal: *"Bonus deploy v1 selesai"*).
  - Total jam kerja aktif, tarif per jam, subtotal, bonus, dan total pendapatan project.
  - Opsi export sederhana (print-to-PDF browser atau CSV/JSON).

---

## 5. Skema Database Awal (SQLite)

Rancangan tabel inti agar backend Go mudah diimplementasikan:

1. **`users`**
   - `id`, `name`, `email` (unique), `password_hash`, `role` (`employee`), `created_at`
2. **`projects`**
   - `id`, `code`, `name`, `description`, `repo_path`, `hourly_rate`, `currency`, `color`, `status`, `created_at`, `updated_at`
3. **`schedules`**
   - `id`, `project_id` (FK), `title`, `standup_note`, `scheduled_date`, `target_minutes`, `status` (`planned`/`in_progress`/`done`/`skipped`), `created_at`, `updated_at`
4. **`work_sessions`**
   - `id`, `user_id` (FK), `project_id` (FK), `schedule_id` (FK nullable), `hourly_rate_snapshot`, `started_at`, `last_activity_at`, `ended_at`, `end_reason` (`manual`/`auto_idle`), `active_seconds`, `earned_amount`, `closing_note`
5. **`activity_logs`**
   - `id`, `session_id` (FK), `recorded_at`, `keystroke_count`, `file_changes_count`, `git_commits_count`, `summary`
6. **`milestone_bonuses`**
   - `id`, `project_id` (FK), `title`, `amount`, `currency`, `awarded_at`, `note`

---

## 6. Garis Besar API Contract (REST - Backend Go)

Semua endpoint memakai prefix `/api/v1`.

- **Auth**
  - `GET /auth/status` - Cek apakah akun lokal sudah dibuat & status login saat ini.
  - `POST /auth/setup` - Buat akun tunggal pertama kali.
  - `POST /auth/login` - Login & set HttpOnly session cookie.
  - `POST /auth/logout` - Hapus sesi.
- **Projects**
  - `GET /projects` | `POST /projects`
  - `GET /projects/:id` | `PUT /projects/:id` | `DELETE /projects/:id`
- **Schedules**
  - `GET /schedules?date=YYYY-MM-DD` | `POST /schedules`
  - `PATCH /schedules/:id` | `DELETE /schedules/:id`
- **Sessions & Tracking**
  - `GET /sessions/active` - Status shift aktif + estimasi earning live.
  - `POST /sessions/clock-in` - Mulai sesi kerja (`project_id`, `schedule_id`, `standup_note`).
  - `POST /sessions/clock-out` - Akhiri sesi manual (`closing_note`).
  - `POST /sessions/heartbeat` - Endpoint opsional untuk mengirim agregat aktivitas dari daemon `evdev`.
- **Dashboard & Reports**
  - `GET /dashboard/summary?range=7d|30d|all` - Angka agregat, grafik harian, breakdown per project.
  - `GET /reports/projects/:id?from=...&to=...` - Detail laporan pendapatan & sesi per project.
  - `POST /projects/:id/bonuses` - Tambah bonus milestone manual.

---

## 7. Alur Pengguna Utama (Happy Path)

1. User membuka `localhost:5173`. Jika belum login, diarahkan ke halaman **Login**.
2. Setelah login, masuk ke **Dashboard**.
3. User memastikan project dan *hourly rate* sudah terdaftar di menu **Projects**.
4. User menambah jadwal di **Today's Schedule**, mengisi 1 kalimat *standup*, lalu klik **Clock-in**.
5. Backend membuat `work_session` baru dan menjalankan watcher ringan di folder repo project tersebut.
6. User ngoding di terminal / agentic tool. Setiap menit, angka durasi & estimasi gaji di dashboard bertambah.
7. Saat selesai, user klik **Clock-out** (atau jika tidak ada aktivitas selama **10 menit**, backend otomatis menutup sesi dengan alasan `auto_idle`).
8. User membuka **Salary Dashboard** atau **Project Earnings Report** untuk melihat total pendapatan dan riwayat kerja.

---

## 8. Kriteria Keberhasilan MVP

1. Sistem berjalan penuh di `localhost` dengan frontend React dan backend Go terpisah.
2. Auth berfungsi nyata: akses ke `/api/v1/*` tanpa cookie/sesi valid mengembalikan `401 Unauthorized`.
3. Saat *Clock-in*, timer dan estimasi gaji berjalan akurat berdasarkan *hourly rate snapshot* project terkait.
4. File/Git watcher mampu mencatat perubahan file di repo aktif tanpa membuat penggunaan RAM/CPU melonjak.
5. Sesi aktif otomatis berhenti setelah **10 menit idle** tanpa interaksi/perubahan file.
6. Laporan per project menampilkan total jam, nominal kerja, bonus milestone, dan daftar sesi secara akurat.

---

## 9. Rencana Eksekusi Bertahap

1. **Fase 1 - Fondasi Repo & Auth**: Setup struktur folder (`backend/` Go + `frontend/` React Vite), koneksi SQLite, migrasi tabel awal, dan autentikasi penuh.
2. **Fase 2 - Core CRUD**: Implementasi **Project & Rate Registry** dan **Daily Schedule & Check-in**.
3. **Fase 3 - Tracking Engine**: Implementasi **Clock-in/out**, kalkulasi rate real-time, **File/Git Watcher** di Go, dan aturan **10 menit auto-idle**.
4. **Fase 4 - Dashboard & Report**: Halaman **Salary Dashboard**, grafik harian, **Project Earnings Report**, bonus milestone, dan export print/CSV.
5. **Fase 5 - Opsional Enhancement**: Integrasi mini-daemon `evdev` untuk menghitung agregat keystroke Linux jika dibutuhkan selain file/git watcher.
