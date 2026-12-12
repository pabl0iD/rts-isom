// Pokoje i mecze: ten sam kod działa w serwerze Node.js (WebSocket) i w przeglądarce gospodarza (WebRTC).
// Serwer jest autorytatywny: liczy symulację, przyjmuje od graczy tylko komendy i rozsyła migawki 15 razy na sekundę.
import { ClientMsg, ClientView, DEFAULT_OPTIONS, MatchOptions, ServerMsg, encodeSnapshot } from './protocol';
import { Game, MAX_PLAYERS, MODE_NAMES, Mode, PACE_LIST, Pace } from '../sim/game';
import { FACTION_LIST, FactionId } from '../sim/rules';
import { DIFFICULTY_LIST, Difficulty } from '../sim/skirmish';
import { MAP_SIZES, MapParams } from '../sim/mapgen';

/** Łącze z jednym graczem: WebSocket, kanał WebRTC albo pętla w tej samej przeglądarce. */
export interface Conn {
  send(data: string | ArrayBuffer): void;
  isOpen(): boolean;
  /** Ile bajtów czeka w buforze wysyłki (do pomijania migawek, gdy łącze nie nadąża). */
  buffered(): number;
}

const TICK = 1 / 30;
const SNAPSHOT_EVERY = 2;

interface Player { name: string; conn: Conn | null; faction: FactionId; view: ClientView; lastChat: number; }
interface Room {
  code: string; host: number; players: Player[]; params: MapParams; mode: Mode; opts: MatchOptions;
  game: Game | null; timer: ReturnType<typeof setInterval> | null; since: number; ticks: number; last: number; acc: number; endT?: number;
}

const MODES: Mode[] = ['podboj', 'bitwa', 'najazd'];
const faction = (f: unknown): FactionId => (FACTION_LIST.includes(f as FactionId) ? f as FactionId : 'europa');
export function sanitizeOpts(o: Partial<MatchOptions> | undefined): MatchOptions {
  return {
    regicide: o?.regicide ?? DEFAULT_OPTIONS.regicide,
    fog: o?.fog ?? DEFAULT_OPTIONS.fog,
    waves: Math.max(3, Math.min(30, Math.round(Number(o?.waves) || DEFAULT_OPTIONS.waves))),
    beasts: o?.beasts ?? DEFAULT_OPTIONS.beasts,
    nations: o?.nations ?? DEFAULT_OPTIONS.nations,
    events: o?.events ?? DEFAULT_OPTIONS.events,
    pace: PACE_LIST.includes(o?.pace as Pace) ? o!.pace! : DEFAULT_OPTIONS.pace,
    bots: Math.max(0, Math.min(3, Math.round(Number(o?.bots ?? 0)) || 0)),
    difficulty: DIFFICULTY_LIST.includes(o?.difficulty as Difficulty) ? o!.difficulty! : DEFAULT_OPTIONS.difficulty,
  };
}
const minPlayers = (m: Mode, o: MatchOptions) => (m === 'najazd' || (m !== 'obrona' && o.bots > 0) ? 1 : 2);
function sanitizeParams(p: MapParams): MapParams {
  const size = MAP_SIZES.some(s => s.size === p?.size) ? p.size : 256;
  const type = ['kontynent', 'wyspy', 'lad'].includes(p?.type) ? p.type : 'kontynent';
  const seed = String(p?.seed ?? 'gniezno-966').slice(0, 40) || 'gniezno-966';
  return { seed, size, type };
}

export interface RoomServerOptions {
  log?: (...a: unknown[]) => void;
  /** Stały kod pokoju (gra przez przeglądarkę: kod to adres gospodarza). */
  fixedCode?: string;
}

export class RoomServer {
  rooms = new Map<string, Room>();
  private clients = new Map<Conn, { room: Room; index: number }>();
  private log: (...a: unknown[]) => void;

  constructor(private readonly o: RoomServerOptions = {}) { this.log = o.log ?? (() => {}); }

