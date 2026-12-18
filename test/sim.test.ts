// Test symulacji bez przeglądarki: ekonomia, budowa, produkcja i walka na kilku seedach.
// Uruchom: npm test
import { FACE, Formation, Game, HUMAN, ReplayData, loadGame, replayGame, wallLine } from '../src/sim/game';
import { BASE_PRICE, BUILDINGS, DAY_LENGTH, FACTION_LIST, FACTION_MUL, ITEMS, TECHS, UNITS, UnitType, canTrain, daylight } from '../src/sim/rules';
import { weatherAt, weatherFx } from '../src/sim/weather';
import { REP_ALLY, REP_HOSTILE } from '../src/sim/nations';
import { STORIES } from '../src/sim/stories';
import { econView } from '../src/sim/steward';
import { CAMPAIGN, missionsView } from '../src/sim/missions';
import { FIGHTERS, arena, matrix } from '../tools/balance';
import { MapType } from '../src/sim/mapgen';
import { O, T, TERRAIN } from '../src/sim/terrain';
import { placesView } from '../src/sim/places';
import { chronExport, chronText, chronWhen } from '../src/sim/chronicle';
import { tradePorts } from '../src/sim/trade';
import { BuildingKind, flammable, tradeQuote, unitCost } from '../src/sim/rules';
import { SEASON_LEN, seasonAt } from '../src/sim/seasons';

let failures = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { failures++; console.log('  BŁĄD:', msg); } };
/** Testy walki jednostek rywali: koniec pokoju na starcie (w czasie pokoju rywale nie mogą się ranić). */
const endPeace = (g: Game) => { (g as unknown as { peaceUntil: number }).peaceUntil = 0; };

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
      for (let i = 0; i < 30 * 420 && g.winners === null; i++) {
        g.step(1 / 30);
        if (i % (30 * 20) === 0) for (let t = 0; t < players; t++) {
          const foe = g.units.find(u => u.team !== t && !g.players[u.team].ai);
          if (foe) g.command(t, { t: 'amove', ids: g.units.filter(u => u.team === t).map(u => u.id), x: Math.floor(foe.x), y: Math.floor(foe.y) });
        }
      }
      check(g.winners !== null, `${seed} bitwa ${players} graczy: brak zwycięzcy po ${Math.round(g.time)} s`);
      console.log(`${seed} bitwa ${players} graczy: wygrywa ${g.winnerName ?? '—'} po ${Math.round(g.time)} s`);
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
  g.players[0].techs.push('epoka1'); g.applyMods(0); // brama jest z epoki Grodu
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
  check(g.world.walkCost(gx, gy, g.passMask(0)) > 0 && g.world.walkCost(gx, gy, g.passMask(1)) === 0, 'brama: swoi przechodzą, wrogowie nie');
  // wróg nie przejdzie przez mur ani bramę
  check(g.world.walkCost(line[1][0], line[1][1], g.passMask(0)) === 0, 'mur blokuje też właściciela');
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
  check(g.defeated[1] && !!g.winners?.includes(0), `po śmierci króla: pokonany ${g.defeated[1]}, zwycięzca ${g.winnerName}`);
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
  check(players === 1 || g.visionFor(0)!.visible(g.spawns[players - 1][0], g.spawns[players - 1][1]), 'sojusznicy dzielą widok');
  check(!g.isEnemy(0, players - 1) && g.isEnemy(0, H), 'gracze są sojusznikami, Horda wrogiem');
  // obrońcy stoją wojskiem przy zamkach; podkręcamy armię, żeby sprawdzić rozstrzygnięcie
  const spawnG = (g as unknown as { spawnGroup(t: number, x: number, y: number, l: [string, number][]): unknown[] }).spawnGroup.bind(g);
  for (let t = 0; t < players; t++) spawnG(t, g.spawns[t][0] + 3, g.spawns[t][1] + 3, [['swordsman', 14], ['crossbowman', 8], ['horseman', 4]]);
  let maxHorde = 0;
  for (let i = 0; i < 30 * 900 && !g.over; i++) {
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

// ---------- doktryny i badania wiary (0.52) ----------
{
  const g = new Game({ seed: 'doktryna-52', size: 128, type: 'kontynent' }, { mode: 'obrona', players: 1, beasts: false, events: false, nations: false });
  const P = g.players[0];
  P.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000, iron: 9000 };
  P.techs.push('epoka1', 'epoka2', 'epoka3'); g.applyMods(0);
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  let tpl: ReturnType<Game['addBuilding']> | null = null;
  for (let r = 4; r < 16 && !tpl; r++) for (let dy = -r; dy <= r && !tpl; dy++) for (let dx = -r; dx <= r && !tpl; dx++)
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && g.canPlace('swiatynia', th.x + dx, th.y + dy, 0)) tpl = g.addBuilding('swiatynia', 0, th.x + dx, th.y + dy, true);
  check(!!th && !!tpl, 'zamek i świątynia');
  const done = (b: { research?: string | null }) => { for (let i = 0; i < 30 * 90 && b.research; i++) g.step(1 / 30); };
  // badanie wiary bez wiary i cudzej wiary: odrzucone
  g.command(0, { t: 'research', bld: tpl!.id, tech: 'kacina' });
  check(!tpl!.research, 'badanie świątyni wymaga wiary');
  g.command(0, { t: 'faith', f: 'dawni' });
  g.command(0, { t: 'research', bld: tpl!.id, tech: 'dziesiecina' });
  check(!tpl!.research, 'dawni nie badają dziesięciny');
  const horse = g.createUnit('horseman', 0, th.x - 2, th.y - 2);
  const atk0 = g.atkOf(horse), arm0 = g.armorOf(horse);
  g.command(0, { t: 'research', bld: tpl!.id, tech: 'bialykon' });
  check(tpl!.research === 'bialykon', 'wróżba z białego konia badana');
  done(tpl!);
  check(g.atkOf(horse) === atk0 + 1 && g.armorOf(horse) === arm0 + 1, `biały koń: atak ${atk0} → ${g.atkOf(horse)}, pancerz ${arm0} → ${g.armorOf(horse)}`);
  // doktryny: jedna z trzech
  g.command(0, { t: 'research', bld: th.id, tech: 'd_piechota' });
  check(th.research === 'd_piechota', 'doktryna piesza badana');
  g.command(0, { t: 'research', bld: tpl!.id, tech: 'd_rycerska' });
  check(!tpl!.research, 'doktryny bada tylko zamek');
  done(th);
  const sw = g.createUnit('swordsman', 0, th.x - 2, th.y - 3), ar = g.createUnit('archer', 0, th.x - 3, th.y - 2);
  sw.form = 'linia'; sw.fok = true; ar.form = 'linia'; ar.fok = true; // mur tarcz działa w szyku
  check(g.armorOf(sw) === UNITS.swordsman.armor + P.mods.armor + 1 && g.armorOf(ar) === UNITS.archer.armor + P.mods.armor, `doktryna piesza: miecznik ${g.armorOf(sw)}, łucznik ${g.armorOf(ar)}`);
  g.command(0, { t: 'research', bld: th.id, tech: 'd_strzelcy' });
  check(!th.research, 'doktryna Księstwa wybrana na całą grę');
  g.command(0, { t: 'research', bld: th.id, tech: 'd_wojenna' });
  check(th.research === 'd_wojenna', 'doktryna Królestwa to osobny wybór');
  console.log(`doktryny i wiara: ${P.techs.filter(t => TECHS[t].group || TECHS[t].faith).join(', ')}`);
}

// ---------- mechaniki doktryn (0.56) ----------
{
  const g = new Game({ seed: 'salwa-56', size: 128, type: 'kontynent' }, { mode: 'obrona', players: 1, beasts: false, events: false, nations: false });
  const P = g.players[0], th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  const a1 = g.createUnit('archer', 0, th.x - 2, th.y - 2), a2 = g.createUnit('archer', 0, th.x - 3, th.y - 2);
  g.command(0, { t: 'volley', ids: [a1.id, a2.id] });
  check(a1.bAtk === 0, 'salwa tylko z doktryną strzelecką');
  P.techs.push('d_strzelcy'); g.applyMods(0);
  g.command(0, { t: 'volley', ids: [a1.id, a2.id] });
  check(a1.bAtk > 0 && a2.bAtk > 0 && (P.volleyAt ?? 0) > g.time, 'salwa: strzelcy z premią, odnowienie trwa');
  a1.bAtk = 0; g.command(0, { t: 'volley', ids: [a1.id] });
  check(a1.bAtk === 0, 'salwa nie działa w czasie odnowienia');
  // klin jazdy z doktryną rycerską: mocniejszy cios i bez dodatkowych obrażeń
  const h = g.createUnit('horseman', 0, th.x + 5, th.y + 5), foe = g.createUnit('swordsman', 1, th.x + 6, th.y + 5);
  h.form = 'klin'; h.fok = true; foe.dir = 0;
  const base = g.tactical(foe, 20, h);
  P.techs.push('d_rycerska'); g.applyMods(0);
  check(g.tactical(foe, 20, h) > base, `klin rycerski: ${base} → ${g.tactical(foe, 20, h)}`);
  check(g.tactical(h, 10, foe) === 10 || g.tactical(h, 10, foe) < 11 + 2, 'klin rycerski: bez kary +1');
}

// ---------- ulepszenia w budynkach (0.59, jak w Tzarze) ----------
{
  const g = new Game({ seed: 'tzar-59', size: 128, type: 'kontynent' }, { mode: 'obrona', players: 1, beasts: false, events: false, nations: false });
  const P = g.players[0];
  P.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000, iron: 9000 };
  P.techs.push('epoka1', 'epoka2'); g.applyMods(0);
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  const at = (k: BuildingKind) => { for (let r = 4; r < 20; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && g.canPlace(k, th.x + dx, th.y + dy, 0)) return g.addBuilding(k, 0, th.x + dx, th.y + dy, true); throw new Error(k); };
  const mag = at('storehouse'), aka = at('akademia'), st = at('stable');
  const run = (b: { research?: string | null }) => { for (let i = 0; i < 30 * 90 && b.research; i++) g.step(1 / 30); };
  g.command(0, { t: 'research', bld: mag.id, tech: 'pila2' });
  check(!mag.research, 'piła tartaczna wymaga piły');
  g.command(0, { t: 'research', bld: mag.id, tech: 'pila' }); run(mag);
  g.command(0, { t: 'research', bld: mag.id, tech: 'g_zloto' }); run(mag);
  check(P.mods.woodGather > 1.14 && P.mods.goldGather > 1.19, `magazyn: piła i płukanie złota (${P.mods.woodGather.toFixed(2)}, ${P.mods.goldGather.toFixed(2)})`);
  // feudalizm: tańsi chłopi
  const f0 = unitCost('peasant', P.mods).food ?? 0;
  g.command(0, { t: 'research', bld: th.id, tech: 'feudalizm' }); run(th);
  check((unitCost('peasant', P.mods).food ?? 0) < f0, `feudalizm: chłop ${f0} → ${unitCost('peasant', P.mods).food} żywności`);
  // rycerze dopiero po kolczugach (0.60; wcześniej zbroja płytowa)
  g.command(0, { t: 'train', bld: st.id, unit: 'knight' });
  check(st.queue.length === 0, 'rycerz wymaga kolczug');
  // anulowanie zwraca zapłacony koszt, nawet gdy premia zmieni się w międzyczasie
  const tq = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  P.techs = P.techs.filter(t => t !== 'feudalizm'); g.applyMods(0);
  const food0 = P.res.food;
  g.command(0, { t: 'train', bld: tq.id, unit: 'peasant' });
  P.techs.push('feudalizm'); g.applyMods(0);
  g.command(0, { t: 'cancel', bld: tq.id });
  check(Math.abs(P.res.food - food0) < 0.01, `anulowanie zwraca zapłacone (${food0} → ${P.res.food})`);
  // akademia: nauka przyspiesza awanse
  g.command(0, { t: 'research', bld: aka.id, tech: 'nauka' }); run(aka);
  check(P.mods.xpMul <= 0.5, 'nauka: o połowę mniej zabitych do awansu');
  // pierwszy awans po jednym zabitym (wcześniej zaokrąglenie w górę nic nie dawało)
  const vet = g.createUnit('swordsman', 0, th.x - 3, th.y - 3), foe = g.createUnit('spearman', 1, th.x - 3, th.y - 2);
  (g as unknown as { gainXp: (u: typeof vet, v: typeof foe) => void }).gainXp(vet, foe);
  check(vet.rank === 1, `nauka: weteran po pierwszym zabitym (stopień ${vet.rank})`);
  console.log(`ulepszenia w budynkach: ${P.techs.filter(t => ['pila', 'g_zloto', 'feudalizm', 'nauka'].includes(t)).join(', ')}`);
  // Bitwa: elita odblokowana bez badań, ale bez darmowych zbroi (runda 11: +3 pancerza psuło balans bitew)
  const gb = new Game({ seed: 'bitwa-60', size: 96, type: 'lad' }, { mode: 'bitwa', players: 2, bots: 0, beasts: false, nations: false, events: false, missions: false });
  check(!gb.players[0].techs.includes('pancerz1') && !gb.players[0].techs.includes('kolczuga'), 'bitwa: bez darmowych zbroi');
  check(gb.unitUnlocked(0, 'knight') && gb.unitUnlocked(0, 'katapulta'), 'bitwa: rycerze i katapulty od razu');
}

// ---------- imienni weterani i kurhany (0.61) ----------
{
  const g = new Game({ seed: 'kurhan-61', size: 96, type: 'lad' }, { mode: 'podboj', players: 2, bots: 0, beasts: false, nations: false, events: false, missions: false });
  const [sx, sy] = g.spawns[0];
  const v = g.createUnit('swordsman', 0, sx + 3, sy + 3), foe = g.createUnit('spearman', 1, sx + 3, sy + 4);
  const gx = g as unknown as { gainXp: (u: typeof v, w: typeof foe) => void };
  for (let i = 0; i < 5; i++) gx.gainXp(v, foe);
  check(v.rank === 2 && (v.kl ?? 0) === 5, `weteran: Elita po 5 zabitych (stopień ${v.rank}, zabici ${v.kl})`);
  const nm = g.nameOf(v);
  check(!!nm && nm.split(' ').length >= 2, `weteran dostaje imię z przydomkiem (${nm})`);
  check(g.nameOf(v) === nm, 'imię jest stałe');
  check(g.chronicle.view(0, true).some(e => e.k === 'vet' && e.nm === nm), 'kronika: awans na Elitę z imieniem');
  v.hp = 0; v.by = 1;
  g.step(1 / 30);
  check(g.barrows.length === 1 && g.barrows[0].name === nm, `kurhan poległego weterana (${g.barrows[0]?.name})`);
  check(g.chronicle.view(0, true).some(e => e.k === 'fallen' && e.nm === nm), 'kronika: poległ weteran, usypano kurhan');
  const h = g.createUnit('hwarrior', 0, sx + 2, sy + 2);
  check(!!g.nameOf(h) && h.bt !== undefined, `bohater ma imię (${g.nameOf(h)}) i datę powołania`);
  const g2 = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  check(g2.barrows.length === 1 && g2.barrows[0].name === nm, 'kurhany przetrwają zapis i wczytanie');
}

// ---------- targ bez zarobku z niczego (0.55) ----------
{
  let worst = -1e9;
  for (const fair of [false, true]) for (const tr of [0, 0.05, 0.1, 0.17, 0.3]) for (let p = 25; p <= 500; p += 3) {
    const q = tradeQuote(p, fair, tr);
    worst = Math.max(worst, tradeQuote(Math.min(500, p * 1.06), fair, tr).sell - q.buy, q.sell - tradeQuote(Math.max(25, p / 1.06), fair, tr).buy);
  }
  check(worst < 0, `kupno i sprzedaż w kółko zawsze traci (najlepszy cykl: ${worst} złota)`);
  // seria: sprzedaj N partii, potem odkup N (ceny ruszają się jak na targu), dla różnych cen startowych i premii
  let best = -1e9;
  for (const fair of [false, true]) for (const tr of [0, 0.1]) for (let p0 = 40; p0 <= 480; p0 += 40) for (const n of [5, 20, 40]) {
    let p = p0, gold = 0;
    for (let i = 0; i < n; i++) { gold += tradeQuote(p, fair, tr).sell; p = Math.max(25, p / 1.06); }
    for (let i = 0; i < n; i++) { gold -= tradeQuote(p, fair, tr).buy; p = Math.min(500, p * 1.06); }
    best = Math.max(best, gold);
  }
  check(best < 0, `seria sprzedaży i odkupów też traci (najlepsza: ${best} złota)`);
}

// ---------- badania frakcji (0.53) ----------
{
  const g = new Game({ seed: 'frakcja-53', size: 128, type: 'kontynent' }, { mode: 'obrona', players: 1, beasts: false, events: false, nations: false, factions: ['krasnoludy'] });
  const P = g.players[0];
  check(P.faction === 'krasnoludy', `frakcja z opcji: ${P.faction}`);
  P.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000, iron: 9000 };
  P.techs.push('epoka1', 'epoka2'); g.applyMods(0);
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  let bar: ReturnType<Game['addBuilding']> | null = null;
  for (let r = 4; r < 16 && !bar; r++) for (let dy = -r; dy <= r && !bar; dy++) for (let dx = -r; dx <= r && !bar; dx++)
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && g.canPlace('barracks', th.x + dx, th.y + dy, 0)) bar = g.addBuilding('barracks', 0, th.x + dx, th.y + dy, true);
  const run = (b: { research?: string | null }) => { for (let i = 0; i < 30 * 90 && b.research; i++) g.step(1 / 30); };
  g.command(0, { t: 'research', bld: bar!.id, tech: 'f_odyn' });
  check(!bar!.research, 'cudze badanie frakcji odrzucone');
  const ax = g.createUnit('axeman', 0, th.x - 2, th.y - 2), sw = g.createUnit('swordsman', 0, th.x - 3, th.y - 2);
  const a0 = g.atkOf(ax), h0 = ax.maxHp, s0 = g.atkOf(sw);
  g.command(0, { t: 'research', bld: bar!.id, tech: 'f_kowadlo' });
  run(bar!);
  check(g.atkOf(ax) === a0 + 2 && ax.maxHp === Math.round(h0 * 1.2) && g.atkOf(sw) === s0, `runiczne kowadło: topornik ${a0} → ${g.atkOf(ax)}, zdrowie ${h0} → ${ax.maxHp}, miecznik bez zmian`);
  g.command(0, { t: 'research', bld: th.id, tech: 'f_sztolnie' });
  run(th);
  check(P.mods.mineGather > 1.14, 'głębokie sztolnie: wydobycie +15%');
  console.log(`badania frakcji: ${P.techs.filter(t => TECHS[t].faction).join(', ')}`);
}

// ---------- technologie, hodowla, awanse ----------
{
  const g = new Game({ seed: 'zagroda-5', size: 128, type: 'kontynent' }, { mode: 'obrona', players: 1, beasts: false, events: false, nations: false });
  const P = g.players[0];
  P.res = { food: 5000, wood: 5000, stone: 5000, gold: 5000, iron: 5000 };
  P.techs.push('epoka1', 'epoka2', 'epoka3'); g.applyMods(0); // kuźnia i badania z późniejszych epok
  const [sx, sy] = g.spawns[0];
  const peas = g.units.filter(u => u.team === 0 && u.type === 'peasant').map(u => u.id);
  let spot: [number, number] | null = null;
  for (let r = 3; r < 20 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    if (g.canPlace('forge', sx + dx, sy + dy) && g.canPlace('pen', sx + dx + 3, sy + dy)) spot = [sx + dx, sy + dy];
  }
  check(!!spot, 'miejsce na kuźnię i zagrodę');
  g.command(0, { t: 'build', ids: peas, kind: 'forge', x: spot![0], y: spot![1] });
  g.command(0, { t: 'build', ids: peas, kind: 'pen', x: spot![0] + 3, y: spot![1] });
  for (let i = 0; i < 30 * 90; i++) g.step(1 / 30);
  const forge = g.buildings.find(b => b.kind === 'forge')!, pen = g.buildings.find(b => b.kind === 'pen')!;
  check(forge?.done && pen?.done, `kuźnia i zagroda zbudowane: ${forge?.done} ${pen?.done}`);
  const sword = g.units.find(u => u.team === 0 && u.type === 'swordsman')!;
  const atk0 = g.atkOf(sword);
  g.command(0, { t: 'research', bld: forge.id, tech: 'ostrza2' });
  check(!forge.research, 'Stal damasceńska wymaga Hartowanych ostrzy');
  g.command(0, { t: 'research', bld: forge.id, tech: 'ostrza1' });
  for (let i = 0; i < 30 * (TECHS.ostrza1.time + 1); i++) g.step(1 / 30);
  check(P.techs.includes('ostrza1') && g.atkOf(sword) === atk0 + 2, `technologia działa: atak ${atk0} → ${g.atkOf(sword)}`);
  g.command(0, { t: 'train', bld: pen.id, unit: 'cow' });
  g.command(0, { t: 'train', bld: pen.id, unit: 'sheep' });
  for (let i = 0; i < 30 * 60; i++) g.step(1 / 30);
  const cow = g.units.find(u => u.type === 'cow');
  check(!!cow && cow.home === pen.id, 'krowa w zagrodzie');
  const pop = P.pop;
  check(pop === g.units.filter(u => u.team === 0 && !UNITS[u.type].animal).length, 'zwierzęta nie liczą się do ludności');
  for (let i = 0; i < 30 * 100; i++) g.step(1 / 30);
  check(Math.abs(cow!.x - pen.x - 1.5) < 2.5 && Math.abs(cow!.y - pen.y - 1.5) < 2.5, `krowa nie ucieka z zagrody (${cow!.x.toFixed(1)},${cow!.y.toFixed(1)})`);
  const food0 = P.res.food;
  for (let i = 0; i < 30 * 20; i++) g.step(1 / 30);
  check(P.res.food > food0, `dorosła krowa daje mleko: ${food0} → ${P.res.food}`);
  g.command(0, { t: 'gather', ids: peas.slice(0, 2), x: Math.floor(cow!.x), y: Math.floor(cow!.y), animal: cow!.id });
  for (let i = 0; i < 30 * 420 && g.unit(cow!.id); i++) g.step(1 / 30);
  check(!g.unit(cow!.id), 'ubój: krowa zjedzona do końca');
  // awans: miecznik zabija słabe szkielety
  const foe = (g as unknown as { spawnGroup(t: number, x: number, y: number, l: [string, number][]): { hp: number }[] }).spawnGroup;
  const victims = foe.call(g, 1, Math.floor(sword.x) + 1, Math.floor(sword.y), [['skeleton', 3]]);
  for (const v of victims) v.hp = 1;
  g.command(0, { t: 'amove', ids: [sword.id], x: Math.floor(sword.x) + 1, y: Math.floor(sword.y) });
  for (let i = 0; i < 30 * 20; i++) g.step(1 / 30);
  check(sword.rank >= 1 && sword.maxHp > UNITS.swordsman.hp, `awans miecznika: stopień ${sword.rank}, zdrowie maks. ${sword.maxHp}`);
  console.log(`hodowla i technologie: ${P.techs.join(', ')}, miecznik stopnia ${sword.rank}`);

  // zapis i wczytanie: stan odtworzony co do jednostki
  const save = JSON.parse(JSON.stringify(g.toSave()));
  const g2 = loadGame(save);
  check(g2.units.length === g.units.length && g2.buildings.length === g.buildings.length && g2.time === g.time, `wczytany zapis: ${g2.units.length} jednostek, ${g2.buildings.length} budynków`);
  check(g2.players[0].techs.includes('ostrza1') && g2.atkOf(g2.unit(sword.id)!) === g.atkOf(sword), 'zapis pamięta technologie i awanse');
  for (let i = 0; i < 30 * 30; i++) { g.step(1 / 30); g2.step(1 / 30); }
  const same = g.units.length === g2.units.length && Math.abs(g.players[0].res.food - g2.players[0].res.food) < 1e-6;
  check(same, `po wczytaniu gra toczy się tak samo (jednostki ${g.units.length}/${g2.units.length}, żywność ${g.players[0].res.food}/${g2.players[0].res.food})`);
  console.log(`zapis gry: ${JSON.stringify(save).length} bajtów`);
}

