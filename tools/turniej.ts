// Turniej frakcji (0.68): komputer kontra komputer (poziom trudny), 1 na 1, bez grafiki — każda para frakcji
// na kilku ziarnach i z zamianą stron (ta sama mapa, frakcje zamienione miejscami: przewaga startu się znosi).
// Obie strony to zwykłe komputery (ai i bot), więc gra traktuje je jednakowo (wydarzenia, ludy, dylematy reżysera).
//
// Użycie:
//   npm run turniej -- graj <nazwa> [ziarna=t68-a,t68-b,t68-c] [minuty=75] [mapa=256] [typ=kontynent] [część=0/1] [pary=wszystkie|europa-azja,...]
//     Każda partia trafia od razu do /tmp/r68/turniej-<nazwa>.jsonl (wznowienie: rozegrane partie są pomijane).
//     Dwa procesy naraz: część 0/2 i 1/2 (maszyna ma 2 rdzenie).
//   npm run turniej -- raport <nazwa>[,<nazwa2>...]  → /tmp/r68/turniej-<nazwa>.json i .md (macierz, % frakcji, czasy, przyczyny)
//   npm run turniej -- czas [ziarno] [minuty] [mapa]  → pomiar czasu jednej partii (Europejczycy kontra Azjaci)
// Partia kończy się pokonaniem jednej strony albo limitem czasu; wtedy rozstrzygają punkty (wojsko, gospodarka, budowle,
// badania, ziemia), a przy przewadze poniżej 10% jest remis (pół zwycięstwa dla obu).
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Game } from '../src/sim/game';
import { SkirmishAI } from '../src/sim/skirmish';
import { BUILDINGS, Cost, FACTIONS, FACTION_LIST, FactionId, RES_LIST, TECHS, UNITS, UnitType } from '../src/sim/rules';
import { epochOf } from '../src/sim/dev';

const DIR = '/tmp/r68';
const W: Record<string, number> = { food: 1, wood: 1, stone: 1, gold: 1.5, iron: 1.3 };
const value = (c: Cost) => Object.entries(c).reduce((s, [r, v]) => s + (v ?? 0) * (W[r] ?? 1), 0);
const SHORT: Record<FactionId, string> = { europa: 'EUR', azja: 'AZJ', arabia: 'ARA', natura: 'NAT', krasnoludy: 'KRA', wikingowie: 'WIK' };

export interface Side {
  faction: FactionId;
  /** Punkty na końcu (wojsko, gospodarka, budowle, badania). */
  score: number; army: number; peasants: number; blds: number; eras: number[];
  /** Wyszkolone jednostki (bez chłopów) i straty (wartość). */
  trained: Record<string, number>; lostVal: number; killedVal: number;
  /** Fale ataku wysłane przez komputer i chwila utraty pierwszego budynku. */
  waves: number; firstLoss: number | null; defeated: boolean;
  /** Punkty co 10 minut od 20. minuty (siła w połowie partii, zanim ktoś padnie). */
  snap?: number[];
}
export interface Match {
  key: string; seed: string; a: FactionId; b: FactionId; size: number; typ: string; mins: number;
  /** 0: wygrał a (drużyna 0), 1: wygrał b, 0.5: remis; how: podboj | punkty | remis. */
  win: 0 | 1 | 0.5; how: 'podboj' | 'punkty' | 'remis'; t: number; wall: number; sides: [Side, Side];
}

const unitWorth = (t: UnitType) => value(UNITS[t].cost);

