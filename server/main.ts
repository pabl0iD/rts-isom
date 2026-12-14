// Serwer meczowy: serwuje grę (dist/index.html) i prowadzi mecze przez WebSocket.
// Uruchomienie: npm start  →  http://localhost:8080  (port zmienisz zmienną PORT)
// Serwer jest autorytatywny: liczy symulację (ten sam src/sim/game.ts co w przeglądarce),
// przyjmuje od graczy tylko komendy i rozsyła migawki stanu 15 razy na sekundę.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { ClientMsg } from '../src/net/protocol';
import { Conn, RoomServer } from '../src/net/rooms';
import { KoronaServer } from './korona';
import { MemStore, PgStore } from './store';
import type { MapType } from '../src/sim/mapgen';

const PORT = Number(process.env.PORT || 8080);
const HTML_PATH = join(dirname(__filename), 'index.html');

function log(...a: unknown[]) { console.log(new Date().toISOString().slice(11, 19), ...a); }
const server = new RoomServer({ log, silentMs: Number(process.env.SILENT_MS) || undefined });
const conns = new Map<WebSocket, Conn>();
const rooms = server.rooms;

// Korona: trwały świat. Włączona, gdy jest baza (DATABASE_URL) albo KORONA=1 (zapis do pliku korona.json).
const env = process.env;
const koronaOn = !!env.DATABASE_URL || env.KORONA === '1';
const korona = koronaOn ? new KoronaServer(env.DATABASE_URL ? new PgStore(env.DATABASE_URL) : new MemStore(env.KORONA_FILE || join(process.cwd(), 'korona.json')), {
  log,
  size: Number(env.KORONA_SIZE) || 1024,
  type: (['kontynent', 'lad', 'wyspy'].includes(env.KORONA_TYPE ?? '') ? env.KORONA_TYPE : 'kontynent') as MapType,
  days: Number(env.KORONA_DAYS) || 14,
  holdHours: Number(env.KORONA_HOLD_H) || 12,
  breakMin: Number(env.KORONA_BREAK_MIN) || 30,
}) : null;

const http = createServer((req, res) => {
  if (req.url === '/' || req.url?.startsWith('/?') || req.url === '/index.html') {
    try {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(readFileSync(HTML_PATH));
    } catch {
      res.writeHead(500); res.end('Brak dist/index.html: uruchom npm run build');
    }
    return;
  }
  // pliki aplikacji instalowanej (manifest, service worker, ikony) obok strony gry
  const pwaFile = req.url?.match(/^\/(manifest\.webmanifest|sw\.js|(?:apple-touch-icon|icon(?:-maskable)?-\d+)\.png)$/)?.[1];
  if (pwaFile) {
    try {
      const type = pwaFile.endsWith('.png') ? 'image/png' : pwaFile.endsWith('.js') ? 'text/javascript' : 'application/manifest+json';
      res.writeHead(200, { 'content-type': type, 'cache-control': pwaFile === 'sw.js' ? 'no-cache' : 'max-age=86400' });
      res.end(readFileSync(join(dirname(__filename), pwaFile)));
    } catch { res.writeHead(404); res.end(); }
    return;
  }
  if (req.url === '/health') { res.writeHead(200); res.end(`ok, pokoje: ${rooms.size}${korona ? `, korona: ${korona.game ? 'trwa' : 'przerwa'}` : ''}`); return; }
  // stan Korony dla menu gry (także ze strony na GitHub Pages: stąd CORS)
  if (req.url === '/api/korona') {
    const head = { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'no-cache' };
    if (!korona) { res.writeHead(200, head); res.end('{"on":false}'); return; }
    korona.info().then(i => { res.writeHead(200, head); res.end(JSON.stringify(i)); }, () => { res.writeHead(500, head); res.end('{"on":false}'); });
    return;
  }
  res.writeHead(404); res.end();
});

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 64 * 1024 });
wss.on('connection', (ws, req) => {
  // adres gracza (limity kont w Koronie). Nagłówkom ufamy tylko za własnym pośrednikiem: Caddy w sieci dockera
  // albo tunel Cloudflare na tej samej maszynie (połączenie z adresu prywatnego) lub przy TRUST_PROXY=1.
  // Wtedy CF-Connecting-IP (ustawia go Cloudflare) albo OSTATNI wpis X-Forwarded-For (dopisany przez nasz pośrednik);
  // pierwszy wpis podaje sam klient, więc dało się nim obejść limity.
  const remote = req.socket.remoteAddress ?? '?';
  const trusted = process.env.TRUST_PROXY === '1' || /^(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^::1$|^f[cd]/i.test(remote);
  const cf = String(req.headers['cf-connecting-ip'] ?? '').trim();
  const fwd = String(req.headers['x-forwarded-for'] ?? '').split(',').map(x => x.trim()).filter(Boolean).pop() ?? '';
  const conn: Conn = { send: d => ws.send(d), isOpen: () => ws.readyState === WebSocket.OPEN, buffered: () => ws.bufferedAmount, ip: (trusted && (cf || fwd)) || remote };
  conns.set(ws, conn);
  ws.on('message', data => {
    let m: ClientMsg;
    try { m = JSON.parse(String(data)); } catch { return; }
    if (korona && (m.t === 'kenter' || korona.owns(conn))) { if (korona.handle(conn, m)) return; }
    server.handle(conn, m);
  });
  ws.on('close', () => { korona?.leave(conn); server.leave(conn); conns.delete(ws); });
});

// zatrzymanie (aktualizacja, restart kontenera): zapis świata Korony przed wyjściem
let stopping = false;
async function shutdown(sig: string) {
  if (stopping) return;
  stopping = true;
  log(`${sig}: zapisuję i kończę`);
  try { await korona?.stop(); } catch (e) { log('zapis przy zamknięciu nieudany', e); }
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

// Korona, która nie wystartuje (baza niedostępna), nie gasi serwera: zwykłe mecze działają dalej
if (korona) korona.start().then(() => log(korona.broken ? 'Korona wstrzymana (zapis świata się nie wczytał)' : `Korona działa (${env.DATABASE_URL ? 'PostgreSQL' : 'plik'})`), e => { korona.broken = 'Korona jest chwilowo niedostępna (baza danych). Zwykłe mecze działają.'; log('Korona nie wystartowała', e); });

http.listen(PORT, () => {
  log(`Serwer gry działa: http://localhost:${PORT}`);
  log('Znajomi w tej samej sieci: http://<adres-IP-tego-komputera>:' + PORT);
});