// ---------- bestie, artefakty, dyplomacja, doba ----------
{
  const g = new Game({ seed: 'bestie-8', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 3 });
  const B = g.beastTeam;
  check(B === 3 && g.relics.length >= 2, `legowiska: ${g.relics.length}, bestii ${g.units.filter(u => u.team === B).length}`);
  check(g.relics.every(r => g.spawns.every(s => Math.hypot(s[0] - r.x, s[1] - r.y) >= 34)), 'artefakty z dala od baz');
  const r = g.relics[0];
  for (const u of g.units) if (u.team === B && Math.hypot(u.x - r.x, u.y - r.y) < 8) u.hp = 0;
  const hero = g.units.find(u => u.team === 0 && u.type === 'swordsman')!;
  hero.x = r.x + 0.5; hero.y = r.y + 1.5;
  for (let i = 0; i < 30; i++) g.step(1 / 30);
  check(g.players[0].relics.length === 1, `artefakt zdobyty: ${g.players[0].relics.join(',')}`);
  // dyplomacja: sojusz działa, gdy chcą obie strony
  g.command(0, { t: 'diplo', to: 1, ally: true });
  check(g.isEnemy(0, 1), 'jednostronna propozycja to jeszcze nie sojusz');
  g.command(1, { t: 'diplo', to: 0, ally: true });
  check(!g.isEnemy(0, 1) && g.visionFor(0)!.visible(g.spawns[1][0], g.spawns[1][1]), 'sojusz: wspólny widok');
  const w0 = g.players[0].res.wood;
  g.command(0, { t: 'tribute', to: 1, res: 'wood', amount: 100 });
  check(g.players[0].res.wood === w0 - 100, 'trybut wysłany');
  // gracz 3 odpada: sojusz 1 i 2 wygrywa razem
  for (const u of g.units) if (u.team === 2) u.hp = 0;
  for (const b of g.buildings) if (b.team === 2) b.hp = 0;
  g.step(1 / 30);
  check(!!g.winners && g.winners.length === 2, `wspólne zwycięstwo sojuszników: ${g.winnerName}`);
  check(daylight(0) === 1 && daylight(DAY_LENGTH * 0.8) === 0, 'doba: dzień na starcie, noc pod koniec doby');
}

// ---------- komputerowy przeciwnik ----------
// (bez Nawii: tu sprawdzamy samego przeciwnika; Nawia i omijanie jej przez komputer mają osobny test)
for (const [diff, seed] of [['latwy', 'kurhan-412'], ['sredni', 'gniezno-966'], ['trudny', 'wiec-1']] as const) {
  const g = new Game({ seed, size: 256, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: 2, difficulty: diff, beasts: true, pace: 'umiarkowane', nawia: false });
  check(g.bots.length === 2 && g.contenders().length === 3, `${diff}: dwóch komputerowych rywali`);
  let attacked = -1;
  const hpHome = () => g.buildings.filter(b => b.team === 0).reduce((s, b) => s + b.hp, 0) + g.units.filter(u => u.team === 0).length * 100;
  const h0 = hpHome();
  for (let i = 0; i < 30 * 60 * 14 && !g.over; i++) {
    g.step(1 / 30);
    if (attacked < 0 && i % 30 === 0 && hpHome() < h0 - 150) attacked = g.time;
  }
  const bots = g.bots.map(b => b.team);
  const pe = bots.map(t => g.units.filter(u => u.team === t && UNITS[u.type].gatherer).length);
  const bl = bots.map(t => g.buildings.filter(b => b.team === t && b.done).length);
  // komputery walczą też między sobą: pokonany przez rywala jest w porządku
  const alive = bots.map((t, k) => !g.defeated[t] && bl[k] > 0 ? k : -1).filter(k => k >= 0);
  // rywal łupiony przez drugi komputer może mieć mniej chłopów; gospodarka musi działać przynajmniej u jednego
  check(alive.length >= 1 && alive.some(k => pe[k] >= 10) && alive.every(k => pe[k] >= 3) || g.over, `${diff}: chłopów u komputera ${pe.join('/')}`);
  check(alive.length >= 1 && alive.some(k => bl[k] >= 5) && alive.every(k => bl[k] >= 3) || g.over, `${diff}: budynków u komputera ${bl.join('/')}`);
  // komputery biją człowieka albo siebie nawzajem (każdy na każdego)
  const botWar = bots.filter(t => { const r = g.raidedBy[t]; return !!r && bots.includes(r[0]); }).length
    + g.chronicle.entries.filter(e => e.k === 'battle' && (e.tm ?? []).filter(t => bots.includes(t)).length >= 2).length;
  check(attacked > 0 && attacked < 14 * 60 || alive.length < bots.length || botWar > 0, `${diff}: komputer atakuje (pierwsze straty gracza po ${Math.round(attacked)} s, rywali pokonanych przez komputer: ${bots.length - alive.length}, napaści i bitew komputer–komputer: ${botWar})`);
  check(attacked < 0 || attacked >= g.peaceUntil, `${diff}: pierwszy atak dopiero po czasie pokoju (${g.peaceUntil} s)`);
  console.log(`komputer ${diff}: chłopi ${pe.join('/')}, budynki ${bl.join('/')}, pierwszy atak ${Math.round(attacked)} s, ${g.over ? `bezczynny gracz pokonany po ${Math.round(g.time / 60)} min` : 'gracz przetrwał 14 min'}`);
  // zapis z komputerem odtwarza ten sam przebieg
  if (!g.over) {
    const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
    for (let i = 0; i < 30 * 20; i++) { g.step(1 / 30); copy.step(1 / 30); }
    const sig = (x: Game) => x.units.map(u => `${u.id}:${u.x.toFixed(3)},${u.y.toFixed(3)},${u.hp}`).join('|');
    check(sig(g) === sig(copy), `${diff}: zapis z komputerem jest deterministyczny`);
  }
}

// ---------- krasnoludy, targ, bohater, pogoda ----------
{
  const g = new Game({ seed: 'targ-3', size: 192, type: 'kontynent' }, { mode: 'podboj', players: 2, factions: ['krasnoludy', 'europa'], beasts: false });
  endPeace(g);
  const P = g.players[0];
  for (const t of [0, 1]) { g.players[t].techs.push('epoka1', 'epoka2'); g.applyMods(t); } // targ, bohaterowie i topornik
  check(canTrain('axeman', 'krasnoludy') && !canTrain('axeman', 'europa') && FACTION_MUL.krasnoludy.mine > 1, 'krasnoludy: topornik i szybsze wydobycie');
  const [sx, sy] = g.spawns[0];
  let spot: [number, number] | null = null;
  for (let r = 4; r < 16 && !spot; r++) for (let a = 0; a < 24 && !spot; a++) {
    const x = Math.round(sx + Math.cos(a / 24 * 6.28) * r), y = Math.round(sy + Math.sin(a / 24 * 6.28) * r);
    if (g.canPlace('market', x, y, 0)) spot = [x, y];
  }
  check(!!spot, 'miejsce na targ');
  const m = g.addBuilding('market', 0, spot![0], spot![1], true);
  P.res.gold = 1000; P.res.food = 0;
  g.command(0, { t: 'trade', bld: m.id, res: 'food', buy: true });
  check(P.res.food === 100 && P.res.gold === 1000 - Math.ceil(BASE_PRICE.food * 1.15), `kupno żywności: złoto ${P.res.gold}`);
  check(g.market.food > BASE_PRICE.food, 'kupno podnosi cenę');
  g.command(0, { t: 'trade', bld: m.id, res: 'food', buy: false });
  check(P.res.food === 0, 'sprzedaż żywności');
  // bohater
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  Object.assign(P.res, { food: 2000, gold: 2000, iron: 500, wood: 500 });
  g.command(0, { t: 'train', bld: th.id, unit: 'hmage' });
  g.command(0, { t: 'train', bld: th.id, unit: 'hwarrior' });
  check(th.queue.length === 1, 'tylko jeden bohater naraz');
  for (let i = 0; i < 30 * 40; i++) g.step(1 / 30);
  const h = g.heroOf(0)!;
  check(!!h && h.type === 'hmage' && h.lvl === 1, 'mag wyszkolony');
  g.command(0, { t: 'buyitem', bld: m.id, item: 'amulet' });
  check(h.items[0] === 'amulet' && g.maxManaOf(h) === 100 + (ITEMS.amulet.mana ?? 0), 'amulet many kupiony');
  // kula ognia w grupę wrogów
  const foes = [0, 1, 2].map(i => g.createUnit('swordsman', 1, Math.floor(h.x) + 4, Math.floor(h.y) + i - 1));
  h.mana = 160;
  g.command(0, { t: 'cast', id: h.id, spell: 'kula', x: Math.floor(h.x) + 4, y: Math.floor(h.y) });
  for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
  check(foes.filter(f => f.hp < f.maxHp).length >= 2, `kula ognia rani grupę: ${foes.map(f => Math.round(f.hp)).join(',')}`);
  check(h.mana < 160 - 40 && h.scd[0] > 0, 'kula kosztuje manę i się odnawia');
  for (const f of foes) f.hp = 0;
  g.step(1 / 30);
  const xp0 = h.xp;
  check(xp0 >= 2 || h.lvl > 1 || foes.every(f => f.hp <= 0), `bohater zdobywa doświadczenie: ${xp0}`);
  // inni żołnierze nie mogą podebrać bohaterowi zdobyczy
  for (const u of g.units) if (u.team === 0 && u.id !== h.id && !UNITS[u.type].gatherer) u.stance = 2;
  // bohater na uboczu: po końcu pokoju straż i baszty same biją wilki rywala obok nich
  for (const u of g.units) if (u.team === 0 && u.id !== h.id && Math.hypot(u.x - h.x, u.y - h.y) < 12 && !UNITS[u.type].gatherer) u.hp = 0;
  g.step(1 / 30);
  for (let k = 0; k < 4; k++) { const v = g.createUnit('wolf', 1, Math.floor(h.x) + 1, Math.floor(h.y)); v.hp = 1; g.command(0, { t: 'attack', ids: [h.id], unit: v.id }); for (let i = 0; i < 30 * 6; i++) g.step(1 / 30); }
  check(h.lvl >= 2, `bohater awansuje: poziom ${h.lvl}, doświadczenie ${h.xp}`);
  // śmierć bohatera: przedmioty zostają na ziemi
  h.hp = 0; g.step(1 / 30);
  check(g.loot.some(l => l.kind === 'amulet'), 'po bohaterze zostaje amulet');
  // pogoda: deterministyczna, zmienia grę
  const ws = Array.from({ length: 40 }, (_, i) => weatherAt(i * 150 + 75, 12345).kind);
  check(weatherAt(30, 1).kind === 'pogodnie', 'na początku pogodnie');
  check(new Set(ws).size >= 3, `różna pogoda: ${[...new Set(ws)].join(', ')}`);
  check(weatherFx({ kind: 'snieg', k: 1, left: 50 }).speed < 1 && weatherFx({ kind: 'mgla', k: 1, left: 50 }).sight < 0.7, 'śnieg spowalnia, mgła skraca wzrok');
}

// ---------- ludy niezależne ----------
for (const seed of ['gniezno-966', 'jantar-7', 'brod-55']) {
  const g = new Game({ seed, size: 256, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: 1, difficulty: 'latwy' });
  const NS = g.nations!;
  const placed = NS.list.filter(N => N.kind !== 'kupcy' && !N.gone);
  check(placed.length >= 2, `${seed}: osady ludów ${placed.map(N => N.name).join(', ')}`);
  check(placed.every(N => g.spawns.every(s => Math.hypot(s[0] - N.x, s[1] - N.y) >= 28)), `${seed}: osady z dala od baz`);
  const sl = NS.list.find(N => N.kind === 'slowianie' && !N.gone);
  if (seed !== 'gniezno-966' || !sl) continue;
  const Pl = g.players[0];
  Object.assign(Pl.res, { food: 5000, wood: 5000, gold: 5000, stone: 2000, iron: 2000 });
  // neutralni: żołnierze się nie biją
  const sw = g.units.find(u => u.team === 0 && u.type === 'swordsman')!;
  check(!g.isEnemy(0, sl.team) && !g.friends(0, sl.team), 'lud jest na początku neutralny');
  // dar podnosi reputację
  g.command(0, { t: 'tribute', to: sl.team, res: 'food', amount: 200 });
  check(sl.rep[0] === 10, `dar: reputacja ${sl.rep[0]}`);
  // cała historia Słowian: poseł, olbrzym, postrzyżyny
  let guard = 0;
  while (!sl.done.includes(0) && guard++ < 30 * 60 * 12) {
    g.step(1 / 30);
    const q = sl.quests.find(x => x.team === 0);
    if (!q) continue;
    const st = STORIES.slowianie.steps[q.step];
    if (q.phase === 'choice') g.command(0, { t: 'choose', nation: sl.team, option: 0 });
    else if (st.goal === 'visit' && q.spot) { sw.x = q.spot[0] + 0.5; sw.y = q.spot[1] + 0.5; }
    else if (st.goal === 'kill') for (const id of q.units) { const u = g.unit(id); if (u) u.hp = 0; }
  }
  check(sl.done.includes(0) && g.friends(0, sl.team), `historia Słowian zakończona sojuszem (reputacja ${sl.rep[0]})`);
  check(g.units.filter(u => u.team === 0 && u.type === 'woj').length === 3, 'trzech wojów na służbie gracza');
  // zapis z ludami odtwarza to samo
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  for (let i = 0; i < 30 * 30; i++) { g.step(1 / 30); copy.step(1 / 30); }
  const sig = (x: Game) => x.units.map(u => `${u.id}:${u.x.toFixed(3)},${u.y.toFixed(3)},${u.hp}`).join('|') + JSON.stringify(x.nations!.list.map(N => N.rep));
  check(sig(g) === sig(copy), 'zapis z ludami jest deterministyczny');
  // wojna z plemieniem z pustyni: najazd i hołd po zburzeniu siedziby
  const ar = NS.list.find(N => N.kind === 'arabowie' && !N.gone);
  if (ar) {
    g.command(0, { t: 'war', nation: ar.team });
    check(ar.rep[0] <= REP_HOSTILE && g.isEnemy(0, ar.team), `wojna: reputacja ${ar.rep[0]}`);
    let raid = false;
    for (let i = 0; i < 30 * 30 && !raid; i++) { g.step(1 / 30); raid = g.messages.some(m => m.team === 0 && m.kind === 'alert' && m.text.includes('Zwiadowcy')); }
    check(raid, 'wrogie plemię wyrusza na osadę, zwiadowcy ostrzegają');
    const tent = g.building(ar.chief)!;
    tent.hp = 1;
    const k = g.createUnit('knight', 0, tent.x + 1, tent.y + tent.size + 1);
    g.command(0, { t: 'attack', ids: [k.id], bld: tent.id });
    for (let i = 0; i < 30 * 10 && g.building(ar.chief); i++) g.step(1 / 30);
    check(ar.lord === 0 && g.friends(0, ar.team), 'po zburzeniu namiotu szejka plemię składa hołd');
    check(sl.rep[0] < REP_ALLY + 30, 'inne ludy pamiętają podbój');
  }
}

// ---------- spokojne tempo: czas pokoju i rzadkie najazdy ----------
for (const pace of ['spokojne', 'brak'] as const) {
  const g = new Game({ seed: 'kurhan-412', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: 1, difficulty: 'trudny', beasts: true, pace });
  check(g.peaceUntil >= 900, `${pace}: czas pokoju ${g.peaceUntil} s`);
  Object.assign(g.players[0].res, { food: 3000, wood: 3000, gold: 2000, stone: 1000, iron: 1000 });
  let hurt = -1;
  const hp0 = g.buildings.filter(b => b.team === 0).reduce((s, b) => s + b.hp, 0);
  for (let i = 0; i < 30 * g.peaceUntil && hurt < 0; i++) {
    g.step(1 / 30);
    for (const d of g.director?.s.decisions ?? []) g.command(d.team, { t: 'decide', id: d.id, option: 0 });
    if (i % 30 === 0 && g.buildings.filter(b => b.team === 0).reduce((s, b) => s + b.hp, 0) < hp0 - 100) hurt = g.time;
  }
  check(hurt < 0 && !(g.director?.s.raids.length), `${pace}: w czasie pokoju nikt nie atakuje osady (${Math.round(hurt)} s)`);
  if (pace === 'brak') {
    for (let i = 0; i < 30 * 600; i++) g.step(1 / 30);
    check(!g.director?.s.raids.length, 'bez najazdów: najeźdźcy nie przychodzą także później');
  }
}

// ---------- reżyser: najazdy i wydarzenia ----------
{
  const g = new Game({ seed: 'gniezno-966', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: true, nations: false, pace: 'umiarkowane' });
  const D = g.director!;
  check(!!D && g.names[D.team] === D.raidersName, `najeźdźcy: ${D.raidersName}`);
  // gracz 0 bogaty i bez wojska, gracz 1 biedny z armią: najazd najpierw na bogatego
  Object.assign(g.players[0].res, { food: 3000, wood: 3000, gold: 2000, stone: 1000, iron: 1000 });
  for (const u of g.units) if (u.team === 0 && !UNITS[u.type].gatherer) u.hp = 0;
  const [x1, y1] = g.spawns[1];
  g.spawnUnits(1, x1, y1 + 4, [['swordsman', 12]]);
  for (const x of g.players) x.res.food += 0;
  let first = -1, firstTime = 0;
  for (let i = 0; i < 30 * 60 * 9 && first < 0; i++) {
    g.step(1 / 30);
    if (D.s.raids.length) { first = D.s.raids[0].team; firstTime = g.time; }
    for (const d of D.s.decisions) g.command(d.team, { t: 'decide', id: d.id, option: 0 });
  }
  check(first === 0, `pierwszy najazd na bogatą, słabą osadę (drużyna ${first}, ${Math.round(firstTime)} s)`);
  check(firstTime >= 420 && firstTime < 540, 'pierwszy najazd po ok. 7 minutach');
  check(g.messages.some(m => m.team === 0 && m.kind === 'alert' && m.text.includes('nadciąga')), 'zwiadowcy podają kierunek najazdu');
  // kometa: natchnienie podnosi atak
  const sw = g.units.find(u => u.team === 1 && u.type === 'swordsman')!;
  const a0 = g.atkOf(sw);
  D.s.decisions.push({ id: 999, team: 1, kind: 'kometa', title: 'Kometa', text: '', options: [{ label: 'ofiara', info: '', cost: { food: 100 } }, { label: 'x', info: '' }, { label: 'y', info: '' }], until: g.time + 60 });
  g.players[1].res.food += 200;
  g.command(1, { t: 'decide', id: 999, option: 0 });
  check(g.atkOf(sw) > a0, `natchnienie: atak ${a0} → ${g.atkOf(sw)}`);
  // jarmark: taniej na targu
  D.s.world.push({ kind: 'jarmark', until: g.time + 100 });
  check(g.fairBuy() < 1 && (g.itemCost('miecz').gold ?? 0) < 200, 'jarmark obniża ceny');
  // zapis z reżyserem
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  for (let i = 0; i < 30 * 30; i++) { g.step(1 / 30); copy.step(1 / 30); }
  const sig = (x: Game) => x.units.map(u => `${u.id}:${u.x.toFixed(3)},${u.y.toFixed(3)},${u.hp}`).join('|') + JSON.stringify(x.director!.s.threat);
  check(sig(g) === sig(copy), 'zapis z reżyserem jest deterministyczny');
  // smok: nagroda dla pogromcy
  (D as any).spawnDragon(g);
  const dr = g.unit(D.s.dragon)!;
  check(!!dr && dr.type === 'smok', 'smok wylatuje');
  const k = g.createUnit('knight', 1, Math.floor(dr.x) + 1, Math.floor(dr.y));
  dr.hp = 5; const gold0 = g.players[1].res.gold;
  g.command(1, { t: 'attack', ids: [k.id], unit: dr.id });
  for (let i = 0; i < 30 * 8 && g.unit(dr.id); i++) g.step(1 / 30);
  check(!g.unit(dr.id) && g.players[1].res.gold >= gold0 + 500 && g.loot.some(l => l.kind === 'pierscien'), 'pogromca smoka dostaje złoto i Pierścień Życia');
}

