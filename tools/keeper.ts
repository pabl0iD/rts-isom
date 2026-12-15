// Pomiar namiestnika w tempie trybu Korona (0.63; dawniej /tmp/r12/r12_keeper.ts): dwa rody bez ludzi pod namiestnikiem,
// bez ludów, bestii i najazdów, z żupami solnymi. Bramka 0.63: namiestnik wchodzi w Koronę po 230–300 min czasu świata.
// Użycie: npm run keeper -- <ziarno> <minuty> [tempo JSON] [mapa]   (np. npm run keeper -- t62-a 330 '{"era":3,"time":1.5,"rare":0.22}')
import { Game } from '../src/sim/game';
import { ERA_TECHS, epochOf, eraNeeds } from '../src/sim/dev';
import { RES_LIST, TECHS } from '../src/sim/rules';
const [seed = 't62-a', mins = '330', pace = '{"era":3,"time":1.5,"rare":0.22}', size = '256'] = process.argv.slice(2);
const g = new Game({ seed, size: +size, type: 'kontynent' } as any, { mode: 'podboj', players: 2, bots: 0, beasts: false, nations: false, events: false, pace: 'brak', nawia: false, fog: false, techPace: JSON.parse(pace) } as any);
(g as any).peaceUntil = 1e9;
g.setKeeper(0, true, false); g.keepers.get(0)!.grow = true;
g.setKeeper(1, true, true); g.keepers.get(1)!.grow = true;
const T2 = +mins * 60, t0 = Date.now();
const eras: number[][] = [[], []], tr: string[][] = [[], []], zupa: (number | null)[] = [null, null];
for (let s = 0; g.time < T2 && !g.over; s++) {
  g.step(1 / 30);
  if (s % 150) continue;
  for (const t of [0, 1]) {
    const P = g.players[t], era = epochOf(P);
    while (eras[t].length < era) eras[t].push(+(g.time / 60).toFixed(0));
    if (zupa[t] === null && g.places?.s.sites.some(x => x.kind === 'zupa' && x.home === t && x.owner === t)) zupa[t] = Math.round(g.time / 60);
    if (s % (30 * 600) === 0) {
      const lib = g.libraryOf(t);
      const m = era < 4 ? eraNeeds(g, t, era + 1).filter(n => !n.ok).map(n => n.k === 'pop' ? 'pop' + P.pop : n.k === 'books' ? 'ks' + Math.floor(P.rare.ksiegi) : n.k === 'salt' ? 'sol' + Math.floor(P.rare.sol) : n.k === 'techs' || n.k === 'from' ? n.k + n.text.match(/masz (\d+)/)?.[1] : n.k === 'has' ? 'uni' : n.k === 'keys' ? 'klucze' : 'bld').join(',') : 'KORONA';
      const c: any = era < 4 ? TECHS[ERA_TECHS[era]].cost : {}, aff = RES_LIST.every(r => (c[r] ?? 0) <= P.res[r]);
      const jobs: Record<string, number> = {};
      for (const u of g.units.filter(u => u.team === t && u.type === 'peasant')) { const k = u.order.k === 'gather' ? (u.order as any).res : u.order.k; jobs[k] = (jobs[k] ?? 0) + 1; }
      const lr = g.buildings.filter(b => b.team === t && b.research).map(b => b.research).join('+');
      tr[t].push(`${Math.round(g.time / 60)}:e${era}${lib ? 'L' + (lib.crew?.length ?? 0) : '-'}:${m || 'OK'}${aff ? '' : '$'} [${RES_LIST.map(r => r[0] + Math.round(P.res[r])).join(' ')} sol${P.rare.sol.toFixed(1)} | ${Object.entries(jobs).map(([k, v]) => k + v).join(' ')} | bad ${P.techs.filter(x => !TECHS[x].era).length} R:${lr}]`);
    }
  }
}
console.log(`KEEPER ${seed} ${mins} pace=${pace} wall=${Math.round((Date.now() - t0) / 1e3)}s`);
for (const t of [0, 1]) console.log(`  ${t === 0 ? 'namiestnik' : 'ród bez władcy'}: epoki ${eras[t].join('/')} żupa ${zupa[t] ?? '-'} ks ${Math.floor(g.players[t].rare.ksiegi)} sól ${Math.floor(g.players[t].rare.sol)} bad ${g.players[t].techs.filter(x => !TECHS[x].era).length} uni ${g.players[t].techs.includes('uniwersytet')}\n    ${tr[t].join('\n    ')}`);
console.log(`SKROT namiestnik: epoki ${eras[0].join('/')} (Korona ${eras[0][3] !== undefined ? (eras[0][3] / 60).toFixed(1) + ' h' : 'brak'}) | ród bez władcy: epoki ${eras[1].join('/')}`);
