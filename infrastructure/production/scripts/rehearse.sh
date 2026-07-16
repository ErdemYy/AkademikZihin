#!/usr/bin/env sh
set -eu

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
production_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
temporary="$(mktemp -d)"
env_file="$temporary/rehearsal.env"
secret="$(node -e "process.stdout.write(require('node:crypto').randomBytes(48).toString('base64'))")"
key="$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64url'))")"
trap 'docker compose --env-file "$env_file" -f "$production_dir/compose.yml" down -v --remove-orphans >/dev/null 2>&1 || true; rm -rf "$temporary"' EXIT INT TERM

cat >"$env_file" <<EOF
APP_DOMAIN=app.localhost
HOOKS_DOMAIN=hooks.localhost
AUTOMATION_DOMAIN=automation.localhost
AUTOMATION_ALLOWED_RANGES=192.0.2.0/24
ACME_EMAIL=ops@example.invalid
APP_TIMEZONE=Europe/Istanbul
APP_VERSION=rehearsal
WEB_IMAGE=akademikzihin-web:rehearsal
N8N_VERSION=2.29.10
CADDY_VERSION=2.11.4
HTTP_PORT=8080
HTTPS_PORT=8443
PRODUCTION_ENV_FILE=$env_file
NEXT_PUBLIC_SUPABASE_URL=http://host.docker.internal:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=rehearsal-public-placeholder
SUPABASE_URL=http://host.docker.internal:54321
SUPABASE_ANON_KEY=rehearsal-public-placeholder
SUPABASE_SERVICE_ROLE_KEY=rehearsal-server-placeholder
N8N_ENCRYPTION_KEY=$secret
N8N_WEBHOOK_JWT_SECRET=$secret
N8N_CALENDAR_GATEWAY_JWT_SECRET=$secret
N8N_NOTIFICATION_GATEWAY_JWT_SECRET=$secret
N8N_EMAIL_GATEWAY_JWT_SECRET=$secret
GOOGLE_TOKEN_ENCRYPTION_KEY=$key
EMAIL_TOKEN_ENCRYPTION_KEY=$key
NOTIFICATION_TOKEN_ENCRYPTION_KEY=$key
NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=$key
GRAFANA_ADMIN_PASSWORD=$secret
EOF

"$script_dir/validate.sh" "$env_file"
docker compose --env-file "$env_file" -f "$production_dir/compose.yml" build web
docker compose --env-file "$env_file" -f "$production_dir/compose.yml" up -d
attempt=0
until curl --fail --silent --insecure --http1.1 \
  --resolve app.localhost:8443:127.0.0.1 \
  https://app.localhost:8443/api/health | grep -q '"status":"ok"'; do
  attempt=$((attempt + 1))
  [ "$attempt" -lt 60 ] || exit 1
  sleep 2
done
[ "$(curl --silent --output /dev/null --write-out '%{http_code}' --insecure --http1.1 --resolve automation.localhost:8443:127.0.0.1 https://automation.localhost:8443/)" = "403" ]
[ "$(curl --silent --output /dev/null --write-out '%{http_code}' --insecure --http1.1 --resolve hooks.localhost:8443:127.0.0.1 https://hooks.localhost:8443/not-a-webhook)" = "404" ]
docker compose --env-file "$env_file" -f "$production_dir/compose.yml" restart web n8n
echo "Local production rehearsal passed: build, health, proxy boundaries and restart."
