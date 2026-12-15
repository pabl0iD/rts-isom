// Testy drzewa badań 0.62: wymagania krzyżowe, albo–albo, epoki z księgami, Biblioteka i skrybowie, mapy premii,
// zapis i migracja, źródła ksiąg i tempo trybu Korona, komputer stawiający Bibliotekę.
// Uruchom: npm run test:drzewo
import { Building, Game, Unit, loadGame, techPaceFor } from '../src/sim/game';
import { BUILDINGS, BuildingKind, LIB_BASE, LIB_SCRIBE, TECHS, TechId, UNITS, modArmor, modAtk, unitCost } from '../src/sim/rules';
import { eraMust, eraNeeds, techNeeds } from '../src/sim/dev';
import { SkirmishAI } from '../src/sim/skirmish';

let failures = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { failures++; console.log('  BŁĄD:', msg); } else if (process.env.VERBOSE) console.log('  ok:', msg); };
const only = process.argv[2];
const block = (name: string, f: () => void) => {
  if (only && !name.includes(only)) return;
  const t0 = Date.now(), f0 = failures;
  f();
  console.log(`${failures === f0 ? 'OK ' : 'ŹLE'} ${name} (${Date.now() - t0} ms)`);
};

type G = Game;
const priv = (g: Game) => g as unknown as { recountPop(): void; enterCrew(u: Unit, b: Building): void };
const RICH = { food: 20000, wood: 20000, stone: 20000, gold: 20000, iron: 20000 };
function fresh(seed = 'drzewo-1', size = 128): G {
  const g = new Game({ seed, size, type: 'kontynent' }, { mode: 'obrona', players: 1, beasts: false, events: false, nations: false }) as G;
  g.players[0].res = { ...RICH };
  return g;
}
const steps = (g: Game, s: number) => { for (let i = 0; i < Math.round(s * 30); i++) g.step(1 / 30); };
function at(g: Game, k: BuildingKind, done = true): Building {
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  for (let r = 4; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && g.canPlace(k, th.x + dx, th.y + dy, 0)) return g.addBuilding(k, 0, th.x + dx, th.y + dy, done);
  throw new Error(`brak miejsca: ${k}`);
}
function spot(g: Game, k: BuildingKind): [number, number] {
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  for (let r = 4; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && g.canPlace(k, th.x + dx, th.y + dy, 0)) return [th.x + dx, th.y + dy];
  throw new Error(`brak miejsca: ${k}`);
}
/** Dokłada chłopów (ludność) przy zamku. */
function addPeasants(g: G, n: number) {
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  g.spawnUnits(0, th.x + 1, th.y + 4, [['peasant', n]]);
  priv(g).recountPop();
}
const lastMsg = (g: Game) => g.messages.filter(m => m.team === 0).slice(-1)[0]?.text ?? '';
const research = (g: Game, b: Building, tech: TechId) => { g.command(0, { t: 'research', bld: b.id, tech }); return b.research === tech; };

block('T1 wymagania krzyżowe: Kusze z korbą bez Mechaniki', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'epoka3'); g.applyMods(0);
  const bar = at(g, 'barracks');
  check(!research(g, bar, 'kusze_korba'), 'korba bez Mechaniki odrzucona');
  check(lastMsg(g).includes('Mechanika'), `komunikat o Mechanice: ${lastMsg(g)}`);
  check(techNeeds(g, 0, 'kusze_korba').some(n => !n.ok && n.text.includes('Biblioteka')), 'techNeeds wskazuje budynek');
  P.techs.push('uniwersytet', 'mechanika');
  P.rare.ksiegi = 3;
  check(research(g, bar, 'kusze_korba'), `z Mechaniką badanie rusza (${lastMsg(g)})`);
  check(P.rare.ksiegi === 0, `pobrano 3 księgi (${P.rare.ksiegi})`);
});

block('T2 Uniwersytet wymaga ludności 60', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'epoka3', 'pismo', 'geometria'); g.applyMods(0);
  P.rare.ksiegi = 100;
  const lib = at(g, 'biblioteka');
  check(P.pop < 60, `ludność na starcie ${P.pop}`);
  check(!research(g, lib, 'uniwersytet'), 'Uniwersytet przy ludności <60 odrzucony');
  check(lastMsg(g).includes('ludność 60'), `komunikat: ${lastMsg(g)}`);
  for (let i = 0; i < 3; i++) at(g, 'house');
  addPeasants(g, 60 - P.pop);
  check(P.pop >= 60, `ludność ${P.pop}`);
  check(research(g, lib, 'uniwersytet'), 'Uniwersytet przy ludności 60 rusza');
  check(P.rare.ksiegi === 75, `Uniwersytet pobrał 25 ksiąg (zostało ${P.rare.ksiegi})`);
});

