// Pogłoski, pielgrzymki i krucjaty: wieści krążące po krainie (prawdziwe i fałszywe), pielgrzymi wędrujący do świątyń
// graczy i święte wyprawy ogłaszane w świątyni (przeciw rywalowi, potworom albo Hordzie).
import type { Building, Game, Unit } from './game';
import { ARTIFACTS, ARTIFACT_LIST, BUILDINGS, UNITS, UnitType } from './rules';
import { Rng } from './rng';
import { O } from './terrain';
import { NEST_NAMES } from './wilds';
import { epochOf } from './dev';

// ---------- pogłoski ----------

export interface Rumour { team: number; text: string; x: number; y: number; t: number; }
/** Źródło pogłoski i szansa, że mówi prawdę. */
const SOURCES: [string, number][] = [
  ['Zwiadowcy donoszą', 1], ['Kupcy na targu mówią', 0.8], ['W karczmie gadają', 0.6], ['Pijany wędrowiec przysięga', 0.3],
];
/** Pogłoska kupiona na targu (s ceny w złocie). */
export const RUMOUR_COST = 40;
const RUMOUR_FIRST = 240, RUMOUR_EVERY: [number, number] = [270, 420];

// ---------- pielgrzymki ----------

export interface Pilgrimage { ids: number[]; owner: number; bld: number; t0: number; ambush: boolean; from: string; }
const PILG_FIRST = 720, PILG_EVERY: [number, number] = [900, 1300], PILG_TIME = 720;

// ---------- krucjaty ----------

/** Cel krucjaty: drużyna rywala, −2 bestie i potwory, −3 Horda. */
export interface Crusade { team: number; target: number; since: number; until: number; score: number; need: number; }
export const CRUSADE_COST = { gold: 300, food: 200 };
export const CRUSADE_TIME = 300, CRUSADE_COOLDOWN = 1200, CRUSADE_EPOCH = 2;
/** Premia do ataku w czasie krucjaty. */
export const CRUSADE_ATK = 1.2;
/** Rozejm uczestników wyprawy na Nawię zaczyna się po tylu sekundach od ogłoszenia. */
export const NAWIA_TRUCE_DELAY = 45;

export interface LegendsState {
  rng: number;
  rumours: Rumour[]; nextRumour: number[];
  pilgrims: Pilgrimage[]; nextPilg: number;
  crusades: Crusade[]; nextCrusade: number[];
}

const DIRS = ['na wschodzie', 'na południowym wschodzie', 'na południu', 'na południowym zachodzie', 'na zachodzie', 'na północnym zachodzie', 'na północy', 'na północnym wschodzie'];
/** Kierunek na ekranie (północ: góra mapy) od punktu a do b, słowami. */
function dirWord(a: [number, number], b: [number, number]): string {
  const sx = (b[0] - b[1]) - (a[0] - a[1]), sy = (b[0] + b[1]) - (a[0] + a[1]);
  const ang = Math.atan2(sy, sx);
  return DIRS[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8];
}

export class Legends {
  s: LegendsState;
  private rng: Rng;
  constructor(seed: number, players: number) {
    this.rng = new Rng((seed ^ 0x6c3f1a77) >>> 0);
    this.s = { rng: 0, rumours: [], nextRumour: Array(players).fill(RUMOUR_FIRST), pilgrims: [], nextPilg: PILG_FIRST, crusades: [], nextCrusade: Array(players).fill(0) };
  }
  save(): LegendsState { this.s.rng = this.rng.state; return JSON.parse(JSON.stringify(this.s)); }
  load(st: LegendsState) { this.s = st; this.rng.state = st.rng >>> 0; }
  private r() { return this.rng.next(); }
  private pick<T>(a: T[]): T { return a[Math.floor(this.r() * a.length)]; }

