// Misje: łowy na artefakt (pogłoska → kamień wróżebny → strzeżona kryjówka), bitwa o złoża (punkty do zajęcia
// i utrzymania, dające dochód) oraz kampania z fabułą (kolejne scenariusze z celami i opowieścią).
import type { Game } from './game';
import { ARTIFACTS, ARTIFACT_LIST, ArtifactId, Res, UNITS, UnitType, canCapture } from './rules';
import { Rng } from './rng';
import { T, isWaterLevel } from './terrain';

// ---------- łowy na artefakt ----------

export interface Hunt {
  id: number; kind: ArtifactId;
  /** clue: trzeba dotrzeć do kamienia wróżebnego; lair: kryjówka znana; done: artefakt zdobyty. */
  stage: 'clue' | 'lair' | 'done';
  cx: number; cy: number; lx: number; ly: number;
  /** Kto odczytał wskazówkę (wie, gdzie jest kryjówka); pozostali dowiadują się po czasie. */
  finder: number; reveal: number;
}
/** Pierwsza pogłoska (s od czasu pokoju), odstęp między łowami, najwięcej łowów w grze. */
const HUNT_FIRST = 360, HUNT_EVERY = 780, HUNT_MAX = 3;

// ---------- złoża ----------

export interface ResPoint {
  id: number; x: number; y: number; res: Res;
  /** Właściciel (−1: niczyje), kto przejmuje i postęp 0..1. */
  owner: number; capTeam: number; cap: number;
}
export const POINT_NAMES: Partial<Record<Res, string>> = { gold: 'Złota żyła', iron: 'Bogata ruda', stone: 'Kamieniołom' };
/** Dochód z utrzymanego złoża (na sekundę) i czas przejęcia (s, jednym żołnierzem; do czterech szybciej). */
export const POINT_INCOME: Partial<Record<Res, number>> = { gold: 1, iron: 0.8, stone: 1 };
const POINT_CAPTURE = 20, POINT_R = 3.5;

// ---------- kampania ----------

