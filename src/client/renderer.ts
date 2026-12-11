// Renderer: teren rysuje WebGL (terrain.ts), a ta warstwa 2D nad nim rysuje to, co stoi na terenie:
// drzewa, ozdoby, budynki, jednostki, pociski i efekty (dym z kominów, kurz spod stóp, iskry przy trafieniach).
// Przy dużym oddaleniu drzewa i złoża trafiają do gotowych obrazów chunków (LRU), żeby nie rysować ich pojedynczo.
import { Building, Corpse, Projectile, Relic, Unit } from '../sim/game';
import { MAX_LEVEL } from '../sim/mapgen';
import { hash2 } from '../sim/rng';
import { BUILDINGS, BuildingKind, RES_LIST, UNITS } from '../sim/rules';
import { O, T } from '../sim/terrain';
import { CHUNK, World } from '../sim/world';
import { HH, HW, LH, toScreen, toTile } from './iso';
import { DecorKind, ObjectSprites, Sprite, TEAM_COLORS, UNIT_FRAMES, UnitSprites, WALLS_FALLBACK, WALL_DIRS, WallSprites } from './sprites';
import type { Vision } from '../sim/vision';
import { ARTIFACTS, daylight } from '../sim/rules';
import { TerrainGL } from './terrain';
import type { SpritePack } from './pack';

/** To, czego renderer potrzebuje ze stanu gry (lokalnego albo z serwera). */
export interface RenderState {
  readonly world: World;
  readonly units: Unit[];
  readonly buildings: Building[];
  readonly projectiles: Projectile[];
  readonly corpses: Corpse[];
  readonly time: number;
  /** Mgła wojny gracza (null: widać wszystko). */
  readonly vision: Vision | null;
  readonly relics: Relic[];
  readonly me: number;
  building(id: number): Building | undefined;
  friendly(a: number, b: number): boolean;
  /** Indeks barwy drużyny w TEAM_COLORS i arkuszach sprite'ów. */
  color(team: number): number;
}

export interface Selection { units: Set<number>; building: number | null; }
export interface Ghost { kind: BuildingKind; x: number; y: number; ok: boolean; /** Linia muru: kafelki i czy każdy jest wolny. */ tiles?: [number, number, boolean][]; }
export interface Marker { x: number; y: number; z: number; t: number; }
export interface Camera { x: number; y: number; zoom: number; }

interface CacheEntry { canvas: HTMLCanvasElement; rev: number; used: number; px: number; }
interface Entity { d: number; k: number; x: number; y: number; ref?: Unit | Building | Corpse | Relic; }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; r0: number; r1: number; color: string; alpha: number; }

const TREE_MARGIN = 96;
const RISE = MAX_LEVEL * LH;
const CACHE_LIMIT_PX = 40e6;
const MAX_PARTICLES = 700;
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 2;
export const RES_COLOR = ['#d8b24a', '#8a5a2b', '#a9a49a', '#f2cf4e', '#7d8a96'];
/** Tempo animacji akcji (klatek na sekundę); domyślnie 6. */
const ACTION_RATE: Partial<Record<string, number>> = { peasant: 5, crossbowman: 2.5, skrogue: 2.5, sorcerer: 2.2, skmage: 2.2, skgiant: 3.5 };

