// Test serwera meczowego: dwóch klientów zakłada pokój, wybiera frakcje, rozmawia na czacie, gra w Najazd Hord
// i Podbój z mgłą wojny. Sprawdza migawki binarne (różnicowe, filtrowane mgłą). Uruchom: npm run test:net
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';
import { ClientView, SNAP_UNIT_FIELDS, ServerMsg, chunks, decodeBuilding, decodeSnapshot, decodeTrophies, encodeSnapshot } from '../src/net/protocol';
import { Game } from '../src/sim/game';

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
  // 0.62 (T17): migawka niesie rzadkie surowce gracza [księgi, sól] i liczbę Bibliotek
  const rk = a.snaps.at(-1)!.info.rk;
  check(Array.isArray(rk) && rk.length === 2 && rk[0] === 0 && rk[1] === 0 && a.snaps.at(-1)!.info.lb === 0, `migawka: księgi ${JSON.stringify(rk)}, Biblioteki ${a.snaps.at(-1)!.info.lb}`);
  // 0.62 (runda 12): komenda unscribe (wypuszcza jednego skrybę) przechodzi przez serwer; zła albo bez Biblioteki niczego nie psuje
  { const n0 = a.snaps.length;
    sendTo(a, { t: 'cmd', c: { t: 'unscribe', bld: -1 } }); sendTo(a, { t: 'cmd', c: { t: 'unscribe' } }); sendTo(b, { t: 'cmd', c: { t: 'unscribe', bld: 'x' } });
    await wait(300);
    check(a.snaps.length > n0 && srv.exitCode === null, `unscribe przez sieć: serwer działa dalej (${a.snaps.length - n0} migawek)`); }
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
  if (mode === 'podboj') {
    // widz: dołącza do trwającej gry, widzi obie strony (bez mgły), jego rozkazy nic nie robią, może przełączyć widok
    const w = await client();
    sendTo(w, { t: 'join', name: 'Czesio', code, faction: 'europa' });
    await wait(900);
    const ws0 = last(w, 'start');
    check(!!ws0 && ws0.watch === true, 'widz dostaje start z oznaczeniem widza');
    const seenW = new Set<number>();
    for (const s of w.snaps) for (let i = 0; i < s.units.length; i += SNAP_UNIT_FIELDS) seenW.add(s.units[i + 2]);
    check(seenW.has(0) && seenW.has(1), `widz widzi obie strony (${[...seenW].join(',')})`);
    sendTo(w, { t: 'cmd', c: { t: 'move', ids: mine, x: 1, y: 1 } });
    sendTo(w, { t: 'watch', team: 1 });
    await wait(600);
    check(last(w, 'start')?.team === 1, 'widz przełącza widok na drugą drużynę');
    check(a.msgs.some(m => m.t === 'chat' && m.text.includes('Czesio ogląda')), 'gracze wiedzą o widzu');
    // powtórka na prośbę
    sendTo(a, { t: 'replay' });
    await wait(700);
    const parts = a.msgs.filter(m => m.t === 'replaypart') as Extract<ServerMsg, { t: 'replaypart' }>[];
    const rp = parts.length && parts.length === parts[0].n ? JSON.parse(parts.sort((x, y) => x.i - y.i).map(x => x.part).join('')) : null;
    check(!!rp && rp.kind === 'korona-powtorka' && rp.cmds.length >= 3 && !rp.cmds.some((c: [number, number, { t: string; x?: number }]) => c[2].t === 'move' && c[2].x === 1), `powtórka gry sieciowej: rozkazy graczy bez rozkazów widza (${rp?.cmds.length})`);
    w.ws.close();
  }
  a.ws.close(); b.ws.close();
  await wait(300);
}
// ---------- zapis gry sieciowej, kontynuacja w poczekalni, pauza, namiestnik ----------
console.log('zapis i kontynuacja:');
{
  const parts = (c: Client, auto: boolean) => {
    const got = c.msgs.filter(m => m.t === 'savepart' && m.auto === auto) as Extract<ServerMsg, { t: 'savepart' }>[];
    if (!got.length) return null;
    const id = got.at(-1)!.id, mine = got.filter(m => m.id === id).sort((x, y) => x.i - y.i);
    return mine.length === mine[0].n ? JSON.parse(mine.map(m => m.part).join('')) : null;
  };
  const a = await client(), b = await client();
  sendTo(a, { t: 'create', name: 'Ala', mode: 'podboj', params: { seed: 'siec-zapis', size: 128, type: 'kontynent' }, opts: { regicide: false, fog: true }, faction: 'azja' });
  await wait(200);
  sendTo(b, { t: 'join', name: 'Bolek', code: last(a, 'lobby')!.code, faction: 'arabia' });
  await wait(200);
  sendTo(a, { t: 'start' });
  await wait(1500);
  // pauza: migawki przestają płynąć, czas gry stoi
  sendTo(b, { t: 'pause', on: true });
  await wait(300);
  check(last(a, 'paused')?.on === true && last(a, 'paused')?.by === 'Bolek', 'pauza dociera do wszystkich z imieniem');
  const n0 = a.snaps.length, t0 = a.snaps.at(-1)!.info.time;
  await wait(600);
  check(a.snaps.at(-1)!.info.time === t0, `w pauzie czas gry stoi (${t0.toFixed(1)} s, migawek ${a.snaps.length - n0})`);
  sendTo(a, { t: 'pause', on: false });
  await wait(500);
  check(a.snaps.at(-1)!.info.time > t0, 'po wznowieniu gra rusza');
  // zapis ręczny trafia do obu graczy
  sendTo(b, { t: 'save' });
  await wait(500);
  const sa = parts(a, false), sb = parts(b, false);
  check(!!sa && !!sb && sa.time === sb.time && sa.opts.names[0] === 'Ala' && sa.opts.names[1] === 'Bolek', `zapis ręczny u obu graczy (${sa ? Math.round(JSON.stringify(sa).length / 1024) : 0} KB, ${sa?.time.toFixed(1)} s)`);
  // Bolek się rozłącza: namiestnik + autozapis
  b.ws.close();
  await wait(500);
  check(a.msgs.some(m => m.t === 'chat' && m.team === -1 && /namiestnik/.test(m.text)), 'rozłączenie: komunikat o namiestniku');
  check(!!parts(a, true), 'rozłączenie: autozapis u gracza, który został');
  const b2 = await client();
  sendTo(b2, { t: 'join', name: 'Bolek', code: last(a, 'lobby')!.code });
  await wait(400);
  check(last(b2, 'start')?.team === 1, 'powrót pod tym samym imieniem na swoje miejsce');
  a.ws.close(); b2.ws.close();
  await wait(300);
  // następnego dnia: Bolek zakłada pokój i wczytuje zapis; Ala dołącza i wraca na miejsce 0
  const c = await client(), d = await client();
  sendTo(c, { t: 'create', name: 'Bolek', mode: 'najazd', params: { seed: 'inny', size: 128, type: 'wyspy' }, opts: {}, faction: 'azja' });
  await wait(200);
  // dopychamy zapis polskimi znakami, by przeszedł w kilku kawałkach przez limit wiadomości serwera
  const txt = JSON.stringify({ ...sb, _pad: 'żółć'.repeat(15000) });
  const pcs = chunks(txt), n = pcs.length;
  pcs.forEach((part, i) => sendTo(c, { t: 'loadpart', i, n, part }));
  await wait(300);
  const lob = last(c, 'lobby')!;
  check(!!lob.load && lob.load.names.join() === 'Ala,Bolek' && lob.mode === 'podboj', `poczekalnia pokazuje kontynuację (${lob.load?.names.join(', ')}, ${lob.mode}; zapis w ${n} kawałkach)`);
  sendTo(d, { t: 'join', name: 'Ala', code: lob.code, faction: 'arabia' });
  await wait(200);
  sendTo(c, { t: 'start' });
  await wait(1200);
  const sc = last(c, 'start'), sd = last(d, 'start');
  check(sc?.team === 1 && sd?.team === 0, `miejsca po imieniu: Bolek ${sc?.team}, Ala ${sd?.team}`);
  check(sc?.params.seed === 'siec-zapis' && c.snaps.at(-1)!.info.time >= sb.time, `gra toczy się dalej z zapisu (${c.snaps.at(-1)?.info.time.toFixed(1)} s ≥ ${sb.time.toFixed(1)} s)`);
  c.ws.close(); d.ws.close();
  await wait(300);
  // gospodarz sam: brakujące miejsce prowadzi namiestnik, a kolega może dołączyć później
  const e = await client();
  sendTo(e, { t: 'create', name: 'Bolek', mode: 'podboj', params: { seed: 'x', size: 128, type: 'kontynent' }, opts: {} });
  await wait(200);
  pcs.forEach((part, i) => sendTo(e, { t: 'loadpart', i, n, part }));
  await wait(200);
  sendTo(e, { t: 'start' });
  await wait(800);
  check(last(e, 'start')?.team === 1, 'kontynuacja w pojedynkę: gospodarz na swoim miejscu');
  const f = await client();
  sendTo(f, { t: 'join', name: 'Ala', code: last(e, 'lobby')!.code });
  await wait(400);
  check(last(f, 'start')?.team === 0, 'Ala dołącza do trwającej kontynuacji i przejmuje osadę od namiestnika');
  e.ws.close(); f.ws.close();
  await wait(200);
}
// ---------- łącze: sygnał życia, obecność, odcięcie milczącego gracza i powrót ----------
{
  console.log('łącze:');
  const port2 = PORT + 1;
  const srv2 = spawn('node', ['dist/server.cjs'], { env: { ...process.env, PORT: String(port2), SILENT_MS: '3000' }, stdio: 'pipe' });
  await new Promise(r => setTimeout(r, 800));
  const conn = (): Promise<Client> => new Promise(res => {
    const ws = new WebSocket(`ws://localhost:${port2}/ws`);
    const c: Client = { ws, msgs: [], snaps: [], bytes: [] };
    ws.on('message', (data, binary) => { if (binary) c.snaps.push(decodeSnapshot((data as Buffer).buffer.slice((data as Buffer).byteOffset, (data as Buffer).byteOffset + (data as Buffer).length) as ArrayBuffer)); else c.msgs.push(JSON.parse(String(data))); });
    ws.on('open', () => res(c));
  });
  const a = await conn(), b = await conn();
  sendTo(a, { t: 'create', name: 'Ala', mode: 'najazd', params: { seed: 'lacze', size: 128, type: 'kontynent' }, opts: { waves: 3 }, faction: 'europa' });
  await wait(200);
  const code = last(a, 'lobby')!.code;
  sendTo(b, { t: 'join', name: 'Bolek', code, faction: 'azja' });
  await wait(200);
  sendTo(a, { t: 'start' });
  await wait(1200);
  sendTo(a, { t: 'ping', ts: 1234 });
  await wait(300);
  check(last(a, 'pong')?.ts === 1234, 'ping: serwer odpowiada tym samym znacznikiem');
  sendTo(b, { t: 'ping', ts: 1 });
  await wait(1200);
  const pr = last(a, 'presence');
  check(!!pr && pr.players.length === 2 && pr.players.every(p => p.on), `obecność: obaj w grze (${JSON.stringify(pr?.players)})`);
  // Bolek milknie (np. uśpiony telefon), Ala wysyła sygnały co sekundę
  for (let i = 0; i < 6; i++) { sendTo(a, { t: 'ping', ts: i }); await wait(1000); }
  const pr2 = last(a, 'presence');
  check(!!pr2 && pr2.players.find(p => p.name === 'Bolek')?.on === false && pr2.players.find(p => p.name === 'Ala')?.on === true, `milczący gracz odcięty, namiestnik przejmuje (${JSON.stringify(pr2?.players)})`);
  check(a.msgs.some(m => m.t === 'chat' && m.text.includes('Bolek rozłączony')), 'pozostali dowiadują się o rozłączeniu');
  // powrót tym samym imieniem (jak samodzielne łączenie w kliencie)
  const b2 = await conn();
  sendTo(b2, { t: 'join', name: 'Bolek', code, faction: 'azja' });
  await wait(800);
  check(!!last(b2, 'start') && b2.snaps.length > 0, 'Bolek wraca do gry tym samym imieniem');
  sendTo(a, { t: 'ping', ts: 9 }); sendTo(b2, { t: 'ping', ts: 9 });
  await wait(1200);
  check(last(a, 'presence')!.players.every(p => p.on), 'po powrocie obaj znów w grze');
  for (const c of [a, b, b2]) c.ws.close();
  srv2.kill();
}