export type GoalKind = 'build' | 'army' | 'res' | 'hold' | 'find' | 'kill' | 'win' | 'unit' | 'chain' | 'lands';
export interface Goal { text: string; kind: GoalKind; what?: string; n?: number; }
export interface Mission {
  title: string; intro: string; outro: string;
  seed: string; size: number; type: 'kontynent' | 'lad' | 'wyspy';
  bots: number; difficulty: 'latwy' | 'sredni' | 'trudny';
  /** Imiona przeciwników (drużyny 1, 2…). */
  rivals: string[];
  goals: Goal[];
  /** Samouczek: osobna lista w menu, bez bestii, ludów i wydarzeń (spokojna nauka). */
  tutorial?: boolean;
  /** Pokój na starcie (s) zamiast zwykłego z tempa gry (lekcja walki: krótki, żeby dało się walczyć od razu po zebraniu drużyny). */
  peace?: number;
  /** Lekcja Korony: ziemie, stolica i łańcuch jak w trwałym świecie (szybsze przejmowanie ziemi). */
  korona?: boolean;
}
export const CAMPAIGN: Mission[] = [
  {
    title: 'Gród nad Wartą',
    intro: 'Młody kniaź obejmuje gród po ojcu. Za lasem rośnie w siłę wrogi wojewoda Dobek, który nie uznaje twojej władzy. Postaw koszary, wyszkol drużynę, napełnij spichrze i rozpraw się z buntownikiem.',
    outro: 'Gród Dobka płonie, a jego ludzie przysięgają ci wierność. Ziemie nad Wartą są twoje. Kupcy przynoszą jednak wieść o bogatych złożach na wschodzie, o które walczą sąsiedzi.',
    seed: 'warta-966', size: 128, type: 'lad', bots: 1, difficulty: 'latwy', rivals: ['Wojewoda Dobek'],
    goals: [
      { text: 'Zbuduj koszary', kind: 'build', what: 'barracks', n: 1 },
      { text: 'Wyszkol drużynę: 8 żołnierzy', kind: 'army', n: 8 },
      { text: 'Zgromadź 800 żywności', kind: 'res', what: 'food', n: 800 },
      { text: 'Pokonaj wojewodę Dobka', kind: 'win' },
    ],
  },
  {
    title: 'Bitwa o złoża',
    intro: 'Na wschodzie leżą złota żyła, bogata ruda i kamieniołom. Kto je utrzyma, utrzyma też wojsko. Książę Lestek już tam ciągnie. Zajmij dwa złoża naraz i utrzymaj je przez trzy minuty albo pokonaj Lestka.',
    outro: 'Złoża są twoje, a skarbiec pęka w szwach. Tej zimy z północy przychodzą jednak złe wieści: Czarny Smok Eenhedver obudził się w swojej jamie i pali osady.',
    seed: 'zloza-1000', size: 192, type: 'kontynent', bots: 1, difficulty: 'sredni', rivals: ['Książę Lestek'],
    goals: [
      { text: 'Zajmij pierwsze złoże', kind: 'hold', n: 1 },
      { text: 'Utrzymaj dwa złoża naraz przez 3 minuty', kind: 'hold', n: 2 },
    ],
  },
  {
    title: 'Łowy na Eenhedvera',
    intro: 'Eenhedver, Czarny Smok, co kilka minut wylatuje z jamy na mroźnej północy i pali osady. Wzmocnij gród, zbierz strzelców i czarodziejów (w locie sięgną go tylko oni), odnajdź jamę i zgładź bestię.',
    outro: 'Eenhedver padł. Pieśni o twoim czynie niosą się od północy po morze, a Serce Smoka bije teraz w twoim skarbcu. Korona Północy należy do ciebie.',
    seed: 'czarny-smok', size: 256, type: 'lad', bots: 0, difficulty: 'latwy', rivals: [],
    goals: [
      { text: 'Odnajdź jamę Eenhedvera na mroźnej północy', kind: 'find' },
      { text: 'Zgładź Eenhedvera', kind: 'kill', what: 'eenhedver' },
    ],
  },
  // ---------- samouczek: cztery krótkie lekcje (dopisane na końcu, numery scenariuszy kampanii się nie zmieniają) ----------
  {
    title: 'Osada', tutorial: true,
    intro: 'Pierwsza lekcja: osada. Chłopi zbierają surowce i stawiają budynki. Zaznacz chłopa (kliknij albo stuknij go; kilku obrysujesz myszą albo przytrzymaniem palca), wybierz budynek na dolnym pasku i wskaż miejsce na mapie. Rozkaz pracy: prawy przycisk myszy na drzewo, krzak albo skałę (na telefonie: stuknij je przy zaznaczonych chłopach). Nikt cię tu nie napadnie.',
    outro: 'Osada stoi na mocnych nogach: masz dom, farmę, drewno i nowych chłopów. Czas pomyśleć o obronie. Gdy w zamku zbadasz epokę Gród, postaw Bibliotekę: pisze księgi potrzebne do kolejnych epok, a chłopi w środku (skrybowie) piszą szybciej. Do Królestwa potrzebujesz też soli: zajmij żupę solną (biała hałda między twoim grodem a środkiem mapy).',
    seed: 'nauka-osada', size: 128, type: 'kontynent', bots: 0, difficulty: 'latwy', rivals: [],
    goals: [
      { text: 'Zbuduj dom: zaznacz chłopa, przycisk „Dom”, kliknij wolne miejsce', kind: 'build', what: 'house', n: 1 },
      { text: 'Zbuduj farmę: niewyczerpana żywność dla jednego chłopa', kind: 'build', what: 'farm', n: 1 },
      { text: 'Zgromadź 300 drewna: chłopi na las (PPM albo stuknięcie drzewa)', kind: 'res', what: 'wood', n: 300 },
      { text: 'Wyszkol nowych chłopów w zamku, aż będzie ich 8 (zaznacz zamek, przycisk „Chłop”)', kind: 'unit', what: 'peasant', n: 8 },
    ],
  },
  {
    title: 'Wojsko', tutorial: true,
    intro: 'Druga lekcja: wojsko. Koszary szkolą piechotę i strzelców; zaznacz koszary i wybierz jednostkę na pasku, a wskazanie miejsca na mapie (PPM albo stuknięcie) wyznaczy punkt zbiórki. Baszta sama strzela do wrogów, a wojsko w środku (wskaż basztę zaznaczonym wojskiem) dokłada strzały. Panel „Dowództwo” na górnym pasku (klawisz K) pokazuje całe wojsko.',
    outro: 'Masz drużynę i basztę. Następna lekcja: prawdziwa walka.',
    seed: 'nauka-wojsko', size: 128, type: 'kontynent', bots: 0, difficulty: 'latwy', rivals: [],
    goals: [
      { text: 'Zbuduj koszary', kind: 'build', what: 'barracks', n: 1 },
      { text: 'Wyszkol 2 łuczników: strzelają z daleka', kind: 'unit', what: 'archer', n: 2 },
      { text: 'Wyszkol drużynę: 6 żołnierzy', kind: 'army', n: 6 },
      { text: 'Postaw basztę przy osadzie', kind: 'build', what: 'baszta', n: 1 },
    ],
  },
  {
    title: 'Walka', tutorial: true,
    intro: 'Trzecia lekcja: walka. Za lasem siedzi rozbójnik Wilczur; przez pierwsze dwie minuty obowiązuje rozejm, więc zbierz drużynę. Potem zaznacz wojsko i wskaż wroga (PPM albo stuknięcie), żeby go zaatakować; przycisk „Atak” (klawisz C) i wskazanie miejsca to marsz z walką po drodze. Szyk zwarty chroni od przodu, cios z boku i z tyłu boli bardziej, a wojsko bez ducha ucieka: chorąży podtrzymuje morale.',
    peace: 120,
    outro: 'Wilczur pokonany. Zostało ostatnie: morze.',
    seed: 'nauka-walka', size: 128, type: 'kontynent', bots: 1, difficulty: 'latwy', rivals: ['Rozbójnik Wilczur'],
    goals: [
      { text: 'Zbierz drużynę: 8 żołnierzy', kind: 'army', n: 8 },
      { text: 'Pokonaj Wilczura: zburz jego budynki i rozbij wojsko', kind: 'win' },
    ],
  },
  {
    title: 'Flota', tutorial: true,
    intro: 'Czwarta lekcja: flota. Twoja wyspa jest mała, a jarl Halvard mieszka za wodą. Postaw przystań na brzegu, zbuduj kogę, zaznacz oddział i wskaż kogę (PPM albo stuknięcie: wsiądą), potem zaznacz kogę i wskaż brzeg wroga: popłynie i wysadzi wojsko.',
    peace: 300,
    outro: 'Halvard pokonany, a ty znasz już wszystkie podstawy. Spróbuj kampanii albo Podboju z komputerem.',
    seed: 'nauka-flota', size: 192, type: 'wyspy', bots: 1, difficulty: 'latwy', rivals: ['Jarl Halvard'],
    goals: [
      { text: 'Postaw przystań na brzegu (co najmniej trzy kafelki wody)', kind: 'build', what: 'przystan', n: 1 },
      { text: 'Zbuduj kogę w przystani', kind: 'unit', what: 'kog', n: 1 },
      { text: 'Przepłyń z wojskiem i pokonaj Halvarda', kind: 'win' },
    ],
  },
  {
    title: 'Korona', tutorial: true, korona: true,
    intro: 'Piąta lekcja: Korona, czyli jak zdobywa się ziemie w trwałym świecie. Ziemie liczą się od stolicy (twój gród startowy): na minimapie złota korona to stolica, a złote linie to łańcuch. Warownia zajmuje ziemię tylko wtedy, gdy stoi najwyżej 72 pola od stolicy albo od innej warowni w łańcuchu; podgląd budowy ostrzeże, gdy będzie za daleko. Zwykłe budowle liczą się tylko blisko warowni i grodów. Ziemia zmienia pana po chwili przewagi (w lekcji minuta, w Koronie 10 minut). Na potrzeby lekcji skarbiec jest pełny, a epoka Grodu (warownie) jest już osiągnięta.',
    outro: 'Masz łańcuch i ziemie: tak samo zdobywa się je w Koronie. Pamiętaj: gdy stolica padnie, po 10 minutach staje się nią najstarszy Zamek, a pod twoją nieobecność ród prowadzi namiestnik.',
    seed: 'nauka-korona', size: 512, type: 'kontynent', bots: 1, difficulty: 'latwy', rivals: ['Ród Wiślan'], peace: 1800,
    goals: [
      { text: 'Postaw warownię w łańcuchu: najwyżej 72 pola od stolicy (złota korona na minimapie)', kind: 'chain', n: 1 },
      { text: 'Przedłuż łańcuch: druga warownia najwyżej 72 pola od pierwszej', kind: 'chain', n: 2 },
      { text: 'Zajmij 3 ziemie (licznik w panelu misji; ziemia przechodzi po minucie przewagi)', kind: 'lands', n: 3 },
    ],
  },
];
/** Utrzymanie dwóch złóż w kampanii (s). */
const HOLD_TIME = 180;