block('T3 albo–albo: Zaciąg wyklucza Pospolite', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2'); g.applyMods(0);
  const bar = at(g, 'barracks'), bar2 = at(g, 'barracks');
  check(research(g, bar, 'zaciag'), 'Zaciąg rusza');
  check(!research(g, bar2, 'pospolite'), 'Pospolite odrzucone w trakcie badania Zaciągu');
  check(lastMsg(g).includes('albo–albo') && lastMsg(g).includes('Zaciąg'), `komunikat: ${lastMsg(g)}`);
  steps(g, TECHS.zaciag.time + 2);
  check(P.techs.includes('zaciag'), 'Zaciąg zbadany');
  check(!research(g, bar2, 'pospolite'), 'Pospolite odrzucone po Zaciągu');
  check(lastMsg(g).includes('albo–albo'), `komunikat: ${lastMsg(g)}`);
  // druga para jest niezależna
  check(research(g, bar2, 'dlugi_luk'), 'Długi łuk (inna para) rusza');
});

block('T4 Księstwo wymaga Biblioteki i 5 ksiąg', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'narzedzia', 'pila', 'sieci', 'hodowla', 'blanki', 'feudalizm'); g.applyMods(0);
  at(g, 'stable'); at(g, 'forge');
  for (let i = 0; i < 2; i++) at(g, 'house');
  addPeasants(g, 35 - P.pop);
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  check(!research(g, th, 'epoka2'), 'bez Biblioteki odmowa');
  check(lastMsg(g).includes('Biblioteka'), `komunikat: ${lastMsg(g)}`);
  at(g, 'biblioteka');
  P.rare.ksiegi = 4;
  check(!research(g, th, 'epoka2'), 'z 4 księgami odmowa');
  check(lastMsg(g).includes('Księgi 4/5'), `komunikat: ${lastMsg(g)}`);
  check(eraNeeds(g, 0, 2).some(n => n.k === 'books' && n.text.includes('min')), `licznik czasu: ${eraNeeds(g, 0, 2).map(n => n.text).join(' | ')}`);
  P.rare.ksiegi = 5;
  check(research(g, th, 'epoka2'), `z 5 księgami zgoda (${eraNeeds(g, 0, 2).filter(n => !n.ok).map(n => n.text).join('; ')})`);
  check(P.rare.ksiegi === 0, `księgi po starcie: ${P.rare.ksiegi}`);
  g.command(0, { t: 'unresearch', bld: th.id });
  check(P.rare.ksiegi === 5, `anulowanie zwraca księgi: ${P.rare.ksiegi}`);
});

block('T5 Królestwo: 5 badań z Księstwa', () => {
  const g = fresh(), P = g.players[0];
  const e1: TechId[] = ['narzedzia', 'pila', 'sieci', 'hodowla', 'blanki', 'feudalizm', 'pismo', 'kronika', 'piki', 'strzemiona', 'wedzarnie', 'stocznia'];
  P.techs.push('epoka1', 'epoka2', ...e1, 'kuta_stal', 'cieciwy', 'narzedzia2', 'wozy'); g.applyMods(0);
  P.rare.ksiegi = TECHS.epoka3.cost.ksiegi!;
  at(g, 'wieza'); at(g, 'warsztat');
  for (let i = 0; i < 4; i++) at(g, 'house');
  addPeasants(g, 50 - P.pop);
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  check(!research(g, th, 'epoka3'), '16 badań, ale 4 z Księstwa: odmowa');
  check(lastMsg(g).includes('5 badań z epoki Księstwo (masz 4)'), `komunikat: ${lastMsg(g)}`);
  P.techs.push('geometria');
  check(research(g, th, 'epoka3'), `5 z Księstwa: zgoda (${eraNeeds(g, 0, 3).filter(n => !n.ok).map(n => n.text).join('; ')})`);
});

block('T6 Korona wymaga Uniwersytetu', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'epoka3'); g.applyMods(0);
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  check(!research(g, th, 'epoka4'), 'bez Uniwersytetu odmowa');
  check(lastMsg(g).includes('Uniwersytet'), `komunikat: ${lastMsg(g)}`);
  check(JSON.stringify(eraMust(4)) === JSON.stringify(['uniwersytet', 'geometria', 'pismo']), `eraMust(4) = ${eraMust(4)}`);
});

