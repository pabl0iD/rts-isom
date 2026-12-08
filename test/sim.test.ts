// Test symulacji bez przeglądarki: ekonomia, budowa, produkcja i walka na kilku seedach.
// Uruchom: npm test
import { Game, HUMAN } from '../src/sim/game';
import { MapType } from '../src/sim/mapgen';

let failures = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { failures++; console.log('  BŁĄD:', msg); } };

function scenario(seed: string, size: number, type: MapType) {
  const t0 = Date.now();
  const g = new Game({ seed, size, type });
  const w = g.world;
  const [sx, sy] = g.spawn;
  const setupMs = Date.now() - t0;
  const near = (objs: number[]): [number, number] | null => {
    let best: [number, number] | null = null, bd = 1e9;
    for (let y = sy - 15; y <= sy + 15; y++) for (let x = sx - 15; x <= sx + 15; x++) {
      if (objs.includes(w.obj(x, y))) { const d = (x - sx) ** 2 + (y - sy) ** 2; if (d < bd) { bd = d; best = [x, y]; } }
    }
    return best;
  };
  const peas = g.units.filter(u => u.team === HUMAN && u.type === 'peasant');
  const tree = near([1, 2]), gold = near([5]), stone = near([4]);
  if (tree) g.command(HUMAN, { t: 'gather', ids: [peas[0].id, peas[1].id], x: tree[0], y: tree[1] });
  if (gold) g.command(HUMAN, { t: 'gather', ids: [peas[2].id], x: gold[0], y: gold[1] });
  if (stone) g.command(HUMAN, { t: 'gather', ids: [peas[3].id], x: stone[0], y: stone[1] });
  let house: [number, number] | null = null;
  for (let d = 3; d < 10 && !house; d++) for (const [x, y] of [[sx + d, sy - 1], [sx - 1, sy + d], [sx - d - 1, sy], [sx, sy - d - 1]]) if (!house && g.canPlace('house', x, y)) house = [x, y];
  check(!!house, 'brak miejsca na dom');
  if (house) g.command(HUMAN, { t: 'build', ids: [peas[4].id], kind: 'house', x: house[0], y: house[1] });
  const th = g.buildings.find(b => b.team === HUMAN && b.kind === 'townhall')!;
  g.command(HUMAN, { t: 'train', bld: th.id, unit: 'peasant' });
  const r0 = { ...g.players[HUMAN].res };
  for (let i = 0; i < 30 * 90; i++) g.step(1 / 30);
  const r1 = g.players[HUMAN].res;
  const gain = { wood: r1.wood - r0.wood, gold: r1.gold - r0.gold, stone: r1.stone - r0.stone };
  // na wyspach surowce bywają za płycizną, więc chłopi chodzą dłużej
  const k = type === 'wyspy' ? 0.5 : 1;
  check(!tree || gain.wood >= 80 * k, `drewno po 90 s: +${gain.wood}`);
  check(!gold || gain.gold >= 30 * k, `złoto po 90 s: +${gain.gold}`);
  check(!stone || gain.stone >= 30 * k, `kamień po 90 s: +${gain.stone}`);
  check(g.buildings.some(b => b.kind === 'house' && b.done), 'dom nieukończony');
  check(g.players[HUMAN].pop === 9, `ludność ${g.players[HUMAN].pop}, oczekiwano 9`);
  // walka: czekamy na pierwszą falę
  const enemyBefore = g.units.filter(u => u.team === 1).length;
  for (let i = 0; i < 30 * 150; i++) g.step(1 / 30);
  const me = g.units.filter(u => u.team === HUMAN).length, en = g.units.filter(u => u.team === 1).length;
  console.log(`${seed} ${size} ${type}: start ${setupMs} ms, wróg ${g.enemySpawn ? 'jest' : 'BRAK'}, zysk ${JSON.stringify(gain)}, `
    + `po ${Math.round(g.time)} s: moich ${me}, wroga ${en} (było ${enemyBefore}), komunikaty: ${g.messages.map(m => m.text).join(' | ')}`);
  // na wyspach obóz wroga bywa za głęboką wodą: bez statków gra toczy się wtedy bez przeciwnika
  check(type === 'wyspy' || !!g.enemySpawn, 'nie znaleziono obozu wroga');
}

for (const [seed, size, type] of [['gniezno-966', 256, 'kontynent'], ['gniezno-966', 512, 'kontynent'], ['kurhan-404', 256, 'wyspy'], ['trakt-123', 1024, 'lad']] as [string, number, MapType][]) {
  scenario(seed, size, type);
}
// mecze wieloosobowe: rozstawienie baz i rozstrzygnięcie bitwy
for (const [seed, size, players] of [['wiec-1', 256, 2], ['jantar-7', 512, 4], ['brod-55', 128, 3]] as [string, number, number][]) {
  for (const mode of ['podboj', 'bitwa'] as const) {
    const g = new Game({ seed, size, type: 'kontynent' }, { mode, players });
    check(g.spawns.length === players, `${seed} ${mode}: baz ${g.spawns.length} z ${players}`);
    const minDist = Math.min(...g.spawns.flatMap((a, i) => g.spawns.slice(i + 1).map(b => Math.hypot(a[0] - b[0], a[1] - b[1]))));
    check(minDist >= 18, `${seed} ${mode}: bazy za blisko (${minDist.toFixed(0)})`);
    if (mode === 'bitwa') {
      // wszyscy ruszają na środek mapy z atakiem w marszu
      for (let t = 0; t < players; t++) g.command(t, { t: 'amove', ids: g.units.filter(u => u.team === t).map(u => u.id), x: size / 2, y: size / 2 });
      for (let i = 0; i < 30 * 300 && g.winner === null; i++) {
        g.step(1 / 30);
        if (i % (30 * 20) === 0) for (let t = 0; t < players; t++) {
          const foe = g.units.find(u => u.team !== t);
          if (foe) g.command(t, { t: 'amove', ids: g.units.filter(u => u.team === t).map(u => u.id), x: Math.floor(foe.x), y: Math.floor(foe.y) });
        }
      }
      check(g.winner !== null, `${seed} bitwa ${players} graczy: brak zwycięzcy po ${Math.round(g.time)} s`);
      console.log(`${seed} bitwa ${players} graczy: wygrywa ${g.winner !== null ? g.names[g.winner] : '—'} po ${Math.round(g.time)} s`);
    } else {
      console.log(`${seed} podbój ${players} graczy: bazy ${g.spawns.map(s => s.join(',')).join(' | ')}, odstęp min. ${minDist.toFixed(0)}`);
    }
  }
}

console.log(failures ? `\n${failures} błędów` : '\nWszystko w porządku');
process.exit(failures ? 1 : 0);