export interface MissionsState {
  rng: number;
  hunts: Hunt[]; nextHunt: number; huntN: number;
  points: ResPoint[];
  /** Kampania: numer scenariusza (−1: brak), który cel trwa, od kiedy liczy się utrzymanie. */
  camp: number; goal: number; holdSince: number;
}

export class Missions {
  s: MissionsState;
  private rng: Rng;
  constructor(seed: number, camp: number) {
    this.rng = new Rng((seed ^ 0x2f6b8a1d) >>> 0);
    this.s = { rng: 0, hunts: [], nextHunt: 0, huntN: 0, points: [], camp, goal: 0, holdSince: -1 };
  }
  save(): MissionsState { this.s.rng = this.rng.state; return JSON.parse(JSON.stringify(this.s)); }
  load(st: MissionsState) { this.s = st; this.rng.state = st.rng >>> 0; }
  private r() { return this.rng.next(); }
  get mission(): Mission | null { return this.s.camp >= 0 ? CAMPAIGN[this.s.camp] ?? null : null; }

  /** Miejsce z dala od baz, osiągalne pieszo od pierwszej bazy. */
  private spot(g: Game, far: number, taken: [number, number][], gap: number): [number, number] | null {
    const S = g.world.size;
    for (let tries = 0; tries < 600; tries++) {
      const x = 12 + Math.floor(this.r() * (S - 24)), y = 12 + Math.floor(this.r() * (S - 24));
      // szybkie odsianie wody, skał, śniegu i okolic osad, zanim policzymy dokładne miejsce
      const tt = g.world.terrain(x, y);
      if (isWaterLevel(tt) || tt === T.ROCK || tt === T.SNOW || tt === T.SNOWFIELD) continue;
      if (g.spawns.some(s => Math.hypot(s[0] - x, s[1] - y) < far - 6)) continue;
      const p = g.spotFor(x, y, 2);
      if (!p) continue;
      if (g.spawns.some(s => Math.hypot(s[0] - p[0], s[1] - p[1]) < far)) continue;
      if (taken.some(t => Math.hypot(t[0] - p[0], t[1] - p[1]) < gap)) continue;
      if (g.spawns[0] && !g.reachableFrom([g.spawns[0][0] + 3, g.spawns[0][1] + 3], p)) continue;
      return p;
    }
    return null;
  }

