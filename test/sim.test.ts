// Test symulacji bez przeglądarki: ekonomia, budowa, produkcja i walka na kilku seedach.
// Uruchom: npm test
import { Game, HUMAN, wallLine } from '../src/sim/game';
import { BUILDINGS } from '../src/sim/rules';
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


// ---------- mury i bramy ----------
{
  const g = new Game({ seed: 'mur-1', size: 128, type: 'kontynent' }, { mode: 'podboj', players: 2 });
  const [sx, sy] = g.spawns[0];
  const peas = g.units.filter(u => u.team === 0 && u.type === 'peasant').map(u => u.id);
  g.players[0].res.stone = 1000; g.players[0].res.wood = 1000;
  // linia muru 5 kafelków na wschód od zamku
  let line: [number, number][] = [];
  for (let d = 4; d < 9 && !line.length; d++) {
    const l = wallLine(sx + d, sy - 3, sx + d, sy + 3);
    if (l.every(([x, y]) => g.canPlace('wall', x, y, 0))) line = l;
  }
  check(line.length === 7, `linia muru: ${line.length} odcinków`);
  g.command(0, { t: 'wall', ids: peas, x0: line[0][0], y0: line[0][1], x1: line[6][0], y1: line[6][1] });
  const walls = g.buildings.filter(b => b.kind === 'wall' && b.team === 0);
  check(walls.length === 7, `postawiono ${walls.length} odcinków muru`);
  for (let i = 0; i < 30 * 60; i++) g.step(1 / 30);
  check(walls.every(b => b.done), `mur ukończony: ${walls.filter(b => b.done).length}/7`);
  // brama w środku muru
  const [gx, gy] = line[3];
  g.command(0, { t: 'build', ids: peas, kind: 'gate', x: gx, y: gy });
  const gate = g.buildings.find(b => b.kind === 'gate');
  check(!!gate && !g.buildings.some(b => b.kind === 'wall' && b.x === gx && b.y === gy), 'brama zastąpiła odcinek muru');
  check(g.world.walkCost(gx, gy, g.allyOf(0)) > 0 && g.world.walkCost(gx, gy, g.allyOf(1)) === 0, 'brama: swoi przechodzą, wrogowie nie');
  // wróg nie przejdzie przez mur ani bramę
  check(g.world.walkCost(line[1][0], line[1][1], g.allyOf(0)) === 0, 'mur blokuje też właściciela');
  // skos: wallLine przyciąga do osi
  const diag = wallLine(10, 10, 15, 14);
  check(diag.length === 6 && diag[5][0] - diag[5][1] === 0, `skośny mur: ${JSON.stringify(diag[5])}`);
  console.log(`mury: ${walls.length} odcinków, brama ${gate ? 'stoi' : 'BRAK'}, koszt odcinka ${JSON.stringify(BUILDINGS.wall.cost)}`);
}

// ---------- królobójstwo ----------
{
  const g = new Game({ seed: 'krol-2', size: 128, type: 'kontynent' }, { mode: 'podboj', players: 2, regicide: true, factions: ['europa', 'arabia'] });
  const k0 = g.kingOf(0), k1 = g.kingOf(1);
  check(!!k0 && !!k1, 'każdy gracz ma króla');
  check(g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!.maxHp === Math.round(BUILDINGS.townhall.hp * 1.25), 'Europejczycy: zamek wytrzymalszy');
  if (k1) k1.hp = 0;
  g.step(1 / 30);
  check(g.defeated[1] && g.winner === 0, `po śmierci króla: pokonany ${g.defeated[1]}, zwycięzca ${g.winner}`);
}

// ---------- mgła wojny ----------
{
  const g = new Game({ seed: 'mgla-3', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2 });
  const v = g.visionFor(0)!;
  const [ax, ay] = g.spawns[0], [bx, by] = g.spawns[1];
  check(v.visible(ax, ay) && !v.visible(bx, by) && !v.isExplored(bx, by), 'gracz widzi swoją bazę, a nie widzi bazy rywala');
  check(g.visionFor(1) !== v, 'osobny widok dla każdego gracza');
}

