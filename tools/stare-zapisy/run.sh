#!/bin/sh
# Prawdziwe zapisy i powtórki ze starych wersji gry → test/stare (do testu migracji: npm run test:zapisy).
# Użycie: sh tools/stare-zapisy/run.sh 0.63.1 70d1786   (wersja i commit; z katalogu repozytorium)
set -e
V=$1; C=$2; WT=/tmp/korona-stare/$V
[ -d "$WT" ] || git worktree add -f --detach "$WT" "$C"
ln -sfn "$PWD/node_modules" "$WT/node_modules"
npx esbuild tools/stare-zapisy/gen.ts --bundle --platform=node --format=esm --alias:@old="$WT/src" --outfile=/tmp/korona-stare/gen-$V.mjs --log-level=warning
VER=$V OUT=test/stare node /tmp/korona-stare/gen-$V.mjs
if grep -q KoronaSes "$WT/src/net/korona-ses.ts" 2>/dev/null; then
  npx esbuild tools/stare-zapisy/genkor.ts --bundle --platform=node --format=esm --packages=external --alias:@old="$WT/src" --outfile=/tmp/korona-stare/genkor-$V.mjs --log-level=warning
  VER=$V OUT=test/stare node /tmp/korona-stare/genkor-$V.mjs
fi
