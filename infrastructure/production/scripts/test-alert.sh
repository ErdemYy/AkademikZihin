#!/usr/bin/env sh
set -eu

production_dir="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
env_file="${PRODUCTION_ENV_FILE:-$production_dir/env.production}"
docker compose --env-file "$env_file" \
  -f "$production_dir/compose.yml" \
  -f "$production_dir/compose.monitoring.yml" \
  exec -T alertmanager \
  amtool --alertmanager.url=http://127.0.0.1:9093 alert add \
  AkademikZihinMockAlert severity=warning service=rehearsal
docker compose --env-file "$env_file" \
  -f "$production_dir/compose.yml" \
  -f "$production_dir/compose.monitoring.yml" \
  exec -T alertmanager \
  amtool --alertmanager.url=http://127.0.0.1:9093 alert query alertname=AkademikZihinMockAlert
