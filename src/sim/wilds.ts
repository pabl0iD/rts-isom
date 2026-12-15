// Dzicz: legowiska stworów, które się odradzają, nocne wędrówki, mroźna północ ze stadami reniferów,
// Liściec strzegący puszczy, maruder Grambuar i loty smoków (Czarny Smok Eenhedver z jamy na północy).
import type { Game, Unit } from './game';
import { ITEM_LIST, UNITS, UnitType, daylight } from './rules';
import { Rng } from './rng';
import { O, T, isTree, isWaterLevel } from './terrain';

export type NestKind = 'wilki' | 'niedzwiedz' | 'golem' | 'bloto' | 'lisciec' | 'mroz' | 'renifery' | 'jama';
export const NEST_NAMES: Record<NestKind, string> = {
  wilki: 'Wilcza nora', niedzwiedz: 'Gawra', golem: 'Kamienne legowisko', bloto: 'Bagnisko', lisciec: 'Serce puszczy',
  mroz: 'Lodowa nora', renifery: 'Pastwisko reniferów', jama: 'Jama Eenhedvera',
};
/** Kto wychodzi nocą na żer. */
const ROAMERS: NestKind[] = ['wilki', 'niedzwiedz', 'mroz', 'bloto'];

export interface Nest { id: number; kind: NestKind; x: number; y: number; members: number[]; next: number; }
/** Lot smoka: sen w legowisku, lot na osadę, palenie, powrót. */
export interface Flight { id: number; lx: number; ly: number; state: 'sleep' | 'fly' | 'burn' | 'home'; tx: number; ty: number; until: number; target: number; next: number; }
export interface WildsState {
  rng: number;
  nests: Nest[];
  flights: Flight[];
  /** Grambuar: id (−1 brak), kiedy następny, cel wędrówki, łup, kiedy ostatnio ktoś został ostrzeżony. */
  gram: { id: number; next: number; wx: number; wy: number; loot: number; wait: number };
  /** Eenhedver: id i ostatni, kto go zranił (do nagrody). */
  een: { id: number; hit: number };
  night: boolean;
  /** Ostrzeżenia Liśćca (czas na drużynę). */
  warned: number[];
}

/** Kiedy maruder i czarny smok zaczynają działać (s) – po czasie pokoju i spokojnym początku. */
const GRAM_FROM = 1200, EEN_FROM = 1500;

export class Wilds {
  s: WildsState;
  private rng: Rng;
  constructor(seed: number, players: number) {
    this.rng = new Rng((seed ^ 0x77a1d5e3) >>> 0);
    this.s = { rng: 0, nests: [], flights: [], gram: { id: -1, next: GRAM_FROM, wx: 0, wy: 0, loot: 0, wait: 0 }, een: { id: -1, hit: -1 }, night: false, warned: Array(players).fill(-999) };
  }
  save(): WildsState { return JSON.parse(JSON.stringify({ ...this.s, rng: this.rng.state })); }
  load(st: WildsState) { this.s = st; this.rng.state = st.rng >>> 0; }
  private r() { return this.rng.next(); }

  // ---------- rozmieszczenie ----------

