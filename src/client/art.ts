// Tekstury terenu dla renderera WebGL: dla każdego typu terenu jedna bezszwowa tekstura 256×256
// (widok z góry, obejmuje 2×2 kafelki). Shader nakłada je na łagodną powierzchnię, miesza na granicach i oświetla.
// Docelowo można je podmienić na ręcznie malowane tekstury o tym samym rozmiarze.
import { hash2 } from '../sim/rng';
import { T, TERRAIN_COUNT } from '../sim/terrain';

type RGB = [number, number, number];
interface Pal { base: RGB; dark: RGB; light: RGB; }

export const PALETTE: Pal[] = [];
PALETTE[T.DEEP] = { base: [40, 86, 112], dark: [30, 70, 96], light: [86, 138, 158] };
PALETTE[T.SHALLOW] = { base: [74, 134, 144], dark: [60, 116, 128], light: [130, 182, 182] };
PALETTE[T.SAND] = { base: [212, 188, 132], dark: [184, 158, 104], light: [234, 214, 166] };
// barwy jak w Tzarze: oliwkowa, lekko przyprószona trawa zamiast jaskrawej zieleni
PALETTE[T.GRASS] = { base: [104, 126, 60], dark: [70, 90, 40], light: [142, 154, 84] };
PALETTE[T.MEADOW] = { base: [88, 118, 50], dark: [60, 88, 36], light: [124, 146, 70] };
PALETTE[T.DRY] = { base: [160, 144, 92], dark: [126, 110, 68], light: [188, 172, 116] };
PALETTE[T.DIRT] = { base: [128, 100, 68], dark: [96, 74, 50], light: [160, 130, 94] };
PALETTE[T.FOREST] = { base: [66, 84, 42], dark: [46, 62, 32], light: [118, 96, 54] };
PALETTE[T.ROCK] = { base: [126, 118, 106], dark: [90, 84, 76], light: [164, 156, 142] };
PALETTE[T.SNOW] = { base: [226, 230, 234], dark: [190, 202, 216], light: [248, 250, 252] };
PALETTE[T.FORD] = { base: [150, 150, 124], dark: [104, 120, 112], light: [196, 190, 160] };
PALETTE[T.SNOWFIELD] = { base: [222, 228, 234], dark: [176, 192, 212], light: [246, 248, 252] };
PALETTE[T.ICE] = { base: [168, 204, 222], dark: [124, 168, 196], light: [222, 240, 248] };
PALETTE[T.ASH] = { base: [98, 92, 98], dark: [64, 60, 68], light: [138, 130, 132] };
PALETTE[T.ROT] = { base: [70, 72, 44], dark: [44, 46, 28], light: [112, 128, 58] };
PALETTE[T.ROAD] = { base: [178, 156, 118], dark: [128, 110, 84], light: [208, 192, 160] };

export const TEX_SIZE = 256;

/** Bezszwowy szum wartości: okres P komórek na całą teksturę. */
function tileNoise(seed: number) {
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number, P: number): number => {
    const fx = x * P, fy = y * P, ix = Math.floor(fx), iy = Math.floor(fy), u = s(fx - ix), v = s(fy - iy);
    const h = (a: number, b: number) => hash2(((a % P) + P) % P, ((b % P) + P) % P, seed + P * 131);
    const top = h(ix, iy) * (1 - u) + h(ix + 1, iy) * u, bot = h(ix, iy + 1) * (1 - u) + h(ix + 1, iy + 1) * u;
    return top * (1 - v) + bot * v;
  };
}

