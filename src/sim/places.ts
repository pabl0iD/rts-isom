// Miejsca na mapie (ruiny, jaskinie, święte gaje), mapy skarbów, turniej rycerski i wyprawy bohatera w tle.
import type { Game, Unit } from './game';
import { O, TERRAIN, isTree } from './terrain';
import { ARTIFACTS, ARTIFACT_LIST, ITEM_LIST, ItemId, OBJECT_RES, UNITS, UnitType, canCapture, booksText, TechCost, TROPHIES, TROPHY_LIST, TrophyId } from './rules';
import { WARD_MUL } from './game';
import { Rng } from './rng';

export type SiteKind = 'ruiny' | 'jaskinia' | 'gaj' | 'kapliczka' | 'zupa';
export const SITE_NAMES: Record<SiteKind, string> = { ruiny: 'Ruiny', jaskinia: 'Jaskinia', gaj: 'Święty gaj', kapliczka: 'Kapliczka', zupa: 'Żupa solna' };
/** Miejsca mocy (od 0.46): gaje i kapliczki do zajęcia. */
export const isShrine = (k: SiteKind) => k === 'gaj' || k === 'kapliczka';
/** 0.63: miejsca zajmowane (miejsca mocy i żupy): wspólny mechanizm zajmowania. Wiara, łaska i czyny tylko dla isShrine. */
export const isHeld = (k: SiteKind) => isShrine(k) || k === 'zupa';
/** 0.63: sól z żupy na sekundę (przed mods.salt i tempem): bliska 1/60, bogata 1/30. */
export const SALT_NEAR = 1 / 60, SALT_RICH = 1 / 30;
/** Zajęcie miejsca mocy: sekundy przewagi (niczyje / cudze), promień, najwyżej tyle miejsc się liczy. */
export const SHRINE_CLAIM = 90, SHRINE_TAKE = 150, SHRINE_R = 4, SHRINE_MAX = 3;
/** Wiara miejsca: gaj Dawnych, kapliczka Chrztu. */
export const SHRINE_FAITH: Partial<Record<SiteKind, 'dawni' | 'chrzest'>> = { gaj: 'dawni', kapliczka: 'chrzest' };
export const SITE_INFO: Record<SiteKind, string> = {
  ruiny: 'Pradawne ruiny strzeżone przez kościanych wojowników. Kto je oczyści, znajdzie złoto, przedmioty, a czasem mapę skarbów.',
  jaskinia: 'Jaskinia potworów: w głębi czeka silny strażnik. Za nim skarb, przedmioty i szansa na artefakt.',
  gaj: 'Święty gaj Dawnych bogów. Miejsce mocy: zajmuje je ten, kto utrzyma przy nim przez półtorej minuty co najmniej dwie jednostki o łącznej wadze 3, w tym wojownika (kapłan, mnich i wój ważą 2), bez wrogów i bestii w pobliżu. Właściciel leczy tu wojsko, zbiera czyny Wiary, a moc jego patrona odnawia się o 10% szybciej (najwyżej trzy miejsca; obca wiara: połowa). W Koronie liczy się do ziemi jak baszta, w zasięgu łańcucha.',
  zupa: 'Żupa solna: szyb z kołowrotem i warzelnia. Zajmuje ją ten, kto utrzyma przy niej przez półtorej minuty co najmniej dwie jednostki o łącznej wadze 3, w tym wojownika, bez wrogów i bestii w pobliżu (cudzą: dwie i pół minuty). Właściciel dostaje sól: bliska żupa 1 na minutę, bogata 2. Sól idzie na epoki Królestwo i Korona oraz na późne badania; nie ma jej na targu.',
  kapliczka: 'Kapliczka z cudownym obrazem. Miejsce mocy: zajmuje je ten, kto utrzyma przy niej przez półtorej minuty co najmniej dwie jednostki o łącznej wadze 3, w tym wojownika (kapłan, mnich i wój ważą 2), bez wrogów i bestii w pobliżu. Właściciel leczy tu wojsko, zbiera czyny Wiary, a moc jego patrona odnawia się o 10% szybciej (najwyżej trzy miejsca; obca wiara: połowa). W Koronie liczy się do ziemi jak baszta, w zasięgu łańcucha.',
};

export interface Site {
  id: number; kind: SiteKind; x: number; y: number; guards: number[]; looted: number; visited: number[];
  /** Miejsce mocy: właściciel (−1: niczyje), kto je przejmuje i postęp (0–1). */
  owner?: number; capTeam?: number; cap?: number;
  /** 0.63: żupa: drużyna, dla której postawiono bliską żupę; bogata żupa. */
  home?: number; rich?: boolean;
}
/** Skarb z mapy: miejsce i postęp kopania (s). */
export interface Treasure { team: number; x: number; y: number; dig: number; }
/** Turniej: koniec i kiedy wolno zorganizować następny. */
/** Turniej: kto wyprawia, do kiedy, i gdzie stoją szranki (scenka na mapie: x, y środek, t0 początek). */
export interface Tourney { team: number; until: number; x?: number; y?: number; t0?: number; }
/** Wyprawa w tle: kto poszedł, dokąd, kiedy wraca. */
export interface Expedition { team: number; dest: number; until: number; units: Unit[]; }

export const DESTS = [
  { name: 'Dalekie stepy', time: 150, power: 300, info: 'łatwa: złoto i żywność od koczowników' },
  { name: 'Góry Olbrzymów', time: 210, power: 700, info: 'średnia: przedmioty i doświadczenie' },
  { name: 'Kraina Żmija', time: 270, power: 1300, info: 'trudna: wielki skarb i szansa na artefakt' },
  // 0.63: czwarty cel (Kostur Welesa)
  { name: 'Wrota Nawii', time: 240, power: 1000, info: 'trudna: zaświaty Welesa; Kostur Welesa, 4 księgi, przedmiot' },
];
/** 0.63: Wyprawa uczonych z Uniwersytetu (droga do trofeum bez bohatera): koszt, czas (s × techPace.era). */
export const SCHOLARS_COST: TechCost = { gold: 500, ksiegi: 8, sol: 8 };
export const SCHOLARS_TIME = 600;
export interface Scholars { team: number; trophy: TrophyId; until: number; }
/** Złoto, księgi, sól, doświadczenie bohatera, czyny i złoto przy porażce dla każdego celu wyprawy. */
const DEST_GOLD = [250, 450, 800, 500], DEST_BOOKS = [0, 2, 5, 4], DEST_SALT = [2, 3, 5, 0], DEST_XP = [3, 6, 10, 8], DEST_DEEDS = [2, 4, 8, 6], DEST_FAIL = [60, 120, 200, 150];
export const TOURNEY_COST = { gold: 300, food: 300 };
export const TOURNEY_TIME = 60;
export const TOURNEY_EVERY = 600;
export const MAP_COST = 250;

