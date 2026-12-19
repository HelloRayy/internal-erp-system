#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MODE="${1:-run}"

if [ "$MODE" = "--dev" ] || [ "$MODE" = "dev" ]; then
  cleanup() {
    echo ""
    echo "Menghentikan backend dan frontend dev..."
    kill "${BACKEND_PID:-}" "${FRONTEND_PID:-}" 2>/dev/null || true
    wait "${BACKEND_PID:-}" "${FRONTEND_PID:-}" 2>/dev/null || true
  }
  trap cleanup INT TERM EXIT

  (
    cd "$ROOT_DIR/backend"
    SERVE_STATIC=0 go run ./cmd/server
  ) &
  BACKEND_PID=$!

  (
    cd "$ROOT_DIR/frontend"
    npm run dev
  ) &
  FRONTEND_PID=$!

  echo "Backend dev jalan di http://localhost:8080"
  echo "Frontend HMR jalan di http://localhost:5173"
  echo "Tekan Ctrl+C untuk mematikan keduanya."
  wait -n "$BACKEND_PID" "$FRONTEND_PID"
  exit 0
fi

# Mode hemat RAM (default): 1 binary Go melayani API + frontend/dist di port 8080
SERVER_BIN="$ROOT_DIR/backend/bin/internal-erp-server"
DIST_INDEX="$ROOT_DIR/frontend/dist/index.html"

mkdir -p "$ROOT_DIR/backend/bin"

if [ ! -x "$SERVER_BIN" ] || [ -n "$(find "$ROOT_DIR/backend/cmd/server" "$ROOT_DIR/backend/internal" -name '*.go' -newer "$SERVER_BIN" 2>/dev/null)" ]; then
  echo "Build backend Go..."
  (cd "$ROOT_DIR/backend" && go build -o "$SERVER_BIN" ./cmd/server)
fi

if [ ! -f "$DIST_INDEX" ] || [ -n "$(find "$ROOT_DIR/frontend/src" "$ROOT_DIR/frontend/index.html" -type f -newer "$DIST_INDEX" 2>/dev/null)" ]; then
  echo "Build frontend statis..."
  (cd "$ROOT_DIR/frontend" && npm run build)
fi

export DB_PATH="$ROOT_DIR/data/erp.db"
export FRONTEND_DIST="$ROOT_DIR/frontend/dist"
echo "Mini ERP jalan (mode ringan) di http://localhost:8080"
exec "$SERVER_BIN"
