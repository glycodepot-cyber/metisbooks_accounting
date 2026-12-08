#!/bin/sh
set -e

case "${ROLE:-api}" in
  migrate)
    echo "[entrypoint] Running database migrations..."
    npx prisma migrate deploy
    ;;
  worker)
    echo "[entrypoint] Starting Votel sync polling worker..."
    exec node dist/workers/votel-sync.worker.js
    ;;
  api|*)
    echo "[entrypoint] Running database migrations..."
    npx prisma migrate deploy
    echo "[entrypoint] Starting API server..."
    exec node dist/server.js
    ;;
esac