  setup(g: Game) {
    // samouczek: bez złóż i łowów (lekcja ma być prosta)
    if (this.mission?.tutorial) return;
    // złoża: jedno na gracza i jedno więcej, między osadami
    const n = Math.min(6, g.players.filter((_, t) => g.contender(t)).length + 1 + (this.mission ? 1 : 0));
    const taken: [number, number][] = [...g.relics.map(r => [r.x, r.y] as [number, number]), ...(g.places?.s.sites ?? []).map(s => [s.x, s.y] as [number, number])];
    const kinds: Res[] = ['gold', 'iron', 'stone'];
    for (let i = 0; i < n; i++) {
      const p = this.spot(g, 16 + g.world.size * 0.05, taken, 18);
      if (!p) continue;
      taken.push(p);
      g.clearAround(p[0], p[1], 2);
      this.s.points.push({ id: g.newId(), x: p[0], y: p[1], res: kinds[i % 3], owner: -1, capTeam: -1, cap: 0 });
      // strażnicy złoża (gdy są bestie): niedźwiedzie przy rudzie, wilki przy złocie
      if (g.beastTeam >= 0) {
        const guard: [UnitType, number][] = i % 2 ? [['bear', 2]] : [['wolf', 3]];
        for (const u of g.spawnUnits(g.beastTeam, p[0] + 1, p[1] + 1, guard)) { u.hx = p[0]; u.hy = p[1]; }
      }
    }
    this.s.nextHunt = HUNT_FIRST;
    if (this.mission) g.story(-1, `${this.mission.title}. ${this.mission.intro}`, -1, 'story');
    // łowy na smoka: pierwszy lot po 12 minutach (zwykle smok śpi dłużej)
    if (this.mission?.goals.some(gl => gl.what === 'eenhedver')) for (const f of g.wilds?.s.flights ?? []) f.next = 720;
  }

