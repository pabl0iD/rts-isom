// 0.69.1: zagroda rysowana warstwami. Gotowy obraz zagrody (płot, stóg, koryto i rekwizyty z modeli 3D) był sortowany
// jednym kluczem głębi, więc zwierzęta i ludzie przy płocie „przenikali” przez niego: tylny płot zasłaniał stojących
// w środku, a idący obok raz byli przed całym płotem, raz za nim. Teraz obraz dzielimy na podłoże (pod jednostkami)
// i kawałki płotu oraz rekwizyty, każdy z własną głębią według swojego środka (jak scenki turnieju).
// Kształty kawałków liczymy z tej samej geometrii, z której narzędzie tools/sprites/page.ts (makePen) robi model.
import { HH, HW } from './iso';
import type { Sprite } from './sprites';

/** Pionowe piksele na jednostkę wysokości modelu (jak VPX w tools/sprites/page.ts). */
const VPX = (64 / Math.SQRT2) * Math.cos(Math.PI / 6);

/** Punkt modelu (X wzdłuż kafelków x, Z wzdłuż y, Y w górę) w pikselach względem kotwicy obrazu. */
const proj = (X: number, Y: number, Z: number): [number, number] => [(X - Z) * HW, (X + Z) * HH - Y * VPX];

/** Otoczka wypukła (łańcuch monotoniczny): wszystkie wielokąty mają ten sam obieg, więc ich suma przy wypełnianiu to suma pól. */
function hull(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [], hi: [number, number][] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}

/** Wielokąt wypukły odsunięty na zewnątrz o d pikseli (krawędzie wygładzone w obrazie też trafiają do kawałka). */
function grow(poly: [number, number][], d: number): [number, number][] {
  const n = poly.length;
  let cx = 0, cy = 0;
  for (const [x, y] of poly) { cx += x / n; cy += y / n; }
  const normal = (a: [number, number], b: [number, number]): [number, number] => {
    let nx = b[1] - a[1], ny = a[0] - b[0];
    const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    // na zewnątrz: od środka ciężkości
    if ((a[0] - cx) * nx + (a[1] - cy) * ny < 0) { nx = -nx; ny = -ny; }
    return [nx, ny];
  };
  return poly.map((p, i) => {
    const n1 = normal(poly[(i + n - 1) % n], p), n2 = normal(p, poly[(i + 1) % n]);
    const k = d / Math.max(0.3, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [p[0] + (n1[0] + n2[0]) * k, p[1] + (n1[1] + n2[1]) * k];
  });
}

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
  const pts: [number, number][] = [];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) pts.push(proj(x, y, z));
  return hull(pts);
};
/** Bryła obrotowa: pierścienie [wysokość, promień] wokół (x, z). */
const solid = (x: number, z: number, rings: [number, number][]) => {
  const pts: [number, number][] = [];
  for (const [y, r] of rings) for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; pts.push(proj(x + Math.cos(a) * r, y, z + Math.sin(a) * r)); }
  return hull(pts);
};

/** Kawałek zagrody: wielokąty (px względem kotwicy) i środek w kafelkach zagrody (do głębi). */
interface PartShape { polys: [number, number][][]; cx: number; cy: number; }