/** Punkty drużyny: wojsko (wartość × zdrowie), chłopi po 50, połowa wartości budowli, skarbca i badań. */
function scoreOf(g: Game, t: number, W: Record<string, number>) {
  const P = g.players[t];
  const us = g.units.filter(u => u.team === t && u.hp > 0 && !UNITS[u.type].animal);
  const army = us.filter(u => !UNITS[u.type].gatherer).reduce((s, u) => s + unitWorth(u.type) * (u.hp / u.maxHp), 0);
  const peasants = us.filter(u => UNITS[u.type].gatherer).length;
  const blds = g.buildings.filter(x => x.team === t && x.hp > 0 && x.done).reduce((s, x) => s + value(BUILDINGS[x.kind].cost) * (x.hp / x.maxHp), 0);
  const bank = RES_LIST.reduce((s, r) => s + P.res[r] * (W[r] ?? 1), 0);
  const techs = P.techs.reduce((s, x) => s + value(TECHS[x].cost as Cost), 0);
  const score = g.defeated[t] ? 0 : Math.round(army + peasants * 50 + blds * 0.5 + bank * 0.5 + techs * 0.5);
  return { army, peasants, blds, score };
}

/** Jedna partia: drużyna 0 frakcja a, drużyna 1 frakcja b. */
export function play(seed: string, a: FactionId, b: FactionId, mins: number, size: number, typ: string): Match {
  const t0 = Date.now();
  const g = new Game({ seed, size, type: typ as any }, { mode: 'podboj', players: 1, bots: 1, difficulty: 'trudny', factions: [a, b] } as any);
  // drużyna 0 też zwykły komputer: ai (jak każdy komputer), bot trudny, premia startowa trudnego jak w setupMatch
  const P0 = g.players[0] as any;
  P0.ai = true; P0.bot = 'trudny';
  for (const r of RES_LIST) P0.res[r] += 100;
  const ai0 = new SkirmishAI(0, 'trudny', g.world.gen.seedNum >>> 0);
  ai0.delay(g.peaceUntil);
  g.bots.unshift(ai0);
  // bez ludzi gra uznałaby się za skończoną: koniec tylko po rozstrzygnięciu
  Object.defineProperty(g, 'over', { get: () => g.winners !== null });
  const teams = [0, 1];
  const seen = new Map<number, [number, UnitType]>(), everSeen = new Set<number>();
  const trained: Record<string, number>[] = [{}, {}];
  const lostVal = [0, 0];
  const eras: number[][] = [[], []];
  const firstLoss: (number | null)[] = [null, null];
  const bldIds: Set<number>[] = [new Set(), new Set()];
  const snaps: number[][] = [[], []];
  const T = mins * 60;
  for (let s = 0; g.time < T && g.winners === null; s++) {
    g.step(1 / 30);
    if (s % 30) continue;
    // żywi: na mapie, w załodze budowli i na pokładzie (schowani nie giną; bez tego liczyli się jako straty i nowe szkolenie)
    const alive = new Map<number, [number, UnitType]>();
    const add = (u: { id: number; team: number; type: UnitType; hp: number }) => { if (u.hp > 0 && u.team <= 1) alive.set(u.id, [u.team, u.type]); };
    for (const u of g.units) { add(u); for (const c of u.cargo ?? []) add(c); }
    for (const b of g.buildings) for (const c of b.crew ?? []) add(c);
    for (const [id, [team, type]] of alive) if (!everSeen.has(id)) {
      everSeen.add(id);
      if (!UNITS[type].gatherer && !UNITS[type].animal && g.time > 1) trained[team][type] = (trained[team][type] ?? 0) + 1;
    }
    // zginął albo przeszedł na drugą stronę: strata dawnego właściciela
    for (const [id, [team, type]] of seen) { const now = alive.get(id); if ((!now || now[0] !== team) && !UNITS[type].animal) lostVal[team] += unitWorth(type); }
    seen.clear(); for (const [id, v] of alive) seen.set(id, v);
    for (const t of teams) {
      const e = epochOf(g.players[t]);
      while (eras[t].length < e) eras[t].push(+(g.time / 60).toFixed(1));
      const now = new Set(g.buildings.filter(x => x.team === t && x.hp > 0).map(x => x.id));
      if (firstLoss[t] === null && g.time > g.peaceUntil) for (const id of bldIds[t]) if (!now.has(id)) { firstLoss[t] = +(g.time / 60).toFixed(1); break; }
      bldIds[t] = now;
    }
    if (g.time >= 1200 && Math.round(g.time) % 600 === 0 && snaps[0].length < Math.round(g.time / 600) - 1) for (const t of teams) snaps[t].push(scoreOf(g, t, W).score);
  }
  const sides = teams.map(t => {
    const P = g.players[t];
    const { army, peasants, blds, score } = scoreOf(g, t, W);
    const st = (g.bots.find(x => x.team === t) as any)?.save?.() ?? {};
    return {
      faction: P.faction, score, army: Math.round(army), peasants, blds: Math.round(blds), eras: eras[t],
      trained: trained[t], lostVal: Math.round(lostVal[t]), killedVal: 0, waves: st.waves ?? 0, firstLoss: firstLoss[t], defeated: !!g.defeated[t], snap: snaps[t],
    } as Side;
  }) as [Side, Side];
  sides[0].killedVal = sides[1].lostVal; sides[1].killedVal = sides[0].lostVal;
  let win: 0 | 1 | 0.5, how: Match['how'];
  if (g.winners !== null) { win = g.winners.includes(0) && !g.winners.includes(1) ? 0 : g.winners.includes(1) && !g.winners.includes(0) ? 1 : 0.5; how = win === 0.5 ? 'remis' : 'podboj'; }
  else {
    const [s0, s1] = [sides[0].score, sides[1].score];
    const adv = (s0 - s1) / Math.max(1, Math.max(s0, s1));
    win = adv > 0.1 ? 0 : adv < -0.1 ? 1 : 0.5; how = win === 0.5 ? 'remis' : 'punkty';
  }
  return { key: `${seed}|${a}|${b}`, seed, a, b, size, typ, mins, win, how, t: +(g.time / 60).toFixed(1), wall: Math.round((Date.now() - t0) / 1000), sides };
}

