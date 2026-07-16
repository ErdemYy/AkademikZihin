$ErrorActionPreference = 'Stop'
$productionDir = Split-Path $PSScriptRoot -Parent
$temporary = Join-Path ([IO.Path]::GetTempPath()) "akademikzihin-production-$([guid]::NewGuid())"
$envFile = Join-Path $temporary 'rehearsal.env'
New-Item -ItemType Directory -Force -Path $temporary | Out-Null
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$secretBytes = New-Object byte[] 48
$keyBytes = New-Object byte[] 32
$rng.GetBytes($secretBytes)
$rng.GetBytes($keyBytes)
$rng.Dispose()
$secret = [Convert]::ToBase64String($secretBytes)
$key = [Convert]::ToBase64String($keyBytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
@"
APP_DOMAIN=app.localhost
HOOKS_DOMAIN=hooks.localhost
AUTOMATION_DOMAIN=automation.localhost
AUTOMATION_ALLOWED_RANGES=192.0.2.0/24
ACME_EMAIL=ops@example.invalid
APP_TIMEZONE=Europe/Istanbul
APP_VERSION=rehearsal
WEB_IMAGE=akademikzihin-web:rehearsal
N8N_VERSION=2.29.10
CADDY_VERSION=2.11.4
HTTP_PORT=8080
HTTPS_PORT=8443
PRODUCTION_ENV_FILE=$($envFile.Replace('\', '/'))
NEXT_PUBLIC_SUPABASE_URL=http://host.docker.internal:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=rehearsal-public-placeholder
SUPABASE_URL=http://host.docker.internal:54321
SUPABASE_ANON_KEY=rehearsal-public-placeholder
SUPABASE_SERVICE_ROLE_KEY=rehearsal-server-placeholder
N8N_ENCRYPTION_KEY=$secret
N8N_WEBHOOK_JWT_SECRET=$secret
N8N_CALENDAR_GATEWAY_JWT_SECRET=$secret
N8N_NOTIFICATION_GATEWAY_JWT_SECRET=$secret
N8N_EMAIL_GATEWAY_JWT_SECRET=$secret
GOOGLE_TOKEN_ENCRYPTION_KEY=$key
EMAIL_TOKEN_ENCRYPTION_KEY=$key
NOTIFICATION_TOKEN_ENCRYPTION_KEY=$key
NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=$key
GRAFANA_ADMIN_PASSWORD=$secret
"@ | Set-Content -LiteralPath $envFile -Encoding ascii

try {
    & (Join-Path $PSScriptRoot 'validate.ps1') $envFile
    docker compose --env-file $envFile -f (Join-Path $productionDir 'compose.yml') build web
    if ($LASTEXITCODE -ne 0) { throw 'Production web image build failed.' }
    docker compose --env-file $envFile -f (Join-Path $productionDir 'compose.yml') up -d
    if ($LASTEXITCODE -ne 0) { throw 'Production services failed to start.' }
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        $status = docker inspect --format='{{.State.Health.Status}}' akademikzihin-production-web-1 2>$null
        if ($status -eq 'healthy') { break }
        Start-Sleep -Seconds 2
    }
    $health = $null
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        $health = curl.exe --silent --insecure --http1.1 --resolve app.localhost:8443:127.0.0.1 https://app.localhost:8443/api/health
        if ($LASTEXITCODE -eq 0 -and $health -match '"status":"ok"') { break }
        Start-Sleep -Seconds 2
    }
    if ($LASTEXITCODE -ne 0 -or $health -notmatch '"status":"ok"') {
        docker compose --env-file $envFile -f (Join-Path $productionDir 'compose.yml') logs --tail 100 caddy
        throw 'Caddy to web smoke failed.'
    }
    $automationStatus = curl.exe --silent --output NUL --write-out '%{http_code}' --insecure --http1.1 --resolve automation.localhost:8443:127.0.0.1 https://automation.localhost:8443/
    if ($automationStatus -ne '403') { throw "n8n editor boundary expected 403, got $automationStatus." }
    $hookStatus = curl.exe --silent --output NUL --write-out '%{http_code}' --insecure --http1.1 --resolve hooks.localhost:8443:127.0.0.1 https://hooks.localhost:8443/not-a-webhook
    if ($hookStatus -ne '404') { throw "Webhook boundary expected 404, got $hookStatus." }
    docker compose --env-file $envFile -f (Join-Path $productionDir 'compose.yml') restart web n8n
    if ($LASTEXITCODE -ne 0) { throw 'Restart rehearsal failed.' }
    Write-Output 'Local production rehearsal passed: build, health, proxy boundaries and restart.'
}
finally {
    $cleanupErrorPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    docker compose --env-file $envFile -f (Join-Path $productionDir 'compose.yml') down -v --remove-orphans *> $null
    $ErrorActionPreference = $cleanupErrorPreference
    if ((Test-Path -LiteralPath $temporary) -and
        (Resolve-Path $temporary).Path.StartsWith([IO.Path]::GetTempPath(), [StringComparison]::OrdinalIgnoreCase)) {
        Remove-Item -LiteralPath $temporary -Recurse -Force
    }
}
