// Sesja gry widziana przez interfejs: lokalna (symulacja w przeglądarce) albo sieciowa (stan z serwera).
// Renderer i panele korzystają tylko z tego interfejsu, więc nie wiedzą, skąd pochodzi stan.
import { DevView, devView, epochOf, newDev } from '../sim/dev';
import { EconView, econView, newSteward } from '../sim/steward';
import { Barrow, Building, Command, Corpse, Effect, Game, GameMessage, Loot, Mode, Player, Projectile, Relic, Unit, canPlaceAt, peaceTime, playerColor } from '../sim/game';
import { Weather, weatherAt } from '../sim/weather';
import { NationInfo, QuestInfo, REP_HOSTILE, nationsView } from '../sim/nations';
import { CHRONICLE_MAX, ChronEntry } from '../sim/chronicle';
import { Season, seasonAt } from '../sim/seasons';
import type { ReplayData } from '../sim/game';
import { DirectorView, directorView } from '../sim/director';
import { BUILDINGS, BuildingKind, FactionId, RES_LIST, Rare, TrophyId, UNITS, newMods } from '../sim/rules';
import { Vision } from '../sim/vision';
import { World } from '../sim/world';
import { HeroInfo, MatchOptions, SNAP_UNIT_FIELDS, Snapshot, StartMsg, decodeBuilding, decodeCorpses, decodeEffects, decodeHero, decodeLoot, decodeProjectiles, decodeRelicKinds, decodeTechs, decodeTrophies, decodeUnit } from '../net/protocol';
import { ARTIFACT_KEYS, BASE_PRICE, TRADE_RES } from '../sim/rules';
import { BEAST_COLOR, HORDE_COLOR } from './sprites';

export interface Session {
  readonly online: boolean;
  readonly me: number;
  readonly mode: Mode;
  readonly world: World;
  readonly names: string[];
  readonly factions: FactionId[];
  readonly units: Unit[];
  readonly buildings: Building[];
  readonly projectiles: Projectile[];
  readonly corpses: Corpse[];
  readonly barrows: Barrow[];
  readonly time: number;
  readonly player: Player;
  /** 0.62: rzadkie surowce gracza (księgi; sól od 0.63) — to samo co player.rare. */
  readonly rare: Record<Rare, number>;
  /** 0.63: trofea gracza (odblokowują badania zwieńczające) — to samo co player.trophies. Sól w `rare.sol` bywa ułamkowa: pokazuj Math.floor. */
  readonly trophies: TrophyId[];
  /** Komunikaty dla tego gracza (najnowsze na końcu). */
  readonly messages: GameMessage[];
  /** Krótka wiadomość dla gracza na ekranie (podpowiedź, ostrzeżenie). */
  note(text: string, kind?: GameMessage['kind']): void;
  readonly spawn: [number, number];
  readonly nextWaveIn: number | null;
  /** Fala: [numer, ile wszystkich] (0 = bez końca). */
  readonly waveInfo: [number, number] | null;
  readonly outcome: 'win' | 'lose' | null;
  readonly winnerName: string | null;
  readonly hasEnemy: boolean;
  readonly vision: Vision | null;
  /** 0.68: poznane ziemie gracza, także po końcu gry (vision jest wtedy null): wycinek ryciny w latopisie. Bez mgły: undefined. */
  explored?(x: number, y: number): boolean;
  readonly regicide: boolean;
  readonly defeated: boolean[];
  /** Artefakty leżące na mapie (w odkrytym terenie). */
  readonly relics: Relic[];
  /** Przedmioty na ziemi, efekty czarów (ostatnie 2 s), ceny na targu i mój bohater. */
  readonly loot: Loot[];
  readonly effects: Effect[];
  readonly market: number[];
  readonly hero: HeroInfo | null;
  readonly weather: Weather;
  /** Pora roku (null: pory roku wyłączone). */
  readonly season: Season | null;
  unit(id: number): Unit | undefined;
  /** Czy drużyny są sobie przyjazne (ta sama drużyna albo obustronny sojusz). */
  friendly(a: number, b: number): boolean;
  /** Czy drużyna a chce sojuszu z b (dyplomacja). */
  wantsAlly(a: number, b: number): boolean;
  building(id: number): Building | undefined;
  resourceLeft(x: number, y: number): number | null;
  canPlace(kind: BuildingKind, x: number, y: number): boolean;
  allyOf(team: number): number;
  isAi(team: number): boolean;
  color(team: number): number;
  /** Wróg (do rozkazów): ludy niezależne są neutralne, póki reputacja nie spadnie do wrogości. */
  enemy(a: number, b: number): boolean;
  /** Ludy niezależne i moje zadania z ich historii. */
  readonly nations: NationInfo[];
  readonly quests: QuestInfo[];
  /** Reżyser: karty decyzji z wydarzeń, wydarzenia na mapie (kometa, zaćmienie, jarmark), moje skutki czasowe. */
  readonly director: DirectorView;
  /** Rozwój: epoka, ścieżki, zjednoczenie. */
  readonly dev: DevView;
  /** Gospodarka: chłopi według zajęć i zarządca. */
  readonly econ: EconView;
  /** Koniec czasu pokoju na start (s). */
  readonly peaceUntil: number;
  /** Kronika królestwa: wpisy widoczne dla mnie (po końcu gry wszystkie). */
  readonly chronicle: ChronEntry[];
  send(c: Command): void;
  update(dt: number): void;
}

