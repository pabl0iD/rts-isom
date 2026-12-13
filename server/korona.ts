// Korona: trwały świat na serwerze. Jeden wielki świat (8 rodów) żyje w czasie rzeczywistym przez cały sezon,
// gracze wchodzą i wychodzą kiedy chcą. Jeden ród może mieć wielu członków (wspólne dowodzenie).
// Za nieobecnych rządzi namiestnik (zbiera, buduje, broni się), a po dłuższej nieobecności ród dostaje tarczę
// (budowle przyjmują tylko część obrażeń). Rody bez graczy prowadzi komputer. Pokonany ród odradza się w innym miejscu.
// Korona: sojusz, który utrzyma 60% ziem przez wiele godzin; albo po czasie sezonu ten, kto ma najwięcej ziem.
// Chwała: co 5 minut członkowie, którzy w tym czasie wydali rozkaz, dostają punkty za ziemie swojego rodu.
import { createHash, randomBytes } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { Command, Game, SaveData, WARD_MUL, loadGame } from '../src/sim/game';
import { ClientMsg, ClientView, DEFAULT_OPTIONS, KoronaHouse, KoronaInfo, MatchOptions, ServerMsg, encodeSnapshot } from '../src/net/protocol';
import type { Conn } from '../src/net/rooms';
import { FACTION_LIST, FactionId } from '../src/sim/rules';
import { chronText } from '../src/sim/chronicle';
import { MapType } from '../src/sim/mapgen';
import { KoronaStore, SeasonRow, SeasonSummary } from './store';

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
  /** Ile godzin gry trzeba utrzymać 60% ziem, by zdobyć koronę. */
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

