#!/usr/bin/env bash
# Co 5 minut (cron): gdy na GitHubie jest nowa wersja, pobiera ją i przebudowuje grę.
# Świat Korony zapisuje się przy zatrzymaniu, więc gracze tracą najwyżej chwilę połączenia.
set -euo pipefail
cd /opt/korona
git fetch -q origin main
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] && exit 0
echo "$(date -Is) aktualizacja $(git rev-parse --short HEAD) -> $(git rev-parse --short origin/main)"
git reset -q --hard origin/main
cd deploy
docker compose build -q app
docker compose up -d app caddy
docker image prune -f >/dev/null
