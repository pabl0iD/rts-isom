// Rdzeń symulacji: stan gry, komendy graczy i krok czasu.
// Nie zależy od przeglądarki. Gracze wpływają na grę wyłącznie przez komendy (Command),
// więc w kroku 3 ten sam kod pobiegnie na serwerze, a klienci będą tylko wysyłać komendy.
import { MapParams } from './mapgen';
import { findPath, freeTilesAround } from './pathfinding';
import { mulberry32 } from './rng';
import {
  BUILDINGS, BuildingKind, CARRY, Cost, GATHER_TIME, OBJECT_RES, POP_LIMIT, QUEUE_LIMIT,
  RES_GENITIVE, RES_LIST, Res, START_RES, UNITS, UnitType, costText, damage,
} from './rules';
import { O, T, objectBlocks } from './terrain';
import { World } from './world';

export const HUMAN = 0;
export const ENEMY = 1;

export type Order =
  | { k: 'idle' }
  | { k: 'move'; x: number; y: number }
  | { k: 'amove'; x: number; y: number }
  | { k: 'attack'; unit?: number; bld?: number; auto: boolean; resume?: Order }
  | { k: 'gather'; x: number; y: number; res: Res; farm?: number; phase: 'go' | 'work' | 'return' }
  | { k: 'build'; bld: number };

export interface Unit {
  id: number;
  type: UnitType;
  team: number;
  /** Pozycja w kafelkach; środek kafelka (x, y) to (x + 0.5, y + 0.5). */
  x: number;
  y: number;
  /** Płynnie zmieniana wysokość terenu pod jednostką. */
  z: number;
  path: number[];
  pathIndex: number;
  /** Kierunek 0..7 na ekranie: 0 = w prawo, 2 = w dół, 4 = w lewo, 6 = w górę. */
  dir: number;
  walk: number;
  moving: boolean;
  /** Pracuje albo walczy w miejscu: renderer pokazuje animację ruchu rąk. */
  working: boolean;
  hp: number;
  cd: number;
  order: Order;
  carry: Res | null;
  carryN: number;
  timer: number;
  think: number;
  goal: number;
  stuck: number;
  lastX: number;
  lastY: number;
}

export interface Building {
  id: number;
  kind: BuildingKind;
  team: number;
  x: number;
  y: number;
  size: number;
  hp: number;
  progress: number;
  done: boolean;
  queue: UnitType[];
  qt: number;
  rally: [number, number] | null;
  stalled: boolean;
}

export interface Player { res: Record<Res, number>; pop: number; popCap: number; }

export interface Projectile {
  sx: number; sy: number; sz: number;
  unit?: number; bld?: number; from: number;
  tx: number; ty: number; tz: number;
  dmg: number; t: number; dur: number; team: number;
}

export interface Corpse { x: number; y: number; z: number; type: UnitType; team: number; dir: number; t: number; }
/** Komunikat dla drużyny (team = −1: dla wszystkich). */
export interface GameMessage { text: string; t: number; kind: 'info' | 'warn' | 'alert'; team: number; }

/**
 * Tryby gry:
 * obrona – jeden gracz przeciw obozowi komputera, który wysyła fale;
 * podboj – 2–4 graczy, pełna ekonomia, wygrywa ostatni z budynkami lub wojskiem;
 * bitwa  – 2–4 graczy, same armie bez ekonomii, wygrywa ostatni z wojskiem.
 */
export type Mode = 'obrona' | 'podboj' | 'bitwa';
export const MODE_NAMES: Record<Mode, string> = { obrona: 'Obrona przed falami', podboj: 'Podbój', bitwa: 'Bitwa' };
export interface GameOptions { mode: Mode; players: number; names?: string[]; }
export const MAX_PLAYERS = 4;

export type Command =
  | { t: 'move'; ids: number[]; x: number; y: number }
  | { t: 'amove'; ids: number[]; x: number; y: number }
  | { t: 'attack'; ids: number[]; unit?: number; bld?: number }
  | { t: 'gather'; ids: number[]; x: number; y: number }
  | { t: 'build'; ids: number[]; kind: BuildingKind; x: number; y: number }
  | { t: 'help'; ids: number[]; bld: number }
  | { t: 'train'; bld: number; unit: UnitType }
  | { t: 'cancel'; bld: number }
  | { t: 'rally'; bld: number; x: number; y: number }
  | { t: 'stop'; ids: number[] };

const IDLE: Order = { k: 'idle' };

/** Kierunek na ekranie izometrycznym dla ruchu (vx, vy) w kafelkach. */
export function screenDir(vx: number, vy: number): number {
  const sx = vx - vy, sy = (vx + vy) * 0.5;
  return (Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) + 8) % 8;
}

function distRect(x: number, y: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = Math.max(x0 - x, 0, x - x1), dy = Math.max(y0 - y, 0, y - y1);
  return Math.hypot(dx, dy);
}

const LAND_BAD = new Set<number>([T.DEEP, T.SHALLOW, T.ROCK, T.SNOW]);

/** Czy budynek zmieści się w tym miejscu. Wspólne dla serwera i klienta (podgląd stawiania). */
export function canPlaceAt(w: World, buildings: Building[], units: Unit[], kind: BuildingKind, x: number, y: number): boolean {
  const n = BUILDINGS[kind].size;
  if (!w.inBounds(x, y) || !w.inBounds(x + n - 1, y + n - 1)) return false;
  // budować można na płaskim albo lekko nachylonym terenie
  if (w.footprint(x, y, n).uneven > 0.7) return false;
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
    const tx = x + dx, ty = y + dy;
    if (LAND_BAD.has(w.terrain(tx, ty)) || w.obj(tx, ty) !== O.NONE || w.walkCost(tx, ty) === 0) return false;
    for (const b of buildings) if (tx >= b.x && ty >= b.y && tx < b.x + b.size && ty < b.y + b.size) return false;
  }
  for (const u of units) {
    const ux = Math.floor(u.x), uy = Math.floor(u.y);
    if (ux >= x && uy >= y && ux < x + n && uy < y + n) return false;
  }
  return true;
}

