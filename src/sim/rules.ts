// Zasady gry: wszystkie liczby balansu w jednym miejscu. Zestaw startowy: jedna frakcja, cztery surowce.
import { O } from './terrain';

export type Res = 'food' | 'wood' | 'stone' | 'gold';
export const RES_LIST: Res[] = ['food', 'wood', 'stone', 'gold'];
export const RES_NAMES: Record<Res, string> = { food: 'Żywność', wood: 'Drewno', stone: 'Kamień', gold: 'Złoto' };
export const RES_GENITIVE: Record<Res, string> = { food: 'żywności', wood: 'drewna', stone: 'kamienia', gold: 'złota' };
export type Cost = Partial<Record<Res, number>>;

export type UnitType = 'peasant' | 'swordsman' | 'archer';

export interface UnitDef {
  name: string;
  hp: number;
  atk: number;
  armor: number;
  /** Zasięg ataku w kafelkach. */
  range: number;
  cooldown: number;
  speed: number;
  /** Zasięg wzroku: tu jednostka sama zauważa wroga. */
  sight: number;
  cost: Cost;
  time: number;
  gatherer?: boolean;
  ranged?: boolean;
}

export const UNITS: Record<UnitType, UnitDef> = {
  peasant: { name: 'Chłop', hp: 40, atk: 3, armor: 0, range: 0.95, cooldown: 1.3, speed: 2.2, sight: 5, cost: { food: 50 }, time: 10, gatherer: true },
  swordsman: { name: 'Miecznik', hp: 95, atk: 9, armor: 2, range: 0.95, cooldown: 1.1, speed: 1.9, sight: 6, cost: { food: 60, gold: 20 }, time: 14 },
  archer: { name: 'Łucznik', hp: 50, atk: 6, armor: 0, range: 5, cooldown: 1.6, speed: 2.1, sight: 7, cost: { wood: 40, gold: 30 }, time: 12, ranged: true },
};

export type BuildingKind = 'townhall' | 'house' | 'storehouse' | 'farm' | 'barracks';

export interface BuildingDef {
  name: string;
  size: number;
  hp: number;
  armor: number;
  cost: Cost;
  buildTime: number;
  pop: number;
  dropoff?: boolean;
  trains?: UnitType[];
  /** Po polu farmy można chodzić. */
  walkable?: boolean;
  info: string;
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  house: { name: 'Dom', size: 2, hp: 350, armor: 1, cost: { wood: 50 }, buildTime: 18, pop: 5, info: '+5 do limitu ludności' },
  storehouse: { name: 'Magazyn', size: 2, hp: 500, armor: 1, cost: { wood: 80 }, buildTime: 20, pop: 0, dropoff: true, info: 'Chłopi oddają tu surowce' },
  farm: { name: 'Farma', size: 3, hp: 200, armor: 0, cost: { wood: 60 }, buildTime: 14, pop: 0, walkable: true, info: 'Niewyczerpana żywność dla jednego chłopa' },
  barracks: { name: 'Koszary', size: 3, hp: 1000, armor: 2, cost: { wood: 150, stone: 50 }, buildTime: 35, pop: 0, trains: ['swordsman', 'archer'], info: 'Szkoli mieczników i łuczników' },
  townhall: { name: 'Ratusz', size: 3, hp: 1500, armor: 3, cost: { wood: 300, stone: 200 }, buildTime: 60, pop: 10, dropoff: true, trains: ['peasant'], info: 'Szkoli chłopów, przyjmuje surowce, +10 ludności' },
};

export const BUILD_MENU: BuildingKind[] = ['house', 'farm', 'storehouse', 'barracks', 'townhall'];

/** Surowiec w obiekcie mapy i jego początkowa ilość. */
export const OBJECT_RES: Record<number, { res: Res; amount: number }> = {
  [O.OAK]: { res: 'wood', amount: 100 },
  [O.PINE]: { res: 'wood', amount: 100 },
  [O.BUSH]: { res: 'food', amount: 120 },
  [O.STONE]: { res: 'stone', amount: 250 },
  [O.GOLD]: { res: 'gold', amount: 250 },
};

export const CARRY = 10;
export const GATHER_TIME: Record<Res, number> = { food: 0.9, wood: 1.0, stone: 1.3, gold: 1.4 };
export const START_RES: Record<Res, number> = { food: 200, wood: 250, stone: 100, gold: 100 };
export const POP_LIMIT = 200;
export const QUEUE_LIMIT = 5;

/** Łucznicy słabo radzą sobie z budynkami. */
export function damage(atk: number, armor: number, rangedVsBuilding: boolean): number {
  const d = Math.max(1, atk - armor);
  return rangedVsBuilding ? Math.max(1, Math.round(d / 3)) : d;
}

export function costText(c: Cost, genitive = true): string {
  return (Object.keys(c) as Res[]).map(r => `${c[r]} ${genitive ? RES_GENITIVE[r] : RES_NAMES[r]}`).join(', ');
}