  update(g: Game) {
    if (g.steps % 30 !== 13) return;
    const t = g.time;
    for (const team of g.contenders()) {
      if (g.players[team].ai || g.defeated[team]) continue;
      const hasMarket = g.buildings.some(b => b.team === team && b.done && b.kind === 'market');
      if (t >= (this.s.nextRumour[team] ?? RUMOUR_FIRST)) {
        this.s.nextRumour[team] = t + (RUMOUR_EVERY[0] + this.r() * (RUMOUR_EVERY[1] - RUMOUR_EVERY[0])) * (hasMarket ? 0.7 : 1);
        this.rumour(g, team, null);
      }
    }
    this.s.rumours = this.s.rumours.filter(r => t - r.t < 300);
    this.updatePilgrims(g);
    this.updateCrusades(g);
  }

  // ---------- pogłoski ----------

  /** Nowa pogłoska dla gracza; source: wymuszone źródło (kupiona na targu: kupcy). */
  rumour(g: Game, team: number, source: number | null) {
    const home = g.homeOf(team) ?? g.spawns[team] ?? [g.world.size / 2, g.world.size / 2];
    const si = source ?? (this.r() < 0.25 ? 0 : this.r() < 0.45 ? 1 : this.r() < 0.75 ? 2 : 3);
    const [who, trust] = SOURCES[si];
    const vis = g.visionFor(team);
    const unseen = (x: number, y: number) => !vis || !vis.isExplored(Math.floor(x), Math.floor(y));
    const far = (x: number, y: number, d = 18) => Math.hypot(x - home[0], y - home[1]) > d;
    // prawdziwe wieści ze stanu świata
    const truths: (() => Rumour | null)[] = [
      () => {
        // złoto albo żelazo w nieodkrytej okolicy
        const S = g.world.size;
        for (let i = 0; i < 60; i++) {
          const x = 10 + Math.floor(this.r() * (S - 20)), y = 10 + Math.floor(this.r() * (S - 20));
          const o = g.world.obj(x, y);
          if ((o === O.GOLD || o === O.IRON) && unseen(x, y) && far(x, y, 22)) return { team, x, y, t: g.time, text: `${o === O.GOLD ? 'pasterze widzieli żyłę złota' : 'węglarze znaleźli bogatą rudę żelaza'} ${dirWord(home, [x, y])} od twojej osady` };
        }
        return null;
      },
      () => {
        const n = (g.wilds?.s.nests ?? []).filter(n => n.members.length && far(n.x, n.y)).sort(() => this.r() - 0.5)[0];
        return n ? { team, x: n.x, y: n.y, t: g.time, text: `${dirWord(home, [n.x, n.y])} leży ${NEST_NAMES[n.kind].toLowerCase()}; drwale omijają tamte strony` } : null;
      },
      () => {
        const s = (g.places?.s.sites ?? []).filter(s => s.kind !== 'gaj' && s.looted < 0 && unseen(s.x, s.y)).sort(() => this.r() - 0.5)[0];
        return s ? { team, x: s.x, y: s.y, t: g.time, text: `${s.kind === 'ruiny' ? 'w starych ruinach' : 'w jaskini'} ${dirWord(home, [s.x, s.y])} czeka skarb, ale strzegą go potwory` } : null;
      },
      () => {
        const boss = g.units.find(u => (u.type === 'grambuar' || u.type === 'eenhedver') && u.hp > 0);
        return boss ? { team, x: Math.floor(boss.x), y: Math.floor(boss.y), t: g.time, text: `${UNITS[boss.type].name} ${boss.type === 'eenhedver' ? 'krąży nad krainą' : 'włóczy się'} ${dirWord(home, [boss.x, boss.y])}; lepiej trzymać wojsko w gotowości` } : null;
      },
      () => {
        const h = g.missions?.s.hunts.find(h => h.stage === 'clue');
        return h ? { team, x: h.cx, y: h.cy, t: g.time, text: `kamień wróżebny ${dirWord(home, [h.cx, h.cy])} zna drogę do zaginionego artefaktu` } : null;
      },
      () => {
        // wojsko rywala: liczba żołnierzy i zamiar ataku
        const rivals = g.contenders().filter(o => o !== team && !g.defeated[o] && !g.friends(o, team));
        if (!rivals.length) return null;
        const o = this.pick(rivals);
        const n = g.units.filter(u => u.team === o && u.hp > 0 && !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].civil).length;
        const oh = g.homeOf(o);
        if (!oh) return null;
        const bot = g.botOf(o);
        const soon = bot && bot.target === team ? ' i szykuje wyprawę na twoje ziemie' : bot && bot.attackAt - g.time < 150 && bot.attackAt > g.time ? '; jego wojsko lada chwila ruszy na wyprawę' : '';
        return { team, x: Math.floor(oh[0]), y: Math.floor(oh[1]), t: g.time, text: `${g.names[o]} ma pod bronią około ${Math.max(5, Math.round(n / 5) * 5)} żołnierzy${soon}` };
      },
    ];
    let rm: Rumour | null = null;
    const lie = this.r() >= trust;
    if (!lie) for (const f of truths.slice().sort(() => this.r() - 0.5)) { rm = f(); if (rm) break; }
    if (!rm) {
      // plotka: miejsce prawdziwe, treść zmyślona
      const S = g.world.size;
      let x = 0, y = 0;
      for (let i = 0; i < 30; i++) { x = 10 + Math.floor(this.r() * (S - 20)); y = 10 + Math.floor(this.r() * (S - 20)); if (far(x, y, 20)) break; }
      const rivals = g.contenders().filter(o => o !== team && !g.defeated[o]);
      const fakes = [
        `${dirWord(home, [x, y])} zakopano skrzynię złota z czasów dawnych wojen`,
        `smok widziany ${dirWord(home, [x, y])}, nad samym lasem`,
        `${dirWord(home, [x, y])} bije cudowne źródło, które leczy wszystkie rany`,
        ...(rivals.length ? [`${g.names[this.pick(rivals)]} stracił połowę wojska i błaga o pokój`] : []),
      ];
      rm = { team, x, y, t: g.time, text: this.pick(fakes) };
    }
    rm.text = `Pogłoska. ${who}: ${rm.text}.`;
    this.s.rumours.push(rm);
    g.story(team, rm.text, -1, 'story', [rm.x, rm.y]);
  }

  /** Pogłoska kupiona na targu (kupcy: 80% prawdy). */
  buy(g: Game, team: number) {
    const P = g.players[team];
    if (!g.buildings.some(b => b.team === team && b.done && b.kind === 'market')) { g.msg(team, 'Pogłoski kupisz na targu: zbuduj targ', 'warn'); return; }
    if (P.res.gold < RUMOUR_COST) { g.msg(team, `Pogłoska kosztuje ${RUMOUR_COST} złota`, 'warn'); return; }
    P.res.gold -= RUMOUR_COST;
    this.rumour(g, team, 1);
  }

  // ---------- pielgrzymki ----------

  private updatePilgrims(g: Game) {
    const t = g.time;
    const N = g.nations?.list.find(n => n.kind === 'klasztor' && !n.gone);
    if (N && t >= this.s.nextPilg && !this.s.pilgrims.length) {
      this.s.nextPilg = t + PILG_EVERY[0] + this.r() * (PILG_EVERY[1] - PILG_EVERY[0]);
      const temples = g.buildings.filter(b => b.kind === 'swiatynia' && b.done && g.contender(b.team) && !g.defeated[b.team]);
      if (temples.length) this.startPilgrimage(g, N.team, this.pick(temples));
    }
    for (const p of this.s.pilgrims.slice()) {
      const alive = p.ids.map(id => g.unit(id)).filter((u): u is Unit => !!u && u.hp > 0);
      const dest = g.building(p.bld);
      if (!alive.length || !dest || t - p.t0 > PILG_TIME) {
        if (alive.length) for (const u of alive) g.vanish(u);
        if (!dest && alive.length) g.msg(p.owner, 'Pielgrzymi zawrócili: świątynia, do której szli, już nie stoi', 'warn');
        this.s.pilgrims.splice(this.s.pilgrims.indexOf(p), 1);
        continue;
      }
      const cx = dest.x + dest.size / 2, cy = dest.y + dest.size / 2;
      const arrived = alive.filter(u => Math.hypot(u.x - cx, u.y - cy) < dest.size / 2 + 2.5);
      if (arrived.length) {
        const n = alive.length, P = g.players[p.owner];
        P.res.gold += 60 * n; P.res.food += 30 * n;
        g.deed(p.owner, 'wiara', 3);
        const Nn = g.nations?.list.find(x => x.kind === 'klasztor' && !x.gone);
        if (Nn) g.nations!.change(g, Nn, p.owner, 8, 'pielgrzymi bezpiecznie dotarli do twojej świątyni');
        g.story(p.owner, `Pielgrzymi (${n}) dotarli do twojej świątyni: modlą się i składają dary (+${60 * n} złota, +${30 * n} żywności, czyny Wiary).`, -1, 'story', [dest.x, dest.y]);
        for (const o of g.contenders()) if (o !== p.owner && !g.players[o].ai) g.msg(o, `Pielgrzymka dotarła do świątyni: ${g.names[p.owner]}`, 'info');
        for (const u of alive) g.vanish(u);
        this.s.pilgrims.splice(this.s.pilgrims.indexOf(p), 1);
        continue;
      }
      // marsz do świątyni (bezczynni i zawróceni ruszają dalej)
      const idle = alive.filter(u => u.order.k === 'idle' || (u.order.k === 'move' && Math.hypot(u.order.x - dest.x, u.order.y - dest.y) > 3));
      if (idle.length) g.command(alive[0].team, { t: 'move', ids: idle.map(u => u.id), x: dest.x + dest.size, y: dest.y + dest.size });
    }
  }

  private startPilgrimage(g: Game, team: number, dest: Building) {
    // start na skraju mapy, daleko od świątyni
    let at: [number, number] | null = null;
    for (let i = 0; i < 8 && !at; i++) {
      const p = g.edgeSpot(this.r());
      if (p && Math.hypot(p[0] - dest.x, p[1] - dest.y) > g.world.size * 0.3) at = p;
    }
    if (!at) return;
    const us = g.spawnUnits(team, at[0], at[1], [['pielgrzym', 4], ['mnich', 1]] as [UnitType, number][]);
    if (!us.length) return;
    const from = this.pick(['z Rzymu', 'z Santiago', 'z Jerozolimy', 'z dalekiego Wschodu', 'znad morza', 'z gór']);
    const ambush = this.r() < 0.4;
    this.s.pilgrims.push({ ids: us.map(u => u.id), owner: dest.team, bld: dest.id, t0: g.time, ambush, from });
    g.command(team, { t: 'move', ids: us.map(u => u.id), x: dest.x + dest.size, y: dest.y + dest.size });
    g.story(dest.team, `Pielgrzymka ${from} zmierza do twojej świątyni ${dirWord([dest.x, dest.y], at)}. Na szlaku czyhają bestie i zbójcy: wyślij eskortę, a dotrą z darami.`, -1, 'story', at);
    for (const o of g.contenders()) if (o !== dest.team && !g.players[o].ai) g.msg(o, `Pielgrzymka ${from} wędruje do świątyni: ${g.names[dest.team]}`, 'info', at);
    // zbójcy na szlaku: w połowie drogi czeka zasadzka
    if (ambush && g.rebel >= 0) {
      const mx = Math.round((at[0] + dest.x) / 2), my = Math.round((at[1] + dest.y) / 2);
      const spot = g.spotNear(mx, my, 0, 8);
      if (spot) {
        const band = g.spawnUnits(g.rebel, spot[0], spot[1], [['swordsman', 2], ['archer', 1]] as [UnitType, number][]);
        for (const u of band) { u.hx = spot[0]; u.hy = spot[1]; u.stance = 1; }
      }
    }
  }

  /** Pielgrzym zabity przez gracza: łup, ale cała kraina się oburza. */
  unitDied(g: Game, u: Unit) {
    if (u.type === 'pielgrzym' && u.by !== undefined && g.contender(u.by)) {
      g.players[u.by].res.gold += 30;
      for (const N of g.nations?.list ?? []) if (!N.gone) g.nations!.change(g, N, u.by, N.kind === 'klasztor' ? -25 : -10, 'napadłeś na bezbronnych pielgrzymów');
      if (!g.players[u.by].ai) g.msg(u.by, 'Zabity pielgrzym: 30 złota łupu i hańba w całej krainie', 'warn');
    }
    // krucjata: zabici wrogowie liczą się do celu
    for (const c of this.s.crusades) {
      if (u.by !== c.team || g.time > c.until) continue;
      if (c.target >= 0 && u.team === c.target && !UNITS[u.type].animal) c.score += u.type === 'king' ? 3 : 0.25;
      else if (c.target === -2 && UNITS[u.type].beast) c.score += UNITS[u.type].boss ? c.need : 1;
      else if (c.target === -3 && UNITS[u.type].horde) c.score += 1;
      else if (c.target === -4 && u.team === g.deadTeam) c.score += UNITS[u.type].boss ? c.need : 1;
    }
  }
  /** Budynek rywala zburzony w czasie krucjaty przeciw niemu. */
  buildingDestroyed(g: Game, b: Building) {
    for (const c of this.s.crusades) if (c.target === b.team && g.time <= c.until && !BUILDINGS[b.kind].wall) c.score += b.kind === 'townhall' ? 3 : 1;
  }

  // ---------- krucjaty ----------

  /** Ogłoszenie krucjaty w świątyni (sprawdzenie warunków, ochotnicy, premia). */
  proclaim(g: Game, team: number, target: number) {
    const P = g.players[team], ai = P.ai;
    const say = (t: string) => { if (!ai) g.msg(team, t, 'warn'); };
    const temple = g.buildings.find(b => b.team === team && b.done && b.kind === 'swiatynia');
    if (!temple) return say('Krucjatę ogłasza się w świątyni: zbuduj ją najpierw');
    if (epochOf(P) < CRUSADE_EPOCH) return say('Krucjata: potrzebna epoka Księstwo');
    if (this.active(team)) return say('Trwa już twoja krucjata');
    if (g.time < (this.s.nextCrusade[team] ?? 0)) return say(`Kolejna krucjata za ${Math.ceil((this.s.nextCrusade[team] - g.time) / 60)} min`);
    if (target >= 0 && (!g.contender(target) || g.defeated[target] || target === team || g.friends(target, team))) return say('Krucjata tylko przeciw wrogowi');
    if (target === -3 && g.mode !== 'najazd') return;
    if (target === -4 && !g.nawia?.alive) return say('Nawia jest już oczyszczona');
    // rozejm wyprawy nie jest wyjściem awaryjnym z wojny: nie w trakcie walki między rodami
    // (liczy się prawdziwy nacisk na ogłaszającego, nie pojedyncza rana; wcześniej jedna rana blokowała wszystkich)
    if (target === -4 && g.underAttack(team)) return say('Wyprawa na Nawię: nie w trakcie walki z innym rodem (odczekaj chwilę spokoju)');
    if (P.res.gold < CRUSADE_COST.gold || P.res.food < CRUSADE_COST.food) return say(`Krucjata kosztuje ${CRUSADE_COST.gold} złota i ${CRUSADE_COST.food} żywności`);
    P.res.gold -= CRUSADE_COST.gold; P.res.food -= CRUSADE_COST.food;
    const need = target >= 0 ? 6 : target === -2 ? 8 : target === -4 ? 15 : 40;
    this.s.crusades.push({ team, target, since: g.time, until: g.time + CRUSADE_TIME, score: 0, need });
    this.s.nextCrusade[team] = g.time + CRUSADE_COOLDOWN;
    // ochotnicy z całej krainy zbierają się pod świątynią
    const vol: [UnitType, number][] = [['swordsman', 3], ['spearman', 2], ...(epochOf(P) >= 1 ? [['horseman', 1] as [UnitType, number]] : [])];
    g.spawnUnits(team, temple.x + temple.size, temple.y + temple.size, vol);
    const what = target >= 0 ? `przeciw: ${g.names[target]}` : target === -2 ? 'przeciw potworom i bestiom' : target === -4 ? 'na Nawię (po 45 s uczestnicy wyprawy mają rozejm między sobą)' : 'przeciw Hordzie';
    for (const o of g.players.map((_, i) => i)) {
      if (g.players[o].ai || !g.contender(o)) continue;
      if (o === team) g.story(o, `Ogłosiłeś krucjatę ${what}. Pod świątynię ciągną ochotnicy, a wojsko walczy z zapałem (+20% ataku przez 5 minut${target === -4 ? ', tylko przeciw umarłym' : target >= 0 ? `, tylko przeciw: ${g.names[target]}` : ''}). Cel: ${target >= 0 ? 'burz budowle i rozbijaj wojsko wroga' : target === -2 ? 'ubij potwora albo osiem bestii' : target === -4 ? 'rozbij piętnaście upiorów Nawii albo zburz nekropolię; za zwycięstwo także artefakt (gdy nekropolię zburzy ktoś inny, wygrywasz tylko z co najmniej ośmioma upiorami)' : 'rozbij czterdziestu wrogów z Hordy'}.`, -1, 'story', [temple.x, temple.y]);
      else if (o === target) g.story(o, `${g.names[team]} ogłasza krucjatę przeciw tobie! Jego wojsko, wzmocnione ochotnikami, wkrótce ruszy na twoje ziemie.`, -1, 'alert', [temple.x, temple.y]);
      else g.msg(o, `${g.names[team]} ogłasza krucjatę ${what}`, 'info', [temple.x, temple.y]);
    }
  }

  active(team: number): Crusade | undefined { return this.s.crusades.find(c => c.team === team && this.fresh(c)); }
  private fresh(c: Crusade) { return c.until > 0; }
  /** Mnożnik ataku drużyny (krucjata). */
  /** Wyprawa na Nawię: obie drużyny prowadzą ją teraz (rozejm między uczestnikami). */
  nawiaAllies(a: number, b: number, now = Infinity): boolean {
    // rozejm zaczyna się dopiero po 45 s wyprawy: ogłoszenie tuż przed ciosem nie zatrzymuje nadchodzącego ataku
    const on = (t: number) => this.s.crusades.some(c => c.team === t && c.target === -4 && c.until > 0 && now - c.since >= NAWIA_TRUCE_DELAY);
    return on(a) && on(b);
  }
  /** Zapał krucjaty działa tylko przeciw jej celowi (wyprawa na Nawię: tylko na umarłych). foe −1: cel nieznany. */
  atkMul(team: number, foe = -1, dead = -1): number {
    const c = this.s.crusades.find(x => x.team === team && x.until > 0);
    if (!c) return 1;
    const ok = c.target >= 0 ? foe === c.target : c.target === -4 ? foe === dead && dead >= 0 : true;
    return ok ? CRUSADE_ATK : 1;
  }

  private updateCrusades(g: Game) {
    for (const c of this.s.crusades.slice()) {
      // wyprawa na Nawię wygrana tylko z wkładem: nekropolię zburzył ten ród albo rozbił co najmniej połowę upiorów
      // (wcześniej nagrodę dostawał każdy uczestnik, gdy Nawię oczyścił kto inny)
      const nawiaGone = c.target === -4 && !g.nawia?.alive;
      const done = c.score >= c.need || (c.target >= 0 && g.defeated[c.target]) || (nawiaGone && (g.nawia?.cleansedBy === c.team || c.score >= c.need / 2));
      if (!done && g.time < c.until) continue;
      this.s.crusades.splice(this.s.crusades.indexOf(c), 1);
      const P = g.players[c.team];
      if (done) {
        P.res.gold += 500; g.deed(c.team, 'wiara', 10); g.deed(c.team, 'wojna', 5);
        // wyprawa na Nawię: do tego artefakt, którego ród jeszcze nie ma
        let relic = '';
        if (c.target === -4) {
          const free = ARTIFACT_LIST.filter(k => !P.relics.includes(k));
          if (free.length) { const k = free[Math.floor(this.r() * free.length)]; P.relics.push(k); g.applyMods(c.team); relic = ` i artefakt: ${ARTIFACTS[k].name}`; }
        }
        g.story(c.team, `Krucjata zwycięska! Pieśni o twoim wojsku niosą się po krainie (+500 złota${relic}, czyny Wiary i Wojny).`, -1, 'story');
        for (const o of g.contenders()) if (o !== c.team && !g.players[o].ai) g.msg(o, `${g.names[c.team]}: krucjata zakończona zwycięstwem`, 'info');
      } else {
        g.msg(c.team, nawiaGone ? 'Nawię oczyścił kto inny: wyprawa kończy się bez zwycięstwa, ochotnicy zostają' : 'Krucjata dobiegła końca bez zwycięstwa: ochotnicy zostają, ale zapał wygasł', 'warn');
      }
    }
  }
}

