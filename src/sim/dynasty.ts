// Wiara i dynastia: wybór wiary z konsekwencjami u ludów, władca z cechami, który się starzeje,
// dzieci, wybór dziedzica, małżeństwa z ludami niezależnymi i spory o tron przy nieprzygotowanej sukcesji.
import type { PatronId } from './patrons';
import type { Game } from './game';
import { Mods, UNITS, UnitType } from './rules';
import { REP_FRIEND } from './nations';

// ---------- wiara ----------

export type FaithId = 'dawni' | 'chrzest';
export const FAITH_LIST: FaithId[] = ['dawni', 'chrzest'];
export interface FaithDef { name: string; info: string; unit: UnitType; likes: string[]; dislikes: string[]; }
export const FAITHS: Record<FaithId, FaithDef> = {
  dawni: {
    name: 'Dawni bogowie', unit: 'woj', likes: ['slowianie'], dislikes: ['klasztor'],
    info: 'Perun i Weles. Świątynia szkoli Wojów, piechota ma +1 ataku wręcz. Słowianie cię pokochają, klasztor odwróci się od ciebie.',
  },
  chrzest: {
    name: 'Chrzest', unit: 'mnich', likes: ['klasztor', 'kupcy'], dislikes: ['slowianie'],
    info: 'Nowa wiara z zachodu. Świątynia szkoli Mnichów, którzy leczą rannych; dziesięcina daje +9 złota na minutę. Klasztor i kupcy będą życzliwsi, Słowianie poczują się zdradzeni.',
  },
};

export function applyFaithMods(m: Mods, f: FaithId | null) {
  if (f === 'dawni') m.meleeAdd += 1;
  if (f === 'chrzest') m.income.gold = (m.income.gold ?? 0) + 0.15;
}

// ---------- dynastia ----------

/** Rok życia władcy trwa minutę gry. */
export const YEAR = 60;
export const ADULT = 16;
/** Dziedzic jest przygotowany, gdy wskażesz go co najmniej tyle sekund przed śmiercią władcy. */
export const PREPARE = 180;

export type TraitId = 'waleczny' | 'madry' | 'pobozny' | 'gospodarny' | 'hojny' | 'budowniczy' | 'krzepki' | 'chorowity' | 'okrutny' | 'wyksztalcony';
export const TRAITS: Record<TraitId, { name: string; info: string; good: boolean }> = {
  waleczny: { name: 'Waleczny', info: '+6% ataku wojska', good: true },
  madry: { name: 'Mądry', info: 'badania o 12% szybsze', good: true },
  pobozny: { name: 'Pobożny', info: 'ranni zdrowieją szybciej, czyny Wiary liczą się półtora raza', good: true },
  gospodarny: { name: 'Gospodarny', info: 'zbieranie o 6% szybsze', good: true },
  hojny: { name: 'Hojny', info: 'lepsze ceny na targu (−3% narzutu)', good: true },
  budowniczy: { name: 'Budowniczy', info: 'budowa i badania o 10% szybsze', good: true },
  krzepki: { name: 'Krzepki', info: 'żyje dłużej', good: true },
  chorowity: { name: 'Chorowity', info: 'żyje krócej', good: false },
  okrutny: { name: 'Okrutny', info: '+1 ataku wojska, ale ludy niezależne go nie lubią', good: false },
  wyksztalcony: { name: 'Wykształcony', info: 'przygotowany do rządów: +5% zbierania i badań', good: true },
};
const RANDOM_TRAITS: TraitId[] = ['waleczny', 'madry', 'pobozny', 'gospodarny', 'hojny', 'budowniczy', 'krzepki', 'chorowity', 'okrutny'];

const MALE = ['Bolesław', 'Mieszko', 'Kazimierz', 'Władysław', 'Przemysł', 'Henryk', 'Leszek', 'Konrad', 'Siemowit', 'Ziemomysł', 'Bezprym', 'Lambert', 'Wratysław', 'Dobrosław'];
const FEMALE = ['Dobrawa', 'Rycheza', 'Świętosława', 'Judyta', 'Salomea', 'Agnieszka', 'Gertruda', 'Elżbieta', 'Ludmiła', 'Dąbrówka', 'Rejtana', 'Wisława'];

export interface Person { id: number; name: string; female: boolean; birth: number; traits: TraitId[]; }
export interface DynState {
  ruler: Person;
  /** Wiek, w którym władca umrze (lata). */
  death: number;
  warned: boolean;
  /** Małżonek z ludu niezależnego: drużyna ludu i imię. */
  spouse: { team: number; name: string } | null;
  kids: Person[];
  heir: number;
  heirSince: number;
  nextKid: number;
  nextId: number;
  /** Ilu władców rządziło (numer następcy w kronice). */
  reign: number;
}

