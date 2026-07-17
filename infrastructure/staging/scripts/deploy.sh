#!/usr/bin/env sh
set -eu

[ "${STAGING_DEPLOY_CONFIRM:-}" = "STAGING" ] || {
  echo "Set STAGING_DEPLOY_CONFIRM=STAGING. Production deployment is not supported here." >&2
  exit 1
}

release="${1:?Usage: STAGING_DEPLOY_CONFIRM=STAGING deploy.sh <immutable-release>}"
script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
staging_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
env_file="${STAGING_ENV_FILE:-$staging_dir/env.staging}"

"$script_dir/verify-secrets.sh" "$env_file"

previous_image="$(
  docker compose --env-file "$env_file" -f "$staging_dir/compose.yml" images -q web 2>/dev/null || true
)"
printf '%s\n' "$previous_image" >"$staging_dir/.previous-web-image"
chmod 600 "$staging_dir/.previous-web-image"

export APP_VERSION="$release"
export NEXT_DEPLOYMENT_ID="$release"
docker compose --env-file "$env_file" -f "$staging_dir/compose.yml" config --quiet
docker compose --env-file "$env_file" -f "$staging_dir/compose.yml" pull n8n caddy
docker compose --env-file "$env_file" -f "$staging_dir/compose.yml" build --pull web
docker compose --env-file "$env_file" \
  -f "$staging_dir/compose.yml" \
  -f "$staging_dir/compose.monitoring.yml" \
  up -d --remove-orphans

"$script_dir/health-check.sh" "$env_file"
"$script_dir/smoke-test.sh" "$env_file"
echo "Staging deployment passed for immutable release $release."
