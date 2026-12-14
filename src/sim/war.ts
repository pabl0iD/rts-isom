// Wielka Wojna: jedna mapa ultra na kilka wieczorów. Każda kraina dzieli się na cztery ziemie (północ, wschód, południe,
// zachód od jej środka); ziemia należy do tego, kto ma w niej najwięcej budowli (gród liczy się najbardziej, potem umocnienia).
// Sojusz, który utrzyma 60% ziem przez 5 minut, zdobywa koronę.
// Wieczór kończy się zapisem i raportem w kronice; nieobecnych w kolejnym wieczorze prowadzi namiestnik.
import type { Game } from './game';
import { BUILDINGS, UNITS } from './rules';
import { REALM_FROM } from './regions';

export const WAR_SHARE = 0.6;
export const WAR_HOLD = 300;

export interface WarState {
  /** Właściciel każdej ziemi (kraina × 4 strony; −1: niczyja albo sporna). */
  owner: number[];
  /** Kto trzyma przewagę (najsilniejsza drużyna sojuszu) i od kiedy; −1: nikt. */
  holder: number;
  since: number;
  /** Numer wieczoru (od 1). */
  evening: number;
  /** Korona: zebrany postęp do korony (sekundy utrzymania; rośnie, gdy ród trzyma przewagę, maleje powoli, gdy ją traci). */
  prog?: number;
  /** Korona: ziemia przejmowana — [ziemia, kto ma przewagę, od kiedy]; właściciel zmienia się po `claim` sekundach. */
  pend?: [number, number, number][];
  /** Korona: stolica rodu (korzeń łańcucha ziem): [drużyna, id grodu, od kiedy bez stolicy (−1: stoi)]. */
  cap?: [number, number, number][];
}

/** Po tylu sekundach bez stolicy staje się nią najstarszy Zamek rodu. */
export const CAPITAL_MOVE = 600;
/** Łańcuch ziem drużyny (do minimapy): połączenia [x1, y1, x2, y2], stolica i kotwice poza łańcuchem. */
export interface ChainView { links: [number, number, number, number][]; cap: [number, number] | null; loose: [number, number][]; moveIn: number; }

/**
 * Zasady Korony (trwały świat; ustawia serwer, nie trafiają do zapisu):
 * solo — koronę zdobywa jeden ród (sojusznicy się nie liczą: inaczej wygrywałby metasojusz wszystkich),
 * share — część ziem do utrzymania, reach — zwykłe budynki liczą się tylko tyle kafelków od własnego grodu
 * albo warowni (bez tego ziemie zajmowało się rozsianymi domami), decay — jak szybko postęp maleje po utracie przewagi.
 */
export interface WarRules { solo: boolean; share: number; reach: number; decay: number; /** Ile sekund przewagi, zanim ziemia zmieni właściciela (0: od razu). */ claim?: number; }

export interface WarView {
  /** [drużyna, krainy] dla drużyn, które coś mają. */
  own: [number, number][];
  total: number;
  need: number;
  holder: number;
  left: number;
  evening: number;
  /** Właściciel każdej ziemi i jej środek (do chorągiewek na minimapie). */
  reg?: number[];
  at?: [number, number][];
  /** Korona: łańcuch ziem patrzącego rodu. */
  chain?: ChainView;
  /** Zasięg zwykłych budowli i skok między kotwicami (do podglądu budowy). */
  reach?: number;
}

/** Strony ziemi względem środka krainy (tak, jak widzi je gracz w widoku izometrycznym). */
export const QUARTERS = ['północ', 'wschód', 'południe', 'zachód'];

/** Waga budowli w krainie: gród 10, umocnienia 5, zwykły budynek 1; mury i bramy nie liczą się. */
const weight = (k: keyof typeof BUILDINGS) => (k === 'townhall' ? 10 : BUILDINGS[k].fort ? 5 : BUILDINGS[k].wall || BUILDINGS[k].gate ? 0 : 1);