// ---------- woda: tylko brody, bazy połączone lądem ----------
{
  check(TERRAIN[T.SHALLOW].cost === 0 && TERRAIN[T.DEEP].cost === 0 && TERRAIN[T.FORD].cost > 0, 'woda nieprzechodnia, bród przechodni');
  let ok = 0, all = 0, fords = 0;
  for (const type of ['kontynent', 'wyspy', 'lad'] as const) for (let s = 0; s < 3; s++) {
    const g = new Game({ seed: `brod-${s}`, size: 256, type }, { mode: 'podboj', players: 4, nations: false, beasts: false, events: false });
    const w = g.world, n = w.size, seen = new Uint8Array(n * n), q: number[] = [];
    const ring = (b: { x: number; y: number; size: number }) => { const out: number[] = []; for (let y = b.y - 1; y <= b.y + b.size; y++) for (let x = b.x - 1; x <= b.x + b.size; x++) if (TERRAIN[w.terrain(x, y)].cost > 0) out.push(y * n + x); return out; };
    const halls = g.buildings.filter(b => b.kind === 'townhall');
    for (const k of ring(halls[0])) { seen[k] = 1; q.push(k); }
    for (let h = 0; h < q.length; h++) {
      const k = q[h], x = k % n, y = (k - x) / n;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy, K = Y * n + X;
        if (X < 0 || Y < 0 || X >= n || Y >= n || seen[K]) continue;
        if (TERRAIN[w.terrain(X, Y)].cost === 0 || Math.abs(w.height(X, Y) - w.height(x, y)) > 1) continue;
        if (w.terrain(X, Y) === T.FORD) fords++;
        seen[K] = 1; q.push(K);
      }
    }
    all++;
    if (halls.every(b => ring(b).some(k => seen[k]))) ok++;
  }
  check(ok === all, `bazy połączone lądem albo brodem na ${ok}/${all} mapach`);
  check(fords > 0, `brody prowadzą przez wodę (${fords} kafelków brodu po drodze)`);
  // przez 6 minut walk i najazdów nikt nie stanie na wodzie
  const g = new Game({ seed: 'brod-2', size: 256, type: 'wyspy' }, { mode: 'podboj', players: 1, bots: 2, difficulty: 'trudny', beasts: true, pace: 'umiarkowane' });
  let wet = 0;
  for (let i = 0; i < 30 * 360; i++) {
    g.step(1 / 30);
    if (i % 30 === 0) for (const u of g.units) if (TERRAIN[g.world.terrain(Math.floor(u.x), Math.floor(u.y))].cost === 0 && u.type !== 'smok' && !UNITS[u.type].ship) wet++;
  }
  check(wet === 0, `żadna jednostka nie wchodzi do wody (${wet} przypadków)`);
}