// ---------- widok dla interfejsu ----------

export interface LegendsView {
  rumours: { text: string; x: number; y: number; age: number }[];
  pilgrims: { x: number; y: number; n: number; mine: boolean }[];
  crusade: { what: string; left: number; score: number; need: number } | null;
  /** Krucjata: czy można ją ogłosić teraz (albo dlaczego nie) i przeciw komu. */
  canCrusade: string | null; targets: { team: number; name: string }[]; najazd: boolean;
  /** Nawia żyje: można na nią wyruszyć; ilu innych właśnie wyrusza. */
  nawia: boolean; nawiaWith: string[];
}
export function legendsView(g: Game, team: number): LegendsView | null {
  const L = g.legends;
  if (!L) return null;
  const c = L.active(team), P = g.players[team];
  const temple = g.buildings.some(b => b.team === team && b.done && b.kind === 'swiatynia');
  const why = !temple ? 'Potrzebna świątynia' : epochOf(P) < CRUSADE_EPOCH ? 'Potrzebna epoka Księstwo' : c ? 'Trwa krucjata'
    : g.time < (L.s.nextCrusade[team] ?? 0) ? `Kolejna za ${Math.ceil((L.s.nextCrusade[team] - g.time) / 60)} min` : null;
  return {
    rumours: L.s.rumours.filter(r => r.team === team).slice(-3).map(r => ({ text: r.text, x: r.x, y: r.y, age: Math.round(g.time - r.t) })),
    pilgrims: L.s.pilgrims.map(p => {
      const us = p.ids.map(id => g.unit(id)).filter((u): u is Unit => !!u && u.hp > 0);
      if (!us.length) return null;
      return { x: Math.floor(us.reduce((s, u) => s + u.x, 0) / us.length), y: Math.floor(us.reduce((s, u) => s + u.y, 0) / us.length), n: us.length, mine: p.owner === team };
    }).filter((p): p is { x: number; y: number; n: number; mine: boolean } => !!p && (p.mine || !g.visionFor(team) || g.visionFor(team)!.isExplored(p.x, p.y))),
    crusade: c ? { what: c.target >= 0 ? g.names[c.target] : c.target === -2 ? 'potwory' : c.target === -4 ? 'Nawia' : 'Horda', left: Math.max(0, Math.ceil(c.until - g.time)), score: Math.min(c.need, Math.floor(c.score)), need: c.need } : null,
    canCrusade: why, najazd: g.mode === 'najazd',
    nawia: !!g.nawia?.alive, nawiaWith: L.s.crusades.filter(x => x.target === -4 && x.until > 0 && x.team !== team).map(x => g.names[x.team]),
    targets: g.contenders().filter(o => o !== team && !g.defeated[o] && !g.friends(o, team)).map(o => ({ team: o, name: g.names[o] })),
  };
}