/** Czas utrzymania przewagi słownie: „5 minut”, „6 godzin”. */
export function holdText(sec: number): string {
  if (sec >= 3600) { const h = Math.round(sec / 360) / 10; return `${String(h).replace('.', ',')} ${h === 1 ? 'godzinę' : h < 5 && Number.isInteger(h) ? 'godziny' : 'godzin'}`; }
  const m = Math.round(sec / 60); return `${m} ${m === 1 ? 'minutę' : m < 5 ? 'minuty' : 'minut'}`;
}

export class GreatWar {
  s: WarState = { owner: [], holder: -1, since: 0, evening: 1 };

  static possible(size: number) { return size >= REALM_FROM; }
  /** Ile sekund gry trzeba utrzymać przewagę (Korona: wiele godzin; ustawia serwer świata, nie trafia do zapisu). */
  hold = WAR_HOLD;
  rules: WarRules | null = null;
  /** Łańcuchy ziem z ostatniego przeliczenia (nie trafiają do zapisu). */
  private chains = new Map<number, ChainView>();
  private get share() { return this.rules?.share ?? WAR_SHARE; }
  save(): WarState { return JSON.parse(JSON.stringify(this.s)); }
  load(d: WarState | undefined) { if (d) this.s = JSON.parse(JSON.stringify(d)); }

  /** Ziemia kafelka: kraina × 4 + strona (góra ekranu: malejące x + y). */
  private terr(g: Game, x: number, y: number): number {
    const r = g.world.gen.realm.regionAt(x, y), dx = x - r.x, dy = y - r.y, sx = dx - dy, sy = dx + dy;
    const q = Math.abs(sx) > Math.abs(sy) ? (sx > 0 ? 1 : 3) : (sy > 0 ? 2 : 0);
    return r.id * 4 + q;
  }
  /** Ziemie lądowe (poza Nawią) i ich środki: z siatki próbek terenu, liczone raz. */
  private landInfo: { ids: number[]; at: [number, number][] } | null = null;
  private lands(g: Game): number[] {
    if (this.landInfo) return this.landInfo.ids;
    const R = g.world.gen.realm, S = g.world.size, step = Math.max(4, Math.floor(S / 96));
    const n = R.regions.length * 4, cnt = new Uint16Array(n), sx = new Float64Array(n), sy = new Float64Array(n);
    for (let y = step >> 1; y < S; y += step) for (let x = step >> 1; x < S; x += step) {
      const r = R.regionAt(x, y);
      if (!r.land || r.kind === 'nawia') continue;
      const t = g.world.gen.base(x, y).terrain;
      if (t === 0 || t === 1 || t === 8 || t === 9) continue;
      const id = this.terr(g, x, y);
      cnt[id]++; sx[id] += x; sy[id] += y;
    }
    const ids: number[] = [], at: [number, number][] = [];
    for (let i = 0; i < n; i++) { at.push(cnt[i] ? [Math.round(sx[i] / cnt[i]), Math.round(sy[i] / cnt[i])] : [-1, -1]); if (cnt[i] >= 3) ids.push(i); }
    this.landInfo = { ids, at };
    return ids;
  }

