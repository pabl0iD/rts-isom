// 0.67 „Pamiątki po partii”: latopis z kroniki. Czysty tekst (bez przeglądarki), więc da się go sprawdzić w testach.
// Z kroniki (src/sim/chronicle.ts) wybieramy 6–9 najważniejszych zdarzeń i opowiadamy je jak dawny latopisarz,
// zbieramy imiona godne pamięci i układamy krótką pieśń gęślarza z szablonów. Nic tu nie zmienia symulacji.
//
// Polszczyzna: imion drużyn nie odmieniamy (to bywają imiona graczy), więc stoją tylko w mianowniku — jako podmiot
// („zwyciężyła Ania”), po „wiwat” albo w rubryce miejsca. Czasowniki zgadzamy z rodzajem imienia (rodzaj()).
// Pieśń rymuje się na stałych słowach na końcu wersu, a imiona i miejsca stoją w środku.
import type { ChronEntry } from './chronicle';
import { DAY_LENGTH, UNITS } from './rules';
import { MAP_TYPES } from './mapgen';

/** Rodzaj gramatyczny imienia: m, ż, n (nijaki), mo (l. mnoga męskoosobowa), nm (l. mnoga niemęskoosobowa). */
export type Rodzaj = 'm' | 'f' | 'n' | 'mo' | 'nm';

const TYT_M = new Set(['baron', 'książę', 'wojewoda', 'kasztelan', 'gracz', 'wróg', 'król', 'hrabia', 'margrabia', 'klasztor', 'zakon', 'ród']);
const TYT_F = new Set(['hrabina', 'margrabina', 'księżna', 'królowa', 'horda', 'gildia', 'kasztelanka', 'wojewodzina', 'drużyna']);
const TYT_N = new Set(['opactwo', 'bractwo', 'księstwo', 'królestwo']);
const M_NA_A = new Set(['kuba', 'barnaba', 'bonawentura', 'kosma', 'zawisza', 'wojewoda', 'sława', 'jarema', 'kalina', 'olsza', 'jarzębina']);

/** Rodzaj imienia drużyny, bohatera albo ludu (zgadujemy: tytuł, potem końcówka; w razie wątpliwości męski). */
export function rodzaj(name: string): Rodzaj {
  const w = name.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!w.length) return 'm';
  const first = w[0];
  if (TYT_M.has(first)) return 'm';
  if (TYT_F.has(first)) return 'f';
  if (TYT_N.has(first)) return 'n';
  if (first === 'banu') return 'mo';
  if (first === 'bestie' || first === 'zwierzęta') return 'nm';
  // lud albo gromada: Nieumarli, Najeźdźcy, Buntownicy, Wiślanie, Dulębowie
  if (/(cy|li|anie|owie|nicy)$/.test(first) && first.length > 4) return 'mo';
  // ostatnie słowo bez cyfr („Gracz 2” → Gracz)
  const last = [...w].reverse().find(x => /\p{L}/u.test(x)) ?? first;
  if (last.endsWith('a') && !M_NA_A.has(last)) return 'f';
  return 'm';
}

/** Czasownik w czasie przeszłym: pięć form (m, ż, n, mo, nm). */
type Forms = [string, string, string, string, string];
const reg = (stem: string): Forms => [`${stem}ł`, `${stem}ła`, `${stem}ło`, `${stem}li`, `${stem}ły`];
const V = {
  wygral: reg('wygra'), zwyciezyl: reg('zwycięży'), utrzymal: reg('utrzyma'), stracil: reg('straci'), zdobyl: reg('zdoby'),
  wladal: reg('włada'), zjednoczyl: reg('zjednoczy'), ubil: reg('ubi'), wzniosl: ['wzniósł', 'wzniosła', 'wzniosło', 'wznieśli', 'wzniosły'] as Forms,
  przegral: reg('przegra'), awansowal: reg('awansowa'), otworzyl: reg('otworzy'), rozbil: reg('rozbi'), dowodzil: reg('dowodzi'),
  stanal: ['stanął', 'stanęła', 'stanęło', 'stanęli', 'stanęły'] as Forms, polegl: ['poległ', 'poległa', 'poległo', 'polegli', 'poległy'] as Forms,
  przyszedl: ['przyszedł', 'przyszła', 'przyszło', 'przyszli', 'przyszły'] as Forms, wszedl: ['wszedł', 'weszła', 'weszło', 'weszli', 'weszły'] as Forms,
  pokonal: reg('pokona'), starl: ['starł', 'starła', 'starło', 'starli', 'starły'] as Forms,
};
const IDX: Record<Rodzaj, number> = { m: 0, f: 1, n: 2, mo: 3, nm: 4 };
/** Forma czasownika zgodna z imieniem (albo z kilkoma imionami: liczba mnoga). */
function vb(f: Forms, ...names: string[]): string {
  if (names.length === 1) return f[IDX[rodzaj(names[0])]];
  // kilka podmiotów: męskoosobowa, jeśli choć jeden jest mężczyzną albo gromadą mężczyzn
  return names.some(n => { const r = rodzaj(n); return r === 'm' || r === 'mo'; }) ? f[3] : f[4];
}

