// Zasady świata Korony wspólne dla serwera (server/korona.ts, trwały świat) i Korony w sesjach (src/net/korona-ses.ts,
// świat liczony u gospodarza gry przez sieć). Liczą się identycznie w obu miejscach: odrodzenie, namiestnik, tarcza,
// chwała za bitwy, rozejm nowego władcy, list od namiestnika, wieści i miejsca na koniec sezonu.
// Tylko importy z src/sim (bez node:* i bez protokołu poza typami), bo plik trafia też do przeglądarki.
import type { MatchOptions } from '../net/protocol';
import { Command, Game, GameOptions, TechPace } from './game';
import { FACTION_LIST, FactionId, TECHS, UNITS } from './rules';
import { chronText } from './chronicle';

/** 0.62: tempo rozwoju w trybie Korona (§8.4 projektu): czas badań epok ×3, zwykłych od Księstwa ×1,5, księgi z Biblioteki ×0,25. */
/** 0.63: księgi i sól ×0,22 (namiestnik dochodzi do Korony w ok. 4–5 h czasu świata). */
export const KORONA_TECH_PACE: TechPace = { era: 3, time: 1.5, rare: 0.22 };
/**
 * 0.64: Korona w sesjach: epoki ×5, badania od Księstwa ×2, księgi i sól ×0,09 — namiestnik w epoce Korona po ok. 9,6 h
 * czasu gry (≈ 4 wieczory po 2,5 h); czas do Korony ≈ 53 / rare minut.
 */
export const SESJE_TECH_PACE: TechPace = { era: 5, time: 2, rare: 0.09, salt: 0.09 };

export const HOUSES = ['Ród Orła', 'Ród Wilka', 'Ród Niedźwiedzia', 'Ród Jelenia', 'Ród Sokoła', 'Ród Tura', 'Ród Smoka', 'Ród Dzika'];

/** Rozkazy tylko dla starszego rodu: skarbiec, dyplomacja, wiara, dynastia, zarządca i decyzje (inaczej jeden członek mógłby zaszkodzić całemu rodowi). */
export const ELDER_ONLY = new Set<Command['t']>(['diplo', 'tribute', 'war', 'trade', 'dropitem', 'pilgrim', 'faith', 'marry', 'heir', 'path', 'buymap', 'crusade', 'tournament', 'steward', 'assign', 'choose', 'decide', 'patron', 'pray']);
/** Rozkazy, które liczą się jako aktywność (chwała): realne działanie wojskiem, chłopami albo budynkami. */
export const ACTIVE_CMDS = new Set<Command['t']>(['stop', 'move', 'amove', 'attack', 'capture', 'gather', 'build', 'wall', 'help', 'train', 'research', 'rally', 'patrol', 'guard', 'garrison', 'ungarrison', 'scribe', 'unscribe', 'sortie', 'board', 'unload', 'seatrade', 'cast', 'expedition', 'scholars', 'retreat', 'stance', 'volley']);
/** Nowy władca rodu: rozejm ze wszystkimi (s) i zapas na start, gdy ród jest w ruinie. */
export const NEW_LORD_SHIELD = 600, SIEGE_LORD_SHIELD = 180;
/** Chwała za wygraną bitwę (wpis kroniki: mniejsze straty niż przeciwnik), mnożona przez wagę bitwy. */
export const BATTLE_GLORY = 4;
/** Co ile sekund gry chwała; najwięcej okresów chwały (po 5 min) na dobę (serwer) albo na wieczór (sesje): 3 godziny gry. */
export const GLORY_EVERY = 300, GLORY_WINDOWS = 36;
/** Nagroda na koniec sezonu za miejsce rodu (dla członków, którzy grali co najmniej pół godziny). */
export const PLACE_BONUS = [300, 150, 75];
export const MIN_ACTIVE = 1800;
/**
 * 0.65: zjednoczenie ludów w Koronie (serwer i sesje) nie kończy sezonu: ród dostaje wpis w kronice, a każdy jego członek,
 * który w sezonie grał (choć jeden okres chwały), tyle chwały. Każdy ród raz na sezon (`g.unified`); korona bez zmian.
 */
export const UNITY_GLORY = 150;
/** Zdanie zasady do okna Korony. */
export const UNITY_RULE = `Zjednoczenie ludów nie kończy sezonu: ród, który utrzyma poparcie większości ludów i przewagę ziem przez 4 minuty, dostaje wpis w kronice i ${UNITY_GLORY} chwały dla każdego grającego członka (raz w sezonie).`;
/** Danina (i handel na targu) starszego, który nie jest założycielem rodu: najwyżej tyle na godzinę. */
export const TRIBUTE_CAP = 200;
/** Najwięcej członków jednego rodu w Koronie w sesjach (wspólne rządy). */
export const SES_HOUSE_MAX = 4;

