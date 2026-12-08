// Jednostki i ich ruch. Logika nie zna DOM-u, więc ten sam kod pobiegnie później na serwerze.
import { findPath, freeTilesAround } from './pathfinding';
import { World } from './world';

export const UNIT_TYPES = {
  peasant: { name: 'Chłop', speed: 2.2 },
  swordsman: { name: 'Miecznik', speed: 1.9 },
  archer: { name: 'Łucznik', speed: 2.1 },
} as const;
export type UnitType = keyof typeof UNIT_TYPES;

export interface Unit {
  id: number;
  type: UnitType;
  team: number;
  /** Pozycja w kafelkach; środek kafelka (x, y) to (x + 0.5, y + 0.5). */
  x: number;
  y: number;
  /** Płynnie zmieniana wysokość (poziomy terenu). */
  z: number;
  path: number[];
  pathIndex: number;
  /** Kierunek 0..7 na ekranie: 0 = w prawo, 2 = w dół, 4 = w lewo, 6 = w górę. */
  dir: number;
  walk: number;
  moving: boolean;
}

let nextId = 1;

export function createUnit(world: World, type: UnitType, team: number, tx: number, ty: number): Unit {
  return {
    id: nextId++, type, team, x: tx + 0.5, y: ty + 0.5, z: world.height(tx, ty),
    path: [], pathIndex: 0, dir: 2, walk: 0, moving: false,
  };
}

/** Kierunek na ekranie izometrycznym dla ruchu (vx, vy) w kafelkach. */
export function screenDir(vx: number, vy: number): number {
  const sx = vx - vy, sy = (vx + vy) * 0.5;
  const a = Math.atan2(sy, sx);
  return (Math.round(a / (Math.PI / 4)) + 8) % 8;
}

export function orderMove(world: World, units: Unit[], tx: number, ty: number): void {
  if (!units.length) return;
  const targets = freeTilesAround(world, tx, ty, units.length);
  const free = units.slice();
  // Każdy cel dostaje najbliższą jeszcze nieprzydzieloną jednostkę.
  for (const [gx, gy] of targets) {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < free.length; i++) {
      const d = (free[i].x - gx) ** 2 + (free[i].y - gy) ** 2;
      if (d < bd) { bd = d; bi = i; }
    }
    const u = free.splice(bi, 1)[0];
    u.path = findPath(world, Math.floor(u.x), Math.floor(u.y), gx, gy);
    u.pathIndex = 0;
    if (!free.length) break;
  }
}

export function updateUnits(world: World, units: Unit[], dt: number): void {
  for (const u of units) {
    const spd = UNIT_TYPES[u.type].speed;
    u.moving = u.pathIndex < u.path.length;
    if (u.moving) {
      const tx = u.path[u.pathIndex] + 0.5, ty = u.path[u.pathIndex + 1] + 0.5;
      const dx = tx - u.x, dy = ty - u.y;
      const dist = Math.hypot(dx, dy);
      const cost = world.walkCost(Math.floor(u.x), Math.floor(u.y)) || 1;
      const step = (spd / Math.max(1, cost * 0.8)) * dt;
      if (dist > 1e-4) u.dir = screenDir(dx, dy);
      if (dist <= step) {
        u.x = tx; u.y = ty; u.pathIndex += 2;
      } else {
        u.x += (dx / dist) * step; u.y += (dy / dist) * step;
      }
      u.walk += dt * spd * 2.2;
    } else {
      u.walk = 0;
    }
    const h = world.height(Math.floor(u.x), Math.floor(u.y));
    u.z += (h - u.z) * Math.min(1, dt * 10);
  }
}
