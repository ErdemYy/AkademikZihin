#!/usr/bin/env sh
set -eu

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
staging_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
env_file="${1:-${STAGING_ENV_FILE:-$staging_dir/env.staging}}"

services="web n8n caddy"
for service in $services; do
  container="$(
    docker compose --env-file "$env_file" -f "$staging_dir/compose.yml" ps -q "$service"
  )"
  [ -n "$container" ] || { echo "Missing container: $service" >&2; exit 1; }
  state="$(docker inspect --format '{{.State.Status}}' "$container")"
  [ "$state" = "running" ] || { echo "Service is not running: $service" >&2; exit 1; }
  health="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$container")"
  [ "$health" = "healthy" ] || [ "$service" = "caddy" ] || {
    echo "Service is not healthy: $service" >&2
    exit 1
  }
done

echo "Staging container health passed."