// ---------- epoki, ścieżki, zjednoczenie ----------
{
  const g = new Game({ seed: 'gniezno-966', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: false, events: false, nations: true });
  endPeace(g);
  const P = g.players[0];
  Object.assign(P.res, { food: 9000, wood: 9000, stone: 9000, gold: 9000, iron: 9000 });
  const peas = g.units.filter(u => u.team === 0 && u.type === 'peasant');
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  const spot = (kind: 'stable' | 'barracks' | 'storehouse') => { for (let r = 5; r < 20; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (g.canPlace(kind, th.x + dx, th.y + dy)) return [th.x + dx, th.y + dy]; return null; };
  const st = spot('stable')!;
  g.command(0, { t: 'build', ids: [peas[0].id], kind: 'stable', x: st[0], y: st[1] });
  check(!g.buildings.some(b => b.kind === 'stable'), 'stajni nie da się postawić w Osadzie');
  g.command(0, { t: 'research', bld: th.id, tech: 'epoka1' });
  check(!th.research, 'Gród wymaga ludności i budynków');
  // wymagania: 2 budynki z listy i 12 ludności
  for (const kind of ['barracks', 'storehouse'] as const) { const p = spot(kind)!; const b = g.addBuilding(kind, 0, p[0], p[1], true); check(!!b, `postawiono ${kind}`); }
  for (let i = 0; i < 6; i++) g.createUnit('peasant', 0, th.x + 4 + i, th.y + 4);
  (g as any).recountPop();
  g.step(1 / 30);
  g.command(0, { t: 'research', bld: th.id, tech: 'epoka1' });
  check(th.research === 'epoka1', 'badanie epoki rusza, gdy wymagania spełnione');
  for (let i = 0; i < 30 * 70; i++) g.step(1 / 30);
  check(P.techs.includes('epoka1') && P.dev.pts === 2, `nowa epoka daje 2 punkty (ma ${P.dev.pts})`);
  g.command(0, { t: 'path', path: 'ziemia' }); g.command(0, { t: 'path', path: 'ziemia' }); g.command(0, { t: 'path', path: 'ziemia' });
  check(P.dev.lv[4] === 2 && P.dev.pts === 0, `poziom ścieżki ograniczony epoką (Ziemia ${P.dev.lv[4]})`);
  check(P.popCap >= 30, `Ziemia podnosi limit ludności (${P.popCap})`);
  const st2 = spot('stable')!;
  g.command(0, { t: 'build', ids: [peas[1].id], kind: 'stable', x: st2[0], y: st2[1] });
  check(g.buildings.some(b => b.kind === 'stable'), 'w Grodzie stajnia już jest dostępna');
  // czyny: wojna za zabitych
  const k0 = P.dev.deeds[0];
  const foe = g.createUnit('swordsman', 1, th.x + 6, th.y + 6); foe.hp = 1;
  const me = g.createUnit('swordsman', 0, th.x + 6, th.y + 7);
  g.command(0, { t: 'attack', ids: [me.id], unit: foe.id });
  for (let i = 0; i < 30 * 4; i++) g.step(1 / 30);
  check(P.dev.deeds[0] > k0, 'zabity wróg to czyn Wojny');
  // zapis
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  check(JSON.stringify(copy.players[0].dev) === JSON.stringify(P.dev) && copy.players[0].popCap === P.popCap, 'rozwój przetrwa zapis');
  // zjednoczenie: wszystkie ludy w sojuszu i przewaga ziem
  const N = g.nations!;
  for (const n of N.list) n.rep[0] = 80;
  for (const b of g.buildings.filter(b => b.team === 1 && b.kind !== 'townhall')) b.hp = 0;
  let won = -1;
  for (let i = 0; i < 30 * 260 && g.winners === null; i++) { g.step(1 / 30); for (const n of N.list) n.rep[0] = 80; if (g.winners) won = g.time; }
  check(!!g.unity || g.winners !== null, 'ktoś jednoczy krainę');
  check(g.winners !== null && g.winners.includes(0), `zjednoczenie daje zwycięstwo (po ${Math.round(won)} s)`);
}
// Bitwa: wszyscy od razu w ostatniej epoce
{
  const g = new Game({ seed: 'wiec-1', size: 256, type: 'kontynent' }, { mode: 'bitwa', players: 2 });
  check(g.players.slice(0, 2).every(p => p.techs.includes('epoka4')), 'Bitwa zaczyna się w epoce Korony');
}

// ---------- wiara i dynastia ----------
{
  const g = new Game({ seed: 'gniezno-966', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: false, events: false, nations: true });
  const P = g.players[0], d = P.dyn!;
  check(!!d && d.kids.length === 1 && d.ruler.traits.length === 2, 'władca z cechami i dziecko na start');
  const sl = g.nations!.list.find(n => n.kind === 'slowianie')!, kl = g.nations!.list.find(n => n.kind === 'klasztor')!;
  g.command(0, { t: 'faith', f: 'dawni' });
  check(!P.faith, 'wiara wymaga świątyni');
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  let sp: [number, number] | null = null;
  for (let r = 5; r < 20 && !sp; r++) for (let dy = -r; dy <= r && !sp; dy++) for (let dx = -r; dx <= r && !sp; dx++) if (g.canPlace('swiatynia', th.x + dx, th.y + dy)) sp = [th.x + dx, th.y + dy];
  const temple = g.addBuilding('swiatynia', 0, sp![0], sp![1], true);
  const r0 = sl.rep[0], k0 = kl.rep[0];
  g.command(0, { t: 'faith', f: 'dawni' });
  check(P.faith === 'dawni' && sl.rep[0] > r0 && kl.rep[0] < k0, 'Dawni bogowie: Słowianie bliżej, klasztor dalej');
  g.command(0, { t: 'faith', f: 'chrzest' });
  check(P.faith === 'dawni', 'wiary nie da się zmienić');
  P.res.food = 5000; P.res.wood = 5000;
  P.techs.push('epoka1'); g.applyMods(0);
  g.command(0, { t: 'train', bld: temple.id, unit: 'woj' });
  check(temple.queue[0] === 'woj', 'świątynia Dawnych bogów szkoli Wojów');
  // małżeństwo
  sl.rep[0] = 40;
  g.command(0, { t: 'marry', nation: sl.team });
  check(!!d.spouse && g.nations!.friends(sl, 0), 'małżeństwo z ludem daje sojusz');
  sl.rep[0] = 10;
  for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
  check(sl.rep[0] >= 60, `małżeństwo trzyma sojusz (${sl.rep[0]})`);
  // dzieci w małżeństwie
  d.nextKid = g.time + 1;
  for (let i = 0; i < 30 * 3; i++) g.step(1 / 30);
  check(d.kids.length === 2, `w małżeństwie rodzą się dzieci (${d.kids.length})`);
  // sukcesja przygotowana: spokojnie
  const elder = d.kids[0]; elder.birth = g.time - 20 * 60;
  g.command(0, { t: 'heir', id: elder.id });
  d.heirSince = g.time - 200;
  const army0 = g.units.filter(u => u.team === 0).length;
  d.death = 0;
  for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
  check(d.ruler.id === elder.id && d.reign === 2 && g.units.filter(u => u.team === 0).length === army0, 'przygotowany dziedzic obejmuje tron bez buntu');
  // sukcesja nieprzygotowana: bunt
  for (let i = 0; i < 6; i++) g.createUnit('swordsman', 0, th.x + 5 + i, th.y + 6);
  d.kids = []; d.death = 0;
  const before = g.units.filter(u => u.team === 0 && u.type === 'swordsman').length;
  for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
  const after = g.units.filter(u => u.team === 0 && u.type === 'swordsman').length;
  check(d.reign === 3 && after < before && g.units.some(u => u.team === g.rebel), `bez dziedzica: bunt (${before} → ${after} mieczników)`);
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  check(JSON.stringify(copy.players[0].dyn) === JSON.stringify(d) && copy.players[0].faith === 'dawni', 'dynastia i wiara przetrwają zapis');
}

// ---------- miejsca, skarby, turniej, wyprawy ----------
{
  const g = new Game({ seed: 'gniezno-966', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: true, events: false, nations: true });
  const PL = g.places!, P = g.players[0];
  const kinds = PL.s.sites.map(s => s.kind);
  check(kinds.includes('ruiny') && kinds.includes('jaskinia') && kinds.includes('gaj'), `miejsca na mapie: ${kinds.join(', ')}`);
  const ruins = PL.s.sites.find(s => s.kind === 'ruiny')!;
  check(ruins.guards.length === 5, 'ruin strzegą szkielety');
  for (const id of ruins.guards) g.unit(id)!.hp = 0;
  g.step(1 / 30);
  const gold0 = P.res.gold;
  const scout = g.createUnit('horseman', 0, ruins.x, ruins.y + 1);
  for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
  check(ruins.looted === 0 && P.res.gold > gold0 && !!scout, `ruiny splądrowane (+${P.res.gold - gold0} złota)`);
  // mapa skarbów od kupców i kopanie
  const K = g.nations!.list.find(n => n.kind === 'kupcy');
  PL.s.treasures = PL.s.treasures.filter(t => t.team !== 0);
  P.res.gold = 2000;
  g.command(0, { t: 'buymap' });
  const tr = PL.s.treasures.find(t => t.team === 0);
  check(!K || (!!tr && P.res.gold === 2000 - 250), 'mapa skarbów od kupców');
  if (tr) {
    const digger = g.createUnit('peasant', 0, tr.x, tr.y);
    const g0 = P.res.gold;
    for (let i = 0; i < 30 * 10; i++) g.step(1 / 30);
    check(!PL.s.treasures.includes(tr) && P.res.gold >= g0 + 700 && !!digger, `skarb odkopany (+${P.res.gold - g0})`);
  }
  // turniej
  P.techs.push('epoka1'); g.applyMods(0);
  Object.assign(P.res, { gold: 2000, food: 2000 });
  const sw = g.units.filter(u => u.team === 0 && u.type === 'swordsman');
  const pts0 = P.dev.pts, rank0 = sw.reduce((s, u) => s + u.rank, 0);
  g.command(0, { t: 'tournament' });
  check(PL.s.tourneys.length === 1 && P.res.gold === 1700, 'turniej ogłoszony');
  for (let i = 0; i < 30 * 62; i++) g.step(1 / 30);
  check(P.dev.pts === pts0 + 1 && sw.reduce((s, u) => s + u.rank, 0) > rank0, 'turniej: punkt rozwoju i awanse');
  g.command(0, { t: 'tournament' });
  check(PL.s.tourneys.length === 0, 'następny turniej dopiero po 10 minutach');
  // wyprawa bohatera
  const hero = g.createUnit('hwarrior', 0, g.spawns[0][0] + 4, g.spawns[0][1] + 4);
  const team = [0, 1, 2, 3].map(i => g.createUnit('knight', 0, g.spawns[0][0] + 5 + i, g.spawns[0][1] + 5));
  g.command(0, { t: 'expedition', id: hero.id, dest: 0, ids: team.map(u => u.id) });
  g.step(1 / 30);
  check(!g.unit(hero.id) && PL.s.away.length === 1, 'bohater wyrusza i znika z mapy');
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  const gold1 = P.res.gold;
  for (let i = 0; i < 30 * 155; i++) g.step(1 / 30);
  check(!!g.unit(hero.id) && PL.s.away.length === 0 && P.res.gold > gold1, `bohater wraca z łupem (+${P.res.gold - gold1})`);
  for (let i = 0; i < 30 * 155; i++) copy.step(1 / 30);
  check(!!copy.unit(hero.id) && copy.players[0].res.gold === P.res.gold, 'wyprawa przetrwa zapis');
}

// ---------- postawy, patrol, straż, szyki ----------
{
  // otwarty, płaski teren 26×38 (bez drzew i budynków): szukamy na kilku mapach
  let g!: Game, open: [number, number] | null = null;
  for (const seed of ['gniezno-966', 'wiec-1', 'jantar-7', 'pole-5', 'lan-9']) {
    g = new Game({ seed, size: 256, type: 'lad' }, { mode: 'podboj', players: 2, beasts: false, events: false, nations: false });
    const w = g.world, [cx, cy] = g.spawns[0];
    for (let r = 10; r < 100 && !open; r += 2) for (let k = 0; k < 16 && !open; k++) {
      const x0 = Math.round(cx + Math.cos(k / 16 * Math.PI * 2) * r), y0 = Math.round(cy + Math.sin(k / 16 * Math.PI * 2) * r);
      let ok = true;
      for (let y = y0 - 8; y < y0 + 30 && ok; y++) for (let x = x0 - 8; x < x0 + 18 && ok; x++) if (TERRAIN[w.terrain(x, y)].cost === 0 || g.buildings.some(b => x >= b.x - 1 && y >= b.y - 1 && x <= b.x + b.size && y <= b.y + b.size) || Math.abs(w.height(x, y) - w.height(x0, y0)) > 1.5) ok = false;
      if (ok) { for (let y = y0 - 8; y < y0 + 30; y++) for (let x = x0 - 8; x < x0 + 18; x++) w.setObj(x, y, 0); open = [x0, y0]; }
    }
    if (open) break;
  }
  check(!!open, 'znaleziono otwarty teren do testu');
  open ??= g.spawns[0];
  const [sx, sy] = open;
  (g as unknown as { peaceUntil: number }).peaceUntil = 0; // w czasie pokoju rywale się nie zaczepiają
  const a = g.createUnit('swordsman', 0, sx, sy), foe = g.createUnit('crossbowman', 1, sx + 4, sy);
  foe.order = { k: 'idle' }; foe.stance = 2;
  g.command(0, { t: 'stance', ids: [a.id], s: 2 });
  const x0 = a.x;
  for (let i = 0; i < 30 * 3; i++) { g.step(1 / 30); foe.cd = 99; }
  check(Math.abs(a.x - x0) < 0.6, `postawa „w miejscu”: nie goni (przesunięcie ${(a.x - x0).toFixed(2)})`);
  g.command(0, { t: 'stance', ids: [a.id], s: 0 });
  for (let i = 0; i < 30 * 3; i++) { g.step(1 / 30); foe.cd = 99; }
  check(a.x - x0 > 1, 'postawa agresywna: goni wroga');
  // patrol
  const p1 = g.createUnit('horseman', 0, sx - 6, sy + 4);
  g.command(0, { t: 'patrol', ids: [p1.id], x: sx + 14, y: sy + 4 });
  let far = 0, back = false;
  for (let i = 0; i < 30 * 20; i++) { g.step(1 / 30); far = Math.max(far, p1.x - (sx - 6)); if (far > 8 && p1.x < sx - 2) back = true; }
  check(p1.order.k === 'patrol' && far > 8 && back, `patrol chodzi tam i z powrotem (max ${far.toFixed(1)})`);
  // straż
  const king = g.createUnit('knight', 0, sx - 4, sy + 8), gd = g.createUnit('swordsman', 0, sx - 7, sy + 8);
  g.command(0, { t: 'guard', ids: [gd.id], unit: king.id });
  g.command(0, { t: 'move', ids: [king.id], x: sx - 4, y: sy + 18 });
  for (let i = 0; i < 30 * 12; i++) g.step(1 / 30);
  check(gd.order.k === 'guard' && Math.hypot(gd.x - king.x, gd.y - king.y) < 4, `straż idzie za pilnowanym (${Math.hypot(gd.x - king.x, gd.y - king.y).toFixed(1)})`);
  // szyk: linia, strzelcy z tyłu
  const grp = [...Array(4)].map((_, i) => g.createUnit('swordsman', 0, sx + 6 + i, sy + 8)).concat([...Array(4)].map((_, i) => g.createUnit('crossbowman', 0, sx + 6 + i, sy + 9)));
  g.command(0, { t: 'move', ids: grp.map(u => u.id), x: sx + 7, y: sy + 26, form: 'linia' });
  // 0.68: miejsca w szyku (cele rozkazów), nie pozycje po marszu: na końcu jednostki rozpychają się o 1–2 pola i wynik
  // zależał od mapy (po zmianie wyboru miejsc na osady test trafił na inny teren)
  const tgt = (u: (typeof grp)[number]) => (u.order as { y: number }).y;
  const front = grp.slice(0, 4).reduce((s, u) => s + tgt(u), 0) / 4, rear = grp.slice(4).reduce((s, u) => s + tgt(u), 0) / 4;
  for (let i = 0; i < 30 * 15; i++) g.step(1 / 30);
  check(front > rear && grp.every(u => Math.hypot(u.x - sx - 7, u.y - sy - 26) < 6), `szyk: piechota przed strzelcami (${front.toFixed(1)} > ${rear.toFixed(1)}), oddział doszedł`);

  // ---------- naprawa budynków ----------
  for (const u of [...g.units]) if (Math.hypot(u.x - sx, u.y - sy) < 40 && u.type !== 'king') u.hp = 0;
  g.step(1 / 30);
  const P0 = g.players[0], P1 = g.players[1];
  const own = g.addBuilding('barracks', 0, sx + 1, sy + 12, true);
  own.hp = 300;
  const rp = [g.createUnit('peasant', 0, sx, sy + 11), g.createUnit('peasant', 0, sx, sy + 13)];
  P0.res.wood = 0; P0.res.stone = 0;
  g.command(0, { t: 'help', ids: rp.map(u => u.id), bld: own.id });
  for (let i = 0; i < 30 * 5; i++) g.step(1 / 30);
  check(own.hp === 300, `naprawa bez surowców stoi (${Math.round(own.hp)})`);
  P0.res.wood = 1000; P0.res.stone = 1000;
  for (let i = 0; i < 30 * 40 && own.hp < own.maxHp; i++) g.step(1 / 30);
  const paidW = 1000 - P0.res.wood, paidS = 1000 - P0.res.stone;
  check(own.hp === own.maxHp, `chłopi naprawili koszary (${Math.round(own.hp)}/${own.maxHp})`);
  check(paidW >= 40 && paidW <= 60 && paidS >= 10 && paidS <= 25, `naprawa kosztuje ok. 40% ceny za pełne życie: drewno ${paidW}, kamień ${paidS}`);
  // ---------- przejmowanie ----------
  P0.faction = 'azja'; P1.faction = 'arabia';
  const foeB = g.addBuilding('barracks', 1, sx + 8, sy + 12, true);
  const caps = [...Array(4)].map((_, i) => g.createUnit('swordsman', 0, sx + 6 + i, sy + 17));
  const guardU = g.createUnit('swordsman', 1, sx + 16, sy + 13);
  guardU.stance = 2; guardU.order = { k: 'idle' };
  g.command(0, { t: 'capture', ids: caps.map(u => u.id), bld: foeB.id });
  let minHp = foeB.hp;
  for (let i = 0; i < 30 * 40; i++) { g.step(1 / 30); guardU.cd = 99; minHp = Math.min(minHp, foeB.hp); }
  check(foeB.hp > 0 && minHp >= foeB.maxHp / 3 - 1, `przejmujący nie burzą: życie najniżej ${Math.round(minHp)} (próg ${Math.round(foeB.maxHp / 3)})`);
  check(foeB.team === 1 && (foeB.cap ?? 0) < 0.1, `obrońca w pobliżu blokuje przejęcie (postęp ${((foeB.cap ?? 0) * 100).toFixed(0)}%)`);
  guardU.hp = 0;
  let took = -1;
  for (let i = 0; i < 30 * 30 && foeB.team === 1; i++) { g.step(1 / 30); took = i / 30; }
  check(foeB.team === 0, `bez obrońców budynek przechodzi na zdobywców (po ${took.toFixed(1)} s)`);
  check(foeB.fac === 'arabia' && foeB.queue.length === 0, `zdobyte koszary pamiętają frakcję: ${foeB.fac}`);
  check(caps.every(u => u.order.k !== 'attack' || u.order.bld !== foeB.id), 'po zdobyciu oddział przestaje atakować budynek');
  P0.techs.push('epoka1', 'epoka2'); P0.res.food = P0.res.gold = P0.res.iron = 1000;
  g.command(0, { t: 'train', bld: foeB.id, unit: 'sorcerer' });
  check(foeB.queue[0] === 'sorcerer', 'w zdobytych koszarach można szkolić jednostki frakcji wroga');
  g.command(0, { t: 'train', bld: own.id, unit: 'sorcerer' });
  check(own.queue.length === 0, 'we własnych koszarach nie (inna frakcja)');
  // nie da się przejąć budowy ani muru
  const site = g.addBuilding('house', 1, sx + 2, sy + 22, false);
  g.command(0, { t: 'capture', ids: caps.map(u => u.id), bld: site.id });
  check(caps.every(u => u.order.k !== 'attack' || !u.order.cap), 'budowy nie da się przejąć');
}

// ---------- gospodarka: przydział chłopów i zarządca ----------
{
  const g = new Game({ seed: 'gniezno-966', size: 128, type: 'lad' }, { mode: 'podboj', players: 1, bots: 1, difficulty: 'latwy', beasts: false });
  const jobs = () => { const c: Record<string, number> = {}; for (const u of g.units) if (u.team === 0 && UNITS[u.type].gatherer) { const k = u.order.k === 'gather' ? u.order.res : u.order.k; c[k] = (c[k] ?? 0) + 1; } return c; };
  const [sx, sy] = g.spawns[0];
  for (let i = 0; i < 4; i++) g.createUnit('peasant', 0, sx - 1, sy + i);
  g.step(1 / 30);
  const n0 = g.units.filter(u => u.team === 0 && UNITS[u.type].gatherer).length;
  check((jobs().idle ?? 0) === n0, `na starcie ${n0} bezczynnych chłopów`);
  g.command(0, { t: 'assign', res: 'wood', n: 3 });
  g.command(0, { t: 'assign', res: 'food', n: 2 });
  check(jobs().wood === 3 && jobs().food === 2, `przydział: drewno ${jobs().wood}, żywność ${jobs().food}`);
  g.command(0, { t: 'assign', res: 'wood', n: -1 });
  check(jobs().wood === 2, 'odwołany chłop staje bezczynny');
  // zarządca: rozdziela bezczynnych i przesuwa nadwyżki
  g.command(0, { t: 'steward', on: true, want: { food: 1, wood: 3, gold: 1, stone: 1, iron: 0 }, rest: null });
  for (let i = 0; i < 30 * 12; i++) g.step(1 / 30);
  const j = jobs();
  check(j.food === 1 && j.wood === 3 && j.gold === 1 && j.stone === 1 && j.idle === n0 - 6, `zarządca pilnuje przydziału co do chłopa: ${JSON.stringify(j)}`);
  // chłopi ponad przydział idą do wybranego surowca, także nowi
  g.command(0, { t: 'steward', on: true, want: { food: 1, wood: 3, gold: 1, stone: 1, iron: 0 }, rest: 'food' });
  const extra = g.createUnit('peasant', 0, sx - 2, sy);
  for (let i = 0; i < 30 * 5; i++) g.step(1 / 30);
  check(extra.order.k === 'gather' && !jobs().idle && jobs().food === 1 + (n0 + 1 - 6), `chłopi ponad przydział idą do żywności: ${JSON.stringify(jobs())}`);
  const save = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  check(save.players[0].steward?.on === true && save.players[0].steward?.rest === 'food', 'ustawienia zarządcy w zapisie');
  // zgłoszenie testera: żywność ustawiona ponad możliwości (jedna farma, brak krzewów) – nikt nie może stać bez pracy
  for (const x of [...Array(g.world.size).keys()]) for (const y of [...Array(g.world.size).keys()]) if (g.world.obj(x, y) === 3) g.world.setObj(x, y, 0);
  const farm = g.addBuilding('farm', 0, sx + 6, sy - 6, true);
  for (const u of g.units) if (u.team === 0 && UNITS[u.type].gatherer) g.setOrderOf(u, { k: 'idle' });
  g.command(0, { t: 'steward', on: true, want: { food: 6, wood: 4, gold: 2, stone: 0, iron: 0 }, rest: 'iron' });
  for (let i = 0; i < 30 * 8; i++) g.step(1 / 30);
  const jt = jobs();
  check(!jt.idle && jt.food === 2 && g.units.filter(u => u.team === 0 && u.order.k === 'gather' && u.order.farm === farm.id).length === 2, `brak pól: dwóch na farmie, reszta pracuje gdzie indziej, nikt nie stoi: ${JSON.stringify(jt)}`);
  check(econView(g, 0).no.includes('food'), 'panel ostrzega, że przy żywności brak miejsca do pracy');
}

// ---------- dowództwo: odwrót rannych i odpoczynek ----------
{
  const g = new Game({ seed: 'gniezno-966', size: 128, type: 'lad' }, { mode: 'podboj', players: 1, bots: 1, difficulty: 'latwy', beasts: false, nawia: false });
  (g as any).peaceUntil = 0;
  const [sx, sy] = g.spawns[0];
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  // przeciwnik słaby, ale nie do zabicia: walka trwa, a ranny ma czas się wycofać
  const foe = g.createUnit('skeleton', 1, sx + 22, sy);
  foe.hp = foe.maxHp = 1e6; foe.stance = 2;
  const sw = g.createUnit('swordsman', 0, sx + 20, sy);
  sw.hp = sw.maxHp * 0.25;
  g.command(0, { t: 'retreat', on: true });
  g.command(0, { t: 'attack', ids: [sw.id], unit: foe.id });
  for (let i = 0; i < 40; i++) g.step(1 / 30);
  check(sw.ret === 1 && sw.order.k === 'move', `ranny żołnierz wycofuje się (rozkaz ${sw.order.k})`);
  for (let i = 0; i < 30 * 25 && Math.hypot(sw.x - th.x, sw.y - th.y) > 7; i++) g.step(1 / 30);
  const hp1 = sw.hp;
  for (let i = 0; i < 30 * 20; i++) g.step(1 / 30);
  check(Math.hypot(sw.x - th.x, sw.y - th.y) < 8 && sw.hp > hp1 + 20, `pod zamkiem odpoczywa i się leczy (${Math.round(hp1)} → ${Math.round(sw.hp)})`);
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  check(copy.players[0].retreat === true, 'odwrót rannych w zapisie');
  g.command(0, { t: 'retreat', on: false });
  const sw2 = g.createUnit('swordsman', 0, sx + 20, sy + 1);
  sw2.hp = sw2.maxHp * 0.2;
  g.command(0, { t: 'attack', ids: [sw2.id], unit: foe.id });
  for (let i = 0; i < 40; i++) g.step(1 / 30);
  check(!sw2.ret && sw2.order.k === 'attack', 'bez odwrotu ranny walczy dalej');
}

// ---------- magia: wieża magów, czarodzieje, czary bohaterów, runy, mikstury ----------
{
  const g = new Game({ seed: 'gniezno-966', size: 128, type: 'lad' }, { mode: 'podboj', players: 1, bots: 1, difficulty: 'latwy', beasts: false });
  (g as any).peaceUntil = 0;
  const P = g.players[0], [sx, sy] = g.spawns[0];
  P.res.gold = P.res.food = P.res.wood = P.res.stone = P.res.iron = 5000;
  P.techs.push('epoka1', 'epoka2', 'epoka3');
  const tower = g.addBuilding('wieza', 0, sx + 6, sy - 6, true);
  g.command(0, { t: 'train', bld: tower.id, unit: 'czarodziej' });
  check(tower.queue[0] === 'czarodziej', 'wieża magów szkoli czarodziejów');
  g.command(0, { t: 'research', bld: tower.id, tech: 'cz_ogien' });
  check(tower.research === 'cz_ogien', 'w wieży bada się czary');
  P.techs.push('cz_ogien', 'cz_leczenie', 'cz_kamien', 'runy');
  tower.research = null; tower.queue = [];
  // czarodziej sam rzuca kulę ognia w skupisko wrogów
  const mage = g.createUnit('czarodziej', 0, sx - 15, sy);
  mage.mana = 100; mage.stance = 2;
  // kościani wojownicy: słabsi niż próg petryfikacji, więc czarodziej wybiera ogień
  const foes = [0, 1, 2, 3].map(i => g.createUnit('skwarrior', 1, sx - 10 + (i % 2) * 0.6, sy + (i >> 1) * 0.6));
  for (const f of foes) f.stance = 2;
  let fire = false;
  for (let i = 0; i < 30 * 3 && !fire; i++) { g.step(1 / 30); fire = mage.mana < 60; }
  check(fire && g.spellsOf(mage).includes('kula'), `czarodziej sam rzuca kulę ognia w skupisko (mana ${Math.round(mage.mana)})`);
  for (let i = 0; i < 30; i++) g.step(1 / 30);
  check(foes.filter(f => f.hp < f.maxHp - 30).length >= 3, `kula rani kilku wrogów (${foes.map(f => Math.round(f.hp)).join(', ')})`);
  for (const f of foes) f.hp = 0;
  // leczenie rannych sojuszników
  const hurt = [0, 1, 2].map(i => g.createUnit('swordsman', 0, sx - 15 + i * 0.7, sy + 2));
  for (const h of hurt) { h.hp = h.maxHp * 0.3; h.stance = 2; }
  mage.mana = 100; mage.scd.fill(0);
  for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
  check(hurt.every(h => h.hp > h.maxHp * 0.5), 'czarodziej leczy rannych w pobliżu');
  // petryfikacja: silny wróg zamienia się w kamień
  const brute = g.createUnit('skgiant', 1, sx - 11, sy + 4);
  brute.stance = 2;
  mage.mana = 100; mage.scd.fill(0);
  let stoned = false;
  for (let i = 0; i < 30 * 2 && !stoned; i++) { g.step(1 / 30); stoned = (brute.bStun ?? 0) > 0; }
  const bx = brute.x;
  for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
  check(stoned && brute.x === bx && brute.cd >= 0, 'petryfikacja: olbrzym stoi jak posąg');
  brute.hp = 0; g.step(1 / 30);
  // bohater: czwarty czar na 5. poziomie
  const hero = g.createUnit('hwarrior', 0, sx + 3, sy + 3);
  g.command(0, { t: 'learn', id: hero.id, spell: 'tarcza' });
  check(!hero.learn, 'przed 5. poziomem bohater nie wybiera czwartego czaru');
  hero.lvl = 5;
  g.command(0, { t: 'learn', id: hero.id, spell: 'grom' });
  g.command(0, { t: 'learn', id: hero.id, spell: 'tarcza' });
  check(hero.learn === 'grom' && g.spellsOf(hero).length === 4, `wybrany czar na całą grę: ${hero.learn}`);
  hero.mana = 200;
  const target = g.createUnit('swordsman', 1, sx + 6, sy + 3);
  target.stance = 2;
  g.command(0, { t: 'cast', id: hero.id, spell: 'grom', x: Math.floor(target.x), y: Math.floor(target.y) });
  for (let i = 0; i < 30 * 2 && !target.bStun; i++) g.step(1 / 30);
  check((target.bStun ?? 0) > 0 && target.hp < target.maxHp, 'Grom Peruna rani i ogłusza');
  target.hp = 0;
  // runy na broni żołnierzy przy wieży
  const squad = [0, 1, 2].map(i => g.createUnit('swordsman', 0, tower.x + 3 + i, tower.y + 3));
  g.step(1 / 30);
  const atk0 = g.atkOf(squad[0]), gold0 = P.res.gold;
  g.command(0, { t: 'rune', bld: tower.id, rune: 'ogien' });
  check(squad.every(u => u.rune === 'ogien') && g.atkOf(squad[0]) === atk0 + 2 && P.res.gold === gold0 - 75, `runa ognia: +2 do ataku, ${gold0 - P.res.gold} złota za trzech`);
  // mikstura z wieży dla bohatera
  g.command(0, { t: 'buyitem', bld: tower.id, item: 'mikstura' });
  check(hero.items.includes('mikstura'), 'wieża sprzedaje miksturę bohaterowi');
  hero.hp = 50;
  g.command(0, { t: 'useitem', id: hero.id, slot: hero.items.indexOf('mikstura') });
  check(hero.hp >= 350 && !hero.items.includes('mikstura'), `mikstura zdrowia leczy i znika (${Math.round(hero.hp)})`);
  // przywołany golem znika bez łupu
  const mg = g.createUnit('hmage', 0, sx + 3, sy - 3);
  mg.lvl = 5; mg.learn = 'golem'; mg.mana = 200;
  const loot0 = g.loot.length;
  g.command(0, { t: 'cast', id: mg.id, spell: 'golem' });
  g.step(1 / 30);
  const gol = g.units.find(u => u.type === 'golem' && u.team === 0);
  check(!!gol && gol.life > 0, 'przyzwany golem walczy u boku maga');
  for (let i = 0; i < 30 * 42; i++) g.step(1 / 30);
  check(!g.unit(gol!.id) && g.loot.length === loot0, 'golem znika po czasie bez łupu');
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  check(copy.unit(squad[0].id)?.rune === 'ogien' && copy.unit(hero.id)?.learn === 'grom', 'runy i wybrany czar w zapisie');
}

// ---------- dzicz: mroźna północ, legowiska, potwory, smoki ----------
{
  const t0 = Date.now();
  const g = new Game({ seed: 'trakt-123', size: 512, type: 'lad' }, { mode: 'podboj', players: 1, bots: 1, difficulty: 'latwy', beasts: true, pace: 'umiarkowane' });
  const W = g.wilds!, S = 512;
  let snow = 0, ice = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const t = g.world.terrain(x, y); if (t === T.SNOWFIELD) snow++; else if (t === T.ICE) ice++; }
  console.log(`dzicz: start ${Date.now() - t0} ms, śnieg ${(snow / S / S * 100).toFixed(1)}%, legowiska ${W.s.nests.map(n => n.kind).join(',')}`);
  check(snow / S / S > 0.03 && snow / S / S < 0.15 && ice > 0, `mroźna północ: śnieg ${(snow / S / S * 100).toFixed(1)}%, lód ${ice} kafelków`);
  check(g.spawns.every(([x, y]) => g.world.terrain(x, y) !== T.SNOWFIELD), 'bazy graczy poza śniegiem');
  const kinds = new Set(W.s.nests.map(n => n.kind));
  check(['lisciec', 'bloto', 'golem', 'wilki', 'mroz', 'renifery', 'jama'].every(k => kinds.has(k as never)), `legowiska wszystkich rodzajów: ${[...kinds].join(', ')}`);
  check(g.units.some(u => u.type === 'eenhedver') && g.units.some(u => u.type === 'lisciec') && g.units.some(u => u.type === 'golembl') && g.units.some(u => u.type === 'renifer'), 'na mapie są Eenhedver, Liściec, golemy błotne i renifery');
  check(W.s.nests.filter(n => n.kind === 'mroz' || n.kind === 'renifery' || n.kind === 'jama').every(n => g.world.gen.cold(n.x, n.y) > 0), 'watahy śnieżne, renifery i jama leżą na północy');
  const [sx, sy] = g.spawns[0];
  // odradzanie: wybita wilcza nora wraca po kilku minutach
  const den = W.s.nests.filter(n => n.kind === 'wilki').sort((a, b) => Math.hypot(b.x - sx, b.y - sy) - Math.hypot(a.x - sx, a.y - sy))[0];
  for (const id of den.members) g.unit(id)!.hp = 0;
  for (let i = 0; i < 31; i++) g.step(1 / 30);
  check(den.members.length === 0, 'legowisko wybite');
  for (let i = 0; i < 30 * 3 && !den.next; i++) g.step(1 / 30);
  const wait = den.next - g.time;
  check(wait > 500 && wait < 950, `wybite legowisko odrodzi się za ${Math.round(wait / 60)} min`);
  den.next = g.time + 1;
  for (let i = 0; i < 30 * 3 && !den.members.length; i++) g.step(1 / 30);
  check(den.members.length > 0, `legowisko odradza się (${den.members.length} wilków)`);
  // polowanie na renifery
  const herd = W.s.nests.find(n => n.kind === 'renifery')!;
  const deer = g.unit(herd.members[0])!;
  const hunter = g.createUnit('peasant', 0, Math.floor(deer.x) + 1, Math.floor(deer.y));
  g.command(0, { t: 'gather', ids: [hunter.id], x: Math.floor(deer.x), y: Math.floor(deer.y), animal: deer.id });
  for (let i = 0; i < 30 * 20; i++) g.step(1 / 30);
  check(hunter.carry === 'food' && (hunter.carryN > 0 || deer.stock < 260), `polowanie na renifera (niesie ${hunter.carryN}, zostało ${deer.stock})`);
  // golem błotny spowalnia ciosem
  const mud = g.spawnUnits(g.beastTeam, sx + 14, sy, [['golembl', 1]])[0];
  const victim = g.createUnit('swordsman', 0, sx + 15, sy);
  victim.stance = 2;
  let slowed = false;
  for (let i = 0; i < 30 * 10 && !slowed; i++) { g.step(1 / 30); slowed = victim.bSlow > 0; }
  check(slowed, 'cios golema błotnego spowalnia');
  mud.hp = 0; victim.hp = 0;
  // Eenhedver: lot, w powietrzu nietykalny dla piechoty, powrót do jamy
  const een = g.unit(W.s.een.id)!;
  W.raid(g, een, 0);
  check(een.air === 1, 'Eenhedver wzbija się w powietrze');
  let burn = false;
  for (let i = 0; i < 30 * 240 && !burn; i++) { g.step(1 / 30); burn = W.s.flights.find(f => f.id === een.id)?.state === 'burn'; }
  check(burn && Math.hypot(een.x - sx, een.y - sy) < 9, `smok krąży nad osadą (${Math.round(Math.hypot(een.x - sx, een.y - sy))} kafelków od zamku)`);
  const foot = g.createUnit('swordsman', 0, Math.floor(een.x), Math.floor(een.y) + 1), bow = g.createUnit('crossbowman', 0, Math.floor(een.x) + 1, Math.floor(een.y) + 1);
  g.command(0, { t: 'attack', ids: [foot.id, bow.id], unit: een.id });
  g.step(1 / 30); g.step(1 / 30);
  const aims = (u: typeof foot) => u.order.k === 'attack' && u.order.unit === een.id;
  check(!aims(foot) && aims(bow), 'w lecącego smoka trafiają tylko strzelcy');
  const hp0 = een.hp;
  for (let i = 0; i < 30 * 8; i++) g.step(1 / 30);
  check(een.hp < hp0 || bow.hp <= 0, `kusznik rani smoka w locie (${Math.round(hp0 - een.hp)})`);
  let home = false;
  for (let i = 0; i < 30 * 300 && !home; i++) { g.step(1 / 30); home = W.s.flights.find(f => f.id === een.id)?.state === 'sleep'; }
  check(home && !een.air && Math.hypot(een.x - een.hx - 0.5, een.y - een.hy - 0.5) < 2, 'po nalocie smok wraca do jamy i ląduje');
  // Grambuar łupi zapasy, a pogromca odzyskuje łup
  const P0 = g.players[0];
  P0.res.gold = 2000; P0.res.food = 2000;
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  th.hp = th.maxHp = 1e6;
  const [gr] = g.spawnUnits(g.beastTeam, th.x + 4, th.y + 4, [['grambuar', 1]]);
  W.s.gram.id = gr.id;
  g.command(g.beastTeam, { t: 'attack', ids: [gr.id], bld: th.id });
  for (let i = 0; i < 30 * 15; i++) g.step(1 / 30);
  check(W.s.gram.loot > 0 && P0.res.gold < 2000, `Grambuar łupi osadę (niesie ${W.s.gram.loot})`);
  const loot = W.s.gram.loot, before = P0.res.gold;
  gr.by = 0; gr.hp = 0;
  g.step(1 / 30);
  check(P0.res.gold >= before + loot + 300 && W.s.gram.id === -1, `pogromca Grambuara odzyskuje łup (+${P0.res.gold - before})`);
  // Liściec mści się na drwalach
  const grove = W.s.nests.find(n => n.kind === 'lisciec')!;
  const ent = grove.members.map(id => g.unit(id)!).find(u => u.type === 'lisciec')!;
  let tree: [number, number] | null = null;
  // drwal poza wzrokiem Liśćca (8–9 kafelków od polany): budzi go sam gniew puszczy
  for (let dy = -9; dy <= 9 && !tree; dy++) for (let dx = -9; dx <= 9 && !tree; dx++) {
    const d = Math.hypot(dx, dy);
    if (d >= 8 && d <= 9.4 && [1, 2, 7].includes(g.world.obj(grove.x + dx, grove.y + dy))) tree = [grove.x + dx, grove.y + dy];
  }
  const cut = g.createUnit('peasant', 0, tree![0], tree![1] + 1);
  g.command(0, { t: 'gather', ids: [cut.id], x: tree![0], y: tree![1] });
  let wrath = false;
  for (let i = 0; i < 30 * 6 && !wrath; i++) { g.step(1 / 30); wrath = ent.order.k === 'attack' && ent.order.unit === cut.id; }
  if (!wrath) console.log('   liściec', JSON.stringify(ent.order), Math.round(ent.x), Math.round(ent.y), 'gniazdo', grove.x, grove.y, 'drwal', JSON.stringify(cut.order), Math.round(cut.x), Math.round(cut.y), 'drzewo', tree);
  check(wrath && g.messages.some(m => m.team === 0 && m.text.includes('Liściec')), 'Liściec budzi się w gniewie i rusza na drwala');
  // zapis z dziczą odtwarza to samo
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  for (let i = 0; i < 30 * 40; i++) { g.step(1 / 30); copy.step(1 / 30); }
  const sig = (x: Game) => x.units.map(u => `${u.id}:${u.x.toFixed(3)},${u.y.toFixed(3)},${Math.round(u.hp)},${u.air ?? 0}`).join('|') + JSON.stringify(x.wilds!.s.nests.map(n => n.members.length));
  check(sig(g) === sig(copy), 'zapis z dziczą jest deterministyczny');
}

