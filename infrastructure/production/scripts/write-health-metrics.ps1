$ErrorActionPreference = 'Stop'
$productionDir = Split-Path $PSScriptRoot -Parent
$metricDir = if ($env:BACKUP_METRIC_DIR) { $env:BACKUP_METRIC_DIR } else { Join-Path $productionDir 'monitoring\runtime' }
New-Item -ItemType Directory -Force -Path $metricDir | Out-Null
$status = 0
if ($env:DATABASE_URL) {
    docker run --rm postgres:17.6-alpine pg_isready -d $env:DATABASE_URL
    if ($LASTEXITCODE -eq 0) { $status = 1 }
}
"akademikzihin_database_health $status" | Set-Content -LiteralPath (Join-Path $metricDir 'akademikzihin_database.prom') -Encoding ascii
