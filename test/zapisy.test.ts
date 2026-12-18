// Test migracji zapisów (0.66): prawdziwe zapisy i powtórki ze starych wersji gry (test/stare, zrobione narzędziem
// tools/stare-zapisy z commitów 0.5.0, 0.55, 0.60, 0.63.1, 0.64.0 i 0.65.0) wczytane przez bieżącą wersję.
// Uruchom: npm run test:zapisy
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Game, REPLAY_VERSION, ReplayData, SaveData, loadGame, replayGame } from '../src/sim/game';
import { SAVE_REV, STEPS, SaveError, checkSave, migrateSave } from '../src/sim/migrate';
import { KoronaSes } from '../src/net/korona-ses';
import { GAME_VERSION } from '../src/version';
import { ARTIFACTS, BUILDINGS, TECHS, UNITS } from '../src/sim/rules';

let failures = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { failures++; console.log('  BŁĄD:', msg); } else console.log('  ok:', msg); };
const DIR = 'test/stare';
const read = <T>(f: string): T => JSON.parse(gunzipSync(readFileSync(`${DIR}/${f}`)).toString('utf8')) as T;
const files = readdirSync(DIR).sort();
const saves = files.filter(f => f.includes('.zapis.'));
const replays = files.filter(f => f.includes('.powtorka.'));
const verOf = (f: string) => f.split('-')[0];
const errOf = (f: () => unknown): SaveError | null => { try { f(); return null; } catch (e) { return e instanceof SaveError ? e : (console.log('   (inny błąd)', e), null); } };
const finite = (g: Game) => g.units.every(u => Number.isFinite(u.x) && Number.isFinite(u.y) && Number.isFinite(u.hp))
  && g.players.every(p => Object.values(p.res).every(Number.isFinite) && Object.values(p.rare).every(Number.isFinite))
  && g.buildings.every(b => Number.isFinite(b.hp));

console.log(`Wersja gry ${GAME_VERSION}, rewizja zapisu ${SAVE_REV}; łańcuch: ${STEPS.map(s => `${s.to} (${s.since})`).join(' → ')}`);
check(STEPS.length === SAVE_REV - 1 && STEPS.every((s, i) => s.to === i + 2), 'kroki łańcucha po kolei, ostatni = SAVE_REV');
check(['0.5.0', '0.55', '0.60', '0.63.1', '0.64.0', '0.65.0'].every(v => saves.some(f => verOf(f) === v)), `zapisy z ${[...new Set(saves.map(verOf))].join(', ')}`);

// ---------- 1. każdy stary zapis: migracja, wczytanie, dwie minuty gry, zapis i ponowne wczytanie ----------
console.log('1. Stare zapisy');
for (const f of saves) {
  const d = read<SaveData>(f);
  const v0 = d.v;
  try {
    checkSave(d);
    const m = migrateSave(JSON.parse(JSON.stringify(d)) as SaveData);
    const again = JSON.stringify(migrateSave(JSON.parse(JSON.stringify(m)) as SaveData));
    const unknown = [
      ...m.players.flatMap(p => [...p.techs.filter(t => !(t in TECHS)), ...p.relics.filter(r => !(r in ARTIFACTS))]),
      ...m.units.filter(u => !(u.type in UNITS)).map(u => u.type), ...m.buildings.filter(b => !(b.kind in BUILDINGS)).map(b => b.kind),
    ];
    const g = loadGame(d);
    if (d.korona) KoronaSes.fromSave(JSON.parse(JSON.stringify(read<SaveData>(f))) as SaveData, Date.UTC(2026, 11, 19, 18), g);
    const t0 = g.time;
    for (let i = 0; i < 30 * 120; i++) g.step(1 / 30);
    const s1 = g.toSave();
    const h = loadGame(JSON.parse(JSON.stringify(s1)) as SaveData);
    // ponowne wczytanie: ta sama gra (pełna zgodność JSON nie jest celem: np. hurtAt null ↔ -1e9, kolejność zmienionych pól mapy)
    const sum = (x: Game) => JSON.stringify([x.time, x.units.length, x.buildings.length, x.players.map(p => [p.res, p.rare, p.techs])]);
    const same = sum(h) === sum(g);
    const ran = g.time > t0 + 119 || !!g.winners;
    check(m.rev === SAVE_REV && again === JSON.stringify(m) && !unknown.length && finite(g) && ran && s1.rev === SAVE_REV && s1.gv === GAME_VERSION && s1.v === 2 && same,
      `${f} (v${v0}): migracja ${m.rev}, idempotentna, ${g.units.length} jedn., ${g.buildings.length} bud., ${g.winners ? `gra skończona po ${Math.round(g.time - t0)} s` : '2 min gry'}, zapis ${s1.gv} wczytany ponownie${unknown.length ? `; NIEZNANE: ${unknown.join(', ')}` : ''}`);
  } catch (e) { check(false, `${f}: ${e instanceof Error ? e.stack : e}`); }
}