export class Game {
  readonly world: World;
  units: Unit[] = [];
  buildings: Building[] = [];
  projectiles: Projectile[] = [];
  corpses: Corpse[] = [];
  players: Player[];
  messages: GameMessage[] = [];
  time = 0;
  readonly mode: Mode;
  readonly names: string[];
  /** Drużyny, które wzięły udział w grze, i te już pokonane. */
  active: boolean[] = [];
  defeated: boolean[] = [];
  winner: number | null = null;
  spawns: [number, number][] = [];
  enemySpawn: [number, number] | null = null;
  private nextId = 1;
  private resLeft = new Map<number, number>();
  private unitById = new Map<number, Unit>();
  private bldById = new Map<number, Building>();
  private ai = { next: 210, wave: 0 };
  private rnd: () => number;

  constructor(params: MapParams, opts: GameOptions = { mode: 'obrona', players: 1 }) {
    this.world = new World(params);
    this.mode = opts.mode;
    this.rnd = mulberry32(this.world.gen.seedNum ^ 0x9e3779b9);
    const n = opts.mode === 'obrona' ? 2 : Math.max(2, Math.min(MAX_PLAYERS, opts.players));
    this.names = Array.from({ length: n }, (_, i) => opts.names?.[i] || (opts.mode === 'obrona' && i === 1 ? 'Wróg' : `Gracz ${i + 1}`));
    this.players = Array.from({ length: n }, () => ({ res: { ...START_RES }, pop: 0, popCap: 0 }));
    this.defeated = Array(n).fill(false);
    if (opts.mode === 'obrona') this.setupDefence(); else this.setupMatch(n);
    this.active = this.players.map((_, t) => this.units.some(u => u.team === t) || this.buildings.some(b => b.team === t));
    this.recountPop();
  }

  /** Baza pierwszego gracza (dla zgodności z trybem jednoosobowym). */
  get spawn(): [number, number] { return this.spawns[0]; }

  /** Wynik z punktu widzenia drużyny. */
  outcomeFor(team: number): 'win' | 'lose' | null {
    if (this.winner === team) return 'win';
    if (this.defeated[team] || (this.winner !== null && this.winner !== team)) return 'lose';
    return null;
  }

  get over(): boolean { return this.winner !== null || this.active.filter((a, t) => a && !this.defeated[t]).length === 0; }

  /** Zmiany obiektów mapy od początku gry (klucz kafelka → obiekt), do wysłania nowym klientom. */
  objectChanges(): [number, number, number][] {
    const out: [number, number, number][] = [];
    for (const [k, o] of this.world.changed) out.push([k % this.world.size, Math.floor(k / this.world.size), o]);
    return out;
  }

  unit(id: number) { return this.unitById.get(id); }
  building(id: number) { return this.bldById.get(id); }

  /** Pozostały surowiec w obiekcie na kafelku. */
  resourceLeft(x: number, y: number): number {
    const def = OBJECT_RES[this.world.obj(x, y)];
    if (!def) return 0;
    return this.resLeft.get(y * this.world.size + x) ?? def.amount;
  }

  // ---------- przygotowanie mapy ----------