export interface PlacesState { rng: number; sites: Site[]; treasures: Treasure[]; tourneys: Tourney[]; nextTourney: number[]; away: Expedition[]; /** 0.63: wyprawy uczonych w drodze */ scholars?: Scholars[]; }

export class Places {
  s: PlacesState;
  private rng: Rng;
  constructor(seed: number, players: number) {
    this.rng = new Rng((seed ^ 0x51735aa1) >>> 0);
    this.s = { rng: this.rng.state, sites: [], treasures: [], tourneys: [], nextTourney: Array(players).fill(0), away: [] };
  }
  save(): PlacesState { return JSON.parse(JSON.stringify({ ...this.s, rng: this.rng.state })); }
  load(st: PlacesState) { this.s = st; this.rng.state = st.rng >>> 0; }

  // ---------- rozmieszczenie ----------

  setup(g: Game, withMonsters: boolean) {
    const w = g.world, want = Math.max(1, Math.round(w.size / 128));
    const kinds: SiteKind[] = [];
    for (let i = 0; i < want; i++) { if (withMonsters) kinds.push('ruiny', 'jaskinia'); kinds.push('gaj'); if (w.size >= 256) kinds.push('kapliczka'); }
    // miejsca mocy z dala od grodów (spór, nie darmowa premia za progiem)
    const shrineGap = Math.min(50, w.size / 6);
    const taken: [number, number][] = [...g.spawns, ...g.relics.map(r => [r.x, r.y] as [number, number]), ...(g.nations?.list ?? []).map(N => [N.x, N.y] as [number, number])];
    for (const kind of kinds) {
      for (let tries = 0; tries < 60; tries++) {
        const x = 14 + Math.floor(this.rng.next() * (w.size - 28)), y = 14 + Math.floor(this.rng.next() * (w.size - 28));
        const p = g.spotFor(x, y);
        if (!p || taken.some(t => Math.hypot(t[0] - p[0], t[1] - p[1]) < (isShrine(kind) ? 22 : 30))) continue;
        if (isShrine(kind) && g.spawns.some(sp => Math.hypot(sp[0] - p[0], sp[1] - p[1]) < shrineGap) && tries < 45) continue;
        if (isShrine(kind) && g.world.gen.nawia && Math.hypot(g.world.gen.nawia.x - p[0], g.world.gen.nawia.y - p[1]) < g.world.gen.nawia.r + 25 && tries < 45) continue;
        if (g.spawns[0] && !g.reachableFrom([g.spawns[0][0] + 3, g.spawns[0][1] + 3], p)) continue;
        taken.push(p);
        g.clearAround(p[0], p[1], 2);
        const site: Site = { id: g.newId(), kind, x: p[0], y: p[1], guards: [], looted: -1, visited: [], ...(isShrine(kind) ? { owner: -1, capTeam: -1, cap: 0 } : {}) };
        if (!isShrine(kind) && g.beastTeam >= 0) {
          const guard: [UnitType, number][] = kind === 'ruiny'
            ? [['skeleton', 3], ['skwarrior', 2]]
            : [['wolf', 2], ['bear', 1], [this.rng.next() < 0.5 ? 'golem' : 'skgiant', 1]];
          for (const u of g.spawnUnits(g.beastTeam, p[0] + 1, p[1] + 1, guard)) { u.hx = p[0]; u.hy = p[1]; u.stance = 1; u.ax = p[0]; u.ay = p[1]; site.guards.push(u.id); }
        }
        this.s.sites.push(site);
        break;
      }
    }
    // 0.63: żupy solne (bez this.rng: istniejące mapy się nie zmieniają)
    this.addSaltWorks(g);
  }

