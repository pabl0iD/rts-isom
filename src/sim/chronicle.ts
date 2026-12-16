// Kronika królestwa: ważne chwile rozgrywki zapisane jako dane (czas, rodzaj, drużyny, miejsce, liczby).
// Tekst składamy dopiero przy wyświetlaniu (chronText), więc styl i język można zmienić bez psucia zapisów.
// Wpisy powstają w symulacji, nie w kliencie: na serwerze (także przyszłym, na VPS) kronikę pisze serwer.
import type { Building, Game, Unit } from './game';
import { BUILDINGS, DAY_LENGTH, TECHS, UNITS } from './rules';
import { REALM_FROM } from './regions';
import { MAP_TYPES } from './mapgen';

export const CHRONICLE_VERSION = 1;

export type ChronKind = 'start' | 'epoch' | 'battle' | 'hero' | 'king' | 'boss' | 'build' | 'fall' | 'defeat' | 'win' | 'trade' | 'session' | 'news' | 'vet' | 'fallen' | 'unity';

/** Miejsce: kraina (r), gród drużyny pv (c), osada ludu (n), strona mapy pv 0–7 albo środek 8 (d). */
export type PlaceKind = 'r' | 'c' | 'n' | 'd';

export interface ChronEntry {
  /** Numer kolejny wpisu (rośnie, nie wraca: po nim sieć wie, co już wysłała). */
  id: number;
  /** Czas gry (s). */
  t: number;
  k: ChronKind;
  /** Waga 1–3: 3 to wielka chwila (zwycięstwo, upadek, śmierć króla). */
  w: number;
  /** Drużyny, których dotyczy wpis (-1: nikt, np. dzikie zwierzę). */
  tm?: number[];
  /** Kto widzi wpis, póki gra trwa (brak: wszyscy). */
  vis?: number[];
  x?: number; y?: number;
  pk?: PlaceKind; pl?: string; pv?: number;
  /** Rodzaj jednostki lub budynku, powód porażki albo tekst wieści. */
  s?: string;
  /** Liczby: straty drużyn (w kolejności tm), epoka, rozmiar mapy… */
  n?: number[];
  /** 0.61: imię bohatera albo weterana. */
  nm?: string;
}

export interface ChronicleSave { v: number; e: ChronEntry[]; }

/** Najwięcej wpisów: przy długiej grze najstarsze drobne wpisy znikają pierwsze. */
const MAX = 600;
/** Starcie: polegli w promieniu 16 kafelków, przerwa w walce dłuższa niż 25 s zamyka bitwę. */
const FIGHT_R = 16, FIGHT_GAP = 25, FIGHT_MIN = 6;

interface Fight { x: number; y: number; t0: number; t1: number; n: number; loss: Map<number, number>; foes: Set<number>; }

const NOTABLE = new Set(['forteca', 'warownia', 'baszta', 'przystan', 'swiatynia', 'wieza', 'forge', 'stable', 'market']);
const FALLEN = new Set(['townhall', 'forteca', 'warownia', 'nekropolia']);

export class Chronicle {
  entries: ChronEntry[] = [];
  private nextId = 1;
  private fights: Fight[] = [];
  private built = new Set<string>();
  private won = false;
  /** Kronika sama wysyła komunikat: msg() nie zapisuje go drugi raz jako wieści. */
  posting = false;

  save(): ChronicleSave { return { v: CHRONICLE_VERSION, e: this.entries.map(e => ({ ...e })) }; }
  load(d: ChronicleSave | undefined, g: Game) {
    if (!d || !Array.isArray(d.e)) return;
    // v1: obecny format; nowsze wersje dodadzą tu przekształcenia starszych wpisów
    this.entries = d.e.map(e => ({ ...e }));
    this.nextId = this.entries.reduce((m, e) => Math.max(m, e.id + 1), 1);
    for (const e of this.entries) if (e.k === 'build' && e.tm) this.built.add(`${e.tm[0]}:${e.s}`);
    this.won = !!g.winners;
  }

