$ErrorActionPreference = 'Stop'
$scriptDir = $PSScriptRoot
$productionDir = Split-Path $scriptDir -Parent
$backupDir = if ($env:BACKUP_DIR) { $env:BACKUP_DIR } else { Join-Path $productionDir 'backups' }
$passphraseFile = $env:BACKUP_PASSPHRASE_FILE
if ([string]::IsNullOrWhiteSpace($passphraseFile)) { throw 'BACKUP_PASSPHRASE_FILE is required.' }
$timestamp = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
$staging = Join-Path ([IO.Path]::GetTempPath()) "akademikzihin-backup-$([guid]::NewGuid())"
$archive = Join-Path $staging "akademikzihin-$timestamp.tar.gz"
$output = Join-Path $backupDir "akademikzihin-$timestamp.azbk"
$metricDir = if ($env:BACKUP_METRIC_DIR) { $env:BACKUP_METRIC_DIR } else { Join-Path $productionDir 'monitoring\runtime' }
New-Item -ItemType Directory -Force -Path $staging, $backupDir, $metricDir | Out-Null
try {
    @{
        createdAt = (Get-Date).ToUniversalTime().ToString('o')
        databaseIncluded = -not [string]::IsNullOrWhiteSpace($env:DATABASE_URL)
        databaseSchemas = if ($env:BACKUP_DATABASE_SCHEMAS) { $env:BACKUP_DATABASE_SCHEMAS } else { 'public private supabase_migrations' }
        formatVersion = 1
        n8nVolume = if ($env:N8N_VOLUME) { $env:N8N_VOLUME } else { 'akademikzihin-production_n8n_data' }
    } | ConvertTo-Json -Compress | Set-Content -LiteralPath (Join-Path $staging 'manifest.json') -Encoding ascii

    if ($env:DATABASE_URL) {
        $databaseSchemas = if ($env:BACKUP_DATABASE_SCHEMAS) { $env:BACKUP_DATABASE_SCHEMAS } else { 'public private supabase_migrations' }
        $schemaArgs = @($databaseSchemas -split '\s+' | Where-Object { $_ } | ForEach-Object { "--schema=$_" })
        docker run --rm -e DATABASE_URL -v "${staging}:/backup" postgres:17.6-alpine pg_dump --format=custom --no-owner --no-acl @schemaArgs --file=/backup/database.dump $env:DATABASE_URL
        if ($LASTEXITCODE -ne 0) { throw 'pg_dump failed.' }
    } elseif ($env:ALLOW_PARTIAL_BACKUP -ne 'true') {
        throw 'DATABASE_URL is required unless ALLOW_PARTIAL_BACKUP=true.'
    }

    $n8nVolume = if ($env:N8N_VOLUME) { $env:N8N_VOLUME } else { 'akademikzihin-production_n8n_data' }
    docker volume inspect $n8nVolume *> $null
    if ($LASTEXITCODE -eq 0) {
        docker run --rm -v "${n8nVolume}:/source:ro" -v "${staging}:/backup" alpine:3.22.1 tar -czf /backup/n8n-volume.tar.gz -C /source .
        if ($LASTEXITCODE -ne 0) { throw 'n8n volume backup failed.' }
    } elseif ($env:ALLOW_PARTIAL_BACKUP -ne 'true') {
        throw "n8n volume not found: $n8nVolume"
    }

    $entries = @('manifest.json')
    if (Test-Path (Join-Path $staging 'database.dump')) { $entries += 'database.dump' }
    if (Test-Path (Join-Path $staging 'n8n-volume.tar.gz')) { $entries += 'n8n-volume.tar.gz' }
    tar -czf $archive -C $staging @entries
    if ($LASTEXITCODE -ne 0) { throw 'Archive creation failed.' }
    node (Join-Path $scriptDir 'crypto.mjs') encrypt $archive $passphraseFile $output
    if ($LASTEXITCODE -ne 0) { throw 'Backup encryption failed.' }
    (Get-FileHash -Algorithm SHA256 -LiteralPath $output).Hash.ToLowerInvariant() + "  $(Split-Path $output -Leaf)" |
        Set-Content -LiteralPath "$output.sha256" -Encoding ascii
    "akademikzihin_backup_last_success_timestamp_seconds $([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())" |
        Set-Content -LiteralPath (Join-Path $metricDir 'akademikzihin_backup.prom') -Encoding ascii
    Write-Output $output
}
finally {
    if ((Resolve-Path $staging).Path.StartsWith([IO.Path]::GetTempPath(), [StringComparison]::OrdinalIgnoreCase)) {
        Remove-Item -LiteralPath $staging -Recurse -Force
    }
}