  /** Co 10 sekund: kto trzyma które krainy i czy któryś sojusz zdobywa koronę. */
  update(g: Game) {
    if (g.over || !GreatWar.possible(g.world.size)) return;
    const R = g.world.gen.realm, n = g.players.length;
    const score = new Map<number, Float32Array>();
    // Korona: kotwice (grody i warownie) każdej strony; zwykłe budynki liczą się tylko w ich zasięgu
    const reach = this.rules?.reach ?? 0, anchors = new Map<number, [number, number][]>();
    // kotwice: gród, warownia, forteca (baszta nie: dziewięć baszt w środkach krain zajmowało koronę za grosze)
    const anchor = (k: keyof typeof BUILDINGS) => k === 'townhall' || k === 'warownia' || k === 'forteca';
    // warownia i forteca liczą się tylko w łańcuchu od grodu (co najwyżej 3× zasięg od poprzedniej kotwicy):
    // samotne warownie w szczerym polu nie przeskakują po mapie
    const linked = new Set<number>();
    if (reach) {
      const cand = new Map<number, { id: number; x: number; y: number; home: boolean; th: boolean; age: number }[]>();
      // korzeniem jest stolica: gród przy miejscu startu (albo odrodzenia), a po 10 minutach bez niego najstarszy Zamek;
      // drugi Zamek w polu to zwykłe ogniwo łańcucha
      const homeOf = (b: { team: number; kind: string; x: number; y: number; size: number }) => { const sp = g.spawns[b.team]; return b.kind === 'townhall' && !!sp && (b.x + b.size / 2 - sp[0]) ** 2 + (b.y + b.size / 2 - sp[1]) ** 2 <= 12 * 12; };
      for (const b of g.buildings) if (b.done && b.hp > 0 && anchor(b.kind)) { let c = cand.get(b.team); if (!c) cand.set(b.team, c = []); c.push({ id: b.id, x: b.x + b.size / 2, y: b.y + b.size / 2, home: homeOf(b) && b.heldAt === undefined, th: b.kind === 'townhall', age: b.heldAt ?? -1 }); }
      const caps = new Map((this.s.cap ?? []).map(([t, id, lost]) => [t, [id, lost] as [number, number]]));
      for (const [team, list] of cand) {
        const home = list.find(c => c.home), cur = caps.get(team), alive = cur && list.find(c => c.id === cur[0]);
        if (home) caps.set(team, [home.id, -1]);
        else if (alive) caps.set(team, [alive.id, -1]);
        else {
          const lost = cur && cur[1] >= 0 ? cur[1] : g.time;
          // najstarszy w rękach rodu: zdobyte grody liczą się od chwili zdobycia (zdobyty gród startowy rywala nie przeskakuje kolejki)
          const oldest = list.filter(c => c.th).sort((a, b) => a.age - b.age || a.id - b.id)[0];
          if (oldest && g.time - lost >= CAPITAL_MOVE) {
            caps.set(team, [oldest.id, -1]);
            g.msg(team, 'Nowa stolica: najstarszy Zamek rodu jest teraz korzeniem łańcucha ziem.', 'info', [Math.floor(oldest.x), Math.floor(oldest.y)]);
          } else {
            if (!cur || cur[1] < 0) g.msg(team, `Stolica padła: ziemie liczą się znów po odbudowie grodu przy miejscu startu albo za ${CAPITAL_MOVE / 60} minut, gdy stolicą zostanie najstarszy Zamek.`, 'alert');
            caps.set(team, [cur?.[0] ?? -1, lost]);
          }
        }
        const root = caps.get(team)!;
        if (root[1] >= 0) for (const c of list) c.home = false;
        else for (const c of list) c.home = c.id === root[0] || c.home;
      }
      this.s.cap = [...caps].map(([t, [id, lost]]) => [t, id, lost]);
      const hop = (3 * reach) ** 2;
      this.chains.clear();
      for (const [team, list] of cand) {
        const a: [number, number][] = [], links: [number, number, number, number][] = [];
        const open = list.filter(c => c.home);
        for (const c of open) linked.add(c.id);
        while (open.length) {
          const c = open.pop()!;
          a.push([c.x, c.y]);
          for (const d of list) if (!linked.has(d.id) && (d.x - c.x) ** 2 + (d.y - c.y) ** 2 <= hop) { linked.add(d.id); open.push(d); links.push([c.x, c.y, d.x, d.y]); }
        }
        anchors.set(team, a);
        const cap = caps.get(team), cb = cap && cap[1] < 0 ? list.find(c => c.id === cap[0]) : undefined;
        this.chains.set(team, { links, cap: cb ? [cb.x, cb.y] : null, loose: list.filter(c => !linked.has(c.id)).map(c => [c.x, c.y]), moveIn: cap && cap[1] >= 0 ? Math.max(0, Math.ceil(CAPITAL_MOVE - (g.time - cap[1]))) : -1 });
      }
    }
    for (const b of g.buildings) {
      if (!b.done || b.hp <= 0 || !g.contender(b.team) || g.defeated[b.team]) continue;
      let w = weight(b.kind);
      if (!w) continue;
      if (reach && b.kind === 'baszta') w = 2;
      if (reach && anchor(b.kind) && !linked.has(b.id)) continue;
      if (reach && !anchor(b.kind) && !(anchors.get(b.team) ?? []).some(([ax, ay]) => (ax - b.x - 1) ** 2 + (ay - b.y - 1) ** 2 <= reach * reach)) continue;
      const r = this.terr(g, b.x + 1, b.y + 1);
      let row = score.get(r);
      if (!row) { row = new Float32Array(n); score.set(r, row); }
      row[b.team] += w;
    }
    // miejsca mocy (gaje, kapliczki): waga 2 jak baszta, ale tylko w zasięgu łańcucha właściciela
    if (reach) for (const site of g.places?.s.sites ?? []) {
      const o = site.owner ?? -1;
      if (o < 0 || !g.contender(o) || g.defeated[o]) continue;
      if (!(anchors.get(o) ?? []).some(([ax, ay]) => (ax - site.x) ** 2 + (ay - site.y) ** 2 <= reach * reach)) continue;
      const r = this.terr(g, site.x, site.y);
      let row = score.get(r);
      if (!row) { row = new Float32Array(n); score.set(r, row); }
      row[o] += 2;
    }
    this.lands(g);
    const now = Array.from({ length: R.regions.length * 4 }, (_, id) => {
      const row = score.get(id);
      if (!row) return -1;
      let best = -1, bv = 0, second = 0;
      for (let t = 0; t < n; t++) { if (row[t] > bv) { second = bv; bv = row[t]; best = t; } else if (row[t] > second) second = row[t]; }
      return bv > second ? best : -1;
    });
    const claim = this.rules?.claim ?? 0;
    if (!claim) this.s.owner = now;
    else {
      // Korona: nowy pan ziemi dopiero po `claim` sekundach przewagi
      const pend = new Map((this.s.pend ?? []).map(([id, t, since]) => [id, [t, since] as [number, number]]));
      const next: [number, number, number][] = [];
      this.s.owner = now.map((t, id) => {
        const cur = this.s.owner[id] ?? -1;
        // budowle pana ziemi zniknęły całkiem: ziemia od razu niczyja; remis i nowy pan dopiero po czasie przewagi
        if (t === cur || (t < 0 && !score.has(id))) return t;
        const p = pend.get(id), since = p && p[0] === t ? p[1] : g.time;
        if (g.time - since >= claim) return t;
        next.push([id, t, since]);
        return cur;
      });
      this.s.pend = next;
    }
    // sojusz z największą liczbą ziem
    const lands = this.lands(g), total = lands.length;
    const counted = new Map<number, number>();
    for (const id of lands) { const o = this.s.owner[id] ?? -1; if (o >= 0) counted.set(o, (counted.get(o) ?? 0) + 1); }
    let lead = -1, leadN = 0;
    for (const [t] of counted) {
      const sum = this.rules?.solo ? counted.get(t)! : [...counted].filter(([u]) => g.friends(t, u)).reduce((s, [, k]) => s + k, 0);
      if (sum > leadN) { leadN = sum; lead = t; }
    }
    const need = Math.ceil(total * this.share);
    const holds = lead >= 0 && leadN >= need;
    if (this.rules) { this.updateCrown(g, lead, leadN, total, holds); return; }
    if (holds && (this.s.holder < 0 || !g.friends(this.s.holder, lead))) {
      this.s.holder = lead; this.s.since = g.time;
      g.msg(-1, `Wielka Wojna: ${allianceName(g, lead)} trzyma ${leadN} z ${total} ziem. Jeśli utrzyma je przez ${holdText(this.hold)}, zdobędzie koronę!`, 'alert');
    } else if (!holds && this.s.holder >= 0) {
      g.msg(-1, `Wielka Wojna: ${allianceName(g, this.s.holder)} traci przewagę w ziemiach; walka o koronę trwa.`, 'info');
      this.s.holder = -1;
    }
    if (this.s.holder >= 0 && g.time - this.s.since >= this.hold) {
      const h = this.s.holder;
      g.crown(g.contenders().filter(t => !g.defeated[t] && g.friends(t, h)), `Wielka Wojna rozstrzygnięta: ${allianceName(g, h)} zdobywa koronę, trzymając ${leadN} z ${total} ziem.`);
    }
  }

