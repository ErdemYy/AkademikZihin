#!/usr/bin/env sh
set -eu

target="${1:-all}"
missing=""
invalid=""

require_variable() {
  name="$1"
  eval "value=\${$name:-}"
  if [ -z "$value" ]; then
    missing="$missing $name"
  fi
}

case "$target" in
  app|all)
    require_variable APP_ENV
    require_variable APP_URL
    require_variable APP_TIMEZONE
    case "${APP_ENV:-}" in development|test|production|'') ;; *) invalid="$invalid APP_ENV" ;; esac
    if [ -n "${APP_TIMEZONE:-}" ] && [ "$APP_TIMEZONE" != "Europe/Istanbul" ]; then
      invalid="$invalid APP_TIMEZONE"
    fi
    ;;
  n8n) ;;
  *) echo "Bilinmeyen hedef: $target" >&2; exit 2 ;;
esac

case "$target" in
  n8n|all)
    require_variable N8N_ENCRYPTION_KEY
    if [ -n "${N8N_ENCRYPTION_KEY:-}" ] && [ "${#N8N_ENCRYPTION_KEY}" -lt 32 ]; then
      invalid="$invalid N8N_ENCRYPTION_KEY"
    fi
    ;;
esac

if [ -n "$missing" ] || [ -n "$invalid" ]; then
  [ -z "$missing" ] || echo "Eksik ortam değişkenleri:$missing" >&2
  [ -z "$invalid" ] || echo "Geçersiz ortam değişkenleri:$invalid" >&2
  exit 1
fi

echo "Ortam değişkenleri doğrulandı (hedef: $target)."
