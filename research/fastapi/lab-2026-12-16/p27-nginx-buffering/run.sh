#!/bin/sh
# Nginx (default proxy settings) in front of Uvicorn: when do streamed chunks reach the client?
set -u
cd "$(dirname "$0")"
docker network create kblab-p27 >/dev/null
docker run -d --rm --name kbp27-app --network kblab-p27 --network-alias app -v "$(pwd):/p:ro" -w /p kb-fastapi-lab:0.168.1 python -m uvicorn app:app --host 0.0.0.0 --port 8000 >/dev/null
docker run -d --rm --name kbp27-proxy --network kblab-p27 --network-alias proxy -v "$(pwd)/nginx.conf:/etc/nginx/nginx.conf:ro" nginx:1.29-alpine >/dev/null
sleep 4
docker run --rm --network kblab-p27 -v "$(pwd):/p:ro" kb-fastapi-lab:0.168.1 python /p/client.py
docker run --rm nginx:1.29-alpine nginx -v 2>&1
docker stop kbp27-app kbp27-proxy >/dev/null
docker network rm kblab-p27 >/dev/null