block('T7 rzadkie w koszcie i zwrot', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'pismo'); g.applyMods(0);
  const lib = at(g, 'biblioteka');
  P.rare.ksiegi = 1;
  check(!research(g, lib, 'geometria'), 'przy 1 księdze odmowa');
  check(lastMsg(g).includes('Za mało ksiąg'), `komunikat: ${lastMsg(g)}`);
  P.rare.ksiegi = 3;
  check(research(g, lib, 'geometria'), 'Geometria rusza');
  check(P.rare.ksiegi === 1, `pobrano 2 księgi (zostało ${P.rare.ksiegi})`);
  g.command(0, { t: 'unresearch', bld: lib.id });
  check(P.rare.ksiegi === 3, `zwrot ksiąg (${P.rare.ksiegi})`);
});

block('T8 Biblioteka: limit 1', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const peas = g.units.filter(u => u.team === 0 && u.type === 'peasant').map(u => u.id);
  const s1 = spot(g, 'biblioteka');
  g.command(0, { t: 'build', ids: [peas[0]], kind: 'biblioteka', x: s1[0], y: s1[1] });
  const s2 = spot(g, 'biblioteka');
  g.command(0, { t: 'build', ids: [peas[1]], kind: 'biblioteka', x: s2[0], y: s2[1] });
  check(g.buildings.filter(b => b.kind === 'biblioteka').length === 1, `Bibliotek: ${g.buildings.filter(b => b.kind === 'biblioteka').length}`);
  check(lastMsg(g).includes('Masz już'), `komunikat: ${lastMsg(g)}`);
});

block('T9 Biblioteka: pierwszy skryba sam', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const pe = g.units.find(u => u.team === 0 && u.type === 'peasant')!;
  const s1 = spot(g, 'biblioteka');
  g.command(0, { t: 'build', ids: [pe.id], kind: 'biblioteka', x: s1[0], y: s1[1] });
  const pop0 = P.pop;
  const b = g.buildings.find(x => x.kind === 'biblioteka')!;
  for (let i = 0; i < 30 * 200 && !b.done; i++) g.step(1 / 30);
  check(b.done, 'Biblioteka ukończona');
  check((b.crew?.length ?? 0) >= 1 && b.crew![0].id === pe.id, `skrybów: ${b.crew?.length} (pierwszy to budowniczy)`);
  check(!g.units.includes(pe), 'chłop zniknął z mapy');
  check(P.pop === pop0, `ludność bez zmian: ${pop0} → ${P.pop}`);
  check(P.libs === 1, `libs = ${P.libs}`);
  check(g.messages.some(m => m.text.startsWith('Biblioteka gotowa')), 'komunikat o skrybie');
});

block('T10 Biblioteka: tempo ksiąg', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const b = at(g, 'biblioteka');
  steps(g, 90.1);
  check(P.rare.ksiegi === 1, `pusta Biblioteka po 90 s: ${P.rare.ksiegi}`);
  P.rare.ksiegi = 0;
  g.command(0, { t: 'scribe', bld: b.id });
  g.command(0, { t: 'scribe', bld: b.id });
  g.command(0, { t: 'scribe', bld: b.id });
  check(lastMsg(g).includes('wszystkie miejsca dla skrybów zajęte (2)'), `trzeci skryba odrzucony: ${lastMsg(g)}`);
  steps(g, 180);
  check(b.crew?.length === 2, `skrybów: ${b.crew?.length}`);
  check(P.rare.ksiegi >= 4, `2 chłopów, po 180 s: ${P.rare.ksiegi} ksiąg`);
  const dv = g.bookRate(0) * 60;
  check(Math.abs(dv - (1 / LIB_BASE + 2 / LIB_SCRIBE) * 60) < 1e-9, `tempo ${dv}/min`);
});

block('T11 Biblioteka: kapłan 1,5, po Skryptorium 2', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const b = at(g, 'biblioteka');
  const k = g.createUnit('kaplan', 0, b.x - 1, b.y);
  priv(g).enterCrew(k, b);
  check(Math.abs(g.bookRateOf(b) - (1 / 90 + 1.5 / 120)) < 1e-12, `kapłan: ${g.bookRateOf(b)}`);
  P.techs.push('skryptorium');
  check(Math.abs(g.bookRateOf(b) - (1 / 90 + 2 / 120)) < 1e-12, `kapłan po Skryptorium: ${g.bookRateOf(b)}`);
  const s = g.createUnit('swordsman', 0, b.x - 1, b.y);
  check(!g.canCrew(s, b), 'miecznik nie zostanie skrybą');
});