  setup(g: Game) {
    const w = g.world, S = w.size, B = g.beastTeam;
    if (B < 0) return;
    // legowiska z artefaktami też się odradzają
    for (const u of g.units) {
      if (u.team !== B) continue;
      const near = this.s.nests.find(n => Math.hypot(n.x - u.hx, n.y - u.hy) < 4);
      if (near) { near.members.push(u.id); continue; }
      const kind: NestKind = u.type === 'golem' ? 'golem' : u.type === 'bear' ? 'niedzwiedz' : u.type === 'wolf' ? 'wilki' : 'golem';
      if (u.type === 'golem' || u.type === 'bear' || u.type === 'wolf') this.s.nests.push({ id: g.newId(), kind, x: u.hx, y: u.hy, members: [u.id], next: 0 });
    }
    const per = (k: number) => Math.max(1, Math.round((S / 256) * (S / 256) * k));
    const taken = (): [number, number][] => [...g.spawns, ...this.s.nests.map(n => [n.x, n.y] as [number, number]), ...(g.nations?.list ?? []).map(N => [N.x, N.y] as [number, number]),
      ...(g.places?.s.sites ?? []).map(s => [s.x, s.y] as [number, number])];
    const place = (kind: NestKind, test: (x: number, y: number) => boolean, gap: number, cold: boolean, deep = 0.9) => {
      for (let tries = 0; tries < 160; tries++) {
        const x = 10 + Math.floor(this.r() * (S - 20)), y = 10 + Math.floor(this.r() * (S - 20));
        const c = w.gen.cold(x, y);
        if (cold ? c < (kind === 'jama' ? deep : 0.2) : c > -0.3) continue;
        const woods = kind === 'lisciec';
        if (!test(x, y) || !this.open(g, x, y, woods)) continue;
        if (taken().some(t => Math.hypot(t[0] - x, t[1] - y) < gap)) continue;
        if (g.spawns.some(s => Math.hypot(s[0] - x, s[1] - y) < (cold ? 30 : 40))) continue;
        // polana w sercu puszczy: Liściec stoi wśród drzew, ale da się do niego dojść
        if (woods) { if (!this.trail(g, x, y)) continue; g.clearAround(x, y, 1); }
        if (g.spawns[0] && !g.reachableFrom([g.spawns[0][0] + 3, g.spawns[0][1] + 3], [x, y])) continue;
        const n: Nest = { id: g.newId(), kind, x, y, members: [], next: 0 };
        this.s.nests.push(n);
        this.fill(g, n, true);
        return n;
      }
      return null;
    };
    const trees = (x: number, y: number) => { let k = 0; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (isTree(w.obj(x + dx, y + dy))) k++; return k; };
    const near = (x: number, y: number, r: number, f: (t: number) => boolean) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (f(w.terrain(x + dx, y + dy))) return true; return false; };
    for (let i = 0; i < per(0.9); i++) place('lisciec', (x, y) => trees(x, y) >= 30, 40, false);
    for (let i = 0; i < per(0.9); i++) place('bloto', (x, y) => near(x, y, 3, t => t === T.SHALLOW), 30, false);
    for (let i = 0; i < per(0.8); i++) place('golem', (x, y) => near(x, y, 4, t => t === T.ROCK), 30, false);
    for (let i = 0; i < per(0.9); i++) place('wilki', () => true, 30, false);
    // mroźna północ: watahy, stada reniferów i jama czarnego smoka
    for (let i = 0; i < per(1.2); i++) place('mroz', () => true, 22, true);
    for (let i = 0; i < per(1.6); i++) place('renifery', () => true, 18, true);
    const jama = place('jama', () => true, 20, true) ?? place('jama', () => true, 12, true, 0.3);
    if (jama) g.clearAround(jama.x, jama.y, 2);
  }

  /** Puszcza: od polany prowadzi wąska ścieżka do najbliższego wolnego miejsca (wycinamy ją, jeśli trzeba). */
  private trail(g: Game, x: number, y: number): boolean {
    const w = g.world;
    let best: [number, number][] | null = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const path: [number, number][] = [];
      for (let k = 2; k <= 12; k++) {
        const tx = x + dx * k, ty = y + dy * k;
        if (!w.inBounds(tx, ty) || isWaterLevel(w.terrain(tx, ty)) || w.terrain(tx, ty) === T.ROCK || w.terrain(tx, ty) === T.SNOW) break;
        if (w.obj(tx, ty) === O.NONE && w.walkCost(tx, ty) > 0) { if (!best || path.length < best.length) best = path.slice(); break; }
        path.push([tx, ty]);
      }
    }
    if (!best) return false;
    for (const [tx, ty] of best) if (isTree(w.obj(tx, ty))) w.setObj(tx, ty, O.NONE);
    return true;
  }

  /** Wolny skrawek 3×3 bez drzew i wody. */
  private open(g: Game, x: number, y: number, woods = false): boolean {
    const w = g.world;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const tx = x + dx, ty = y + dy;
      if (!w.inBounds(tx, ty) || w.terrain(tx, ty) === T.ICE || w.terrain(tx, ty) === T.ROCK || w.terrain(tx, ty) === T.SNOW || isWaterLevel(w.terrain(tx, ty))) return false;
      if (!woods && (w.walkCost(tx, ty) === 0 || w.obj(tx, ty) !== O.NONE)) return false;
    }
    return true;
  }

  /** Skład legowiska zależy od epoki najdalej rozwiniętego władcy. */
  private roster(g: Game, kind: NestKind): [UnitType, number][] {
    const lv = g.maxEpoch();
    switch (kind) {
      case 'wilki': return lv >= 2 ? [['wolf', 3 + lv], ['bear', 1]] : [['wolf', 3 + lv]];
      case 'niedzwiedz': return [['bear', 2 + (lv >= 2 ? 1 : 0)], ['wolf', 1]];
      case 'golem': return [['golem', lv >= 2 ? 2 : 1]];
      case 'bloto': return [['golembl', lv >= 1 ? 2 : 1]];
      case 'lisciec': return lv >= 3 ? [['lisciec', 1], ['treant', 2]] : [['lisciec', 1]];
      case 'mroz': return [['snowwolf', 3 + lv]];
      case 'renifery': return [['renifer', 5]];
      case 'jama': return [['eenhedver', 1]];
    }
  }

  /** Dopełnia legowisko (na starcie całe, potem po jednym stworze). */
  private fill(g: Game, n: Nest, all: boolean) {
    const want = this.roster(g, n.kind);
    const have = new Map<UnitType, number>();
    for (const id of n.members) { const u = g.unit(id); if (u && u.hp > 0) have.set(u.type, (have.get(u.type) ?? 0) + 1); }
    for (const [type, k] of want) {
      const miss = k - (have.get(type) ?? 0);
      if (miss <= 0) continue;
      const us = g.spawnUnits(g.beastTeam, n.x, n.y, [[type, all ? miss : 1]]);
      for (const u of us) {
        u.hx = n.x; u.hy = n.y; u.dir = Math.floor(this.r() * 8);
        if (UNITS[type].animal) u.age = 999;
        n.members.push(u.id);
        if (type === 'eenhedver') { this.s.een.id = u.id; this.s.flights.push({ id: u.id, lx: n.x, ly: n.y, state: 'sleep', tx: 0, ty: 0, until: 0, target: -1, next: EEN_FROM + this.r() * 300 }); }
      }
      if (!all) return;
    }
  }

  // ---------- co krok ----------

  update(g: Game, dt: number) {
    for (const f of this.s.flights) this.flight(g, f, dt);
    if (g.steps % 30) return;
    this.s.nests.forEach(n => { n.members = n.members.filter(id => { const u = g.unit(id); return u && u.hp > 0 && u.team === g.beastTeam; }); });
    this.regen(g);
    if (g.steps % 60 === 0) this.respawn(g);
    if (g.steps % 60 === 30) this.forestWrath(g);
    this.nightWalk(g);
    this.marauder(g);
  }

  /** Stwory leczą się w swoim żywiole. */
  private regen(g: Game) {
    const w = g.world;
    for (const n of this.s.nests) for (const id of n.members) {
      const u = g.unit(id)!, d = UNITS[u.type];
      if (!d.regen || u.hp >= u.maxHp) continue;
      const x = Math.floor(u.x), y = Math.floor(u.y);
      let ok = Math.hypot(u.x - n.x, u.y - n.y) < 5;
      if (u.type === 'golembl') for (let dy = -2; dy <= 2 && !ok; dy++) for (let dx = -2; dx <= 2 && !ok; dx++) { const t = w.terrain(x + dx, y + dy); ok = t === T.SHALLOW || t === T.FORD || t === T.ICE; }
      if (u.type === 'lisciec') { let k = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (isTree(w.obj(x + dx, y + dy))) k++; ok = ok || k >= 4; }
      if (ok && u.hp > 0) u.hp = Math.min(u.maxHp, u.hp + d.regen);
    }
  }

  /** Odradzanie: puste i niezajęte legowisko po kilku minutach wypełnia się na nowo. */
  private respawn(g: Game) {
    const t = g.time;
    for (const n of this.s.nests) {
      if (n.kind === 'jama') continue;
      const cap = this.roster(g, n.kind).reduce((s, [, k]) => s + k, 0);
      if (n.members.length >= cap) { n.next = 0; continue; }
      // ziemia zajęta przez osadę: dzicz się cofa
      if (g.buildings.some(b => g.contender(b.team) && Math.hypot(b.x - n.x, b.y - n.y) < 14)) continue;
      if (g.unitsNear(n.x, n.y, 10).some(u => u.hp > 0 && g.contender(u.team) && !UNITS[u.type].animal)) continue;
      if (!n.next) { n.next = t + (n.members.length ? 240 + this.r() * 120 : 600 + this.r() * 300); continue; }
      if (t < n.next) continue;
      this.fill(g, n, false);
      n.next = 0;
      // wieść dociera tylko do sąsiadów legowiska
      if (n.members.length === 1 && n.kind !== 'renifery') for (const t of g.contenders()) {
        if (g.buildings.some(b => b.team === t && Math.hypot(b.x - n.x, b.y - n.y) < 45)) g.msg(t, `W pobliskiej dziczy odrodziło się legowisko: ${NEST_NAMES[n.kind]}`, 'info', [n.x, n.y]);
      }
    }
  }

  /** Liściec mści się na drwalach w swojej puszczy. */
  private forestWrath(g: Game) {
    for (const n of this.s.nests) {
      if (n.kind !== 'lisciec') continue;
      const ent = n.members.map(id => g.unit(id)!).find(u => u.type === 'lisciec');
      if (!ent || ent.order.k === 'attack') continue;
      const cutter = g.unitsNear(n.x, n.y, 10).find(u => u.hp > 0 && g.contender(u.team) && UNITS[u.type].gatherer && u.order.k === 'gather' && u.order.res === 'wood'
        && Math.hypot(u.x - n.x, u.y - n.y) < 10);
      if (!cutter) continue;
      g.command(ent.team, { t: 'attack', ids: [ent.id], unit: cutter.id });
      if (g.time - (this.s.warned[cutter.team] ?? -999) > 90) {
        this.s.warned[cutter.team] = g.time;
        g.msg(cutter.team, 'Liściec budzi się w gniewie: wycinasz jego puszczę!', 'alert', [n.x, n.y]);
      }
    }
  }

  /** Nocą część stworów wychodzi z legowisk na żer, o świcie wraca. */
  private nightWalk(g: Game) {
    const night = daylight(g.time) < 0.3;
    if (night === this.s.night) return;
    this.s.night = night;
    // pod osady podchodzą rzadko i dopiero w rozwiniętej grze; zwykle krążą po okolicy legowiska
    const calm = g.pace === 'brak' || g.time < g.peaceUntil + 600;
    for (const n of this.s.nests) {
      if (!ROAMERS.includes(n.kind)) continue;
      const us = n.members.map(id => g.unit(id)!).filter(u => u.order.k !== 'attack');
      if (!us.length) continue;
      if (!night) {
        for (const u of us) { u.hx = n.x; u.hy = n.y; }
        g.command(g.beastTeam, { t: 'move', ids: us.map(u => u.id), x: n.x, y: n.y });
        continue;
      }
      if (this.r() > 0.5) continue;
      // cel: skraj osady w zasięgu nocnej wędrówki (gdy wolno) albo losowe miejsce w okolicy
      let tx = n.x, ty = n.y;
      const town = calm ? null : g.buildings.filter(b => g.contender(b.team) && Math.hypot(b.x - n.x, b.y - n.y) < 40).sort((a, b) => Math.hypot(a.x - n.x, a.y - n.y) - Math.hypot(b.x - n.x, b.y - n.y))[0];
      if (town && this.r() < 0.15) {
        const d = Math.hypot(town.x - n.x, town.y - n.y), k = Math.max(0, (d - 9) / d);
        tx = Math.round(n.x + (town.x - n.x) * k); ty = Math.round(n.y + (town.y - n.y) * k);
      } else {
        const a = this.r() * Math.PI * 2, r = 12 + this.r() * 14;
        tx = Math.round(n.x + Math.cos(a) * r); ty = Math.round(n.y + Math.sin(a) * r);
      }
      const p = g.spotFor(tx, ty, 1);
      if (!p || !g.reachableFrom([n.x, n.y], p)) continue;
      for (const u of us) { u.hx = p[0]; u.hy = p[1]; }
      g.command(g.beastTeam, { t: 'amove', ids: us.map(u => u.id), x: p[0], y: p[1] });
    }
  }

  // ---------- Grambuar ----------

  private marauder(g: Game) {
    const G = this.s.gram, B = g.beastTeam;
    if (G.id < 0) {
      if (g.time < Math.max(G.next, g.peaceUntil + 600) || g.pace === 'brak') return;
      const S = g.world.size;
      const p = g.edgeSpot(this.r());
      if (!p) { G.next = g.time + 120; return; }
      const [u] = g.spawnUnits(B, p[0], p[1], [['grambuar', 1]]);
      if (!u) return;
      G.id = u.id; G.loot = 0; G.wx = p[0]; G.wy = p[1]; G.wait = 0;
      u.hx = p[0]; u.hy = p[1];
      g.story(-1, `Z ${S > 0 ? 'gór na skraju krainy' : ''} zszedł Grambuar, ogromny maruder. Łupi spichlerze i karawany, a zrabowane złoto nosi przy sobie.`, -1, 'alert', p);
      return;
    }
    const u = g.unit(G.id);
    if (!u || u.hp <= 0) return;
    if (u.order.k !== 'idle') return;
    if (g.time < G.wait) return;
    // następny cel: osada (najczęściej najbogatsza w pobliżu), wioska ludu albo losowe miejsce
    const r = this.r();
    let target: [number, number] | null = null;
    if (r < 0.55) {
      const towns = g.buildings.filter(b => (g.contender(b.team) || g.nations?.of(b.team)) && Math.hypot(b.x - u.x, b.y - u.y) < 70);
      const b = towns[Math.floor(this.r() * towns.length)];
      if (b) target = [b.x, b.y];
    }
    if (!target) target = g.spotNear(u.x, u.y, 15, 35);
    if (!target) return;
    G.wx = target[0]; G.wy = target[1]; G.wait = g.time + 20 + this.r() * 25;
    u.hx = target[0]; u.hy = target[1];
    g.command(u.team, { t: 'amove', ids: [u.id], x: target[0], y: target[1] });
    const owner = g.buildings.find(b => b.x === target![0] && b.y === target![1])?.team;
    if (owner !== undefined && g.contender(owner)) g.msg(owner, 'Grambuar idzie na twoją osadę!', 'alert', [Math.floor(u.x), Math.floor(u.y)]);
  }

  /** Grambuar uderzył w budynek: zabiera część zapasów. */
  plunder(g: Game, u: Unit, team: number) {
    if (u.id !== this.s.gram.id || !g.contender(team)) return;
    const P = g.players[team];
    const gold = Math.min(P.res.gold, 25), food = Math.min(P.res.food, 25);
    P.res.gold -= gold; P.res.food -= food;
    this.s.gram.loot += gold + Math.round(food / 2);
    if (gold + food > 0 && g.steps % 90 < 3) g.msg(team, `Grambuar łupi twoje zapasy (niesie już ${this.s.gram.loot} złota)`, 'warn', [Math.floor(u.x), Math.floor(u.y)]);
  }

  // ---------- loty smoków ----------

  /** Smok z wydarzenia (albo inny) wylatuje na osadę. */
  raid(g: Game, u: Unit, team: number) {
    let f = this.s.flights.find(x => x.id === u.id);
    if (!f) { f = { id: u.id, lx: Math.floor(u.x), ly: Math.floor(u.y), state: 'sleep', tx: 0, ty: 0, until: 0, target: -1, next: 0 }; this.s.flights.push(f); }
    if (f.state !== 'sleep') return;
    this.launch(g, u, f, team);
  }
  isResting(id: number): boolean { const f = this.s.flights.find(x => x.id === id); return !f || f.state === 'sleep'; }

  private launch(g: Game, u: Unit, f: Flight, team: number) {
    const home = g.homeOf(team);
    if (!home) return;
    f.state = 'fly'; f.target = team; f.tx = home[0] + 0.5; f.ty = home[1] + 0.5;
    u.air = 1; u.path = []; u.pathIndex = 0; u.moving = true;
    g.command(u.team, { t: 'stop', ids: [u.id] });
    const name = u.type === 'eenhedver' ? 'Eenhedver, Czarny Smok,' : 'Smok';
    g.story(team, `${name} wzbił się w powietrze i leci na twoją osadę! W powietrzu sięgną go tylko strzelcy i czary.`, -1, 'alert', [Math.floor(u.x), Math.floor(u.y)]);
    for (const t of g.contenders()) if (t !== team) g.msg(t, `${name} leci na osadę: ${g.names[team]}`, 'info', [Math.floor(u.x), Math.floor(u.y)]);
  }

  private flight(g: Game, f: Flight, dt: number) {
    const u = g.unit(f.id);
    if (!u || u.hp <= 0) return;
    const def = UNITS[u.type];
    if (f.state === 'sleep') {
      u.air = 0;
      // Eenhedver sam wybiera porę lotu; smok z wydarzenia leci na rozkaz reżysera
      // w kampanii „Łowy na Eenhedvera” smok zaczyna loty wcześniej (to on jest celem)
      const hunt = g.missions?.mission?.goals.some(gl => gl.kind === 'kill' && gl.what === 'eenhedver');
      if (u.type !== 'eenhedver' || g.time < (hunt ? Math.max(f.next, 720) : Math.max(f.next, EEN_FROM, g.peaceUntil + 600)) || g.pace === 'brak' || u.order.k === 'attack') return;
      if (u.hp < u.maxHp * 0.8) { f.next = g.time + 30; return; }
      const ts = g.contenders().filter(t => !g.defeated[t] && g.homeOf(t));
      if (!ts.length) { f.next = g.time + 120; return; }
      this.launch(g, u, f, ts[Math.floor(this.r() * ts.length)]);
      return;
    }
    u.air = 1;
    const speed = def.speed * (u.bSlow > 0 ? 0.6 : 1);
    const go = (x: number, y: number) => {
      const dx = x - u.x, dy = y - u.y, d = Math.hypot(dx, dy);
      if (d < 0.05) return 0;
      const step = Math.min(d, speed * dt);
      u.x += (dx / d) * step; u.y += (dy / d) * step; u.moving = true;
      u.dir = screenDirOf(dx, dy);
      u.z += (g.world.surface(u.x, u.y) - u.z) * Math.min(1, dt * 4);
      return d - step;
    };
    if (f.state === 'fly') {
      if (go(f.tx, f.ty) < 2.5) { f.state = 'burn'; f.until = g.time + 35; }
      return;
    }
    if (f.state === 'burn') {
      // krąży nad osadą i zieje ogniem; ranny albo po czasie wraca do legowiska
      const a = g.time * 0.5 + f.id;
      go(f.tx + Math.cos(a) * 4, f.ty + Math.sin(a) * 4);
      if (u.cd <= 0) {
        const tgt = g.flameTarget(u, 7);
        if (tgt) { g.breathe(u, tgt[0], tgt[1]); u.cd = def.cooldown; u.working = true; }
      }
      if (g.time > f.until || u.hp < u.maxHp * 0.35) {
        f.state = 'home';
        if (u.hp < u.maxHp * 0.35) g.story(-1, `${def.name} ranny ucieka do swojego legowiska!`, -1, 'story', [Math.floor(u.x), Math.floor(u.y)]);
      }
      return;
    }
    if (go(f.lx + 0.5, f.ly + 0.5) < 0.3) {
      f.state = 'sleep'; u.air = 0; u.moving = false; u.hx = f.lx; u.hy = f.ly;
      f.next = g.time + 420 + this.r() * 240;
    }
  }

  /** Ktoś zranił Eenhedvera. */
  hit(u: Unit, attacker: number) { if (u.id === this.s.een.id) this.s.een.hit = attacker; }

  unitDied(g: Game, u: Unit, killer: number) {
    if (u.id === this.s.gram.id) {
      const G = this.s.gram, gold = G.loot + 300;
      G.id = -1; G.next = g.time + 900 + this.r() * 300;
      g.loot.push({ id: g.newId(), kind: ITEM_LIST[Math.floor(this.r() * ITEM_LIST.length)], x: Math.floor(u.x), y: Math.floor(u.y) });
      if (killer >= 0 && g.contender(killer)) {
        g.players[killer].res.gold += gold;
        g.deed(killer, 'wojna', 6);
        g.story(-1, `${g.names[killer]} powalił Grambuara! Zrabowane złoto wraca do zwycięzcy (+${gold} złota), a przy cielsku leży przedmiot.`, -1, 'alert', [Math.floor(u.x), Math.floor(u.y)]);
      } else g.story(-1, 'Grambuar padł. Przy jego cielsku leży przedmiot.', -1, 'story', [Math.floor(u.x), Math.floor(u.y)]);
    }
    if (u.id === this.s.een.id) {
      const by = this.s.een.hit >= 0 ? this.s.een.hit : killer;
      this.s.een.id = -2;
      const f = this.s.flights.find(x => x.id === u.id);
      const [lx, ly] = f ? [f.lx, f.ly] : [Math.floor(u.x), Math.floor(u.y)];
      g.relics.push({ id: g.newId(), kind: 'serce', x: lx, y: ly });
      for (let i = 0; i < 2; i++) g.loot.push({ id: g.newId(), kind: ITEM_LIST[Math.floor(this.r() * ITEM_LIST.length)], x: Math.floor(u.x) + i, y: Math.floor(u.y) });
      if (by >= 0 && g.contender(by)) {
        g.players[by].res.gold += 1500;
        g.deed(by, 'wojna', 15);
        if (g.nations) for (const N of g.nations.list) if (!N.gone) g.nations.change(g, N, by, 20, 'pokonałeś Eenhedvera', true);
        g.story(-1, `${g.names[by]} zgładził Eenhedvera, Czarnego Smoka! Skarb z jamy (+1500 złota) i sława na całą krainę. W jamie na północy czeka Serce Eenhedvera.`, -1, 'alert', [lx, ly]);
        g.giveTrophy(by, 'luska', 'zgładzony Eenhedver');
      } else g.story(-1, 'Eenhedver padł. W jego jamie na północy czeka Serce Eenhedvera.', -1, 'story', [lx, ly]);
    }
    this.s.flights = this.s.flights.filter(f => f.id !== u.id);
  }

  /** Legowiska i bossowie dla minimapy i podpowiedzi. */
  view(g: Game) {
    return {
      nests: this.s.nests.filter(n => n.members.length).map(n => ({ kind: n.kind, x: n.x, y: n.y })),
      bosses: [this.s.gram.id, this.s.een.id].map(id => g.unit(id)).filter((u): u is Unit => !!u && u.hp > 0).map(u => ({ type: u.type, hp: u.hp / u.maxHp })),
    };
  }
}

/** Kierunek 0..7 na ekranie (jak w game.ts). */
function screenDirOf(dx: number, dy: number): number {
  const sx = dx - dy, sy = (dx + dy) / 2;
  return ((Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) % 8) + 8) % 8;
}
