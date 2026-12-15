// Korona: trwały świat na serwerze. Jeden wielki świat (8 rodów) żyje w czasie rzeczywistym przez cały sezon,
// gracze wchodzą i wychodzą kiedy chcą. Jeden ród może mieć wielu członków (wspólne dowodzenie).
// Za nieobecnych rządzi namiestnik (zbiera, buduje, broni się), a po dłuższej nieobecności ród dostaje tarczę
// (budowle przyjmują tylko część obrażeń). Rody bez graczy prowadzi komputer. Pokonany ród odradza się w innym miejscu.
// Korona: ród, który sam utrzyma 45% ziem (cfg.share) przez wiele godzin; albo po czasie sezonu ten, kto ma najwięcej ziem.
// Chwała: co 5 minut członkowie, którzy w tym czasie wydali rozkaz, dostają punkty za ziemie swojego rodu.
import { createHash, randomBytes } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Command, Game, SaveData, WARD_MUL, loadGame } from '../src/sim/game';
import { ClientMsg, ClientView, DEFAULT_OPTIONS, KoronaHouse, KoronaInfo, KoronaMe, MatchOptions, ServerMsg, encodeSnapshot } from '../src/net/protocol';
import type { Conn } from '../src/net/rooms';
import { FACTION_LIST, FactionId } from '../src/sim/rules';
import { chronText } from '../src/sim/chronicle';
import { TECHS, UNITS } from '../src/sim/rules';
import { MapType } from '../src/sim/mapgen';
import { KoronaStore, SeasonRow, SeasonSummary } from './store';
/** 0.62: tempo rozwoju w trybie Korona (§8.4 projektu): czas badań epok ×3, zwykłych od Księstwa ×1,5, księgi z Biblioteki ×0,25. */
/** 0.63: księgi i sól ×0,22 (namiestnik dochodzi do Korony w ok. 4–5 h czasu świata). */
export const KORONA_TECH_PACE = { era: 3, time: 1.5, rare: 0.22 };

export const HOUSES = ['Ród Orła', 'Ród Wilka', 'Ród Niedźwiedzia', 'Ród Jelenia', 'Ród Sokoła', 'Ród Tura', 'Ród Smoka', 'Ród Dzika'];
const TICK = 1 / 30;
const SNAPSHOT_EVERY = 2;
/** Co ile sekund gry: zapis świata do bazy, chwała, stan Korony u graczy. */
const SAVE_EVERY = 120, GLORY_EVERY = 300, INFO_EVERY = 10;
/** Nagroda na koniec sezonu za miejsce rodu (dla członków, którzy grali co najmniej pół godziny). */
const PLACE_BONUS = [300, 150, 75];
const MIN_ACTIVE = 1800;

export interface KoronaConfig {
  /** Rozmiar mapy (domyślnie 1024) i rodzaj lądu. */
  size: number;
  type: MapType;
  /** Długość sezonu w dniach (czas rzeczywisty). */
  days: number;
  /** Ile godzin gry trzeba utrzymać udział ziem (share), by zdobyć koronę. */
  holdHours: number;
  /** Przerwa między sezonami (minuty). */
  breakMin: number;
  /** Po ilu minutach nieobecności wszystkich członków ród dostaje tarczę… */
  wardMin: number;
  /** …o ile od tylu minut nikt nie uderzył w jego budowle (wylogowanie się przed nadchodzącą armią nic nie daje). */
  calmMin: number;
  /** Część ziem, którą jeden ród musi utrzymać dla korony. */
  share: number;
  /** Po ilu minutach pokonany ród odradza się (ród bez graczy: dwa razy dłużej). */
  reviveMin: number;
  /** Najwięcej członków w jednym rodzie. */
  maxMembers: number;
  /** Po tylu ms ciszy (brak sygnału życia) łącze gracza uznajemy za martwe. */
  silentMs: number;
  /** Zegar (ms) — w testach podmieniany. */
  now: () => number;
  log: (...a: unknown[]) => void;
}
export const DEFAULT_KORONA: KoronaConfig = {
  size: 1024, type: 'kontynent', days: 14, holdHours: 12, breakMin: 30, wardMin: 10, calmMin: 15, share: 0.45, reviveMin: 20, maxMembers: 16, silentMs: 30000,
  now: () => Date.now(), log: () => {},
};

interface Member {
  account: number; name: string; team: number; glory: number; active: number; joined: number;
  /** Ostatni rozkaz, który coś zmienił w grze (czas gry). */
  lastCmd: number;
  /** Ostatnia obecność (ms): po dwóch dobach nieobecności miejsce w rodzie wygasa. */
  seen: number;
  /** Okresy chwały zaliczone dziś (limit dzienny: chwała nie rośnie od siedzenia całą dobę). */
  day: string; windows: number;
}
/** Rozkazy tylko dla starszego rodu: skarbiec, dyplomacja, wiara, dynastia, zarządca i decyzje (inaczej jeden członek mógłby zaszkodzić całemu rodowi). */
const ELDER_ONLY = new Set<Command['t']>(['diplo', 'tribute', 'war', 'trade', 'dropitem', 'pilgrim', 'faith', 'marry', 'heir', 'path', 'buymap', 'crusade', 'tournament', 'steward', 'assign', 'choose', 'decide', 'patron', 'pray']);
/** Rozkazy, które liczą się jako aktywność (chwała): realne działanie wojskiem, chłopami albo budynkami. */
const ACTIVE_CMDS = new Set<Command['t']>(['stop', 'move', 'amove', 'attack', 'capture', 'gather', 'build', 'wall', 'help', 'train', 'research', 'rally', 'patrol', 'guard', 'garrison', 'ungarrison', 'scribe', 'unscribe', 'sortie', 'board', 'unload', 'seatrade', 'cast', 'expedition', 'scholars', 'retreat', 'stance', 'volley']);
/** Najwięcej okresów chwały (po 5 min) na dobę: 3 godziny gry. */
const WINDOWS_PER_DAY = 36;
/** Miejsce w rodzie wygasa po tylu ms nieobecności. */
const MEMBER_TTL = 48 * 3600e3;
/**
 * Jak długo miejsce w rodzie czeka na nieobecnego: konto, które nigdy nic nie zrobiło (słup zajmujący ród) 2 h,
 * zwykły członek dwie doby, a wierny (ponad 3 h gry w sezonie) cztery doby, żeby weekend nie kosztował rodu.
 */
// (kwadrans gry: doba; godzina: dwie doby; trzy godziny: cztery doby; kwadrans nie trzyma już rodu przez 48 h)
const memberTtl = (m: { active: number }) => m.active < 900 ? 2 * 3600e3 : m.active < 3600 ? 24 * 3600e3 : m.active >= 3 * 3600 ? 96 * 3600e3 : MEMBER_TTL;
/**
 * Czy miejsce w rodzie wygasło. Konto z mniej niż kwadransem gry liczy 2 h od wstąpienia (wcześniej od ostatniego wejścia,
 * więc słup wchodzący co 110 minut trzymał ród bez końca); reszta od ostatniej obecności.
 */
