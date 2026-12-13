// Drogi na wielkie odległości (uproszczone HPA*): mapa podzielona na bloki 16×16 kafelków, a w każdym bloku na
// spójne płaty lądu (blok przecięty rzeką albo urwiskiem ma ich kilka). Węzły to płaty, krawędzie to przejścia
// między płatami sąsiednich bloków. Szybkie A* po płatach daje ogólny kierunek marszu (np. dookoła jeziora),
// a dokładna ścieżka liczona jest tylko do następnego punktu po drodze. Bloki liczone dopiero, gdy trasa przez
// nie przechodzi. Bez tego A* na mapach 1024–2048 kończy się przed celem (limit węzłów).
import type { World } from './world';

const C = 16, CC = C * C, MAXP = 64, SKIP = 255;
/** Bramy wszystkich drużyn liczymy jako przejście (swoją się przechodzi, cudzą można rozbić). */
const GATES = 0xffff;
const DIRS: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];

interface Block { lab: Uint8Array; n: number; }

export class Coarse {
  readonly n: number;
  private blocks = new Map<number, Block>();
  private nbrs = new Map<number, number[]>();
  private cache = new Map<number, number[]>();
  /**
   * Spójne składowe płatów: „czy da się dojść” w O(1) zamiast A* po całej mapie (nieosiągalny cel przeszukiwał
   * wszystko i trwał setki ms). Liczone w tle po kawałku (warm), po zmianach terenu liczone od nowa i podmieniane
   * w całości; do tego czasu odpowiadają poprzednie (najwyżej chwilę nieaktualne).
   */
  private comp: Int32Array | null = null;
  private next: { lab: Int32Array; q: number[]; b: number; id: number } | null = null;
  private stale = true;

  /** pass: maska przejścia (domyślnie ląd z bramami wszystkich; NAVAL: woda dla statków). */
  constructor(private readonly w: World, private readonly pass = GATES) {
    this.n = Math.ceil(w.size / C);
    // kilka siatek (ląd, woda) na jednym świecie: każda dopina się do wcześniejszej
    const prev = w.onPass;
    w.onPass = (x, y) => { prev?.(x, y); this.touch(x, y); };
  }