  /**
   * 0.63: żupy solne. Bliska żupa dla każdego rywala (ok. 40% drogi od grodu do środka mapy, tak samo dla wszystkich)
   * i bogate żupy pomiędzy graczami. Deterministyczne i bez this.rng: wołane na końcu setup() i przy wczytaniu
   * zapisu sprzed 0.63 (świat Korony dostaje żupy przy pierwszym uruchomieniu 0.63). Zwraca liczbę dodanych żup.
   */
  addSaltWorks(g: Game): number {
    const w = g.world, S = w.size, C: [number, number] = [S / 2, S / 2], N = w.gen.nawia;
    const free = (p: [number, number], gap: number) =>
      this.s.sites.every(o => Math.hypot(o.x - p[0], o.y - p[1]) > gap)
      && g.relics.every(r => Math.hypot(r.x - p[0], r.y - p[1]) > gap)
      && (g.nations?.list ?? []).every(n => Math.hypot(n.x - p[0], n.y - p[1]) > gap)
      && !w.gen.inNawia(p[0], p[1], 6);
    const farFromHomes = (p: [number, number], d: number) => g.spawns.every(o => Math.hypot(o[0] - p[0], o[1] - p[1]) >= d);
    const add = (p: [number, number], extra: Partial<Site>): Site => {
      const site: Site = { id: g.newId(), kind: 'zupa', x: p[0], y: p[1], guards: [], looted: -1, visited: [], owner: -1, capTeam: -1, cap: 0, ...extra };
      this.s.sites.push(site);
      // plac pod modelem żupy (3×3, bogata także kafelki tuż przed nią) bez drzew i kamieni, ale bez łączenia osobnych
      // obszarów lądu: zwykłe karczowanie potrafiło połączyć wyspy przez las (Wyspy, test „desant”)
      clearPlot(g, p, saltPlot(!!extra.rich));
      return site;
    };
    let added = 0;
    const starts: [number, number][] = [];
    // bliskie żupy: ta sama reguła dla każdego gracza. Odległość od grodu D = 40% ŚREDNIEJ drogi gród–środek mapy
    // (wspólna dla wszystkich: osady nie leżą równo od środka, np. przy Nawii), w stronę środka mapy; najpierw ściśle
    // przy D (±7%), potem z coraz większą tolerancją; na wyspach także bliżej grodu (min. 12 od własnego).
    const homes = g.spawns.map((sp, t) => (g.contender(t) ? [sp[0] + 3, sp[1] + 3] as [number, number] : null));
    const live = homes.filter((h): h is [number, number] => !!h);
    const D = live.length ? Math.max(18, Math.min(40, 0.4 * live.reduce((a, h) => a + Math.hypot(C[0] - h[0], C[1] - h[1]), 0) / live.length)) : 24;
    for (let t = 0; t < g.spawns.length; t++) {
      const s = homes[t];
      if (!s) continue;
      starts.push(s);
      const reach = landAround(g, s, 64);
      const a0 = Math.atan2(C[1] - s[1], C[0] - s[0]);
      let found: [number, number] | null = null;
      const tryAt = (r: number, a: number, tol: number, own: number, half = 2, other = 18, gap = 10) => {
        if (found) return;
        const p = g.spotFor(Math.round(s[0] + Math.cos(a) * r), Math.round(s[1] + Math.sin(a) * r), half);
        if (!p) return;
        const d = Math.hypot(p[0] - s[0], p[1] - s[1]);
        if (Math.abs(d - D) > tol * D && tol < 9) return;
        if (d < own || !free(p, gap) || !g.spawns.every((o, k) => k === t || Math.hypot(o[0] - p[0], o[1] - p[1]) >= other) || Math.hypot(g.spawns[t][0] - p[0], g.spawns[t][1] - p[1]) < own) return;
        if (!reach(p)) return;
        found = p;
      };
      // (najpierw płaskie 5×5, potem 3×3 przy tej samej tolerancji: w górach i lasach łatwiej o równą odległość)
      for (const tol of [0.07, 0.15, 0.3]) for (const half of [2, 1]) {
        if (found) break;
        for (const f of [1, 0.92, 1.08, 0.84, 1.16]) tryAt(D * f, a0, tol, 18, half);
        for (const f of [1, 0.95, 1.05, 0.9, 1.1]) for (let i = 1; i < 32 && !found; i++) tryAt(D * f, a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 16), tol, 18, half);
      }
      // wyspa albo góry: pierścień wokół grodu bez wymogu odległości D (najpierw płaskie 5×5, potem 3×3); 0.63.1: co najmniej
      // 12 kafelków od grodu, zanim spróbujemy bliżej (na mapie 128 żupa lądowała 5–10 kafelków od zamku, bo brakowało płaskich 5×5)
      for (const [rs, own] of [[[18, 22, 26, 30], 18], [[16, 14, 12], 12]] as [number[], number][]) for (const half of [2, 1])
        for (const r of rs) for (let i = 0; i < 16 && !found; i++) tryAt(r, a0 + (2 * Math.PI * i) / 16, 99, own, half);
      for (const r of [16, 14, 12]) for (let i = 0; i < 32 && !found; i++) tryAt(r, a0 + (2 * Math.PI * (i + 0.5)) / 32, 99, 12, 1);
      // ciasna mapa (128, czterech graczy: grody bywają 12–16 kafelków od siebie): 12 od każdego grodu, ciaśniej przy innych miejscach
      for (const r of [14, 18, 22, 26, 12]) for (let i = 0; i < 32 && !found; i++) tryAt(r, a0 + (2 * Math.PI * i) / 32, 99, 12, 1, 12, 6);
      for (const r of [10]) for (let i = 0; i < 16 && !found; i++) tryAt(r, a0 + (2 * Math.PI * i) / 16, 99, 9);
      // mała wyspa: płasko jest tylko przy samym grodzie
      for (const r of [8, 6]) for (let i = 0; i < 16 && !found; i++) tryAt(r, a0 + (2 * Math.PI * i) / 16, 99, 5);
      for (const r of [6, 8, 10, 12, 14, 16, 19, 22, 26, 30]) for (let i = 0; i < 32 && !found; i++) tryAt(r, a0 + (2 * Math.PI * i) / 32, 99, 5, 1);
      if (found) { add(found, { home: t }); added++; }
      else {
        console.warn(`Żupy: brak miejsca na bliską żupę dla drużyny ${t} (dostawy z kopalni)`);
        g.players[t].saltDole = true;
      }
    }
    // bogate żupy: pomiędzy graczami, wokół środka mapy (albo za Nawią)
    const n = S <= 256 ? 1 : starts.length > 4 ? 4 : 2;
    if (starts.length) {
      const th = starts.map(s => Math.atan2(s[1] - C[1], s[0] - C[0])).sort((a, b) => a - b);
      const gaps = th.map((a, i) => (i + 1 < th.length ? (a + th[i + 1]) / 2 : (a + th[0] + 2 * Math.PI) / 2));
      const pick = [...new Set(Array.from({ length: n }, (_, i) => Math.round((i * gaps.length) / n) % gaps.length))].map(i => gaps[i]);
      // 1 gracz, a żup 2: druga naprzeciw pierwszej
      while (pick.length < n) pick.push(pick[pick.length - 1] + Math.PI);
      const R = N ? N.r + 10 : n === 1 ? 0 : 12;
      for (const a of pick) {
        const cx = C[0] + R * Math.cos(a), cy = C[1] + R * Math.sin(a);
        let found: [number, number] | null = null;
        // spirala do 12 pól; gdy nic (woda, Nawia, góry): dalej, do 48, a potem 24 zamiast 30 od grodów
        for (const [rMax, gap, half] of [[12, 30, 2], [48, 30, 2], [48, 24, 2], [96, 18, 1]]) for (let r = 0; r <= rMax && !found; r += 3) {
          const steps = Math.max(1, Math.floor(r / 3) * 8);
          for (let i = 0; i < steps && !found; i++) {
            const b = a + (i / steps) * Math.PI * 2;
            const p = g.spotFor(Math.round(cx + Math.cos(b) * r), Math.round(cy + Math.sin(b) * r), half);
            if (p && free(p, 14) && farFromHomes(p, gap)) found = p;
          }
        }
        if (!found) continue;
        add(found, { rich: true });
        added++;
        if (g.beastTeam >= 0) for (const u of g.spawnUnits(g.beastTeam, found[0] + 1, found[1] + 1, [['wolf', 2]])) { u.hx = found[0]; u.hy = found[1]; u.stance = 1; u.ax = found[0]; u.ay = found[1]; }
      }
    }
    return added;
  }

  /** 0.63: soli na minutę z żup drużyny (i awaryjnych dostaw). */
  saltRate(g: Game, team: number): number {
    const P = g.players[team];
    if (!P) return 0;
    let r = 0;
    for (const s of this.s.sites) if (s.kind === 'zupa' && s.owner === team) r += (s.rich ? SALT_RICH : SALT_NEAR) * 60;
    r *= P.mods.salt * g.saltPace();
    if (P.saltDole) r += 0.5;
    return r;
  }

  /** 0.63: sól z żup (co pół sekundy; ułamkowa, w stałej kolejności miejsc). */
  private updateSaltWorks(g: Game) {
    for (const s of this.s.sites) if (s.kind === 'zupa' && (s.owner ?? -1) >= 0 && !g.defeated[s.owner!]) {
      const P = g.players[s.owner!];
      if (P) P.rare.sol += 0.5 * (s.rich ? SALT_RICH : SALT_NEAR) * P.mods.salt * g.saltPace();
    }
    for (let t = 0; t < g.players.length; t++) if (g.players[t].saltDole && !g.defeated[t]) g.players[t].rare.sol += 0.5 / 120;
  }

  /** 0.63: Wyprawa uczonych z Uniwersytetu po brakujące trofeum (droga bez bohatera). */
  scholarsGo(g: Game, team: number, trophy: TrophyId) {
    const P = g.players[team];
    if (!P || !g.contender(team) || !TROPHIES[trophy]) return;
    const no = (why: string) => g.msg(team, why, 'warn');
    if (!g.libraryOf(team) || !P.techs.includes('uniwersytet')) return no('Wyprawa uczonych wyrusza z Uniwersytetu (zbadaj Uniwersytet w Bibliotece)');
    if (g.eraOf(team) < 3) return no('Wyprawa uczonych: potrzebna epoka Królestwo');
    if ((this.s.scholars ?? []).some(x => x.team === team)) return no('Uczeni są już w drodze');
    if ((P.trophies ?? []).includes(trophy)) return no(`Masz już trofeum: ${TROPHIES[trophy].name}`);
    if (!g.payIf(team, SCHOLARS_COST)) return;
    const time = SCHOLARS_TIME * g.techPace.era;
    (this.s.scholars ??= []).push({ team, trophy, until: g.time + time });
    g.story(team, `Uczeni z Uniwersytetu ruszają na poszukiwania: ${TROPHIES[trophy].name}. Wrócą za ${Math.round(time / 60)} min.`, -1);
  }
  scholarsOf(team: number): Scholars | undefined { return this.s.scholars?.find(x => x.team === team); }

  // ---------- co sekundę ----------

  update(g: Game) {
    if (g.steps % 15) return;
    // czyny Wiary z miejsc mocy: co 2 minuty po jednym za miejsce, najwyżej za trzy (wcześniej bez limitu co pół minuty)
    if (g.steps % 3600 === 0) {
      const per = new Map<number, number>();
      for (const s of this.s.sites) if (isShrine(s.kind) && (s.owner ?? -1) >= 0) per.set(s.owner!, (per.get(s.owner!) ?? 0) + 1);
      for (const [t, n] of per) if (!g.defeated[t]) g.deed(t, 'wiara', Math.min(SHRINE_MAX, n));
    }
    // 0.62: miejsca mocy: co 5 minut księga za każde (najwyżej za trzy); w wolniejszym tempie rozwoju rzadziej (Korona: co 20 min)
    if (g.steps % (9000 * g.rareEvery()) === 0) {
      const per = new Map<number, number>();
      for (const s of this.s.sites) if (isShrine(s.kind) && (s.owner ?? -1) >= 0) per.set(s.owner!, (per.get(s.owner!) ?? 0) + 1);
      for (const [t, n] of per) if (!g.defeated[t] && g.players[t]) g.players[t].rare.ksiegi += Math.min(SHRINE_MAX, n);
    }
    this.updateSaltWorks(g);
    if (this.s.scholars?.length) for (const x of this.s.scholars.slice()) if (g.time >= x.until) {
      this.s.scholars.splice(this.s.scholars.indexOf(x), 1);
      g.giveTrophy(x.team, x.trophy, 'Wyprawa uczonych');
    }
    for (const site of this.s.sites) {
      if (isHeld(site.kind)) { this.updateHeld(g, site); continue; }
      if (site.looted >= 0) continue;
      site.guards = site.guards.filter(id => { const u = g.unit(id); return !!u && u.hp > 0; });
      if (site.guards.length) continue;
      const taker = g.unitsNear(site.x + 0.5, site.y + 0.5, 2.5).find(u => u.hp > 0 && g.contender(u.team) && !UNITS[u.type].animal && Math.hypot(u.x - site.x - 0.5, u.y - site.y - 0.5) < 2);
      if (taker) this.loot(g, site, taker);
    }
    for (const tr of this.s.treasures.slice()) {
      const digger = g.unitsNear(tr.x + 0.5, tr.y + 0.5, 2).find(u => u.team === tr.team && u.hp > 0 && Math.hypot(u.x - tr.x - 0.5, u.y - tr.y - 0.5) < 1.6);
      if (!digger) continue;
      tr.dig += 0.5;
      if (tr.dig < 8) continue;
      this.s.treasures.splice(this.s.treasures.indexOf(tr), 1);
      const gold = 700 + Math.round(this.rng.next() * 400);
      g.players[tr.team].res.gold += gold;
      g.dropItem(this.item(), tr.x, tr.y);
      g.story(tr.team, `Skarb odkopany! ${gold} złota i przedmiot w skrzyni (podnieś go bohaterem).`, -1, 'story', [tr.x, tr.y]);
    }
    for (const t of this.s.tourneys.slice()) {
      if (g.steps % 90 === 0) g.festive(t.team);
      if (g.time < t.until) continue;
      this.s.tourneys.splice(this.s.tourneys.indexOf(t), 1);
      this.endTourney(g, t.team);
    }
    for (const e of this.s.away.slice()) if (g.time >= e.until) { this.s.away.splice(this.s.away.indexOf(e), 1); this.returnHome(g, e); }
  }

  private item(): ItemId {
    const list = ITEM_LIST.filter(i => i !== 'pierscien');
    return list[Math.floor(this.rng.next() * list.length) % list.length];
  }

  private loot(g: Game, site: Site, taker: Unit) {
    const team = taker.team, P = g.players[team];
    site.looted = team;
    const parts: string[] = [];
    const gold = site.kind === 'ruiny' ? 150 + Math.round(this.rng.next() * 150) : 250 + Math.round(this.rng.next() * 250);
    P.res.gold += gold; parts.push(`${gold} złota`);
    if (this.rng.next() < (site.kind === 'ruiny' ? 0.45 : 0.75)) { g.dropItem(this.item(), site.x, site.y + 1); parts.push('przedmiot (podnieś bohaterem)'); }
    if (site.kind === 'ruiny' && this.rng.next() < 0.5 && !this.s.treasures.some(t => t.team === team)) {
      if (this.giveMap(g, team)) parts.push('mapę skarbów');
    }
    if (site.kind === 'ruiny') { P.rare.ksiegi += 3; parts.push(booksText(3)); }
    // 0.63: jaskinia: 2 worki soli
    if (site.kind === 'jaskinia') { P.rare.sol += 2; parts.push('2 worki soli'); }
    if (site.kind === 'jaskinia' && this.rng.next() < 0.3) {
      const free = ARTIFACT_LIST.filter(a => !P.relics.includes(a));
      if (free.length) { const a = free[Math.floor(this.rng.next() * free.length) % free.length]; P.relics.push(a); g.applyMods(team); parts.push(`artefakt: ${ARTIFACTS[a].name}`); }
    }
    g.story(team, `${site.kind === 'jaskinia' ? 'Jaskinia zdobyta' : 'Ruiny zdobyte'}! Znaleziono: ${parts.join(', ')}.`, -1, 'story', [site.x, site.y]);
    g.deed(team, 'wojna', 3);
    // 0.63: trofea bez bohatera: ruiny (Kamień Olbrzymów), jaskinia (Smocza łuska)
    if (site.kind === 'ruiny') g.giveTrophy(team, 'kamien', 'oczyszczone ruiny');
    if (site.kind === 'jaskinia') g.giveTrophy(team, 'luska', 'oczyszczona jaskinia');
  }

  /**
   * Miejsce zajmowane (co pół sekundy): miejsce mocy albo (0.63) żupa. Zajmowanie jak złoże (jedna strona bez wrogów
   * w pobliżu, kapłan, mnich i woj liczą się podwójnie). Miejsce mocy: leczenie właściciela (a przy niczyim gaju
   * wyznawców Dawnych, jak dawniej) i czyny Wiary; żupa nie leczy i daje czyny Handlu.
   */
  private updateHeld(g: Game, site: Site) {
    const zupa = site.kind === 'zupa';
    site.owner ??= -1; site.capTeam ??= -1; site.cap ??= 0;
    if (site.owner >= 0 && g.defeated[site.owner]) site.owner = -1;
    const cx = site.x + 0.5, cy = site.y + 0.5;
    // (bestie też blokują; okręty się nie liczą; 0.63: dokładnie w promieniu 7, a nie całymi kubełkami siatki: żupa leży
    // ok. 20 kafelków od grodu, a kubełki sięgały do 18 i wojsko przy zamku wstrzymywało zajmowanie)
    const near = g.unitsNear(cx, cy, 7).filter(u => (u.x - cx) ** 2 + (u.y - cy) ** 2 <= 49 && u.hp > 0 && !u.air && !UNITS[u.type].ship && (canCapture(u.type) || u.type === 'kaplan' || u.type === 'mnich' || !!UNITS[u.type].beast));
    const here = near.filter(u => Math.hypot(u.x - cx, u.y - cy) <= SHRINE_R && g.contender(u.team) && !UNITS[u.type].beast);
    const sides = [...new Set(here.map(u => u.team))];
    const one = sides.length && sides.every(a => sides.every(b => g.friends(a, b))) ? sides[0] : -1;
    // wróg w promieniu 6 (także bestia albo upiór) wstrzymuje zajmowanie
    const blocked = one >= 0 && near.some(u => !g.friends(u.team, one) && (g.contender(u.team) || u.team === g.beastTeam || u.team === g.deadTeam) && !UNITS[u.type].animal);
    if (one >= 0 && !blocked && (site.owner < 0 || !g.friends(one, site.owner))) {
      // co najmniej dwie jednostki i waga 3 (duchowny i wój liczą się podwójnie): jeden wój już nie wystarcza
      const ours = here.filter(u => g.friends(u.team, one));
      const w = ours.reduce((a, u) => a + (u.type === 'kaplan' || u.type === 'mnich' || u.type === 'woj' ? 2 : 1), 0);
      // w tym co najmniej jeden wojownik (dwóch mnichów bez broni już nie zajmie miejsca)
      if (w >= 3 && ours.length >= 2 && ours.some(u => canCapture(u.type))) {
        if (site.capTeam !== one) {
          site.capTeam = one; site.cap = 0;
          // alarm dla właściciela od razu, jak przy budynkach
          if (site.owner >= 0) g.msg(site.owner, zupa ? 'Wróg zajmuje twoją żupę solną!' : `Wróg zajmuje twoje miejsce mocy: ${SITE_NAMES[site.kind]}!`, 'alert', [site.x, site.y]);
        }
        // 0.63: tarcza nieobecnych (tryb Korona) chroni własną bliską żupę: przejęcie 4× dłużej
        const ward = zupa && site.owner >= 0 && site.home === site.owner && g.wards.has(site.owner) ? WARD_MUL : 1;
        site.cap += (0.5 / (site.owner < 0 ? SHRINE_CLAIM : SHRINE_TAKE)) * ward;  // (przegląd co pół sekundy)
        if (site.cap >= 1) {
          const old = site.owner;
          site.owner = one; site.cap = 0; site.capTeam = -1;
          if (zupa) {
            const P = g.players[one], per = (site.rich ? 2 : 1) * (P?.mods.salt ?? 1) * g.saltPace();
            g.story(one, `Żupa solna jest twoja: sól płynie do skarbca (${(Math.round(per * 100) / 100).toLocaleString('pl-PL')} na minutę).`, -1, 'story', [site.x, site.y]);
            if (old >= 0) g.msg(old, 'Utracono żupę solną!', 'alert', [site.x, site.y]);
            g.deed(one, 'handel', 3);
          } else {
            const own = SHRINE_FAITH[site.kind] === g.players[one]?.faith;
            g.story(one, `${SITE_NAMES[site.kind]} jest twój: ${own ? 'miejsce twojej wiary' : 'miejsce obcej wiary (połowa łaski)'}. Moc patrona odnawia się szybciej, a wojsko leczy się tu.`, -1, 'story', [site.x, site.y]);
            if (old >= 0) g.msg(old, `Utracono miejsce mocy: ${SITE_NAMES[site.kind]}`, 'alert', [site.x, site.y]);
            g.deed(one, 'wiara', 4);
          }
        }
      }
    } else if (!sides.length) {
      site.cap = Math.max(0, site.cap - 0.5 / SHRINE_CLAIM);
      // odstąpili całkiem: następne podejście znowu alarmuje właściciela
      if (site.cap === 0) site.capTeam = -1;
    }
    // (czyny Wiary z miejsc liczy cdMul-podobny przegląd w update: najwyżej trzy miejsca, co 2 minuty)
    if (zupa) return;
    for (const u of near) {
      if (Math.hypot(u.x - cx, u.y - cy) > 4.5 || UNITS[u.type].animal) continue;
      const P = g.players[u.team];
      const heals = site.owner >= 0 ? g.friends(u.team, site.owner) : site.kind === 'gaj' && P?.faith === 'dawni';
      if (!P || !heals) continue;
      u.hp = Math.min(u.maxHp, u.hp + 1);
      if (site.kind !== 'gaj') continue;
      if (!site.visited.includes(u.team) && g.contender(u.team)) {
        site.visited.push(u.team);
        g.deed(u.team, 'wiara', 5);
        g.story(u.team, 'Modlitwa w świętym gaju: Perun i Weles patrzą na ciebie łaskawie (czyny Wiary). Twoi wojownicy leczą się tu szybciej.', -1, 'story', [site.x, site.y]);
      }
    }
  }

  // ---------- mapa skarbów ----------

  /** Daje drużynie mapę do skarbu w odległym, osiągalnym miejscu. */
  giveMap(g: Game, team: number): boolean {
    const home = g.homeOf(team);
    if (!home) return false;
    for (let tries = 0; tries < 60; tries++) {
      const x = 12 + Math.floor(this.rng.next() * (g.world.size - 24)), y = 12 + Math.floor(this.rng.next() * (g.world.size - 24));
      if (Math.hypot(x - home[0], y - home[1]) < Math.min(40, g.world.size * 0.25)) continue;
      const p = g.spotFor(x, y, 1);
      if (!p || !g.reachableFrom([Math.floor(home[0]) + 3, Math.floor(home[1]) + 3], p)) continue;
      this.s.treasures.push({ team, x: p[0], y: p[1], dig: 0 });
      return true;
    }
    return false;
  }

  buyMap(g: Game, team: number) {
    const K = g.nations?.list.find(N => N.kind === 'kupcy' && !N.gone);
    const P = g.players[team];
    if (!K) { g.msg(team, 'Nie ma tu kupców, którzy sprzedaliby mapę', 'warn'); return; }
    if (g.nations!.hostile(K, team)) { g.msg(team, 'Kupcy nie handlują z wrogiem', 'warn'); return; }
    if (this.s.treasures.some(t => t.team === team)) { g.msg(team, 'Masz już mapę skarbów: najpierw odkop ten skarb', 'warn'); return; }
    if (P.res.gold < MAP_COST) { g.msg(team, `Mapa kosztuje ${MAP_COST} złota`, 'warn'); return; }
    if (!this.giveMap(g, team)) return;
    P.res.gold -= MAP_COST;
    const t = this.s.treasures.find(x => x.team === team)!;
    g.story(team, `${K.name} sprzedaje ci starą mapę. Krzyżyk wskazuje miejsce na ${t.x < g.world.size / 2 ? 'zachodzie' : 'wschodzie'} krainy. Poślij tam kogoś, by odkopał skarb.`, K.team, 'story', [t.x, t.y]);
  }

  // ---------- turniej ----------

  tourney(g: Game, team: number) {
    const P = g.players[team];
    if (this.s.tourneys.some(t => t.team === team)) return;
    if (g.time < (this.s.nextTourney[team] ?? 0)) { g.msg(team, `Następny turniej za ${Math.ceil(((this.s.nextTourney[team] ?? 0) - g.time) / 60)} min`, 'warn'); return; }
    if (!g.buildings.some(b => b.team === team && b.kind === 'townhall' && b.done)) return;
    if (P.res.gold < TOURNEY_COST.gold || P.res.food < TOURNEY_COST.food) { g.msg(team, `Turniej kosztuje ${TOURNEY_COST.gold} złota i ${TOURNEY_COST.food} żywności`, 'warn'); return; }
    P.res.gold -= TOURNEY_COST.gold; P.res.food -= TOURNEY_COST.food;
    const [ax, ay] = this.arena(g, team);
    // plac pod szranki: drzewa i krzaki wycięte (złoża zostają)
    for (let dy = -4; dy <= 4; dy++) for (let dx = -10; dx <= 10; dx++) {
      const o = g.world.obj(ax + dx, ay + dy);
      if (isTree(o) || o === O.BUSH) g.world.setObj(ax + dx, ay + dy, O.NONE);
    }
    this.s.tourneys.push({ team, until: g.time + TOURNEY_TIME, x: ax, y: ay, t0: g.time });
    this.s.nextTourney[team] = g.time + TOURNEY_EVERY;
    g.story(team, 'Ogłaszasz turniej rycerski! Heroldowie jadą do wszystkich ludów krainy, rycerze ostrzą kopie. Turniej potrwa minutę.', -1);
    for (const t of g.contenders()) if (t !== team && !g.players[t].bot) g.msg(t, `${g.names[team]} wyprawia turniej rycerski`, 'info');
  }

  /** Plac na szranki: równy, wolny prostokąt 15×6 w pobliżu zamku (scenka jest tylko na pokaz, nie blokuje drogi). */
  private arena(g: Game, team: number): [number, number] {
    const th = g.buildings.find(b => b.team === team && b.kind === 'townhall');
    const cx = th ? th.x + th.size / 2 : g.spawns[team]?.[0] ?? 0, cy = th ? th.y + th.size / 2 : g.spawns[team]?.[1] ?? 0;
    const w = g.world;
    let best: [number, number] | null = null, bestBad = 1e9;
    for (let r = 11; r <= 26 && bestBad > 0; r += 1.5) for (let k = 0; k < 24 && bestBad > 0; k++) {
      const a = (k / 24) * Math.PI * 2, x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
      if (!w.inBounds(x - 10, y - 4) || !w.inBounds(x + 10, y + 4)) continue;
      const h0 = w.height(x, y);
      let bad = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -9; dx <= 9; dx++) {
        const ob = w.obj(x + dx, y + dy), clear = ob === O.NONE || ob === O.BUSH || isTree(ob);
        if (!clear || TERRAIN[w.terrain(x + dx, y + dy)].cost <= 0 || Math.abs(w.height(x + dx, y + dy) - h0) > 0.6 || w.blockAt(x + dx, y + dy)) bad++;
        else if (g.buildings.some(b => x + dx >= b.x - 2 && y + dy >= b.y - 2 && x + dx < b.x + b.size + 2 && y + dy < b.y + b.size + 2)) bad += 3;
      }
      bad += r / 30; // bliżej zamku lepiej
      if (bad < bestBad) { bestBad = bad; best = [x, y]; }
    }
    return best ?? [Math.round(cx), Math.round(cy + 6)];
  }

  private endTourney(g: Game, team: number) {
    const P = g.players[team];
    for (const N of g.nations?.list ?? []) if (!N.gone && !g.nations!.hostile(N, team)) g.nations!.change(g, N, team, 8, `goście na turnieju u ${g.names[team]}`, true);
    const knights = g.units.filter(u => u.team === team && u.hp > 0 && !UNITS[u.type].gatherer && !UNITS[u.type].hero && !UNITS[u.type].civil && !UNITS[u.type].animal && u.rank < 3)
      .sort((a, b) => Number(!!UNITS[b.type].mounted) - Number(!!UNITS[a.type].mounted) || b.rank - a.rank).slice(0, 3);
    for (const u of knights) g.promote(u);
    P.dev.pts += 1;
    g.deed(team, 'handel', 2);
    g.story(team, `Turniej zakończony! Zwycięzcy w szrankach awansują (${knights.length}), ludy krainy cieplej patrzą na twój dwór (+8), a sława daje punkt rozwoju.`, -1);
  }

  // ---------- wyprawy ----------

  /** Bohater (i jego drużyna) wyrusza na wyprawę: znika z mapy i wraca po czasie z wynikiem. */
  expedition(g: Game, team: number, heroId: number, dest: number, escort: number[]) {
    const h = g.unit(heroId);
    const D = DESTS[dest];
    if (!h || h.team !== team || !UNITS[h.type].hero || !D) return;
    if (this.s.away.some(e => e.team === team)) { g.msg(team, 'Jedna wyprawa naraz', 'warn'); return; }
    const party = [h, ...escort.map(id => g.unit(id)).filter((u): u is Unit => !!u && u.team === team && u.id !== h.id && !UNITS[u.type].gatherer && !UNITS[u.type].civil && !UNITS[u.type].animal && u.type !== 'king').slice(0, 11)];
    const units = party.map(u => ({ ...u, path: [], pathIndex: 0, order: { k: 'idle' as const }, moving: false, working: false }));
    for (const u of party) g.vanish(u);
    this.s.away.push({ team, dest, until: g.time + D.time, units });
    g.story(team, `${UNITS[h.type].name} wyrusza na wyprawę: ${D.name} (${party.length - 1} towarzyszy). Wróci za ${Math.round(D.time / 60)} min.`, -1);
  }

  private returnHome(g: Game, e: Expedition) {
    const D = DESTS[e.dest], P = g.players[e.team];
    const power = e.units.reduce((s, u) => s + u.hp * Math.max(1, UNITS[u.type].atk) / 10, 0);
    const luck = this.rng.next();
    const ratio = power / D.power;
    // im słabsza drużyna, tym większe straty i mniejszy łup
    const lossShare = Math.max(0, Math.min(0.9, (1.1 - ratio) * 0.6 + (luck - 0.5) * 0.3));
    const hero = e.units.find(u => UNITS[u.type].hero)!;
    const others = e.units.filter(u => u !== hero);
    const lost = others.slice(0, Math.round(others.length * lossShare));
    const back = e.units.filter(u => !lost.includes(u));
    for (const u of back) u.hp = Math.max(1, u.hp * (1 - lossShare * 0.6));
    const success = ratio * (0.7 + luck * 0.6) >= 0.8;
    const parts: string[] = [];
    if (success) {
      const gold = Math.round(DEST_GOLD[e.dest] * (0.8 + luck * 0.5));
      P.res.gold += gold; parts.push(`${gold} złota`);
      if (e.dest === 0) { P.res.food += 300; parts.push('300 żywności'); }
      if (e.dest >= 1 && hero.items.length < 4) { hero.items.push(this.item()); parts.push('przedmiot dla bohatera'); }
      if (e.dest === 2 && this.rng.next() < 0.45) {
        const free = ARTIFACT_LIST.filter(a => !P.relics.includes(a));
        if (free.length) { const a = free[Math.floor(this.rng.next() * free.length) % free.length]; P.relics.push(a); parts.push(`artefakt: ${ARTIFACTS[a].name}`); }
      }
      const kb = DEST_BOOKS[e.dest];
      if (kb) { P.rare.ksiegi += kb; parts.push(booksText(kb)); }
      // 0.63: sól z wypraw (łup jednorazowy, bez mnożnika tempa)
      const ks = DEST_SALT[e.dest];
      if (ks) { P.rare.sol += ks; parts.push(`${ks} ${ks === 1 ? 'worek' : ks < 5 ? 'worki' : 'worków'} soli`); }
      hero.xp += DEST_XP[e.dest] * P.mods.heroXp;
      g.deed(e.team, 'wojna', DEST_DEEDS[e.dest]);
    } else {
      const gold = Math.round(DEST_FAIL[e.dest] * luck);
      P.res.gold += gold; parts.push(`tylko ${gold} złota`);
    }
    g.welcomeBack(e.team, back);
    g.applyMods(e.team);
    g.story(e.team, `Powrót z wyprawy (${D.name}): ${success ? 'udana!' : 'nieudana.'} Łup: ${parts.join(', ')}.${lost.length ? ` Polegli w drodze: ${lost.length}.` : ' Wszyscy wrócili.'}`, -1);
    // 0.63: udana wyprawa zawsze daje trofeum swojego celu (jeśli drużyna go nie ma)
    if (success) { const tr = TROPHY_LIST.find(t => TROPHIES[t].dest === e.dest); if (tr) g.giveTrophy(e.team, tr, `wyprawa: ${D.name}`); }
  }

  awayOf(team: number): Expedition | undefined { return this.s.away.find(e => e.team === team); }
  /** Łaska miejsc mocy: mnożnik odnowienia mocy patrona (−10% za miejsce swojej wiary, −5% obcej, najwyżej trzy). */
  cdMul(g: Game, team: number): number {
    const P = g.players[team];
    const v = this.s.sites.filter(s => isShrine(s.kind) && s.owner === team).map(s => SHRINE_FAITH[s.kind] === P?.faith ? 1 : 0.5).sort((a, b) => b - a).slice(0, SHRINE_MAX).reduce((a, b) => a + b, 0);
    return 1 - 0.1 * v;
  }
}