export const ageOf = (p: Person, time: number) => (time - p.birth) / YEAR;

function pick<T>(rnd: () => number, list: T[]): T { return list[Math.floor(rnd() * list.length) % list.length]; }

function newPerson(rnd: () => number, id: number, age: number, time: number, nTraits: number): Person {
  const female = rnd() < 0.45;
  const traits: TraitId[] = [];
  while (traits.length < nTraits) { const t = pick(rnd, RANDOM_TRAITS); if (!traits.includes(t)) traits.push(t); }
  return { id, name: pick(rnd, female ? FEMALE : MALE), female, birth: time - age * YEAR, traits };
}

function deathAge(rnd: () => number, p: Person): number {
  return 52 + rnd() * 20 + (p.traits.includes('krzepki') ? 7 : 0) - (p.traits.includes('chorowity') ? 9 : 0);
}

export function newDynasty(rnd: () => number, time: number): DynState {
  const ruler = newPerson(rnd, 1, 28 + rnd() * 6, time, 2);
  const kid = newPerson(rnd, 2, 5 + rnd() * 4, time, 1);
  return { ruler, death: deathAge(rnd, ruler), warned: false, spouse: null, kids: [kid], heir: -1, heirSince: 0, nextKid: time + 6 * YEAR, nextId: 3, reign: 1 };
}

export function applyDynMods(m: Mods, d: DynState | undefined) {
  if (!d) return;
  for (const t of d.ruler.traits) {
    if (t === 'waleczny') m.atkMul *= 1.06;
    if (t === 'okrutny') m.atkAdd += 1;
    if (t === 'madry') m.research *= 1.12;
    if (t === 'pobozny') m.heal += 0.3;
    if (t === 'gospodarny') m.gather *= 1.06;
    if (t === 'hojny') m.trade += 0.03;
    if (t === 'budowniczy') { m.work *= 1.1; }
    if (t === 'wyksztalcony') { m.gather *= 1.05; m.research *= 1.05; }
  }
}

/** Komu wolno się żenić: lud niezależny, nie klasztor, przyjazny, bez innego małżeństwa z tobą. */
export function canMarry(g: Game, team: number, nationTeam: number): string | null {
  const P = g.players[team], d = P.dyn;
  if (!d || !g.nations) return 'brak ludów';
  if (d.spouse) return 'władca ma już małżonka';
  const N = g.nations.of(nationTeam);
  if (!N || N.gone) return 'tego ludu już nie ma';
  if (N.kind === 'klasztor') return 'mnisi nie wydają córek za mąż';
  if (N.lord !== team && (N.rep[team] ?? 0) < REP_FRIEND) return `potrzeba przyjaźni (reputacja ${REP_FRIEND}, masz ${Math.round(N.rep[team] ?? 0)})`;
  return null;
}

/** Małżeństwo z ludem: sojusz, posag, a potem dzieci. */
export function marry(g: Game, team: number, nationTeam: number) {
  if (canMarry(g, team, nationTeam)) return;
  const P = g.players[team], d = P.dyn!, N = g.nations!.of(nationTeam)!;
  const mismatch = P.faith && FAITHS[P.faith].dislikes.includes(N.kind) || N.kind === 'arabowie';
  const name = pick(() => g.rnd(), d.ruler.female ? MALE : FEMALE);
  d.spouse = { team: nationTeam, name };
  (N.wed ??= []).push(team);
  g.nations!.change(g, N, team, mismatch ? 20 : 40, `ślub ${d.ruler.name} z ${name} z ludu ${N.name}`);
  P.res.gold += 200; P.res.food += 200;
  d.nextKid = Math.min(d.nextKid, g.time + 1.5 * YEAR);
  g.story(team, `Wesele! ${d.ruler.name} poślubia ${name} z ludu ${N.name}. Posag: 200 złota i 200 żywności. ${N.name} ${mismatch ? 'przyjmuje związek z rezerwą (inna wiara)' : 'staje się twoim sprzymierzeńcem'}.`, N.team);
}

