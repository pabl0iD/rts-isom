// Zasady gry: wszystkie liczby balansu w jednym miejscu. Pięć surowców, trzy frakcje jak w Tzarze i Horda.
import { O } from './terrain';

export type Res = 'food' | 'wood' | 'stone' | 'gold' | 'iron';
export const RES_LIST: Res[] = ['food', 'wood', 'stone', 'gold', 'iron'];
export const RES_NAMES: Record<Res, string> = { food: 'Żywność', wood: 'Drewno', stone: 'Kamień', gold: 'Złoto', iron: 'Żelazo' };
export const RES_GENITIVE: Record<Res, string> = { food: 'żywności', wood: 'drewna', stone: 'kamienia', gold: 'złota', iron: 'żelaza' };
export type Cost = Partial<Record<Res, number>>;

// ---------- frakcje ----------

export type FactionId = 'europa' | 'azja' | 'arabia';
export const FACTION_LIST: FactionId[] = ['europa', 'azja', 'arabia'];
export interface FactionDef { name: string; adj: string; bonus: string; }
export const FACTIONS: Record<FactionId, FactionDef> = {
  europa: { name: 'Europejczycy', adj: 'europejska', bonus: 'Rycerze; budynki o 25% wytrzymalsze' },
  azja: { name: 'Azjaci', adj: 'azjatycka', bonus: 'Ninja; chłopi zbierają o 20% szybciej' },
  arabia: { name: 'Arabowie', adj: 'arabska', bonus: 'Czarownicy; szkolenie o 20% szybsze' },
};
/** Bonusy frakcji jako liczby (żeby symulacja nie sprawdzała nazw). */
export const FACTION_MUL: Record<FactionId, { bldHp: number; gather: number; train: number }> = {
  europa: { bldHp: 1.25, gather: 1, train: 1 },
  azja: { bldHp: 1, gather: 1.2, train: 1 },
  arabia: { bldHp: 1, gather: 1, train: 1.2 },
};

// ---------- jednostki ----------

export type UnitType =
  | 'peasant' | 'swordsman' | 'crossbowman' | 'horseman' | 'knight' | 'ninja' | 'sorcerer' | 'king'
  | 'skeleton' | 'skwarrior' | 'skrogue' | 'skmage' | 'skgiant';

export interface UnitDef {
  name: string;
  hp: number;
  atk: number;
  armor: number;
  /** Zasięg ataku w kafelkach. */
  range: number;
  cooldown: number;
  speed: number;
  /** Zasięg wzroku: tu jednostka sama zauważa wroga i tyle widzi we mgle wojny. */
  sight: number;
  cost: Cost;
  time: number;
  gatherer?: boolean;
  ranged?: boolean;
  /** Na koniu: szybki, groźny dla strzelców. */
  mounted?: boolean;
  /** Obrażenia obszarowe (promień w kafelkach). */
  splash?: number;
  /** Tylko dla tej frakcji. */
  faction?: FactionId;
  /** Jednostka Hordy (tylko komputer). */
  horde?: boolean;
  /** Promień rozpychania (koń i olbrzym zajmują więcej miejsca). */
  radius?: number;
  info?: string;
}

export const UNITS: Record<UnitType, UnitDef> = {
  peasant: { name: 'Chłop', hp: 40, atk: 3, armor: 0, range: 0.95, cooldown: 1.3, speed: 2.2, sight: 5, cost: { food: 50 }, time: 10, gatherer: true, info: 'Zbiera surowce i buduje' },
  swordsman: { name: 'Miecznik', hp: 95, atk: 9, armor: 2, range: 0.95, cooldown: 1.1, speed: 1.9, sight: 6, cost: { food: 60, iron: 25 }, time: 14, info: 'Solidna piechota' },
  crossbowman: { name: 'Kusznik', hp: 55, atk: 8, armor: 0, range: 5.5, cooldown: 2.0, speed: 2.0, sight: 7, cost: { wood: 45, iron: 20 }, time: 13, ranged: true, info: 'Strzela z daleka, słaby wręcz' },
  horseman: { name: 'Jeździec', hp: 125, atk: 8, armor: 1, range: 1.0, cooldown: 1.0, speed: 3.4, sight: 8, cost: { food: 80, gold: 40, iron: 20 }, time: 18, mounted: true, radius: 0.7, info: 'Szybki, groźny dla strzelców' },
  knight: { name: 'Rycerz', hp: 210, atk: 14, armor: 4, range: 1.0, cooldown: 1.15, speed: 2.9, sight: 7, cost: { food: 100, gold: 60, iron: 50 }, time: 24, mounted: true, radius: 0.7, faction: 'europa', info: 'Ciężka jazda Europejczyków' },
  ninja: { name: 'Ninja', hp: 75, atk: 15, armor: 0, range: 0.95, cooldown: 0.8, speed: 3.0, sight: 8, cost: { food: 70, gold: 50 }, time: 15, faction: 'azja', info: 'Szybki zabójca Azjatów' },
  sorcerer: { name: 'Czarownik', hp: 50, atk: 11, armor: 0, range: 6, cooldown: 2.6, speed: 1.8, sight: 8, cost: { food: 50, gold: 90 }, time: 20, ranged: true, splash: 1.3, faction: 'arabia', info: 'Czar rani wszystkich w pobliżu celu' },
  king: { name: 'Król', hp: 400, atk: 16, armor: 4, range: 1.0, cooldown: 1.2, speed: 2.0, sight: 9, cost: {}, time: 0, info: 'Gdy zginie przy królobójstwie, przegrywasz' },
  skeleton: { name: 'Szkielet', hp: 45, atk: 6, armor: 0, range: 0.95, cooldown: 1.2, speed: 2.1, sight: 7, cost: {}, time: 0, horde: true },
  skwarrior: { name: 'Kościany wojownik', hp: 115, atk: 11, armor: 2, range: 0.95, cooldown: 1.2, speed: 1.8, sight: 7, cost: {}, time: 0, horde: true },
  skrogue: { name: 'Kościany kusznik', hp: 50, atk: 7, armor: 0, range: 5, cooldown: 2.1, speed: 2.0, sight: 7, cost: {}, time: 0, ranged: true, horde: true },
  skmage: { name: 'Nekromanta', hp: 70, atk: 11, armor: 0, range: 6, cooldown: 2.8, speed: 1.7, sight: 8, cost: {}, time: 0, ranged: true, splash: 1.2, horde: true },
  skgiant: { name: 'Kościany olbrzym', hp: 900, atk: 30, armor: 5, range: 1.3, cooldown: 1.6, speed: 1.5, sight: 8, cost: {}, time: 0, horde: true, radius: 0.9 },
};

