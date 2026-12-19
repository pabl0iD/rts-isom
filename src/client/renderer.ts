// Renderer: teren rysuje WebGL (terrain.ts), a ta warstwa 2D nad nim rysuje to, co stoi na terenie:
// drzewa, ozdoby, budynki, jednostki, pociski i efekty (dym z kominów, kurz spod stóp, iskry przy trafieniach).
// Przy dużym oddaleniu drzewa i złoża trafiają do gotowych obrazów chunków (LRU), żeby nie rysować ich pojedynczo.
import { Barrow, Building, Corpse, EFFECT, Effect, Loot, Projectile, Relic, Unit } from '../sim/game';
import type { Weather } from '../sim/weather';
import { MAX_LEVEL } from '../sim/mapgen';
import { hash2 } from '../sim/rng';
import { BUILDINGS, BuildingKind, OBJECT_RES, RES_LIST, UNITS } from '../sim/rules';
import { O, T, isTree } from '../sim/terrain';
import { CHUNK, World } from '../sim/world';
import { HH, HW, LH, toScreen, toTile } from './iso';
import { DecorKind, ObjectSprites, Sprite, TEAM_COLORS, UNIT_FRAMES, UnitSprites, WALLS_FALLBACK, WALL_DIRS, WallSprites, lazyArray, libraryFromMonastery } from './sprites';
import type { Vision } from '../sim/vision';
import { ARTIFACTS, ITEMS, daylight } from '../sim/rules';
import { TerrainGL } from './terrain';
import type { SpritePack } from './pack';
import type { PlacesView, SiteKind } from '../sim/places';
import type { MissionsView } from '../sim/missions';
import { PenPart, penLayers } from './zagroda';

/** To, czego renderer potrzebuje ze stanu gry (lokalnego albo z serwera). */
/** Potwory rysowane większe od zwykłych jednostek. */
/** 0.68: promień nieujemny: ellipse/arc rzucają IndexSizeError przy ujemnym promieniu (NaN też dajemy na 0).
 *  Asercja: ujemny promień to błąd logiki, więc pierwsze trzy razy piszemy w konsoli, skąd przyszedł (stos). */
let nnWarn = 0;
export const nn = (r: number) => {
  if (r > 0) return r;
  if (r < 0 && nnWarn++ < 3) console.warn(`Ujemny promień ${r} (rysuję 0)`, new Error().stack);
  return 0;
};
const MONSTER_SCALE: Partial<Record<string, number>> = { smok: 2.4, golem: 1.45, skgiant: 1.45, bear: 1.2, snowwolf: 1.1, golembl: 1.45, lisciec: 1.9, grambuar: 1.9, eenhedver: 2.9 };
const RUNE_COLOR: Record<string, string> = { ogien: '#ff7a3a', lod: '#8fd8ff', krew: '#ff4060' };
/** Wysokość sylwetki do wskazywania myszą (px przy zoomie 1). */
const PICK_TOP: Partial<Record<string, number>> = { smok: 120, eenhedver: 150, lisciec: 140, grambuar: 140, golem: 70, golembl: 70, skgiant: 70 };

export interface RenderState {
  readonly world: World;
  readonly units: Unit[];
  readonly buildings: Building[];
  readonly projectiles: Projectile[];
  readonly corpses: Corpse[];
  /** 0.61: kurhany poległych weteranów i bohaterów. */
  readonly barrows: Barrow[];
  readonly time: number;
  /** Mgła wojny gracza (null: widać wszystko). */
  readonly vision: Vision | null;
  readonly relics: Relic[];
  readonly loot: Loot[];
  readonly effects: Effect[];
  readonly weather: Weather;
  readonly season: import('../sim/seasons').Season | null;
  readonly director: { world: { kind: string; left: number }[] };
  readonly me: number;
  /** Frakcja każdej drużyny (stroje nacji). */
  readonly factions: string[];
  /** Epoka każdej drużyny: zamki i domy zmieniają wygląd (0.54). */
  readonly eras?: number[];
  /** Ile surowca zostało w obiekcie (złoża maleją przy wydobyciu); brak: zawsze pełne (gra sieciowa). */
  resLeft?(x: number, y: number): number;
  /** Miejsca na mapie i mój skarb (z widoku rozwoju). */
  readonly dev?: { pl: PlacesView | null; mi?: MissionsView | null };
  building(id: number): Building | undefined;
  friendly(a: number, b: number): boolean;
  enemy(a: number, b: number): boolean;
  /** Indeks barwy drużyny w TEAM_COLORS i arkuszach sprite'ów. */
  color(team: number): number;
  /** 0.63: czy drużyna ma badanie (lista techs gracza w kliencie); brak metody: nikt nie ma. */
  hasTech?(team: number, tech: string): boolean;
}

/** Podgląd cudzej jednostki, przedmiotu, artefaktu albo kafelka (bez wydawania mu rozkazów). */
export type Look = { k: 'unit'; id: number } | { k: 'loot'; id: number } | { k: 'relic'; id: number } | { k: 'site'; id: number } | { k: 'tile'; x: number; y: number };
export interface Selection { units: Set<number>; building: number | null; look?: Look | null; }
export interface Ghost { kind: BuildingKind; x: number; y: number; ok: boolean; /** Linia muru: kafelki i czy każdy jest wolny. */ tiles?: [number, number, boolean][]; }
export interface Marker { x: number; y: number; z: number; t: number; }
export interface Camera { x: number; y: number; zoom: number; }

interface CacheEntry { canvas: HTMLCanvasElement; rev: number; used: number; px: number; }
interface Entity { d: number; k: number; x: number; y: number; ref?: Unit | Building | Corpse | Relic | Loot; }
/** Celownik czaru: miejsce, promień działania i zasięg od bohatera (w kafelkach). */
export interface Aim { x: number; y: number; r: number; from: [number, number]; range: number; }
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

/** Element scenki turnieju (rysowany jak obiekt na mapie). */
interface TourneyPart { k: 'post' | 'tent' | 'banner' | 'fan' | 'knight'; x: number; y: number; host: number; i: number; dir?: number; moving?: boolean; hit?: boolean; }
/** Przyciemniona barwa (#rrggbb, k < 1). */
const s2 = (hex: string, k: number) => `rgb(${Math.round(parseInt(hex.slice(1, 3), 16) * k)},${Math.round(parseInt(hex.slice(3, 5), 16) * k)},${Math.round(parseInt(hex.slice(5, 7), 16) * k)})`;

