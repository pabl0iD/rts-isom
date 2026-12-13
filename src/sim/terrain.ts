// Typy terenu i obiektów mapy. Wspólne dla klienta i serwera.

export const T = {
  DEEP: 0, SHALLOW: 1, SAND: 2, GRASS: 3, MEADOW: 4,
  DRY: 5, DIRT: 6, FOREST: 7, ROCK: 8, SNOW: 9, FORD: 10,
  /** Mroźna północ: śnieżna równina (przechodnia) i lód na jeziorach i rzekach. */
  SNOWFIELD: 11, ICE: 12,
  /** Trakt między krainami (wielkie mapy): szybszy marsz. */
  ROAD: 13,
  /** Nawia, kraina nieumarłych: martwa, popielata ziemia. */
  ASH: 14,
  /** Pole zgnilizny w Nawii: grząskie, truje żywych, leczy umarłych. */
  ROT: 15,
} as const;
export type Terrain = (typeof T)[keyof typeof T];
export const TERRAIN_COUNT = 16;

export interface TerrainInfo {
  name: string;
  /** Koszt przejścia; 0 = nieprzechodni. */
  cost: number;
  /** Kolejność nakładania przejść: wyższy teren zachodzi na niższy. */
  priority: number;
}

export const TERRAIN: TerrainInfo[] = [
  { name: 'Głęboka woda', cost: 0, priority: 0 },
  { name: 'Płycizna', cost: 0, priority: 1 },
  { name: 'Piasek', cost: 1.2, priority: 2 },
  { name: 'Trawa', cost: 1, priority: 5 },
  { name: 'Łąka', cost: 1, priority: 6 },
  { name: 'Step', cost: 1, priority: 4 },
  { name: 'Ziemia', cost: 1, priority: 3 },
  { name: 'Runo leśne', cost: 1.3, priority: 7 },
  { name: 'Skały', cost: 0, priority: 8 },
  { name: 'Śnieg', cost: 0, priority: 9 },
  { name: 'Bród', cost: 2.2, priority: 1 },
  { name: 'Śnieżna równina', cost: 1.25, priority: 7 },
  { name: 'Lód', cost: 1.4, priority: 1 },
  { name: 'Trakt', cost: 0.7, priority: 3 },
  { name: 'Martwa ziemia', cost: 1.4, priority: 4 },
  { name: 'Pole zgnilizny', cost: 1.7, priority: 5 },
];

/** Woda w sensie wyglądu i wysokości (bród leży na poziomie wody, choć da się nim przejść). */
export function isWaterLevel(t: number): boolean {
  return t === T.DEEP || t === T.SHALLOW || t === T.FORD || t === T.ICE;
}

export const O = { NONE: 0, OAK: 1, PINE: 2, BUSH: 3, STONE: 4, GOLD: 5, IRON: 6, SPRUCE: 7, DEAD: 8, FISH: 9 } as const;
export type MapObject = (typeof O)[keyof typeof O];

export const OBJECT_NAMES = ['', 'Dąb', 'Sosna', 'Krzew jagodowy', 'Złoże kamienia', 'Złoże złota', 'Złoże żelaza', 'Ośnieżony świerk', 'Martwe drzewo', 'Ławica ryb'];
/** Drzewo (do wyrębu, kołysania i gniewu Liśćca). */
export const isTree = (o: number) => o === O.OAK || o === O.PINE || o === O.SPRUCE || o === O.DEAD;

/** Woda, po której pływają statki (bród też: płytko, ale łódź przejdzie). */
export const isSea = (t: number) => t === T.DEEP || t === T.SHALLOW || t === T.FORD;

/** Czy obiekt blokuje ruch jednostek. Krzewy nie blokują. */
export function objectBlocks(o: number): boolean {
  return o !== O.NONE && o !== O.BUSH;
}
