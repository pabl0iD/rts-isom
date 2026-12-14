// Reżyser zdarzeń: najazdy bez stałego zegara i wydarzenia losowe. Zrównoważony charakter:
// zagrożenie narasta szybciej, gdy osada jest bogata, rozbudowana i słabo broniona; po najeździe jest oddech.
// Wydarzenia: kometa, zaćmienie, jarmark, wędrowny bohater, legendarny smok. Część z kartą decyzji.
import type { Game, Unit } from './game';
import { ARTIFACTS, ARTIFACT_LIST, Cost, RES_LIST, UNITS, UnitType } from './rules';
import { SEASON_LEN, SeasonKind, seasonAt } from './seasons';
import { Rng } from './rng';
import { compass } from './nations';

export type EventKind = 'kometa' | 'zacmienie' | 'jarmark' | 'bohater' | 'smok' | 'obrzed' | 'pielgrzymi';
export const EVENT_NAMES: Record<EventKind, string> = { kometa: 'Kometa', zacmienie: 'Zaćmienie słońca', jarmark: 'Jarmark', bohater: 'Wędrowny bohater', smok: 'Smok', obrzed: 'Obrzęd', pielgrzymi: 'Pielgrzymi' };

/**
 * Obrzędy kołowrotu roku (od 0.47): na początku każdej pory roku ród ze świątynią wybiera jeden z dwóch obrzędów
 * (albo żaden). Nazwy zależą od wiary: Dawni świętują Jare Gody, Kupałę, Dziady i Szczodre Gody, ochrzczeni
 * Wielkanoc, Noc świętojańską, Zaduszki i Boże Narodzenie.
 */
/** Obrzęd wybierany przez namiestnika: gaik, wianki, nakarmienie przodków, kolędnicy (bez ryzyka). */
const KEEPER_RITE: Record<SeasonKind, number> = { wiosna: 1, lato: 1, jesien: 0, zima: 0 };
const FERN = 'w nocnym lesie: 30% szczęście (artefakt, raz na grę; potem 300 złota), 30% wilki pod osadą, 40% nic';
const RITES: Record<SeasonKind, { dawni: string; chrzest: string; opts: { dawni: [string, string]; chrzest: [string, string]; cost?: Cost }[] }> = {
  wiosna: { dawni: 'Jare Gody', chrzest: 'Wielkanoc', opts: [
    { dawni: ['Topienie Marzanny', 'zima odchodzi: przez całą wiosnę zbieracie o 10% szybciej'], chrzest: ['Święcenie pokarmów', 'przez całą wiosnę zbieracie o 10% szybciej'], cost: { wood: 150 } },
    { dawni: ['Gaik i śmigus', 'radość ludu: czyny Wiary i przychylność wszystkich ludów'], chrzest: ['Rezurekcja', 'czyny Wiary i przychylność wszystkich ludów'] },
  ] },
  lato: { dawni: 'Noc Kupały', chrzest: 'Noc świętojańska', opts: [
    { dawni: ['Szukać kwiatu paproci', FERN], chrzest: ['Szukać kwiatu paproci', FERN] },
    { dawni: ['Puszczanie wianków', 'wojsko w dobrym duchu: przez całe lato atak +6%'], chrzest: ['Puszczanie wianków', 'przez całe lato atak +6%'], cost: { food: 100 } },
  ] },
  jesien: { dawni: 'Dziady', chrzest: 'Zaduszki', opts: [
    { dawni: ['Nakarmić przodków', 'pochody Nawii omijają twój ród do końca roku'], chrzest: ['Wypominki za zmarłych', 'pochody Nawii omijają twój ród do końca roku'], cost: { food: 200 } },
    { dawni: ['Wywołać duchy', 'ryzyko: połowa szans na szał bojowy (atak +15% przez 3 minuty), połowa na upiory pod osadą'], chrzest: ['Msza za poległych', 'czyny Wiary i przychylność klasztoru'], cost: { gold: 100 } },
  ] },
  zima: { dawni: 'Szczodre Gody', chrzest: 'Boże Narodzenie', opts: [
    { dawni: ['Kolędnicy', 'chodzą od grodu do grodu: przychylność wszystkich ludów'], chrzest: ['Kolędnicy', 'przychylność wszystkich ludów'] },
    { dawni: ['Wielka uczta', 'punkt rozwoju ścieżki'], chrzest: ['Wigilijna uczta', 'punkt rozwoju ścieżki'], cost: { food: 300 } },
  ] },
};