/** Lista partii: każda para na każdym ziarnie w obu ustawieniach (a–b i b–a). */
function schedule(seeds: string[], pairs: [FactionId, FactionId][]): [string, FactionId, FactionId][] {
  const out: [string, FactionId, FactionId][] = [];
  for (const s of seeds) for (const [a, b] of pairs) { out.push([s, a, b]); out.push([s, b, a]); }
  return out;
}
function allPairs(): [FactionId, FactionId][] {
  const p: [FactionId, FactionId][] = [];
  for (let i = 0; i < FACTION_LIST.length; i++) for (let j = i + 1; j < FACTION_LIST.length; j++) p.push([FACTION_LIST[i], FACTION_LIST[j]]);
  return p;
}
const readMatches = (name: string): Match[] => {
  const f = `${DIR}/turniej-${name}.jsonl`;
  const all = existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as Match) : [];
  const seen = new Set<string>();
  return all.filter(m => { const k = `${m.key}|${m.size}|${m.typ}|${m.mins}`; if (seen.has(k)) return false; seen.add(k); return true; });
};

/** Raport: macierz % zwycięstw (wiersz przeciw kolumnie), ogólny % frakcji, czasy i przyczyny. */
export function report(ms: Match[]) {
  const F = FACTION_LIST;
  const pts: Record<string, Record<string, [number, number]>> = {};
  for (const a of F) { pts[a] = {}; for (const b of F) pts[a][b] = [0, 0]; }
  const tot: Record<string, [number, number]> = Object.fromEntries(F.map(f => [f, [0, 0]]));
  const how: Record<string, number> = { podboj: 0, punkty: 0, remis: 0 };
  const spot = [0, 0];
  const firstWaveFall: Record<string, number> = Object.fromEntries(F.map(f => [f, 0]));
  const eraT: Record<string, number[][]> = Object.fromEntries(F.map(f => [f, [[], [], [], []]]));
  const train: Record<string, Record<string, number>> = Object.fromEntries(F.map(f => [f, {}]));
  const lossRatio: Record<string, [number, number]> = Object.fromEntries(F.map(f => [f, [0, 0]]));
  const decTimes: number[] = [];
  for (const m of ms) {
    const sa = m.win === 0 ? 1 : m.win === 1 ? 0 : 0.5;
    pts[m.a][m.b][0] += sa; pts[m.a][m.b][1]++;
    pts[m.b][m.a][0] += 1 - sa; pts[m.b][m.a][1]++;
    tot[m.a][0] += sa; tot[m.a][1]++; tot[m.b][0] += 1 - sa; tot[m.b][1]++;
    spot[0] += sa; spot[1]++;
    how[m.how]++;
    if (m.how === 'podboj') decTimes.push(m.t);
    m.sides.forEach((s, i) => {
      s.eras.forEach((t, e) => eraT[s.faction][e]?.push(t));
      for (const [k, v] of Object.entries(s.trained)) train[s.faction][k] = (train[s.faction][k] ?? 0) + v;
      lossRatio[s.faction][0] += s.killedVal; lossRatio[s.faction][1] += s.lostVal;
      // „pada w pierwszym ataku”: pokonany, zanim sam wysłał drugą falę
      if (s.defeated && s.waves <= 1) firstWaveFall[s.faction]++;
      void i;
    });
  }
  const pct = (x: [number, number]) => x[1] ? Math.round((x[0] / x[1]) * 100) : NaN;
  // skorygowany wynik: ziarno z wyraźną przewagą jednej strony mapy daje remis 1:1 (każda frakcja wygrywa z „dobrego” miejsca);
  // wtedy rozstrzyga tempo: kto z dobrego miejsca wygrał szybciej (i dłużej bronił się ze złego), jest silniejszy.
  // Wynik pary na ziarnie: 1 albo 0 (dwie wygrane), przy 1:1 0,5 ± 0,25 za każde 10 min różnicy (najwyżej ±0,25).
  const adj: Record<string, Record<string, [number, number]>> = {};
  for (const a of F) { adj[a] = {}; for (const b of F) adj[a][b] = [0, 0]; }
  const byKey = new Map(ms.map(m => [`${m.seed}|${m.a}|${m.b}|${m.size}|${m.mins}`, m]));
  const tOf = (m: Match) => (m.how === 'podboj' ? m.t : m.mins * 1.2);
  for (const m of ms) {
    if (FACTION_LIST.indexOf(m.a) > FACTION_LIST.indexOf(m.b)) continue;
    const r = byKey.get(`${m.seed}|${m.b}|${m.a}|${m.size}|${m.mins}`);
    if (!r) continue;
    const A = m.a, B = m.b;
    const sA = (m.win === 0 ? 1 : m.win === 1 ? 0 : 0.5) + (r.win === 1 ? 1 : r.win === 0 ? 0 : 0.5);
    let v = sA / 2;
    if (sA === 1 && m.win !== 0.5 && r.win !== 0.5) {
      // A wygrało jedną partię, B drugą: porównanie czasów zwycięstw
      const tA = m.win === 0 ? tOf(m) : tOf(r), tB = m.win === 0 ? tOf(r) : tOf(m);
      v = 0.5 + 0.25 * Math.max(-1, Math.min(1, (tB - tA) / 10));
    }
    adj[A][B][0] += v; adj[A][B][1]++; adj[B][A][0] += 1 - v; adj[B][A][1]++;
  }
  const adjM = Object.fromEntries(F.map(a => [a, Object.fromEntries(F.filter(b => b !== a).map(b => [b, pct(adj[a][b])]))]));
  const adjAll = Object.fromEntries(F.map(f => { const x = F.filter(b => b !== f).reduce((s, b) => [s[0] + adj[f][b][0], s[1] + adj[f][b][1]], [0, 0]); return [f, pct(x as [number, number])]; }));
  // udział punktów w 30. minucie (siła w połowie partii, średnio z obu stron mapy)
  const share: Record<string, number[]> = Object.fromEntries(F.map(f => [f, []]));
  for (const m of ms) { const a = m.sides[0].snap?.[1], b = m.sides[1].snap?.[1]; if (a !== undefined && b !== undefined && a + b > 0) { share[m.a].push(a / (a + b)); share[m.b].push(b / (a + b)); } }
  const avg = (a: number[]) => a.length ? +(a.reduce((s, x) => s + x, 0) / a.length).toFixed(1) : null;
  const matrix = Object.fromEntries(F.map(a => [a, Object.fromEntries(F.filter(b => b !== a).map(b => [b, pct(pts[a][b])]))]));
  const overall = Object.fromEntries(F.map(f => [f, pct(tot[f])]));
  const out = {
    partie: ms.length, ziarna: [...new Set(ms.map(m => m.seed))], mapa: [...new Set(ms.map(m => `${m.typ} ${m.size}`))], limit: [...new Set(ms.map(m => m.mins))],
    matrix, overall, skorygowana: adjM, skorygowanyOgolny: adjAll,
    udzial30: Object.fromEntries(F.map(f => [f, share[f].length ? Math.round(share[f].reduce((x, y) => x + y, 0) / share[f].length * 100) : null])),
    rozstrzygniecia: how, sredniCzas: avg(ms.map(m => m.t)), sredniCzasPodboju: avg(decTimes),
    strona0: pct(spot as [number, number]),
    padaWPierwszymAtaku: firstWaveFall,
    epoki: Object.fromEntries(F.map(f => [f, eraT[f].map(avg)])),
    zabiteDoStraconych: Object.fromEntries(F.map(f => [f, +(lossRatio[f][0] / Math.max(1, lossRatio[f][1])).toFixed(2)])),
    szkolenie: Object.fromEntries(F.map(f => { const n = tot[f][1] || 1; return [f, Object.fromEntries(Object.entries(train[f]).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, v]) => [k, +(v / n).toFixed(1)]))]; })),
    poza: {
      frakcje: F.filter(f => overall[f] < 45 || overall[f] > 55),
      pary: F.flatMap(a => F.filter(b => a < b && (matrix[a][b] < 35 || matrix[a][b] > 65)).map(b => `${a}-${b} ${matrix[a][b]}%`)),
    },
  };
  const cell = (v: number) => (Number.isNaN(v) ? '—' : `${v}${v < 35 || v > 65 ? '!' : ''}`);
  const md = [
    `# Turniej frakcji: ${ms.length} partii (${out.mapa.join(', ')}, limit ${out.limit.join('/')} min, ziarna ${out.ziarna.join(', ')})`,
    '', 'Wiersz przeciw kolumnie: % zwycięstw (remis = pół). „!”: poza 35–65%.', '',
    `| | ${F.map(f => SHORT[f]).join(' | ')} | **ogółem** |`, `|---|${F.map(() => '---').join('|')}|---|`,
    ...F.map(a => `| **${SHORT[a]}** | ${F.map(b => (a === b ? '·' : cell(matrix[a][b]))).join(' | ')} | **${overall[a]}%**${overall[a] < 45 || overall[a] > 55 ? ' !' : ''} |`),
    '', 'Skorygowana (przy 1:1 na ziarnie rozstrzyga tempo zwycięstw, patrz tools/turniej.ts):', '',
    `| | ${F.map(f => SHORT[f]).join(' | ')} | **ogółem** |`, `|---|${F.map(() => '---').join('|')}|---|`,
    ...F.map(a => `| **${SHORT[a]}** | ${F.map(b => (a === b ? '·' : cell(adjM[a][b]))).join(' | ')} | **${adjAll[a]}%** |`),
    '', `Rozstrzygnięcia: podbój ${how.podboj}, punkty ${how.punkty}, remis ${how.remis}. Średni czas partii ${out.sredniCzas} min (podbój: ${out.sredniCzasPodboju} min). Strona 0 wygrywa ${out.strona0}%.`,
    '', '| frakcja | ogółem | punkty w 30. min | epoki (min) | zabite/stracone | pada w 1. ataku | najczęściej szkoli (na partię) |', '|---|---|---|---|---|---|---|',
    ...F.map(f => `| ${FACTIONS[f].name} | ${overall[f]}% | ${out.udzial30[f] ?? '—'}% | ${out.epoki[f].map(x => x ?? '-').join(' / ')} | ${out.zabiteDoStraconych[f]} | ${firstWaveFall[f]} | ${Object.entries(out.szkolenie[f]).map(([k, v]) => `${UNITS[k as UnitType].name} ${v}`).join(', ')} |`),
    '', `Poza celem: frakcje ${out.poza.frakcje.join(', ') || '—'}; pary ${out.poza.pary.join(', ') || '—'}.`,
  ].join('\n');
  return { out, md };
}

