#!/usr/bin/env bash
# Korona: instalacja na świeżym serwerze (Ubuntu 22.04/24.04 albo Debian 12), jako root.
# Najprościej: przy zakładaniu serwera wklej w pole „Cloud config” (Hetzner) albo „User data”:
#   #cloud-config
#   runcmd:
#     - curl -fsSL https://raw.githubusercontent.com/pabl0iD/rts-isom/release/deploy/install.sh | bash
# Własna domena: w ostatniej linii „| DOMAIN=gra.twojadomena.pl bash” (domena musi wskazywać na IP serwera).
set -euo pipefail
REPO=${REPO:-https://github.com/pabl0iD/rts-isom.git}
BRANCH=${KORONA_BRANCH:-release}
DIR=/opt/korona
export DEBIAN_FRONTEND=noninteractive
log() { echo "[korona] $*"; }

log "pakiety"
apt-get update -y -q
apt-get install -y -q git curl ca-certificates openssl ufw cron logrotate
command -v docker >/dev/null || { log "docker"; curl -fsSL https://get.docker.com | sh; }

log "zapora (SSH z limitem prób, 80, 443)"
ufw limit 22/tcp >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw --force enable >/dev/null

log "kod gry ($BRANCH)"
[ -d "$DIR/.git" ] || git clone -q -b "$BRANCH" "$REPO" "$DIR"
cd "$DIR/deploy"

if [ ! -f .env ]; then
  # publiczny adres serwera: metadane Hetznera, inaczej zapytanie w sieci, inaczej pierwszy adres karty
  IP=$(curl -fsS -m 3 http://169.254.169.254/hetzner/v1/metadata/public-ipv4 2>/dev/null || curl -fsS -m 5 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
  DOM=${DOMAIN:-$(echo "$IP" | tr . -).sslip.io}
  umask 077
  cat > .env <<ENV
DOMAIN=$DOM
POSTGRES_PASSWORD=$(openssl rand -hex 18)
KORONA_SIZE=${KORONA_SIZE:-1024}
KORONA_DAYS=${KORONA_DAYS:-14}
ENV
  log "adres gry: https://$DOM"
fi

log "aktualizacje, kopie zapasowe, rotacja dzienników"
# skrypty wołane wprost z repozytorium: ich nowe wersje docierają razem z grą
chmod 755 /opt/korona/deploy/update.sh /opt/korona/deploy/backup.sh
ln -sf /opt/korona/deploy/update.sh /usr/local/bin/korona-update
ln -sf /opt/korona/deploy/backup.sh /usr/local/bin/korona-backup
cat > /etc/cron.d/korona <<CRON
*/5 * * * * root KORONA_BRANCH=$BRANCH /bin/bash /opt/korona/deploy/update.sh >> /var/log/korona-update.log 2>&1
17 4 * * * root /bin/bash /opt/korona/deploy/backup.sh >> /var/log/korona-backup.log 2>&1
CRON
cat > /etc/logrotate.d/korona <<ROT
/var/log/korona-*.log {
  weekly
  rotate 4
  compress
  missingok
  notifempty
}
ROT
systemctl enable --now cron >/dev/null 2>&1 || true

log "start (pierwsze budowanie trwa kilka minut)"
# nieudany start (np. chwilowy limit pobrań z Docker Hub) nie przerywa instalacji: trzy próby co minutę
# (z blokadą aktualizacji, żeby cron nie budował równolegle); gdy wszystkie zawiodą, cron ponawia co 5 minut sam
exec 9>/var/lock/korona-update
flock 9
for i in 1 2 3; do
  if docker compose up -d --build; then git -C "$DIR" rev-parse HEAD > "$DIR/.deployed"; break; fi
  log "start nieudany (próba $i), ponawiam za minutę"; sleep 60
done
flock -u 9
[ -f "$DIR/.deployed" ] || log "gra jeszcze nie wystartowała: aktualizator ponowi start sam co 5 minut (dziennik: /var/log/korona-update.log)"

log "gotowe: https://$(grep '^DOMAIN=' .env | cut -d= -f2)"