  update(g: Game) {
    if (g.steps % 30 !== 7) return;
    if (!this.mission?.tutorial) { this.updatePoints(g); this.updateHunts(g); }
    this.updateCampaign(g);
  }

  // ---------- złoża ----------

  private updatePoints(g: Game) {
    for (const p of this.s.points) {
      // kto stoi przy złożu: uzbrojeni rywale (i bestie, które blokują przejęcie)
      const here = g.unitsNear(p.x + 0.5, p.y + 0.5, POINT_R + 1).filter(u => u.hp > 0 && canCapture(u.type) && !u.air && Math.hypot(u.x - p.x - 0.5, u.y - p.y - 0.5) <= POINT_R);
      const teams = new Set(here.map(u => u.team));
      const beasts = here.some(u => u.team === g.beastTeam);
      const sides = [...teams].filter(t => g.contender(t));
      // jedna strona (albo sojusznicy) bez bestii przejmuje; spór wstrzymuje
      const one = sides.length && !beasts && sides.every(a => sides.every(b => g.friends(a, b))) ? sides[0] : -1;
      if (one >= 0 && (p.owner < 0 || !g.friends(one, p.owner))) {
        const k = Math.min(4, here.filter(u => g.friends(u.team, one)).length);
        if (p.capTeam !== one) { p.capTeam = one; p.cap = 0; }
        p.cap += (0.5 + k * 0.5) / POINT_CAPTURE;
        if (p.cap >= 1) {
          const old = p.owner;
          p.owner = one; p.cap = 0; p.capTeam = -1;
          g.msg(one, `Zajęto złoże: ${POINT_NAMES[p.res]} (+${Math.round(POINT_INCOME[p.res]! * 60)} na minutę)`, 'info', [p.x, p.y]);
          if (old >= 0) g.msg(old, `Utracono złoże: ${POINT_NAMES[p.res]}`, 'alert', [p.x, p.y]);
          g.deed(one, 'wojna', 2);
        }
      } else if (one < 0 && !sides.length) p.cap = Math.max(0, p.cap - 0.05);
      if (p.owner >= 0 && !g.defeated[p.owner]) g.players[p.owner].res[p.res] += POINT_INCOME[p.res]!;
    }
  }

  // ---------- łowy na artefakt ----------

