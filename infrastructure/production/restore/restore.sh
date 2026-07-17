#!/usr/bin/env sh
set -eu

[ "${ALLOW_RESTORE:-}" = "YES" ] || {
  echo "Set ALLOW_RESTORE=YES after reviewing the restore runbook." >&2
  exit 1
}
script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
production_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
backup_script_dir="$production_dir/backup"
backup_file="${1:?Usage: restore.sh <backup.azbk>}"
passphrase_file="${BACKUP_PASSPHRASE_FILE:?BACKUP_PASSPHRASE_FILE is required}"
temporary="$(mktemp -d)"
trap 'rm -rf "$temporary"' EXIT INT TERM

"$backup_script_dir/verify-backup.sh" "$backup_file"
node "$backup_script_dir/crypto.mjs" decrypt \
  "$backup_file" "$passphrase_file" "$temporary/archive.tar.gz"
tar -xzf "$temporary/archive.tar.gz" -C "$temporary"

if [ -f "$temporary/database.dump" ]; then
  : "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL is required for database restore}"
  clean_args="--clean --if-exists"
  [ "${RESTORE_CLEAN:-true}" = "false" ] && clean_args=""
  docker run --rm \
    -e RESTORE_DATABASE_URL -e RESTORE_CLEAN_ARGS="$clean_args" \
    -v "$temporary:/backup:ro" \
    postgres:17.6-alpine \
    sh -c 'pg_restore $RESTORE_CLEAN_ARGS --no-owner --no-acl --dbname="$RESTORE_DATABASE_URL" /backup/database.dump'
fi

if [ -f "$temporary/n8n-volume.tar.gz" ]; then
  n8n_volume="${N8N_VOLUME:-akademikzihin-production_n8n_data}"
  if [ "${RESTORE_SKIP_SERVICE_STOP:-false}" != "true" ]; then
    docker compose -f "$production_dir/compose.yml" stop n8n
  fi
  docker volume inspect "$n8n_volume" >/dev/null
  docker run --rm -v "$n8n_volume:/target" alpine:3.22.1 \
    sh -c 'find /target -mindepth 1 -delete'
  docker run --rm \
    -v "$n8n_volume:/target" \
    -v "$temporary:/backup:ro" \
    alpine:3.22.1 \
    tar -xzf /backup/n8n-volume.tar.gz -C /target
fi

echo "Restore completed. Run health and smoke checks before reopening traffic."