  /** Wpisy widoczne dla drużyny (po końcu gry wszystkie). */
  view(team: number, all: boolean): ChronEntry[] {
    return all ? this.entries : this.entries.filter(e => !e.vis || e.vis.includes(team));
  }

  add(g: Game, e: Omit<ChronEntry, 'id'>) {
    const entry = { id: this.nextId++, ...e } as ChronEntry;
    this.entries.push(entry);
    if (this.entries.length > MAX) {
      // najpierw znikają najstarsze wieści i drobne wpisy
      const i = this.entries.findIndex(x => x.w <= 1);
      this.entries.splice(i >= 0 ? i : 0, 1);
    }
    // wielkie chwile ogłaszamy od razu: własne od wagi 2, cudze od wagi 3
    if (e.w < 2 || e.k === 'news') return;
    this.posting = true;
    for (let t = 0; t < g.players.length; t++) {
      if (g.players[t].ai || (e.vis && !e.vis.includes(t))) continue;
      const mine = !e.tm || e.tm.includes(t);
      if (e.w >= 3 || mine) g.msg(t, chronText(entry, g.names), 'story', e.x !== undefined ? [e.x, e.y!] : undefined);
    }
    this.posting = false;
  }

  start(g: Game) {
    const humans = g.players.filter((p, t) => !p.ai && g.contender(t)).length;
    this.add(g, { t: g.time, k: 'start', w: 1, s: g.params.type ?? 'kontynent', n: [g.world.size, g.players.filter((_, t) => g.contender(t)).length, humans] });
  }

  epoch(g: Game, team: number, era: number) {
    if (!g.contender(team)) return;
    this.add(g, { t: g.time, k: 'epoch', w: 1, tm: [team], n: [era] });
  }

  built1(g: Game, b: Building) {
    if (!g.contender(b.team) || !NOTABLE.has(b.kind)) return;
    const key = `${b.team}:${b.kind}`;
    if (this.built.has(key) && b.kind !== 'forteca') return;
    this.built.add(key);
    this.add(g, { t: g.time, k: 'build', w: b.kind === 'forteca' ? 2 : 1, tm: [b.team], vis: [b.team], ...placeOf(g, b.x + 1, b.y + 1), s: b.kind });
  }

  buildingDown(g: Game, b: Building, by: number) {
    if (!FALLEN.has(b.kind) || !b.done) return;
    const tm = by >= 0 && by !== b.team ? [b.team, by] : [b.team];
    this.add(g, { t: g.time, k: 'fall', w: b.kind === 'townhall' || b.kind === 'nekropolia' ? 3 : 2, tm, vis: b.kind === 'nekropolia' ? undefined : tm, ...placeOf(g, b.x + 1, b.y + 1), s: b.kind, n: b.fire ? [1] : undefined });
  }

  /** 0.61: żołnierz awansował na Elitę i dostał imię. */
  veteran(g: Game, u: Unit) {
    if (!g.contender(u.team)) return;
    this.add(g, { t: g.time, k: 'vet', w: 1, tm: [u.team], vis: [u.team], ...placeOf(g, u.x, u.y), s: u.type, nm: g.nameOf(u) ?? undefined });
  }

  defeat(g: Game, team: number, why: string) {
    this.add(g, { t: g.time, k: 'defeat', w: 3, tm: [team], s: why });
  }