  private newCode(): string {
    if (this.o.fixedCode) return this.o.fixedCode;
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    let c = '';
    do { c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); } while (this.rooms.has(c));
    return c;
  }

  private send(conn: Conn | null, m: ServerMsg) { if (conn && conn.isOpen()) conn.send(JSON.stringify(m)); }

  /** Migawka jako ramka binarna; gdy łącze nie nadąża, pomijamy ją (następna i tak niesie różnice). */
  private sendSnapshot(room: Room, i: number, keys: number[]) {
    const p = room.players[i];
    if (!p.conn || !p.conn.isOpen() || p.conn.buffered() > 2_000_000) return;
    p.conn.send(encodeSnapshot(room.game!, i, room.since, keys, p.view));
  }

  private broadcastLobby(room: Room) {
    room.players.forEach((p, i) => this.send(p.conn, {
      t: 'lobby', code: room.code, you: i, host: room.host, params: room.params, mode: room.mode, opts: room.opts,
      players: room.players.map(q => ({ name: q.name, connected: !!q.conn, faction: q.faction })),
    }));
  }

  private sendStart(room: Room, i: number) {
    const g = room.game!;
    this.send(room.players[i].conn, {
      t: 'start', params: room.params, mode: room.mode, opts: room.opts, team: i, names: g.names, spawns: g.spawns, objs: g.objectChanges(),
      factions: g.players.map(p => p.faction), allies: g.players.map(p => p.ally), ai: g.players.map(p => p.ai), colors: g.players.map((_, t) => g.colorOf(t)),
    });
    // pełna migawka od razu, żeby klient nie czekał
    room.players[i].view.reset();
    const since = room.since; room.since = Math.max(-1, g.time - 3);
    this.sendSnapshot(room, i, []);
    room.since = since;
  }

  private startGame(room: Room) {
    room.game = new Game(room.params, {
      mode: room.mode, players: room.players.length, names: room.players.map(p => p.name), factions: room.players.map(p => p.faction),
      regicide: room.opts.regicide, fog: room.opts.fog, waves: room.opts.waves, beasts: room.opts.beasts, nations: room.opts.nations, events: room.opts.events, pace: room.opts.pace, bots: room.opts.bots, difficulty: room.opts.difficulty,
    });
    room.game.world.dirty = [];
    room.since = room.game.time;
    room.players.forEach((_, i) => this.sendStart(room, i));
    room.last = Date.now(); room.acc = 0; room.ticks = 0;
    room.timer = setInterval(() => this.tick(room), 1000 * TICK);
    this.log(`pokój ${room.code}: start (${MODE_NAMES[room.mode]}, mapa ${room.params.size}, graczy ${room.players.length})`);
  }

  private tick(room: Room) {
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
        room.players.forEach((_, i) => this.sendSnapshot(room, i, keys));
        room.since = g.time;
      }
    }
    if (g.over && room.timer) {
      // po końcu meczu jeszcze kilka sekund rozsyłamy stan, potem zatrzymujemy pętlę
      room.endT ??= now;
      if (now - room.endT > 5000) {
        const keys = g.world.dirty; g.world.dirty = [];
        room.players.forEach((_, i) => this.sendSnapshot(room, i, keys));
        clearInterval(room.timer); room.timer = null;
        this.log(`pokój ${room.code}: koniec, wygrywa ${g.winnerName ?? 'nikt'}`);
      }
    }
  }

  leave(conn: Conn) {
    const c = this.clients.get(conn);
    if (!c) return;
    this.clients.delete(conn);
    const { room, index } = c;
    const p = room.players[index];
    if (!p || p.conn !== conn) return;
    if (!room.game) {
      room.players.splice(index, 1);
      for (const cc of this.clients.values()) if (cc.room === room && cc.index > index) cc.index--;
      if (room.host >= room.players.length || room.host === index) room.host = 0;
    } else {
      p.conn = null;
      this.log(`pokój ${room.code}: ${p.name} rozłączony`);
    }
    if (!room.players.some(q => q.conn)) { this.closeRoom(room); return; }
    if (!room.game) this.broadcastLobby(room);
  }

  private closeRoom(room: Room) {
    if (room.timer) clearInterval(room.timer);
    room.timer = null;
    this.rooms.delete(room.code);
    this.log(`pokój ${room.code}: zamknięty`);
  }

  /** Zatrzymuje wszystkie mecze (gospodarz w przeglądarce kończy grę). */
  stop() { for (const r of [...this.rooms.values()]) this.closeRoom(r); this.clients.clear(); }

  handle(conn: Conn, m: ClientMsg) {
    const c = this.clients.get(conn);
    switch (m.t) {
      case 'create': {
        if (c) this.leave(conn);
        if (this.o.fixedCode && this.rooms.size) return this.send(conn, { t: 'error', text: 'Ta przeglądarka prowadzi już grę' });
        const mode: Mode = MODES.includes(m.mode) ? m.mode : 'podboj';
        const room: Room = {
          code: this.newCode(), host: 0, players: [{ name: String(m.name || 'Gracz').slice(0, 20), conn, faction: faction(m.faction), view: new ClientView(), lastChat: 0 }],
          params: sanitizeParams(m.params), mode, opts: sanitizeOpts(m.opts), game: null, timer: null, since: 0, ticks: 0, last: 0, acc: 0,
        };
        this.rooms.set(room.code, room);
        this.clients.set(conn, { room, index: 0 });
        this.log(`pokój ${room.code}: utworzony przez ${room.players[0].name}`);
        this.broadcastLobby(room);
        break;
      }
      case 'join': {
        if (c) this.leave(conn);
        const room = this.rooms.get(String(m.code || '').toUpperCase().trim()) ?? (this.o.fixedCode ? this.rooms.get(this.o.fixedCode) : undefined);
        const name = String(m.name || 'Gracz').slice(0, 20);
        if (!room) return this.send(conn, { t: 'error', text: 'Nie ma pokoju o takim kodzie' });
        if (room.game) {
          // powrót po rozłączeniu: to samo imię zajmuje swoje miejsce
          const i = room.players.findIndex(p => !p.conn && p.name === name);
          if (i < 0) return this.send(conn, { t: 'error', text: 'Ta gra już trwa' });
          room.players[i].conn = conn;
          this.clients.set(conn, { room, index: i });
          this.log(`pokój ${room.code}: ${name} wrócił`);
          return this.sendStart(room, i);
        }
        if (room.players.length >= MAX_PLAYERS) return this.send(conn, { t: 'error', text: `Pokój jest pełny (najwyżej ${MAX_PLAYERS} graczy)` });
        room.players.push({ name: room.players.some(p => p.name === name) ? `${name} ${room.players.length + 1}` : name, conn, faction: faction(m.faction), view: new ClientView(), lastChat: 0 });
        this.clients.set(conn, { room, index: room.players.length - 1 });
        this.broadcastLobby(room);
        break;
      }
      case 'start': {
        if (!c || c.room.game || c.index !== c.room.host) return;
        if (c.room.players.length < minPlayers(c.room.mode, c.room.opts)) return this.send(conn, { t: 'error', text: 'Do tego trybu potrzeba co najmniej dwóch graczy albo komputerowego przeciwnika' });
        this.startGame(c.room);
        break;
      }
      case 'setup': {
        if (!c || c.room.game || c.index !== c.room.host) return;
        if (m.params) c.room.params = sanitizeParams(m.params);
        if (m.mode && MODES.includes(m.mode)) c.room.mode = m.mode;
        if (m.opts) c.room.opts = sanitizeOpts(m.opts);
        this.broadcastLobby(c.room);
        break;
      }
      case 'faction': {
        if (!c || c.room.game) return;
        c.room.players[c.index].faction = faction(m.faction);
        this.broadcastLobby(c.room);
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
        // do sojuszników: tylko drużyny w sojuszu (w lobby: do wszystkich)
        const allies = !!m.allies && !!g;
        c.room.players.forEach((q, i) => {
          if (allies && !g!.friends(i, c.index)) return;
          this.send(q.conn, { t: 'chat', from: p.name, team: c.index, text, allies });
        });
        break;
      }
      case 'leave': this.leave(conn); break;
      case 'cmd': {
        if (!c || !c.room.game || !m.c || typeof m.c !== 'object') return;
        try { c.room.game.command(c.index, m.c); } catch (e) { this.log('zła komenda', e); }
        break;
      }
    }
  }
}
