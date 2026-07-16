#!/usr/bin/env sh
set -eu

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
production_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
temporary="$(mktemp -d)"
suffix="$(node -e "process.stdout.write(require('node:crypto').randomBytes(12).toString('hex'))")"
source_volume="akademikzihin_backup_source_$suffix"
target_volume="akademikzihin_backup_target_$suffix"
passphrase_file="$temporary/backup-passphrase"
backup_output_dir="$temporary/backups"
metric_dir="$temporary/metrics"
expected="akademikzihin-backup-rehearsal-$suffix"
trap 'docker volume rm -f "$source_volume" "$target_volume" >/dev/null 2>&1 || true; rm -rf "$temporary"' EXIT INT TERM

mkdir -p "$backup_output_dir" "$metric_dir"
node -e "process.stdout.write(require('node:crypto').randomBytes(48).toString('base64'))" >"$passphrase_file"
chmod 600 "$passphrase_file"
docker volume create "$source_volume" >/dev/null
docker volume create "$target_volume" >/dev/null
docker run --rm -e EXPECTED="$expected" -v "$source_volume:/source" alpine:3.22.1 \
  sh -c 'printf "%s" "$EXPECTED" > /source/rehearsal.txt'

export ALLOW_PARTIAL_BACKUP=true
export BACKUP_DIR="$backup_output_dir"
export BACKUP_METRIC_DIR="$metric_dir"
export BACKUP_PASSPHRASE_FILE="$passphrase_file"
export N8N_VOLUME="$source_volume"
backup_file="$("$production_dir/backup/backup.sh" | tail -n 1)"
"$production_dir/backup/verify-backup.sh" "$backup_file"

export ALLOW_RESTORE=YES
export RESTORE_SKIP_SERVICE_STOP=true
export N8N_VOLUME="$target_volume"
"$production_dir/restore/restore.sh" "$backup_file"
restored="$(docker run --rm -v "$target_volume:/target:ro" alpine:3.22.1 cat /target/rehearsal.txt)"
[ "$restored" = "$expected" ]
[ -f "$backup_file.sha256" ]
echo "Encrypted backup verification and isolated volume restore rehearsal passed."
