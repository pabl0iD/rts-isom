// Serwer meczowy: serwuje grę (dist/index.html) i prowadzi mecze przez WebSocket.
// Uruchomienie: npm start  →  http://localhost:8080  (port zmienisz zmienną PORT)
// Serwer jest autorytatywny: liczy symulację (ten sam src/sim/game.ts co w przeglądarce),
// przyjmuje od graczy tylko komendy i rozsyła migawki stanu 15 razy na sekundę.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { ClientMsg, ServerMsg, encodeSnapshot } from '../src/net/protocol';
import { Game, MAX_PLAYERS, MODE_NAMES, Mode } from '../src/sim/game';
import { MAP_SIZES, MapParams } from '../src/sim/mapgen';

const PORT = Number(process.env.PORT || 8080);
const TICK = 1 / 30;
const SNAPSHOT_EVERY = 2;
const HTML_PATH = join(dirname(__filename), 'index.html');

interface Player { name: string; ws: WebSocket | null; }
interface Room {
  code: string;
  host: number;
  players: Player[];
  params: MapParams;
  mode: Mode;
  game: Game | null;
  timer: ReturnType<typeof setInterval> | null;
  since: number;
  ticks: number;
  last: number;
  acc: number;
  endT?: number;
}

const rooms = new Map<string, Room>();
const clients = new Map<WebSocket, { room: Room; index: number }>();

function newCode(): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let c = '';
  do { c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); } while (rooms.has(c));
  return c;
}

function send(ws: WebSocket | null, m: ServerMsg) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
}

function log(...a: unknown[]) { console.log(new Date().toISOString().slice(11, 19), ...a); }

function broadcastLobby(room: Room) {
  room.players.forEach((p, i) => send(p.ws, {
    t: 'lobby', code: room.code, you: i, host: room.host, params: room.params, mode: room.mode,
    players: room.players.map(q => ({ name: q.name, connected: !!q.ws })),
  }));
}

function sendStart(room: Room, i: number) {
  const g = room.game!;
  send(room.players[i].ws, {
    t: 'start', params: room.params, mode: room.mode, team: i, names: g.names, spawns: g.spawns, objs: g.objectChanges(),
  });
  // pełna migawka od razu, żeby klient nie czekał
  send(room.players[i].ws, encodeSnapshot(g, i, -1, []));
}

function startGame(room: Room) {
  room.game = new Game(room.params, { mode: room.mode, players: room.players.length, names: room.players.map(p => p.name) });
  room.game.world.dirty = [];
  room.since = room.game.time;
  room.players.forEach((_, i) => sendStart(room, i));
  room.last = Date.now(); room.acc = 0; room.ticks = 0;
  room.timer = setInterval(() => tick(room), 1000 * TICK);
  log(`pokój ${room.code}: start (${MODE_NAMES[room.mode]}, mapa ${room.params.size}, graczy ${room.players.length})`);
}

function tick(room: Room) {
  const g = room.game!;
  const now = Date.now();
  room.acc += Math.min(0.25, (now - room.last) / 1000);
  room.last = now;
  while (room.acc >= TICK) {
    g.step(TICK);
    room.acc -= TICK;
    room.ticks++;
    if (room.ticks % SNAPSHOT_EVERY === 0) {
      const keys = g.world.dirty; g.world.dirty = [];
      room.players.forEach((p, i) => send(p.ws, encodeSnapshot(g, i, room.since, keys)));
      room.since = g.time;
    }
  }
  if (g.over && room.timer) {
    // po końcu meczu jeszcze kilka sekund rozsyłamy stan, potem zatrzymujemy pętlę
    room.endT ??= now;
    if (now - room.endT > 5000) {
      const keys = g.world.dirty; g.world.dirty = [];
      room.players.forEach((p, i) => send(p.ws, encodeSnapshot(g, i, room.since, keys)));
      clearInterval(room.timer); room.timer = null;
      log(`pokój ${room.code}: koniec, wygrywa ${g.winner !== null ? g.names[g.winner] : 'nikt'}`);
    }
  }
}

