// Krainy i trakty na wielkich mapach (od 512×512). Liczone raz z ziarna mapy, więc serwer, każdy klient
// i każdy wątek generujący mają te same: nie trzeba ich przesyłać ani zapisywać.
// Krainy: komórki Woronoja wokół punktów rozrzuconych po lądzie, każda z nazwą i charakterem (puszcza, step…).
// Trakty: drogi między środkami sąsiednich krain (drzewo rozpinające plus kilka pętli), wyznaczone A* po
// zgrubnej siatce terenu; omijają skały, przez płycizny prowadzą brodem. Po trakcie maszeruje się szybciej.
import { T } from './terrain';
import { Rng } from './rng';

export const REALM_FROM = 512;

export const REGION_NAMES = [
  'Kujawy', 'Mazowsze', 'Podlasie', 'Pomorze', 'Wołyń', 'Podole', 'Śląsk', 'Łużyce', 'Kaszuby', 'Warmia', 'Spisz',
  'Orawa', 'Polesie', 'Pokucie', 'Żmudź', 'Pałuki', 'Kociewie', 'Krajna', 'Ponidzie', 'Roztocze', 'Podhale', 'Żuławy',
  'Kurpie', 'Nadsanie', 'Zawiśle', 'Pogórze', 'Bieszczady', 'Mazury', 'Powiśle', 'Sądecczyzna', 'Lubelszczyzna',
  'Chełmszczyzna', 'Ziemia Dobrzyńska', 'Ziemia Łęczycka', 'Ziemia Sieradzka', 'Ziemia Czerska', 'Ziemia Wieluńska',
  'Ziemia Bełska', 'Ziemia Lubuska', 'Ziemia Kłodzka', 'Ruś Czerwona', 'Siedmiogród',
];
export const SEA_NAMES = ['Morze Wareskie', 'Morze Sarmackie', 'Morze Swebskie', 'Zatoka Wendyjska', 'Głębia Bursztynowa', 'Cieśnina Duńska', 'Morze Białe', 'Zatoka Kurońska', 'Morze Normańskie', 'Zalew Pucki', 'Głębia Gotlandzka', 'Morze Pruskie'];
export type RegionKind = 'mroz' | 'puszcza' | 'step' | 'wyzyna' | 'pojezierze' | 'rownina' | 'wybrzeze' | 'morze' | 'nawia';
export const REGION_KIND: Record<RegionKind, string> = {
  mroz: 'mroźna rubież', puszcza: 'puszcza', step: 'step', wyzyna: 'wyżyna', pojezierze: 'pojezierze', rownina: 'równina', wybrzeze: 'wybrzeże', morze: 'morze', nawia: 'kraina nieumarłych',
};

/** Charakter krainy do napisów; ląd w krainie morskiej to wyspa. */
export const kindLabel = (r: { kind: RegionKind }, onLand = true) => (r.kind === 'morze' && onLand ? 'wyspa' : REGION_KIND[r.kind]);

export interface Region { id: number; name: string; kind: RegionKind; x: number; y: number; land: boolean; }

/** Próbka terenu dla krain: rodzaj, poziom i chłód (z generatora, bez brodów z traktów). */
export type Sampler = (x: number, y: number) => { terrain: number; height: number; cold: number };

export class Realm {
  readonly regions: Region[] = [];
  /** Siatka krain (komórka `s` kafelków). */
  readonly grid: Uint8Array;
  readonly s: number; readonly n: number;
  /** Trakty jako łamane w kafelkach (do minimapy). */
  readonly roads: number[][] = [];
  private bits: Uint8Array;

