// Komputerowy przeciwnik do Podboju i Bitwy. Gra uczciwie: wydaje te same komendy co człowiek
// (zbieranie, budowa, szkolenie, badania, targ, czary bohatera, ataki). Poziom trudności zmienia tempo
// decyzji, liczbę chłopów, wielkość i porę ataków. Stan jest zwykłym obiektem, więc trafia do zapisu gry.
import type { Building, Game, Unit } from './game';
import {
  BUILDINGS, BuildingKind, Cost, FACTION_LIST, FACTION_UNIQUE, OBJECT_RES, RARE_LIST, RES_LIST, Res, TechCost, SPELLS, TECHS, TECH_LIST, TRADE_RES, TechId, TradeRes, UNITS, UnitType, buyPrice, canCapture, soldierLike, volleyable, repairCostOf, sellPrice,
  TROPHIES, TrophyId,
} from './rules';
import { DESTS, SCHOLARS_COST, isHeld } from './places';
import { tradePorts } from './trade';
import { PATRONS, PatronId, patronsOf } from './patrons';
import { freeTilesAround } from './pathfinding';
import { NAVAL } from './world';
import { Rng } from './rng';
import { O } from './terrain';
import { BOT_PATH_ORDER, ERA_TECHS, NEEDS, PATH_LIST, epochOf, eraMust, eraNeeds, pathCap, techNeeds } from './dev';

export type Difficulty = 'latwy' | 'sredni' | 'trudny';
export const DIFFICULTY_LIST: Difficulty[] = ['latwy', 'sredni', 'trudny'];
export const DIFFICULTY_NAMES: Record<Difficulty, string> = { latwy: 'Łatwy', sredni: 'Średni', trudny: 'Trudny' };
export const DIFFICULTY_INFO: Record<Difficulty, string> = {
  latwy: 'Powolny: mała osada, rzadkie i małe ataki',
  sredni: 'Rozsądny rywal: bohater, badania, regularne ataki',
  trudny: 'Szybka gospodarka, dwie koszary, silne ataki. Nikt nie atakuje przed końcem czasu pokoju',
};
export const BOT_NAMES = ['Baron Bolko', 'Hrabina Wanda', 'Książę Lestek', 'Wojewoda Dobek', 'Margrabina Jagna', 'Kasztelan Radek', 'Księżna Świętosława'];

interface Profile {
  /** Co ile sekund komputer podejmuje decyzje. */
  think: number;
  workers: number;
  /** Pierwszy atak (s), wielkość pierwszej fali i przyrost kolejnych. */
  firstAttack: number;
  wave: number;
  waveGrow: number;
  /** Od tej chwili atakuje bez przerwy wszystkim, co ma (mecz ma trwać 15–20 minut). */
  allIn: number;
  barracks: number;
  stable: boolean;
  techs: boolean;
  hero: boolean;
  market: boolean;
}
const PROFILES: Record<Difficulty, Profile> = {
  latwy: { think: 2.5, workers: 14, firstAttack: 540, wave: 7, waveGrow: 3, allIn: 1080, barracks: 1, stable: false, techs: false, hero: false, market: false },
  sredni: { think: 1.5, workers: 22, firstAttack: 420, wave: 10, waveGrow: 4, allIn: 900, barracks: 1, stable: true, techs: true, hero: true, market: true },
  trudny: { think: 0.7, workers: 40, firstAttack: 320, wave: 12, waveGrow: 5, allIn: 780, barracks: 2, stable: true, techs: true, hero: true, market: true },
};
const TECH_ORDER: TechId[] = ['narzedzia', 'ostrza1', 'pancerz1', 'belty', 'plonace', 'gwardia', 'cz_ogien', 'cz_leczenie', 'taczki', 'ostrza2', 'pancerz2', 'ciezkajazda', 'podkowy', 'kacina', 'dziesiecina', 'd_rycerska', 'd_piechota', 'd_strzelcy', 'druzyna', 'bialykon', 'relikwie', 'skryptorium', 'medycyna', 'murarstwo', 'd_gospodarna', 'd_obronna', 'd_wojenna', 'hodowla', 'pila2', 'nawadnianie', 'hodowla_koni', 'inzynieria', 'machikuly', 'nauka', 'hart_ciala', 'bohaterstwo', 'okute_tarany', 'strzelnice', 'kolowrot', 'desant'];
// 0.59/0.60: tanie ulepszenia gospodarcze z budynków (jak w Tzarze: najpierw piła i płodozmian); reszta po gwardii,
// żeby nie przejadać surowców na epokę (runda 11: średni komputer wchodził do Księstwa 4 minuty później)
TECH_ORDER.splice(1, 0, 'pila', 'plodozmian', 'g_zloto');
TECH_ORDER.splice(TECH_ORDER.indexOf('gwardia') + 1, 0, 'feudalizm', 'sztuka_jazdy', 'musztra', 'architektura', 'g_kamien', 'g_zelazo', 'sieci');
TECH_ORDER.splice(TECH_ORDER.indexOf('pancerz2'), 0, 'kolczuga');
/** Przed Księstwem komputer bada z nowych ulepszeń tylko te najtańsze (reszta czeka na epokę 2). */
const LATE_ECON = new Set<TechId>(['feudalizm', 'sztuka_jazdy', 'musztra', 'architektura', 'g_kamien', 'g_zelazo', 'sieci']);
/** Namiestnik za nieobecnego gracza bada tylko tanią gospodarkę (nie wydaje skarbca na wojsko i doktryny). */
const KEEPER_TECHS = new Set<TechId>(['narzedzia', 'taczki', 'pila', 'plodozmian', 'g_zloto', 'kronika', 'pismo', 'szlak_solny']);
// 0.53: badania frakcji (każdy komputer bada tylko swoje): gospodarcze wcześnie, jednostki wyjątkowej po Księstwie
TECH_ORDER.splice(2, 0, 'f_cechy', 'f_tarasy', 'f_karawany', 'f_zywica', 'f_sztolnie', 'f_kadluby');
TECH_ORDER.splice(TECH_ORDER.indexOf('druzyna'), 0, 'f_kopia', 'f_cienie', 'f_alchemia', 'f_korzenie', 'f_kowadlo', 'f_odyn');
// 0.62: Biblioteka (kronika i pismo zaraz po płuczce: szybsze księgi i badania), potem nowe drzewo
TECH_ORDER.splice(TECH_ORDER.indexOf('g_zloto') + 1, 0, 'kronika', 'pismo');
TECH_ORDER.push('piki', 'strzemiona', 'wedzarnie', 'stocznia', 'blanki', 'kuta_stal', 'cieciwy', 'narzedzia2', 'wozy', 'geometria', 'pawezy', 'dlugi_luk', 'zaciag', 'pospolite',
  'musztra2', 'groty', 'kropierze', 'mury2', 'balistyka', 'gosciniec', 'kasztele', 'prawo', 'f_astrolabium', 'uniwersytet', 'metalurgia', 'mechanika', 'tartak', 'szyb', 'kusze_korba',
  'stal_tyglowa', 'zbroja_got', 'gwardia_krol', 'husaria');
// 0.63: reszta drzewa (Szlak solny wysoko: przyspiesza epoki); cztery zwieńczające na końcu (bez trofeum są pomijane)
TECH_ORDER.push('pasterze', 'kupcy', 'zwiad', 'choragiew', 'solenie', 'szlak_solny', 'mlyn', 'stadnina', 'podatki', 'mennica', 'kantor', 'poselstwa', 'lawety',
  'taktyka', 'piesni', 'studnia_many', 'cz_tarcza', 'kartografia', 'kompas', 'trojpolowka', 'f_serce', 'f_kuznia', 'f_zakon', 'f_saga', 'f_proch', 'wiece', 'katedra',
  'runy2', 'sztab', 'poczet', 'kasztelanie', 'weterani', 'sejm', 'insygnia', 'prawo_gornicze', 'swietowit', 'kanonizacja', 'anatomia', 'filozofia', 'drukarnia',
  'cz_grom', 'zbroje_smocze', 'mury_olbrz', 'kartografia2', 'pieczec');
/**
 * 0.63: trudny w Królestwie (po Uniwersytecie) najpierw bada te 16 badań (66 ksiąg i 4 sole; Prawo spisane otwiera Statut),
 * a dopiero potem zbiera na Koronę: rezerwa
 * ksiąg i soli na epokę ich nie dotyczy, póki któreś jest dostępne (czekanie na księgi zamienia się w badanie).
 */
export const KINGDOM_FIRST: TechId[] = ['metalurgia', 'mechanika', 'destylacja', 'astronomia', 'prawo', 'statut', 'mury2', 'balistyka', 'tartak', 'szyb', 'kusze_korba', 'przeciwwaga', 'ksiegi_zaklec', 'ogien_grecki', 'bastei', 'trojpolowka'];
/** 0.63: trofea do zdobycia wyprawą (kolejność) i Wyprawą uczonych (kolejność). */
const TROPHY_EXPEDITION: TrophyId[] = ['mapy', 'kamien', 'kostur', 'luska'];
const TROPHY_SCHOLARS: TrophyId[] = ['luska', 'kamien', 'kostur', 'mapy'];
/** 0.62: wybory albo–albo komputera: deterministycznie ze składu armii, a przy remisie z drużyny i frakcji (runda 12: wcześniej
 *  zawsze Zaciąg i Pawęże). 0.63: w_skarb → mennica, w_twierdza → bastei. */
const CHOICE: Partial<Record<string, TechId>> = { w_skarb: 'mennica', w_twierdza: 'bastei' };
/** 0.68: jak długo (s) i w jakim promieniu (kafelki) komputer omija miejsce, gdzie neutralni zabili mu chłopa. */
const DANGER_TIME = 300, DANGER_R = 10;
/** Do której epoki komputer dochodzi na danym poziomie trudności. */
const MAX_ERA: Record<Difficulty, number> = { latwy: 1, sredni: 3, trudny: 4 };

export interface BotState {
  rng: number;
  /** Cele chwilowo nieosiągalne (drużyna → do kiedy); w stanie, żeby zapis gry odtwarzał decyzje. */
  noReach?: Record<number, number>;
  /** Porty, do których kupiec nie dopłynie. */
  badPorts?: number[];
  next: number;
  /** Czy przy osadzie jest woda z rybami (liczone raz). */
  coast?: boolean;
  /** Kiedy najwcześniej ruszy kolejna fala i ile już ich było. */
  attackAt: number;
  /** Jednostki wysłane w bieżącej fali (od wersji 0.10; bez tego idzie cała armia). */
  sent?: number[];
  waves: number;
  /** Drużyna, na którą idzie atak (−1: brak ataku). */
  target: number;
  /** Ostatnia rozmowa z targiem i przegląd chłopów. */
  tradeAt: number;
  balanceAt: number;
  /** Przygody (od wersji 0.13): kiedy następny przegląd i oddział wysłany na miejsce albo po skarb. */
  advAt?: number;
  /** Misje (od wersji 0.19): oddział na złoże albo po artefakt, kiedy następny przegląd. */
  mis?: number[];
  misAt?: number;
  raid?: number[];
  /** Cel za wodą: potrzebna przystań i kogi (od wersji 0.28). */
  needSea?: boolean;
  /** Desant w toku: kogi, wojsko, cel i etap (załadunek, rejs). */
  sea?: { ships: number[]; ids: number[]; tx: number; ty: number; phase: 'load' | 'sail'; until: number };
  /** Korona (od 0.45): marszałek ziem — kiedy następny przegląd i planowana warownia [x, y, od kiedy]. */
  mAt?: number;
  mSite?: [number, number, number];
  /** Miejsca mocy (od 0.46): kiedy następny przegląd. */
  shAt?: number;
  /** 0.68: niebezpieczne miejsca [x, y, do kiedy]: tu bestie, Nawia albo najeźdźcy zabili naszego chłopa. */
  danger?: [number, number, number][];
  /** 0.63: żupy: kiedy następny przegląd, oddział przy żupie, żupa celu fali (od kiedy) i żupa pominięta. */
  zuAt?: number;
  zu?: number[];
  zuSq?: number;
  zuId?: number;
  zuSince?: number;
  zuSkip?: number;
  /** 0.63: kiedy komputer wszedł w Koronę (Wyprawa uczonych po 5 min). */
  crownAt?: number;
}

/** Komputer w Koronie przestaje rozbudowywać łańcuch po zajęciu tej części ziem. */
export const MARSHAL_CAP = 0.15;

export class SkirmishAI {
  private s: BotState;
  private rng: Rng;
  readonly p: Profile;

  /** Namiestnik: zarządza osadą nieobecnego gracza (gospodarka i obrona, bez ataków i wielkich decyzji). */
  keeper = false;
  /** Namiestnik w Koronie: bada też kolejne epoki (świat żyje tygodniami; bez tego ród nieobecnego zastyga). */
  grow = false;
  constructor(readonly team: number, readonly diff: Difficulty, seed: number) {
    this.p = PROFILES[diff];
    this.rng = new Rng((seed ^ Math.imul(team + 1, 0x5bd1e995)) >>> 0);
    this.s = { rng: this.rng.state, next: 1 + team * 0.37, attackAt: this.p.firstAttack, waves: 0, target: -1, tradeAt: 0, balanceAt: 0 };
  }