// 0.63 (T39): migawka niesie sól (całe worki), trofea (maska), żupy w widoku miejsc i poziom Biblioteki (Uniwersytet)
{
  console.log('migawka: sól i trofea');
  const g = new Game({ seed: 'siec-63', size: 256, type: 'kontynent' }, { mode: 'podboj', players: 2, beasts: true, events: false });
  const P = g.players[0];
  P.rare.sol = 12.7; P.trophies = ['mapy', 'luska'];
  P.techs.push('epoka1', 'uniwersytet');
  const th = g.buildings.find(b => b.team === 0 && b.kind === 'townhall')!;
  const lib = g.addBuilding('biblioteka', 0, th.x + 5, th.y, true);
  const zs = g.places!.s.sites.filter(s => s.kind === 'zupa');
  const near = zs.find(s => s.home === 0)!; near.owner = 0;
  const rich = zs.find(s => s.rich)!;
  g.visionFor(0)!.exploreAll();
  const snap = decodeSnapshot(encodeSnapshot(g, 0, -1, [], new ClientView()));
  check(snap.info.rk?.[1] === 12, `rk[1] = ${snap.info.rk?.[1]} (sól ułamkowa w dół)`);
  check(snap.info.tr === 0b101 && decodeTrophies(snap.info.tr!).join(',') === 'mapy,luska', `trofea: ${snap.info.tr} → ${decodeTrophies(snap.info.tr ?? 0)}`);
  const sites = snap.info.dv?.pl?.sites ?? [];
  const sn = sites.find(s => s.id === near.id), sr = sites.find(s => s.id === rich.id);
  check(!!sn && sn.home === 0 && sn.owner === 0 && !sn.rich, `bliska żupa w widoku: ${JSON.stringify(sn)}`);
  check(!!sr && sr.rich === true && sr.home === undefined, `bogata żupa w widoku: ${JSON.stringify(sr)}`);
  check((snap.info.dv?.pl?.sr ?? 0) === 1, `soli na minutę: ${snap.info.dv?.pl?.sr}`);
  const bl = snap.info.b.find(b => b[0] === lib.id);
  check(!!bl && decodeBuilding(bl).lv === 1, `Biblioteka jako Uniwersytet: lv ${bl ? decodeBuilding(bl).lv : '-'}`);
}