block('T12 Uniwersytet: 4 miejsca i ×1,25', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const b = at(g, 'biblioteka');
  const r0 = g.bookRateOf(b);
  check(g.crewCap(b) === 2, `miejsca: ${g.crewCap(b)}`);
  P.techs.push('uniwersytet'); g.applyMods(0);
  check(g.crewCap(b) === 4, `miejsca po Uniwersytecie: ${g.crewCap(b)}`);
  check(Math.abs(g.bookRateOf(b) / r0 - 1.25) < 1e-9, `×${g.bookRateOf(b) / r0}`);
});

block('T13 Biblioteka: zburzenie i odbudowa za pół ceny', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const peas = g.units.filter(u => u.team === 0 && u.type === 'peasant');
  const s1 = spot(g, 'biblioteka');
  g.command(0, { t: 'build', ids: [peas[0].id], kind: 'biblioteka', x: s1[0], y: s1[1] });
  const b = g.buildings.find(x => x.kind === 'biblioteka')!;
  for (let i = 0; i < 30 * 200 && !b.done; i++) g.step(1 / 30);
  g.command(0, { t: 'scribe', bld: b.id });
  steps(g, 30);
  check(b.crew?.length === 2, `skrybów: ${b.crew?.length}`);
  check(!g.capturable(b, 1), 'Biblioteki nie da się przejąć');
  const pop0 = P.pop;
  b.hp = 0;
  steps(g, 1);
  check(!g.buildings.includes(b), 'Biblioteka zburzona');
  check(g.units.includes(peas[0]) && P.pop === pop0, `skrybowie wrócili na mapę (ludność ${pop0} → ${P.pop})`);
  const c = g.buildCost(0, 'biblioteka');
  check(c.wood === 88 && c.stone === 50 && c.gold === 38, `odbudowa: ${JSON.stringify(c)}`);
  const w0 = P.res.wood;
  const s2 = spot(g, 'biblioteka');
  g.command(0, { t: 'build', ids: [peas[0].id], kind: 'biblioteka', x: s2[0], y: s2[1] });
  check(w0 - P.res.wood === 88, `pobrano ${w0 - P.res.wood} drewna`);
});

block('T14 mapy premii', () => {
  const g = fresh(), P = g.players[0];
  const m0 = { ...P.mods };
  const atk0 = modAtk('spearman', P.faction, P.mods);
  P.techs.push('piki', 'pospolite', 'zaciag', 'metalurgia', 'dlugi_luk'); g.applyMods(0);
  check(modAtk('spearman', P.faction, P.mods) === atk0 + 1, `Piki: ${atk0} → ${modAtk('spearman', P.faction, P.mods)}`);
  check(modArmor('peasant', P.faction, P.mods) === 1, `Pospolite: pancerz chłopa ${modArmor('peasant', P.faction, P.mods)}`);
  check(modAtk('peasant', P.faction, P.mods) === UNITS.peasant.atk + 3, `Pospolite: atak chłopa ${modAtk('peasant', P.faction, P.mods)}`);
  check(unitCost('swordsman', P.mods).food === 51, `Zaciąg: miecznik ${JSON.stringify(unitCost('swordsman', P.mods))}`);
  check(unitCost('knight', P.mods).iron === 40, `Metalurgia (×0,8): rycerz ${JSON.stringify(unitCost('knight', P.mods))}`);
  const a = g.createUnit('archer', 0, g.spawns[0][0] + 2, g.spawns[0][1] + 2);
  const r1 = g.rangeOf(a);
  P.mods.uRange = {};
  const r0 = g.rangeOf(a);
  g.applyMods(0);
  check(Math.abs((r1 - r0) / (r0 / (UNITS.archer.range + P.mods.range)) - 1) < 1e-9, `Długi łuk: ${r0} → ${r1}`);
  check(JSON.stringify(g.players[1]?.mods.uAtk ?? {}) === '{}', `osobne mapy graczy: ${JSON.stringify(g.players[1]?.mods.uAtk)}`);
  check(JSON.stringify(m0.uAtk) === '{}', 'mapy BASE_MODS nienaruszone');
});