/** Liczebnik z rzeczownikiem: 1 wróg, 2–4 wrogowie, 5+ wrogów (formy podaje wołający). */
export function plural(n: number, one: string, few: string, many: string): string {
  const d = n % 10, dd = n % 100;
  return `${n} ${n === 1 ? one : d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many}`;
}
/** „legło 42 wojów” (rzeczownik męskoosobowy po liczebniku: zawsze dopełniacz, czasownik nijaki). */
const wojow = (n: number) => (n === 1 ? 'legł jeden wój' : `legło ${n} wojów`);
const minut = (n: number) => plural(n, 'minutę', 'minuty', 'minut');
const wrogow = (n: number) => (n === 1 ? 'jednego wroga' : `${n} wrogów`);

const ERA_NOM = ['Osada', 'Gród', 'Księstwo', 'Królestwo', 'Korona'];
const ERA_GEN = ['Osady', 'Grodu', 'Księstwa', 'Królestwa', 'Korony'];
const SIDE_NOM = ['północne rubieże', 'północno-wschodnie rubieże', 'wschodnie rubieże', 'południowo-wschodnie rubieże', 'południowe rubieże', 'południowo-zachodnie rubieże', 'zachodnie rubieże', 'północno-zachodnie rubieże'];
const SIDE_LOC = ['Na północnych rubieżach', 'Na północno-wschodnich rubieżach', 'Na wschodnich rubieżach', 'Na południowo-wschodnich rubieżach', 'Na południowych rubieżach', 'Na południowo-zachodnich rubieżach', 'Na zachodnich rubieżach', 'Na północno-zachodnich rubieżach'];
/** Budowle, które pojawiają się w latopisie: [mianownik, rodzaj]. */
const BLD: Record<string, [string, Rodzaj]> = { townhall: ['gród', 'm'], forteca: ['forteca', 'f'], warownia: ['warownia', 'f'], nekropolia: ['Nekropolia', 'f'] };

const uname = (t?: string) => (t && t in UNITS ? UNITS[t as keyof typeof UNITS].name : t ?? '');

export interface LatopisEvent {
  /** Rubryka: „Dzień 4”. */
  day: number;
  t: number;
  k: ChronEntry['k'];
  /** Miejsce do rubryki (mianownik, bez odmiany): „gród: Ania”, „Zielone Wzgórza”, „północne rubieże”. */
  gdzie: string;
  txt: string;
  x?: number; y?: number;
  w: number;
}

export interface LatopisText {
  /** Główny tytuł stronicy, np. „Wojna, którą wygrała Ania”. */
  heading: string;
  events: LatopisEvent[];
  song: string[];
  /** Imiona godne pamięci (bohaterowie i weterani; † przy poległych). */
  worthy: string[];
}