/**
 * 0.63: ląd osiągalny pieszo z punktu s w kwadracie ±R (zalewanie po kafelkach, jak etykiety obszarów w Game, ale ściśle:
 * żupa musi mieć osiągalny kafelek w promieniu 2, a nie 4 jak przy etykietach). Zwraca test „czy dojdę do p”.
 */
/** 0.63: kafelki pod modelem żupy (względem jej kafelka): 3×3, bogata (większy model) także kafelki tuż przed nią. */
export function saltPlot(rich: boolean): [number, number][] {
  const out: [number, number][] = [];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) <= 1 || (rich && dx + dy >= 2)) out.push([dx, dy]);
  // najpierw środek, potem coraz dalej (stała kolejność)
  return out.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]) || a[1] - b[1] || a[0] - b[0]);
}

/**
 * 0.63: karczuje plac (drzewa i kamienie, bez złota), ale tylko tam, gdzie nie połączy to dwóch osobnych obszarów lądu:
 * obszary liczone zalewaniem w promieniu 40 przed karczowaniem; plac (z karczowanymi kafelkami) może przylegać tylko do
 * jednego większego z nich (małe kieszenie w lesie się nie liczą). Środek placu karczowany zawsze (jak dawniej). Ostrożnie: obszary połączone dopiero dalej niż 40 kafelków
 * liczą się jako osobne (wtedy drzewo zostaje). Zwraca liczbę kafelków, na których obiekt został.
 */
