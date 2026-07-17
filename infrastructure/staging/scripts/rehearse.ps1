$ErrorActionPreference = "Stop"

$stagingDir = Split-Path -Parent $PSScriptRoot
$root = Resolve-Path (Join-Path $stagingDir "..\..")
$compose = Join-Path $stagingDir "compose.yml"
$example = Join-Path $stagingDir "env.staging.example"
$temporaryEnv = Join-Path ([System.IO.Path]::GetTempPath()) "akademikzihin-staging-rehearsal-$PID.env"
$originalLocation = Get-Location

function New-HexSecret([int]$Bytes = 32) {
  $buffer = New-Object byte[] $Bytes
  $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $generator.GetBytes($buffer) } finally { $generator.Dispose() }
  return ([BitConverter]::ToString($buffer) -replace "-", "").ToLowerInvariant()
}

try {
  $status = & cmd.exe /d /c "pnpm exec supabase status -o env 2>NUL"
  if ($LASTEXITCODE -ne 0) { throw "Local Supabase is not running." }
  $values = @{}
  foreach ($line in $status) {
    if ($line -cmatch '^([A-Z_]+)="(.*)"$') { $values[$Matches[1]] = $Matches[2] }
  }
  $restUrl = $values["REST_URL"]
  $supabaseUrl = $restUrl -replace '/rest/v1$', ''
  $serviceKey = if ($values["SECRET_KEY"]) { $values["SECRET_KEY"] } else { $values["SERVICE_ROLE_KEY"] }
  $anonKey = if ($values["PUBLISHABLE_KEY"]) { $values["PUBLISHABLE_KEY"] } else { $values["ANON_KEY"] }
  if (-not $supabaseUrl -or -not $serviceKey -or -not $anonKey) {
    throw "Could not resolve local Supabase runtime values."
  }

  $lines = Get-Content $example
  $overrides = @{
    "NEXT_PUBLIC_SUPABASE_URL" = $supabaseUrl
    "NEXT_PUBLIC_SUPABASE_ANON_KEY" = $anonKey
    "SUPABASE_URL" = $supabaseUrl
    "SUPABASE_ANON_KEY" = $anonKey
    "SUPABASE_SERVICE_ROLE_KEY" = $serviceKey
    "N8N_SUPABASE_URL" = "http://host.docker.internal:54321"
    "N8N_ENCRYPTION_KEY" = New-HexSecret
    "N8N_WEBHOOK_JWT_SECRET" = New-HexSecret
    "N8N_CALENDAR_GATEWAY_JWT_SECRET" = New-HexSecret
    "N8N_NOTIFICATION_GATEWAY_JWT_SECRET" = New-HexSecret
    "N8N_EMAIL_GATEWAY_JWT_SECRET" = New-HexSecret
    "APP_ENCRYPTION_KEY" = New-HexSecret
    "GRAFANA_ADMIN_PASSWORD" = New-HexSecret
    "STAGING_ENV_FILE" = $temporaryEnv
    "HTTP_PORT" = "18080"
    "HTTPS_PORT" = "18443"
  }
  $rendered = foreach ($line in $lines) {
    if ($line -cmatch '^([A-Z_][A-Z0-9_]*)=') {
      $name = $Matches[1]
      if ($overrides.ContainsKey($name)) { "$name=$($overrides[$name])" } else { $line }
    } else { $line }
  }
  [IO.File]::WriteAllLines($temporaryEnv, $rendered, [Text.UTF8Encoding]::new($false))

  Set-Location $root
  docker compose --env-file $temporaryEnv -f $compose config --quiet
  if ($LASTEXITCODE -ne 0) { throw "Staging Compose config failed." }
  docker compose --env-file $temporaryEnv -f $compose build web
  if ($LASTEXITCODE -ne 0) { throw "Staging web image build failed." }
  docker compose --env-file $temporaryEnv -f $compose up -d web n8n
  if ($LASTEXITCODE -ne 0) { throw "Staging rehearsal services failed to start." }

  $healthy = $false
  $savedErrorActionPreference = $ErrorActionPreference
  $ErrorActionPreference = "SilentlyContinue"
  try {
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
      docker compose --env-file $temporaryEnv -f $compose exec -T web node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>$null
      $webOk = $LASTEXITCODE -eq 0
      docker compose --env-file $temporaryEnv -f $compose exec -T n8n wget --spider -q http://127.0.0.1:5678/healthz 2>$null
      $n8nOk = $LASTEXITCODE -eq 0
      if ($webOk -and $n8nOk) { $healthy = $true; break }
      Start-Sleep -Seconds 2
    }
  }
  finally {
    $ErrorActionPreference = $savedErrorActionPreference
  }
  if (-not $healthy) { throw "Staging rehearsal health checks timed out." }
  docker compose --env-file $temporaryEnv -f $compose restart n8n | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "n8n restart failed." }
  $restartHealthy = $false
  $savedErrorActionPreference = $ErrorActionPreference
  $ErrorActionPreference = "SilentlyContinue"
  try {
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
      docker compose --env-file $temporaryEnv -f $compose exec -T n8n wget --spider -q http://127.0.0.1:5678/healthz 2>$null
      if ($LASTEXITCODE -eq 0) { $restartHealthy = $true; break }
      Start-Sleep -Seconds 2
    }
  }
  finally {
    $ErrorActionPreference = $savedErrorActionPreference
  }
  if (-not $restartHealthy) { throw "n8n did not become healthy after restart." }
  Write-Output "Local production-like staging rehearsal passed (web + n8n, ephemeral secrets)."
}
finally {
  try {
    Set-Location $root
    docker compose --env-file $temporaryEnv -f $compose down -v --remove-orphans 2>$null
  } catch {}
  Set-Location $originalLocation
  Remove-Item -LiteralPath $temporaryEnv -Force -ErrorAction SilentlyContinue
}
