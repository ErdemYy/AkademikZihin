#!/usr/bin/env sh
set -eu
docker compose stop n8n
docker compose ps n8n
