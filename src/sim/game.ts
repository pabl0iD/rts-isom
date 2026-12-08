// Rdzeń symulacji: stan gry, komendy graczy i krok czasu.
// Nie zależy od przeglądarki. Gracze wpływają na grę wyłącznie przez komendy (Command),
// więc ten sam kod liczy grę na serwerze, a klienci tylko wysyłają komendy.
import { MapParams } from './mapgen';
import { findPath, freeTilesAround, pathStats, reachableTilesAround } from './pathfinding';
import { mulberry32 } from './rng';
import {
  BUILDINGS, BuildingKind, CARRY, Cost, FACTION_LIST, FACTION_MUL, FactionId, GATHER_TIME, OBJECT_RES, POP_LIMIT, QUEUE_LIMIT,
  RES_GENITIVE, RES_LIST, Res, START_RES, UNITS, UnitType, bldMaxHp, canTrain, costText, damage,
} from './rules';
import { O, T, objectBlocks } from './terrain';
import { SightSource, Vision } from './vision';
import { World } from './world';

export const HUMAN = 0;
export const ENEMY = 1;

export type Order =
  | { k: 'idle' }
  | { k: 'move'; x: number; y: number }
  | { k: 'amove'; x: number; y: number }
  | { k: 'attack'; unit?: number; bld?: number; auto: boolean; resume?: Order }
  | { k: 'gather'; x: number; y: number; res: Res; farm?: number; phase: 'go' | 'work' | 'return' }
  | { k: 'build'; bld: number };

export interface Unit {
  id: number;
  type: UnitType;
  team: number;
  /** Pozycja w kafelkach; środek kafelka (x, y) to (x + 0.5, y + 0.5). */
  x: number;
  y: number;
  /** Płynnie zmieniana wysokość terenu pod jednostką. */
  z: number;
  path: number[];
  pathIndex: number;
  /** Trasa czeka na wolny budżet wyszukiwania (wiele jednostek naraz). */
  pathWait: boolean;
  /** Kierunek 0..7 na ekranie: 0 = w prawo, 2 = w dół, 4 = w lewo, 6 = w górę. */
  dir: number;
  walk: number;
  moving: boolean;
  /** Pracuje albo walczy w miejscu: renderer pokazuje animację ruchu rąk. */
  working: boolean;
  hp: number;
  cd: number;
  order: Order;
  carry: Res | null;
  carryN: number;
  timer: number;
  think: number;
  goal: number;
  stuck: number;
  /** Jak długo atak stoi w miejscu, bo cel jest za przeszkodą (np. za murem). */
  blocked: number;
  lastX: number;
  lastY: number;
}

export interface Building {
  id: number;
  kind: BuildingKind;
  team: number;
  x: number;
  y: number;
  size: number;
  hp: number;
  maxHp: number;
  progress: number;
  done: boolean;
  queue: UnitType[];
  qt: number;
  rally: [number, number] | null;
  stalled: boolean;
}

export interface Player {
  res: Record<Res, number>;
  pop: number;
  popCap: number;
  faction: FactionId;
  /** Numer sojuszu: drużyny z tym samym numerem nie walczą ze sobą i dzielą widok. */
  ally: number;
  /** Steruje komputer (obóz w obronie, Horda). */
  ai: boolean;
}

export interface Projectile {
  sx: number; sy: number; sz: number;
  unit?: number; bld?: number; from: number;
  tx: number; ty: number; tz: number;
  dmg: number; t: number; dur: number; team: number;
  /** 0 bełt, 1 czar. */
  kind: number;
  splash?: number;
}

export interface Corpse { x: number; y: number; z: number; type: UnitType; team: number; dir: number; t: number; }
/** Komunikat dla drużyny (team = −1: dla wszystkich). Może wskazywać miejsce na mapie. */
export interface GameMessage { text: string; t: number; kind: 'info' | 'warn' | 'alert'; team: number; x?: number; y?: number; }

/**
 * Tryby gry:
 * obrona – jeden gracz przeciw obozowi komputera, który wysyła fale;
 * podboj – 2–4 graczy, pełna ekonomia, wygrywa ostatni z budynkami lub wojskiem;
 * bitwa  – 2–4 graczy, same armie bez ekonomii;
 * najazd – 1–4 graczy razem przeciw falom Hordy nadciągającym z krańców mapy.
 */
export type Mode = 'obrona' | 'podboj' | 'bitwa' | 'najazd';
export const MODE_NAMES: Record<Mode, string> = { obrona: 'Obrona przed falami', podboj: 'Podbój', bitwa: 'Bitwa', najazd: 'Najazd Hord (razem)' };
export const MODE_INFO: Record<Mode, string> = {
  obrona: 'Sam przeciw obozowi wroga, który co dwie minuty wysyła coraz większy oddział.',
  podboj: 'Każdy na każdego. Rozbuduj osadę i zniszcz rywali.',
  bitwa: 'Same armie, bez ekonomii. Szybki mecz.',
  najazd: 'Wszyscy gracze razem bronią się przed falami Hordy. Przetrwajcie ostatnią falę.',
};
export interface GameOptions {
  mode: Mode;
  players: number;
  names?: string[];
  factions?: FactionId[];
  /** Królobójstwo: każdy ma króla, jego śmierć to porażka. */
  regicide?: boolean;
  /** Mgła wojny (domyślnie włączona). */
  fog?: boolean;
  /** Liczba fal w Najeździe Hord. */
  waves?: number;
}
export const MAX_PLAYERS = 4;

export type Command =
  | { t: 'move'; ids: number[]; x: number; y: number }
  | { t: 'amove'; ids: number[]; x: number; y: number }
  | { t: 'attack'; ids: number[]; unit?: number; bld?: number }
  | { t: 'gather'; ids: number[]; x: number; y: number }
  | { t: 'build'; ids: number[]; kind: BuildingKind; x: number; y: number }
  | { t: 'wall'; ids: number[]; x0: number; y0: number; x1: number; y1: number }
  | { t: 'help'; ids: number[]; bld: number }
  | { t: 'train'; bld: number; unit: UnitType }
  | { t: 'cancel'; bld: number }
  | { t: 'rally'; bld: number; x: number; y: number }
  | { t: 'stop'; ids: number[] };

const IDLE: Order = { k: 'idle' };
/** Ile węzłów A* wolno przejrzeć w jednym kroku symulacji; reszta tras czeka na następny krok. */
const PATH_BUDGET = 40000;
/** Bok kubełka siatki przestrzennej (w kafelkach). */
const CELL = 8;
/** Rozmiar tablicy mieszającej rozpychania (potęga dwójki). */
const SEP_TABLE = 1 << 15;

/** Kierunek na ekranie izometrycznym dla ruchu (vx, vy) w kafelkach. */
export function screenDir(vx: number, vy: number): number {
  const sx = vx - vy, sy = (vx + vy) * 0.5;
  return (Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) + 8) % 8;
}

function distRect(x: number, y: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = Math.max(x0 - x, 0, x - x1), dy = Math.max(y0 - y, 0, y - y1);
  return Math.hypot(dx, dy);
}

const LAND_BAD = new Set<number>([T.DEEP, T.SHALLOW, T.ROCK, T.SNOW]);

/**
 * Kafelki linii muru od (x0, y0) do (x1, y1). Linia przyciąga się do jednej z ośmiu osi siatki
 * (wzdłuż x, wzdłuż y albo po skosie), jak mury w Tzarze. Najwyżej 40 odcinków naraz.
 */
export function wallLine(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  let dx = x1 - x0, dy = y1 - y0;
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (ax > ay * 2) dy = 0;
  else if (ay > ax * 2) dx = 0;
  else { const m = Math.max(ax, ay); dx = Math.sign(dx) * m; dy = Math.sign(dy) * m; }
  const n = Math.min(39, Math.max(Math.abs(dx), Math.abs(dy)));
  const sx = Math.sign(dx), sy = Math.sign(dy);
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) out.push([x0 + sx * i, y0 + sy * i]);
  return out;
}

/** Czy budynek zmieści się w tym miejscu. Wspólne dla serwera i klienta (podgląd stawiania). */
export function canPlaceAt(w: World, buildings: Building[], units: Unit[], kind: BuildingKind, x: number, y: number, team = -1): boolean {
  const def = BUILDINGS[kind];
  const n = def.size;
  if (!w.inBounds(x, y) || !w.inBounds(x + n - 1, y + n - 1)) return false;
  // budować można na płaskim albo lekko nachylonym terenie (mur zniesie więcej)
  if (w.footprint(x, y, n).uneven > (n === 1 ? 1.0 : 0.7)) return false;
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
    const tx = x + dx, ty = y + dy;
    if (LAND_BAD.has(w.terrain(tx, ty)) || w.obj(tx, ty) !== O.NONE) return false;
    for (const b of buildings) {
      if (tx < b.x || ty < b.y || tx >= b.x + b.size || ty >= b.y + b.size) continue;
      // bramę można wstawić w swój mur
      if (def.gate && b.kind === 'wall' && b.team === team) continue;
      return false;
    }
  }
  // mury można stawiać pod nogami jednostek (zejdą z nich), inne budynki nie
  if (n > 1) for (const u of units) {
    const ux = Math.floor(u.x), uy = Math.floor(u.y);
    if (ux >= x && uy >= y && ux < x + n && uy < y + n) return false;
  }
  return true;
}