/** Wybór wiary: jednorazowy, z reakcją ludów. */
export function chooseFaith(g: Game, team: number, f: FaithId) {
  const P = g.players[team];
  if (P.faith || !FAITHS[f]) return;
  P.faith = f;
  const F = FAITHS[f];
  for (const N of g.nations?.list ?? []) {
    if (N.gone) continue;
    if (F.likes.includes(N.kind)) g.nations!.change(g, N, team, 30, `${g.names[team]} przyjmuje wiarę: ${F.name.toLowerCase()}`);
    else if (F.dislikes.includes(N.kind)) g.nations!.change(g, N, team, -25, `${g.names[team]} wybiera obcą wiarę: ${F.name.toLowerCase()}`);
  }
  g.applyMods(team);
  g.story(team, `${F.name}: ${F.info}`, -1);
  for (const t of g.contenders()) if (t !== team && !g.players[t].bot) g.msg(t, `${g.names[team]} przyjmuje wiarę: ${F.name}`, 'info');
}

/** Dynastia co sekundę: starzenie, dzieci, śmierć władcy i sukcesja. */
export function updateDynasty(g: Game) {
  if (g.steps % 30) return;
  const t = g.time;
  for (const team of g.contenders()) {
    const P = g.players[team], d = P.dyn;
    if (!d || g.defeated[team]) continue;
    const age = ageOf(d.ruler, t);
    if (!d.warned && age >= d.death - 4) {
      d.warned = true;
      if (!P.bot) g.story(team, `${d.ruler.name} słabnie (${Math.floor(age)} lat). Wskaż i przygotuj dziedzica, zanim będzie za późno: nieprzygotowana sukcesja to spór o tron.`, -1, 'alert');
    }
    if (d.spouse && t >= d.nextKid && d.kids.length < 5 && age < 55) {
      const kid = newPerson(() => g.rnd(), d.nextId++, 0, t, 1);
      d.kids.push(kid);
      d.nextKid = t + (3.5 + g.rnd() * 3) * YEAR;
      if (!P.bot) g.msg(team, `Na dworze narodził${kid.female ? 'a się córka' : ' się syn'}: ${kid.name}`, 'info');
    }
    // przygotowany dziedzic zyskuje wykształcenie
    const heir = d.kids.find(k => k.id === d.heir);
    if (heir && t - d.heirSince >= PREPARE && ageOf(heir, t) >= ADULT && !heir.traits.includes('wyksztalcony')) {
      heir.traits.push('wyksztalcony');
      if (!P.bot) g.msg(team, `${heir.name} jest gotow${heir.female ? 'a' : 'y'} do rządów (Wykształcon${heir.female ? 'a' : 'y'})`, 'info');
    }
    if (age >= d.death) succession(g, team);
    // komputer: najstarszy dorosły jako dziedzic, małżeństwo z najbardziej przyjaznym ludem
    if (P.bot) {
      if (!heir || ageOf(heir, t) < ADULT) {
        const eldest = d.kids.filter(k => ageOf(k, t) >= ADULT).sort((a, b) => a.birth - b.birth)[0];
        if (eldest && eldest.id !== d.heir) g.command(team, { t: 'heir', id: eldest.id });
      }
      if (!d.spouse && g.nations && g.steps % (30 * 20) === 0) {
        const N = g.nations.list.filter(n => !canMarry(g, team, n.team)).sort((a, b) => (b.rep[team] ?? 0) - (a.rep[team] ?? 0))[0];
        if (N) g.command(team, { t: 'marry', nation: N.team });
      }
      if (!P.faith && g.buildings.some(b => b.team === team && b.kind === 'swiatynia' && b.done)) g.command(team, { t: 'faith', f: g.rnd() < 0.5 ? 'dawni' : 'chrzest' });
    }
  }
}

