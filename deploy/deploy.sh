#!/usr/bin/env bash
set -euo pipefail

APP=/opt/skillcheck
REPO=${SKILLCHECK_REPO:-https://github.com/Pinilla/skillcheck.git}
export PATH=/opt/node/bin:$PATH

if [ ! -d "$APP/.git" ]; then
  sudo mkdir -p "$APP"
  sudo chown "$USER:$USER" "$APP"
  git clone "$REPO" "$APP"
fi

cd "$APP"
git fetch origin main
git checkout --detach origin/main
echo "Deploying $(git log -1 --format='%h %s')"

npm ci --no-audit --no-fund
npm run build
npm test

sudo systemctl restart skillcheck
sleep 2
code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3500/healthz)
if [ "$code" != "200" ]; then
  echo "The game didn't answer after the restart (HTTP $code). Check: journalctl -u skillcheck -n 50" >&2
  exit 1
fi
echo "Deployed. https://skillcheck.pinillaweb.org"