/** Obszar lądu mniejszy niż tyle kafelków (w promieniu 40) to kieszeń w lesie, nie wyspa: można go połączyć karczowaniem. */
const PLOT_POCKET = 60;
export function clearPlot(g: Game, p: [number, number], plot: [number, number][]): number {
  const w = g.world, R = 40, S = 2 * R + 1, x0 = p[0] - R, y0 = p[1] - R;
  const inBox = (x: number, y: number) => x >= x0 && y >= y0 && x < x0 + S && y < y0 + S && w.inBounds(x, y);
  const keep = (x: number, y: number) => { const o = w.obj(x, y); return o === O.NONE || OBJECT_RES[o]?.res === 'gold'; };
  const lab = new Int32Array(S * S).fill(-1), size: number[] = [];
  let n = 0;
  const walk = (x: number, y: number) => w.walkCost(x, y) > 0;
  for (let by = 0; by < S; by++) for (let bx = 0; bx < S; bx++) {
    const sx = x0 + bx, sy = y0 + by;
    if (lab[by * S + bx] >= 0 || !inBox(sx, sy) || !walk(sx, sy)) continue;
    const q = [sx, sy]; lab[by * S + bx] = n;
    for (let h = 0; h < q.length; h += 2) {
      const cx = q[h], cy = q[h + 1];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy;
        if ((!dx && !dy) || !inBox(nx, ny)) continue;
        const j = (ny - y0) * S + nx - x0;
        if (lab[j] >= 0 || !w.canStep(cx, cy, nx, ny)) continue;
        if (dx && dy && (!walk(cx + dx, cy) || !walk(cx, cy + dy))) continue;
        lab[j] = n; q.push(nx, ny);
      }
    }
    size.push(q.length / 2);
    n++;
  }
  // małe kieszenie (polanki zamknięte lasem) wolno dołączyć; nie wolno łączyć dwóch większych obszarów (wysp, brzegów)
  const majors = (t: Set<number>) => { let k = 0; for (const l of t) if (size[l] >= PLOT_POCKET) k++; return k; };
  // obszary, do których przylega kafelek (po karczowaniu): sąsiedzi, na których da się wejść z niego
  const touch = (x: number, y: number, into: Set<number>) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if ((!dx && !dy) || !inBox(nx, ny)) continue;
      const l = lab[(ny - y0) * S + nx - x0];
      if (l < 0 || !w.canStep(x, y, nx, ny)) continue;
      if (dx && dy && (!walk(x + dx, y) || !walk(x, y + dy))) continue;
      into.add(l);
    }
  };
  const joined = new Set<number>();
  let left = 0;
  for (const [dx, dy] of plot) {
    const x = p[0] + dx, y = p[1] + dy;
    if (!w.inBounds(x, y)) continue;
    if (keep(x, y)) { if (walk(x, y)) touch(x, y, joined); continue; }
    const o = w.obj(x, y);
    w.setObj(x, y, O.NONE);
    if (!walk(x, y)) continue;
    const t = new Set(joined); touch(x, y, t);
    if (majors(t) <= 1 || (!dx && !dy)) { for (const l of t) joined.add(l); continue; }
    w.setObj(x, y, o); left++;
  }
  return left;
}

