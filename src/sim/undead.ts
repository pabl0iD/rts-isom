// Nawia: kraina nieumarłych w środku mapy (Podbój). Martwa ziemia, nekropolia z liczem, krypty, z których
// wychodzą szkielety, klątwa na żywych, polegli wstają jako szkielety, a co kilka minut pochód umarłych rusza
// na najbliższą osadę. Zburzenie nekropolii oczyszcza krainę i daje skarb.
import type { Building, Game, Unit } from './game';
import { ARTIFACT_LIST, ITEM_LIST, UNITS, UnitType, daylight } from './rules';
import { Rng } from './rng';
import { T as TER } from './terrain';

export interface Crypt { id: number; x: number; y: number; members: number[]; next: number; }
export interface NawiaState {
  rng: number;
  team: number;
  /** Nekropolia i licz (−1: zburzona / pokonany). */
  necro: number;
  lich: number;
  crypts: Crypt[];
  /** Gniazda węży błotnych w polach zgnilizny. */
  pools?: Crypt[];
  /** Pochody: kiedy następny i ile już było. */
  raidNext: number;
  raids: number;
  /** 0.68: ile pochodów poszło na każdy ród (pochody krążą między bliskimi rodami, a nie zawsze na najbliższy). */
  raidOn?: Record<number, number>;
  /** Polegli, którzy wstaną (czas). */
  rising: { x: number; y: number; t: number; big: boolean }[];
  /** Kto oczyścił Nawię (−1: jeszcze nie). */
  cleansed: number;
  /** Ostatni, kto uderzył w budowlę Nawii (nagroda za zburzenie). */
  hitBy: Record<string, number>;
  /** Drużyny ostrzeżone o klątwie. */
  warned: number[];
}

/** Pierwszy pochód umarłych najwcześniej po tylu sekundach (i po czasie pokoju). */
export const RAID_FROM = 900;
/** Najwięcej nieumarłych naraz (żeby Nawia nie zalała mapy). */
const CAP = 110;
/** Klątwa: obrażenia na sekundę dla żywych w Nawii (kapłan w pobliżu chroni). */
const CURSE = 1;

export interface NawiaView { x: number; y: number; necro: boolean; crypts: number; cleansed: string | null; raidIn: number | null; }

export class Nawia {
  s: NawiaState;
  private rng: Rng;
  constructor(seed: number, team: number) {
    this.rng = new Rng((seed ^ 0x6e617769) >>> 0);
    this.s = { rng: 0, team, necro: -1, lich: -1, crypts: [], raidNext: RAID_FROM, raids: 0, rising: [], cleansed: -1, hitBy: {}, warned: [] };
  }
  save(): NawiaState { return JSON.parse(JSON.stringify({ ...this.s, rng: this.rng.state })); }
  load(st: NawiaState) { this.s = st; this.rng.state = st.rng >>> 0; }
  private r() { return this.rng.next(); }
  get team() { return this.s.team; }
  /** Póki stoi nekropolia, Nawia żyje. */
  get alive() { return this.s.necro >= 0; }
  /** Kto zburzył nekropolię (−1: nikt jeszcze). */
  get cleansedBy() { return this.s.cleansed; }

  // ---------- rozmieszczenie ----------

