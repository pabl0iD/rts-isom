// Proceduralnie malowane tekstury terenu: ciepła, "malarska" paleta w duchu klasycznych RTS-ów z 2000 r.
// W docelowej wersji zastąpią je prerenderowane grafiki; interfejs (tekstura na typ, wariant i odcień) zostaje.
import { Simplex } from '../sim/noise';
import { hash2 } from '../sim/rng';
import { T, TERRAIN_COUNT } from '../sim/terrain';
import { ART, HH, HW, TH, TW } from './iso';

type RGB = [number, number, number];
interface Pal { base: RGB; dark: RGB; light: RGB; }

export const PALETTE: Pal[] = [];
PALETTE[T.DEEP] = { base: [40, 86, 112], dark: [30, 70, 96], light: [78, 128, 150] };
PALETTE[T.SHALLOW] = { base: [74, 134, 144], dark: [60, 116, 128], light: [124, 176, 178] };
PALETTE[T.SAND] = { base: [212, 188, 132], dark: [184, 158, 104], light: [232, 212, 162] };
PALETTE[T.GRASS] = { base: [110, 140, 60], dark: [84, 112, 44], light: [140, 166, 74] };
PALETTE[T.MEADOW] = { base: [90, 132, 52], dark: [68, 108, 40], light: [120, 158, 64] };
PALETTE[T.DRY] = { base: [166, 150, 92], dark: [140, 124, 72], light: [188, 172, 110] };
PALETTE[T.DIRT] = { base: [136, 104, 68], dark: [110, 82, 52], light: [160, 128, 88] };
PALETTE[T.FOREST] = { base: [74, 98, 46], dark: [56, 78, 36], light: [122, 100, 52] };
PALETTE[T.ROCK] = { base: [126, 118, 106], dark: [98, 92, 82], light: [158, 150, 136] };
PALETTE[T.SNOW] = { base: [226, 230, 234], dark: [196, 206, 218], light: [246, 248, 250] };

/** Kolory ścian uskoku: [lewa, prawa, prążek]. */
export function cliffColors(t: number): [string, string, string] {
  if (t === T.ROCK || t === T.SNOW) return ['#8c8478', '#6a6357', '#5a544a'];
  if (t === T.SAND) return ['#c2a774', '#9f8656', '#8a7248'];
  return ['#8f6d47', '#6b5034', '#5b432b'];
}

const CW = (TW + 2) * ART, CH = (TH + 2) * ART;

function newCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

/** Dla piksela tekstury zwraca współrzędne wewnątrz kafelka (u, v ∈ [0,1]) albo null poza rombem. */
function local(px: number, py: number): [number, number, number, number] | null {
  const lx = px / ART - 1 - HW, ly = py / ART - 1;
  // romb poszerzony o 1 px, żeby sąsiednie kafelki zachodziły na siebie bez szczelin
  if (Math.abs(lx) / (HW + 1.2) + Math.abs(ly - HH) / (HH + 0.6) > 1) return null;
  const u = (lx / HW + ly / HH) / 2, v = (ly / HH - lx / HW) / 2;
  return [u, v, lx, ly];
}

