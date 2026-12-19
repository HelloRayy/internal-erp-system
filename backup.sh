#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DB_FILE="$ROOT_DIR/data/erp.db"
BACKUP_DIR="$ROOT_DIR/data/backups"

if [ ! -f "$DB_FILE" ]; then
  echo "Database tidak ditemukan: $DB_FILE"
  exit 1
fi

mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT="$BACKUP_DIR/erp-$STAMP.db"

if command -v sqlite3 >/dev/null 2>&1; then
  sqlite3 "$DB_FILE" ".backup '$OUT'"
else
  cp "$DB_FILE" "$OUT"
fi

echo "Backup selesai: $OUT"
