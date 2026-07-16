$ErrorActionPreference = 'Stop'
$productionDir = Split-Path $PSScriptRoot -Parent
$envFile = if ($args[0]) { $args[0] } else { Join-Path $productionDir 'env.production.example' }
$previousEnvFile = $env:PRODUCTION_ENV_FILE
$env:PRODUCTION_ENV_FILE = $envFile
docker compose --env-file $envFile -f (Join-Path $productionDir 'compose.yml') config --quiet
if ($LASTEXITCODE -ne 0) { throw 'Core compose validation failed.' }
docker compose --env-file $envFile -f (Join-Path $productionDir 'compose.yml') -f (Join-Path $productionDir 'compose.monitoring.yml') config --quiet
if ($LASTEXITCODE -ne 0) { throw 'Monitoring compose validation failed.' }
docker run --rm `
    -e APP_DOMAIN=app.example.com `
    -e HOOKS_DOMAIN=hooks.example.com `
    -e AUTOMATION_DOMAIN=automation.example.com `
    -e ACME_EMAIL=ops@example.invalid `
    -v "$($productionDir):/production:ro" `
    caddy:2.11.4-alpine caddy validate --config /production/Caddyfile
if ($LASTEXITCODE -ne 0) { throw 'Caddy validation failed.' }
docker run --rm --entrypoint promtool -v "$($productionDir)\monitoring:/etc/prometheus:ro" prom/prometheus:v3.11.0 check config /etc/prometheus/prometheus.yml
if ($LASTEXITCODE -ne 0) { throw 'Prometheus validation failed.' }
$env:PRODUCTION_ENV_FILE = $previousEnvFile
Write-Output 'Production configuration validation passed.'