  unitDied(g: Game, u: Unit) {
    const d = UNITS[u.type], by = u.by ?? -1;
    if (u.type === 'king') this.add(g, { t: g.time, k: 'king', w: 3, tm: [u.team, by], ...placeOf(g, u.x, u.y) });
    else if (d.hero || u.lvl > 0) this.add(g, { t: g.time, k: 'hero', w: 2, tm: [u.team, by], ...placeOf(g, u.x, u.y), s: u.type, n: [u.lvl, u.kl ?? 0], nm: g.nameOf(u) ?? undefined });
    else if (u.rank >= 2 && g.contender(u.team)) this.add(g, { t: g.time, k: 'fallen', w: 2, tm: [u.team, by], vis: [u.team], ...placeOf(g, u.x, u.y), s: u.type, n: [u.kl ?? u.xp], nm: g.nameOf(u) ?? undefined });
    else if (d.boss && by >= 0 && g.contender(by)) this.add(g, { t: g.time, k: 'boss', w: 2, tm: [by], ...placeOf(g, u.x, u.y), s: u.type });
    if (d.animal) return;
    // starcie: polegli blisko siebie i w krótkim odstępie to jedna bitwa
    let f = this.fights.find(q => g.time - q.t1 < FIGHT_GAP && (q.x - u.x) ** 2 + (q.y - u.y) ** 2 < FIGHT_R * FIGHT_R);
    if (!f) { f = { x: u.x, y: u.y, t0: g.time, t1: g.time, n: 0, loss: new Map(), foes: new Set() }; this.fights.push(f); }
    f.n++; f.t1 = g.time;
    f.x += (u.x - f.x) / f.n; f.y += (u.y - f.y) / f.n;
    f.loss.set(u.team, (f.loss.get(u.team) ?? 0) + 1);
    if (by >= 0) f.foes.add(by);
  }

  /** Co dwie sekundy: zamyka ucichłe bitwy, odnotowuje zwycięstwo. */
  update(g: Game) {
    for (const f of this.fights) {
      if (g.time - f.t1 < FIGHT_GAP && !g.over) continue;
      const teams = [...new Set([...f.loss.keys(), ...f.foes])].filter(t => t >= 0);
      if (f.n >= FIGHT_MIN && teams.length >= 2) {
        // najpierw strona, która straciła najmniej
        teams.sort((a, b) => (f.loss.get(a) ?? 0) - (f.loss.get(b) ?? 0));
        const n = teams.map(t => f.loss.get(t) ?? 0);
        this.add(g, { t: f.t0, k: 'battle', w: f.n >= 30 ? 3 : f.n >= 12 ? 2 : 1, tm: teams, vis: teams, ...placeOf(g, f.x, f.y), n: [...n, Math.round(f.t1 - f.t0)] });
      }
      f.n = -1;
    }
    this.fights = this.fights.filter(f => f.n >= 0);
    if (g.winners && !this.won) {
      this.won = true;
      if (g.winners.length) this.add(g, { t: g.time, k: 'win', w: 3, tm: [...g.winners] });
    }
  }

  /** Wieczór Wielkiej Wojny: początek albo koniec z raportem [drużyna, krainy, budowle, wojsko, złoto]×n. */
  /** 0.65, Korona: ród zjednoczył ludy krainy (n: który z kolei w sezonie). */
  unity(g: Game, team: number, nth: number) {
    this.add(g, { t: g.time, k: 'unity', w: 3, tm: [team], n: [nth] });
  }
  session(g: Game, evening: number, start: boolean, report: number[]) {
    this.add(g, { t: g.time, k: 'session', w: start ? 2 : 3, n: [evening, start ? 1 : 0, ...report] });
  }

  /** Pierwszy kurs kupiecki drużyny do danego portu. */
  trade(g: Game, team: number, port: Building, partner: string) {
    if (!g.contender(team)) return;
    this.add(g, { t: g.time, k: 'trade', w: 1, tm: [team], vis: [team], x: port.x + 1, y: port.y + 1, pl: partner });
  }

  news(g: Game, team: number, text: string, at?: [number, number]) {
    this.add(g, { t: g.time, k: 'news', w: 1, vis: team >= 0 ? [team] : undefined, s: text, x: at?.[0], y: at?.[1] });
  }
}

