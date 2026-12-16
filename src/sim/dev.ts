import { LegendsView, legendsView } from './legends';
import type { WarView } from './war';
import type { NawiaView } from './undead';
import { MissionsView, missionsView } from './missions';
// Rozwój królestwa: pięć epok, pięć ścieżek z punktami za epoki i za czyny, zwycięstwo przez zjednoczenie ludów.
import type { Game, Player } from './game';
import { BUILDINGS, BUILDING_LIST, BuildingKind, LIB_BASE, LIB_SCRIBE, Mods, RES_LIST, TECHS, TechId, TROPHIES, TROPHY_SHORT } from './rules';
import { DynView, dynView } from './dynasty';
import { PlacesView, placesView } from './places';

// ---------- epoki ----------

export const EPOCHS = [
  { name: 'Osada', info: 'domy, farmy, magazyn, zagroda, koszary, mury' },
  { name: 'Gród', info: 'stajnia, kuźnia, targ, świątynia, Biblioteka, brama i bohaterowie' },
  { name: 'Księstwo', info: 'jednostka wyjątkowa frakcji, drugi zamek, gwardia, murarstwo, w Bibliotece geometria i prawo' },
  { name: 'Królestwo', info: 'Uniwersytet (rozbudowa Biblioteki), stal damasceńska, zbroje płytowe, ciężka jazda' },
  { name: 'Korona', info: 'szczyt potęgi: +10% ataku i zbierania, ścieżki do 5. poziomu' },
];
export const ERA_TECHS: TechId[] = ['epoka1', 'epoka2', 'epoka3', 'epoka4'];
/** Punkty ścieżek za wejście w każdą nową epokę. */
export const ERA_POINTS = 2;

/**
 * Wymagania przejścia do epoki (oprócz kosztu badania; księgi epoki są w koszcie i w wierszu „Księgi”).
 * any/n: n z tych budynków; bld: konkretne budynki; techs: ukończone badania (bez epok);
 * fromEra: [epoka, n] — n badań z tej epoki; has: konkretne badania; keys (0.63): n badań z listy (klucze Uniwersytetu).
 */
export interface EraNeed { pop: number; any?: BuildingKind[]; n?: number; bld?: Partial<Record<BuildingKind, number>>; techs?: number; fromEra?: [epoch: number, n: number]; has?: TechId[]; keys?: [list: TechId[], n: number]; }
/** 0.63: klucze Uniwersytetu: do Korony potrzeba 2 z 5. */
export const UNI_KEYS: TechId[] = ['metalurgia', 'mechanika', 'destylacja', 'astronomia', 'statut'];
export const NEEDS: EraNeed[] = [
  { pop: 0 },
  { pop: 12, any: ['barracks', 'storehouse', 'pen', 'farm'], n: 2 },
  { pop: 35, any: ['stable', 'forge', 'market', 'swiatynia'], n: 2, bld: { biblioteka: 1 }, techs: 6 },
  { pop: 50, any: ['wieza', 'warsztat', 'akademia', 'forteca'], n: 2, techs: 16, fromEra: [2, 5] },
  { pop: 80, has: ['uniwersytet'], keys: [UNI_KEYS, 2], techs: 30, fromEra: [3, 6] },
];

export function epochOf(P: Pick<Player, 'techs'>): number {
  let e = 0;
  for (const t of P.techs) { const era = TECHS[t].era ?? 0; if (era > e) e = era; }
  return e;
}

/** Wymaganie: tekst, czy spełnione i (0.62) rodzaj — dla komputera i podpowiedzi. */
export interface Need { text: string; ok: boolean; k?: 'pop' | 'bld' | 'techs' | 'from' | 'has' | 'books' | 'salt' | 'keys' | 'trophy'; }

