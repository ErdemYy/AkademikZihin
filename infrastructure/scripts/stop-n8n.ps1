$ErrorActionPreference = 'Stop'
docker compose stop n8n
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
docker compose ps n8n
