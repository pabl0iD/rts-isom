// Ludy niezależne: słowiańskie plemię z grodem, pustynne plemię z oazą, klasztor i kupcy z karawanami.
// Nie walczą o zwycięstwo, ale pamiętają, jak je traktujesz (reputacja), dają zadania (łańcuchy z wyborami),
// handlują, wspierają przyjaciół i najeżdżają wrogów. Wszystko deterministyczne i trafia do zapisu gry.
import type { Building, Game, Unit } from './game';
import { FAITHS } from './dynasty';
import { BuildingKind, Cost, RES_GENITIVE, Res, UNITS, UnitType } from './rules';
import { Rng } from './rng';
import { STORIES, StoryCtx, fillText } from './stories';

export type NationKind = 'slowianie' | 'arabowie' | 'klasztor' | 'kupcy';
export const NATION_LIST: NationKind[] = ['slowianie', 'arabowie', 'klasztor', 'kupcy'];

export interface NationDef {
  /** Nazwy ludu i przywódcy (losowane z ziarna mapy). */
  names: string[];
  leaders: string[];
  people: string;
  info: string;
  color: number;
}
export const NATIONS: Record<NationKind, NationDef> = {
  slowianie: {
    names: ['Wiślanie', 'Lędzianie', 'Ślężanie', 'Dulębowie', 'Bużanie', 'Opolanie'],
    leaders: ['kniaź Mściwój', 'kniaź Siemomysł', 'kniaź Bolemir', 'kniaź Dobromir', 'kniaź Ziemowit', 'kniaź Lestek'],
    people: 'plemię słowiańskie', info: 'Gród z dworem kniazia i gontyną Peruna. Dumni wojownicy, pamiętliwi i hojni dla druhów.', color: 6,
  },
  arabowie: {
    names: ['Banu Kamar', 'Banu Nadżm', 'Banu Rih', 'Banu Sahra'],
    leaders: ['szejk Rašid', 'szejk Zajd', 'szejk Tarik', 'szejk Hamid'],
    people: 'plemię z pustyni', info: 'Oaza z namiotami i studnią. Jeźdźcy pustyni, kupcy kadzidła; gościnność jest u nich świętym prawem.', color: 7,
  },
  klasztor: {
    names: ['Opactwo na Łysej Górze', 'Opactwo Świętego Krzyża', 'Klasztor nad Jeziorem'],
    leaders: ['opat Bonifacy', 'opat Gerward', 'przeorysza Dobrosława'],
    people: 'mnisi', info: 'Leczą rannych, spisują dzieje krainy i strzegą starych ksiąg. Nigdy nie chwytają za broń.', color: 8,
  },
  kupcy: {
    names: ['Gildia Szlaku Bursztynowego'],
    leaders: ['Ibrahim ibn Jakub', 'kupiec Wolimir', 'kupiec Hasan z Kordoby'],
    people: 'kupcy', info: 'Karawany z bursztynem, solą i srebrem krążą między osadami. Płacą za spokojną drogę.', color: 9,
  },
};

/** Progi reputacji: wrogość (najazdy), przyjaźń, sojusz (wspólny widok i dary). */
export const REP_HOSTILE = -30;
export const REP_FRIEND = 30;
export const REP_ALLY = 60;
export function repStatus(rep: number, lord: boolean): string {
  if (lord) return 'hołdownik';
  return rep <= REP_HOSTILE ? 'wrogi' : rep < 0 ? 'nieufny' : rep < REP_FRIEND ? 'neutralny' : rep < REP_ALLY ? 'przyjazny' : 'sojusznik';
}

export interface QuestState {
  team: number;
  step: string;
  phase: 'goal' | 'choice';
  /** Miejsce celu (poseł, zioła, koniec eskorty). */
  spot: [number, number] | null;
  /** Jednostki i budynki zadania (potwór, karawana, siedziba). */
  units: number[];
  blds: number[];
  /** Straż do pokonania, zanim eskortowany wóz ruszy. */
  guards: number[];
  until: number;
  since: number;
}

export interface Caravan { unit: number; escorts: number[]; route: [number, number][]; leg: number; visit: number; since: number; quest: boolean; }

