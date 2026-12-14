import { LegendsView, legendsView } from './legends';
import type { WarView } from './war';
import type { NawiaView } from './undead';
import { MissionsView, missionsView } from './missions';
// Rozwój królestwa: pięć epok, pięć ścieżek z punktami za epoki i za czyny, zwycięstwo przez zjednoczenie ludów.
import type { Game, Player } from './game';
import { BUILDINGS, BuildingKind, Mods, RES_LIST, TECHS, TechId } from './rules';
import { DynView, dynView } from './dynasty';
import { PlacesView, placesView } from './places';

// ---------- epoki ----------

export const EPOCHS = [
  { name: 'Osada', info: 'domy, farmy, magazyn, zagroda, koszary, mury' },
  { name: 'Gród', info: 'stajnia, kuźnia, targ, świątynia, brama i bohaterowie' },
  { name: 'Księstwo', info: 'jednostka wyjątkowa frakcji, drugi zamek, gwardia, medycyna, murarstwo' },
  { name: 'Królestwo', info: 'stal damasceńska, zbroje płytowe, ciężka jazda' },
  { name: 'Korona', info: 'szczyt potęgi: +10% ataku i zbierania, ścieżki do 5. poziomu' },
];
export const ERA_TECHS: TechId[] = ['epoka1', 'epoka2', 'epoka3', 'epoka4'];
/** Punkty ścieżek za wejście w każdą nową epokę. */
export const ERA_POINTS = 2;

/** Wymagania przejścia do epoki (oprócz kosztu badania). */
const NEEDS: { pop: number; any?: BuildingKind[]; n?: number; techs?: number }[] = [
  { pop: 0 },
  { pop: 12, any: ['barracks', 'storehouse', 'pen', 'farm'], n: 2 },
  { pop: 30, any: ['stable', 'forge', 'market', 'swiatynia'], n: 2 },
  { pop: 45, techs: 8 },
  { pop: 70, techs: 14 },
];

export function epochOf(P: Pick<Player, 'techs'>): number {
  let e = 0;
  for (const t of P.techs) { const era = TECHS[t].era ?? 0; if (era > e) e = era; }
  return e;
}

export interface Need { text: string; ok: boolean; }

/** Co trzeba mieć, żeby badać przejście do epoki `era`. */
export function eraNeeds(g: Game, team: number, era: number): Need[] {
  const n = NEEDS[era];
  if (!n) return [];
  const P = g.players[team], out: Need[] = [];
  out.push({ text: `Ludność ${n.pop} (masz ${P.pop})`, ok: P.pop >= n.pop });
  if (n.any) {
    const have = n.any.filter(k => g.buildings.some(b => b.team === team && b.kind === k && b.done)).length;
    out.push({ text: `${n.n} z budynków: ${n.any.map(k => BUILDINGS[k].name).join(', ')} (masz ${have})`, ok: have >= n.n! });
  }
  if (n.techs) {
    const have = P.techs.filter(t => !TECHS[t].era).length;
    out.push({ text: `${n.techs} ukończonych badań (masz ${have})`, ok: have >= n.techs });
  }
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
    dyn: dynView(g, team),
    pl: placesView(g, team),
    mi: missionsView(g, team),
    lg: legendsView(g, team),
    nw: g.nawia ? g.nawia.view(g) : null,
    wr: g.war ? g.war.view(g, team) : null,
  };
}

/** Komputer: kolejne epoki, gdy stać go z zapasem, i punkty ścieżek. */
export const BOT_PATH_ORDER: PathId[] = ['ziemia', 'wojna', 'wiedza', 'wojna', 'handel', 'wiara', 'ziemia', 'wojna', 'wiedza', 'wiara'];
export const resSum = (c: Partial<Record<string, number>>) => RES_LIST.reduce((s, r) => s + (c[r] ?? 0), 0);
