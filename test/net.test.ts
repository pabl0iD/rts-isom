// Test serwera meczowego: dwóch klientów zakłada pokój, wybiera frakcje, rozmawia na czacie, gra w Najazd Hord
// i Podbój z mgłą wojny. Sprawdza migawki binarne (różnicowe, filtrowane mgłą). Uruchom: npm run test:net
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';
import { SNAP_UNIT_FIELDS, ServerMsg, decodeSnapshot } from '../src/net/protocol';

let failures = 0;
const check = (ok: boolean, msg: string) => { if (!ok) { failures++; console.log('  BŁĄD:', msg); } else console.log('  ok:', msg); };
const PORT = 18000 + Math.floor(Math.random() * 1000);
const srv = spawn('node', ['dist/server.cjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' });
await new Promise(r => setTimeout(r, 800));

interface Client { ws: WebSocket; msgs: ServerMsg[]; snaps: ReturnType<typeof decodeSnapshot>[]; bytes: number[]; }
function client(): Promise<Client> {
  return new Promise(res => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    const c: Client = { ws, msgs: [], snaps: [], bytes: [] };
    ws.on('message', (data, binary) => {
      if (binary) {
        const b = data as Buffer; c.bytes.push(b.length);
        const snap = decodeSnapshot(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer);
        // gospodarz P2P dostaje migawki jako Uint8Array (także wycinek większego bufora)
        if (!c.snaps.length) { const view = decodeSnapshot(new Uint8Array(b)); const pad = new Uint8Array(b.length + 8); pad.set(b, 5); const part = decodeSnapshot(pad.subarray(5, 5 + b.length)); check(JSON.stringify(view) === JSON.stringify(snap) && JSON.stringify(part) === JSON.stringify(snap), 'migawka czytana także z Uint8Array'); }
        c.snaps.push(snap);
      }
      else c.msgs.push(JSON.parse(String(data)));
    });
    ws.on('open', () => res(c));
  });
}
const sendTo = (c: Client, m: object) => c.ws.send(JSON.stringify(m));
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const last = <T extends ServerMsg['t']>(c: Client, t: T) => [...c.msgs].reverse().find(m => m.t === t) as Extract<ServerMsg, { t: T }> | undefined;

for (const mode of ['najazd', 'podboj'] as const) {
  console.log(`tryb ${mode}:`);
  const a = await client(), b = await client();
  sendTo(a, { t: 'create', name: 'Ala', mode, params: { seed: 'siec-1', size: 128, type: 'kontynent' }, opts: { regicide: true, fog: true, waves: 3 }, faction: 'azja' });
  await wait(200);
  const code = last(a, 'lobby')!.code;
  sendTo(b, { t: 'join', name: 'Bolek', code, faction: 'arabia' });
  await wait(200);
  sendTo(b, { t: 'chat', text: 'cześć!', allies: false });
  await wait(200);
  const lob = last(a, 'lobby')!;
  check(lob.players.length === 2 && lob.players[1].faction === 'arabia', `lobby: 2 graczy, frakcje ${lob.players.map(p => p.faction).join('/')}`);
  check(last(a, 'chat')?.text === 'cześć!', 'czat w lobby dociera do drugiego gracza');
  sendTo(a, { t: 'start' });
  await wait(1500);
  const st = last(a, 'start')!;
  check(!!st && st.factions[0] === 'azja' && st.factions[1] === 'arabia', 'start: frakcje z lobby');
  if (mode === 'najazd') check(st.allies[0] === st.allies[1] && st.ai[2] === true && st.ai[3] === true, 'najazd: gracze w sojuszu, Horda i bestie jako drużyny komputera');
  else check(st.allies[0] !== st.allies[1], 'podbój: gracze wrogami');
  check(a.snaps.length >= 10, `migawki: ${a.snaps.length} w 1,5 s`);
  const known = new Map<number, number>();
  for (const s of a.snaps) { for (let i = 0; i < s.units.length; i += SNAP_UNIT_FIELDS) known.set(s.units[i], s.units[i + 2]); for (const id of s.gone) known.delete(id); }
  const teams = new Set(known.values());
  if (mode === 'podboj') check(!teams.has(1), `mgła: Ala nie dostaje jednostek Bolka (drużyny w migawkach: ${[...teams].join(',')})`);
  if (mode === 'podboj') {
    // dyplomacja: obustronny sojusz odsłania jednostki sojusznika
    const from = a.snaps.length;
    sendTo(a, { t: 'cmd', c: { t: 'diplo', to: 1, ally: true } });
    sendTo(b, { t: 'cmd', c: { t: 'diplo', to: 0, ally: true } });
    await wait(600);
    const seen = new Set<number>();
    for (const s of a.snaps.slice(from)) for (let i = 0; i < s.units.length; i += SNAP_UNIT_FIELDS) seen.add(s.units[i + 2]);
    check(seen.has(1) && (a.snaps.at(-1)!.info.al[0] & 2) === 2, 'sojusz przez sieć: Ala widzi jednostki Bolka');
    sendTo(a, { t: 'cmd', c: { t: 'diplo', to: 1, ally: false } });
    await wait(300);
    check(a.snaps.at(-1)!.info.win === null && (a.snaps.at(-1)!.info.al[0] & 2) === 0, 'zerwanie sojuszu, gra trwa dalej');
  }
  else check(teams.has(1), 'najazd: sojusznik widzi jednostki sojusznika');
  const later = a.bytes.slice(3);
  const avg = later.reduce((x, y) => x + y, 0) / Math.max(1, later.length);
  check(a.bytes[0] > avg, `różnicowe: pierwsza migawka ${a.bytes[0]} B, kolejne średnio ${avg.toFixed(0)} B`);
  // komenda: chłopi Ali idą kawałek dalej
  const mine = [...known].filter(([, t]) => t === 0).map(([id]) => id);
  sendTo(a, { t: 'chat', text: 'tylko do sojusznika', allies: true });
  sendTo(a, { t: 'cmd', c: { t: 'move', ids: mine, x: st.spawns[0][0] + 6, y: st.spawns[0][1] + 6 } });
  await wait(800);
  const gotAlly = b.msgs.some(m => m.t === 'chat' && m.text === 'tylko do sojusznika');
  check(mode === 'najazd' ? gotAlly : !gotAlly, `czat do sojuszników ${mode === 'najazd' ? 'dociera do sojusznika' : 'nie dociera do wroga'}`);
  const moved = a.snaps.slice(-5).some(s => s.units.length > 0);
  check(moved, 'po rozkazie migawki niosą ruch jednostek');
  a.ws.close(); b.ws.close();
  await wait(300);
}
srv.kill();
console.log(failures ? `\n${failures} błędów` : '\nSieć w porządku');
process.exit(failures ? 1 : 0);
