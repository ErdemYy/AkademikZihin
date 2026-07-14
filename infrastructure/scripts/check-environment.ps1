[CmdletBinding()]
param(
    [ValidateSet('app', 'n8n', 'all')]
    [string]$Target = 'all'
)

$ErrorActionPreference = 'Stop'
$missing = [System.Collections.Generic.List[string]]::new()
$invalid = [System.Collections.Generic.List[string]]::new()

function Test-RequiredVariable {
    param([Parameter(Mandatory)][string]$Name)
    $value = [Environment]::GetEnvironmentVariable($Name)
    if ([string]::IsNullOrWhiteSpace($value)) {
        $missing.Add($Name)
    }
}

if ($Target -in @('app', 'all')) {
    @('APP_ENV', 'APP_URL', 'APP_TIMEZONE') | ForEach-Object { Test-RequiredVariable $_ }
    if ($env:APP_ENV -and $env:APP_ENV -notin @('development', 'test', 'production')) {
        $invalid.Add('APP_ENV')
    }
    if ($env:APP_TIMEZONE -and $env:APP_TIMEZONE -ne 'Europe/Istanbul') {
        $invalid.Add('APP_TIMEZONE')
    }
}

if ($Target -in @('n8n', 'all')) {
    Test-RequiredVariable 'N8N_ENCRYPTION_KEY'
    if ($env:N8N_ENCRYPTION_KEY -and $env:N8N_ENCRYPTION_KEY.Length -lt 32) {
        $invalid.Add('N8N_ENCRYPTION_KEY')
    }
}

if ($missing.Count -gt 0 -or $invalid.Count -gt 0) {
    if ($missing.Count -gt 0) { Write-Error "Eksik ortam değişkenleri: $($missing -join ', ')." }
    if ($invalid.Count -gt 0) { Write-Error "Geçersiz ortam değişkenleri: $($invalid -join ', ')." }
    exit 1
}

Write-Output "Ortam değişkenleri doğrulandı (hedef: $Target)."
