#!/usr/bin/env sh
set -eu

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
production_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
env_file="${1:-$production_dir/env.production.example}"
export PRODUCTION_ENV_FILE="$env_file"

docker compose --env-file "$env_file" -f "$production_dir/compose.yml" config --quiet
docker compose --env-file "$env_file" \
  -f "$production_dir/compose.yml" \
  -f "$production_dir/compose.monitoring.yml" config --quiet
docker run --rm \
  -e APP_DOMAIN=app.example.com \
  -e HOOKS_DOMAIN=hooks.example.com \
  -e AUTOMATION_DOMAIN=automation.example.com \
  -e ACME_EMAIL=ops@example.invalid \
  -v "$production_dir/Caddyfile:/etc/caddy/Caddyfile:ro" \
  caddy:2.11.4-alpine caddy validate --config /etc/caddy/Caddyfile
docker run --rm \
  --entrypoint promtool \
  -v "$production_dir/monitoring:/etc/prometheus:ro" \
  prom/prometheus:v3.11.0 \
  check config /etc/prometheus/prometheus.yml
echo "Production configuration validation passed."