function paint(t: number): Uint8ClampedArray {
  const N = TEX_SIZE, d = new Uint8ClampedArray(N * N * 4), pal = PALETTE[t];
  const n = tileNoise(1000 + t * 17);
  const fbm = (x: number, y: number, ps: number[]) => { let a = 1, s = 0, nn = 0; for (const p of ps) { s += a * n(x, y, p); nn += a; a *= 0.55; } return s / nn; };
  const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const water = t === T.DEEP || t === T.SHALLOW;
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    const x = px / N, y = py / N;
    const big = fbm(x, y, [4, 8, 16]), mid = fbm(x, y, [16, 32]), fine = n(x, y, 64);
    let c: RGB = pal.base;
    // ziarno: losowy szum co piksel daje fakturę zbliżoną do fotograficznych tekstur z RTS-ów z tamtych lat
    const grain = hash2(px, py, 4242 + t) - 0.5;
    let k = 1 + (big - 0.5) * 0.2 + (mid - 0.5) * 0.14 + (fine - 0.5) * 0.1 + grain * (water ? 0.03 : 0.11);
    if (water) {
      const wave = Math.sin((x + y) * Math.PI * 2 * 6 + big * 9) * 0.5 + 0.5;
      if (wave > 0.82) c = mix(c, pal.light, (wave - 0.82) * 3.5);
      else if (mid < 0.35) c = mix(c, pal.dark, 0.5);
    } else if (t === T.ROCK || t === T.SNOW) {
      const crack = Math.abs(fbm(x, y, [8, 16, 32]) - 0.5);
      const blocks = Math.abs(fbm(x * 1.7, y, [4, 8]) - 0.5);
      if (crack < 0.03 || blocks < 0.012) c = mix(pal.dark, [60, 56, 50], 0.4);
      else if (mid > 0.6) c = mix(c, pal.light, 0.6);
      else if (big < 0.42) c = mix(c, pal.dark, 0.45);
      k += (fine - 0.5) * 0.12;
    } else if (t === T.FORD) {
      // bród: żwir i kamienie prześwitujące przez cienką warstwę wody
      if (mid < 0.42) c = mix(c, [92, 140, 146], 0.55);
      else if (fine > 0.7) c = mix(c, pal.light, 0.4);
    } else if (t === T.SNOWFIELD) {
      // zaspy: łagodne niebieskawe cienie, ślady i iskrzenie
      const drift = Math.sin((x * 2 + y) * Math.PI * 2 * 3 + big * 8) * 0.5 + 0.5;
      if (drift > 0.7) c = mix(c, pal.dark, (drift - 0.7) * 1.6);
      else if (mid > 0.6) c = mix(c, pal.light, 0.5);
      if (big < 0.36) c = mix(c, [150, 160, 150], Math.min(0.3, (0.36 - big) * 3));
      k = 1 + (k - 1) * 0.5;
    } else if (t === T.ICE) {
      // lód: gładka tafla z pęknięciami i jaśniejszymi smugami
      const crack = Math.abs(fbm(x, y, [6, 12, 24]) - 0.5);
      if (crack < 0.018) c = mix(c, pal.light, 0.8);
      else if (Math.sin((x - y) * Math.PI * 2 * 4 + mid * 5) > 0.9) c = mix(c, pal.light, 0.4);
      else if (big < 0.4) c = mix(c, pal.dark, 0.35);
      k = 1 + (k - 1) * 0.4;
    } else if (t === T.ASH) {
      // martwa ziemia: popiół, spękania i zielonkawe plamy zgnilizny
      const crack = Math.abs(fbm(x, y, [8, 16, 32]) - 0.5);
      if (crack < 0.02) c = mix(pal.dark, [30, 28, 34], 0.5);
      else if (big < 0.38) c = mix(c, [84, 104, 80], 0.35);
      else if (mid > 0.62) c = mix(c, pal.light, 0.3);
    } else if (t === T.ROT) {
      // zgnilizna: lepka, zielonobrunatna maź z bąblami i jaśniejszymi smugami
      const swirl = Math.sin((x * 2 - y) * Math.PI * 2 * 3 + big * 7) * 0.5 + 0.5;
      if (swirl > 0.8) c = mix(c, pal.light, (swirl - 0.8) * 2.5);
      else if (mid < 0.38) c = mix(c, [58, 42, 30], 0.45);
      const bub = n(x, y, 48);
      if (bub > 0.78) c = mix(c, [170, 196, 96], 0.55);
    } else if (t === T.ROAD) {
      // ubity trakt: koleiny wzdłuż i wydeptany środek
      const rut = Math.abs(((x + y) * 4) % 1 - 0.5);
      if (rut < 0.06) c = mix(c, pal.dark, 0.5);
      else if (mid > 0.6) c = mix(c, pal.light, 0.35);
    } else if (t === T.SAND) {
      const ripple = Math.sin((x * 3 + y) * Math.PI * 2 * 9 + big * 6);
      if (ripple > 0.85) c = mix(c, pal.light, 0.5);
      if (fine > 0.8) c = mix(c, pal.dark, 0.4);
    } else {
      if (mid > 0.62) c = mix(c, pal.light, 0.35);
      else if (mid < 0.36) c = mix(c, pal.dark, 0.4);
      if (t === T.DIRT && big < 0.42) c = mix(c, PALETTE[T.DRY].base, 0.3);
      // prześwity ziemi w trawie i runie
      if ((t === T.GRASS || t === T.FOREST || t === T.DRY) && big < 0.36) c = mix(c, PALETTE[T.DIRT].base, Math.min(0.55, (0.36 - big) * 5));
    }
    const i = (py * N + px) * 4;
    d[i] = c[0] * k; d[i + 1] = c[1] * k; d[i + 2] = c[2] * k; d[i + 3] = 255;
  }
  const put = (x: number, y: number, c: RGB, a = 1) => {
    const i = ((((y % N) + N) % N) * N + (((x % N) + N) % N)) * 4;
    d[i] += (c[0] - d[i]) * a; d[i + 1] += (c[1] - d[i + 1]) * a; d[i + 2] += (c[2] - d[i + 2]) * a;
  };
  const rnd = (k: number) => hash2(k, t, 777);
  // źdźbła trawy, kwiaty, liście, kamyki: drobne szczegóły, które przy zbliżeniu dają fakturę
  if (t === T.GRASS || t === T.MEADOW || t === T.DRY || t === T.FOREST) {
    const count = t === T.DRY ? 900 : t === T.FOREST ? 900 : 2600;
    for (let b = 0; b < count; b++) {
      const x = Math.floor(rnd(b * 3) * N), y = Math.floor(rnd(b * 3 + 1) * N);
      const len = 3 + Math.floor(rnd(b * 3 + 2) * 5), light = rnd(b * 7) > 0.5;
      const c = light ? pal.light : pal.dark, lean = rnd(b * 11) > 0.5 ? 1 : -1;
      for (let s = 0; s < len; s++) put(x + Math.floor(s * 0.35) * lean, y - s, c, 0.75);
    }
  }
  if (t === T.MEADOW || t === T.GRASS) {
    const flowers = t === T.MEADOW ? 90 : 25;
    for (let f = 0; f < flowers; f++) {
      const x = Math.floor(rnd(5000 + f) * N), y = Math.floor(rnd(6000 + f) * N);
      const c: RGB = rnd(7000 + f) > 0.6 ? [236, 232, 220] : rnd(7100 + f) > 0.5 ? [232, 204, 84] : [176, 120, 196];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) put(x + dx, y + dy, c, dx || dy ? 0.6 : 1);
    }
  }
  if (t === T.FOREST) {
    for (let f = 0; f < 260; f++) {
      const x = Math.floor(rnd(8000 + f) * N), y = Math.floor(rnd(9000 + f) * N);
      const c: RGB = rnd(9500 + f) > 0.5 ? [128, 98, 52] : [104, 80, 44];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) < 3) put(x + dx, y + dy, c, 0.7);
    }
  }
  if (t === T.DIRT || t === T.DRY || t === T.SAND || t === T.FORD || t === T.ROAD) {
    const pebbles = t === T.SAND ? 40 : t === T.FORD ? 220 : t === T.ROAD ? 160 : 120;
    for (let f = 0; f < pebbles; f++) {
      const x = Math.floor(rnd(10000 + f) * N), y = Math.floor(rnd(11000 + f) * N), r = 1 + Math.floor(rnd(12000 + f) * 2);
      for (let dy = -r; dy <= r; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) {
        if ((dx * dx) / ((r + 1) * (r + 1)) + (dy * dy) / (r * r) > 1) continue;
        put(x + dx, y + dy, dy < 0 && dx < 0 ? [176, 164, 146] : [118, 108, 96], 0.85);
      }
    }
  }
  return d;
}

/** Wszystkie warstwy jako jedna tablica RGBA (warstwa = typ terenu). */
export function buildTerrainTextures(): Uint8Array {
  const N = TEX_SIZE, out = new Uint8Array(N * N * 4 * TERRAIN_COUNT);
  for (let t = 0; t < TERRAIN_COUNT; t++) out.set(paint(t), t * N * N * 4);
  return out;
}
