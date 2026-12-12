// Serwer meczowy: serwuje grę (dist/index.html) i prowadzi mecze przez WebSocket.
// Uruchomienie: npm start  →  http://localhost:8080  (port zmienisz zmienną PORT)
// Serwer jest autorytatywny: liczy symulację (ten sam src/sim/game.ts co w przeglądarce),
// przyjmuje od graczy tylko komendy i rozsyła migawki stanu 15 razy na sekundę.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { ClientMsg, ClientView, DEFAULT_OPTIONS, MatchOptions, ServerMsg, encodeSnapshot } from '../src/net/protocol';
import { Game, MAX_PLAYERS, MODE_NAMES, Mode } from '../src/sim/game';
import { FACTION_LIST, FactionId } from '../src/sim/rules';
import { DIFFICULTY_LIST, Difficulty } from '../src/sim/skirmish';
import { MAP_SIZES, MapParams } from '../src/sim/mapgen';

const PORT = Number(process.env.PORT || 8080);
const TICK = 1 / 30;
const SNAPSHOT_EVERY = 2;
const HTML_PATH = join(dirname(__filename), 'index.html');

interface Player { name: string; ws: WebSocket | null; faction: FactionId; view: ClientView; lastChat: number; }
interface Room {
  code: string;
  host: number;
  players: Player[];
  params: MapParams;
  mode: Mode;
  opts: MatchOptions;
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

/** Migawka jako ramka binarna. Gdy łącze nie nadąża (duży bufor), pomijamy migawkę: następna i tak niesie różnice. */
function sendSnapshot(room: Room, i: number, keys: number[]) {
  const p = room.players[i];
  if (!p.ws || p.ws.readyState !== WebSocket.OPEN) return;
  if (p.ws.bufferedAmount > 2_000_000) return;
  p.ws.send(encodeSnapshot(room.game!, i, room.since, keys, p.view));
}

const MODES: Mode[] = ['podboj', 'bitwa', 'najazd'];
const faction = (f: unknown): FactionId => (FACTION_LIST.includes(f as FactionId) ? f as FactionId : 'europa');
function sanitizeOpts(o: Partial<MatchOptions> | undefined): MatchOptions {
  return {
    regicide: o?.regicide ?? DEFAULT_OPTIONS.regicide,
    fog: o?.fog ?? DEFAULT_OPTIONS.fog,
    waves: Math.max(3, Math.min(30, Math.round(Number(o?.waves) || DEFAULT_OPTIONS.waves))),
    beasts: o?.beasts ?? DEFAULT_OPTIONS.beasts,
    nations: o?.nations ?? DEFAULT_OPTIONS.nations,
    events: o?.events ?? DEFAULT_OPTIONS.events,
    bots: Math.max(0, Math.min(3, Math.round(Number(o?.bots ?? 0)) || 0)),
    difficulty: DIFFICULTY_LIST.includes(o?.difficulty as Difficulty) ? o!.difficulty! : DEFAULT_OPTIONS.difficulty,
  };
}
const minPlayers = (m: Mode, o: MatchOptions) => (m === 'najazd' || (m !== 'obrona' && o.bots > 0) ? 1 : 2);

function log(...a: unknown[]) { console.log(new Date().toISOString().slice(11, 19), ...a); }

function broadcastLobby(room: Room) {
  room.players.forEach((p, i) => send(p.ws, {
    t: 'lobby', code: room.code, you: i, host: room.host, params: room.params, mode: room.mode, opts: room.opts,
    players: room.players.map(q => ({ name: q.name, connected: !!q.ws, faction: q.faction })),
  }));
}

function sendStart(room: Room, i: number) {
  const g = room.game!;
  send(room.players[i].ws, {
    t: 'start', params: room.params, mode: room.mode, opts: room.opts, team: i, names: g.names, spawns: g.spawns, objs: g.objectChanges(),
    factions: g.players.map(p => p.faction), allies: g.players.map(p => p.ally), ai: g.players.map(p => p.ai), colors: g.players.map((_, t) => g.colorOf(t)),
  });
  // pełna migawka od razu, żeby klient nie czekał
  room.players[i].view.reset();
  const since = room.since; room.since = Math.max(-1, g.time - 3);
  sendSnapshot(room, i, []);
  room.since = since;
}

function startGame(room: Room) {
  room.game = new Game(room.params, {
    mode: room.mode, players: room.players.length, names: room.players.map(p => p.name), factions: room.players.map(p => p.faction),
    regicide: room.opts.regicide, fog: room.opts.fog, waves: room.opts.waves, beasts: room.opts.beasts, nations: room.opts.nations, events: room.opts.events, bots: room.opts.bots, difficulty: room.opts.difficulty,
  });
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
      room.players.forEach((_, i) => sendSnapshot(room, i, keys));
      room.since = g.time;
    }
  }
  if (g.over && room.timer) {
    // po końcu meczu jeszcze kilka sekund rozsyłamy stan, potem zatrzymujemy pętlę
    room.endT ??= now;
    if (now - room.endT > 5000) {
      const keys = g.world.dirty; g.world.dirty = [];
      room.players.forEach((_, i) => sendSnapshot(room, i, keys));
      clearInterval(room.timer); room.timer = null;
      log(`pokój ${room.code}: koniec, wygrywa ${g.winnerName ?? 'nikt'}`);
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
      const mode: Mode = MODES.includes(m.mode) ? m.mode : 'podboj';
      const room: Room = {
        code: newCode(), host: 0, players: [{ name: String(m.name || 'Gracz').slice(0, 20), ws, faction: faction(m.faction), view: new ClientView(), lastChat: 0 }],
        params: sanitizeParams(m.params), mode, opts: sanitizeOpts(m.opts), game: null, timer: null, since: 0, ticks: 0, last: 0, acc: 0,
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
      room.players.push({ name: room.players.some(p => p.name === name) ? `${name} ${room.players.length + 1}` : name, ws, faction: faction(m.faction), view: new ClientView(), lastChat: 0 });
      clients.set(ws, { room, index: room.players.length - 1 });
      broadcastLobby(room);
      break;
    }
    case 'start': {
      if (!c || c.room.game || c.index !== c.room.host) return;
      if (c.room.players.length < minPlayers(c.room.mode, c.room.opts)) return send(ws, { t: 'error', text: 'Do tego trybu potrzeba co najmniej dwóch graczy albo komputerowego przeciwnika' });
      startGame(c.room);
      break;
    }
    case 'setup': {
      if (!c || c.room.game || c.index !== c.room.host) return;
      if (m.params) c.room.params = sanitizeParams(m.params);
      if (m.mode && MODES.includes(m.mode)) c.room.mode = m.mode;
      if (m.opts) c.room.opts = sanitizeOpts(m.opts);
      broadcastLobby(c.room);
      break;
    }
    case 'faction': {
      if (!c || c.room.game) return;
      c.room.players[c.index].faction = faction(m.faction);
      broadcastLobby(c.room);
      break;
    }
    case 'chat': {
      if (!c) return;
      const p = c.room.players[c.index];
      const text = String(m.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
      const now = Date.now();
      if (!text || now - p.lastChat < 400) return;
      p.lastChat = now;
      const g = c.room.game;
      // do sojuszników: tylko drużyny z tym samym numerem sojuszu (w lobby: do wszystkich)
      const allies = !!m.allies && !!g;
      c.room.players.forEach((q, i) => {
        if (allies && !g!.friends(i, c.index)) return;
        send(q.ws, { t: 'chat', from: p.name, team: c.index, text, allies });
      });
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