/** Liczba mnoga nazw budynków w wymaganiach („8 domów”). */
const BLD_PLURAL: Partial<Record<BuildingKind, [string, string, string]>> = {
  house: ['dom', 'domy', 'domów'], farm: ['farma', 'farmy', 'farm'], forteca: ['forteca', 'fortece', 'fortec'], biblioteka: ['Biblioteka', 'Biblioteki', 'Bibliotek'],
};
export function bldCount(k: BuildingKind, n: number): string {
  const f = BLD_PLURAL[k];
  if (!f) return n === 1 ? BUILDINGS[k].name : `${BUILDINGS[k].name} ×${n}`;
  if (n === 1) return f[0];
  const d = n % 10, dd = n % 100;
  return `${n} ${d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? f[1] : f[2]}`;
}
/** Budynek, w którym bada się dane badanie (pierwszy z listy). */
export function techHome(t: TechId): BuildingKind | null {
  return BUILDING_LIST.find(k => BUILDINGS[k].research?.includes(t)) ?? null;
}
const doneCount = (g: Game, team: number, k: BuildingKind) => g.buildings.filter(b => b.team === team && b.kind === k && b.done).length;
/** Ukończone badania drużyny (bez epok), opcjonalnie tylko z danej epoki. */
export const techCount = (P: Pick<Player, 'techs'>, epoch?: number) => P.techs.filter(t => !TECHS[t].era && (epoch === undefined || (TECHS[t].epoch ?? 0) === epoch)).length;

/** Co trzeba mieć, żeby badać przejście do epoki `era`. */
export function eraNeeds(g: Game, team: number, era: number): Need[] {
  const n = NEEDS[era];
  if (!n) return [];
  const P = g.players[team], out: Need[] = [];
  out.push({ text: `Ludność ${n.pop} (masz ${P.pop})`, ok: P.pop >= n.pop, k: 'pop' });
  if (n.any) {
    const have = n.any.filter(k => g.buildings.some(b => b.team === team && b.kind === k && b.done)).length;
    out.push({ text: `${n.n} z budynków: ${n.any.map(k => BUILDINGS[k].name).join(', ')} (masz ${have})`, ok: have >= n.n!, k: 'bld' });
  }
  if (n.bld) for (const [k, v] of Object.entries(n.bld) as [BuildingKind, number][]) {
    const have = doneCount(g, team, k);
    out.push({ text: `${bldCount(k, v)} (masz ${have})`, ok: have >= v, k: 'bld' });
  }
  if (n.has) for (const t of n.has) {
    const h = techHome(t);
    out.push({ text: `${TECHS[t].name}${h ? ` (${BUILDINGS[h].name})` : ''}`, ok: P.techs.includes(t), k: 'has' });
  }
  if (n.keys) {
    const [list, k] = n.keys, have = list.filter(t => P.techs.includes(t)).length;
    out.push({ text: `${k} z ${list.length} kluczy Uniwersytetu: ${list.map(t => TECHS[t].name).join(', ')} (masz ${have})`, ok: have >= k, k: 'keys' });
  }
  if (n.techs) {
    const have = techCount(P);
    out.push({ text: `${n.techs} ukończonych badań (masz ${have})`, ok: have >= n.techs, k: 'techs' });
  }
  if (n.fromEra) {
    const [e, k] = n.fromEra, have = techCount(P, e);
    out.push({ text: `${k} badań z epoki ${EPOCHS[e].name} (masz ${have})`, ok: have >= k, k: 'from' });
  }
  const books = TECHS[ERA_TECHS[era - 1]]?.cost.ksiegi ?? 0;
  if (books) out.push(booksNeed(g, team, books));
  const salt = TECHS[ERA_TECHS[era - 1]]?.cost.sol ?? 0;
  if (salt) out.push(saltNeed(g, team, salt));
  return out;
}

const plNum = (v: number) => (Math.round(v * 100) / 100).toString().replace('.', ',');
/**
 * 0.63: wiersz soli epoki z licznikiem czasu: „Sól 3/55 (brakuje 52, ok. 42 min przy 1,25/min; z bogatą żupą ok. 12 min)”,
 * a bez dochodu: „Sól 3/5 (zajmij żupę solną: Pokaż w zakładce Wiedza)”. Sól bywa ułamkowa: pokazujemy całe worki.
 */
