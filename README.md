# Mini ERP Internal

Portal kerja internal localhost (React + Vite + Go + SQLite).

## Menjalankan Lokal

Cara cepat (satu perintah dari root):
```bash
./dev.sh
```
Backend (`http://localhost:8080`) dan frontend (`http://localhost:5173`) langsung jalan bareng. Tekan `Ctrl+C` untuk mematikan keduanya.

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

## Endpoint Fase 1
- `GET /health`
- `GET /api/v1/auth/status`
- `POST /api/v1/auth/setup`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me` (protected, `401` tanpa cookie sesi valid)