/** Karta decyzji z wydarzenia (tekst gotowy, dla jednego gracza). */
export interface Decision {
  id: number; team: number; kind: EventKind; title: string; text: string;
  options: { label: string; info: string; cost?: Cost }[];
  until: number;
  /** Obrzęd: pora roku. */
  sk?: SeasonKind;
  /** Pielgrzymi u świątyni: z którego rodu. */
  from?: number;
}
/** Czasowy skutek dla drużyny: mnożniki ataku i zbierania. */
export interface TimedFx { team: number; name: string; until: number; atk?: number; gather?: number; }
/** Wydarzenie widoczne na całej mapie (kometa na niebie, zaćmienie, jarmark). */
export interface WorldEvent { kind: EventKind; until: number; }
interface Raid { team: number; ids: number[]; size: number; from: [number, number]; until: number; retreat: boolean; sea?: boolean; }

const RAIDERS = [
  { name: 'Waregowie', units: [['swordsman', 0.55], ['crossbowman', 0.3], ['knight', 0.15]] as [UnitType, number][] },
  { name: 'Pieczyngowie', units: [['horseman', 0.4], ['beduin', 0.25], ['swordsman', 0.35]] as [UnitType, number][] },
];
const HEROES = ['Bolko Szczerbiec', 'Dobrogost z Kruszwicy', 'Jaksa z Kopanicy', 'Ratibor Jednooki', 'Zawój Rudy', 'Wszebor Niedźwiedź'];

export interface DirectorState {
  rng: number; threat: number[]; raidAt: number[]; raids: Raid[]; eventAt: number; last: EventKind[];
  decisions: Decision[]; fx: TimedFx[]; world: WorldEvent[]; nextId: number; heroes: number; dragon: number; dragonHit: number;
  /** Ile najazdów już spadło na każdą drużynę (pierwsze są małe). Od wersji 0.10. */
  count?: number[];
  /** Obrzędy (od 0.47): numer ostatniej pory roku z obrzędem i do kiedy Nawia oszczędza ród. */
  rite?: number; spare?: number[];
  /** Kto już dostał artefakt z kwiatu paproci (raz na grę). */
  fern?: number[];
}

export class Director {
  s: DirectorState;
  private rng: Rng;
  readonly raidersName: string;
  private raiderMix: [UnitType, number][];

  constructor(readonly team: number, seed: number, players: number) {
    this.rng = new Rng((seed ^ 0x5eed1234) >>> 0);
    const r = RAIDERS[seed % RAIDERS.length];
    this.raidersName = r.name; this.raiderMix = r.units;
    this.s = {
      rng: this.rng.state, threat: Array(players).fill(0), raidAt: Array(players).fill(420), raids: [], eventAt: 300, last: [],
      decisions: [], fx: [], world: [], nextId: 1, heroes: 0, dragon: -1, dragonHit: -1,
    };
  }
  save(): DirectorState { return JSON.parse(JSON.stringify({ ...this.s, rng: this.rng.state })); }
  load(st: DirectorState) { this.s = st; this.rng.state = st.rng >>> 0; }

  active(kind: EventKind, time: number) { return this.s.world.some(w => w.kind === kind && w.until > time); }
  /** Karta gospodarza: pielgrzymi sojusznika czekają u świątyni. */
  askHost(g: Game, host: number, from: number) {
    this.s.decisions.push({
      id: this.s.nextId++, team: host, kind: 'pielgrzymi', from, until: g.time + 120,
      title: `Pielgrzymi: ${g.names[from]}`, text: `Pielgrzymi rodu ${g.names[from]} doszli do twojej świątyni i proszą o modlitwę. Przyjęcie to dar dla obu rodów i przysięga: przez 30 minut zerwanie sojuszu będzie krzywoprzysięstwem.`,
      options: [{ label: 'Przyjąć pielgrzymów', info: 'obu rodom +100 złota i moc patrona 2 minuty wcześniej; przysięga sojuszu na 30 minut' }, { label: 'Odprawić', info: 'bez daru i bez przysięgi; pielgrzymi wracają z połową łaski' }],
    });
  }
  /** Obrzęd Dziadów: czy Nawia oszczędza teraz ten ród. */
  spared(team: number, time: number) { return (this.s.spare?.[team] ?? -1) > time; }