  setup(g: Game) {
    const A = g.world.gen.nawia, T = this.s.team;
    if (!A) return;
    const c = g.nawiaSpot(A.x, A.y, Math.round(A.r * 0.6), 3) ?? g.nawiaSpot(A.x, A.y, A.r, 2);
    if (!c) return;
    g.clearAround(c[0], c[1], 4);
    const necro = g.addBuilding('nekropolia', T, c[0] - 2, c[1] - 2, true);
    this.s.necro = necro.id;
    const lich = g.spawnUnits(T, c[0] + 2, c[1] + 3, [['licz', 1]])[0];
    this.s.lich = lich.id;
    for (const u of [lich, ...g.spawnUnits(T, c[0] - 1, c[1] + 3, [['skwarrior', 2], ['skmage', 1]])]) { u.hx = c[0]; u.hy = c[1] + 3; }
    // krypty dookoła nekropolii (mała mapa: dwie)
    const n = g.world.size <= 128 ? 2 : g.world.size <= 256 ? 3 : 4, a0 = this.r() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2, d = Math.max(7, A.r * 0.55);
      const px = Math.round(c[0] + Math.cos(a) * d), py = Math.round(c[1] + Math.sin(a) * d);
      const p = g.nawiaSpot(px, py, 6, 2) ?? g.nawiaSpot(px, py, 8, 1);
      if (!p || Math.hypot(p[0] - c[0], p[1] - c[1]) < 6 || this.s.crypts.some(k => Math.hypot(k.x - p[0], k.y - p[1]) < 6)) continue;
      g.clearAround(p[0], p[1], 2);
      const b = g.addBuilding('krypta', T, p[0] - 1, p[1] - 1, true);
      const guards = g.spawnUnits(T, p[0] + 1, p[1] + 2, [['skeleton', 3], ['skrogue', 1]]);
      for (const u of guards) { u.hx = p[0]; u.hy = p[1] + 2; }
      this.s.crypts.push({ id: b.id, x: p[0], y: p[1], members: guards.map(u => u.id), next: 0 });
    }
    // węże błotne: gniazda w największych polach zgnilizny, z dala od siebie i od nekropolii
    const w = g.world, R = Math.round(A.r * 1.1), cand: [number, number, number][] = [];
    for (let y = A.y - R; y <= A.y + R; y += 2) for (let x = A.x - R; x <= A.x + R; x += 2) {
      if (!w.inBounds(x, y) || w.terrain(x, y) !== TER.ROT) continue;
      let n = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (w.inBounds(x + dx, y + dy) && w.terrain(x + dx, y + dy) === TER.ROT) n++;
      if (n >= 12) cand.push([x, y, n + this.r()]);
    }
    cand.sort((a, b) => b[2] - a[2]);
    const want = w.size <= 128 ? 2 : w.size <= 256 ? 3 : w.size <= 512 ? 5 : 8;
    this.s.pools = [];
    for (const [x, y] of cand) {
      if (this.s.pools.length >= want) break;
      if (Math.hypot(x - c[0], y - c[1]) < 8 || this.s.pools.some(p => Math.hypot(p.x - x, p.y - y) < 12)) continue;
      const snakes = g.spawnUnits(T, x, y, [['waz', 2 + (this.r() < 0.5 ? 1 : 0)]]);
      for (const u of snakes) { u.hx = x; u.hy = y; u.dir = Math.floor(this.r() * 8); }
      this.s.pools.push({ id: g.newId(), x, y, members: snakes.map(u => u.id), next: 0 });
    }
    this.s.raidNext = Math.max(RAID_FROM, g.peaceUntil + 120);
  }

  // ---------- co sekundę ----------

  update(g: Game) {
    const T = this.s.team, t = g.time;
    if (this.s.necro >= 0 && !g.building(this.s.necro)) this.cleanse(g);
    this.rot(g);
    const undead = g.units.filter(u => u.team === T);
    // polegli wstają
    if (this.s.rising.length) {
      const now = this.s.rising.filter(r => r.t <= t);
      this.s.rising = this.s.rising.filter(r => r.t > t);
      for (const r of now) {
        if (!this.alive || undead.length >= CAP) break;
        const [u] = g.spawnUnits(T, Math.floor(r.x), Math.floor(r.y), [[r.big ? 'skwarrior' : 'skeleton', 1]]);
        if (u) { u.hx = Math.floor(r.x); u.hy = Math.floor(r.y); undead.push(u); g.raise(u.x, u.y); }
      }
    }
    if (!this.alive) return;
    // licz leczy rany, gdy nikt go nie bije
    const lich = this.s.lich >= 0 ? g.unit(this.s.lich) : undefined;
    if (lich && lich.hp > 0 && lich.hp < lich.maxHp && lich.order.k === 'idle') lich.hp = Math.min(lich.maxHp, lich.hp + 6);
    // krypty: strażnicy wracają co półtorej minuty
    for (const k of this.s.crypts) {
      if (!g.building(k.id)) continue;
      k.members = k.members.filter(id => !!g.unit(id));
      const want = 3 + Math.min(3, Math.floor(this.s.raids / 2));
      if (k.members.length < want && t >= k.next && undead.length < CAP) {
        k.next = t + 90;
        const type: UnitType = this.s.raids >= 3 && this.r() < 0.35 ? 'skwarrior' : this.r() < 0.25 ? 'skrogue' : 'skeleton';
        const [u] = g.spawnUnits(T, k.x + 1, k.y + 2, [[type, 1]]);
        if (u) { u.hx = k.x; u.hy = k.y + 2; k.members.push(u.id); }
      }
    }
    // węże wracają do gniazd co dwie minuty
    for (const p of this.s.pools ?? []) {
      p.members = p.members.filter(id => !!g.unit(id));
      if (p.members.length < 3 && t >= p.next && undead.length < CAP) {
        p.next = t + 120;
        const [u] = g.spawnUnits(T, p.x, p.y, [['waz', 1]]);
        if (u) { u.hx = p.x; u.hy = p.y; p.members.push(u.id); }
      }
    }
    // straż nie odchodzi daleko od domu (pochód idzie swoją drogą)
    for (const u of undead) {
      if (u.order.k !== 'idle' || u.raid) continue;
      if (Math.hypot(u.x - u.hx - 0.5, u.y - u.hy - 0.5) > 10) g.command(T, { t: 'move', ids: [u.id], x: u.hx, y: u.hy });
    }
    this.curse(g);
    this.raid(g, undead.length);
  }

  /** Pola zgnilizny: żywych trują i spowalniają (słabiej po oczyszczeniu Nawii), nieumarłych i węże leczą. */
  private rot(g: Game) {
    const w = g.world, dmg = this.alive ? 3 : 1;
    for (const u of g.units) {
      if (u.hp <= 0) continue;
      const d = UNITS[u.type];
      if (d.flier || w.terrain(Math.floor(u.x), Math.floor(u.y)) !== TER.ROT) continue;
      if (u.team === this.s.team) { if (u.hp > 0) u.hp = Math.min(u.maxHp, u.hp + (u.type === 'waz' ? 6 : 2)); continue; }
      if (d.boss || d.siegeOnly) continue;
      u.hp -= dmg; u.bSlow = Math.max(u.bSlow, 1.2);
      if (u.hp <= 0) u.by = this.s.team;
      if (!this.s.warned.includes(-1 - u.team) && g.contender(u.team)) {
        this.s.warned.push(-1 - u.team);
        g.msg(u.team, 'Pole zgnilizny: grząska maź truje i spowalnia żywych, a umarłych i węże błotne leczy. Omijaj ją.', 'warn', [Math.floor(u.x), Math.floor(u.y)]);
      }
    }
  }

  /** Klątwa Nawii: żywi tracą zdrowie (kapłan w pobliżu chroni); nocą nieumarli mocniejsi (atkOf). */
  private curse(g: Game) {
    const gen = g.world.gen;
    for (const u of g.units) {
      if (u.team === this.s.team || u.hp <= 0) continue;
      const d = UNITS[u.type];
      if (d.animal || d.flier || d.horde || d.boss) continue;
      if (!gen.inNawia(Math.floor(u.x), Math.floor(u.y))) continue;
      if (g.unitsNear(u.x, u.y, 6).some(v => v.team === u.team && v.type === 'kaplan' && v.hp > 0)) continue;
      u.hp -= CURSE;
      if (u.hp <= 0) u.by = this.s.team;
      if (!this.s.warned.includes(u.team) && g.contender(u.team)) {
        this.s.warned.push(u.team);
        g.msg(u.team, 'Wkraczasz do Nawii, krainy nieumarłych. Klątwa wysysa życie z żywych (kapłan w pobliżu chroni), polegli wstają jako szkielety, a nocą umarli są silniejsi. Zburz nekropolię, by oczyścić krainę.', 'alert', [Math.floor(u.x), Math.floor(u.y)]);
      }
    }
  }

  /** Pochód umarłych na osadę gracza (od kwadransa gry, co 5–7 minut, coraz liczniejszy; 0.68: na zmianę między bliskimi rodami). */
  private raid(g: Game, count: number) {
    if (g.pace === 'brak' || g.time < this.s.raidNext) return;
    const nec = g.building(this.s.necro);
    if (!nec) return;
    this.s.raidNext = g.time + Math.max(300, 430 - this.s.raids * 20) * (g.pace === 'umiarkowane' ? 0.75 : 1);
    const cx = nec.x + 2, cy = nec.y + 2;
    // 0.68: wcześniej każdy pochód szedł na najbliższy ród, więc ród bliższy nekropolii o dwa kafelki dostawał wszystkie
    // (w turnieju frakcji rozstrzygało to partie). Teraz spośród rodów nie dalszych niż 1,5 × najbliższy idzie na ten,
    // który dostał najmniej pochodów (przy równej liczbie: najbliższy).
    const cand: [number, number, [number, number]][] = [];
    for (const t of g.contenders()) {
      if (g.defeated[t]) continue;
      const h = g.homeOf(t);
      if (!h || !g.reachableFrom([cx, cy + 3], h)) continue;
      cand.push([t, Math.hypot(h[0] - cx, h[1] - cy), h]);
    }
    const dmin = Math.min(...cand.map(c => c[1])), on = (this.s.raidOn ??= {});
    const pick = cand.filter(c => c[1] <= dmin * 1.5).sort((a, b) => (on[a[0]] ?? 0) - (on[b[0]] ?? 0) || a[1] - b[1])[0];
    const target = pick ? pick[0] : -1, home = pick ? pick[2] : null;
    if (target < 0 || !home || count >= CAP) return;
    // nakarmieni przodkowie (obrzęd Dziadów): pochód na ten ród zawraca, zamiast iść na sąsiada
    if (g.director?.spared(target, g.time)) {
      // pochód i tak się liczy (kolejne są silniejsze), więc ochrona nie zamraża Nawii dla całej okolicy
      this.s.raids++; on[target] = (on[target] ?? 0) + 1;
      g.msg(target, 'Pochód umarłych wyszedł z Nawii, ale nakarmieni przodkowie zawrócili go na granicy.', 'info', [cx, cy]);
      return;
    }
    this.s.raids++;
    on[target] = (on[target] ?? 0) + 1;
    const n = Math.min(16, 4 + this.s.raids * 2);
    const list: [UnitType, number][] = [['skeleton', Math.ceil(n * 0.45)], ['skwarrior', Math.floor(n * 0.3)], ['skrogue', Math.floor(n * 0.2)], ['skmage', this.s.raids >= 2 ? 1 : 0]];
    if (this.s.raids % 4 === 0) list.push(['skgiant', 1]);
    const us = g.spawnUnits(this.s.team, cx, cy + 3, list.filter(([, k]) => k > 0));
    for (const u of us) u.raid = true;
    g.command(this.s.team, { t: 'amove', ids: us.map(u => u.id), x: home[0], y: home[1], form: 'kolumna' });
    g.msg(target, `Z Nawii wyruszył pochód umarłych (${us.length}) i idzie na twoją osadę!`, 'alert', [cx, cy]);
    for (const t of g.contenders()) if (t !== target) g.msg(t, `Z Nawii wyruszył pochód umarłych: idzie na ziemie ${g.names[target]}.`, 'info', [cx, cy]);
  }

  // ---------- zdarzenia ----------

  /** Żywy poległ w Nawii: wstanie po kilku sekundach jako szkielet (dopóki stoi nekropolia). */
  unitDied(g: Game, u: Unit) {
    if (u.id === this.s.lich) {
      this.s.lich = -1;
      const by = u.by ?? -1;
      for (let i = 0; i < 2; i++) g.dropItem(ITEM_LIST[Math.floor(this.r() * ITEM_LIST.length)], Math.floor(u.x) + i, Math.floor(u.y));
      g.msg(-1, `Licz, władca Nawii, rozsypał się w proch${by >= 0 && g.names[by] ? ` (${g.names[by]})` : ''}. Zostawił przedmioty.`, 'story', [Math.floor(u.x), Math.floor(u.y)]);
      if (by >= 0 && g.contender(by)) g.deed(by, 'wojna', 3);
      return;
    }
    if (!this.alive || u.team === this.s.team || u.raid) return;
    const d = UNITS[u.type];
    if (d.animal || d.flier || d.horde || d.boss) return;
    if (!g.world.gen.inNawia(Math.floor(u.x), Math.floor(u.y))) return;
    this.s.rising.push({ x: u.x, y: u.y, t: g.time + 6, big: !!d.mounted || d.hp >= 150 });
  }

  hit(b: Building, team: number) { if (b.team === this.s.team) this.s.hitBy[b.id] = team; }

  buildingDestroyed(g: Game, b: Building) {
    if (b.team !== this.s.team) return;
    const by = this.s.hitBy[b.id] ?? -1;
    if (b.kind === 'krypta') {
      if (by >= 0 && g.contender(by)) {
        g.players[by].res.gold += 150; g.players[by].res.iron += 60; g.players[by].rare.ksiegi += 3;
        g.msg(by, 'Krypta zburzona: w grobowcu było 150 złota, 60 żelaza i 3 księgi.', 'info', [b.x, b.y]);
        g.giveTrophy(by, 'kostur', 'zburzona krypta');
      }
      this.s.crypts = this.s.crypts.filter(k => k.id !== b.id);
    } else if (b.kind === 'nekropolia') this.cleanse(g, by, b);
  }

  /** Nekropolia padła: umarli przestają wstawać, pochody ustają, kto ją zburzył, dostaje skarb. */
  private cleanse(g: Game, by = this.s.hitBy[this.s.necro] ?? -1, b?: Building) {
    if (this.s.necro < 0) return;
    this.s.necro = -1; this.s.rising = [];
    this.s.cleansed = by >= 0 ? by : g.players.length;
    const at: [number, number] = b ? [b.x + 2, b.y + 2] : [g.world.gen.nawia?.x ?? 0, g.world.gen.nawia?.y ?? 0];
    if (by >= 0 && g.contender(by)) {
      const P = g.players[by];
      P.res.gold += 600; P.res.iron += 200; P.res.stone += 200; P.rare.ksiegi += 12;
      g.deed(by, 'wojna', 6); g.deed(by, 'wiara', 4);
      const kind = ARTIFACT_LIST[Math.floor(this.r() * ARTIFACT_LIST.length)];
      g.placeRelic(kind, at[0], at[1] + 3);
      g.msg(by, 'Nekropolia runęła! Skarbiec umarłych: 600 złota, 200 żelaza, 200 kamienia i 12 ksiąg czarnoksiężników, a w gruzach leży artefakt.', 'story', at);
      g.giveTrophy(by, 'kostur', 'nekropolia Nawii');
    }
    g.msg(-1, `Nawia oczyszczona${by >= 0 && g.names[by] ? ` przez: ${g.names[by]}` : ''}. Umarli już nie wstają, a pochody szkieletów ustały.`, 'story', at);
    // pozostali nieumarli bez pana słabną: tracą połowę życia
    for (const u of g.units) if (u.team === this.s.team) u.hp = Math.max(1, u.hp * 0.5);
  }

  view(g: Game): NawiaView | null {
    const A = g.world.gen.nawia;
    if (!A) return null;
    const nec = this.s.necro >= 0 ? g.building(this.s.necro) : undefined;
    return {
      x: nec ? nec.x + 2 : A.x, y: nec ? nec.y + 2 : A.y, necro: !!nec, crypts: this.s.crypts.length,
      cleansed: this.s.cleansed >= 0 ? (g.names[this.s.cleansed] ?? 'nikt') : null,
      raidIn: nec && g.pace !== 'brak' ? Math.max(0, Math.round(this.s.raidNext - g.time)) : null,
    };
  }
}

/** Nocą nieumarli biją mocniej (mnożnik ataku). */
export const nightMul = (time: number) => (daylight(time) < 0.4 ? 1.25 : 1);