const expired = (m: { active: number; joined: number; seen: number }, now: number) => m.active < 900 ? now - m.joined > 2 * 3600e3 : now - m.seen > memberTtl(m);
/** Adres do limitów: IPv6 liczony po prefiksie /56 (jeden abonent dostaje całą podsieć). */
export function ipKey(ip: string): string {
  const a = ip.replace(/^::ffff:/i, '');
  if (!a.includes(':')) return a;
  const parts = a.split('%')[0].split('::');
  const head = parts[0] ? parts[0].split(':') : [], tail = parts.length > 1 && parts[1] ? parts[1].split(':') : [];
  const full = parts.length > 1 ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
  // /56: dom dostaje zwykle całą /56, więc kolejne /64 to wciąż ten sam abonent
  const q = full.slice(0, 4).map(x => (x || '0').toLowerCase().padStart(4, '0'));
  q[3] = q[3].slice(0, 2) + '00';
  return q.map(x => x.replace(/^0+(?=.)/, '')).join(':') + '::/56';
}
const CODE_FAILS_PER_HOUR = 30;
/** Danina na godzinę, gdy rodem rządzi starszy, który nie jest założycielem. */
const TRIBUTE_CAP = 200;
/** Nowy władca rodu: rozejm ze wszystkimi (s) i zapas na start, gdy ród jest w ruinie. */
const NEW_LORD_SHIELD = 600, SIEGE_LORD_SHIELD = 180;
/** Zakładanie kont: najwyżej tyle z jednego adresu na godzinę; wejść z jednego łącza na minutę. */
/** Nowe konta na godzinę: z adresu IPv4 (wspólny adres sieci komórkowej: kilku znajomych) i z podsieci IPv6 /56. */
const ACCOUNTS_PER_HOUR = 5, ACCOUNTS_PER_HOUR_V6 = 6, ENTERS_PER_MIN = 6;
/** Chwała za wygraną bitwę (wpis kroniki: mniejsze straty niż przeciwnik), mnożona przez wagę bitwy. */
const BATTLE_GLORY = 4;
interface Sess { conn: Conn; account: number; name: string; team: number; view: ClientView; heard: number; lastChat: number; }

const hashKey = (key: string) => createHash('sha256').update('korona:' + key).digest('hex');
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} _.-]{1,19}$/u;

export class KoronaServer {
  readonly cfg: KoronaConfig;
  game: Game | null = null;
  season: SeasonRow | null = null;
  /** Przerwa między sezonami: kiedy zacznie się następny (ms). */
  nextAt = 0;
  private members = new Map<number, Member>();
  private sessions = new Map<Conn, Sess>();
  private pending = new Set<Conn>();
  private since = 0;
  private ticks = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0;
  private acc = 0;
  /** Czas gry, od którego ród nie ma nikogo w grze; kiedy pokonany ród się odrodzi. */
  private offSince: number[] = [];
  private reviveAt: number[] = [];
  private saving: Promise<void> | null = null;
  private ending = false;
  private nextSave = 0;
  private nextGlory = 0;
  private nextInfo = 0;
  private infoCache: { at: number; gt: number; ver: number; info: KoronaInfo } | null = null;
  /** Zmienia się przy wejściu i wyjściu graczy (stan Korony liczony od nowa). */
  private ver = 0;
  private rank: { name: string; glory: number; crowns: number }[] = [];
  private lastSeason: SeasonRow | null = null;
  private endT = 0;
  /** Kody zaproszeń rodów (sezon). */
  private invites: Record<number, string> = {};
  /** Zapis świata nie dał się wczytać (np. niezgodna aktualizacja): Korona wstrzymana, dane nietknięte. */
  broken = '';
  private created = new Map<string, number[]>();
  private codeFails = new Map<string, number[]>();
  /** Daniny wysłane przez starszych bez założyciela (limit na godzinę). */
  private tributes = new Map<number, [number, number][]>();
  private enters = new Map<Conn, number[]>();
  /** Sezon, za który rozdano już premie (błąd zapisu końca sezonu nie może ich podwoić). */
  private awarded = -1;
  /** Ostatni wpis kroniki uwzględniony przy chwale za bitwy. */
  private chronSeen = 0;

  constructor(private readonly store: KoronaStore, cfg: Partial<KoronaConfig> = {}) {
    this.cfg = { ...DEFAULT_KORONA, ...cfg };
  }

  // ---------- start, zapis, sezony ----------

  /** Wczytuje trwający sezon z bazy (ostatnia migawka świata) albo zakłada nowy. */
  async start(realtime = true) {
    await this.store.init();
    this.lastSeason = await this.store.lastSeason();
    this.rank = await this.store.ranking(10);
    const cur = await this.store.currentSeason();
    try {
      if (cur) await this.resume(cur);
      else await this.newSeason();
    } catch (e) {
      // świat nie wczytał się (np. zapis z innej wersji gry): nie gasimy serwera ani nie kasujemy sezonu,
      // tylko wstrzymujemy Koronę; zwykłe mecze działają dalej, a poprawka w kodzie przywróci świat
      this.broken = 'Świat Korony jest chwilowo wstrzymany (aktualizacja gry nie wczytała zapisu). Żadne dane nie przepadły; wracamy wkrótce.';
      this.game = null;
      this.cfg.log('Korona: świat wstrzymany, zapis się nie wczytał', e);
    }
    if (realtime) {
      this.last = Date.now();
      this.timer = setInterval(() => this.realTick(), 1000 * TICK);
    }
  }

  private worldOpts(): MatchOptions {
    return { ...DEFAULT_OPTIONS, korona: true, regicide: false, fog: true, beasts: true, nations: true, events: true, missions: true, nawia: true, war: true, seasons: true, pace: 'spokojne', bots: 0, difficulty: 'sredni' };
  }
  private factions(seasonNo: number): FactionId[] {
    return HOUSES.map((_, i) => FACTION_LIST[(i + seasonNo) % FACTION_LIST.length]);
  }