/** Kawałki zagrody 3×3: poprzeczki po pół przęsła, 16 słupków, stóg, koryto i trzy rekwizyty. */
const SHAPES: PartShape[] = (() => {
  const L = 0.1, R = 2.9, T = 0.035, out: PartShape[] = [];
  const v = [0, 1, 2, 3, 4].map(i => L + (R - L) * i / 4);
  const RAILS: [number, number][] = [[0.135, 0.185], [0.275, 0.325]];
  // bok: wzdłuż X (przy stałym Z = c) albo wzdłuż Z (przy stałym X = c); front od widza ma furtkę między 1.2 a 1.8
  const sides: { alongX: boolean; c: number; gaps: [number, number][] }[] = [
    { alongX: true, c: L, gaps: [] }, { alongX: false, c: L, gaps: [] }, { alongX: false, c: R, gaps: [] }, { alongX: true, c: R, gaps: [[1.2, 1.8]] },
  ];
  // poprzeczki: kawałki po pół przęsła (krótkie kawałki dają poprawną kolejność także tuż przy płocie)
  for (const s of sides) for (let i = 0; i < 8; i++) {
    const a = L + (R - L) * i / 8, b = L + (R - L) * (i + 1) / 8, polys: [number, number][][] = [];
    let segs: [number, number][] = [[a, b]];
    for (const [g0, g1] of s.gaps) segs = segs.flatMap(([p, q]) => (q <= g0 || p >= g1 ? [[p, q]] : [[p, Math.min(q, g0)], [Math.max(p, g1), q]].filter(([x, y]) => y - x > 1e-6)) as [number, number][]);
    for (const [p, q] of segs) for (const [y0, y1] of RAILS) polys.push(s.alongX ? box(p, q, y0, y1, s.c - 0.02, s.c + 0.02) : box(s.c - 0.02, s.c + 0.02, y0, y1, p, q));
    if (!polys.length) continue;
    const m = (a + b) / 2;
    out.push({ polys, cx: s.alongX ? m : s.c, cy: s.alongX ? s.c : m });
  }
  // słupki (16, narożne raz), każdy osobno
  const posts = new Set<string>();
  for (const s of sides) for (const pv of v) {
    const [x, z] = s.alongX ? [pv, s.c] : [s.c, pv], key = `${x.toFixed(2)},${z.toFixed(2)}`;
    if (posts.has(key)) continue;
    posts.add(key);
    out.push({ polys: [box(x - T, x + T, 0, 0.42, z - T, z + T)], cx: x, cy: z });
  }
  // stóg siana (walec i stożek), koryto (prostopadłościan) i rekwizyty z modeli (beczka, worek, wiadro: walec nieco węższy
  // od modelu, żeby nie zabrać z obrazu ziemi dookoła)
  out.push({ polys: [solid(0.55, 0.55, [[0, 0.34], [0.36, 0.28]]), solid(0.55, 0.55, [[0.36, 0.3], [0.56, 0.001]])], cx: 0.55, cy: 0.55 });
  out.push({ polys: [box(1.9, 2.5, 0, 0.15, 0.39, 0.61)], cx: 2.2, cy: 0.5 });
  for (const [x, z] of [[2.55, 2.0], [0.5, 2.3], [2.5, 1.2]]) out.push({ polys: [solid(x, z, [[0, 0.2], [0.32, 0.2]])], cx: x, cy: z });
  return out.map(p => ({ ...p, polys: p.polys.map(q => grow(q, 0.45)) }));
})();

/** Wycięty kawałek: obraz, położenie (px względem kotwicy budynku) i środek w kafelkach zagrody. */
export interface PenPart { img: HTMLCanvasElement; x: number; y: number; w: number; h: number; cx: number; cy: number; }
export interface PenLayers { base: HTMLCanvasElement; parts: PenPart[]; }

const cache = new WeakMap<HTMLCanvasElement, PenLayers>();

/** Warstwy zagrody z gotowego obrazu (liczone raz na obraz): podłoże bez płotu i rekwizytów oraz wycięte kawałki. */
export function penLayers(sp: Sprite): PenLayers {
  let l = cache.get(sp.img);
  if (l) return l;
  const k = sp.img.width / sp.w;
  const base = document.createElement('canvas');
  base.width = sp.img.width; base.height = sp.img.height;
  const bg = base.getContext('2d')!;
  bg.drawImage(sp.img, 0, 0);
  bg.globalCompositeOperation = 'destination-out';
  bg.setTransform(k, 0, 0, k, sp.ax * k, sp.ay * k);
  const parts: PenPart[] = [];
  for (const s of SHAPES) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of s.polys) for (const [x, y] of p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    x0 = Math.floor(x0) - 1; y0 = Math.floor(y0) - 1; x1 = Math.ceil(x1) + 1; y1 = Math.ceil(y1) + 1;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((x1 - x0) * k)); c.height = Math.max(1, Math.round((y1 - y0) * k));
    const g = c.getContext('2d')!;
    g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    g.beginPath();
    for (const p of s.polys) { g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.closePath(); }
    g.clip();
    g.drawImage(sp.img, -sp.ax, -sp.ay, sp.w, sp.h);
    // ta sama ścieżka wycina kawałek z podłoża (suma podłoża i kawałków daje pierwotny obraz)
    bg.beginPath();
    for (const p of s.polys) { bg.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) bg.lineTo(p[i][0], p[i][1]); bg.closePath(); }
    bg.fill();
    parts.push({ img: c, x: x0, y: y0, w: x1 - x0, h: y1 - y0, cx: s.cx, cy: s.cy });
  }
  l = { base, parts };
  cache.set(sp.img, l);
  return l;
}