const STEP = 1 / 30;

export class LocalSession implements Session {
  readonly online = false;
  me = 0;
  private acc = 0;
  constructor(readonly game: Game) {}
  get mode() { return this.game.mode; }
  get world() { return this.game.world; }
  get names() { return this.game.names; }
  get factions() { return this.game.players.map(p => p.faction); }
  get eras() { return this.game.players.map(p => epochOf(p)); }
  resLeft(x: number, y: number) { return this.game.resourceLeft(x, y); }
  get units() { return this.game.units; }
  get buildings() { return this.game.buildings; }
  get projectiles() { return this.game.projectiles; }
  get corpses() { return this.game.corpses; }
  get barrows() { return this.game.barrows; }
  get time() { return this.game.time; }
  get player() { return this.game.players[this.me]; }
  /** 0.63: czy drużyna ma badanie (wygląd budynków, np. Biblioteka po Uniwersytecie). */
  hasTech(team: number, tech: string) { return !!this.game.players[team]?.techs.includes(tech as never); }
  get rare() { return this.game.players[this.me].rare; }
  get trophies() { return this.game.players[this.me].trophies ?? []; }
  get messages() { return this.game.messages.filter(m => m.team === this.me || m.team === -1); }
  note(text: string, kind: GameMessage['kind'] = 'warn') { this.game.messages.push({ text, kind, t: this.game.time, team: this.me }); }
  get spawn() { return this.game.spawns[this.me]; }
  get nextWaveIn() { return this.game.nextWaveIn; }
  get waveInfo() { return this.game.waveInfo; }
  get outcome() { return this.game.outcomeFor(this.me); }
  get winnerName() { return this.game.winnerName; }
  get hasEnemy() { return !!this.game.enemySpawn; }
  get vision() { return this.game.over ? null : this.game.visionFor(this.me); }
  get explored() { const v = this.game.visionFor(this.me); return v ? (x: number, y: number) => v.isExplored(x, y) : undefined; }
  get regicide() { return this.game.regicide; }
  get defeated() { return this.game.defeated; }
  get relics() { return this.game.relics; }
  get loot() { return this.game.loot; }
  get effects() { return this.game.effects; }
  get market() { return TRADE_RES.map(r => Math.round(this.game.market[r])); }
  get weather() { return weatherAt(this.game.time, this.game.world.gen.seedNum, this.game.seasons); }
  get season() { return this.game.seasons ? seasonAt(this.game.time) : null; }
  get hero(): HeroInfo | null {
    const h = this.game.heroOf(this.me);
    return h ? { id: h.id, mana: h.mana, maxMana: this.game.maxManaOf(h), xp: h.xp, items: h.items, scd: h.scd, learn: h.learn, kl: h.kl ?? 0, bk: h.bk ?? 0, bt: h.bt ?? 0 } : null;
  }
  friendly(a: number, b: number) { return this.game.friends(a, b); }
  wantsAlly(a: number, b: number) { return !!this.game.allied[a]?.[b]; }
  unit(id: number) { return this.game.unit(id); }
  building(id: number) { return this.game.building(id); }
  resourceLeft(x: number, y: number) { return this.game.resourceLeft(x, y); }
  canPlace(kind: BuildingKind, x: number, y: number) { return this.game.canPlace(kind, x, y, this.me); }
  allyOf(team: number) { return this.game.allyOf(team); }
  isAi(team: number) { return !!this.game.players[team]?.ai; }
  color(team: number) { return this.game.colorOf(team); }
  enemy(a: number, b: number) { return this.game.isEnemy(a, b); }
  private nv: { nations: NationInfo[]; quests: QuestInfo[] } = { nations: [], quests: [] };
  private nvT = -1;
  private view() { if (this.game.time - this.nvT >= 0.25 || this.nvT > this.game.time) { this.nvT = this.game.time; this.nv = nationsView(this.game, this.me); } return this.nv; }
  get nations() { return this.view().nations; }
  get peaceUntil() { return this.game.peaceUntil; }
  private dv: DirectorView = { decisions: [], world: [], fx: [] };
  private dvT = -1;
  get director() { if (this.game.time - this.dvT >= 0.25 || this.dvT > this.game.time) { this.dvT = this.game.time; this.dv = directorView(this.game, this.me); } return this.dv; }
  get quests() { return this.view().quests; }
  get chronicle() { return this.game.chronicle.view(this.me, this.game.over); }
  private devv: DevView | null = null;
  private devT = -1;
  get econ() { if (!this.ecv || this.game.time - this.ecT >= 0.5 || this.ecT > this.game.time) { this.ecT = this.game.time; this.ecv = econView(this.game, this.me); } return this.ecv; }
  private ecv: EconView | null = null;
  private ecT = 0;
  get dev() { if (!this.devv || this.game.time - this.devT >= 0.25 || this.devT > this.game.time) { this.devT = this.game.time; this.devv = devView(this.game, this.me); } return this.devv; }
  send(c: Command) { this.game.external(this.me, c); }
  update(dt: number) {
    this.acc += dt;
    let n = 0;
    while (this.acc >= STEP && n < 6) { this.game.step(STEP); this.acc -= STEP; n++; }
    if (n === 6) this.acc = 0;
  }
}

