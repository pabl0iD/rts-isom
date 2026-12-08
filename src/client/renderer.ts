// Renderer izometryczny.
// Zoom ≥ 0.75: każdy kafelek rysowany na bieżąco (animowana woda, siatka, pełne zasłanianie).
// Mniejszy zoom: gotowe obrazy chunków 32×32 w kilku skalach, budowane stopniowo i trzymane w pamięci podręcznej (LRU).
import { MAX_LEVEL } from '../sim/mapgen';
import { O, T, TERRAIN } from '../sim/terrain';
import { Unit } from '../sim/units';
import { CHUNK, World } from '../sim/world';
import { TEX_H, TEX_W, TileArt, cliffColors } from './art';
import { HH, HW, LH, TH, toScreen, toTile } from './iso';
import { ObjectSprites, Sprite, UnitSprites } from './sprites';

export interface Building { x: number; y: number; team: number; sprite: Sprite; }
export interface Marker { x: number; y: number; z: number; t: number; }
export interface Camera { x: number; y: number; zoom: number; }

interface CacheEntry { canvas: HTMLCanvasElement; rev: number; used: number; px: number; }
interface Entity { d: number; k: number; x: number; y: number; ref?: Unit | Building; }

const TREE_MARGIN = 96;
const FACE_MARGIN = MAX_LEVEL * LH;
const CACHE_LIMIT_PX = 40e6;
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 2;

