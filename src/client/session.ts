// Sesja gry widziana przez interfejs: lokalna (symulacja w przeglądarce) albo sieciowa (stan z serwera).
// Renderer i panele korzystają tylko z tego interfejsu, więc nie wiedzą, skąd pochodzi stan.
import { Building, Command, Corpse, Game, GameMessage, Mode, Player, Projectile, Unit, canPlaceAt } from '../sim/game';
import { BuildingKind, RES_LIST, UNITS } from '../sim/rules';
import { World } from '../sim/world';
import { Snapshot, StartMsg, decodeBuilding, decodeCorpses, decodeProjectiles, decodeUnit } from '../net/protocol';

export interface Session {
  readonly online: boolean;
  readonly me: number;
  readonly mode: Mode;
  readonly world: World;
  readonly names: string[];
  readonly units: Unit[];
  readonly buildings: Building[];
  readonly projectiles: Projectile[];
  readonly corpses: Corpse[];
  readonly time: number;
  readonly player: Player;
  /** Komunikaty dla tego gracza (najnowsze na końcu). */
  readonly messages: GameMessage[];
  readonly spawn: [number, number];
  readonly nextWaveIn: number | null;
  readonly outcome: 'win' | 'lose' | null;
  readonly winnerName: string | null;
  readonly hasEnemy: boolean;
  unit(id: number): Unit | undefined;
  building(id: number): Building | undefined;
  resourceLeft(x: number, y: number): number | null;
  canPlace(kind: BuildingKind, x: number, y: number): boolean;
  send(c: Command): void;
  update(dt: number): void;
}

const STEP = 1 / 30;

export class LocalSession implements Session {
  readonly online = false;
  readonly me = 0;
  private acc = 0;
  constructor(readonly game: Game) {}
  get mode() { return this.game.mode; }
  get world() { return this.game.world; }
  get names() { return this.game.names; }
  get units() { return this.game.units; }
  get buildings() { return this.game.buildings; }
  get projectiles() { return this.game.projectiles; }
  get corpses() { return this.game.corpses; }
  get time() { return this.game.time; }
  get player() { return this.game.players[this.me]; }
  get messages() { return this.game.messages.filter(m => m.team === this.me || m.team === -1); }
  get spawn() { return this.game.spawns[this.me]; }
  get nextWaveIn() { return this.game.nextWaveIn; }
  get outcome() { return this.game.outcomeFor(this.me); }
  get winnerName() { return this.game.winner !== null ? this.game.names[this.game.winner] : null; }
  get hasEnemy() { return !!this.game.enemySpawn; }
  unit(id: number) { return this.game.unit(id); }
  building(id: number) { return this.game.building(id); }
  resourceLeft(x: number, y: number) { return this.game.resourceLeft(x, y); }
  canPlace(kind: BuildingKind, x: number, y: number) { return this.game.canPlace(kind, x, y); }
  send(c: Command) { this.game.command(this.me, c); }
  update(dt: number) {
    this.acc += dt;
    let n = 0;
    while (this.acc >= STEP && n < 6) { this.game.step(STEP); this.acc -= STEP; n++; }
    if (n === 6) this.acc = 0;
  }
}

interface NetUnit extends Unit { tx: number; ty: number; tz: number; }

/** Stan gry z serwera. Pozycje jednostek są wygładzane między migawkami. */
export class NetSession implements Session {
  readonly online = true;
  readonly me: number;
  readonly mode: Mode;
  readonly world: World;
  readonly names: string[];
  readonly spawn: [number, number];
  units: Unit[] = [];
  buildings: Building[] = [];
  projectiles: Projectile[] = [];
  corpses: Corpse[] = [];
  time = 0;
  player: Player = { res: { food: 0, wood: 0, stone: 0, gold: 0 }, pop: 0, popCap: 0 };
  messages: GameMessage[] = [];
  nextWaveIn: number | null = null;
  readonly hasEnemy = true;
  private defeated: number[] = [];
  private winner = -1;
  private um = new Map<number, NetUnit>();
  private bm = new Map<number, Building>();

  constructor(start: StartMsg, private readonly sendFn: (c: Command) => void) {
    this.me = start.team;
    this.mode = start.mode;
    this.names = start.names;
    this.world = new World(start.params);
    this.spawn = start.spawns[start.team];
    for (const [x, y, o] of start.objs) this.world.setObj(x, y, o);
  }

  get outcome(): 'win' | 'lose' | null {
    if (this.winner === this.me) return 'win';
    if (this.defeated[this.me] || this.winner >= 0) return 'lose';
    return null;
  }
  get winnerName() { return this.winner >= 0 ? this.names[this.winner] : null; }

  apply(s: Snapshot) {
    this.time = s.time;
    const seen = new Set<number>();
    for (let i = 0; i < s.u.length; i += 11) {
      const id = s.u[i];
      seen.add(id);
      let u = this.um.get(id);
      const fresh = !u;
      u = decodeUnit(s.u, i, u) as NetUnit;
      u.tx = s.u[i + 3] / 100; u.ty = s.u[i + 4] / 100; u.tz = s.u[i + 5] / 100;
      if (fresh || Math.hypot(u.tx - u.x, u.ty - u.y) > 3) { u.x = u.tx; u.y = u.ty; u.z = u.tz; }
      this.um.set(id, u);
    }
    for (const id of [...this.um.keys()]) if (!seen.has(id)) this.um.delete(id);
    this.units = [...this.um.values()];
    const bseen = new Set<number>();
    for (const a of s.b) {
      const id = a[0] as number;
      bseen.add(id);
      this.bm.set(id, decodeBuilding(a, this.bm.get(id)));
    }
    for (const id of [...this.bm.keys()]) if (!bseen.has(id)) this.bm.delete(id);
    this.buildings = [...this.bm.values()];
    this.projectiles = decodeProjectiles(s.p);
    this.corpses.push(...decodeCorpses(s.d, s.time));
    for (let i = 0; i < s.o.length; i += 3) this.world.setObj(s.o[i], s.o[i + 1], s.o[i + 2]);
    RES_LIST.forEach((r, i) => { this.player.res[r] = s.res[i]; });
    [this.player.pop, this.player.popCap] = s.pop;
    for (const [text, kind] of s.m) this.messages.push({ text, kind, t: s.time, team: this.me });
    if (this.messages.length > 50) this.messages.splice(0, this.messages.length - 30);
    this.defeated = s.def;
    this.winner = s.win;
    this.nextWaveIn = s.wave >= 0 ? s.wave : null;
  }

  unit(id: number) { return this.um.get(id); }
  building(id: number) { return this.bm.get(id); }
  resourceLeft() { return null; }
  canPlace(kind: BuildingKind, x: number, y: number) { return canPlaceAt(this.world, this.buildings, this.units, kind, x, y); }
  send(c: Command) { this.sendFn(c); }

  update(dt: number) {
    this.time += dt;
    const k = Math.min(1, dt * 14);
    for (const u of this.um.values()) {
      u.x += (u.tx - u.x) * k; u.y += (u.ty - u.y) * k; u.z += (u.tz - u.z) * k;
      if (u.moving) u.walk += dt * UNITS[u.type].speed * 2.2;
    }
    for (const p of this.projectiles) p.t = Math.min(p.dur, p.t + dt);
    if (this.corpses.length && this.time - this.corpses[0].t > 3) this.corpses = this.corpses.filter(c => this.time - c.t <= 3);
  }
}