  /**
   * 0.68: chłop zginął od neutralnych (bestie, Nawia, najeźdźcy): na 5 minut omijamy to miejsce. Wcześniej komputer
   * słał tam kolejnych chłopów (w turnieju frakcji ginęło ich po 30–40 w jednym miejscu, co rozstrzygało partie
   * bardziej niż frakcje). Zabici przez rywala się nie liczą (tam broni wojsko).
   */
  lost(g: Game, u: Unit) {
    if (!UNITS[u.type].gatherer || (u.by !== undefined && g.contender(u.by))) return;
    const t = g.time, list = (this.s.danger ??= []).filter(d => d[2] > t);
    const at: [number, number][] = [[Math.round(u.x), Math.round(u.y)]];
    if (u.order.k === 'gather' && u.order.farm === undefined && Math.hypot(u.order.x - u.x, u.order.y - u.y) > 6) at.push([u.order.x, u.order.y]);
    for (const [x, y] of at) {
      const near = list.find(d => Math.hypot(d[0] - x, d[1] - y) < 5);
      if (near) near[2] = t + DANGER_TIME; else list.push([x, y, t + DANGER_TIME]);
    }
    this.s.danger = list.slice(-16);
  }
  /** 0.68: czy chłopi komputera mają tu nie chodzić (świeże miejsce śmierci, Nawia przy żywej nekropolii). */
  unsafe(g: Game, x: number, y: number): boolean {
    if (g.nawia?.alive && g.world.gen.inNawia(x, y, 6)) return true;
    const t = g.time;
    return !!this.s.danger?.some(d => d[2] > t && (d[0] - x) ** 2 + (d[1] - y) ** 2 < DANGER_R * DANGER_R);
  }
  /** 0.68: droga od osady do złoża przechodzi przez świeże miejsce śmierci (próbki co 3 kafelki). */
  private unsafeWay(g: Game, x0: number, y0: number, x1: number, y1: number): boolean {
    const t = g.time, ds = this.s.danger?.filter(d => d[2] > t);
    if (!ds?.length) return false;
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 3);
    for (let i = 1; i < n; i++) {
      const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
      if (ds.some(d => (d[0] - x) ** 2 + (d[1] - y) ** 2 < 25)) return true;
    }
    return false;
  }

  /** Najwyższa epoka: z poziomu trudności; namiestnik w Koronie (grow) prowadzi ród aż do Korony. */
  get maxEra(): number { return this.keeper && this.grow ? 4 : MAX_ERA[this.diff]; }

  save(): BotState { return { ...this.s, rng: this.rng.state }; }
  /** Na kogo idzie atak (−1: nikt) i kiedy najwcześniej ruszy fala. */
  get targetTeam(): number { return this.s.target; }
  get nextAttack(): number { return this.s.attackAt; }
  /** Czas pokoju na start: pierwszy atak nie wcześniej. */
  delay(t: number) { this.s.attackAt = Math.max(this.s.attackAt, t); }
  load(st: BotState) { this.s = { ...st }; this.rng.state = st.rng >>> 0; }

  tick(g: Game) {
    if (g.time < this.s.next) return;
    this.s.next = g.time + this.p.think;
    const me = this.team;
    const mine = g.units.filter(u => u.team === me && u.hp > 0);
    const blds = g.buildings.filter(b => b.team === me);
    const peasants = mine.filter(u => UNITS[u.type].gatherer);
    const king = mine.find(u => u.type === 'king');
    // flota osobno: lądowe fale nie ciągną za sobą łodzi rybackich ani okrętów
    const army = mine.filter(u => !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].ship && u.type !== 'king' && u.life <= 0);
    const th = blds.find(b => b.kind === 'townhall' && b.done) ?? blds.find(b => b.kind === 'townhall');
    const home: [number, number] = th ? [th.x + 1.5, th.y + 1.5] : king ? [king.x, king.y] : peasants[0] ? [peasants[0].x, peasants[0].y] : army[0] ? [army[0].x, army[0].y] : g.spawns[me];
    const battle = g.mode === 'bitwa';
    // raz na początku: czy do któregoś rywala da się dojść lądem (jeśli nie, flota od razu w planie)
    if (this.s.needSea === undefined && g.time > 60 && !battle) {
      const foes = g.players.map((_, t) => t).filter(t => t !== me && g.contender(t) && !g.friends(t, me) && g.spawns[t]);
      this.s.needSea = foes.length > 0 && !foes.some(t => g.landReach(home, [g.spawns[t][0] + 2, g.spawns[t][1] + 4]));
    }
    const saving = battle ? {} : this.economy(g, home, th, peasants, blds, army.length);
    this.military(g, home, blds, army, battle, saving);
    if (!battle) this.repairs(g, blds, peasants);
    if (!battle) this.navy(g, home, mine, blds);
    if (!this.keeper && this.diff !== 'latwy') this.captures(g, army);
    if (!battle && !this.keeper) this.adventures(g, home, army, peasants);
    if (!battle && !this.keeper) this.missions(g, home, army);
    // krucjata: zamożny komputer ze świątynią ogłasza ją przeciw celowi swoich wypraw
    if (!battle && !this.keeper && this.diff !== 'latwy' && g.legends && g.time > 1200 && !g.legends.active(me) && this.rng.next() < 0.004) {
      const P = g.players[me];
      if (P.res.gold > 700 && P.res.food > 500 && epochOf(P) >= 2 && blds.some(b => b.kind === 'swiatynia' && b.done)) {
        const target = this.s.target >= 0 ? this.s.target : this.pickTarget(g, home);
        if (target >= 0) g.command(me, { t: 'crusade', target });
      }
    }
    const hero = army.find(u => u.lvl > 0);
    if (hero) this.heroSpells(g, hero);
    if (!battle) this.patron(g, home, army, blds);
    if (!battle && g.war?.rules) this.marshal(g, home, army, peasants, blds);
    if (!battle && !this.keeper && this.diff !== 'latwy') this.shrines(g, home, army);
    if (!battle) this.salt(g, home, army);
  }

  /** 0.63: czy trudnemu w Królestwie zostało jakieś dostępne badanie z KINGDOM_FIRST (po Uniwersytecie). */
  private kingdomFirstLeft(g: Game, era: number, blds: Building[]): boolean {
    const P = g.players[this.team];
    if (era !== 3 || this.maxEra < 4 || this.keeper || !P.techs.includes('uniwersytet')) return false;
    return KINGDOM_FIRST.some(x => this.techAvail(g, x, era, blds));
  }
  /** Badanie dostępne teraz (nie zbadane i nie w toku, łańcuch, epoka, frakcja, wiara, grupa albo–albo, wymagania krzyżowe). */
  private techAvail(g: Game, x: TechId, era: number, blds: Building[]): boolean {
    const P = g.players[this.team], d = TECHS[x], me = this.team;
    return !P.techs.includes(x) && !blds.some(b => b.research === x) && (!d.req || P.techs.includes(d.req)) && (d.epoch ?? 0) <= era && (!d.faction || d.faction === P.faction)
      && (!d.faith || d.faith === P.faith) && (!d.group || !TECH_LIST.some(y => TECHS[y].group === d.group && (P.techs.includes(y) || blds.some(b => b.research === y)))) && techNeeds(g, me, x).every(n => n.ok);
  }

  /** Żołnierze, których nie wolno zabierać do fal ani zawracać na zbiórkę (oddział przy żupie). */
  private held(): Set<number> { return new Set(this.s.zu ?? []); }

  /**
   * 0.63: żupy solne. Przegląd co 60–90 s (bez soli na następną epokę i bez dochodu: co 30 s), od 6. minuty i Grodu:
   * oddział 3–4 zajmuje własną bliską żupę, gdy jest niczyja; cudzą odbija połowa armii (nie namiestnik).
   * Trudny w Królestwie wysyła też oddział na najbliższą niczyją bogatą żupę.
   */
  private salt(g: Game, home: [number, number], army: Unit[]) {
    const PL = g.places, me = this.team, P = g.players[me];
    // (namiestnik także w Osadzie: w Podboju bez `grow` nie bada epok, a żupa jest bez walki)
    if (!PL || g.time < 360 || (epochOf(P) < 1 && !this.keeper) || g.time < (this.s.zuAt ?? 0)) return;
    const era = epochOf(P), next = era + 1;
    const need = next <= this.maxEra && (!this.keeper || this.grow || next <= 1) ? TECHS[ERA_TECHS[era]]?.cost.sol ?? 0 : 0;
    const poor = need > P.rare.sol && PL.saltRate(g, me) === 0;
    this.s.zuAt = g.time + (poor ? 30 : 60 + this.rng.next() * 30);
    // oddział przy żupie: zwolniony, gdy żupa już nasza
    const squad = (this.s.zu ?? []).map(id => g.unit(id)).filter((u): u is Unit => !!u && u.hp > 0);
    const target = squad.length ? PL.s.sites.find(s => s.id === this.s.zuSq) : undefined;
    if (!squad.length || !target || target.owner === me) this.s.zu = [];
    else if (squad.length && target) {
      const idle = squad.filter(u => u.order.k === 'idle' && Math.hypot(u.x - target.x - 0.5, u.y - target.y - 0.5) > 3);
      if (idle.length) g.command(me, { t: 'amove', ids: idle.map(u => u.id), x: target.x + 1, y: target.y + 1 });
      return;
    }
    if (g.underAttack(me)) return;
    const busy = new Set([...(this.s.target >= 0 ? this.s.sent ?? [] : []), ...(this.s.raid ?? []), ...(this.s.mis ?? [])]);
    const free = army.filter(u => !busy.has(u.id) && !u.lvl && (canCapture(u.type) || u.type === 'kaplan' || u.type === 'mnich') && u.order.k !== 'attack');
    const send = (site: { id: number; x: number; y: number }, n: number) => {
      const holy = free.filter(u => u.type === 'kaplan' || u.type === 'mnich' || u.type === 'woj');
      const rest = free.filter(u => !holy.includes(u) && canCapture(u.type)).sort((a, b) => Math.hypot(a.x - site.x, a.y - site.y) - Math.hypot(b.x - site.x, b.y - site.y));
      const go = [...holy.slice(0, 2), ...rest].slice(0, n);
      if (go.length < 2 || !go.some(u => canCapture(u.type))) return false;
      this.s.zu = go.map(u => u.id); this.s.zuSq = site.id;
      g.command(me, { t: 'amove', ids: this.s.zu, x: site.x + 1, y: site.y + 1 });
      return true;
    };
    const own = PL.s.sites.find(s => s.kind === 'zupa' && s.home === me);
    if (own && own.owner !== me && g.landReach(home, [own.x, own.y])) {
      if ((own.owner ?? -1) < 0) { if (army.length >= 3 && send(own, 4)) return; }
      else if (!this.keeper && !g.friends(own.owner!, me) && army.length >= this.p.wave / 2) {
        // odbicie własnej żupy: połowa armii
        if (send(own, Math.max(4, Math.ceil(army.length / 2)))) return;
      }
    }
    if (this.diff === 'trudny' && !this.keeper && era >= 3 && army.length >= 10) {
      const rich = PL.s.sites.filter(s => s.kind === 'zupa' && s.rich && (s.owner ?? -1) < 0 && g.landReach(home, [s.x, s.y]))
        .sort((a, b) => Math.hypot(a.x - home[0], a.y - home[1]) - Math.hypot(b.x - home[0], b.y - home[1]))[0];
      if (rich) send(rich, 5);
    }
  }

  /** Miejsca mocy: oddział (z kapłanem lub wojem, jeśli są) zajmuje najbliższy gaj albo kapliczkę, które nie są nasze. */
  private shrines(g: Game, home: [number, number], army: Unit[]) {
    if (g.time < (this.s.shAt ?? 600) || !g.places) return;
    this.s.shAt = g.time + 90 + this.rng.next() * 60;
    const me = this.team;
    if (army.length < 8 || g.underAttack(me)) return;
    const mine = g.places.s.sites.filter(s => (s.kind === 'gaj' || s.kind === 'kapliczka') && s.owner === me).length;
    if (mine >= 3) return;
    const site = g.places.s.sites.filter(s => (s.kind === 'gaj' || s.kind === 'kapliczka') && (s.owner ?? -1) !== me && ((s.owner ?? -1) < 0 || !g.friends(s.owner!, me))
      && Math.hypot(s.x - home[0], s.y - home[1]) < 70 && g.landReach(home, [s.x, s.y + 2]))
      .sort((a, b) => Math.hypot(a.x - home[0], a.y - home[1]) - Math.hypot(b.x - home[0], b.y - home[1]))[0];
    if (!site) return;
    const holy = army.filter(u => u.type === 'kaplan' || u.type === 'mnich' || u.type === 'woj');
    const go = [...holy, ...army.filter(u => !holy.includes(u) && !u.lvl)].slice(0, 5).map(u => u.id);
    if (go.length) g.command(me, { t: 'amove', ids: go, x: site.x + 1, y: site.y + 1 });
  }

  /**
   * Marszałek ziem (Korona): komputer buduje łańcuch warowni od stolicy na ziemie niczyje albo słabo trzymane,
   * z eskortą, do sufitu 15% ziem (koronę mają zdobywać ludzie). Namiestnik nieobecnego gracza nie rozbudowuje łańcucha.
   */
  private marshal(g: Game, home: [number, number], army: Unit[], peasants: Unit[], blds: Building[]) {
    const W = g.war!, me = this.team, R = W.rules!;
    if (g.time < (this.s.mAt ?? 0)) return;
    this.s.mAt = g.time + 45 + this.rng.next() * 30;
    if (this.keeper || this.diff === 'latwy') return;
    // trwająca budowa: warownia stoi albo plac się zestarzał
    if (this.s.mSite) {
      const [x, y, since] = this.s.mSite;
      const b = blds.find(b => b.kind === 'warownia' && Math.abs(b.x - x) <= 1 && Math.abs(b.y - y) <= 1);
      if (b?.done || g.time - since > 600 || (!b && g.time - since > 120)) this.s.mSite = undefined;
      else return;
    }
    const P = g.players[me], v = W.view(g, me);
    const own = v.own.find(([t]) => t === me)?.[1] ?? 0;
    if (own >= Math.ceil(v.total * MARSHAL_CAP)) return;
    // liczą się tylko ogniwa w łańcuchu (luźne warownie po przerwaniu łańcucha nie blokują odbudowy)
    const warownie = Math.max(0, W.chainAnchors(me).length - 1);
    const limit = Math.min(this.diff === 'trudny' ? 6 : 4, 1 + Math.floor(g.time / 1200));
    if (warownie >= limit || blds.filter(b => b.kind === 'warownia' || b.kind === 'forteca').length >= limit * 2 || epochOf(P) < (BUILDINGS.warownia.epoch ?? 1) || army.length < 6 || g.underAttack(me)) return;
    if (!this.afford(g, BUILDINGS.warownia.cost, { wood: 200, stone: 150, gold: 100, food: 200 })) return;
    const anchors = W.chainAnchors(me);
    if (!anchors.length) return;
    const hop = R.reach * 3, { ids, at } = W.landPoints(g), owner = v.reg ?? [];
    // cudze kotwice (grody, warownie, fortece) blisko celu wykluczają go: nie budujemy pod nosem rywala
    const foreign = g.buildings.filter(b => b.team !== me && b.hp > 0 && (b.kind === 'townhall' || b.kind === 'warownia' || b.kind === 'forteca') && !g.friends(b.team, me));
    let best: [number, number, number] | null = null;
    for (const id of ids) {
      if (owner[id] === me) continue;
      const c = at[id];
      let d = Infinity, from: [number, number] = c;
      for (const a of anchors) { const k = Math.hypot(a[0] - c[0], a[1] - c[1]); if (k < d) { d = k; from = a; } }
      if (d < 20 || d > hop + 30 || foreign.some(b => Math.hypot(b.x - c[0], b.y - c[1]) < 25)) continue;
      if (g.nawia?.alive && g.world.gen.realm.regionAt(c[0], c[1]).kind === 'nawia') continue;
      const score = (owner[id] < 0 ? 3 : 1) - d / 40 + this.rng.next() * 0.3;
      // punkt budowy: na linii od kotwicy, nie dalej niż skok łańcucha (z zapasem na szukanie miejsca)
      const k = Math.min(1, (hop - 14) / d), px = from[0] + (c[0] - from[0]) * k, py = from[1] + (c[1] - from[1]) * k;
      if (!best || score > best[2]) best = [px, py, score];
    }
    if (!best) return;
    const spot = this.findSpot(g, 'warownia', [best[0], best[1]], 0);
    if (!spot || !anchors.some(a => Math.hypot(a[0] - spot[0] - 1.5, a[1] - spot[1] - 1.5) <= hop - 1)) return;
    if (!g.landReach(home, spot)) return;
    const ids2 = peasants.filter(u => u.order.k !== 'build' && u.order.k !== 'garrison').sort((a, b) => Math.hypot(a.x - spot[0], a.y - spot[1]) - Math.hypot(b.x - spot[0], b.y - spot[1])).slice(0, 3).map(u => u.id);
    if (!ids2.length) return;
    g.command(me, { t: 'build', ids: ids2, kind: 'warownia', x: spot[0], y: spot[1] });
    // eskorta: część wojska stoi przy budowie
    const esc = army.filter(u => !u.lvl).slice(0, Math.max(3, Math.floor(army.length * 0.3))).map(u => u.id);
    if (esc.length) g.command(me, { t: 'amove', ids: esc, x: spot[0] + 1, y: spot[1] + 4 });
    this.s.mSite = [spot[0], spot[1], g.time];
  }

  /** Patron: wybór po wierze i użycie mocy w sytuacji, do której pasuje (bitwa, ranni, pożar, spokój). */
  private patron(g: Game, home: [number, number], army: Unit[], blds: Building[]) {
    const me = this.team, P = g.players[me];
    if (!P.faith || !blds.some(b => b.kind === 'swiatynia' && b.done)) return;
    if (!P.patron) {
      if (this.keeper) return;
      // wybór z wagami: moce bitewne częściej (wcześniej czysty los: np. Jerzy w wojnie z ludźmi)
      const W: Partial<Record<PatronId, number>> = { perun: 35, swarog: 35, mokosza: 15, weles: 15, jerzy: 35, wojciech: 30, kinga: 20, florian: 15 };
      const list = patronsOf(P.faith);
      let r = this.rng.next() * list.reduce((a, p) => a + (W[p] ?? 10), 0), pick = list[0];
      for (const p of list) { r -= W[p] ?? 10; if (r <= 0) { pick = p; break; } }
      g.command(me, { t: 'patron', id: pick });
      return;
    }
    if (g.time < (P.patronAt ?? 0) || P.strike) return;
    const id = P.patron;
    const cx = army.length ? army.reduce((a, u) => a + u.x, 0) / army.length : home[0], cy = army.length ? army.reduce((a, u) => a + u.y, 0) / army.length : home[1];
    // wrogowie przy wojsku albo przy osadzie (bez rozejmu, bez zwierząt)
    const foes: Unit[] = [];
    for (const [x, y] of [[cx, cy], home] as [number, number][]) for (const v of g.unitsNear(x, y, 14)) {
      if (v.hp <= 0 || !g.isEnemy(v.team, me) || g.truce(v.team, me) || UNITS[v.type].animal || foes.includes(v)) continue;
      if (Math.hypot(v.x - x, v.y - y) <= 14) foes.push(v);
    }
    /** Najlepszy punkt: wróg, wokół którego w promieniu r jest najwięcej wrogów. */
    const best = (list: Unit[], r: number): [number, number, number] => {
      let top: [number, number, number] = [0, 0, 0];
      for (const u of list.slice(0, 40)) {
        const n = list.reduce((a, v) => a + (Math.hypot(v.x - u.x, v.y - u.y) <= r ? 1 : 0), 0);
        if (n > top[2]) top = [Math.floor(u.x), Math.floor(u.y), n];
      }
      return top;
    };
    // walka: wrogowie blisko naszego wojska albo osady
    const clash = foes.filter(v => army.some(u => Math.hypot(u.x - v.x, u.y - v.y) < 6) || Math.hypot(v.x - home[0], v.y - home[1]) < 12);
    const pray = (x?: number, y?: number) => g.command(me, { t: 'pray', x, y });
    if (id === 'perun') {
      const [x, y, n] = best(foes, PATRONS.perun.radius ?? 2);
      if (n >= 4) pray(x, y);
    } else if (id === 'weles') {
      const [x, y, n] = best(clash, PATRONS.weles.radius ?? 6);
      if (n >= 7) pray(x, y);
    } else if (id === 'swarog') { if (clash.length >= 6) pray(); }
    else if (id === 'jerzy') { if (clash.length >= 6 || clash.filter(v => UNITS[v.type].beast || UNITS[v.type].boss || v.team === g.deadTeam).length >= 4) pray(); }
    else if (id === 'wojciech') {
      const [x, y, n] = best(army.filter(u => u.hp < u.maxHp * 0.5), PATRONS.wojciech.radius ?? 7);
      if (n >= 5) pray(x, y);
    } else if (id === 'florian') { if (blds.some(b => b.fire || (b.done && b.hp < b.maxHp * 0.6))) pray(); }
    else if ((id === 'mokosza' || id === 'kinga') && !clash.length) pray();
  }

  // ---------- flota ----------

  /** Czy przy osadzie jest woda z rybami (przystań się opłaci). Liczone raz. */
  private coastal(g: Game, home: [number, number]): boolean {
    if (this.s.coast !== undefined) return this.s.coast;
    const w = g.world;
    let sea = 0, fish = false;
    for (let dy = -22; dy <= 22; dy += 2) for (let dx = -22; dx <= 22; dx += 2) {
      const x = Math.floor(home[0]) + dx, y = Math.floor(home[1]) + dy;
      if (!w.inBounds(x, y)) continue;
      if (w.sailCost(x, y) > 0) sea++;
      if (w.obj(x, y) === O.FISH || w.obj(x + 1, y) === O.FISH) fish = true;
    }
    return (this.s.coast = sea >= 20 && fish);
  }

  /** Łodzie rybackie łowią, galery pilnują wód przy przystani. */
  private navy(g: Game, home: [number, number], mine: Unit[], blds: Building[]) {
    const port = blds.find(b => b.kind === 'przystan' && b.done);
    if (!port) return;
    const me = this.team, P = g.players[me], era = epochOf(P);
    const boats = mine.filter(u => u.type === 'lodz'), galleys = mine.filter(u => u.type === 'galera');
    const wantBoats = this.diff === 'latwy' ? 2 : 4, wantGalleys = era < 1 ? 0 : this.diff === 'latwy' ? 1 : this.diff === 'sredni' ? 2 : 3;
    const queued = (k: string) => port.queue.filter(q => q === k).length;
    if (port.queue.length < 2) {
      // transportowiec: wikingowie budują drakkary, reszta kogi
      const tr: UnitType = P.faction === 'wikingowie' ? 'drakkar' : 'kog';
      const kogs = mine.filter(u => UNITS[u.type].capacity).length + queued('kog') + queued('drakkar');
      const wantKogs = this.s.needSea ? Math.min(3, Math.ceil(this.p.wave / 10)) : 0;
      // handel (średni i trudny): kogi kursują do portów ludów, gdy morze nie jest potrzebne do desantu
      const traders = this.diff !== 'latwy' && !this.s.needSea && g.time > 480 && this.tradeTargets(g).length ? (this.diff === 'trudny' ? 2 : 1) : 0;
      if (kogs < Math.max(wantKogs, traders) && this.afford(g, UNITS[tr].cost, { food: 50 })) g.command(me, { t: 'train', bld: port.id, unit: tr });
      else if (boats.length + queued('lodz') < wantBoats && this.afford(g, UNITS.lodz.cost, { food: 50 })) g.command(me, { t: 'train', bld: port.id, unit: 'lodz' });
      else if (galleys.length + queued('galera') < wantGalleys && g.time > 600 && this.afford(g, UNITS.galera.cost, { food: 100 })) g.command(me, { t: 'train', bld: port.id, unit: 'galera' });
    }
    if (!this.s.needSea && this.diff !== 'latwy') {
      for (const k of mine) {
        if (!UNITS[k.type].capacity || k.order.k !== 'idle' || k.cargo?.length) continue;
        const t = this.tradeTargets(g).filter(b => !(this.s.badPorts ?? []).includes(b.id)).sort((a, b) => Math.hypot(a.x - k.x, a.y - k.y) - Math.hypot(b.x - k.x, b.y - k.y))[0];
        if (!t) break;
        g.command(me, { t: 'seatrade', ids: [k.id], bld: t.id });
        if ((k.order as { k: string }).k !== 'trade') (this.s.badPorts ??= []).push(t.id);
      }
    }
    // bezczynne łodzie na najbliższą ławicę
    for (const b of boats) {
      if (b.order.k !== 'idle') continue;
      const f = this.findFish(g, b.x, b.y, 30);
      if (f) g.command(me, { t: 'gather', ids: [b.id], x: f[0], y: f[1] });
    }
    // galery: wróg na wodzie albo przy brzegu w pobliżu przystani, inaczej postój przy przystani
    const px = port.x + 1, py = port.y + 1;
    const threat = g.units.find(u => u.hp > 0 && g.isEnemy(u.team, me) && !UNITS[u.type].animal && Math.hypot(u.x - px, u.y - py) < 26 && (UNITS[u.type].ship || g.world.sailCost(Math.floor(u.x) + 1, Math.floor(u.y)) > 0));
    const idle = galleys.filter(u => u.order.k === 'idle');
    if (threat && idle.length) g.command(me, { t: 'amove', ids: idle.map(u => u.id), x: Math.floor(threat.x), y: Math.floor(threat.y) });
    else for (const u of idle) if (Math.hypot(u.x - px, u.y - py) > 12) g.command(me, { t: 'move', ids: [u.id], x: px, y: py });
  }

  /** Porty do handlu (odświeżane co minutę); porty, do których koga nie dopłynie, pomijamy. */
  private tports: Building[] = [];
  private tportsAt = -99;
  private tradeTargets(g: Game): Building[] {
    if (g.time - this.tportsAt > 60) { this.tportsAt = g.time; this.tports = tradePorts(g, this.team); }
    return this.tports.filter(b => b.hp > 0);
  }

  private findFish(g: Game, cx: number, cy: number, R: number): [number, number] | null {
    const w = g.world, x0 = Math.floor(cx), y0 = Math.floor(cy);
    for (let r = 1; r <= R; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (w.inBounds(x0 + dx, y0 + dy) && w.obj(x0 + dx, y0 + dy) === O.FISH) return [x0 + dx, y0 + dy];
    }
    return null;
  }

  // ---------- naprawy i przejmowanie ----------

  /** Uszkodzony budynek bez wroga w pobliżu: dwóch najbliższych chłopów idzie go naprawić. */
  private repairs(g: Game, blds: Building[], peasants: Unit[]) {
    const hurt = blds.filter(b => b.done && b.hp < b.maxHp * 0.75 && !BUILDINGS[b.kind].wall).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (!hurt) return;
    const cx = hurt.x + hurt.size / 2, cy = hurt.y + hurt.size / 2;
    if (g.units.some(u => u.hp > 0 && g.isEnemy(u.team, this.team) && !UNITS[u.type].animal && Math.hypot(u.x - cx, u.y - cy) < 10)) return;
    const busy = peasants.filter(u => u.order.k === 'build' && u.order.bld === hurt.id).length;
    const P = g.players[this.team];
    if (busy >= 2 || !(Object.entries(repairCostOf(hurt.kind)) as [Res, number][]).every(([r, v]) => P.res[r] >= v + 50)) return;
    const free = peasants.filter(u => u.order.k !== 'build' && u.order.k !== 'garrison').sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy)).slice(0, 2 - busy);
    if (free.length) g.command(this.team, { t: 'help', ids: free.map(u => u.id), bld: hurt.id });
  }

  /** Wojsko, które burzy osłabiony budynek, próbuje go zdobyć (koszary i warsztaty wroga przydają się). */
  private captures(g: Game, army: Unit[]) {
    const by = new Map<number, number[]>();
    for (const u of army) {
      const o = u.order;
      if (o.k !== 'attack' || o.bld === undefined || o.cap || !canCapture(u.type)) continue;
      const b = g.building(o.bld);
      if (!b || b.hp > b.maxHp * 0.5 || !g.capturable(b, this.team)) continue;
      by.set(b.id, [...(by.get(b.id) ?? []), u.id]);
    }
    for (const [bld, ids] of by) if (ids.length >= 2) g.command(this.team, { t: 'capture', ids, bld });
  }

  // ---------- przygody: miejsca, skarby, turnieje, wyprawy ----------

  private adventures(g: Game, home: [number, number], army: Unit[], peasants: Unit[]) {
    const PL = g.places, t = g.time, me = this.team, P = g.players[me];
    if (!PL || t < (this.s.advAt ?? 0)) return;
    this.s.advAt = t + 6;
    const era = epochOf(P);
    // skarb z mapy: najbliższy wolny żołnierz albo chłop idzie kopać
    const tr = PL.s.treasures.find(x => x.team === me);
    if (tr && !g.unitsNear(tr.x + 0.5, tr.y + 0.5, 2).some(u => u.team === me)) {
      const digger = army.filter(u => u.order.k === 'idle' && !u.lvl)[0] ?? peasants[0];
      if (digger) g.command(me, { t: 'move', ids: [digger.id], x: tr.x, y: tr.y });
    }
    if (!tr && this.diff !== 'latwy' && P.res.gold > 900 && g.nations?.list.some(N => N.kind === 'kupcy' && !N.gone && !g.nations!.hostile(N, me)) && this.rng.next() < 0.1) g.command(me, { t: 'buymap' });
    // turniej, gdy jest nadwyżka
    if (era >= 1 && P.res.gold > 700 && P.res.food > 700 && !PL.s.tourneys.some(x => x.team === me) && t >= (PL.s.nextTourney[me] ?? 0) && this.rng.next() < 0.15) g.command(me, { t: 'tournament' });
    const hero = army.find(u => u.lvl > 0);
    const free = army.filter(u => !u.lvl && !(this.s.sent ?? []).includes(u.id) && !(this.s.mis ?? []).includes(u.id) && !UNITS[u.type].civil);
    // wyprawa bohatera z kilkoma żołnierzami, gdy nie ma ataku i osada jest bezpieczna
    // 0.63: Wyprawa uczonych (trudny, 5 min po wejściu w Koronę): po brakujące trofeum
    if (era >= 4 && this.s.crownAt === undefined) this.s.crownAt = t;
    const have = P.trophies ?? [];
    if (this.diff === 'trudny' && era >= 4 && t - (this.s.crownAt ?? t) >= 300 && !PL.scholarsOf(me) && this.afford(g, SCHOLARS_COST, { gold: 300 })
      && P.rare.sol >= (SCHOLARS_COST.sol ?? 0) + 10 && P.techs.includes('uniwersytet')) {
      const tr = TROPHY_SCHOLARS.find(x => !have.includes(x));
      if (tr) g.command(me, { t: 'scholars', trophy: tr });
    }
    if (hero && this.s.target < 0 && !PL.awayOf(me) && free.length >= this.p.wave && this.rng.next() < 0.08) {
      let dest = hero.lvl >= 5 && free.length >= 16 ? 2 : hero.lvl >= 3 ? 1 : 0, escort = free.slice(0, 3 + dest * 2);
      // 0.63: trudny w Królestwie: wyprawa po brakujące trofeum, gdy drużyna (bohater i 11 najsilniejszych) ma zapas siły
      if (this.diff === 'trudny' && era >= 3) {
        const pw = (u: Unit) => u.hp * Math.max(1, UNITS[u.type].atk) / 10;
        const best = free.filter(u => !UNITS[u.type].civil).sort((a, b) => pw(b) - pw(a)).slice(0, 11);
        const power = pw(hero) + best.reduce((a, u) => a + pw(u), 0);
        const d = TROPHY_EXPEDITION.filter(x => !have.includes(x)).map(x => TROPHIES[x].dest).find(x => power >= DESTS[x].power * 1.15);
        if (d !== undefined) { dest = d; escort = best; }
      }
      g.command(me, { t: 'expedition', id: hero.id, dest, ids: escort.map(u => u.id) });
      return;
    }
    // oddział na najbliższe niezdobyte ruiny albo jaskinię, gdy wojsko się nudzi
    const raid = (this.s.raid ?? []).map(id => g.unit(id)).filter((u): u is Unit => !!u && u.hp > 0);
    if (raid.length) {
      const site = PL.s.sites.filter(s => !isHeld(s.kind) && s.looted < 0).sort((a, b) => Math.hypot(a.x - home[0], a.y - home[1]) - Math.hypot(b.x - home[0], b.y - home[1]))[0];
      if (!site) { this.s.raid = []; return; }
      const idle = raid.filter(u => u.order.k === 'idle');
      if (idle.length) g.command(me, { t: 'amove', ids: idle.map(u => u.id), x: site.x, y: site.y + 1 });
      return;
    }
    this.s.raid = [];
    if (this.s.target >= 0 || free.length < this.p.wave + 4) return;
    const site = PL.s.sites.filter(s => !isHeld(s.kind) && s.looted < 0 && Math.hypot(s.x - home[0], s.y - home[1]) < g.world.size * 0.45)
      .sort((a, b) => Math.hypot(a.x - home[0], a.y - home[1]) - Math.hypot(b.x - home[0], b.y - home[1]))[0];
    if (!site) return;
    const n = site.kind === 'jaskinia' ? 10 : 7;
    const party = free.sort((a, b) => Math.hypot(a.x - home[0], a.y - home[1]) - Math.hypot(b.x - home[0], b.y - home[1])).slice(0, n);
    this.s.raid = party.map(u => u.id);
    g.command(me, { t: 'amove', ids: this.s.raid, x: site.x, y: site.y + 1 });
  }

  // ---------- misje: złoża i łowy na artefakt ----------

  /** Oddział idzie po artefakt (kamień wróżebny albo znana kryjówka) albo zajmuje najbliższe cudze złoże i go pilnuje. */
  private missions(g: Game, home: [number, number], army: Unit[]) {
    const M = g.missions, t = g.time, me = this.team;
    if (!M || t < (this.s.misAt ?? 0) || t < g.peaceUntil * 0.5) return;
    this.s.misAt = t + (this.diff === 'latwy' ? 14 : 8);
    const near = (x: number, y: number) => Math.hypot(x - home[0], y - home[1]);
    // cel: artefakt ma pierwszeństwo, potem złoże
    let goal: [number, number] | null = null, want = 5, walk = false;
    const hunt = M.s.hunts.find(h => h.stage !== 'done');
    if (hunt && this.diff !== 'latwy') {
      if (hunt.stage === 'clue') { goal = [hunt.cx, hunt.cy]; want = 4; walk = true; }
      else if (hunt.finder === me || hunt.reveal === 0) { goal = [hunt.lx, hunt.ly]; want = 9; }
    }
    if (!goal) {
      const pt = M.s.points.filter(p => (p.owner < 0 || !g.friends(p.owner, me)) && near(p.x, p.y) < g.world.size * 0.5).sort((a, b) => near(a.x, a.y) - near(b.x, b.y))[0];
      if (pt) { goal = [pt.x, pt.y]; want = pt.owner >= 0 ? 8 : 5; }
    }
    let squad = (this.s.mis ?? []).map(id => g.unit(id)).filter((u): u is Unit => !!u && u.hp > 0);
    if (!goal) {
      // nic do zdobycia: oddział zostaje przy ostatnim złożu (pilnuje go)
      this.s.mis = squad.map(u => u.id);
      return;
    }
    if (this.s.target >= 0 && !squad.length) return;
    // dobór: wolni żołnierze spoza fali i wypraw, najbliżej osady
    if (squad.length < want) {
      const busy = new Set([...(this.s.sent && this.s.target >= 0 ? this.s.sent : []), ...(this.s.raid ?? []), ...squad.map(u => u.id)]);
      const free = army.filter(u => !busy.has(u.id) && !u.lvl && canCapture(u.type) && !UNITS[u.type].civil && u.order.k !== 'attack');
      if (free.length >= want - squad.length + (this.p.wave >> 1)) squad = [...squad, ...free.sort((a, b) => near(a.x, a.y) - near(b.x, b.y)).slice(0, want - squad.length)];
    }
    if (squad.length < Math.min(3, want)) { this.s.mis = squad.map(u => u.id); return; }
    this.s.mis = squad.map(u => u.id);
    const away = squad.filter(u => u.order.k === 'idle' && Math.hypot(u.x - goal![0], u.y - goal![1]) > 2.5);
    // do kamienia wróżebnego idą prosto (bez wdawania się w potyczki), na złoże i do kryjówki z walką
    if (away.length) g.command(me, { t: walk ? 'move' : 'amove', ids: away.map(u => u.id), x: goal[0], y: goal[1] + 1 });
  }

  // ---------- gospodarka ----------

  private afford(g: Game, c: TechCost, keep: Partial<Record<Res, number>> = {}): boolean {
    const P = g.players[this.team];
    return RES_LIST.every(r => (c[r] || 0) + (keep[r] || 0) <= P.res[r]) && RARE_LIST.every(r => (c[r] ?? 0) <= P.rare[r]);
  }
  /** Tylko zwykłe surowce kosztu (bez ksiąg): na to można odkładać. */
  private plain(c: TechCost): Cost { const o: Cost = {}; for (const r of RES_LIST) if (c[r]) o[r] = c[r]; return o; }

  /** 0.62: skrybowie w Bibliotece: łatwy 1, średni i trudny 2 (po Uniwersytecie 3 i 4); namiestnik 1 (w Koronie 2, po Uniwersytecie 4). */
  private scribes(g: Game, blds: Building[], peasants: Unit[]) {
    const lib = blds.find(b => b.kind === 'biblioteka' && b.done && b.hp > 0);
    if (!lib) return;
    const P = g.players[this.team], uni = P.techs.includes('uniwersytet');
    // namiestnik w Koronie po Uniwersytecie zapełnia wszystkie 4 miejsca (85 ksiąg Korony; chłopów ma pod dostatkiem)
    const want = Math.min(g.crewCap(lib), this.keeper ? (this.grow ? (uni ? 4 : 2) : 1) : this.diff === 'latwy' ? 1 : uni ? (this.diff === 'trudny' ? 4 : 3) : 2);
    const coming = peasants.filter(u => u.order.k === 'garrison' && u.order.bld === lib.id).length;
    if ((lib.crew?.length ?? 0) + coming >= want || peasants.length <= 8 || g.underAttack(this.team)) return;
    g.command(this.team, { t: 'scribe', bld: lib.id });
  }

  /** Gospodarka; zwraca koszt budynku, na który komputer teraz oszczędza (wojsko go nie ruszy). */
  private economy(g: Game, home: [number, number], th: Building | undefined, peasants: Unit[], blds: Building[], armyN: number): Cost {
    let saving: Cost = {};
    const P = g.players[this.team], t = g.time, me = this.team;
    const count = (k: BuildingKind) => blds.filter(b => b.kind === k).length;
    const building = blds.filter(b => !b.done && !BUILDINGS[b.kind].wall);
    // chłopi z zamku; 0.62: planista epok dokłada chłopów, gdy do następnej epoki brakuje tylko ludności (w pokoju armia
    // nie rośnie, więc średni komputer stawał przy 45 ludności przed progiem Królestwa)
    const nextEra = epochOf(P) + 1;
    const popGap = (!this.keeper || this.grow) && nextEra <= this.maxEra && NEEDS[nextEra] ? Math.max(0, Math.min(15, NEEDS[nextEra].pop - P.pop)) : 0;
    const queuedP = th ? th.queue.filter(q => q === 'peasant').length : 0;
    // 0.62 (runda 12): namiestnik w Koronie trzyma małe wojsko, więc liczy brak ludności od całej ludności, nie od 22 chłopów
    // (wcześniej stał przy 60–69 ludności, a Korona wymaga 80)
    const keeperGap = this.keeper && this.grow && popGap > 0 && P.pop + queuedP < NEEDS[nextEra].pop && peasants.length + queuedP < this.p.workers + 50;
    // 0.63: brak ludności liczony od całej ludności także dla komputera (wcześniej przy 14 żołnierzach w pokoju i 2 skrybach
    // średni stawał na 45 ludności: chłopów 29 ≥ 22 + (50 − 45))
    const popShort = popGap > 0 && P.pop + queuedP < NEEDS[nextEra].pop && peasants.length + queuedP < this.p.workers + 15;
    if (th?.done && (peasants.length + queuedP < this.p.workers + popGap || keeperGap || popShort) && th.queue.length < 2 && this.afford(g, UNITS.peasant.cost))
      g.command(me, { t: 'train', bld: th.id, unit: 'peasant' });
    // bez zamku: odbuduj go, jeśli się da
    // (najpierw na miejscu startu: tylko gród przy nim jest korzeniem ziem Korony)
    if (!th && peasants.length && this.afford(g, BUILDINGS.townhall.cost)) {
      const sp = g.spawns[me], at: [number, number] = sp && this.findSpot(g, 'townhall', [Math.round(sp[0]), Math.round(sp[1])], 4) ? [Math.round(sp[0]), Math.round(sp[1])] : home;
      this.build(g, 'townhall', at, peasants, 2);
    }

    // domy z wyprzedzeniem
    const houseBuilding = building.some(b => b.kind === 'house');
    if (P.popCap < 200 && P.popCap - P.pop <= 3 + Math.floor(P.pop / 12) && !houseBuilding) {
      if (this.afford(g, BUILDINGS.house.cost)) this.build(g, 'house', home, peasants, 1);
      else saving = BUILDINGS.house.cost;
    }

    // epoki: badanie w zamku, gdy spełnione wymagania (oszczędza na nie przed budowami); namiestnik nie decyduje
    const era = epochOf(P);
    if ((!this.keeper || this.grow) && era < this.maxEra && th?.done && !th.research && !blds.some(b => b.research && TECHS[b.research].era)) {
      const tech = ERA_TECHS[era];
      // księgi zbierają się same (Biblioteka): na surowce epoki odkłada już wtedy, gdy brakuje tylko ksiąg
      const en = eraNeeds(g, me, era + 1);
      // 0.63: trudny w Królestwie najpierw kończy KINGDOM_FIRST, dopiero potem bada Koronę (model tempa §19.2.7)
      if (en.every(n => n.ok || n.k === 'books' || n.k === 'salt') && !this.kingdomFirstLeft(g, era, blds)) {
        if (this.afford(g, TECHS[tech].cost, { food: 60 })) g.command(me, { t: 'research', bld: th.id, tech });
        // oszczędza na epokę dopiero z gotową armią, żeby nie zostać bez obrony i bez ataków; 0.62: gdy księgi już są,
        // wystarczy pół fali (w wojnie armia ciągle topniała i średni komputer latami czekał w Grodzie)
        else if (armyN >= (en.every(n => n.ok) ? Math.ceil(this.p.wave / 2) : this.p.wave) && !this.afford(g, this.plain(TECHS[tech].cost), { food: 60 })) saving = this.plain(TECHS[tech].cost);
      }
    }
    // punkty ścieżek
    for (let k = 0; k < BOT_PATH_ORDER.length && P.dev.pts > 0 && !this.keeper; k++) {
      const path = BOT_PATH_ORDER[(k + this.team) % BOT_PATH_ORDER.length];
      if (P.dev.lv[PATH_LIST.indexOf(path)] < pathCap(era)) g.command(me, { t: 'path', path });
    }

    // plan rozbudowy: pierwszy niespełniony punkt, który da się opłacić
    if (building.filter(b => b.kind !== 'house').length < (this.diff === 'trudny' ? 2 : 1)) {
      const barracks = count('barracks');
      const plan: [boolean, BuildingKind][] = [
        [barracks === 0 && (peasants.length >= 7 || t > 150), 'barracks'],
        // wrogowie za wodą: przystań zaraz po koszarach (bez floty nie ma wojny)
        [!!this.s.needSea && count('przystan') === 0 && barracks > 0, 'przystan'],
        [count('storehouse') === 0 && peasants.length >= 6 && (this.woodFar(g, home) || t > 240), 'storehouse'],
        [era >= 1 && this.p.techs && count('forge') === 0 && barracks > 0, 'forge'],
        [era >= 1 && this.p.stable && count('stable') === 0 && barracks > 0, 'stable'],
        // 0.62: Biblioteka zaraz po stajni (księgi na epoki); namiestnik stawia ją tylko w Koronie
        [era >= 1 && this.diff !== 'latwy' && count('biblioteka') === 0 && count('forge') + count('stable') > 0 && t > 360 && (!this.keeper || this.grow), 'biblioteka'],
        [this.needFarm(g, home, blds, peasants), 'farm'],
        [barracks > 0 && barracks < this.p.barracks + (this.diff !== 'latwy' && RES_LIST.reduce((s, r) => s + P.res[r], 0) > 3000 ? 1 : 0) && t > 400, 'barracks'],
        [era >= 1 && this.p.market && count('market') === 0 && t > 540, 'market'],
        [era >= 1 && this.diff !== 'latwy' && count('swiatynia') === 0 && t > 600, 'swiatynia'],
        [era >= 2 && this.diff !== 'latwy' && count('wieza') === 0 && t > 780, 'wieza'],
        [era >= 2 && this.diff !== 'latwy' && count('warsztat') === 0 && t > 900, 'warsztat'],
        [era >= 2 && this.diff === 'trudny' && count('akademia') === 0 && t > 1000, 'akademia'],
        // umocnienia: baszta przy osadzie (średni i trudny), trudny także warownia
        [this.diff !== 'latwy' && count('baszta') < (this.diff === 'trudny' ? 2 : 1) && t > 540 && barracks > 0, 'baszta'],
        [era >= 1 && this.diff === 'trudny' && count('warownia') === 0 && t > 1100, 'warownia'],
        // flota dopiero po pierwszej wyprawie lądowej: wcześniej drewno i złoto idą na wojsko
        [count('przystan') === 0 && (this.s.needSea || ((this.s.waves >= 1 || t > 1000) && this.coastal(g, home))) && count('barracks') > 0, 'przystan'],
      ];
      for (const [want, kind] of plan) {
        if (!want) continue;
        const keep: Cost = kind === 'farm' ? {} : { food: 50 }, cost = g.buildCost(me, kind);
        if (this.afford(g, cost, keep)) this.build(g, kind, home, peasants, kind === 'farm' ? 1 : 2);
        else if (!Object.keys(saving).length) saving = cost;
        break;
      }
    }
    this.scribes(g, blds, peasants);

    // badania z nadwyżki
    if ((this.p.techs || this.keeper) && t > 360) {
      // Europejczycy: kolczugi (rycerze) zaraz po wejściu do Księstwa
      let order = FACTION_UNIQUE[P.faction] === 'knight' && era >= 2 ? (['pancerz1', 'kolczuga'] as TechId[]).concat(TECH_ORDER) : TECH_ORDER;
      const keepRes: Partial<Record<Res, number>> = { food: 100 };
      for (const r of RES_LIST) keepRes[r] = (keepRes[r] ?? 0) + (saving[r] ?? 0);
      // 0.62: planista epok. Badania obowiązkowe następnej epoki (Uniwersytet z łańcuchem) na początku kolejki,
      // rezerwa ksiąg na epokę (i Uniwersytet), a gdy brakuje już tylko liczby badań — najtańsze dostępne.
      const next = era + 1, growing = !this.keeper || this.grow;
      const must = growing && next <= this.maxEra ? eraMust(next) : [];
      // 0.63: trudny w Królestwie: najpierw KINGDOM_FIRST (bez rezerwy ksiąg i soli, póki któreś jest dostępne)
      // (dopiero po Uniwersytecie: wcześniej księgi idą na niego, 25 ksiąg)
      const kf = this.kingdomFirstLeft(g, era, blds) ? KINGDOM_FIRST : [];
      order = [...must, ...kf.filter(x => !must.includes(x)), ...order.filter(x => !must.includes(x) && !kf.includes(x))];
      const keepBooks = (growing && next <= this.maxEra ? TECHS[ERA_TECHS[era]].cost.ksiegi ?? 0 : 0)
        + (must.includes('uniwersytet') && !P.techs.includes('uniwersytet') ? TECHS.uniwersytet.cost.ksiegi ?? 0 : 0);
      const keepSalt = growing && next <= this.maxEra ? TECHS[ERA_TECHS[era]].cost.sol ?? 0 : 0;
      let filler = false;
      if (growing && next <= this.maxEra) {
        const miss = eraNeeds(g, me, next).filter(n => !n.ok);
        const counts = miss.filter(n => n.k === 'techs' || n.k === 'from');
        // (ludność i księgi rosną same: planista dokłada chłopów, Biblioteka pisze)
        // namiestnik w Koronie bada tanie badania z epoki także wtedy, gdy czeka jeszcze na Uniwersytet (księgi piszą się długo)
        if (counts.length && miss.every(n => n.k === 'techs' || n.k === 'from' || n.k === 'books' || n.k === 'salt' || n.k === 'pop' || (n.k === 'has' && this.keeper))) {
          filler = true;
          const from = counts.some(n => n.k === 'from') ? NEEDS[next].fromEra?.[0] : undefined;
          const price = (x: TechId) => RES_LIST.reduce((a, r) => a + (TECHS[x].cost[r] ?? 0), 0) + 50 * (TECHS[x].cost.ksiegi ?? 0) + 200 * (TECHS[x].cost.sol ?? 0);
          order = [...must, ...TECH_LIST.filter(x => !TECHS[x].era && !must.includes(x) && (from === undefined || (TECHS[x].epoch ?? 0) === from))
            .sort((a, b) => price(a) - price(b) || TECH_LIST.indexOf(a) - TECH_LIST.indexOf(b))];
        }
      }
      for (const tech of order) {
        if (P.techs.includes(tech) || blds.some(b => b.research === tech)) continue;
        if (this.keeper && !KEEPER_TECHS.has(tech) && !must.includes(tech) && !filler) continue;
        if (era < 2 && LATE_ECON.has(tech) && !filler) continue;
        const books = TECHS[tech].cost.ksiegi ?? 0, sol = TECHS[tech].cost.sol ?? 0, free = kf.includes(tech);
        if (books && !must.includes(tech) && !free && (this.keeper || P.rare.ksiegi - books < keepBooks)) continue;
        // 0.63: sól: rezerwa na epokę (soli nie da się kupić, więc nigdy nie odkłada na nią surowców)
        if (sol && (sol > P.rare.sol || (!must.includes(tech) && !free && (this.keeper ? !KEEPER_TECHS.has(tech) : P.rare.sol - sol < keepSalt)))) continue;
        if (tech === 'desant' && !this.s.needSea) continue;
        const def = TECHS[tech];
        if (def.req && !P.techs.includes(def.req)) continue;
        if ((def.epoch ?? 0) > era) continue;
        if (def.faith && def.faith !== P.faith || def.faction && def.faction !== P.faction) continue;
        // doktryny: każdy komputer ma swoją (różne drużyny wybierają różne), jedna z grupy
        if (def.group) {
          const grp = TECH_LIST.filter(x => TECHS[x].group === def.group);
          if (grp.some(x => P.techs.includes(x) || blds.some(b => b.research === x)) || this.doctrine(g, def.group) !== tech) continue;
        }
        const at = blds.find(b => b.done && !b.research && BUILDINGS[b.kind].research?.includes(tech));
        if (!at) continue;
        if (!techNeeds(g, me, tech).every(n => n.ok)) continue;
        // brak ksiąg: czekamy na nie, ale nie blokujemy kolejki (inne badania idą dalej)
        if (books > P.rare.ksiegi) continue;
        if (this.afford(g, def.cost, keepRes)) g.command(me, { t: 'research', bld: at.id, tech });
        // planista epok (brakuje tylko liczby badań albo badania obowiązkowego): odkłada na nie zawsze, wojsko poczeka
        else if (!Object.keys(saving).length && (filler || must.includes(tech) || this.rng.next() < 0.5)) saving = this.plain(def.cost);
        break;
      }
    }

    // targ: nadwyżki na złoto, złoto na braki
    const market = blds.find(b => b.kind === 'market' && b.done);
    if (market && t >= this.s.tradeAt) {
      // pełny skarbiec (zapasy leżały po kilkanaście tysięcy przy braku żelaza): handluje częściej i kupuje braki
      const bank = RES_LIST.reduce((sum, r) => sum + P.res[r], 0), flush = bank > 3000 && this.diff !== 'latwy';
      this.s.tradeAt = t + (flush ? 3 : 8);
      const rich = TRADE_RES.filter(r => P.res[r] > (flush ? 600 : 900)).sort((a, b) => P.res[b] - P.res[a])[0];
      const poor = TRADE_RES.filter(r => P.res[r] < (flush ? 250 : 60)).sort((a, b) => P.res[a] - P.res[b])[0];
      // odkłada na epokę albo budowlę, a brakuje surowca, którego ma mało: dokupuje go za złoto (wcześniej złoto rosło do
      // kilku tysięcy, a szkolenie stało, bo cały czas „oszczędzał”)
      const lack = (Object.keys(saving) as (keyof Cost)[]).find(r => r !== 'gold' && (TRADE_RES as string[]).includes(r) && P.res[r] < (saving[r] ?? 0)) as TradeRes | undefined;
      if (lack && P.res.gold >= buyPrice(g.market[lack]) + (saving.gold ?? 0) + 100) g.command(me, { t: 'trade', bld: market.id, res: lack, buy: true });
      // 0.62 (runda 12): sprzedaje nadwyżki także wtedy, gdy odkłada złoto (Uniwersytet: 600), a złota ma za mało
      else if (rich && P.res.gold < 400 + (saving.gold ?? 0)) g.command(me, { t: 'trade', bld: market.id, res: rich, buy: false });
      else if (poor && P.res.gold >= buyPrice(g.market[poor]) + 150) g.command(me, { t: 'trade', bld: market.id, res: poor, buy: true });
      else if (rich && sellPrice(g.market[rich]) > 60 && (P.res.gold < 900 || flush)) g.command(me, { t: 'trade', bld: market.id, res: rich, buy: false });
    }

    this.assignWorkers(g, home, peasants, blds, saving);
    return saving;
  }

  private woodFar(g: Game, home: [number, number]): boolean {
    const w = this.findRes(g, 'wood', home[0], home[1], 9);
    return !w;
  }

  private needFarm(g: Game, home: [number, number], blds: Building[], peasants: Unit[]): boolean {
    const farms = blds.filter(b => b.kind === 'farm').length;
    if (peasants.length < 8) return false;
    // tyle farm, ilu chłopów ma zbierać żywność; póki są krzewy blisko, tylko dwie
    const food = Math.round(this.shares(g).food * peasants.length);
    const cap = this.findRes(g, 'food', home[0], home[1], 12) ? 2 : Math.min(food, 8);
    return farms < cap;
  }

  /** Postaw budynek w pobliżu osady, wysyłając najbliższych chłopów. */
  private build(g: Game, kind: BuildingKind, home: [number, number], peasants: Unit[], workers: number) {
    let center = home;
    if (kind === 'storehouse') {
      const w = this.findRes(g, 'wood', home[0], home[1], 30) ?? this.findRes(g, 'gold', home[0], home[1], 30);
      if (w) center = [w[0], w[1]];
    }
    // 0.62: plac musi być osiągalny lądem dla chłopów (wcześniej stajnia na odciętym skrawku blokowała cały plan rozbudowy)
    const ref = peasants.find(u => u.order.k !== 'build' && u.order.k !== 'garrison') ?? peasants[0];
    const spot = this.findSpot(g, kind, center, kind === 'storehouse' ? 2 : kind === 'farm' ? 3 : 4, ref && kind !== 'przystan' ? [ref.x, ref.y] : undefined);
    if (!spot) return;
    // budowniczowie: najbliżsi, ale nie ci, którzy już budują
    const free = peasants.filter(u => u.order.k !== 'build' && u.order.k !== 'garrison').sort((a, b) => Math.hypot(a.x - spot[0], a.y - spot[1]) - Math.hypot(b.x - spot[0], b.y - spot[1]));
    const ids = free.slice(0, workers).map(u => u.id);
    if (!ids.length) return;
    g.command(this.team, { t: 'build', ids, kind, x: spot[0], y: spot[1] });
  }

  /** Wolne miejsce na budynek: spirala od środka, z odstępem od innych budynków (przejścia dla jednostek). */
  private findSpot(g: Game, kind: BuildingKind, c: [number, number], r0: number, from?: [number, number]): [number, number] | null {
    const n = BUILDINGS[kind].size;
    const cx = Math.round(c[0] - n / 2), cy = Math.round(c[1] - n / 2);
    const a0 = this.rng.next() * Math.PI * 2;
    // 0.62: druga próba (tylko budowy w osadzie) dalej i bez odstępu: ciasne osady między lasem a skałą nie blokują planu
    for (const [rMax, pad] of from ? [[24, kind === 'farm' ? 0 : 1], [34, 0]] : [[24, kind === 'farm' ? 0 : 1]])
    for (let r = r0; r <= rMax; r++) {
      const steps = Math.max(8, Math.round(r * 6));
      for (let i = 0; i < steps; i++) {
        const a = a0 + (i / steps) * Math.PI * 2;
        const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
        if (!g.canPlace(kind, x, y, this.team)) continue;
        if (g.buildings.some(b => x - pad < b.x + b.size && b.x < x + n + pad && y - pad < b.y + b.size && b.y < y + n + pad)) continue;
        // nie zasłaniaj złóż i drzew tuż przy wejściu
        if (kind !== 'farm' && kind !== 'storehouse' && kind !== 'przystan' && this.touchesResource(g, x, y, n)) continue;
        // przystań na desant: woda przy niej musi prowadzić do brzegu wroga (nie jezioro)
        if (kind === 'przystan' && this.s.needSea && !this.portReaches(g, x, y)) continue;
        if (from && !g.landReach(from, [x, y])) continue;
        return [x, y];
      }
    }
    return null;
  }

  /** Rywale nieosiągalni (do kiedy ich pomijamy). */
  /** Woda wroga: kafelek morza najbliżej najbliższej wrogiej bazy (liczony raz). */
  private seaGoal: [number, number][] | undefined;
  private portReaches(g: Game, x: number, y: number): boolean {
    const C = g.seaCoarse;
    if (!C) return true;
    if (this.seaGoal === undefined) {
      const me = this.team, home = g.spawns[me];
      const foes = g.contenders().filter(t => t !== me && g.isEnemy(t, me) && g.spawns[t]).sort((a, b) => Math.hypot(g.spawns[a][0] - home[0], g.spawns[a][1] - home[1]) - Math.hypot(g.spawns[b][0] - home[0], g.spawns[b][1] - home[1]));
      const f = foes[0] !== undefined ? g.spawns[foes[0]] : null;
      // kilka kafelków wody wokół wroga (najbliższa bywa jeziorem): wystarczy dopłynąć do któregoś
      this.seaGoal = f ? freeTilesAround(g.world, f[0], f[1], 800, 60, NAVAL).filter((_, i) => i % 120 === 0) : [];
    }
    if (!this.seaGoal.length) return true;
    const wt = freeTilesAround(g.world, x + 1, y + 1, 1, 3, NAVAL)[0];
    return !!wt && this.seaGoal.some(([gx, gy]) => C.reach(wt[0], wt[1], gx, gy) !== false);
  }

  private touchesResource(g: Game, x: number, y: number, n: number): boolean {
    const w = g.world;
    for (let dy = -1; dy <= n; dy++) for (let dx = -1; dx <= n; dx++) {
      const o = OBJECT_RES[w.obj(x + dx, y + dy)];
      if (o && o.res !== 'wood') return true;
    }
    return false;
  }

  /** Najbliższe złoże surowca (pierścieniami od punktu). */
  private findRes(g: Game, res: Res, cx: number, cy: number, R: number): [number, number] | null {
    const w = g.world, x0 = Math.floor(cx), y0 = Math.floor(cy);
    const lairs: [number, number, number][] = [];
    for (const s of g.places?.s.sites ?? []) {
      if ((s.kind === 'ruiny' || s.kind === 'jaskinia') && s.looted < 0 && s.guards.some(id => (g.unit(id)?.hp ?? 0) > 0)) lairs.push([s.x, s.y, 9]);
      else if (s.kind === 'zupa' && s.rich && g.beastTeam >= 0 && (s.owner ?? -1) < 0 && g.unitsNear(s.x + 0.5, s.y + 0.5, 6).some(u => u.team === g.beastTeam && u.hp > 0 && Math.hypot(u.x - s.x, u.y - s.y) < 6)) lairs.push([s.x, s.y, 6]);
    }
    let miss = 0, avoid: number[] | undefined;
    for (let r = 1; r <= R; r++) {
      let best: [number, number] | null = null, bd = Infinity;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = x0 + dx, y = y0 + dy;
        if (!w.inBounds(x, y)) continue;
        const ob = w.obj(x, y), o = OBJECT_RES[ob];
        if (!o || o.res !== res || ob === O.FISH || g.resourceLeft(x, y) <= 0) continue;
        // nie do Nawii (chłopi ginęli tam od umarłych, a komputer tracił całą gospodarkę); 0.68: ani tam, gdzie niedawno zginął chłop
        if (this.unsafe(g, x, y)) continue;
        // 0.63 (§12.5): nie przy legowiskach (ruiny i jaskinie ze strażą) ani przy bogatej żupie z wilkami
        if (lairs.some(([lx, ly, lr]) => (x - lx) ** 2 + (y - ly) ** 2 <= lr * lr)) continue;
        if (avoid?.includes(y * w.size + x)) continue;
        const d = dx * dx + dy * dy;
        // 0.64: nie do złoża, do którego chłopi nie doszli (za cudzym murem, na innym lądzie)
        if (d < bd && !g.oreBlocked(this.team, x, y)) { bd = d; best = [x, y]; }
      }
      if (best) {
        // 0.68: złoże za miejscem śmierci (chłopi szli obok bestii): ten pierścień jeszcze raz, bez niego
        if (this.unsafeWay(g, x0, y0, best[0], best[1])) { (avoid ??= []).push(best[1] * w.size + best[0]); if (++miss > 6) return null; r--; continue; }
        if (g.oreReach(this.team, x0, y0, best[0], best[1])) return best;
        if (++miss > 6) return null;
        r--;  // złoże na innym lądzie (zapamiętane): ten sam pierścień jeszcze raz, bez niego
      }
    }
    return null;
  }

  /** Udział chłopów w surowcach: wczesna gra żywność i drewno, później żelazo i złoto na wojsko. */
  private shares(g: Game): Record<Res, number> {
    const t = g.time;
    if (t < 240) return { food: 0.45, wood: 0.4, gold: 0.05, stone: 0.05, iron: 0.05 };
    if (t < 540) return { food: 0.35, wood: 0.27, gold: 0.13, stone: 0.07, iron: 0.18 };
    return { food: 0.3, wood: 0.25, gold: 0.18, stone: 0.05, iron: 0.22 };
  }

  private assignWorkers(g: Game, home: [number, number], peasants: Unit[], blds: Building[], saving: Cost = {}) {
    const P = g.players[this.team];
    const counts: Record<Res, number> = { food: 0, wood: 0, gold: 0, stone: 0, iron: 0 };
    for (const u of peasants) if (u.order.k === 'gather') counts[u.order.res]++;
    const want = this.shares(g), N = peasants.length;
    // zapas ponad 600 obniża potrzebę, brak poniżej 100 ją podnosi
    // 0.62 (runda 12): namiestnik odkłada na epokę albo badanie: brakujący surowiec dostaje więcej chłopów
    const short = (r: Res) => this.keeper && (saving[r] ?? 0) > P.res[r] ? Math.min(8, 2 + ((saving[r] ?? 0) - P.res[r]) / 100) : 0;
    const deficit = (r: Res) => want[r] * N - counts[r] - Math.max(0, (P.res[r] - 600) / 150) + (P.res[r] < 100 ? 1.5 : 0) + short(r);
    const idle = peasants.filter(u => u.order.k === 'idle');
    // 0.68: chłopi przy złożu w niebezpiecznym miejscu (tam zginął inny) idą gdzie indziej
    if (this.s.danger?.some(d => d[2] > g.time)) for (const u of peasants) if (u.order.k === 'gather' && u.order.farm === undefined && this.unsafe(g, u.order.x, u.order.y)) { counts[u.order.res]--; idle.push(u); }
    // co jakiś czas przesuń jednego chłopa z nadwyżki do braku
    if (!idle.length && g.time >= this.s.balanceAt && N >= 6) {
      this.s.balanceAt = g.time + 8;
      const over = RES_LIST.filter(r => counts[r] > 0).sort((a, b) => deficit(a) - deficit(b))[0];
      const under = RES_LIST.slice().sort((a, b) => deficit(b) - deficit(a))[0];
      if (over && under && over !== under && deficit(under) - deficit(over) >= 2) {
        const u = peasants.filter(v => v.order.k === 'gather' && v.order.res === over).sort((a, b) => a.carryN - b.carryN)[0];
        if (u) idle.push(u);
      }
    }
    const farmUse = new Map<number, number>();
    for (const u of peasants) if (u.order.k === 'gather' && u.order.farm !== undefined) farmUse.set(u.order.farm, (farmUse.get(u.order.farm) ?? 0) + 1);
    for (const u of idle) {
      const order = RES_LIST.slice().sort((a, b) => deficit(b) - deficit(a));
      let done = false;
      for (const r of order) {
        if (r === 'food') {
          const farm = blds.find(b => b.kind === 'farm' && b.done && !farmUse.get(b.id));
          if (farm) { farmUse.set(farm.id, 1); g.command(this.team, { t: 'gather', ids: [u.id], x: farm.x + 1, y: farm.y + 1 }); counts.food++; done = true; break; }
        }
        // 0.62 (runda 12): złoża przy osadzie wyczerpane: szukaj dalej (wcześniej chłopi stali bezczynnie albo szli tylko do drewna)
        const spot = this.findRes(g, r, home[0], home[1], 34) ?? this.findRes(g, r, home[0], home[1], 60);
        if (!spot) continue;
        g.command(this.team, { t: 'gather', ids: [u.id], x: spot[0], y: spot[1] });
        counts[r]++; done = true;
        break;
      }
      if (!done) break;
    }
  }

  // ---------- wojsko ----------

  private military(g: Game, home: [number, number], blds: Building[], army: Unit[], battle: boolean, saving: Cost) {
    const me = this.team, P = g.players[me], t = g.time;
    const reserve: Cost = { ...saving, food: (saving.food ?? 0) + 60 };
    // szkolenie
    // łatwy komputer trzyma małą armię
    // w czasie pokoju komputer nie gromadzi ogromnej armii (po pokoju uderzyłby nią od razu)
    const calm = g.pace !== 'umiarkowane';
    const hard = this.diff === 'trudny';
    const waveNow = Math.min(45, Math.round((this.p.wave + this.s.waves * this.p.waveGrow) * (calm ? (hard ? 0.9 : 0.75) : 1)));
    // pełny skarbiec: komputer zamienia zapasy w wojsko (wcześniej po 40 minutach leżało w nim prawie 12 tys. surowców)
    const bank = RES_LIST.reduce((sum, r) => sum + P.res[r], 0);
    const grow = bank > 4000 ? 2.4 : hard ? 2 : 1.6;
    const capped = this.diff === 'latwy' && army.length >= 10 + 4 * this.s.waves
      || t < g.peaceUntil && army.length >= this.p.wave + 4
      // spokojne tempo: armia rośnie razem z falami, a nie skokowo zaraz po pokoju
      || calm && army.length >= Math.round(waveNow * grow) + 4;
    if (!battle && !capped) {
      const uniq = FACTION_UNIQUE[P.faction];
      for (const b of blds) {
        if (!b.done || b.queue.length >= 2) continue;
        if (b.kind === 'barracks') {
          const roll = this.rng.next();
          // przeciw jeździe rywali więcej włóczników; strzelcy: kusznicy i łucznicy
          const foeHorse = g.units.some(v => v.hp > 0 && g.isEnemy(v.team, me) && g.contender(v.team) && UNITS[v.type].mounted);
          let pick: UnitType = roll < 0.3 ? 'swordsman' : roll < (foeHorse ? 0.5 : 0.4) ? 'spearman' : roll < 0.58 ? 'crossbowman' : roll < 0.76 ? 'archer' : uniq;
          if (!BUILDINGS.barracks.trains!.includes(pick) || !g.epochOk(me, UNITS[pick].epoch)) pick = 'swordsman';
          // bez żelaza: łucznicy i włócznicy (inaczej szkolenie stało, a drewno i żywność leżały w skarbcu)
          if (!this.afford(g, UNITS[pick].cost, reserve)) pick = this.afford(g, UNITS.crossbowman.cost, reserve) ? 'crossbowman' : P.res.iron < 40 ? (roll < 0.5 ? 'archer' : 'spearman') : 'swordsman';
          // chorąży przy wojsku (średni i trudny): jeden, przy dużej armii dwóch
          const banners = army.filter(u => u.type === 'chorazy').length + blds.reduce((s, x) => s + x.queue.filter(q => q === 'chorazy').length, 0);
          if (this.diff !== 'latwy' && g.epochOk(me, 1) && army.length >= 8 && banners < (army.length >= 30 ? 2 : 1) && this.afford(g, UNITS.chorazy.cost, reserve)) pick = 'chorazy';
          if (this.afford(g, UNITS[pick].cost, reserve) && P.pop < P.popCap) g.command(me, { t: 'train', bld: b.id, unit: pick });
        } else if (b.kind === 'swiatynia' && this.diff !== 'latwy') {
          // dwóch kapłanów leczy wojsko przy osadzie
          if (army.filter(u => u.type === 'kaplan').length + b.queue.filter(q => q === 'kaplan').length < 2 && g.epochOk(me, 1) && this.afford(g, UNITS.kaplan.cost, reserve) && P.pop < P.popCap) g.command(me, { t: 'train', bld: b.id, unit: 'kaplan' });
        } else if (b.kind === 'warsztat') {
          // machiny oblężnicze do fal: dwa tarany, a w epoce Królestwa jedna-dwie katapulty
          const rams = army.filter(u => u.type === 'taran').length, cats = army.filter(u => u.type === 'katapulta').length, trebs = army.filter(u => u.type === 'trebusz').length;
          // 0.63: trudny w Koronie dokłada jeden trebusz (cel jak katapulta: budowle)
          const pick: UnitType | null = rams < 2 ? 'taran' : cats < (this.diff === 'trudny' ? 2 : 1) && g.epochOk(me, UNITS.katapulta.epoch) && g.unitUnlocked(me, 'katapulta') ? 'katapulta'
            : hard && trebs < 1 && epochOf(P) >= 4 && g.unitUnlocked(me, 'trebusz') ? 'trebusz' : null;
          if (pick && b.queue.length === 0 && this.afford(g, UNITS[pick].cost, reserve) && P.pop < P.popCap) g.command(me, { t: 'train', bld: b.id, unit: pick });
        } else if (b.kind === 'wieza') {
          // kilku czarodziejów do wojska, gdy znają już jakiś czar
          const mages = army.filter(u => u.type === 'czarodziej').length;
          if (g.spellsOf({ type: 'czarodziej', team: me } as Unit).length && mages < 2 + this.s.waves && this.afford(g, UNITS.czarodziej.cost, reserve) && P.pop < P.popCap) g.command(me, { t: 'train', bld: b.id, unit: 'czarodziej' });
        } else if (b.kind === 'stable') {
          const r2 = this.rng.next();
          // rycerze po zbroi płytowej, konni łucznicy po sztuce jazdy (jak w Tzarze)
          const pick: UnitType = uniq === 'knight' && r2 < 0.45 && g.epochOk(me, UNITS.knight.epoch) && g.unitUnlocked(me, 'knight') ? 'knight' : r2 > 0.7 && g.unitUnlocked(me, 'horsearcher') ? 'horsearcher' : 'horseman';
          if (this.afford(g, UNITS[pick].cost, reserve) && P.pop < P.popCap) g.command(me, { t: 'train', bld: b.id, unit: pick });
        } else if (b.kind === 'townhall' && this.p.hero && t > 260 && g.epochOk(me, 1) && !g.heroOf(me) && !blds.some(x => x.queue.some(q => UNITS[q].hero))) {
          const cls: UnitType = (['hwarrior', 'hmage', 'hhunter'] as UnitType[])[Math.floor(this.rng.next() * 3)];
          if (this.afford(g, UNITS[cls].cost, { food: 100 })) g.command(me, { t: 'train', bld: b.id, unit: cls });
        }
      }
    }
    if (!army.length) { this.s.target = -1; return; }
    // salwa (doktryna strzelecka): gdy co najmniej trzech strzelców już walczy
    if (P.mods.volley && t >= (P.volleyAt ?? 0)) {
      const engaged = army.filter(u => volleyable(u.type) && u.order.k === 'attack');
      if (engaged.length >= 3) g.command(me, { t: 'volley', ids: engaged.map(u => u.id) });
    }

    // obrona: wróg przy naszych budynkach albo przy królu
    const threat = this.threat(g, blds);
    if (threat) {
      const idleDefenders = army.filter(u => u.order.k !== 'attack');
      if (idleDefenders.length) g.command(me, { t: 'amove', ids: idleDefenders.map(u => u.id), x: Math.floor(threat.x), y: Math.floor(threat.y) });
      return;
    }

    // atak (namiestnik nie atakuje: tylko zbiera wojsko przy osadzie)
    if (this.keeper) {
      const [rx, ry] = this.rally(g, home);
      const hold = this.held();
      const idleFar = army.filter(u => u.order.k === 'idle' && Math.hypot(u.x - rx, u.y - ry) > 9 && !hold.has(u.id));
      if (idleFar.length) g.command(me, { t: 'move', ids: idleFar.map(u => u.id), x: rx, y: ry });
      return;
    }
    const waveSize = waveNow;
    const allIn = battle || t >= Math.max(this.p.allIn, g.peaceUntil + (calm ? 1200 : 300));
    if (this.s.target >= 0 && this.s.sea && this.seaLeg(g)) return;
    if (this.s.target >= 0) {
      const sent = new Set(this.s.sent ?? army.map(u => u.id));
      const wave = allIn ? army : army.filter(u => sent.has(u.id));
      if (g.defeated[this.s.target] || (!allIn && wave.length < Math.max(3, Math.floor(waveSize * 0.3)))) {
        // fala rozbita albo wróg pokonany: odwrót i zbieranie sił
        this.s.target = -1; this.s.waves++; this.s.sent = undefined;
        this.s.attackAt = t + (this.diff === 'latwy' ? 150 : calm ? 180 : 100);
        const [rx, ry] = this.rally(g, home);
        g.command(me, { t: 'move', ids: wave.map(u => u.id), x: rx, y: ry });
        return;
      }
      // bezczynni z fali idą na kolejny cel
      const idle = wave.filter(u => u.order.k === 'idle');
      if (idle.length) {
        const c = this.centroid(idle);
        const tg = this.targetPoint(g, this.s.target, c);
        const mid = idle.reduce((b, u) => ((u.x - c[0]) ** 2 + (u.y - c[1]) ** 2 < (b.x - c[0]) ** 2 + (b.y - c[1]) ** 2 ? u : b), idle[0]);
        // 0.51: fala, która nie weszła na statki, stała w domu z celem za wodą do końca gry; teraz cel odkładamy i szukamy innego
        if (tg && !g.landReach([Math.floor(mid.x), Math.floor(mid.y)], tg) && !this.s.sea) {
          (this.s.noReach ??= {})[this.s.target] = t + 240;
          this.s.target = -1; this.s.sent = undefined; this.s.attackAt = t + 30;
        } else if (tg) { const [x, y] = this.around(g, c, tg); g.command(me, { t: 'amove', ids: idle.map(u => u.id), x, y }); }
        else this.s.target = -1;
      }
      return;
    }
    if ((t >= this.s.attackAt && army.length >= waveSize) || (allIn && army.length >= (battle ? 1 : 4))) {
      const target = this.pickTarget(g, home);
      if (target < 0) return;
      this.s.target = target;
      // na wyprawę idzie fala, reszta zostaje bronić osady (przy ataku ostatecznym idą wszyscy)
      const [hx, hy] = home;
      const hold = this.held();
      const go = allIn ? army : army.filter(u => !hold.has(u.id)).sort((a, b) => Math.hypot(a.x - hx, a.y - hy) - Math.hypot(b.x - hx, b.y - hy)).slice(-Math.ceil(waveSize * 1.25));
      const tg = this.targetPoint(g, target, this.centroid(go));
      this.s.sent = go.map(u => u.id);
      if (tg) this.launch(g, go, tg);
      return;
    }
    // zbiórka przed osadą
    const [rx, ry] = this.rally(g, home);
    const hold = this.held();
    const strays = army.filter(u => u.order.k === 'idle' && Math.hypot(u.x - rx, u.y - ry) > 7 && !(this.s.raid ?? []).includes(u.id) && !(this.s.mis ?? []).includes(u.id) && !hold.has(u.id));
    if (strays.length) g.command(me, { t: 'move', ids: strays.map(u => u.id), x: rx, y: ry });
  }

  /** Doktryna według składu wojska (0.55; wcześniej według numeru drużyny): jazda, strzelcy albo piechota; w Królestwie wojenna przy dużej armii, w Koronie obronna. */
  private doctrine(g: Game, group: string): TechId {
    const ch = CHOICE[group];
    if (ch) return ch;
    const army = g.units.filter(u => u.team === this.team && u.hp > 0 && soldierLike(u.type));
    // wybory albo–albo: skład armii, a przy remisie parzystość drużyny i frakcji (różne komputery wybierają różnie)
    const odd = (this.team + FACTION_LIST.indexOf(g.players[this.team].faction)) % 2 === 1;
    if (group === 'w_luk') {
      const arch = army.filter(u => u.type === 'archer').length, xbow = army.filter(u => u.type === 'crossbowman').length;
      return arch >= xbow + 3 ? 'dlugi_luk' : xbow >= arch + 3 ? 'pawezy' : odd ? 'dlugi_luk' : 'pawezy';
    }
    if (group === 'w_lud') {
      // namiestnik i komputer z małą armią: chłopi bronią się sami; duża armia: tańszy pobór
      if (this.keeper || army.length < 6) return 'pospolite';
      return army.length >= 25 ? 'zaciag' : odd ? 'pospolite' : 'zaciag';
    }
    if (group === 'dok2') {
      const cav = army.filter(u => UNITS[u.type].mounted).length, rng = army.filter(u => UNITS[u.type].ranged && !UNITS[u.type].mounted).length, inf = army.length - cav - rng;
      return cav >= Math.max(inf, rng) && cav > 0 ? 'd_rycerska' : rng > inf ? 'd_strzelcy' : 'd_piechota';
    }
    return g.war ? 'd_obronna' : army.length >= 20 ? 'd_wojenna' : 'd_gospodarna';
  }

  private centroid(us: Unit[]): [number, number] {
    return [us.reduce((s, u) => s + u.x, 0) / us.length, us.reduce((s, u) => s + u.y, 0) / us.length];
  }

  /** Miejsce zbiórki: kilka kafelków od zamku w stronę środka mapy. */
  private rally(g: Game, home: [number, number]): [number, number] {
    const c = g.world.size / 2, dx = c - home[0], dy = c - home[1], d = Math.hypot(dx, dy) || 1;
    return [Math.floor(home[0] + (dx / d) * 8), Math.floor(home[1] + (dy / d) * 8)];
  }

  /** Najbliższy wróg w pobliżu naszych budynków (16 kafelków). */
  private threat(g: Game, blds: Building[]): { x: number; y: number } | null {
    let best: Unit | null = null, bd = 16;
    const peace = g.time < g.peaceUntil;
    for (const u of g.units) {
      // w czasie pokoju obce chłopstwo przy naszych domach nie jest powodem do bitwy
      if (peace && UNITS[u.type].gatherer) continue;
      if (u.hp <= 0 || !g.isEnemy(u.team, this.team) || UNITS[u.type].animal || (UNITS[u.type].beast && u.life <= 0 && Math.hypot(u.x - u.hx, u.y - u.hy) < 6)) continue;
      for (const b of blds) {
        const d = Math.hypot(u.x - b.x - b.size / 2, u.y - b.y - b.size / 2);
        if (d < bd) { bd = d; best = u; }
      }
    }
    return best ? { x: best.x, y: best.y } : null;
  }

  /** Cel ataku: najbliższy żywy rywal; ludzie mają pierwszeństwo, gdy są niewiele dalej. */
  private pickTarget(g: Game, home: [number, number]): number {
    let best = -1, bd = Infinity;
    const wv = g.war?.rules ? g.war.view(g) : null, top = wv?.own[0];
    const lead = top && wv && top[1] >= wv.need * 0.8 ? top : null;
    for (let t = 0; t < g.players.length; t++) {
      if (t === this.team || g.defeated[t] || !g.contender(t) || !g.active[t] || g.friends(t, this.team)) continue;
      // rywal, do którego nie ma drogi ani lądem, ani morzem z naszej przystani: na razie pomijamy (sprawdzamy co 5 min)
      if ((this.s.noReach?.[t] ?? -1) > g.time) continue;
      const base = g.buildings.find(b => b.team === t) ?? g.units.find(u => u.team === t);
      if (!base) continue;
      let d = Math.hypot(base.x - home[0], base.y - home[1]);
      // każdy na każdego: bez preferowania człowieka (wcześniej wszystkie komputery szły razem na gracza);
      // zemsta na tym, kto ostatnio napadł nasze budowle, mniej chętnie na cel, który już biją inni komputery,
      // i stała, osobna dla każdego komputera skłonność (żeby nie wybierały identycznie)
      const raid = g.raidedBy[this.team];
      if (raid && raid[0] === t && g.time - raid[1] < 240) d *= 0.5;
      const others = [...g.bots, ...g.keepers.values()].filter(b => b !== this && !g.defeated[b.team] && b.targetTeam === t).length;
      d *= 1 + 0.5 * others;
      d *= 0.85 + (((this.team * 7919 + t * 104729) % 31) / 30) * 0.3;
      // Korona: ród bliski korony (80% potrzebnych ziem) staje się celem wszystkich
      if (lead && lead[0] === t) d *= 0.3;
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  /** Punkt ataku na drużynę: najbliższy jej budynek (nie mur), a gdy ich brak, najbliższa jednostka. */
  /**
   * Wymarsz fali: piechota i strzelcy w szyku zwartym (strzelcy z tyłu), jazda wręcz osobno, łukiem na skrzydło,
   * żeby uderzyć z boku (łatwy komputer idzie zwykłą gromadą).
   */
  /**
   * Droga z ominięciem Nawii: jeśli prosta do celu przecina krainę nieumarłych, najpierw punkt obok niej
   * (po bliższej stronie), dopiero stamtąd na cel. Bez tego fale komputera ginęły w Nawii.
   */
  private around(g: Game, from: [number, number], tg: [number, number]): [number, number] {
    const N = g.world.gen.nawia;
    if (!N || !g.nawia?.alive) return tg;
    const gen = g.world.gen, L = Math.hypot(tg[0] - from[0], tg[1] - from[1]);
    let cross = false;
    for (let k = 1; k < 20 && !cross; k++) {
      const x = Math.floor(from[0] + ((tg[0] - from[0]) * k) / 20), y = Math.floor(from[1] + ((tg[1] - from[1]) * k) / 20);
      cross = gen.inNawia(x, y);
    }
    if (!cross || L < 20) return tg;
    // obejście: prostopadle do drogi, za brzegiem krainy
    const mx = (from[0] + tg[0]) / 2, my = (from[1] + tg[1]) / 2;
    let px = -(tg[1] - from[1]) / L, py = (tg[0] - from[0]) / L;
    if ((mx - N.x) * px + (my - N.y) * py < 0) { px = -px; py = -py; }
    // już przy punkcie obejścia (albo tuż obok): dalej prosto na cel, inaczej oddział krążyłby w miejscu
    const ok = (x: number, y: number) => g.world.inBounds(x, y) && g.world.walkCost(x, y) > 0 && !gen.inNawia(x, y, 4) && Math.hypot(x - from[0], y - from[1]) > 10;
    for (const extra of [14, 24, 36]) {
      const x = Math.round(N.x + px * (N.r + extra)), y = Math.round(N.y + py * (N.r + extra));
      if (ok(x, y)) return [x, y];
      const x2 = Math.round(N.x - px * (N.r + extra)), y2 = Math.round(N.y - py * (N.r + extra));
      if (ok(x2, y2)) return [x2, y2];
    }
    return tg;
  }

  /**
   * Desant: wojsko wsiada na kogi, kogi płyną pod cel i wysadzają. Zwraca true, póki desant trwa
   * (wtedy fala nie jest uznawana za rozbitą, choć jej ludzie są na pokładzie).
   */
  private seaLeg(g: Game): boolean {
    const S = this.s.sea!, me = this.team;
    const ships = S.ships.map(id => g.unit(id)).filter((u): u is Unit => !!u && u.hp > 0);
    if (!ships.length) { this.s.sea = undefined; return false; }
    const aboard = ships.reduce((n, s) => n + (s.cargo?.length ?? 0), 0);
    if (S.phase === 'load') {
      const ashore = S.ids.map(id => g.unit(id)).filter((u): u is Unit => !!u && u.hp > 0);
      // wszyscy na pokładzie albo minął czas: w drogę (spóźnieni zostają)
      if (!ashore.length || g.time > S.until) {
        if (!aboard) { this.s.sea = undefined; return false; }
        for (const u of ashore) if (u.order.k === 'board') g.command(me, { t: 'stop', ids: [u.id] });
        g.command(me, { t: 'unload', ids: ships.map(s => s.id), x: S.tx, y: S.ty });
        // statki nie dopłyną do brzegu celu (inne morze, jezioro): desant odwołany, cel odkładamy
        if (!ships.some(s => s.order.k === 'unload')) {
          g.command(me, { t: 'unload', ids: ships.map(s => s.id), x: -1, y: -1 });
          if (this.s.target >= 0) (this.s.noReach ??= {})[this.s.target] = g.time + 300;
          this.s.sea = undefined; this.s.target = -1;
          return false;
        }
        S.phase = 'sail'; S.until = g.time + 400;
      }
      return true;
    }
    // rejs: gdy ładownie puste (wysadzeni) albo rejs trwa za długo, dalej jak zwykła fala
    if (!aboard || g.time > S.until) {
      if (aboard) g.command(me, { t: 'unload', ids: ships.map(s => s.id), x: -1, y: -1 });
      this.s.sea = undefined;
      return false;
    }
    return true;
  }

  private launch(g: Game, go: Unit[], target: [number, number]) {
    const me = this.team;
    // cel za wodą: desant kogami (jeśli są), inaczej czekamy na flotę
    // (sprawdzamy od żołnierza najbliżej środka grupy: sam środek rozproszonej grupy bywa w jeziorze)
    const [mx, my] = this.centroid(go);
    const mid = go.reduce((b, u) => ((u.x - mx) ** 2 + (u.y - my) ** 2 < (b.x - mx) ** 2 + (b.y - my) ** 2 ? u : b), go[0]);
    const from: [number, number] = [Math.floor(mid.x), Math.floor(mid.y)];
    if (!g.landReach(from, target)) {
      this.s.needSea = true;
      const ships = g.units.filter(u => u.team === me && UNITS[u.type].capacity && u.hp > 0 && u.order.k === 'idle' && !(u.cargo?.length));
      if (!ships.length) { this.s.target = -1; this.s.attackAt = g.time + 60; return; }
      const cap = ships.reduce((s, sh) => s + g.capOf(sh), 0), riders = go.slice(0, cap);
      riders.forEach((u, i) => g.command(me, { t: 'board', ids: [u.id], ship: ships[i % ships.length].id }));
      this.s.sea = { ships: ships.map(s => s.id), ids: riders.map(u => u.id), tx: target[0], ty: target[1], phase: 'load', until: g.time + 70 };
      this.s.sent = riders.map(u => u.id);
      return;
    }
    const tg = this.around(g, this.centroid(go), target);
    if (this.diff === 'latwy' || go.length < 4) { g.command(me, { t: 'amove', ids: go.map(u => u.id), x: tg[0], y: tg[1] }); return; }
    const riders = go.filter(u => UNITS[u.type].mounted && !UNITS[u.type].ranged);
    const foot = go.filter(u => !riders.includes(u));
    if (foot.length) g.command(me, { t: 'amove', ids: foot.map(u => u.id), x: tg[0], y: tg[1], form: foot.length >= 3 ? 'linia' : undefined });
    if (!riders.length) return;
    const [cx, cy] = this.centroid(go);
    let dx = tg[0] - cx, dy = tg[1] - cy;
    const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    const side = this.rng.next() < 0.5 ? 1 : -1, off = Math.min(16, L * 0.35);
    // punkt na skrzydle: przed celem i w bok; jeśli to woda albo skały, jazda idzie prosto
    const fx = Math.round(tg[0] - dx * off * 0.5 - dy * off * side), fy = Math.round(tg[1] - dy * off * 0.5 + dx * off * side);
    const ok = g.world.inBounds(fx, fy) && g.world.walkCost(fx, fy) > 0;
    g.command(me, { t: 'amove', ids: riders.map(u => u.id), x: ok ? fx : tg[0], y: ok ? fy : tg[1], form: riders.length >= 3 ? 'klin' : undefined });
  }

  private targetPoint(g: Game, team: number, from: [number, number]): [number, number] | null {
    let best: [number, number] | null = null, bd = Infinity;
    // 0.63: fala trudnego i średniego najpierw zajmuje żupę rywala (bogatą, potem bliską), jeśli leży bliżej niż jego zamek;
    // stoi przy niej, aż żupa będzie nasza, a po 240 s bez skutku ją pomija
    if (!this.keeper && this.diff !== 'latwy' && g.places) {
      const th = g.buildings.filter(b => b.team === team && b.kind === 'townhall').map(b => Math.hypot(b.x - from[0], b.y - from[1]));
      const castle = th.length ? Math.min(...th) : Infinity;
      const zs = g.places.s.sites.filter(s => s.kind === 'zupa' && s.owner === team && s.id !== this.s.zuSkip)
        .sort((a, b) => Number(!!b.rich) - Number(!!a.rich) || Math.hypot(a.x - from[0], a.y - from[1]) - Math.hypot(b.x - from[0], b.y - from[1]));
      for (const z of zs) {
        if (Math.hypot(z.x - from[0], z.y - from[1]) >= castle) continue;
        if (this.s.zuId !== z.id || this.s.zuSince === undefined) { this.s.zuId = z.id; this.s.zuSince = g.time; }
        if (g.time - this.s.zuSince > 240) { this.s.zuSkip = z.id; this.s.zuSince = undefined; continue; }
        return [z.x + 1, z.y + 1];
      }
    }
    // Korona: warownie i fortece rywala (ogniwa łańcucha ziem) są ważniejsze niż najbliższa chata
    const korona = !!g.war?.rules;
    for (const b of g.buildings) {
      if (b.team !== team || BUILDINGS[b.kind].wall || BUILDINGS[b.kind].gate) continue;
      const d = Math.hypot(b.x - from[0], b.y - from[1]) * (korona && (b.kind === 'warownia' || b.kind === 'forteca') ? 0.6 : 1);
      if (d < bd) { bd = d; best = [b.x + Math.floor(b.size / 2), b.y + b.size]; }
    }
    if (best) return best;
    for (const u of g.units) {
      if (u.team !== team || u.hp <= 0) continue;
      const d = Math.hypot(u.x - from[0], u.y - from[1]);
      if (d < bd) { bd = d; best = [Math.floor(u.x), Math.floor(u.y)]; }
    }
    return best;
  }

  // ---------- bohater ----------

  private heroSpells(g: Game, h: Unit) {
    const spells = UNITS[h.type].hero!;
    const foes = g.units.filter(u => u.hp > 0 && g.isEnemy(u.team, this.team) && !UNITS[u.type].animal && Math.hypot(u.x - h.x, u.y - h.y) < 9);
    if (!foes.length) return;
    const near = foes.sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y));
    for (let i = 0; i < spells.length; i++) {
      const id = spells[i], sp = SPELLS[id];
      if (h.scd[i] > 0 || h.mana < sp.mana || h.order.k === 'cast') continue;
      if (id === 'leczenie') {
        const hurt = g.units.filter(u => u.team === this.team && u.hp < u.maxHp * 0.6 && Math.hypot(u.x - h.x, u.y - h.y) < 7);
        if (hurt.length < 3) continue;
        const [cx, cy] = this.centroid(hurt);
        g.command(this.team, { t: 'cast', id: h.id, spell: id, x: Math.floor(cx), y: Math.floor(cy) });
        return;
      }
      if (sp.target === 'self') {
        const close = near.filter(u => Math.hypot(u.x - h.x, u.y - h.y) < (sp.radius || 5)).length;
        if (close < (id === 'wilki' ? 1 : 2)) continue;
        g.command(this.team, { t: 'cast', id: h.id, spell: id });
        return;
      }
      if (sp.target === 'unit') { g.command(this.team, { t: 'cast', id: h.id, spell: id, unit: near[0].id }); return; }
      // czar na miejsce: w środek najbliższej grupy
      const group = near.filter(u => Math.hypot(u.x - near[0].x, u.y - near[0].y) < sp.radius + 1);
      if (group.length < 2) continue;
      const [cx, cy] = this.centroid(group);
      g.command(this.team, { t: 'cast', id: h.id, spell: id, x: Math.floor(cx), y: Math.floor(cy) });
      return;
    }
  }
}
