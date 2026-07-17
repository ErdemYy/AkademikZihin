#!/usr/bin/env sh
set -eu

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
staging_dir="$(CDPATH= cd -- "$script_dir/.." && pwd)"
env_file="${1:-$staging_dir/env.staging}"

[ -f "$env_file" ] || { echo "Staging env file missing." >&2; exit 1; }
[ "$(stat -c '%a' "$env_file")" = "600" ] || {
  echo "Staging env file must be chmod 600." >&2
  exit 1
}

required_values="
APP_DOMAIN
HOOKS_DOMAIN
AUTOMATION_DOMAIN
ACME_EMAIL
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
N8N_ENCRYPTION_KEY
N8N_WEBHOOK_JWT_SECRET
N8N_CALENDAR_GATEWAY_JWT_SECRET
N8N_NOTIFICATION_GATEWAY_JWT_SECRET
N8N_EMAIL_GATEWAY_JWT_SECRET
APP_ENCRYPTION_KEY
GRAFANA_ADMIN_PASSWORD
BACKUP_PASSPHRASE_FILE
"

for variable in $required_values; do
  grep -Eq "^${variable}=.+" "$env_file" || {
    echo "Required staging variable is empty: $variable" >&2
    exit 1
  }
done

grep -Eq '^APP_DOMAIN=[^ ]*staging[^ ]*$' "$env_file" || {
  echo "APP_DOMAIN must be an explicit staging hostname." >&2
  exit 1
}
grep -Eq '^HOOKS_DOMAIN=[^ ]*staging[^ ]*$' "$env_file" || {
  echo "HOOKS_DOMAIN must be an explicit staging hostname." >&2
  exit 1
}
grep -Eq '^AUTOMATION_DOMAIN=[^ ]*staging[^ ]*$' "$env_file" || {
  echo "AUTOMATION_DOMAIN must be an explicit staging hostname." >&2
  exit 1
}

if grep -Eqi '(^|=)(changeme|replace-me|todo|production-secret)([[:space:]]|$)' "$env_file"; then
  echo "Placeholder or production-labelled value detected." >&2
  exit 1
fi

passphrase_file="$(sed -n 's/^BACKUP_PASSPHRASE_FILE=//p' "$env_file")"
[ -f "$passphrase_file" ] || {
  echo "Backup passphrase file does not exist." >&2
  exit 1
}
[ "$(stat -c '%a' "$passphrase_file")" = "600" ] || {
  echo "Backup passphrase file must be chmod 600." >&2
  exit 1
}

echo "Staging secret contract and file permissions passed."