export interface Nation {
  kind: NationKind;
  team: number;
  name: string;
  leader: string;
  x: number;
  y: number;
  rep: number[];
  /** Pamięć ludu: co dobrego i złego zrobił każdy gracz. */
  memory: { t: number; team: number; text: string; d: number }[];
  /** Drużyna, której plemię złożyło hołd (−1: niezależne). */
  lord: number;
  chief: number;
  spawnAt: number;
  raidAt: number[];
  /** Drużyny, które same wypowiedziały temu ludowi wojnę: czas pokoju ich nie chroni. */
  war?: number[];
  giftAt: number;
  /** Stałe dostawy (przymierze handlowe, faktoria): [drużyna] → złoto/żywność na minutę. */
  trade: number[];
  /** Cło kupców: −1 nieustalone, 0 niskie, 1 wysokie, 2 zakaz. */
  tariff: number[];
  quests: QuestState[];
  /** Łańcuchy zakończone dla drużyn. */
  done: number[];
  caravans: Caravan[];
  caravanAt: number;
  blessed: number[];
  gone: boolean;
  /** Port ludu (przystań), w którym kogi graczy handlują. */
  port?: number;
  /** Drużyny, z których władcą lud jest spowinowacony (małżeństwo): reputacja nie spada poniżej sojuszu. */
  wed?: number[];
}

const WARRIORS: Record<NationKind, { type: UnitType; cap: number; every: number } | null> = {
  slowianie: { type: 'woj', cap: 7, every: 45 },
  arabowie: { type: 'beduin', cap: 6, every: 50 },
  klasztor: { type: 'mnich', cap: 4, every: 90 },
  kupcy: null,
};

export class Nations {
  list: Nation[] = [];
  /** Drużyna → lud (dla szybkiego sprawdzania relacji). */
  byTeam = new Map<number, Nation>();
  /** Kto ostatnio ranił jednostkę lub budynek ludu (id → drużyna). */
  blame = new Map<number, number>();
  private rng: Rng;

  constructor(seed: number) { this.rng = new Rng((seed ^ 0x7a3d91c5) >>> 0); }

  /** Rozmieszcza ludy na mapie (osady z dala od baz graczy i od siebie). */
  setup(g: Game, firstTeam: number) {
    const seed = g.world.gen.seedNum >>> 0;
    const kinds = NATION_LIST;
    kinds.forEach((kind, i) => {
      const def = NATIONS[kind], team = firstTeam + i;
      const N: Nation = {
        kind, team, name: def.names[(seed + i * 7) % def.names.length], leader: def.leaders[(seed >>> 3) % def.leaders.length],
        x: -1, y: -1, rep: g.players.map(() => 0), memory: [], lord: -1, chief: -1, spawnAt: 60, raidAt: g.players.map(() => 0), giftAt: 0,
        trade: g.players.map(() => 0), tariff: g.players.map(() => -1), quests: [], done: [], caravans: [], caravanAt: 100 + i * 20, blessed: [], gone: false,
      };
      g.names[team] = N.name;
      this.list.push(N); this.byTeam.set(team, N);
    });
    // osady: plemiona i klasztor
    const taken: [number, number][] = [];
    for (const N of this.list) {
      if (N.kind === 'kupcy') continue;
      const spot = g.findSettlement(taken);
      if (!spot) { N.gone = true; continue; }
      taken.push(spot);
      [N.x, N.y] = spot;
      this.buildSettlement(g, N);
    }
    // porty: osada blisko wody dostaje przystań, a Gildia kupców faktorię na wybrzeżu
    for (const N of this.list) if (!N.gone && N.kind !== 'kupcy') this.buildPort(g, N, N.x, N.y, 18);
    const K = this.list.find(n => n.kind === 'kupcy');
    if (K) { const c = this.coastSpot(g); if (c) this.buildPort(g, K, c[0], c[1], 2); }
  }

