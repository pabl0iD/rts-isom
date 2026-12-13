// Wielka Wojna: jedna mapa ultra na kilka wieczorów. Krainy należą do tego, kto ma w nich najwięcej budowli
// (gród liczy się najbardziej, potem umocnienia); sojusz, który utrzyma 60% krain lądowych przez 5 minut, zdobywa koronę.
// Wieczór kończy się zapisem i raportem w kronice; nieobecnych w kolejnym wieczorze prowadzi namiestnik.
import type { Game } from './game';
import { BUILDINGS, UNITS } from './rules';
import { REALM_FROM } from './regions';

export const WAR_SHARE = 0.6;
export const WAR_HOLD = 300;

export interface WarState {
  /** Właściciel każdej krainy (−1: niczyja albo sporna). */
  owner: number[];
  /** Kto trzyma przewagę (najsilniejsza drużyna sojuszu) i od kiedy; −1: nikt. */
  holder: number;
  since: number;
  /** Numer wieczoru (od 1). */
  evening: number;
}

export interface WarView {
  /** [drużyna, krainy] dla drużyn, które coś mają. */
  own: [number, number][];
  total: number;
  need: number;
  holder: number;
  left: number;
  evening: number;
  /** Właściciel każdej krainy (do chorągiewek na minimapie). */
  reg?: number[];
}

/** Waga budowli w krainie: gród 10, umocnienia 5, zwykły budynek 1; mury i bramy nie liczą się. */
const weight = (k: keyof typeof BUILDINGS) => (k === 'townhall' ? 10 : BUILDINGS[k].fort ? 5 : BUILDINGS[k].wall || BUILDINGS[k].gate ? 0 : 1);

export class GreatWar {
  s: WarState = { owner: [], holder: -1, since: 0, evening: 1 };

  static possible(size: number) { return size >= REALM_FROM; }
  save(): WarState { return JSON.parse(JSON.stringify(this.s)); }
  load(d: WarState | undefined) { if (d) this.s = JSON.parse(JSON.stringify(d)); }

  private lands(g: Game) { return g.world.gen.realm.regions.filter(r => r.land && r.kind !== 'nawia'); }

  /** Co 10 sekund: kto trzyma które krainy i czy któryś sojusz zdobywa koronę. */
  update(g: Game) {
    if (g.over || !GreatWar.possible(g.world.size)) return;
    const R = g.world.gen.realm, n = g.players.length;
    const score = new Map<number, Float32Array>();
    for (const b of g.buildings) {
      if (!b.done || b.hp <= 0 || !g.contender(b.team) || g.defeated[b.team]) continue;
      const w = weight(b.kind);
      if (!w) continue;
      const r = R.regionAt(b.x + 1, b.y + 1).id;
      let row = score.get(r);
      if (!row) { row = new Float32Array(n); score.set(r, row); }
      row[b.team] += w;
    }
    this.s.owner = R.regions.map(r => {
      const row = score.get(r.id);
      if (!row) return -1;
      let best = -1, bv = 0, second = 0;
      for (let t = 0; t < n; t++) { if (row[t] > bv) { second = bv; bv = row[t]; best = t; } else if (row[t] > second) second = row[t]; }
      return bv > second ? best : -1;
    });
    // sojusz z największą liczbą krain
    const lands = this.lands(g), total = lands.length;
    const counted = new Map<number, number>();
    for (const r of lands) { const o = this.s.owner[r.id]; if (o >= 0) counted.set(o, (counted.get(o) ?? 0) + 1); }
    let lead = -1, leadN = 0;
    for (const [t] of counted) {
      const sum = [...counted].filter(([u]) => g.friends(t, u)).reduce((s, [, k]) => s + k, 0);
      if (sum > leadN) { leadN = sum; lead = t; }
    }
    const need = Math.ceil(total * WAR_SHARE);
    const holds = lead >= 0 && leadN >= need;
    if (holds && (this.s.holder < 0 || !g.friends(this.s.holder, lead))) {
      this.s.holder = lead; this.s.since = g.time;
      g.msg(-1, `Wielka Wojna: ${allianceName(g, lead)} trzyma ${leadN} z ${total} krain. Jeśli utrzyma je przez ${WAR_HOLD / 60} minut, zdobędzie koronę!`, 'alert');
    } else if (!holds && this.s.holder >= 0) {
      g.msg(-1, `Wielka Wojna: ${allianceName(g, this.s.holder)} traci przewagę w krainach; walka o koronę trwa.`, 'info');
      this.s.holder = -1;
    }
    if (this.s.holder >= 0 && g.time - this.s.since >= WAR_HOLD) {
      const h = this.s.holder;
      g.crown(g.contenders().filter(t => !g.defeated[t] && g.friends(t, h)), `Wielka Wojna rozstrzygnięta: ${allianceName(g, h)} zdobywa koronę, trzymając ${leadN} z ${total} krain.`);
    }
  }

  view(g: Game): WarView {
    const lands = this.lands(g), counts = new Map<number, number>();
    for (const r of lands) { const o = this.s.owner[r.id] ?? -1; if (o >= 0) counts.set(o, (counts.get(o) ?? 0) + 1); }
    return {
      own: [...counts].sort((a, b) => b[1] - a[1]), total: lands.length, need: Math.ceil(lands.length * WAR_SHARE),
      holder: this.s.holder, left: this.s.holder >= 0 ? Math.max(0, Math.ceil(WAR_HOLD - (g.time - this.s.since))) : -1, evening: this.s.evening, reg: this.s.owner,
    };
  }

  /** Raport stanu: krainy, budowle, wojsko i złoto każdej strony (do kroniki na koniec wieczoru). */
  report(g: Game): number[] {
    const lands = this.lands(g), out: number[] = [];
    for (const t of g.contenders()) {
      if (g.defeated[t]) continue;
      const regions = lands.filter(r => this.s.owner[r.id] === t).length;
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
