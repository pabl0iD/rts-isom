// A* na siatce kafelków (8 kierunków, bez ścinania narożników przeszkód).
// W kroku 5 dojdzie HPA* dla bardzo dalekich tras na ultra mapach; tu limit węzłów chroni płynność.
import { World } from './world';

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];
const LEN = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

class MinHeap {
  ids: number[] = []; f: number[] = [];
  get size() { return this.ids.length; }
  push(id: number, f: number) {
    const ids = this.ids, fs = this.f;
    let i = ids.length; ids.push(id); fs.push(f);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (fs[p] <= f) break;
      ids[i] = ids[p]; fs[i] = fs[p]; i = p;
    }
    ids[i] = id; fs[i] = f;
  }
  pop(): number {
    const ids = this.ids, fs = this.f;
    const top = ids[0];
    const lid = ids.pop()!, lf = fs.pop()!;
    if (ids.length) {
      let i = 0; const n = ids.length;
      while (true) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && fs[c + 1] < fs[c]) c++;
        if (fs[c] >= lf) break;
        ids[i] = ids[c]; fs[i] = fs[c]; i = c;
      }
      ids[i] = lid; fs[i] = lf;
    }
    return top;
  }
}

function octile(dx: number, dy: number) {
  dx = Math.abs(dx); dy = Math.abs(dy);
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
}

/**
 * Zwraca listę kafelków [x0, y0, x1, y1, …] od pierwszego kroku do celu.
 * Gdy cel jest nieosiągalny, prowadzi do najbliższego osiągalnego miejsca.
 */
export interface PathStats { expanded: number; }
export const pathStats: PathStats = { expanded: 0 };

// Wspólne bufory dla wszystkich wyszukiwań (symulacja jest jednowątkowa): koszt dojścia, rodzic i znacznik
// pokolenia. Znacznik 2·gen = węzeł w kolejce, 2·gen+1 = zamknięty; nie trzeba niczego czyścić między wywołaniami.
let gBuf = new Float32Array(0), parentBuf = new Int32Array(0), markBuf = new Uint32Array(0), gen = 0;
function buffers(n: number) {
  if (gBuf.length < n) { gBuf = new Float32Array(n); parentBuf = new Int32Array(n); markBuf = new Uint32Array(n); gen = 0; }
  gen++;
  if (gen >= 0x7fffffff) { markBuf.fill(0); gen = 1; }
}

/**
 * Zwraca listę kafelków [x0, y0, x1, y1, …] od pierwszego kroku do celu.
 * Gdy cel jest nieosiągalny, prowadzi do najbliższego osiągalnego miejsca.
 * `ally`: maska drużyn, których bramy są otwarte dla idącego (0: wszystkie zamknięte).
 */
export function findPath(world: World, sx: number, sy: number, tx: number, ty: number, maxNodes = 60000, ally = 0): number[] {
  if (sx === tx && sy === ty) return [];
  const W = world.size;
  buffers(W * W);
  const g = gBuf, parent = parentBuf, mark = markBuf, OPEN = gen * 2, CLOSED = gen * 2 + 1;
  const open = new MinHeap();
  const start = sy * W + sx;
  g[start] = 0; mark[start] = OPEN; parent[start] = -1;
  open.push(start, octile(tx - sx, ty - sy));
  let best = start, bestH = octile(tx - sx, ty - sy);
  let expanded = 0;
  const goal = ty * W + tx;
  while (open.size && expanded < maxNodes) {
    const cur = open.pop();
    if (mark[cur] === CLOSED) continue;
    mark[cur] = CLOSED;
    expanded++;
    if (cur === goal) { best = cur; break; }
    const cx = cur % W, cy = (cur - cx) / W;
    const cg = g[cur];
    for (let d = 0; d < 8; d++) {
      const dx = DX[d], dy = DY[d];
      const nx = cx + dx, ny = cy + dy;
      const nid = ny * W + nx;
      if (mark[nid] === CLOSED && nx >= 0 && ny >= 0 && nx < W && ny < W) continue;
      if (!world.canStep(cx, cy, nx, ny, ally)) continue;
      if (d >= 4 && (!world.canStep(cx, cy, cx + dx, cy, ally) || !world.canStep(cx, cy, cx, cy + dy, ally))) continue;
      const ng = cg + LEN[d] * world.walkCost(nx, ny, ally);
      if (mark[nid] === OPEN && g[nid] <= ng) continue;
      g[nid] = ng; mark[nid] = OPEN; parent[nid] = cur;
      const h = octile(tx - nx, ty - ny);
      if (h < bestH) { bestH = h; best = nid; }
      open.push(nid, ng + h * 1.05);
    }
  }
  pathStats.expanded += expanded;
  const out: number[] = [];
  let n = best;
  while (n !== start && n >= 0) {
    const x = n % W;
    out.push(x, (n - x) / W);
    n = parent[n];
  }
  const path: number[] = [];
  for (let i = out.length - 2; i >= 0; i -= 2) path.push(out[i], out[i + 1]);
  return path;
}

/** Najbliższe wolne kafelki wokół punktu: cele dla grupy jednostek. */
export function freeTilesAround(world: World, tx: number, ty: number, count: number, maxR = 12, ally = 0): [number, number][] {
  const res: [number, number][] = [];
  for (let r = 0; r <= maxR && res.length < count; r++) {
    const ring: [number, number, number][] = [];
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = tx + dx, y = ty + dy;
        if (world.walkCost(x, y, ally) > 0) ring.push([x, y, dx * dx + dy * dy]);
      }
    }
    ring.sort((a, b) => a[2] - b[2]);
    for (const [x, y] of ring) { if (res.length < count) res.push([x, y]); }
  }
  return res;
}

/**
 * Wolne kafelki osiągalne pieszo z punktu (przeszukiwanie wszerz): nie trafią na odcięty płaskowyż
 * ani za mur. Gdy sam punkt jest zajęty, zaczyna od najbliższego wolnego kafelka.
 */
export function reachableTilesAround(world: World, tx: number, ty: number, count: number, maxR = 12, ally = 0): [number, number][] {
  let sx = tx, sy = ty;
  if (world.walkCost(tx, ty, ally) === 0) {
    const f = freeTilesAround(world, tx, ty, 1, maxR, ally)[0];
    if (!f) return [];
    [sx, sy] = f;
  }
  const W = world.size;
  const seen = new Set<number>([sy * W + sx]);
  const queue: number[] = [sx, sy];
  const out: [number, number][] = [];
  for (let qi = 0; qi < queue.length && out.length < count; qi += 2) {
    const x = queue[qi], y = queue[qi + 1];
    out.push([x, y]);
    for (let d = 0; d < 8; d++) {
      const nx = x + DX[d], ny = y + DY[d];
      if (Math.max(Math.abs(nx - sx), Math.abs(ny - sy)) > maxR) continue;
      const k = ny * W + nx;
      if (seen.has(k) || !world.canStep(x, y, nx, ny, ally)) continue;
      if (d >= 4 && (!world.canStep(x, y, nx, y, ally) || !world.canStep(x, y, x, ny, ally))) continue;
      seen.add(k); queue.push(nx, ny);
    }
  }
  return out;
}
