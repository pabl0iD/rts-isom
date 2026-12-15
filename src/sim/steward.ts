// Gospodarka: przydział chłopów do zadań. Gracz przesuwa ich między surowcami ręcznie (+/−)
// albo ustawia liczby, a zarządca sam kieruje bezczynnych i nadwyżki tam, gdzie brakuje rąk.
import type { Building, Game, Unit } from './game';
import { OBJECT_RES, RES_LIST, RES_NAMES, Res, UNITS } from './rules';
import { O } from './terrain';

/**
 * Ustawienia zarządcy: włączony, ilu chłopów ma pracować przy każdym surowcu
 * i dokąd idą chłopi ponad przydział (null: zostają bezczynni).
 */
export interface Steward { on: boolean; want: Record<Res, number>; rest?: Res | null; }
export const newSteward = (): Steward => ({ on: false, want: { food: 0, wood: 0, gold: 0, stone: 0, iron: 0 }, rest: 'food' });

/** Cel zarządcy dla każdego surowca: przydział plus chłopi ponad przydział przy wybranym surowcu. */
export function targets(st: Steward, c: Record<Job, number>): Record<Res, number> {
  const pool = RES_LIST.reduce((s, r) => s + c[r], 0) + c.idle;
  const sum = RES_LIST.reduce((s, r) => s + st.want[r], 0);
  const t = { ...st.want };
  if (st.rest) t[st.rest] += Math.max(0, pool - sum);
  return t;
}

/** Zajęcie chłopa: surowiec, budowa, bezczynność albo coś innego (marsz, walka). */
export type Job = Res | 'build' | 'idle' | 'other';
export function jobOf(u: Unit): Job {
  const o = u.order;
  if (o.k === 'gather') return o.res;
  if (o.k === 'build') return 'build';
  if (o.k === 'idle') return 'idle';
  return 'other';
}

/** Chłopi drużyny według zajęć (do panelu i zarządcy). */
export function jobCounts(g: Game, team: number): Record<Job, number> {
  const c: Record<Job, number> = { food: 0, wood: 0, gold: 0, stone: 0, iron: 0, build: 0, idle: 0, other: 0 };
  for (const u of g.units) if (u.team === team && u.hp > 0 && UNITS[u.type].gatherer) c[jobOf(u)]++;
  return c;
}

function peasants(g: Game, team: number): Unit[] {
  return g.units.filter(u => u.team === team && u.hp > 0 && UNITS[u.type].gatherer);
}

/** Najbliższe złoże surowca (albo wolne pole uprawne dla żywności) dla chłopa. */
/** Ilu chłopów obrabia jedno pole uprawne. */
export const FARM_WORKERS = 2;

function workFor(g: Game, team: number, u: Unit, res: Res, busyFarms: Map<number, number>): { x: number; y: number; farm?: Building; animal?: Unit } | null {
  if (res === 'food') {
    const farms = g.buildings.filter(b => b.team === team && b.kind === 'farm' && b.done && (busyFarms.get(b.id) ?? 0) < FARM_WORKERS)
      .sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y));
    if (farms[0]) return { x: farms[0].x + 1, y: farms[0].y + 1, farm: farms[0] };
    // dorosłe zwierzęta z własnej zagrody
    const an = g.units.filter(a => a.team === team && a.hp > 0 && UNITS[a.type].animal && a.age >= UNITS[a.type].animal!.grow && a.stock > 0)
      .sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y))[0];
    if (an && Math.hypot(an.x - u.x, an.y - u.y) < 40) return { x: Math.floor(an.x), y: Math.floor(an.y), animal: an };
  }
  // szukamy wokół chłopa i wokół najbliższego magazynu (przy magazynie krótsze noszenie)
  const drop = g.buildings.filter(b => b.team === team && b.done && (b.kind === 'townhall' || b.kind === 'storehouse'))
    .sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y))[0];
  const from: [number, number][] = drop ? [[drop.x + 1, drop.y + 1], [Math.floor(u.x), Math.floor(u.y)]] : [[Math.floor(u.x), Math.floor(u.y)]];
  for (const [cx, cy] of from) {
    const p = nearestRes(g, team, res, cx, cy, 40, u);
    if (p) return { x: p[0], y: p[1] };
  }
  return null;
}