export class Game {
  readonly world: World;
  units: Unit[] = [];
  buildings: Building[] = [];
  projectiles: Projectile[] = [];
  corpses: Corpse[] = [];
  players: Player[];
  messages: GameMessage[] = [];
  time = 0;
  readonly mode: Mode;
  readonly names: string[];
  readonly regicide: boolean;
  readonly fog: boolean;
  /** Drużyny, które wzięły udział w grze, i te już pokonane. */
  active: boolean[] = [];
  defeated: boolean[] = [];
  /** Zwycięzca w grze każdy na każdego (drużyna) i zwycięski sojusz (także w kooperacji). */
  winner: number | null = null;
  winAlliance: number | null = null;
  spawns: [number, number][] = [];
  enemySpawn: [number, number] | null = null;
  /** Widok sojuszy, w których grają ludzie (indeks: numer sojuszu). */
  visions: (Vision | null)[] = [];
  /** Horda: fale, ich liczba i miejsca, skąd nadchodzą. */
  readonly horde = { wave: 0, total: 0, next: 0, team: -1, spawns: [] as [number, number][] };
  private nextId = 1;
  private resLeft = new Map<number, number>();
  private unitById = new Map<number, Unit>();
  private bldById = new Map<number, Building>();
  private ai = { next: 210, wave: 0 };
  private rnd: () => number;
  private steps = 0;
  private pathBudget = PATH_BUDGET;
  private ugrid = new Map<number, Unit[]>();
  private bgrid = new Map<number, Building[]>();
  private gridCols: number;
  private lastAlert: number[] = [];
  private kings: (number | null)[] = [];

  constructor(params: MapParams, opts: GameOptions = { mode: 'obrona', players: 1 }) {
    this.world = new World(params);
    this.mode = opts.mode;
    this.gridCols = Math.ceil(this.world.size / CELL);
    this.rnd = mulberry32(this.world.gen.seedNum ^ 0x9e3779b9);
    this.regicide = !!opts.regicide && (opts.mode === 'podboj' || opts.mode === 'bitwa');
    this.fog = opts.fog !== false;
    const humans = opts.mode === 'obrona' ? 1 : Math.max(opts.mode === 'najazd' ? 1 : 2, Math.min(MAX_PLAYERS, opts.players));
    const n = opts.mode === 'obrona' || opts.mode === 'najazd' ? humans + 1 : humans;
    const aiTeam = opts.mode === 'obrona' || opts.mode === 'najazd' ? humans : -1;
    this.names = Array.from({ length: n }, (_, i) =>
      i === aiTeam ? (opts.mode === 'najazd' ? 'Horda' : 'Wróg') : opts.names?.[i] || `Gracz ${i + 1}`);
    this.players = Array.from({ length: n }, (_, i) => ({
      res: { ...START_RES }, pop: 0, popCap: 0,
      faction: opts.factions?.[i] ?? (i === aiTeam ? 'europa' : FACTION_LIST[i % 3]),
      ally: opts.mode === 'najazd' ? (i === aiTeam ? 1 : 0) : i,
      ai: i === aiTeam,
    }));
    this.defeated = Array(n).fill(false);
    this.lastAlert = Array(n).fill(-99);
    this.kings = Array(n).fill(null);
    if (opts.mode === 'obrona') this.setupDefence();
    else if (opts.mode === 'najazd') this.setupHorde(humans, opts.waves ?? 12);
    else this.setupMatch(n);
    this.active = this.players.map((_, t) => this.units.some(u => u.team === t) || this.buildings.some(b => b.team === t));
    // widok liczony tylko dla sojuszy z ludźmi; komputer i tak gra uczciwie tylko rozkazami
    for (const p of this.players) {
      if (p.ai || this.visions[p.ally]) continue;
      this.visions[p.ally] = new Vision(this.world.size);
      if (!this.fog) this.visions[p.ally]!.revealAll();
    }
    this.rebuildGrid();
    this.updateVision();
    this.recountPop();
  }

  /** Baza pierwszego gracza (dla zgodności z trybem jednoosobowym). */
  get spawn(): [number, number] { return this.spawns[0]; }

  isEnemy(a: number, b: number): boolean { return this.players[a].ally !== this.players[b].ally; }
  allyOf(team: number): number { return this.players[team]?.ally ?? -1; }
  visionFor(team: number): Vision | null { return this.visions[this.allyOf(team)] ?? null; }
  kingOf(team: number): Unit | undefined { const id = this.kings[team]; return id !== null ? this.unitById.get(id) : undefined; }

  /** Wynik z punktu widzenia drużyny. */
  outcomeFor(team: number): 'win' | 'lose' | null {
    if (this.winAlliance !== null) return this.players[team].ally === this.winAlliance && !this.defeated[team] ? 'win' : 'lose';
    if (this.defeated[team]) return 'lose';
    return null;
  }

  /** Nazwa zwycięzcy do ekranu końca gry. */
  get winnerName(): string | null {
    if (this.winner !== null) return this.names[this.winner];
    if (this.winAlliance === null) return null;
    const team = this.players.findIndex(p => p.ally === this.winAlliance);
    if (this.mode === 'najazd') return this.players[team]?.ai ? 'Horda' : 'Obrońcy';
    return team >= 0 ? this.names[team] : null;
  }

  get over(): boolean {
    return this.winAlliance !== null || this.players.every((p, t) => p.ai || !this.active[t] || this.defeated[t]);
  }

  /** Zmiany obiektów mapy od początku gry (klucz kafelka → obiekt), do wysłania nowym klientom. */
  objectChanges(): [number, number, number][] {
    const out: [number, number, number][] = [];
    for (const [k, o] of this.world.changed) out.push([k % this.world.size, Math.floor(k / this.world.size), o]);
    return out;
  }

  unit(id: number) { return this.unitById.get(id); }
  building(id: number) { return this.bldById.get(id); }

  /** Pozostały surowiec w obiekcie na kafelku. */
  resourceLeft(x: number, y: number): number {
    const def = OBJECT_RES[this.world.obj(x, y)];
    if (!def) return 0;
    return this.resLeft.get(y * this.world.size + x) ?? def.amount;
  }

  // ---------- przygotowanie mapy ----------

