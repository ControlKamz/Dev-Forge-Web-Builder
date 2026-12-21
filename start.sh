#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
pip install -q -r requirements.txt
(cd frontend && npm install && npm run build)
echo "Open: https://$CODESPACE_NAME-8000.$GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN"
exec python3 -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