  private findSpawn(cx: number, cy: number, maxR: number, half = 4): [number, number] | null {
    const w = this.world, gen = w.gen;
    const good = (x: number, y: number, strict: boolean) => {
      if (x < 10 || y < 10 || x >= w.size - 10 || y >= w.size - 10) return false;
      const h0 = gen.base(x, y).height;
      for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) {
        const b = gen.base(x + dx, y + dy);
        if (b.height !== h0 || LAND_BAD.has(b.terrain) || b.terrain === T.SAND) return false;
        if (strict && b.terrain === T.FOREST) return false;
      }
      return true;
    };
    for (const strict of [true, false]) {
      for (let r = 0; r <= maxR; r += 3) {
        const steps = Math.max(1, Math.floor(r / 3) * 8);
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
          if (good(x, y, strict)) return [x, y];
        }
      }
    }
    return null;
  }

  private placeCluster(cx: number, cy: number, obj: number, n: number) {
    const w = this.world;
    let placed = 0;
    for (let r = 0; r <= 5 && placed < n; r++) {
      for (let dy = -r; dy <= r && placed < n; dy++) for (let dx = -r; dx <= r && placed < n; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx, y = cy + dy;
        if (!w.inBounds(x, y) || LAND_BAD.has(w.terrain(x, y)) || w.obj(x, y) || w.walkCost(x, y) === 0) continue;
        w.setObj(x, y, obj); placed++;
      }
    }
  }

  private prepareBase(x: number, y: number) {
    const w = this.world;
    for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) if (dx * dx + dy * dy <= 50) w.setObj(x + dx, y + dy, O.NONE);
    const a = this.rnd() * Math.PI * 2;
    const at = (ang: number, d: number): [number, number] => [Math.round(x + Math.cos(ang) * d), Math.round(y + Math.sin(ang) * d)];
    this.placeCluster(...at(a, 10), O.GOLD, 5);
    this.placeCluster(...at(a + 2.1, 10), O.STONE, 5);
    this.placeCluster(...at(a + 4.2, 7), O.BUSH, 6);
  }

  private reachable(x0: number, y0: number, x1: number, y1: number): boolean {
    const p = findPath(this.world, x0, y0, x1, y1, 80000);
    if (!p.length) return false;
    const ex = p[p.length - 2], ey = p[p.length - 1];
    return Math.hypot(ex - x1, ey - y1) <= 4;
  }

  private setupDefence() {
    const w = this.world;
    const c = Math.floor(w.size / 2);
    const s = this.findSpawn(c, c, w.size / 2 - 12) ?? [c, c];
    this.spawns = [s];
    const [sx, sy] = s;
    this.prepareBase(sx, sy);
    this.addBuilding('townhall', HUMAN, sx - 1, sy - 1, true);
    this.spawnGroup(HUMAN, sx + 3, sy + 3, [['peasant', 5], ['swordsman', 2], ['archer', 1]]);

    // obóz wroga: w zasięgu marszu, ale nie za blisko
    const D0 = Math.max(26, Math.min(64, Math.round(w.size * 0.12)));
    const a0 = this.rnd() * Math.PI * 2;
    outer: for (const [D, half] of [[D0, 4], [D0 * 0.8, 3], [D0 * 1.3, 3], [D0 * 1.7, 3], [D0 * 0.65, 3]]) {
      for (let i = 0; i < 12; i++) {
        const a = a0 + (i / 12) * Math.PI * 2;
        const cx = Math.round(sx + Math.cos(a) * D), cy = Math.round(sy + Math.sin(a) * D);
        const e = this.findSpawn(cx, cy, 15, half);
        if (!e || Math.hypot(e[0] - sx, e[1] - sy) < 20) continue;
        if (!this.reachable(sx + 3, sy + 3, e[0], e[1])) continue;
        this.enemySpawn = e;
        break outer;
      }
    }
    if (this.enemySpawn) {
      const [ex, ey] = this.enemySpawn;
      this.prepareBase(ex, ey);
      this.addBuilding('townhall', ENEMY, ex - 1, ey - 1, true);
      for (const [bx, by] of [[ex + 3, ey - 1], [ex - 5, ey - 1], [ex - 1, ey + 3], [ex - 1, ey - 5]]) {
        if (this.canPlace('barracks', bx, by)) { this.addBuilding('barracks', ENEMY, bx, by, true); break; }
      }
      this.spawnGroup(ENEMY, ex + 2, ey + 3, [['swordsman', 3], ['archer', 2]]);
      this.spawns.push(this.enemySpawn);
    }
  }

  /** Mecz wieloosobowy: bazy rozstawione wokół środka mapy, wzajemnie osiągalne. */
  private setupMatch(n: number) {
    const w = this.world;
    const c = w.size / 2;
    const R = Math.max(22, Math.min(w.size / 2 - 18, w.size * 0.3));
    let best: [number, number][] = [];
    for (let attempt = 0; attempt < 8 && best.length < n; attempt++) {
      const rot = this.rnd() * Math.PI * 2;
      const r = R * (attempt < 4 ? 1 : 0.75);
      const found: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * Math.PI * 2;
        const p = this.findSpawn(Math.round(c + Math.cos(a) * r), Math.round(c + Math.sin(a) * r), Math.round(R * 0.45), 3);
        if (!p || found.some(f => Math.hypot(f[0] - p[0], f[1] - p[1]) < 18)) break;
        if (found.length && !this.reachable(found[0][0], found[0][1], p[0], p[1])) break;
        found.push(p);
      }
      if (found.length > best.length) best = found;
    }
    // awaryjnie: ustaw brakujące bazy w linii przez środek mapy
    for (let i = best.length; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      best.push([Math.round(c + Math.cos(a) * R * 0.5), Math.round(c + Math.sin(a) * R * 0.5)]);
    }
    this.spawns = best;
    best.forEach(([x, y], team) => {
      if (this.mode === 'bitwa') {
        for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) this.world.setObj(x + dx, y + dy, O.NONE);
        this.spawnGroup(team, x, y, [['swordsman', 10], ['archer', 6]]);
      } else {
        this.prepareBase(x, y);
        this.addBuilding('townhall', team, x - 1, y - 1, true);
        this.spawnGroup(team, x + 3, y + 3, [['peasant', 5], ['swordsman', 2], ['archer', 1]]);
      }
    });
  }

  private createUnit(type: UnitType, team: number, tx: number, ty: number): Unit {
    const u: Unit = {
      id: this.nextId++, type, team, x: tx + 0.5, y: ty + 0.5, z: this.world.surface(tx + 0.5, ty + 0.5),
      path: [], pathIndex: 0, dir: 2, walk: 0, moving: false, working: false,
      hp: UNITS[type].hp, cd: 0, order: IDLE, carry: null, carryN: 0, timer: 0, think: Math.random() * 0.4, goal: -1,
      stuck: 0, lastX: tx + 0.5, lastY: ty + 0.5,
    };
    this.units.push(u);
    this.unitById.set(u.id, u);
    return u;
  }

  private spawnGroup(team: number, ax: number, ay: number, list: [UnitType, number][]): Unit[] {
    const total = list.reduce((s, [, n]) => s + n, 0);
    const spots = freeTilesAround(this.world, ax, ay, total, 10);
    const out: Unit[] = [];
    let i = 0;
    for (const [type, n] of list) for (let k = 0; k < n && i < spots.length; k++, i++) {
      const u = this.createUnit(type, team, spots[i][0], spots[i][1]);
      u.dir = team ? 6 : 2;
      out.push(u);
    }
    return out;
  }

  private addBuilding(kind: BuildingKind, team: number, x: number, y: number, done: boolean): Building {
    const def = BUILDINGS[kind];
    const b: Building = {
      id: this.nextId++, kind, team, x, y, size: def.size, hp: done ? def.hp : Math.ceil(def.hp * 0.1),
      progress: done ? 1 : 0, done, queue: [], qt: 0, rally: null, stalled: false,
    };
    if (!def.walkable) for (let dy = 0; dy < def.size; dy++) for (let dx = 0; dx < def.size; dx++) this.world.setBlock(x + dx, y + dy, true);
    this.buildings.push(b);
    this.bldById.set(b.id, b);
    return b;
  }

  canPlace(kind: BuildingKind, x: number, y: number): boolean {
    return canPlaceAt(this.world, this.buildings, this.units, kind, x, y);
  }

  // ---------- komunikaty i ekonomia ----------

  private msg(team: number, text: string, kind: GameMessage['kind'] = 'info') {
    if (this.messages.some(m => m.team === team && m.text === text && this.time - m.t < 2)) return;
    this.messages.push({ text, t: this.time, kind, team });
    if (this.messages.length > 200) this.messages.splice(0, this.messages.length - 100);
  }

  private afford(team: number, c: Cost): boolean {
    const p = this.players[team];
    for (const r of RES_LIST) if ((c[r] || 0) > p.res[r]) {
      this.msg(team, `Za mało ${RES_GENITIVE[r]}: potrzeba ${costText(c)}`, 'warn');
      return false;
    }
    return true;
  }

  private pay(team: number, c: Cost, sign = 1) {
    const p = this.players[team];
    for (const r of RES_LIST) p.res[r] -= sign * (c[r] || 0);
  }

  private recountPop() {
    for (let t = 0; t < this.players.length; t++) {
      const p = this.players[t];
      p.pop = this.units.reduce((s, u) => s + (u.team === t ? 1 : 0), 0);
      p.popCap = Math.min(POP_LIMIT, this.buildings.reduce((s, b) => s + (b.team === t && b.done ? BUILDINGS[b.kind].pop : 0), 0));
    }
  }

  // ---------- komendy ----------

  command(team: number, c: Command) {
    if (this.over || this.defeated[team] || team < 0 || team >= this.players.length) return;
    const own = (ids: number[]) => ids.map(id => this.unitById.get(id)).filter((u): u is Unit => !!u && u.team === team);
    switch (c.t) {
      case 'move': case 'amove': this.groupMove(own(c.ids), c.x, c.y, c.t); break;
      case 'stop': for (const u of own(c.ids)) this.setOrder(u, IDLE); break;
      case 'attack': {
        const tu = c.unit !== undefined ? this.unitById.get(c.unit) : undefined;
        const tb = c.bld !== undefined ? this.bldById.get(c.bld) : undefined;
        if ((tu && tu.team === team) || (tb && tb.team === team) || (!tu && !tb)) break;
        for (const u of own(c.ids)) this.setOrder(u, { k: 'attack', unit: c.unit, bld: c.bld, auto: false });
        break;
      }
      case 'gather': {
        const us = own(c.ids);
        const gatherers = us.filter(u => UNITS[u.type].gatherer);
        const others = us.filter(u => !UNITS[u.type].gatherer);
        const farm = this.buildings.find(b => b.kind === 'farm' && b.team === team && b.done && c.x >= b.x && c.y >= b.y && c.x < b.x + 3 && c.y < b.y + 3);
        const def = OBJECT_RES[this.world.obj(c.x, c.y)];
        for (const u of gatherers) {
          if (farm) this.setOrder(u, { k: 'gather', x: farm.x + 1, y: farm.y + 1, res: 'food', farm: farm.id, phase: 'go' });
          else if (def) this.setOrder(u, { k: 'gather', x: c.x, y: c.y, res: def.res, phase: 'go' });
        }
        if (others.length) this.groupMove(others, c.x, c.y, 'move');
        break;
      }
      case 'build': {
        const workers = own(c.ids).filter(u => UNITS[u.type].gatherer);
        if (!workers.length) break;
        const def = BUILDINGS[c.kind];
        if (!this.canPlace(c.kind, c.x, c.y)) { this.msg(team, 'Nie można tu budować', 'warn'); break; }
        if (!this.afford(team, def.cost)) break;
        this.pay(team, def.cost);
        const b = this.addBuilding(c.kind, team, c.x, c.y, false);
        for (const u of workers) this.setOrder(u, { k: 'build', bld: b.id });
        break;
      }
      case 'help': {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team) break;
        for (const u of own(c.ids)) if (UNITS[u.type].gatherer) this.setOrder(u, { k: 'build', bld: b.id });
        break;
      }
      case 'train': {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team || !b.done || !BUILDINGS[b.kind].trains?.includes(c.unit)) break;
        if (b.queue.length >= QUEUE_LIMIT) { this.msg(team, 'Kolejka jest pełna', 'warn'); break; }
        if (!this.afford(team, UNITS[c.unit].cost)) break;
        this.pay(team, UNITS[c.unit].cost);
        b.queue.push(c.unit);
        break;
      }
      case 'cancel': {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team || !b.queue.length) break;
        const ut = b.queue.pop()!;
        this.pay(team, UNITS[ut].cost, -1);
        if (!b.queue.length) b.qt = 0;
        break;
      }
      case 'rally': {
        const b = this.bldById.get(c.bld);
        if (b && b.team === team) b.rally = [c.x, c.y];
        break;
      }
    }
  }

  private setOrder(u: Unit, o: Order) {
    u.order = o;
    u.path = []; u.pathIndex = 0; u.goal = -1; u.timer = 0; u.think = 0; u.working = false;
    if (o.k === 'move' || o.k === 'amove') this.pathTo(u, o.x, o.y);
  }

  private groupMove(us: Unit[], tx: number, ty: number, k: 'move' | 'amove') {
    if (!us.length) return;
    const targets = freeTilesAround(this.world, tx, ty, us.length);
    const free = us.slice();
    for (const [gx, gy] of targets) {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < free.length; i++) {
        const d = (free[i].x - gx) ** 2 + (free[i].y - gy) ** 2;
        if (d < bd) { bd = d; bi = i; }
      }
      this.setOrder(free.splice(bi, 1)[0], { k, x: gx, y: gy });
      if (!free.length) break;
    }
    for (const u of free) this.setOrder(u, { k, x: tx, y: ty });
  }

  // ---------- ruch ----------

  private pathTo(u: Unit, tx: number, ty: number) {
    const key = ty * this.world.size + tx;
    if (u.goal === key && u.pathIndex < u.path.length) return;
    u.goal = key;
    u.path = findPath(this.world, Math.floor(u.x), Math.floor(u.y), tx, ty, 30000);
    u.pathIndex = 0;
  }

  /** Ścieżka do najbliższego wolnego kafelka przy prostokącie (budynek, drzewo, złoże). */
  private pathNear(u: Unit, x0: number, y0: number, x1: number, y1: number) {
    const w = this.world;
    let best: [number, number] | null = null, bd = Infinity;
    for (let y = y0 - 1; y <= y1; y++) for (let x = x0 - 1; x <= x1; x++) {
      if (x >= x0 && x < x1 && y >= y0 && y < y1) continue;
      if (w.walkCost(x, y) === 0) continue;
      const d = (x + 0.5 - u.x) ** 2 + (y + 0.5 - u.y) ** 2;
      if (d < bd) { bd = d; best = [x, y]; }
    }
    if (best) this.pathTo(u, best[0], best[1]);
    else this.pathTo(u, Math.floor((x0 + x1) / 2), Math.floor((y0 + y1) / 2));
  }

  /** Idzie po ścieżce; zwraca true, gdy dotarł do końca. */
  private follow(u: Unit, dt: number): boolean {
    if (u.pathIndex >= u.path.length) { u.moving = false; u.stuck = 0; return true; }
    u.moving = true;
    // zablokowany przez innych: po chwili przeskakuje punkt trasy albo wyznacza ją od nowa
    const moved = Math.hypot(u.x - u.lastX, u.y - u.lastY);
    u.lastX = u.x; u.lastY = u.y;
    u.stuck = moved < UNITS[u.type].speed * dt * 0.2 ? u.stuck + dt : Math.max(0, u.stuck - dt);
    if (u.stuck > 1.2) {
      u.stuck = 0;
      if (u.path.length - u.pathIndex > 2) u.pathIndex += 2;
      else { u.path = []; u.pathIndex = 0; u.goal = -1; u.moving = false; return true; }
    }
    const tx = u.path[u.pathIndex] + 0.5, ty = u.path[u.pathIndex + 1] + 0.5;
    const dx = tx - u.x, dy = ty - u.y;
    const dist = Math.hypot(dx, dy);
    const cost = this.world.walkCost(Math.floor(u.x), Math.floor(u.y)) || 1;
    const step = (UNITS[u.type].speed / Math.max(1, cost * 0.8)) * dt;
    if (dist > 1e-4) u.dir = screenDir(dx, dy);
    if (dist <= step) {
      u.x = tx; u.y = ty; u.pathIndex += 2;
      // coś stanęło na drodze (np. nowy budynek): wyznacz trasę od nowa
      if (u.pathIndex < u.path.length && this.world.walkCost(u.path[u.pathIndex], u.path[u.pathIndex + 1]) === 0) {
        u.path = []; u.pathIndex = 0; u.goal = -1;
      }
    } else {
      u.x += (dx / dist) * step; u.y += (dy / dist) * step;
    }
    u.walk += dt * UNITS[u.type].speed * 2.2;
    return u.pathIndex >= u.path.length;
  }

  /** Ostatni kawałek drogi: prosto do najbliższego punktu prostokąta (gdy ścieżka już się skończyła). */
  private approach(u: Unit, x0: number, y0: number, x1: number, y1: number, dt: number) {
    const px = Math.max(x0, Math.min(x1, u.x)), py = Math.max(y0, Math.min(y1, u.y));
    const dx = px - u.x, dy = py - u.y, d = Math.hypot(dx, dy);
    if (d < 1e-3) return;
    const step = Math.min(d, UNITS[u.type].speed * dt);
    u.dir = screenDir(dx, dy);
    u.moving = true; u.walk += dt * UNITS[u.type].speed * 2.2;
    this.nudge(u, (dx / d) * step, (dy / d) * step);
  }

  // ---------- szukanie celów ----------

  private findEnemy(u: Unit, r: number): { unit?: number; bld?: number } | null {
    let best: Unit | null = null, bd = r * r;
    for (const v of this.units) {
      if (v.team === u.team || v.hp <= 0) continue;
      const d = (v.x - u.x) ** 2 + (v.y - u.y) ** 2;
      if (d < bd) { bd = d; best = v; }
    }
    if (best) return { unit: best.id };
    let bb: Building | null = null, bbd = r;
    for (const b of this.buildings) {
      if (b.team === u.team) continue;
      const d = distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size);
      if (d < bbd) { bbd = d; bb = b; }
    }
    return bb ? { bld: bb.id } : null;
  }

  private findResource(res: Res, x: number, y: number, r: number): [number, number] | null {
    const w = this.world;
    for (let rr = 1; rr <= r; rr++) {
      let best: [number, number] | null = null, bd = Infinity;
      for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rr) continue;
        const def = OBJECT_RES[w.obj(x + dx, y + dy)];
        if (def && def.res === res) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = [x + dx, y + dy]; } }
      }
      if (best) return best;
    }
    return null;
  }

  private nearestDropoff(u: Unit): Building | null {
    let best: Building | null = null, bd = Infinity;
    for (const b of this.buildings) {
      if (b.team !== u.team || !b.done || !BUILDINGS[b.kind].dropoff) continue;
      const d = distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // ---------- krok symulacji ----------

  step(dt: number) {
    if (this.over) return;
    this.time += dt;
    for (const b of this.buildings) this.updateProduction(b, dt);
    for (const u of this.units) this.updateUnit(u, dt);
    this.separate(dt);
    this.updateProjectiles(dt);
    this.updateAI();
    this.cleanup();
  }

  private updateProduction(b: Building, dt: number) {
    if (!b.done || !b.queue.length) return;
    const p = this.players[b.team];
    if (p.pop >= p.popCap) {
      if (!b.stalled) this.msg(b.team, 'Osiągnięto limit ludności: zbuduj dom', 'warn');
      b.stalled = true;
      return;
    }
    b.stalled = false;
    b.qt += dt;
    const type = b.queue[0];
    if (b.qt < UNITS[type].time) return;
    b.queue.shift(); b.qt = 0;
    const [ax, ay] = b.rally ?? [b.x + b.size, b.y + b.size];
    const spot = freeTilesAround(this.world, Math.max(b.x - 1, Math.min(b.x + b.size, ax)), Math.max(b.y - 1, Math.min(b.y + b.size, ay)), 1, 6)[0];
    if (!spot) return;
    const u = this.createUnit(type, b.team, spot[0], spot[1]);
    p.pop++;
    if (b.rally) {
      const [rx, ry] = b.rally;
      if (UNITS[type].gatherer && (OBJECT_RES[this.world.obj(rx, ry)] || this.buildings.some(f => f.kind === 'farm' && f.team === b.team && rx >= f.x && ry >= f.y && rx < f.x + 3 && ry < f.y + 3))) {
        this.command(b.team, { t: 'gather', ids: [u.id], x: rx, y: ry });
      } else this.setOrder(u, { k: 'move', x: rx, y: ry });
    }
  }

  private updateUnit(u: Unit, dt: number) {
    const def = UNITS[u.type];
    u.cd = Math.max(0, u.cd - dt);
    u.think -= dt;
    u.working = false;
    const o = u.order;
    switch (o.k) {
      case 'idle':
        u.moving = false;
        if (!def.gatherer && u.think <= 0) {
          u.think = 0.4 + Math.random() * 0.2;
          const e = this.findEnemy(u, def.sight);
          if (e) this.setOrder(u, { k: 'attack', ...e, auto: true, resume: IDLE });
        }
        break;
      case 'move':
        if (this.follow(u, dt)) this.setOrder(u, IDLE);
        break;
      case 'amove':
        if (u.think <= 0) {
          u.think = 0.4;
          const e = this.findEnemy(u, def.sight);
          if (e) { this.setOrder(u, { k: 'attack', ...e, auto: true, resume: { ...o } }); break; }
        }
        if (this.follow(u, dt)) this.setOrder(u, IDLE);
        break;
      case 'attack': this.updateAttack(u, o, dt); break;
      case 'gather': this.updateGather(u, o, dt); break;
      case 'build': this.updateBuild(u, o, dt); break;
    }
    const h = this.world.surface(u.x, u.y);
    u.z += (h - u.z) * Math.min(1, dt * 12);
  }

  private updateAttack(u: Unit, o: Extract<Order, { k: 'attack' }>, dt: number) {
    const def = UNITS[u.type];
    const t = o.unit !== undefined ? this.unitById.get(o.unit) : undefined;
    const b = o.bld !== undefined ? this.bldById.get(o.bld) : undefined;
    if ((o.unit !== undefined && (!t || t.hp <= 0)) || (o.bld !== undefined && (!b || b.hp <= 0))) {
      const next = o.auto || o.resume?.k === 'amove' ? this.findEnemy(u, def.sight) : null;
      if (next) this.setOrder(u, { k: 'attack', ...next, auto: o.auto, resume: o.resume });
      else this.setOrder(u, o.resume ?? IDLE);
      return;
    }
    let tx: number, ty: number, dist: number, inRange: boolean;
    if (t) {
      tx = t.x; ty = t.y; dist = Math.hypot(t.x - u.x, t.y - u.y);
      inRange = dist <= def.range + 0.45;
    } else {
      const bb = b!;
      tx = bb.x + bb.size / 2; ty = bb.y + bb.size / 2;
      dist = distRect(u.x, u.y, bb.x, bb.y, bb.x + bb.size, bb.y + bb.size);
      inRange = dist <= def.range + 0.25;
    }
    if (o.auto && dist > def.sight * 1.6) { this.setOrder(u, o.resume ?? IDLE); return; }
    if (inRange) {
      u.path = []; u.pathIndex = 0; u.goal = -1; u.moving = false; u.working = true;
      u.dir = screenDir(tx - u.x, ty - u.y);
      if (u.cd <= 0) {
        u.cd = def.cooldown;
        const armor = t ? UNITS[t.type].armor : BUILDINGS[b!.kind].armor;
        const dmg = damage(def.atk, armor, !!def.ranged && !!b);
        if (def.ranged) {
          this.projectiles.push({
            sx: u.x, sy: u.y, sz: u.z, unit: t?.id, bld: b?.id, tx, ty, tz: t ? t.z : this.world.footprint(b!.x, b!.y, b!.size).h,
            dmg, t: 0, dur: 0.12 + dist / 10, team: u.team, from: u.id,
          });
        } else if (t) this.hitUnit(t, dmg, u);
        else this.hitBuilding(b!, dmg);
      }
    } else {
      if (u.think <= 0 || u.pathIndex >= u.path.length) {
        u.think = 0.5;
        if (t) this.pathTo(u, Math.floor(t.x), Math.floor(t.y));
        else { const bb = b!; this.pathNear(u, bb.x, bb.y, bb.x + bb.size, bb.y + bb.size); }
      }
      this.follow(u, dt);
    }
  }

  private hitUnit(t: Unit, dmg: number, from: Unit | null) {
    t.hp -= dmg;
    if (!from || t.hp <= 0) return;
    // obrona: żołnierz zajęty czymś spokojnym odpowiada na atak
    const busy = t.order.k === 'attack' || t.order.k === 'move';
    if (!UNITS[t.type].gatherer && !busy) this.setOrder(t, { k: 'attack', unit: from.id, auto: true, resume: t.order.k === 'amove' ? t.order : IDLE });
  }

  private hitBuilding(b: Building, dmg: number) { b.hp -= dmg; }

  private updateGather(u: Unit, o: Extract<Order, { k: 'gather' }>, dt: number) {
    const w = this.world;
    if (o.phase === 'return') {
      if (!u.carry || u.carryN <= 0) { o.phase = 'go'; return; }
      const d = this.nearestDropoff(u);
      if (!d) {
        u.moving = false;
        if (u.think <= 0) { u.think = 4; this.msg(u.team, 'Chłopi nie mają gdzie oddać surowców: zbuduj magazyn', 'warn'); }
        return;
      }
      if (distRect(u.x, u.y, d.x, d.y, d.x + d.size, d.y + d.size) <= 1.25) {
        this.players[u.team].res[u.carry] += u.carryN;
        u.carryN = 0; o.phase = 'go'; u.goal = -1; u.path = []; u.pathIndex = 0;
        return;
      }
      if (u.pathIndex >= u.path.length) {
        if (distRect(u.x, u.y, d.x, d.y, d.x + d.size, d.y + d.size) < 2.5) this.approach(u, d.x, d.y, d.x + d.size, d.y + d.size, dt);
        else if (u.think <= 0) { u.think = 0.4; u.goal = -1; this.pathNear(u, d.x, d.y, d.x + d.size, d.y + d.size); }
      }
      this.follow(u, dt);
      return;
    }
    const farm = o.farm !== undefined ? this.bldById.get(o.farm) : undefined;
    const def = OBJECT_RES[w.obj(o.x, o.y)];
    const exists = o.farm !== undefined ? !!farm && farm.done && farm.hp > 0 : !!def && def.res === o.res;
    if (!exists) {
      if (o.farm === undefined) {
        const n = this.findResource(o.res, o.x, o.y, 10);
        if (n) { o.x = n[0]; o.y = n[1]; o.phase = 'go'; u.goal = -1; u.path = []; u.pathIndex = 0; return; }
      }
      if (u.carryN > 0) { o.phase = 'return'; u.goal = -1; u.path = []; u.pathIndex = 0; }
      else this.setOrder(u, IDLE);
      return;
    }
    if (u.carry !== o.res) { u.carry = o.res; u.carryN = 0; }
    if (u.carryN >= CARRY) { o.phase = 'return'; u.goal = -1; u.path = []; u.pathIndex = 0; return; }
    const blocks = !farm && objectBlocks(w.obj(o.x, o.y));
    const near = blocks ? distRect(u.x, u.y, o.x, o.y, o.x + 1, o.y + 1) <= 1.25 : distRect(u.x, u.y, o.x, o.y, o.x + 1, o.y + 1) <= 0.15;
    if (near) {
      o.phase = 'work';
      u.moving = false; u.working = true;
      u.path = []; u.pathIndex = 0;
      if (blocks) u.dir = screenDir(o.x + 0.5 - u.x, o.y + 0.5 - u.y);
      u.timer += dt;
      if (u.timer >= GATHER_TIME[o.res]) {
        u.timer = 0;
        if (!farm) {
          const key = o.y * w.size + o.x;
          const left = (this.resLeft.get(key) ?? def!.amount) - 1;
          if (left <= 0) { this.resLeft.delete(key); w.setObj(o.x, o.y, O.NONE); }
          else this.resLeft.set(key, left);
        }
        u.carryN++;
      }
    } else {
      o.phase = 'go';
      if (u.pathIndex >= u.path.length) {
        if (distRect(u.x, u.y, o.x, o.y, o.x + 1, o.y + 1) < 2) this.approach(u, o.x + 0.2, o.y + 0.2, o.x + 0.8, o.y + 0.8, dt);
        else if (u.think <= 0) {
          u.think = 0.3; u.goal = -1;
          if (blocks) this.pathNear(u, o.x, o.y, o.x + 1, o.y + 1); else this.pathTo(u, o.x, o.y);
        }
      }
      this.follow(u, dt);
    }
  }

  private updateBuild(u: Unit, o: Extract<Order, { k: 'build' }>, dt: number) {
    const b = this.bldById.get(o.bld);
    if (!b || b.hp <= 0) { this.setOrder(u, IDLE); return; }
    if (b.done) {
      if (b.kind === 'farm') { this.setOrder(u, { k: 'gather', x: b.x + 1, y: b.y + 1, res: 'food', farm: b.id, phase: 'go' }); return; }
      let next: Building | null = null, nd = 10;
      for (const c of this.buildings) {
        if (c.team !== u.team || c.done) continue;
        const d = distRect(u.x, u.y, c.x, c.y, c.x + c.size, c.y + c.size);
        if (d < nd) { nd = d; next = c; }
      }
      this.setOrder(u, next ? { k: 'build', bld: next.id } : IDLE);
      return;
    }
    const def = BUILDINGS[b.kind];
    if (distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size) <= 1.25) {
      u.moving = false; u.working = true; u.path = []; u.pathIndex = 0;
      u.dir = screenDir(b.x + b.size / 2 - u.x, b.y + b.size / 2 - u.y);
      b.progress += dt / def.buildTime;
      b.hp = Math.min(def.hp, b.hp + (def.hp * 0.9 * dt) / def.buildTime);
      if (b.progress >= 1) {
        b.progress = 1; b.done = true;
        this.recountPop();
        this.msg(b.team, `Ukończono: ${def.name}`);
      }
    } else {
      if (u.pathIndex >= u.path.length) {
        if (distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size) < 2.5) this.approach(u, b.x, b.y, b.x + b.size, b.y + b.size, dt);
        else if (u.think <= 0) { u.think = 0.4; u.goal = -1; this.pathNear(u, b.x, b.y, b.x + b.size, b.y + b.size); }
      }
      this.follow(u, dt);
    }
  }

  /** Rozpychanie: jednostki nie stoją jedna w drugiej. */
  private separate(dt: number) {
    const w = this.world, size = w.size;
    const grid = new Map<number, Unit[]>();
    for (const u of this.units) {
      const k = Math.floor(u.y) * size + Math.floor(u.x);
      const a = grid.get(k); if (a) a.push(u); else grid.set(k, [u]);
    }
    const R = 0.55, k = Math.min(1, dt * 10);
    for (const u of this.units) {
      const ux = Math.floor(u.x), uy = Math.floor(u.y);
      for (let gy = uy - 1; gy <= uy + 1; gy++) for (let gx = ux - 1; gx <= ux + 1; gx++) {
        const cell = grid.get(gy * size + gx);
        if (!cell) continue;
        for (const v of cell) {
          if (v.id <= u.id) continue;
          let dx = v.x - u.x, dy = v.y - u.y;
          let d = Math.hypot(dx, dy);
          if (d >= R) continue;
          if (d < 1e-3) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d = Math.hypot(dx, dy); }
          // dwie idące jednostki mijają się bez rozpychania (inaczej krążą wokół siebie)
          if (u.moving && v.moving) continue;
          const push = (R - d) * 0.5 * k;
          // kto idzie, przechodzi obok stojących; kto pracuje albo walczy, ustępuje mniej
          const weight = (a: Unit) => a.moving ? 0.15 : a.working || a.order.k !== 'idle' ? 0.25 : 1;
          const wu = weight(u), wv = weight(v), s = wu + wv;
          const nx = dx / d, ny = dy / d;
          this.nudge(u, -nx * push * (2 * wu / s), -ny * push * (2 * wu / s));
          this.nudge(v, nx * push * (2 * wv / s), ny * push * (2 * wv / s));
        }
      }
    }
  }

  private nudge(u: Unit, dx: number, dy: number) {
    const nx = u.x + dx, ny = u.y + dy;
    const ox = Math.floor(u.x), oy = Math.floor(u.y), tx = Math.floor(nx), ty = Math.floor(ny);
    if ((tx !== ox || ty !== oy) && !this.world.canStep(ox, oy, tx, ty)) return;
    u.x = nx; u.y = ny;
  }

  private updateProjectiles(dt: number) {
    for (const p of this.projectiles) {
      p.t += dt;
      const tu = p.unit !== undefined ? this.unitById.get(p.unit) : undefined;
      if (tu && tu.hp > 0) { p.tx = tu.x; p.ty = tu.y; p.tz = tu.z; }
      if (p.t >= p.dur) {
        if (tu && tu.hp > 0) this.hitUnit(tu, p.dmg, this.unitById.get(p.from) ?? null);
        const tb = p.bld !== undefined ? this.bldById.get(p.bld) : undefined;
        if (tb && tb.hp > 0) this.hitBuilding(tb, p.dmg);
      }
    }
    this.projectiles = this.projectiles.filter(p => p.t < p.dur);
  }

  private updateAI() {
    if (this.mode !== 'obrona' || !this.enemySpawn || this.time < this.ai.next) return;
    const home = this.buildings.find(b => b.team === ENEMY && b.kind === 'barracks') ?? this.buildings.find(b => b.team === ENEMY);
    if (!home) return;
    this.ai.wave++;
    this.ai.next = this.time + 120;
    const n = 1 + this.ai.wave * 2;
    const archers = Math.floor(n / 3);
    const group = this.spawnGroup(ENEMY, home.x + home.size, home.y + home.size, [['swordsman', n - archers], ['archer', archers]]);
    const target = this.buildings.find(b => b.team === HUMAN && b.kind === 'townhall') ?? this.buildings.find(b => b.team === HUMAN);
    const goal = target ? [target.x + 1, target.y + target.size] : this.units.find(u => u.team === HUMAN) ? [Math.floor(this.units.find(u => u.team === HUMAN)!.x), Math.floor(this.units.find(u => u.team === HUMAN)!.y)] : null;
    if (goal) this.groupMove(group, goal[0], goal[1], 'amove');
    this.recountPop();
    this.msg(HUMAN, `Nadciąga fala wroga: ${group.length} żołnierzy!`, 'alert');
  }

  /** Sekundy do następnej fali (dla interfejsu). */
  get nextWaveIn(): number | null {
    if (this.mode !== 'obrona' || !this.enemySpawn || !this.buildings.some(b => b.team === ENEMY)) return null;
    return Math.max(0, this.ai.next - this.time);
  }

  private cleanup() {
    let changed = false;
    if (this.units.some(u => u.hp <= 0)) {
      for (const u of this.units) if (u.hp <= 0) {
        this.corpses.push({ x: u.x, y: u.y, z: u.z, type: u.type, team: u.team, dir: u.dir, t: this.time });
        this.unitById.delete(u.id);
        this.msg(u.team, `Poległ ${UNITS[u.type].name.toLowerCase()}`, 'warn');
      }
      this.units = this.units.filter(u => u.hp > 0);
      changed = true;
    }
    if (this.buildings.some(b => b.hp <= 0)) {
      for (const b of this.buildings) if (b.hp <= 0) {
        this.bldById.delete(b.id);
        if (!BUILDINGS[b.kind].walkable) for (let dy = 0; dy < b.size; dy++) for (let dx = 0; dx < b.size; dx++) this.world.setBlock(b.x + dx, b.y + dy, false);
        this.msg(b.team, `Stracono: ${BUILDINGS[b.kind].name}`, 'alert');
      }
      this.buildings = this.buildings.filter(b => b.hp > 0);
      changed = true;
    }
    if (this.corpses.length && this.time - this.corpses[0].t > 3) this.corpses = this.corpses.filter(c => this.time - c.t <= 3);
    if (changed) {
      this.recountPop();
      const alive = (t: number) => this.units.some(u => u.team === t) || this.buildings.some(b => b.team === t);
      for (let t = 0; t < this.players.length; t++) {
        if (!this.active[t] || this.defeated[t] || alive(t)) continue;
        this.defeated[t] = true;
        this.msg(-1, `${this.names[t]}: koniec – brak wojska i budynków`, 'alert');
      }
      const left = this.players.map((_, t) => t).filter(t => this.active[t] && !this.defeated[t]);
      if (left.length === 1 && this.active.filter(Boolean).length > 1) this.winner = left[0];
    }
  }
}
