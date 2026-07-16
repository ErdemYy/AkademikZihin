#!/usr/bin/env sh
set -eu

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
production_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
container="akademikzihin-alert-rehearsal-$(node -e "process.stdout.write(require('node:crypto').randomBytes(8).toString('hex'))")"
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT INT TERM

docker run --detach --name "$container" \
  --security-opt no-new-privileges:true \
  --cap-drop ALL \
  -v "$production_dir/monitoring/alertmanager.yml:/etc/alertmanager/alertmanager.yml:ro" \
  prom/alertmanager:v0.32.1 \
  --config.file=/etc/alertmanager/alertmanager.yml \
  --storage.path=/alertmanager >/dev/null

attempt=0
until docker exec "$container" amtool --alertmanager.url=http://127.0.0.1:9093 alert query >/dev/null 2>&1; do
  attempt=$((attempt + 1))
  [ "$attempt" -lt 30 ] || exit 1
  sleep 1
done
docker exec "$container" amtool --alertmanager.url=http://127.0.0.1:9093 \
  alert add AkademikZihinMockAlert severity=warning service=rehearsal
docker exec "$container" amtool --alertmanager.url=http://127.0.0.1:9093 \
  alert query alertname=AkademikZihinMockAlert | grep -q AkademikZihinMockAlert
echo "Alertmanager mock alert creation and query rehearsal passed."