export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  cam: Camera = { x: 0, y: 0, zoom: 1 };
  dpr = 1;
  world!: World;
  game!: RenderState;
  showGrid = false;
  /** Ozdoby, kołysanie drzew, dym, kurz, iskry i cienie chmur. */
  effects = true;
  stats = { mode: '', entities: 0, cached: 0, terrainChunks: 0 };
  private cache = new Map<string, CacheEntry>();
  private cachePx = 0;
  private frame = 0;
  private particles: Particle[] = [];
  private lastHp = new Map<number, number>();
  private smokeT = new Map<number, number>();
  private lastTime = 0;
  walls: WallSprites = WALLS_FALLBACK();

  constructor(readonly canvas: HTMLCanvasElement, readonly terrain: TerrainGL, public objs: ObjectSprites,
    public unitSprites: UnitSprites, public bldSprites: Record<BuildingKind, Sprite[]>, readonly decor: Record<DecorKind, Sprite[]>) {
    this.ctx = canvas.getContext('2d')!;
  }

  /** Podmienia grafikę na sprite'y z modeli 3D (tylko te, które są w arkuszach). */
  useSprites(p: SpritePack) {
    this.unitSprites = { ...this.unitSprites, ...p.units };
    this.bldSprites = { ...this.bldSprites, ...p.buildings };
    this.objs = { ...this.objs, ...p.objects };
    if (p.walls) this.walls = p.walls;
    this.cache.clear(); this.cachePx = 0;
  }

  /** Czy gracz widzi tę jednostkę (swoi i sojusznicy zawsze, wrogowie tylko poza mgłą). */
  seesUnit(u: { x: number; y: number; team: number }): boolean {
    const v = this.game.vision;
    return !v || this.game.friendly(u.team, this.game.me) || v.visible(u.x, u.y);
  }

  seesBuilding(b: Building): boolean {
    const v = this.game.vision;
    return !v || this.game.friendly(b.team, this.game.me) || v.seenBuildings.has(b.id) || v.visibleRect(b.x, b.y, b.size);
  }

  private unitSprite(u: { type: string; team: number }, frame: number): Sprite {
    const set = this.unitSprites[u.type as keyof UnitSprites] ?? this.unitSprites.swordsman;
    const byTeam = set[this.game.color(u.team)] ?? set[0];
    return byTeam[frame] ?? byTeam[0];
  }

  setGame(game: RenderState) {
    this.game = game; this.world = game.world;
    this.terrain.setWorld(game.world);
    this.cache.clear(); this.cachePx = 0;
    this.particles = []; this.lastHp.clear(); this.smokeT.clear();
  }

  get cssW() { return this.canvas.width / this.dpr; }
  get cssH() { return this.canvas.height / this.dpr; }

  screenToWorld(px: number, py: number): [number, number] {
    return [this.cam.x + (px - this.cssW / 2) / this.cam.zoom, this.cam.y + (py - this.cssH / 2) / this.cam.zoom];
  }

  worldToScreen(wx: number, wy: number): [number, number] {
    return [(wx - this.cam.x) * this.cam.zoom + this.cssW / 2, (wy - this.cam.y) * this.cam.zoom + this.cssH / 2];
  }

  /** Kafelek pod punktem ekranu: promień schodzi od najwyższego poziomu, aż trafi w powierzchnię terenu. */
  pickTile(wx: number, wy: number): [number, number] | null {
    const w = this.world;
    for (let h = MAX_LEVEL + 0.2; h >= -0.05; h -= 0.1) {
      const [tx, ty] = toTile(wx, wy + h * LH);
      if (tx < 0 || ty < 0 || tx >= w.size || ty >= w.size) continue;
      if (w.surface(tx, ty) >= h) return [Math.floor(tx), Math.floor(ty)];
    }
    const [tx, ty] = toTile(wx, wy);
    return w.inBounds(Math.floor(tx), Math.floor(ty)) ? [Math.floor(tx), Math.floor(ty)] : null;
  }

  pickUnit(wx: number, wy: number, units: Unit[]): Unit | null {
    let best: Unit | null = null, bd = -Infinity;
    for (const u of units) {
      if (!this.seesUnit(u)) continue;
      const [sx, sy] = toScreen(u.x, u.y, u.z);
      const big = UNITS[u.type].radius ?? 0.55, hw = 11 * big / 0.55, top = UNITS[u.type].mounted ? 46 : u.type === 'skgiant' ? 60 : 36;
      if (wx > sx - hw && wx < sx + hw && wy > sy - top && wy < sy + 4 && u.x + u.y > bd) { best = u; bd = u.x + u.y; }
    }
    return best;
  }

  pickBuilding(wx: number, wy: number): Building | null {
    const t = this.pickTile(wx, wy);
    let best: Building | null = null;
    for (const b of this.game.buildings) {
      if (!this.seesBuilding(b)) continue;
      if (t && t[0] >= b.x && t[1] >= b.y && t[0] < b.x + b.size && t[1] < b.y + b.size) return b;
      // trafienie w ściany i dach nad podstawą
      const sp = this.bldSprites[b.kind][this.game.color(b.team)];
      const sx = (b.x - b.y) * HW, sy = (b.x + b.y) * HH - this.world.footprint(b.x, b.y, b.size).h * LH;
      const half = b.size * HW * 0.7;
      if (b.kind !== 'farm' && b.size > 1 && wx > sx - half && wx < sx + half && wy > sy - sp.ay + 40 && wy < sy + b.size * HH) best = b;
    }
    return best;
  }

  private viewRect() {
    const hw = this.cssW / 2 / this.cam.zoom, hh = this.cssH / 2 / this.cam.zoom;
    return { l: this.cam.x - hw, r: this.cam.x + hw, t: this.cam.y - hh, b: this.cam.y + hh };
  }

  /** Punkt narożnika kafelków na ekranie świata, na wysokości terenu. */
  private cornerPt(x: number, y: number): [number, number] {
    return [(x - y) * HW, (x + y) * HH - this.world.corner(x, y) * LH];
  }

  /** Obrys n×n kafelków dopasowany do zboczy (po narożnikach na brzegu). */
  private outline(g: CanvasRenderingContext2D, x: number, y: number, n: number) {
    g.beginPath();
    const pts: [number, number][] = [];
    for (let i = 0; i < n; i++) pts.push(this.cornerPt(x + i, y));
    for (let i = 0; i < n; i++) pts.push(this.cornerPt(x + n, y + i));
    for (let i = n; i > 0; i--) pts.push(this.cornerPt(x + i, y + n));
    for (let i = n; i > 0; i--) pts.push(this.cornerPt(x, y + i));
    g.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
    g.closePath();
  }

  // ---------- obiekty i ozdoby ----------

  private drawObject(g: CanvasRenderingContext2D, x: number, y: number, time: number, sway: boolean) {
    const w = this.world, o = w.obj(x, y);
    const list = this.objs[o];
    if (!list) return;
    const look = w.look(x, y);
    const sp = list[(look & 3) % list.length];
    const rocky = o === O.STONE || o === O.GOLD;
    const jx = rocky ? 0 : ((x * 7 + y * 13) % 7) - 3;
    const jy = rocky ? 0 : ((x * 11 + y * 5) % 5) - 2;
    const sx = (x - y) * HW + jx, sy = (x + y) * HH - w.height(x, y) * LH + HH + jy;
    if (sway && (o === O.OAK || o === O.PINE)) {
      // korona lekko kołysze się na wietrze; każde drzewo we własnym rytmie
      const shear = Math.sin(time * 1.3 + x * 0.37 + y * 0.71) * 0.028 + Math.sin(time * 0.37 + x * 0.11) * 0.012;
      g.save();
      g.transform(1, 0, -shear, 1, sx + shear * sy, 0);
      g.drawImage(sp.img, -sp.ax, sy - sp.ay, sp.w, sp.h);
      g.restore();
    } else g.drawImage(sp.img, sx - sp.ax, sy - sp.ay, sp.w, sp.h);
  }

  /** Ozdoba kafelka (trawa, kwiaty, kamyki, trzciny…) wynikająca z seeda: każdy gracz widzi te same. */
  private decorAt(x: number, y: number): [DecorKind, number, number, number] | null {
    const w = this.world;
    if (w.obj(x, y) !== O.NONE) return null;
    const t = w.terrain(x, y);
    const r = hash2(x, y, 0x5eed + w.gen.seedNum);
    let k: DecorKind | null = null;
    const nearWater = () => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const n = w.terrain(x + dx, y + dy); return n === T.SHALLOW || n === T.DEEP; });
    const nearLand = () => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const n = w.terrain(x + dx, y + dy); return n !== T.SHALLOW && n !== T.DEEP; });
    switch (t) {
      case T.GRASS: k = r < 0.07 ? 'tuft' : r < 0.095 ? 'flowers' : null; break;
      case T.MEADOW: k = r < 0.09 ? 'flowers' : r < 0.17 ? 'tuft' : null; break;
      case T.DRY: k = r < 0.06 ? 'dryTuft' : r < 0.09 ? 'pebbles' : null; break;
      case T.DIRT: k = r < 0.07 ? 'pebbles' : r < 0.09 ? 'dryTuft' : null; break;
      case T.FOREST: k = r < 0.12 ? 'fern' : r < 0.17 ? 'mushrooms' : r < 0.2 ? 'log' : null; break;
      case T.SAND: k = r < 0.3 && nearWater() ? 'reeds' : r < 0.04 ? 'pebbles' : null; break;
      case T.SHALLOW: k = r < 0.2 && nearLand() ? (r < 0.11 ? 'reeds' : 'lily') : null; break;
    }
    if (!k || w.walkCost(x, y) === 0 && t !== T.SHALLOW) return null;
    const r2 = hash2(x, y, 0xdec0 + w.gen.seedNum);
    return [k, Math.floor(r2 * 16), (r2 * 2 - 1) * 14, (hash2(y, x, 77) * 2 - 1) * 6];
  }

  private drawDecor(g: CanvasRenderingContext2D, x: number, y: number) {
    const d = this.decorAt(x, y);
    if (!d) return;
    const [k, v, ox, oy] = d;
    const list = this.decor[k], sp = list[v % list.length];
    const fx = x + 0.5 + (ox / HW + oy / HH) / 4, fy = y + 0.5 + (oy / HH - ox / HW) / 4;
    const [sx, sy] = toScreen(fx, fy, this.world.surface(fx, fy));
    g.drawImage(sp.img, sx - sp.ax, sy - sp.ay, sp.w, sp.h);
  }

  // ---------- obrazy chunków (drzewa i złoża przy dużym oddaleniu) ----------

  private chunkBounds(cx: number, cy: number) {
    const x0 = cx * CHUNK, y0 = cy * CHUNK;
    return {
      minX: (x0 - y0 - CHUNK) * HW - 40, maxX: (x0 - y0 + CHUNK) * HW + 40,
      minY: (x0 + y0) * HH - RISE - TREE_MARGIN, maxY: (x0 + y0 + 2 * CHUNK) * HH + 8,
    };
  }

  private buildChunk(scale: number, cx: number, cy: number): CacheEntry {
    const w = this.world;
    const bnd = this.chunkBounds(cx, cy);
    const c = document.createElement('canvas');
    c.width = Math.ceil((bnd.maxX - bnd.minX) * scale);
    c.height = Math.ceil((bnd.maxY - bnd.minY) * scale);
    const g = c.getContext('2d')!;
    g.setTransform(scale, 0, 0, scale, -bnd.minX * scale, -bnd.minY * scale);
    const x0 = cx * CHUNK, y0 = cy * CHUNK;
    for (let s = 0; s <= 2 * CHUNK - 2; s++) {
      for (let lx = Math.max(0, s - (CHUNK - 1)); lx <= Math.min(CHUNK - 1, s); lx++) {
        const x = x0 + lx, y = y0 + s - lx;
        if (w.inBounds(x, y) && w.obj(x, y)) this.drawObject(g, x, y, 0, false);
      }
    }
    const px = c.width * c.height;
    this.cachePx += px;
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

  // ---------- efekty ----------

  private emit(p: Partial<Particle> & { x: number; y: number }) {
    if (this.particles.length >= MAX_PARTICLES) return;
    this.particles.push({ vx: 0, vy: 0, life: 0, max: 1, r0: 1, r1: 3, color: '#ccc', alpha: 0.5, ...p });
  }

  private updateEffects(dt: number, v: { l: number; r: number; t: number; b: number }, time: number) {
    const w = this.world;
    for (const b of this.game.buildings) {
      if (!b.done || (b.kind !== 'house' && b.kind !== 'townhall' && b.kind !== 'barracks' && b.kind !== 'stable') || !this.seesBuilding(b)) continue;
      const sp = this.bldSprites[b.kind][this.game.color(b.team)];
      const sx = (b.x - b.y) * HW, sy = (b.x + b.y) * HH - w.footprint(b.x, b.y, b.size).h * LH;
      const top = sy + b.size * HH - (sp.ay - 44);
      if (sx < v.l - 100 || sx > v.r + 100 || top < v.t - 100 || top > v.b + 100) continue;
      const next = this.smokeT.get(b.id) ?? 0;
      if (time < next) continue;
      this.smokeT.set(b.id, time + 0.22 + Math.random() * 0.2);
      this.emit({ x: sx + b.size * 7, y: top + 10, vx: 4 + Math.random() * 4, vy: -13 - Math.random() * 5, max: 3.4, r0: 3, r1: 10, color: '#d2cbbd', alpha: 0.5 });
    }
    for (const u of this.game.units) {
      const prev = this.lastHp.get(u.id);
      const [sx, sy] = toScreen(u.x, u.y, u.z);
      const on = this.seesUnit(u) && sx > v.l - 30 && sx < v.r + 30 && sy > v.t - 30 && sy < v.b + 60;
      if (on && prev !== undefined && u.hp < prev) {
        for (let i = 0; i < 6; i++) {
          const a = Math.random() * Math.PI * 2, s = 30 + Math.random() * 40;
          this.emit({ x: sx, y: sy - 18, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, max: 0.35, r0: 1.4, r1: 0.4, color: i % 2 ? '#f2e2b8' : '#b8322a', alpha: 0.95 });
        }
      }
      this.lastHp.set(u.id, u.hp);
      if (on && u.moving && Math.random() < dt * 3) {
        const t = w.terrain(Math.floor(u.x), Math.floor(u.y));
        if (t === T.DIRT || t === T.DRY || t === T.SAND) this.emit({ x: sx + (Math.random() - 0.5) * 6, y: sy - 1, vx: (Math.random() - 0.5) * 6, vy: -5, max: 0.8, r0: 1.5, r1: 4.5, color: '#b49a6a', alpha: 0.4 });
      }
    }
    if (this.lastHp.size > this.game.units.length * 2 + 50) {
      const alive = new Set(this.game.units.map(u => u.id));
      for (const id of this.lastHp.keys()) if (!alive.has(id)) this.lastHp.delete(id);
    }
    for (const p of this.particles) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.99; }
    this.particles = this.particles.filter(p => p.life < p.max);
  }

  private drawParticles(g: CanvasRenderingContext2D) {
    for (const p of this.particles) {
      const f = p.life / p.max;
      g.globalAlpha = p.alpha * (1 - f) * Math.min(1, p.life * 8);
      g.fillStyle = p.color;
      g.beginPath(); g.arc(p.x, p.y, p.r0 + (p.r1 - p.r0) * f, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
  }

  // ---------- klatka ----------

  render(time: number, sel: Selection, hover: [number, number] | null, markers: Marker[], ghost: Ghost | null) {
    const selected = sel.units;
    this.frame++;
    const dt = Math.max(0, Math.min(0.1, time - this.lastTime));
    this.lastTime = time;
    const cam = this.cam, w = this.world, z = cam.zoom;
    const fx = this.effects && z >= 0.45;
    this.terrain.render(cam, this.dpr, time, this.showGrid, this.effects);
    this.stats.terrainChunks = this.terrain.stats.chunks;

    const g = this.ctx;
    const k = this.dpr * z;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(k, 0, 0, k, this.canvas.width / 2 - cam.x * k, this.canvas.height / 2 - cam.y * k);
    g.imageSmoothingEnabled = true;

    const v = this.viewRect();
    const baked = z < 0.375;
    const sway = fx && z >= 0.6;
    const entities: Entity[] = [];
    const fog = this.game.vision;
    this.terrain.setFog(fog);

    if (!baked) {
      this.stats.mode = 'obiekty na bieżąco';
      // zakres widocznych kafelków: s = x + y (rząd), d = x − y (kolumna)
      const sMin = Math.floor(v.t / HH) - 2, sMax = Math.ceil((v.b + RISE + TREE_MARGIN) / HH) + 2;
      const dMin = Math.floor(v.l / HW) - 2, dMax = Math.ceil(v.r / HW) + 2;
      for (let s = Math.max(0, sMin); s <= Math.min(2 * w.size - 2, sMax); s++) {
        let d = dMin; if (((d + s) & 1) !== 0) d++;
        for (; d <= dMax; d += 2) {
          const x = (s + d) >> 1, y = (s - d) >> 1;
          if (x < 0 || y < 0 || x >= w.size || y >= w.size) continue;
          const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
          if (!w.hasChunk(cx, cy)) continue; // teren jeszcze się generuje
          if (fog && !fog.isExplored(x, y)) continue;
          if (w.obj(x, y)) entities.push({ d: x + y + 0.6, k: 0, x, y });
          else if (fx) this.drawDecor(g, x, y);
        }
      }
    } else {
      const scale = Math.min(1, (z >= 0.1875 ? 0.25 : 0.125) * this.dpr);
      this.stats.mode = `obrazy chunków ×${scale}`;
      const n = w.chunksPerSide;
      const missing: [number, number, number][] = [];
      const draw: [number, number, CacheEntry | null][] = [];
      for (let cs = 0; cs <= 2 * n - 2; cs++) {
        for (let cx = Math.max(0, cs - n + 1); cx <= Math.min(n - 1, cs); cx++) {
          const cy = cs - cx;
          if (!w.hasChunk(cx, cy)) continue;
          const b = this.chunkBounds(cx, cy);
          if (b.maxX < v.l || b.minX > v.r || b.maxY < v.t || b.minY > v.b) continue;
          const key = `${scale}|${cx}|${cy}`;
          let e = this.cache.get(key) || null;
          if (e && e.rev !== w.chunk(cx, cy).revision) { this.cache.delete(key); this.cachePx -= e.px; e = null; }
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
        if (i >= 2 && performance.now() - t0 > 6) break;
        const [cx, cy] = missing[i];
        const e = this.buildChunk(scale, cx, cy);
        this.cache.set(`${scale}|${cx}|${cy}`, e); built.set(`${cx}|${cy}`, e);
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
    }

    for (const b of this.game.buildings) if (b.kind === 'farm' && this.seesBuilding(b)) this.drawBuilding(g, b, sel.building === b.id);
    if (hover && !ghost) {
      this.outline(g, hover[0], hover[1], 1);
      g.strokeStyle = 'rgba(255,236,170,0.9)'; g.lineWidth = Math.max(1, 1.5 / z); g.stroke();
    }
    for (const m of markers) {
      const age = time - m.t;
      if (age > 0.9) continue;
      const [sx, sy] = toScreen(m.x + 0.5, m.y + 0.5, w.height(m.x, m.y));
      const r = 1 - age / 0.9;
      g.strokeStyle = `rgba(120,250,110,${r})`; g.lineWidth = 2 / Math.max(z, 0.5);
      g.beginPath(); g.ellipse(sx, sy, 6 + 16 * r, 3 + 8 * r, 0, 0, Math.PI * 2); g.stroke();
    }
    if (ghost) this.drawGhost(g, ghost);
    const sb = sel.building !== null ? this.game.building(sel.building) : undefined;
    if (sb && sb.rally) {
      const [rx, ry] = sb.rally;
      const [px, py] = toScreen(rx + 0.5, ry + 0.5, w.height(rx, ry));
      g.strokeStyle = '#4a3420'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - 22); g.stroke();
      g.fillStyle = TEAM_COLORS[this.game.color(sb.team)]; g.beginPath(); g.moveTo(px, py - 22); g.lineTo(px + 11, py - 18); g.lineTo(px, py - 14); g.closePath(); g.fill();
    }

    // jednostki, budynki, polegli: wspólne sortowanie według głębi
    for (const u of this.game.units) {
      const [sx, sy] = toScreen(u.x, u.y, u.z);
      if (sx < v.l - 60 || sx > v.r + 60 || sy < v.t - 10 || sy > v.b + 80) continue;
      if (!this.seesUnit(u)) continue;
      entities.push({ d: u.x + u.y - 0.4, k: 2, x: 0, y: 0, ref: u });
    }
    for (const b of this.game.buildings) {
      if (b.kind === 'farm' || !this.seesBuilding(b)) continue;
      const sx = (b.x - b.y) * HW, sy = (b.x + b.y) * HH;
      if (sx < v.l - 200 || sx > v.r + 200 || sy < v.t - 60 || sy > v.b + 300 + RISE) continue;
      entities.push({ d: b.x + b.y + b.size - 1 + 0.6, k: 3, x: b.x, y: b.y, ref: b });
    }
    for (const c of this.game.corpses) if (!fog || fog.visible(c.x, c.y)) entities.push({ d: c.x + c.y - 0.45, k: 4, x: 0, y: 0, ref: c });
    for (const r of this.game.relics) if (!fog || fog.isExplored(r.x, r.y)) entities.push({ d: r.x + r.y + 0.5, k: 5, x: r.x, y: r.y, ref: r });
    entities.sort((a, b) => a.d - b.d);
    this.stats.entities = entities.length;
    const tiny = z < 0.22;
    for (const e of entities) {
      if (e.k === 0) this.drawObject(g, e.x, e.y, time, sway);
      else if (e.k === 5) this.drawRelic(g, e.ref as Relic, time);
      else if (e.k === 3) this.drawBuilding(g, e.ref as Building, sel.building === (e.ref as Building).id);
      else if (e.k === 4) {
        const c = e.ref as Corpse;
        const a = Math.max(0, 1 - (this.game.time - c.t) / 3);
        const [sx, sy] = toScreen(c.x, c.y, c.z);
        const sp = this.unitSprite(c, c.dir * UNIT_FRAMES + 4);
        const fall = Math.min(1, (this.game.time - c.t) * 4);
        g.save(); g.globalAlpha = a * 0.85;
        g.translate(sx, sy - 2); g.rotate(1.35 * fall); g.scale(0.9, 0.9);
        g.drawImage(sp.img, -sp.ax, -sp.ay + 8 * fall, sp.w, sp.h);
        g.restore();
      } else {
        const u = e.ref as Unit;
        const [sx, sy] = toScreen(u.x, u.y, u.z);
        if (tiny) {
          g.fillStyle = selected.has(u.id) ? '#9cff7a' : TEAM_COLORS[this.game.color(u.team)];
          g.fillRect(sx - 6, sy - 14, 12, 14);
          continue;
        }
        const isSel = selected.has(u.id);
        const rr = (UNITS[u.type].radius ?? 0.55) / 0.55;
        if (isSel) {
          g.strokeStyle = '#8af06a'; g.lineWidth = 1.6;
          g.beginPath(); g.ellipse(sx, sy, 10 * rr, 5 * rr, 0, 0, Math.PI * 2); g.stroke();
        }
        const frame = u.moving ? Math.floor(u.walk * 2) & 3
          : u.working ? 5 + Math.floor(time * (ACTION_RATE[u.type] ?? 6) + u.id * 0.37) % 3 : 4;
        const sp = this.unitSprite(u, u.dir * UNIT_FRAMES + frame);
        const an = UNITS[u.type].animal;
        // młode zwierzę jest mniejsze
        const k = an && u.age < an.grow ? 0.62 + 0.38 * Math.max(0, u.age / an.grow) : 1;
        if (k !== 1) g.drawImage(sp.img, sx - sp.ax * k, sy - sp.ay * k, sp.w * k, sp.h * k);
        else g.drawImage(sp.img, sx - sp.ax, sy - sp.ay, sp.w, sp.h);
        if (u.carryN > 0 && u.carry) {
          g.fillStyle = RES_COLOR[RES_LIST.indexOf(u.carry)];
          g.strokeStyle = 'rgba(30,20,10,0.8)'; g.lineWidth = 0.8;
          g.beginPath(); g.arc(sx + 7, sy - 22, 3.2, 0, Math.PI * 2); g.fill(); g.stroke();
        }
        const max = u.maxHp || UNITS[u.type].hp;
        const top = sy - Math.min(sp.ay * k, 40 * rr + 4);
        if (isSel || u.hp < max) this.hpBar(g, sx, top, 18 * Math.min(1.6, rr), u.hp / max);
        if (u.rank > 0) this.chevrons(g, sx - 9 * Math.min(1.6, rr) - 4, top + 1, u.rank);
      }
    }
    // pociski
    g.strokeStyle = '#3b2a18'; g.lineWidth = 1.3;
    for (const p of this.game.projectiles) {
      const f = p.t / p.dur;
      if (fog && !fog.visible(p.sx + (p.tx - p.sx) * f, p.sy + (p.ty - p.sy) * f)) continue;
      if (p.kind === 1) {
        // czar: świecąca kula lecąca łukiem
        const x = p.sx + (p.tx - p.sx) * f, y = p.sy + (p.ty - p.sy) * f, pz = p.sz + (p.tz - p.sz) * f;
        const [ax, ay] = toScreen(x, y, pz);
        const lift = 20 + Math.sin(f * Math.PI) * 18;
        const grd = g.createRadialGradient(ax, ay - lift, 0, ax, ay - lift, 7);
        grd.addColorStop(0, 'rgba(255,240,255,1)'); grd.addColorStop(0.4, 'rgba(190,110,255,0.85)'); grd.addColorStop(1, 'rgba(120,40,200,0)');
        g.fillStyle = grd; g.beginPath(); g.arc(ax, ay - lift, 7, 0, Math.PI * 2); g.fill();
        continue;
      }
      const x = p.sx + (p.tx - p.sx) * f, y = p.sy + (p.ty - p.sy) * f, pz = p.sz + (p.tz - p.sz) * f;
      const [ax, ay] = toScreen(x, y, pz);
      const lift = 18 + Math.sin(f * Math.PI) * 26;
      const f2 = Math.min(1, f + 0.06);
      const [bx, by] = toScreen(p.sx + (p.tx - p.sx) * f2, p.sy + (p.ty - p.sy) * f2, pz);
      const lift2 = 18 + Math.sin(f2 * Math.PI) * 26;
      g.beginPath(); g.moveTo(ax, ay - lift); g.lineTo(bx, by - lift2); g.stroke();
    }
    if (fx) { this.updateEffects(dt, v, time); this.drawParticles(g); }
    else this.particles = [];
    this.drawNight(g, v);
  }

  /** Belki stopnia weterana (złote szewrony) obok paska zdrowia. */
  private chevrons(g: CanvasRenderingContext2D, x: number, y: number, rank: number) {
    g.strokeStyle = '#2a1a08'; g.lineWidth = 2.6; g.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < rank; i++) {
        const yy = y - i * 2.6;
        g.beginPath(); g.moveTo(x - 2.4, yy); g.lineTo(x, yy - 1.8); g.lineTo(x + 2.4, yy); g.stroke();
      }
      g.strokeStyle = rank === 3 ? '#ffe680' : '#e8b84a'; g.lineWidth = 1.2;
    }
    g.lineCap = 'butt';
  }

  /** Artefakt: kamienny postument z unoszącym się, pulsującym klejnotem. */
  private drawRelic(g: CanvasRenderingContext2D, r: Relic, time: number) {
    const h = this.world.footprint(r.x, r.y, 1).h;
    const [sx, sy] = toScreen(r.x + 0.5, r.y + 0.5, h);
    const col = ARTIFACTS[r.kind].color;
    g.fillStyle = '#8f8778'; g.strokeStyle = 'rgba(40,30,20,0.6)'; g.lineWidth = 1;
    g.beginPath(); g.ellipse(sx, sy, 13, 6.5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#a69e8d';
    g.fillRect(sx - 7, sy - 14, 14, 12);
    g.fillStyle = '#7d7566'; g.fillRect(sx, sy - 14, 7, 12);
    g.fillStyle = '#b8b09e'; g.beginPath(); g.ellipse(sx, sy - 14, 9, 4.5, 0, 0, Math.PI * 2); g.fill();
    const bob = Math.sin(time * 2 + r.id) * 2.5, gy = sy - 27 + bob;
    const pulse = 0.75 + 0.25 * Math.sin(time * 3 + r.id);
    const grd = g.createRadialGradient(sx, gy, 0, sx, gy, 18 * pulse);
    grd.addColorStop(0, col); grd.addColorStop(0.35, col + 'aa'); grd.addColorStop(1, col + '00');
    g.fillStyle = grd; g.beginPath(); g.arc(sx, gy, 18 * pulse, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.strokeStyle = col; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(sx, gy - 6); g.lineTo(sx + 4, gy); g.lineTo(sx, gy + 6); g.lineTo(sx - 4, gy); g.closePath(); g.fill(); g.stroke();
  }

  /** Noc: przyciemnia jednostki i budynki (teren ciemnieje w shaderze), w oknach i przy zamkach palą się światła. */
  private drawNight(g: CanvasRenderingContext2D, v: { l: number; r: number; t: number; b: number }) {
    const light = daylight(this.game.time);
    this.terrain.light = light;
    if (light >= 0.999) return;
    const dark = 1 - light;
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = `rgba(14,22,58,${0.55 * dark})`;
    g.fillRect(v.l - 50, v.t - 50, v.r - v.l + 100, v.b - v.t + 100);
    g.globalCompositeOperation = 'lighter';
    const fog = this.game.vision;
    const t = this.game.time;
    for (const b of this.game.buildings) {
      if (!b.done || b.kind === 'farm' || b.kind === 'wall' || b.kind === 'pen') continue;
      if (fog && !this.seesBuilding(b)) continue;
      const [sx, sy] = toScreen(b.x + b.size / 2, b.y + b.size / 2, this.world.footprint(b.x, b.y, b.size).h);
      if (sx < v.l - 80 || sx > v.r + 80 || sy < v.t - 80 || sy > v.b + 120) continue;
      const flick = 0.85 + 0.15 * Math.sin(t * 9 + b.id * 3.1) * Math.sin(t * 5.3 + b.id);
      const R = (14 + b.size * 12) * flick;
      const grd = g.createRadialGradient(sx, sy - 10, 0, sx, sy - 10, R);
      grd.addColorStop(0, `rgba(255,170,70,${0.55 * dark})`); grd.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(sx, sy - 10, R, 0, Math.PI * 2); g.fill();
    }
    for (const r of this.game.relics) {
      if (fog && !fog.isExplored(r.x, r.y)) continue;
      const [sx, sy] = toScreen(r.x + 0.5, r.y + 0.5, this.world.footprint(r.x, r.y, 1).h);
      const grd = g.createRadialGradient(sx, sy - 24, 0, sx, sy - 24, 34);
      grd.addColorStop(0, ARTIFACTS[r.kind].color + '99'); grd.addColorStop(1, ARTIFACTS[r.kind].color + '00');
      g.fillStyle = grd; g.beginPath(); g.arc(sx, sy - 24, 34, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  private hpBar(g: CanvasRenderingContext2D, x: number, y: number, w: number, f: number) {
    f = Math.max(0, Math.min(1, f));
    g.fillStyle = 'rgba(20,12,6,0.85)'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
    g.fillStyle = f > 0.6 ? '#6fd04a' : f > 0.3 ? '#e0b032' : '#d6402e';
    g.fillRect(x - w / 2, y, w * f, 3);
  }

  /** Odcinek muru: słup i ramiona do sąsiednich odcinków (te z tyłu przed słupem, te z przodu po nim). */
  private drawWall(g: CanvasRenderingContext2D, b: Building, selected: boolean) {
    const W = this.walls, w = this.world;
    const h = w.footprint(b.x, b.y, 1).h;
    const sx = (b.x - b.y) * HW, sy = (b.x + b.y) * HH - h * LH + HH;
    const linked = (dx: number, dy: number) => this.game.buildings.some(o => o !== b && o.team === b.team && (o.kind === 'wall' || o.kind === 'gate') && o.x === b.x + dx && o.y === b.y + dy);
    const links = WALL_DIRS.map(([dx, dy]) => linked(dx, dy));
    if (selected) { this.outline(g, b.x, b.y, 1); g.strokeStyle = '#8af06a'; g.lineWidth = 2; g.stroke(); }
    g.save();
    if (!b.done) g.globalAlpha = 0.35 + 0.5 * b.progress;
    const put = (sp: Sprite) => g.drawImage(sp.img, sx - sp.ax, sy - sp.ay, sp.w, sp.h);
    if (b.kind === 'gate') {
      // brama w poprzek: ułożona wzdłuż muru, który ją otacza
      const alongY = (links[2] || links[6]) && !(links[0] || links[4]);
      const set = W.gate[alongY ? 1 : 0];
      put(set[this.game.color(b.team)] ?? set[0]);
    } else {
      const back = [4, 5, 6, 3, 7], front = [0, 1, 2];
      for (const i of back) if (links[i]) put(W.arms[i]);
      put(W.post);
      for (const i of front) if (links[i]) put(W.arms[i]);
    }
    g.restore();
    if (selected || b.hp < b.maxHp) this.hpBar(g, sx, sy - 44, 22, b.hp / b.maxHp);
  }

  private drawBuilding(g: CanvasRenderingContext2D, b: Building, selected: boolean) {
    if (b.kind === 'wall' || b.kind === 'gate') { this.drawWall(g, b, selected); return; }
    const sp = this.bldSprites[b.kind][this.game.color(b.team)];
    const h = this.world.footprint(b.x, b.y, b.size).h;
    const sx = (b.x - b.y) * HW, sy = (b.x + b.y) * HH - h * LH;
    if (selected) {
      this.outline(g, b.x, b.y, b.size);
      g.strokeStyle = '#8af06a'; g.lineWidth = 2; g.stroke();
    }
    if (b.done) g.drawImage(sp.img, sx - sp.ax, sy - sp.ay, sp.w, sp.h);
    else {
      // plac budowy: palisada z pali i budynek "rosnący" od podstawy
      this.outline(g, b.x, b.y, b.size);
      g.fillStyle = 'rgba(120,92,60,0.55)'; g.fill();
      g.strokeStyle = 'rgba(80,56,30,0.9)'; g.lineWidth = 1.2; g.setLineDash([4, 3]); g.stroke(); g.setLineDash([]);
      const p = Math.max(0.04, b.progress);
      const bottom = sy + b.size * HH * 2, visTop = sy + b.size * HH - (sp.ay - 44);
      const cut = bottom - p * (bottom - visTop);
      g.save(); g.beginPath(); g.rect(sx - sp.ax, cut, sp.w, bottom - cut + 4); g.clip();
      g.globalAlpha = 0.9; g.drawImage(sp.img, sx - sp.ax, sy - sp.ay, sp.w, sp.h);
      g.restore();
      g.strokeStyle = '#8a6a40'; g.lineWidth = 1.6;
      for (const [px, py] of [[sx - b.size * HW + 8, sy + b.size * HH], [sx, sy + b.size * HH * 2 - 4], [sx + b.size * HW - 8, sy + b.size * HH], [sx, sy + 6]]) {
        g.beginPath(); g.moveTo(px, py); g.lineTo(px, Math.max(cut, py - 30)); g.stroke();
      }
    }
    if (selected || b.hp < b.maxHp || !b.done) this.hpBar(g, sx, sy - (b.kind === 'farm' ? 12 : sp.ay - 34), 18 + b.size * 12, b.hp / b.maxHp);
    if (!b.done) {
      g.fillStyle = 'rgba(20,12,6,0.85)'; g.fillRect(sx - 20, sy - (b.kind === 'farm' ? 4 : sp.ay - 42), 40, 4);
      g.fillStyle = '#e8c86a'; g.fillRect(sx - 19, sy - (b.kind === 'farm' ? 3 : sp.ay - 43), 38 * b.progress, 2);
    }
  }

  private drawGhost(g: CanvasRenderingContext2D, gh: Ghost) {
    const n = BUILDINGS[gh.kind].size, w = this.world;
    if (gh.tiles) {
      for (const [x, y, ok] of gh.tiles) {
        if (!w.inBounds(x, y)) continue;
        this.outline(g, x, y, 1);
        g.fillStyle = ok ? 'rgba(120,240,100,0.3)' : 'rgba(240,80,60,0.35)'; g.fill();
        if (!ok) continue;
        const sp = this.walls.post;
        const sx = (x - y) * HW, sy = (x + y) * HH - w.footprint(x, y, 1).h * LH + HH;
        g.save(); g.globalAlpha = 0.5; g.drawImage(sp.img, sx - sp.ax, sy - sp.ay, sp.w, sp.h); g.restore();
      }
      return;
    }
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
      if (!w.inBounds(gh.x + dx, gh.y + dy)) continue;
      this.outline(g, gh.x + dx, gh.y + dy, 1);
      g.fillStyle = gh.ok ? 'rgba(120,240,100,0.28)' : 'rgba(240,80,60,0.35)'; g.fill();
    }
    if (!w.inBounds(gh.x, gh.y)) return;
    const sp = this.bldSprites[gh.kind][0];
    const h = w.footprint(gh.x, gh.y, n).h;
    const sx = (gh.x - gh.y) * HW, sy = (gh.x + gh.y) * HH - h * LH;
    g.save(); g.globalAlpha = 0.55; g.drawImage(sp.img, sx - sp.ax, sy - sp.ay, sp.w, sp.h); g.restore();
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