export interface LatopisOpts {
  names: string[];
  me: number;
  /** Ziarno mapy (tekst): wybór wariantów pieśni jest stały dla danej partii. */
  seed: string;
  mode: string;
  outcome: 'win' | 'lose' | null;
  winners?: number[];
  /** Latopis wieczoru (Korona w sesjach, Wielka Wojna): numer wieczoru i jego zakres czasu. */
  evening?: { no: number; from: number; to: number };
  /** Najwięcej zdarzeń (domyślnie 8). */
  max?: number;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Miejsce do rubryki (bez odmiany). */
function gdzieNom(e: ChronEntry, names: string[]): string {
  switch (e.pk) {
    case 'c': return `gród: ${names[e.pv!] ?? '?'}`;
    case 'n': return `${e.pl}`;
    case 'r': return `${e.pl}`;
    case 'd': return e.pv === 8 ? 'serce ziemi' : SIDE_NOM[e.pv!] ?? '';
    default: return '';
  }
}
/** Miejsce w pieśni (miejscownik / narzędnik ze stałym słowem): „Pod grodem”, „W krainie Zielone Wzgórza”. */
function gdzieLoc(e: ChronEntry): string {
  switch (e.pk) {
    case 'c': return 'Pod grodem';
    case 'n': return 'Pod obcą osadą';
    case 'r': return `W krainie ${e.pl}`;
    case 'd': return e.pv === 8 ? 'W sercu ziemi' : SIDE_LOC[e.pv!] ?? 'Na rubieżach';
    default: return 'W szczerym polu';
  }
}

const nameOf = (names: string[], t?: number) => (t !== undefined && t >= 0 ? names[t] ?? `Drużyna ${t + 1}` : '');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const lista = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} i ${xs[xs.length - 1]}`);

/** Zdanie latopisu o jednym wpisie kroniki (pusty tekst: wpisu nie opowiadamy). */
export function latopisZdanie(e: ChronEntry, names: string[]): string {
  const nm = (t?: number) => nameOf(names, t);
  const A = nm(e.tm?.[0]), B = e.tm && e.tm[1] !== undefined && e.tm[1] >= 0 ? nm(e.tm[1]) : '';
  switch (e.k) {
    case 'epoch': {
      const n = e.n?.[0] ?? 1;
      return n === 4 ? `${A} ${vb(V.wszedl, A)} w epokę Korony: szczyt potęgi.` : `${A} ${vb(V.wszedl, A)} w epokę ${ERA_GEN[n] ?? ERA_NOM[n] ?? n}.`;
    }
    case 'battle': {
      const k = e.tm!.length, loss = e.n!.slice(0, k), len = e.n![k] ?? 0, total = loss.reduce((s, v) => s + v, 0);
      const who = e.tm!.map(nm), dur = len >= 120 ? ` Bój trwał ${minut(Math.round(len / 60))}.` : '';
      const big = e.w >= 3 ? 'Wielka bitwa. ' : '';
      const owner = e.pk === 'c' ? e.pv! : -1, oi = e.tm!.indexOf(owner);
      if (oi >= 0 && k === 2) {
        const O = who[oi], X = who[1 - oi];
        const res = loss[oi] < loss[1 - oi] * 0.8 ? 'Gród się obronił.' : loss[1 - oi] < loss[oi] * 0.8 ? `${X} ${vb(V.rozbil, X)} obrońców.` : 'Nikt nie zszedł z pola zwycięzcą.';
        return `${big}${X} ${vb(V.stanal, X)} u bram grodu, którym ${vb(V.wladal, O)} ${O}; ${wojow(total)}. ${res}${dur}`;
      }
      const res = loss[0] < loss[1] * 0.8 ? `Pole ${vb(V.utrzymal, who[0])} ${who[0]}.` : 'Nikt nie zszedł z pola zwycięzcą.';
      return `${big}${cap(vb(V.starl, ...who))} się ${lista(who)}; ${wojow(total)}. ${res}${dur}`;
    }
    case 'hero': {
      const n = e.nm ?? uname(e.s), lvl = e.n?.[0] ?? 0, kl = e.n?.[1] ?? 0;
      const what = `${uname(e.s).toLowerCase()}${lvl ? ` ${lvl}. poziomu` : ''}${kl ? `, pogromca ${wrogow(kl)}` : ''}`;
      const go = rodzaj(n) === 'f' ? 'ją' : 'go';
      // imiona tylko w mianowniku: strona bohatera w nawiasie, zabójca jako podmiot („Pokonał go Baron Bolko”)
      const by = B ? (B === 'Bestie' ? ` Dopadły ${go} bestie.` : ` ${cap(vb(V.pokonal, B))} ${go} ${B}.`) : '';
      return `${cap(vb(V.polegl, n))} ${n}${A ? ` (${A})` : ''}, ${what}.${by}${e.nm ? ` Usypano ${rodzaj(n) === 'f' ? 'jej' : 'mu'} kurhan.` : ''}`;
    }
    case 'fallen': return `${cap(vb(V.polegl, e.nm ?? 'weteran'))} weteran ${e.nm ?? ''}, ${uname(e.s).toLowerCase()}, pogromca ${wrogow(e.n?.[0] ?? 0)}. Usypano mu kurhan.`.replace('  ', ' ');
    case 'vet': return `${e.nm ?? 'Weteran'}${A ? ` (${A})` : ''}, ${uname(e.s).toLowerCase()}, ${vb(V.awansowal, e.nm ?? 'weteran')} na Elitę.`;
    case 'king': return `${A} ${vb(V.stracil, A)} króla. ${B ? `Cios ${vb(['zadał', 'zadała', 'zadało', 'zadali', 'zadały'], B)} ${B}.` : 'Nikt nie wie, czyja ręka go dosięgła.'}`;
    case 'boss': return `${A} ${vb(V.ubil, A)} potwora, który trwożył okolicę: ${uname(e.s).toLowerCase()}.`;
    case 'build': return BLD_ACC[e.s ?? ''] ? `${A} ${vb(V.wzniosl, A)} ${BLD_ACC[e.s!]}.` : '';
    case 'start': {
      const [size, sides] = e.n ?? [0, 0], label = MAP_TYPES.find(m => m.type === e.s)?.label ?? e.s ?? '';
      return `Początek wojny. Ziemia: ${label}, ${size}×${size}; ${plural(sides, 'strona', 'strony', 'stron')} w grze.`;
    }
    case 'news': return NEWS_SCORE.some(([re]) => re.test(e.s ?? '')) ? (e.s ?? '') : '';
    case 'fall': {
      const [bn, br] = BLD[e.s ?? ''] ?? [e.s ?? 'budowla', 'f'];
      const padl = br === 'm' ? 'Padł' : 'Padła';
      if (e.n?.[0]) return `${bn === 'gród' ? `Gród, którym ${vb(V.wladal, A)} ${A}, strawił ogień` : `Ogień strawił: ${bn} (${A})`}${B ? `; podpalił${rodzaj(B) === 'f' ? 'a' : rodzaj(B) === 'mo' ? 'i' : rodzaj(B) === 'nm' ? 'y' : ''} ${B}` : ''}.`;
      if (bn === 'gród') return B ? `${B} ${vb(V.zdobyl, B)} gród, którym ${vb(V.wladal, A)} ${A}.` : `${padl} gród, którym ${vb(V.wladal, A)} ${A}.`;
      if (bn === 'Nekropolia') return `${padła(B)}Nekropolia, serce Nawii. Kraina odetchnęła.`;
      return `${padl} ${bn} (${A})${B ? `, zdobyta przez wojska, którymi ${vb(V.dowodzil, B)} ${B}` : ''}.`;
    }
    case 'defeat': {
      const why = e.s ?? '';
      if (/król/.test(why)) return `${A} ${vb(V.przegral, A)} wojnę: wraz z królem upadło panowanie.`;
      if (/brak wojska/.test(why)) return `Z państwa, którym ${vb(V.wladal, A)} ${A}, nie zostało nic: ani wojsko, ani budowle.`;
      return `${A} ${vb(V.przegral, A)} wojnę${why ? `: ${why}` : ''}.`;
    }
    case 'unity': return `${A} ${vb(V.zjednoczyl, A)} ludy krainy pod jednym znakiem.`;
    case 'win': {
      const w = e.tm!.map(nm);
      return `Wojna dobiegła końca: ${vb(V.zwyciezyl, ...w)} ${lista(w)}.`;
    }
    case 'session': {
      const [ev, st, ...r] = e.n!;
      if (st) return '';
      let best = -1, bl = -1;
      for (let i = 0; i + 4 < r.length + 1; i += 5) if (r[i + 1] > bl) { bl = r[i + 1]; best = r[i]; }
      return `Skończył się wieczór ${ev}.${best >= 0 && bl > 0 ? ` ${nm(best)} ${vb(V.utrzymal, nm(best))} najwięcej ziem: ${bl}.` : ''}`;
    }
    case 'trade': return `${A} ${vb(V.otworzyl, A)} szlak kupiecki do portu: ${e.pl}.`;
    default: return '';
  }
}
function padła(by: string): string {
  if (!by) return 'Padła ';
  return `${by} ${vb(['zburzył', 'zburzyła', 'zburzyło', 'zburzyli', 'zburzyły'], by)} — padła `;
}

/** Wieści warte latopisu (wyprawy, trofea, znaki na niebie, wiara); reszta (pogłoski, jarmarki) nie. */
const NEWS_SCORE: [RegExp, number][] = [[/^Trofeum/, 24], [/^Powrót z wyprawy.*udana/, 20], [/^Dawni bogowie|^Wiara|^Nowa wiara/, 10], [/^Kometa|^Zaćmienie/, 9]];
const BLD_ACC: Record<string, string> = { forteca: 'fortecę z basztami', warownia: 'warownię', baszta: 'basztę', przystan: 'przystań', swiatynia: 'świątynię', wieza: 'wieżę', forge: 'kuźnię', stable: 'stajnię', market: 'targ' };

/** Waga zdarzenia w latopisie (0: pomijamy). Własne zdarzenia ważą więcej. */
function score(e: ChronEntry, me: number): number {
  const mine = !!e.tm?.includes(me);
  switch (e.k) {
    case 'win': return 100;
    case 'session': return e.n?.[1] ? 0 : 90;
    case 'defeat': return mine ? 85 : 58;
    case 'king': return 72 + (mine ? 10 : 0);
    case 'unity': return 74;
    case 'fall': return (e.s === 'townhall' || e.s === 'nekropolia' ? 66 : 38) + (mine ? 12 : 0);
    case 'battle': { const tot = (e.n ?? []).slice(0, e.tm?.length ?? 0).reduce((s, v) => s + v, 0); return (e.w >= 3 ? 52 : e.w >= 2 ? 40 : 18) + Math.min(10, tot / 8) + (mine ? 14 : 0); }
    case 'hero': return 44 + (mine ? 12 : 0) + (e.nm ? 3 : 0);
    case 'boss': return 34 + (mine ? 8 : 0);
    case 'fallen': return mine ? 32 : 0;
    case 'epoch': return (e.n?.[0] ?? 1) >= 2 ? 24 + (mine ? 12 : 0) + (e.n?.[0] ?? 0) * 2 : (mine ? 14 : 5);
    case 'build': return !mine ? 0 : e.s === 'forteca' ? 20 : e.s === 'warownia' ? 12 : 6;
    case 'start': return 15;
    case 'news': { if (e.vis && !e.vis.includes(me)) return 0; const m = NEWS_SCORE.find(([re]) => re.test(e.s ?? '')); return m ? m[1] : 0; }
    case 'vet': return mine ? 12 : 0;
    case 'trade': return mine ? 8 : 0;
    default: return 0;
  }
}
/** Ile najwyżej wpisów jednego rodzaju (żeby latopis nie był samą listą bitew). */
const PER_KIND: Partial<Record<ChronEntry['k'], number>> = { battle: 3, epoch: 2, vet: 1, fallen: 2, hero: 2, trade: 1, build: 2, fall: 3, defeat: 3, news: 2, start: 1 };

/** Wybór zdarzeń do latopisu: najważniejsze, z limitem na rodzaj, w kolejności czasu. */
export function wybierz(entries: ChronEntry[], me: number, max = 8): ChronEntry[] {
  const scored = entries.map(e => ({ e, s: score(e, me) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s || a.e.t - b.e.t);
  const out: ChronEntry[] = [], per = new Map<string, number>();
  for (const { e } of scored) {
    if (out.length >= max) break;
    const n = per.get(e.k) ?? 0;
    if (n >= (PER_KIND[e.k] ?? 2)) continue;
    // ten sam rodzaj i to samo miejsce w krótkim czasie: jedno wystarczy
    // odpadnięcie zaraz po upadku grodu albo śmierci króla tej samej strony: wynika z poprzedniego wpisu
    if (e.k === 'defeat' && entries.some(o => (o.k === 'king' || (o.k === 'fall' && o.s === 'townhall')) && o.tm?.[0] === e.tm?.[0] && Math.abs(o.t - e.t) < 180) && out.some(o => (o.k === 'king' || o.k === 'fall') && o.tm?.[0] === e.tm?.[0])) continue;
    if (e.k === 'news' && out.some(o => o.k === 'news' && (o.s ?? '').slice(0, 12) === (e.s ?? '').slice(0, 12))) continue;
    if (out.some(o => o.k === e.k && o.x !== undefined && e.x !== undefined && Math.hypot(o.x - e.x, (o.y ?? 0) - (e.y ?? 0)) < 10 && Math.abs(o.t - e.t) < 120)) continue;
    per.set(e.k, n + 1); out.push(e);
  }
  return out.sort((a, b) => a.t - b.t || a.id - b.id);
}

/** Imiona godne pamięci: bohaterowie i weterani (najpierw własni), † przy poległych. */
export function godni(entries: ChronEntry[], me: number, max = 5): string[] {
  const seen = new Map<string, { dead: boolean; mine: boolean; kl: number; t: number }>();
  for (const e of entries) {
    if (!e.nm || !(e.k === 'vet' || e.k === 'hero' || e.k === 'fallen')) continue;
    const mine = e.tm?.[0] === me, dead = e.k !== 'vet', kl = e.k === 'hero' ? e.n?.[1] ?? 0 : e.k === 'fallen' ? e.n?.[0] ?? 0 : 0;
    const o = seen.get(e.nm);
    seen.set(e.nm, { dead: dead || !!o?.dead, mine: mine || !!o?.mine, kl: Math.max(kl, o?.kl ?? 0), t: o?.t ?? e.t });
  }
  return [...seen.entries()].sort((a, b) => Number(b[1].mine) - Number(a[1].mine) || b[1].kl - a[1].kl || a[1].t - b[1].t)
    .slice(0, max).map(([n, s]) => (s.dead ? `${n} †` : n));
}

// ---------- pieśń gęślarza ----------
// Dwuwiersze z rymem na stałych słowach; {X} to miejsce/imię wstawiane w środek wersu.

const ZAPIEW = [
  ['Zagraj, gęślo, wieść niech leci,', 'niech ją słyszą starzy, dzieci.'],
  ['Gdy wieczorem ogień płonie,', 'śpiewam pieśń o tej koronie.'],
  ['Struny drżą, a gęśl zawodzi,', 'pieśń o dawnych dniach się rodzi.'],
  ['Słuchaj, ludu, starej śpiewki,', 'jak to było w dni wojenki.'],
];
/** Bitwa: {G} miejsce („Pod grodem”), {N} liczba poległych, {A} kto utrzymał pole, {UT} forma „utrzymał”. */
const BITWA = [
  ['{G} zagrały rogi,', '{N} nie wróciło w progi.'],
  ['{G} stal o stal dzwoniła,', 'ziemia krwią się napoiła.'],
  ['{G} dym i szczęk żelaza,', 'nim ucichła wojny zaraza.'],
];
const BITWA_WYGRANA = ['{A} pole {UT} do zmroku,', 'krew płynęła jak woda w potoku.'];
const GROD = [
  ['Pękły bramy, padły wały,', 'ogień strawił gród niemały.'],
  ['{B} {PRZ} z ogniem i żelazem,', 'gród i wały runęły razem.'],
];
const KROL = [['Zginął król — ucichł gród,', 'w czerni płakał cały lud.']];
const BOHATER_M = ['Poległ {H}, bohater waleczny,', 'niech mu kurhan będzie wieczny.'];
const BOHATER_F = ['Poległa {H}, dzielna i waleczna,', 'niech jej pamięć będzie wieczna.'];
const KURHAN = ['Gdzie kurhan, tam {H} śpi,', 'gęśl mu gra przez długie dni.'];
const KURHAN_F = ['Gdzie kurhan, tam {H} śpi,', 'gęśl jej gra przez długie dni.'];
const POTWOR = [['Grzmiał potwór, drżały knieje,', 'dziś o nim tylko wiatr wieje.']];
const EPOKA = [['Rosły mury, rosła chwała,', 'nowa epoka nastała.']];
const LUDY = [['Ludy krainy stanęły razem', 'pod jednym znakiem, jednym rozkazem.']];
const ZWYCIESTWO = [
  ['{W} {ZW} — chwała, chwała!', 'Pieśń o tym będzie trwała.'],
  ['Ucichł bój i zgasły stosy,', 'wiwat {W} — aż pod niebiosy!'],
];
const PORAZKA = [
  ['Upadło państwo, zgasła chwała,', 'tylko pieśń po nim została.'],
  ['Nie płaczcie, ludzie, po dawnej sławie,', 'jutro nowy gród stanie w trawie.'],
];
const WIECZOR = [
  ['Gasną świece, gasną głosy,', 'jutro znów się ważą losy.'],
  ['Księżyc wzeszedł nad wałami,', 'wrócę jutro z nowymi pieśniami.'],
];
const TRWA = ['Jeszcze wojna nie skończona,', 'jeszcze czeka nas korona.'];
const NAJAZD_W = ['Horda pękła jak lód na rzece,', 'wolny lud znów rozpala świece.'];
const NAJAZD_P = ['Horda zalała pola i wsie,', 'lecz pamięć o was ostała się.'];

function fill(c: string[], v: Record<string, string>): string[] {
  return c.map(l => { const s = l.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? ''); return l.startsWith('{') ? cap(s) : s; });
}

/** Pieśń gęślarza: zaśpiew, jeden–dwa motywy z kroniki, zakończenie (4–8 wersów). */
export function piesn(entries: ChronEntry[], o: LatopisOpts): string[] {
  const h = hash(`${o.seed}|${o.mode}|${o.evening?.no ?? 0}|${o.outcome ?? ''}`), pick = <T>(xs: T[], salt: number): T => xs[(h >>> salt) % xs.length];
  const lines: string[] = [...pick(ZAPIEW, 1)];
  // zaśpiew 2: „…o tej dawnej wojnie… i koronie” brzmi źle w Najeździe: wtedy pierwszy wariant
  if (o.mode === 'najazd' && lines[1].includes('koronie')) lines.splice(0, 2, ...ZAPIEW[0]);
  const motifs: string[][] = [];
  const by = (k: ChronEntry['k'], f: (e: ChronEntry) => boolean = () => true) => entries.filter(e => e.k === k && f(e));
  const names = o.names;
  // najważniejsze motywy: upadek grodu, król, wielka bitwa, poległy bohater, zjednoczenie, potwór, epoka
  const grod = by('fall', e => e.s === 'townhall').sort((a, b) => Number(b.tm?.includes(o.me)) - Number(a.tm?.includes(o.me)))[0];
  if (grod) {
    const B = grod.tm?.[1] !== undefined && grod.tm[1] >= 0 ? nameOf(names, grod.tm[1]) : '';
    motifs.push(B && (h >>> 5) % 2 ? fill(GROD[1], { B, PRZ: vb(V.przyszedl, B) }) : GROD[0]);
  }
  if (by('king').length) motifs.push(KROL[0]);
  const battles = by('battle').sort((a, b) => sumLoss(b) - sumLoss(a));
  const bt = battles[0];
  if (bt && bt.w >= 2) {
    const loss = bt.n!.slice(0, bt.tm!.length);
    const v = { G: gdzieLoc(bt), N: ilu(sumLoss(bt)) };
    const c = pick(BITWA, 7);
    motifs.push(fill(c, v));
    if (loss[0] < loss[1] * 0.8 && motifs.length < 3 && (h >>> 9) % 2) { const A = nameOf(names, bt.tm![0]); motifs.push(fill(BITWA_WYGRANA, { A, UT: vb(V.utrzymal, A) })); }
  }
  const hero = [...by('hero', e => !!e.nm), ...by('fallen', e => !!e.nm)].sort((a, b) => Number(b.tm?.[0] === o.me) - Number(a.tm?.[0] === o.me) || b.w - a.w)[0];
  if (hero) {
    const H = hero.nm!, f = rodzaj(H) === 'f';
    motifs.push((h >>> 11) % 2 ? fill(f ? KURHAN_F : KURHAN, { H }) : fill(f ? BOHATER_F : BOHATER_M, { H }));
  }
  if (by('unity').length) motifs.push(LUDY[0]);
  if (by('boss').length) motifs.push(POTWOR[0]);
  if (by('epoch', e => (e.n?.[0] ?? 0) >= 2 && !!e.tm?.includes(o.me)).length) motifs.push(EPOKA[0]);
  // najwyżej dwa motywy (pieśń ma być krótka); kolejność jak w motifs (od najważniejszego)
  for (const m of motifs.slice(0, 2)) lines.push(...m);
  // zakończenie
  if (o.evening) lines.push(...pick(WIECZOR, 13));
  else if (o.mode === 'najazd') lines.push(...(o.outcome === 'win' ? NAJAZD_W : NAJAZD_P));
  else {
    const winners = o.winners ?? (o.outcome === 'win' ? [o.me] : []);
    const W = winners.map(t => nameOf(names, t)).filter(Boolean);
    if (W.length && (o.outcome === 'win' || o.outcome === 'lose')) {
      const c = pick(ZWYCIESTWO, 15);
      if (o.outcome === 'lose' && !W.includes(nameOf(names, o.me))) lines.push(...pick(PORAZKA, 17));
      else lines.push(...fill(c, { W: lista(W), ZW: vb(V.zwyciezyl, ...W) }));
    } else if (o.outcome === 'lose') lines.push(...pick(PORAZKA, 17));
    else lines.push(...TRWA);
  }
  return lines;
}
/** Liczba poległych w pieśni słowami (cyfry w wersie brzmią jak raport): „Kilkudziesięciu wojów”. */
export const ilu = (n: number) => (n >= 1000 ? 'Wojów bez liku' : `${n < 10 ? 'Kilku' : n < 20 ? 'Kilkunastu' : n < 100 ? 'Kilkudziesięciu' : 'Kilkuset'} wojów`);
const sumLoss = (e: ChronEntry) => (e.n ?? []).slice(0, e.tm?.length ?? 0).reduce((s, v) => s + v, 0);

/** Tytuł stronicy. */
export function naglowek(o: LatopisOpts): string {
  const nm = (t: number) => nameOf(o.names, t);
  if (o.evening) return `Wieczór ${o.evening.no}`;
  if (o.mode === 'najazd') return o.outcome === 'win' ? 'Noc, gdy pękła Horda' : 'Noc, gdy Horda zalała osady';
  if (o.mode === 'obrona') return o.outcome === 'win' ? 'Obóz wroga zrównany z ziemią' : 'Ostatnia obrona osady';
  const W = (o.winners ?? (o.outcome === 'win' ? [o.me] : [])).map(nm).filter(Boolean);
  if (W.length) return `Wojna, którą ${vb(V.wygral, ...W)} ${lista(W)}`;
  if (o.outcome === 'lose') return 'Ostatnie dni królestwa';
  return 'Kronika wojny';
}

/** Cały latopis: tytuł, zdarzenia, pieśń, imiona. */
export function latopis(all: ChronEntry[], o: LatopisOpts): LatopisText {
  const ev = o.evening;
  const entries = ev ? all.filter(e => e.t >= ev.from - 1 && e.t <= ev.to + 1) : all;
  const picked = wybierz(entries, o.me, o.max ?? 8);
  const events: LatopisEvent[] = [];
  for (const e of picked) {
    const txt = latopisZdanie(e, o.names);
    if (!txt) continue;
    events.push({ day: Math.floor(e.t / DAY_LENGTH) + 1, t: e.t, k: e.k, gdzie: gdzieNom(e, o.names), txt, x: e.x, y: e.y, w: e.w });
  }
  return { heading: naglowek(o), events, song: piesn(entries, o), worthy: godni(entries, o.me) };
}

// ---------- 0.68: kadr końca i wycinek ryciny ----------

/** Waga miejsca na kadr końca: upadek grodu i śmierć króla przed wielką bitwą, potem bitwa, bohater, potwór. */
function wagaMiejsca(e: ChronEntry): number {
  if (e.k === 'fall') return e.s === 'townhall' || e.s === 'nekropolia' ? 4 : 2;
  if (e.k === 'king') return 4;
  if (e.k === 'battle') return e.w >= 3 ? 3.5 : e.w >= 2 ? 3 : 0;
  if (e.k === 'hero' || e.k === 'boss') return 2.5;
  return 0;
}

/**
 * 0.68: miejsce na kadr końca gry albo wieczoru: ostatnie ważne zdarzenie z miejscem (upadek grodu, śmierć króla,
 * bitwa, poległy bohater, ubity potwór). Liczy się waga, świeżość (ostatnie `okno` sekund przed końcem) i udział gracza;
 * `known`: tylko poznane ziemie (wieczór). Brak takiego zdarzenia: null (kadr tam, gdzie patrzy gracz, albo stolica).
 */
export function miejsceKonca(entries: ChronEntry[], me: number, o: { from?: number; to?: number; known?: (x: number, y: number) => boolean; okno?: number } = {}): [number, number] | null {
  const from = o.from ?? -Infinity, to = o.to ?? Infinity, okno = o.okno ?? 300;
  const ok = entries.filter(e => e.x !== undefined && e.y !== undefined && wagaMiejsca(e) > 0 && e.t >= from - 1 && e.t <= to + 1
    && (!o.known || o.known(Math.floor(e.x), Math.floor(e.y!))));
  if (!ok.length) return null;
  const end = Math.max(...ok.map(e => e.t));
  let best: ChronEntry | null = null, bs = -Infinity;
  for (const e of ok) {
    // starsze od ostatniego zdarzenia tracą punkt na każde `okno` sekund
    const s = wagaMiejsca(e) + (e.tm?.includes(me) ? 1 : 0) - (end - e.t) / okno;
    if (s > bs || (s === bs && best && e.t > best.t)) { bs = s; best = e; }
  }
  return best ? [best.x! + 0.5, best.y! + 0.5] : null;
}

export interface Wycinek { x0: number; y0: number; L: number; }

/**
 * 0.68: wycinek ryciny (kwadrat w kafelkach). Rycina krótkiego wieczoru albo krótkiej gry na wielkiej mapie
 * pokazywała małą poznaną plamę w wielkim rombie. Bierzemy główne skupiska poznanych ziem (spójne obszary na
 * siatce próbek: największe, te z ważnymi miejscami i te nie mniejsze niż 40% największego; daleki rekonesans
 * zwiadowcy czy wieść z mapą nie rozciąga kadru), dokładamy ważne miejsca (własne grody, bitwy), margines 8%
 * (co najmniej 3 pola) i najmniejszy bok (S/20, co najmniej 24 pola). Gdy poznana jest większość świata albo wycinek i tak objąłby prawie
 * wszystko: undefined (cała mapa).
 */
export function wycinekRyciny(S: number, known: ((x: number, y: number) => boolean) | null | undefined, keep: [number, number][] = [], o: { full?: number; minL?: number } = {}): Wycinek | undefined {
  if (!known) return undefined;
  const st = Math.max(2, Math.floor(S / 128)), n = Math.ceil(S / st);
  const g = new Uint8Array(n * n);
  let cnt = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (known(Math.min(S - 1, i * st), Math.min(S - 1, j * st))) { g[j * n + i] = 1; cnt++; }
  if (!cnt || cnt >= n * n * (o.full ?? 0.55)) return undefined;
  // spójne skupiska (8 sąsiadów, z przerwą do 2 próbek: pas mgły między dwoma polami to wciąż jedna kraina)
  const lab = new Int32Array(n * n).fill(-1), size: number[] = [], box: number[][] = [];
  for (let q = 0; q < n * n; q++) {
    if (!g[q] || lab[q] >= 0) continue;
    const id = size.length, stack = [q]; lab[q] = id;
    let c = 0, x1 = n, y1 = n, x2 = -1, y2 = -1;
    while (stack.length) {
      const p = stack.pop()!, px = p % n, py = (p / n) | 0;
      c++; x1 = Math.min(x1, px); x2 = Math.max(x2, px); y1 = Math.min(y1, py); y2 = Math.max(y2, py);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const nx = px + dx, ny = py + dy; if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const r = ny * n + nx; if (g[r] && lab[r] < 0) { lab[r] = id; stack.push(r); }
      }
    }
    size.push(c); box.push([x1, y1, x2, y2]);
  }
  const big = Math.max(...size);
  const at = (x: number, y: number) => { const i = Math.max(0, Math.min(n - 1, Math.round(x / st))), j = Math.max(0, Math.min(n - 1, Math.round(y / st))); return lab[j * n + i]; };
  const keepIds = new Set(keep.map(([x, y]) => at(x, y)).filter(id => id >= 0));
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  size.forEach((c, id) => {
    if (c !== big && c < big * 0.4 && !keepIds.has(id)) return;
    const [a, b, cc, d] = box[id];
    x1 = Math.min(x1, a * st); y1 = Math.min(y1, b * st); x2 = Math.max(x2, cc * st + st); y2 = Math.max(y2, d * st + st);
  });
  for (const [x, y] of keep) { x1 = Math.min(x1, x - 2); y1 = Math.min(y1, y - 2); x2 = Math.max(x2, x + 2); y2 = Math.max(y2, y + 2); }
  // ciasno: poznana plama jest okrągła, a kwadrat wycinka to romb na rycinie (rogi i tak zostają puste)
  const span = Math.max(x2 - x1, y2 - y1), m = Math.max(3, span * 0.08);
  const minL = o.minL ?? Math.min(S, Math.max(24, Math.round(S / 20)));
  const L = Math.min(S, Math.max(minL, Math.ceil(span + 2 * m)));
  if (L >= S * 0.8) return undefined;
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
  return { x0: Math.round(Math.max(0, Math.min(S - L, cx - L / 2))), y0: Math.round(Math.max(0, Math.min(S - L, cy - L / 2))), L };
}
