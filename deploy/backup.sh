#!/usr/bin/env bash
# Codziennie (cron): kopia bazy Korony; trzymamy 14 ostatnich.
set -euo pipefail
mkdir -p /opt/korona-kopie
cd /opt/korona/deploy
docker compose exec -T db pg_dump -U korona korona | gzip > "/opt/korona-kopie/korona-$(date +%F).sql.gz"
find /opt/korona-kopie -name 'korona-*.sql.gz' -mtime +14 -delete