// 0.64: Korona w sesjach w poczekalni: kses przechodzi przez sanitizeOpts, poczekalnia niesie rody
{
  console.log('Korona w sesjach: poczekalnia');
  const { sanitizeOpts } = await import('../src/net/rooms');
  check(sanitizeOpts({ kses: { houses: 8 } } as never).kses?.houses === 8 && sanitizeOpts({ kses: { houses: 5 } } as never).kses?.houses === 6 && !sanitizeOpts({}).kses, 'sanitizeOpts zachowuje kses (4/6/8)');
  const a = await client();
  sendTo(a, { t: 'create', name: 'Ala', mode: 'podboj', params: { seed: 'siec-ks', size: 512, type: 'kontynent' }, opts: { regicide: false, fog: true, waves: 12, kses: { houses: 6 } }, faction: 'azja' });
  await wait(300);
  const lob = last(a, 'lobby');
  check(!!lob?.kor && lob.kor.houses === 6 && lob.kor.rows[0].lord === 'Ala' && lob.kor.rows.slice(1).every(r => r.cpu), `poczekalnia z kses ma rody (${lob?.kor?.rows.map(r => r.lord || 'komputer').join(', ')})`);
  a.ws.close();
}

srv.kill();
console.log(failures ? `\n${failures} błędów` : '\nSieć w porządku');
process.exit(failures ? 1 : 0);