/** Zasady wojny o koronę (`war.hold`, `war.rules`) i tempo nowego świata. */
export interface WorldRules { hold: number; share: number; reach: number; decay: number; claim: number; pace: TechPace; }
/** Rody pod nieobecność: tarcza po `wardMin` min nieobecności i `calmMin` min spokoju; odrodzenie po `reviveMin` min. */
export interface HouseRules { wardMin: number; calmMin: number; reviveMin: number; }
/** Zegary rodów (czas gry): od kiedy ród nie ma nikogo w grze, kiedy pokonany ród się odrodzi (−1: nie czeka). */
export interface HouseClock { offSince: number[]; reviveAt: number[]; }

/** Zapis Korony w sesjach (pole `korona` zapisu gry v3): członkowie rodów, zegary, chwała, wieczory, podsumowanie sezonu. */
export interface KoronaSesSave {
  v: 1;
  rules: { houses: number; hold: number; share: number; claim: number; seasonSec: number; wardMin: number; calmMin: number; reviveMin: number };
  season: { seed: string; started: number };
  /** Wieczór w toku (autozapis) czy zamknięty („Zakończ wieczór”). */
  open: boolean;
  /** Zegar gospodarza (ms) w chwili zapisu: opis i domykanie niedomkniętego wieczoru. */
  savedAt: number;
  /** Członkowie: joined/seen w sekundach czasu gry; ev: wieczór ostatniego okresu chwały (limit okresów na wieczór). */
  members: { name: string; team: number; glory: number; active: number; joined: number; seen: number; ev: number; windows: number }[];
  offSince: number[]; reviveAt: number[];
  chronSeen: number; nextGlory: number;
  /** Zamknięte wieczory: numer, czas gry od–do, zegar (ms), kto grał, raport `war.report`. */
  evenings: { no: number; from: number; to: number; at: number; who: string[]; rep: number[] }[];
  /** Bieżący wieczór: od kiedy (czas gry) i kto w nim już był. */
  eveFrom?: number; tonight?: string[];
  summary?: KoronaSummary;
}
export interface KoronaSummary {
  winner: string; why: string;
  houses: { name: string; faction: FactionId; lands: number; members: string[]; place: number }[];
  top: { name: string; glory: number; house: number }[];
}

/** Korona w sesjach: 45% ziem przez 60 min, ziemia zmienia pana po 5 min, sezon 16 h czasu gry, 6 rodów. */
export const SESJE_RULES: WorldRules & HouseRules & { seasonSec: number; houses: number } = {
  hold: 3600, share: 0.45, reach: 24, decay: 0.25, claim: 300, pace: SESJE_TECH_PACE,
  wardMin: 10, calmMin: 15, reviveMin: 10, seasonSec: 16 * 3600, houses: 6,
};

/** Opcje meczu świata Korony (stałe: mgła, bestie, ludy, wydarzenia, misje, Nawia, pory roku, bez królobójstwa i botów). */
export function koronaMatchOptions(base: MatchOptions): MatchOptions {
  return { ...base, korona: true, regicide: false, fog: true, beasts: true, nations: true, events: true, missions: true, nawia: true, war: true, seasons: true, pace: 'spokojne', bots: 0, difficulty: 'sredni' };
}
/** Frakcje rodów w sezonie `no` (kolejne sezony przesuwają frakcje). */
export function houseFactions(no: number, n = HOUSES.length): FactionId[] {
  return HOUSES.slice(0, n).map((_, i) => FACTION_LIST[(i + no) % FACTION_LIST.length]);
}
/** Opcje gry świata Korony (wszystkie rody to drużyny „ludzkie”, rządzi nimi gracz, namiestnik albo komputer). */
export function koronaGameOptions(names: string[], factions: FactionId[], pace: TechPace, waves: number): GameOptions {
  return {
    mode: 'podboj', players: names.length, names: [...names], factions,
    regicide: false, fog: true, techPace: { ...pace }, waves, beasts: true, nations: true, events: true, pace: 'spokojne', missions: true, nawia: true, war: true, seasons: true, bots: 0,
  };
}
/** Nowa albo wczytana gra: zasady Korony, których nie ma w zapisie (powtórki wyłączone, korona, tempo). */
export function applyKoronaRules(g: Game, r: WorldRules, pace = true) {
  g.recordReplay = false; g.replayCmds = [];
  g.unityGlory = true;
  if (pace) g.techPace = { ...r.pace };
  if (g.war) { g.war.hold = r.hold; g.war.rules = { solo: true, share: r.share, reach: r.reach, decay: r.decay, claim: r.claim }; }
}

