// Proceduralny generator map. Każdy kafelek liczony jest niezależnie z seeda,
// więc świat można generować leniwie, kawałek po kawałku (chunkami), nawet przy 2048×2048.
import { Simplex } from './noise';
import { REALM_FROM, Realm } from './regions';
import { hash2, hashString } from './rng';
import { O, T } from './terrain';

export type MapType = 'kontynent' | 'wyspy' | 'lad';

export interface MapParams {
  seed: string;
  size: number;
  type: MapType;
  /** Nawia, kraina nieumarłych w środku mapy (Podbój); zapisane w parametrach, bo zmienia teren. */
  nawia?: boolean;
}

/** Gdzie leży Nawia: środek i promień (kafelki), na wielkich mapach cała kraina o numerze `region`. */
export interface NawiaArea { x: number; y: number; r: number; region: number; }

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

const NEIGH4: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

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

  /** Teren i wysokość bez obiektów: wystarczy do minimapy. Woda jest nieprzechodnia poza brodami. */
  base(x: number, y: number): { terrain: number; height: number; e: number; m: number; wood?: boolean } {
    // przy przygotowaniu gry te same kafelki sprawdza się wiele razy (miejsca na osady, legowiska, złoża): pamięć podręczna
    const key = y * 65536 + x;
    const hit = this.baseCache?.get(key);
    if (hit) return hit;
    let b = this.raw(x, y);
    if (b.terrain === T.SHALLOW && (b.m === 1 && this.riverFord(x, y) || this.fordAt(x, y))) b.terrain = T.FORD;
    // trakty na wielkich mapach: przez ląd droga, przez płyciznę bród
    const R = this.params.size >= REALM_FROM ? this.realm : null;
    if (R && R.road(x, y)) {
      const t = b.terrain;
      if (t === T.SHALLOW || t === T.ICE) b = { ...b, terrain: T.FORD };
      else if (t !== T.DEEP && t !== T.ROCK && t !== T.SNOW && t !== T.FORD) b = { ...b, terrain: T.ROAD, wood: false };
    }
    // Nawia: martwa ziemia, w miejscu lasu martwe drzewa
    if (this.params.nawia && this.inNawia(x, y)) {
      const t = b.terrain;
      if (t === T.GRASS || t === T.MEADOW || t === T.DRY || t === T.DIRT || t === T.FOREST || t === T.SNOWFIELD || t === T.SAND)
        b = { ...b, terrain: T.ASH, wood: t === T.FOREST || !!b.wood };
      // pola zgnilizny: plamy grząskiej, cuchnącej mazi (także w miejscu płycizn i brodów)
      const rot = this.kN.noise(x / 8 + 311, y / 8 - 97) + this.dN.noise(x / 3 - 7, y / 3 + 5) * 0.15;
      if (rot > 0.52 && b.height <= 3 && (b.terrain === T.ASH || b.terrain === T.SHALLOW || b.terrain === T.FORD)) b = { ...b, terrain: T.ROT, wood: false };
    }
    if (this.baseCache) { if (this.baseCache.size > 200000) this.baseCache.clear(); this.baseCache.set(key, b); }
    return b;
  }
  private realmData: Realm | null = null;
  /** Krainy i trakty (mapy od 512): liczone raz, przy pierwszym użyciu. */
  get realm(): Realm {
    if (!this.realmData) {
      this.realmData = new Realm(this.params.size, this.seedNum, !!this.params.nawia, (x, y) => {
        const b = this.raw(x, y);
        const t = b.terrain === T.SHALLOW && (b.m === 1 && this.riverFord(x, y) || this.fordAt(x, y)) ? T.FORD : b.terrain;
        return { terrain: t, height: b.height, cold: this.cold(x, y) };
      });
    }
    return this.realmData;
  }
  private nawiaData: NawiaArea | null | undefined;
  /** Nawia: na mapach od 512 kraina najbliżej środka, na mniejszych okrąg wokół lądu w środku mapy. */
  get nawia(): NawiaArea | null {
    if (this.nawiaData !== undefined) return this.nawiaData;
    if (!this.params.nawia) return (this.nawiaData = null);
    const S = this.params.size;
    if (S >= REALM_FROM) {
      const R = this.realm, reg = R.regions.find(r => r.kind === 'nawia');
      if (reg) return (this.nawiaData = { x: reg.x, y: reg.y, r: Math.round(S / (S >= 2048 ? 6 : S >= 1024 ? 4 : 3) * 0.45), region: reg.id });
    }
    // środek: najbliższe środka mapy płaskie miejsce 7×7 na lądzie (tam stanie nekropolia)
    const c = S / 2, dry = (t: number) => t !== T.DEEP && t !== T.SHALLOW && t !== T.ROCK && t !== T.SNOW && t !== T.ICE;
    let fallback: [number, number] | null = null;
    for (let d = 0; d < S / 4; d += 2) for (let k = 0; k < Math.max(1, d * 2); k++) {
      const a = (k / Math.max(1, d * 2)) * Math.PI * 2, x = Math.round(c + Math.cos(a) * d), y = Math.round(c + Math.sin(a) * d);
      const b = this.raw(x, y);
      if (!dry(b.terrain) || b.height > 3) continue;
      fallback ??= [x, y];
      let flat = true;
      for (let dy = -3; dy <= 3 && flat; dy++) for (let dx = -3; dx <= 3 && flat; dx++) { const q = this.raw(x + dx, y + dy); flat = dry(q.terrain) && q.height === b.height; }
      if (flat) return (this.nawiaData = { x, y, r: S <= 128 ? 11 : S <= 256 ? 18 : 26, region: -1 });
    }
    return (this.nawiaData = fallback ? { x: fallback[0], y: fallback[1], r: S <= 128 ? 11 : S <= 256 ? 18 : 26, region: -1 } : null);
  }
  /** Czy kafelek leży w Nawii (pad: dodatkowy margines w kafelkach, tylko dla okręgu i do odsuwania osad). */
  inNawia(x: number, y: number, pad = 0): boolean {
    const N = this.nawia;
    if (!N) return false;
    if (N.region >= 0) {
      const R = this.realm;
      if (!pad) return R.regionAt(x, y).id === N.region;
      for (const [dx, dy] of [[0, 0], [pad, 0], [-pad, 0], [0, pad], [0, -pad]]) if (R.regionAt(x + dx, y + dy).id === N.region) return true;
      return false;
    }
    return Math.hypot(x - N.x, y - N.y) + this.dN.noise(x / 9 + 17, y / 9 - 41) * 3 < N.r + pad;
  }
  /** Pamięć podręczna base() (tylko w czasie przygotowania gry; potem zwalniana). */
  private baseCache: Map<number, { terrain: number; height: number; e: number; m: number; wood?: boolean }> | null = new Map();
  /** Koniec przygotowań: zwalnia pamięć podręczną kafelków. */
  dropCache() { this.baseCache = null; }

  /** Brody na rzekach co kawałek (plamy szumu kilka kafelków szerokie, więc przecinają koryto). */
  private riverFord(x: number, y: number): boolean {
    return this.dN.noise(x / 7 + 913, y / 7 - 371) > 0.5;
  }

  private fordGrid: Uint8Array | null = null;
  private fordStep = 1;
  private fordN = 1;
  private fordAt(x: number, y: number): boolean {
    const g = this.fords(), n = this.fordN, s = this.fordStep;
    return g[Math.min(n - 1, Math.floor(y / s)) * n + Math.min(n - 1, Math.floor(x / s))] === 1;
  }

  /**
   * Siatka brodów gwarantujących, że każdy większy kawałek lądu da się osiągnąć pieszo: od największego lądu
   * szukamy najtańszych przejść przez płycizny (0-1 BFS) do pozostałych lądów i zamieniamy je w brody.
   * Liczone raz na mapę, na siatce najwyżej 512×512 (na większych mapach komórka ma kilka kafelków).
   */
  private fords(): Uint8Array {
    if (this.fordGrid) return this.fordGrid;
    const size = this.params.size, s = Math.max(1, Math.ceil(size / 512)), n = Math.ceil(size / s);
    this.fordStep = s; this.fordN = n;
    const N = n * n, grid = new Uint8Array(N);
    this.fordGrid = grid;
    // 0 ląd (z brodami rzecznymi), 1 płycizna, 2 nieprzechodnie (głęboka woda, skały, śnieg)
    const cls = new Uint8Array(N), wet = new Uint8Array(N);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = Math.min(size - 1, i * s + (s >> 1)), y = Math.min(size - 1, j * s + (s >> 1));
      const b = this.raw(x, y), t = b.terrain;
      cls[j * n + i] = t === T.SHALLOW ? (b.m === 1 && this.riverFord(x, y) ? 0 : 1) : t === T.DEEP || t === T.ROCK || t === T.SNOW ? 2 : 0;
      wet[j * n + i] = t === T.SHALLOW || t === T.DEEP || t === T.ICE ? 1 : 0;
    }
    // przy pełnej rozdzielczości uwzględniamy też strome zbocza (jak World.canStep: najwyżej 1 poziom na kafelek)
    let hgt: Float32Array | null = null;
    if (s === 1) {
      const W = n + 1, cor = new Float32Array(W * W);
      const wetAt = (x: number, y: number) => x < 0 || y < 0 || x >= n || y >= n || wet[y * n + x] === 1;
      for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
        cor[y * W + x] = wetAt(x - 1, y - 1) || wetAt(x, y - 1) || wetAt(x - 1, y) || wetAt(x, y) ? 0 : this.cornerLevel(x, y);
      }
      hgt = new Float32Array(N);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) hgt[y * n + x] = (cor[y * W + x] + cor[y * W + x + 1] + cor[(y + 1) * W + x] + cor[(y + 1) * W + x + 1]) / 4;
    }
    const step = (a: number, b: number) => !hgt || Math.abs(hgt[a] - hgt[b]) <= 1;
    // spójne kawałki lądu
    const comp = new Int32Array(N).fill(-1), sizes: number[] = [], stack: number[] = [];
    for (let k = 0; k < N; k++) {
      if (cls[k] !== 0 || comp[k] >= 0) continue;
      const id = sizes.length; let cnt = 0;
      comp[k] = id; stack.push(k);
      while (stack.length) {
        const c = stack.pop()!; cnt++;
        const cx = c % n, cy = (c - cx) / n;
        for (const [dx, dy] of NEIGH4) {
          const x = cx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= n || y >= n) continue;
          const q = y * n + x;
          if (cls[q] === 0 && comp[q] < 0 && step(c, q)) { comp[q] = id; stack.push(q); }
        }
      }
      sizes.push(cnt);
    }
    if (sizes.length < 2) return grid;
    let main = 0;
    for (let c = 1; c < sizes.length; c++) if (sizes[c] > sizes[main]) main = c;
    // 0-1 BFS od największego lądu: ląd kosztuje 0, płycizna 1
    const dist = new Int32Array(N).fill(0x7fffffff), parent = new Int32Array(N).fill(-1);
    const dq = new Int32Array(N * 2 + 2); let head = N + 1, tail = N + 1;
    for (let k = 0; k < N; k++) if (comp[k] === main) { dist[k] = 0; dq[tail++] = k; }
    while (head < tail) {
      const c = dq[head++], cx = c % n, cy = (c - cx) / n;
      for (const [dx, dy] of NEIGH4) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= n || y >= n) continue;
        const q = y * n + x, w = cls[q];
        if (w === 2 || !step(c, q)) continue;
        const d = dist[c] + w;
        if (d >= dist[q]) continue;
        dist[q] = d; parent[q] = c;
        if (w === 0) dq[--head] = q; else dq[tail++] = q;
      }
    }
    // do każdego większego lądu prowadzi najkrótsze przejście; jego płycizny stają się brodem
    const minCells = Math.max(4, Math.round(80 / (s * s)));
    const best = new Int32Array(sizes.length).fill(-1);
    for (let k = 0; k < N; k++) {
      const c = comp[k];
      if (c < 0 || c === main || sizes[c] < minCells || dist[k] === 0x7fffffff) continue;
      if (best[c] < 0 || dist[k] < dist[best[c]]) best[c] = k;
    }
    for (let c = 0; c < sizes.length; c++) {
      for (let k = best[c]; k >= 0 && dist[k] > 0; k = parent[k]) {
        if (cls[k] !== 1) continue;
        grid[k] = 1;
        // bród szeroki na trzy kafelki
        const cx = k % n, cy = (k - cx) / n;
        for (const [dx, dy] of NEIGH4) {
          const x = cx + dx, y = cy + dy;
          if (x >= 0 && y >= 0 && x < n && y < n && cls[y * n + x] === 1) grid[y * n + x] = 1;
        }
      }
    }
    return grid;
  }

  /**
   * Mroźna północ: górny róg mapy (małe x + y) pod śniegiem, z postrzępioną granicą.
   * Dodatnie wartości to śnieg; powyżej 1.4 zamarza też głęboka woda (pak lodowy).
   */
  cold(x: number, y: number): number {
    const S = this.params.size, edge = this.params.type === 'lad' ? 0.42 : 0.56;
    return (S * edge - (x + y)) / (S * 0.08) + this.dN.noise(x / 23 + 71, y / 23 - 29) * 0.7;
  }

  /** Teren przed wyznaczeniem brodów, z mroźną północą. */
  private raw(x: number, y: number): { terrain: number; height: number; e: number; m: number; wood?: boolean } {
    const b = this.warm(x, y), c = this.cold(x, y);
    if (c <= 0) return b;
    const t = b.terrain;
    if (t === T.SHALLOW || (t === T.DEEP && c > 1.4)) return { ...b, terrain: T.ICE, m: 0 };
    if (t === T.SAND || t === T.GRASS || t === T.MEADOW || t === T.DRY || t === T.DIRT) return { ...b, terrain: T.SNOWFIELD };
    if (t === T.FOREST) return { ...b, terrain: T.SNOWFIELD, wood: true };
    return b;
  }

  private warm(x: number, y: number): { terrain: number; height: number; e: number; m: number } {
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
    if (t === T.DEEP || t === T.SHALLOW) {
      // ławice ryb: plamy w głębszej wodzie z dala od lądu (nie w wąskich rzekach)
      const f = this.gN.noise(x / 13 + 900, y / 13 - 400);
      if (f > 0.62 && b.m !== 1 && b.e < SEA - 0.03 && r < 0.3) obj = O.FISH;
    } else if (t === T.FOREST) {
      if (r < 0.78) obj = b.height >= 2 || hash2(x, y, s + 9) < 0.25 ? O.PINE : O.OAK;
    } else if (t === T.SNOWFIELD) {
      // tajga: gęste świerki tam, gdzie był las, pojedyncze na śniegu, trochę kamienia i żelaza
      const st = this.gN.noise(x / 9 + 300, y / 9 - 300), ir = this.gN.noise(x / 10 - 500, y / 10 + 700);
      if (b.wood) { if (r < 0.72) obj = O.SPRUCE; }
      else if (ir > 0.8 && r < 0.55 && b.height >= 1) obj = O.IRON;
      else if (st > 0.8 && r < 0.55 && b.height >= 1) obj = O.STONE;
      else if (r < 0.035) obj = O.SPRUCE;
    } else if (t === T.ASH) {
      // Nawia: martwe drzewa, a w ziemi więcej złota (skarby umarłych) i żelaza
      const g = this.gN.noise(x / 11, y / 11), ir = this.gN.noise(x / 10 - 500, y / 10 + 700);
      if (b.wood) { if (r < 0.42) obj = O.DEAD; }
      else if (g > 0.72 && r < 0.6 && b.height >= 1) obj = O.GOLD;
      else if (ir > 0.75 && r < 0.55 && b.height >= 1) obj = O.IRON;
      else if (r < 0.03) obj = O.DEAD;
    } else if (t !== T.DEEP && t !== T.SHALLOW && t !== T.FORD && t !== T.SAND && t !== T.ROCK && t !== T.SNOW && t !== T.ICE && t !== T.ROAD) {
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
