// Protokół sieciowy: wiadomości klient ↔ serwer i zwięzłe migawki stanu gry.
// Klient wysyła tylko komendy; serwer liczy grę i co 1/15 s odsyła migawkę.
import { Building, Command, Corpse, Game, GameMessage, Mode, Projectile, Unit } from '../sim/game';
import { MapParams } from '../sim/mapgen';
import { BUILDINGS, BuildingKind, RES_LIST, UnitType } from '../sim/rules';

export const UNIT_TYPE_LIST: UnitType[] = ['peasant', 'swordsman', 'archer'];
export const BUILDING_LIST: BuildingKind[] = ['townhall', 'house', 'storehouse', 'farm', 'barracks'];

export type ClientMsg =
  | { t: 'create'; name: string; params: MapParams; mode: Mode }
  | { t: 'join'; name: string; code: string }
  | { t: 'start' }
  | { t: 'leave' }
  | { t: 'cmd'; c: Command };

export interface LobbyPlayer { name: string; connected: boolean; }

export interface StartMsg {
  t: 'start';
  params: MapParams;
  mode: Mode;
  team: number;
  names: string[];
  spawns: [number, number][];
  /** Zmiany obiektów mapy od początku gry: [x, y, obiekt]. */
  objs: [number, number, number][];
}

/** Migawka: tablice liczb zamiast obiektów, żeby było mało bajtów. */
export interface Snapshot {
  t: 's';
  time: number;
  /** Jednostki: po 11 liczb (id, typ, drużyna, x, y, z ×100, kierunek, zdrowie, flagi, niesiony surowiec, ilość). */
  u: number[];
  /** Budynki: [id, rodzaj, drużyna, x, y, zdrowie, postęp ×1000, gotowy, kolejka, czas ×100, zbiórka x, zbiórka y, wstrzymany]. */
  b: (number | number[])[][];
  /** Pociski: po 8 liczb. */
  p: number[];
  /** Nowi polegli: po 6 liczb. */
  d: number[];
  /** Zmienione obiekty mapy: po 3 liczby (x, y, obiekt). */
  o: number[];
  res: number[];
  pop: [number, number];
  m: [string, GameMessage['kind']][];
  def: number[];
  win: number;
  wave: number;
}

export type ServerMsg =
  | { t: 'lobby'; code: string; you: number; host: number; players: LobbyPlayer[]; params: MapParams; mode: Mode }
  | { t: 'error'; text: string }
  | StartMsg
  | Snapshot;

const r100 = (v: number) => Math.round(v * 100);

/** Migawka dla jednej drużyny (surowce i komunikaty są prywatne). */
export function encodeSnapshot(g: Game, team: number, since: number, objKeys: number[]): Snapshot {
  const u: number[] = [];
  for (const x of g.units) {
    u.push(x.id, UNIT_TYPE_LIST.indexOf(x.type), x.team, r100(x.x), r100(x.y), r100(x.z), x.dir, Math.ceil(x.hp),
      (x.moving ? 1 : 0) | (x.working ? 2 : 0), x.carry ? RES_LIST.indexOf(x.carry) : -1, x.carryN);
  }
  const b = g.buildings.map(x => [
    x.id, BUILDING_LIST.indexOf(x.kind), x.team, x.x, x.y, Math.ceil(x.hp), Math.round(x.progress * 1000), x.done ? 1 : 0,
    x.team === team ? x.queue.map(q => UNIT_TYPE_LIST.indexOf(q)) : [], r100(x.qt), x.rally ? x.rally[0] : -1, x.rally ? x.rally[1] : -1, x.stalled ? 1 : 0,
  ]);
  const p: number[] = [];
  for (const q of g.projectiles) p.push(r100(q.sx), r100(q.sy), r100(q.sz), r100(q.tx), r100(q.ty), r100(q.tz), Math.round(q.t * 1000), Math.round(q.dur * 1000));
  const d: number[] = [];
  for (const c of g.corpses) if (c.t > since) d.push(r100(c.x), r100(c.y), r100(c.z), UNIT_TYPE_LIST.indexOf(c.type), c.team, c.dir);
  const o: number[] = [];
  for (const k of objKeys) o.push(k % g.world.size, Math.floor(k / g.world.size), g.world.changed.get(k) ?? 0);
  const P = g.players[team];
  return {
    t: 's', time: g.time, u, b, p, d, o,
    res: RES_LIST.map(r => Math.floor(P.res[r])), pop: [P.pop, P.popCap],
    m: g.messages.filter(x => x.t > since && (x.team === team || x.team === -1)).map(x => [x.text, x.kind]),
    def: g.defeated.map(x => (x ? 1 : 0)), win: g.winner ?? -1, wave: g.nextWaveIn ?? -1,
  };
}

/** Odtworzenie obiektów z migawki po stronie klienta. */
export function decodeUnit(a: number[], i: number, into?: Unit): Unit {
  const u: Unit = into ?? {
    id: a[i], type: 'peasant', team: 0, x: 0, y: 0, z: 0, path: [], pathIndex: 0, dir: 2, walk: 0,
    moving: false, working: false, hp: 1, cd: 0, order: { k: 'idle' }, carry: null, carryN: 0, timer: 0, think: 0, goal: -1,
    stuck: 0, lastX: 0, lastY: 0,
  };
  u.type = UNIT_TYPE_LIST[a[i + 1]]; u.team = a[i + 2];
  u.dir = a[i + 6]; u.hp = a[i + 7];
  u.moving = (a[i + 8] & 1) !== 0; u.working = (a[i + 8] & 2) !== 0;
  u.carry = a[i + 9] >= 0 ? RES_LIST[a[i + 9]] : null; u.carryN = a[i + 10];
  return u;
}

export function decodeBuilding(a: (number | number[])[], into?: Building): Building {
  const n = a as number[];
  const kind = BUILDING_LIST[n[1]];
  const b: Building = into ?? { id: n[0], kind, team: n[2], x: n[3], y: n[4], size: 0, hp: 0, progress: 0, done: false, queue: [], qt: 0, rally: null, stalled: false };
  b.kind = kind; b.team = n[2]; b.x = n[3]; b.y = n[4]; b.size = BUILDINGS[kind].size;
  b.hp = n[5]; b.progress = n[6] / 1000; b.done = n[7] === 1;
  b.queue = (a[8] as number[]).map(q => UNIT_TYPE_LIST[q]); b.qt = n[9] / 100;
  b.rally = n[10] >= 0 ? [n[10], n[11]] : null; b.stalled = n[12] === 1;
  return b;
}

export function decodeProjectiles(p: number[]): Projectile[] {
  const out: Projectile[] = [];
  for (let i = 0; i < p.length; i += 8) {
    out.push({ sx: p[i] / 100, sy: p[i + 1] / 100, sz: p[i + 2] / 100, tx: p[i + 3] / 100, ty: p[i + 4] / 100, tz: p[i + 5] / 100, t: p[i + 6] / 1000, dur: p[i + 7] / 1000, dmg: 0, team: 0, from: 0 });
  }
  return out;
}

export function decodeCorpses(d: number[], time: number): Corpse[] {
  const out: Corpse[] = [];
  for (let i = 0; i < d.length; i += 6) out.push({ x: d[i] / 100, y: d[i + 1] / 100, z: d[i + 2] / 100, type: UNIT_TYPE_LIST[d[i + 3]], team: d[i + 4], dir: d[i + 5], t: time });
  return out;
}
