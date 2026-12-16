// Pokoje i mecze: ten sam kod działa w serwerze Node.js (WebSocket) i w przeglądarce gospodarza (WebRTC).
// Serwer jest autorytatywny: liczy symulację, przyjmuje od graczy tylko komendy i rozsyła migawki 15 razy na sekundę.
import { ClientMsg, ClientView, DEFAULT_OPTIONS, LoadInfo, MatchOptions, ServerMsg, CHUNK, chunks, encodeSnapshot } from './protocol';
import { Game, MAX_PLAYERS, MODE_NAMES, Mode, PACE_LIST, Pace, SaveData, loadGame } from '../sim/game';
import { SaveError } from '../sim/migrate';
import { FACTION_LIST, FactionId } from '../sim/rules';
import { DIFFICULTY_LIST, Difficulty } from '../sim/skirmish';
import { MAP_SIZES, MapParams } from '../sim/mapgen';
import { KINFO_EVERY, KoronaSes } from './korona-ses';
import { HOUSES } from '../sim/korona-rules';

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
  /**
   * 0.65, Korona w sesjach: drużyna (ród) gracza. Miejsca 0..rody−1 to rody (pierwszy władca albo komputer), dalsze wpisy to
   * współwładcy (wspólne rządy). Zwykłe gry: brak, drużyna = indeks gracza.
   */
  team?: number;
}
/** Drużyna gracza o indeksie `i` (Korona w sesjach: ród; zwykłe gry: indeks). */
const teamOf = (room: { players: Player[] }, i: number) => room.players[i]?.team ?? i;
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
  /** 0.64: Korona w sesjach (rody, chwała, wieczory); powitania do wysłania przed startem; kiedy następny stan Korony. */
  kor?: KoronaSes; kwel?: Map<number, { text: string; report?: string[]; title?: string }>; kinfoAt?: number;
  /** 0.65: poczekalnia nowego sezonu Korony: „Dołącz do rodu” (imię → imię władcy). */
  kjoin?: Map<string, string>;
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
  /** Testy: bez zegara (gra posuwa się tylko przez advance). */
  manual?: boolean;
  /** Testy: zegar ścienny (opis wieczorów Korony w sesjach). */
  now?: () => number;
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
    p.conn.send(encodeSnapshot(room.game!, teamOf(room, i), room.since, keys, p.view));
  }

  private broadcastLobby(room: Room) {
    const kor = this.lobbyKor(room);
    room.players.forEach((p, i) => this.send(p.conn, {
      t: 'lobby', code: room.code, you: i, host: room.host, params: room.params, mode: room.mode, opts: room.opts, load: room.info,
      players: room.players.map(q => ({ name: q.name, connected: !!q.conn, faction: q.faction, ver: q.ver })), ...(kor ? { kor } : {}),
    }));
  }
  /** Korona w sesjach w poczekalni: rody z zapisu (kontynuacja) albo podgląd nowego sezonu. */
  private lobbyKor(room: Room) {
    if (room.kor) return room.kor.lobby(room.players.map(p => p.name), room.players.filter(p => p.have).map(p => ({ name: p.name, ...p.have! })), room.info?.time ?? 0);
    if (room.opts.kses && !room.load) return KoronaSes.previewLobby(room.players, room.opts.kses.houses, room.kjoin);
    return undefined;
  }
  private wall() { return this.o.now?.() ?? Date.now(); }
  /** Stan Korony w sesjach u wszystkich graczy (panel, chip, misje). */
  private sendKinfo(room: Room) {
    const g = room.game, k = room.kor;
    if (!g || !k) return;
    const info = k.info(g, this.wall(), room.players[room.host]?.name ?? '');
    for (const p of room.players) this.send(p.conn, { t: 'kinfo', info });
    // widzowie też: spóźniony gracz wybiera w oknie Korony ród do objęcia albo do dołączenia
    for (const w of room.watchers) this.send(w.conn, { t: 'kinfo', info });
  }

  private sendStart(room: Room, i: number) {
    const g = room.game!;
    this.send(room.players[i].conn, {
      t: 'start', params: g.params, mode: room.mode, opts: room.opts, team: teamOf(room, i), names: g.names, spawns: g.spawns, objs: g.objectChanges(),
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
    else if (room.opts.kses) this.startKorona(room);
    else room.game = new Game(room.params, {
      mode: room.mode, players: room.players.length, names: room.players.map(p => p.name), factions: room.players.map(p => p.faction),
      regicide: room.opts.regicide, fog: room.opts.fog, waves: room.opts.waves, beasts: room.opts.beasts, nations: room.opts.nations, events: room.opts.events, pace: room.opts.pace, missions: room.opts.missions !== false, nawia: room.opts.nawia !== false, war: !!room.opts.war, seasons: room.opts.seasons !== false, bots: room.opts.bots, difficulty: room.opts.difficulty,
    });
    // Korona w sesjach: pierwszy zapis zaraz po starcie wieczoru — awaria gospodarza w 1.–2. min nie zostawia gości bez zapisu
    room.saveAt = room.game!.time + (room.kor ? 5 : AUTOSAVE_EVERY);
    room.game!.world.dirty = [];
    room.since = room.game!.time;
    // Korona w sesjach: powitanie (i list od namiestnika) przed startem, potem stan Korony
    if (room.kwel) {
      for (const [i, w] of room.kwel) this.send(room.players[i]?.conn ?? null, { t: 'kwelcome', ses: true, name: room.players[i].name, house: teamOf(room, i), glory: room.kor?.memberList().find(m => m.name === room.players[i].name)?.glory ?? 0, text: w.text, report: w.report, title: w.title });
      room.kwel = undefined;
    }
    room.players.forEach((p, i) => { if (!p.cpu) this.sendStart(room, i); });
    if (room.kor) { this.sendKinfo(room); room.kinfoAt = room.game!.time + KINFO_EVERY; }
    room.last = Date.now(); room.acc = 0; room.ticks = 0;
    if (!this.o.manual) room.timer = setInterval(() => this.tick(room), 1000 * TICK);
    this.log(`pokój ${room.code}: start (${MODE_NAMES[room.mode]}, mapa ${room.params.size}, graczy ${room.players.length})`);
  }

  /** Korona w sesjach, nowy sezon: gracze dostają rody po kolei, reszta rodów to komputer (puste miejsca). */
  private startKorona(room: Room) {
    const people = room.players.slice(0, 8);
    for (const p of room.players.slice(8)) this.send(p.conn, { t: 'error', text: 'Korona w sesjach ma najwyżej 8 rodów' });
    const hostConn = room.players[room.host]?.conn ?? null;
    const { game, ses } = KoronaSes.newSeason(room.params, people, room.opts.kses!.houses, this.wall(), room.kjoin);
    room.kjoin = undefined;
    // miejsca rodów: pierwszy władca albo komputer; współwładcy (wspólne rządy) jako dalsze wpisy z drużyną
    const seats = HOUSES.slice(0, ses.houses).map((_, t) => {
      const lord = ses.membersOf(t)[0];
      const p = lord && people.find(q => q.name === lord.name);
      return p ? Object.assign(p, { team: t }) : this.cpuSeat(t);
    });
    const extras = people.filter(p => !seats.includes(p) && ses.seatOf(p.name) >= 0).map(p => Object.assign(p, { team: ses.seatOf(p.name) }));
    this.seat(room, [...seats, ...extras], hostConn);
    room.kor = ses;
    this.bindKor(room, ses);
    ses.control(game);
    room.params = game.params;
    room.opts = sanitizeOpts({ ...room.opts, war: true, regicide: false, bots: 0, kses: { houses: ses.houses } });
    room.game = game;
    room.kwel = new Map(room.players.map((p, i) => [p, i] as const).filter(([p]) => !p.cpu).map(([p, i]) => {
      const t = teamOf(room, i), co = ses.membersOf(t).filter(m => m.name !== p.name).map(m => m.name);
      return [i, { text: `Sezon Korony w sesjach: twój ród to ${HOUSES[t]}${co.length ? ` (rządzisz wspólnie z: ${co.join(', ')}; wojsko i budowle są wspólne, skarbiec i dyplomację prowadzi starszy rodu: ${ses.membersOf(t)[0]?.name ?? '?'})` : ''}. Rodów: ${ses.houses} (bez ludzi prowadzi je komputer). Korona za ${Math.round(ses.rules.share * 100)}% ziem trzymane łącznie przez ${Math.round(ses.rules.hold / 60)} min; sezon trwa ${Math.round(ses.rules.seasonSec / 3600)} h gry.`,
        // 0.65: kto dołączył do rodu kolegi, dostaje list „Witaj w rodzie” (zasady wspólnych rządów), założyciel tylko powitanie
        ...(co.length && ses.membersOf(t)[0]?.name !== p.name ? { title: `Witaj w rodzie: ${HOUSES[t]}`, report: [
          `${HOUSES[t]}: rządzisz wspólnie z: ${co.join(', ')}. Wojsko, budowle i skarbiec są wspólne — rozkazujesz wszystkim jednostkom rodu.`,
          `Skarbiec, dyplomację, wiarę i doktrynę prowadzi starszy rodu (najdawniejszy członek w grze): teraz ${ses.membersOf(t)[0]?.name ?? '?'}.`,
          'Chwałę zdobywasz za własne rozkazy (co 5 minut: 1 + ziemie rodu + wygrane bitwy); premie za miejsce i za zjednoczenie ludów dostaje każdy grający członek rodu.',
          `Gdy wyjdziesz, rodem rządzą dalej pozostali, a gdy nie ma nikogo — namiestnik. Wracasz po dokładnie tym samym imieniu: „${p.name}”.`,
        ] } : {}) }];
    }));
  }
  private cpuSeat(team?: number): Player { return { name: '', conn: null, faction: 'europa', view: new ClientView(), lastChat: 0, cpu: true, ...(team !== undefined ? { team } : {}) }; }
  /** Nowy układ miejsc pokoju: indeksy łączy i gospodarz (ten sam człowiek, a gdy go nie ma — pierwszy w grze). */
  private seat(room: Room, players: Player[], hostConn: Conn | null) {
    room.players = players;
    for (const [conn, c] of this.clients) if (c.room === room) {
      const i = room.players.findIndex(p => p.conn === conn);
      if (i < 0) this.clients.delete(conn); else c.index = i;
    }
    const h = hostConn ? room.players.findIndex(p => p.conn === hostConn) : -1;
    room.host = h >= 0 ? h : Math.max(0, room.players.findIndex(p => !!p.conn));
  }
  /** Korona w sesjach: obecność rodów i osób z miejsc pokoju. */
  private bindKor(room: Room, ses: KoronaSes) {
    ses.online = t => room.players.some((p, i) => !!p.conn && !p.cpu && teamOf(room, i) === t);
    ses.present = n => room.players.some(p => !!p.conn && !p.cpu && p.name === n);
  }

  /** Korona w sesjach z zapisu: członkowie na swoje rody, nowi obejmują wolne, reszta to komputer albo namiestnik. */
  private startKoronaSave(room: Room, save: SaveData) {
    const g = loadGame(save);
    const ses = room.kor ?? KoronaSes.fromSave(save, this.wall());
    // obecność już teraz (imiona z poczekalni): starszy rodu w liście „Witaj w rodzie” to ktoś, kto jest, a nie nieobecny założyciel
    this.bindKor(room, ses);
    const { seats, extras, lords, rejected } = ses.assign(g, room.players.map(p => p.name));
    for (const p of room.players) if (rejected.includes(p.name)) this.send(p.conn, { t: 'error', text: ses.over ? 'Ten sezon Korony jest już rozstrzygnięty.' : 'Wszystkie rody mają już władców: zostajesz poza grą (dołącz jako widz albo poczekaj na nowy sezon).' });
    const old = room.players, hostConn = old[room.host]?.conn ?? null;
    const person = (name: string, t: number): Player => Object.assign(old.find(p => p.name === name) ?? { name, conn: null, faction: g.players[t].faction, view: new ClientView(), lastChat: 0 }, { team: t, faction: g.players[t].faction });
    this.seat(room, [...seats.map((name, t) => name === null ? this.cpuSeat(t) : person(name, t)), ...extras.map(e => person(e.name, e.team))], hostConn);
    room.kor = ses;
    this.bindKor(room, ses);
    ses.adopt(g);
    room.params = save.params; room.mode = save.opts.mode;
    room.opts = sanitizeOpts({ ...room.opts, ...save.opts, war: true, regicide: false, bots: 0, kses: { houses: ses.houses } } as Partial<MatchOptions>);
    room.game = g;
    room.load = undefined; room.info = undefined;
    room.kwel = new Map();
    room.players.forEach((p, i) => {
      if (!p.conn || p.cpu) return;
      const lord = lords.find(l => l.name === p.name);
      room.kwel!.set(i, lord ? { text: lord.text, report: lord.report, title: lord.title } : ses.onReturn(g, teamOf(room, i), p.name));
    });
    for (const l of lords) this.system(room, ses.membersOf(l.team)[0]?.name === l.name ? `${l.name} obejmuje władzę: ${HOUSES[l.team]}` : `${l.name} dołącza do rodu: ${HOUSES[l.team]} (wspólne rządy)`);
  }

  /**
   * Kontynuacja z zapisu: drużyny ludzi z zapisu dostają graczy o tych samych imionach, pozostali zajmują wolne
   * miejsca po kolei. Miejsca bez gracza czekają na powrót (do tego czasu osadą zarządza namiestnik).
   */
  private startFromSave(room: Room, save: SaveData) {
    if (save.korona) return this.startKoronaSave(room, save);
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
    const text = JSON.stringify(room.kor ? room.kor.saveGame(g, this.wall()) : g.toSave());
    const id = room.saveId = (room.saveId ?? 0) + 1;
    const parts = chunks(text);
    let k = 0;
    room.players.forEach((p, i) => {
      if (to !== null && i !== to) return;
      if (!p.conn) return;
      const go = () => parts.forEach((part, j) => this.send(p.conn, { t: 'savepart', id, i: j, n: parts.length, part, auto }));
      // Korona w sesjach: autozapis (~1 MB) kolejno, po jednym graczu na sekundę (łącze gospodarza nie zatyka migawek)
      if (room.kor && auto && !this.o.manual && k > 0) setTimeout(go, k * 1000); else go();
      k++;
    });
  }

  private system(room: Room, text: string) {
    room.players.forEach(p => this.send(p.conn, { t: 'chat', from: room.kor ? 'Korona' : 'Gra', team: -1, text, allies: false }));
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
      this.stepOnce(room);
      room.acc -= TICK;
    }
    // co sekundę: obecność graczy u wszystkich i odcięcie milczących łączy
    if (room.ticks % 30 === 0 && room.lastPresence !== room.ticks) {
      room.lastPresence = room.ticks;
      for (const p of room.players) if (p.conn && now - (p.heard ?? now) > (this.o.silentMs ?? SILENT_MS)) { this.log(`pokój ${room.code}: ${p.name} milczy, odłączam`); this.leave(p.conn); }
      const players = room.players.filter(p => !p.cpu).map(p => ({ name: p.name, on: !!p.conn, ago: Math.round((now - (p.heard ?? now)) / 1000) }));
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

  /** Jeden krok gry pokoju: symulacja, Korona w sesjach, migawki co drugi krok. */
  private stepOnce(room: Room) {
    const g = room.game!;
    g.step(TICK);
    room.ticks++;
    const k = room.kor;
    if (k) {
      const done = k.over;
      k.step(g);
      for (const d of k.dropped.splice(0)) this.dropSeat(room, d.name, d.team);
      for (const u of k.unityNews.splice(0)) this.system(room, `${HOUSES[u.team]} jednoczy ludy krainy: wpis w kronice${u.who.length ? ` i ${u.glory} chwały dla: ${u.who.join(', ')}` : ''}. Sezon trwa — o koronie rozstrzygają ziemie.`);
      if (room.kinfoAt !== undefined && g.time >= room.kinfoAt) { room.kinfoAt = g.time + KINFO_EVERY; this.sendKinfo(room); }
      if (!done && k.over) {
        // koniec sezonu: podsumowanie i zapis końcowy u wszystkich
        const s = k.summary!;
        this.system(room, `Koniec sezonu Korony: ${s.winner} na pierwszym miejscu (${s.why}). Zapis końcowy jest u każdego; nowy sezon zaczniecie na nowej mapie.`);
        this.sendKinfo(room);
        this.sendSave(room, null, false);
      }
    }
    if (room.ticks % SNAPSHOT_EVERY === 0) {
      const keys = g.world.dirty; g.world.dirty = [];
      room.players.forEach((_, i) => this.sendSnapshot(room, i, keys));
      for (const w of room.watchers) if (w.conn.isOpen() && w.conn.buffered() < 2_000_000) w.conn.send(encodeSnapshot(g, w.team, room.since, keys, w.view, true));
      room.since = g.time;
    }
  }
  /** Testy: `seconds` sekund gry pokoju naraz (bez zegara; autozapis i obecność jak w tick). */
  advance(code: string, seconds: number) {
    const room = this.rooms.get(code);
    if (!room?.game) return;
    for (let i = 0; i < Math.round(seconds / TICK); i++) {
      if (room.paused) return;
      const g = room.game;
      if (room.saveAt !== undefined && g.time >= room.saveAt && !g.over) { room.saveAt = g.time + AUTOSAVE_EVERY; this.sendSave(room, null, true); }
      this.stepOnce(room);
    }
  }
  /** Korona w sesjach: członek stracił ród (wygasanie) — miejsce wraca do komputera. */
  private dropSeat(room: Room, name: string, team: number) {
    // miejsce zostaje (indeksy łączy się nie przesuwają), ale bez imienia: nikt nie wróci na nie po imieniu
    const i = room.players.findIndex(p => !p.conn && !p.cpu && p.name === name);
    if (i >= 0) room.players[i] = this.cpuSeat(teamOf(room, i));
    const left = room.kor?.membersOf(team).map(m => m.name) ?? [];
    this.system(room, left.length
      ? `${name} nie grał przez dwa wieczory z rzędu i wypada z rodu (${HOUSES[team]}); rządzą nim dalej: ${left.join(', ')}.`
      : `${name} nie grał przez dwa wieczory z rzędu: ${HOUSES[team]} jest wolny (obejmie go nowy gracz).`);
  }

  /** 0.65: spóźniony gracz (widz) obejmuje ród komputera albo dołącza do rodu znajomego w trakcie wieczoru. */
  private lateJoin(room: Room, w: Watcher, house: number, join: boolean) {
    const g = room.game, k = room.kor;
    if (!g || !k) return;
    const r = k.late(g, w.name, house, join);
    if (typeof r === 'string') return this.send(w.conn, { t: 'error', text: r });
    this.watchers.delete(w.conn);
    room.watchers = room.watchers.filter(x => x !== w);
    const t = r.team;
    const seat = room.players[t];
    const p: Player = { name: w.name, conn: w.conn, faction: g.players[t].faction, view: new ClientView(), lastChat: 0, heard: Date.now(), team: t };
    let i: number;
    if (!join && seat?.cpu) { room.players[t] = p; i = t; } else { room.players.push(p); i = room.players.length - 1; }
    this.clients.set(w.conn, { room, index: i });
    k.control(g);
    this.log(`pokój ${room.code}: ${w.name} ${join ? 'dołącza do rodu' : 'obejmuje'} ${HOUSES[t]}`);
    this.send(w.conn, { t: 'kwelcome', ses: true, name: w.name, house: t, glory: 0, text: r.text, report: r.report, title: r.title });
    this.system(room, join ? `${w.name} dołącza do rodu: ${HOUSES[t]} (wspólne rządy z: ${k.membersOf(t).filter(m => m.name !== w.name).map(m => m.name).join(', ')})` : `${w.name} obejmuje władzę: ${HOUSES[t]} (dotąd komputer)`);
    this.sendStart(room, i);
    this.sendKinfo(room);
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
      room.kjoin?.delete(p.name);
      room.players.splice(index, 1);
      for (const cc of this.clients.values()) if (cc.room === room && cc.index > index) cc.index--;
      if (room.host >= room.players.length || room.host === index) room.host = 0;
    } else {
      p.conn = null;
      this.log(`pokój ${room.code}: ${p.name} rozłączony`);
      if (!room.game.over) {
        const t = teamOf(room, index);
        // wspólne rządy: namiestnik dopiero, gdy z rodu nie ma w grze nikogo
        const co = room.players.filter((q, j) => q.conn && !q.cpu && teamOf(room, j) === t).map(q => q.name);
        if (!co.length) room.game.setKeeper(t, true);
        room.kor?.onLeave(room.game, t, p.name);
        this.system(room, room.kor
          ? co.length ? `${p.name} traci połączenie: rodem (${HOUSES[t]}) rządzą dalej: ${co.join(', ')}. Gdy wróci z tym samym imieniem, rządzi znowu razem z nimi.`
            : `${p.name} traci połączenie: rodem (${HOUSES[t]}) kieruje namiestnik, a po 10 minutach spokoju budowle chroni tarcza. Gdy wróci z tym samym imieniem, przejmie ród z powrotem.`
          : `${p.name} rozłączony: jego osadą zarządza namiestnik (zbiera, buduje, broni się, nie atakuje). Gdy wróci z tym samym imieniem, przejmie ją z powrotem.`);
        this.sendSave(room, null, true);
        // okno Korony od razu: kto jest w grze i kto teraz jest starszym rodu (bez czekania na okresowe odświeżenie)
        if (room.kor && room.players.some(q => q.conn)) this.sendKinfo(room);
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
      else if (m.t === 'kpick' && wc.room.game && wc.room.kor) this.lateJoin(wc.room, wc.w, Math.round(Number(m.house)), !!m.join);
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
          const i = room.players.findIndex(p => !p.conn && !p.cpu && p.name === name);
          if (i < 0) {
            // gra trwa, a to nie jest powrót gracza: dołącza jako widz
            if (room.watchers.length >= 8) return this.send(conn, { t: 'error', text: 'Ta gra już trwa, a miejsca dla widzów są zajęte' });
            const w: Watcher = { name, conn, view: new ClientView(), team: 0 };
            room.watchers.push(w);
            this.watchers.set(conn, { room, w });
            this.log(`pokój ${room.code}: ${name} ogląda`);
            if (room.kor && !room.kor.over && !room.game.over) {
              // 0.65: Korona w sesjach: spóźniony gracz wybiera ród w oknie Korony (obejmij ród komputera albo dołącz do rodu znajomego)
              this.system(room, `${name} dołącza w trakcie wieczoru: wybiera ród (wolny ród komputera albo dołączenie do rodu kogoś z was).`);
              this.sendWatchStart(room, w);
              this.send(conn, { t: 'kinfo', info: room.kor.info(room.game, this.wall(), room.players[room.host]?.name ?? '') });
              return this.send(conn, { t: 'chat', from: 'Korona', team: -1, text: `Wieczór już trwa. Otwórz okno Korony (przycisk na górze) i wybierz: „Obejmij” ród prowadzony przez komputer albo „Dołącz do rodu” znajomego. Na razie oglądasz grę jako widz.`, allies: false });
            }
            this.system(room, `${name} ogląda grę jako widz`);
            return this.sendWatchStart(room, w);
          }
          room.players[i].conn = conn; room.players[i].heard = Date.now();
          this.clients.set(conn, { room, index: i });
          this.log(`pokój ${room.code}: ${name} wrócił`);
          const t = teamOf(room, i);
          room.game.setKeeper(t, false);
          room.players[i].ver = verOf(m.ver);
          if (room.kor) {
            const w = room.kor.onReturn(room.game, t, name);
            this.send(conn, { t: 'kwelcome', ses: true, name, house: t, glory: room.kor.memberList().find(x => x.name === name)?.glory ?? 0, text: w.text, report: w.report });
            room.kor.control(room.game);
            this.system(room, `${name} wraca i przejmuje ród: ${HOUSES[t]}`);
            this.sendStart(room, i);
            return this.sendKinfo(room);
          }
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
        const team = teamOf(c.room, c.index);
        const from = c.room.kor && g ? KoronaSes.label(p.name, team) : p.name;
        c.room.players.forEach((q, i) => {
          if (allies && !g!.friends(teamOf(c.room, i), team)) return;
          this.send(q.conn, { t: 'chat', from, team, text, allies });
        });
        if (!allies) c.room.watchers.forEach(w => this.send(w.conn, { t: 'chat', from, team, text, allies }));
        break;
      }
      case 'leave': this.leave(conn); break;
      case 'save': {
        // zapis trafia do wszystkich: każdy może potem założyć pokój i kontynuować
        if (!c?.room.game) return;
        this.sendSave(c.room, null, false);
        this.system(c.room, `${c.room.players[c.index].name} zapisał grę. Zapis jest u każdego gracza (Menu → ${c.room.kor ? 'Kontynuuj Koronę' : 'Kontynuuj grę sieciową'}).`);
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
          if (save.korona) {
            // Korona w sesjach: stan rodów już w poczekalni (wybór wolnego rodu), imiona członków zamiast nazw rodów
            const k = room.kor = KoronaSes.fromSave(save, this.wall(), test);
            const lb = k.lobby([], undefined, test.time);
            room.info.names = k.memberNames();
            room.info.kor = { evening: lb.evening, played: Math.round(test.time), members: k.memberNames() };
            room.opts = sanitizeOpts({ ...room.opts, war: true, kses: { houses: k.houses } });
          } else {
            room.kor = undefined;
            if (room.opts.kses) { const { kses: _k, ...rest } = room.opts; room.opts = rest; }
          }
        } catch (e) { this.log('zły zapis', e); return this.send(conn, { t: 'error', text: e instanceof SaveError ? e.message : 'Nie udało się wczytać zapisu' }); }
        this.broadcastLobby(room);
        break;
      }
      case 'unload': if (c && !c.room.game && c.index === c.room.host) { c.room.load = undefined; c.room.info = undefined; c.room.kor = undefined; this.broadcastLobby(c.room); } break;
      case 'kpick': {
        // Korona w sesjach, kolejny wieczór: wybór wolnego rodu w poczekalni
        if (!c || c.room.game) return;
        const room = c.room, me = room.players[c.index].name, want = Math.round(Number(m.house));
        if (!room.kor) {
          // nowy sezon: „Dołącz do rodu” innego gracza z poczekalni (−1: cofnięcie)
          if (!room.opts.kses || room.load) return;
          if (want < 0 || !m.join) room.kjoin?.delete(me);
          else {
            const lord = KoronaSes.previewLobby(room.players, room.opts.kses.houses, room.kjoin).rows[want]?.lord;
            if (!lord || lord === me) return this.send(conn, { t: 'error', text: 'Ten ród nie ma władcy w poczekalni: w nowym sezonie dołączasz do rodu innego gracza.' });
            (room.kjoin ??= new Map()).set(me, lord);
          }
          return this.broadcastLobby(room);
        }
        const r = room.kor.pick(me, want, !!m.join, room.players.filter(p => p.conn).map(p => p.name));
        if (typeof r === 'string') this.send(conn, { t: 'error', text: r });
        this.broadcastLobby(room);
        break;
      }
      case 'replay': if (c?.room.game) this.sendReplay(c.room, conn); break;
      case 'cmd': {
        if (!c || !c.room.game || !m.c || typeof m.c !== 'object') return;
        // koniec wieczoru Wielkiej Wojny ogłasza tylko gospodarz: raport w kronice, zapis u każdego i pauza
        if (m.c.t === 'evening') {
          const g = c.room.game;
          if (c.index !== c.room.host || !g.war || g.over) return;
          const ev = g.war.s.evening;
          g.external(c.index, m.c);
          const k = c.room.kor;
          if (k) {
            k.closeEvening(g, this.wall(), c.room.players.filter(p => p.conn && !p.cpu).map(p => p.name));
            for (const d of k.dropped.splice(0)) this.dropSeat(c.room, d.name, d.team);
          }
          this.sendSave(c.room, null, false);
          c.room.paused = true;
          c.room.players.forEach(p => this.send(p.conn, { t: 'paused', on: true, by: c.room.players[c.index].name }));
          if (k) {
            this.sendKinfo(c.room);
            this.system(c.room, `Koniec wieczoru ${ev}. Zapis jest u każdego: następnym razem dowolny z was założy pokój z „Kontynuuj Koronę”. Nieobecnych poprowadzi namiestnik.`);
          } else this.system(c.room, `Koniec wieczoru ${ev} Wielkiej Wojny. Zapis jest u każdego gracza: następnym razem gospodarz wczyta go w poczekalni (Menu → Zapisy), a każdy dołączy pod swoim imieniem. Nieobecnych poprowadzi namiestnik.`);
          return;
        }
        const team = teamOf(c.room, c.index), who = c.room.players[c.index].name, k = c.room.kor;
        if (k) {
          // wspólne rządy: skarbiec, dyplomacja, wiara, doktryna — starszy rodu (niezałożyciel z limitem daniny)
          const gt = k.gate(c.room.game, team, who, m.c);
          if (gt.deny) return this.send(conn, { t: 'chat', from: 'Korona', team: -1, text: gt.deny, allies: false });
          if (gt.note) c.room.players.forEach((q, i) => { if (teamOf(c.room, i) === team) this.send(q.conn, { t: 'chat', from: 'Korona', team: -1, text: gt.note!, allies: false }); });
        }
        try { c.room.game.external(team, m.c); k?.onCmd(c.room.game, team, who, m.c); } catch (e) { this.log('zła komenda', e); }
        break;
      }
    }
  }
}