// ---------- Najazd Hord ----------
for (const players of [1, 3]) {
  const g = new Game({ seed: 'horda-' + players, size: 256, type: 'kontynent' }, { mode: 'najazd', players, waves: 3 });
  const H = g.horde.team;
  check(H === players && g.players[H].ai, 'Horda jest ostatnią drużyną komputera');
  check(g.horde.spawns.length >= 1, `miejsca nadejścia Hordy: ${g.horde.spawns.length}`);
  check(players === 1 || g.visionFor(0) === g.visionFor(players - 1), 'sojusznicy dzielą widok');
  check(!g.isEnemy(0, players - 1) && g.isEnemy(0, H), 'gracze są sojusznikami, Horda wrogiem');
  // obrońcy stoją wojskiem przy zamkach; podkręcamy armię, żeby sprawdzić rozstrzygnięcie
  const spawnG = (g as unknown as { spawnGroup(t: number, x: number, y: number, l: [string, number][]): unknown[] }).spawnGroup.bind(g);
  for (let t = 0; t < players; t++) spawnG(t, g.spawns[t][0] + 3, g.spawns[t][1] + 3, [['swordsman', 14], ['crossbowman', 8], ['horseman', 4]]);
  let maxHorde = 0;
  for (let i = 0; i < 30 * 600 && !g.over; i++) {
    g.step(1 / 30);
    maxHorde = Math.max(maxHorde, g.units.filter(u => u.team === H).length);
    // obrońcy kontratakują, gdy Horda podejdzie
    if (i % 90 === 0) for (let t = 0; t < players; t++) {
      const foe = g.units.find(u => u.team === H && Math.hypot(u.x - g.spawns[t][0], u.y - g.spawns[t][1]) < 25);
      if (foe) g.command(t, { t: 'amove', ids: g.units.filter(u => u.team === t && u.type !== 'peasant').map(u => u.id), x: Math.floor(foe.x), y: Math.floor(foe.y) });
    }
  }
  console.log(`najazd ${players} graczy: fala ${g.horde.wave}/${g.horde.total}, najwięcej Hordy naraz ${maxHorde}, koniec po ${Math.round(g.time)} s: ${g.winnerName ?? 'trwa'}`);
  check(g.horde.wave >= 1 && maxHorde > 0, 'Horda nadeszła');
  check(g.over && g.winnerName === 'Obrońcy', `najazd ${players}: obrońcy z armią powinni wygrać (${g.winnerName ?? 'brak'})`);
}

// ---------- wydajność: duże armie ----------
{
  const g = new Game({ seed: 'masa-9', size: 512, type: 'lad' }, { mode: 'bitwa', players: 2 });
  const spawn = (g as unknown as { spawnGroup(t: number, x: number, y: number, l: [string, number][]): unknown[] }).spawnGroup.bind(g);
  for (let t = 0; t < 2; t++) for (let k = 0; k < 10; k++) spawn(t, g.spawns[t][0] + (k % 4) * 6 - 9, g.spawns[t][1] + Math.floor(k / 4) * 6 - 6, [['swordsman', 50], ['crossbowman', 25], ['horseman', 25]]);
  const n = g.units.length;
  for (let t = 0; t < 2; t++) g.command(t, { t: 'amove', ids: g.units.filter(u => u.team === t).map(u => u.id), x: 256, y: 256 });
  const t0 = Date.now();
  for (let i = 0; i < 30 * 20; i++) g.step(1 / 30);
  const ms = (Date.now() - t0) / (30 * 20);
  console.log(`wydajność: ${n} jednostek, średnio ${ms.toFixed(2)} ms na krok (budżet 33 ms), zostało ${g.units.length}`);
  check(ms < 25, `krok symulacji za wolny: ${ms.toFixed(1)} ms przy ${n} jednostkach`);
}

console.log(failures ? `\n${failures} błędów` : '\nWszystko w porządku');
process.exit(failures ? 1 : 0);