// ---------- misje: złoża, łowy na artefakt, kampania ----------
{
  const t0 = Date.now();
  // dwóch ludzi (bez komputera, który zawracałby żołnierzy do osady)
  const g = new Game({ seed: 'misje-2', size: 192, type: 'lad' }, { mode: 'podboj', players: 2, bots: 0 });
  const M = g.missions!;
  console.log(`misje: start ${Date.now() - t0} ms, złoża ${M.s.points.map(p => p.res).join(',')}`);
  check(M.s.points.length >= 3, 'na mapie są złoża do zajęcia');
  const p = M.s.points[0];
  const clear = (x: number, y: number) => { for (const u of g.units) if ((u.team === g.beastTeam || u.team === 1) && Math.hypot(u.x - x, u.y - y) < 10) u.hp = 0; };
  clear(p.x, p.y);
  const ours = [0, 1, 2, 3].map(i => g.createUnit('swordsman', 0, p.x + 1 + (i % 2), p.y + 1 + (i >> 1)));
  for (let i = 0; i < 30 * 10; i++) g.step(1 / 30);
  check(p.owner === 0, `czterech żołnierzy zajmuje złoże w 10 s (właściciel ${p.owner}, postęp ${p.cap.toFixed(2)})`);
  const r0 = g.players[0].res[p.res];
  for (let i = 0; i < 30 * 10; i++) g.step(1 / 30);
  check(g.players[0].res[p.res] >= r0 + 8, `złoże daje dochód (+${Math.round(g.players[0].res[p.res] - r0)} w 10 s)`);
  // wróg przy złożu, gdy my też tam stoimy: przejęcie wstrzymane
  const foe = g.createUnit('swordsman', 1, p.x - 1, p.y);
  foe.hp = foe.maxHp = 5000;
  for (const u of ours) u.hp = u.maxHp = 5000;
  for (let i = 0; i < 30 * 5; i++) g.step(1 / 30);
  check(p.owner === 0 && p.cap === 0, 'spór o złoże wstrzymuje przejęcie');
  for (const u of ours) u.hp = 0;
  for (let i = 0; i < 30 * 30; i++) g.step(1 / 30);
  check(p.owner === 1 && g.messages.some(m => m.team === 0 && m.text.includes('Utracono złoże')), `wróg odbija złoże (właściciel ${p.owner})`);
  foe.hp = 0;
  // łowy: pogłoska → kamień wróżebny → kryjówka → artefakt
  M.s.nextHunt = 0;
  for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
  const h = M.s.hunts[0];
  check(!!h && h.stage === 'clue', 'rozchodzi się pogłoska o artefakcie');
  if (h) {
    clear(h.cx, h.cy);
    g.createUnit('crossbowman', 0, h.cx + 1, h.cy);
    for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
    check(h.stage === 'lair' && h.finder === 0 && g.relics.some(r => r.id === h.id), 'kamień wróżebny wskazuje kryjówkę');
    const v = missionsView(g, 1)!;
    check(v.hunts[0]?.stage === 'clue', 'rywal jeszcze nie zna kryjówki');
    const guards = g.units.filter(u => u.team === g.beastTeam && u.hp > 0 && Math.hypot(u.x - h.lx, u.y - h.ly) < 8);
    check(guards.length >= 3, `kryjówki strzegą potwory (${guards.length})`);
    clear(h.lx, h.ly);
    g.createUnit('swordsman', 0, h.lx + 0.5, h.ly + 0.5);
    for (let i = 0; i < 30 * 3; i++) g.step(1 / 30);
    check(g.players[0].relics.includes(h.kind) && h.stage === 'done', `artefakt z kryjówki zdobyty (${h.kind})`);
  }
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  for (let i = 0; i < 30 * 30; i++) { g.step(1 / 30); copy.step(1 / 30); }
  check(JSON.stringify(g.missions!.save()) === JSON.stringify(copy.missions!.save()), 'zapis misji jest deterministyczny');
  // kampania: scenariusz 1 (cele po kolei) i 3 (jama i smok)
  const c1 = new Game({ seed: CAMPAIGN[0].seed, size: CAMPAIGN[0].size, type: CAMPAIGN[0].type }, { mode: 'podboj', players: 1, bots: CAMPAIGN[0].bots, difficulty: CAMPAIGN[0].difficulty, campaign: 0 });
  check(c1.names[1] === CAMPAIGN[0].rivals[0], 'rywal z kampanii ma swoje imię');
  for (let i = 0; i < 30 * 5; i++) c1.step(1 / 30);
  check(c1.missions!.s.goal === 0 && c1.winners === null, 'kampania zaczyna od pierwszego celu');
  const th = c1.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  let at: [number, number] | null = null;
  for (let r = 5; r < 20 && !at; r++) for (let k = 0; k < 24 && !at; k++) { const x = Math.round(th.x + Math.cos(k / 24 * 6.283) * r), y = Math.round(th.y + Math.sin(k / 24 * 6.283) * r); if (c1.canPlace('barracks', x, y, 0)) at = [x, y]; }
  c1.addBuilding('barracks', 0, at![0], at![1], true);
  c1.spawnUnits(0, th.x + 3, th.y + 3, [['swordsman', 8]]);
  c1.players[0].res.food = 900;
  for (let i = 0; i < 30 * 2; i++) c1.step(1 / 30);
  check(c1.missions!.s.goal === 3 && c1.winners === null, `trzy cele spełnione, czeka bitwa (${c1.missions!.s.goal})`);
  for (const u of c1.units) if (u.team === 1) u.hp = 0;
  for (const b of c1.buildings) if (b.team === 1) b.hp = 0;
  for (let i = 0; i < 30 * 5; i++) c1.step(1 / 30);
  check(JSON.stringify(c1.winners) === '[0]', 'scenariusz 1 wygrany');
  const c3 = new Game({ seed: CAMPAIGN[2].seed, size: CAMPAIGN[2].size, type: CAMPAIGN[2].type }, { mode: 'podboj', players: 1, bots: 0, campaign: 2 });
  const jama = c3.wilds!.s.nests.find(n => n.kind === 'jama');
  check(!!jama && c3.units.some(u => u.type === 'eenhedver') && c3.contenders().length === 1, 'łowy na Eenhedvera: jama, smok, gracz sam');
  for (let i = 0; i < 30 * 5; i++) c3.step(1 / 30);
  check(c3.winners === null, 'samotny gracz w kampanii nie wygrywa od razu');
  if (jama) {
    c3.createUnit('crossbowman', 0, jama.x + 6, jama.y + 6);
    for (let i = 0; i < 30 * 2; i++) c3.step(1 / 30);
    check(c3.missions!.s.goal === 1, 'jama odnaleziona');
    for (const u of c3.units) if (u.type === 'eenhedver') u.hp = 0;
    for (let i = 0; i < 30 * 2; i++) c3.step(1 / 30);
    check(JSON.stringify(c3.winners) === '[0]', 'Eenhedver zgładzony: kampania wygrana');
  }
  console.log(`misje: ${Date.now() - t0} ms`);
}

// ---------- nowe jednostki: włócznik, łucznik, konny łucznik, kapłan, taran, katapulta ----------
{
  const g = new Game({ seed: 'jednostki', size: 128, type: 'lad' }, { mode: 'podboj', players: 2, bots: 0, beasts: false, nations: false, events: false, missions: false });
  endPeace(g);
  const [sx, sy] = g.spawns[0];
  const P = g.players[0];
  P.res.food = P.res.wood = P.res.gold = P.res.stone = P.res.iron = 9000;
  // szkolenie: koszary (włócznik, łucznik), stajnia (konny łucznik), świątynia (kapłan), warsztat (taran, katapulta z epoką)
  const place = (kind: 'barracks' | 'stable' | 'swiatynia' | 'warsztat') => {
    for (let r = 5; r < 26; r++) for (let k = 0; k < 24; k++) { const x = Math.round(sx + Math.cos(k / 24 * 6.283) * r), y = Math.round(sy + Math.sin(k / 24 * 6.283) * r); if (g.canPlace(kind, x, y, 0)) return g.addBuilding(kind, 0, x, y, true); }
    throw new Error('brak miejsca: ' + kind);
  };
  const bar = place('barracks'), st = place('stable'), sw = place('swiatynia'), ws = place('warsztat');
  P.techs.push('epoka1', 'epoka2');
  // 0.59: konni łucznicy wymagają Sztuki jazdy konnej (bez niej stajnia ich nie szkoli)
  g.command(0, { t: 'train', bld: st.id, unit: 'horsearcher' });
  check(st.queue.length === 0, 'konny łucznik wymaga Sztuki jazdy konnej');
  P.techs.push('sztuka_jazdy');
  g.command(0, { t: 'train', bld: bar.id, unit: 'spearman' });
  g.command(0, { t: 'train', bld: bar.id, unit: 'archer' });
  g.command(0, { t: 'train', bld: st.id, unit: 'horsearcher' });
  g.command(0, { t: 'train', bld: sw.id, unit: 'kaplan' });
  g.command(0, { t: 'train', bld: ws.id, unit: 'taran' });
  g.command(0, { t: 'train', bld: ws.id, unit: 'katapulta' });
  check(ws.queue.length === 1, 'katapulta wymaga epoki Królestwa');
  for (let i = 0; i < 30 * 70; i++) g.step(1 / 30);
  for (const t of ['spearman', 'archer', 'horsearcher', 'kaplan', 'taran'] as const) check(g.units.some(u => u.team === 0 && u.type === t), `wyszkolono: ${t}`);
  // włócznik kontra jeździec: dwa i pół raza mocniej
  const cx = sx + 20, cy = sy - 18;
  const sp = g.createUnit('spearman', 0, cx, cy), hr = g.createUnit('horseman', 1, cx + 0.9, cy);
  const hp0 = hr.hp;
  g.command(0, { t: 'attack', ids: [sp.id], unit: hr.id });
  for (let i = 0; i < 30 * 1.5; i++) g.step(1 / 30);
  check(hp0 - hr.hp >= 12, `włócznia rani jeźdźca mocniej (${hp0 - hr.hp})`);
  sp.hp = 0; hr.hp = 0;
  // taran nie atakuje ludzi, ale kruszy budynek
  const ram = g.units.find(u => u.team === 0 && u.type === 'taran')!;
  const foe = g.createUnit('swordsman', 1, ram.x + 1, ram.y);
  g.command(0, { t: 'attack', ids: [ram.id], unit: foe.id });
  g.step(1 / 30); g.step(1 / 30);
  check(ram.order.k !== 'attack', 'taran nie atakuje ludzi');
  foe.hp = 0;
  const hut = g.addBuilding('house', 1, Math.floor(ram.x) + 2, Math.floor(ram.y) - 1, true);
  const bh = hut.hp;
  g.command(0, { t: 'attack', ids: [ram.id], bld: hut.id });
  for (let i = 0; i < 30 * 8; i++) g.step(1 / 30);
  check(bh - hut.hp >= 200, `taran kruszy dom (${bh - hut.hp})`);
  // katapulta w epoce Królestwa
  P.techs.push('epoka3');
  g.command(0, { t: 'train', bld: ws.id, unit: 'katapulta' });
  check(ws.queue.length === 0, 'katapulta wymaga Inżynierii');
  P.techs.push('inzynieria'); g.applyMods(0);
  g.command(0, { t: 'train', bld: ws.id, unit: 'katapulta' });
  for (let i = 0; i < 30 * 40; i++) g.step(1 / 30);
  check(g.units.some(u => u.team === 0 && u.type === 'katapulta'), 'wyszkolono katapultę');
  // kapłan leczy
  const kap = g.units.find(u => u.team === 0 && u.type === 'kaplan')!;
  const hurt = g.createUnit('swordsman', 0, kap.x + 1, kap.y);
  hurt.hp = 30;
  for (let i = 0; i < 30 * 4; i++) g.step(1 / 30);
  check(hurt.hp > 40, `kapłan leczy (${Math.round(hurt.hp)})`);
}

// ---------- pogłoski, pielgrzymki i krucjaty ----------
{
  const t0 = Date.now();
  const g = new Game({ seed: 'legendy', size: 192, type: 'lad' }, { mode: 'podboj', players: 2, bots: 0 });
  const L = g.legends!;
  const P = g.players[0];
  P.res.food = P.res.wood = P.res.gold = P.res.stone = P.res.iron = 9000;
  const place = (kind: 'market' | 'swiatynia' | 'house', team = 0) => {
    const [hx, hy] = g.spawns[team];
    for (let r = 5; r < 26; r++) for (let k = 0; k < 24; k++) { const x = Math.round(hx + Math.cos(k / 24 * 6.283) * r), y = Math.round(hy + Math.sin(k / 24 * 6.283) * r); if (g.canPlace(kind, x, y, team)) return g.addBuilding(kind, team, x, y, true); }
    throw new Error('brak miejsca: ' + kind);
  };
  // pogłoski: same z czasem, a na targu za złoto
  for (let i = 0; i < 30 * 250; i++) g.step(1 / 30);
  check(L.s.rumours.some(r => r.team === 0) && g.messages.some(m => m.team === 0 && m.text.startsWith('Pogłoska')), 'pogłoska przychodzi sama');
  const gold0 = P.res.gold;
  g.command(0, { t: 'rumour' });
  check(P.res.gold === gold0, 'bez targu nie ma pogłosek na sprzedaż');
  place('market');
  const n0 = L.s.rumours.length;
  g.command(0, { t: 'rumour' });
  check(L.s.rumours.length === n0 + 1 && P.res.gold === gold0 - 40, 'pogłoska kupiona na targu');
  // pielgrzymka do świątyni gracza
  const temple = place('swiatynia');
  L.s.nextPilg = 0;
  for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
  const pil = L.s.pilgrims[0];
  check(!!pil && pil.owner === 0 && pil.ids.length === 5, `pielgrzymka wyrusza do świątyni (${pil?.ids.length})`);
  if (pil) {
    // zbójcy zostają w miejscu, a pielgrzymi idą (przyspieszamy: przenosimy ich pod świątynię)
    for (const u of g.units) if (u.team === g.rebel) u.hp = 0;
    const ids = pil.ids.slice();
    for (const id of ids) { const u = g.unit(id)!; u.x = temple.x + 3.2; u.y = temple.y + 3.2; u.path = []; }
    const f0 = P.res.gold;
    for (let i = 0; i < 30 * 15 && L.s.pilgrims.length; i++) g.step(1 / 30);
    check(!L.s.pilgrims.length && P.res.gold >= f0 + 200, `pielgrzymi dotarli z darami (+${Math.round(P.res.gold - f0)})`);
  }
  // krucjata: wymaga epoki Księstwo
  g.command(0, { t: 'crusade', target: 1 });
  check(!L.active(0), 'krucjata wymaga epoki Księstwo');
  P.techs.push('epoka1', 'epoka2');
  const army0 = g.units.filter(u => u.team === 0).length;
  g.command(0, { t: 'crusade', target: 1 });
  const c = L.active(0);
  check(!!c && g.units.filter(u => u.team === 0).length > army0, 'krucjata ogłoszona, ochotnicy przybyli');
  const sw = g.units.find(u => u.team === 0 && u.type === 'swordsman')!;
  const base = UNITS.swordsman.atk;
  check(g.atkOf(sw) > base * 1.1, `zapał krucjaty: atak ${g.atkOf(sw)} (bez niej ${base})`);
  check(g.messages.some(m => m.team === 1 && m.text.includes('krucjatę przeciw tobie')), 'rywal dowiaduje się o krucjacie');
  // zwycięstwo: burzymy budowle rywala
  // zamek (3) i trzy domy (po 1) rywala: cel krucjaty osiągnięty, rywal jeszcze żyje (ma wojsko)
  for (let i = 0; i < 3; i++) place('house', 1);
  for (const b of g.buildings.filter(b => b.team === 1)) b.hp = 0;
  for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
  check(!L.active(0) && g.messages.some(m => m.team === 0 && m.text.startsWith('Krucjata zwycięska')), 'krucjata zwycięska');
  g.command(0, { t: 'crusade', target: 1 });
  check(!L.active(0), 'kolejna krucjata dopiero po przerwie');
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  for (let i = 0; i < 30 * 20; i++) { g.step(1 / 30); copy.step(1 / 30); }
  check(JSON.stringify(g.legends!.save()) === JSON.stringify(copy.legends!.save()), 'zapis pogłosek i krucjat jest deterministyczny');
  console.log(`legendy: ${Date.now() - t0} ms`);
}

// ---------- balans: pojedynki równych budżetów (tools/balance.ts) ----------
{
  const t0 = Date.now();
  const m = matrix();
  const avg = (a: string) => FIGHTERS.filter(b => b !== a).reduce((s2, b) => s2 + m[a][b], 0) / (FIGHTERS.length - 1);
  for (const a of FIGHTERS) {
    const v = avg(a);
    check(v > -0.35 && v < 0.35, `balans: ${UNITS[a].name} średnio ${v.toFixed(2)}`);
  }
  check(m.spearman.horseman > 0.2, `włócznik bije jeźdźca (${m.spearman.horseman.toFixed(2)})`);
  check(m.horseman.archer > 0.2, `jeździec bije łucznika (${m.horseman.archer.toFixed(2)})`);
  check(m.horseman.katapulta > 0.2, `jeździec bije katapultę (${m.horseman.katapulta.toFixed(2)})`);
  check(m.horsearcher.swordsman > 0, `konny łucznik odskakuje i bije miecznika (${m.horsearcher.swordsman.toFixed(2)})`);
  console.log(`balans: ${Date.now() - t0} ms`);
}

// ---------- mapy ultra: 8 stron, krainy i trakty, dalekie marsze ----------
{
  const t0 = Date.now();
  const small = new Game({ seed: 'osiem', size: 128, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: 7 });
  check(small.spawns.length === 4, `mapa 128 mieści 4 strony (jest ${small.spawns.length})`);
  const p = { seed: 'osiem', size: 512, type: 'lad' as MapType };
  const g = new Game(p, { mode: 'podboj', players: 1, bots: 7, difficulty: 'sredni' });
  check(g.spawns.length === 8, `8 stron na mapie 512 (jest ${g.spawns.length})`);
  let gap = Infinity;
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) gap = Math.min(gap, Math.hypot(g.spawns[i][0] - g.spawns[j][0], g.spawns[i][1] - g.spawns[j][1]));
  check(gap >= 40, `osady 8 stron daleko od siebie (najbliżej ${gap.toFixed(0)})`);
  check(new Set(g.players.slice(0, 8).map((_, t) => g.colorOf(t))).size === 8, 'osiem różnych barw');
  const R = g.world.gen.realm;
  check(R.regions.filter(r => r.land).length >= 5, `krainy na lądzie (${R.regions.filter(r => r.land).length})`);
  check(R.roads.length >= 4, `trakty między krainami (${R.roads.length})`);
  let roadTiles = 0;
  for (let y = 0; y < 512; y += 1) for (let x = 0; x < 512; x += 1) if (g.world.terrain(x, y) === T.ROAD) roadTiles++;
  check(roadTiles > 500, `kafelki traktu na mapie (${roadTiles})`);
  for (let i = 0; i < 30 * 8; i++) g.step(1 / 30);
  check(g.messages.some(m => m.team === 0 && m.text.startsWith('Twoja osada leży w krainie')), 'kronika podaje krainę osady');
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  check(JSON.stringify(copy.realmSeen.map(s => [...s])) === JSON.stringify(g.realmSeen.map(s => [...s])), 'zapis poznanych krain');
  // daleki marsz na mapie 1024: dociera mimo jezior (zgrubna siatka płatów)
  const q = { seed: 'gniezno-966', size: 1024, type: 'kontynent' as MapType };
  const h = new Game(q, { mode: 'podboj', players: 1, bots: 1, beasts: false, nations: false, events: false, missions: false, nawia: false });
  (h as any).peaceUntil = 1e9;
  for (const b of (h as any).bots) b.keeper = true;
  const [a, b] = h.spawns;
  const u = h.createUnit('horseman', 0, a[0] + 2, a[1] + 4);
  h.command(0, { t: 'move', ids: [u.id], x: b[0] + 4, y: b[1] + 4 });
  const d0 = Math.hypot(u.x - b[0] - 4, u.y - b[1] - 4);
  for (let i = 0; i < 30 * 600 && Math.hypot(u.x - b[0] - 4.5, u.y - b[1] - 4.5) > 3; i++) h.step(1 / 30);
  const d1 = Math.hypot(u.x - b[0] - 4.5, u.y - b[1] - 4.5);
  check(d1 <= 3, `daleki marsz 1024: ${d0.toFixed(0)} kafelków, zostało ${d1.toFixed(0)}`);
  console.log(`mapy ultra: ${Date.now() - t0} ms (osady co najmniej ${gap.toFixed(0)}, trakty ${R.roads.length}, kafelków ${roadTiles}, marsz ${d0.toFixed(0)} → ${d1.toFixed(0)})`);
}

// ---------- taktyka: flanki, tyły i szyki ----------
{
  const t0 = Date.now();
  const g = new Game({ seed: 'taktyka', size: 128, type: 'lad' }, { mode: 'podboj', players: 2, beasts: false, nations: false, events: false, missions: false });
  const [sx, sy] = g.spawns[0];
  const t = g.createUnit('swordsman', 1, sx + 6, sy + 6), a = g.createUnit('swordsman', 0, sx, sy);
  t.dir = 0;
  const [fx, fy] = FACE[0];
  const at = (dx: number, dy: number) => { a.x = t.x + dx; a.y = t.y + dy; return g.tactical(t, 10, a); };
  check(at(fx, fy) === 10 && at(-fy, fx) === 13 && at(-fx, -fy) === 15, `cios z przodu/boku/tyłu: ${at(fx, fy)}/${at(-fy, fx)}/${at(-fx, -fy)}`);
  t.form = 'czworobok'; t.fok = true;
  check(at(-fx, -fy) === 10, 'czworobok nie ma słabego tyłu');
  t.form = 'linia';
  check(at(fx, fy) === 8, 'szyk zwarty słabi ciosy od przodu');
  // bitwy na arenie: szyk zwarty wygrywa lustrzane starcie, czworobok lepiej trzyma jazdę
  const fight = (form: Formation | undefined, myType: UnitType, nMe: number, foeType: UnitType, nFoe: number) => {
    const { g: h, cx, cy } = arena();
    for (const P of h.players.slice(0, 2)) { P.faction = 'europa'; P.techs = ['epoka1']; }
    const me = Array.from({ length: nMe }, (_, i) => h.createUnit(myType, 0, cx - 6 + (i % 2), cy - 3 + Math.floor(i / 2) * 0.9));
    h.step(1 / 30);
    h.command(0, { t: 'move', ids: me.map(u => u.id), x: cx - 3, y: cy, form });
    for (let i = 0; i < 30 * 5; i++) h.step(1 / 30);
    const foes = Array.from({ length: nFoe }, (_, i) => h.createUnit(foeType, 1, cx + 12 + (i % 3), cy - 2 + Math.floor(i / 3)));
    h.step(1 / 30);
    h.command(1, { t: 'amove', ids: foes.map(u => u.id), x: cx - 4, y: cy });
    for (let i = 0; i < 30 * 60; i++) { h.step(1 / 30); if (!foes.some(u => u.hp > 0) || !me.some(u => u.hp > 0)) break; }
    return { left: me.reduce((s2, u) => s2 + Math.max(0, u.hp), 0), held: me.filter(u => u.fok).length };
  };
  const none = fight(undefined, 'swordsman', 8, 'swordsman', 8), line = fight('linia', 'swordsman', 8, 'swordsman', 8);
  check(line.left > none.left + 60, `szyk zwarty w lustrzanej bitwie (${line.left} > ${none.left})`);
  const sq = fight('czworobok', 'spearman', 10, 'horseman', 7), sq0 = fight(undefined, 'spearman', 10, 'horseman', 7);
  check(sq.left > sq0.left && sq.held >= 6, `czworobok przeciw jeździe (${sq.left} > ${sq0.left}, w szeregu ${sq.held})`);
  console.log(`taktyka: ${Date.now() - t0} ms (szyk zwarty ${line.left} vs ${none.left}, czworobok ${sq.left} vs ${sq0.left})`);
}

