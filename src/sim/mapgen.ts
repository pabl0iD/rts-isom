// Proceduralny generator map. Każdy kafelek liczony jest niezależnie z seeda,
// więc świat można generować leniwie, kawałek po kawałku (chunkami), nawet przy 2048×2048.
import { Simplex } from './noise';
import { hash2, hashString } from './rng';
import { O, T } from './terrain';

export type MapType = 'kontynent' | 'wyspy' | 'lad';

export interface MapParams {
  seed: string;
  size: number;
  type: MapType;
}

export const MAP_SIZES: { label: string; size: number }[] = [
  { label: 'Mała (128×128)', size: 128 },
  { label: 'Średnia (256×256)', size: 256 },
  { label: 'Duża (512×512)', size: 512 },
  { label: 'Ogromna (1024×1024)', size: 1024 },
  { label: 'Ultra (2048×2048)', size: 2048 },
];

export const MAP_TYPES: { label: string; type: MapType }[] = [
  { label: 'Kontynent', type: 'kontynent' },
  { label: 'Wyspy', type: 'wyspy' },
  { label: 'Ląd z jeziorami', type: 'lad' },
];

/** Wynik generowania jednego kafelka. */
export interface TileSample {
  terrain: number;
  height: number;
  obj: number;
  /** Bity 0-1: wariant tekstury, bity 2-3: odcień. */
  look: number;
}

const SEA = 0.42;
const LEVEL = 0.075;
/** Najwyższy poziom terenu (szczyty gór). */
export const MAX_LEVEL = 9;
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class MapGen {
  readonly seedNum: number;
  private hN: Simplex; private mN: Simplex; private rN: Simplex;
  private fN: Simplex; private dN: Simplex; private gN: Simplex; private kN: Simplex;
  private wl: number;

  constructor(readonly params: MapParams) {
    this.seedNum = hashString(params.seed + '|' + params.type);
    const s = this.seedNum;
    this.hN = new Simplex(s); this.mN = new Simplex(s + 1); this.rN = new Simplex(s + 2);
    this.fN = new Simplex(s + 3); this.dN = new Simplex(s + 4); this.gN = new Simplex(s + 5);
    this.kN = new Simplex(s + 6);
    const base = params.type === 'wyspy' ? 70 : 120;
    this.wl = base * Math.sqrt(Math.max(params.size, 128) / 256);
  }

  /** Wysokość terenu 0..1 (przed klasyfikacją). */
  elevation(x: number, y: number): number {
    const { size, type } = this.params;
    const wl = this.wl;
    let e = this.hN.fbm(x / wl, y / wl, 5) * 0.5 + 0.5;
    const ridge = 1 - Math.abs(this.kN.fbm(x / (wl * 0.6), y / (wl * 0.6), 3));
    e += Math.max(0, e - 0.5) * ridge * ridge * 0.9;
    const nx = x / size - 0.5, ny = y / size - 0.5;
    const d = Math.min(1, Math.max(Math.abs(nx), Math.abs(ny)) * 2 * 0.6 + Math.hypot(nx, ny) * 2 * 0.4);
    if (type === 'kontynent') e = e + 0.08 - Math.pow(d, 3.2) * 0.75;
    else if (type === 'wyspy') e = e + 0.02 - Math.pow(d, 2.5) * 0.45;
    else e = e * 0.8 + 0.17;
    return e;
  }

  /**
   * Wysokość narożnika (x, y) w poziomach, liczba zmiennoprzecinkowa: teren opada łagodnie zamiast schodkami.
   * Miękkie tarasy dają płaskie wierzchowiny (miejsce na budowę) połączone łagodnymi zboczami.
   */
  cornerLevel(x: number, y: number): number {
    const L = (this.elevation(x, y) - SEA - 0.025) / LEVEL;
    if (L <= 0) return 0;
    if (L >= 4) return Math.min(MAX_LEVEL, 4 + (L - 4) * 2); // góry wyraźnie wyrastają ponad wyżyny
    const f = Math.floor(L);
    return f + smooth(0.2, 0.8, L - f);
  }

  /** Teren i wysokość bez obiektów: wystarczy do minimapy. */
  base(x: number, y: number): { terrain: number; height: number; e: number; m: number } {
    const e = this.elevation(x, y);
    const wl = this.wl;
    if (e < SEA - 0.07) return { terrain: T.DEEP, height: 0, e, m: 0 };
    if (e < SEA) return { terrain: T.SHALLOW, height: 0, e, m: 0 };
    const rv = Math.abs(this.rN.fbm(x / (wl * 1.4), y / (wl * 1.4), 3));
    const rw = 0.012 + 0.006 * (this.dN.noise(x / 40, y / 40) + 1);
    if (rv < rw && e < SEA + 0.2) return { terrain: T.SHALLOW, height: 0, e, m: 1 };
    if (e < SEA + 0.025 || (rv < rw * 1.7 && e < SEA + 0.2)) return { terrain: T.SAND, height: 0, e, m: 0.5 };
    const level = Math.floor((e - SEA - 0.025) / LEVEL);
    if (level >= 5) return { terrain: e > SEA + 0.5 ? T.SNOW : T.ROCK, height: 5, e, m: 0.5 };
    if (level >= 4) return { terrain: T.ROCK, height: 4, e, m: 0.5 };
    const m = this.mN.fbm(x / (wl * 0.7), y / (wl * 0.7), 3) * 0.5 + 0.5 - level * 0.04;
    let terrain: number = T.GRASS;
    if (m < 0.36) terrain = this.dN.noise(x / 18, y / 18) > 0.35 ? T.DIRT : T.DRY;
    else if (m > 0.6) terrain = T.MEADOW;
    else if (this.dN.noise(x / 14, y / 14) > 0.62) terrain = T.DIRT;
    const f = this.fN.fbm(x / 34, y / 34, 3) + (m - 0.5) * 1.1;
    if (f > 0.22 && terrain !== T.DIRT) terrain = T.FOREST;
    return { terrain, height: level, e, m };
  }

  /** Pełny kafelek z obiektami i wyglądem. */
  tile(x: number, y: number): TileSample {
    const b = this.base(x, y);
    const s = this.seedNum;
    const r = hash2(x, y, s);
    let obj: number = O.NONE;
    const t = b.terrain;
    if (t === T.FOREST) {
      if (r < 0.78) obj = b.height >= 2 || hash2(x, y, s + 9) < 0.25 ? O.PINE : O.OAK;
    } else if (t !== T.DEEP && t !== T.SHALLOW && t !== T.SAND && t !== T.ROCK && t !== T.SNOW) {
      const g = this.gN.noise(x / 11, y / 11);
      const st = this.gN.noise(x / 9 + 300, y / 9 - 300);
      const ir = this.gN.noise(x / 10 - 500, y / 10 + 700);
      if (g > 0.83 && r < 0.55 && b.height >= 1) obj = O.GOLD;
      else if (ir > 0.82 && r < 0.55 && b.height >= 1) obj = O.IRON;
      else if (st > 0.8 && r < 0.55 && b.height >= 1) obj = O.STONE;
      else if (t === T.MEADOW && r < 0.03) obj = O.BUSH;
      else if ((t === T.GRASS || t === T.MEADOW) && r < 0.022) obj = O.OAK;
      else if (t === T.DRY && r < 0.006) obj = O.PINE;
    }
    const shade = Math.max(0, Math.min(3, Math.floor((this.dN.noise(x / 9 + 50, y / 9 + 50) + 1) * 2)));
    const variant = Math.floor(hash2(x, y, s + 3) * 4);
    return { terrain: t, height: b.height, obj, look: variant | (shade << 2) };
  }
}