  private buildPort(g: Game, N: Nation, x: number, y: number, R: number) {
    for (let r = 2; r <= R; r++) for (let k = 0; k < 8 * r; k++) {
      const a = (k / (8 * r)) * Math.PI * 2, px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r);
      if (!g.canPlace('przystan', px, py, N.team)) continue;
      N.port = g.addBuilding('przystan', N.team, px, py, true).id;
      return;
    }
  }

  /** Wybrzeże daleko od zamków graczy i osad ludów (bez losowania: siatka punktów). */
  private coastSpot(g: Game): [number, number] | null {
    const w = g.world, step = Math.max(6, Math.floor(w.size / 40)), c = w.size / 2;
    const away: [number, number][] = [...g.spawns, ...this.list.filter(n => !n.gone && n.kind !== 'kupcy').map(n => [n.x, n.y] as [number, number])];
    let best: [number, number] | null = null, bs = -Infinity;
    for (let y = 8; y < w.size - 8; y += step) for (let x = 8; x < w.size - 8; x += step) {
      if (!g.canPlace('przystan', x, y, 0)) continue;
      const d = Math.min(60, ...away.map(([ax, ay]) => Math.hypot(ax - x, ay - y)));
      if (d < 24) continue;
      const s = d * 1000 - Math.hypot(x - c, y - c);
      if (s > bs) { bs = s; best = [x, y]; }
    }
    return best;
  }

  private buildSettlement(g: Game, N: Nation) {
    const { x, y, team } = N;
    g.clearArea(x - 6, y - 6, 13);
    const put = (kind: BuildingKind, dx: number, dy: number) => g.addBuilding(kind, team, x + dx, y + dy, true);
    let chief: Building;
    if (N.kind === 'slowianie') {
      chief = put('dwor', -1, -1);
      put('gontyna', 3, -4);
      put('chata', -5, -3); put('chata', -4, 3); put('chata', 3, 3);
      g.spawnUnits(team, x, y + 4, [['kniaz', 1], ['woj', 5]]);
    } else if (N.kind === 'arabowie') {
      chief = put('namiot_szejka', -1, -1);
      put('studnia', 3, -3);
      put('namiot', -5, -2); put('namiot', -3, 3); put('namiot', 3, 2);
      g.spawnUnits(team, x, y + 4, [['szejk', 1], ['beduin', 4]]);
    } else {
      chief = put('klasztor', -1, -1);
      put('chata', 3, 2);
      g.spawnUnits(team, x, y + 4, [['mnich', 4]]);
    }
    N.chief = chief.id;
    for (const u of g.units) if (u.team === team) { u.hx = x; u.hy = y; }
  }

  of(team: number): Nation | undefined { return this.byTeam.get(team); }

  /** Relacje: lud i gracz są przyjaciółmi przy reputacji sojuszu albo hołdzie. */
  friends(N: Nation, team: number): boolean { return N.lord === team || (N.rep[team] ?? 0) >= REP_ALLY; }
  hostile(N: Nation, team: number): boolean { return N.lord !== team && (N.rep[team] ?? 0) <= REP_HOSTILE; }

  /** Zmiana reputacji z wpisem do pamięci ludu i do kroniki gracza. */
  change(g: Game, N: Nation, team: number, d: number, text: string, quiet = false) {
    if (!g.players[team] || N.gone) return;
    // 0.63: Poselstwa i Wiece: reputacja rośnie szybciej
    if (d > 0) d = Math.round(d * (g.players[team].mods.rep ?? 1));
    const before = N.rep[team];
    N.rep[team] = Math.max(-100, Math.min(100, before + d));
    N.memory.push({ t: g.time, team, text, d });
    if (N.memory.length > 40) N.memory.splice(0, N.memory.length - 40);
    if (!quiet && !g.players[team].ai) {
      const s0 = repStatus(before, false), s1 = repStatus(N.rep[team], false);
      g.story(team, `${N.name}: ${text} (${d > 0 ? '+' : ''}${d}${s0 !== s1 ? `, teraz: ${s1}` : ''})`, N.team);
    }
    g.relationsChanged();
  }

  /** Wypowiedzenie wojny ludowi przez gracza. */
  declareWar(g: Game, N: Nation, team: number) {
    if (N.lord === team) N.lord = -1;
    (N.war ??= []).includes(team) || N.war.push(team);
    this.change(g, N, team, Math.min(-5, REP_HOSTILE - 15 - N.rep[team]), 'wypowiedziałeś nam wojnę');
  }

  /** Dar dla ludu: 100 surowca to +5 reputacji (najwyżej +15 za raz). */
  gift(g: Game, N: Nation, team: number, res: Res, amount: number) {
    const d = Math.max(1, Math.min(15, Math.round(amount / 20)));
    this.change(g, N, team, d, `przyjęli dar: ${amount} ${RES_GENITIVE[res]}`);
  }

  // ---------- co sekundę ----------

  update(g: Game) {
    if (g.steps % 30) return;
    const t = g.time;
    for (const N of this.list) {
      if (N.gone) continue;
      const chief = g.building(N.chief);
      const mine = g.units.filter(u => u.team === N.team && u.hp > 0);
      // pamięć słabnie: urazy wygasają powoli (1 punkt na półtorej minuty)
      if (g.steps % (30 * 90) === 0) N.rep.forEach((r, i) => { if (r < 0) N.rep[i] = r + 1; });
      // małżeństwo trzyma sojusz; wspólna wiara powoli zbliża, obca oddala
      for (const team of N.wed ?? []) if (N.rep[team] < REP_ALLY) N.rep[team] = REP_ALLY;
      if (g.steps % (30 * 120) === 0) g.players.forEach((P, team) => {
        if (!P.faith) return;
        const F = FAITHS[P.faith];
        if (F.likes.includes(N.kind) && N.rep[team] < 70) N.rep[team] = Math.min(70, N.rep[team] + 2);
        if (F.dislikes.includes(N.kind) && N.rep[team] > -20 && !(N.wed ?? []).includes(team)) N.rep[team] -= 1;
      });
      if (N.kind === 'kupcy') { this.updateCaravans(g, N); this.updateQuests(g, N); this.kupcyGifts(g, N); continue; }
      // nowi wojownicy, póki stoi siedziba
      const W = WARRIORS[N.kind];
      if (W && chief && t >= N.spawnAt && N.lord < 0) {
        N.spawnAt = t + W.every;
        if (mine.filter(u => u.type === W.type).length < W.cap) {
          for (const u of g.spawnUnits(N.team, N.x, N.y + 3, [[W.type, 1]])) { u.hx = N.x; u.hy = N.y; }
        }
      }
      this.guard(g, N, mine);
      if (N.kind === 'klasztor') this.updateMonks(g, N, mine);
      else this.updateRaids(g, N, mine);
      this.updateGifts(g, N);
      this.updateQuests(g, N);
    }
    // błogosławieństwo klasztoru: rany goją się same
    for (const N of this.list) for (const team of N.blessed) for (const u of g.units) if (u.team === team && u.hp > 0 && u.hp < u.maxHp && !UNITS[u.type].animal) u.hp = Math.min(u.maxHp, u.hp + 1);
    for (const N of this.list) this.triggerChains(g, N);
  }

  /** Wojownicy wracają do osady, gdy nie mają nic do roboty. */
  private guard(g: Game, N: Nation, mine: Unit[]) {
    const questUnits = new Set(N.quests.flatMap(q => q.units));
    for (const u of mine) {
      if (u.order.k !== 'idle' || questUnits.has(u.id) || UNITS[u.type].civil && u.type === 'karawana') continue;
      if (Math.hypot(u.x - N.x, u.y - N.y) > 9) g.command(N.team, { t: 'move', ids: [u.id], x: N.x + ((u.id % 5) - 2), y: N.y + 3 + ((u.id >> 2) % 3) });
    }
  }

  /** Mnisi chodzą po okolicy klasztoru; leczenie robi gra (zdolność `heals`). */
  private updateMonks(g: Game, N: Nation, mine: Unit[]) {
    for (const u of mine) {
      if (u.order.k !== 'idle' || this.rng.next() > 0.08) continue;
      const a = this.rng.next() * Math.PI * 2, r = 2 + this.rng.next() * 5;
      g.command(N.team, { t: 'move', ids: [u.id], x: Math.round(N.x + Math.cos(a) * r), y: Math.round(N.y + Math.sin(a) * r) });
    }
  }

  /** Wrogi lud wyprawia się na osadę gracza; zwiadowcy uprzedzają, skąd nadchodzi. */
  private updateRaids(g: Game, N: Nation, mine: Unit[]) {
    const warriors = mine.filter(u => !UNITS[u.type].civil && u.type !== 'kniaz' && u.type !== 'szejk');
    for (let team = 0; team < g.players.length; team++) {
      if (!g.contender(team) || g.defeated[team] || !this.hostile(N, team) || g.time < N.raidAt[team] || (g.time < g.peaceUntil && !N.war?.includes(team))) continue;
      if (warriors.filter(u => u.order.k === 'idle').length < 4) continue;
      const target = g.buildings.filter(b => b.team === team).sort((a, b) => Math.hypot(a.x - N.x, a.y - N.y) - Math.hypot(b.x - N.x, b.y - N.y))[0];
      if (!target) continue;
      N.raidAt[team] = g.time + (g.pace === 'umiarkowane' ? 240 : 420);
      const party = warriors.filter(u => u.order.k === 'idle').slice(0, Math.max(3, warriors.length - 2));
      g.command(N.team, { t: 'amove', ids: party.map(u => u.id), x: target.x, y: target.y + target.size });
      g.story(team, `Zwiadowcy donoszą: ${party.length} wojowników (${N.name}) nadciąga ${compass(target.x - N.x, target.y - N.y)}!`, N.team, 'alert', [N.x, N.y]);
    }
  }

  /** Przyjaciele i hołdownicy przysyłają dary i dostawy. */
  private updateGifts(g: Game, N: Nation) {
    if (g.steps % (30 * 60)) return;
    for (let team = 0; team < g.players.length; team++) {
      const P = g.players[team];
      if (!P || !g.contender(team) || this.hostile(N, team)) continue;
      const give: Cost = {};
      // 0.63: daniny hołdownika × tribute (Poselstwa)
      if (N.lord === team) { const k = P.mods.tribute ?? 1; give.food = Math.round(40 * k); give.gold = Math.round(20 * k); }
      if (N.trade[team]) { const r: Res = N.kind === 'slowianie' ? 'food' : 'gold'; give[r] = (give[r] ?? 0) + N.trade[team]; }
      if (N.rep[team] >= REP_ALLY && N.lord !== team && g.time >= N.giftAt) {
        if (N.kind === 'slowianie') { give.food = (give.food ?? 0) + 60; give.wood = (give.wood ?? 0) + 40; }
        else if (N.kind === 'arabowie') give.gold = (give.gold ?? 0) + 50;
        else if (N.kind === 'klasztor') give.food = (give.food ?? 0) + 40;
      }
      // 0.62: klasztor-sojusznik co 3 minuty przysyła przepisaną księgę (w wolniejszym tempie rozwoju rzadziej; Korona: co 12 min)
      const book = N.kind === 'klasztor' && N.rep[team] >= REP_ALLY && Math.floor(g.time / 60) % (3 * g.rareEvery()) === 0 ? 1 : 0;
      const keys = Object.keys(give) as Res[];
      if (!keys.length && !book) continue;
      for (const r of keys) P.res[r] += give[r]!;
      if (book) P.rare.ksiegi += book;
      if (!P.ai) g.story(team, `${N.name} przysyłają ${[...keys.map(r => `${give[r]} ${RES_GENITIVE[r]}`), ...(book ? ['księgę'] : [])].join(', ')}`, N.team);
      // 0.63: sojusz z plemieniem pustyni: Mapy stepowe (raz)
      if (N.kind === 'arabowie' && N.rep[team] >= REP_ALLY) g.giveTrophy(team, 'mapy', `dar: ${N.name}`);
    }
  }

  /** 0.63: kupcy-sojusznik co 3 minuty (× rareEvery) przysyłają worek soli; pierwszy dar w sojuszu: Mapy stepowe. */
  private kupcyGifts(g: Game, N: Nation) {
    if (g.steps % (30 * 60)) return;
    for (let team = 0; team < g.players.length; team++) {
      const P = g.players[team];
      if (!P || !g.contender(team) || this.hostile(N, team) || (N.rep[team] ?? 0) < REP_ALLY) continue;
      if (Math.floor(g.time / 60) % (3 * g.rareEvery()) !== 0) continue;
      P.rare.sol += 1;
      if (!P.ai) g.story(team, `${N.name} przysyłają worek soli`, N.team);
      g.giveTrophy(team, 'mapy', `dar: ${N.name}`);
    }
  }

  // ---------- kupcy ----------

  private updateCaravans(g: Game, N: Nation) {
    const t = g.time;
    for (const c of N.caravans.slice()) {
      const u = g.unit(c.unit);
      if (!u || u.hp <= 0) { N.caravans.splice(N.caravans.indexOf(c), 1); continue; }
      // eskorta trzyma się wozu
      const esc = c.escorts.map(id => g.unit(id)).filter((e): e is Unit => !!e && e.hp > 0);
      for (const e of esc) if (e.order.k === 'idle' && Math.hypot(e.x - u.x, e.y - u.y) > 2.5) g.command(N.team, { t: 'move', ids: [e.id], x: Math.floor(u.x), y: Math.floor(u.y) });
      const [tx, ty] = c.route[c.leg];
      if (Math.hypot(u.x - tx - 0.5, u.y - ty - 0.5) < 3.5) {
        this.arrive(g, N, c);
        c.leg++;
        if (c.leg >= c.route.length) {
          for (const v of [u, ...esc]) g.vanish(v);
          N.caravans.splice(N.caravans.indexOf(c), 1);
          continue;
        }
        g.command(N.team, { t: 'move', ids: [u.id], x: c.route[c.leg][0], y: c.route[c.leg][1] });
      } else if (u.order.k === 'idle') {
        g.command(N.team, { t: 'move', ids: [u.id], x: tx, y: ty });
      }
      if (t - c.since > 420 && !c.quest) { for (const v of [u, ...esc]) g.vanish(v); N.caravans.splice(N.caravans.indexOf(c), 1); }
    }
    if (t < N.caravanAt || N.caravans.length >= 2) return;
    N.caravanAt = t + 150 + this.rng.next() * 60;
    this.sendCaravan(g, N, -1, false);
  }

  /** Wysyła karawanę: z brzegu mapy do osady gracza (wg reputacji i cła), potem do plemienia i znów na brzeg. */
  sendCaravan(g: Game, N: Nation, forTeam: number, quest: boolean, from?: [number, number]): Caravan | null {
    const stops: [number, number, number][] = [];
    const teams = forTeam >= 0 ? [forTeam] : g.players.map((_, i) => i).filter(i => g.contender(i) && !g.defeated[i] && !this.hostile(N, i) && N.tariff[i] !== 2);
    if (!teams.length && forTeam < 0) return null;
    const pick = teams[Math.floor(this.rng.next() * teams.length)];
    const town = g.buildings.find(b => b.team === pick && b.kind === 'market' && b.done) ?? g.buildings.find(b => b.team === pick && b.kind === 'townhall');
    if (town) stops.push([town.x + 1, town.y + town.size + 1, pick]);
    const villages = this.list.filter(v => (v.kind === 'slowianie' || v.kind === 'arabowie') && !v.gone && g.building(v.chief));
    const v = villages[Math.floor(this.rng.next() * villages.length)];
    if (v) stops.push([v.x, v.y + 4, -1]);
    const start = from ?? g.edgeSpot(this.rng.next());
    const end = g.edgeSpot(this.rng.next());
    if (!start || !end || !stops.length) return null;
    if (quest) stops.splice(0, stops.length - 1, ...stops.slice(-1));
    const [wagon] = g.spawnUnits(N.team, start[0], start[1], [['karawana', 1]]);
    if (!wagon) return null;
    const escorts = g.spawnUnits(N.team, start[0], start[1], [['crossbowman', quest ? 1 : 2]]);
    const c: Caravan = { unit: wagon.id, escorts: escorts.map(e => e.id), route: [...stops.map(s => [s[0], s[1]] as [number, number]), end], leg: 0, visit: stops[0][2], since: g.time, quest };
    N.caravans.push(c);
    g.command(N.team, { t: 'move', ids: [wagon.id], x: c.route[0][0], y: c.route[0][1] });
    return c;
  }

  /** Karawana dotarła do przystanku: handel z osadą gracza. */
  private arrive(g: Game, N: Nation, c: Caravan) {
    const [x, y] = c.route[c.leg];
    const team = g.buildings.find(b => g.contender(b.team) && Math.hypot(b.x + b.size / 2 - x, b.y + b.size / 2 - y) < 5)?.team;
    if (team === undefined || this.hostile(N, team)) return;
    const P = g.players[team];
    const tariff = N.tariff[team];
    const toll = tariff === 0 ? 20 : tariff === 1 ? 70 : 35;
    const goods: Res = (['food', 'wood', 'stone', 'iron'] as Res[])[Math.floor(this.rng.next() * 4)];
    const amount = g.buildings.some(b => b.team === team && b.kind === 'market' && b.done) ? 120 : 60;
    P.res.gold += toll; P.res[goods] += amount;
    if (!P.ai) g.story(team, `Karawana (${N.leader}) zawitała do osady: cło ${toll} złota i ${amount} ${RES_GENITIVE[goods]} na wymianę`, N.team);
    if (tariff === 1) this.change(g, N, team, -2, 'zapłacili wysokie cło', true);
    else this.change(g, N, team, tariff === 0 ? 3 : 1, 'udany handel w twojej osadzie', true);
    // pierwsza wizyta otwiera historię kupców
    if (!P.ai && !N.quests.some(q => q.team === team) && !N.done.includes(team)) this.startChain(g, N, team);
  }

  // ---------- historie ----------

  private triggerChains(g: Game, N: Nation) {
    if (N.gone || N.kind === 'kupcy') return;
    for (let team = 0; team < g.players.length; team++) {
      const P = g.players[team];
      if (!P || P.ai || !g.active[team] || g.defeated[team] || N.done.includes(team) || N.quests.some(q => q.team === team) || this.hostile(N, team)) continue;
      // posłaniec przychodzi, gdy gracz odkryje osadę albo po kilku minutach
      const idx = NATION_LIST.indexOf(N.kind);
      const near = g.units.some(u => u.team === team && Math.hypot(u.x - N.x, u.y - N.y) < 16);
      if (near || g.time >= 240 + idx * 100) this.startChain(g, N, team);
    }
  }

  startChain(g: Game, N: Nation, team: number) {
    this.enter(g, N, { team, step: STORIES[N.kind].start, phase: 'choice', spot: null, units: [], blds: [], guards: [], until: 0, since: g.time });
  }

  private ctx(g: Game, N: Nation, q: QuestState): StoryCtx { return { g, N, team: q.team, q, nations: this }; }

  /** Wejście w krok historii: przygotowanie, opowieść w kronice, cel albo karta decyzji. */
  private enter(g: Game, N: Nation, q: QuestState) {
    const st = STORIES[N.kind].steps[q.step];
    if (!N.quests.includes(q)) N.quests.push(q);
    q.since = g.time; q.units = []; q.blds = []; q.guards = []; q.spot = null;
    q.phase = st.goal ? 'goal' : 'choice';
    q.until = st.limit ? g.time + st.limit : 0;
    st.setup?.(this.ctx(g, N, q));
    g.story(q.team, `${st.title}. ${fillText(st.text, N, g.names[q.team])}`, N.team, 'info', q.spot ?? (N.x >= 0 ? [N.x, N.y] : undefined));
  }

  private finish(N: Nation, q: QuestState) {
    N.quests.splice(N.quests.indexOf(q), 1);
    if (!N.done.includes(q.team)) N.done.push(q.team);
  }

  private updateQuests(g: Game, N: Nation) {
    for (const q of N.quests.slice()) {
      const st = STORIES[N.kind].steps[q.step];
      if (q.phase !== 'goal') continue;
      const c = this.ctx(g, N, q);
      let ok = false, failed = false;
      if (st.goal === 'visit' && q.spot) ok = g.units.some(u => u.team === q.team && u.hp > 0 && Math.hypot(u.x - q.spot![0] - 0.5, u.y - q.spot![1] - 0.5) < 3.5);
      else if (st.goal === 'kill') ok = q.units.every(id => !g.unit(id)) && q.blds.every(id => !g.building(id));
      else if (st.goal === 'escort') {
        const w = g.unit(q.units[0]);
        if (!w) failed = true;
        else {
          ok = !!q.spot && Math.hypot(w.x - q.spot[0] - 0.5, w.y - q.spot[1] - 0.5) < 4;
          // wóz rusza, gdy straż (wilki) zostanie pokonana
          if (!ok && q.spot && w.order.k === 'idle' && q.guards.every(id => !g.unit(id)) && !N.caravans.some(c => c.unit === w.id)) g.command(N.team, { t: 'move', ids: [w.id], x: q.spot[0], y: q.spot[1] });
        }
      }
      if (!ok && !failed && q.until && g.time > q.until) failed = true;
      if (failed) {
        const next = st.fail?.(c) ?? null;
        if (next) { q.step = next; this.enter(g, N, q); } else this.finish(N, q);
        continue;
      }
      if (ok) {
        st.done?.(c);
        q.phase = 'choice';
        if (st.doneText) g.story(q.team, fillText(st.doneText, N, g.names[q.team]), N.team);
      }
    }
  }

  /** Gracz wybiera opcję na karcie decyzji. */
  choose(g: Game, team: number, nationTeam: number, option: number) {
    const N = this.of(nationTeam);
    const q = N?.quests.find(x => x.team === team && x.phase === 'choice');
    if (!N || !q) return;
    const st = STORIES[N.kind].steps[q.step];
    const opt = st.options[option];
    const c = this.ctx(g, N, q);
    if (!opt || (opt.when && !opt.when(c))) return;
    if (opt.cost && !g.tryPay(team, opt.cost)) return;
    const next = opt.go(c);
    if (next) { q.step = next; this.enter(g, N, q); } else this.finish(N, q);
  }

  /** Dostępność opcji dla interfejsu (bitmaska). */
  optionMask(g: Game, N: Nation, q: QuestState): number {
    const st = STORIES[N.kind].steps[q.step], c = this.ctx(g, N, q);
    return st.options.reduce((m, o, i) => (!o.when || o.when(c) ? m | (1 << i) : m), 0);
  }

  // ---------- zdarzenia z gry ----------

  /** Ktoś zranił jednostkę lub budynek ludu. */
  hit(id: number, attacker: number) { this.blame.set(id, attacker); }

  /** Jednostka padła: kradzież karawany, zabity wódz, pokonane bestie przy osadzie. */
  unitDied(g: Game, u: Unit) {
    const by = this.blame.get(u.id);
    this.blame.delete(u.id);
    const N = this.of(u.team);
    if (N && by !== undefined && g.contender(by)) {
      if (u.type === 'karawana') {
        g.players[by].res.gold += 150; g.players[by].res.food += 100;
        this.change(g, N, by, -40, 'obrabowałeś karawanę');
        for (const o of this.list) if (o !== N && !o.gone) this.change(g, o, by, -10, 'wieść o napaści na kupców niesie się po krainie');
      } else if (u.type === 'mnich') {
        for (const o of this.list) if (!o.gone) this.change(g, o, by, o === N ? -30 : -15, 'zabiłeś bezbronnego mnicha');
      } else if (u.type === 'kniaz' || u.type === 'szejk') this.change(g, N, by, -20, `poległ nasz wódz, ${N.leader}`);
    }
    // bestie ubite przy osadzie: lud jest wdzięczny
    if (UNITS[u.type].beast && by !== undefined && g.contender(by)) {
      for (const o of this.list) if (!o.gone && o.x >= 0 && Math.hypot(u.x - o.x, u.y - o.y) < 16) this.change(g, o, by, 3, 'ubiłeś bestię grożącą naszej osadzie');
    }
  }

  /** Budynek ludu zburzony: siedziba plemienia oznacza hołd, klasztor świętokradztwo. */
  buildingDestroyed(g: Game, b: Building) {
    const by = this.blame.get(b.id);
    this.blame.delete(b.id);
    const N = this.of(b.team);
    if (!N || b.id !== N.chief || by === undefined || !g.contender(by)) return;
    if (N.kind === 'klasztor') {
      N.gone = true;
      for (const o of this.list) if (!o.gone) this.change(g, o, by, -40, `spaliłeś ${N.name}: świętokradztwo!`);
      g.story(-1, `${N.name} legło w gruzach. Kroniki krainy spłonęły razem z nim.`, N.team, 'alert');
      for (const u of g.units) if (u.team === N.team) g.vanish(u);
      return;
    }
    N.lord = by;
    N.rep[by] = Math.max(N.rep[by], REP_ALLY + 5);
    N.memory.push({ t: g.time, team: by, text: 'zburzyłeś siedzibę wodza i przyjąłeś hołd', d: 0 });
    for (const o of this.list) if (o !== N && !o.gone) this.change(g, o, by, -15, `${N.name} musieli złożyć ci hołd`, true);
    g.story(-1, `${N.name} składają hołd: ${g.names[by]} jest teraz ich panem. Co minutę będą płacić daninę.`, N.team, 'alert');
    g.relationsChanged();
  }

  save() { return { list: this.list, rng: this.rng.state }; }
  load(d: { list: Nation[]; rng: number }) {
    this.list = d.list; this.rng.state = d.rng >>> 0;
    this.byTeam = new Map(this.list.map(N => [N.team, N]));
  }
}