  /** Początek pory roku: karta obrzędu dla każdego rodu, który ma świątynię i wiarę. */
  private rites(g: Game) {
    const n = Math.floor(g.time / SEASON_LEN);
    if (n === (this.s.rite ?? 0) || g.mode === 'bitwa') return;
    this.s.rite = n;
    const sk = seasonAt(g.time).kind, R = RITES[sk];
    for (const team of g.contenders()) {
      const P = g.players[team], f = P?.faith;
      if (!f || g.defeated[team] || !g.buildings.some(b => b.team === team && b.kind === 'swiatynia' && b.done)) continue;
      // obrzęd poprzedniej pory roku bez odpowiedzi przepada (nowa pora, nowe święto)
      this.s.decisions = this.s.decisions.filter(d => !(d.team === team && d.kind === 'obrzed'));
      const name = R[f];
      this.s.decisions.push({
        // karta ważna do końca pory roku
        id: this.s.nextId++, team, kind: 'obrzed', sk, until: g.time + seasonAt(g.time).left - 1,
        title: `${name}`, text: `${name}: lud zbiera się przy świątyni. Jak świętujecie w tym roku?`,
        options: [...R.opts.map(o => ({ label: o[f][0], info: o[f][1], cost: o.cost })), { label: 'Bez obrzędów', info: 'praca nie czeka' }],
      });
    }
  }

  /** Skutek obrzędu. */
  private rite(g: Game, team: number, sk: SeasonKind, option: number) {
    const t = g.time, left = seasonAt(t).left, home = g.homeOf(team);
    const fx = (name: string, s: number, atk?: number, gather?: number) => { this.s.fx.push({ team, name, until: t + s, atk, gather }); g.applyMods(team); };
    const nations = (d: number, why: string, kind?: string) => { if (g.nations) for (const N of g.nations.list) if (!N.gone && (!kind || N.kind === kind)) g.nations.change(g, N, team, d, why, true); };
    if (option === 2) return;
    if (sk === 'wiosna') {
      if (option === 0) { fx('Wiosenne święto', left, undefined, 1.1); g.story(team, 'Obrzęd odprawiony: przez całą wiosnę praca idzie raźniej (+10% zbierania).', -1); }
      else { g.deed(team, 'wiara', 4); nations(5, 'wiosenne święto'); g.story(team, 'Święto wiosny: lud się raduje, sąsiedzi patrzą życzliwie.', -1); }
    } else if (sk === 'lato') {
      if (option === 0) {
        const r = this.rng.next(), P = g.players[team];
        if (r < 0.3) {
          this.s.fern ??= [];
          const free = this.s.fern.includes(team) ? [] : ARTIFACT_LIST.filter(a => !P.relics.includes(a));
          if (free.length) this.s.fern.push(team);
          if (free.length) { const a = free[Math.floor(this.rng.next() * free.length) % free.length]; P.relics.push(a); g.applyMods(team); g.story(team, `Kwiat paproci zakwitł! Szczęście sprzyja: artefakt ${ARTIFACTS[a].name}.`, -1, 'story', home ?? undefined); }
          else { P.res.gold += 300; g.story(team, 'Kwiat paproci zakwitł: skarb w korzeniach (300 złota).', -1); }
        } else if (r < 0.6 && home && g.beastTeam >= 0) {
          const p = g.spotNear(home[0] + 8, home[1] + 8, 0, 10);
          if (p) g.spawnUnits(g.beastTeam, p[0], p[1], [['wolf', 3]]);
          g.story(team, 'Zamiast kwiatu paproci w nocnym lesie czekały wilki! Idą pod osadę.', -1, 'alert', p ?? home);
        } else g.story(team, 'Kwiatu paproci nie znaleziono; noc minęła na tańcach.', -1);
      } else { fx('Kupalne wianki', left, 1.06); g.story(team, 'Wianki popłynęły z nurtem: wojsko w dobrym duchu przez całe lato (+6% ataku).', -1); }
    } else if (sk === 'jesien') {
      if (option === 0) {
        this.s.spare ??= []; this.s.spare[team] = t + left + SEASON_LEN;
        g.story(team, 'Przodkowie nakarmieni: pochody Nawii ominą twój ród do końca roku.', -1);
      } else if (g.players[team].faith === 'dawni') {
        if (this.rng.next() < 0.5) { fx('Szał przodków', 180, 1.15); g.story(team, 'Duchy przodków wstąpiły w wojowników: szał bojowy (+15% ataku przez 3 minuty).', -1); }
        else {
          const p = home ? g.spotNear(home[0] + 6, home[1] + 6, 0, 8) : null;
          if (p && g.deadTeam >= 0) g.spawnUnits(g.deadTeam, p[0], p[1], [['skeleton', 4]]);
          g.story(team, 'Wywołane duchy nie były przyjazne: upiory pod osadą!', -1, 'alert', p ?? undefined);
          nations(-10, 'wywoływanie duchów', 'klasztor');
        }
      } else { g.deed(team, 'wiara', 5); nations(10, 'msza za poległych', 'klasztor'); g.story(team, 'Msza za poległych: czyny Wiary i wdzięczność klasztoru.', -1); }
    } else {
      if (option === 0) { nations(8, 'kolędnicy'); g.story(team, 'Kolędnicy obeszli sąsiadów: wszystkie ludy patrzą na ciebie życzliwiej.', -1); }
      else { g.players[team].dev.pts += 1; g.story(team, 'Wielka uczta: radość w grodzie, punkt rozwoju ścieżki.', -1); }
    }
  }

