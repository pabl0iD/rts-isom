// @ts-nocheck — pliki budowane z aliasem @old (worktree starej wersji), poza zwykłym sprawdzaniem typów
// Generator zapisów i powtórek starej wersji gry (importy z worktree przez alias esbuild „@old”).
import { Game } from '@old/sim/game';
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const VER = process.env.VER!, OUT = process.env.OUT!;
const scen: [string, any, any, number][] = [
  ['podboj', { seed: 'stary-podboj', size: 128, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: 2, factions: ['europa'] }, 12 * 60],
  ['najazd', { seed: 'stary-najazd', size: 128, type: 'kontynent' }, { mode: 'najazd', players: 1, waves: 3, factions: ['azja'] }, 8 * 60],
  ['obrona', { seed: 'stary-obrona', size: 128, type: 'kontynent' }, { mode: 'obrona', players: 1, factions: ['arabia'] }, 8 * 60],
  ['wojna', { seed: 'stary-wojna', size: 512, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: 3, war: true, factions: ['europa'] }, 4 * 60],
  ['siec2', { seed: 'stary-siec', size: 192, type: 'kontynent' }, { mode: 'podboj', players: 2, bots: 1, names: ['Ala', 'Darek', 'Komputer'] }, 6 * 60],
];
const only = process.env.ONLY?.split(',');
for (const [name, params, opts, sec] of scen) {
  if (only && !only.includes(name)) continue;
  const t0 = Date.now();
  const g: any = new Game(params, opts);
  // gracz: chłopi zbierają, dom, chłop w ratuszu (jak w teście), potem co minutę chłop
  for (const team of g.players.map((_: any, t: number) => t).filter((t: number) => !g.players[t].ai && !g.bots?.some((b: any) => b.team === t))) {
    const peas = g.units.filter((u: any) => u.team === team && u.type === 'peasant');
    const [sx, sy] = g.spawns[team] ?? g.spawn;
    const near = (objs: number[]) => { let best: any = null, bd = 1e9; for (let y = sy - 15; y <= sy + 15; y++) for (let x = sx - 15; x <= sx + 15; x++) if (objs.includes(g.world.obj(x, y))) { const d = (x - sx) ** 2 + (y - sy) ** 2; if (d < bd) { bd = d; best = [x, y]; } } return best; };
    const tree = near([1, 2]), gold = near([5]);
    if (tree && peas[1]) (g.external ?? g.command).call(g, team, { t: 'gather', ids: [peas[0].id, peas[1].id], x: tree[0], y: tree[1] });
    if (gold && peas[2]) (g.external ?? g.command).call(g, team, { t: 'gather', ids: [peas[2].id], x: gold[0], y: gold[1] });
  }
  for (let i = 0; i < sec * 30; i++) {
    if (i % 1800 === 0) for (let team = 0; team < (opts.players ?? 1); team++) { const th = g.buildings.find((b: any) => b.team === team && b.kind === 'townhall'); if (th) (g.external ?? g.command).call(g, team, { t: 'train', bld: th.id, unit: 'peasant' }); }
    g.step(1 / 30);
    if (g.winners && i > 30) break;
  }
  const save = g.toSave(), rep = g.toReplay ? g.toReplay() : { kind: "korona-powtorka", v: 0 };
  const sum = { time: g.time, steps: g.steps, units: g.units.length, buildings: g.buildings.length, res: g.players.map((p: any) => p.res), techs: g.players.map((p: any) => p.techs.length) };
  writeFileSync(`${OUT}/${VER}-${name}.zapis.json.gz`, gzipSync(JSON.stringify(save)));
  writeFileSync(`${OUT}/${VER}-${name}.powtorka.json.gz`, gzipSync(JSON.stringify({ ...rep, _sum: sum })));
  console.log(VER, name, `v${save.v}`, `powtórka v${rep.v}`, `${Math.round(JSON.stringify(save).length / 1024)} KB`, `${((Date.now() - t0) / 1000).toFixed(0)} s`, JSON.stringify({ u: sum.units, b: sum.buildings, t: sum.techs }));
}