block('T15 zapis: księgi, skrybowie i migracja Ostrzy', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const b = at(g, 'biblioteka');
  g.command(0, { t: 'scribe', bld: b.id });
  steps(g, 40);
  P.rare.ksiegi = 7; P.libs = 1;
  check(b.crew?.length === 1 && (b.bk ?? 0) > 0, `skryba ${b.crew?.length}, bk ${b.bk}`);
  const save = JSON.parse(JSON.stringify(g.toSave()));
  const g2 = loadGame(save);
  const b2 = g2.buildings.find(x => x.kind === 'biblioteka')!;
  check(g2.players[0].rare.ksiegi === 7 && g2.players[0].libs === 1, `po wczytaniu: ${JSON.stringify(g2.players[0].rare)}, libs ${g2.players[0].libs}`);
  check(b2.crew?.length === 1 && b2.bk === b.bk, `skryba i postęp księgi: ${b2.crew?.length}, ${b2.bk}`);
  steps(g, 60); steps(g2, 60);
  check(g.players[0].rare.ksiegi === g2.players[0].rare.ksiegi && g.players[0].pop === g2.players[0].pop, `po wczytaniu to samo: ${g.players[0].rare.ksiegi}/${g2.players[0].rare.ksiegi}`);
  // stary zapis: Stal damasceńska bez Stali kutej, bez ksiąg
  const g3 = fresh();
  g3.players[0].techs.push('epoka1', 'epoka2', 'epoka3', 'ostrza1');
  g3.applyMods(0);
  const sw = g3.createUnit('swordsman', 0, g3.spawns[0][0] + 2, g3.spawns[0][1] + 2);
  const atkOld = g3.atkOf(sw) + 2; // dawna Stal damasceńska: +2
  g3.players[0].techs.push('ostrza2');
  const old = JSON.parse(JSON.stringify(g3.toSave()));
  for (const p of old.players) { delete p.rare; delete p.libs; }
  const g4 = loadGame(old);
  check(g4.players[0].techs.includes('kuta_stal'), 'migracja: Stal kuta dopisana');
  check(g4.players[0].rare.ksiegi === 0 && g4.players[0].rare.sol === 0, `stary zapis: ${JSON.stringify(g4.players[0].rare)}`);
  check(g4.atkOf(g4.unit(sw.id)!) === atkOld, `atak bez zmian: ${atkOld} → ${g4.atkOf(g4.unit(sw.id)!)}`);
});

block('T16 źródła ksiąg i techPace', () => {
  const g = new Game({ seed: 'ruiny-3', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: true, events: false }) as G;
  const site = g.places?.s.sites.find(s => s.kind === 'ruiny');
  check(!!site, 'są ruiny');
  if (site) {
    for (const id of site.guards) { const u = g.unit(id); if (u) u.hp = 0; }
    steps(g, 1);
    site.guards = [];
    const u = g.units.find(x => x.team === 0 && x.type === 'peasant')!;
    u.x = site.x + 1.5; u.y = site.y + 0.5; u.path = []; u.order = { k: 'idle' };
    const k0 = g.players[0].rare.ksiegi;
    steps(g, 1.5);
    check(g.players[0].rare.ksiegi === k0 + 3, `ruiny: ${k0} → ${g.players[0].rare.ksiegi}`);
  }
  const h = fresh(), P = h.players[0];
  P.dyn = undefined; P.techs.push('epoka1'); h.applyMods(0);
  h.techPace = { era: 3, time: 1.5, rare: 0.25 };
  at(h, 'biblioteka');
  const th = h.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  P.techs = P.techs.filter(t => t !== 'epoka1');
  th.research = 'epoka1'; th.rt = 0;
  const k = P.mods.work * P.mods.research;
  steps(h, 180 / k - 1);
  check(!P.techs.includes('epoka1'), 'epoka1 jeszcze trwa przed 180 s');
  steps(h, 2);
  check(P.techs.includes('epoka1'), `epoka1 trwa 180 s (×3) (k ${k})`);
  steps(h, 360 - 181 + 0.2);
  check(P.rare.ksiegi === 1, `pusta Biblioteka po 360 s przy rare 0,25: ${P.rare.ksiegi}`);
  // runda 12: okresowe źródła z mapy też w tempie rozwoju (miejsca mocy co 5 min, przy rare 0,25 co 20 min)
  const m = new Game({ seed: 'ruiny-3', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: false, events: false }) as G;
  const sh = m.places?.s.sites.find(s => s.kind === 'gaj' || s.kind === 'kapliczka');
  check(!!sh, 'jest miejsce mocy');
  if (sh) {
    sh.owner = 0;
    const PM = m.players[0], at5 = (n: number) => { m.steps = n; const k0 = PM.rare.ksiegi; m.places!.update(m); return PM.rare.ksiegi - k0; };
    check(at5(9000) === 1, 'miejsce mocy: księga co 5 min (rare 1)');
    m.techPace = { era: 3, time: 1.5, rare: 0.25 };
    check(m.rareEvery() === 4, `rareEvery ${m.rareEvery()}`);
    check(at5(9000) === 0 && at5(27000) === 0 && at5(36000) === 1, 'rare 0,25: księga co 20 min');
    m.techPace = { era: 1.8, time: 1.25, rare: 0.5 };
    check(at5(9000) === 0 && at5(18000) === 1, 'rare 0,5: co 10 min');
  }
});