export function saltNeed(g: Game, team: number, n: number): Need {
  const P = g.players[team], have = Math.floor(P.rare.sol), ok = P.rare.sol >= n;
  let text = `Sól ${have}/${n}`;
  if (!ok) {
    const miss = n - P.rare.sol, rate = g.places?.saltRate(g, team) ?? 0;
    if (rate <= 0) text += ' (zajmij żupę solną: Pokaż w zakładce Wiedza)';
    else {
      text += ` (brakuje ${Math.ceil(miss)}, ok. ${Math.max(1, Math.ceil(miss / rate))} min przy ${plNum(rate)}/min`;
      const sites = g.places?.s.sites ?? [];
      if (sites.some(s => s.kind === 'zupa' && s.rich) && !sites.some(s => s.kind === 'zupa' && s.rich && s.owner === team)) {
        const extra = 2 * P.mods.salt * g.saltPace();
        text += `; z bogatą żupą ok. ${Math.max(1, Math.ceil(miss / (rate + extra)))} min`;
      }
      text += ')';
    }
  }
  return { text, ok, k: 'salt' };
}

/** Wiersz ksiąg epoki z licznikiem czasu do celu: „Księgi 12/35 (brakuje 23, ok. 12 min; z 2 skrybami ok. 9 min)”. */
function booksNeed(g: Game, team: number, books: number): Need {
  const P = g.players[team], have = Math.floor(P.rare.ksiegi), ok = have >= books;
  let text = `Księgi ${have}/${books}`;
  const lib = g.libraryOf(team);
  if (!ok) {
    const miss = books - have;
    if (!lib) text += ` (brakuje ${miss}; postaw Bibliotekę)`;
    else {
      const rate = g.bookRate(team) * 60;
      const min = (r: number) => Math.max(1, Math.ceil((miss - (lib.bk ?? 0)) / r));
      text += ` (brakuje ${miss}, ok. ${min(rate)} min`;
      const cap = g.crewCap(lib), crew = lib.crew?.length ?? 0;
      if (crew < cap) {
        // z pełnym składem: wolne miejsca zajęte przez chłopów (waga 1)
        const full = rate + ((cap - crew) / LIB_SCRIBE) * P.mods.books * g.techPace.rare * 60;
        text += `; z ${cap} skrybami ok. ${min(full)} min`;
      }
      text += ')';
    }
  }
  return { text, ok, k: 'books' };
}

/** 0.62: wymagania krzyżowe badania (badania z innych budynków, ukończone budynki, ludność). */
export function techNeeds(g: Game, team: number, id: TechId): Need[] {
  const n = TECHS[id]?.needs;
  if (!n) return [];
  const P = g.players[team], out: Need[] = [];
  for (const t of n.techs ?? []) {
    const h = techHome(t);
    out.push({ text: `${TECHS[t].name}${h ? ` (${BUILDINGS[h].name})` : ''}`, ok: P.techs.includes(t), k: 'has' });
  }
  for (const [k, v] of Object.entries(n.bld ?? {}) as [BuildingKind, number][]) {
    const have = doneCount(g, team, k);
    out.push({ text: `${bldCount(k, v)} (masz ${have})`, ok: have >= v, k: 'bld' });
  }
  if (n.pop) out.push({ text: `ludność ${n.pop} (masz ${P.pop})`, ok: P.pop >= n.pop, k: 'pop' });
  if (n.trophy) out.push({ text: `Trofeum: ${TROPHIES[n.trophy].name} (${TROPHY_SHORT[n.trophy]})`, ok: !!P.trophies?.includes(n.trophy), k: 'trophy' });
  return out;
}

/**
 * Badania konieczne do epoki `era` (NEEDS.has razem z ich łańcuchem req i needs.techs), od celu do korzeni;
 * 0.63: plus pierwsze n kluczy z listy (NEEDS.keys), też z łańcuchem.
 */
export function eraMust(era: number): TechId[] {
  const out: TechId[] = [];
  const add = (t: TechId) => {
    if (out.includes(t)) return;
    out.push(t);
    const d = TECHS[t];
    if (d.req) add(d.req);
    for (const x of d.needs?.techs ?? []) add(x);
  };
  for (const t of NEEDS[era]?.has ?? []) add(t);
  const k = NEEDS[era]?.keys;
  if (k) for (const t of k[0].slice(0, k[1])) add(t);
  return out;
}

// ---------- ścieżki ----------