/**
 * Co sekundę, dla jednego rodu: odrodzenie pokonanego, namiestnik (członkowie nieobecni) albo komputer (bez członków), tarcza.
 * Wołać dla t = 0..n−1 w tej kolejności (`revive` zużywa `g.rnd()`, `setKeeper` sieje z `g.time`).
 */
export function controlHouse(g: Game, t: number, members: number, online: number, clk: HouseClock, r: HouseRules) {
  if (online) clk.offSince[t] = g.time;
  if (g.defeated[t]) {
    g.wards.delete(t);
    if (clk.reviveAt[t] < 0) clk.reviveAt[t] = g.time + r.reviveMin * 60 * (members ? 1 : 2);
    else if (g.time >= clk.reviveAt[t]) {
      const ok = g.revive(t);
      if (ok) g.shield(t, NEW_LORD_SHIELD);
      clk.reviveAt[t] = ok ? -1 : g.time + 60;
    }
    return;
  }
  clk.reviveAt[t] = -1;
  if (online) { g.setKeeper(t, false); g.wards.delete(t); return; }
  g.setKeeper(t, true, !members);
  const k = g.keepers.get(t);
  if (k) k.grow = true;
  const calm = g.time - (g.hurtAt[t] ?? -1e9) >= r.calmMin * 60;
  if (members && g.time - clk.offSince[t] >= r.wardMin * 60 && (calm || g.wards.has(t))) g.wards.add(t); else g.wards.delete(t);
}

/** Ziemie rodów (z `war.view`). */
export function landsOf(g: Game): (t: number) => number {
  const v = g.war?.view(g);
  return (t: number) => v?.own.find(([u]) => u === t)?.[1] ?? 0;
}

/**
 * Wygrane bitwy z kroniki od wpisu `chronSeen`: strona rodu z mniejszymi stratami niż każdy przeciwnik (n: liczba rodów).
 * 0.65: także rody, które od tego wpisu zjednoczyły ludy (`unified`, chwała `UNITY_GLORY`).
 */
export function battleWins(g: Game, chronSeen: number, n: number): { won: number[]; seen: number; unified: number[] } {
  const won = new Array(n).fill(0), unified: number[] = [];
  let seen = chronSeen;
  for (const e of g.chronicle.entries) {
    if (e.id <= seen) continue;
    seen = Math.max(seen, e.id);
    if (e.k === 'unity' && e.tm && e.tm[0] >= 0 && e.tm[0] < n) unified.push(e.tm[0]);
    if (e.k !== 'battle' || !e.tm || !e.n) continue;
    const side = e.tm.map((t, i) => [t, e.n![i]] as const).filter(([t]) => t >= 0 && t < n);
    // tylko bitwy z innym rodem (bestie, Nawia i ludy się nie liczą: inaczej chwała z polowań)
    for (const [t, lost] of side) if (e.tm.some((u, i) => u !== t && u >= 0 && u < n && !g.friends(t, u) && e.n![i] > lost)) won[t] += BATTLE_GLORY * e.w;
  }
  return { won, seen, unified };
}
/** Chwała zjednoczyciela dla członka rodu: tylko dla tych, którzy w sezonie grali (choć jeden okres chwały). */
export const unityGloryFor = (active: number) => (active > 0 ? UNITY_GLORY : 0);

/** Czy rozkaz liczy się jako aktywność (chwała): znany rodzaj i, gdy wskazuje jednostki, choć jedna własna. */
export function isActiveCmd(g: Game, team: number, cmd: Command): boolean {
  const c = cmd as Command & { ids?: unknown; bld?: unknown; id?: unknown };
  const own = Array.isArray(c.ids) ? c.ids.some(id => typeof id === 'number' && g.ownsUnit(team, id))
    : typeof c.bld === 'number' ? g.building(c.bld)?.team === team
    : typeof c.id === 'number' ? g.ownsUnit(team, c.id)
    : false;  // odwrót rannych niczego nie wskazuje: chwały za samo przełączanie nie ma
  return ACTIVE_CMDS.has(c.t) && own;
}

