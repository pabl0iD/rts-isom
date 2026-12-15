// Pokoje i mecze: ten sam kod działa w serwerze Node.js (WebSocket) i w przeglądarce gospodarza (WebRTC).
// Serwer jest autorytatywny: liczy symulację, przyjmuje od graczy tylko komendy i rozsyła migawki 15 razy na sekundę.
import { ClientMsg, ClientView, DEFAULT_OPTIONS, LoadInfo, MatchOptions, ServerMsg, CHUNK, chunks, encodeSnapshot } from './protocol';
import { Game, MAX_PLAYERS, MODE_NAMES, Mode, PACE_LIST, Pace, SaveData, loadGame } from '../sim/game';
import { FACTION_LIST, FactionId } from '../sim/rules';
import { DIFFICULTY_LIST, Difficulty } from '../sim/skirmish';
import { MAP_SIZES, MapParams } from '../sim/mapgen';

/** Łącze z jednym graczem: WebSocket, kanał WebRTC albo pętla w tej samej przeglądarce. */
export interface Conn {
  send(data: string | ArrayBuffer): void;
  isOpen(): boolean;
  /** Ile bajtów czeka w buforze wysyłki (do pomijania migawek, gdy łącze nie nadąża). */
  buffered(): number;
  /** Adres gracza (serwer WebSocket; limity zakładania kont w Koronie). */
  ip?: string;
}

const TICK = 1 / 30;
const SNAPSHOT_EVERY = 2;
/** Autozapis gry sieciowej u wszystkich graczy co tyle sekund gry. */
const AUTOSAVE_EVERY = 120;
/** Największy przyjmowany zapis (znaki JSON). */
const MAX_PARTS = 400, MAX_SAVE = MAX_PARTS * CHUNK;

interface Player {
  name: string; conn: Conn | null; faction: FactionId; view: ClientView; lastChat: number; /** Ostatni sygnał od gracza (ms). */ heard?: number;
  /** 0.64: wersja gry gracza; Korona w sesjach: miejsce rodu komputera (nikt go nie zajmie po imieniu), najnowszy zapis Korony gracza. */
  ver?: string; cpu?: boolean; have?: { seed: string; time: number; evening?: number };
}
/** Po tylu ms ciszy łącze gracza uznajemy za martwe (telefon uśpiony, a kanał się nie zamknął). */
const SILENT_MS = 20000;
interface Room {
  code: string; host: number; players: Player[]; params: MapParams; mode: Mode; opts: MatchOptions;
  game: Game | null; timer: ReturnType<typeof setInterval> | null; since: number; ticks: number; last: number; acc: number; endT?: number;
  /** Zapis do wczytania przy starcie (kawałki w drodze i gotowy stan). */
  parts?: string[]; load?: SaveData; info?: LoadInfo;
  paused?: boolean; saveAt?: number; saveId?: number; lastPresence?: number;
  /** Widzowie: oglądają grę bez rozkazów i bez mgły. */
  watchers: Watcher[];
}
interface Watcher { name: string; conn: Conn; view: ClientView; team: number; }

const MODES: Mode[] = ['podboj', 'najazd'];
const verOf = (v: unknown) => (typeof v === 'string' && v ? v.slice(0, 16) : undefined);
const haveOf = (h: unknown) => {
  const x = h as { seed?: unknown; time?: unknown; evening?: unknown } | undefined;
  return x && typeof x.seed === 'string' && Number.isFinite(Number(x.time)) ? { seed: x.seed.slice(0, 40), time: Number(x.time), evening: Number(x.evening) || undefined } : undefined;
};
const faction = (f: unknown): FactionId => (FACTION_LIST.includes(f as FactionId) ? f as FactionId : 'europa');
export function sanitizeOpts(o: Partial<MatchOptions> | undefined): MatchOptions {
  return {
    regicide: o?.regicide ?? DEFAULT_OPTIONS.regicide,
    fog: o?.fog ?? DEFAULT_OPTIONS.fog,
    waves: Math.max(3, Math.min(30, Math.round(Number(o?.waves) || DEFAULT_OPTIONS.waves))),
    beasts: o?.beasts ?? DEFAULT_OPTIONS.beasts,
    nations: o?.nations ?? DEFAULT_OPTIONS.nations,
    events: o?.events ?? DEFAULT_OPTIONS.events,
    missions: o?.missions ?? DEFAULT_OPTIONS.missions,
    nawia: o?.nawia ?? DEFAULT_OPTIONS.nawia,
    war: !!o?.war,
    seasons: o?.seasons ?? DEFAULT_OPTIONS.seasons,
    pace: PACE_LIST.includes(o?.pace as Pace) ? o!.pace! : DEFAULT_OPTIONS.pace,
    bots: Math.max(0, Math.min(MAX_PLAYERS - 1, Math.round(Number(o?.bots ?? 0)) || 0)),
    difficulty: DIFFICULTY_LIST.includes(o?.difficulty as Difficulty) ? o!.difficulty! : DEFAULT_OPTIONS.difficulty,
    // 0.64: Korona w sesjach (4, 6 albo 8 rodów)
    ...(o?.kses ? { kses: { houses: [4, 6, 8].includes(Number(o.kses.houses)) ? Number(o.kses.houses) : 6 } } : {}),
  };
}
/** Korona w sesjach gra od jednego gracza (rody bez ludzi prowadzi komputer). */
const minPlayers = (m: Mode, o: MatchOptions) => (o.kses || m === 'najazd' || (m !== 'obrona' && o.bots > 0) ? 1 : 2);
function sanitizeParams(p: MapParams): MapParams {
  const size = MAP_SIZES.some(s => s.size === p?.size) ? p.size : 256;
  const type = ['kontynent', 'wyspy', 'lad'].includes(p?.type) ? p.type : 'kontynent';
  const seed = String(p?.seed ?? 'gniezno-966').slice(0, 40) || 'gniezno-966';
  return { seed, size, type, ...(p?.nawia ? { nawia: true } : {}) };
}

