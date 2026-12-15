// Miejsca na mapie (ruiny, jaskinie, święte gaje), mapy skarbów, turniej rycerski i wyprawy bohatera w tle.
import type { Game, Unit } from './game';
import { O, TERRAIN, isTree } from './terrain';
import { ARTIFACTS, ARTIFACT_LIST, ITEM_LIST, ItemId, UNITS, UnitType, canCapture, booksText } from './rules';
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
];
export const TOURNEY_COST = { gold: 300, food: 300 };
export const TOURNEY_TIME = 60;
export const TOURNEY_EVERY = 600;
export const MAP_COST = 250;

export interface PlacesState { rng: number; sites: Site[]; treasures: Treasure[]; tourneys: Tourney[]; nextTourney: number[]; away: Expedition[]; }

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
  }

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
    for (const site of this.s.sites) {
      if (isShrine(site.kind)) { this.updateShrine(g, site); continue; }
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
    if (site.kind === 'jaskinia' && this.rng.next() < 0.3) {
      const free = ARTIFACT_LIST.filter(a => !P.relics.includes(a));
      if (free.length) { const a = free[Math.floor(this.rng.next() * free.length) % free.length]; P.relics.push(a); g.applyMods(team); parts.push(`artefakt: ${ARTIFACTS[a].name}`); }
    }
    g.story(team, `${site.kind === 'jaskinia' ? 'Jaskinia zdobyta' : 'Ruiny zdobyte'}! Znaleziono: ${parts.join(', ')}.`, -1, 'story', [site.x, site.y]);
    g.deed(team, 'wojna', 3);
  }

  /**
   * Miejsce mocy (co pół sekundy): zajmowanie jak złoże (jedna strona bez wrogów w pobliżu, kapłan, mnich i woj liczą się
   * potrójnie), leczenie właściciela (a przy niczyim gaju wyznawców Dawnych, jak dawniej) i czyny Wiary.
   */
  private updateShrine(g: Game, site: Site) {
    site.owner ??= -1; site.capTeam ??= -1; site.cap ??= 0;
    if (site.owner >= 0 && g.defeated[site.owner]) site.owner = -1;
    const cx = site.x + 0.5, cy = site.y + 0.5;
    // (bestie też blokują; okręty się nie liczą)
    const near = g.unitsNear(cx, cy, 7).filter(u => u.hp > 0 && !u.air && !UNITS[u.type].ship && (canCapture(u.type) || u.type === 'kaplan' || u.type === 'mnich' || !!UNITS[u.type].beast));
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
          if (site.owner >= 0) g.msg(site.owner, `Wróg zajmuje twoje miejsce mocy: ${SITE_NAMES[site.kind]}!`, 'alert', [site.x, site.y]);
        }
        site.cap += 0.5 / (site.owner < 0 ? SHRINE_CLAIM : SHRINE_TAKE);  // (przegląd co pół sekundy)
        if (site.cap >= 1) {
          const old = site.owner;
          site.owner = one; site.cap = 0; site.capTeam = -1;
          const own = SHRINE_FAITH[site.kind] === g.players[one]?.faith;
          g.story(one, `${SITE_NAMES[site.kind]} jest twój: ${own ? 'miejsce twojej wiary' : 'miejsce obcej wiary (połowa łaski)'}. Moc patrona odnawia się szybciej, a wojsko leczy się tu.`, -1, 'story', [site.x, site.y]);
          if (old >= 0) g.msg(old, `Utracono miejsce mocy: ${SITE_NAMES[site.kind]}`, 'alert', [site.x, site.y]);
          g.deed(one, 'wiara', 4);
        }
      }
    } else if (!sides.length) {
      site.cap = Math.max(0, site.cap - 0.5 / SHRINE_CLAIM);
      // odstąpili całkiem: następne podejście znowu alarmuje właściciela
      if (site.cap === 0) site.capTeam = -1;
    }
    // (czyny Wiary z miejsc liczy cdMul-podobny przegląd w update: najwyżej trzy miejsca, co 2 minuty)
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
      const gold = Math.round([250, 450, 800][e.dest] * (0.8 + luck * 0.5));
      P.res.gold += gold; parts.push(`${gold} złota`);
      if (e.dest === 0) { P.res.food += 300; parts.push('300 żywności'); }
      if (e.dest >= 1 && hero.items.length < 4) { hero.items.push(this.item()); parts.push('przedmiot dla bohatera'); }
      if (e.dest === 2 && this.rng.next() < 0.45) {
        const free = ARTIFACT_LIST.filter(a => !P.relics.includes(a));
        if (free.length) { const a = free[Math.floor(this.rng.next() * free.length) % free.length]; P.relics.push(a); parts.push(`artefakt: ${ARTIFACTS[a].name}`); }
      }
      const kb = [0, 2, 5][e.dest];
      if (kb) { P.rare.ksiegi += kb; parts.push(booksText(kb)); }
      hero.xp += [3, 6, 10][e.dest];
      g.deed(e.team, 'wojna', [2, 4, 8][e.dest]);
    } else {
      const gold = Math.round([60, 120, 200][e.dest] * luck);
      P.res.gold += gold; parts.push(`tylko ${gold} złota`);
    }
    g.welcomeBack(e.team, back);
    g.applyMods(e.team);
    g.story(e.team, `Powrót z wyprawy (${D.name}): ${success ? 'udana!' : 'nieudana.'} Łup: ${parts.join(', ')}.${lost.length ? ` Polegli w drodze: ${lost.length}.` : ' Wszyscy wrócili.'}`, -1);
  }

  awayOf(team: number): Expedition | undefined { return this.s.away.find(e => e.team === team); }
  /** Łaska miejsc mocy: mnożnik odnowienia mocy patrona (−10% za miejsce swojej wiary, −5% obcej, najwyżej trzy). */
  cdMul(g: Game, team: number): number {
    const P = g.players[team];
    const v = this.s.sites.filter(s => isShrine(s.kind) && s.owner === team).map(s => SHRINE_FAITH[s.kind] === P?.faith ? 1 : 0.5).sort((a, b) => b - a).slice(0, SHRINE_MAX).reduce((a, b) => a + b, 0);
    return 1 - 0.1 * v;
  }
}