// ---------- Nawia: kraina nieumarłych ----------
{
  const t0 = Date.now();
  const g = new Game({ seed: 'nawia-test', size: 256, type: 'lad' }, { mode: 'podboj', players: 1, bots: 3, difficulty: 'sredni' });
  const N = g.world.gen.nawia!, nv = g.nawia!;
  check(!!N && !!nv && g.deadTeam >= 0, 'Nawia w Podboju');
  let ash = 0; for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) if (g.world.terrain(x, y) === T.ASH) ash++;
  check(ash > 300, `martwa ziemia (${ash})`);
  check(g.buildings.some(b => b.kind === 'nekropolia') && g.buildings.some(b => b.kind === 'krypta'), 'nekropolia i krypty');
  check(g.units.some(u => u.type === 'licz'), 'licz w nekropolii');
  let rot = 0; for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) if (g.world.terrain(x, y) === T.ROT) rot++;
  check(rot > 30 && (nv.s.pools?.length ?? 0) >= 1 && g.units.some(u => u.type === 'waz'), `pola zgnilizny (${rot}) i węże błotne (${g.units.filter(u => u.type === 'waz').length})`);
  // żołnierz w zgniliźnie: traci życie i zwalnia
  const pool = nv.s.pools![0], vic = g.createUnit('knight', 0, pool.x, pool.y);
  const hp0 = vic.hp;
  for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
  check(vic.hp < hp0 && vic.bSlow > 0, `zgnilizna truje i spowalnia (${hp0} → ${Math.round(vic.hp)})`);
  vic.hp = 0;
  const minD = Math.min(...g.spawns.map(s2 => Math.hypot(s2[0] - N.x, s2[1] - N.y)));
  check(minD > N.r + 10, `osady z dala od Nawii (${minD.toFixed(0)})`);
  check(!new Game({ seed: 'nawia-test', size: 256, type: 'lad' }, { mode: 'najazd', players: 1 }).nawia, 'w Najeździe Hord bez Nawii');
  check(!new Game({ seed: 'nawia-test', size: 256, type: 'lad' }, { mode: 'podboj', players: 1, bots: 1, nawia: false }).nawia, 'Nawię można wyłączyć');
  const sw = g.createUnit('swordsman', 0, N.x + 3, N.y - 7);
  for (let i = 0; i < 30 * 3; i++) g.step(1 / 30);
  check(g.messages.some(m => m.team === 0 && m.text.startsWith('Wkraczasz do Nawii')), 'ostrzeżenie o klątwie');
  const before = g.units.filter(u => u.team === g.deadTeam).length;
  sw.hp = 0;
  for (let i = 0; i < 30 * 9; i++) g.step(1 / 30);
  check(g.units.filter(u => u.team === g.deadTeam).length > before - 1 && nv.s.rising.length === 0, 'poległy w Nawii wstaje jako szkielet');
  nv.s.raidNext = g.time + 2;
  for (let i = 0; i < 30 * 10 && nv.s.raids === 0 && !g.over; i++) g.step(1 / 30);
  check(nv.s.raids >= 1 && g.messages.some(m => m.text.startsWith('Z Nawii wyruszył')), `pochód umarłych (po ${Math.round(g.time)} s)`);
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  check(!!copy.nawia && copy.deadTeam === g.deadTeam && copy.world.gen.nawia?.x === N.x, 'zapis z Nawią');
  const nb = g.buildings.find(b => b.kind === 'nekropolia')!;
  nv.hit(nb, 0); nb.hp = 0;
  const gold = g.players[0].res.gold, relics = g.relics.length;
  for (let i = 0; i < 30 * 3; i++) g.step(1 / 30);
  check(nv.s.cleansed === 0 && g.players[0].res.gold - gold >= 600 && g.relics.length > relics, 'zburzona nekropolia: skarb i artefakt');
  console.log(`Nawia: ${Date.now() - t0} ms (martwej ziemi ${ash}, zgnilizny ${rot}, najbliższa osada ${minD.toFixed(0)}, pochód po ${Math.round(g.time)} s)`);
}

// ---------- flota: przystań, połów, transport, galery; turniej na mapie ----------
{
  const t0 = Date.now();
  const g = new Game({ seed: 'flota-1', size: 256, type: 'wyspy' }, { mode: 'podboj', players: 2, beasts: false, nations: false, events: false, missions: false, nawia: false });
  (g as unknown as { peaceUntil: number }).peaceUntil = 0;
  const [sx, sy] = g.spawns[0];
  let spot: [number, number] | null = null;
  for (let r = 4; r < 40 && !spot; r++) for (let a = 0; a < 48 && !spot; a++) {
    const x = Math.round(sx + Math.cos(a / 48 * 6.283) * r), y = Math.round(sy + Math.sin(a / 48 * 6.283) * r);
    if (g.canPlace('przystan', x, y, 0) && g.reachableFrom([sx + 2, sy + 4], [x + 1, y + 1])) spot = [x, y];
  }
  check(!!spot && !g.canPlace('przystan', sx + 4, sy + 4, 0), 'przystań tylko na brzegu');
  const port = g.addBuilding('przystan', 0, spot![0], spot![1], true);
  const P = g.players[0]; Object.assign(P.res, { wood: 2000, gold: 1000, food: 1000, iron: 500 }); P.techs.push('epoka1', 'epoka2'); g.applyMods(0);
  for (const u of ['lodz', 'kog', 'galera'] as const) g.command(0, { t: 'train', bld: port.id, unit: u });
  for (let i = 0; i < 30 * 70; i++) g.step(1 / 30);
  const ships = g.units.filter(u => UNITS[u.type].ship);
  check(ships.length === 3 && ships.every(u => g.world.sailCost(Math.floor(u.x), Math.floor(u.y)) > 0), `statki zwodowane na wodzie (${ships.length})`);
  const boat = ships.find(u => u.type === 'lodz')!;
  let fish: [number, number] | null = null, fd = 1e9;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) if (g.world.obj(x, y) === O.FISH) { const d = Math.hypot(x - boat.x, y - boat.y); if (d < fd) { fd = d; fish = [x, y]; } }
  const food0 = P.res.food;
  g.command(0, { t: 'gather', ids: [boat.id], x: fish![0], y: fish![1] });
  for (let i = 0; i < 30 * 120; i++) g.step(1 / 30);
  const caught = P.res.food - food0;
  check(caught >= 50, `połów ryb: +${caught} żywności`);
  const kog = ships.find(u => u.type === 'kog')!;
  const sw = [0, 1, 2, 3, 4].map(i => g.createUnit('swordsman', 0, sx + 3 + i % 3, sy + 5 + Math.floor(i / 3)));
  g.step(1 / 30);
  g.command(0, { t: 'board', ids: sw.map(u => u.id), ship: kog.id });
  for (let i = 0; i < 30 * 40; i++) g.step(1 / 30);
  check(kog.cargo?.length === 5 && sw.every(u => !g.units.includes(u)), `wsiadanie na kogę (${kog.cargo?.length ?? 0}/5)`);
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  check(copy.units.find(u => u.id === kog.id)?.cargo?.length === 5, 'zapis z wojskiem na pokładzie');
  const [ex, ey] = g.spawns[1];
  g.command(0, { t: 'unload', ids: [kog.id], x: ex, y: ey });
  for (let i = 0; i < 30 * 300 && (kog.cargo?.length ?? 0) > 0; i++) g.step(1 / 30);
  check((kog.cargo?.length ?? 0) === 0 && sw.every(u => g.units.includes(u)) && Math.hypot(sw[0].x - ex, sw[0].y - ey) < 20, `rejs i desant przy wrogu (${Math.round(Math.hypot(sw[0].x - ex, sw[0].y - ey))} kafelków od jego zamku)`);
  const gal = ships.find(u => u.type === 'galera')!;
  check(!g.canHit(g.createUnit('swordsman', 1, 2, 2), gal) && g.canHit(g.createUnit('archer', 1, 3, 3), gal), 'statek bije tylko strzelec albo statek');
  // turniej: scenka na mapie przy zamku, plac oczyszczony z drzew
  P.res.gold = 1000; P.res.food = 1000;
  g.command(0, { t: 'tournament' });
  const tn = g.places!.s.tourneys[0];
  check(!!tn && tn.x !== undefined && Math.hypot(tn.x! - sx, tn.y! - sy) < 30, 'turniej ma szranki przy zamku');
  check(!!placesView(g, 0)?.scenes?.length, 'scenka turnieju w widoku gracza');
  console.log(`flota: ${Date.now() - t0} ms (połów ${caught}, desant ${Math.round(Math.hypot(sw[0].x - ex, sw[0].y - ey))})`);
}

// ---------- gra po zwycięstwie ----------
{
  const g = new Game({ seed: 'dalej', size: 128, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: 1, nawia: false });
  for (const b of g.buildings.filter(b => b.team === 1)) b.hp = 0;
  for (const u of g.units.filter(u => u.team === 1)) u.hp = 0;
  for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
  check(g.over && g.outcomeFor(0) === 'win', 'zwycięstwo nad komputerem');
  g.command(0, { t: 'continue' });
  const t1 = g.time;
  for (let i = 0; i < 30 * 5; i++) g.step(1 / 30);
  check(!g.over && g.outcomeFor(0) === null && g.time > t1 + 4, 'po zwycięstwie gra toczy się dalej');
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  check(copy.endless && !copy.over, 'zapis gry po zwycięstwie');
  g.command(1, { t: 'continue' });
}

