#!/usr/bin/env bash
# Visita à app para o vídeo publicitário (parte 2): rotas reais, GPS emulado, gravação dos ecrãs em movimento.
set -euo pipefail
PGURL=${E2E_PG_ADMIN:-postgres://postgres:postgres@localhost}
DB=frota_e2e_$$
psql "$PGURL/postgres" -q -c "create database $DB"
trap 'kill $API $PREV 2>/dev/null || true; [ -n "${KEEP_DB:-}" ] && echo "BD mantida: $DB" || psql "$PGURL/postgres" -q -c "drop database if exists $DB with (force)"' EXIT
DATABASE_URL="$PGURL/$DB" npx tsx db/migrate.ts >/dev/null
psql "$PGURL/$DB" -q -c "alter role app_api login password 'app_api_local'"
E2E_PLACES_FILE=tests/e2e/fixtures/rotas-reais.json SYSTEM_DATABASE_URL="$PGURL/$DB" node tests/e2e/seed.mjs
# chaves VAPID só desta demonstração (geradas agora, não guardadas): o ecrã dos alertas mostra as notificações disponíveis
VAPID_JSON=$(node -e "console.log(JSON.stringify(require('web-push').generateVAPIDKeys()))")
export VAPID_PUBLIC_KEY=$(echo "$VAPID_JSON" | node -pe 'JSON.parse(require("fs").readFileSync(0)).publicKey') VAPID_PRIVATE_KEY=$(echo "$VAPID_JSON" | node -pe 'JSON.parse(require("fs").readFileSync(0)).privateKey')
APPURL=$(echo "$PGURL" | sed -E 's#//[^@]+@#//app_api:app_api_local@#')
PUBLIC_BASE_URL=https://insightfrota.vercel.app DATABASE_URL="$APPURL/$DB" SYSTEM_DATABASE_URL="$PGURL/$DB" E2E_ROAD_NAME=N10 E2E_ROAD_LIMIT=80 E2E_ROUTING_STUB=1 E2E_ROUTES_FILE=tests/e2e/fixtures/rotas-reais.json E2E_DEMO_PROVINCES=tests/e2e/fixtures/provincias-demo.geojson API_PORT=3001 npx tsx server/dev.ts > test-results-api.log 2>&1 & API=$!
node scripts/copy-ocr.mjs >/dev/null
# mapa REAL (OpenFreeMap), como em produção
VITE_E2E=1 npx vite build --outDir dist-e2e >/dev/null
npx vite preview --outDir dist-e2e --port 4173 --strictPort >/dev/null 2>&1 & PREV=$!
sleep 6
SYSTEM_DATABASE_URL="$PGURL/$DB" node tests/e2e/promo-tour.cjs
