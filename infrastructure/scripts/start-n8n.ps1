$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($env:N8N_ENCRYPTION_KEY)) {
    $secureKey = Read-Host 'n8n encryption key (en az 32 karakter)' -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
    try {
        $env:N8N_ENCRYPTION_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    }
}
& "$PSScriptRoot/check-environment.ps1" -Target n8n
docker compose up -d n8n
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
docker compose ps n8n