function nearestRes(g: Game, team: number, res: Res, x0: number, y0: number, R: number, u: Unit): [number, number] | null {
  const w = g.world, v = g.visions[team];
  let miss = 0;
  for (let r = 1; r <= R; r++) {
    let best: [number, number] | null = null, bd = Infinity;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = x0 + dx, y = y0 + dy;
      if (!w.inBounds(x, y)) continue;
      const ob = w.obj(x, y), o = OBJECT_RES[ob];
      if (!o || o.res !== res || ob === O.FISH || g.resourceLeft(x, y) <= 0 || (v && !v.isExplored(x, y))) continue;
      const d = dx * dx + dy * dy;
      // 0.64: nie do złoża, do którego chłopi nie doszli (za cudzym murem, na innym lądzie)
      if (d < bd && !g.oreBlocked(team, x, y)) { bd = d; best = [x, y]; }
    }
    if (best) {
      if (g.oreReach(team, u.x, u.y, best[0], best[1])) return best;
      if (++miss > 6) return null;
      r--;
    }
  }
  return null;
}

/** Ilu chłopów pracuje na każdym polu. */
function farmsInUse(g: Game, team: number): Map<number, number> {
  const s = new Map<number, number>();
  for (const u of peasants(g, team)) if (u.order.k === 'gather' && u.order.farm !== undefined) s.set(u.order.farm, (s.get(u.order.farm) ?? 0) + 1);
  return s;
}

/** Wysyła chłopa do pracy przy surowcu. Zwraca false, gdy nie ma gdzie pracować. */
function send(g: Game, team: number, u: Unit, res: Res, busy: Map<number, number>): boolean {
  const w = workFor(g, team, u, res, busy);
  if (!w) { noWork(g, team, res); return false; }
  if (w.farm) { busy.set(w.farm.id, (busy.get(w.farm.id) ?? 0) + 1); g.setOrderOf(u, { k: 'gather', x: w.x, y: w.y, res: 'food', farm: w.farm.id, phase: 'go' }); }
  else if (w.animal) g.setOrderOf(u, { k: 'gather', x: w.x, y: w.y, res: 'food', animal: w.animal.id, phase: 'go' });
  else g.setOrderOf(u, { k: 'gather', x: w.x, y: w.y, res, phase: 'go' });
  return true;
}

/** Surowce, przy których zabrakło miejsca do pracy (drużyna → surowiec → czas gry). Interfejs pokazuje ostrzeżenie. */
const blocked = new WeakMap<Game, Map<number, Partial<Record<Res, number>>>>();
function noWork(g: Game, team: number, res: Res) {
  let m = blocked.get(g);
  if (!m) blocked.set(g, m = new Map());
  const t = m.get(team) ?? {};
  t[res] = g.time; m.set(team, t);
}
/** Przy czym ostatnio (w ciągu 10 s) zabrakło pracy. */
export function blockedRes(g: Game, team: number): Res[] {
  const t = blocked.get(g)?.get(team) ?? {};
  return RES_LIST.filter(r => (t[r] ?? -99) > g.time - 10);
}
export const NO_WORK: Record<Res, string> = {
  food: `brak wolnych pól (na farmie ${FARM_WORKERS} chłopów), krzewów i zwierząt w zasięgu: zbuduj farmę`,
  wood: 'brak odkrytych drzew w zasięgu',
  gold: 'brak odkrytych złóż złota w zasięgu',
  stone: 'brak odkrytych złóż kamienia w zasięgu',
  iron: 'brak odkrytych złóż żelaza w zasięgu',
};

/** Kogo oderwać od pracy: bezczynni, potem nadwyżka u zarządcy, potem najliczniejsze zajęcie (nie budowniczowie). */
function pickFree(g: Game, team: number, not: Res, st: Steward | undefined): Unit | null {
  const ps = peasants(g, team);
  const idle = ps.find(u => u.order.k === 'idle');
  if (idle) return idle;
  const c = jobCounts(g, team), tg = st?.on ? targets(st, c) : null;
  const surplus = (r: Res) => tg ? c[r] - tg[r] : c[r];
  const from = RES_LIST.filter(r => r !== not && c[r] > 0).sort((a, b) => surplus(b) - surplus(a))[0];
  if (!from || (st?.on && surplus(from) <= 0)) return null;
  // najmniej obładowany: nie traci niesionego urobku
  return ps.filter(u => u.order.k === 'gather' && u.order.res === from).sort((a, b) => a.carryN - b.carryN)[0] ?? null;
}