  /** Mnożniki z czasowych skutków (do przeliczenia modyfikatorów drużyny). */
  fxFor(team: number, time: number) {
    let atk = 1, gather = 1;
    for (const f of this.s.fx) if (f.team === team && f.until > time) { atk *= f.atk ?? 1; gather *= f.gather ?? 1; }
    return { atk, gather };
  }

  update(g: Game) {
    if (g.steps % 30) return;
    const t = g.time;
    // wygasające skutki
    const before = this.s.fx.length;
    const expired = this.s.fx.filter(f => f.until <= t);
    this.s.fx = this.s.fx.filter(f => f.until > t);
    this.s.world = this.s.world.filter(w => w.until > t);
    if (this.s.fx.length !== before) for (const team of new Set(expired.map(f => f.team))) g.applyMods(team);
    // decyzje bez odpowiedzi: ostatnia opcja (zwykle „nic nie rób”)
    for (const d of this.s.decisions.slice()) {
      // komputerowy rywal decyduje od razu: pierwsza opcja, na którą go stać
      if (g.players[d.team]?.ai) { const i = d.options.findIndex(o => !o.cost || g.canAfford(d.team, o.cost)); this.decide(g, d.team, d.id, i < 0 ? d.options.length - 1 : i); }
      // namiestnik (gracz nieobecny w Koronie): obrzęd bezpieczny i tani, pielgrzymów sojusznika odprawia
      // (nie składa przysięgi za nieobecnego ani nie szuka kwiatu paproci pod jego osadą)
      else if (g.keepers.get(d.team)?.keeper && (d.kind === 'obrzed' || d.kind === 'pielgrzymi')) {
        let i = d.kind === 'pielgrzymi' ? 1 : d.sk ? KEEPER_RITE[d.sk] : d.options.length - 1;
        if (d.options[i]?.cost && !g.canAfford(d.team, d.options[i].cost!)) i = d.options.length - 1;
        this.decide(g, d.team, d.id, i);
      }
      else if (t > d.until) this.decide(g, d.team, d.id, d.options.length - 1);
    }
    if (g.mode !== 'najazd') this.updateRaids(g);
    this.updateDragon(g);
    this.rites(g);
    if (t >= this.s.eventAt) this.nextEvent(g);
  }

  // ---------- najazdy ----------