/** Wybór albo przerwanie doktryny (wybór na całą grę rodu: tylko starszy, 0.55). */
export function doctrineCmd(g: Game, c: Command): boolean {
  const rb = c.t === 'unresearch' ? g.building(c.bld) : undefined;
  return !!((c.t === 'research' && TECHS[c.tech]?.group) || (rb?.research && TECHS[rb.research]?.group));
}

/**
 * Nowy władca rodu po komputerze: rozejm ze wszystkimi i zapas, gdy ród jest w ruinie;
 * ale nie dla rodu właśnie oblężonego (tylko krótki rozejm na przygotowanie obrony, bez zapasu).
 */
export function grantNewLord(g: Game, t: number): { siege: boolean; army: number } {
  const siege = g.underAttack(t);
  const army = g.units.filter(u => u.team === t).length;
  g.shield(t, siege ? SIEGE_LORD_SHIELD : NEW_LORD_SHIELD);
  if (!siege && army < 12) for (const r of ['food', 'wood', 'stone', 'gold'] as const) g.players[t].res[r] += 250;
  return { siege, army };
}

/**
 * List od namiestnika: co działo się z rodem przez `away` sekund nieobecności (bitwy, straty, budowy, najazdy, ziemie).
 * Tylko po dłuższej nieobecności (od 10 minut); liczone z kroniki i stanu świata, bez osobnego zapisu.
 * `head`: własna pierwsza linia (sesje: liczba wieczorów).
 */
export function absenceReport(g: Game, team: number, away: number, head?: string): string[] | undefined {
  if (away < 600) return undefined;
  const from = g.time - away, mine = (e: { tm?: number[] }) => !!e.tm?.includes(team);
  const es = g.chronicle.entries.filter(e => e.t >= from && mine(e));
  const out: string[] = [];
  const h = Math.floor(away / 3600), mn = Math.round((away % 3600) / 60);
  out.push(head ?? `Nie było cię ${h ? `${h} h ` : ''}${mn} min. Rodem kierował namiestnik.`);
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

/**
 * Wieści: najważniejsze wpisy kroniki świata od czasu gry `from` (wielkie bitwy, upadki grodów, odrodzenia, korona)
 * jako krótkie zdania z godziną (`now` − czas gry, ms), najnowsze pierwsze; n: liczba rodów.
 */
export function worldNews(g: Game, now: number, from: number, n: number): { at: number; text: string }[] {
  const big = g.chronicle.entries.filter(e => e.t >= from && e.k !== 'news' && e.k !== 'trade' && e.k !== 'session' && e.k !== 'start'
    && (e.w >= 2 || e.k === 'defeat' || e.k === 'win') && (!e.tm || e.tm.some(t => t >= 0 && t < n)));
  return big.slice(-6).reverse().map(e => ({ at: Math.round(now - (g.time - e.t) * 1000), text: chronText(e, g.names) }));
}

/** Miejsca rodów na koniec sezonu: zwycięzcy (korona albo podbój), potem niepokonani, ziemie, budowle. */
export function seasonOrder(g: Game, n: number): { lands: number[]; order: number[]; place: number[]; winners: number[]; why: string } {
  const v = g.war?.view(g);
  const lands = HOUSES.slice(0, n).map((_, t) => v?.own.find(([u]) => u === t)?.[1] ?? 0);
  const winners = g.winners?.filter(t => t < n) ?? [];
  const score = (t: number) => (winners.includes(t) ? 1e6 : 0) + (g.defeated[t] ? 0 : 1e3) + lands[t] * 10 + g.buildings.filter(b => b.team === t).length / 1000;
  const order = HOUSES.slice(0, n).map((_, t) => t).sort((a, b) => score(b) - score(a));
  const place = HOUSES.slice(0, n).map((_, t) => order.indexOf(t));
  const why = winners.length ? (g.winnerName ? `${g.winnerName} zdobywa koronę` : 'podbój') : `koniec sezonu: najwięcej ziem (${lands[order[0]]})`;
  return { lands, order, place, winners, why };
}

/** Wolny ród dla nowego władcy bez wyboru: najlepiej nie oblegany i niepokonany, a z nich najsłabszy. */
export function pickFreeHouse(g: Game, free: number[]): number {
  const lands = landsOf(g);
  const siege = (t: number) => g.underAttack(t);
  free.sort((a, b) => Number(g.defeated[a]) - Number(g.defeated[b]) || Number(siege(a)) - Number(siege(b)) || lands(a) - lands(b) || a - b);
  return free[0];
}