  private findSpawn(cx: number, cy: number, maxR: number, half = 4): [number, number] | null {
    const w = this.world, gen = w.gen;
    const good = (x: number, y: number, strict: boolean) => {
      if (x < 10 || y < 10 || x >= w.size - 10 || y >= w.size - 10) return false;
      const h0 = gen.base(x, y).height;
      for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) {
        const b = gen.base(x + dx, y + dy);
        if (b.height !== h0 || LAND_BAD.has(b.terrain) || b.terrain === T.SAND) return false;
        if (strict && b.terrain === T.FOREST) return false;
      }
      return true;
    };
    for (const strict of [true, false]) {
      for (let r = 0; r <= maxR; r += 3) {
        const steps = Math.max(1, Math.floor(r / 3) * 8);
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
          if (good(x, y, strict)) return [x, y];
        }
      }
    }
    return null;
  }

  private placeCluster(cx: number, cy: number, obj: number, n: number) {
    const w = this.world;
    let placed = 0;
    for (let r = 0; r <= 5 && placed < n; r++) {
      for (let dy = -r; dy <= r && placed < n; dy++) for (let dx = -r; dx <= r && placed < n; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx, y = cy + dy;
        if (!w.inBounds(x, y) || LAND_BAD.has(w.terrain(x, y)) || w.obj(x, y) || w.walkCost(x, y) === 0) continue;
        w.setObj(x, y, obj); placed++;
      }
    }
  }

  private prepareBase(x: number, y: number) {
    const w = this.world;
    for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) if (dx * dx + dy * dy <= 50) w.setObj(x + dx, y + dy, O.NONE);
    const a = this.rnd() * Math.PI * 2;
    const at = (ang: number, d: number): [number, number] => [Math.round(x + Math.cos(ang) * d), Math.round(y + Math.sin(ang) * d)];
    this.placeCluster(...at(a, 10), O.GOLD, 5);
    this.placeCluster(...at(a + 1.6, 10), O.STONE, 5);
    this.placeCluster(...at(a + 3.2, 11), O.IRON, 5);
    this.placeCluster(...at(a + 4.7, 7), O.BUSH, 6);
  }

  private reachable(x0: number, y0: number, x1: number, y1: number): boolean {
    const p = findPath(this.world, x0, y0, x1, y1, 80000);
    if (!p.length) return false;
    const ex = p[p.length - 2], ey = p[p.length - 1];
    return Math.hypot(ex - x1, ey - y1) <= 4;
  }

  /** Startowa osada albo armia drużyny. */
  private startKit(team: number, x: number, y: number, army: boolean) {
    const uniq = (['knight', 'ninja', 'sorcerer'] as UnitType[]).find(t => UNITS[t].faction === this.players[team].faction)!;
    const list: [UnitType, number][] = army
      ? [['swordsman', 10], ['crossbowman', 6], ['horseman', 4], [uniq, 3]]
      : [['peasant', 5], ['swordsman', 2], ['crossbowman', 1]];
    if (this.regicide) list.unshift(['king', 1]);
    if (army) {
      for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) this.world.setObj(x + dx, y + dy, O.NONE);
      const g = this.spawnGroup(team, x, y, list);
      if (this.regicide) this.kings[team] = g[0]?.id ?? null;
    } else {
      this.prepareBase(x, y);
      this.addBuilding('townhall', team, x - 1, y - 1, true);
      const g = this.spawnGroup(team, x + 3, y + 3, list);
      if (this.regicide) this.kings[team] = g[0]?.id ?? null;
    }
  }

  private setupDefence() {
    const w = this.world;
    const c = Math.floor(w.size / 2);
    const s = this.findSpawn(c, c, w.size / 2 - 12) ?? [c, c];
    this.spawns = [s];
    const [sx, sy] = s;
    this.startKit(HUMAN, sx, sy, false);

    // obóz wroga: w zasięgu marszu, ale nie za blisko
    const D0 = Math.max(26, Math.min(64, Math.round(w.size * 0.12)));
    const a0 = this.rnd() * Math.PI * 2;
    outer: for (const [D, half] of [[D0, 4], [D0 * 0.8, 3], [D0 * 1.3, 3], [D0 * 1.7, 3], [D0 * 0.65, 3]]) {
      for (let i = 0; i < 12; i++) {
        const a = a0 + (i / 12) * Math.PI * 2;
        const cx = Math.round(sx + Math.cos(a) * D), cy = Math.round(sy + Math.sin(a) * D);
        const e = this.findSpawn(cx, cy, 15, half);
        if (!e || Math.hypot(e[0] - sx, e[1] - sy) < 20) continue;
        if (!this.reachable(sx + 3, sy + 3, e[0], e[1])) continue;
        this.enemySpawn = e;
        break outer;
      }
    }
    if (this.enemySpawn) {
      const [ex, ey] = this.enemySpawn;
      this.prepareBase(ex, ey);
      this.addBuilding('townhall', ENEMY, ex - 1, ey - 1, true);
      for (const [bx, by] of [[ex + 3, ey - 1], [ex - 5, ey - 1], [ex - 1, ey + 3], [ex - 1, ey - 5]]) {
        if (this.canPlace('barracks', bx, by)) { this.addBuilding('barracks', ENEMY, bx, by, true); break; }
      }
      this.spawnGroup(ENEMY, ex + 2, ey + 3, [['swordsman', 3], ['crossbowman', 2]]);
      this.spawns.push(this.enemySpawn);
    }
  }

  /** Bazy rozstawione na okręgu wokół punktu, wzajemnie osiągalne. */
  private ringSpawns(n: number, R: number, minGap: number): [number, number][] {
    const w = this.world, c = w.size / 2;
    let best: [number, number][] = [];
    for (let attempt = 0; attempt < 8 && best.length < n; attempt++) {
      const rot = this.rnd() * Math.PI * 2;
      const r = R * (attempt < 4 ? 1 : 0.75);
      const found: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * Math.PI * 2;
        const p = this.findSpawn(Math.round(c + Math.cos(a) * r), Math.round(c + Math.sin(a) * r), Math.round(Math.max(12, R * 0.45)), 3);
        if (!p || found.some(f => Math.hypot(f[0] - p[0], f[1] - p[1]) < minGap)) break;
        if (found.length && !this.reachable(found[0][0], found[0][1], p[0], p[1])) break;
        found.push(p);
      }
      if (found.length > best.length) best = found;
    }
    for (let i = best.length; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      best.push([Math.round(c + Math.cos(a) * R * 0.5), Math.round(c + Math.sin(a) * R * 0.5)]);
    }
    return best;
  }

  /** Mecz wieloosobowy: każdy na każdego. */
  private setupMatch(n: number) {
    const w = this.world;
    const R = Math.max(22, Math.min(w.size / 2 - 18, w.size * 0.3));
    this.spawns = this.ringSpawns(n, R, 18);
    this.spawns.forEach(([x, y], team) => this.startKit(team, x, y, this.mode === 'bitwa'));
  }

  /** Najazd Hord: osady graczy blisko siebie w środku mapy, Horda nadchodzi z daleka. */
  private setupHorde(humans: number, waves: number) {
    const w = this.world;
    const R = humans === 1 ? 0 : Math.max(13, Math.min(24, w.size * 0.08));
    this.spawns = humans === 1 ? [this.findSpawn(w.size / 2, w.size / 2, w.size / 2 - 12) ?? [w.size / 2, w.size / 2]] : this.ringSpawns(humans, R, 14);
    this.spawns.forEach(([x, y], team) => {
      this.startKit(team, x, y, false);
      // obrońcy dostają więcej kamienia na mury
      this.players[team].res.stone += 150; this.players[team].res.wood += 100;
    });
    const team = humans;
    this.horde.team = team; this.horde.total = Math.max(1, waves); this.horde.next = 150;
    const cx = this.spawns.reduce((s, p) => s + p[0], 0) / humans, cy = this.spawns.reduce((s, p) => s + p[1], 0) / humans;
    const D = Math.max(40, Math.min(110, w.size * 0.4));
    const a0 = this.rnd() * Math.PI * 2;
    for (const k of [1, 0.8, 0.6]) {
      for (let i = 0; i < 12 && this.horde.spawns.length < 6; i++) {
        const a = a0 + (i / 12) * Math.PI * 2;
        const p = this.findSpawn(Math.round(cx + Math.cos(a) * D * k), Math.round(cy + Math.sin(a) * D * k), 10, 2);
        if (!p || this.horde.spawns.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 20)) continue;
        // miejsce nadejścia: koniec trasy od obrońców (na pewno połączony z ich osadą)
        const path = findPath(this.world, this.spawns[0][0] + 3, this.spawns[0][1] + 3, p[0], p[1], 80000);
        if (path.length < 2) continue;
        const ex = path[path.length - 2], ey = path[path.length - 1];
        if (Math.hypot(ex - p[0], ey - p[1]) > 4) continue;
        this.horde.spawns.push([ex, ey]);
      }
      if (this.horde.spawns.length >= 3) break;
    }
    if (!this.horde.spawns.length) this.horde.spawns.push([Math.round(cx + D * 0.5), Math.round(cy)]);
    this.enemySpawn = this.horde.spawns[0];
  }

  private createUnit(type: UnitType, team: number, tx: number, ty: number): Unit {
    const u: Unit = {
      id: this.nextId++, type, team, x: tx + 0.5, y: ty + 0.5, z: this.world.surface(tx + 0.5, ty + 0.5),
      path: [], pathIndex: 0, pathWait: false, dir: 2, walk: 0, moving: false, working: false,
      hp: UNITS[type].hp, cd: 0, order: IDLE, carry: null, carryN: 0, timer: 0, think: this.rnd() * 0.4, goal: -1,
      stuck: 0, blocked: 0, lastX: tx + 0.5, lastY: ty + 0.5,
    };
    this.units.push(u);
    this.unitById.set(u.id, u);
    return u;
  }

  private spawnGroup(team: number, ax: number, ay: number, list: [UnitType, number][]): Unit[] {
    const total = list.reduce((s, [, n]) => s + n, 0);
    const spots = reachableTilesAround(this.world, ax, ay, total, 14, this.allyOf(team));
    const out: Unit[] = [];
    let i = 0;
    for (const [type, n] of list) for (let k = 0; k < n && i < spots.length; k++, i++) {
      const u = this.createUnit(type, team, spots[i][0], spots[i][1]);
      u.dir = team ? 6 : 2;
      out.push(u);
    }
    return out;
  }

  private addBuilding(kind: BuildingKind, team: number, x: number, y: number, done: boolean): Building {
    const def = BUILDINGS[kind];
    const maxHp = bldMaxHp(kind, this.players[team]?.faction);
    const b: Building = {
      id: this.nextId++, kind, team, x, y, size: def.size, maxHp, hp: done ? maxHp : Math.ceil(maxHp * 0.1),
      progress: done ? 1 : 0, done, queue: [], qt: 0, rally: null, stalled: false,
    };
    const block: boolean | number = def.gate ? this.allyOf(team) : true;
    if (!def.walkable) for (let dy = 0; dy < def.size; dy++) for (let dx = 0; dx < def.size; dx++) this.world.setBlock(x + dx, y + dy, block);
    this.buildings.push(b);
    this.bldById.set(b.id, b);
    this.gridAddBuilding(b);
    return b;
  }

  private removeBuilding(b: Building) {
    this.bldById.delete(b.id);
    if (!BUILDINGS[b.kind].walkable) for (let dy = 0; dy < b.size; dy++) for (let dx = 0; dx < b.size; dx++) this.world.setBlock(b.x + dx, b.y + dy, false);
    for (const k of this.bucketsOf(b)) {
      const a = this.bgrid.get(k);
      if (a) { const i = a.indexOf(b); if (i >= 0) a.splice(i, 1); }
    }
  }

  canPlace(kind: BuildingKind, x: number, y: number, team = 0): boolean {
    return canPlaceAt(this.world, this.buildings, this.units, kind, x, y, team);
  }

  // ---------- siatka przestrzenna ----------

  private bucket(x: number, y: number) { return Math.floor(y / CELL) * this.gridCols + Math.floor(x / CELL); }

  private bucketsOf(b: Building): number[] {
    const out: number[] = [];
    for (let by = Math.floor(b.y / CELL); by <= Math.floor((b.y + b.size - 1) / CELL); by++)
      for (let bx = Math.floor(b.x / CELL); bx <= Math.floor((b.x + b.size - 1) / CELL); bx++) out.push(by * this.gridCols + bx);
    return out;
  }

  private gridAddBuilding(b: Building) {
    for (const k of this.bucketsOf(b)) { const a = this.bgrid.get(k); if (a) a.push(b); else this.bgrid.set(k, [b]); }
  }

  private rebuildGrid() {
    for (const a of this.ugrid.values()) a.length = 0;
    for (const u of this.units) {
      const k = this.bucket(u.x, u.y);
      const a = this.ugrid.get(k); if (a) a.push(u); else this.ugrid.set(k, [u]);
    }
  }

  /** Jednostki w promieniu r od punktu (przybliżone kubełkami, dokładny dystans liczy wołający). */
  unitsNear(x: number, y: number, r: number): Unit[] {
    const c = this.gridCols, out = this.nearBuf;
    out.length = 0;
    for (let by = Math.max(0, Math.floor((y - r) / CELL)); by <= Math.min(c - 1, Math.floor((y + r) / CELL)); by++)
      for (let bx = Math.max(0, Math.floor((x - r) / CELL)); bx <= Math.min(c - 1, Math.floor((x + r) / CELL)); bx++) {
        const a = this.ugrid.get(by * c + bx);
        if (a) for (let i = 0; i < a.length; i++) out.push(a[i]);
      }
    return out;
  }
  private nearBuf: Unit[] = [];

  private *buildingsNear(x: number, y: number, r: number): Generator<Building> {
    const c = this.gridCols, seen = new Set<number>();
    for (let by = Math.max(0, Math.floor((y - r) / CELL)); by <= Math.min(c - 1, Math.floor((y + r) / CELL)); by++)
      for (let bx = Math.max(0, Math.floor((x - r) / CELL)); bx <= Math.min(c - 1, Math.floor((x + r) / CELL)); bx++) {
        const a = this.bgrid.get(by * c + bx);
        if (a) for (const b of a) if (!seen.has(b.id)) { seen.add(b.id); yield b; }
      }
  }

  // ---------- komunikaty i ekonomia ----------

  private msg(team: number, text: string, kind: GameMessage['kind'] = 'info', at?: [number, number]) {
    if (this.messages.some(m => m.team === team && m.text === text && this.time - m.t < 2)) return;
    this.messages.push({ text, t: this.time, kind, team, x: at?.[0], y: at?.[1] });
    if (this.messages.length > 300) this.messages.splice(0, this.messages.length - 150);
  }

  private afford(team: number, c: Cost, quiet = false): boolean {
    const p = this.players[team];
    for (const r of RES_LIST) if ((c[r] || 0) > p.res[r]) {
      if (!quiet) this.msg(team, `Za mało ${RES_GENITIVE[r]}: potrzeba ${costText(c)}`, 'warn');
      return false;
    }
    return true;
  }

  private pay(team: number, c: Cost, sign = 1) {
    const p = this.players[team];
    for (const r of RES_LIST) p.res[r] -= sign * (c[r] || 0);
  }

  private recountPop() {
    const pop = this.players.map(() => 0), cap = this.players.map(() => 0);
    for (const u of this.units) pop[u.team]++;
    for (const b of this.buildings) if (b.done) cap[b.team] += BUILDINGS[b.kind].pop;
    this.players.forEach((p, t) => { p.pop = pop[t]; p.popCap = Math.min(POP_LIMIT, cap[t]); });
  }

  // ---------- komendy ----------

  command(team: number, c: Command) {
    if (this.over || team < 0 || team >= this.players.length || this.defeated[team]) return;
    const own = (ids: number[]) => ids.map(id => this.unitById.get(id)).filter((u): u is Unit => !!u && u.team === team);
    switch (c.t) {
      case 'move': case 'amove': this.groupMove(own(c.ids), c.x, c.y, c.t); break;
      case 'stop': for (const u of own(c.ids)) this.setOrder(u, IDLE); break;
      case 'attack': {
        const tu = c.unit !== undefined ? this.unitById.get(c.unit) : undefined;
        const tb = c.bld !== undefined ? this.bldById.get(c.bld) : undefined;
        if ((tu && !this.isEnemy(tu.team, team)) || (tb && !this.isEnemy(tb.team, team)) || (!tu && !tb)) break;
        for (const u of own(c.ids)) this.setOrder(u, { k: 'attack', unit: c.unit, bld: c.bld, auto: false });
        break;
      }
      case 'gather': {
        const us = own(c.ids);
        const gatherers = us.filter(u => UNITS[u.type].gatherer);
        const others = us.filter(u => !UNITS[u.type].gatherer);
        const farm = this.buildings.find(b => b.kind === 'farm' && b.team === team && b.done && c.x >= b.x && c.y >= b.y && c.x < b.x + 3 && c.y < b.y + 3);
        const def = OBJECT_RES[this.world.obj(c.x, c.y)];
        for (const u of gatherers) {
          if (farm) this.setOrder(u, { k: 'gather', x: farm.x + 1, y: farm.y + 1, res: 'food', farm: farm.id, phase: 'go' });
          else if (def) this.setOrder(u, { k: 'gather', x: c.x, y: c.y, res: def.res, phase: 'go' });
        }
        if (others.length) this.groupMove(others, c.x, c.y, 'move');
        break;
      }
      case 'build': {
        const workers = own(c.ids).filter(u => UNITS[u.type].gatherer);
        if (!workers.length || !BUILDINGS[c.kind] || BUILDINGS[c.kind].wall) break;
        const def = BUILDINGS[c.kind];
        if (!this.canPlace(c.kind, c.x, c.y, team)) { this.msg(team, 'Nie można tu budować', 'warn'); break; }
        if (!this.afford(team, def.cost)) break;
        this.pay(team, def.cost);
        // brama w miejscu własnego muru zastępuje odcinek
        if (def.gate) {
          const wall = this.buildings.find(b => b.kind === 'wall' && b.team === team && b.x === c.x && b.y === c.y);
          if (wall) { wall.hp = 0; this.removeBuilding(wall); this.buildings = this.buildings.filter(b => b !== wall); }
        }
        const b = this.addBuilding(c.kind, team, c.x, c.y, false);
        for (const u of workers) this.setOrder(u, { k: 'build', bld: b.id });
        break;
      }
      case 'wall': {
        const workers = own(c.ids).filter(u => UNITS[u.type].gatherer);
        if (!workers.length) break;
        const cost = BUILDINGS.wall.cost;
        const placed: Building[] = [];
        let poor = false;
        for (const [x, y] of wallLine(c.x0, c.y0, c.x1, c.y1)) {
          if (!this.canPlace('wall', x, y, team)) continue;
          if (!this.afford(team, cost, true)) { poor = true; break; }
          this.pay(team, cost);
          placed.push(this.addBuilding('wall', team, x, y, false));
        }
        if (poor) this.msg(team, `Za mało kamienia na cały mur: postawiono ${placed.length} odcinków`, 'warn');
        else if (!placed.length) { this.msg(team, 'Nie można tu postawić muru', 'warn'); break; }
        // każdy chłop zaczyna od najbliższego odcinka, potem sam przechodzi do następnych
        for (const u of workers) {
          let best = placed[0], bd = Infinity;
          for (const b of placed) { const d = (b.x - u.x) ** 2 + (b.y - u.y) ** 2; if (d < bd) { bd = d; best = b; } }
          if (best) this.setOrder(u, { k: 'build', bld: best.id });
        }
        break;
      }
      case 'help': {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team) break;
        for (const u of own(c.ids)) if (UNITS[u.type].gatherer) this.setOrder(u, { k: 'build', bld: b.id });
        break;
      }
      case 'train': {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team || !b.done || !BUILDINGS[b.kind].trains?.includes(c.unit)) break;
        if (!canTrain(c.unit, this.players[team].faction)) break;
        if (b.queue.length >= QUEUE_LIMIT) { this.msg(team, 'Kolejka jest pełna', 'warn'); break; }
        if (!this.afford(team, UNITS[c.unit].cost)) break;
        this.pay(team, UNITS[c.unit].cost);
        b.queue.push(c.unit);
        break;
      }
      case 'cancel': {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team || !b.queue.length) break;
        const ut = b.queue.pop()!;
        this.pay(team, UNITS[ut].cost, -1);
        if (!b.queue.length) b.qt = 0;
        break;
      }
      case 'rally': {
        const b = this.bldById.get(c.bld);
        if (b && b.team === team) b.rally = [c.x, c.y];
        break;
      }
    }
  }

  private setOrder(u: Unit, o: Order, path = true) {
    u.order = o;
    u.path = []; u.pathIndex = 0; u.pathWait = false; u.goal = -1; u.timer = 0; u.think = 0; u.working = false; u.blocked = 0;
    if (path && (o.k === 'move' || o.k === 'amove')) this.pathTo(u, o.x, o.y);
  }

  /** Koniec trasy przy marszu: jeśli to była trasa wspólna, ostatni kawałek do własnego celu. */
  private arrived(u: Unit, o: { x: number; y: number }): boolean {
    if (u.timer === 0 && Math.hypot(o.x + 0.5 - u.x, o.y + 0.5 - u.y) > 1.5) {
      u.timer = 1; u.goal = -1;
      this.pathTo(u, o.x, o.y);
      return false;
    }
    return true;
  }

  private groupMove(us: Unit[], tx: number, ty: number, k: 'move' | 'amove') {
    if (!us.length) return;
    const ally = this.allyOf(us[0].team);
    const targets = reachableTilesAround(this.world, tx, ty, us.length, Math.max(12, Math.ceil(Math.sqrt(us.length)) + 4), ally);
    const free = us.slice();
    const assigned: [Unit, number, number][] = [];
    for (const [gx, gy] of targets) {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < free.length; i++) {
        const d = (free[i].x - gx) ** 2 + (free[i].y - gy) ** 2;
        if (d < bd) { bd = d; bi = i; }
      }
      assigned.push([free.splice(bi, 1)[0], gx, gy]);
      if (!free.length) break;
    }
    for (const u of free) assigned.push([u, tx, ty]);
    // wspólne trasy: jednostki stojące blisko siebie idą drogą jednego przywódcy (zamiast liczyć setki tras A*);
    // do jego trasy dochodzą krótkim odcinkiem, a na końcu rozchodzą się na swoje miejsca
    const leaders: Unit[] = [];
    const w = this.world;
    for (const [u, gx, gy] of assigned) {
      this.setOrder(u, { k, x: gx, y: gy }, false);
      const L = leaders.find(l => Math.hypot(l.x - u.x, l.y - u.y) < 7);
      if (!L) {
        this.pathTo(u, gx, gy, true);
        if (u.path.length > 16) leaders.push(u);
        continue;
      }
      const lp = L.path, j = Math.min(lp.length - 2, 8);
      const conn = findPath(w, Math.floor(u.x), Math.floor(u.y), lp[j], lp[j + 1], 400, ally);
      if (conn.length >= 2 && conn[conn.length - 2] === lp[j] && conn[conn.length - 1] === lp[j + 1]) {
        u.path = conn.concat(lp.slice(j + 2)); u.pathIndex = 0;
        u.goal = lp[lp.length - 1] * w.size + lp[lp.length - 2];
      } else this.pathTo(u, gx, gy);
    }
  }

  // ---------- ruch ----------

  private pathTo(u: Unit, tx: number, ty: number, force = false) {
    const key = ty * this.world.size + tx;
    if (u.goal === key && (u.pathIndex < u.path.length || u.pathWait)) return;
    u.goal = key;
    u.path = []; u.pathIndex = 0;
    if (this.pathBudget <= 0 && !force) { u.pathWait = true; return; }
    u.pathWait = false;
    const before = pathStats.expanded;
    u.path = findPath(this.world, Math.floor(u.x), Math.floor(u.y), tx, ty, 30000, this.allyOf(u.team));
    pathCounter.n++;
    this.pathBudget -= Math.max(50, pathStats.expanded - before);
  }

  /** Ścieżka do najbliższego wolnego kafelka przy prostokącie (budynek, drzewo, złoże). */
  private pathNear(u: Unit, x0: number, y0: number, x1: number, y1: number) {
    const w = this.world, ally = this.allyOf(u.team);
    let best: [number, number] | null = null, bd = Infinity;
    for (let y = y0 - 1; y <= y1; y++) for (let x = x0 - 1; x <= x1; x++) {
      if (x >= x0 && x < x1 && y >= y0 && y < y1) continue;
      if (w.walkCost(x, y, ally) === 0) continue;
      const d = (x + 0.5 - u.x) ** 2 + (y + 0.5 - u.y) ** 2;
      if (d < bd) { bd = d; best = [x, y]; }
    }
    if (best) this.pathTo(u, best[0], best[1]);
    else this.pathTo(u, Math.floor((x0 + x1) / 2), Math.floor((y0 + y1) / 2));
  }

  /** Idzie po ścieżce; zwraca true, gdy dotarł do końca. */
  private follow(u: Unit, dt: number): boolean {
    if (u.pathWait) {
      // trasa czeka w kolejce: spróbuj, jeśli zostało trochę budżetu
      if (this.pathBudget <= 0) { u.moving = false; return false; }
      const g = u.goal; u.goal = -1;
      this.pathTo(u, g % this.world.size, Math.floor(g / this.world.size));
      if (u.pathWait) { u.moving = false; return false; }
    }
    if (u.pathIndex >= u.path.length) { u.moving = false; u.stuck = 0; return true; }
    u.moving = true;
    const def = UNITS[u.type];
    // zablokowany przez innych: po chwili przeskakuje punkt trasy albo wyznacza ją od nowa
    const moved = Math.hypot(u.x - u.lastX, u.y - u.lastY);
    u.lastX = u.x; u.lastY = u.y;
    u.stuck = moved < def.speed * dt * 0.2 ? u.stuck + dt : Math.max(0, u.stuck - dt);
    if (u.stuck > 1.2) {
      u.stuck = 0;
      if (u.path.length - u.pathIndex > 2) u.pathIndex += 2;
      else { u.path = []; u.pathIndex = 0; u.goal = -1; u.moving = false; return true; }
    }
    const tx = u.path[u.pathIndex] + 0.5, ty = u.path[u.pathIndex + 1] + 0.5;
    const dx = tx - u.x, dy = ty - u.y;
    const dist = Math.hypot(dx, dy);
    const cost = this.world.walkCost(Math.floor(u.x), Math.floor(u.y), this.allyOf(u.team)) || 1;
    const step = (def.speed / Math.max(1, cost * 0.8)) * dt;
    if (dist > 1e-4) u.dir = screenDir(dx, dy);
    if (dist <= step) {
      u.x = tx; u.y = ty; u.pathIndex += 2;
      // coś stanęło na drodze (np. nowy budynek): wyznacz trasę od nowa
      if (u.pathIndex < u.path.length && this.world.walkCost(u.path[u.pathIndex], u.path[u.pathIndex + 1], this.allyOf(u.team)) === 0) {
        u.path = []; u.pathIndex = 0; u.goal = -1;
      }
    } else {
      u.x += (dx / dist) * step; u.y += (dy / dist) * step;
    }
    u.walk += dt * def.speed * 2.2;
    return u.pathIndex >= u.path.length;
  }

  /** Ostatni kawałek drogi: prosto do najbliższego punktu prostokąta (gdy ścieżka już się skończyła). */
  private approach(u: Unit, x0: number, y0: number, x1: number, y1: number, dt: number) {
    const px = Math.max(x0, Math.min(x1, u.x)), py = Math.max(y0, Math.min(y1, u.y));
    const dx = px - u.x, dy = py - u.y, d = Math.hypot(dx, dy);
    if (d < 1e-3) return;
    const step = Math.min(d, UNITS[u.type].speed * dt);
    u.dir = screenDir(dx, dy);
    u.moving = true; u.walk += dt * UNITS[u.type].speed * 2.2;
    this.nudge(u, (dx / d) * step, (dy / d) * step);
  }

  // ---------- szukanie celów ----------

  /** Najbliższy wróg w zasięgu. Mury i bramy atakuje sam z siebie tylko komputer (gdy coś go blokuje). */
  private findEnemy(u: Unit, r: number, walls = false): { unit?: number; bld?: number } | null {
    let best: Unit | null = null, bd = r * r;
    for (const v of this.unitsNear(u.x, u.y, r)) {
      if (v.hp <= 0 || !this.isEnemy(v.team, u.team)) continue;
      const d = (v.x - u.x) ** 2 + (v.y - u.y) ** 2;
      if (d < bd) { bd = d; best = v; }
    }
    if (best) return { unit: best.id };
    let bb: Building | null = null, bbd = r;
    for (const b of this.buildingsNear(u.x, u.y, r)) {
      if (!this.isEnemy(b.team, u.team) || b.hp <= 0) continue;
      const isWall = BUILDINGS[b.kind].wall || BUILDINGS[b.kind].gate;
      if (isWall && !walls) continue;
      const d = distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size);
      if (d < bbd) { bbd = d; bb = b; }
    }
    return bb ? { bld: bb.id } : null;
  }

  private findResource(res: Res, x: number, y: number, r: number): [number, number] | null {
    const w = this.world;
    for (let rr = 1; rr <= r; rr++) {
      let best: [number, number] | null = null, bd = Infinity;
      for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rr) continue;
        const def = OBJECT_RES[w.obj(x + dx, y + dy)];
        if (def && def.res === res) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = [x + dx, y + dy]; } }
      }
      if (best) return best;
    }
    return null;
  }

  private nearestDropoff(u: Unit): Building | null {
    let best: Building | null = null, bd = Infinity;
    for (const b of this.buildings) {
      if (b.team !== u.team || !b.done || !BUILDINGS[b.kind].dropoff) continue;
      const d = distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // ---------- krok symulacji ----------

  step(dt: number) {
    if (this.over) return;
    this.time += dt;
    this.steps++;
    this.pathBudget = PATH_BUDGET;
    this.rebuildGrid();
    for (const b of this.buildings) this.updateProduction(b, dt);
    for (const u of this.units) this.updateUnit(u, dt);
    this.separate(dt);
    this.updateProjectiles(dt);
    this.updateAI();
    this.updateHorde();
    this.cleanup();
    if (this.steps % 6 === 0) this.updateVision();
  }

  /** Przelicza mgłę wojny wszystkich sojuszy z ludźmi. */
  updateVision() {
    if (!this.fog) return;
    this.visions.forEach((v, ally) => {
      if (!v) return;
      const src: SightSource[] = [];
      for (const u of this.units) if (this.players[u.team].ally === ally) src.push({ x: u.x, y: u.y, r: UNITS[u.type].sight });
      for (const b of this.buildings) if (this.players[b.team].ally === ally) src.push({ x: b.x + b.size / 2, y: b.y + b.size / 2, r: b.done ? 4 + b.size : 2 });
      v.update(src);
      for (const b of this.buildings) if (this.players[b.team].ally !== ally && v.visibleRect(b.x, b.y, b.size)) v.seenBuildings.add(b.id);
    });
  }

  private updateProduction(b: Building, dt: number) {
    if (!b.done || !b.queue.length) return;
    const p = this.players[b.team];
    if (p.pop >= p.popCap) {
      if (!b.stalled) this.msg(b.team, p.popCap >= POP_LIMIT ? `Osiągnięto limit ${POP_LIMIT} jednostek` : 'Osiągnięto limit ludności: zbuduj dom', 'warn');
      b.stalled = true;
      return;
    }
    b.stalled = false;
    b.qt += dt * FACTION_MUL[p.faction].train;
    const type = b.queue[0];
    if (b.qt < UNITS[type].time) return;
    b.queue.shift(); b.qt = 0;
    const [ax, ay] = b.rally ?? [b.x + b.size, b.y + b.size];
    const spot = freeTilesAround(this.world, Math.max(b.x - 1, Math.min(b.x + b.size, ax)), Math.max(b.y - 1, Math.min(b.y + b.size, ay)), 1, 6, p.ally)[0];
    if (!spot) return;
    const u = this.createUnit(type, b.team, spot[0], spot[1]);
    p.pop++;
    if (b.rally) {
      const [rx, ry] = b.rally;
      if (UNITS[type].gatherer && (OBJECT_RES[this.world.obj(rx, ry)] || this.buildings.some(f => f.kind === 'farm' && f.team === b.team && rx >= f.x && ry >= f.y && rx < f.x + 3 && ry < f.y + 3))) {
        this.command(b.team, { t: 'gather', ids: [u.id], x: rx, y: ry });
      } else this.setOrder(u, { k: 'move', x: rx, y: ry });
    }
  }

  private updateUnit(u: Unit, dt: number) {
    const def = UNITS[u.type];
    u.cd = Math.max(0, u.cd - dt);
    u.think -= dt;
    u.working = false;
    const o = u.order;
    const ai = this.players[u.team].ai;
    switch (o.k) {
      case 'idle':
        u.moving = false;
        if (!def.gatherer && u.think <= 0) {
          u.think = 0.4 + this.rnd() * 0.2;
          const e = this.findEnemy(u, def.sight, ai);
          if (e) this.setOrder(u, { k: 'attack', ...e, auto: true, resume: IDLE });
        }
        break;
      case 'move':
        if (this.follow(u, dt) && this.arrived(u, o)) this.setOrder(u, IDLE);
        break;
      case 'amove':
        if (u.think <= 0) {
          u.think = 0.4;
          const e = this.findEnemy(u, def.sight, ai && u.blocked > 0);
          if (e) { this.setOrder(u, { k: 'attack', ...e, auto: true, resume: { ...o } }); break; }
        }
        if (this.follow(u, dt) && this.arrived(u, o)) {
          // komputer zatrzymany przed celem (np. murem) rozbija to, co mu przeszkadza
          if (ai && Math.hypot(o.x + 0.5 - u.x, o.y + 0.5 - u.y) > 3) {
            const e = this.findEnemy(u, 4, true);
            if (e) { this.setOrder(u, { k: 'attack', ...e, auto: true, resume: { ...o } }); break; }
          }
          this.setOrder(u, IDLE);
        }
        break;
      case 'attack': this.updateAttack(u, o, dt); break;
      case 'gather': this.updateGather(u, o, dt); break;
      case 'build': this.updateBuild(u, o, dt); break;
    }
    const h = this.world.surface(u.x, u.y);
    u.z += (h - u.z) * Math.min(1, dt * 12);
  }

  private updateAttack(u: Unit, o: Extract<Order, { k: 'attack' }>, dt: number) {
    const def = UNITS[u.type];
    const ai = this.players[u.team].ai;
    const t = o.unit !== undefined ? this.unitById.get(o.unit) : undefined;
    const b = o.bld !== undefined ? this.bldById.get(o.bld) : undefined;
    if ((o.unit !== undefined && (!t || t.hp <= 0)) || (o.bld !== undefined && (!b || b.hp <= 0))) {
      const next = o.auto || o.resume?.k === 'amove' ? this.findEnemy(u, def.sight, ai) : null;
      if (next) this.setOrder(u, { k: 'attack', ...next, auto: o.auto, resume: o.resume });
      else this.setOrder(u, o.resume ?? IDLE);
      return;
    }
    let tx: number, ty: number, dist: number, inRange: boolean;
    if (t) {
      tx = t.x; ty = t.y; dist = Math.hypot(t.x - u.x, t.y - u.y);
      inRange = dist <= def.range + 0.45;
    } else {
      const bb = b!;
      tx = bb.x + bb.size / 2; ty = bb.y + bb.size / 2;
      dist = distRect(u.x, u.y, bb.x, bb.y, bb.x + bb.size, bb.y + bb.size);
      inRange = dist <= def.range + 0.25;
    }
    if (o.auto && dist > def.sight * 1.6) { this.setOrder(u, o.resume ?? IDLE); return; }
    if (inRange) {
      u.path = []; u.pathIndex = 0; u.pathWait = false; u.goal = -1; u.moving = false; u.working = true; u.blocked = 0;
      u.dir = screenDir(tx - u.x, ty - u.y);
      if (u.cd <= 0) {
        u.cd = def.cooldown;
        const armor = t ? UNITS[t.type].armor : BUILDINGS[b!.kind].armor;
        const dmg = damage(def.atk, armor, { rangedVsBuilding: !!def.ranged && !!b, mountedVsRanged: !!def.mounted && !!t && !!UNITS[t.type].ranged });
        if (def.ranged) {
          this.projectiles.push({
            sx: u.x, sy: u.y, sz: u.z, unit: t?.id, bld: b?.id, tx, ty, tz: t ? t.z : this.world.footprint(b!.x, b!.y, b!.size).h,
            dmg, t: 0, dur: 0.12 + dist / (def.splash ? 7 : 10), team: u.team, from: u.id, kind: def.splash ? 1 : 0, splash: def.splash,
          });
        } else if (t) this.hitUnit(t, dmg, u);
        else this.hitBuilding(b!, dmg, u);
      }
    } else {
      if (u.think <= 0 || (u.pathIndex >= u.path.length && !u.pathWait)) {
        u.think = 0.5;
        // cel za przeszkodą: komputer po chwili atakuje to, co go blokuje (mur, bramę)
        if (u.pathIndex >= u.path.length && !u.moving) u.blocked += 0.5; else u.blocked = Math.max(0, u.blocked - 0.25);
        if (ai && u.blocked > 2 && !(b && (BUILDINGS[b.kind].wall || BUILDINGS[b.kind].gate))) {
          const w = this.findEnemy(u, 4, true);
          if (w?.bld !== undefined && w.bld !== o.bld) { this.setOrder(u, { k: 'attack', ...w, auto: true, resume: o.resume }); return; }
        }
        if (t) this.pathTo(u, Math.floor(t.x), Math.floor(t.y));
        else { const bb = b!; this.pathNear(u, bb.x, bb.y, bb.x + bb.size, bb.y + bb.size); }
      }
      this.follow(u, dt);
    }
  }

  private alert(team: number, x: number, y: number) {
    if (this.players[team].ai || this.time - this.lastAlert[team] < 20) return;
    this.lastAlert[team] = this.time;
    this.msg(team, 'Jesteśmy atakowani!', 'alert', [Math.floor(x), Math.floor(y)]);
  }

  private hitUnit(t: Unit, dmg: number, from: Unit | null) {
    t.hp -= dmg;
    if (from) this.alert(t.team, t.x, t.y);
    if (!from || t.hp <= 0) return;
    // obrona: żołnierz zajęty czymś spokojnym odpowiada na atak
    const busy = t.order.k === 'attack' || t.order.k === 'move';
    if (!UNITS[t.type].gatherer && !busy) this.setOrder(t, { k: 'attack', unit: from.id, auto: true, resume: t.order.k === 'amove' ? t.order : IDLE });
  }

  private hitBuilding(b: Building, dmg: number, from: Unit | null) {
    b.hp -= dmg;
    if (from) this.alert(b.team, b.x + b.size / 2, b.y + b.size / 2);
  }

  private updateGather(u: Unit, o: Extract<Order, { k: 'gather' }>, dt: number) {
    const w = this.world;
    if (o.phase === 'return') {
      if (!u.carry || u.carryN <= 0) { o.phase = 'go'; return; }
      const d = this.nearestDropoff(u);
      if (!d) {
        u.moving = false;
        if (u.think <= 0) { u.think = 4; this.msg(u.team, 'Chłopi nie mają gdzie oddać surowców: zbuduj magazyn', 'warn'); }
        return;
      }
      if (distRect(u.x, u.y, d.x, d.y, d.x + d.size, d.y + d.size) <= 1.25) {
        this.players[u.team].res[u.carry] += u.carryN;
        u.carryN = 0; o.phase = 'go'; u.goal = -1; u.path = []; u.pathIndex = 0; u.pathWait = false;
        return;
      }
      if (u.pathIndex >= u.path.length && !u.pathWait) {
        if (distRect(u.x, u.y, d.x, d.y, d.x + d.size, d.y + d.size) < 2.5) this.approach(u, d.x, d.y, d.x + d.size, d.y + d.size, dt);
        else if (u.think <= 0) { u.think = 0.4; u.goal = -1; this.pathNear(u, d.x, d.y, d.x + d.size, d.y + d.size); }
      }
      this.follow(u, dt);
      return;
    }
    const farm = o.farm !== undefined ? this.bldById.get(o.farm) : undefined;
    const def = OBJECT_RES[w.obj(o.x, o.y)];
    const exists = o.farm !== undefined ? !!farm && farm.done && farm.hp > 0 : !!def && def.res === o.res;
    if (!exists) {
      if (o.farm === undefined) {
        const n = this.findResource(o.res, o.x, o.y, 10);
        if (n) { o.x = n[0]; o.y = n[1]; o.phase = 'go'; u.goal = -1; u.path = []; u.pathIndex = 0; u.pathWait = false; return; }
      }
      if (u.carryN > 0) { o.phase = 'return'; u.goal = -1; u.path = []; u.pathIndex = 0; u.pathWait = false; }
      else this.setOrder(u, IDLE);
      return;
    }
    if (u.carry !== o.res) { u.carry = o.res; u.carryN = 0; }
    if (u.carryN >= CARRY) { o.phase = 'return'; u.goal = -1; u.path = []; u.pathIndex = 0; u.pathWait = false; return; }
    const blocks = !farm && objectBlocks(w.obj(o.x, o.y));
    const near = blocks ? distRect(u.x, u.y, o.x, o.y, o.x + 1, o.y + 1) <= 1.25 : distRect(u.x, u.y, o.x, o.y, o.x + 1, o.y + 1) <= 0.15;
    if (near) {
      o.phase = 'work';
      u.moving = false; u.working = true;
      u.path = []; u.pathIndex = 0; u.pathWait = false;
      if (blocks) u.dir = screenDir(o.x + 0.5 - u.x, o.y + 0.5 - u.y);
      u.timer += dt * FACTION_MUL[this.players[u.team].faction].gather;
      if (u.timer >= GATHER_TIME[o.res]) {
        u.timer = 0;
        if (!farm) {
          const key = o.y * w.size + o.x;
          const left = (this.resLeft.get(key) ?? def!.amount) - 1;
          if (left <= 0) { this.resLeft.delete(key); w.setObj(o.x, o.y, O.NONE); }
          else this.resLeft.set(key, left);
        }
        u.carryN++;
      }
    } else {
      o.phase = 'go';
      if (u.pathIndex >= u.path.length && !u.pathWait) {
        if (distRect(u.x, u.y, o.x, o.y, o.x + 1, o.y + 1) < 2) this.approach(u, o.x + 0.2, o.y + 0.2, o.x + 0.8, o.y + 0.8, dt);
        else if (u.think <= 0) {
          u.think = 0.3; u.goal = -1;
          if (blocks) this.pathNear(u, o.x, o.y, o.x + 1, o.y + 1); else this.pathTo(u, o.x, o.y);
        }
      }
      this.follow(u, dt);
    }
  }

  private updateBuild(u: Unit, o: Extract<Order, { k: 'build' }>, dt: number) {
    const b = this.bldById.get(o.bld);
    if (!b || b.hp <= 0) { this.setOrder(u, IDLE); return; }
    if (b.done) {
      if (b.kind === 'farm') { this.setOrder(u, { k: 'gather', x: b.x + 1, y: b.y + 1, res: 'food', farm: b.id, phase: 'go' }); return; }
      let next: Building | null = null, nd = 10;
      for (const c of this.buildingsNear(u.x, u.y, 10)) {
        if (c.team !== u.team || c.done) continue;
        const d = distRect(u.x, u.y, c.x, c.y, c.x + c.size, c.y + c.size);
        if (d < nd) { nd = d; next = c; }
      }
      this.setOrder(u, next ? { k: 'build', bld: next.id } : IDLE);
      return;
    }
    const def = BUILDINGS[b.kind];
    if (distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size) <= 1.25) {
      u.moving = false; u.working = true; u.path = []; u.pathIndex = 0; u.pathWait = false;
      u.dir = screenDir(b.x + b.size / 2 - u.x, b.y + b.size / 2 - u.y);
      b.progress += dt / def.buildTime;
      b.hp = Math.min(b.maxHp, b.hp + (b.maxHp * 0.9 * dt) / def.buildTime);
      if (b.progress >= 1) {
        b.progress = 1; b.done = true;
        this.recountPop();
        if (!def.wall) this.msg(b.team, `Ukończono: ${def.name}`);
      }
    } else {
      if (u.pathIndex >= u.path.length && !u.pathWait) {
        if (distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size) < 2.5) this.approach(u, b.x, b.y, b.x + b.size, b.y + b.size, dt);
        else if (u.think <= 0) { u.think = 0.4; u.goal = -1; this.pathNear(u, b.x, b.y, b.x + b.size, b.y + b.size); }
      }
      this.follow(u, dt);
    }
  }

  /** Rozpychanie: jednostki nie stoją jedna w drugiej. Siatka kafelków jako tablica mieszająca z listami (bez alokacji). */
  private sepHead = new Int32Array(SEP_TABLE);
  private sepNext = new Int32Array(0);
  private separate(dt: number) {
    const size = this.world.size, units = this.units, n = units.length;
    if (this.sepNext.length < n) this.sepNext = new Int32Array(n * 2);
    const head = this.sepHead, next = this.sepNext;
    head.fill(-1);
    for (let i = 0; i < n; i++) {
      const u = units[i];
      const h = (Math.floor(u.y) * size + Math.floor(u.x)) & (SEP_TABLE - 1);
      next[i] = head[h]; head[h] = i;
    }
    const k = Math.min(1, dt * 10);
    const weight = (a: Unit) => a.moving ? 0.15 : a.working || a.order.k !== 'idle' ? 0.25 : 1;
    for (let i = 0; i < n; i++) {
      const u = units[i];
      const ux = Math.floor(u.x), uy = Math.floor(u.y);
      const ru = (UNITS[u.type].radius ?? 0.55) / 2;
      for (let gy = uy - 1; gy <= uy + 1; gy++) for (let gx = ux - 1; gx <= ux + 1; gx++) {
        for (let j = head[(gy * size + gx) & (SEP_TABLE - 1)]; j >= 0; j = next[j]) {
          if (j <= i) continue;
          const v = units[j];
          if (Math.floor(v.x) !== gx || Math.floor(v.y) !== gy) continue;
          if (u.moving && v.moving) continue;
          const R = ru + (UNITS[v.type].radius ?? 0.55) / 2;
          let dx = v.x - u.x, dy = v.y - u.y;
          if (dx > R || dx < -R || dy > R || dy < -R) continue;
          let d = Math.hypot(dx, dy);
          if (d >= R) continue;
          if (d < 1e-3) { dx = this.rnd() - 0.5; dy = this.rnd() - 0.5; d = Math.hypot(dx, dy); }
          const push = (R - d) * 0.5 * k;
          // kto idzie, przechodzi obok stojących; kto pracuje albo walczy, ustępuje mniej
          const wu = weight(u), wv = weight(v), s = wu + wv;
          const nx = dx / d, ny = dy / d;
          this.nudge(u, -nx * push * (2 * wu / s), -ny * push * (2 * wu / s));
          this.nudge(v, nx * push * (2 * wv / s), ny * push * (2 * wv / s));
        }
      }
    }
  }

  private nudge(u: Unit, dx: number, dy: number) {
    const nx = u.x + dx, ny = u.y + dy;
    const ox = Math.floor(u.x), oy = Math.floor(u.y), tx = Math.floor(nx), ty = Math.floor(ny);
    if (tx !== ox || ty !== oy) {
      const ally = this.allyOf(u.team), w = this.world;
      if (!w.canStep(ox, oy, tx, ty, ally)) return;
      // po skosie tylko, gdy obie sąsiednie drogi są wolne (nie przez szczelinę w murze)
      if (tx !== ox && ty !== oy && (!w.canStep(ox, oy, tx, oy, ally) || !w.canStep(ox, oy, ox, ty, ally))) return;
    }
    u.x = nx; u.y = ny;
  }

  private updateProjectiles(dt: number) {
    for (const p of this.projectiles) {
      p.t += dt;
      const tu = p.unit !== undefined ? this.unitById.get(p.unit) : undefined;
      if (tu && tu.hp > 0) { p.tx = tu.x; p.ty = tu.y; p.tz = tu.z; }
      if (p.t >= p.dur) {
        const from = this.unitById.get(p.from) ?? null;
        if (tu && tu.hp > 0) this.hitUnit(tu, p.dmg, from);
        const tb = p.bld !== undefined ? this.bldById.get(p.bld) : undefined;
        if (tb && tb.hp > 0) this.hitBuilding(tb, p.dmg, from);
        if (p.splash) {
          // czar rani też innych wrogów wokół celu
          for (const v of this.unitsNear(p.tx, p.ty, p.splash + 1).slice()) {
            if (v === tu || v.hp <= 0 || !this.isEnemy(v.team, p.team)) continue;
            if (Math.hypot(v.x - p.tx, v.y - p.ty) <= p.splash) this.hitUnit(v, Math.max(1, Math.round(p.dmg * 0.6)), null);
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter(p => p.t < p.dur);
  }

  private updateAI() {
    if (this.mode !== 'obrona' || !this.enemySpawn || this.time < this.ai.next) return;
    const home = this.buildings.find(b => b.team === ENEMY && b.kind === 'barracks') ?? this.buildings.find(b => b.team === ENEMY);
    if (!home) return;
    this.ai.wave++;
    this.ai.next = this.time + 120;
    const n = 1 + this.ai.wave * 2;
    const archers = Math.floor(n / 3);
    const group = this.spawnGroup(ENEMY, home.x + home.size, home.y + home.size, [['swordsman', n - archers], ['crossbowman', archers]]);
    const target = this.buildings.find(b => b.team === HUMAN && b.kind === 'townhall') ?? this.buildings.find(b => b.team === HUMAN);
    const hu = this.units.find(u => u.team === HUMAN);
    const goal = target ? [target.x + 1, target.y + target.size] : hu ? [Math.floor(hu.x), Math.floor(hu.y)] : null;
    if (goal) this.groupMove(group, goal[0], goal[1], 'amove');
    this.recountPop();
    this.msg(HUMAN, `Nadciąga fala wroga: ${group.length} żołnierzy!`, 'alert', [home.x, home.y]);
  }

  /** Cel Hordy: najbliższy budynek obrońców, a gdy ich brak, najbliższa jednostka. */
  private hordeTarget(x: number, y: number): [number, number] | null {
    let best: [number, number] | null = null, bd = Infinity;
    for (const b of this.buildings) {
      if (this.players[b.team].ai) continue;
      const w = b.kind === 'townhall' ? 0.6 : BUILDINGS[b.kind].wall ? 1.5 : 1;
      const d = Math.hypot(b.x - x, b.y - y) * w;
      if (d < bd) { bd = d; best = [b.x + Math.floor(b.size / 2), b.y + b.size]; }
    }
    if (best) return best;
    for (const u of this.units) {
      if (this.players[u.team].ai) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d < bd) { bd = d; best = [Math.floor(u.x), Math.floor(u.y)]; }
    }
    return best;
  }

  private updateHorde() {
    const h = this.horde;
    if (this.mode !== 'najazd' || h.team < 0) return;
    if (h.wave < h.total && this.time >= h.next) {
      h.wave++;
      h.next = this.time + (h.wave % 5 === 4 ? 120 : 100);
      const humans = this.players.filter(p => !p.ai).length;
      const n = Math.round((4 + h.wave * 2.5) * (0.7 + 0.3 * humans));
      const comp: [UnitType, number][] = [];
      const giants = h.wave % 5 === 0 ? Math.max(1, Math.floor(h.wave / 5)) : 0;
      const mages = h.wave >= 5 ? Math.round(n * 0.1) : 0;
      const rogues = h.wave >= 3 ? Math.round(n * 0.15) : 0;
      const warriors = h.wave >= 2 ? Math.round(n * 0.25) : 0;
      comp.push(['skeleton', Math.max(1, n - mages - rogues - warriors)], ['skwarrior', warriors], ['skrogue', rogues], ['skmage', mages], ['skgiant', giants]);
      // z kilku kierunków naraz w późniejszych falach
      const dirs = Math.min(h.spawns.length, 1 + Math.floor(h.wave / 4));
      const start = Math.floor(this.rnd() * h.spawns.length);
      for (let d = 0; d < dirs; d++) {
        const [sx, sy] = h.spawns[(start + d) % h.spawns.length];
        const part = comp.map(([t, c]) => [t, Math.ceil(c / dirs)] as [UnitType, number]).filter(([, c]) => c > 0);
        const group = this.spawnGroup(h.team, sx, sy, part);
        const goal = this.hordeTarget(sx, sy);
        if (goal) this.groupMove(group, goal[0], goal[1], 'amove');
        this.msg(-1, d === 0 ? `Fala ${h.wave}/${h.total}: nadciąga Horda${giants && d === 0 ? ' z olbrzymem' : ''}!` : 'Horda nadciąga także z innej strony!', 'alert', [sx, sy]);
      }
      if (h.wave === h.total) this.msg(-1, 'To ostatnia fala! Wytrzymajcie!', 'alert');
      this.recountPop();
    }
    // bezczynna Horda rusza na najbliższą osadę
    if (this.steps % 60 === 0) {
      for (const u of this.units) {
        if (u.team !== h.team || u.order.k !== 'idle') continue;
        const goal = this.hordeTarget(u.x, u.y);
        if (goal) this.setOrder(u, { k: 'amove', x: goal[0], y: goal[1] });
      }
    }
    if (h.wave >= h.total && !this.units.some(u => u.team === h.team) && this.winAlliance === null) {
      this.winAlliance = 0;
      this.msg(-1, 'Horda rozbita! Obrońcy zwyciężyli.', 'info');
    }
  }

  /** Sekundy do następnej fali (dla interfejsu). */
  get nextWaveIn(): number | null {
    if (this.mode === 'najazd') return this.horde.wave < this.horde.total ? Math.max(0, this.horde.next - this.time) : null;
    if (this.mode !== 'obrona' || !this.enemySpawn || !this.buildings.some(b => b.team === ENEMY)) return null;
    return Math.max(0, this.ai.next - this.time);
  }

  /** Numer fali i ich liczba (Najazd Hord). */
  get waveInfo(): [number, number] | null {
    return this.mode === 'najazd' ? [this.horde.wave, this.horde.total] : this.mode === 'obrona' ? [this.ai.wave, 0] : null;
  }

  private defeat(t: number, why: string) {
    if (this.defeated[t]) return;
    this.defeated[t] = true;
    this.msg(-1, `${this.names[t]}: ${why}`, 'alert');
    // pokonany znika z mapy: jego wojsko i budynki padają
    for (const u of this.units) if (u.team === t) u.hp = 0;
    for (const b of this.buildings) if (b.team === t) b.hp = 0;
  }

  private cleanup() {
    let changed = false;
    if (this.units.some(u => u.hp <= 0)) {
      for (const u of this.units) if (u.hp <= 0) {
        this.corpses.push({ x: u.x, y: u.y, z: u.z, type: u.type, team: u.team, dir: u.dir, t: this.time });
        this.unitById.delete(u.id);
        if (u.type === 'king' && this.regicide && this.kings[u.team] === u.id && !this.defeated[u.team]) {
          this.kings[u.team] = null;
          this.defeat(u.team, 'król poległ – koniec panowania');
        } else if (!this.defeated[u.team] && !this.players[u.team].ai) this.msg(u.team, `Poległ ${UNITS[u.type].name.toLowerCase()}`, 'warn');
      }
      // drugi przebieg: jednostki zabite przez defeat() w tej samej turze
      for (const u of this.units) if (u.hp <= 0 && this.unitById.has(u.id)) {
        this.corpses.push({ x: u.x, y: u.y, z: u.z, type: u.type, team: u.team, dir: u.dir, t: this.time });
        this.unitById.delete(u.id);
      }
      this.units = this.units.filter(u => u.hp > 0);
      changed = true;
    }
    if (this.buildings.some(b => b.hp <= 0)) {
      for (const b of this.buildings) if (b.hp <= 0) {
        this.removeBuilding(b);
        if (!this.defeated[b.team] && !BUILDINGS[b.kind].wall) this.msg(b.team, `Stracono: ${BUILDINGS[b.kind].name}`, 'alert', [b.x, b.y]);
      }
      this.buildings = this.buildings.filter(b => b.hp > 0);
      changed = true;
    }
    if (this.corpses.length && this.time - this.corpses[0].t > 3) this.corpses = this.corpses.filter(c => this.time - c.t <= 3);
    if (changed) {
      this.recountPop();
      const alive = (t: number) => this.units.some(u => u.team === t) || this.buildings.some(b => b.team === t && !BUILDINGS[b.kind].wall && !BUILDINGS[b.kind].gate);
      for (let t = 0; t < this.players.length; t++) {
        if (!this.active[t] || this.defeated[t] || this.players[t].ai || alive(t)) continue;
        this.defeat(t, 'koniec – brak wojska i budynków');
      }
      this.checkVictory();
    }
  }

  private checkVictory() {
    if (this.winAlliance !== null) return;
    const humansLeft = this.players.map((p, t) => t).filter(t => !this.players[t].ai && this.active[t] && !this.defeated[t]);
    if (this.mode === 'najazd' || this.mode === 'obrona') {
      if (!humansLeft.length) this.winAlliance = 1;
      else if (this.mode === 'obrona' && this.enemySpawn && !this.units.some(u => u.team === ENEMY) && !this.buildings.some(b => b.team === ENEMY)) this.winAlliance = 0;
      return;
    }
    const allies = new Set(humansLeft.map(t => this.players[t].ally));
    if (allies.size === 1 && this.active.filter(Boolean).length > 1) {
      this.winAlliance = [...allies][0];
      if (humansLeft.length === 1) this.winner = humansLeft[0];
    }
  }
}

/** Licznik wywołań A* (diagnostyka wydajności). */
export const pathCounter = { n: 0 };