export interface RoomServerOptions {
  log?: (...a: unknown[]) => void;
  /** Stały kod pokoju (gra przez przeglądarkę: kod to adres gospodarza). */
  fixedCode?: string;
  /** Po ilu ms ciszy uznać łącze gracza za martwe (domyślnie 20 s). */
  silentMs?: number;
}

export class RoomServer {
  rooms = new Map<string, Room>();
  private clients = new Map<Conn, { room: Room; index: number }>();
  private watchers = new Map<Conn, { room: Room; w: Watcher }>();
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
      t: 'lobby', code: room.code, you: i, host: room.host, params: room.params, mode: room.mode, opts: room.opts, load: room.info,
      players: room.players.map(q => ({ name: q.name, connected: !!q.conn, faction: q.faction, ver: q.ver })),
    }));
  }

  private sendStart(room: Room, i: number) {
    const g = room.game!;
    this.send(room.players[i].conn, {
      t: 'start', params: g.params, mode: room.mode, opts: room.opts, team: i, names: g.names, spawns: g.spawns, objs: g.objectChanges(),
      factions: g.players.map(p => p.faction), allies: g.players.map(p => p.ally), ai: g.players.map(p => p.ai), colors: g.players.map((_, t) => g.colorOf(t)),
    });
    // pełna migawka od razu, żeby klient nie czekał
    room.players[i].view.reset();
    const since = room.since; room.since = Math.max(-1, g.time - 3);
    this.sendSnapshot(room, i, []);
    room.since = since;
  }

  /** Widz: start jak u gracza (drużyna, którą ogląda), potem migawki bez mgły. */
  private sendWatchStart(room: Room, w: Watcher) {
    const g = room.game!;
    w.team = Math.max(0, Math.min(g.players.length - 1, w.team));
    this.send(w.conn, {
      t: 'start', params: g.params, mode: room.mode, opts: room.opts, team: w.team, watch: true, names: g.names, spawns: g.spawns, objs: g.objectChanges(),
      factions: g.players.map(p => p.faction), allies: g.players.map(p => p.ally), ai: g.players.map(p => p.ai), colors: g.players.map((_, t) => g.colorOf(t)),
    });
    w.view.reset();
    if (w.conn.isOpen() && w.conn.buffered() < 2_000_000) w.conn.send(encodeSnapshot(g, w.team, Math.max(-1, g.time - 3), [], w.view, true));
  }
  /** Plik powtórki w kawałkach. */
  private sendReplay(room: Room, conn: Conn) {
    if (!room.game) return;
    const parts = chunks(JSON.stringify(room.game.toReplay()));
    parts.forEach((part, i) => this.send(conn, { t: 'replaypart', i, n: parts.length, part }));
  }

  private startGame(room: Room) {
    if (room.load) this.startFromSave(room, room.load);
    else room.game = new Game(room.params, {
      mode: room.mode, players: room.players.length, names: room.players.map(p => p.name), factions: room.players.map(p => p.faction),
      regicide: room.opts.regicide, fog: room.opts.fog, waves: room.opts.waves, beasts: room.opts.beasts, nations: room.opts.nations, events: room.opts.events, pace: room.opts.pace, missions: room.opts.missions !== false, nawia: room.opts.nawia !== false, war: !!room.opts.war, seasons: room.opts.seasons !== false, bots: room.opts.bots, difficulty: room.opts.difficulty,
    });
    room.saveAt = room.game!.time + AUTOSAVE_EVERY;
    room.game!.world.dirty = [];
    room.since = room.game!.time;
    room.players.forEach((_, i) => this.sendStart(room, i));
    room.last = Date.now(); room.acc = 0; room.ticks = 0;
    room.timer = setInterval(() => this.tick(room), 1000 * TICK);
    this.log(`pokój ${room.code}: start (${MODE_NAMES[room.mode]}, mapa ${room.params.size}, graczy ${room.players.length})`);
  }

  /**
   * Kontynuacja z zapisu: drużyny ludzi z zapisu dostają graczy o tych samych imionach, pozostali zajmują wolne
   * miejsca po kolei. Miejsca bez gracza czekają na powrót (do tego czasu osadą zarządza namiestnik).
   */
  private startFromSave(room: Room, save: SaveData) {
    const g = loadGame(save);
    const humans = save.opts.players ?? 1;
    const names = g.names.slice(0, humans);
    const free = [...room.players];
    const seats: Player[] = names.map(n => {
      const i = free.findIndex(p => p.name === n);
      return i >= 0 ? free.splice(i, 1)[0] : (null as unknown as Player);
    });
    for (let t = 0; t < humans; t++) if (!seats[t]) seats[t] = free.shift() ?? { name: names[t], conn: null, faction: g.players[t].faction, view: new ClientView(), lastChat: 0 };
    // gracze z poczekalni, dla których zabrakło miejsca w zapisie, zostają widzami poza grą
    for (const p of free) this.send(p.conn, { t: 'error', text: `Zapis ma tylko ${humans} miejsc dla ludzi` });
    room.players = seats;
    for (const [conn, c] of this.clients) if (c.room === room) {
      const i = seats.findIndex(p => p.conn === conn);
      if (i < 0) this.clients.delete(conn); else c.index = i;
    }
    room.host = Math.max(0, seats.findIndex(p => !!p.conn));
    seats.forEach((p, t) => { g.names[t] = p.name; p.faction = g.players[t].faction; if (!p.conn) g.setKeeper(t, true); });
    room.params = save.params; room.mode = save.opts.mode; room.opts = sanitizeOpts({ ...room.opts, ...save.opts } as Partial<MatchOptions>);
    room.game = g;
    room.load = undefined; room.info = undefined;
  }

  /** Zapis gry sieciowej wysłany w kawałkach do jednego albo do wszystkich graczy. */
  private sendSave(room: Room, to: number | null, auto: boolean) {
    const g = room.game;
    if (!g) return;
    const text = JSON.stringify(g.toSave());
    const id = room.saveId = (room.saveId ?? 0) + 1;
    const parts = chunks(text);
    room.players.forEach((p, i) => {
      if (to !== null && i !== to) return;
      parts.forEach((part, k) => this.send(p.conn, { t: 'savepart', id, i: k, n: parts.length, part, auto }));
    });
  }

  private system(room: Room, text: string) {
    room.players.forEach(p => this.send(p.conn, { t: 'chat', from: 'Gra', team: -1, text, allies: false }));
    room.watchers.forEach(w => this.send(w.conn, { t: 'chat', from: 'Gra', team: -1, text, allies: false }));
  }

  private tick(room: Room) {
    const g = room.game!;
    const now = Date.now();
    if (room.paused) { room.last = now; return; }
    room.acc += Math.min(0.25, (now - room.last) / 1000);
    room.last = now;
    if (room.saveAt !== undefined && g.time >= room.saveAt && !g.over) { room.saveAt = g.time + AUTOSAVE_EVERY; this.sendSave(room, null, true); }
    while (room.acc >= TICK) {
      g.step(TICK);
      room.acc -= TICK;
      room.ticks++;
      if (room.ticks % SNAPSHOT_EVERY === 0) {
        const keys = g.world.dirty; g.world.dirty = [];
        room.players.forEach((_, i) => this.sendSnapshot(room, i, keys));
        for (const w of room.watchers) if (w.conn.isOpen() && w.conn.buffered() < 2_000_000) w.conn.send(encodeSnapshot(g, w.team, room.since, keys, w.view, true));
        room.since = g.time;
      }
    }
    // co sekundę: obecność graczy u wszystkich i odcięcie milczących łączy
    if (room.ticks % 30 === 0 && room.lastPresence !== room.ticks) {
      room.lastPresence = room.ticks;
      for (const p of room.players) if (p.conn && now - (p.heard ?? now) > (this.o.silentMs ?? SILENT_MS)) { this.log(`pokój ${room.code}: ${p.name} milczy, odłączam`); this.leave(p.conn); }
      const players = room.players.map(p => ({ name: p.name, on: !!p.conn, ago: Math.round((now - (p.heard ?? now)) / 1000) }));
      room.players.forEach(p => this.send(p.conn, { t: 'presence', players }));
    }
    if (!g.over) room.endT = undefined;
    if (g.over && room.timer) {
      // po końcu meczu jeszcze minutę rozsyłamy stan (zwycięzca może wybrać „Graj dalej”), potem zatrzymujemy pętlę
      room.endT ??= now;
      if (now - room.endT > 60000) {
        const keys = g.world.dirty; g.world.dirty = [];
        room.players.forEach((_, i) => this.sendSnapshot(room, i, keys));
        clearInterval(room.timer); room.timer = null;
        this.log(`pokój ${room.code}: koniec, wygrywa ${g.winnerName ?? 'nikt'}`);
      }
    }
  }

  leave(conn: Conn) {
    const wc = this.watchers.get(conn);
    if (wc) { this.watchers.delete(conn); wc.room.watchers = wc.room.watchers.filter(w => w !== wc.w); return; }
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
      if (!room.game.over) {
        room.game.setKeeper(index, true);
        this.system(room, `${p.name} rozłączony: jego osadą zarządza namiestnik (zbiera, buduje, broni się, nie atakuje). Gdy wróci z tym samym imieniem, przejmie ją z powrotem.`);
        this.sendSave(room, null, true);
      }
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
  stop() { for (const r of [...this.rooms.values()]) this.closeRoom(r); this.clients.clear(); this.watchers.clear(); }

  handle(conn: Conn, m: ClientMsg) {
    const c = this.clients.get(conn);
    if (c) { const p = c.room.players[c.index]; if (p && p.conn === conn) p.heard = Date.now(); }
    if (m.t === 'ping') { this.send(conn, { t: 'pong', ts: Number(m.ts) || 0 }); return; }
    // widz: wybór drużyny, powtórka, czat; rozkazów nie wydaje
    const wc = this.watchers.get(conn);
    if (wc) {
      if (m.t === 'watch' && wc.room.game) { wc.w.team = Number(m.team) | 0; this.sendWatchStart(wc.room, wc.w); }
      else if (m.t === 'replay') this.sendReplay(wc.room, conn);
      else if (m.t === 'leave') this.leave(conn);
      else if (m.t === 'chat') {
        const text = String(m.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
        if (text) { const msg = { t: 'chat' as const, from: `${wc.w.name} (widz)`, team: -1, text, allies: false }; wc.room.players.forEach(p => this.send(p.conn, msg)); wc.room.watchers.forEach(w => this.send(w.conn, msg)); }
      }
      return;
    }
    switch (m.t) {
      case 'create': {
        if (c) this.leave(conn);
        if (this.o.fixedCode && this.rooms.size) return this.send(conn, { t: 'error', text: 'Ta przeglądarka prowadzi już grę' });
        const mode: Mode = MODES.includes(m.mode) ? m.mode : 'podboj';
        const room: Room = {
          code: this.newCode(), host: 0, players: [{ name: String(m.name || 'Gracz').slice(0, 20), conn, faction: faction(m.faction), view: new ClientView(), lastChat: 0, ver: verOf(m.ver) }],
          params: sanitizeParams(m.params), mode, opts: sanitizeOpts(m.opts), game: null, timer: null, since: 0, ticks: 0, last: 0, acc: 0, watchers: [],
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
          if (i < 0) {
            // gra trwa, a to nie jest powrót gracza: dołącza jako widz
            if (room.watchers.length >= 8) return this.send(conn, { t: 'error', text: 'Ta gra już trwa, a miejsca dla widzów są zajęte' });
            const w: Watcher = { name, conn, view: new ClientView(), team: 0 };
            room.watchers.push(w);
            this.watchers.set(conn, { room, w });
            this.log(`pokój ${room.code}: ${name} ogląda`);
            this.system(room, `${name} ogląda grę jako widz`);
            return this.sendWatchStart(room, w);
          }
          room.players[i].conn = conn; room.players[i].heard = Date.now();
          this.clients.set(conn, { room, index: i });
          this.log(`pokój ${room.code}: ${name} wrócił`);
          room.game.setKeeper(i, false);
          this.system(room, `${name} wraca do gry i przejmuje swoją osadę`);
          return this.sendStart(room, i);
        }
        if (room.players.length >= MAX_PLAYERS) return this.send(conn, { t: 'error', text: `Pokój jest pełny (najwyżej ${MAX_PLAYERS} graczy)` });
        room.players.push({ name: room.players.some(p => p.name === name) ? `${name} ${room.players.length + 1}` : name, conn, faction: faction(m.faction), view: new ClientView(), lastChat: 0, heard: Date.now(), ver: verOf(m.ver), have: haveOf(m.have) });
        this.clients.set(conn, { room, index: room.players.length - 1 });
        this.broadcastLobby(room);
        break;
      }
      case 'start': {
        if (!c || c.room.game || c.index !== c.room.host) return;
        if (!c.room.load && c.room.players.length < minPlayers(c.room.mode, c.room.opts)) return this.send(conn, { t: 'error', text: 'Do tego trybu potrzeba co najmniej dwóch graczy albo komputerowego przeciwnika' });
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
        if (!allies) c.room.watchers.forEach(w => this.send(w.conn, { t: 'chat', from: p.name, team: c.index, text, allies }));
        break;
      }
      case 'leave': this.leave(conn); break;
      case 'save': {
        // zapis trafia do wszystkich: każdy może potem założyć pokój i kontynuować
        if (!c?.room.game) return;
        this.sendSave(c.room, null, false);
        this.system(c.room, `${c.room.players[c.index].name} zapisał grę. Zapis jest u każdego gracza (Menu → Kontynuuj grę sieciową).`);
        break;
      }
      case 'pause': {
        if (!c?.room.game || c.room.game.over) return;
        c.room.paused = !!m.on;
        const by = c.room.players[c.index].name;
        c.room.players.forEach(p => this.send(p.conn, { t: 'paused', on: !!m.on, by }));
        break;
      }
      case 'loadpart': {
        if (!c || c.room.game || c.index !== c.room.host) return;
        const room = c.room, n = Math.min(MAX_PARTS, Math.max(1, m.n | 0)), i = m.i | 0;
        if (i === 0 || !room.parts || room.parts.length !== n) room.parts = Array(n).fill('');
        if (i < 0 || i >= n) return;
        room.parts[i] = String(m.part ?? '');
        if (room.parts.some(x => !x) && n > 1) return;
        const text = room.parts.join(''); room.parts = undefined;
        if (text.length > MAX_SAVE) return this.send(conn, { t: 'error', text: 'Zapis jest za duży' });
        try {
          const save = JSON.parse(text) as SaveData;
          const test = loadGame(save);
          const humans = save.opts.players ?? 1;
          room.load = save;
          room.info = { time: Math.round(test.time), names: test.names.slice(0, humans), mode: save.opts.mode, size: save.params.size };
          room.params = save.params; room.mode = save.opts.mode;
        } catch (e) { this.log('zły zapis', e); return this.send(conn, { t: 'error', text: 'Nie udało się wczytać zapisu' }); }
        this.broadcastLobby(room);
        break;
      }
      case 'unload': if (c && !c.room.game && c.index === c.room.host) { c.room.load = undefined; c.room.info = undefined; this.broadcastLobby(c.room); } break;
      case 'replay': if (c?.room.game) this.sendReplay(c.room, conn); break;
      case 'cmd': {
        if (!c || !c.room.game || !m.c || typeof m.c !== 'object') return;
        // koniec wieczoru Wielkiej Wojny ogłasza tylko gospodarz: raport w kronice, zapis u każdego i pauza
        if (m.c.t === 'evening') {
          const g = c.room.game;
          if (c.index !== c.room.host || !g.war || g.over) return;
          const ev = g.war.s.evening;
          g.external(c.index, m.c);
          this.sendSave(c.room, null, false);
          c.room.paused = true;
          c.room.players.forEach(p => this.send(p.conn, { t: 'paused', on: true, by: c.room.players[c.index].name }));
          this.system(c.room, `Koniec wieczoru ${ev} Wielkiej Wojny. Zapis jest u każdego gracza: następnym razem gospodarz wczyta go w poczekalni (Menu → Zapisy), a każdy dołączy pod swoim imieniem. Nieobecnych poprowadzi namiestnik.`);
          return;
        }
        try { c.room.game.external(c.index, m.c); } catch (e) { this.log('zła komenda', e); }
        break;
      }
    }
  }
}