/** Kierunek z punktu widzenia osady (na ekranie: góra to północ). */
export function compass(dx: number, dy: number): string {
  const sx = dx - dy, sy = dx + dy;
  const a = Math.atan2(sy, sx);
  const dirs = ['ze wschodu', 'z południowego wschodu', 'z południa', 'z południowego zachodu', 'z zachodu', 'z północnego zachodu', 'z północy', 'z północnego wschodu'];
  // atan2: 0 = w prawo (wschód), rośnie w dół (południe); kierunek, z którego nadchodzą, jest przeciwny
  const i = Math.round(((a + Math.PI) / (Math.PI / 4))) % 8;
  return dirs[i];
}

// ---------- widok dla interfejsu (lokalnie i przez sieć) ----------

export interface NationInfo {
  team: number; kind: NationKind; name: string; leader: string; x: number; y: number;
  rep: number; lord: number; gone: boolean; trade: number; tariff: number; blessed: boolean;
  /** Ostatnie wpisy pamięci ludu o tym graczu. */
  memory: { t: number; text: string; d: number }[];
}
export interface QuestInfo { nation: number; step: string; phase: 'goal' | 'choice'; spot: [number, number] | null; left: number; mask: number; }

export function nationsView(g: Game, team: number): { nations: NationInfo[]; quests: QuestInfo[] } {
  const NS = g.nations;
  if (!NS) return { nations: [], quests: [] };
  const nations = NS.list.map(N => ({
    team: N.team, kind: N.kind, name: N.name, leader: N.leader, x: N.x, y: N.y, rep: N.rep[team] ?? 0, lord: N.lord, gone: N.gone,
    trade: N.trade[team] ?? 0, tariff: N.tariff[team] ?? -1, blessed: N.blessed.includes(team),
    memory: N.memory.filter(m => m.team === team).slice(-5).map(m => ({ t: Math.round(m.t), text: m.text, d: m.d })),
  }));
  const quests: QuestInfo[] = [];
  for (const N of NS.list) for (const q of N.quests) if (q.team === team) {
    quests.push({ nation: N.team, step: q.step, phase: q.phase, spot: q.spot, left: q.until ? Math.max(0, Math.round(q.until - g.time)) : -1, mask: NS.optionMask(g, N, q) });
  }
  return { nations, quests };
}