const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function paintTile(t: number, shade: number, variant: number, noise: Simplex): HTMLCanvasElement {
  const [c, ctx] = newCanvas(CW, CH);
  const img = ctx.createImageData(CW, CH);
  const d = img.data;
  const pal = PALETTE[t];
  const sf = (shade - 1.5) * 0.045;
  const seed = t * 977 + shade * 131 + variant * 17;
  const ox = variant * 31.7, oy = shade * 13.1;
  for (let py = 0; py < CH; py++) {
    for (let px = 0; px < CW; px++) {
      const l = local(px, py);
      if (!l) continue;
      const [, , lx, ly] = l;
      const n1 = noise.noise((lx + ox) * 0.07, (ly * 2 + oy) * 0.07);
      const n2 = noise.noise((lx - ox) * 0.22, (ly * 2 - oy) * 0.22);
      const r = hash2(px, py, seed);
      let col: RGB = pal.base;
      let k = 1 + sf + n1 * 0.06 + n2 * 0.035;
      if (t === T.DEEP || t === T.SHALLOW) {
        const wave = Math.sin(ly * 1.25 + n1 * 3 + variant * 1.57 + lx * 0.08);
        if (wave > 0.86) col = mix(col, pal.light, (wave - 0.86) * 5);
        else if (wave < -0.9) col = mix(col, pal.dark, 0.6);
      } else if (t === T.ROCK || t === T.SNOW) {
        const crack = Math.abs(noise.noise(lx * 0.12 + ox, ly * 0.24 + oy));
        if (crack < 0.05) col = pal.dark;
        else if (n2 > 0.45) col = mix(col, pal.light, 0.6);
        k += (lx < 0 ? 0.04 : -0.03);
      } else {
        if (r < 0.07) col = pal.dark;
        else if (r > 0.95) col = pal.light;
        else if (n2 > 0.5) col = mix(col, pal.light, 0.35);
        else if (n2 < -0.5) col = mix(col, pal.dark, 0.4);
        if (t === T.MEADOW && r > 0.993) col = hash2(px, py, seed + 1) > 0.5 ? [226, 204, 92] : [236, 232, 222];
        if (t === T.FOREST && r > 0.985) col = [132, 102, 54];
      }
      const i = (py * CW + px) * 4;
      d[i] = col[0] * k; d[i + 1] = col[1] * k; d[i + 2] = col[2] * k; d[i + 3] = 255;
    }
  }
  // źdźbła trawy: krótkie pionowe kreski
  if (t === T.GRASS || t === T.MEADOW || t === T.DRY || t === T.FOREST) {
    const count = t === T.DRY ? 26 : 60;
    for (let n = 0; n < count; n++) {
      const px = Math.floor(hash2(n, variant, seed + 5) * CW), py = Math.floor(hash2(n, shade, seed + 7) * CH);
      const light = hash2(n, 3, seed) > 0.55;
      const col = light ? pal.light : pal.dark;
      for (let k = 0; k < 3 * ART; k++) {
        const yy = py - k;
        if (yy < 0 || !local(px, yy)) break;
        const i = (yy * CW + px) * 4;
        d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2];
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Nakładka przejścia: kolor terenu t zanikający od wskazanej krawędzi kafelka. */
function paintEdge(src: HTMLCanvasElement, edge: number, noise: Simplex, shadow: boolean): HTMLCanvasElement {
  const [c, ctx] = newCanvas(CW, CH);
  const sd = src.getContext('2d')!.getImageData(0, 0, CW, CH).data;
  const img = ctx.createImageData(CW, CH);
  const d = img.data;
  for (let py = 0; py < CH; py++) {
    for (let px = 0; px < CW; px++) {
      const l = local(px, py);
      if (!l) continue;
      const [u, v, lx, ly] = l;
      const dist = edge === 0 ? 1 - u : edge === 1 ? 1 - v : edge === 2 ? u : v;
      const i = (py * CW + px) * 4;
      if (shadow) {
        const a = Math.max(0, 1 - dist / 0.5);
        d[i] = 20; d[i + 1] = 14; d[i + 2] = 8; d[i + 3] = a * a * 120;
      } else {
        const jitter = noise.noise(lx * 0.16 + edge * 9, ly * 0.32) * 0.13 + noise.noise(lx * 0.5, ly) * 0.05;
        let a = Math.max(0, Math.min(1, (0.42 - dist + jitter) / 0.42));
        a = Math.pow(a, 1.25);
        d[i] = sd[i]; d[i + 1] = sd[i + 1]; d[i + 2] = sd[i + 2]; d[i + 3] = a * 240;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export interface TileArt {
  /** tiles[terrain][shade * 4 + variant] */
  tiles: HTMLCanvasElement[][];
  /** edges[terrain][edge]: 0 = +x (prawy dół), 1 = +y (lewy dół), 2 = −x (lewa góra), 3 = −y (prawa góra) */
  edges: HTMLCanvasElement[][];
  /** Cień pod wyższym sąsiadem z tyłu: [2] = od −x, [3] = od −y. */
  shadows: HTMLCanvasElement[];
  /** Średni kolor terenu na minimapę. */
  mini: RGB[];
}

export function buildTileArt(): TileArt {
  const noise = new Simplex(1234);
  const tiles: HTMLCanvasElement[][] = [];
  const edges: HTMLCanvasElement[][] = [];
  for (let t = 0; t < TERRAIN_COUNT; t++) {
    tiles[t] = [];
    for (let s = 0; s < 4; s++) for (let v = 0; v < 4; v++) tiles[t][s * 4 + v] = paintTile(t, s, v, noise);
    edges[t] = [0, 1, 2, 3].map(e => paintEdge(tiles[t][5], e, noise, false));
  }
  const shadows = [0, 1, 2, 3].map(e => paintEdge(tiles[0][0], e, noise, true));
  const mini = PALETTE.map(p => p.base);
  return { tiles, edges, shadows, mini };
}

export const TEX_W = TW + 2;
export const TEX_H = TH + 2;