block('T20 mapy ultra: wolniejsze tempo rozwoju', () => {
  check(JSON.stringify(techPaceFor(256)) === JSON.stringify({ era: 1, time: 1, rare: 1 }) && techPaceFor(512).era === 1, `256/512: ${JSON.stringify(techPaceFor(256))}`);
  const p1 = techPaceFor(1024), p2 = techPaceFor(2048);
  check(p1.era > 1 && p1.time > 1 && p1.rare < 1, `1024 wolniej: ${JSON.stringify(p1)}`);
  check(p2.era > p1.era && p2.time >= p1.time && p2.rare < p1.rare, `2048 jeszcze wolniej: ${JSON.stringify(p2)}`);
  const g = fresh('drzewo-1', 128);
  check(g.techPace.era === 1 && g.techPace.rare === 1, `gra 128: ${JSON.stringify(g.techPace)}`);
  const big = new Game({ seed: 'ultra-1', size: 1024, type: 'kontynent' }, { mode: 'podboj', players: 1, beasts: false, nations: false, events: false, missions: false, nawia: false });
  check(JSON.stringify(big.techPace) === JSON.stringify(p1), `gra 1024: ${JSON.stringify(big.techPace)}`);
  const save = JSON.parse(JSON.stringify(big.toSave()));
  check(JSON.stringify(save.techPace) === JSON.stringify(p1) && JSON.stringify(loadGame(save).techPace) === JSON.stringify(p1), 'tempo w zapisie gry');
  const over = new Game({ seed: 'drzewo-1', size: 128, type: 'kontynent' }, { mode: 'obrona', players: 1, techPace: { era: 3, time: 1.5, rare: 0.25 } });
  check(over.techPace.era === 3 && over.techPace.rare === 0.25, `opcja nadpisuje: ${JSON.stringify(over.techPace)}`);
});

block('T19 komputer stawia Bibliotekę', () => {
  const g = new Game({ seed: 'bib-ai-2', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: 1, difficulty: 'sredni', beasts: false, events: false });
  // gracz 0 też komputer (jak w narzędziu tempo)
  const ai0 = new SkirmishAI(0, 'sredni', g.world.gen.seedNum >>> 0);
  g.players[0].bot = 'sredni';
  ai0.delay(g.peaceUntil);
  g.bots.unshift(ai0);
  const teams = g.bots.map(b => b.team);
  steps(g, 12 * 60);
  for (const t of teams) {
    const P = g.players[t];
    const lib = g.buildings.find(b => b.team === t && b.kind === 'biblioteka' && b.done);
    const spent = P.techs.reduce((s, x) => s + (TECHS[x].cost.ksiegi ?? 0), 0);
    check(!!lib, `drużyna ${t}: Biblioteka ukończona`);
    check((lib?.crew?.length ?? 0) >= 1, `drużyna ${t}: skrybów ${lib?.crew?.length ?? 0}`);
    check(P.rare.ksiegi + spent >= 3, `drużyna ${t}: księgi ${P.rare.ksiegi} + wydane ${spent}`);
  }
});

/** Biblioteka postawiona przez jednego chłopa (do ukończenia). */
function builtLibrary(g: Game): Building {
  const pe = g.units.find(u => u.team === 0 && u.type === 'peasant')!;
  const s1 = spot(g, 'biblioteka');
  g.command(0, { t: 'build', ids: [pe.id], kind: 'biblioteka', x: s1[0], y: s1[1] });
  const b = g.buildings.find(x => x.kind === 'biblioteka')!;
  for (let i = 0; i < 30 * 200 && !b.done; i++) g.step(1 / 30);
  return b;
}