  /** Kafelek zmienił przejezdność: przeliczyć jego blok i powiązania z sąsiadami (leniwie, przy następnej trasie). */
  touch(x: number, y: number) {
    const n = this.n, bx = Math.floor(x / C), by = Math.floor(y / C);
    const b = by * n + bx;
    if (!this.blocks.has(b)) return;
    this.blocks.delete(b);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = bx + dx, ny = by + dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const nb = ny * n + nx;
      for (let p = 0; p < MAXP; p++) this.nbrs.delete(nb * MAXP + p);
    }
    this.cache.clear();
    this.forget(b);
    this.stale = true;
  }
  /** Numery płatów bloku mogły się zmienić: ich składowe zapominamy do następnego przeliczenia (pytania idą A* po płatach). */
  private forget(b: number) { if (this.comp) this.comp.fill(0, b * MAXP, b * MAXP + MAXP); }
  /** Bloki o tych numerach (np. z wodą, która zamarzła) liczymy od nowa; reszta mapy zostaje. */
  resetBlocks(list: Iterable<number>) {
    const n = this.n;
    for (const b of list) {
      this.blocks.delete(b);
      this.forget(b);
      const bx = b % n, by = (b - bx) / n;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = bx + dx, ny = by + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const nb = ny * n + nx;
        for (let p = 0; p < MAXP; p++) this.nbrs.delete(nb * MAXP + p);
      }
    }
    this.cache.clear();
    this.stale = true;
  }
  /** Numer bloku kafelka. */
  blockOf(x: number, y: number): number { return Math.floor(y / C) * this.n + Math.floor(x / C); }

  /**
   * Liczenie składowych w tle: najwyżej `budget` płatów na wywołanie. Gdy skończy, podmienia składowe.
   * Zwraca true, gdy jest coś do zrobienia.
   */
  warm(budget = 300): boolean {
    if (!this.next) {
      if (!this.stale) return false;
      this.stale = false;
      this.next = { lab: new Int32Array(this.n * this.n * MAXP), q: [], b: 0, id: 0 };
    }
    const N = this.next, total = this.n * this.n;
    while (budget > 0) {
      if (N.q.length) {
        const v = N.q.pop()!;
        budget--;
        for (const u of this.neighbors(v)) if (!N.lab[u]) { N.lab[u] = N.id; N.q.push(u); }
        continue;
      }
      if (N.b >= total) { this.comp = N.lab; this.next = null; return false; }
      const B = this.block(N.b);
      budget -= 4;
      for (let p = 0; p < B.n; p++) {
        const v = N.b * MAXP + p;
        if (!N.lab[v]) { N.lab[v] = ++N.id; N.q.push(v); break; }
      }
      // blok przechodzi dalej dopiero, gdy wszystkie jego płaty mają składową
      if (!N.q.length) N.b++;
    }
    return true;
  }

  /** Płaty bloku: zalewanie w obrębie 16×16 (te same zasady przejścia co ruch jednostek). */
  private block(b: number): Block {
    let B = this.blocks.get(b);
    if (B) return B;
    const w = this.w, n = this.n, bx = b % n, by = (b - bx) / n, x0 = bx * C, y0 = by * C;
    const lab = new Uint8Array(CC);
    let count = 0;
    const q = new Int16Array(CC);
    for (let i = 0; i < CC; i++) {
      if (lab[i]) continue;
      const x = x0 + (i % C), y = y0 + Math.floor(i / C);
      if (!w.inBounds(x, y) || w.walkCost(x, y, this.pass) <= 0) continue;
      // nadmiarowe płaty (zwykle pojedyncze kafelki wśród skał) pomijamy; łączenie ich dawałoby fałszywe przejścia
      const id = count < MAXP ? ++count : SKIP;
      let h = 0, t = 0; q[t++] = i; lab[i] = id;
      while (h < t) {
        const j = q[h++], lx = j % C, ly = (j - lx) / C;
        for (const [dx, dy] of DIRS) {
          const nx = lx + dx, ny = ly + dy;
          if (nx < 0 || ny < 0 || nx >= C || ny >= C) continue;
          const k = ny * C + nx;
          if (lab[k] || !w.canStep(x0 + lx, y0 + ly, x0 + nx, y0 + ny, this.pass)) continue;
          if (dx && dy && (w.walkCost(x0 + lx + dx, y0 + ly, this.pass) <= 0 || w.walkCost(x0 + lx, y0 + ly + dy, this.pass) <= 0)) continue;
          lab[k] = id; q[t++] = k;
        }
      }
    }
    B = { lab, n: count };
    this.blocks.set(b, B);
    return B;
  }

  /** Płat kafelka (x, y): węzeł = blok × 64 + płat − 1; −1, gdy kafelek nieprzejezdny. */
  private node(x: number, y: number): number {
    const n = this.n, b = Math.floor(y / C) * n + Math.floor(x / C);
    const p = this.block(b).lab[(y % C) * C + (x % C)];
    return p && p !== SKIP ? b * MAXP + p - 1 : -1;
  }
  /** Węzeł najbliższego przejezdnego kafelka (cel bywa na przeszkodzie). */
  private nodeNear(x: number, y: number, r = 4): number {
    for (let d = 0; d <= r; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== d || !this.w.inBounds(x + dx, y + dy)) continue;
      const v = this.node(x + dx, y + dy);
      if (v >= 0) return v;
    }
    return -1;
  }

  /** Sąsiedzi płatu: płaty sąsiednich bloków, do których da się przejść przez wspólną krawędź. */
  private neighbors(v: number): number[] {
    let out = this.nbrs.get(v);
    if (out) return out;
    const w = this.w, n = this.n, b = Math.floor(v / MAXP), p = (v % MAXP) + 1, bx = b % n, by = (b - bx) / n, x0 = bx * C, y0 = by * C;
    const B = this.block(b), set = new Set<number>();
    for (const [dx, dy] of DIRS) {
      const nbx = bx + dx, nby = by + dy;
      if (nbx < 0 || nby < 0 || nbx >= n || nby >= n) continue;
      for (let k = 0; k < C; k++) {
        let lx: number, ly: number;
        if (dx && dy) { if (k) break; lx = dx > 0 ? C - 1 : 0; ly = dy > 0 ? C - 1 : 0; }
        else if (dx) { lx = dx > 0 ? C - 1 : 0; ly = k; }
        else { lx = k; ly = dy > 0 ? C - 1 : 0; }
        if (B.lab[ly * C + lx] !== p) continue;
        const ax = x0 + lx, ay = y0 + ly;
        // kafelki po drugiej stronie granicy (prosto i po skosie)
        const steps: [number, number][] = dx && dy ? [[dx, dy]] : dx ? [[dx, -1], [dx, 0], [dx, 1]] : [[-1, dy], [0, dy], [1, dy]];
        for (const [ex, ey] of steps) {
          const cx = ax + ex, cy = ay + ey;
          if (Math.floor(cx / C) !== nbx || Math.floor(cy / C) !== nby || !w.inBounds(cx, cy)) continue;
          if (!w.canStep(ax, ay, cx, cy, this.pass)) continue;
          if (ex && ey && (w.walkCost(ax + ex, ay, this.pass) <= 0 || w.walkCost(ax, ay + ey, this.pass) <= 0)) continue;
          const u = this.node(cx, cy);
          if (u >= 0) set.add(u);
        }
      }
    }
    out = [...set];
    this.nbrs.set(v, out);
    return out;
  }

  /** Płaty od startu do celu (A*); pusta tablica: nie ma przejścia. */
  route(sx: number, sy: number, tx: number, ty: number): number[] {
    const s = this.nodeNear(sx, sy), t = this.nodeNear(tx, ty);
    if (s < 0 || t < 0) return [];
    if (s === t) return [t];
    const key = s * 1e7 + t;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const n = this.n;
    const bxy = (v: number): [number, number] => { const b = Math.floor(v / MAXP); return [b % n, Math.floor(b / n)]; };
    const [gx, gy] = bxy(t);
    const h = (v: number) => { const [x, y] = bxy(v), ax = Math.abs(x - gx), ay = Math.abs(y - gy); return Math.max(ax, ay) + 0.414 * Math.min(ax, ay); };
    const g = new Map<number, number>(), from = new Map<number, number>(), closed = new Set<number>();
    const heap: number[] = [], f: number[] = [];
    const push = (i: number, v: number) => { heap.push(i); f.push(v); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (f[p] <= f[k]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; [f[p], f[k]] = [f[k], f[p]]; k = p; } };
    const pop = () => { const top = heap[0]; const li = heap.pop()!, lf = f.pop()!; if (heap.length) { heap[0] = li; f[0] = lf; let k = 0; for (;;) { const a = 2 * k + 1, b = a + 1; let m = k; if (a < heap.length && f[a] < f[m]) m = a; if (b < heap.length && f[b] < f[m]) m = b; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; [f[m], f[k]] = [f[k], f[m]]; k = m; } } return top; };
    g.set(s, 0); push(s, h(s));
    let found = false, expanded = 0;
    while (heap.length && expanded < 60000) {
      const v = pop();
      if (closed.has(v)) continue;
      closed.add(v); expanded++;
      if (v === t) { found = true; break; }
      const [vx, vy] = bxy(v), gv = g.get(v)!;
      for (const u of this.neighbors(v)) {
        if (closed.has(u)) continue;
        const [ux, uy] = bxy(u);
        const ng = gv + (ux !== vx && uy !== vy ? 1.414 : 1);
        if (ng < (g.get(u) ?? Infinity)) { g.set(u, ng); from.set(u, v); push(u, ng + h(u)); }
      }
    }
    const out: number[] = [];
    if (found) for (let v: number | undefined = t; v !== undefined; v = from.get(v)) out.unshift(v);
    if (this.cache.size > 400) this.cache.clear();
    this.cache.set(key, out);
    return out;
  }

  /**
   * Punkt pośredni dla marszu z (sx, sy) do (tx, ty): kafelek płatu leżącego na trasie około `ahead` kafelków
   * przed idącym. null: cel blisko albo trasy po płatach nie ma (wtedy zwykłe A*).
   */
  waypoint(sx: number, sy: number, tx: number, ty: number, ahead = 90): [number, number] | null {
    const r = this.route(sx, sy, tx, ty);
    if (r.length < 3) return null;
    // liczymy kroki wzdłuż trasy, nie odległość w linii prostej: trasa może zawracać dookoła jeziora
    const steps = Math.max(2, Math.round(ahead / C));
    if (r.length <= steps + 1) return null;
    const pick = r[steps], n = this.n;
    // kafelek tego płatu najbliżej środka bloku
    const b = Math.floor(pick / MAXP), p = (pick % MAXP) + 1, B = this.block(b), x0 = (b % n) * C, y0 = Math.floor(b / n) * C;
    let best = -1, bd = Infinity;
    for (let i = 0; i < CC; i++) if (B.lab[i] === p) { const d = (i % C - C / 2) ** 2 + (Math.floor(i / C) - C / 2) ** 2; if (d < bd) { bd = d; best = i; } }
    return best < 0 ? null : [x0 + (best % C), y0 + Math.floor(best / C)];
  }

  /** Czy z (sx, sy) da się dojść do (tx, ty): false pewne (inny ląd), null gdy nie wiadomo (start/cel w skałach). */
  reach(sx: number, sy: number, tx: number, ty: number): boolean | null {
    const s = this.nodeNear(sx, sy, 2), t = this.nodeNear(tx, ty, 2);
    if (s < 0 || t < 0) return null;
    if (s === t) return true;
    const c = this.comp, a = c?.[s], b = c?.[t];
    // składowych jeszcze nie ma albo blok zmienił się po ich policzeniu: dokładne A* po płatach
    if (!a || !b) return this.route(sx, sy, tx, ty).length > 0;
    return a === b;
  }

  /** Teren zmienił się wszędzie naraz (lód zimą): wszystko liczymy od nowa, leniwie. */
  reset() { this.blocks.clear(); this.nbrs.clear(); this.cache.clear(); this.comp = null; this.next = null; this.stale = true; }

  /** Dokładna ścieżka utknęła: płaty są wierne, więc to zwykle chwilowa przeszkoda (budynek, mur); czyścimy pamięć tras. */
  blocked(..._a: number[]) { this.cache.clear(); }
}