/**
 * Odtwarzanie powtórki: ta sama symulacja liczona od początku z zapisanymi rozkazami graczy.
 * Widz wybiera, czyimi oczami patrzy (albo całą mapę), tempo i pauzę; własnych rozkazów nie wydaje.
 */
export class ReplaySession extends LocalSession {
  speed = 1;
  paused = false;
  /** Cała mapa bez mgły (domyślnie) albo widok wybranej drużyny. */
  fullView = true;
  private k = 0;
  private racc = 0;
  constructor(game: Game, readonly replay: ReplayData) { super(game); }
  get vision() { return this.fullView || this.game.over ? null : this.game.visionFor(this.me); }
  get chronicle() { return this.game.chronicle.view(this.me, this.fullView || this.game.over); }
  get done() { return this.game.steps >= this.replay.end; }
  send(_c: Command) { /* powtórka: bez rozkazów */ }
  update(dt: number) {
    if (this.paused || this.done) return;
    this.racc += dt * this.speed;
    let n = 0;
    const max = Math.max(6, Math.ceil(this.speed * 3));
    while (this.racc >= STEP && n < max && !this.done) {
      const C = this.replay.cmds;
      while (this.k < C.length && C[this.k][0] <= this.game.steps) { this.game.command(C[this.k][1], C[this.k][2]); this.k++; }
      this.game.step(STEP); this.racc -= STEP; n++;
    }
    if (n === max) this.racc = 0;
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
  readonly factions: FactionId[];
  readonly spawn: [number, number];
  readonly opts: MatchOptions;
  units: Unit[] = [];
  buildings: Building[] = [];
  projectiles: Projectile[] = [];
  corpses: Corpse[] = [];
  barrows: Barrow[] = [];
  time = 0;
  /** 0.63: badania znamy tylko własne (lista z serwera); cudze budynki: wygląd podstawowy. */
  hasTech(team: number, tech: string) { return team === this.me && this.player.techs.includes(tech as never); }
  player: Player;
  get rare() { return this.player.rare; }
  get trophies() { return this.player.trophies ?? []; }
  messages: GameMessage[] = [];
  note(text: string, kind: GameMessage['kind'] = 'warn') { this.messages.push({ text, kind, t: this.time, team: this.me }); }
  nextWaveIn: number | null = null;
  waveInfo: [number, number] | null = null;
  readonly hasEnemy = true;
  defeated: boolean[] = [];
  relics: Relic[] = [];
  loot: Loot[] = [];
  effects: Effect[] = [];
  market: number[] = TRADE_RES.map(r => BASE_PRICE[r]);
  hero: HeroInfo | null = null;
  nations: NationInfo[] = [];
  quests: QuestInfo[] = [];
  chronicle: ChronEntry[] = [];
  director: DirectorView = { decisions: [], world: [], fx: [] };
  econ: EconView = { jobs: { food: 0, wood: 0, gold: 0, stone: 0, iron: 0, build: 0, idle: 0, other: 0 }, st: newSteward(), got: { food: 0, wood: 0, gold: 0, stone: 0, iron: 0 }, t: 0, ret: false, no: [] };
  dev: DevView = { era: 0, lv: [0, 0, 0, 0, 0], pts: 0, prog: [0, 0, 0, 0, 0], needs: [], uni: null, me: null, dyn: null, pl: null, mi: null, lg: null };
  private colors?: number[];
  private winners: number[] | null = null;
  private al: number[] = [];
  eras: number[] = [];
  private readonly allies: number[];
  private readonly ai: boolean[];
  private um = new Map<number, NetUnit>();
  private bm = new Map<number, Building>();
  private fog: Vision | null;
  private fogT = 0;
  private unitsDirty = true;

  /** Widz: ogląda grę, rozkazów nie wydaje. Ile stron gra (drużyny z miejscem startu). */
  readonly watch: boolean;
  readonly sides: number;
  constructor(start: StartMsg, private readonly sendFn: (c: Command) => void) {
    this.me = start.team;
    this.watch = !!start.watch;
    this.sides = start.spawns.length;
    this.mode = start.mode;
    this.names = start.names;
    this.factions = start.factions;
    this.allies = start.allies;
    this.ai = start.ai;
    this.colors = start.colors;
    this.opts = start.opts;
    this.world = new World(start.params);
    this.spawn = start.spawns[start.team];
    this.player = { res: { food: 0, wood: 0, stone: 0, gold: 0, iron: 0 }, pop: 0, popCap: 0, faction: start.factions[start.team], ally: start.allies[start.team], ai: false, techs: [], relics: [], mods: newMods(), bot: null, dev: newDev(), rare: { ksiegi: 0, sol: 0 }, trophies: [] };
    this.al = start.allies.map(a => start.allies.reduce((m, b, j) => (a === b ? m | (1 << j) : m), 0));
    for (const [x, y, o] of start.objs) this.world.setObj(x, y, o);
    // mgłę liczymy u siebie z własnych i sojuszniczych jednostek; wrogów i tak przysyła tylko to, co serwer uznał za widoczne
    this.fog = start.opts.fog ? new Vision(this.world.size) : null;
  }

  get regicide() { return this.opts.regicide && (this.mode === 'podboj' || this.mode === 'bitwa'); }
  get seasonsOn() { return this.opts.seasons !== false && this.mode !== 'bitwa'; }
  get weather() { return weatherAt(this.time, this.world.gen.seedNum, this.seasonsOn); }
  get season() { return this.seasonsOn ? seasonAt(this.time) : null; }
  get peaceUntil() { return peaceTime(this.mode, this.opts.pace ?? 'spokojne'); }
  get vision() { return this.outcome ? null : this.fog; }
  get explored() { const v = this.fog; return v ? (x: number, y: number) => v.isExplored(x, y) : undefined; }
  get outcome(): 'win' | 'lose' | null {
    if (this.winners) return this.winners.includes(this.me) ? 'win' : 'lose';
    if (this.defeated[this.me]) return 'lose';
    return null;
  }
  get winnerName() {
    const w = this.winners;
    if (!w || !w.length) return null;
    if (this.mode === 'najazd') return this.ai[w[0]] ? 'Horda' : 'Obrońcy';
    return w.map(t => this.names[t]).join(' i ');
  }

  apply(s: Snapshot) {
    const info = s.info;
    this.time = info.time;
    // lód zimą: ten sam czas gry co na serwerze, więc i ta sama pora roku
    this.world.frozen = this.seasonsOn && seasonAt(this.time).frozen;
    const a = s.units;
    for (let i = 0; i < a.length; i += SNAP_UNIT_FIELDS) {
      const id = a[i];
      let u = this.um.get(id);
      const fresh = !u;
      u = decodeUnit(a, i, u) as NetUnit;
      u.tx = a[i + 3]; u.ty = a[i + 4]; u.tz = a[i + 5];
      if (fresh || Math.hypot(u.tx - u.x, u.ty - u.y) > 3) { u.x = u.tx; u.y = u.ty; u.z = u.tz; }
      this.um.set(id, u);
    }
    for (const id of s.gone) this.um.delete(id);
    this.units = [...this.um.values()];
    const bseen = new Set<number>();
    for (const b of info.b) {
      const id = b[0] as number;
      bseen.add(id);
      const bb = decodeBuilding(b, this.bm.get(id));
      this.bm.set(id, bb);
      if (this.fog && !this.friendly(bb.team, this.me)) this.fog.seenBuildings.add(id);
    }
    for (const id of [...this.bm.keys()]) if (!bseen.has(id)) this.bm.delete(id);
    this.buildings = [...this.bm.values()];
    this.projectiles = decodeProjectiles(info.p);
    this.corpses.push(...decodeCorpses(info.d, info.time));
    for (let i = 0; i < info.o.length; i += 3) this.world.setObj(info.o[i], info.o[i + 1], info.o[i + 2]);
    RES_LIST.forEach((r, i) => { this.player.res[r] = info.res[i]; });
    [this.player.pop, this.player.popCap] = info.pop;
    if (info.rk) this.player.rare = { ksiegi: info.rk[0], sol: info.rk[1] ?? 0 };
    this.player.libs = info.lb ?? 0;
    this.player.trophies = decodeTrophies(info.tr ?? 0);
    for (const [text, kind, x, y, n] of info.m) this.messages.push({ text, kind, t: info.time, team: this.me, x: x >= 0 ? x : undefined, y: y >= 0 ? y : undefined, n: n >= 0 ? n : undefined });
    if (info.na) { this.nations = info.na.nations; this.quests = info.na.quests; }
    if (info.kh) this.barrows = info.kh;
    if (info.kr) {
      this.chronicle = info.kr[0] ? info.kr[1] : this.chronicle.concat(info.kr[1]);
      if (this.chronicle.length > CHRONICLE_MAX) this.chronicle = this.chronicle.slice(-CHRONICLE_MAX);
    }
    if (info.dr) this.director = info.dr;
    if (info.dv) this.dev = info.dv;
    if (info.ec) this.econ = info.ec;
    if (this.messages.length > 80) this.messages.splice(0, this.messages.length - 50);
    this.defeated = info.def.map(x => x === 1);
    this.winners = info.win;
    this.al = info.al;
    if (info.er) this.eras = info.er;
    this.player.techs = decodeTechs(info.tech);
    this.player.relics = decodeRelicKinds(info.rel);
    this.relics = info.rl.map(([id, k, x, y]) => ({ id, kind: ARTIFACT_KEYS[k], x, y }));
    this.loot = decodeLoot(info.lt ?? []);
    // efekty czarów: czas serwera przeliczony na czas klienta (oba płyną tak samo)
    for (const e of decodeEffects(info.fx ?? [])) this.effects.push(e);
    this.effects = this.effects.filter(e => info.time - e.t <= 2);
    if (info.mk) this.market = info.mk;
    this.hero = decodeHero(info.hr ?? null);
    this.nextWaveIn = info.wave >= 0 ? info.wave : null;
    this.waveInfo = info.wv;
    this.unitsDirty = true;
  }

  unit(id: number) { return this.um.get(id); }
  building(id: number) { return this.bm.get(id); }
  resourceLeft() { return null; }
  canPlace(kind: BuildingKind, x: number, y: number) { return canPlaceAt(this.world, this.buildings, this.units, kind, x, y, this.me, this.dev?.pl?.sites); }
  allyOf(team: number) { return this.allies[team] ?? -1; }
  friendly(a: number, b: number) { return a === b || (!!((this.al[a] >> b) & 1) && !!((this.al[b] >> a) & 1)); }
  wantsAlly(a: number, b: number) { return !!((this.al[a] >> b) & 1); }
  isAi(team: number) { return !!this.ai[team]; }
  color(team: number) { return this.colors?.[team] ?? teamColor(this.mode, team, this.isAi(team), this.names[team] === 'Bestie'); }
  enemy(a: number, b: number) {
    if (this.friendly(a, b)) return false;
    const n = this.nations.find(x => x.team === a || x.team === b);
    if (!n) return true;
    const other = n.team === a ? b : a;
    if (this.nations.some(x => x.team === other)) return false;
    if (this.names[other] === 'Bestie') return true;
    return other === this.me ? n.rep <= REP_HOSTILE && n.lord !== this.me : false;
  }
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
    this.fogT -= dt;
    if (this.fog && this.fogT <= 0 && this.unitsDirty) {
      this.fogT = 0.2; this.unitsDirty = false;
      const src: { x: number; y: number; r: number }[] = [];
      // o kafelek szerzej niż na serwerze: wróg na skraju widoku nie miga
      for (const u of this.um.values()) if (this.friendly(u.team, this.me)) src.push({ x: u.tx, y: u.ty, r: UNITS[u.type].sight + 1 });
      for (const b of this.bm.values()) if (this.friendly(b.team, this.me)) src.push({ x: b.x + b.size / 2, y: b.y + b.size / 2, r: (b.done ? 4 + b.size : 2) + 1 });
      for (const t of this.dev?.pl?.scenes ?? []) if (this.friendly(t.team, this.me)) { src.push({ x: t.x - 4, y: t.y, r: 7 }); src.push({ x: t.x + 4, y: t.y, r: 7 }); }
      this.fog.update(src);
    }
  }
}

/** Barwa drużyny: gracze po kolei, Horda fioletowa, bestie brązowe. */
export function teamColor(mode: Mode, team: number, ai: boolean, beast: boolean): number {
  if (beast) return BEAST_COLOR;
  return mode === 'najazd' && ai ? HORDE_COLOR : playerColor(team);
}

/** Czy budynek jest murem albo bramą (rysowane i stawiane inaczej). */
export const isWall = (k: BuildingKind) => !!(BUILDINGS[k].wall || BUILDINGS[k].gate);
