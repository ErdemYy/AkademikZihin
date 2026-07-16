$ErrorActionPreference = 'Stop'
$productionDir = Split-Path $PSScriptRoot -Parent
$temporary = Join-Path ([IO.Path]::GetTempPath()) "akademikzihin-backup-rehearsal-$([guid]::NewGuid())"
$suffix = [guid]::NewGuid().ToString('N').ToLowerInvariant()
$sourceVolume = "akademikzihin_backup_source_$suffix"
$targetVolume = "akademikzihin_backup_target_$suffix"
$passphraseFile = Join-Path $temporary 'backup-passphrase'
$backupOutputDir = Join-Path $temporary 'backups'
$metricDir = Join-Path $temporary 'metrics'
$expected = "akademikzihin-backup-rehearsal-$suffix"
New-Item -ItemType Directory -Force -Path $temporary, $backupOutputDir, $metricDir | Out-Null

$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$passphraseBytes = New-Object byte[] 48
$rng.GetBytes($passphraseBytes)
$rng.Dispose()
[Convert]::ToBase64String($passphraseBytes) |
    Set-Content -LiteralPath $passphraseFile -Encoding ascii -NoNewline

try {
    docker volume create $sourceVolume | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Backup rehearsal source volume creation failed.' }
    docker volume create $targetVolume | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Backup rehearsal target volume creation failed.' }
    docker run --rm -e EXPECTED=$expected -v "${sourceVolume}:/source" alpine:3.22.1 sh -c 'printf "%s" "$EXPECTED" > /source/rehearsal.txt'
    if ($LASTEXITCODE -ne 0) { throw 'Backup rehearsal fixture creation failed.' }

    $env:ALLOW_PARTIAL_BACKUP = 'true'
    $env:BACKUP_DIR = $backupOutputDir
    $env:BACKUP_METRIC_DIR = $metricDir
    $env:BACKUP_PASSPHRASE_FILE = $passphraseFile
    $env:N8N_VOLUME = $sourceVolume
    $backupResult = & (Join-Path $productionDir 'backup\backup.ps1')
    $backupFile = @($backupResult)[-1]
    if (-not (Test-Path -LiteralPath $backupFile)) { throw 'Encrypted backup artifact was not created.' }
    & (Join-Path $productionDir 'backup\verify-backup.ps1') $backupFile

    $env:ALLOW_RESTORE = 'YES'
    $env:RESTORE_SKIP_SERVICE_STOP = 'true'
    $env:N8N_VOLUME = $targetVolume
    & (Join-Path $productionDir 'restore\restore.ps1') $backupFile
    $restored = docker run --rm -v "${targetVolume}:/target:ro" alpine:3.22.1 cat /target/rehearsal.txt
    if ($LASTEXITCODE -ne 0 -or $restored -ne $expected) {
        throw 'Restored n8n volume content does not match the backup fixture.'
    }

    $hashFile = "$backupFile.sha256"
    if (-not (Test-Path -LiteralPath $hashFile)) { throw 'Backup checksum file was not created.' }
    Write-Output 'Encrypted backup verification and isolated volume restore rehearsal passed.'
}
finally {
    $cleanupErrorPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    docker volume rm -f $sourceVolume $targetVolume *> $null
    $ErrorActionPreference = $cleanupErrorPreference
    if ((Test-Path -LiteralPath $temporary) -and
        (Resolve-Path $temporary).Path.StartsWith([IO.Path]::GetTempPath(), [StringComparison]::OrdinalIgnoreCase)) {
        Remove-Item -LiteralPath $temporary -Recurse -Force
    }
}
