#!/usr/bin/env bash
# Run the same SEO response check as .github/workflows/seo.yml against a local production build.
# Usage: npm run seo:ci            (build, then check)
#        SKIP_BUILD=1 npm run seo:ci (reuse the last build)
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${SEO_PORT:-3200}"
if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Port $PORT is in use; set SEO_PORT to a free port." >&2
  exit 1
fi
node scripts/recommendation-index.mts
node --test scripts/seo-snapshots.test.mts scripts/seo-recommendations.test.mts
node --import ./scripts/lib/ts-register.mjs --test scripts/sitemap.test.mts
[ "${SKIP_BUILD:-}" = "1" ] || npm run build
npx next start -p "$PORT" > "${TMPDIR:-/tmp}/allranks-seo-server.log" 2>&1 &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do
  curl --silent --fail "http://localhost:$PORT/robots.txt" >/dev/null && break
  sleep 1
done
npm run seo:check -- "http://localhost:$PORT"