block('T21 Biblioteka: dwóch skrybów po ukończeniu, podpowiedź o wolnym miejscu raz', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const pop0 = P.pop;
  const b = builtLibrary(g);
  const going = g.units.filter(u => u.team === 0 && u.order.k === 'garrison' && u.order.bld === b.id).length;
  check(b.done && (b.crew?.length ?? 0) >= 1 && (b.crew?.length ?? 0) + going === 2, `od razu budowniczy w środku, drugi chłop w drodze albo już w środku: ${b.crew?.length} + ${going}`);
  check(g.messages.some(m => m.team === 0 && m.text.includes('Dwóch chłopów zostało skrybami')), `komunikat: ${g.messages.filter(m => m.team === 0).map(m => m.text).join(' | ')}`);
  steps(g, 40);
  check(b.crew?.length === 2, `po 40 s skrybów: ${b.crew?.length}`);
  check(P.pop === pop0, `ludność bez zmian: ${pop0} → ${P.pop}`);
  const free = () => g.messages.filter(m => m.team === 0 && m.text.startsWith('Biblioteka ma wolne miejsca')).length;
  steps(g, 150);
  check(free() === 0, 'pełna Biblioteka: bez podpowiedzi');
  g.command(0, { t: 'unscribe', bld: b.id });
  steps(g, 110);
  check(free() === 0, 'wolne miejsce krócej niż 2 min: bez podpowiedzi');
  steps(g, 15);
  check(free() === 1, `po 2 min wolnego miejsca: jedna podpowiedź (${free()})`);
  steps(g, 300);
  check(free() === 1, `bez powtórzeń (${free()})`);
});

block('T22 zburzona Biblioteka: zwrot ksiąg badania, skrybowie wychodzą zawsze', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1', 'epoka2', 'epoka3', 'pismo', 'geometria'); g.applyMods(0);
  addPeasants(g, 60);
  const b = at(g, 'biblioteka');
  for (let i = 0; i < 2; i++) priv(g).enterCrew(g.createUnit('peasant', 0, b.x - 1, b.y), b);
  check(b.crew?.length === 2, `skrybów: ${b.crew?.length}`);
  const ids = b.crew!.map(u => u.id);
  P.rare.ksiegi = 25;
  check(research(g, b, 'uniwersytet'), `Uniwersytet w toku (${lastMsg(g)})`);
  check(P.rare.ksiegi === 0, `pobrano 25 ksiąg: ${P.rare.ksiegi}`);
  const gold0 = P.res.gold, pop0 = P.pop;
  // otoczenie zabudowane: w promieniu 7 nie ma wolnego pola (wcześniej skrybowie znikali z gry)
  for (let y = b.y - 8; y < b.y + b.size + 8; y++) for (let x = b.x - 8; x < b.x + b.size + 8; x++)
    if (x < b.x || y < b.y || x >= b.x + b.size || y >= b.y + b.size) g.world.setBlock(x, y, true);
  b.hp = 0;
  steps(g, 1 / 30);
  check(!g.buildings.includes(b), 'Biblioteka zburzona');
  check(P.rare.ksiegi === 25, `księgi wróciły: ${P.rare.ksiegi}`);
  check(P.res.gold === gold0, `surowce badania przepadają jak w innych budynkach (złoto ${gold0} → ${P.res.gold})`);
  check(ids.every(id => g.units.some(u => u.id === id && u.hp > 0)), `skrybowie na mapie: ${ids.filter(id => g.units.some(u => u.id === id)).length}/2`);
  check(P.pop === pop0, `ludność bez zmian: ${pop0} → ${P.pop}`);
  check(g.messages.some(m => m.team === 0 && m.text.includes('zwrot: 25 ksiąg')), 'komunikat o zwrocie');
  // epoka w zamku przerwana przez zburzenie zamku też oddaje księgi
  const g2 = fresh(), P2 = g2.players[0];
  P2.techs.push('epoka1', 'epoka2'); g2.applyMods(0);
  const th = g2.buildings.find(x => x.team === 0 && x.kind === 'townhall')!;
  th.research = 'epoka3'; th.rt = 0; P2.rare.ksiegi = 0;
  th.hp = 0; steps(g2, 1 / 30);
  check(P2.rare.ksiegi === (TECHS.epoka3.cost.ksiegi ?? 0), `zamek: zwrot ${P2.rare.ksiegi} ksiąg`);
});

