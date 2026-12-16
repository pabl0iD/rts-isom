// Korona w sesjach (0.64): pełne zasady Korony (rody, ziemie z łańcuchem, korona za 45% ziem, sezon, chwała, tarcza,
// rozejm nowego władcy, namiestnik z listem po powrocie, odrodzenie), ale liczone w pokoju gry przez sieć — u gospodarza
// w przeglądarce (połączenie bezpośrednie) albo na serwerze meczowym. Świat stoi, gdy gospodarz wyjdzie; następnego
// wieczoru dowolny gracz z zapisem zakłada pokój i świat toczy się dalej. Stan Korony jedzie w zapisie gry (pole `korona`).
// Wszystko, co zmienia grę, liczy się w rytmie kroków symulacji z `g.time`; zegar ścienny tylko w opisie wieczorów.
import { Command, Game, KORONA_SAVE_VERSION, SaveData } from '../sim/game';
import { MapParams } from '../sim/mapgen';
import { FactionId } from '../sim/rules';
import { DEFAULT_OPTIONS, KoronaHouse, KoronaInfo, KoronaLobby } from './protocol';
import {
  GLORY_EVERY, GLORY_WINDOWS, HOUSES, KoronaSesSave, KoronaSummary, MIN_ACTIVE, PLACE_BONUS, SESJE_RULES, SESJE_TECH_PACE,
  absenceReport, applyKoronaRules, battleWins, controlHouse, grantNewLord, houseFactions, isActiveCmd, koronaGameOptions,
  landsOf, pickFreeHouse, seasonOrder, worldNews, NEW_LORD_SHIELD, SIEGE_LORD_SHIELD,
} from '../sim/korona-rules';

/** Zapis z otwartym wieczorem starszy niż tyle ms: wieczór domykamy przy wczytaniu (inaczej to dalszy ciąg tego samego). */
export const OPEN_EVENING_MS = 2 * 3600e3;
/** Członek, który opuścił dwa wieczory z rzędu i ma mniej aktywnej gry w sezonie (s), traci ród. */
const EXPIRE_ACTIVE = 900;
/** Co ile sekund gry stan Korony u graczy (kinfo). */
export const KINFO_EVERY = 10;
/** Liczba rodów: 4, 6 albo 8, nie mniej niż ludzi. */
export const housesFor = (want: number, people: number) => [4, 6, 8].find(n => n >= Math.max(want, people)) ?? 8;

interface Member { name: string; team: number; glory: number; active: number; joined: number; seen: number; ev: number; windows: number; lastCmd: number; }
type Rules = KoronaSesSave['rules'];
type Evening = KoronaSesSave['evenings'][number];