/** Nazwa miejsca: kraina na wielkich mapach, a bliżej grodu lub osady ich nazwa; inaczej strona mapy. */
export function placeOf(g: Game, x: number, y: number): Pick<ChronEntry, 'x' | 'y' | 'pk' | 'pl' | 'pv'> {
  const at = { x: Math.floor(x), y: Math.floor(y) };
  let best: Building | null = null, bd = 22 * 22;
  for (const b of g.buildings) if (b.kind === 'townhall') {
    const d = (b.x + 1.5 - x) ** 2 + (b.y + 1.5 - y) ** 2;
    if (d < bd) { bd = d; best = b; }
  }
  if (best) return { ...at, pk: 'c', pv: best.team };
  const N = g.nations?.list.find(n => !n.gone && (n.x - x) ** 2 + (n.y - y) ** 2 < 20 * 20);
  if (N) return { ...at, pk: 'n', pl: N.name };
  if (g.world.size >= REALM_FROM) return { ...at, pk: 'r', pl: g.world.gen.realm.regionAt(at.x, at.y).name };
  // strona mapy tak, jak widzi ją gracz (widok izometryczny: góra ekranu to malejące x + y)
  const c = g.world.size / 2, sx = (x - c) - (y - c), sy = (x - c) + (y - c);
  if (Math.hypot(sx, sy) < g.world.size * 0.25) return { ...at, pk: 'd', pv: 8 };
  const a = Math.atan2(sx, -sy);
  return { ...at, pk: 'd', pv: ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8 };
}

// ---------- tekst ----------

const SIDES = ['północnych', 'północno-wschodnich', 'wschodnich', 'południowo-wschodnich', 'południowych', 'południowo-zachodnich', 'zachodnich', 'północno-zachodnich'];
const ERA = ['Osada', 'Gród', 'Księstwo', 'Królestwo', 'Korona'];

function where(e: ChronEntry, names: string[]): string {
  switch (e.pk) {
    case 'c': return `pod grodem (${names[e.pv!] ?? '?'})`;
    case 'n': return `pod osadą ${e.pl}`;
    case 'r': return `w krainie ${e.pl}`;
    case 'd': return e.pv === 8 ? 'w sercu mapy' : `na ${SIDES[e.pv!]} rubieżach`;
    default: return '';
  }
}

/** Biernik: traci 1 jednostkę, 2–4 jednostki, 5+ jednostek. */
export function units(n: number): string {
  const d = n % 10, dd = n % 100;
  return `${n} ${n === 1 ? 'jednostkę' : d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? 'jednostki' : 'jednostek'}`;
}

const era = (n: number) => ERA[n] ?? TECHS[`epoka${n}` as keyof typeof TECHS]?.name.replace('Epoka: ', '') ?? `epoka ${n}`;
const uname = (t?: string) => (t && t in UNITS ? UNITS[t as keyof typeof UNITS].name : t ?? '');
const bname = (t?: string) => (t && t in BUILDINGS ? BUILDINGS[t as keyof typeof BUILDINGS].name : t ?? '');