function landAround(g: Game, s: [number, number], R: number): (p: [number, number]) => boolean {
  const w = g.world, S = 2 * R + 1, x0 = Math.floor(s[0]) - R, y0 = Math.floor(s[1]) - R;
  const seen = new Uint8Array(S * S), q: number[] = [];
  const inBox = (x: number, y: number) => x >= x0 && y >= y0 && x < x0 + S && y < y0 + S && w.inBounds(x, y);
  // start: przejezdne kafelki w promieniu 2 od s (s bywa zajęte albo na skraju urwiska)
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const sx = Math.floor(s[0]) + dx, sy = Math.floor(s[1]) + dy;
    if (inBox(sx, sy) && w.walkCost(sx, sy) > 0) { seen[(sy - y0) * S + sx - x0] = 1; q.push(sx, sy); }
  }
  for (let h = 0; h < q.length; h += 2) {
    const cx = q[h], cy = q[h + 1];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (!inBox(nx, ny)) continue;
      const j = (ny - y0) * S + nx - x0;
      if (seen[j] || !w.canStep(cx, cy, nx, ny)) continue;
      if (dx && dy && (w.walkCost(cx + dx, cy) <= 0 || w.walkCost(cx, cy + dy) <= 0)) continue;
      seen[j] = 1; q.push(nx, ny);
    }
  }
  return p => {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = p[0] + dx, y = p[1] + dy;
      if (inBox(x, y) && seen[(y - y0) * S + x - x0]) return true;
    }
    return false;
  };
}

