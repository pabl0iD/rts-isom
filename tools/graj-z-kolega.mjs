// Gra z kolegą przez internet bez VPS: serwer gry na tym komputerze + darmowy tunel Cloudflare
// (bez konta i bez otwierania portów w routerze). Uruchomienie: npm run online  albo  node tools/graj-z-kolega.mjs
// Komputer musi być włączony, dopóki gracie. Link zmienia się przy każdym uruchomieniu.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = String(process.env.PORT || 8080);
const win = process.platform === 'win32';
const server = join(root, 'dist', 'server.cjs');

if (!existsSync(server)) {
  console.error('Brak dist/server.cjs. Pobierz całe repozytorium (z folderem dist) albo zbuduj grę: npm install && npm run build');
  process.exit(1);
}

const kids = [];
const stop = () => { for (const k of kids) { try { k.kill(); } catch { /* już zamknięty */ } } process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

console.log(`\n1/2  Uruchamiam serwer gry na porcie ${PORT}…`);
const srv = spawn(process.execPath, [server], { cwd: root, env: { ...process.env, PORT }, stdio: ['ignore', 'inherit', 'inherit'] });
kids.push(srv);
srv.on('exit', code => { console.error(`Serwer gry zakończył pracę (kod ${code}). Może port ${PORT} jest zajęty? Spróbuj: PORT=8090 npm run online`); stop(); });

setTimeout(() => {
  console.log('2/2  Otwieram darmowy tunel Cloudflare (za pierwszym razem pobiera się program cloudflared, ok. 30 MB)…\n');
  const args = ['--yes', 'cloudflared@0.9.0', 'tunnel', '--no-autoupdate', '--url', `http://localhost:${PORT}`];
  const tun = spawn(win ? 'npx.cmd' : 'npx', args, { cwd: root, shell: win, stdio: ['ignore', 'pipe', 'pipe'] });
  kids.push(tun);
  let shown = false;
  const scan = buf => {
    const text = buf.toString();
    const m = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m && !shown) {
      shown = true;
      const line = '═'.repeat(64);
      console.log(`\n${line}\n  Gra jest dostępna przez internet!\n\n  Link dla kolegi (i dla Ciebie):  ${m[0]}\n\n  1. Otwórzcie link w przeglądarce (komputer albo telefon).\n  2. Ty: „Przez sieć” → „Załóż grę”, ustaw tryb i opcje.\n  3. Kolega: „Przez sieć” → wpisuje kod pokoju → „Dołącz”.\n  4. Ty klikasz „Start”.\n\n  Ten komputer musi zostać włączony. Zamknięcie: Ctrl+C.\n${line}\n`);
    }
    if (/error|failed/i.test(text) && !shown) process.stderr.write(text);
  };
  tun.stdout.on('data', scan);
  tun.stderr.on('data', scan);
  tun.on('exit', code => {
    if (!shown) console.error(`\nTunel się nie uruchomił (kod ${code}). Sprawdź internet albo zainstaluj cloudflared ręcznie: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/\nW tej samej sieci Wi‑Fi możecie grać bez tunelu: http://<adres-IP-tego-komputera>:${PORT}`);
    stop();
  });
}, 1200);
