#!/usr/bin/env sh
set -eu
script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
if [ -z "${N8N_ENCRYPTION_KEY:-}" ]; then
  printf 'n8n encryption key (en az 32 karakter): ' >&2
  stty -echo
  trap 'stty echo' EXIT INT TERM
  IFS= read -r N8N_ENCRYPTION_KEY
  stty echo
  trap - EXIT INT TERM
  printf '\n' >&2
  export N8N_ENCRYPTION_KEY
fi
sh "$script_dir/check-environment.sh" n8n
docker compose up -d n8n
docker compose ps n8n