block('T23 unscribe: wypuszcza po jednym skrybie', () => {
  const g = fresh(), P = g.players[0];
  P.techs.push('epoka1'); g.applyMods(0);
  const b = at(g, 'biblioteka');
  g.command(0, { t: 'scribe', bld: b.id }); g.command(0, { t: 'scribe', bld: b.id });
  steps(g, 40);
  check(b.crew?.length === 2, `skrybów: ${b.crew?.length}`);
  const last = b.crew![1], pop0 = P.pop;
  g.command(0, { t: 'unscribe', bld: b.id });
  check(b.crew?.length === 1 && g.units.includes(last) && last.order.k === 'idle', `po jednym: ${b.crew?.length}, wyszedł ostatni`);
  check(P.pop === pop0, `ludność bez zmian: ${pop0} → ${P.pop}`);
  g.command(1, { t: 'unscribe', bld: b.id });
  check(b.crew?.length === 1, 'cudza drużyna nie wypuszcza');
  g.command(0, { t: 'unscribe', bld: b.id });
  check(!b.crew?.length, `pusta: ${b.crew?.length}`);
  g.command(0, { t: 'unscribe', bld: b.id });
  check(!b.crew?.length && g.units.filter(u => u.team === 0 && u.type === 'peasant').length >= 2, 'pusta Biblioteka: nic się nie dzieje');
  // zapis gry: komenda nie zmienia formatu, a zapis z jednym skrybą wczytuje się
  g.command(0, { t: 'scribe', bld: b.id }); steps(g, 40);
  const l = loadGame(JSON.parse(JSON.stringify(g.toSave())));
  const lb = l.buildings.find(x => x.kind === 'biblioteka')!;
  l.command(0, { t: 'unscribe', bld: lb.id });
  check(!lb.crew?.length, 'po wczytaniu: unscribe działa');
});

block('T24 Długi łuk: +1 ataku łucznikom (i zasięg), kusznicy bez zmian', () => {
  const g = fresh(), P = g.players[0];
  const a0 = modAtk('archer', P.faction, P.mods), x0 = modAtk('crossbowman', P.faction, P.mods);
  P.techs.push('dlugi_luk'); g.applyMods(0);
  check(modAtk('archer', P.faction, P.mods) === a0 + 1, `łucznik: ${a0} → ${modAtk('archer', P.faction, P.mods)}`);
  check(modAtk('crossbowman', P.faction, P.mods) === x0, 'kusznik bez zmian');
  check((P.mods.uRange.archer ?? 0) === 1, `zasięg łucznika +${P.mods.uRange.archer}`);
  // komputer: wybory albo–albo zależne od drużyny, frakcji i armii (wcześniej zawsze Zaciąg i Pawęże)
  const h = new Game({ seed: 'drzewo-1', size: 128, type: 'kontynent' }, { mode: 'podboj', players: 1, bots: 1, beasts: false, events: false, nations: false });
  const pick = (team: number, grp: string) => (new SkirmishAI(team, 'sredni', 1) as unknown as { doctrine(g: Game, x: string): TechId }).doctrine(h, grp);
  h.players[0].faction = 'europa'; h.players[1].faction = 'europa';
  const luk = new Set([pick(0, 'w_luk'), pick(1, 'w_luk')]);
  check(luk.has('pawezy') && luk.has('dlugi_luk'), `w_luk różnie dla drużyn: ${[...luk]}`);
  for (const u of h.units.filter(u => u.team === 0 && u.type !== 'peasant')) u.hp = 0;
  h.step(1 / 30);
  const th = h.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  h.spawnUnits(0, th.x + 1, th.y + 5, [['archer', 6]]);
  check(pick(0, 'w_luk') === 'dlugi_luk', `łucznicy w armii: ${pick(0, 'w_luk')}`);
  h.spawnUnits(0, th.x + 1, th.y + 6, [['crossbowman', 12]]);
  check(pick(0, 'w_luk') === 'pawezy', `kusznicy w armii: ${pick(0, 'w_luk')}`);
  h.spawnUnits(0, th.x + 1, th.y + 7, [['swordsman', 10]]);
  check(pick(0, 'w_lud') === 'zaciag', `duża armia: ${pick(0, 'w_lud')}`);
  const k = new SkirmishAI(0, 'sredni', 1); k.keeper = true;
  check((k as unknown as { doctrine(g: Game, x: string): TechId }).doctrine(h, 'w_lud') === 'pospolite', 'namiestnik: Pospolite ruszenie');
});

void BUILDINGS;
console.log(failures ? `\nBŁĘDÓW: ${failures}` : '\nWszystkie testy drzewa przeszły.');
process.exit(failures ? 1 : 0);
