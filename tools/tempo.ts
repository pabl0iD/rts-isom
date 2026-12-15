// Tempo rozwoju (0.62): potyczka komputer kontra komputer bez grafiki — czasy epok, kolejność badań, budynki, wojsko.
// Użycie: npm run tempo -- <ziarno> <poziom> <minuty> <strony> <mapa>   (np. npm run tempo -- t-a sredni 80 2 256)
// Cel przebudowy drzewa: średni komputer wchodzi do Księstwa ≈ 15 min, Królestwa ≈ 35 min, Korony ≈ 70 min.
import { Game } from '../src/sim/game';
import { SkirmishAI } from '../src/sim/skirmish';
import { TECHS, UNITS } from '../src/sim/rules';

const [seed = 'tempo-a', diff = 'sredni', mins = '80', nb = '2', size = '256', war = 'wojna'] = process.argv.slice(2);
const g = new Game({ seed, size: +size, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: +nb - 1, difficulty: diff as any, beasts: true, pace: 'umiarkowane', nawia: false } as any);
// gracz 0 też komputer
const P0 = g.players[0] as any;
P0.bot = diff;
if (diff === 'trudny') for (const r of Object.keys(P0.res)) P0.res[r] += 100;
const ai0 = new SkirmishAI(0, diff as any, (g.world.gen.seedNum >>> 0));
(ai0 as any).delay?.(g.peaceUntil);
// „pokoj”: bez najazdów do końca pomiaru (czysty rozwój); „wojna”: zwykła potyczka.
// Rozejm ustawiamy PO opóźnieniu startu komputera 0 (delay czeka do końca rozejmu, więc inaczej drużyna 0 stałaby w miejscu).
if (war === 'pokoj') (g as { peaceUntil: number }).peaceUntil = +mins * 60 + 60;
g.bots.unshift(ai0);
const teams = g.bots.map(b => b.team);
const seen = teams.map(() => new Set<string>());
const log: Record<number, string[]> = {};
const eras: Record<number, number[]> = {};
const bseen = teams.map(() => new Set<number>());
const blog: Record<number, string[]> = {};
const trained: Record<number, Record<string, number>> = {};
const useen = new Set<number>();
for (const t of teams) { log[t] = []; eras[t] = []; blog[t] = []; trained[t] = {}; }
const T = +mins * 60;
const t0 = Date.now();
for (let s = 0; g.time < T && !g.over; s++) {
  g.step(1 / 30);
  if (s % 30) continue;
  teams.forEach((t, k) => {
    const P = g.players[t];
    for (const x of P.techs) if (!seen[k].has(x)) {
      seen[k].add(x);
      const mm = (g.time / 60).toFixed(1);
      if ((TECHS as any)[x].era) eras[t].push(+mm);
      log[t].push(`${x}@${mm}`);
    }
    for (const b of g.buildings) if (b.team === t && b.done && !bseen[k].has(b.id)) {
      bseen[k].add(b.id);
      if (['akademia', 'warsztat', 'forge', 'stable', 'wieza', 'forteca', 'warownia', 'swiatynia', 'market', 'storehouse', 'przystan'].includes(b.kind) && !blog[t].some(x => x.startsWith(b.kind + '@'))) blog[t].push(`${b.kind}@${(g.time / 60).toFixed(1)}`);
    }
  });
  for (const u of g.units) if (!useen.has(u.id) && teams.includes(u.team)) { useen.add(u.id); trained[u.team][u.type] = (trained[u.team][u.type] ?? 0) + 1; }
}
const out = teams.map(t => {
  const P = g.players[t];
  const nonEra = P.techs.filter(x => !(TECHS as any)[x].era).length;
  return {
    team: t, faction: P.faction, defeated: g.defeated[t], pop: P.pop, eras: eras[t], ntech: nonEra,
    techs: log[t].join(' '), blds: blog[t].join(' '),
    elite: ['knight', 'horsearcher', 'katapulta', 'taran', 'horseman'].map(k => `${k}:${trained[t][k] ?? 0}`).join(' '),
    peasants: g.units.filter(u => u.team === t && u.hp > 0 && (UNITS as any)[u.type].gatherer).length,
    res: Object.entries(P.res).map(([r, v]) => `${r[0]}${Math.round(v as number)}`).join(' '),
    ranks: [0, 1, 2, 3].map(r => g.units.filter(u => u.team === t && u.hp > 0 && !(UNITS as any)[u.type].gatherer && !(UNITS as any)[u.type].hero && u.rank === r).length).join('/'),
    techSpend: Math.round(P.techs.filter(x => !(TECHS as any)[x].era).reduce((s, x) => s + Object.values((TECHS as any)[x].cost).reduce((a: number, b: any) => a + b, 0), 0)),
    mods: { gather: +P.mods.gather.toFixed(2), wood: +P.mods.woodGather.toFixed(2), farm: +((P.mods as any).farmYield ?? 1).toFixed(2) },
  };
});
console.log(JSON.stringify({ seed, diff, wall: Math.round((Date.now() - t0) / 1000), out }, null, 1));