/** Czas słownie: „3 h 20 min”, „12 min”. */
export function hm(sec: number): string {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}
const evenings = (n: number) => `${n} ${n === 1 ? 'wieczór' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'wieczory' : 'wieczorów'}`;
const short = (t: number) => HOUSES[t].replace('Ród ', '');
/** Odmiana po liczebniku: „1 budowla”, „3 budowle”, „5 budowli”. */
const pl = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many}`;

/** Raport wieczoru (`war.report`): [drużyna, ziemie, budowle, wojsko, złoto]… → wiersz rodu albo null (pokonany). */
function repOf(rep: number[], t: number): { lands: number; blds: number; army: number; gold: number } | null {
  for (let i = 0; i + 4 < rep.length; i += 5) if (rep[i] === t) return { lands: rep[i + 1], blds: rep[i + 2], army: rep[i + 3], gold: rep[i + 4] };
  return null;
}

export class KoronaSes {
  rules: Rules;
  season: { seed: string; started: number };
  private members: Member[] = [];
  private offSince: number[];
  private reviveAt: number[];
  private chronSeen = 0;
  private nextGlory = 0;
  /** Zamknięte wieczory (kronika wieczorów). */
  evenings: Evening[] = [];
  /** Bieżący wieczór: od kiedy (czas gry) i kto już w nim był. */
  private eveFrom = 0;
  private tonight = new Set<string>();
  /** Wieczór w toku (świat ruszył od ostatniego „Zakończ wieczór”). */
  private open = true;
  summary?: KoronaSummary;
  /** Sezon rozstrzygnięty (korona albo koniec czasu): podsumowanie w `summary`. */
  over = false;
  /** Zapis z otwartym wieczorem sprzed ponad 2 h: domknąć przy starcie (kto grał, kiedy). */
  private closePending: { at: number } | null = null;
  /** Poczekalnia: wybory wolnych rodów (imię → ród). */
  private picks = new Map<string, number>();
  /** Poczekalnia: rody z zapisu (frakcja, ziemie, czy żyje). */
  private view: { faction: FactionId; lands: number; alive: boolean }[] = [];
  /** Czy ktoś z rodu jest w grze (ustawia pokój). */
  online: (t: number) => boolean = () => false;
  /** Rody, które wróciły do komputera przy wygasaniu członkostwa (pokój zwalnia ich miejsca). */
  dropped: { name: string; team: number }[] = [];

  private constructor(rules: Rules, season: { seed: string; started: number }) {
    this.rules = rules;
    this.season = season;
    this.offSince = Array(rules.houses).fill(0);
    this.reviveAt = Array(rules.houses).fill(-1);
  }

  get houses() { return this.rules.houses; }

  // ---------- nowy sezon, zapis, wczytanie ----------

  /** Nowy sezon: świat 512 (kontynent), ludzie dostają rody po kolei, reszta rodów to komputer. */
  static newSeason(params: MapParams, people: { name: string; faction: FactionId }[], houses: number, wallNow: number): { game: Game; ses: KoronaSes } {
    const n = housesFor(houses, people.length);
    const names = HOUSES.slice(0, n);
    const cpu = houseFactions(1, n);
    const factions = names.map((_, t) => people[t]?.faction ?? cpu[t]);
    const g = new Game({ seed: params.seed, size: 512, type: 'kontynent' }, koronaGameOptions(names, factions, SESJE_TECH_PACE, DEFAULT_OPTIONS.waves));
    const R = SESJE_RULES;
    const ses = new KoronaSes({ houses: n, hold: R.hold, share: R.share, claim: R.claim, seasonSec: R.seasonSec, wardMin: R.wardMin, calmMin: R.calmMin, reviveMin: R.reviveMin }, { seed: params.seed, started: wallNow });
    ses.members = people.slice(0, n).map((p, t) => ({ name: p.name, team: t, glory: 0, active: 0, joined: 0, seen: 0, ev: 1, windows: 0, lastCmd: -1e9 }));
    ses.adopt(g, true);
    return { game: g, ses };
  }

  /**
   * Stan z zapisu (poczekalnia albo start). `g`: gra z tego zapisu (do widoku rodów w poczekalni).
   * Zapis z otwartym wieczorem sprzed ponad 2 h: wieczór zostanie domknięty przy starcie (4.4).
   */
  static fromSave(save: SaveData, wallNow: number, g?: Game): KoronaSes {
    const k = save.korona!;
    const ses = new KoronaSes({ ...k.rules }, { ...k.season });
    ses.members = k.members.map(m => ({ ...m, lastCmd: -1e9 }));
    ses.offSince = [...k.offSince]; ses.reviveAt = [...k.reviveAt];
    ses.chronSeen = k.chronSeen; ses.nextGlory = k.nextGlory;
    ses.evenings = k.evenings.map(e => ({ ...e, who: [...e.who], rep: [...e.rep] }));
    ses.eveFrom = k.eveFrom ?? save.time;
    ses.tonight = new Set(k.tonight ?? []);
    ses.summary = k.summary; ses.over = !!k.summary;
    ses.open = k.open;
    if (k.open && wallNow - k.savedAt > OPEN_EVENING_MS && !ses.over) ses.closePending = { at: k.savedAt };
    if (g) ses.look(g);
    return ses;
  }

  /** Widok rodów do poczekalni (frakcje, ziemie, czy żyją). */
  look(g: Game) {
    const lands = landsOf(g);
    this.view = HOUSES.slice(0, this.houses).map((_, t) => ({ faction: g.players[t].faction, lands: lands(t), alive: !g.defeated[t] }));
  }

  /** Zapis stanu Korony (pole `korona` zapisu gry v3). */
  save(wallNow: number): KoronaSesSave {
    return {
      v: 1, rules: { ...this.rules }, season: { ...this.season }, open: this.open, savedAt: wallNow,
      members: this.members.map(m => ({ name: m.name, team: m.team, glory: m.glory, active: m.active, joined: m.joined, seen: m.seen, ev: m.ev, windows: m.windows })),
      offSince: [...this.offSince], reviveAt: [...this.reviveAt], chronSeen: this.chronSeen, nextGlory: this.nextGlory,
      evenings: this.evenings.map(e => ({ ...e, who: [...e.who], rep: [...e.rep] })), eveFrom: this.eveFrom, tonight: [...this.tonight],
      summary: this.summary,
    };
  }
  /** Zapis gry z Koroną (v3). */
  saveGame(g: Game, wallNow: number): SaveData {
    return { ...g.toSave(), v: KORONA_SAVE_VERSION, korona: this.save(wallNow) };
  }

  /** Gra (nowa albo z zapisu) przejmuje zasady Korony; niedomknięty stary wieczór zamykamy; pierwsze rozdanie władzy. */
  adopt(g: Game, fresh = false) {
    const R = this.rules;
    applyKoronaRules(g, { hold: R.hold, share: R.share, reach: SESJE_RULES.reach, decay: SESJE_RULES.decay, claim: R.claim, pace: SESJE_TECH_PACE }, fresh);
    // sezon rozstrzyga korona albo czas (zjednoczenie ludów kończyło świat w ok. 70. minucie gry)
    g.noUnity = true;
    if (fresh) {
      this.chronSeen = g.chronicle.entries.reduce((m, e) => Math.max(m, e.id), 0);
      this.nextGlory = g.time + GLORY_EVERY;
      this.eveFrom = g.time;
      this.offSince = HOUSES.slice(0, this.houses).map(() => g.time);
    }
    if (this.closePending && g.war && !g.over) {
      const at = this.closePending.at;
      this.closePending = null;
      g.external(0, { t: 'evening' });
      this.closeEvening(g, at, []);
      g.chronicle.session(g, g.war.s.evening, true, []);
    }
    this.control(g);
  }

  // ---------- poczekalnia ----------

  /** Ród członka (−1: nie należy do żadnego). */
  seatOf(name: string): number { return this.members.find(m => m.name === name)?.team ?? -1; }
  memberNames(): string[] { return this.members.map(m => m.name); }
  private lordOf(t: number): Member | undefined { return this.members.find(m => m.team === t); }

  /** Wybór rodu w poczekalni: ród albo powód odmowy (−1: wybór cofnięty). Jedna osoba = jeden ród (0.64). */
  pick(name: string, want: number): number | string {
    if (this.over) return 'Sezon jest rozstrzygnięty: zacznijcie nowy sezon na nowej mapie.';
    const mine = this.seatOf(name);
    if (mine >= 0) return want === mine || want < 0 ? mine : `Należysz do rodu: ${HOUSES[mine]}. Rodu w trakcie sezonu się nie zmienia.`;
    if (want < 0) { this.picks.delete(name); return -1; }
    if (!Number.isInteger(want) || want >= this.houses) return 'Nie ma takiego rodu.';
    const lord = this.lordOf(want);
    if (lord) return `${HOUSES[want]} ma władcę (${lord.name}). Obejmij wolny ród.`;
    const other = [...this.picks].find(([n, t]) => t === want && n !== name);
    if (other) return `${HOUSES[want]} wybrał już ${other[0]}. Obejmij inny wolny ród.`;
    this.picks.set(name, want);
    return want;
  }

  /** Widok poczekalni: rody, władcy, obecni (imiona w pokoju), wolne rody, nowszy zapis u kogoś. */
  lobby(present: string[], have?: { name: string; seed: string; time: number; evening?: number }[], played = 0): KoronaLobby {
    const rows: KoronaLobby['rows'] = HOUSES.slice(0, this.houses).map((name, t) => {
      const lord = this.lordOf(t), v = this.view[t];
      const pick = [...this.picks].find(([n, x]) => x === t && present.includes(n))?.[0];
      return {
        team: t, name, faction: v?.faction ?? 'europa', lord: lord?.name ?? '', present: !!lord && present.includes(lord.name), cpu: !lord,
        lands: v?.lands ?? 0, glory: lord?.glory ?? 0, free: !lord && !pick, alive: v?.alive ?? true, pick,
      };
    });
    const out: KoronaLobby = { evening: this.evening(), played, length: this.rules.seasonSec, houses: this.houses, rows };
    const best = (have ?? []).filter(h => h.seed === this.season.seed && h.time > played + 30).sort((a, b) => b.time - a.time)[0];
    if (best) out.newer = { name: best.name, evening: best.evening ?? 0, time: best.time };
    if (this.summary) out.over = `${this.summary.winner}: ${this.summary.why}`;
    return out;
  }
  /** Numer bieżącego wieczoru (z zapisu; niedomknięty stary wieczór liczy się jako zamknięty). */
  private evening(g?: Game): number {
    const last = this.evenings[this.evenings.length - 1]?.no ?? 0;
    const ev = g?.war?.s.evening ?? last + 1;
    return Math.max(ev, last + 1) + (this.closePending ? 1 : 0);
  }
  /** Podgląd nowego sezonu w poczekalni: kolejni gracze dostają kolejne rody, reszta to komputer. */
  static previewLobby(players: { name: string; faction: FactionId }[], houses: number): KoronaLobby {
    const n = housesFor(houses, players.length), cpu = houseFactions(1, n);
    return {
      evening: 1, played: 0, length: SESJE_RULES.seasonSec, houses: n,
      rows: HOUSES.slice(0, n).map((name, t) => ({ team: t, name, faction: players[t]?.faction ?? cpu[t], lord: players[t]?.name ?? '', present: !!players[t], cpu: !players[t], lands: 0, glory: 0, free: !players[t], alive: true })),
    };
  }

  /**
   * Start wieczoru z zapisu: członkowie siadają na swoje rody, nowi gracze obejmują wybrane albo najsłabsze wolne rody
   * (rozejm nowego władcy i zapas). Zwraca miejsca (imię albo null: ród komputera), powitania nowych władców i odrzuconych.
   */
  assign(g: Game, people: string[]): { seats: (string | null)[]; lords: { name: string; team: number; text: string }[]; rejected: string[] } {
    const seats: (string | null)[] = Array(this.houses).fill(null);
    for (const m of this.members) seats[m.team] = m.name;
    const lords: { name: string; team: number; text: string }[] = [], rejected: string[] = [];
    for (const name of people) {
      if (this.seatOf(name) >= 0) continue;
      if (this.over) { rejected.push(name); continue; }
      let t = this.picks.get(name) ?? -1;
      if (t < 0 || seats[t] !== null) {
        const free = HOUSES.slice(0, this.houses).map((_, i) => i).filter(i => seats[i] === null);
        if (!free.length) { rejected.push(name); continue; }
        t = pickFreeHouse(g, free);
      }
      seats[t] = name;
      this.members.push({ name, team: t, glory: 0, active: 0, joined: g.time, seen: g.time, ev: this.evening(g), windows: 0, lastCmd: -1e9 });
      const { siege, army } = grantNewLord(g, t);
      lords.push({ name, team: t, text: `Obejmujesz władzę: ${HOUSES[t]}. Do tej pory rządził nim komputer. ` + (siege
        ? `Ród jest właśnie oblegany: masz tylko ${SIEGE_LORD_SHIELD / 60} minuty rozejmu na przygotowanie obrony, bez zapasu w skarbcu.`
        : `Przez ${NEW_LORD_SHIELD / 60} minut masz rozejm ze wszystkimi rodami${army < 12 ? ', a skarbiec dostał zapas na odbudowę' : ''}.`) });
    }
    this.picks.clear();
    return { seats, lords, rejected };
  }

  // ---------- w trakcie wieczoru ----------

  /** Po każdym kroku symulacji: co sekundę władza nad rodami, co 5 min chwała, koniec sezonu. */
  step(g: Game) {
    this.open = true;
    if (g.steps % 30 === 0) this.control(g);
    if (g.time >= this.nextGlory) { this.nextGlory = g.time + GLORY_EVERY; this.glory(g); }
    if (this.over) return;
    if (g.over) this.finish(g);
    else if (g.time >= this.rules.seasonSec) {
      // koniec czasu sezonu: wygrywa ród z największą liczbą ziem (ta sama punktacja co na serwerze)
      const o = seasonOrder(g, this.houses), lead = o.order[0];
      const why = `koniec sezonu: najwięcej ziem (${o.lands[lead]})`;
      g.crown([lead], `Koniec sezonu Korony: ${HOUSES[lead]} ma najwięcej ziem (${o.lands[lead]}) i bierze koronę.`);
      this.finish(g, why);
    }
  }

  /** Kto rządzi rodami (gracz, namiestnik, komputer), tarcze, odrodzenia; obecni członkowie. */
  control(g: Game) {
    const clk = { offSince: this.offSince, reviveAt: this.reviveAt };
    for (let t = 0; t < this.houses; t++) controlHouse(g, t, this.members.filter(m => m.team === t).length, this.online(t) ? 1 : 0, clk, this.rules);
    for (const m of this.members) if (this.online(m.team)) { m.seen = g.time; this.tonight.add(m.name); }
  }

  /** Chwała: członkowie, którzy w ostatnich 5 minutach wydali rozkaz, dostają 1 + ziemie rodu + wygrane bitwy (36 okresów na wieczór). */
  private glory(g: Game) {
    const lands = landsOf(g);
    const bw = battleWins(g, this.chronSeen, this.houses);
    this.chronSeen = bw.seen;
    const ev = this.evening(g);
    for (const m of this.members) {
      if (this.online(m.team)) m.seen = g.time;
      if (g.time - m.lastCmd > GLORY_EVERY || g.defeated[m.team]) continue;
      if (m.ev !== ev) { m.ev = ev; m.windows = 0; }
      if (m.windows >= GLORY_WINDOWS) continue;
      m.windows++;
      m.glory += 1 + lands(m.team) + bw.won[m.team];
      m.active += GLORY_EVERY;
    }
  }

  /** Rozkaz gracza (po wykonaniu): aktywność do chwały. */
  onCmd(g: Game, t: number, c: Command) {
    const m = this.lordOf(t);
    if (m && isActiveCmd(g, t, c)) m.lastCmd = g.time;
  }
  /** Gracz wyszedł w trakcie gry: od teraz liczy się nieobecność (namiestnik z `grow` w najbliższym control). */
  onLeave(g: Game, t: number) {
    const m = this.lordOf(t);
    if (m) m.seen = g.time;
    this.offSince[t] = g.time;
  }
  /** Powrót członka: powitanie i list od namiestnika (po ≥ 10 min nieobecności, z liniami opuszczonych wieczorów). */
  onReturn(g: Game, t: number): { text: string; report?: string[] } {
    const m = this.lordOf(t);
    const st = this.status(g);
    let text = `${HOUSES[t]}: witaj z powrotem. ${st}`;
    if (!m) return { text };
    const away = g.time - m.seen;
    const missed = this.evenings.filter(e => e.to > m.seen && !e.who.includes(m.name));
    const head = missed.length ? `Nie było cię przez ${evenings(missed.length)}${away >= 60 ? ` (${hm(away)} gry)` : ''}. Rodem kierował namiestnik.` : undefined;
    // opuszczony cały wieczór liczy się jak dłuższa nieobecność, nawet gdy świat stał (czas gry krótki)
    const report = absenceReport(g, t, missed.length ? Math.max(away, 600) : away, head);
    if (report && missed.length) {
      const lines = missed.slice(-5).map(e => {
        const i = this.evenings.indexOf(e), r = repOf(e.rep, t), prev = i > 0 ? repOf(this.evenings[i - 1].rep, t) : null;
        return r ? `Wieczór ${e.no}: ${pl(r.lands, 'ziemia', 'ziemie', 'ziem')}${prev && prev.lands !== r.lands ? ` (było ${prev.lands})` : ''}, ${pl(r.blds, 'budowla', 'budowle', 'budowli')}, wojsko ${r.army}.` : `Wieczór ${e.no}: ród pokonany.`;
      });
      report.splice(1, 0, ...lines);
    }
    if (g.defeated[t]) text += ` Twój ród został pokonany; odrodzi się w nowym miejscu za ${Math.max(1, Math.ceil(((this.reviveAt[t] < 0 ? g.time + this.rules.reviveMin * 60 : this.reviveAt[t]) - g.time) / 60))} min.`;
    m.seen = g.time;
    this.tonight.add(m.name);
    return { text, report };
  }
  /** „Wieczór 4 · sezon 9 h 12 min z 16 h · prowadzi Ród Wilka 12/29 ziem”. */
  status(g: Game): string {
    const v = g.war?.view(g);
    const lead = v?.own[0];
    return `Wieczór ${this.evening(g)} · sezon ${hm(g.time)} z ${hm(this.rules.seasonSec)}${lead && lead[0] < this.houses ? ` · prowadzi ${HOUSES[lead[0]]} ${lead[1]}/${v!.total} ziem` : ''}.`;
  }

  /**
   * „Zakończ wieczór” (po rozkazie `evening`: raport w kronice, `war.s.evening` już zwiększony): wpis w kronice wieczorów,
   * wygasanie członkostwa nieobecnych (2 wieczory z rzędu, < 15 min gry w sezonie). `present`: kto jest teraz w grze.
   */
  closeEvening(g: Game, wallNow: number, present: string[]) {
    for (const n of present) if (this.seatOf(n) >= 0) this.tonight.add(n);
    const no = Math.max(1, (g.war?.s.evening ?? 2) - 1);
    this.evenings.push({ no, from: this.eveFrom, to: g.time, at: wallNow, who: [...this.tonight], rep: g.war ? g.war.report(g) : [] });
    this.eveFrom = g.time;
    this.tonight = new Set();
    this.open = false;
    if (this.evenings.length >= 2) {
      const [a, b] = this.evenings.slice(-2);
      for (const m of [...this.members]) {
        if (a.who.includes(m.name) || b.who.includes(m.name) || m.joined > a.from || m.active >= EXPIRE_ACTIVE) continue;
        this.members = this.members.filter(x => x !== m);
        this.dropped.push({ name: m.name, team: m.team });
      }
    }
  }

  /** Koniec sezonu: miejsca rodów, premie (300/150/75 dla grających ≥ 30 min), podsumowanie. */
  private finish(g: Game, whyOverride?: string) {
    const o = seasonOrder(g, this.houses);
    const why = whyOverride ?? o.why;
    for (const m of this.members) {
      const p = o.place[m.team];
      if (m.active >= MIN_ACTIVE && p < PLACE_BONUS.length) m.glory += PLACE_BONUS[p];
    }
    this.summary = {
      winner: HOUSES[o.order[0]], why,
      houses: o.order.map(t => ({ name: HOUSES[t], faction: g.players[t].faction, lands: o.lands[t], members: this.members.filter(m => m.team === t).map(m => m.name), place: o.place[t] + 1 })),
      top: [...this.members].sort((a, b) => b.glory - a.glory).slice(0, 10).map(m => ({ name: m.name, glory: m.glory, house: m.team })),
    };
    this.over = true;
  }

  /** Stan Korony dla panelu w grze (jak na serwerze, z gałęzią `ses`: wieczór i czas sezonu zamiast dni). */
  info(g: Game, wallNow: number, host: string): KoronaInfo {
    const v = g.war?.view(g);
    const lands = (t: number) => v?.own.find(([u]) => u === t)?.[1] ?? 0;
    const houses: KoronaHouse[] = HOUSES.slice(0, this.houses).map((name, t) => {
      const lord = this.lordOf(t), on = lord && this.online(t) ? 1 : 0;
      return {
        team: t, name, faction: g.players[t].faction, color: g.colorOf(t), members: lord ? 1 : 0, online: on, lands: lands(t), alive: !g.defeated[t],
        lord: on ? 'gracze' : lord ? 'namiestnik' : 'komputer', ward: g.wards.has(t),
        revive: g.defeated[t] && this.reviveAt[t] >= 0 ? Math.max(0, Math.round(this.reviveAt[t] - g.time)) : -1,
        elder: lord?.name ?? '', open: !lord, shield: g.shieldOf(t) > 0 ? Math.round(g.shieldOf(t) - g.time) : -1, siege: g.underAttack(t),
      };
    });
    const lead = (rep: number[]) => { let best = -1, n = -1; for (let i = 0; i + 4 < rep.length; i += 5) if (rep[i] < this.houses && rep[i + 1] > n) { n = rep[i + 1]; best = rep[i]; } return { lead: best >= 0 && n > 0 ? HOUSES[best] : '', leadLands: Math.max(0, n) }; };
    return {
      on: true, state: 'trwa', season: 1, started: this.season.started, ends: 0, now: wallNow, next: 0,
      size: g.world.size, time: Math.round(g.time), houses,
      total: v?.total ?? 0, need: v?.need ?? 0, holder: v?.holder ?? -1, holdLeft: v?.left ?? -1, hold: this.rules.hold,
      maxMembers: 1, share: this.rules.share,
      seasonTop: [...this.members].sort((a, b) => b.glory - a.glory).slice(0, 10).map(m => ({ name: m.name, glory: m.glory, house: m.team, on: this.online(m.team) })),
      top: [], last: null,
      news: worldNews(g, wallNow, this.eveFrom, this.houses),
      ses: {
        evening: this.evening(g), played: Math.round(g.time), length: this.rules.seasonSec, host,
        evenings: this.evenings.slice(-12).map(e => ({ no: e.no, at: e.at, who: [...e.who], ...lead(e.rep) })),
        over: this.summary ? { winner: this.summary.winner, why: this.summary.why } : undefined,
      },
    };
  }

  /** Chwała zdobyta w bieżącym wieczorze nie jest śledzona osobno; testy i podgląd: członkowie. */
  memberList() { return this.members.map(m => ({ ...m })); }
  /** Do czatu: „Ala (Orła)”. */
  static label(name: string, t: number) { return t >= 0 && t < HOUSES.length ? `${name} (${short(t)})` : name; }
}