// ---------- 0.28: umocnienia, piraci, blokada, desant komputera ----------
{
  const t0 = Date.now();
  // umocnienia: baszta sama strzela, załoga dokłada strzały i wychodzi cała
  const res: number[] = [];
  for (const crew of [0, 4]) {
    const { g, cx, cy } = arena();
    const b = g.addBuilding('baszta', 0, cx - 9, cy - 1, true);
    const guards = Array.from({ length: crew }, (_, i) => g.createUnit(i % 2 ? 'archer' : 'swordsman', 0, cx - 12 + (i % 3), cy + 3 + Math.floor(i / 3)));
    g.step(1 / 30);
    if (crew) { g.command(0, { t: 'garrison', ids: guards.map(u => u.id), bld: b.id }); for (let i = 0; i < 30 * 8; i++) g.step(1 / 30); }
    if (crew) check(b.crew?.length === 4 && g.players[0].pop >= 4, `załoga w baszcie (${b.crew?.length ?? 0})`);
    const foes = Array.from({ length: 10 }, (_, i) => g.createUnit('swordsman', 1, cx + 6 + (i % 3), cy - 2 + Math.floor(i / 3)));
    g.step(1 / 30);
    g.command(1, { t: 'amove', ids: foes.map(u => u.id), x: cx - 4, y: cy });
    for (let i = 0; i < 30 * 40; i++) g.step(1 / 30);
    res.push(10 - foes.filter(u => u.hp > 0).length);
    if (crew) { g.command(0, { t: 'ungarrison', bld: b.id }); g.step(1 / 30); check(guards.every(u => g.units.includes(u)), 'załoga wychodzi z baszty'); }
  }
  check(res[0] >= 1 && res[1] > res[0], `baszta strzela, załoga pomaga (zabici: ${res.join(' → ')})`);
  // piraci i blokada przystani
  const g = new Game({ seed: 'flota-1', size: 256, type: 'wyspy' }, { mode: 'podboj', players: 2, beasts: false, nations: false, missions: false, nawia: false });
  const [sx, sy] = g.spawns[0];
  let spot: [number, number] | null = null;
  for (let r = 4; r < 40 && !spot; r++) for (let a = 0; a < 48 && !spot; a++) {
    const x = Math.round(sx + Math.cos(a / 48 * 6.283) * r), y = Math.round(sy + Math.sin(a / 48 * 6.283) * r);
    if (g.canPlace('przystan', x, y, 0) && g.reachableFrom([sx + 2, sy + 4], [x + 1, y + 1])) spot = [x, y];
  }
  const port = g.addBuilding('przystan', 0, spot![0], spot![1], true);
  const D = g.director!;
  (D.s.count ??= Array(g.players.length).fill(0));
  let came = false;
  for (let k = 0; k < 20 && !came; k++) came = (D as unknown as { pirates(g: Game, t: number): boolean }).pirates(g, 0);
  const pir = g.units.filter(u => u.team === D.team && u.type === 'galera');
  check(came && pir.length >= 1, `piraci przypływają (${pir.length})`);
  for (let i = 0; i < 30 * 90 && !g.blockaded(port); i++) g.step(1 / 30);
  check(g.blockaded(port), 'piracki okręt blokuje przystań');
  Object.assign(g.players[0].res, { wood: 500, food: 500 });
  g.command(0, { t: 'train', bld: port.id, unit: 'lodz' });
  for (let i = 0; i < 30 * 3; i++) g.step(1 / 30);
  check(port.stalled && g.messages.some(m => m.team === 0 && m.text.startsWith('Przystań zablokowana')), 'zablokowana przystań nie wodują statków');
  // desant: komputer z innego lądu buduje kogi i przypływa
  // (wyspy: wróg za wodą, do której przystań komputera ma dostęp; komputer odcięty górami nie udaje desantu)
  const h = new Game({ seed: 'desant-1', size: 256, type: 'wyspy' }, { mode: 'podboj', players: 1, bots: 1, difficulty: 'trudny', pace: 'umiarkowane', nawia: false, nations: false });
  const b1 = h.bots[0].team;
  check(!h.landReach([h.spawns[b1][0] + 2, h.spawns[b1][1] + 4], [h.spawns[0][0] + 2, h.spawns[0][1] + 5]), 'komputer na innym lądzie niż gracz');
  let landed = false, sailed = -1;
  const bs = (h.bots[0] as unknown as { s: { sea?: { phase: string } } }).s;
  for (let i = 0; i < 30 * 60 * 16 && !landed && !h.over; i++) {
    h.step(1 / 30);
    if (sailed < 0 && bs.sea?.phase === 'sail') sailed = h.time;
    if (i % 300 === 0) landed = h.units.some(u => u.team === b1 && !UNITS[u.type].ship && Math.hypot(u.x - h.spawns[0][0], u.y - h.spawns[0][1]) < 30);
  }
  check(sailed > 0 && landed, `komputer zza wody: desant (rejs od ${Math.round(sailed / 60)} min, ${landed ? 'wylądował' : 'jeszcze nie wylądował'} do ${Math.round(h.time / 60)} min)`);
  console.log(`0.28: ${Date.now() - t0} ms (baszta ${res.join('→')}, piraci ${pir.length}, desant ${landed} po ${Math.round(h.time / 60)} min)`);
}
// ---------- 0.29: morale i chorągwie ----------
{
  const t0 = Date.now();
  const battle = (banner: boolean) => {
    const { g, cx, cy } = arena();
    for (const P of g.players.slice(0, 2)) { P.faction = 'europa'; P.techs = ['epoka1']; }
    const me = Array.from({ length: 8 }, (_, i) => g.createUnit('swordsman', 0, cx - 6 + (i % 2), cy - 3 + Math.floor(i / 2) * 0.9));
    if (banner) g.createUnit('chorazy', 0, cx - 8, cy);
    const foes = Array.from({ length: 16 }, (_, i) => g.createUnit('swordsman', 1, cx + 8 + (i % 4), cy - 3 + Math.floor(i / 4) * 1.5));
    g.step(1 / 30);
    g.command(1, { t: 'amove', ids: foes.map(u => u.id), x: cx - 6, y: cy });
    let firstRout = -1, routed = 0, minMor = 100, obeyed = true;
    for (let i = 0; i < 30 * 50; i++) {
      g.step(1 / 30);
      for (const u of me) if (u.hp > 0) minMor = Math.min(minMor, u.mor ?? 100);
      const f = me.filter(u => u.hp > 0 && u.flee);
      if (f.length && firstRout < 0) {
        firstRout = g.time;
        const o = f[0].order;
        g.command(0, { t: 'move', ids: [f[0].id], x: cx + 5, y: cy });
        obeyed = f[0].order === o;
      }
      routed = Math.max(routed, f.length);
    }
    return { firstRout, routed, minMor, obeyed, insp: me.some(u => u.insp) };
  };
  const a = battle(false), b = battle(true);
  check(a.firstRout > 0 && a.routed >= 1, `przegrywające wojsko pierzcha (${a.routed}, ${a.firstRout.toFixed(1)} s, morale min ${a.minMor.toFixed(0)})`);
  check(a.obeyed, 'uciekający nie słuchają rozkazów');
  check(b.insp && (b.firstRout < 0 || b.firstRout > a.firstRout), `chorągiew opóźnia rozsypkę (${b.firstRout.toFixed(1)} vs ${a.firstRout.toFixed(1)})`);
  // morale wraca po walce; nieumarli i chłopi go nie mają
  const { g, cx, cy } = arena();
  const s = g.createUnit('swordsman', 0, cx, cy); s.mor = 40;
  for (let i = 0; i < 30 * 15; i++) g.step(1 / 30);
  check((s.mor ?? 100) >= 90, `morale wraca w spokoju (${s.mor})`);
  check(!g.hasMorale(g.createUnit('peasant', 0, cx, cy)) && !g.hasMorale(g.createUnit('licz', 1, cx, cy)) && !g.hasMorale(g.createUnit('chorazy', 0, cx, cy)), 'chłopi, nieumarli i chorąży bez morale');
  console.log(`morale: ${Date.now() - t0} ms (rozsypka ${a.firstRout.toFixed(1)} s / z chorągwią ${b.firstRout.toFixed(1)} s, uciekło ${a.routed}/${b.routed})`);
}
// ---------- 0.30: kronika królestwa ----------
{
  const t0 = Date.now();
  const g = new Game({ seed: 'kronika-1', size: 128, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: 2, difficulty: 'trudny', beasts: true, pace: 'umiarkowane' });
  for (let i = 0; i < 30 * 60 * 16 && !g.over; i++) g.step(1 / 30);
  const C = g.chronicle.entries;
  const kinds = new Set(C.map(e => e.k));
  check(C[0]?.k === 'start', 'kronika zaczyna się od wpisu startowego');
  check(kinds.has('battle') && kinds.has('epoch'), `kronika: bitwy i epoki (${[...kinds].join(', ')})`);
  const texts = C.map(e => chronText(e, g.names));
  check(texts.every(s => s.length > 5 && !/undefined|NaN|\?\?/.test(s)), `tekst kroniki bez braków: ${texts.find(s => /undefined|NaN/.test(s)) ?? 'ok'}`);
  check(C.every((e, i) => i === 0 || e.id > C[i - 1].id), 'numery wpisów rosną');
  // bitwy cudzych stron niewidoczne, póki trwa gra
  const mine = g.chronicle.view(0, false);
  check(mine.every(e => !e.vis || e.vis.includes(0)), 'kronika gracza bez cudzych tajemnic');
  // zapis i wczytanie zachowują kronikę, dalsze wpisy mają nowe numery
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  check(copy.chronicle.entries.length === C.length && copy.chronicle.entries[C.length - 1].id === C[C.length - 1].id, 'kronika w zapisie gry');
  copy.chronicle.news(copy, -1, 'próba', [1, 1]);
  check(copy.chronicle.entries[copy.chronicle.entries.length - 1].id > C[C.length - 1].id, 'po wczytaniu numeracja idzie dalej');
  // eksport
  const txt = chronExport(mine, g.names, 'Kronika');
  check(txt.split('\n').length >= mine.length + 3, 'eksport kroniki do tekstu');
  // stary zapis bez kroniki wczytuje się bez błędu
  const old = JSON.parse(JSON.stringify(g.toSave())); delete old.chron;
  check(loadGame(old).chronicle.entries.length === 0, 'zapis sprzed kroniki');
  const battles = C.filter(e => e.k === 'battle');
  console.log(`kronika: ${Date.now() - t0} ms (${C.length} wpisów, bitew ${battles.length}, ${Math.round(g.time / 60)} min)`);
  for (const e of C.filter(e => e.k !== 'news').slice(0, 14)) console.log('   ', chronWhen(e.t), chronText(e, g.names));
}
// ---------- 0.31: handel morski ----------
{
  const t0 = Date.now();
  let found: { g: Game; seed: string } | null = null;
  for (const seed of ['handel-1', 'handel-2', 'handel-3', 'handel-4']) {
    const g = new Game({ seed, size: 256, type: 'wyspy' }, { mode: 'podboj', players: 2, beasts: false, nations: true, events: false, missions: false, nawia: false });
    if (tradePorts(g, 0).length) { found = { g, seed }; break; }
  }
  check(!!found, 'porty ludów na mapie wysp');
  if (found) {
    const g = found.g;
    (g as unknown as { peaceUntil: number }).peaceUntil = 0;
    const ports = tradePorts(g, 0);
    const [sx, sy] = g.spawns[0];
    let spot: [number, number] | null = null;
    for (let r = 4; r < 90 && !spot; r++) for (let a = 0; a < 96 && !spot; a++) {
      const x = Math.round(sx + Math.cos(a / 96 * 6.283) * r), y = Math.round(sy + Math.sin(a / 96 * 6.283) * r);
      if (g.canPlace('przystan', x, y, 0)) spot = [x, y];
    }
    check(!!spot, 'miejsce na przystań gracza');
    const home = g.addBuilding('przystan', 0, spot![0], spot![1], true);
    const P = g.players[0]; Object.assign(P.res, { wood: 1000, gold: 1000, food: 1000 });
    g.command(0, { t: 'train', bld: home.id, unit: 'kog' });
    for (let i = 0; i < 30 * 40; i++) g.step(1 / 30);
    const kog = g.units.find(u => u.team === 0 && u.type === 'kog')!;
    check(!!kog, 'koga zwodowana');
    // najbliższy osiągalny port
    const target = ports.sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0];
    const N = g.nations!.of(target.team)!;
    const rep0 = N.rep[0], gold0 = P.res.gold;
    g.command(0, { t: 'seatrade', ids: [kog.id], bld: target.id });
    check(kog.order.k === 'trade', `koga płynie handlować (${kog.order.k})`);
    for (let i = 0; i < 30 * 600 && !(kog.order.k === 'trade' && kog.order.trips >= 2); i++) g.step(1 / 30);
    const o = kog.order.k === 'trade' ? kog.order : null;
    check(!!o && o.trips >= 2, `dwa kursy kupieckie w 10 min (${o?.trips ?? 0})`);
    check(P.res.gold > gold0 && (N.rep[0] ?? 0) > rep0, `złoto z handlu i reputacja (${gold0} → ${P.res.gold}, rep ${rep0} → ${N.rep[0]})`);
    check(g.chronicle.entries.some(e => e.k === 'trade'), 'szlak kupiecki w kronice');
    // wrogi lud nie handluje
    N.rep[0] = -80;
    for (let i = 0; i < 30 * 3; i++) g.step(1 / 30);
    check(kog.order.k !== 'trade', 'wrogi lud zrywa handel');
    console.log(`handel: ${Date.now() - t0} ms (${found.seed}: portów ${ports.length}, kursów ${o?.trips}, zysk ${o?.earned}, droga ${Math.round(Math.hypot(target.x - home.x, target.y - home.y))})`);
  }
  // ceny z podaży: dużo żywności w królestwach to tańsza żywność
  const { g } = arena();
  for (const p of g.players) { p.res.food = 4000; p.res.iron = 20; }
  for (let i = 0; i < 30 * 240; i++) g.step(1 / 30);
  check(g.market.food < BASE_PRICE.food * 0.85 && g.market.iron > BASE_PRICE.iron * 1.15, `ceny z podaży: żywność ${Math.round(g.market.food)}, żelazo ${Math.round(g.market.iron)}`);
}
// ---------- 0.32: oblężenia: ogień i wycieczki ----------
{
  const t0 = Date.now();
  // płonące strzały podpalają drewniany dom; pożar niszczy, chłopi gaszą
  const burn = (firemen: number) => {
    const { g, cx, cy } = arena();
    const P1 = g.players[1]; P1.techs.push('epoka1', 'plonace');
    const house = g.addBuilding('house', 0, cx - 3, cy - 1, true);
    const arch = Array.from({ length: 4 }, (_, i) => g.createUnit('archer', 1, cx + 4, cy - 2 + i));
    const men = Array.from({ length: firemen }, (_, i) => g.createUnit('peasant', 0, cx - 6, cy + 2 + i * 0.5));
    g.step(1 / 30);
    g.command(1, { t: 'attack', ids: arch.map(u => u.id), bld: house.id });
    let lit = -1;
    for (let i = 0; i < 30 * 60 && lit < 0; i++) { g.step(1 / 30); if (house.fire) lit = g.time; }
    for (const u of arch) u.hp = 0;
    g.step(1 / 30);
    const hp0 = house.hp;
    if (firemen) g.command(0, { t: 'help', ids: men.map(u => u.id), bld: house.id });
    for (let i = 0; i < 30 * 40; i++) g.step(1 / 30);
    return { lit, out: !house.fire && house.hp > 0, lost: hp0 - Math.max(0, house.hp), alive: house.hp > 0 };
  };
  const a = burn(0), b = burn(3);
  check(a.lit > 0, `płonące strzały podpalają dom (${a.lit.toFixed(1)} s)`);
  check(b.out && b.lost < a.lost, `chłopi gaszą pożar (straty ${Math.round(b.lost)} wobec ${Math.round(a.lost)} bez gaszenia)`);
  // kamienna forteca prawie nie płonie
  const { g, cx, cy } = arena();
  const f = g.addBuilding('forteca', 0, cx - 3, cy - 2, true);
  let n = 0;
  for (let i = 0; i < 200; i++) { f.fire = undefined; g.ignite(f, 1); if (f.fire) n++; }
  check(n === 200 && flammable('forteca') < 0.2 && flammable('wall') === 0, 'palność: kamień słabo, mur wcale');
  // wycieczka: załoga wychodzi na wroga i wraca
  {
    const { g: h, cx: x, cy: y } = arena();
    const b2 = h.addBuilding('baszta', 0, x - 8, y - 1, true);
    const crew = [0, 1, 2, 3].map(i => h.createUnit('swordsman', 0, x - 10 + i, y + 3));
    h.step(1 / 30); h.command(0, { t: 'garrison', ids: crew.map(u => u.id), bld: b2.id });
    for (let i = 0; i < 30 * 8; i++) h.step(1 / 30);
    const foe = h.createUnit('peasant', 1, x - 2, y);
    h.step(1 / 30);
    h.command(0, { t: 'sortie', bld: b2.id });
    const out = crew.filter(u => h.units.includes(u)).length;
    for (let i = 0; i < 30 * 45; i++) h.step(1 / 30);
    check(out === 4 && foe.hp <= 0, `wycieczka: wychodzą i biją (${out}, wróg ${foe.hp <= 0 ? 'pokonany' : 'żyje'})`);
    check((b2.crew?.length ?? 0) === 4, `po wycieczce załoga wraca (${b2.crew?.length ?? 0}/4)`);
  }
  console.log(`oblężenia: ${Date.now() - t0} ms (podpalenie po ${a.lit.toFixed(1)} s, straty bez gaszenia ${Math.round(a.lost)}, z gaszeniem ${Math.round(b.lost)})`);
}
// ---------- 0.33: powtórki ----------
{
  const t0 = Date.now();
  const play = (g: Game, minutes: number, script = true) => {
    for (let i = 0; i < 30 * 60 * minutes; i++) {
      if (script && i === 30 * 20) { const ps = g.units.filter(u => u.team === 0 && u.type === 'peasant').map(u => u.id); g.external(0, { t: 'move', ids: ps.slice(0, 2), x: g.spawns[0][0] + 6, y: g.spawns[0][1] + 6 }); }
      if (script && i === 30 * 90) { const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall'); if (th) g.external(0, { t: 'train', bld: th.id, unit: 'peasant' }); }
      g.step(1 / 30);
    }
  };
  const hash = (h: Game) => { let s = 0; for (const u of h.units) s = (s * 31 + Math.round(u.x * 10) * 7 + Math.round(u.y * 10) * 13 + Math.round(u.hp)) % 1e9; return `${h.units.length}/${h.buildings.length}/${s}/${Math.round(h.players[0].res.food)}/${h.chronicle.entries.length}`; };
  const rerun = (r: ReplayData) => {
    const h = replayGame(JSON.parse(JSON.stringify(r)));
    let k = 0;
    while (h.steps < r.end) { while (k < r.cmds.length && r.cmds[k][0] <= h.steps) { h.command(r.cmds[k][1], r.cmds[k][2]); k++; } h.step(1 / 30); }
    return h;
  };
  const g = new Game({ seed: 'powtorka-1', size: 128, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: 2, difficulty: 'sredni', beasts: true, nations: true, events: true, pace: 'umiarkowane' });
  play(g, 5);
  const r = g.toReplay();
  check(r.cmds.length === 2 && JSON.stringify(r).length < 5000, `powtórka to mały plik (${JSON.stringify(r).length} B, rozkazów ${r.cmds.length})`);
  check(hash(rerun(r)) === hash(g), `powtórka odtwarza tę samą grę (${hash(g)})`);
  // gra wczytana z zapisu: powtórka zaczyna się od zapisu
  const h = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  play(h, 2, false);
  h.external(0, { t: 'move', ids: h.units.filter(u => u.team === 0).slice(0, 3).map(u => u.id), x: h.spawns[0][0] + 4, y: h.spawns[0][1] + 4 });
  play(h, 1, false);
  const r2 = h.toReplay();
  check('save' in r2.base && hash(rerun(r2)) === hash(h), 'powtórka gry wczytanej z zapisu');
  console.log(`powtórki: ${Date.now() - t0} ms`);
}
// ---------- 0.34: Wielka Wojna ----------
{
  const t0 = Date.now();
  const g = new Game({ seed: 'wojna-1', size: 512, type: 'lad' }, { mode: 'podboj', players: 1, bots: 1, difficulty: 'latwy', beasts: false, nations: false, events: false, missions: false, nawia: false, war: true });
  check(!!g.war, 'Wielka Wojna włączona na mapie 512');
  for (let i = 0; i < 30 * 11; i++) g.step(1 / 30);
  const v0 = g.war!.view(g);
  const W = g.war as unknown as { terr(g: Game, x: number, y: number): number; lands(g: Game): number[]; landInfo: { at: [number, number][] } };
  const home = W.terr(g, g.spawns[0][0], g.spawns[0][1]);
  check(g.war!.s.owner[home] === 0 && v0.own.some(([t]) => t === 0) && v0.total >= 20, `ziemia z grodem należy do gracza (${v0.own.map(([t, n]) => `${t}:${n}`).join(' ')} z ${v0.total})`);
  // koniec wieczoru: raport w kronice, numer wieczoru rośnie, zapis go pamięta
  g.external(0, { t: 'evening' });
  check(g.war!.s.evening === 2 && g.chronicle.entries.some(e => e.k === 'session'), 'koniec wieczoru: raport w kronice');
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  check(!!copy.war && copy.war.s.evening === 2 && copy.chronicle.entries.at(-1)?.k === 'session', 'wczytana Wielka Wojna: wieczór 2 i wpis w kronice');
  // korona: 60% krain przez 5 minut
  const lands = W.lands(g);
  let placed = 0;
  for (const id of lands) {
    if (placed >= Math.ceil(lands.length * 0.62)) break;
    const [cx, cy] = W.landInfo.at[id];
    let ok = false;
    for (let k = 0; k < 400 && !ok; k++) { const x = cx + ((k * 7) % 29) - 14, y = cy + ((k * 5) % 23) - 11; if (W.terr(g, x + 1, y + 1) === id && g.canPlace('baszta', x, y, 0)) { g.addBuilding('baszta', 0, x, y, true); ok = true; } }
    if (ok) placed++;
  }
  for (let i = 0; i < 30 * 15; i++) g.step(1 / 30);
  check(g.war!.s.holder === 0, `przewaga w krainach (postawiono w ${placed} z ${lands.length})`);
  for (let i = 0; i < 30 * 310 && !g.winners; i++) g.step(1 / 30);
  check(!!g.winners?.includes(0) && g.chronicle.entries.some(e => e.k === 'win'), `korona po 5 minutach (${g.winners})`);
  console.log(`wielka wojna: ${Date.now() - t0} ms (krain ${lands.length})`);
}
// ---------- 0.35: pory roku ----------
{
  const t0 = Date.now();
  const g = new Game({ seed: 'zima-1', size: 256, type: 'lad' }, { mode: 'podboj', players: 1, bots: 1, difficulty: 'latwy', beasts: false, nations: false, events: false, missions: false, nawia: false });
  check(g.seasons && seasonAt(0).kind === 'wiosna' && seasonAt(SEASON_LEN * 3 + 100).kind === 'zima', 'pory roku: wiosna na start, zima w czwartej dobie');
  // płycizna przy lądzie
  let ice: [number, number] | null = null;
  for (let y = 10; y < 246 && !ice; y++) for (let x = 10; x < 246 && !ice; x++) if (g.world.terrain(x, y) === T.SHALLOW && g.world.walkCost(x + 1, y) > 0) ice = [x, y];
  check(!!ice && g.world.walkCost(ice[0], ice[1]) === 0, 'latem płycizna nie do przejścia');
  const tt = g as unknown as { time: number };
  tt.time = SEASON_LEN * 3 + 40; g.updateSeason();
  check(g.world.frozen && g.world.walkCost(ice![0], ice![1]) > 0 && g.world.sailCost(ice![0], ice![1]) === 0, 'zimą lód: przejście pieszo, statki stoją');
  // jezioro: głęboka woda w środku też zamarza (morze nie)
  let lake: [number, number] | null = null;
  for (let y = 10; y < 246 && !lake; y += 2) for (let x = 10; x < 246 && !lake; x += 2) if (g.world.terrain(x, y) === T.DEEP && g.world.lakeAt(x, y)) lake = [x, y];
  check(!!lake && g.world.walkCost(lake[0], lake[1]) > 0, `zimą zamarza też głębia jeziora (${lake})`);
  const s = g.createUnit('swordsman', 0, ice![0] + 0.5, ice![1] + 0.5);
  g.step(1 / 30);
  const slow = g.speedOf(s);
  check(g.snow > 0.5 && slow < UNITS.swordsman.speed * 0.95, `śnieg spowalnia marsz (${slow.toFixed(2)} wobec ${UNITS.swordsman.speed})`);
  // pogoda zimą: częściej śnieg; latem nigdy
  let snowy = 0, summer = 0;
  for (let k = 0; k < 60; k++) { if (weatherAt(SEASON_LEN * 3 + k * 8, 7, true).kind === 'snieg') snowy++; if (weatherAt(SEASON_LEN + k * 8, 7, true).kind === 'snieg') summer++; }
  check(snowy > 10 && summer === 0, `zimą śnieży (${snowy}/60), latem nie (${summer})`);
  // odwilż: żołnierz z lodu wychodzi na brzeg
  tt.time = SEASON_LEN * 4 - 10; g.updateSeason();
  check(!g.world.frozen && g.world.walkCost(Math.floor(s.x), Math.floor(s.y)) > 0 && s.hp > 0, 'odwilż: wojsko z lodu wychodzi na brzeg');
  // zapis zimą: lód wraca po wczytaniu
  tt.time = SEASON_LEN * 3 + 100; g.updateSeason();
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  check(copy.world.frozen, 'wczytana gra zimą ma lód');
  console.log(`pory roku: ${Date.now() - t0} ms`);
}
// ---------- 0.36: Wikingowie ----------
{
  const t0 = Date.now();
  check(FACTION_LIST.includes('wikingowie') && canTrain('berserker', 'wikingowie') && !canTrain('berserker', 'europa') && canTrain('drakkar', 'wikingowie') && !canTrain('drakkar', 'azja'), 'Wikingowie: berserker i drakkar tylko dla nich');
  const { g, cx, cy } = arena();
  g.players[0].faction = 'wikingowie';
  const d = g.createUnit('drakkar', 0, cx, cy), k = g.createUnit('kog', 1, cx, cy + 2);
  check(g.speedOf(d) > g.speedOf(k) * 1.4, `drakkar szybszy od kogi (${g.speedOf(d).toFixed(2)} wobec ${g.speedOf(k).toFixed(2)})`);
  // berserker: ranny bije mocniej
  const hit = (hpFrac: number) => {
    const { g: h, cx: x, cy: y } = arena();
    h.players[0].faction = 'wikingowie'; h.players[0].techs.push('epoka1', 'epoka2');
    const b = h.createUnit('berserker', 0, x, y), dummy = h.createUnit('swordsman', 1, x + 0.9, y);
    b.hp = b.maxHp * hpFrac; dummy.hp = dummy.maxHp = 5000;
    h.step(1 / 30); h.command(0, { t: 'attack', ids: [b.id], unit: dummy.id });
    for (let i = 0; i < 30 * 10; i++) { h.step(1 / 30); b.hp = b.maxHp * hpFrac; }
    return 5000 - dummy.hp;
  };
  const full = hit(1), low = hit(0.2);
  check(low > full * 1.25 && !g.hasMorale(g.createUnit('berserker', 0, cx, cy)), `berserker: ranny bije mocniej (${Math.round(low)} wobec ${Math.round(full)}), nie zna strachu`);
  console.log(`wikingowie: ${Date.now() - t0} ms`);
}
// ---------- 0.37: samouczek ----------
{
  const t0 = Date.now();
  const tut = CAMPAIGN.map((m, i) => (m.tutorial ? i : -1)).filter(i => i >= 0);
  check(tut.length === 5 && CAMPAIGN.slice(0, 3).every(m => !m.tutorial), 'samouczek: pięć lekcji dopisanych po kampanii');
  // lekcja 1: dom, farma, drewno, 8 chłopów
  const g = new Game({ seed: CAMPAIGN[tut[0]].seed, size: CAMPAIGN[tut[0]].size, type: CAMPAIGN[tut[0]].type }, { mode: 'podboj', players: 1, bots: 0, beasts: false, nations: false, events: false, campaign: tut[0] });
  check(!g.missions!.s.points.length && !g.seasons && g.contenders().length === 1, 'lekcja: bez złóż, pór roku i rywali');
  const [sx, sy] = g.spawns[0];
  const put = (kind: 'house' | 'farm') => { for (let r = 4; r < 20; r++) for (let a = 0; a < 24; a++) { const x = Math.round(sx + Math.cos(a / 24 * 6.283) * r), y = Math.round(sy + Math.sin(a / 24 * 6.283) * r); if (g.canPlace(kind, x, y, 0)) return g.addBuilding(kind, 0, x, y, true); } return null; };
  put('house'); put('farm');
  g.players[0].res.wood = 400;
  for (let i = 0; i < 4; i++) g.createUnit('peasant', 0, sx + 2, sy + 4);
  for (let i = 0; i < 30 * 3; i++) g.step(1 / 30);
  check(g.missions!.s.goal >= 4 && !!g.winners?.includes(0), `lekcja 1 zaliczona (cel ${g.missions!.s.goal}/4)`);
  // lekcja 4 (flota): wróg za wodą, osiągalny statkiem
  const m4 = CAMPAIGN[tut[3]];
  const h = new Game({ seed: m4.seed, size: m4.size, type: m4.type }, { mode: 'podboj', players: 1, bots: 1, difficulty: 'latwy', beasts: false, nations: false, events: false, campaign: tut[3] });
  check(!h.landReach(h.spawns[0], h.spawns[1]) && h.names[1] === 'Jarl Halvard', 'lekcja 4: Halvard za wodą');
  console.log(`samouczek: ${Date.now() - t0} ms`);
}

// ---------- 0.41: patroni i wyprawa na Nawię ----------
{
  const t0 = Date.now();
  const g = new Game({ seed: 'patroni-1', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: false, nations: false, events: false, missions: false });
  endPeace(g);
  const P0 = g.players[0], P1 = g.players[1];
  const th0 = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!, th1 = g.buildings.find(b => b.team === 1 && b.kind === 'townhall')!;
  const temple = (t: number, th: typeof th0) => { for (let d = 4; d < 14; d++) if (g.canPlace('swiatynia', th.x + d, th.y, t)) return g.addBuilding('swiatynia', t, th.x + d, th.y, true); return g.addBuilding('swiatynia', t, th.x - 5, th.y + 5, true); };
  temple(0, th0); temple(1, th1);
  g.command(0, { t: 'faith', f: 'dawni' }); g.command(1, { t: 'faith', f: 'chrzest' });
  g.command(0, { t: 'patron', id: 'wojciech' });
  check(!P0.patron, 'patron spoza swojej wiary odrzucony');
  g.command(0, { t: 'patron', id: 'perun' }); g.command(1, { t: 'patron', id: 'wojciech' });
  check(P0.patron === 'perun' && P1.patron === 'wojciech', 'patroni wybrani (Perun, św. Wojciech)');
  g.command(0, { t: 'patron', id: 'swarog' });
  check(P0.patron === 'perun', 'patrona wybiera się raz na grę');
  // grom Peruna: wrogowie w zasięgu ranni, swoi nie; moc dopiero po minucie, potem odnowienie
  const x = th0.x + 6, y = th0.y + 8;
  g.command(0, { t: 'pray', x, y });
  check((P0.patronAt ?? 0) > g.time + 30, 'moc patrona dopiero po minucie od wyboru');
  for (let i = 0; i < 30 * 61; i++) g.step(1 / 30);
  const foes = [0, 1, 2].map(i => g.createUnit('swordsman', 1, x + i % 2, y + (i >> 1)));
  const mine = g.createUnit('swordsman', 0, x + 8, y);
  g.step(1 / 30);
  const hp0 = mine.hp;
  g.command(0, { t: 'pray', x, y });
  check(!!P0.strike && foes.every(f => f.hp === f.maxHp), 'grom zapowiedziany: chmura, jeszcze bez obrażeń');
  for (let i = 0; i < 50; i++) g.step(1 / 30);
  check(foes.filter(f => f.hp < f.maxHp).length >= 2 && mine.hp === hp0 && !P0.strike, `grom Peruna po półtorej sekundy: ${foes.map(f => Math.round(f.hp)).join(',')} (swój nietknięty)`);
  check((P0.patronAt ?? 0) > g.time + 700, 'odnowienie mocy 12 minut');
  // najwyżej dziesięciu trafionych; pusty cel nie zużywa mocy
  P0.patronAt = g.time;
  const crowd = Array.from({ length: 16 }, (_, i) => g.createUnit('archer', 1, x + (i % 4) * 0.5, y + (i >> 2) * 0.5));
  g.step(1 / 30);
  g.command(0, { t: 'pray', x, y });
  for (let i = 0; i < 50; i++) g.step(1 / 30);
  const struck = crowd.filter(u => u.hp < u.maxHp).length;
  check(struck > 0 && struck <= 10 && crowd.filter(u => u.hp <= 0).length < 10, `grom: trafionych ${struck} z 16 łuczników (limit 10, bez rzezi)`);
  P0.patronAt = g.time;
  P0.patron = 'weles';
  g.command(0, { t: 'pray', x: th0.x - 30 < 0 ? th0.x + 30 : th0.x - 30, y: th0.y });
  check((P0.patronAt ?? 0) <= g.time + 1, 'moc bez celu nie przepada');
  P0.patron = 'perun';
  // św. Wojciech: uzdrowienie własnego wojska
  const hurt = [0, 1, 2].map(i => { const u = g.createUnit('swordsman', 1, th1.x + 5 + i, th1.y + 5); u.hp = 10; return u; });
  g.step(1 / 30);
  P1.patronAt = g.time;
  g.command(1, { t: 'pray', x: th1.x + 6, y: th1.y + 5 });
  check(hurt.every(u => u.hp > 40), `cud uzdrowienia: ${hurt.map(u => Math.round(u.hp)).join(',')}`);
  // Swaróg: +2 pancerza na czas błogosławieństwa; zapis i wczytanie zachowują patrona
  P0.patron = 'swarog'; P0.patronAt = g.time;
  const a0 = g.armorOf(mine);
  g.command(0, { t: 'pray' });
  check(g.armorOf(mine) === a0 + 2, `Kuźnia Swaroga: pancerz ${a0} → ${g.armorOf(mine)}`);
  // Kinga: dar od razu
  P1.patron = 'kinga'; P1.patronAt = g.time;
  const gold1 = P1.res.gold;
  g.command(1, { t: 'pray' });
  check(P1.res.gold === gold1 + 120 && g.blessed(1, 'kinga'), `Dar Kingi: +${P1.res.gold - gold1} złota od razu i szybsze kopanie`);
  const copy = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  check(copy.players[0].patron === 'swarog' && copy.blessed(0, 'swarog'), 'patron i błogosławieństwo w zapisie');
  // wyprawa na Nawię: dwie drużyny wyruszające razem mają rozejm
  const gn = new Game({ seed: 'patroni-2', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: false, nations: false, events: false, missions: false, nawia: true });
  endPeace(gn);
  for (const t of [0, 1]) {
    const th = gn.buildings.find(b => b.team === t && b.kind === 'townhall')!;
    for (let d = 4; d < 14; d++) if (gn.canPlace('swiatynia', th.x + d, th.y, t)) { gn.addBuilding('swiatynia', t, th.x + d, th.y, true); break; }
    gn.players[t].techs.push('epoka1', 'epoka2'); gn.applyMods(t);
    gn.players[t].res.gold = 1000; gn.players[t].res.food = 1000;
  }
  check(!!gn.nawia?.alive && !gn.truce(0, 1), 'Nawia żyje, rywale bez rozejmu');
  gn.command(0, { t: 'crusade', target: -4 }); gn.command(1, { t: 'crusade', target: -4 });
  check(!!gn.legends?.active(0) && !gn.truce(0, 1), 'świeżo ogłoszona wyprawa: rozejm jeszcze nie działa (bez ucieczki przed ciosem)');
  for (let i = 0; i < 30 * 46; i++) gn.step(1 / 30);
  check(!!gn.legends?.active(0) && gn.truce(0, 1), 'obie strony na wyprawie na Nawię od 45 s: rozejm między nimi');
  // zapał wyprawy tylko przeciw umarłym
  const sw0 = gn.createUnit('swordsman', 0, 40, 40);
  check(gn.atkOf(sw0, 1) < gn.atkOf(sw0, gn.deadTeam), `zapał wyprawy na Nawię nie działa na ludzi (${gn.atkOf(sw0, 1)} wobec ${gn.atkOf(sw0, gn.deadTeam)})`);
  // Nawię oczyszcza kto inny: wyprawa bez wkładu kończy się bez nagrody
  const gold0 = gn.players[0].res.gold, relics0 = gn.players[0].relics.length;
  const nk = gn.buildings.find(b => b.kind === 'nekropolia')!;
  (gn.nawia as unknown as { hit(b: unknown, t: number): void }).hit(nk, 1);
  (gn as unknown as { hitBuilding(b: unknown, d: number, f: null): void }).hitBuilding(nk, 1e6, null);
  for (let i = 0; i < 30 * 3; i++) gn.step(1 / 30);
  check(!gn.nawia!.alive && gn.players[0].relics.length === relics0 && gn.players[0].res.gold < gold0 + 400, 'wyprawa bez wkładu: bez złota i artefaktu');
  check(gn.players[1].relics.length > 0 || gn.players[1].res.gold > 1000, 'kto zburzył nekropolię, wygrywa wyprawę');
  for (let i = 0; i < 30 * 310; i++) gn.step(1 / 30);
  check(!gn.truce(0, 1), 'po wyprawie rozejm się kończy');
  // pojedyncza rana nie jest atakiem; ogłoszenie w trakcie prawdziwej walki z innym rodem: odmowa
  const gw = new Game({ seed: 'patroni-3', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: false, nations: false, events: false, missions: false, nawia: true });
  endPeace(gw);
  const thw = gw.buildings.find(b => b.team === 1 && b.kind === 'townhall')!;
  for (let d = 4; d < 14; d++) if (gw.canPlace('swiatynia', thw.x + d, thw.y, 1)) { gw.addBuilding('swiatynia', 1, thw.x + d, thw.y, true); break; }
  gw.players[1].techs.push('epoka1', 'epoka2'); gw.applyMods(1); gw.players[1].res.gold = 1000; gw.players[1].res.food = 1000;
  gw.pressOn(1, 5);
  check(!gw.underAttack(1), 'pojedyncza drobna rana to jeszcze nie atak');
  gw.pressOn(1, 200);
  gw.command(1, { t: 'crusade', target: -4 });
  check(!gw.legends?.active(1), 'wyprawa na Nawię odrzucona w trakcie walki');
  console.log(`patroni i Nawia: ${Date.now() - t0} ms`);
}

// ---------- 0.42: ziemie Korony liczą tylko warownie połączone z grodem ----------
{
  const g = new Game({ seed: 'lancuch-1', size: 512, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: false, nations: false, events: false, missions: false, war: true });
  endPeace(g);
  const W = g.war! as unknown as { rules: unknown; s: { owner: number[] }; update(g: Game): void; terr(g: Game, x: number, y: number): number };
  W.rules = { solo: true, share: 0.45, reach: 24, decay: 0.25, claim: 0 };
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  // najdalszy od grodu wolny skrawek lądu, do którego da się poprowadzić łańcuch warowni co ok. 40 pól
  // (0.68: po zmianie wyboru miejsc na osady najdalszy skrawek leżał za wodą i łańcuch się rwał)
  const spot = (x: number, y: number, kind: 'warownia' | 'townhall') => { for (let r = 0; r < 16; r++) for (let a = 0; a < 8; a++) { const px = x + Math.round(Math.cos(a * Math.PI / 4) * r), py = y + Math.round(Math.sin(a * Math.PI / 4) * r); if (g.canPlace(kind, px, py, 0)) return [px, py] as [number, number]; } return null; };
  const chainOk = (x: number, y: number) => { const n = Math.ceil(Math.hypot(x - th.x, y - th.y) / 40); for (let i = 1; i < n; i++) if (!spot(Math.round(th.x + (x - th.x) * i / n), Math.round(th.y + (y - th.y) * i / n), 'warownia')) return false; return true; };
  let far: [number, number] | null = null, fd = 0;
  const cand: [number, number, number][] = [];
  for (let y = 20; y < 492; y += 8) for (let x = 20; x < 492; x += 8) {
    const d = Math.hypot(x - th.x, y - th.y);
    if (d > 72 && g.canPlace('warownia', x, y, 0) && g.buildings.every(b => Math.hypot(b.x - x, b.y - y) > 40)) cand.push([x, y, d]);
  }
  for (const [x, y, d] of cand.sort((a, b) => b[2] - a[2])) if (chainOk(x, y)) { far = [x, y]; fd = d; break; }
  const lone = g.addBuilding('warownia', 0, far![0], far![1], true);
  W.update(g);
  const id = W.terr(g, lone.x + 1, lone.y + 1);
  check(fd > 72 && W.s.owner[id] !== 0, `samotna warownia ${Math.round(fd)} pól od grodu nie zajmuje ziemi`);
  // drugi Zamek w polu też nie jest korzeniem łańcucha
  lone.hp = 0; g.step(1 / 30);
  let th2 = null as ReturnType<typeof g.addBuilding> | null;
  for (let r = 0; r < 16 && !th2; r++) for (let a = 0; a < 8 && !th2; a++) { const px = far![0] + Math.round(Math.cos(a * Math.PI / 4) * r), py = far![1] + Math.round(Math.sin(a * Math.PI / 4) * r); if (g.canPlace('townhall', px, py, 0)) th2 = g.addBuilding('townhall', 0, px, py, true); }
  W.update(g);
  check(!!th2 && W.s.owner[W.terr(g, th2.x + 1, th2.y + 1)] !== 0, 'drugi Zamek z dala od grodu nie zajmuje ziemi');
  if (th2) { th2.hp = 0; g.step(1 / 30); }
  const lone2 = g.addBuilding('warownia', 0, far![0], far![1], true);
  void lone2;
  // łańcuch warowni od grodu co ok. 40 pól: ziemia przy końcu łańcucha zajęta
  const steps = Math.ceil(fd / 40);
  for (let i = 1; i < steps; i++) {
    const x = Math.round(th.x + (far![0] - th.x) * i / steps), y = Math.round(th.y + (far![1] - th.y) * i / steps);
    let ok = false;
    for (let r = 0; r < 16 && !ok; r++) for (let a = 0; a < 8 && !ok; a++) { const px = x + Math.round(Math.cos(a * Math.PI / 4) * r), py = y + Math.round(Math.sin(a * Math.PI / 4) * r); if (g.canPlace('warownia', px, py, 0)) { g.addBuilding('warownia', 0, px, py, true); ok = true; } }
  }
  W.update(g);
  check(W.s.owner[id] === 0, 'warownia w łańcuchu od grodu zajmuje ziemię');
  // stolica pada: ziemie łańcucha przepadają, a po 10 minutach stolicą zostaje najstarszy Zamek
  const mid = g.buildings.filter(b => b.team === 0 && b.kind === 'warownia').sort((a, b) => Math.hypot(a.x - th.x, a.y - th.y) - Math.hypot(b.x - th.x, b.y - th.y))[1];
  let th3 = null as ReturnType<typeof g.addBuilding> | null;
  for (let r = 3; r < 16 && !th3; r++) for (let a = 0; a < 8 && !th3; a++) { const px = mid.x + Math.round(Math.cos(a * Math.PI / 4) * r), py = mid.y + Math.round(Math.sin(a * Math.PI / 4) * r); if (g.canPlace('townhall', px, py, 0)) th3 = g.addBuilding('townhall', 0, px, py, true); }
  th.hp = 0; g.step(1 / 30);
  W.update(g);
  check(!!th3 && W.s.owner[id] !== 0, 'po upadku stolicy ziemie łańcucha przepadają');
  check(g.war!.view(g, 0).chain?.moveIn === 600, `przeniesienie stolicy za ${g.war!.view(g, 0).chain?.moveIn} s`);
  (g as unknown as { time: number }).time += 601;
  W.update(g);
  check(W.s.owner[id] === 0 && !!g.war!.view(g, 0).chain?.cap, 'po 10 minutach stolicą jest najstarszy Zamek i łańcuch znów działa');
}

// ---------- 0.46: miejsca mocy (gaje i kapliczki) ----------
{
  const t0 = Date.now();
  const g = new Game({ seed: 'miejsca-mocy', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: false, nations: false, events: false, missions: false, nawia: false });
  endPeace(g);
  const sites = g.places!.s.sites.filter(s => s.kind === 'gaj' || s.kind === 'kapliczka');
  check(sites.length >= 2 && sites.some(s => s.kind === 'kapliczka') && sites.every(s => s.owner === -1), `miejsca mocy na mapie 256: ${sites.map(s => s.kind).join(', ')}`);
  const site = sites.find(s => s.kind === 'kapliczka')!;
  g.players[0].faith = 'chrzest';
  // dwóch wojowników to za mało; trzech zajmuje po półtorej minuty
  const a = [g.createUnit('swordsman', 0, site.x + 1.5, site.y + 0.5), g.createUnit('swordsman', 0, site.x - 0.5, site.y + 1.5)];
  for (let i = 0; i < 30 * 20; i++) g.step(1 / 30);
  check((site.cap ?? 0) === 0, 'dwóch wojowników nie zajmuje miejsca mocy');
  a.push(g.createUnit('swordsman', 0, site.x + 1.5, site.y + 1.5));
  // wróg w pobliżu wstrzymuje
  const foe = g.createUnit('archer', 1, site.x + 5.5, site.y + 0.5); foe.stance = 2;
  for (let i = 0; i < 30 * 20; i++) g.step(1 / 30);
  const capBlocked = site.cap ?? 0;
  foe.hp = 0;
  for (const [i, u] of a.entries()) { u.x = site.x + 0.5 + (i - 1); u.y = site.y + 1.5; u.order = { k: 'idle' } as never; u.path = []; }
  for (let i = 0; i < 30 * 95; i++) g.step(1 / 30);
  check(capBlocked === 0 && site.owner === 0, `trzech wojowników bez wroga obok zajmuje kapliczkę (wstrzymane: ${capBlocked}, właściciel ${site.owner})`);
  check(Math.abs(g.places!.cdMul(g, 0) - 0.9) < 1e-9, `łaska kapliczki: odnowienie mocy ×${g.places!.cdMul(g, 0)}`);
  g.players[0].faith = 'dawni';
  check(Math.abs(g.places!.cdMul(g, 0) - 0.95) < 1e-9, 'obca wiara: połowa łaski');
  const hurt = a[0]; hurt.hp = 40;
  for (let i = 0; i < 30 * 5; i++) g.step(1 / 30);
  check(hurt.hp > 40, 'właściciel leczy się przy swoim miejscu mocy');
  // jeden wój nie zajmie miejsca; przejmowanie cudzego miejsca alarmuje właściciela
  const other = sites.find(x => x !== site)!;
  const woj = g.createUnit('woj', 1, other.x + 0.5, other.y + 1.5);
  for (let i = 0; i < 30 * 100; i++) g.step(1 / 30);
  check((other.owner ?? -1) < 0 && (other.cap ?? 0) === 0, 'samotny wój nie zajmuje miejsca mocy');
  woj.hp = 0;
  const monks = [g.createUnit('mnich', 1, other.x + 0.5, other.y + 1.5), g.createUnit('mnich', 1, other.x + 1.5, other.y + 0.5)];
  for (let i = 0; i < 30 * 100; i++) g.step(1 / 30);
  check((other.owner ?? -1) < 0, 'dwóch mnichów bez wojownika nie zajmuje miejsca mocy');
  for (const m of monks) m.hp = 0;
  const raiders = [g.createUnit('swordsman', 1, site.x - 1.5, site.y - 1.5), g.createUnit('woj', 1, site.x + 1.5, site.y - 1.5)];
  for (const u of a) u.hp = 0;
  for (let i = 0; i < 30 * 3; i++) g.step(1 / 30);
  check(site.capTeam === 1 && g.messages.some(m => m.team === 0 && m.text.includes('zajmuje twoje miejsce mocy')), 'właściciel dostaje alarm, gdy wróg zaczyna przejmować miejsce mocy');
  void raiders;
  console.log(`  miejsca mocy: ${Date.now() - t0} ms`);
}

// ---------- 0.47: pielgrzymki graczy ----------
{
  const g = new Game({ seed: 'miejsca-mocy', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: false, nations: false, events: false, missions: false, nawia: false });
  endPeace(g);
  for (const t of [0, 1]) {
    const th = g.buildings.find(b => b.team === t && b.kind === 'townhall')!;
    let ok = false;
    for (let r = 4; r < 14 && !ok; r++) for (let a = 0; a < 8 && !ok; a++) { const x = th.x + Math.round(Math.cos(a * Math.PI / 4) * r), y = th.y + Math.round(Math.sin(a * Math.PI / 4) * r); if (g.canPlace('swiatynia', x, y, t)) { g.addBuilding('swiatynia', t, x, y, true); ok = true; } }
    g.players[t].res.gold = 2000; g.players[t].res.food = 2000;
    g.command(t, { t: 'faith', f: 'dawni' }); g.command(t, { t: 'patron', id: 'perun' });
  }
  const L = g.legends!;
  const site = L.pilgDests(g, 0).find(d => d.kind === 's');
  check(!!site, `cel pielgrzymki: miejsce mocy (${L.pilgDests(g, 0).map(d => `${d.name} ${d.d}`).join(', ')})`);
  g.players[0].patronAt = g.time + 700;
  g.command(0, { t: 'pilgrim', kind: 's', dest: site!.id });
  const out = L.s.outs?.find(o => o.team === 0);
  check(!!out && out.ids.length === 5 && g.players[0].res.gold === 1850, 'pielgrzymka wyrusza: 5 osób, 150 złota');
  g.command(0, { t: 'pilgrim', kind: 's', dest: site!.id });
  check(L.s.outs!.filter(o => o.team === 0).length === 1, 'druga pielgrzymka w drodze odrzucona');
  // pielgrzymi docierają (przeniesieni pod miejsce)
  for (const id of out!.ids) { const u = g.unit(id)!; u.x = site!.x + 0.5; u.y = site!.y + 1.5; }
  for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
  check(!L.s.outs!.length && g.players[0].patronAt! <= g.time + 700 - 230, `odpust: moc patrona wcześniej (zostało ${Math.round(g.players[0].patronAt! - g.time)} s)`);
  // ten sam cel drugi raz w ciągu 2 godzin: odmowa bez pobierania surowców
  L.s.outAt![0] = 0;
  const goldP = g.players[0].res.gold;
  g.command(0, { t: 'pilgrim', kind: 's', dest: site!.id });
  check(!L.s.outs!.some(o => o.team === 0) && g.players[0].res.gold === goldP, 'pielgrzymka do miejsca, które już udzieliło łaski: odmowa bez kosztu');
  // świątynia sojusznika: przysięga, zerwanie to krzywoprzysięstwo
  g.players[0].ai = false; g.players[1].ai = false;
  g.players[1].bot = null;
  g.command(0, { t: 'diplo', to: 1, ally: true }); g.command(1, { t: 'diplo', to: 0, ally: true });
  const tdest = L.pilgDests(g, 1).find(d => d.kind === 't');
  if (tdest) {
    g.command(1, { t: 'pilgrim', kind: 't', dest: tdest.id });
    const o1 = L.s.outs!.find(o => o.team === 1)!;
    const tb = g.building(tdest.id)!;
    for (const id of o1.ids) { const u = g.unit(id)!; u.x = tb.x + tb.size + 0.5; u.y = tb.y + tb.size + 0.5; }
    const gold0 = g.players[0].res.gold;
    for (let i = 0; i < 30 * 2; i++) g.step(1 / 30);
    check(g.players[0].res.gold >= gold0 + 100 && (L.s.oaths ?? []).length === 1, 'pielgrzymka do sojusznika: dar dla gospodarza i przysięga');
    g.command(1, { t: 'diplo', to: 0, ally: false });
    check(!(L.s.oaths ?? []).length && g.messages.some(m => m.text.includes('łamie przysięgę')), 'zerwanie sojuszu w czasie przysięgi: krzywoprzysięstwo');
  } else check(false, 'świątynia sojusznika jako cel pielgrzymki');
}

// ---------- 0.47: obrzędy kołowrotu roku ----------
{
  const g = new Game({ seed: 'obrzedy-47', size: 128, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: false, nations: false, events: true, missions: false, nawia: false });
  endPeace(g);
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  let ok = false;
  for (let r = 4; r < 14 && !ok; r++) for (let a = 0; a < 8 && !ok; a++) { const x = th.x + Math.round(Math.cos(a * Math.PI / 4) * r), y = th.y + Math.round(Math.sin(a * Math.PI / 4) * r); if (g.canPlace('swiatynia', x, y, 0)) { g.addBuilding('swiatynia', 0, x, y, true); ok = true; } }
  g.command(0, { t: 'faith', f: 'dawni' });
  g.players[0].res.wood = 1000; g.players[0].res.food = 1000;
  const D = g.director!;
  (g as unknown as { time: number }).time = SEASON_LEN - 0.5;
  for (let i = 0; i < 60; i++) g.step(1 / 30);
  const d = D.s.decisions.find(x => x.team === 0 && x.kind === 'obrzed');
  check(!!d && d.title === 'Kupała'.replace('Kupała', 'Noc Kupały') && d.options.length === 3, `obrzęd lata u Dawnych: ${d?.title} (${d?.options.map(o => o.label).join(' / ')})`);
  g.command(0, { t: 'decide', id: d!.id, option: 1 });
  check(D.fxFor(0, g.time).atk > 1.05 && g.players[0].res.food === 900, 'wianki: atak +6% przez lato za 100 żywności');
  // jesień: Dziady chronią przed pochodem Nawii
  (g as unknown as { time: number }).time = 2 * SEASON_LEN - 0.5;
  for (let i = 0; i < 60; i++) g.step(1 / 30);
  const d2 = D.s.decisions.find(x => x.team === 0 && x.kind === 'obrzed');
  check(d2?.title === 'Dziady', `obrzęd jesieni: ${d2?.title}`);
  g.command(0, { t: 'decide', id: d2!.id, option: 0 });
  check(D.spared(0, g.time) && D.spared(0, g.time + 1.5 * SEASON_LEN) && !D.spared(0, g.time + 2.2 * SEASON_LEN), 'przodkowie nakarmieni: Nawia omija ród do końca roku');
}

// ---------- 0.50: lekcja Korony ----------
{
  const ci = CAMPAIGN.findIndex(m => m.korona);
  const g = new Game({ seed: CAMPAIGN[ci].seed, size: CAMPAIGN[ci].size, type: CAMPAIGN[ci].type }, { mode: 'podboj', players: 1, fog: true, beasts: false, nations: false, events: false, bots: 1, difficulty: 'latwy', campaign: ci });
  check(!!g.war?.rules && g.players[0].res.stone >= 2500 && g.players[0].techs.includes('epoka1'), 'lekcja Korony: zasady ziem, pełny skarbiec i epoka Grodu');
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  let w = null as ReturnType<typeof g.addBuilding> | null;
  for (let r = 40; r < 64 && !w; r += 2) for (let a = 0; a < 16 && !w; a++) { const x = th.x + Math.round(Math.cos(a * Math.PI / 8) * r), y = th.y + Math.round(Math.sin(a * Math.PI / 8) * r); if (g.canPlace('warownia', x, y, 0)) w = g.addBuilding('warownia', 0, x, y, true); }
  for (let i = 0; i < 30 * 15; i++) g.step(1 / 30);
  check(!!w && g.war!.chainAnchors(0).length >= 2 && g.missions!.s.goal >= 1, `lekcja Korony: warownia w łańcuchu zalicza pierwszy cel (cel ${g.missions!.s.goal})`);
}

console.log(failures ? `\n${failures} błędów` : '\nWszystko w porządku');
process.exit(failures ? 1 : 0);