/** Rzeczowy wpis kroniki. */
export function chronText(e: ChronEntry, names: string[]): string {
  const nm = (t?: number) => (t !== undefined && t >= 0 ? names[t] ?? `Drużyna ${t + 1}` : '');
  const by = e.tm && e.tm[1] !== undefined && e.tm[1] >= 0 ? nm(e.tm[1]) : '';
  const w = where(e, names);
  switch (e.k) {
    case 'start': {
      const label = MAP_TYPES.find(m => m.type === e.s)?.label ?? e.s;
      return `Początek kroniki. Mapa: ${label}, ${e.n![0]}×${e.n![0]}; stron w grze: ${e.n![1]}.`;
    }
    case 'epoch': return `${nm(e.tm![0])}: nowa epoka, ${era(e.n![0])}.`;
    case 'battle': {
      const k = e.tm!.length, loss = e.n!.slice(0, k), len = e.n![k] ?? 0;
      const parts = e.tm!.map((t, i) => `${nm(t)} (${loss[i]})`);
      const total = loss.reduce((s, v) => s + v, 0);
      const lead = loss[0] < loss[1] ? `Przewaga: ${nm(e.tm![0])}.` : 'Wynik nierozstrzygnięty.';
      return `Bitwa ${w}${len >= 60 ? `, ${Math.round(len / 60)} min walki` : ''}. Straty: ${parts.join(', ')}, razem ${total}. ${lead}`;
    }
    case 'hero': return `Poległ bohater ${e.nm ? `${e.nm} ` : ''}(${uname(e.s)}${e.n?.[0] ? `, poziom ${e.n[0]}` : ''}${e.n?.[1] ? `, zabitych: ${e.n[1]}` : ''}): ${nm(e.tm![0])}, ${w}${by ? `. Zabójca: ${by}` : ''}.${e.nm ? ' Usypano mu kurhan.' : ''}`;
    case 'vet': return `${nm(e.tm![0])}: ${uname(e.s).toLowerCase()} awansuje na Elitę ${w}. Od dziś zwą go ${e.nm ?? 'bezimiennym'}.`;
    case 'fallen': return `Poległ weteran ${e.nm ?? ''} (${uname(e.s).toLowerCase()}, zabitych: ${e.n?.[0] ?? 0}): ${nm(e.tm![0])}, ${w}${by ? `. Zabójca: ${by}` : ''}. Usypano mu kurhan.`;
    case 'king': return `Zginął król: ${nm(e.tm![0])}, ${w}${by ? `. Zabójca: ${by}` : ''}.`;
    case 'boss': return `Pokonano potwora (${uname(e.s)}) ${w}. Zasługa: ${nm(e.tm![0])}.`;
    case 'build': return `${nm(e.tm![0])}: ukończona budowla, ${bname(e.s).toLowerCase()}${e.pk === 'c' && e.pv === e.tm![0] ? '' : `, ${w}`}.`;
    case 'fall': return `${e.n?.[0] ? 'Strawił ogień' : 'Zburzono'}: ${bname(e.s).toLowerCase()} (${nm(e.tm![0])}), ${w}${by ? `. Zdobywca: ${by}` : ''}.`;
    case 'defeat': return `${nm(e.tm![0])} odpada z gry: ${e.s}.`;
    case 'session': {
      const [ev, st, ...r] = e.n!;
      if (st) return `Wieczór ${ev} Wielkiej Wojny: gra toczy się dalej.`;
      const rows: string[] = [];
      for (let i = 0; i + 4 < r.length + 1; i += 5) rows.push(`${nm(r[i])}: ziemie ${r[i + 1]}, budowle ${r[i + 2]}, wojsko ${r[i + 3]}, złoto ${r[i + 4]}`);
      return `Koniec wieczoru ${ev}. ${rows.join('; ')}.`;
    }
    case 'trade': return `${nm(e.tm![0])}: otwarto szlak kupiecki do portu (${e.pl}).`;
    case 'unity': return `${nm(e.tm![0])} jednoczy ludy krainy${(e.n?.[0] ?? 1) > 1 ? ` (${e.n![0]}. zjednoczenie w sezonie)` : ''}: ludy stają za rodem, a ród zdobywa chwałę zjednoczyciela.`;
    case 'win': return `Koniec wojny. Zwycięstwo: ${e.tm!.map(nm).join(', ')}.`;
    case 'news': return e.s ?? '';
  }
}

/** Wpisy w kolejności czasu (bitwa trafia do kroniki po walce, ale z czasem jej początku). */
export function chronSorted(entries: ChronEntry[]): ChronEntry[] {
  return entries.slice().sort((a, b) => a.t - b.t || a.id - b.id);
}

/** Data w kronice: dzień gry i czas od początku. */
export function chronWhen(t: number): string {
  const day = Math.floor(t / DAY_LENGTH) + 1, m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `Dzień ${day} · ${m}:${String(s).padStart(2, '0')}`;
}

/** Cała kronika jako tekst do udostępnienia. */
export function chronExport(entries: ChronEntry[], names: string[], title: string): string {
  const lines = chronSorted(entries).map(e => `${chronWhen(e.t)}  ${chronText(e, names)}`);
  return `${title}\n${'='.repeat(title.length)}\n\n${lines.join('\n')}\n`;
}

/** Najwięcej wpisów trzymanych u klienta sieciowego. */
export const CHRONICLE_MAX = MAX;
