#!/usr/bin/env sh
set -eu

backup_file="${1:?Usage: restore-rehearsal.sh <backup.azbk>}"
: "${RESTORE_DATABASE_URL:?Use an isolated temporary database URL}"
[ "${RESTORE_TARGET_CONFIRMED_ISOLATED:-}" = "YES" ] || {
  echo "Set RESTORE_TARGET_CONFIRMED_ISOLATED=YES after verifying the target is disposable." >&2
  exit 1
}

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
staging_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
repository_root="$(CDPATH= cd -- "$staging_dir/../.." && pwd)"
env_file="${STAGING_ENV_FILE:-$staging_dir/env.staging}"
temporary_volume="akademikzihin-staging-restore-$(date +%s)"
trap 'docker volume rm "$temporary_volume" >/dev/null 2>&1 || true' EXIT INT TERM

"$script_dir/verify-secrets.sh" "$env_file"
set -a
. "$env_file"
set +a
docker volume create "$temporary_volume" >/dev/null

export ALLOW_RESTORE=YES
export N8N_VOLUME="$temporary_volume"
export RESTORE_SKIP_SERVICE_STOP=true
"$repository_root/infrastructure/production/restore/restore.sh" "$backup_file"
echo "Isolated staging restore rehearsal completed; temporary volume will be removed."