/** Rozkaz „przydziel”: n > 0 dodaje chłopów do surowca, n < 0 odwołuje ich (stają bezczynni). */
export function assign(g: Game, team: number, res: Res, n: number) {
  const P = g.players[team];
  if (n < 0) {
    const ps = peasants(g, team).filter(u => u.order.k === 'gather' && u.order.res === res).sort((a, b) => a.carryN - b.carryN);
    for (const u of ps.slice(0, -n)) g.setOrderOf(u, { k: 'idle' });
    return;
  }
  const busy = farmsInUse(g, team);
  let moved = 0;
  for (let i = 0; i < n; i++) {
    const u = pickFree(g, team, res, P.steward);
    if (!u) break;
    // sprawdzamy pracę przed odebraniem chłopa innemu zajęciu
    if (u.order.k !== 'idle' && !workFor(g, team, u, res, busy)) { noWork(g, team, res); break; }
    if (!send(g, team, u, res, busy)) break;
    moved++;
  }
  if (moved < n) g.msg(team, `${moved ? `Do pracy poszło ${moved} z ${n} chłopów. ` : ''}${RES_NAMES[res]}: ${blockedRes(g, team).includes(res) ? NO_WORK[res] : 'nie ma wolnych chłopów'}`, 'warn');
}

/** Zarządca: co 2 s kieruje bezczynnych do braków i przesuwa po jednym z nadwyżki. */
export function updateStewards(g: Game) {
  if (g.steps % 60 !== 17) return;
  g.players.forEach((P, team) => {
    const st = P.steward;
    if (!st?.on || g.defeated[team]) return;
    const c = jobCounts(g, team), tg = targets(st, c);
    const deficit = (r: Res) => tg[r] - c[r];
    const need = RES_LIST.filter(r => deficit(r) > 0).sort((a, b) => deficit(b) - deficit(a));
    const over = RES_LIST.filter(x => c[x] > tg[x]).sort((a, b) => (c[b] - tg[b]) - (c[a] - tg[a]))[0];
    const busy = farmsInUse(g, team);
    if (!need.length) {
      // nikt nie brakuje: nadwyżka ponad przydział schodzi z pracy (gdy nie ma dokąd jej posłać)
      if (over) { const u = peasants(g, team).filter(v => v.order.k === 'gather' && v.order.res === over).sort((a, b) => a.carryN - b.carryN)[0]; if (u) g.setOrderOf(u, { k: 'idle' }); }
      return;
    }
    const idle = peasants(g, team).filter(u => u.order.k === 'idle');
    let left = 0;
    for (const u of idle) {
      let sent = false;
      while (!sent) {
        const r = need.find(x => deficit(x) > 0);
        if (!r) break;
        if (send(g, team, u, r, busy)) { c[r]++; sent = true; }
        else need.splice(need.indexOf(r), 1);
      }
      if (!sent) left++;
    }
    // przy niczym z przydziału nie ma już pracy: zamiast stać, idą tam, gdzie praca jest (najpierw do wybranego surowca)
    if (left) {
      const order = [...(st.rest ? [st.rest] : []), 'wood', 'food', 'stone', 'gold', 'iron'] as Res[];
      for (const u of peasants(g, team).filter(v => v.order.k === 'idle')) {
        for (const r of order) if (send(g, team, u, r, busy)) { c[r]++; break; }
      }
    }
    // bez bezczynnych: jeden chłop z nadwyżki tam, gdzie brakuje najbardziej
    if (idle.length) return;
    const r = need.find(x => deficit(x) > 0);
    if (!r || !over) return;
    const u = peasants(g, team).filter(v => v.order.k === 'gather' && v.order.res === over).sort((a, b) => a.carryN - b.carryN)[0];
    // przesuwamy tylko, jeśli tam faktycznie jest praca (inaczej chłop zostałby bez zajęcia)
    if (u && workFor(g, team, u, r, busy)) send(g, team, u, r, busy);
  });
}

const gotCache = new WeakMap<object, { t: number; got: Record<Res, number> }>();

/** Widok gospodarki dla interfejsu: chłopi według zajęć i ustawienia zarządcy. */
export interface EconView { jobs: Record<Job, number>; st: Steward; /** Zebrane od początku (tempo liczy interfejs). */ got: Record<Res, number>; t: number; /** Dowództwo: odwrót rannych włączony. */ ret: boolean; /** Surowce bez miejsca do pracy. */ no: Res[]; }
export function econView(g: Game, team: number): EconView {
  const P = g.players[team], t = Math.floor(g.time / 5) * 5;
  // zebrane surowce odświeżamy co 5 s, żeby migawka sieciowa nie zmieniała się przy każdym oddaniu urobku
  const cache = gotCache.get(P);
  const got = cache && cache.t === t ? cache.got : { ...(P.got ?? { food: 0, wood: 0, gold: 0, stone: 0, iron: 0 }) };
  if (!cache || cache.t !== t) gotCache.set(P, { t, got });
  return { jobs: jobCounts(g, team), st: P.steward ?? newSteward(), got, t, ret: !!P.retreat, no: blockedRes(g, team) };
}
