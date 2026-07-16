#!/usr/bin/env sh
set -eu

release="${1:?Usage: deploy.sh <release-sha>}"
script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
production_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
env_file="${PRODUCTION_ENV_FILE:-$production_dir/env.production}"

[ -f "$env_file" ] || { echo "Production env file missing." >&2; exit 1; }
[ "$(stat -c '%a' "$env_file")" = "600" ] || { echo "Production env file must be chmod 600." >&2; exit 1; }
previous_image="$(docker compose --env-file "$env_file" -f "$production_dir/compose.yml" images -q web 2>/dev/null || true)"
set -a
. "$env_file"
set +a
previous_image="${WEB_IMAGE:-$previous_image}"
printf '%s\n' "$previous_image" >"$production_dir/.previous-web-image"
chmod 600 "$production_dir/.previous-web-image"

if [ "${RUN_PREDEPLOY_BACKUP:-true}" = "true" ]; then
  "$production_dir/backup/backup.sh"
fi

if [ -n "${SUPABASE_PROJECT_REF:-}" ] && [ -n "${SUPABASE_ACCESS_TOKEN:-}" ]; then
  (cd "$production_dir/../.." && pnpm exec supabase migration list --linked)
else
  echo "Remote migration check skipped: credentials not present. No migration push was attempted."
fi

export APP_VERSION="$release"
export NEXT_DEPLOYMENT_ID="$release"
docker compose --env-file "$env_file" -f "$production_dir/compose.yml" pull
docker compose --env-file "$env_file" -f "$production_dir/compose.yml" up -d --remove-orphans

attempt=0
until curl --fail --silent "https://${APP_DOMAIN}/api/health" | grep -q '"status":"ok"'; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 30 ]; then
    if [ -n "$previous_image" ]; then
      echo "Health failed; previous image digest was $previous_image. Follow rollback.md." >&2
    fi
    exit 1
  fi
  sleep 5
done
curl --fail --silent --head "https://${APP_DOMAIN}/auth/login" >/dev/null
echo "Deployment health and smoke passed for $release."