  constructor(readonly size: number, seed: number, nawia: boolean, sample: Sampler) {
    // siatka ok. 340×340 komórek niezależnie od mapy: liczona w każdym wątku generującym, więc musi być szybka
    const s = Math.max(2, Math.ceil(size / 340)), n = Math.ceil(size / s);
    this.s = s; this.n = n;
    const N = n * n;
    this.grid = new Uint8Array(N);
    this.bits = new Uint8Array(Math.ceil((size * size) / 8));
    const rng = new Rng((seed ^ 0x5e610a) >>> 0);
    // klasy komórek: 0 ląd, 1 las (droższy), 2 płycizna (bród), 3 nie do przejścia; poziom terenu
    const cls = new Uint8Array(N), lvl = new Uint8Array(N), ter = new Uint8Array(N), cld = new Uint8Array(N);
    let snow = 0;
    const stats: number[][] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = Math.min(size - 1, i * s + (s >> 1)), y = Math.min(size - 1, j * s + (s >> 1));
      const b = sample(x, y), t = b.terrain, k = j * n + i;
      cls[k] = t === T.SHALLOW || t === T.FORD || t === T.ICE ? 2 : t === T.DEEP || t === T.ROCK || t === T.SNOW ? 3 : t === T.FOREST || t === T.SNOWFIELD ? 1 : 0;
      lvl[k] = b.height; ter[k] = t; cld[k] = b.cold > 0 ? 1 : 0;
      if (b.cold > 0) snow = 1;
    }
    // punkty krain: siatka z przesunięciem, w każdym oczku szukamy lądu
    const per = size >= 2048 ? 6 : size >= 1024 ? 4 : 3, cell = size / per;
    const names = [...REGION_NAMES];
    for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
    for (let gy = 0; gy < per; gy++) for (let gx = 0; gx < per; gx++) {
      let px = -1, py = -1;
      for (let t = 0; t < 40; t++) {
        const x = Math.floor((gx + 0.2 + rng.next() * 0.6) * cell), y = Math.floor((gy + 0.2 + rng.next() * 0.6) * cell);
        const k = Math.floor(y / s) * n + Math.floor(x / s);
        if (cls[k] <= 1 && lvl[k] <= 3) { px = x; py = y; if (cls[k] === 0) break; }
      }
      const id = this.regions.length;
      const land = px >= 0;
      if (!land) { px = Math.floor((gx + 0.5) * cell); py = Math.floor((gy + 0.5) * cell); }
      this.regions.push({ id, name: names[id % names.length], kind: 'rownina', x: px, y: py, land });
      stats.push([0, 0, 0, 0, 0, 0, 0]);
    }
    // przydział komórek do najbliższej krainy (granice lekko pofalowane)
    const R = this.regions;
    // najbliższa środkowi komórka lądu w każdej krainie (gdy punkt krainy wypadł na wodzie)
    const landAt = R.map(() => [-1, Infinity]);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i * s + s / 2, y = j * s + s / 2;
      const wob = Math.sin(x * 0.021 + y * 0.013 + seed) * cell * 0.08, wob2 = Math.cos(y * 0.019 - x * 0.011 + seed) * cell * 0.08;
      let best = 0, bd = Infinity;
      for (const r of R) { const d = (r.x - x - wob) ** 2 + (r.y - y - wob2) ** 2; if (d < bd) { bd = d; best = r.id; } }
      const k = j * n + i;
      this.grid[k] = best;
      // [ląd, jeziora i rzeki, las, sucho, wysoko, śnieg, głęboka woda]
      if (cls[k] <= 1 && lvl[k] <= 3) { const d = (R[best].x - x) ** 2 + (R[best].y - y) ** 2; if (d < landAt[best][1]) { landAt[best][0] = k; landAt[best][1] = d; } }
      const st = stats[best], t = ter[k];
      if (t === T.DEEP) { st[6]++; continue; }
      if (t === T.SHALLOW || t === T.FORD || t === T.ICE) { st[1]++; continue; }
      st[0]++;
      if (t === T.FOREST) st[2]++;
      if (t === T.DRY || t === T.DIRT || t === T.SAND) st[3]++;
      if (lvl[k] >= 3 || t === T.ROCK || t === T.SNOW) st[4]++;
      if (snow && cld[k]) st[5]++;
    }
    let sea = 0;
    for (const r of R) {
      const st = stats[r.id], all = st[0] + st[1] + st[6], L = Math.max(1, st[0]);
      const [, lakes, wood, dry, high, cold, deep] = st;
      // morze tylko tam, gdzie lądu prawie nie ma; inaczej kraina nadbrzeżna z punktem na lądzie
      if (st[0] < all * 0.03 || landAt[r.id][0] < 0) { r.land = false; r.kind = 'morze'; r.name = SEA_NAMES[sea++ % SEA_NAMES.length]; continue; }
      if (!r.land) { const k = landAt[r.id][0]; r.x = (k % n) * s + (s >> 1); r.y = Math.floor(k / n) * s + (s >> 1); r.land = true; }
      r.kind = cold / L > 0.45 ? 'mroz' : high / L > 0.3 ? 'wyzyna' : lakes / all > 0.1 ? 'pojezierze' : deep / all > 0.35 ? 'wybrzeze'
        : wood / L > 0.3 ? 'puszcza' : dry / L > 0.3 ? 'step' : 'rownina';
    }
    // Nawia: kraina lądowa najbliżej środka mapy (nie mroźna); trakty i tak do niej prowadzą
    if (nawia) {
      const c = size / 2;
      const cand = R.filter(r => r.land && r.kind !== 'mroz').sort((a, b) => Math.hypot(a.x - c, a.y - c) - Math.hypot(b.x - c, b.y - c))[0];
      if (cand) { cand.kind = 'nawia'; cand.name = 'Nawia'; }
    }
    this.buildRoads(cls, lvl, rng);
  }

  /** Kraina kafelka. */
  regionAt(x: number, y: number): Region {
    const n = this.n, i = Math.max(0, Math.min(n - 1, Math.floor(x / this.s))), j = Math.max(0, Math.min(n - 1, Math.floor(y / this.s)));
    return this.regions[this.grid[j * n + i]];
  }
  /** Czy kafelek leży na trakcie. */
  road(x: number, y: number): boolean {
    const k = y * this.size + x;
    return (this.bits[k >> 3] & (1 << (k & 7))) !== 0;
  }

  private buildRoads(cls: Uint8Array, lvl: Uint8Array, rng: Rng) {
    const n = this.n, s = this.s, N = n * n, R = this.regions.filter(r => r.land);
    // sąsiedztwo krain: wspólna granica na siatce
    const adj = new Set<number>();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = this.grid[j * n + i];
      if (i + 1 < n) { const b = this.grid[j * n + i + 1]; if (a !== b) adj.add(Math.min(a, b) * 256 + Math.max(a, b)); }
      if (j + 1 < n) { const b = this.grid[(j + 1) * n + i]; if (a !== b) adj.add(Math.min(a, b) * 256 + Math.max(a, b)); }
    }
    const land = new Set(R.map(r => r.id));
    const edges = [...adj].map(k => [Math.floor(k / 256), k % 256]).filter(([a, b]) => land.has(a) && land.has(b))
      .map(([a, b]) => ({ a, b, d: Math.hypot(this.regions[a].x - this.regions[b].x, this.regions[a].y - this.regions[b].y) }))
      .sort((p, q) => p.d - q.d);
    // drzewo rozpinające (najkrótsze połączenia) plus co trzecia pozostała krawędź jako pętla
    const up = this.regions.map((_, i) => i);
    const find = (x: number): number => (up[x] === x ? x : (up[x] = find(up[x])));
    const chosen: typeof edges = [];
    for (const e of edges) {
      const ra = find(e.a), rb = find(e.b);
      if (ra !== rb) { up[ra] = rb; chosen.push(e); } else if (rng.next() < 0.3) chosen.push(e);
    }
    // A* po siatce; istniejące trakty tanie, więc drogi łączą się w sieć
    const onRoad = new Uint8Array(N);
    const g = new Float32Array(N), from = new Int32Array(N), mark = new Uint32Array(N);
    let gen = 0;
    for (const e of chosen) {
      const A = this.regions[e.a], B = this.regions[e.b];
      const sk = Math.floor(A.y / s) * n + Math.floor(A.x / s), tk = Math.floor(B.y / s) * n + Math.floor(B.x / s);
      gen += 2;
      const OPEN = gen, CLOSED = gen + 1;
      const tx = tk % n, ty = Math.floor(tk / n);
      const heap: number[] = [], f: number[] = [];
      const push = (i: number, v: number) => { heap.push(i); f.push(v); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (f[p] <= f[k]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; [f[p], f[k]] = [f[k], f[p]]; k = p; } };
      const pop = () => { const top = heap[0]; const li = heap.pop()!, lf = f.pop()!; if (heap.length) { heap[0] = li; f[0] = lf; let k = 0; for (;;) { const a = 2 * k + 1, b = a + 1; let m = k; if (a < heap.length && f[a] < f[m]) m = a; if (b < heap.length && f[b] < f[m]) m = b; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; [f[m], f[k]] = [f[k], f[m]]; k = m; } } return top; };
      g[sk] = 0; from[sk] = -1; mark[sk] = OPEN; push(sk, 0);
      let found = false, expanded = 0;
      while (heap.length && expanded < 120000) {
        const c = pop();
        if (mark[c] === CLOSED) continue;
        mark[c] = CLOSED; expanded++;
        if (c === tk) { found = true; break; }
        const cx = c % n, cy = (c - cx) / n;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const x = cx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= n || y >= n) continue;
          const q = y * n + x, cq = cls[q];
          if (cq === 3 || mark[q] === CLOSED) continue;
          if (dx && dy && (cls[cy * n + x] === 3 || cls[y * n + cx] === 3)) continue;
          const dh = Math.abs(lvl[q] - lvl[c]);
          if (dh > s) continue;
          const base = onRoad[q] ? 0.35 : cq === 0 ? 1 : cq === 1 ? 1.5 : 7;
          const ng = g[c] + (dx && dy ? 1.414 : 1) * (base + dh * 0.8);
          if (mark[q] === OPEN && g[q] <= ng) continue;
          g[q] = ng; from[q] = c; mark[q] = OPEN;
          const hx = Math.abs(tx - x), hy = Math.abs(ty - y);
          push(q, ng + (Math.max(hx, hy) + 0.414 * Math.min(hx, hy)) * 0.4);
        }
      }
      if (!found) continue;
      const cells: number[] = [];
      for (let k = tk; k >= 0; k = from[k]) cells.push(k);
      cells.reverse();
      const line: number[] = [];
      for (const k of cells) { onRoad[k] = 1; line.push((k % n) * s + (s >> 1), Math.floor(k / n) * s + (s >> 1)); }
      this.roads.push(line);
      for (let i = 0; i + 3 < line.length; i += 2) this.paint(line[i], line[i + 1], line[i + 2], line[i + 3]);
    }
  }

  /** Odcinek traktu szeroki na dwa kafelki. */
  private paint(x0: number, y0: number, x1: number, y1: number) {
    const S = this.size, steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let t = 0; t <= steps; t++) {
      const x = Math.round(x0 + ((x1 - x0) * t) / steps), y = Math.round(y0 + ((y1 - y0) * t) / steps);
      for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) {
        const px = x + dx, py = y + dy;
        if (px < 0 || py < 0 || px >= S || py >= S) continue;
        const k = py * S + px;
        this.bits[k >> 3] |= 1 << (k & 7);
      }
    }
  }
}