export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  cam: Camera = { x: 0, y: 0, zoom: 1 };
  dpr = 1;
  world!: World;
  units: Unit[] = [];
  buildings: Building[] = [];
  showGrid = false;
  stats = { mode: '', tiles: 0, entities: 0, cached: 0, built: 0 };
  private cache = new Map<string, CacheEntry>();
  private cachePx = 0;
  private frame = 0;

  constructor(readonly canvas: HTMLCanvasElement, readonly art: TileArt, readonly objs: ObjectSprites, readonly unitSprites: UnitSprites) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
  }

  setWorld(w: World) { this.world = w; this.cache.clear(); this.cachePx = 0; }

  get cssW() { return this.canvas.width / this.dpr; }
  get cssH() { return this.canvas.height / this.dpr; }

  screenToWorld(px: number, py: number): [number, number] {
    return [this.cam.x + (px - this.cssW / 2) / this.cam.zoom, this.cam.y + (py - this.cssH / 2) / this.cam.zoom];
  }

  worldToScreen(wx: number, wy: number): [number, number] {
    return [(wx - this.cam.x) * this.cam.zoom + this.cssW / 2, (wy - this.cam.y) * this.cam.zoom + this.cssH / 2];
  }

  /** Kafelek pod punktem świata, z uwzględnieniem wysokości terenu. */
  pickTile(wx: number, wy: number): [number, number] | null {
    const w = this.world;
    for (let h = MAX_LEVEL; h >= 0; h--) {
      const [tx, ty] = toTile(wx, wy + h * LH);
      const ix = Math.floor(tx), iy = Math.floor(ty);
      if (w.inBounds(ix, iy) && w.height(ix, iy) === h) return [ix, iy];
    }
    const [tx, ty] = toTile(wx, wy);
    const ix = Math.floor(tx), iy = Math.floor(ty);
    return w.inBounds(ix, iy) ? [ix, iy] : null;
  }

  pickUnit(wx: number, wy: number, units: Unit[]): Unit | null {
    let best: Unit | null = null, bd = -Infinity;
    for (const u of units) {
      const [sx, sy] = toScreen(u.x, u.y, u.z);
      if (wx > sx - 11 && wx < sx + 11 && wy > sy - 38 && wy < sy + 4 && u.x + u.y > bd) { best = u; bd = u.x + u.y; }
    }
    return best;
  }

  private viewRect() {
    const hw = this.cssW / 2 / this.cam.zoom, hh = this.cssH / 2 / this.cam.zoom;
    return { l: this.cam.x - hw, r: this.cam.x + hw, t: this.cam.y - hh, b: this.cam.y + hh };
  }

  // ---------- rysowanie kafelka ----------

  private drawTile(g: CanvasRenderingContext2D, x: number, y: number, anim: number) {
    const w = this.world;
    const t = w.terrain(x, y), h = w.height(x, y), look = w.look(x, y);
    const sx = (x - y) * HW, sy = (x + y) * HH - h * LH;
    const hR = x + 1 < w.size ? w.height(x + 1, y) : -1.5;
    const hL = y + 1 < w.size ? w.height(x, y + 1) : -1.5;
    if (h > hR || h > hL) {
      const water = t === T.DEEP || t === T.SHALLOW;
      const [cl, cr, cs] = water ? ['#3a4a46', '#2a3834', '#22302c'] : cliffColors(t);
      g.lineWidth = 1;
      if (h > hR) {
        const d = (h - hR) * LH;
        g.fillStyle = cr;
        g.beginPath(); g.moveTo(sx + HW, sy + HH); g.lineTo(sx, sy + TH); g.lineTo(sx, sy + TH + d); g.lineTo(sx + HW, sy + HH + d); g.closePath(); g.fill();
        g.strokeStyle = cs;
        for (let k = LH; k < d - 1; k += LH) { g.beginPath(); g.moveTo(sx + HW, sy + HH + k); g.lineTo(sx, sy + TH + k); g.stroke(); }
      }
      if (h > hL) {
        const d = (h - hL) * LH;
        g.fillStyle = cl;
        g.beginPath(); g.moveTo(sx - HW, sy + HH); g.lineTo(sx, sy + TH); g.lineTo(sx, sy + TH + d); g.lineTo(sx - HW, sy + HH + d); g.closePath(); g.fill();
        g.strokeStyle = cs;
        for (let k = LH; k < d - 1; k += LH) { g.beginPath(); g.moveTo(sx - HW, sy + HH + k); g.lineTo(sx, sy + TH + k); g.stroke(); }
      }
    }
    let v = look & 3;
    if (t === T.DEEP || t === T.SHALLOW) v = (v + anim) & 3;
    const dx = sx - HW - 1, dy = sy - 1;
    g.drawImage(this.art.tiles[t][(look >> 2) * 4 + v], dx, dy, TEX_W, TEX_H);
    const p = TERRAIN[t].priority;
    for (let e = 0; e < 4; e++) {
      const nx = x + (e === 0 ? 1 : e === 2 ? -1 : 0), ny = y + (e === 1 ? 1 : e === 3 ? -1 : 0);
      if (!w.inBounds(nx, ny)) continue;
      const nh = w.height(nx, ny);
      if (nh === h) {
        const nt = w.terrain(nx, ny);
        if (TERRAIN[nt].priority > p) g.drawImage(this.art.edges[nt][e], dx, dy, TEX_W, TEX_H);
      } else if (nh > h && e >= 2) {
        g.drawImage(this.art.shadows[e], dx, dy, TEX_W, TEX_H);
      }
    }
    if (h > hR || h > hL) {
      g.strokeStyle = 'rgba(255,238,196,0.28)'; g.lineWidth = 1;
      g.beginPath();
      if (h > hL) { g.moveTo(sx - HW, sy + HH); g.lineTo(sx, sy + TH); } else g.moveTo(sx, sy + TH);
      if (h > hR) g.lineTo(sx + HW, sy + HH);
      g.stroke();
    }
  }

  private drawObject(g: CanvasRenderingContext2D, x: number, y: number) {
    const w = this.world, o = w.obj(x, y);
    const list = this.objs[o];
    if (!list) return;
    const look = w.look(x, y);
    const sp = list[(look & 3) % list.length];
    const jx = o === O.STONE || o === O.GOLD ? 0 : ((x * 7 + y * 13) % 7) - 3;
    const jy = o === O.STONE || o === O.GOLD ? 0 : ((x * 11 + y * 5) % 5) - 2;
    const sx = (x - y) * HW + jx, sy = (x + y) * HH - w.height(x, y) * LH + HH + jy;
    g.drawImage(sp.img, sx - sp.ax, sy - sp.ay, sp.w, sp.h);
  }

  // ---------- pamięć podręczna chunków ----------

  private chunkBounds(cx: number, cy: number) {
    const x0 = cx * CHUNK, y0 = cy * CHUNK;
    return {
      minX: (x0 - y0 - CHUNK) * HW - 4, maxX: (x0 - y0 + CHUNK) * HW + 4,
      minY: (x0 + y0) * HH - FACE_MARGIN - TREE_MARGIN, maxY: (x0 + y0 + 2 * CHUNK) * HH + 2 * LH + 4,
    };
  }

  private buildChunk(scale: number, cx: number, cy: number, withObjects: boolean): CacheEntry {
    const w = this.world;
    const bnd = this.chunkBounds(cx, cy);
    const c = document.createElement('canvas');
    c.width = Math.ceil((bnd.maxX - bnd.minX) * scale);
    c.height = Math.ceil((bnd.maxY - bnd.minY) * scale);
    const g = c.getContext('2d')!;
    g.setTransform(scale, 0, 0, scale, -bnd.minX * scale, -bnd.minY * scale);
    const x0 = cx * CHUNK, y0 = cy * CHUNK;
    const n = Math.min(CHUNK, w.size - x0), m = Math.min(CHUNK, w.size - y0);
    // pierścień sąsiednich kafelków (tylko teren) zakrywa szczeliny między obrazami chunków
    for (let s = -2; s <= n + m; s++) {
      const a = Math.max(-1, s - m), z = Math.min(n, s + 1);
      for (let lx = a; lx <= z; lx++) {
        const ly = s - lx;
        if (ly < -1 || ly > m) continue;
        const ring = lx < 0 || ly < 0 || lx >= n || ly >= m;
        if (ring && w.inBounds(x0 + lx, y0 + ly)) this.drawTile(g, x0 + lx, y0 + ly, 0);
        else if (!ring) this.drawTile(g, x0 + lx, y0 + ly, 0);
      }
      if (withObjects) {
        for (let lx = Math.max(0, s - (m - 1)); lx <= Math.min(n - 1, s); lx++) if (w.obj(x0 + lx, y0 + s - lx)) this.drawObject(g, x0 + lx, y0 + s - lx);
      }
    }
    const px = c.width * c.height;
    this.cachePx += px;
    this.stats.built++;
    return { canvas: c, rev: w.chunk(cx, cy).revision, used: this.frame, px };
  }

  private evict() {
    if (this.cachePx <= CACHE_LIMIT_PX) return;
    const old = [...this.cache.entries()].filter(([, e]) => e.used < this.frame).sort((a, b) => a[1].used - b[1].used);
    for (const [k, e] of old) {
      if (this.cachePx <= CACHE_LIMIT_PX * 0.75) break;
      this.cache.delete(k); this.cachePx -= e.px;
    }
  }

  // ---------- klatka ----------

  render(time: number, selected: Set<number>, hover: [number, number] | null, markers: Marker[]) {
    this.frame++;
    const g = this.ctx, cam = this.cam, w = this.world;
    const k = this.dpr * cam.zoom;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#121a1f';
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(k, 0, 0, k, this.canvas.width / 2 - cam.x * k, this.canvas.height / 2 - cam.y * k);
    g.imageSmoothingEnabled = true;

    const v = this.viewRect();
    const z = cam.zoom;
    const anim = Math.floor(time * 1.6) & 3;
    const direct = z >= 0.75;
    const baked = z < 0.375;
    this.stats.tiles = 0;

    // zakres widocznych kafelków: s = x + y (rząd), d = x − y (kolumna)
    const sMin = Math.floor(v.t / HH) - 2, sMax = Math.ceil((v.b + FACE_MARGIN + TREE_MARGIN) / HH) + 2;
    const dMin = Math.floor(v.l / HW) - 2, dMax = Math.ceil(v.r / HW) + 2;
    const entities: Entity[] = [];
    const lowTiles: number[] = []; // kandydaci na zasłanianie: kafelki wyższe od sąsiada z tyłu

    const visitTiles = (ground: boolean) => {
      for (let s = Math.max(0, sMin); s <= Math.min(2 * w.size - 2, sMax); s++) {
        let d = dMin; if (((d + s) & 1) !== 0) d++;
        for (; d <= dMax; d += 2) {
          const x = (s + d) >> 1, y = (s - d) >> 1;
          if (x < 0 || y < 0 || x >= w.size || y >= w.size) continue;
          if (ground) { this.drawTile(g, x, y, anim); this.stats.tiles++; }
          if (!baked) {
            if (w.obj(x, y)) entities.push({ d: x + y + 0.6, k: 0, x, y });
            const h = w.height(x, y);
            if (h > 0 && (w.height(x - 1, y) < h || w.height(x, y - 1) < h || w.height(x - 1, y - 1) < h)) lowTiles.push(x, y, h);
          }
        }
      }
    };

    if (direct) {
      this.stats.mode = 'kafelki na bieżąco';
      visitTiles(true);
    } else {
      const scale = Math.min(1, (z >= 0.375 ? 0.5 : z >= 0.1875 ? 0.25 : 0.125) * this.dpr);
      this.stats.mode = `obrazy chunków ×${scale}`;
      const n = w.chunksPerSide;
      const missing: [number, number, number][] = [];
      const draw: [number, number, CacheEntry | null][] = [];
      for (let cs = 0; cs <= 2 * n - 2; cs++) {
        for (let cx = Math.max(0, cs - n + 1); cx <= Math.min(n - 1, cs); cx++) {
          const cy = cs - cx;
          const b = this.chunkBounds(cx, cy);
          if (b.maxX < v.l || b.minX > v.r || b.maxY < v.t || b.minY > v.b) continue;
          const key = `${scale}|${baked ? 1 : 0}|${cx}|${cy}`;
          let e = this.cache.get(key) || null;
          if (e && w.hasChunk(cx, cy) && e.rev !== w.chunk(cx, cy).revision) { this.cache.delete(key); this.cachePx -= e.px; e = null; }
          if (!e) {
            const mx = (b.minX + b.maxX) / 2 - cam.x, my = (b.minY + b.maxY) / 2 - cam.y;
            missing.push([cx, cy, mx * mx + my * my]);
          }
          draw.push([cx, cy, e]);
        }
      }
      missing.sort((a, b) => a[2] - b[2]);
      const t0 = performance.now();
      const built = new Map<string, CacheEntry>();
      for (let i = 0; i < missing.length; i++) {
        if (i >= 2 && performance.now() - t0 > 9) break;
        const [cx, cy] = missing[i];
        const e = this.buildChunk(scale, cx, cy, baked);
        const key = `${scale}|${baked ? 1 : 0}|${cx}|${cy}`;
        this.cache.set(key, e); built.set(`${cx}|${cy}`, e);
      }
      for (const [cx, cy, e0] of draw) {
        const e = e0 || built.get(`${cx}|${cy}`);
        if (!e) continue;
        e.used = this.frame;
        const b = this.chunkBounds(cx, cy);
        g.drawImage(e.canvas, b.minX, b.minY, e.canvas.width / scale, e.canvas.height / scale);
      }
      this.stats.cached = this.cache.size;
      this.evict();
      if (!baked) visitTiles(false);
    }

    // siatka i podświetlenie kafelka pod kursorem
    if (this.showGrid && direct) {
      g.strokeStyle = 'rgba(20,14,6,0.22)'; g.lineWidth = 1 / z;
      g.beginPath();
      for (let s = Math.max(0, sMin); s <= Math.min(2 * w.size - 2, sMax); s++) {
        let d = dMin; if (((d + s) & 1) !== 0) d++;
        for (; d <= dMax; d += 2) {
          const x = (s + d) >> 1, y = (s - d) >> 1;
          if (!w.inBounds(x, y)) continue;
          const sx = (x - y) * HW, sy = (x + y) * HH - w.height(x, y) * LH;
          g.moveTo(sx, sy); g.lineTo(sx + HW, sy + HH); g.lineTo(sx, sy + TH); g.lineTo(sx - HW, sy + HH); g.closePath();
        }
      }
      g.stroke();
    }
    if (hover) {
      const [hx, hy] = hover;
      const sx = (hx - hy) * HW, sy = (hx + hy) * HH - w.height(hx, hy) * LH;
      g.strokeStyle = 'rgba(255,236,170,0.9)'; g.lineWidth = Math.max(1, 1.5 / z);
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + HW, sy + HH); g.lineTo(sx, sy + TH); g.lineTo(sx - HW, sy + HH); g.closePath(); g.stroke();
    }
    for (const m of markers) {
      const age = time - m.t;
      if (age > 0.9) continue;
      const [sx, sy] = toScreen(m.x + 0.5, m.y + 0.5, m.z);
      const r = 1 - age / 0.9;
      g.strokeStyle = `rgba(120,250,110,${r})`; g.lineWidth = 2 / Math.max(z, 0.5);
      g.beginPath(); g.ellipse(sx, sy, 6 + 16 * r, 3 + 8 * r, 0, 0, Math.PI * 2); g.stroke();
    }

    // jednostki i budynki
    const behind = new Map<number, number>();
    const mark = (x: number, y: number, h: number) => {
      const key = y * w.size + x; const o = behind.get(key);
      if (o === undefined || h < o) behind.set(key, h);
    };
    for (const u of this.units) {
      const [sx, sy] = toScreen(u.x, u.y, u.z);
      if (sx < v.l - 40 || sx > v.r + 40 || sy < v.t - 10 || sy > v.b + 60) continue;
      entities.push({ d: u.x + u.y - 0.4, k: 2, x: 0, y: 0, ref: u });
      mark(Math.floor(u.x), Math.floor(u.y), u.z);
    }
    for (const b of this.buildings) entities.push({ d: b.x + b.y + 2.6, k: 3, x: b.x, y: b.y, ref: b });
    if (!baked) {
      for (const e of entities) if (e.k === 0) mark(e.x, e.y, w.height(e.x, e.y));
      for (let i = 0; i < lowTiles.length; i += 3) {
        const x = lowTiles[i], y = lowTiles[i + 1], h = lowTiles[i + 2];
        const R = Math.ceil(1 + h * 0.65);
        let hit = false;
        for (let dy = 0; dy <= R && !hit; dy++) for (let dx = 0; dx <= R; dx++) {
          if (!dx && !dy) continue;
          const hb = behind.get((y - dy) * w.size + (x - dx));
          if (hb !== undefined && hb < h) { hit = true; break; }
        }
        if (hit) entities.push({ d: x + y + 0.1, k: 1, x, y });
      }
    }
    entities.sort((a, b) => a.d - b.d);
    this.stats.entities = entities.length;
    const tiny = z < 0.22;
    for (const e of entities) {
      if (e.k === 0) this.drawObject(g, e.x, e.y);
      else if (e.k === 1) this.drawTile(g, e.x, e.y, anim);
      else if (e.k === 3) {
        const b = e.ref as Building;
        const sx = (b.x - b.y) * HW, sy = (b.x + b.y) * HH - w.height(b.x, b.y) * LH;
        g.drawImage(b.sprite.img, sx - b.sprite.ax, sy - b.sprite.ay, b.sprite.w, b.sprite.h);
      } else {
        const u = e.ref as Unit;
        const [sx, sy] = toScreen(u.x, u.y, u.z);
        if (tiny) {
          g.fillStyle = selected.has(u.id) ? '#9cff7a' : u.team ? '#e0503f' : '#4f86e8';
          g.fillRect(sx - 6, sy - 14, 12, 14);
          continue;
        }
        if (selected.has(u.id)) {
          g.strokeStyle = '#8af06a'; g.lineWidth = 1.6;
          g.beginPath(); g.ellipse(sx, sy, 11, 5.5, 0, 0, Math.PI * 2); g.stroke();
        }
        const frame = u.moving ? Math.floor(u.walk * 2) & 3 : 4;
        const sp = this.unitSprites[u.type][u.team][u.dir * 5 + frame];
        g.drawImage(sp.img, sx - sp.ax, sy - sp.ay, sp.w, sp.h);
      }
    }
  }

  /** Prostokąt zaznaczania w pikselach ekranu. */
  drawBox(x0: number, y0: number, x1: number, y1: number) {
    const g = this.ctx;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = 'rgba(140,240,110,0.12)'; g.strokeStyle = 'rgba(160,250,130,0.9)'; g.lineWidth = 1;
    const x = Math.min(x0, x1), y = Math.min(y0, y1), ww = Math.abs(x1 - x0), hh = Math.abs(y1 - y0);
    g.fillRect(x, y, ww, hh); g.strokeRect(x + 0.5, y + 0.5, ww, hh);
  }
}
