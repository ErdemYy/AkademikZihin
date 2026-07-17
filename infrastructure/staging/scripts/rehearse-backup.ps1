$ErrorActionPreference = "Stop"

$stagingDir = Split-Path -Parent $PSScriptRoot
$root = Resolve-Path (Join-Path $stagingDir "..\..")
$productionDir = Join-Path $root "infrastructure\production"
$temporary = Join-Path ([IO.Path]::GetTempPath()) "akademikzihin-staging-backup-$([guid]::NewGuid())"
$suffix = [guid]::NewGuid().ToString("N").ToLowerInvariant()
$sourceVolume = "akademikzihin_staging_backup_source_$suffix"
$targetVolume = "akademikzihin_staging_backup_target_$suffix"
$restoreDatabase = "akademikzihin_staging_restore_$suffix"
$passphraseFile = Join-Path $temporary "backup-passphrase"
$backupOutputDir = Join-Path $temporary "backups"
$metricDir = Join-Path $temporary "metrics"
$expected = "akademikzihin-staging-backup-$suffix"
New-Item -ItemType Directory -Force -Path $temporary, $backupOutputDir, $metricDir | Out-Null

$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$passphraseBytes = New-Object byte[] 48
$rng.GetBytes($passphraseBytes)
$rng.Dispose()
[Convert]::ToBase64String($passphraseBytes) |
  Set-Content -LiteralPath $passphraseFile -Encoding ascii -NoNewline

try {
  docker volume create $sourceVolume | Out-Null
  docker volume create $targetVolume | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Temporary n8n volumes could not be created." }
  docker run --rm -e EXPECTED=$expected -v "${sourceVolume}:/source" alpine:3.22.1 sh -c 'printf "%s" "$EXPECTED" > /source/rehearsal.txt'
  if ($LASTEXITCODE -ne 0) { throw "n8n backup fixture could not be created." }

  docker exec supabase_db_akademikzihin psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c "create database $restoreDatabase;" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Isolated restore database could not be created." }
  $bootstrapSql = @'
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists vector with schema extensions;
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create or replace function auth.role() returns text language sql stable as $$ select null::text $$;
create table if not exists auth.users (
  id uuid primary key,
  email text
);
create schema if not exists storage;
drop schema if exists public cascade;
'@
  $bootstrapSql | docker exec -i supabase_db_akademikzihin psql -U postgres -d $restoreDatabase -v ON_ERROR_STOP=1 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Restore target prerequisites could not be created." }

  $env:ALLOW_PARTIAL_BACKUP = "false"
  $env:BACKUP_DATABASE_SCHEMAS = "public private supabase_migrations"
  $env:BACKUP_DIR = $backupOutputDir
  $env:BACKUP_METRIC_DIR = $metricDir
  $env:BACKUP_PASSPHRASE_FILE = $passphraseFile
  $env:N8N_VOLUME = $sourceVolume
  $env:DATABASE_URL = "postgresql://postgres:postgres@host.docker.internal:54322/postgres"
  $backupResult = & (Join-Path $productionDir "backup\backup.ps1")
  $backupFile = @($backupResult)[-1]
  if (-not (Test-Path -LiteralPath $backupFile)) { throw "Encrypted backup artifact was not created." }
  & (Join-Path $productionDir "backup\verify-backup.ps1") $backupFile

  $env:ALLOW_RESTORE = "YES"
  $env:RESTORE_CLEAN = "false"
  $env:RESTORE_SKIP_SERVICE_STOP = "true"
  $env:N8N_VOLUME = $targetVolume
  $env:RESTORE_DATABASE_URL = "postgresql://postgres:postgres@host.docker.internal:54322/$restoreDatabase"
  & (Join-Path $productionDir "restore\restore.ps1") $backupFile

  $restored = docker run --rm -v "${targetVolume}:/target:ro" alpine:3.22.1 cat /target/rehearsal.txt
  if ($LASTEXITCODE -ne 0 -or $restored -ne $expected) {
    throw "Restored n8n volume content does not match."
  }
  $tableCount = docker exec supabase_db_akademikzihin psql -U postgres -d $restoreDatabase -Atc "select count(*) from pg_tables where schemaname='public';"
  if ($LASTEXITCODE -ne 0 -or [int]$tableCount -lt 1) {
    throw "Restored database schema verification failed."
  }
  if (-not (Test-Path -LiteralPath "$backupFile.sha256")) { throw "Backup checksum is missing." }
  if (-not (Test-Path -LiteralPath (Join-Path $metricDir "akademikzihin_backup.prom"))) {
    throw "Backup age metric is missing."
  }

  Write-Output "Encrypted database+n8n backup, checksum, metric and isolated restore rehearsal passed."
}
finally {
  $savedErrorActionPreference = $ErrorActionPreference
  $ErrorActionPreference = "SilentlyContinue"
  docker exec supabase_db_akademikzihin psql -U postgres -d postgres -c "select pg_terminate_backend(pid) from pg_stat_activity where datname='$restoreDatabase';" *> $null
  docker exec supabase_db_akademikzihin psql -U postgres -d postgres -c "drop database if exists $restoreDatabase;" *> $null
  docker volume rm -f $sourceVolume $targetVolume *> $null
  $ErrorActionPreference = $savedErrorActionPreference
  if ((Test-Path -LiteralPath $temporary) -and
    (Resolve-Path $temporary).Path.StartsWith([IO.Path]::GetTempPath(), [StringComparison]::OrdinalIgnoreCase)) {
    Remove-Item -LiteralPath $temporary -Recurse -Force
  }
}