  /** Pokusa (bogactwo i rozwój) i siła (wojsko) drużyny. */
  measure(g: Game, team: number) {
    const P = g.players[team];
    const res = RES_LIST.reduce((s, r) => s + P.res[r] * (r === 'gold' ? 2 : r === 'iron' ? 1.5 : 1), 0);
    const blds = g.buildings.filter(b => b.team === team && b.done && !b.kind.startsWith('wall')).length;
    const army = g.units.filter(u => u.team === team && !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].civil).length;
    const lure = res / 1000 + blds * 0.06 + P.techs.length * 0.12 + P.relics.length * 0.35;
    const expect = 4 + g.time / 50;
    return { res, blds, army, lure, weak: Math.max(0, 1 - army / expect) };
  }

  private updateRaids(g: Game) {
    const t = g.time;
    const calm = g.pace !== 'umiarkowane';
    for (let team = 0; team < g.players.length; team++) {
      if (g.pace === 'brak' || t < g.peaceUntil) break;
      if (!g.contender(team) || g.defeated[team] || !g.active[team]) continue;
      const m = this.measure(g, team);
      // spokojne tempo: najazd mniej więcej co 8–12 minut; umiarkowane: co 3–5; szybciej przy bogactwie i słabym wojsku
      this.s.threat[team] += (calm ? 0.12 : 0.3) * (1 + m.lure * 0.6 + m.weak * 0.8);
      if (t < this.s.raidAt[team] || this.s.threat[team] < 100 || this.s.raids.some(r => r.team === team)) continue;
      this.launchRaid(g, team, m);
    }
    for (const r of this.s.raids.slice()) {
      const alive = r.ids.map(id => g.unit(id)).filter((u): u is Unit => !!u && u.hp > 0);
      if (!alive.length) {
        this.s.raids.splice(this.s.raids.indexOf(r), 1);
        const loot = r.size * (r.sea ? 60 : 15);
        if (g.players[r.team]) g.players[r.team].res.gold += loot;
        g.story(r.team, r.sea ? `Piraci zatopieni! Z wraków wyłowiono skrzynie: ${loot} złota.` : `Najazd odparty! ${this.raidersName} uciekli, zostawiając łupy: ${loot} złota.`, -1, 'story');
        continue;
      }
      if (!r.retreat && (alive.length < r.size * 0.35 || t > r.until)) {
        r.retreat = true;
        g.command(this.team, { t: 'move', ids: alive.map(u => u.id), x: r.from[0], y: r.from[1] });
        g.story(r.team, r.sea ? 'Piraci odpływają na pełne morze!' : `${this.raidersName} wycofują się!`, -1, 'story');
      }
      if (r.retreat) {
        for (const u of alive) if (Math.hypot(u.x - r.from[0], u.y - r.from[1]) < 4) g.vanish(u);
        if (alive.every(u => u.order.k === 'idle')) for (const u of alive) g.vanish(u);
      } else {
        // bezczynni napastnicy idą na kolejny budynek celu
        const idle = alive.filter(u => u.order.k === 'idle');
        if (idle.length && r.sea) {
          // piraci: najbliższa łódź albo statek drużyny, potem jej przystań; nic nie zostało: odwrót
          const ships = g.units.filter(u => u.team === r.team && UNITS[u.type].ship && u.hp > 0);
          const tgt = ships.sort((a, b) => Math.hypot(a.x - idle[0].x, a.y - idle[0].y) - Math.hypot(b.x - idle[0].x, b.y - idle[0].y))[0];
          const port = g.buildings.find(b => b.team === r.team && b.kind === 'przystan');
          if (tgt) g.command(this.team, { t: 'attack', ids: idle.map(u => u.id), unit: tgt.id });
          else if (port) g.command(this.team, { t: 'attack', ids: idle.map(u => u.id), bld: port.id });
          else r.retreat = true;
        } else if (idle.length) {
          const b = g.buildings.filter(x => x.team === r.team).sort((a, b) => Math.hypot(a.x - idle[0].x, a.y - idle[0].y) - Math.hypot(b.x - idle[0].x, b.y - idle[0].y))[0];
          if (b) g.command(this.team, { t: 'amove', ids: idle.map(u => u.id), x: b.x, y: b.y + b.size });
          else r.retreat = true;
        }
      }
    }
  }

  /**
   * Piraci: okręty z morza na przystań i łodzie drużyny, która ma flotę. Zamiast co trzeciego najazdu,
   * gdy drużyna ma przystań, a w pobliżu jest otwarte morze.
   */
  private pirates(g: Game, team: number): boolean {
    const port = g.buildings.find(b => b.team === team && b.kind === 'przystan' && b.done);
    if (!port || this.rng.next() > 0.4) return false;
    const from = g.seaSpotNear(port.x + 1, port.y + 1, 28, 46);
    if (!from) return false;
    const done = this.s.count?.[team] ?? 0;
    const list: [UnitType, number][] = [['galera', Math.min(3, 1 + Math.floor(done / 2))]];
    if (done >= 4 && g.maxEpoch() >= 2) list.push(['okret', 1]);
    const units = g.spawnUnits(this.team, from[0], from[1], list);
    if (!units.length) return false;
    this.s.threat[team] = 0;
    this.s.count![team] = done + 1;
    this.s.raidAt[team] = g.time + (g.pace === 'umiarkowane' ? 200 : 450) + this.rng.next() * 120;
    this.s.raids.push({ team, ids: units.map(u => u.id), size: units.length, from, until: g.time + 220, retreat: false, sea: true });
    g.command(this.team, { t: 'amove', ids: units.map(u => u.id), x: port.x + 1, y: port.y + 1 });
    const home = g.homeOf(team) ?? [port.x, port.y];
    g.story(team, `Piraci! ${units.length === 1 ? 'Okręt' : `${units.length} okręty`} pod czarną banderą płyną ${compass(home[0] - from[0], home[1] - from[1])} na twoją przystań i łodzie. Galery i strzelcy na brzegu mogą ich odpędzić.`, -1, 'alert', from);
    return true;
  }

  private launchRaid(g: Game, team: number, m: ReturnType<Director['measure']>) {
    const home = g.homeOf(team);
    if (!home) return;
    (this.s.count ??= Array(g.players.length).fill(0));
    if (this.pirates(g, team)) return;
    const from = g.spotNear(home[0], home[1], 30, 42);
    if (!from) { this.s.raidAt[team] = g.time + 30; return; }
    const calm = g.pace !== 'umiarkowane';
    // siła najazdu: część własnego wojska, trochę za bogactwo i rozbudowę, i powoli z czasem od końca pokoju;
    // pierwsze najazdy są małe (4, 7, 10… jednostek), żeby było się czego nauczyć
    const since = Math.max(0, g.time - g.peaceUntil), done = (this.s.count ??= Array(g.players.length).fill(0))[team] ?? 0;
    const cap = Math.min(calm ? 16 : 26, (calm ? 4 : 6) + done * 3);
    const n = Math.max(3, Math.min(cap, Math.round((calm ? 0.45 : 0.65) * m.army + m.res / (calm ? 1500 : 900) + m.blds / (calm ? 10 : 6) + since / (calm ? 600 : 300))));
    // komputery bronią się gorzej od ludzi: łatwy dostaje połowę, pozostali 3/4 najazdu
    const bot = g.players[team].bot, k = bot === 'latwy' ? 0.5 : bot ? 0.75 : 1;
    // jeździec liczy się za półtorej piechura: konnica jest szybsza i silniejsza
    const list: [UnitType, number][] = this.raiderMix.map(([u, f]) => [u, Math.max(0, Math.round(n * k * f / (UNITS[u].mounted ? 1.5 : 1)))] as [UnitType, number]).filter(([, c]) => c > 0);
    const units = g.spawnUnits(this.team, from[0], from[1], list);
    if (!units.length) return;
    this.s.threat[team] = 0;
    this.s.count![team] = done + 1;
    this.s.raidAt[team] = g.time + (g.pace === 'umiarkowane' ? 180 + this.rng.next() * 60 : 420 + this.rng.next() * 180);
    this.s.raids.push({ team, ids: units.map(u => u.id), size: units.length, from, until: g.time + 240, retreat: false });
    const th = g.buildings.find(b => b.team === team && b.kind === 'townhall') ?? g.buildings.find(b => b.team === team);
    if (th) g.command(this.team, { t: 'amove', ids: units.map(u => u.id), x: th.x, y: th.y + th.size });
    g.story(team, `Zwiadowcy donoszą: ${units.length} ${this.raidersName === 'Waregowie' ? 'wojów Waregów' : 'jeźdźców Pieczyngów'} nadciąga ${compass(home[0] - from[0], home[1] - from[1])}! Skusiły ich bogactwa twojej osady.`, -1, 'alert', from);
  }

  // ---------- wydarzenia ----------

  private nextEvent(g: Game) {
    const t = g.time;
    this.s.eventAt = t + 200 + this.rng.next() * 120;
    const humans = g.players.map((_, i) => i).filter(i => g.contender(i) && !g.defeated[i] && g.active[i]);
    if (!humans.length) return;
    const pool: [EventKind, number][] = [['kometa', 1], ['zacmienie', 0.7], ['jarmark', 1], ['bohater', this.s.heroes < 3 ? 0.9 : 0], ['smok', t > Math.max(900, g.peaceUntil + 300) && g.pace !== 'brak' && this.s.dragon < 0 ? 0.5 : 0]];
    const choices = pool.filter(([k, w]) => w > 0 && !this.s.last.slice(-2).includes(k));
    const sum = choices.reduce((s, [, w]) => s + w, 0);
    let r = this.rng.next() * sum, kind: EventKind = choices[0][0];
    for (const [k, w] of choices) { if ((r -= w) <= 0) { kind = k; break; } }
    this.s.last.push(kind);
    if (this.s.last.length > 6) this.s.last.shift();
    const card = (team: number, title: string, text: string, options: Decision['options']) => {
      this.s.decisions.push({ id: this.s.nextId++, team, kind, title, text, options, until: t + 75 });
      g.story(team, `${title}. ${text}`, -1, 'story');
    };
    switch (kind) {
      case 'kometa':
        this.s.world.push({ kind, until: t + 90 });
        for (const team of humans) card(team, 'Kometa na niebie', 'Nad krainą przelatuje gwiazda z ognistym warkoczem. Lud szepcze o znakach: jedni wróżą klęskę, inni zwycięstwo.', [
          { label: 'Złóż ofiarę bogom', info: 'Natchnienie: atak +15% przez 3 minuty', cost: { food: 100, gold: 50 } },
          { label: 'Każ wróżbicie odczytać znak', info: 'odsłania kryjówki artefaktów', cost: { gold: 60 } },
          { label: 'Zlekceważ znak', info: 'lud może się przestraszyć (zbieranie −15% przez 2 minuty)' },
        ]);
        break;
      case 'zacmienie':
        this.s.world.push({ kind, until: t + 45 });
        for (const team of humans) card(team, 'Zaćmienie słońca', 'W samo południe słońce gaśnie, a ptaki milkną. Chłopi rzucają narzędzia i biegną do domów.', [
          { label: 'Kapłani uspokoją lud', info: 'praca idzie dalej', cost: { gold: 60 } },
          { label: 'Wykorzystaj ciemność', info: 'wojsko +20% ataku przez minutę, ale zbieranie −20% przez półtorej minuty' },
          { label: 'Przeczekaj', info: 'zbieranie −20% przez półtorej minuty' },
        ]);
        break;
      case 'jarmark':
        this.s.world.push({ kind, until: t + 150 });
        g.story(-1, 'Jarmark! Przez dwie i pół minuty targ handluje taniej (kupno −15%, sprzedaż +15%), a przedmioty dla bohatera są o 30% tańsze.', -1, 'story');
        break;
      case 'bohater': {
        const team = humans[Math.floor(this.rng.next() * humans.length)];
        const name = HEROES[(this.s.heroes + Math.floor(this.rng.next() * HEROES.length)) % HEROES.length];
        this.s.heroes++;
        card(team, `Wędrowny bohater: ${name}`, `Pod bramą zatrzymuje się ${name}, wojownik znany z pieśni wędrownych dziadów. Szuka pana godnego swojego miecza.`, [
          { label: 'Przyjmij go na służbę', info: 'bohater na 3. poziomie (albo dwóch doświadczonych rycerzy, jeśli masz już bohatera)', cost: { gold: 200 } },
          { label: 'Ugość go i wysłuchaj opowieści', info: 'odsłania kryjówki artefaktów; ludy niezależne +5', cost: { food: 60 } },
          { label: 'Odpraw go', info: 'pójdzie dalej' },
        ]);
        break;
      }
      case 'smok': this.spawnDragon(g); break;
    }
  }

  decide(g: Game, team: number, id: number, option: number) {
    const d = this.s.decisions.find(x => x.id === id && x.team === team);
    if (!d || !d.options[option]) return;
    const o = d.options[option];
    if (o.cost && !g.tryPay(team, o.cost)) return;
    this.s.decisions.splice(this.s.decisions.indexOf(d), 1);
    const t = g.time;
    const fx = (name: string, s: number, atk?: number, gather?: number) => { this.s.fx.push({ team, name, until: t + s, atk, gather }); g.applyMods(team); };
    switch (d.kind) {
      case 'obrzed': if (d.sk) this.rite(g, team, d.sk, option); break;
      case 'pielgrzymi': if (d.from !== undefined) g.legends?.hostPilgrims(g, d.from, team, option === 0); break;
      case 'kometa':
        if (option === 0) fx('Natchnienie', 180, 1.15);
        else if (option === 1) g.revealRelics(team);
        else if (this.rng.next() < 0.5) { fx('Niepokój', 120, undefined, 0.85); g.story(team, 'Lud widzi w komecie zły znak; praca idzie opornie.', -1); }
        break;
      case 'zacmienie':
        if (option === 1) { fx('Ciemność', 60, 1.2); fx('Strach', 90, undefined, 0.8); }
        else if (option === 2) fx('Strach', 90, undefined, 0.8);
        break;
      case 'bohater': {
        const home = g.homeOf(team);
        if (option === 0 && home) {
          if (!g.heroOf(team)) {
            const cls: UnitType = (['hwarrior', 'hmage', 'hhunter'] as UnitType[])[Math.floor(this.rng.next() * 3)];
            const [h] = g.spawnUnits(team, home[0], home[1], [[cls, 1]]);
            if (h) { h.xp = 7; g.levelHero(h); g.story(team, `${d.title.replace('Wędrowny bohater: ', '')} staje w twoich szeregach jako ${UNITS[cls].name} na ${h.lvl}. poziomie.`, -1, 'story', home); }
          } else {
            for (const k of g.spawnUnits(team, home[0], home[1], [['knight', 2]])) { k.xp = 5; k.rank = 2; k.maxHp = g.maxHpOf(k); k.hp = k.maxHp; }
            g.story(team, 'Bohater przyprowadza dwóch doświadczonych rycerzy.', -1, 'story', home);
          }
        } else if (option === 1) {
          g.revealRelics(team);
          if (g.nations) for (const N of g.nations.list) if (!N.gone) g.nations.change(g, N, team, 5, 'ugościłeś wędrownego bohatera', true);
        }
        break;
      }
    }
  }

  // ---------- smok ----------

  private spawnDragon(g: Game) {
    const team = g.beastTeam >= 0 ? g.beastTeam : this.team;
    const S = g.world.size;
    const p = g.spotNear(S / 2, S / 2, 0, S * 0.3);
    if (!p) return;
    const [d] = g.spawnUnits(team, p[0], p[1], [['smok', 1]]);
    if (!d) return;
    d.hx = p[0]; d.hy = p[1];
    this.s.dragon = d.id; this.s.dragonHit = -1;
    g.story(-1, 'Legendarny smok wypełzł z jaskini i krąży nad krainą! Pali osady najbogatszych. Kto go pokona, zdobędzie sławę, skarby i wdzięczność wszystkich ludów.', -1, 'alert', p);
  }

  private updateDragon(g: Game) {
    if (this.s.dragon < 0) return;
    const d = g.unit(this.s.dragon);
    if (!d) return;
    if (d.order.k !== 'idle' || g.steps % (30 * 20) || (g.wilds && !g.wilds.isResting(d.id))) return;
    // leci na najbardziej kuszącą osadę
    let best = -1, bl = -1;
    for (let t = 0; t < g.players.length; t++) if (g.contender(t) && !g.defeated[t]) { const l = this.measure(g, t).lure; if (l > bl) { bl = l; best = t; } }
    const home = best >= 0 ? g.homeOf(best) : null;
    if (!home) return;
    // lot nad osadę i powrót do legowiska (w powietrzu sięgają go tylko strzelcy i czary)
    if (g.wilds) { g.wilds.raid(g, d, best); return; }
    d.hx = home[0]; d.hy = home[1];
    g.command(d.team, { t: 'amove', ids: [d.id], x: home[0], y: home[1] });
    g.story(best, `Smok leci na twoją osadę ${compass(home[0] - d.x, home[1] - d.y)}!`, -1, 'alert', [Math.floor(d.x), Math.floor(d.y)]);
  }

  /** Ktoś zranił smoka. */
  hit(u: Unit, attacker: number) { if (u.id === this.s.dragon) this.s.dragonHit = attacker; }

  unitDied(g: Game, u: Unit) {
    if (u.id !== this.s.dragon) return;
    this.s.dragon = -2;
    const by = this.s.dragonHit;
    g.loot.push({ id: g.newId(), kind: 'pierscien', x: Math.floor(u.x), y: Math.floor(u.y) });
    if (by >= 0 && g.contender(by)) {
      g.players[by].res.gold += 500;
      if (g.nations) for (const N of g.nations.list) if (!N.gone) g.nations.change(g, N, by, 15, 'pokonałeś smoka', true);
      g.story(-1, `${g.names[by]} pokonał legendarnego smoka! Pieśni o tym czynie poniosą się po krainie (+500 złota, ludy niezależne +15; w legowisku został Pierścień Życia).`, -1, 'alert', [Math.floor(u.x), Math.floor(u.y)]);
    } else g.story(-1, 'Smok padł. W miejscu jego upadku lśni Pierścień Życia.', -1, 'story', [Math.floor(u.x), Math.floor(u.y)]);
  }
}

// ---------- widok dla interfejsu ----------

export interface DirectorView {
  decisions: Decision[];
  /** Wydarzenia na mapie: rodzaj i sekundy do końca. */
  world: { kind: EventKind; left: number }[];
  /** Moje skutki czasowe: nazwa, sekundy do końca, mnożniki. */
  fx: { name: string; left: number; atk?: number; gather?: number }[];
}
export function directorView(g: Game, team: number): DirectorView {
  const D = g.director;
  if (!D) return { decisions: [], world: [], fx: [] };
  const t = g.time;
  return {
    decisions: D.s.decisions.filter(d => d.team === team),
    world: D.s.world.filter(w => w.until > t).map(w => ({ kind: w.kind, left: Math.ceil((w.until - t) / 5) * 5 })),
    fx: D.s.fx.filter(f => f.team === team && f.until > t).map(f => ({ name: f.name, left: Math.ceil((f.until - t) / 5) * 5, atk: f.atk, gather: f.gather })),
  };
}
