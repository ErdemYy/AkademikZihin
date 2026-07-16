$ErrorActionPreference = 'Stop'
$productionDir = Split-Path $PSScriptRoot -Parent
$envFile = if ($env:PRODUCTION_ENV_FILE) { $env:PRODUCTION_ENV_FILE } else { Join-Path $productionDir 'env.production' }
$files = @('-f', (Join-Path $productionDir 'compose.yml'), '-f', (Join-Path $productionDir 'compose.monitoring.yml'))
docker compose --env-file $envFile @files exec -T alertmanager amtool --alertmanager.url=http://127.0.0.1:9093 alert add AkademikZihinMockAlert severity=warning service=rehearsal
if ($LASTEXITCODE -ne 0) { throw 'Mock alert creation failed.' }
docker compose --env-file $envFile @files exec -T alertmanager amtool --alertmanager.url=http://127.0.0.1:9093 alert query alertname=AkademikZihinMockAlert
if ($LASTEXITCODE -ne 0) { throw 'Mock alert query failed.' }