if (process.argv[1]?.includes('turniej')) {
  const [cmd = 'czas', ...rest] = process.argv.slice(2);
  mkdirSync(DIR, { recursive: true });
  if (cmd === 'czas') {
    const [seed = 't68-a', mins = '75', size = '256', typ = 'kontynent'] = rest;
    const m = play(seed, 'europa', 'azja', +mins, +size, typ);
    console.log(JSON.stringify(m, null, 1));
    console.log(`CZAS partii: ${m.wall} s (gra ${m.t} min, ${m.how}, wygrał ${m.win === 0.5 ? 'nikt' : m.win === 0 ? m.a : m.b})`);
  } else if (cmd === 'graj') {
    const [name = 'proba', seedsArg = 't68-a,t68-b,t68-c', mins = '75', size = '256', typ = 'kontynent', part = '0/1', pairsArg = 'wszystkie'] = rest;
    const [pi, pn] = part.split('/').map(Number);
    const pairs = pairsArg === 'wszystkie' ? allPairs() : pairsArg.split(',').map(p => p.split('-') as [FactionId, FactionId]);
    const list = schedule(seedsArg.split(','), pairs).filter((_, i) => i % pn === pi);
    // ODWROC=1: od końca listy (drugi proces dokańcza tę samą część; partie rozegrane dwa razy raport liczy raz)
    if (process.env.ODWROC) list.reverse();
    const file = `${DIR}/turniej-${name}.jsonl`;
    const done = new Set(readMatches(name).map(m => `${m.key}|${m.size}|${m.typ}|${m.mins}`));
    let k = 0;
    for (const [seed, a, b] of list) {
      k++;
      if (done.has(`${seed}|${a}|${b}|${size}|${typ}|${mins}`)) continue;
      const m = play(seed, a, b, +mins, +size, typ);
      appendFileSync(file, JSON.stringify(m) + '\n');
      console.log(`[${k}/${list.length}] ${seed} ${SHORT[a]}–${SHORT[b]}: ${m.win === 0.5 ? 'remis' : 'wygrywa ' + SHORT[m.win === 0 ? a : b]} (${m.how}, ${m.t} min gry, ${m.wall} s)`);
    }
  } else if (cmd === 'raport') {
    const names = (rest[0] ?? 'proba').split(',');
    const ms = names.flatMap(readMatches);
    const { out, md } = report(ms);
    const tag = names.join('+');
    writeFileSync(`${DIR}/turniej-${tag}.json`, JSON.stringify({ ...out, partieLista: ms.map(m => ({ key: m.key, win: m.win, how: m.how, t: m.t, score: m.sides.map(s => s.score) })) }, null, 1));
    writeFileSync(`${DIR}/turniej-${tag}.md`, md + '\n');
    console.log(md);
  }
}