export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  cam: Camera = { x: 0, y: 0, zoom: 1 };
  dpr = 1;
  world!: World;
  game!: RenderState;
  showGrid = false;
  aim: Aim | null = null;
  /** Cele zadań ludów (proporzec na mapie). */
  questMarks: { x: number; y: number }[] = [];
  /** Ozdoby, kołysanie drzew, dym, kurz, iskry i cienie chmur. */
  effects = true;
  stats = { mode: '', entities: 0, cached: 0, terrainChunks: 0 };
  private cache = new Map<string, CacheEntry>();
  private cachePx = 0;
  private frame = 0;
  private particles: Particle[] = [];
  /** Liczby obrażeń unoszące się nad trafionymi (zbierane po jednostce, żeby duża bitwa nie migała). */
  private floats: { id: number; x: number; y: number; n: number; life: number; color: string }[] = [];
  /** Pokazywać liczby obrażeń (ustawienie w menu). */
  showDamage = true;
  /** Krążki w barwie drużyny pod jednostkami. */
  teamDiscs = true;
  private lastHp = new Map<number, number>();
  private smokeT = new Map<number, number>();
  private lastTime = 0;
  walls: WallSprites = WALLS_FALLBACK();
  /** Zagroda rysowana warstwami (podłoże, przęsła płotu i rekwizyty osobno). */
  private penLayered = false;

  constructor(readonly canvas: HTMLCanvasElement, readonly terrain: TerrainGL, public objs: ObjectSprites,
    public unitSprites: UnitSprites, public bldSprites: Record<BuildingKind, Sprite[]>, readonly decor: Record<DecorKind, Sprite[]>) {
    this.ctx = canvas.getContext('2d')!;
  }

  /** Podmienia grafikę na sprite'y z modeli 3D (tylko te, które są w arkuszach). */
  useSprites(p: SpritePack) {
    this.unitSprites = { ...this.unitSprites, ...p.units };
    this.bldSprites = { ...this.bldSprites, ...p.buildings };
    // świątynia gracza wygląda jak gontyna ludu słowiańskiego
    if (p.buildings.gontyna && !p.buildings.swiatynia) this.bldSprites.swiatynia = p.buildings.gontyna;
    // 0.62: Biblioteka zastępczo wygląda jak klasztor (własny model w 0.63)
    if (!p.buildings.biblioteka && p.buildings.klasztor) { const k = p.buildings.klasztor; this.bldSprites.biblioteka = lazyArray(k.length, i => libraryFromMonastery(k[i])); }
    this.objs = { ...this.objs, ...p.objects };
    if (p.walls) this.walls = p.walls;
    // 0.69.1: zagroda z paczki dzieli się na warstwy (zagroda.ts); zastępczy rysunek bez paczki zostaje w całości
    this.penLayered = !!p.buildings.pen;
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

  /** Stroje nacji: „typ@nacja” → klatki (wczytywane na starcie gry dla nacji, które w niej są). */
  private looks = new Map<string, Sprite[][]>();
  addLooks(units: Record<string, Sprite[][]>) { for (const [k, v] of Object.entries(units)) this.looks.set(k, v); }
  /** Zwalnia stroje nacji spoza bieżącej gry (pamięć telefonu). */
  dropLooks(keep: Set<string>) { for (const k of [...this.looks.keys()]) if (!keep.has(k.split('@')[1])) this.looks.delete(k); }
  /** Zestaw klatek jednostki: strój nacji drużyny, a gdy go brak, wygląd podstawowy. */
  unitSet(type: string, team: number): Sprite[][] {
    const f = this.game?.factions?.[team];
    // od Księstwa wojsko w barwach drużyny, chłopi w lepszych strojach (0.57): wariant „typ#2”
    if ((this.eraNow[team] ?? 0) >= 2) {
      const t2 = (f && this.looks.get(`${type}#2@${f}`)) || (!(f && this.looks.has(`${type}@${f}`)) && this.unitSprites[`${type}#2` as keyof UnitSprites]);
      if (t2) return t2;
    }
    return (f && this.looks.get(`${type}@${f}`)) || this.unitSprites[type as keyof UnitSprites] || this.unitSprites.swordsman;
  }
  private unitSprite(u: { type: string; team: number }, frame: number): Sprite {
    const set = this.unitSet(u.type, u.team);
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
      const big = UNITS[u.type].radius ?? 0.55, hw = 11 * big / 0.55 * (MONSTER_SCALE[u.type] ?? 1), top = PICK_TOP[u.type] ?? (UNITS[u.type].mounted ? 46 : 36);
      const lift = u.air ? 40 : 0;
      if (wx > sx - hw && wx < sx + hw && wy > sy - top - lift && wy < sy + 4 - lift * 0.5 && u.x + u.y > bd) { best = u; bd = u.x + u.y; }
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
      const sp = this.bldSprite(b);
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
    let sp = list[(look & 3) % list.length];
    // złoża w 2 odmianach × 3 stopniach: im mniej surowca, tym mniejsza bryła
    if (list.length === 6 && (o === O.STONE || o === O.GOLD || o === O.IRON)) {
      const full = OBJECT_RES[o]?.amount ?? 1, left = this.game.resLeft ? this.game.resLeft(x, y) : full;
      const stage = left > full * 0.66 ? 0 : left > full * 0.33 ? 1 : 2;
      sp = list[(look & 1) * 3 + stage];
    }
    const rocky = o === O.STONE || o === O.GOLD;
    const jx = rocky ? 0 : ((x * 7 + y * 13) % 7) - 3;
    const jy = rocky ? 0 : ((x * 11 + y * 5) % 5) - 2;
    const sx = (x - y) * HW + jx, sy = (x + y) * HH - w.height(x, y) * LH + HH + jy;
    if (sway && isTree(o)) {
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
      case T.SNOWFIELD: k = r < 0.03 ? 'pebbles' : r < 0.045 ? 'log' : null; break;
      case T.ASH: k = r < 0.05 ? 'bones' : r < 0.09 ? 'pebbles' : null; break;
      case T.ROT: k = r < 0.05 ? 'bones' : r < 0.12 ? 'reeds' : r < 0.16 ? 'mushrooms' : null; break;
    }
    if (!k || w.walkCost(x, y) === 0 && t !== T.SHALLOW && t !== T.DEEP) return null;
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
      const sp = this.bldSprite(b);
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
        if (this.showDamage && this.cam.zoom >= 0.55) {
          const d = prev - u.hp, me = this.game.me;
          const color = u.team === me ? '#ff8a70' : this.game.friendly(u.team, me) ? '#9cc8ff' : '#fff0c0';
          const f = this.floats.find(o => o.id === u.id && o.life < 0.3);
          if (f) { f.n += d; f.x = sx; f.y = sy - 30; }
          else if (this.floats.length < 70) this.floats.push({ id: u.id, x: sx, y: sy - 30, n: d, life: 0, color });
        }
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
    for (const f of this.floats) { f.life += dt; f.y -= dt * 26; }
    this.floats = this.floats.filter(f => f.life < 1.1);
    for (const p of this.particles) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.99; }
    this.particles = this.particles.filter(p => p.life < p.max);
  }

  /** Liczby obrażeń: biało-złote nad wrogami, czerwone nad twoimi, niebieskie nad sojusznikami. */
  private drawFloats(g: CanvasRenderingContext2D) {
    if (!this.floats.length) return;
    g.save(); g.textAlign = 'center'; g.lineJoin = 'round';
    for (const f of this.floats) {
      const n = Math.round(f.n);
      if (n < 1) continue;
      const big = n >= 40, a = Math.min(1, (1.1 - f.life) * 2.5);
      g.globalAlpha = a;
      g.font = `700 ${big ? 15 : 11}px Inter, system-ui, sans-serif`;
      g.lineWidth = 3; g.strokeStyle = 'rgba(20,10,4,.85)';
      g.strokeText(`-${n}`, f.x, f.y); g.fillStyle = f.color; g.fillText(`-${n}`, f.x, f.y);
    }
    g.restore();
  }

  private drawParticles(g: CanvasRenderingContext2D) {
    for (const p of this.particles) {
      const f = p.life / p.max;
      g.globalAlpha = p.alpha * (1 - f) * Math.min(1, p.life * 8);
      g.fillStyle = p.color;
      g.beginPath(); g.arc(p.x, p.y, nn(p.r0 + (p.r1 - p.r0) * f), 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
  }

  // ---------- klatka ----------

  /** 0.68: po wyjątku w środku klatki: stos save() i stan pędzla (przezroczystość, tryb mieszania, kreska) do wyjścia. */
  recover() {
    const g = this.ctx as CanvasRenderingContext2D & { reset?: () => void };
    if (typeof g.reset === 'function') { g.reset(); return; }
    for (let i = 0; i < 64; i++) g.restore();
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setLineDash([]); g.filter = 'none'; g.shadowBlur = 0;
  }

  render(time: number, sel: Selection, hover: [number, number] | null, markers: Marker[], ghost: Ghost | null) {
    const selected = sel.units;
    this.frame++;
    this.eraNow = this.game.eras ?? [];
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

    for (const b of this.game.buildings) if ((b.kind === 'farm' || b.kind === 'pen') && this.seesBuilding(b)) this.drawBuilding(g, b, sel.building === b.id, 'base');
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
      g.beginPath(); g.ellipse(sx, sy, nn(6 + 16 * r), nn(3 + 8 * r), 0, 0, Math.PI * 2); g.stroke();
    }
    if (ghost) this.drawGhost(g, ghost);
    this.drawLook(g, sel.look ?? null, time);
    for (const q of this.questMarks) this.drawQuestMark(g, q.x, q.y, time);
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
      // zagroda: każde przęsło płotu i każdy rekwizyt z głębią według swojego środka (jak stojąca tam jednostka)
      if (b.kind === 'pen' && b.done && this.penLayered) for (const part of penLayers(this.bldSprite(b)).parts) entities.push({ d: b.x + b.y + part.cx + part.cy - 0.4, k: 13, x: b.x, y: b.y, ref: { b, part } as unknown as Loot });
    }
    for (const c of this.game.corpses) if (!fog || fog.visible(c.x, c.y)) entities.push({ d: c.x + c.y - 0.45, k: 4, x: 0, y: 0, ref: c });
    for (const r of this.game.relics) if (!fog || fog.isExplored(r.x, r.y)) entities.push({ d: r.x + r.y + 0.5, k: 5, x: r.x, y: r.y, ref: r });
    for (const k of this.game.barrows) if (!fog || fog.isExplored(k.x, k.y)) entities.push({ d: k.x + k.y - 0.2, k: 12, x: k.x, y: k.y, ref: k as unknown as Loot });
    for (const l of this.game.loot) if (!fog || fog.isExplored(l.x, l.y)) entities.push({ d: l.x + l.y + 0.5, k: 6, x: l.x, y: l.y, ref: l });
    const pl = this.game.dev?.pl;
    if (pl) {
      for (const s of pl.sites) entities.push({ d: s.x + s.y + 0.4, k: 7, x: s.x, y: s.y, ref: s as unknown as Loot });
      if (pl.treasure) entities.push({ d: pl.treasure.x + pl.treasure.y + 0.3, k: 8, x: pl.treasure.x, y: pl.treasure.y, ref: pl.treasure as unknown as Loot });
      // turniej: każdy element scenki osobno, żeby jednostki chodzące obok zasłaniały go poprawnie
      for (const sc of pl.scenes ?? []) for (const part of this.tourneyParts(sc)) entities.push({ d: part.x + part.y + 0.2, k: 11, x: part.x, y: part.y, ref: part as unknown as Loot });
    }
    const mi = this.game.dev?.mi;
    if (mi) {
      for (const p of mi.points) entities.push({ d: p.x + p.y + 0.45, k: 9, x: p.x, y: p.y, ref: p as unknown as Loot });
      for (const h of mi.hunts) if (h.stage === 'clue') entities.push({ d: h.x + h.y + 0.45, k: 10, x: h.x, y: h.y, ref: h as unknown as Loot });
    }
    entities.sort((a, b) => a.d - b.d);
    this.stats.entities = entities.length;
    const tiny = z < 0.22;
    for (const e of entities) {
      if (e.k === 0) this.drawObject(g, e.x, e.y, time, sway);
      else if (e.k === 5) this.drawRelic(g, e.ref as Relic, time);
      else if (e.k === 6) this.drawLoot(g, e.ref as Loot, time);
      else if (e.k === 7) this.drawSite(g, e.ref as unknown as { kind: SiteKind; x: number; y: number; looted: boolean }, time);
      else if (e.k === 8) this.drawTreasure(g, e.x, e.y, time);
      else if (e.k === 9) this.drawPoint(g, e.ref as unknown as MissionsView['points'][number], time);
      else if (e.k === 10) this.drawOracle(g, e.x, e.y, time);
      else if (e.k === 11) this.drawTourney(g, e.ref as unknown as TourneyPart, time);
      else if (e.k === 12) this.drawBarrow(g, e.ref as unknown as Barrow, time);
      else if (e.k === 13) { const { b, part } = e.ref as unknown as { b: Building; part: PenPart }; const [px, py] = this.bldAnchor(b); g.drawImage(part.img, px + part.x, py + part.y, part.w, part.h); }
      else if (e.k === 3) this.drawBuilding(g, e.ref as Building, sel.building === (e.ref as Building).id, (e.ref as Building).kind === 'pen' ? 'top' : 'all');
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
        // aury czarów pod stopami
        if (u.bAtk > 0 || u.lvl > 0 || u.life > 0) {
          const col = u.bAtk > 0 ? '255,120,40' : u.life > 0 ? '120,220,140' : '255,220,110';
          const a = u.bAtk > 0 ? 0.55 + 0.2 * Math.sin(time * 8 + u.id) : 0.35;
          const grd = g.createRadialGradient(sx, sy, 0, sx, sy, 16 * rr);
          grd.addColorStop(0, `rgba(${col},${a})`); grd.addColorStop(1, `rgba(${col},0)`);
          g.fillStyle = grd; g.beginPath(); g.ellipse(sx, sy, 16 * rr, 8 * rr, 0, 0, Math.PI * 2); g.fill();
        }
        // barwa drużyny pod stopami (w bitwie stroje frakcji przykrywały kolory i trudno było odróżnić strony)
        if (!isSel && !UNITS[u.type].animal && !u.air && this.teamDiscs) {
          g.globalAlpha = 0.5; g.fillStyle = TEAM_COLORS[this.game.color(u.team)] ?? '#888';
          g.beginPath(); g.ellipse(sx, sy, 8 * rr, 4 * rr, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
        }
        if (isSel) {
          g.strokeStyle = '#8af06a'; g.lineWidth = 1.6;
          g.beginPath(); g.ellipse(sx, sy, 10 * rr, 5 * rr, 0, 0, Math.PI * 2); g.stroke();
        } else if (u.id === this.hoverUnit || sel.look?.k === 'unit' && sel.look.id === u.id) {
          // podświetlenie pod kursorem albo podglądana jednostka: kolor mówi, kim jest
          const looked = sel.look?.k === 'unit' && sel.look.id === u.id;
          g.strokeStyle = this.relationColor(u.team); g.lineWidth = looked ? 2 : 1.2;
          g.globalAlpha = looked ? 0.75 + 0.25 * Math.sin(time * 5) : 0.7;
          g.setLineDash(looked ? [] : [4, 3]);
          g.beginPath(); g.ellipse(sx, sy, 10 * rr, 5 * rr, 0, 0, Math.PI * 2); g.stroke();
          g.setLineDash([]); g.globalAlpha = 1;
        }
        const frame = u.moving ? Math.floor(u.walk * 2) & 3
          : u.working ? 5 + Math.floor(time * (ACTION_RATE[u.type] ?? 6) + u.id * 0.37) % 3 : 4;
        const sp = this.unitSprite(u, u.dir * UNIT_FRAMES + frame);
        const an = UNITS[u.type].animal;
        // młode zwierzę jest mniejsze
        const k = an && u.age < an.grow ? 0.62 + 0.38 * Math.max(0, u.age / an.grow) : 1;
        // bohater nieco większy, przywołany wilk półprzezroczysty; potwory wyraźnie większe od ludzi
        const k2 = (u.lvl > 0 ? k * 1.12 : k) * (MONSTER_SCALE[u.type] ?? 1);
        if (u.life > 0) g.globalAlpha = 0.8;
        // wielki potwór nad zwarciem: półprzezroczysty, żeby nie zasłaniał walczących pod nim
        if ((MONSTER_SCALE[u.type] ?? 1) >= 1.9 && this.game.units.some(v => v !== u && !UNITS[v.type].animal && Math.abs(v.x - u.x) < 2.5 && Math.abs(v.y - u.y) < 2.5)) g.globalAlpha = 0.62;
        // smok w locie: cień na ziemi, sylwetka wysoko i lekko się kołysze
        const fly = u.air ? 40 + Math.sin(time * 2.2 + u.id) * 6 : 0;
        if (fly) { const sw = 12 * (MONSTER_SCALE[u.type] ?? 1); g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(sx, sy, sw, sw * 0.42, 0, 0, Math.PI * 2); g.fill(); }
        if (k2 !== 1 || fly) g.drawImage(sp.img, sx - sp.ax * k2, sy - fly - sp.ay * k2, sp.w * k2, sp.h * k2);
        else g.drawImage(sp.img, sx - sp.ax, sy - sp.ay, sp.w, sp.h);
        g.globalAlpha = 1;
        if (u.bSlow > 0) {
          // szron: niebieska poświata na postaci
          g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35;
          g.fillStyle = '#4fa8ff'; g.beginPath(); g.ellipse(sx, sy - sp.ay * k2 * 0.45, 9 * rr, nn(sp.ay * k2 * 0.5), 0, 0, Math.PI * 2); g.fill();
          g.restore();
        }
        if (u.bStun) {
          // kamień: szara skorupa na postaci
          g.save(); g.globalAlpha = 0.55; g.fillStyle = '#8a8a86';
          g.beginPath(); g.ellipse(sx, sy - fly - sp.ay * k2 * 0.45, 8 * rr, nn(sp.ay * k2 * 0.5), 0, 0, Math.PI * 2); g.fill();
          g.restore();
        }
        if (u.bArm) {
          // tarcza: złoty krąg u stóp
          g.save(); g.strokeStyle = 'rgba(255,215,120,0.8)'; g.lineWidth = 1.6;
          g.beginPath(); g.ellipse(sx, sy, 11 * rr, 5 * rr, 0, 0, Math.PI * 2); g.stroke(); g.restore();
        }
        if (u.rune) {
          // runa: błysk na broni
          const rc = RUNE_COLOR[u.rune], tw = 0.6 + 0.4 * Math.sin(time * 4 + u.id);
          g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = tw; g.fillStyle = rc;
          g.beginPath(); g.arc(sx + 7 * rr, sy - fly - sp.ay * k2 * 0.55, 2.2, 0, Math.PI * 2); g.fill(); g.restore();
        }
        if (u.bHaste > 0 && u.moving) {
          g.fillStyle = 'rgba(200,180,140,0.5)';
          for (let i = 0; i < 3; i++) { const o = (time * 9 + i * 2.1) % 6; g.beginPath(); g.arc(sx - 6 + i * 6, sy + 1 - o * 0.3, nn(2 + o * 0.5), 0, Math.PI * 2); g.fill(); }
        }
        if (u.carryN > 0 && u.carry) {
          g.fillStyle = RES_COLOR[RES_LIST.indexOf(u.carry)];
          g.strokeStyle = 'rgba(30,20,10,0.8)'; g.lineWidth = 0.8;
          g.beginPath(); g.arc(sx + 7, sy - 22, 3.2, 0, Math.PI * 2); g.fill(); g.stroke();
        }
        const max = u.maxHp || UNITS[u.type].hp;
        const top = sy - fly - Math.min(sp.ay * k2, Math.max(40 * rr + 4, sp.ay * k2 * 0.9));
        if (isSel || u.hp < max) this.hpBar(g, sx, top, 18 * Math.min(1.6, rr), u.hp / max, u.team === this.game.me ? null : this.relationColor(u.team));
        // morale: biała flaga nad uciekającymi, złota iskra pod chorągwią
        if (u.flee) {
          g.strokeStyle = '#3a2a1a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(sx + 9, top - 2); g.lineTo(sx + 9, top - 14); g.stroke();
          g.fillStyle = '#f4f0e6'; g.beginPath(); g.moveTo(sx + 9, top - 14); g.lineTo(sx + 17 + Math.sin(time * 8) * 1.5, top - 12); g.lineTo(sx + 9, top - 9); g.fill();
        } else if (u.mor !== undefined && u.mor < 50 && (isSel || u.team === this.game.me)) {
          g.fillStyle = 'rgba(255,150,120,.9)'; g.font = 'bold 9px sans-serif'; g.fillText('!', sx + 10, top + 2);
        }
        if (u.lvl > 0) this.levelBadge(g, sx - 9 * Math.min(1.6, rr) - 6, top + 2, u.lvl);
        else if (u.rank > 0) this.chevrons(g, sx - 9 * Math.min(1.6, rr) - 4, top + 1, u.rank);
      }
    }
    // kto kogo atakuje: cienka linia od zaznaczonych do ich celu (gdy znamy rozkazy, czyli w grze z komputerem)
    if (sel.units.size && sel.units.size <= 60) {
      g.save(); g.setLineDash([4, 4]); g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,110,90,.55)';
      g.beginPath();
      for (const id of sel.units) {
        const u = this.game.units.find(x => x.id === id) as (Unit & { order?: { k: string; unit?: number; bld?: number } }) | undefined;
        const o = u?.order;
        if (!u || !o || o.k !== 'attack') continue;
        let tx: number, ty: number, tz: number;
        if (o.unit !== undefined) { const t = this.game.units.find(x => x.id === o.unit); if (!t || !this.seesUnit(t)) continue; tx = t.x; ty = t.y; tz = t.z; }
        else if (o.bld !== undefined) { const b = this.game.building(o.bld); if (!b) continue; tx = b.x + b.size / 2; ty = b.y + b.size / 2; tz = this.world.footprint(b.x, b.y, b.size).h; }
        else continue;
        const [ax, ay] = toScreen(u.x, u.y, u.z), [bx, by] = toScreen(tx, ty, tz);
        g.moveTo(ax, ay - 8); g.lineTo(bx, by - 8);
      }
      g.stroke(); g.restore();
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
      if (p.kind === 3) {
        // głaz z katapulty: wysoki łuk i cień na ziemi
        const x = p.sx + (p.tx - p.sx) * f, y = p.sy + (p.ty - p.sy) * f, pz = p.sz + (p.tz - p.sz) * f;
        const [ax, ay] = toScreen(x, y, pz);
        const lift = 22 + Math.sin(f * Math.PI) * 110;
        g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(ax, ay, 5, 2.5, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#7d766b'; g.beginPath(); g.arc(ax, ay - lift, 4.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#a39b8e'; g.beginPath(); g.arc(ax - 1.3, ay - lift - 1.3, 2, 0, Math.PI * 2); g.fill();
        continue;
      }
      const x = p.sx + (p.tx - p.sx) * f, y = p.sy + (p.ty - p.sy) * f, pz = p.sz + (p.tz - p.sz) * f;
      const [ax, ay] = toScreen(x, y, pz);
      const lift = 18 + Math.sin(f * Math.PI) * (p.kind === 2 ? 34 : 26);
      if (p.kind === 2) {
        // strzała: dłuższa, jaśniejsza, z lotkami
        const f2 = Math.min(1, f + 0.08);
        const [bx, by] = toScreen(p.sx + (p.tx - p.sx) * f2, p.sy + (p.ty - p.sy) * f2, pz);
        const lift2 = 18 + Math.sin(f2 * Math.PI) * 34;
        g.save(); g.strokeStyle = '#6a4a2a'; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(ax, ay - lift); g.lineTo(bx, by - lift2); g.stroke();
        g.strokeStyle = '#e8e0d0'; g.lineWidth = 2; g.beginPath(); g.moveTo(ax, ay - lift); g.lineTo(ax + (ax - bx) * 0.25, ay - lift + ((ay - lift) - (by - lift2)) * 0.25); g.stroke();
        g.restore();
        continue;
      }
      const f2 = Math.min(1, f + 0.06);
      const [bx, by] = toScreen(p.sx + (p.tx - p.sx) * f2, p.sy + (p.ty - p.sy) * f2, pz);
      const lift2 = 18 + Math.sin(f2 * Math.PI) * 26;
      g.beginPath(); g.moveTo(ax, ay - lift); g.lineTo(bx, by - lift2); g.stroke();
    }
    if (fx) { this.updateEffects(dt, v, time); this.drawParticles(g); this.drawFloats(g); }
    else { this.particles = []; this.floats = []; }
    this.drawSpells(g);
    if (this.aim) this.drawAim(g, this.aim);
    this.drawNight(g, v);
    this.drawWeather(g, time);
    if (this.game.director.world.some(w => w.kind === 'kometa')) this.drawComet(g, time);
  }

  /** Kometa: jasna głowa z ognistym warkoczem, wolno sunąca po niebie (w rogu ekranu). */
  private drawComet(g: CanvasRenderingContext2D, time: number) {
    const W = this.canvas.width, H = this.canvas.height, d = this.dpr;
    const p = (time * 0.012) % 1;
    const x = W * (0.95 - p * 0.5), y = H * (0.08 + p * 0.12);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'lighter';
    const len = 220 * d, ang = Math.atan2(-0.12 * H, 0.5 * W);
    const tx = x + Math.cos(ang) * len, ty = y + Math.sin(ang) * len;
    const grd = g.createLinearGradient(x, y, tx, ty);
    grd.addColorStop(0, 'rgba(255,240,200,0.9)'); grd.addColorStop(0.3, 'rgba(255,160,80,0.45)'); grd.addColorStop(1, 'rgba(255,120,60,0)');
    g.strokeStyle = grd; g.lineCap = 'round';
    for (const [w, a] of [[10, 0.5], [4, 1]] as [number, number][]) { g.globalAlpha = a; g.lineWidth = w * d; g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke(); }
    g.globalAlpha = 1;
    const head = g.createRadialGradient(x, y, 0, x, y, 14 * d);
    head.addColorStop(0, 'rgba(255,255,255,1)'); head.addColorStop(0.4, 'rgba(255,230,170,0.7)'); head.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = head; g.beginPath(); g.arc(x, y, 14 * d, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  /** Cel zadania: drzewce z proporcem i pulsujący krąg na ziemi. */
  private drawQuestMark(g: CanvasRenderingContext2D, x: number, y: number, time: number) {
    const [sx, sy] = toScreen(x + 0.5, y + 0.5, this.world.height(x, y));
    const p = (time * 0.8) % 1;
    g.strokeStyle = `rgba(255,214,90,${0.9 * (1 - p)})`; g.lineWidth = 2;
    g.beginPath(); g.ellipse(sx, sy, nn(10 + 26 * p), nn(5 + 13 * p), 0, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#4a3420'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx, sy - 40); g.stroke();
    const wave = Math.sin(time * 4) * 2;
    g.fillStyle = '#ffd34a'; g.strokeStyle = '#7a5a12'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(sx, sy - 40); g.lineTo(sx + 18, sy - 35 + wave); g.lineTo(sx, sy - 28); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#5a3a08'; g.font = 'bold 9px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('!', sx + 6, sy - 34 + wave / 2);
  }

  /** Poziom bohatera: złota gwiazda z liczbą. */
  private levelBadge(g: CanvasRenderingContext2D, x: number, y: number, lvl: number) {
    g.fillStyle = '#ffd34a'; g.strokeStyle = '#3a2408'; g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i & 1 ? 2.6 : 6; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#3a2408'; g.font = 'bold 6px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(lvl), x, y + 0.5);
  }

  /** Przedmiot na ziemi: skrzynka z poświatą w barwie przedmiotu. */
  /** Ruiny, jaskinia albo święty gaj (proste rysunki wektorowe). */
  private drawSite(g: CanvasRenderingContext2D, s: { kind: SiteKind; x: number; y: number; looted: boolean; owner?: number; capTeam?: number; cap?: number }, time: number) {
    const h = this.world.footprint(s.x, s.y, 1).h;
    const [sx, sy] = toScreen(s.x + 0.5, s.y + 0.5, h);
    g.save();
    const kind = s.kind as string;
    if (s.looted && s.kind !== 'gaj' && kind !== 'zupa') g.globalAlpha = 0.75;
    if (kind === 'zupa') this.drawSaltMine(g, s as typeof s & { rich?: boolean }, sx, sy, time);
    else if (s.kind === 'ruiny') {
      // posadzka i połamane kolumny
      g.fillStyle = '#8f8778'; g.beginPath(); g.moveTo(sx, sy - 22); g.lineTo(sx + 44, sy); g.lineTo(sx, sy + 22); g.lineTo(sx - 44, sy); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(40,34,28,.35)'; g.lineWidth = 1; g.stroke();
      const cols: [number, number, number][] = [[-26, -4, 30], [-8, -14, 18], [14, -10, 38], [28, 4, 12], [-14, 10, 22], [6, 12, 8]];
      for (const [dx, dy, hh] of cols) {
        const x = sx + dx, y = sy + dy;
        g.fillStyle = '#d8d0bd'; g.fillRect(x - 4, y - hh, 5, hh);
        g.fillStyle = '#a69d89'; g.fillRect(x + 1, y - hh, 3, hh);
        g.fillStyle = '#efe8d6'; g.fillRect(x - 5, y - hh - 2, 10, 3);
      }
      g.fillStyle = '#b5ad9a';
      for (const [dx, dy] of [[-34, 8], [20, 14], [34, -6], [-2, 18]]) { g.beginPath(); g.ellipse(sx + dx, sy + dy, 4, 2.5, 0, 0, Math.PI * 2); g.fill(); }
    } else if (s.kind === 'jaskinia') {
      // skalne wzgórze z czarnym otworem
      g.fillStyle = '#6f675c'; g.beginPath(); g.moveTo(sx - 46, sy + 6); g.quadraticCurveTo(sx - 30, sy - 58, sx + 4, sy - 52); g.quadraticCurveTo(sx + 40, sy - 46, sx + 48, sy + 6); g.closePath(); g.fill();
      g.fillStyle = '#857c6f'; g.beginPath(); g.moveTo(sx - 30, sy - 20); g.quadraticCurveTo(sx - 20, sy - 50, sx + 4, sy - 48); g.quadraticCurveTo(sx - 8, sy - 30, sx - 30, sy - 20); g.fill();
      g.fillStyle = '#120d0a'; g.beginPath(); g.moveTo(sx - 14, sy + 6); g.quadraticCurveTo(sx - 12, sy - 28, sx + 4, sy - 26); g.quadraticCurveTo(sx + 18, sy - 24, sx + 16, sy + 6); g.closePath(); g.fill();
      if (!s.looted) { g.fillStyle = `rgba(255,120,40,${0.35 + 0.2 * Math.sin(time * 3)})`; g.beginPath(); g.arc(sx + 1, sy - 8, 3, 0, Math.PI * 2); g.arc(sx + 7, sy - 8, 3, 0, Math.PI * 2); g.fill(); }
    } else if (s.kind === 'kapliczka') {
      // przydrożna kapliczka: słup z daszkiem i krzyżem, złota poświata, ławeczka kamieni
      const grd = g.createRadialGradient(sx, sy, 0, sx, sy, 46);
      grd.addColorStop(0, `rgba(255,220,130,${0.26 + 0.08 * Math.sin(time * 2)})`); grd.addColorStop(1, 'rgba(255,220,130,0)');
      g.fillStyle = grd; g.beginPath(); g.ellipse(sx, sy, 46, 24, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#8a8478'; for (const [dx, dy] of [[-26, 6], [24, 8], [-14, 14], [12, 15]]) { g.beginPath(); g.ellipse(sx + dx, sy + dy, 5, 3, 0, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#6b4a2b'; g.fillRect(sx - 4, sy - 40, 8, 42);
      g.fillStyle = '#e9dfc6'; g.fillRect(sx - 9, sy - 56, 18, 18);
      g.fillStyle = '#3d6fb0'; g.fillRect(sx - 5, sy - 52, 10, 11);
      g.fillStyle = '#f0c850'; g.beginPath(); g.arc(sx, sy - 48, 2.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#5a3a20'; g.beginPath(); g.moveTo(sx - 14, sy - 55); g.lineTo(sx, sy - 66); g.lineTo(sx + 14, sy - 55); g.closePath(); g.fill();
      g.fillStyle = '#d8b860'; g.fillRect(sx - 1, sy - 78, 2.5, 13); g.fillRect(sx - 5, sy - 74, 10.5, 2.5);
    } else {
      // krąg kamieni wokół świętego dębu, zielona poświata
      const grd = g.createRadialGradient(sx, sy, 0, sx, sy, 50);
      grd.addColorStop(0, `rgba(140,230,120,${0.28 + 0.08 * Math.sin(time * 2)})`); grd.addColorStop(1, 'rgba(140,230,120,0)');
      g.fillStyle = grd; g.beginPath(); g.ellipse(sx, sy, 50, 26, 0, 0, Math.PI * 2); g.fill();
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2, x = sx + Math.cos(a) * 36, y = sy + Math.sin(a) * 18;
        g.fillStyle = '#7d7a72'; g.fillRect(x - 3, y - 14, 6, 14); g.fillStyle = '#9b978d'; g.fillRect(x - 3, y - 14, 3, 14);
      }
      g.fillStyle = '#5a3d22'; g.fillRect(sx - 3, sy - 30, 6, 30);
      g.fillStyle = '#3f7a2e'; g.beginPath(); g.arc(sx, sy - 40, 18, 0, Math.PI * 2); g.arc(sx - 12, sy - 32, 12, 0, Math.PI * 2); g.arc(sx + 12, sy - 32, 12, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#5c9a3e'; g.beginPath(); g.arc(sx - 4, sy - 46, 9, 0, Math.PI * 2); g.fill();
    }
    // miejsce mocy: chorągiewka właściciela i pierścień zajmowania
    if (s.owner !== undefined) {
      if (s.owner >= 0) {
        const wave = Math.sin(time * 3 + s.x) * 2;
        g.fillStyle = '#4a3520'; g.fillRect(sx + 30, sy - 40, 2.5, 42);
        g.fillStyle = TEAM_COLORS[this.game.color(s.owner)];
        g.beginPath(); g.moveTo(sx + 32, sy - 40); g.quadraticCurveTo(sx + 42, sy - 40 + wave, sx + 50, sy - 37); g.lineTo(sx + 49, sy - 29); g.quadraticCurveTo(sx + 41, sy - 31 + wave, sx + 32, sy - 28); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1; g.stroke();
      }
      if ((s.capTeam ?? -1) >= 0 && (s.cap ?? 0) > 0) {
        g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.5)';
        g.beginPath(); g.arc(sx, sy - 92, 9, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = this.relationColor(s.capTeam!);
        g.beginPath(); g.arc(sx, sy - 92, 9, -Math.PI / 2, -Math.PI / 2 + s.cap! * Math.PI * 2); g.stroke();
      }
    }
    g.restore();
  }

  /**
   * 0.63: żupa solna. Sprite z arkusza (2×2, zakotwiczony jak budynek w rogu (x − 0,5, y − 0,5), więc środek wypada
   * na kafelku miejsca); bogata: wariant „zupa@bogata” i biała poświata. Bez arkusza: hałda i kołowrót wektorowo.
   */
  private drawSaltMine(g: CanvasRenderingContext2D, s: { x: number; y: number; rich?: boolean }, sx: number, sy: number, time: number) {
    if (s.rich) {
      const grd = g.createRadialGradient(sx, sy, 0, sx, sy, 58);
      grd.addColorStop(0, `rgba(255,255,255,${0.3 + 0.08 * Math.sin(time * 2)})`); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.beginPath(); g.ellipse(sx, sy, 58, 30, 0, 0, Math.PI * 2); g.fill();
    }
    const sets = this.bldSprites as Record<string, Sprite[] | undefined>;
    const set = (s.rich ? sets['zupa@bogata'] : undefined) ?? sets.zupa;
    const sp = set?.[0];
    if (sp) {
      const bx = s.x - 0.5, by = s.y - 0.5, h = this.world.footprint(s.x, s.y, 1).h;
      g.drawImage(sp.img, (bx - by) * HW - sp.ax, (bx + by) * HH - h * LH - sp.ay, sp.w, sp.h);
      return;
    }
    // zapasowy rysunek: ubita ziemia, biała hałda z cieniem, rama kołowrotu
    g.fillStyle = '#9a9278'; g.beginPath(); g.moveTo(sx, sy - 30); g.lineTo(sx + 60, sy); g.lineTo(sx, sy + 30); g.lineTo(sx - 60, sy); g.closePath(); g.fill();
    g.fillStyle = '#e8e6dc'; g.beginPath(); g.ellipse(sx - 12, sy - 4, 22, 11, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#efeee8'; g.beginPath(); g.moveTo(sx + 4, sy + 16); g.lineTo(sx + 22, sy - 18); g.lineTo(sx + 44, sy + 14); g.closePath(); g.fill();
    g.fillStyle = '#cfd3d6'; g.beginPath(); g.moveTo(sx + 22, sy - 18); g.lineTo(sx + 44, sy + 14); g.lineTo(sx + 28, sy + 17); g.closePath(); g.fill();
    if (s.rich) { g.fillStyle = '#e4e3dc'; g.beginPath(); g.moveTo(sx + 30, sy + 4); g.lineTo(sx + 42, sy - 14); g.lineTo(sx + 54, sy + 4); g.closePath(); g.fill(); }
    g.fillStyle = '#3a2a1a'; g.fillRect(sx - 24, sy - 10, 24, 10);
    g.fillStyle = '#5a3d22'; g.fillRect(sx - 28, sy - 34, 4, 30); g.fillRect(sx + 2, sy - 34, 4, 30); g.fillRect(sx - 30, sy - 36, 38, 4);
    g.fillStyle = '#cdb27a'; g.fillRect(sx - 13, sy - 32, 1.5, 18);
  }

  /** Złoże do zajęcia: znak surowca, maszt z chorągwią właściciela i pierścień przejmowania. */
  private drawPoint(g: CanvasRenderingContext2D, p: MissionsView['points'][number], time: number) {
    const h = this.world.footprint(p.x, p.y, 1).h;
    const [sx, sy] = toScreen(p.x + 0.5, p.y + 0.5, h);
    g.save();
    // obszar przejęcia (promień 3,5 kafelka)
    g.strokeStyle = p.owner >= 0 ? this.relationColor(p.owner) : 'rgba(240,220,160,.75)';
    g.globalAlpha = 0.55; g.lineWidth = 2; g.setLineDash([8, 6]);
    g.beginPath(); g.ellipse(sx, sy, 3.5 * HW * 1.414, 3.5 * HH * 1.414, 0, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]); g.globalAlpha = 1;
    // kopiec z surowcem
    const col = p.res === 'gold' ? ['#e8c048', '#a8802a'] : p.res === 'iron' ? ['#8c96a6', '#545c6a'] : ['#b8b2a4', '#7c766a'];
    g.fillStyle = '#5a4630'; g.beginPath(); g.ellipse(sx + 14, sy + 4, 20, 9, 0, 0, Math.PI * 2); g.fill();
    for (const [dx, dy, r] of [[6, 0, 7], [18, 2, 8], [12, -5, 6], [24, -2, 5]]) {
      g.fillStyle = col[1]; g.beginPath(); g.arc(sx + dx, sy + dy, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = col[0]; g.beginPath(); g.arc(sx + dx - 1.5, sy + dy - 2, r * 0.6, 0, Math.PI * 2); g.fill();
    }
    // maszt
    g.fillStyle = '#4a3520'; g.fillRect(sx - 12, sy - 62, 3, 64);
    g.fillStyle = '#d8b860'; g.beginPath(); g.arc(sx - 10.5, sy - 63, 2.5, 0, Math.PI * 2); g.fill();
    const wave = Math.sin(time * 3 + p.x) * 3;
    g.fillStyle = p.owner >= 0 ? TEAM_COLORS[this.game.color(p.owner)] : '#e8e0c8';
    g.beginPath(); g.moveTo(sx - 9, sy - 60); g.quadraticCurveTo(sx + 6, sy - 60 + wave, sx + 18, sy - 56); g.lineTo(sx + 16, sy - 44); g.quadraticCurveTo(sx + 4, sy - 46 + wave, sx - 9, sy - 42); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1; g.stroke();
    // postęp przejmowania
    if (p.capTeam >= 0 && p.cap > 0) {
      g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.5)';
      g.beginPath(); g.arc(sx - 10, sy - 78, 9, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = this.relationColor(p.capTeam);
      g.beginPath(); g.arc(sx - 10, sy - 78, 9, -Math.PI / 2, -Math.PI / 2 + p.cap * Math.PI * 2); g.stroke();
    }
    g.restore();
  }

  /** Kamień wróżebny: menhir z jarzącymi się runami. */
  private drawOracle(g: CanvasRenderingContext2D, x: number, y: number, time: number) {
    const h = this.world.footprint(x, y, 1).h;
    const [sx, sy] = toScreen(x + 0.5, y + 0.5, h);
    g.save();
    const glow = 0.35 + 0.2 * Math.sin(time * 2.2);
    const grd = g.createRadialGradient(sx, sy - 20, 0, sx, sy - 20, 46);
    grd.addColorStop(0, `rgba(120,200,255,${glow + 0.15})`); grd.addColorStop(1, 'rgba(120,200,255,0)');
    g.fillStyle = grd; g.beginPath(); g.ellipse(sx, sy - 14, 46, 34, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(sx + 4, sy + 2, 16, 7, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#6c6a66'; g.beginPath(); g.moveTo(sx - 11, sy + 2); g.lineTo(sx - 9, sy - 40); g.quadraticCurveTo(sx - 2, sy - 52, sx + 7, sy - 42); g.lineTo(sx + 11, sy + 2); g.closePath(); g.fill();
    g.fillStyle = '#8a8782'; g.beginPath(); g.moveTo(sx - 11, sy + 2); g.lineTo(sx - 9, sy - 40); g.quadraticCurveTo(sx - 5, sy - 47, sx - 1, sy - 46); g.lineTo(sx - 1, sy + 3); g.closePath(); g.fill();
    // krąg run na ziemi
    g.strokeStyle = `rgba(140,210,255,${0.45 + 0.25 * Math.sin(time * 1.6)})`; g.lineWidth = 2;
    g.beginPath(); g.ellipse(sx, sy, 2 * HW * 1.1, 2 * HH * 1.1, 0, 0, Math.PI * 2); g.stroke();
    for (let k = 0; k < 6; k++) { const a = time * 0.4 + k * Math.PI / 3; g.fillStyle = 'rgba(170,225,255,.8)'; g.fillRect(sx + Math.cos(a) * 2 * HW * 1.1 - 2, sy + Math.sin(a) * 2 * HH * 1.1 - 2, 4, 4); }
    g.shadowColor = '#8fd4ff'; g.shadowBlur = 10;
    g.strokeStyle = `rgba(190,235,255,${0.75 + 0.25 * Math.sin(time * 2.2)})`; g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(sx - 4, sy - 34); g.lineTo(sx + 3, sy - 30); g.lineTo(sx - 3, sy - 25);
    g.moveTo(sx, sy - 20); g.lineTo(sx, sy - 10); g.moveTo(sx - 4, sy - 16); g.lineTo(sx + 4, sy - 14);
    g.stroke();
    g.restore();
  }

  /** Krzyżyk na mapie skarbów. */
  // ---------- turniej rycerski: scenka przy zamku ----------

  /** Części scenki: szranki (bariera), namioty, chorągwie, widzowie po obu stronach i dwaj rycerze w gonitwie. */
  private tourneyParts(sc: NonNullable<PlacesView['scenes']>[number]): TourneyPart[] {
    const t = this.game.time - sc.t0, out: TourneyPart[] = [];
    if (t < 0 || this.game.time > sc.until + 1) return out;
    const host = this.game.color(sc.team), guest = [0, 1, 2, 3, 10, 11, 12, 13].filter(c => c !== host)[sc.team % 7];
    const { x, y } = sc;
    for (let i = -6; i <= 6; i++) out.push({ k: 'post', x: x + i, y: y, host, i });
    for (const [dx, dy, c] of [[-8.5, -1.5, host], [8.5, 1.5, guest], [-8.5, 2.2, guest], [8.5, -2.2, host]] as const) out.push({ k: 'tent', x: x + dx, y: y + dy, host: c, i: dx > 0 ? 1 : 0 });
    for (const [dx, dy] of [[-7, -3.4], [7, -3.4], [-7, 3.4], [7, 3.4], [0, -3.6]]) out.push({ k: 'banner', x: x + dx, y: y + dy, host, i: dx });
    // widzowie: rząd za barierą i przed nią, wiwatują falami
    for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) {
      const jx = hash2(i, row, 77) - 0.5, jy = hash2(i, row, 78) - 0.5;
      out.push({ k: 'fan', x: x - 5 + i * 1.25 + jx * 0.4, y: y + (row ? 2.6 : -2.6) + jy * 0.3, host, i: i + row * 9, dir: row ? 7 : 3 });
    }
    // gonitwa: co 7 s rycerze ruszają z przeciwnych końców, mijają się na środku i zamieniają strony
    const P = 7, cyc = Math.floor(t / P), ph = (t % P) / P;
    const run = Math.max(0, Math.min(1, (ph - 0.12) / 0.7));
    const ease = run * run * (3 - 2 * run);
    for (const side of [0, 1]) {
      const from = (side === 0) === (cyc % 2 === 0) ? -6 : 6, to = -from;
      const kx = x + from + (to - from) * ease;
      out.push({ k: 'knight', x: kx, y: y + (side ? 0.7 : -0.7), host: side ? guest : host, i: side, dir: to > from ? 1 : 5, moving: run > 0 && run < 1, hit: Math.abs(ease - 0.5) < 0.05 });
    }
    return out;
  }

  private drawTourney(g: CanvasRenderingContext2D, p: TourneyPart, time: number) {
    const w = this.world, z = w.height(Math.floor(p.x), Math.floor(p.y));
    const [sx, sy] = toScreen(p.x, p.y, z);
    const col = TEAM_COLORS[p.host] ?? '#c0392b';
    if (p.k === 'post') {
      // słupek bariery i belka do następnego słupka, obwieszona suknem w barwach gospodarza
      g.fillStyle = '#5a3e24'; g.fillRect(sx - 1.5, sy - 16, 3, 16);
      if (p.i < 6) {
        const [nx, ny] = toScreen(p.x + 1, p.y, z);
        g.strokeStyle = '#7a5634'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(sx, sy - 14); g.lineTo(nx, ny - 14); g.stroke();
        g.fillStyle = (p.i & 1) ? col : '#efe6d0';
        g.beginPath(); g.moveTo(sx, sy - 13); g.lineTo(nx, ny - 13); g.lineTo(nx, ny - 6); g.lineTo(sx, sy - 6); g.closePath(); g.fill();
      }
    } else if (p.k === 'tent') {
      // pawilon: pasiasty stożek z proporcem
      const R = 15, H = 30;
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.ellipse(sx + 3, sy + 2, R + 3, R * 0.45, 0, 0, Math.PI * 2); g.fill();
      for (let s = 0; s < 8; s++) {
        const a0 = Math.PI * (s / 8), a1 = Math.PI * ((s + 1) / 8);
        g.fillStyle = s % 2 ? col : '#f3ecda';
        g.beginPath(); g.moveTo(sx, sy - H - 6);
        g.lineTo(sx - Math.cos(a0) * R, sy - 6 + Math.sin(a0) * R * 0.45); g.lineTo(sx - Math.cos(a1) * R, sy - 6 + Math.sin(a1) * R * 0.45); g.closePath(); g.fill();
      }
      g.fillStyle = s2(col, 0.7); g.fillRect(sx - R, sy - 8, R * 2, 3);
      g.strokeStyle = '#4a3420'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(sx, sy - H - 6); g.lineTo(sx, sy - H - 16); g.stroke();
      const wv = Math.sin(time * 4 + p.x) * 2;
      g.fillStyle = col; g.beginPath(); g.moveTo(sx, sy - H - 16); g.lineTo(sx + 10, sy - H - 13 + wv); g.lineTo(sx, sy - H - 10); g.closePath(); g.fill();
      g.fillStyle = '#2a1c10'; g.beginPath(); g.moveTo(sx - 3, sy - 1); g.lineTo(sx, sy - 12); g.lineTo(sx + 3, sy - 1); g.closePath(); g.fill();
    } else if (p.k === 'banner') {
      g.strokeStyle = '#4a3420'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx, sy - 34); g.stroke();
      g.beginPath();
      for (let k = 0; k <= 6; k++) { const yy = sy - 33 + k * 3.2, xx = sx + 1 + Math.sin(time * 5 + k * 0.7 + p.i) * 2.2; if (k) g.lineTo(xx + 11, yy); else g.moveTo(xx + 11, yy); }
      for (let k = 6; k >= 0; k--) g.lineTo(sx + 1 + Math.sin(time * 5 + k * 0.4 + p.i) * 0.6, sy - 33 + k * 3.2);
      g.closePath(); g.fillStyle = col; g.fill();
      g.fillStyle = '#f2e3b0'; g.beginPath(); g.arc(sx + 6.5, sy - 23, 2.2, 0, Math.PI * 2); g.fill();
    } else if (p.k === 'fan') {
      // widz: chłop w barwach gospodarza; co chwilę fala wiwatów (klatki akcji)
      const set = this.unitSet('peasant', 0)[p.host] ?? this.unitSet('peasant', 0)[0];
      const cheer = Math.sin(time * 3 - p.i * 0.6) > 0.55;
      const fr = cheer ? 5 + (Math.floor(time * 8 + p.i) % 3) : 4;
      const sp = set[(p.dir ?? 2) * UNIT_FRAMES + fr] ?? set[0];
      g.drawImage(sp.img, sx - sp.ax * 0.9, sy - sp.ay * 0.9 - (cheer ? Math.abs(Math.sin(time * 9 + p.i)) * 2 : 0), sp.w * 0.9, sp.h * 0.9);
    } else if (p.k === 'knight') {
      const set = this.unitSet('knight', 0)[p.host] ?? this.unitSet('knight', 0)[0];
      const fr = p.moving ? Math.floor(time * 10) & 3 : 4;
      const sp = set[(p.dir ?? 0) * UNIT_FRAMES + fr] ?? set[0];
      g.drawImage(sp.img, sx - sp.ax, sy - sp.ay, sp.w, sp.h);
      // kopia z proporcem skierowana w stronę jazdy, opuszczona w biegu
      const dirx = p.dir === 1 ? 1 : -1, [ex, ey] = [dirx * HW, dirx * HH];
      const lift = p.moving ? 0.15 : 0.9;
      g.strokeStyle = '#d8c8a0'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(sx, sy - 26); g.lineTo(sx + ex * 1.15, sy - 26 + ey * 1.15 - 22 * lift); g.stroke();
      g.fillStyle = col; g.beginPath(); g.moveTo(sx + ex * 0.4, sy - 26 + ey * 0.4 - 8 * lift); g.lineTo(sx + ex * 0.55, sy - 22 + ey * 0.55 - 10 * lift); g.lineTo(sx + ex * 0.3, sy - 22 + ey * 0.3 - 6 * lift); g.closePath(); g.fill();
      // starcie na środku szranków: trzask kopii, drzazgi i błysk
      if (p.hit && p.i === 0) {
        const [mx, my] = toScreen(p.x, p.y + 0.7, z);
        g.save(); g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(mx, my - 26, 0, mx, my - 26, 18);
        gr.addColorStop(0, 'rgba(255,250,220,0.9)'); gr.addColorStop(1, 'rgba(255,220,150,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(mx, my - 26, 18, 0, Math.PI * 2); g.fill(); g.restore();
        g.strokeStyle = '#c8a870'; g.lineWidth = 1.5;
        for (let k = 0; k < 7; k++) { const a = k * 0.9 + time * 3, r = 6 + (k % 3) * 4; g.beginPath(); g.moveTo(mx + Math.cos(a) * r, my - 26 + Math.sin(a) * r); g.lineTo(mx + Math.cos(a) * (r + 5), my - 26 + Math.sin(a) * (r + 5)); g.stroke(); }
      }
    }
  }

  private drawTreasure(g: CanvasRenderingContext2D, x: number, y: number, time: number) {
    const h = this.world.footprint(x, y, 1).h;
    const [sx, sy] = toScreen(x + 0.5, y + 0.5, h);
    const k = 1 + 0.12 * Math.sin(time * 4);
    g.save(); g.strokeStyle = '#c0261b'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(sx - 10 * k, sy - 5 * k); g.lineTo(sx + 10 * k, sy + 5 * k); g.moveTo(sx + 10 * k, sy - 5 * k); g.lineTo(sx - 10 * k, sy + 5 * k); g.stroke();
    g.restore();
  }

  /** Jednostka pod kursorem myszy (ustawia ją klient). */
  hoverUnit = -1;

  /** Barwa relacji: moje zielone, sojusz niebieski, wróg czerwony, neutralni (ludy, zwierzęta) żółci. */
  relationColor(team: number): string {
    const me = this.game.me;
    if (team === me) return '#8af06a';
    if (this.game.friendly(team, me)) return '#6ab8ff';
    if (this.game.enemy(me, team)) return '#ff5a4a';
    return '#f2d46a';
  }

  /** Obwódka wokół podglądanego przedmiotu, artefaktu albo kafelka. */
  private drawLook(g: CanvasRenderingContext2D, look: Look | null, time: number) {
    if (!look || look.k === 'unit') return;
    let x = 0, y = 0;
    if (look.k === 'tile') { x = look.x; y = look.y; }
    else {
      const o = look.k === 'loot' ? this.game.loot.find(l => l.id === look.id) : look.k === 'site' ? this.game.dev?.pl?.sites.find(s => s.id === look.id) : this.game.relics.find(r => r.id === look.id);
      if (!o) return;
      x = o.x; y = o.y;
    }
    const h = this.world.footprint(x, y, 1).h;
    const c = (dx: number, dy: number) => toScreen(x + dx, y + dy, h);
    const pts = [c(0, 0), c(1, 0), c(1, 1), c(0, 1)];
    g.save();
    g.strokeStyle = '#ffe9a0'; g.lineWidth = 2; g.globalAlpha = 0.65 + 0.3 * Math.sin(time * 4);
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.closePath(); g.stroke();
    g.restore();
  }

  /** 0.61: kurhan poległego weterana albo bohatera: kopiec porośnięty trawą z kamieniem; nocą i w jesieni błędny ognik. */
  private drawBarrow(g: CanvasRenderingContext2D, k: Barrow, time: number) {
    const [sx, sy] = toScreen(k.x, k.y, this.world.surface(k.x, k.y));
    const hero = !!UNITS[k.type]?.hero, r = hero ? 20 : 15;
    g.save();
    g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(sx + 3, sy + 1, r + 2, r * 0.45, 0, 0, Math.PI * 2); g.fill();
    const grd = g.createRadialGradient(sx - r * 0.3, sy - r * 0.55, 1, sx, sy - r * 0.2, r * 1.1);
    grd.addColorStop(0, '#8fae5a'); grd.addColorStop(0.7, '#5e7a38'); grd.addColorStop(1, '#3f5426');
    g.fillStyle = grd; g.beginPath(); g.ellipse(sx, sy - 1, r, r * 0.55, 0, Math.PI, 0); g.ellipse(sx, sy - 1, r, r * 0.3, 0, 0, Math.PI); g.fill();
    g.strokeStyle = 'rgba(40,50,20,.7)'; g.lineWidth = 1.2; g.stroke();
    // kamienie u podnóża
    g.fillStyle = '#8c877c'; for (const [ox, oy] of [[-r * 0.8, 0], [r * 0.75, 1], [-r * 0.2, r * 0.22], [r * 0.35, r * 0.2]]) { g.beginPath(); g.ellipse(sx + ox, sy - 1 + oy, 2.6, 1.7, 0, 0, Math.PI * 2); g.fill(); }
    // kamień nagrobny (u bohatera wyższy, z wyrytym znakiem)
    const sh = hero ? 15 : 10;
    g.fillStyle = '#9c968a'; g.strokeStyle = '#3c3a34'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(sx - 3, sy - r * 0.45); g.lineTo(sx - 3, sy - r * 0.45 - sh + 2); g.quadraticCurveTo(sx, sy - r * 0.45 - sh - 2, sx + 3, sy - r * 0.45 - sh + 2); g.lineTo(sx + 3, sy - r * 0.45); g.closePath(); g.fill(); g.stroke();
    if (hero) { g.strokeStyle = '#5a564c'; g.beginPath(); g.moveTo(sx, sy - r * 0.45 - sh + 3); g.lineTo(sx, sy - r * 0.45 - 4); g.moveTo(sx - 2, sy - r * 0.45 - sh + 6); g.lineTo(sx + 2, sy - r * 0.45 - sh + 6); g.stroke(); }
    g.fillStyle = TEAM_COLORS[this.game.color(k.team)]; g.fillRect(sx + 4, sy - r * 0.45 - 7, 4, 3);
    // błędny ognik: nocą (a jesienią, w porze Dziadów, także o zmierzchu)
    const dark = 1 - daylight(time), autumn = this.game.season?.kind === 'jesien';
    const a = Math.max(0, dark - (autumn ? 0.15 : 0.45)) * 1.6;
    if (a > 0.02) {
      const wx = sx + Math.sin(time * 0.9 + k.t) * 6, wy = sy - r - 8 + Math.sin(time * 1.7 + k.x) * 3;
      const wg = g.createRadialGradient(wx, wy, 0, wx, wy, 9);
      wg.addColorStop(0, `rgba(190,240,255,${Math.min(0.9, a)})`); wg.addColorStop(1, 'rgba(120,200,255,0)');
      g.fillStyle = wg; g.beginPath(); g.arc(wx, wy, 9, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  private drawLoot(g: CanvasRenderingContext2D, l: Loot, time: number) {
    const [sx, sy] = toScreen(l.x + 0.5, l.y + 0.5, this.world.footprint(l.x, l.y, 1).h);
    const col = ITEMS[l.kind].color;
    const pulse = 0.7 + 0.3 * Math.sin(time * 3 + l.id);
    const grd = g.createRadialGradient(sx, sy - 6, 0, sx, sy - 6, 16 * pulse);
    grd.addColorStop(0, col + 'cc'); grd.addColorStop(1, col + '00');
    g.fillStyle = grd; g.beginPath(); g.arc(sx, sy - 6, 16 * pulse, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#7a4f26'; g.strokeStyle = '#2e1c0c'; g.lineWidth = 1;
    g.fillRect(sx - 6, sy - 9, 12, 8); g.strokeRect(sx - 6, sy - 9, 12, 8);
    g.fillStyle = '#9b6a35'; g.beginPath(); g.ellipse(sx, sy - 9, 6, 2.6, 0, Math.PI, 0); g.fill(); g.stroke();
    g.fillStyle = '#e8c35a'; g.fillRect(sx - 1.2, sy - 8, 2.4, 3);
    const by = sy - 17 + Math.sin(time * 2.5 + l.id) * 1.5;
    g.fillStyle = col; g.beginPath(); g.moveTo(sx, by - 3.5); g.lineTo(sx + 2.6, by); g.lineTo(sx, by + 3.5); g.lineTo(sx - 2.6, by); g.closePath(); g.fill();
  }

  /** Efekty czarów: rozchodzące się kręgi, błyski i iskry (najwyżej 2 s). */
  private drawSpells(g: CanvasRenderingContext2D) {
    const fog = this.game.vision, now = this.game.time;
    const COLORS: Record<number, string> = {
      [EFFECT.okrzyk]: '255,170,60', [EFFECT.wir]: '235,240,255', [EFFECT.leczenie]: '110,255,140', [EFFECT.burza]: '130,200,255',
      [EFFECT.wybuch]: '255,120,30', [EFFECT.przyzwanie]: '170,140,100', [EFFECT.poziom]: '255,225,110', [EFFECT.szarza]: '220,190,140',
      [EFFECT.tarcza]: '255,215,120', [EFFECT.grom]: '200,220,255', [EFFECT.kamien]: '190,190,180', [EFFECT.sidla]: '150,200,90', [EFFECT.runa]: '255,150,255',
    };
    for (const e of this.game.effects) {
      const age = now - e.t;
      if (age < 0 || age > 1.6 || (fog && !fog.visible(e.x, e.y))) continue;
      const f = age / 1.6, col = COLORS[e.k] ?? '255,255,255';
      const [sx, sy] = toScreen(e.x, e.y, this.world.height(Math.floor(e.x), Math.floor(e.y)));
      const R = nn(Math.max(0.8, e.r) * HW * 1.41);
      g.save();
      g.globalCompositeOperation = 'lighter';
      if (e.k === EFFECT.chmura) {
        // zapowiedź gromu: ciemny cień na ziemi i kłąb chmury nad nim (przez sekundę, do uderzenia)
        if (age > 1.5) { g.restore(); continue; }
        g.globalCompositeOperation = 'source-over';
        const k = Math.min(1, age * 2);
        g.fillStyle = `rgba(10,14,30,${0.42 * k})`; g.beginPath(); g.ellipse(sx, sy, R, R / 2, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = `rgba(200,220,255,${0.7 * k})`; g.lineWidth = 2; g.setLineDash([6, 5]); g.stroke(); g.setLineDash([]);
        for (let i = 0; i < 6; i++) {
          const ox = Math.cos(i * 1.05 + age) * R * 0.55, oy = -120 + Math.sin(i * 1.7) * 10;
          g.fillStyle = `rgba(55,60,78,${0.75 * k})`; g.beginPath(); g.ellipse(sx + ox, sy + oy, R * 0.42, R * 0.2, 0, 0, Math.PI * 2); g.fill();
        }
      } else if (e.k === EFFECT.grom && f < 0.5) {
        // piorun z nieba: łamana linia i błysk
        const k = 1 - f * 2;
        g.strokeStyle = `rgba(${col},${k})`; g.lineWidth = 3;
        for (let b = 0; b < 3; b++) {
          let px = sx + (b - 1) * R * 0.4, py = sy - 140;
          g.beginPath(); g.moveTo(px, py);
          for (let i = 0; i < 7; i++) { px += ((i * 37 + b * 13 + Math.floor(e.t * 10)) % 9 - 4) * 3; py += 20; g.lineTo(px, Math.min(py, sy)); }
          g.stroke();
        }
        const grd = g.createRadialGradient(sx, sy, 0, sx, sy, R);
        grd.addColorStop(0, `rgba(255,255,255,${0.8 * k})`); grd.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = grd; g.beginPath(); g.ellipse(sx, sy, R, R / 2, 0, 0, Math.PI * 2); g.fill();
      } else if (e.k === EFFECT.flanka) {
        // cios z boku albo od tyłu: krótki napis nad trafionym
        g.globalCompositeOperation = 'source-over';
        const a = Math.max(0, 1 - f * 1.4), rear = e.r >= 1.5, txt = rear ? 'od tyłu!' : 'z boku!', y = sy - 50 - f * 22;
        g.font = 'bold 12px system-ui, sans-serif'; g.textAlign = 'center';
        g.lineWidth = 3; g.strokeStyle = `rgba(25,12,4,${a})`; g.strokeText(txt, sx, y);
        g.fillStyle = rear ? `rgba(255,96,64,${a})` : `rgba(255,190,80,${a})`; g.fillText(txt, sx, y);
      } else if (e.k === EFFECT.poziom) {
        // słup światła nad bohaterem
        const grd = g.createLinearGradient(sx, sy - 90, sx, sy);
        grd.addColorStop(0, `rgba(${col},0)`); grd.addColorStop(1, `rgba(${col},${0.7 * (1 - f)})`);
        g.fillStyle = grd; g.fillRect(sx - 10, sy - 90, 20, 90);
      } else if (e.k === EFFECT.wybuch || e.k === EFFECT.burza || e.k === EFFECT.leczenie || e.k === EFFECT.kamien || e.k === EFFECT.sidla || e.k === EFFECT.runa) {
        const r = nn(R * (0.4 + 0.6 * Math.min(1, f * 3)));
        const grd = g.createRadialGradient(sx, sy, 0, sx, sy, r);
        grd.addColorStop(0, `rgba(${col},${0.75 * (1 - f)})`); grd.addColorStop(0.7, `rgba(${col},${0.35 * (1 - f)})`); grd.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = grd; g.beginPath(); g.ellipse(sx, sy, r, r / 2, 0, 0, Math.PI * 2); g.fill();
        // iskry wznoszące się w górę
        for (let i = 0; i < 10; i++) {
          const a = i * 2.4 + e.t, d = (0.3 + ((i * 37) % 10) / 14) * R;
          const px = sx + Math.cos(a) * d, py = sy + Math.sin(a) * d / 2 - f * (e.k === EFFECT.burza ? -10 : 40);
          g.fillStyle = `rgba(${col},${1 - f})`; g.beginPath(); g.arc(px, py, 2, 0, Math.PI * 2); g.fill();
        }
      } else {
        const r = nn(R * (0.2 + 0.8 * f));
        g.strokeStyle = `rgba(${col},${0.9 * (1 - f)})`; g.lineWidth = 3 * (1 - f) + 1;
        g.beginPath(); g.ellipse(sx, sy, r, r / 2, 0, 0, Math.PI * 2); g.stroke();
      }
      g.restore();
    }
  }

  /** Celownik czaru: zasięg od bohatera (przerywany) i obszar działania. */
  private drawAim(g: CanvasRenderingContext2D, a: Aim) {
    const w = this.world;
    const [hx, hy] = toScreen(a.from[0], a.from[1], w.height(Math.floor(a.from[0]), Math.floor(a.from[1])));
    const inRange = Math.hypot(a.x - a.from[0], a.y - a.from[1]) <= a.range + 0.3;
    if (a.range > 0) {
      const R = nn(a.range * HW * 1.41);
      g.setLineDash([6, 5]); g.strokeStyle = 'rgba(160,200,255,0.6)'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(hx, hy, R, R / 2, 0, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    }
    const [sx, sy] = toScreen(a.x, a.y, w.height(Math.floor(a.x), Math.floor(a.y)));
    const R = nn(a.r * HW * 1.41);
    g.fillStyle = inRange ? 'rgba(120,180,255,0.22)' : 'rgba(255,200,120,0.18)';
    g.strokeStyle = inRange ? 'rgba(160,210,255,0.95)' : 'rgba(255,210,140,0.9)'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(sx, sy, R, R / 2, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  }

  /** Pogoda nad całym ekranem: smugi deszczu, płatki śniegu albo zasłona mgły. */
  private drawWeather(g: CanvasRenderingContext2D, time: number) {
    const wt = this.game.weather;
    if (wt.kind === 'pogodnie' || wt.k <= 0.01) return;
    const W = this.canvas.width, H = this.canvas.height, d = this.dpr, k = wt.k;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (wt.kind === 'deszcz') {
      g.fillStyle = `rgba(30,40,60,${0.18 * k})`; g.fillRect(0, 0, W, H);
      const n = Math.round((W * H) / (9000 * d * d) * k);
      g.strokeStyle = `rgba(190,210,235,${0.45 * k})`; g.lineWidth = 1 * d;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const r1 = hash2(i, 11, 3), r2 = hash2(i, 29, 7), sp = 0.8 + r2 * 0.5;
        const y = ((r2 * H + time * 900 * d * sp) % (H + 40 * d)) - 20 * d;
        const x = ((r1 * W - time * 160 * d * sp) % W + W) % W;
        g.moveTo(x, y); g.lineTo(x - 4 * d, y + 16 * d);
      }
      g.stroke();
    } else if (wt.kind === 'snieg') {
      g.fillStyle = `rgba(230,238,255,${0.16 * k})`; g.fillRect(0, 0, W, H);
      const n = Math.round((W * H) / (7000 * d * d) * k);
      g.fillStyle = `rgba(255,255,255,${0.85 * k})`;
      for (let i = 0; i < n; i++) {
        const r1 = hash2(i, 5, 13), r2 = hash2(i, 17, 19), sp = 0.5 + r2 * 0.8;
        const y = (r2 * H + time * 55 * d * sp) % H;
        const x = ((r1 * W + Math.sin(time * 1.3 + i) * 14 * d) % W + W) % W;
        g.beginPath(); g.arc(x, y, (1 + r1 * 1.6) * d, 0, Math.PI * 2); g.fill();
      }
    } else {
      // mgła: biała zasłona i wolno płynące kłęby
      g.fillStyle = `rgba(215,220,225,${0.2 * k})`; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 6; i++) {
        const r1 = hash2(i, 3, 41), r2 = hash2(i, 43, 5);
        const R = (0.25 + r1 * 0.25) * Math.max(W, H);
        const x = ((r1 * W + time * 12 * d * (0.5 + r2)) % (W + 2 * R)) - R, y = r2 * H;
        const grd = g.createRadialGradient(x, y, 0, x, y, R);
        grd.addColorStop(0, `rgba(235,238,240,${0.22 * k})`); grd.addColorStop(1, 'rgba(235,238,240,0)');
        g.fillStyle = grd; g.fillRect(x - R, y - R, 2 * R, 2 * R);
      }
    }
    g.restore();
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
    // zaćmienie: ciemność w środku dnia, z powolnym przejściem na początku i końcu
    const ecl = this.game.director.world.find(w => w.kind === 'zacmienie');
    const raw = ecl ? Math.min(daylight(this.game.time), 0.2 + 0.8 * Math.max(0, 1 - Math.min(ecl.left, 45 - ecl.left) / 8)) : daylight(this.game.time);
    // mały ekran (telefon w słońcu, niska jasność): noc nie gasi obrazu do końca
    const light = this.cssW < 900 || this.cssH < 520 ? Math.max(raw, 0.45) : raw;
    this.terrain.light = light;
    const season = this.game.season;
    this.terrain.snow = season?.snow ?? 0; this.terrain.frozen = !!season?.frozen;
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

  /** Pasek zdrowia: twoje jednostki zielono-żółto-czerwone według zdrowia, cudze w barwie relacji (wróg, sojusznik, neutralni). */
  private hpBar(g: CanvasRenderingContext2D, x: number, y: number, w: number, f: number, rel: string | null = null) {
    f = Math.max(0, Math.min(1, f));
    g.fillStyle = 'rgba(20,12,6,0.85)'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
    g.fillStyle = rel ?? (f > 0.6 ? '#6fd04a' : f > 0.3 ? '#e0b032' : '#d6402e');
    g.fillRect(x - w / 2, y, w * f, 3);
    if (rel) { g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x - w / 2, y, w * f, 1); }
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

  /** Epoki drużyn w bieżącej klatce. */
  private eraNow: number[] = [];
  /**
   * Wygląd budynku (0.54): zamek według frakcji i epoki (gród, zamek, siedziba), dom według epoki,
   * świątynia według frakcji; brak wariantu w paczce sprite'ów: wygląd podstawowy.
   */
  bldSprite(b: { kind: BuildingKind; team: number; lv?: number }): Sprite {
    const ci = this.game.color(b.team);
    let key: string | null = null;
    if (b.kind === 'townhall' || b.kind === 'house' || b.kind === 'swiatynia') {
      const f = this.game.factions?.[b.team], era = this.eraNow[b.team] ?? 0;
      if (b.kind === 'townhall' && f) { const tier = era <= 1 ? 0 : era === 2 ? 1 : 2; key = `townhall@${f}${tier}`; }
      else if (b.kind === 'house') key = era === 0 ? 'house@0' : era >= 3 ? 'house@2' : 'house@1';
      else if (f) key = `swiatynia@${f}`;
    } else if (b.kind === 'biblioteka' && ((b.lv ?? 0) >= 1 || this.game.hasTech?.(b.team, 'uniwersytet'))) key = 'biblioteka@uni';
    const set = (key && this.bldSprites[key as BuildingKind]) || this.bldSprites[b.kind];
    return set[ci] ?? set[0];
  }

  /** Kotwica obrazu budynku na ekranie świata (górny róg podstawy na wysokości terenu). */
  private bldAnchor(b: Building): [number, number] {
    const h = this.world.footprint(b.x, b.y, b.size).h;
    return [(b.x - b.y) * HW, (b.x + b.y) * HH - h * LH];
  }

  /**
   * Budynek. Pole i zagroda mają dwie warstwy: `base` (pod jednostkami: podłoże, zaznaczenie, plac budowy)
   * i `top` (w sortowaniu z jednostkami: ogień i paski); pole rysuje się w całości w warstwie podłoża.
   */
  private drawBuilding(g: CanvasRenderingContext2D, b: Building, selected: boolean, layer: 'all' | 'base' | 'top' = 'all') {
    if (b.kind === 'wall' || b.kind === 'gate') { this.drawWall(g, b, selected); return; }
    const sp = this.bldSprite(b);
    const [sx, sy] = this.bldAnchor(b);
    if (layer !== 'top') {
      if (selected) {
        this.outline(g, b.x, b.y, b.size);
        g.strokeStyle = '#8af06a'; g.lineWidth = 2; g.stroke();
      }
      // zagroda: podłoże bez płotu i rekwizytów (te idą osobno w sortowaniu z jednostkami)
      if (b.done && b.kind === 'pen' && this.penLayered) { const l = penLayers(sp); g.drawImage(l.base, sx - sp.ax, sy - sp.ay, sp.w, sp.h); }
      else this.drawBody(g, b, sp, sx, sy);
    }
    if (layer === 'base' && b.kind === 'pen') return;
    this.drawBuildingTop(g, b, selected, sp, sx, sy);
  }

  private drawBody(g: CanvasRenderingContext2D, b: Building, sp: Sprite, sx: number, sy: number) {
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
  }

  /** Ogień, pasek życia, przejmowanie i postęp budowy. */
  private drawBuildingTop(g: CanvasRenderingContext2D, b: Building, selected: boolean, sp: Sprite, sx: number, sy: number) {
    if (b.fire) this.drawFire(g, b, sx, sy, sp.ay);
    if (selected || b.hp < b.maxHp || !b.done) this.hpBar(g, sx, sy - (b.kind === 'farm' ? 12 : sp.ay - 34), 18 + b.size * 12, b.hp / b.maxHp);
    if (b.cap && b.capTeam !== undefined) {
      // przejmowanie: pasek w barwie zdobywców i chorągiewka
      const y = sy - (b.kind === 'farm' ? 20 : sp.ay - 26), w = 18 + b.size * 12;
      g.fillStyle = 'rgba(20,12,6,0.85)'; g.fillRect(sx - w / 2 - 1, y - 1, w + 2, 5);
      g.fillStyle = TEAM_COLORS[this.game.color(b.capTeam)]; g.fillRect(sx - w / 2, y, w * Math.min(1, b.cap), 3);
      g.strokeStyle = '#2a1a0c'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(sx - w / 2 - 6, y + 4); g.lineTo(sx - w / 2 - 6, y - 9); g.stroke();
      g.beginPath(); g.moveTo(sx - w / 2 - 6, y - 9); g.lineTo(sx - w / 2 + 2, y - 6.5); g.lineTo(sx - w / 2 - 6, y - 4); g.closePath(); g.fill();
    }
    if (!b.done) {
      g.fillStyle = 'rgba(20,12,6,0.85)'; g.fillRect(sx - 20, sy - (b.kind === 'farm' ? 4 : sp.ay - 42), 40, 4);
      g.fillStyle = '#e8c86a'; g.fillRect(sx - 19, sy - (b.kind === 'farm' ? 3 : sp.ay - 43), 38 * b.progress, 2);
    }
  }

  /** Pożar: migoczące płomienie na dachu i dym, tym więcej, im silniejszy ogień. */
  private drawFire(g: CanvasRenderingContext2D, b: Building, sx: number, sy: number, ay: number) {
    const t = performance.now() / 1000, f = b.fire ?? 0, n = Math.round(2 + f * 6), base = sy + b.size * HH, top = sy - Math.min(ay - 50, 40 + b.size * 10);
    g.save();
    // dym
    for (let i = 0; i < n; i++) {
      const ph = (t * 0.35 + i * 0.37) % 1, x = sx + Math.sin(i * 7.3) * b.size * HW * 0.35 + ph * 14 * Math.sin(i), y = top - ph * 60;
      g.globalAlpha = 0.35 * (1 - ph) * (0.5 + f * 0.5);
      g.fillStyle = '#3d3a38';
      g.beginPath(); g.arc(x, y, nn(6 + ph * 14), 0, Math.PI * 2); g.fill();
    }
    // poświata
    g.globalCompositeOperation = 'lighter';
    const glow = g.createRadialGradient(sx, (top + base) / 2, 2, sx, (top + base) / 2, 26 + b.size * 10);
    glow.addColorStop(0, `rgba(255,140,40,${0.22 + 0.18 * f})`); glow.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = glow; g.fillRect(sx - 60 - b.size * 10, top - 30, 120 + b.size * 20, base - top + 60);
    g.globalCompositeOperation = 'source-over';
    // płomienie: cząstki unoszące się z kilku ognisk, od żółci przy dachu do czerwieni na szczycie
    for (let i = 0; i < n; i++) {
      const u = ((i * 0.618) % 1) - 0.5, x0 = sx + u * b.size * HW * 1.1, y0 = top + (base - top) * (0.3 + 0.45 * ((i * 0.37) % 1));
      const hgt = 14 + f * 18;
      for (let j = 0; j < 6; j++) {
        const ph = (t * 1.7 + j / 6 + i * 0.13) % 1, r = nn((4.5 + f * 3.5) * (1 - ph * 0.75));
        const x = x0 + Math.sin(t * 6 + j * 1.7 + i) * 2.2 * ph, y = y0 - ph * hgt;
        const R = 255, G = Math.round(220 - ph * 170), B = Math.round(90 - ph * 80);
        g.globalAlpha = (1 - ph) * 0.75;
        g.fillStyle = `rgb(${R},${G},${B})`;
        g.beginPath(); g.ellipse(x, y, r * 0.8, r * 1.15, 0, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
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