export type PathId = 'wojna' | 'handel' | 'wiara' | 'wiedza' | 'ziemia';
export const PATH_LIST: PathId[] = ['wojna', 'handel', 'wiara', 'wiedza', 'ziemia'];
export const PATH_MAX = 5;
export interface PathDef { name: string; info: string; deed: string; per: number; }
export const PATHS: Record<PathId, PathDef> = {
  wojna: { name: 'Wojna', info: '+1 ataku wojska na poziomach 1, 3 i 5; od 3. poziomu +1 pancerza', deed: 'pokonani wrogowie', per: 25 },
  handel: { name: 'Handel', info: 'targ: narzut mniejszy o 4% na poziom; +6 złota na minutę na poziom', deed: 'transakcje na targu i trybuty', per: 12 },
  wiara: { name: 'Wiara', info: 'ranni wracają do zdrowia (+0,3/s na poziom), świątynie leczą mocniej', deed: 'minuty modlitw w świątyniach', per: 5 },
  wiedza: { name: 'Wiedza i magia', info: 'badania o 8% szybsze na poziom', deed: 'ukończone badania', per: 3 },
  ziemia: { name: 'Ziemia', info: 'zbieranie o 4% szybsze i +5 ludności na poziom', deed: 'zebrana żywność (w setkach)', per: 40 },
};

/** Najwyższy poziom ścieżki w danej epoce: Osada 1, Gród 2 … Korona 5. */
export const pathCap = (era: number) => Math.min(PATH_MAX, era + 1);

/** Stan rozwoju gracza (zapisywany razem z graczem). */
export interface DevState {
  /** Poziomy ścieżek (kolejność jak PATH_LIST). */
  lv: number[];
  /** Punkty do rozdania. */
  pts: number;
  /** Czyny w każdej ścieżce (surowe liczniki) i ile punktów już za nie dano. */
  deeds: number[];
  paid: number[];
}
export const newDev = (): DevState => ({ lv: [0, 0, 0, 0, 0], pts: 0, deeds: [0, 0, 0, 0, 0], paid: [0, 0, 0, 0, 0] });

export function applyPathMods(m: Mods, d: DevState) {
  const [wo, ha, wi, wd, zi] = d.lv;
  // Wojna: +1 ataku na poziomach 1, 3 i 5 (+5% ginęło w zaokrągleniu przy ataku 6–9)
  m.atkAdd += Math.ceil(wo / 2);
  if (wo >= 3) m.armor += 1;
  m.trade += 0.04 * ha;
  if (ha) m.income.gold = (m.income.gold ?? 0) + 0.1 * ha;
  m.heal += 0.3 * wi;
  m.research *= 1 + 0.08 * wd;
  m.gather *= 1 + 0.04 * zi;
  m.pop += 5 * zi;
}

/**
 * Czyn w ścieżce: licznik rośnie, a co `per` czynów gracz dostaje punkt do rozdania.
 * Zwraca true, gdy właśnie przybył punkt.
 */
export function addDeed(d: DevState, path: PathId, amount: number): boolean {
  const i = PATH_LIST.indexOf(path);
  d.deeds[i] += amount;
  const earned = Math.floor(d.deeds[i] / PATHS[path].per);
  if (earned > d.paid[i]) { d.pts += earned - d.paid[i]; d.paid[i] = earned; return true; }
  return false;
}

// ---------- zjednoczenie ludów ----------

/** Ile trzeba utrzymać przewagę i większość ludów, żeby wygrać (s). */
export const UNITY_TIME = 240;
export interface UnityState { team: number; since: number; }

/** Ziemie drużyny: zamki, inne budowle oraz wioski ludów, które są jej wasalami albo sojusznikami. */
export function landOf(g: Game, team: number): number {
  let s = 0;
  for (const b of g.buildings) {
    if (b.team !== team || !b.done) continue;
    const d = BUILDINGS[b.kind];
    if (d.wall || d.gate) continue;
    s += b.kind === 'townhall' ? 5 : 1;
  }
  for (const N of g.nations?.list ?? []) if (!N.gone) s += N.lord === team ? 6 : g.nations!.friends(N, team) ? 3 : 0;
  return s;
}

/** Stan zjednoczenia dla drużyny: ile ludów po jej stronie, jej ziemie i najsilniejszy rywal. */
export function unityFor(g: Game, team: number) {
  const list = (g.nations?.list ?? []).filter(N => !N.gone);
  const friends = list.filter(N => g.nations!.friends(N, team)).length;
  const land = landOf(g, team);
  let rival = 0;
  for (const t of g.contenders()) if (t !== team && !g.defeated[t] && !g.friends(t, team)) rival = Math.max(rival, landOf(g, t));
  const majority = list.length >= 2 && friends * 2 > list.length;
  const ahead = land >= Math.ceil(rival * 1.25) && land > 0;
  return { friends, total: list.length, land, rival, majority, ahead, ok: majority && ahead };
}