  private async newSeason() {
    const now = this.cfg.now();
    const no = (this.lastSeason?.id ?? 0) + 1;
    const seed = `korona-${no}-${randomBytes(3).toString('hex')}`;
    const g = this.createWorld(seed, no);
    const ends = now + this.cfg.days * 86400e3;
    this.season = await this.store.createSeason(seed, this.cfg.size, now, ends);
    this.members.clear();
    this.invites = {};
    this.adopt(g);
    this.cfg.log(`Korona: sezon ${this.season.id} (${seed}), mapa ${this.cfg.size}, koniec ${new Date(ends).toISOString()}`);
    await this.saveNow();
  }
  private createWorld(seed: string, no: number): Game {
    const o = this.worldOpts();
    return new Game({ seed, size: this.cfg.size, type: this.cfg.type }, {
      mode: 'podboj', players: HOUSES.length, names: [...HOUSES], factions: this.factions(no),
      regicide: false, fog: true, techPace: { ...KORONA_TECH_PACE }, waves: o.waves, beasts: true, nations: true, events: true, pace: 'spokojne', missions: true, nawia: true, war: true, seasons: true, bots: 0,
    });
  }
  private async resume(cur: SeasonRow) {
    this.season = cur;
    const snap = await this.store.loadSnapshot(cur.id);
    let g: Game;
    if (snap) {
      g = loadGame(JSON.parse(gunzipSync(snap.data).toString('utf8')) as SaveData);
      this.cfg.log(`Korona: sezon ${cur.id} wczytany (czas świata ${Math.round(g.time / 60)} min)`);
      if (g.saltAdded) this.cfg.log(`Korona: dodano żupy solne (${g.saltAdded})`);
    } else {
      g = this.createWorld(cur.seed, cur.id);
      this.cfg.log(`Korona: sezon ${cur.id} bez migawki, świat od nowa`);
    }
    this.members.clear();
    for (const m of await this.store.members(cur.id)) this.members.set(m.account, { account: m.account, name: m.name, team: m.team, glory: m.glory, active: m.active, lastCmd: -1e9, joined: m.joined, seen: m.seen ?? this.cfg.now(), day: '', windows: 0 });
    this.invites = await this.store.invites(cur.id);
    this.adopt(g);
  }
  /** Nowa albo wczytana gra: ustawienia Korony, których nie ma w zapisie. */
  private adopt(g: Game) {
    this.game = g;
    g.recordReplay = false; g.replayCmds = [];
    // 0.62: jedno drzewo wszędzie, ale w trwałym świecie wolniej: epoki ×3, badania od Księstwa ×1,5, księgi i sól ×0,22 (0.63)
    g.techPace = { ...KORONA_TECH_PACE };
    if (g.war) { g.war.hold = this.cfg.holdHours * 3600; g.war.rules = { solo: true, share: this.cfg.share, reach: 24, decay: 0.25, claim: 600 }; }
    this.chronSeen = g.chronicle.entries.reduce((m, e) => Math.max(m, e.id), 0);
    g.world.dirty = [];
    this.since = g.time;
    this.offSince = HOUSES.map(() => g.time);
    this.reviveAt = HOUSES.map(() => -1);
    this.nextSave = g.time + SAVE_EVERY;
    this.nextGlory = g.time + GLORY_EVERY;
    this.nextInfo = g.time;
    this.endT = 0;
    this.infoCache = null;
    this.control();
  }

  /** Zapis świata do bazy (skompresowany zapis gry). Trwający zapis najpierw się kończy: ostatni zawsze ma stan z chwili wywołania. */
  async saveNow() {
    while (this.saving) await this.saving;
    const g = this.game, s = this.season;
    if (!g || !s) return;
    const data = gzipSync(JSON.stringify(g.toSave())), time = g.time;
    this.saving = this.store.saveSnapshot(s.id, time, data).catch(e => this.cfg.log('Korona: zapis nieudany', e)).finally(() => { this.saving = null; });
    await this.saving;
  }

