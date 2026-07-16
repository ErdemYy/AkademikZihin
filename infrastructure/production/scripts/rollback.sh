#!/usr/bin/env sh
set -eu

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
production_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
env_file="${PRODUCTION_ENV_FILE:-$production_dir/env.production}"
state_file="$production_dir/.previous-web-image"
[ -f "$state_file" ] || { echo "Previous image state is missing." >&2; exit 1; }
export WEB_IMAGE="$(cat "$state_file")"
[ -n "$WEB_IMAGE" ] || { echo "Previous image is empty." >&2; exit 1; }
docker compose --env-file "$env_file" -f "$production_dir/compose.yml" up -d --no-deps web
attempt=0
until curl --fail --silent "https://${APP_DOMAIN}/api/health" | grep -q '"status":"ok"'; do
  attempt=$((attempt + 1))
  [ "$attempt" -lt 30 ] || exit 1
  sleep 5
done
echo "Rollback health passed with $WEB_IMAGE."