/** Widok miejsc i wydarzeń dla klienta. */
export interface PlacesView {
  sites: { id: number; kind: SiteKind; x: number; y: number; looted: boolean; owner?: number; capTeam?: number; cap?: number; /** 0.63: żupa */ rich?: true; home?: number }[];
  /** Mnożnik odnowienia mocy patrona z miejsc mocy (1: brak łaski). */
  cd?: number;
  treasure: { x: number; y: number; dig: number } | null;
  tourney: number;
  nextTourney: number;
  away: { dest: number; left: number; n: number } | null;
  /** Turnieje widoczne dla tej drużyny (scenka na mapie). */
  scenes?: { x: number; y: number; team: number; t0: number; until: number }[];
  /** 0.63: wyprawa uczonych tej drużyny (trofeum, sekundy do powrotu). */
  sch?: { trophy: TrophyId; left: number; /** 0.63.1: cała droga (s) */ all?: number } | null;
  /** 0.63.1: tempo rozwoju tej gry (era: mnożnik czasu wyprawy uczonych; salt: mnożnik soli z żup), żeby klient sieciowy
   *  nie zgadywał go z rozmiaru mapy (serwer Korony i opcja `techPace` mają własne). */
  tp?: { era: number; salt: number };
  /** 0.63: soli na minutę z żup drużyny (2 miejsca po przecinku). */
  sr?: number;
}
export function placesView(g: Game, team: number): PlacesView | null {
  const P = g.places;
  if (!P) return null;
  const vis = g.fog ? g.visionFor(team) : null;
  const tr = P.s.treasures.find(t => t.team === team);
  const tn = P.s.tourneys.find(t => t.team === team);
  const aw = P.awayOf(team);
  const sc = P.scholarsOf(team);
  // 0.63: Kartografia: miejsca widać na mapie także nieodkryte
  const all = (g.players[team]?.mods.sitesSeen ?? 0) >= 1;
  return {
    // postęp zajmowania tylko, gdy miejsce jest teraz widoczne (albo nasze): mgła nie zdradza, kto je zajmuje
    sites: P.s.sites.filter(s => all || !vis || vis.isExplored(s.x, s.y) || (s.kind === 'zupa' && s.home === team)).map(s => {
      const seen = !vis || vis.visible(s.x, s.y) || s.owner === team;
      return {
        id: s.id, kind: s.kind, x: s.x, y: s.y, looted: s.looted >= 0,
        ...(isHeld(s.kind) ? { owner: s.owner ?? -1, capTeam: seen ? s.capTeam ?? -1 : -1, cap: seen ? Math.round((s.cap ?? 0) * 100) / 100 : 0 } : {}),
        ...(s.rich ? { rich: true as const } : {}), ...(s.home !== undefined ? { home: s.home } : {}),
      };
    }),
    cd: Math.round(P.cdMul(g, team) * 100) / 100,
    treasure: tr ? { x: tr.x, y: tr.y, dig: tr.dig } : null,
    tourney: tn ? Math.max(0, Math.ceil(tn.until - g.time)) : 0,
    nextTourney: Math.max(0, Math.ceil((P.s.nextTourney[team] ?? 0) - g.time)),
    away: aw ? { dest: aw.dest, left: Math.max(0, Math.ceil(aw.until - g.time)), n: aw.units.length } : null,
    scenes: P.s.tourneys.filter(t => t.x !== undefined && (!vis || t.team === team || vis.isExplored(t.x, t.y!)))
      .map(t => ({ x: t.x!, y: t.y!, team: t.team, t0: Math.round(t.t0! * 10) / 10, until: t.until })),
    sch: sc ? { trophy: sc.trophy, left: Math.max(0, Math.ceil(sc.until - g.time)), all: Math.round(SCHOLARS_TIME * g.techPace.era) } : null,
    tp: { era: g.techPace.era, salt: g.saltPace() },
    sr: Math.round(P.saltRate(g, team) * 100) / 100,
  };
}
