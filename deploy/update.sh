#!/usr/bin/env bash
# Co 5 minut (cron): gdy na gałęzi release jest nowa wersja, buduje ją i dopiero po udanym budowaniu podmienia grę.
# Zwykłe wypchnięcia na main nie ruszają serwera (świat i mecze nie są przerywane przy każdej zmianie).
# Świat Korony zapisuje się przy zatrzymaniu, więc gracze tracą najwyżej chwilę połączenia.
set -euo pipefail
exec 9>/var/lock/korona-update
flock -n 9 || exit 0
BRANCH=${KORONA_BRANCH:-release}
cd /opt/korona
git fetch -q origin "$BRANCH"
NEW=$(git rev-parse "origin/$BRANCH")
OLD=$(cat .deployed 2>/dev/null || git rev-parse HEAD)
# samonaprawa: gra nie działa (np. pierwsze uruchomienie po instalacji się nie udało) -> budujemy i startujemy od nowa
if [ ! -f .deployed ] || [ -z "$(cd deploy && docker compose ps --status running -q app 2>/dev/null)" ]; then
  echo "$(date -Is) gra nie działa: uruchamiam ${NEW:0:7}"
  git checkout -q --force "$NEW"
  cd deploy
  if docker compose up -d --build; then echo "$NEW" > ../.deployed; rm -f ../.failed; echo "$(date -Is) gotowe"; else echo "$(date -Is) start nieudany, ponowię za 5 minut"; fi
  exit 0
fi
[ "$NEW" = "$OLD" ] && exit 0
# ta wersja już raz się nie zbudowała: czekamy na następną
[ -f .failed ] && [ "$(cat .failed)" = "$NEW" ] && exit 0
echo "$(date -Is) aktualizacja ${OLD:0:7} -> ${NEW:0:7}"
git checkout -q --force "$NEW"
cd deploy
if docker compose build -q app; then
  docker compose up -d
  # Caddyfile jest podpięty jako plik: po zmianie trzeba odtworzyć kontener, inaczej widzi starą wersję
  git -C .. diff --quiet "$OLD" "$NEW" -- deploy/Caddyfile 2>/dev/null || docker compose up -d --force-recreate caddy
  echo "$NEW" > ../.deployed
  docker image prune -f >/dev/null
  docker builder prune -f --filter until=72h >/dev/null 2>&1 || true
  echo "$(date -Is) gotowe"
else
  echo "$(date -Is) BŁĄD budowania: zostaje ${OLD:0:7}"
  cd .. && git checkout -q --force "$OLD"
  # następna próba dopiero przy kolejnej wersji (bez pętli budowania co 5 minut)
  echo "$NEW" > .failed
fi
