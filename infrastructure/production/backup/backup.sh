#!/usr/bin/env sh
set -eu

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
production_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
backup_dir="${BACKUP_DIR:-/var/backups/akademikzihin}"
passphrase_file="${BACKUP_PASSPHRASE_FILE:?BACKUP_PASSPHRASE_FILE must point to a chmod 600 file}"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
staging="$(mktemp -d)"
archive="$staging/akademikzihin-$timestamp.tar.gz"
output="$backup_dir/akademikzihin-$timestamp.azbk"
metric_dir="${BACKUP_METRIC_DIR:-$production_dir/monitoring/runtime}"
trap 'rm -rf "$staging"' EXIT INT TERM

mode="$(stat -c '%a' "$passphrase_file")"
[ "$mode" = "600" ] || {
  echo "Passphrase file permission must be 600, got $mode." >&2
  exit 1
}
mkdir -p "$backup_dir" "$metric_dir"

database_schemas="${BACKUP_DATABASE_SCHEMAS:-public private supabase_migrations}"
cat >"$staging/manifest.json" <<EOF
{"createdAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)","formatVersion":1,"databaseIncluded":$([ -n "${DATABASE_URL:-}" ] && echo true || echo false),"databaseSchemas":"$database_schemas","n8nVolume":"${N8N_VOLUME:-akademikzihin-production_n8n_data}"}
EOF

if [ -n "${DATABASE_URL:-}" ]; then
  schema_args=""
  for schema in $database_schemas; do
    schema_args="$schema_args --schema=$schema"
  done
  docker run --rm \
    -e DATABASE_URL -e BACKUP_SCHEMA_ARGS="$schema_args" \
    -v "$staging:/backup" \
    postgres:17.6-alpine \
    sh -c 'pg_dump --format=custom --no-owner --no-acl $BACKUP_SCHEMA_ARGS --file=/backup/database.dump "$DATABASE_URL"'
elif [ "${ALLOW_PARTIAL_BACKUP:-false}" != "true" ]; then
  echo "DATABASE_URL is required unless ALLOW_PARTIAL_BACKUP=true." >&2
  exit 1
fi

n8n_volume="${N8N_VOLUME:-akademikzihin-production_n8n_data}"
if docker volume inspect "$n8n_volume" >/dev/null 2>&1; then
  docker run --rm \
    -v "$n8n_volume:/source:ro" \
    -v "$staging:/backup" \
    alpine:3.22.1 \
    tar -czf /backup/n8n-volume.tar.gz -C /source .
elif [ "${ALLOW_PARTIAL_BACKUP:-false}" != "true" ]; then
  echo "n8n volume not found: $n8n_volume" >&2
  exit 1
fi

tar -czf "$archive" -C "$staging" manifest.json \
  $([ -f "$staging/database.dump" ] && printf '%s' database.dump) \
  $([ -f "$staging/n8n-volume.tar.gz" ] && printf '%s' n8n-volume.tar.gz)
node "$script_dir/crypto.mjs" encrypt "$archive" "$passphrase_file" "$output"
sha256sum "$output" >"$output.sha256"
printf 'akademikzihin_backup_last_success_timestamp_seconds %s\n' "$(date +%s)" \
  >"$metric_dir/akademikzihin_backup.prom"
chmod 600 "$output" "$output.sha256"
echo "$output"
