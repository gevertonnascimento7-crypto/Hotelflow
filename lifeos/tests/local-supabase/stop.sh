#!/usr/bin/env bash
docker rm -f lo-db lo-auth lo-rest lo-storage >/dev/null 2>&1 || true
echo "parado"