// ---------- 2. kroki łańcucha na prawdziwych danych ----------
console.log('2. Kroki łańcucha');
{
  const v1 = read<SaveData>('0.5.0-obrona.zapis.json.gz');
  check(v1.v === 1 && v1.units.every(u => (u as { lvl?: number }).lvl === undefined), 'zapis 0.5.0 to v1 bez pól bohaterów');
  migrateSave(v1);
  check(v1.units.every(u => u.lvl === 0 && Array.isArray(u.items) && u.scd.length === 3), 'v1 → pola bohaterów i czarów w jednostkach');
  const z60 = read<SaveData>('0.60-podboj.zapis.json.gz');
  check(z60.players.every(p => !p.rare), 'zapis 0.60 bez ksiąg i soli');
  z60.players[0].techs.push('ostrza2');
  migrateSave(z60);
  check(z60.players.every(p => p.rare?.ksiegi === 0 && p.rare.sol === 0) && z60.players[0].techs.includes('kuta_stal'), '0.60 → księgi i sól (0), Ostrza II daje Stal kutą');
  const k64 = read<SaveData>('0.64.0-korona.zapis.json.gz');
  check(k64.v === 3 && !!k64.korona, 'zapis Korony w sesjach z 0.64.0 (v3)');
  const g = loadGame(k64);
  check(g.war !== null && JSON.stringify(g.toSave().korona ?? null) === 'null' && g.toSave().v === 2, 'v3 wczytany (pole korona przenosi KoronaSes, sama gra zapisuje v2)');
}

// ---------- 3. zapis z nowszej gry, zapis zepsuty ----------
console.log('3. Nowszy i zły zapis');
{
  const d = read<SaveData>('0.65.0-najazd.zapis.json.gz');
  const e1 = errOf(() => loadGame({ ...d, rev: SAVE_REV + 1, gv: '0.70.0' }));
  check(e1?.kind === 'nowszy' && e1.message.includes('0.70.0') && e1.message.includes(GAME_VERSION) && /Odśwież/.test(e1.message), `nowsza rewizja: ${e1?.message}`);
  const e2 = errOf(() => loadGame({ ...d, v: 4 }));
  check(e2?.kind === 'nowszy', `nowszy rodzaj zapisu (v4): ${e2?.kind}`);
  const e3 = errOf(() => checkSave({ hello: 1 }));
  check(e3?.kind === 'zly' && /nie jest zapis/.test(e3.message), `nie-zapis: ${e3?.message}`);
  const e4 = errOf(() => loadGame({ ...d, v: 0 }));
  check(e4?.kind === 'zly', `v0: ${e4?.message}`);
}

// ---------- 4. powtórki: stare z inną symulacją → jasny komunikat; z tą samą (v4, 0.64.0 i 0.65.0) → ta sama gra ----------
console.log('4. Powtórki');
for (const f of replays) {
  const r = read<ReplayData & { _sum: { steps: number; units: number; buildings: number; res: Record<string, number>[] } }>(f);
  if (r.v < REPLAY_VERSION) {
    const e = errOf(() => replayGame(r));
    check(e?.kind === 'powtorka' && e.message.includes(`v${r.v}`) && e.message.includes(GAME_VERSION) && /0\.(33|62|63|64)/.test(e.message), `${f}: ${e?.message.slice(0, 120)}…`);
    continue;
  }
  const h = replayGame(JSON.parse(JSON.stringify(r)) as ReplayData);
  let k = 0;
  while (h.steps < r.end) { while (k < r.cmds.length && r.cmds[k][0] <= h.steps) { h.command(r.cmds[k][1], r.cmds[k][2]); k++; } h.step(1 / 30); }
  const s = r._sum;
  const ok = h.units.length === s.units && h.buildings.length === s.buildings && JSON.stringify(h.players.map(p => p.res)) === JSON.stringify(s.res);
  check(ok, `${f} (v${r.v}): odtworzona w ${GAME_VERSION} tak samo jak w ${verOf(f)} (${h.units.length} jedn., ${h.buildings.length} bud.)`);
}
{
  const g = new Game({ seed: 'zapisy-66', size: 96, type: 'lad' }, { mode: 'obrona', players: 1, beasts: false, nations: false, events: false });
  for (let i = 0; i < 30 * 5; i++) g.step(1 / 30);
  const r = g.toReplay();
  check(r.ver === GAME_VERSION && !errOf(() => replayGame(r)), `nowa powtórka pamięta wersję gry (${r.ver})`);
  const e = errOf(() => replayGame({ ...r, v: r.v + 1, ver: '0.70.0' }));
  check(e?.kind === 'nowszy' && e.message.includes('0.70.0'), `powtórka z nowszej gry: ${e?.message}`);
}

console.log(failures ? `\nBłędów: ${failures}` : '\nWszystko w porządku.');
process.exit(failures ? 1 : 0);