/** Śmierć władcy: przygotowany dziedzic przejmuje tron spokojnie, inaczej spór o tron i bunt. */
export function succession(g: Game, team: number) {
  const P = g.players[team], d = P.dyn!, t = g.time;
  const old = d.ruler;
  const adults = d.kids.filter(k => ageOf(k, t) >= ADULT).sort((a, b) => a.birth - b.birth);
  const heir = d.kids.find(k => k.id === d.heir && ageOf(k, t) >= ADULT);
  const prepared = !!heir && t - d.heirSince >= PREPARE;
  let next: Person, rebel = 0, claimant = '';
  if (prepared) next = heir!;
  else if (heir || adults.length) {
    next = heir ?? adults[0];
    const rival = adults.find(k => k.id !== next.id);
    claimant = rival ? rival.name : `kuzyn ${pick(() => g.rnd(), MALE)}`;
    rebel = 0.2;
    if (rival) d.kids = d.kids.filter(k => k.id !== rival.id);
  } else {
    // dzieci małoletnie albo brak dzieci: rządzi rada regencyjna, możni się buntują
    next = d.kids.sort((a, b) => a.birth - b.birth)[0] ?? newPerson(() => g.rnd(), d.nextId++, 24, t, 1);
    claimant = `wojewoda ${pick(() => g.rnd(), MALE)}`;
    rebel = 0.35;
    for (const r of Object.keys(P.res) as (keyof typeof P.res)[]) P.res[r] = Math.floor(P.res[r] * 0.85);
  }
  d.kids = d.kids.filter(k => k.id !== next.id);
  d.ruler = next; d.death = Math.max(ageOf(next, t) + 12, deathAge(() => g.rnd(), next)); d.warned = false;
  d.heir = -1; d.heirSince = 0; d.reign++;
  if (d.spouse) { const N = g.nations?.of(d.spouse.team); if (N?.wed) N.wed = N.wed.filter(x => x !== team); }
  d.spouse = null;
  g.applyMods(team);
  if (next.traits.includes('okrutny')) for (const N of g.nations?.list ?? []) if (!N.gone) g.nations!.change(g, N, team, -10, `okrutny władca ${next.name} na tronie`, true);
  const age = Math.floor(ageOf(old, t));
  if (!rebel) {
    g.story(team, `${old.name} umiera w wieku ${age} lat. Tron spokojnie obejmuje ${next.name}${next.traits.length ? ` (${next.traits.map(x => TRAITS[x].name.toLowerCase()).join(', ')})` : ''}.`, -1);
    return;
  }
  // bunt: część wojska przechodzi na stronę pretendenta, w okolicy stolicy zbierają się jego ludzie
  const rebels = g.rebelTeam();
  const army = g.units.filter(u => u.team === team && !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].hero && u.type !== 'king' && u.life <= 0);
  const n = Math.min(army.length, Math.max(army.length ? 1 : 0, Math.round(army.length * rebel)));
  for (const u of army.slice(0, n)) g.convert(u, rebels);
  const home = g.homeOf(team);
  if (home) g.spawnUnits(rebels, home[0] + 6, home[1] + 6, [['swordsman', 2 + Math.round(rebel * 10)], ['crossbowman', 1 + Math.round(rebel * 6)]]);
  g.story(team, `${old.name} umiera w wieku ${age} lat, a ${next.name} nie był${next.female ? 'a' : ''} przygotowan${next.female ? 'a' : 'y'} do władzy. ${claimant} podnosi bunt: ${n} twoich żołnierzy przechodzi na jego stronę, a pod stolicą zbierają się jego ludzie!`, -1, 'alert', home ? [Math.floor(home[0]), Math.floor(home[1])] : undefined);
}

/** Widok dynastii dla klienta. */
export interface DynView {
  faith: FaithId | null;
  /** Patron, za ile sekund jego moc (0: gotowa) i ile zostało błogosławieństwa. */
  pat: { id: PatronId; ready: number; bless: number } | null;
  ruler: { name: string; female: boolean; age: number; traits: TraitId[]; weak: boolean; reign: number };
  spouse: string | null;
  kids: { id: number; name: string; female: boolean; age: number; traits: TraitId[] }[];
  heir: number;
  /** Ile sekund do pełnego przygotowania dziedzica (0: gotowy). */
  ready: number;
  marry: { team: number; name: string; why: string | null }[];
}

export function dynView(g: Game, team: number): DynView | null {
  const P = g.players[team], d = P.dyn;
  if (!d) return null;
  const t = g.time;
  return {
    faith: P.faith ?? null,
    pat: P.patron ? { id: P.patron, ready: Math.max(0, Math.ceil((P.patronAt ?? 0) - t)), bless: P.bless && P.bless[1] > t ? Math.ceil(P.bless[1] - t) : 0 } : null,
    ruler: { name: d.ruler.name, female: d.ruler.female, age: Math.floor(ageOf(d.ruler, t)), traits: d.ruler.traits, weak: d.warned, reign: d.reign },
    spouse: d.spouse ? `${d.spouse.name} (${g.names[d.spouse.team]})` : null,
    kids: d.kids.map(k => ({ id: k.id, name: k.name, female: k.female, age: Math.floor(ageOf(k, t)), traits: k.traits })),
    heir: d.heir,
    ready: d.heir >= 0 ? Math.max(0, Math.ceil(PREPARE - (t - d.heirSince))) : 0,
    marry: (g.nations?.list ?? []).filter(N => !N.gone && N.kind !== 'klasztor').map(N => ({ team: N.team, name: N.name, why: canMarry(g, team, N.team) })),
  };
}