export const UNIT_TYPE_LIST = Object.keys(UNITS) as UnitType[];

// ---------- budynki ----------

export type BuildingKind = 'townhall' | 'house' | 'storehouse' | 'farm' | 'barracks' | 'stable' | 'wall' | 'gate';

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
  /** Brama: przechodzą tylko właściciel i sojusznicy. */
  gate?: boolean;
  /** Mur stawiany odcinkami 1×1, przeciąganiem. */
  wall?: boolean;
  info: string;
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  house: { name: 'Dom', size: 2, hp: 350, armor: 1, cost: { wood: 60 }, buildTime: 18, pop: 10, info: '+10 do limitu ludności' },
  storehouse: { name: 'Magazyn', size: 2, hp: 500, armor: 1, cost: { wood: 80 }, buildTime: 20, pop: 0, dropoff: true, info: 'Chłopi oddają tu surowce' },
  farm: { name: 'Farma', size: 3, hp: 200, armor: 0, cost: { wood: 60 }, buildTime: 14, pop: 0, walkable: true, info: 'Niewyczerpana żywność dla jednego chłopa' },
  barracks: { name: 'Koszary', size: 3, hp: 1000, armor: 2, cost: { wood: 150, stone: 50 }, buildTime: 35, pop: 0, trains: ['swordsman', 'crossbowman', 'ninja', 'sorcerer'], info: 'Szkoli piechotę i kuszników' },
  stable: { name: 'Stajnia', size: 3, hp: 900, armor: 2, cost: { wood: 175, stone: 60 }, buildTime: 40, pop: 0, trains: ['horseman', 'knight'], info: 'Szkoli jazdę' },
  townhall: { name: 'Zamek', size: 3, hp: 1800, armor: 3, cost: { wood: 300, stone: 250 }, buildTime: 60, pop: 20, dropoff: true, trains: ['peasant'], info: 'Szkoli chłopów, przyjmuje surowce, +20 ludności' },
  wall: { name: 'Mur', size: 1, hp: 500, armor: 6, cost: { stone: 5 }, buildTime: 3, pop: 0, wall: true, info: 'Przeciągnij, żeby postawić linię muru' },
  gate: { name: 'Brama', size: 1, hp: 800, armor: 6, cost: { stone: 25, wood: 15 }, buildTime: 10, pop: 0, gate: true, info: 'Przepuszcza tylko twoje i sojusznicze wojska; można ją postawić na murze' },
};

export const BUILDING_LIST = Object.keys(BUILDINGS) as BuildingKind[];
export const BUILD_MENU: BuildingKind[] = ['house', 'farm', 'storehouse', 'barracks', 'stable', 'townhall', 'wall', 'gate'];

/** Maksymalna wytrzymałość budynku danej frakcji. */
export function bldMaxHp(kind: BuildingKind, faction: FactionId | undefined): number {
  return Math.round(BUILDINGS[kind].hp * (faction ? FACTION_MUL[faction].bldHp : 1));
}

/** Czy frakcja może szkolić jednostkę. */
export function canTrain(type: UnitType, faction: FactionId | undefined): boolean {
  const f = UNITS[type].faction;
  return !UNITS[type].horde && type !== 'king' && (!f || f === faction);
}

/** Surowiec w obiekcie mapy i jego początkowa ilość. */
export const OBJECT_RES: Record<number, { res: Res; amount: number }> = {
  [O.OAK]: { res: 'wood', amount: 100 },
  [O.PINE]: { res: 'wood', amount: 100 },
  [O.BUSH]: { res: 'food', amount: 120 },
  [O.STONE]: { res: 'stone', amount: 250 },
  [O.GOLD]: { res: 'gold', amount: 250 },
  [O.IRON]: { res: 'iron', amount: 250 },
};

export const CARRY = 10;
export const GATHER_TIME: Record<Res, number> = { food: 0.9, wood: 1.0, stone: 1.3, gold: 1.4, iron: 1.4 };
export const START_RES: Record<Res, number> = { food: 200, wood: 250, stone: 150, gold: 100, iron: 100 };
export const POP_LIMIT = 1000;
export const QUEUE_LIMIT = 5;

/** Obrażenia: łucznicy i czary słabo radzą sobie z budynkami, jazda rozbija strzelców. */
export function damage(atk: number, armor: number, opts: { rangedVsBuilding?: boolean; mountedVsRanged?: boolean } = {}): number {
  let d = Math.max(1, atk - armor);
  if (opts.mountedVsRanged) d = Math.round(d * 1.5);
  return opts.rangedVsBuilding ? Math.max(1, Math.round(d / 3)) : d;
}

export function costText(c: Cost, genitive = true): string {
  return (Object.keys(c) as Res[]).map(r => `${c[r]} ${genitive ? RES_GENITIVE[r] : RES_NAMES[r]}`).join(', ');
}
