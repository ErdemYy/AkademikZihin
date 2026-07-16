$ErrorActionPreference = 'Stop'
$productionDir = Split-Path $PSScriptRoot -Parent
$container = "akademikzihin-alert-rehearsal-$([guid]::NewGuid().ToString('N').ToLowerInvariant())"
$configuration = (Resolve-Path (Join-Path $productionDir 'monitoring\alertmanager.yml')).Path
try {
    docker run --detach --name $container --security-opt no-new-privileges:true --cap-drop ALL `
        -v "${configuration}:/etc/alertmanager/alertmanager.yml:ro" `
        prom/alertmanager:v0.32.1 `
        --config.file=/etc/alertmanager/alertmanager.yml --storage.path=/alertmanager | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Alertmanager rehearsal container failed to start.' }
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        docker exec $container amtool --alertmanager.url=http://127.0.0.1:9093 alert query *> $null
        if ($LASTEXITCODE -eq 0) { break }
        Start-Sleep -Seconds 1
    }
    docker exec $container amtool --alertmanager.url=http://127.0.0.1:9093 alert add AkademikZihinMockAlert severity=warning service=rehearsal
    if ($LASTEXITCODE -ne 0) { throw 'Mock alert creation failed.' }
    $query = docker exec $container amtool --alertmanager.url=http://127.0.0.1:9093 alert query alertname=AkademikZihinMockAlert
    if ($LASTEXITCODE -ne 0 -or ($query -join "`n") -notmatch 'AkademikZihinMockAlert') {
        throw 'Mock alert query failed.'
    }
    Write-Output 'Alertmanager mock alert creation and query rehearsal passed.'
}
finally {
    $cleanupErrorPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    docker rm -f $container *> $null
    $ErrorActionPreference = $cleanupErrorPreference
}
