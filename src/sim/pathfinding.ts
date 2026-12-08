// A* na siatce kafelków (8 kierunków, bez ścinania narożników przeszkód).
// W kroku 5 dojdzie HPA* dla bardzo dalekich tras na ultra mapach; tu limit węzłów chroni płynność.
import { World } from './world';

const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];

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
export function findPath(world: World, sx: number, sy: number, tx: number, ty: number, maxNodes = 60000): number[] {
  if (sx === tx && sy === ty) return [];
  const W = world.size;
  const g = new Map<number, number>();
  const parent = new Map<number, number>();
  const closed = new Set<number>();
  const open = new MinHeap();
  const start = sy * W + sx;
  g.set(start, 0);
  open.push(start, octile(tx - sx, ty - sy));
  let best = start, bestH = octile(tx - sx, ty - sy);
  let expanded = 0;
  const goal = ty * W + tx;
  while (open.size && expanded < maxNodes) {
    const cur = open.pop();
    if (closed.has(cur)) continue;
    closed.add(cur);
    expanded++;
    if (cur === goal) { best = cur; break; }
    const cx = cur % W, cy = (cur - cx) / W;
    const cg = g.get(cur)!;
    for (const [dx, dy, len] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (!world.canStep(cx, cy, nx, ny)) continue;
      if (dx && dy && (!world.canStep(cx, cy, cx + dx, cy) || !world.canStep(cx, cy, cx, cy + dy))) continue;
      const nid = ny * W + nx;
      if (closed.has(nid)) continue;
      const ng = cg + len * world.walkCost(nx, ny);
      const old = g.get(nid);
      if (old !== undefined && old <= ng) continue;
      g.set(nid, ng);
      parent.set(nid, cur);
      const h = octile(tx - nx, ty - ny);
      if (h < bestH) { bestH = h; best = nid; }
      open.push(nid, ng + h * 1.05);
    }
  }
  const out: number[] = [];
  let n = best;
  while (n !== start) {
    const x = n % W;
    out.push(x, (n - x) / W);
    const p = parent.get(n);
    if (p === undefined) break;
    n = p;
  }
  const path: number[] = [];
  for (let i = out.length - 2; i >= 0; i -= 2) path.push(out[i], out[i + 1]);
  return path;
}

/** Najbliższe wolne kafelki wokół punktu: cele dla grupy jednostek. */
export function freeTilesAround(world: World, tx: number, ty: number, count: number, maxR = 12): [number, number][] {
  const res: [number, number][] = [];
  for (let r = 0; r <= maxR && res.length < count; r++) {
    const ring: [number, number, number][] = [];
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = tx + dx, y = ty + dy;
        if (world.walkCost(x, y) > 0) ring.push([x, y, dx * dx + dy * dy]);
      }
    }
    ring.sort((a, b) => a[2] - b[2]);
    for (const [x, y] of ring) { if (res.length < count) res.push([x, y]); }
  }
  return res;
}