  private updateHunts(g: Game) {
    const t = g.time;
    // nowa pogłoska
    const active = this.s.hunts.some(h => h.stage !== 'done');
    if (!active && this.s.huntN < HUNT_MAX && t >= this.s.nextHunt) this.startHunt(g);
    for (const h of this.s.hunts) {
      if (h.stage === 'clue') {
        const reader = g.unitsNear(h.cx + 0.5, h.cy + 0.5, 3).find(u => u.hp > 0 && g.contender(u.team) && !UNITS[u.type].animal && Math.hypot(u.x - h.cx - 0.5, u.y - h.cy - 0.5) <= 2);
        if (!reader) continue;
        h.stage = 'lair'; h.finder = reader.team; h.reveal = t + 120;
        this.guardLair(g, h);
        g.relics.push({ id: h.id, kind: h.kind, x: h.lx, y: h.ly });
        g.msg(reader.team, `Kamień wróżebny wskazuje kryjówkę: ${ARTIFACTS[h.kind].name}. Strzegą jej potwory.`, 'alert', [h.lx, h.ly]);
        for (const o of g.contenders()) if (o !== reader.team) g.msg(o, `${g.names[reader.team]} odczytał kamień wróżebny. Za dwie minuty wieść o kryjówce rozejdzie się po krainie.`, 'warn', [h.cx, h.cy]);
      } else if (h.stage === 'lair') {
        if (!g.relics.some(r => r.id === h.id)) { h.stage = 'done'; this.s.nextHunt = t + HUNT_EVERY; continue; }
        if (h.reveal > 0 && t >= h.reveal) {
          h.reveal = 0;
          for (const o of g.contenders()) if (o !== h.finder) g.msg(o, `Wieść niesie: ${ARTIFACTS[h.kind].name} spoczywa w kryjówce. Kto pierwszy, ten lepszy!`, 'alert', [h.lx, h.ly]);
        }
      }
    }
  }

  private startHunt(g: Game) {
    const owned = new Set(g.players.flatMap(P => P.relics));
    const onMap = new Set(g.relics.map(r => r.kind));
    const free = ARTIFACT_LIST.filter(a => !owned.has(a) && !onMap.has(a));
    if (!free.length) { this.s.huntN = HUNT_MAX; return; }
    const taken: [number, number][] = [...this.s.points.map(p => [p.x, p.y] as [number, number]), ...g.relics.map(r => [r.x, r.y] as [number, number])];
    const clue = this.spot(g, 14 + g.world.size * 0.05, taken, 14);
    if (!clue) { this.s.nextHunt = g.time + 120; return; }
    let lair: [number, number] | null = null;
    for (let i = 0; i < 6 && !lair; i++) { const p = this.spot(g, 22 + g.world.size * 0.06, [...taken, clue], 14); if (p && Math.hypot(p[0] - clue[0], p[1] - clue[1]) > 16) lair = p; }
    if (!lair) { this.s.nextHunt = g.time + 120; return; }
    const kind = free[Math.floor(this.r() * free.length)];
    this.s.hunts.push({ id: g.newId(), kind, stage: 'clue', cx: clue[0], cy: clue[1], lx: lair[0], ly: lair[1], finder: -1, reveal: 0 });
    this.s.huntN++;
    g.clearAround(clue[0], clue[1], 1);
    g.story(-1, `Pogłoska: ${ARTIFACTS[kind].name} (${ARTIFACTS[kind].info}) spoczywa w strzeżonej kryjówce. Drogę zna kamień wróżebny – kto pierwszy do niego dotrze, ten pozna miejsce.`, -1, 'alert', clue);
  }

  private guardLair(g: Game, h: Hunt) {
    g.clearAround(h.lx, h.ly, 2);
    if (g.beastTeam < 0) return;
    const lv = g.maxEpoch();
    const guard: [UnitType, number][] = lv >= 2 ? [['golem', 1], ['wolf', 3]] : [['bear', 1], ['wolf', 3]];
    for (const u of g.spawnUnits(g.beastTeam, h.lx + 1, h.ly + 1, guard)) { u.hx = h.lx; u.hy = h.ly; }
  }

  // ---------- kampania ----------

  private updateCampaign(g: Game) {
    const m = this.mission;
    if (!m || g.winners !== null) return;
    const me = g.humanTeams()[0];
    if (me === undefined) return;
    if (g.defeated[me]) { g.winners = []; return; }
    while (this.s.goal < m.goals.length && this.done(g, me, m.goals[this.s.goal])) {
      this.s.goal++;
      if (this.s.goal < m.goals.length) g.story(me, `Cel osiągnięty. Teraz: ${m.goals[this.s.goal].text}.`, -1, 'story');
    }
    if (this.s.goal >= m.goals.length) {
      g.story(-1, `${m.title}: zwycięstwo! ${m.outro}`, -1, 'story');
      g.winners = [me];
    }
  }

