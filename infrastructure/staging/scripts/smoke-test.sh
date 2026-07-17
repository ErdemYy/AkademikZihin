#!/usr/bin/env sh
set -eu

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
staging_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
env_file="${1:-${STAGING_ENV_FILE:-$staging_dir/env.staging}}"

set -a
. "$env_file"
set +a

curl --fail --silent --show-error "https://${APP_DOMAIN}/api/health" |
  grep -q '"status":"ok"'
curl --fail --silent --show-error --head "https://${APP_DOMAIN}/auth/login" >/dev/null

webhook_status="$(
  curl --silent --output /dev/null --write-out '%{http_code}' \
    "https://${HOOKS_DOMAIN}/not-a-webhook"
)"
[ "$webhook_status" = "404" ] || {
  echo "Webhook host must deny unknown paths with 404." >&2
  exit 1
}

automation_status="$(
  curl --silent --output /dev/null --write-out '%{http_code}' \
    "https://${AUTOMATION_DOMAIN}/"
)"
case "$automation_status" in
  200|302|401|403) ;;
  *) echo "Unexpected protected editor status: $automation_status" >&2; exit 1 ;;
esac

echo "Public staging health, login, webhook boundary and editor boundary passed."