// ---------- widok dla klienta ----------

export interface DevView {
  era: number;
  /** Premie drużyny (podgląd ataku, pancerza, zasięgu i cen w grze sieciowej). */
  mo?: Mods;
  /** Salwa (doktryna strzelecka): sekundy do gotowości. */
  vo?: number;
  lv: number[];
  pts: number;
  /** Postęp czynów do następnego punktu w każdej ścieżce (0..1). */
  prog: number[];
  /** Wymagania następnej epoki (puste: Korona). */
  needs: Need[];
  /** Zjednoczenie: kto jednoczy (null nikt) i ile zostało; mój stan. */
  uni: { team: number; left: number } | null;
  me: { friends: number; total: number; land: number; rival: number; majority: boolean; ahead: boolean } | null;
  /** 0.65, Korona: zjednoczenie daje chwałę zamiast zwycięstwa; rody, które już zjednoczyły ludy w sezonie. */
  ug?: number[];
  /** Wiara i dynastia (null w Bitwie). */
  dyn: DynView | null;
  /** Miejsca, skarb, turniej, wyprawa. */
  pl: PlacesView | null;
  /** Misje: łowy na artefakt, złoża i cele kampanii. */
  mi: MissionsView | null;
  /** Wielka Wojna: krainy stron, przewaga i wieczór. */
  wr?: WarView | null;
  /** Pogłoski, pielgrzymki, krucjata. */
  lg: LegendsView | null;
  /** Nawia: nekropolia, krypty, kiedy następny pochód. */
  nw?: NawiaView | null;
  /** 0.62: Biblioteka: księgi na minutę, skrybowie w środku i miejsca (null: brak ukończonej Biblioteki). */
  lib?: { rate: number; crew: number; cap: number } | null;
}

export function devView(g: Game, team: number): DevView {
  const P = g.players[team];
  const d = P.dev, era = epochOf(P);
  const u = g.unity;
  const me = g.mode === 'podboj' && g.nations ? unityFor(g, team) : null;
  return {
    era, lv: [...d.lv], pts: d.pts, mo: P.mods, vo: Math.max(0, Math.ceil((P.volleyAt ?? 0) - g.time)),
    prog: PATH_LIST.map((p, i) => (d.deeds[i] % PATHS[p].per) / PATHS[p].per),
    needs: era < 4 ? eraNeeds(g, team, era + 1) : [],
    uni: u ? { team: u.team, left: Math.max(0, Math.ceil(UNITY_TIME - (g.time - u.since))) } : null,
    me: me ? { friends: me.friends, total: me.total, land: me.land, rival: me.rival, majority: me.majority, ahead: me.ahead } : null,
    ...(g.unityGlory ? { ug: [...g.unified] } : {}),
    dyn: dynView(g, team),
    pl: placesView(g, team),
    mi: missionsView(g, team),
    lg: legendsView(g, team),
    nw: g.nawia ? g.nawia.view(g) : null,
    wr: g.war ? g.war.view(g, team) : null,
    lib: libView(g, team),
  };
}
function libView(g: Game, team: number): DevView['lib'] {
  const b = g.libraryOf(team);
  return b ? { rate: Math.round(g.bookRateOf(b) * 60 * 100) / 100, crew: b.crew?.length ?? 0, cap: g.crewCap(b) } : null;
}
/** Tempo Biblioteki przy stałym składzie (podgląd w opisie): księgi na minutę. */
export const libRatePerMin = (w: number, books = 1) => Math.round((1 / LIB_BASE + w / LIB_SCRIBE) * books * 6000) / 100;

/** Komputer: kolejne epoki, gdy stać go z zapasem, i punkty ścieżek. */
export const BOT_PATH_ORDER: PathId[] = ['ziemia', 'wojna', 'wiedza', 'wojna', 'handel', 'wiara', 'ziemia', 'wojna', 'wiedza', 'wiara'];
export const resSum = (c: Partial<Record<string, number>>) => RES_LIST.reduce((s, r) => s + (c[r] ?? 0), 0);