interface Member { account: number; name: string; team: number; glory: number; active: number; /** Ostatni rozkaz (czas gry). */ lastCmd: number; joined: number; }
/** Rozkazy tylko dla starszego rodu: skarbiec, dyplomacja, wiara i dynastia (inaczej jeden członek mógłby zaszkodzić całemu rodowi). */
const ELDER_ONLY = new Set<Command['t']>(['diplo', 'tribute', 'war', 'trade', 'faith', 'marry', 'heir', 'path', 'buymap', 'crusade', 'tournament']);
const ELDER_ACTIVE = 3600;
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
    if (cur) await this.resume(cur);
    else await this.newSeason();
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
    this.adopt(g);
    this.cfg.log(`Korona: sezon ${this.season.id} (${seed}), mapa ${this.cfg.size}, koniec ${new Date(ends).toISOString()}`);
    await this.saveNow();
  }
  private createWorld(seed: string, no: number): Game {
    const o = this.worldOpts();
    return new Game({ seed, size: this.cfg.size, type: this.cfg.type }, {
      mode: 'podboj', players: HOUSES.length, names: [...HOUSES], factions: this.factions(no),
      regicide: false, fog: true, waves: o.waves, beasts: true, nations: true, events: true, pace: 'spokojne', missions: true, nawia: true, war: true, seasons: true, bots: 0,
    });
  }
  private async resume(cur: SeasonRow) {
    this.season = cur;
    const snap = await this.store.loadSnapshot(cur.id);
    let g: Game;
    if (snap) {
      g = loadGame(JSON.parse(gunzipSync(snap.data).toString('utf8')) as SaveData);
      this.cfg.log(`Korona: sezon ${cur.id} wczytany (czas świata ${Math.round(g.time / 60)} min)`);
    } else {
      g = this.createWorld(cur.seed, cur.id);
      this.cfg.log(`Korona: sezon ${cur.id} bez migawki, świat od nowa`);
    }
    this.members.clear();
    for (const m of await this.store.members(cur.id)) this.members.set(m.account, { account: m.account, name: m.name, team: m.team, glory: m.glory, active: m.active, lastCmd: -1e9, joined: m.joined });
    this.adopt(g);
  }
  /** Nowa albo wczytana gra: ustawienia Korony, których nie ma w zapisie. */
  private adopt(g: Game) {
    this.game = g;
    g.recordReplay = false; g.replayCmds = [];
    if (g.war) { g.war.hold = this.cfg.holdHours * 3600; g.war.rules = { solo: true, share: this.cfg.share, reach: 24, decay: 0.25 }; }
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
      await this.store.award(s.id, bonus);
      for (const b of bonus) { const m = this.members.get(b.account); if (m) m.glory += b.glory; }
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
      if (this.nextAt && this.cfg.now() >= this.nextAt && !this.ending) {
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
        else if (g.time >= this.reviveAt[t]) this.reviveAt[t] = g.revive(t) ? -1 : g.time + 60;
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
      for (const [t, lost] of side) if (e.tm.some((u, i) => u !== t && u >= 0 && !g.friends(t, u) && e.n![i] > lost)) won[t] += BATTLE_GLORY * e.w;
    }
    const list: { account: number; glory: number; active: number }[] = [];
    for (const m of this.members.values()) {
      if (g.time - m.lastCmd > GLORY_EVERY || g.defeated[m.team]) continue;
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
        if (ELDER_ONLY.has((m.c as Command).t) && this.elder(s.team) !== s.account) {
          const e = this.members.get(this.elder(s.team));
          this.chat(conn, `Skarbiec, dyplomację, wiarę i dynastię prowadzi starszy rodu${e ? `: ${e.name}` : ''}. Starszym jest członek w grze z największą chwałą w sezonie (po co najmniej godzinie gry albo jedyny członek).`);
          break;
        }
        try { g.external(s.team, m.c); } catch (e) { this.cfg.log('Korona: zła komenda', e); }
        const mem = this.members.get(s.account);
        if (mem) mem.lastCmd = g.time;
        break;
      }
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
      if (!this.game || !this.season) {
        this.send(conn, { t: 'kinfo', info: await this.info() });
        return this.send(conn, { t: 'error', text: `Trwa przerwa między sezonami Korony. Nowy świat ruszy ${this.nextAt ? `o ${new Date(this.nextAt).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' })}` : 'za chwilę'}.` });
      }
      let acc = await this.store.account(name);
      let key: string | undefined;
      if (!acc) {
        key = randomBytes(18).toString('base64url');
        try { acc = await this.store.createAccount(name, hashKey(key), this.cfg.now()); } catch { return this.send(conn, { t: 'error', text: 'To imię właśnie ktoś zajął. Wybierz inne.' }); }
      } else if (!m.key || hashKey(String(m.key)) !== acc.keyHash) {
        return this.send(conn, { t: 'error', text: `Imię „${acc.name}” ma już właściciela. Wejdź z przeglądarki, w której je założyłeś (albo wczytaj klucz w menu Korony), lub wybierz inne imię.` });
      }
      if (!conn.isOpen()) return;
      const g = this.game!, s = this.season!;
      let mem = this.members.get(acc.id);
      let text: string;
      if (!mem) {
        const t = this.pickHouse(m.house);
        if (t < 0) return this.send(conn, { t: 'error', text: 'Wszystkie rody są pełne. Spróbuj później albo w następnym sezonie.' });
        mem = { account: acc.id, name: acc.name, team: t, glory: 0, active: 0, lastCmd: -1e9, joined: this.cfg.now() };
        this.members.set(acc.id, mem);
        await this.store.setMember({ season: s.id, account: acc.id, team: t, glory: 0, active: 0, joined: this.cfg.now() });
        const before = this.memberCount(t) - 1;
        text = before ? `Dołączasz do rodu: ${HOUSES[t]} (członków: ${before + 1}). Dowodzicie wspólnie: rozkazy każdego z was trafiają do tego samego wojska.` : `Obejmujesz władzę: ${HOUSES[t]}. Do tej pory rządził nim komputer.`;
        this.broadcast(`${acc.name} wstępuje do rodu: ${HOUSES[t]}`);
      } else text = `Witaj z powrotem w rodzie: ${HOUSES[mem.team]}.`;
      if (g.defeated[mem.team]) text += ` Twój ród został pokonany; odrodzi się w nowym miejscu za ${Math.max(1, Math.ceil(((this.reviveAt[mem.team] < 0 ? g.time + this.cfg.reviveMin * 60 : this.reviveAt[mem.team]) - g.time) / 60))} min.`;
      // to samo konto z innego urządzenia: stare łącze wychodzi
      for (const x of [...this.sessions.values()]) if (x.account === acc.id && x.conn !== conn) { this.send(x.conn, { t: 'error', text: 'Wszedłeś do Korony z innego urządzenia.' }); this.leave(x.conn); }
      if (this.sessions.has(conn)) this.leave(conn);
      const sess: Sess = { conn, account: acc.id, name: acc.name, team: mem.team, view: new ClientView(), heard: Date.now(), lastChat: 0 };
      this.sessions.set(conn, sess);
      this.ver++;
      void this.store.seen(acc.id, this.cfg.now()).catch(() => {});
      this.send(conn, { t: 'kwelcome', name: acc.name, key, house: mem.team, glory: mem.glory, text });
      this.sendStart(sess);
      this.control();
      this.send(conn, { t: 'kinfo', info: await this.info() });
      this.cfg.log(`Korona: ${acc.name} wchodzi (${HOUSES[mem.team]})`);
    } finally { this.pending.delete(conn); }
  }

  /** Starszy rodu: spośród członków w grze ten z największą chwałą (po godzinie gry; samotny członek zawsze); −1: nikt. */
  elder(t: number): number {
    const on = [...this.sessions.values()].filter(x => x.team === t).map(x => this.members.get(x.account)!).filter(Boolean);
    const ok = on.length === 1 && this.memberCount(t) === 1 ? on : on.filter(m => m.active >= ELDER_ACTIVE);
    ok.sort((a, b) => b.glory - a.glory || a.joined - b.joined);
    return ok[0]?.account ?? -1;
  }

  /** Ród dla nowego członka: wybrany (jeśli jest miejsce), inaczej ten z najmniejszą liczbą członków, a przy remisie najsłabszy. */
  private pickHouse(want?: number): number {
    const g = this.game!;
    const full = (t: number) => this.memberCount(t) >= this.cfg.maxMembers;
    if (want !== undefined && Number.isInteger(want) && want >= 0 && want < HOUSES.length && !full(want)) return want;
    const v = g.war?.view(g);
    const lands = (t: number) => v?.own.find(([u]) => u === t)?.[1] ?? 0;
    const open = HOUSES.map((_, t) => t).filter(t => !full(t));
    if (!open.length) return -1;
    open.sort((a, b) => Number(g.defeated[a]) - Number(g.defeated[b]) || this.memberCount(a) - this.memberCount(b) || lands(a) - lands(b) || a - b);
    return open[0];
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
    this.control();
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

  /** Testy i podgląd: członkowie rodów. */
  memberList() { return [...this.members.values()].map(m => ({ ...m })); }
  /** Tarcza: taka część obrażeń trafia w budowle nieobecnych. */
  static readonly WARD = WARD_MUL;
}