  /**
   * Korona: postęp rośnie, gdy ród trzyma przewagę, a po jej utracie maleje powoli (jedna nocna wycieczka wroga
   * nie kasuje dnia wysiłku). Inny ród z przewagą zaczyna od zera.
   */
  private updateCrown(g: Game, lead: number, leadN: number, total: number, holds: boolean) {
    const dt = 10, s = this.s;
    s.prog ??= 0;
    const name = (t: number) => g.names[t];
    if (holds && s.holder !== lead) {
      if (s.holder >= 0 && s.prog > 0) g.msg(-1, `Korona: ${name(lead)} odbiera przewagę rodowi ${name(s.holder)}; postęp do korony liczy się od nowa.`, 'alert');
      else g.msg(-1, `Korona: ${name(lead)} trzyma ${leadN} z ${total} ziem. Jeśli utrzyma przewagę łącznie przez ${holdText(this.hold)}, zdobędzie koronę.`, 'alert');
      s.holder = lead; s.prog = 0; s.since = g.time;
    }
    if (s.holder < 0) return;
    if (holds) s.prog = Math.min(this.hold, s.prog + dt);
    else {
      const before = s.prog;
      s.prog = Math.max(0, s.prog - dt * (this.rules?.decay ?? 1));
      if (before > 0 && !s.prog) { g.msg(-1, `Korona: ${name(s.holder)} stracił przewagę w ziemiach i cały postęp do korony.`, 'info'); s.holder = -1; return; }
    }
    if (s.prog >= this.hold) {
      const h = s.holder;
      g.crown([h], `Korona rozstrzygnięta: ${name(h)} zdobywa koronę, trzymając ${leadN} z ${total} ziem.`);
    }
  }