  /** Zatrzymanie serwera (aktualizacja, restart): zapis i rozłączenie graczy. */
  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.saveNow();
    for (const s of this.sessions.values()) this.send(s.conn, { t: 'error', text: 'Serwer Korony uruchamia się ponownie (aktualizacja). Wejdź za minutę: świat czeka.' });
    await this.store.close();
  }

  private async endSeason() {
    const g = this.game, s = this.season;
    if (!g || !s || this.ending) return;
    this.ending = true;
    try {
      const v = g.war?.view(g);
      const lands = HOUSES.map((_, t) => v?.own.find(([u]) => u === t)?.[1] ?? 0);
      const winners = g.winners?.filter(t => t < HOUSES.length) ?? [];
      // miejsca: zwycięzcy (korona albo podbój), potem ziemie, potem budowle
      const score = (t: number) => (winners.includes(t) ? 1e6 : 0) + (g.defeated[t] ? 0 : 1e3) + lands[t] * 10 + g.buildings.filter(b => b.team === t).length / 1000;
      const order = HOUSES.map((_, t) => t).sort((a, b) => score(b) - score(a));
      const place = HOUSES.map((_, t) => order.indexOf(t));
      const why = winners.length ? (g.winnerName ? `${g.winnerName} zdobywa koronę` : 'podbój') : `koniec sezonu: najwięcej ziem (${lands[order[0]]})`;
      const all = [...this.members.values()];
      const bonus: { account: number; glory: number; active: number }[] = [];
      const crowns: number[] = [];
      for (const m of all) {
        const p = place[m.team];
        if (m.active < MIN_ACTIVE) continue;
        if (p < PLACE_BONUS.length) bonus.push({ account: m.account, glory: PLACE_BONUS[p], active: 0 });
        if (p === 0) crowns.push(m.account);
      }
      if (this.awarded !== s.id) {
        await this.store.award(s.id, bonus);
        for (const b of bonus) { const m = this.members.get(b.account); if (m) m.glory += b.glory; }
        this.awarded = s.id;
      }
      const summary: SeasonSummary = {
        winner: HOUSES[order[0]], why,
        houses: order.map(t => ({ name: HOUSES[t], faction: g.players[t].faction, lands: lands[t], members: all.filter(m => m.team === t).length, place: place[t] + 1 })),
        top: all.sort((a, b) => b.glory - a.glory).slice(0, 10).map(m => ({ name: m.name, glory: m.glory, house: HOUSES[m.team] })),
      };
      await this.saveNow();
      const ended = this.cfg.now();
      await this.store.endSeason(s.id, ended, summary, crowns);
      this.lastSeason = { ...s, ended, summary };
      this.rank = await this.store.ranking(10);
      this.cfg.log(`Korona: koniec sezonu ${s.id}: ${summary.winner} (${why})`);
      const text = `Koniec sezonu ${s.id} Korony: ${summary.winner} na pierwszym miejscu (${why}). Następny sezon za ${this.cfg.breakMin} minut, na nowej mapie.`;
      for (const x of this.sessions.values()) { this.chat(x.conn, text); this.send(x.conn, { t: 'error', text }); }
      this.sessions.clear();
      this.game = null; this.season = null;
      this.nextAt = ended + this.cfg.breakMin * 60e3;
      this.infoCache = null;
    } finally { this.ending = false; }
  }

  // ---------- pętla ----------

  private realTick() {
    const now = Date.now();
    this.acc += Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    if (!this.game) {
      if (!this.broken && this.nextAt && this.cfg.now() >= this.nextAt && !this.ending) {
        this.nextAt = 0;
        void this.newSeason().catch(e => { this.cfg.log('Korona: nowy sezon nieudany, ponowię za minutę', e); this.nextAt = this.cfg.now() + 60e3; });
      }
      this.acc = 0;
      return;
    }
    while (this.acc >= TICK && this.game) { this.stepOnce(); this.acc -= TICK; }
  }

  /** Testy: `seconds` sekund gry naraz (bez zegara). */
  advance(seconds: number) { for (let i = 0; i < Math.round(seconds / TICK) && this.game; i++) this.stepOnce(); }

  private stepOnce() {
    const g = this.game!;
    g.step(TICK);
    this.ticks++;
    if (this.ticks % SNAPSHOT_EVERY === 0) {
      const keys = g.world.dirty; g.world.dirty = [];
      for (const s of this.sessions.values()) {
        if (!s.conn.isOpen() || s.conn.buffered() > 2_000_000) continue;
        s.conn.send(encodeSnapshot(g, s.team, this.since, keys, s.view));
      }
      this.since = g.time;
    }
    if (this.ticks % 30 === 0) this.control();
    if (g.time >= this.nextGlory) { this.nextGlory = g.time + GLORY_EVERY; void this.glory(); }
    if (g.time >= this.nextSave) { this.nextSave = g.time + SAVE_EVERY; void this.saveNow(); }
    if (g.time >= this.nextInfo) { this.nextInfo = g.time + INFO_EVERY; this.broadcastInfo(); }
    const due = this.season && this.cfg.now() >= this.season.ends;
    if (g.over || due) {
      // po rozstrzygnięciu jeszcze chwilę rozsyłamy stan (ekran zwycięstwa), potem podsumowanie sezonu
      // (liczone w krokach serwera: zakończona gra nie posuwa już swojego czasu)
      this.endT ||= this.ticks;
      if (due || this.ticks - this.endT > 20 * 30) void this.endSeason();
    }
  }

  /** Co sekundę: kto rządzi rodami (gracze, namiestnik, komputer), tarcze, odrodzenia, milczące łącza. */
  private control() {
    const g = this.game;
    if (!g) return;
    const now = Date.now();
    for (const s of [...this.sessions.values()]) if (now - s.heard > this.cfg.silentMs) { this.cfg.log(`Korona: ${s.name} milczy, odłączam`); this.leave(s.conn); }
    for (let t = 0; t < HOUSES.length; t++) {
      const members = this.memberCount(t), online = this.onlineCount(t);
      if (online) this.offSince[t] = g.time;
      if (g.defeated[t]) {
        g.wards.delete(t);
        if (this.reviveAt[t] < 0) this.reviveAt[t] = g.time + this.cfg.reviveMin * 60 * (members ? 1 : 2);
        else if (g.time >= this.reviveAt[t]) {
          const ok = g.revive(t);
          if (ok) g.shield(t, NEW_LORD_SHIELD);
          this.reviveAt[t] = ok ? -1 : g.time + 60;
        }
        continue;
      }
      this.reviveAt[t] = -1;
      if (online) { g.setKeeper(t, false); g.wards.delete(t); continue; }
      g.setKeeper(t, true, !members);
      const k = g.keepers.get(t);
      if (k) k.grow = true;
      const calm = g.time - (g.hurtAt[t] ?? -1e9) >= this.cfg.calmMin * 60;
      if (members && g.time - this.offSince[t] >= this.cfg.wardMin * 60 && (calm || g.wards.has(t))) g.wards.add(t); else g.wards.delete(t);
    }
  }

  /** Chwała: członkowie, którzy w ostatnich 5 minutach wydali rozkaz, dostają 1 + liczbę ziem rodu. */
  private async glory() {
    const g = this.game, s = this.season;
    if (!g || !s) return;
    const v = g.war?.view(g);
    const lands = (t: number) => v?.own.find(([u]) => u === t)?.[1] ?? 0;
    // wygrane bitwy z kroniki: strona rodu z mniejszymi stratami niż każdy przeciwnik
    const won = new Array(HOUSES.length).fill(0);
    for (const e of g.chronicle.entries) {
      if (e.id <= this.chronSeen) continue;
      this.chronSeen = Math.max(this.chronSeen, e.id);
      if (e.k !== 'battle' || !e.tm || !e.n) continue;
      const side = e.tm.map((t, i) => [t, e.n![i]] as const).filter(([t]) => t >= 0 && t < HOUSES.length);
      // tylko bitwy z innym rodem (bestie, Nawia i ludy się nie liczą: inaczej chwała z polowań)
      for (const [t, lost] of side) if (e.tm.some((u, i) => u !== t && u >= 0 && u < HOUSES.length && !g.friends(t, u) && e.n![i] > lost)) won[t] += BATTLE_GLORY * e.w;
    }
    const list: { account: number; glory: number; active: number }[] = [];
    const now = this.cfg.now(), today = new Date(now).toISOString().slice(0, 10);
    const online = new Set([...this.sessions.values()].map(x => x.account));
    for (const m of [...this.members.values()]) {
      if (online.has(m.account)) m.seen = now;
      // miejsce w rodzie wygasa po dwóch dobach nieobecności (zalanie rodów kontami nie blokuje sezonu)
      else if (expired(m, now)) { await this.dropMember(m, `${m.name} ${m.active ? 'długo nie był w świecie' : 'wszedł i nic nie zrobił'}: miejsce w rodzie ${HOUSES[m.team]} wolne`); continue; }
      if (g.time - m.lastCmd > GLORY_EVERY || g.defeated[m.team]) continue;
      if (m.day !== today) { m.day = today; m.windows = 0; }
      if (m.windows >= WINDOWS_PER_DAY) continue;
      m.windows++;
      const gain = 1 + lands(m.team) + won[m.team];
      m.glory += gain; m.active += GLORY_EVERY;
      list.push({ account: m.account, glory: gain, active: GLORY_EVERY });
    }
    try { await this.store.award(s.id, list); this.rank = await this.store.ranking(10); } catch (e) { this.cfg.log('Korona: chwała nie zapisana', e); }
  }

  // ---------- gracze ----------

  private send(conn: Conn | null, m: ServerMsg) { if (conn && conn.isOpen()) conn.send(JSON.stringify(m)); }
  private chat(conn: Conn, text: string) { this.send(conn, { t: 'chat', from: 'Korona', team: -1, text, allies: false }); }
  private broadcast(text: string) { for (const s of this.sessions.values()) this.chat(s.conn, text); }
  private memberCount(t: number) { let n = 0; for (const m of this.members.values()) if (m.team === t) n++; return n; }
  private onlineCount(t: number) { let n = 0; for (const s of this.sessions.values()) if (s.team === t) n++; return n; }
  /** Czy to łącze należy do Korony (rozkazy z niego obsługuje ten serwer, nie pokoje). */
  owns(conn: Conn) { return this.sessions.has(conn) || this.pending.has(conn); }

  /** Wiadomość od gracza. Zwraca false, gdy to nie sprawa Korony (obsłużą ją pokoje). */
  handle(conn: Conn, m: ClientMsg): boolean {
    if (m.t === 'kenter') { void this.enter(conn, m).catch(e => { this.cfg.log('Korona: wejście nieudane', e); this.pending.delete(conn); this.send(conn, { t: 'error', text: 'Nie udało się wejść do Korony. Spróbuj za chwilę.' }); }); return true; }
    const s = this.sessions.get(conn);
    if (!s) return this.pending.has(conn);
    s.heard = Date.now();
    const g = this.game;
    switch (m.t) {
      case 'ping': this.send(conn, { t: 'pong', ts: Number(m.ts) || 0 }); break;
      case 'leave': this.leave(conn); break;
      case 'cmd': {
        if (!g || !m.c || typeof m.c !== 'object' || (m.c as Command).t === 'evening') break;
        // doktryna to wybór na całą grę rodu: tylko starszy (0.55)
        { const c = m.c as Command; const rb = c.t === 'unresearch' ? this.game?.building(c.bld) : undefined;
          if (((c.t === 'research' && TECHS[c.tech]?.group) || (rb?.research && TECHS[rb.research]?.group)) && this.elder(s.team) !== s.account) { this.chat(conn, 'Doktrynę rodu wybiera i przerywa starszy rodu.'); break; } }
        if (ELDER_ONLY.has((m.c as Command).t) && this.elder(s.team) !== s.account) {
          const e = this.members.get(this.elder(s.team));
          this.chat(conn, `Skarbiec, dyplomację, wiarę i dynastię prowadzi starszy rodu${e ? `: ${e.name}` : ''}. Starszym jest najdawniejszy członek rodu, który jest w grze.`);
          break;
        }
        // starszy w grze, który nie jest założycielem: danina z limitem, a sprawy rodu widzą wszyscy członkowie
        // (wcześniej mógł oddać cały skarbiec pod nieobecność założyciela)
        if (ELDER_ONLY.has((m.c as Command).t) && s.account !== this.founder(s.team)) {
          const c = m.c as Command;
          // handel na targu też ma limit (za zły kurs da się przepalić skarbiec): każda transakcja liczy się jako 100
          if (c.t === 'trade') {
            const now = this.cfg.now(), log = (this.tributes.get(s.team) ?? []).filter(([t]) => now - t < 3600e3);
            if (log.reduce((a, [, n]) => a + n, 0) + 100 > TRIBUTE_CAP * 3) { this.chat(conn, 'Targ: bez założyciela rodu najwyżej kilka transakcji na godzinę (limit wyczerpany).'); break; }
            log.push([now, 100]); this.tributes.set(s.team, log);
          }
          if (c.t === 'tribute') {
            const now = this.cfg.now(), log = (this.tributes.get(s.team) ?? []).filter(([t]) => now - t < 3600e3);
            const used = log.reduce((a, [, n]) => a + n, 0), amount = Math.max(0, Math.min(Number(c.amount) || 0, TRIBUTE_CAP - used));
            if (amount <= 0) { this.chat(conn, Number(c.amount) > 0 ? `Danina: bez założyciela rodu najwyżej ${TRIBUTE_CAP} na godzinę (limit wyczerpany).` : 'Danina: podaj dodatnią kwotę.'); break; }
            log.push([now, amount]); this.tributes.set(s.team, log);
            (c as { amount: number }).amount = amount;
          }
          if (c.t === 'tribute' || c.t === 'diplo' || c.t === 'war') {
            const what = c.t === 'tribute' ? `danina ${c.amount} dla: ${g.names[c.to] ?? '?'}` : c.t === 'diplo' ? `${c.ally ? 'sojusz z' : 'zerwanie z'}: ${g.names[c.to] ?? '?'}` : 'wojna z ludem';
            for (const x of this.sessions.values()) if (x.team === s.team) this.chat(x.conn, `Sprawy rodu (${s.name}): ${what}`);
          }
        }
        try { g.external(s.team, m.c); } catch (e) { this.cfg.log('Korona: zła komenda', e); }
        // aktywność (chwała) tylko z rozkazów, które coś robią: znany rodzaj i, gdy wskazuje jednostki, choć jedna własna
        const c = m.c as Command & { ids?: unknown; bld?: unknown; id?: unknown };
        const own = Array.isArray(c.ids) ? c.ids.some(id => typeof id === 'number' && g.ownsUnit(s.team, id))
          : typeof c.bld === 'number' ? g.building(c.bld)?.team === s.team
          : typeof c.id === 'number' ? g.ownsUnit(s.team, c.id)
          : false;  // odwrót rannych niczego nie wskazuje: chwały za samo przełączanie nie ma
        const mem = this.members.get(s.account);
        if (mem && ACTIVE_CMDS.has(c.t) && own) mem.lastCmd = g.time;
        break;
      }
      case 'khouse': void this.houseCmd(s, m).catch(e => this.cfg.log('Korona: sprawa rodu nieudana', e)); break;
      case 'chat': {
        const text = String(m.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
        const now = Date.now();
        if (!text || now - s.lastChat < 600 || !g) break;
        s.lastChat = now;
        const allies = !!m.allies;
        const from = `${s.name} (${HOUSES[s.team].replace('Ród ', '')})`;
        for (const x of this.sessions.values()) if (!allies || g.friends(x.team, s.team)) this.send(x.conn, { t: 'chat', from, team: s.team, text, allies });
        break;
      }
      // zapis, pauza, powtórka, widz: w trwałym świecie ich nie ma
      default: break;
    }
    return true;
  }

  private async enter(conn: Conn, m: Extract<ClientMsg, { t: 'kenter' }>) {
    if (this.pending.has(conn)) return;
    this.pending.add(conn);
    try {
      const name = String(m.name ?? '').replace(/\s+/g, ' ').trim();
      if (!NAME_RE.test(name)) return this.send(conn, { t: 'error', text: 'Imię w Koronie: 2–20 znaków (litery, cyfry, spacja, - _ .), zaczyna się od litery albo cyfry.' });
      // limit prób wejścia z jednego łącza
      const tries = (this.enters.get(conn) ?? []).filter(t => Date.now() - t < 60e3);
      tries.push(Date.now()); this.enters.set(conn, tries);
      if (tries.length > ENTERS_PER_MIN) return this.send(conn, { t: 'error', text: 'Za dużo prób wejścia. Odczekaj minutę.' });
      if (this.broken) return this.send(conn, { t: 'error', text: this.broken });
      if (!this.game || !this.season) {
        this.send(conn, { t: 'kinfo', info: await this.info() });
        return this.send(conn, { t: 'error', text: `Trwa przerwa między sezonami Korony. Nowy świat ruszy ${this.nextAt ? `o ${new Date(this.nextAt).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' })}` : 'za chwilę'}.` });
      }
      let acc = await this.store.account(name);
      let key: string | undefined;
      const ip = ipKey(conn.ip ?? '?');
      // ród wybierany przed założeniem konta: literówka w kodzie nie zajmuje imienia
      let pick: number | string | undefined;
      const choose = () => {
        const p = this.pickHouse(m.house, m.invite);
        if (typeof p !== 'string' || !m.invite) return p;
        // błędny kod: po 30 próbach na godzinę z jednej sieci odmowa (poprawny kod zawsze przechodzi)
        const fails = (this.codeFails.get(ip) ?? []).filter(t => this.cfg.now() - t < 3600e3);
        fails.push(this.cfg.now()); this.codeFails.set(ip, fails);
        return fails.length > CODE_FAILS_PER_HOUR ? 'Za dużo błędnych kodów zaproszenia z tej sieci. Spróbuj za godzinę.' : p;
      };
      if (!acc || !this.members.has(acc.id)) {
        if (acc && (!m.key || hashKey(String(m.key)) !== acc.keyHash)) return this.send(conn, { t: 'error', text: `Imię „${acc.name}” ma już właściciela. Wejdź z przeglądarki, w której je założyłeś (albo wczytaj klucz w menu Korony), lub wybierz inne imię.` });
        pick = choose();
        if (typeof pick === 'string') return this.send(conn, { t: 'error', text: pick });
      }
      if (!acc) {
        // limit nowych kont z jednego adresu (zalanie świata kontami)
        const now = this.cfg.now();
        const made = (this.created.get(ip) ?? []).filter(t => now - t < 3600e3);
        if (made.length >= (ip.includes(':') ? ACCOUNTS_PER_HOUR_V6 : ACCOUNTS_PER_HOUR)) return this.send(conn, { t: 'error', text: 'Z tego adresu założono już kilka kont w ostatniej godzinie. Wejdź na istniejące albo spróbuj później.' });
        key = randomBytes(18).toString('base64url');
        try { acc = await this.store.createAccount(name, hashKey(key), now); } catch (e) {
          if (await this.store.account(name).catch(() => null)) return this.send(conn, { t: 'error', text: 'To imię właśnie ktoś zajął. Wybierz inne.' });
          this.cfg.log('Korona: konto nie zapisane', e);
          return this.send(conn, { t: 'error', text: 'Serwer nie mógł zapisać konta. Spróbuj za chwilę.' });
        }
        made.push(now); this.created.set(ip, made);
      } else if (!m.key || hashKey(String(m.key)) !== acc.keyHash) {  // członek rodu wchodzi tylko z kluczem
        return this.send(conn, { t: 'error', text: `Imię „${acc.name}” ma już właściciela. Wejdź z przeglądarki, w której je założyłeś (albo wczytaj klucz w menu Korony), lub wybierz inne imię.` });
      }
      if (!conn.isOpen()) return;
      const g = this.game!, s = this.season!;
      let mem = this.members.get(acc.id);
      let text: string;
      if (!mem) {
        // ród mógł się zapełnić albo zmienić kod w czasie zapisu konta
        if (pick === undefined || this.memberCount(pick as number) >= this.cfg.maxMembers || (this.memberCount(pick as number) && !m.invite)) pick = this.pickHouse(m.house, m.invite);
        if (typeof pick === 'string') return this.send(conn, { t: 'error', text: key ? `${pick} Twoje konto „${acc.name}” jest już zapisane w tej przeglądarce.` : pick, });
        const t = pick, before = this.memberCount(t);
        mem = { account: acc.id, name: acc.name, team: t, glory: 0, active: 0, lastCmd: -1e9, joined: this.cfg.now(), seen: this.cfg.now(), day: '', windows: 0 };
        this.members.set(acc.id, mem);
        await this.store.setMember({ season: s.id, account: acc.id, team: t, glory: 0, active: 0, joined: this.cfg.now() });
        if (before) text = `Dołączasz do rodu: ${HOUSES[t]} (członków: ${before + 1}). Dowodzicie wspólnie: rozkazy każdego z was trafiają do tego samego wojska; skarbiec i dyplomację prowadzi starszy rodu.`;
        else {
          // nowy władca rodu po komputerze: rozejm ze wszystkimi i zapas, gdy ród jest w ruinie;
          // ale nie dla rodu właśnie oblężonego (konto-słup nie ratuje komputera przed zdobyciem)
          const siege = g.underAttack(t);
          const army = g.units.filter(u => u.team === t).length;
          // oblężony: tylko krótki rozejm (3 minuty na zorientowanie się), bez zapasu
          g.shield(t, siege ? SIEGE_LORD_SHIELD : NEW_LORD_SHIELD);
          if (!siege && army < 12) for (const r of ['food', 'wood', 'stone', 'gold'] as const) g.players[t].res[r] += 250;
          await this.newInvite(t);
          text = `Obejmujesz władzę: ${HOUSES[t]}. Do tej pory rządził nim komputer. ` + (siege
            ? `Ród jest właśnie oblegany: masz tylko ${SIEGE_LORD_SHIELD / 60} minuty rozejmu na przygotowanie obrony, bez zapasu w skarbcu.`
            : `Przez ${NEW_LORD_SHIELD / 60} minut masz rozejm ze wszystkimi rodami${army < 12 ? ', a skarbiec dostał zapas na odbudowę' : ''}.`) + ' Jesteś starszym rodu: znajomych zaprosisz kodem z okna „Korona”.';
        }
        this.broadcast(`${acc.name} wstępuje do rodu: ${HOUSES[t]}`);
      } else text = `Witaj z powrotem w rodzie: ${HOUSES[mem.team]}.`;
      const report = mem.joined < this.cfg.now() - 1000 ? this.report(g, mem.team, (this.cfg.now() - mem.seen) / 1000) : undefined;
      mem.seen = this.cfg.now();
      void this.store.memberSeen(s.id, acc.id, mem.seen).catch(() => {});
      if (g.defeated[mem.team]) text += ` Twój ród został pokonany; odrodzi się w nowym miejscu za ${Math.max(1, Math.ceil(((this.reviveAt[mem.team] < 0 ? g.time + this.cfg.reviveMin * 60 : this.reviveAt[mem.team]) - g.time) / 60))} min.`;
      // to samo konto z innego urządzenia: stare łącze wychodzi
      for (const x of [...this.sessions.values()]) if (x.account === acc.id && x.conn !== conn) { this.send(x.conn, { t: 'error', text: 'Wszedłeś do Korony z innego urządzenia.' }); this.leave(x.conn); }
      if (this.sessions.has(conn)) this.leave(conn);
      const sess: Sess = { conn, account: acc.id, name: acc.name, team: mem.team, view: new ClientView(), heard: Date.now(), lastChat: 0 };
      this.sessions.set(conn, sess);
      this.ver++;
      void this.store.seen(acc.id, this.cfg.now()).catch(() => {});
      this.send(conn, { t: 'kwelcome', name: acc.name, key, house: mem.team, glory: mem.glory, text, report });
      this.sendStart(sess);
      this.control();
      this.send(conn, { t: 'kinfo', info: await this.info() });
      this.sendMe(mem.team);
      this.cfg.log(`Korona: ${acc.name} wchodzi (${HOUSES[mem.team]})`);
    } finally { this.pending.delete(conn); }
  }

  /**
   * Starszy rodu: najstarszy stażem członek w grze (założyciel, potem kolejni). Do rodu wchodzi się tylko z zaproszenia,
   * więc staż wystarcza; −1: nikogo z rodu nie ma w grze.
   */
  elder(t: number): number {
    const on = [...this.sessions.values()].filter(x => x.team === t).map(x => this.members.get(x.account)!).filter(Boolean);
    on.sort((a, b) => a.joined - b.joined || a.account - b.account);
    return on[0]?.account ?? -1;
  }
  /** Starszy rodu w ogóle (także poza grą): założyciel; do niego należą kod zaproszenia i wyrzucanie. */
  private founder(t: number): number {
    const all = [...this.members.values()].filter(m => m.team === t).sort((a, b) => a.joined - b.joined || a.account - b.account);
    return all[0]?.account ?? -1;
  }

  /**
   * Ród dla nowego członka. Ród bez graczy (prowadzony przez komputer) może objąć każdy; do rodu z graczami
   * wchodzi się tylko z kodem zaproszenia od starszego (wcześniej każdy mógł wejść i szkodzić od środka).
   * Bez wyboru: wolny ród, najlepiej nie oblegany i niepokonany, a z nich najsłabszy. Napis: powód odmowy.
   */
  private pickHouse(want?: number, invite?: string): number | string {
    const g = this.game!;
    const full = (t: number) => this.memberCount(t) >= this.cfg.maxMembers;
    const code = String(invite ?? '').trim().toUpperCase();
    if (want !== undefined && Number.isInteger(want) && want >= 0 && want < HOUSES.length) {
      if (full(want)) return `${HOUSES[want]} jest pełny (najwyżej ${this.cfg.maxMembers} członków).`;
      if (!this.memberCount(want) || (code && this.invites[want] === code)) return want;
      return `${HOUSES[want]} ma już władcę: wejdziesz z kodem zaproszenia od starszego rodu. Możesz też objąć ród prowadzony przez komputer.`;
    }
    // sam kod zaproszenia (bez wskazania rodu)
    if (code) {
      const t = Object.entries(this.invites).find(([, c]) => c === code)?.[0];
      if (t === undefined) return 'Nie ma rodu z takim kodem zaproszenia.';
      return full(+t) ? `${HOUSES[+t]} jest pełny.` : +t;
    }
    const v = g.war?.view(g);
    const lands = (t: number) => v?.own.find(([u]) => u === t)?.[1] ?? 0;
    const siege = (t: number) => g.underAttack(t);
    const free = HOUSES.map((_, t) => t).filter(t => !this.memberCount(t));
    if (!free.length) return 'Wszystkie rody mają już władców. Poproś starszego któregoś rodu o kod zaproszenia albo poczekaj na następny sezon.';
    free.sort((a, b) => Number(g.defeated[a]) - Number(g.defeated[b]) || Number(siege(a)) - Number(siege(b)) || lands(a) - lands(b) || a - b);
    return free[0];
  }

  private async newInvite(t: number) {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    // 10 znaków (32^10): zgadywanie bez szans, więc poprawnego kodu nie blokuje żaden limit
    do { code = Array.from(randomBytes(10), b => A[b % A.length]).join(''); } while (Object.values(this.invites).includes(code));
    this.invites[t] = code;
    if (this.season) await this.store.setInvite(this.season.id, t, code);
  }

  /** Stan rodu dla jego członków w grze: lista członków, a starszemu także kod zaproszenia. */
  private sendMe(t: number) {
    const online = new Set([...this.sessions.values()].map(x => x.account));
    const founder = this.founder(t), elder = this.elder(t);
    const members = [...this.members.values()].filter(m => m.team === t).sort((a, b) => a.joined - b.joined)
      .map(m => ({ name: m.name, on: online.has(m.account), glory: m.glory, elder: m.account === founder }));
    for (const x of this.sessions.values()) {
      if (x.team !== t) continue;
      const lead = x.account === founder;
      const me: KoronaMe = { house: t, elder: lead || x.account === elder, invite: lead ? this.invites[t] : undefined, members };
      this.send(x.conn, { t: 'kme', me });
    }
  }

  /** Starszy rodu: wyrzucenie członka albo nowy kod zaproszenia (stary przestaje działać). */
  private async houseCmd(s: Sess, m: Extract<ClientMsg, { t: 'khouse' }>) {
    const t = s.team;
    // tylko założyciel (najdawniejszy członek, także poza grą): inaczej członek wyrzucał nieobecnego założyciela
    if (s.account !== this.founder(t)) return this.chat(s.conn, 'Członków wyrzuca i kod zaproszenia zmienia tylko założyciel rodu.');
    if (m.newInvite) { await this.newInvite(t); this.chat(s.conn, 'Nowy kod zaproszenia gotowy; stary już nie działa.'); }
    if (m.kick) {
      const who = [...this.members.values()].find(x => x.team === t && x.name.toLowerCase() === String(m.kick).toLowerCase());
      if (!who || who.account === s.account) return this.chat(s.conn, 'Nie ma takiego członka rodu.');
      await this.dropMember(who, `Członek rodu ${who.name} opuszcza ${HOUSES[t]} (wyrzucenie przez założyciela)`);
      await this.newInvite(t);
    }
    this.sendMe(t);
  }

  /** Członek opuszcza ród: z pamięci i bazy; gdy jest w grze, wraca do menu. */
  private async dropMember(m: Member, text: string) {
    this.members.delete(m.account);
    if (this.season) await this.store.removeMember(this.season.id, m.account).catch(e => this.cfg.log('Korona: usunięcie członka nieudane', e));
    for (const x of [...this.sessions.values()]) if (x.account === m.account) { this.send(x.conn, { t: 'error', text: `Nie należysz już do rodu ${HOUSES[m.team]}. Możesz objąć wolny ród albo wejść z kodem zaproszenia.` }); this.leave(x.conn); }
    for (const x of this.sessions.values()) if (x.team === m.team) this.chat(x.conn, text);
    this.ver++;
    this.sendMe(m.team);
  }

  private sendStart(s: Sess) {
    const g = this.game!;
    this.send(s.conn, {
      t: 'start', params: g.params, mode: 'podboj', opts: this.worldOpts(), team: s.team, names: g.names, spawns: g.spawns, objs: g.objectChanges(),
      factions: g.players.map(p => p.faction), allies: g.players.map(p => p.ally), ai: g.players.map(p => p.ai), colors: g.players.map((_, t) => g.colorOf(t)),
    });
    s.view.reset();
    if (s.conn.isOpen()) s.conn.send(encodeSnapshot(g, s.team, Math.max(-1, g.time - 3), [], s.view));
  }

  leave(conn: Conn) {
    this.pending.delete(conn);
    const s = this.sessions.get(conn);
    if (!s) return;
    this.sessions.delete(conn);
    this.ver++;
    const g = this.game;
    if (g && !this.onlineCount(s.team)) this.offSince[s.team] = g.time;
    void this.store.seen(s.account, this.cfg.now()).catch(() => {});
    const mem = this.members.get(s.account);
    if (mem && this.season) { mem.seen = this.cfg.now(); void this.store.memberSeen(this.season.id, s.account, mem.seen).catch(() => {}); }
    this.enters.delete(conn);
    this.control();
    this.sendMe(s.team);
    this.cfg.log(`Korona: ${s.name} wychodzi`);
  }

  // ---------- stan dla menu i rankingu ----------

  private broadcastInfo() {
    if (!this.sessions.size) return;
    void this.info().then(info => { for (const s of this.sessions.values()) this.send(s.conn, { t: 'kinfo', info }); });
  }

  /** Stan Korony (HTTP /api/korona, menu, panel w grze); liczony najwyżej raz na sekundę. */
  async info(): Promise<KoronaInfo> {
    const now = this.cfg.now();
    const g = this.game, s = this.season;
    const c = this.infoCache;
    if (c && now - c.at < 1000 && c.ver === this.ver && Math.abs(c.gt - (g?.time ?? -1)) < 1) return c.info;
    const v = g?.war?.view(g);
    const lands = (t: number) => v?.own.find(([u]) => u === t)?.[1] ?? 0;
    const online = new Set([...this.sessions.values()].map(x => x.account));
    const houses: KoronaHouse[] = g ? HOUSES.map((name, t) => {
      const members = this.memberCount(t), on = this.onlineCount(t);
      return {
        team: t, name, faction: g.players[t].faction, color: g.colorOf(t), members, online: on, lands: lands(t), alive: !g.defeated[t],
        lord: on ? 'gracze' : members ? 'namiestnik' : 'komputer', ward: g.wards.has(t),
        revive: g.defeated[t] && this.reviveAt[t] >= 0 ? Math.max(0, Math.round(this.reviveAt[t] - g.time)) : -1,
        elder: this.members.get(this.elder(t))?.name ?? '',
        open: !members, shield: g.shieldOf(t) > 0 ? Math.round(g.shieldOf(t) - g.time) : -1, siege: g.underAttack(t),
      };
    }) : [];
    const info: KoronaInfo = {
      on: true, state: g ? 'trwa' : 'przerwa', season: s?.id ?? (this.lastSeason?.id ?? 0) + 1, started: s?.started ?? 0, ends: s?.ends ?? 0, now, next: this.nextAt,
      size: this.cfg.size, time: Math.round(g?.time ?? 0), houses,
      total: v?.total ?? 0, need: v?.need ?? 0, holder: v?.holder ?? -1, holdLeft: v?.left ?? -1, hold: this.cfg.holdHours * 3600,
      maxMembers: this.cfg.maxMembers, share: this.cfg.share,
      seasonTop: [...this.members.values()].sort((a, b) => b.glory - a.glory).slice(0, 10).map(m => ({ name: m.name, glory: m.glory, house: m.team, on: online.has(m.account) })),
      top: this.rank,
      news: g ? this.news(g) : [],
      note: this.broken || undefined,
      last: this.lastSeason?.summary ? { season: this.lastSeason.id, winner: this.lastSeason.summary.winner, why: this.lastSeason.summary.why, ended: this.lastSeason.ended ?? 0 } : null,
    };
    this.infoCache = { at: now, gt: g?.time ?? -1, ver: this.ver, info };
    return info;
  }

  /**
   * Wieści z ostatniej doby: najważniejsze wpisy kroniki świata (wielkie bitwy, upadki grodów, odrodzenia, korona)
   * jako krótkie zdania z godziną (czas rzeczywisty), najnowsze pierwsze.
   */
  private news(g: Game): { at: number; text: string }[] {
    const now = this.cfg.now(), from = g.time - 86400;
    const big = g.chronicle.entries.filter(e => e.t >= from && e.k !== 'news' && e.k !== 'trade' && e.k !== 'session' && e.k !== 'start'
      && (e.w >= 2 || e.k === 'defeat' || e.k === 'win') && (!e.tm || e.tm.some(t => t >= 0 && t < HOUSES.length)));
    return big.slice(-6).reverse().map(e => ({ at: Math.round(now - (g.time - e.t) * 1000), text: chronText(e, g.names) }));
  }

  /**
   * List od namiestnika: co działo się z rodem przez `away` sekund nieobecności (bitwy, straty, budowy, najazdy, ziemie).
   * Tylko po dłuższej nieobecności (od 10 minut); liczone z kroniki i stanu świata, bez osobnego zapisu.
   */
  report(g: Game, team: number, away: number): string[] | undefined {
    if (away < 600) return undefined;
    const from = g.time - away, mine = (e: { tm?: number[] }) => !!e.tm?.includes(team);
    const es = g.chronicle.entries.filter(e => e.t >= from && mine(e));
    const out: string[] = [];
    const h = Math.floor(away / 3600), mn = Math.round((away % 3600) / 60);
    out.push(`Nie było cię ${h ? `${h} h ` : ''}${mn} min. Rodem kierował namiestnik.`);
    const battles = es.filter(e => e.k === 'battle').length;
    const lost = es.filter(e => e.k === 'fall' && e.tm![0] === team), razed = es.filter(e => e.k === 'fall' && e.tm![0] !== team);
    const built = es.filter(e => e.k === 'build').length;
    out.push(battles ? `Bitwy z udziałem rodu: ${battles}.` : 'Żadnej większej bitwy.');
    if (lost.length) out.push(`Utracone budowle: ${lost.length}${lost.some(e => e.s === 'townhall') ? ' (w tym gród!)' : ''}.`);
    if (razed.length) out.push(`Zburzone budowle wroga: ${razed.length}.`);
    if (built) out.push(`Nowe ważne budowle: ${built}.`);
    const raid = g.raidedBy[team];
    // imię napastnika tylko, gdy ród go widział (bitwa albo upadek budowli z udziałem obu stron w kronice); inaczej mgła
    const known = raid && es.some(e => (e.k === 'battle' || e.k === 'fall') && e.tm!.includes(raid[0]));
    if (raid && raid[1] >= from && raid[0] >= 0) out.push(`Ostatni najazd: ${known ? g.names[raid[0]] ?? '?' : 'nieznany wróg'} (${Math.max(1, Math.round((g.time - raid[1]) / 60))} min temu).`);
    const wv = g.war?.view(g, team);
    if (wv) {
      const own = wv.own.find(([t]) => t === team)?.[1] ?? 0;
      out.push(`Ziemie rodu: ${own} z ${wv.total} (korona wymaga ${wv.need}).${wv.chain && wv.chain.moveIn >= 0 ? ' Stolica padła!' : ''}`);
    }
    const P = g.players[team];
    out.push(`Skarbiec: ${Math.floor(P.res.food)} żywności, ${Math.floor(P.res.wood)} drewna, ${Math.floor(P.res.stone)} kamienia, ${Math.floor(P.res.gold)} złota. Wojsko: ${g.units.filter(u => u.team === team && !UNITS[u.type].gatherer && !UNITS[u.type].civil && !UNITS[u.type].animal).length}.`);
    for (const e of es.filter(e => e.w >= 3 && e.k !== 'session').slice(-2)) out.push(chronText(e, g.names));
    return out;
  }

  /** Testy i podgląd: członkowie rodów. */
  memberList() { return [...this.members.values()].map(m => ({ ...m })); }
  /** Tarcza: taka część obrażeń trafia w budowle nieobecnych. */
  static readonly WARD = WARD_MUL;
}