/** Widok miejsc i wydarzeń dla klienta. */
export interface PlacesView {
  sites: { id: number; kind: SiteKind; x: number; y: number; looted: boolean; owner?: number; capTeam?: number; cap?: number }[];
  /** Mnożnik odnowienia mocy patrona z miejsc mocy (1: brak łaski). */
  cd?: number;
  treasure: { x: number; y: number; dig: number } | null;
  tourney: number;
  nextTourney: number;
  away: { dest: number; left: number; n: number } | null;
  /** Turnieje widoczne dla tej drużyny (scenka na mapie). */
  scenes?: { x: number; y: number; team: number; t0: number; until: number }[];
}
export function placesView(g: Game, team: number): PlacesView | null {
  const P = g.places;
  if (!P) return null;
  const vis = g.fog ? g.visionFor(team) : null;
  const tr = P.s.treasures.find(t => t.team === team);
  const tn = P.s.tourneys.find(t => t.team === team);
  const aw = P.awayOf(team);
  return {
    // postęp zajmowania tylko, gdy miejsce jest teraz widoczne (albo nasze): mgła nie zdradza, kto je zajmuje
    sites: P.s.sites.filter(s => !vis || vis.isExplored(s.x, s.y)).map(s => {
      const seen = !vis || vis.visible(s.x, s.y) || s.owner === team;
      return { id: s.id, kind: s.kind, x: s.x, y: s.y, looted: s.looted >= 0, ...(isShrine(s.kind) ? { owner: s.owner ?? -1, capTeam: seen ? s.capTeam ?? -1 : -1, cap: seen ? Math.round((s.cap ?? 0) * 100) / 100 : 0 } : {}) };
    }),
    cd: Math.round(P.cdMul(g, team) * 100) / 100,
    treasure: tr ? { x: tr.x, y: tr.y, dig: tr.dig } : null,
    tourney: tn ? Math.max(0, Math.ceil(tn.until - g.time)) : 0,
    nextTourney: Math.max(0, Math.ceil((P.s.nextTourney[team] ?? 0) - g.time)),
    away: aw ? { dest: aw.dest, left: Math.max(0, Math.ceil(aw.until - g.time)), n: aw.units.length } : null,
    scenes: P.s.tourneys.filter(t => t.x !== undefined && (!vis || t.team === team || vis.isExplored(t.x, t.y!)))
      .map(t => ({ x: t.x!, y: t.y!, team: t.team, t0: Math.round(t.t0! * 10) / 10, until: t.until })),
  };
}
