#!/usr/bin/env bash
# Expose an agent over a public HTTPS URL via a cloudflared quick tunnel, then
# start the agent advertising that URL (awal x402 pay rejects http/localhost).
#
# Usage: scripts/serve-tunneled.sh <agent> <port>
#   e.g. scripts/serve-tunneled.sh researcher 3001
#        scripts/serve-tunneled.sh writer 3002
set -euo pipefail

AGENT="${1:?usage: serve-tunneled.sh <agent> <port>}"
PORT="${2:?usage: serve-tunneled.sh <agent> <port>}"
LOG="/tmp/agora-cf-$AGENT.log"

command -v cloudflared >/dev/null || { echo "cloudflared not found — brew install cloudflared"; exit 1; }

# Start the quick tunnel first; it gets a public URL from the edge before the
# origin is even up, so we can read the URL and pass it to the agent.
cloudflared tunnel --url "http://localhost:$PORT" > "$LOG" 2>&1 &
CF_PID=$!
trap 'kill "$CF_PID" 2>/dev/null || true' EXIT

URL=""
for _ in $(seq 1 40); do
  URL="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOG" | head -1 || true)"
  [ -n "$URL" ] && break
  sleep 1
done
if [ -z "$URL" ]; then
  echo "[tunnel] failed to obtain a tunnel URL; cloudflared log:"; cat "$LOG"; exit 1
fi

echo "[tunnel] $AGENT  http://localhost:$PORT  →  $URL"
SELF_ENDPOINT="$URL" npm run "dev:$AGENT"
