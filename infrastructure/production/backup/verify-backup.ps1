$ErrorActionPreference = 'Stop'
$backupFile = $args[0]
if ([string]::IsNullOrWhiteSpace($backupFile)) { throw 'Usage: verify-backup.ps1 <backup.azbk>' }
$passphraseFile = $env:BACKUP_PASSPHRASE_FILE
if ([string]::IsNullOrWhiteSpace($passphraseFile)) { throw 'BACKUP_PASSPHRASE_FILE is required.' }
$temporary = Join-Path ([IO.Path]::GetTempPath()) "akademikzihin-verify-$([guid]::NewGuid())"
New-Item -ItemType Directory -Force -Path $temporary | Out-Null
try {
    $archive = Join-Path $temporary 'archive.tar.gz'
    node (Join-Path $PSScriptRoot 'crypto.mjs') decrypt $backupFile $passphraseFile $archive
    if ($LASTEXITCODE -ne 0) { throw 'Backup decryption failed.' }
    $listing = tar -tzf $archive
    if ($LASTEXITCODE -ne 0 -or $listing -notcontains 'manifest.json') { throw 'Backup manifest missing.' }
    tar -xzf $archive -C $temporary manifest.json
    $manifest = Get-Content -Raw -LiteralPath (Join-Path $temporary 'manifest.json') | ConvertFrom-Json
    if ($manifest.formatVersion -ne 1) { throw 'Unsupported backup format.' }
    Write-Output "Backup verified: $backupFile"
}
finally {
    if ((Resolve-Path $temporary).Path.StartsWith([IO.Path]::GetTempPath(), [StringComparison]::OrdinalIgnoreCase)) {
        Remove-Item -LiteralPath $temporary -Recurse -Force
    }
}
