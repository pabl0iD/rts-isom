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

const PORT = Number(process.env.PORT || 8080);
const HTML_PATH = join(dirname(__filename), 'index.html');

function log(...a: unknown[]) { console.log(new Date().toISOString().slice(11, 19), ...a); }
const server = new RoomServer({ log, silentMs: Number(process.env.SILENT_MS) || undefined });
const conns = new Map<WebSocket, Conn>();
const rooms = server.rooms;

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
  if (req.url === '/health') { res.writeHead(200); res.end(`ok, pokoje: ${rooms.size}`); return; }
  res.writeHead(404); res.end();
});

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 64 * 1024 });
wss.on('connection', ws => {
  const conn: Conn = { send: d => ws.send(d), isOpen: () => ws.readyState === WebSocket.OPEN, buffered: () => ws.bufferedAmount };
  conns.set(ws, conn);
  ws.on('message', data => {
    let m: ClientMsg;
    try { m = JSON.parse(String(data)); } catch { return; }
    server.handle(conn, m);
  });
  ws.on('close', () => { server.leave(conn); conns.delete(ws); });
});

http.listen(PORT, () => {
  log(`Serwer gry działa: http://localhost:${PORT}`);
  log('Znajomi w tej samej sieci: http://<adres-IP-tego-komputera>:' + PORT);
});
