$ErrorActionPreference = 'Stop'
if ($env:ALLOW_RESTORE -ne 'YES') { throw 'Set ALLOW_RESTORE=YES after reviewing the restore runbook.' }
$backupFile = $args[0]
if ([string]::IsNullOrWhiteSpace($backupFile)) { throw 'Usage: restore.ps1 <backup.azbk>' }
$productionDir = Split-Path $PSScriptRoot -Parent
$backupDir = Join-Path $productionDir 'backup'
$passphraseFile = $env:BACKUP_PASSPHRASE_FILE
if ([string]::IsNullOrWhiteSpace($passphraseFile)) { throw 'BACKUP_PASSPHRASE_FILE is required.' }
$temporary = Join-Path ([IO.Path]::GetTempPath()) "akademikzihin-restore-$([guid]::NewGuid())"
New-Item -ItemType Directory -Force -Path $temporary | Out-Null
try {
    & (Join-Path $backupDir 'verify-backup.ps1') $backupFile
    $archive = Join-Path $temporary 'archive.tar.gz'
    node (Join-Path $backupDir 'crypto.mjs') decrypt $backupFile $passphraseFile $archive
    tar -xzf $archive -C $temporary
    if (Test-Path (Join-Path $temporary 'database.dump')) {
        if ([string]::IsNullOrWhiteSpace($env:RESTORE_DATABASE_URL)) { throw 'RESTORE_DATABASE_URL is required.' }
        $cleanArgs = if ($env:RESTORE_CLEAN -eq 'false') { @() } else { @('--clean', '--if-exists') }
        docker run --rm -e RESTORE_DATABASE_URL -v "${temporary}:/backup:ro" postgres:17.6-alpine pg_restore @cleanArgs --no-owner --no-acl --dbname=$env:RESTORE_DATABASE_URL /backup/database.dump
        if ($LASTEXITCODE -ne 0) { throw 'Database restore failed.' }
    }
    if (Test-Path (Join-Path $temporary 'n8n-volume.tar.gz')) {
        $n8nVolume = if ($env:N8N_VOLUME) { $env:N8N_VOLUME } else { 'akademikzihin-production_n8n_data' }
        if ($env:RESTORE_SKIP_SERVICE_STOP -ne 'true') {
            docker compose -f (Join-Path $productionDir 'compose.yml') stop n8n
            if ($LASTEXITCODE -ne 0) { throw 'n8n service stop failed.' }
        }
        docker volume inspect $n8nVolume *> $null
        if ($LASTEXITCODE -ne 0) { throw "n8n restore volume not found: $n8nVolume" }
        docker run --rm -v "${n8nVolume}:/target" alpine:3.22.1 sh -c 'find /target -mindepth 1 -delete'
        if ($LASTEXITCODE -ne 0) { throw 'n8n restore volume cleanup failed.' }
        docker run --rm -v "${n8nVolume}:/target" -v "${temporary}:/backup:ro" alpine:3.22.1 tar -xzf /backup/n8n-volume.tar.gz -C /target
        if ($LASTEXITCODE -ne 0) { throw 'n8n volume restore failed.' }
    }
    Write-Output 'Restore completed. Run health and smoke checks before reopening traffic.'
}
finally {
    if ((Resolve-Path $temporary).Path.StartsWith([IO.Path]::GetTempPath(), [StringComparison]::OrdinalIgnoreCase)) {
        Remove-Item -LiteralPath $temporary -Recurse -Force
    }
}
