#!/usr/bin/env sh
set -eu

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
staging_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
repository_root="$(CDPATH= cd -- "$staging_dir/../.." && pwd)"
env_file="${STAGING_ENV_FILE:-$staging_dir/env.staging}"

"$script_dir/verify-secrets.sh" "$env_file"
set -a
. "$env_file"
set +a

export BACKUP_METRIC_DIR="$staging_dir/monitoring/runtime"
export N8N_VOLUME="${N8N_VOLUME:-akademikzihin-staging_n8n_data}"
"$repository_root/infrastructure/production/backup/backup.sh"
