#!/usr/bin/env sh
set -eu

production_dir="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
metric_dir="${BACKUP_METRIC_DIR:-$production_dir/monitoring/runtime}"
mkdir -p "$metric_dir"
status=0
if [ -n "${DATABASE_URL:-}" ] && docker run --rm postgres:17.6-alpine pg_isready -d "$DATABASE_URL"; then
  status=1
fi
printf 'akademikzihin_database_health %s\n' "$status" >"$metric_dir/akademikzihin_database.prom"