  view(g: Game, team = -1): WarView {
    const lands = this.lands(g), counts = new Map<number, number>();
    for (const id of lands) { const o = this.s.owner[id] ?? -1; if (o >= 0) counts.set(o, (counts.get(o) ?? 0) + 1); }
    return {
      own: [...counts].sort((a, b) => b[1] - a[1]), total: lands.length, need: Math.ceil(lands.length * this.share),
      holder: this.s.holder, left: this.s.holder < 0 ? -1 : Math.max(0, Math.ceil(this.hold - (this.rules ? this.s.prog ?? 0 : g.time - this.s.since))), evening: this.s.evening, reg: this.s.owner, at: this.landInfo?.at,
      chain: team >= 0 ? this.chains.get(team) : undefined, reach: this.rules?.reach,
    };
  }

  /** Ziemie lądowe: identyfikatory i środki (dla komputera planującego łańcuch). */
  landPoints(g: Game): { ids: number[]; at: [number, number][] } { this.lands(g); return this.landInfo!; }
  /** Kotwice w łańcuchu drużyny (stolica i połączone warownie) z ostatniego przeliczenia. */
  chainAnchors(team: number): [number, number][] {
    const c = this.chains.get(team);
    if (!c) return [];
    return [...(c.cap ? [c.cap] : []), ...c.links.map(l => [l[2], l[3]] as [number, number])];
  }

  /** Raport stanu: krainy, budowle, wojsko i złoto każdej strony (do kroniki na koniec wieczoru). */
  report(g: Game): number[] {
    const lands = this.lands(g), out: number[] = [];
    for (const t of g.contenders()) {
      if (g.defeated[t]) continue;
      const regions = lands.filter(id => this.s.owner[id] === t).length;
      const blds = g.buildings.filter(b => b.team === t && b.done && !BUILDINGS[b.kind].wall).length;
      const army = g.units.filter(u => u.team === t && !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].civil).length;
      out.push(t, regions, blds, army, Math.round(g.players[t].res.gold));
    }
    return out;
  }
}

/** Nazwa sojuszu: drużyna i jej sojusznicy. */
export function allianceName(g: Game, t: number): string {
  const all = g.contenders().filter(u => !g.defeated[u] && g.friends(t, u));
  return all.map(u => g.names[u]).join(' i ');
}
