#!/usr/bin/env sh
set -eu

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
backup_file="${1:?Usage: verify-backup.sh <backup.azbk>}"
passphrase_file="${BACKUP_PASSPHRASE_FILE:?BACKUP_PASSPHRASE_FILE is required}"
temporary="$(mktemp -d)"
trap 'rm -rf "$temporary"' EXIT INT TERM

if [ -f "$backup_file.sha256" ]; then
  (cd "$(dirname "$backup_file")" && sha256sum -c "$(basename "$backup_file").sha256")
fi
node "$script_dir/crypto.mjs" decrypt "$backup_file" "$passphrase_file" "$temporary/archive.tar.gz"
tar -tzf "$temporary/archive.tar.gz" | grep -q 'manifest.json'
tar -xzf "$temporary/archive.tar.gz" -C "$temporary" manifest.json
node -e "const m=require(process.argv[1]);if(m.formatVersion!==1)process.exit(1)" \
  "$temporary/manifest.json"
echo "Backup verified: $backup_file"