function leave(ws: WebSocket) {
  const c = clients.get(ws);
  if (!c) return;
  clients.delete(ws);
  const { room, index } = c;
  const p = room.players[index];
  if (!p || p.ws !== ws) return;
  if (!room.game) {
    room.players.splice(index, 1);
    for (const cc of clients.values()) if (cc.room === room && cc.index > index) cc.index--;
    if (room.host >= room.players.length || room.host === index) room.host = 0;
  } else {
    p.ws = null;
    log(`pokój ${room.code}: ${p.name} rozłączony`);
  }
  if (!room.players.some(q => q.ws)) {
    if (room.timer) clearInterval(room.timer);
    rooms.delete(room.code);
    log(`pokój ${room.code}: zamknięty`);
    return;
  }
  if (!room.game) broadcastLobby(room);
}

function sanitizeParams(p: MapParams): MapParams {
  const size = MAP_SIZES.some(s => s.size === p?.size) ? p.size : 256;
  const type = ['kontynent', 'wyspy', 'lad'].includes(p?.type) ? p.type : 'kontynent';
  const seed = String(p?.seed ?? 'gniezno-966').slice(0, 40) || 'gniezno-966';
  return { seed, size, type };
}

function handle(ws: WebSocket, m: ClientMsg) {
  const c = clients.get(ws);
  switch (m.t) {
    case 'create': {
      if (c) leave(ws);
      const mode: Mode = m.mode === 'bitwa' ? 'bitwa' : 'podboj';
      const room: Room = {
        code: newCode(), host: 0, players: [{ name: String(m.name || 'Gracz').slice(0, 20), ws }],
        params: sanitizeParams(m.params), mode, game: null, timer: null, since: 0, ticks: 0, last: 0, acc: 0,
      };
      rooms.set(room.code, room);
      clients.set(ws, { room, index: 0 });
      log(`pokój ${room.code}: utworzony przez ${room.players[0].name}`);
      broadcastLobby(room);
      break;
    }
    case 'join': {
      if (c) leave(ws);
      const room = rooms.get(String(m.code || '').toUpperCase().trim());
      const name = String(m.name || 'Gracz').slice(0, 20);
      if (!room) return send(ws, { t: 'error', text: 'Nie ma pokoju o takim kodzie' });
      if (room.game) {
        // powrót po rozłączeniu: to samo imię zajmuje swoje miejsce
        const i = room.players.findIndex(p => !p.ws && p.name === name);
        if (i < 0) return send(ws, { t: 'error', text: 'Ta gra już trwa' });
        room.players[i].ws = ws;
        clients.set(ws, { room, index: i });
        log(`pokój ${room.code}: ${name} wrócił`);
        return sendStart(room, i);
      }
      if (room.players.length >= MAX_PLAYERS) return send(ws, { t: 'error', text: `Pokój jest pełny (najwyżej ${MAX_PLAYERS} graczy)` });
      room.players.push({ name: room.players.some(p => p.name === name) ? `${name} ${room.players.length + 1}` : name, ws });
      clients.set(ws, { room, index: room.players.length - 1 });
      broadcastLobby(room);
      break;
    }
    case 'start': {
      if (!c || c.room.game || c.index !== c.room.host) return;
      if (c.room.players.length < 2) return send(ws, { t: 'error', text: 'Do gry potrzeba co najmniej dwóch graczy' });
      startGame(c.room);
      break;
    }
    case 'leave': leave(ws); break;
    case 'cmd': {
      if (!c || !c.room.game || !m.c || typeof m.c !== 'object') return;
      try { c.room.game.command(c.index, m.c); } catch (e) { log('zła komenda', e); }
      break;
    }
  }
}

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
  if (req.url === '/health') { res.writeHead(200); res.end(`ok, pokoje: ${rooms.size}`); return; }
  res.writeHead(404); res.end();
});

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 64 * 1024 });
wss.on('connection', ws => {
  ws.on('message', data => {
    let m: ClientMsg;
    try { m = JSON.parse(String(data)); } catch { return; }
    handle(ws, m);
  });
  ws.on('close', () => leave(ws));
});

http.listen(PORT, () => {
  log(`Serwer gry działa: http://localhost:${PORT}`);
  log('Znajomi w tej samej sieci: http://<adres-IP-tego-komputera>:' + PORT);
});