  /** Czy cel jest spełniony (cel „utrzymaj” liczy czas od chwili, gdy warunek zaczął być spełniony). */
  private done(g: Game, me: number, goal: Goal): boolean {
    const P = g.players[me];
    switch (goal.kind) {
      case 'build': return g.buildings.filter(b => b.team === me && b.done && b.kind === goal.what).length >= (goal.n ?? 1);
      case 'army': return g.units.filter(u => u.team === me && canCapture(u.type) && u.type !== 'king' && u.life <= 0).length >= (goal.n ?? 1);
      case 'res': return P.res[goal.what as Res] >= (goal.n ?? 0);
      case 'win': return g.contenders().filter(t => t !== me).every(t => g.defeated[t]);
      case 'hold': {
        const held = this.s.points.filter(p => p.owner === me).length >= (goal.n ?? 1);
        if ((goal.n ?? 1) <= 1) return held;
        if (!held) { this.s.holdSince = -1; return g.contenders().filter(t => t !== me).every(t => g.defeated[t]); }
        if (this.s.holdSince < 0) { this.s.holdSince = g.time; g.msg(me, `Trzymasz dwa złoża: jeszcze ${HOLD_TIME / 60} minuty!`, 'info'); }
        return g.time - this.s.holdSince >= HOLD_TIME;
      }
      case 'find': {
        const j = g.wilds?.s.nests.find(n => n.kind === 'jama');
        if (!j) return true;
        return g.units.some(u => u.team === me && u.hp > 0 && Math.hypot(u.x - j.x, u.y - j.y) < 12);
      }
      case 'kill': return !g.units.some(u => u.type === goal.what && u.hp > 0);
      case 'unit': return g.units.filter(u => u.team === me && u.type === goal.what && u.hp > 0).length >= (goal.n ?? 1);
      case 'chain': return (g.war?.chainAnchors(me).length ?? 0) - 1 >= (goal.n ?? 1);
      case 'lands': return (g.war?.view(g, me).own.find(([t]) => t === me)?.[1] ?? 0) >= (goal.n ?? 1);
    }
  }
}

// ---------- widok dla interfejsu ----------

export interface MissionsView {
  hunts: { id: number; kind: ArtifactId; stage: 'clue' | 'lair'; x: number; y: number; mine: boolean }[];
  points: { id: number; x: number; y: number; res: Res; owner: number; capTeam: number; cap: number }[];
  camp: { n: number; title: string; goals: { text: string; done: boolean }[]; hold: number } | null;
}
export function missionsView(g: Game, team: number): MissionsView | null {
  const M = g.missions;
  if (!M) return null;
  const vis = g.visionFor(team);
  const m = M.mission;
  return {
    hunts: M.s.hunts.filter(h => h.stage !== 'done').map(h => {
      const known = h.stage === 'lair' && (h.finder === team || h.reveal === 0);
      return { id: h.id, kind: h.kind, stage: known ? 'lair' as const : 'clue' as const, x: known ? h.lx : h.cx, y: known ? h.ly : h.cy, mine: h.finder === team };
    }),
    points: M.s.points.filter(p => !vis || vis.isExplored(p.x, p.y) || p.owner === team).map(p => ({ id: p.id, x: p.x, y: p.y, res: p.res, owner: p.owner, capTeam: p.capTeam, cap: Math.round(p.cap * 100) / 100 })),
    camp: m ? { n: M.s.camp, title: m.title, goals: m.goals.map((gl, i) => ({ text: gl.text, done: i < M.s.goal })), hold: M.s.holdSince >= 0 ? Math.max(0, Math.ceil(HOLD_TIME - (g.time - M.s.holdSince))) : -1 } : null,
  };
}
