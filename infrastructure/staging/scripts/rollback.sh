#!/usr/bin/env sh
set -eu

[ "${STAGING_ROLLBACK_CONFIRM:-}" = "STAGING" ] || {
  echo "Set STAGING_ROLLBACK_CONFIRM=STAGING." >&2
  exit 1
}

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
staging_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
env_file="${STAGING_ENV_FILE:-$staging_dir/env.staging}"
previous_file="$staging_dir/.previous-web-image"

"$script_dir/verify-secrets.sh" "$env_file"
[ -s "$previous_file" ] || { echo "Previous web image digest is unavailable." >&2; exit 1; }
previous_image="$(cat "$previous_file")"

WEB_IMAGE="$previous_image" docker compose --env-file "$env_file" \
  -f "$staging_dir/compose.yml" up -d --no-deps web
"$script_dir/health-check.sh" "$env_file"
"$script_dir/smoke-test.sh" "$env_file"
echo "Staging web rollback completed."
