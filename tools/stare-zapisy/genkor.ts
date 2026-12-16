// @ts-nocheck — pliki budowane z aliasem @old (worktree starej wersji), poza zwykłym sprawdzaniem typów
// Zapis Korony w sesjach (v3) ze starej wersji: pokój z 6 rodami, 2 ludzi, kilka minut gry, „Zakończ wieczór”.
import { RoomServer } from '@old/net/rooms';
import { DEFAULT_OPTIONS } from '@old/net/protocol';
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const VER = process.env.VER!, OUT = process.env.OUT!;
let clock = Date.UTC(2026, 11, 19, 18, 0);
const conn = () => { const c: any = { msgs: [], saves: [], parts: new Map(), open: true, send(d: any) { if (typeof d !== 'string') return; const m = JSON.parse(d); if (m.t === 'savepart') { const buf = c.parts.get(m.id) ?? Array(m.n).fill(''); buf[m.i] = m.part; c.parts.set(m.id, buf); if (buf.every((x: string) => x)) { c.parts.delete(m.id); c.saves.push({ d: JSON.parse(buf.join('')), auto: m.auto }); } return; } c.msgs.push(m); }, isOpen: () => c.open, buffered: () => 0 }; return c; };
const rs: any = new RoomServer({ manual: true, now: () => clock, silentMs: 1e12 } as any);
const a = conn(), b = conn();
rs.handle(a, { t: 'create', name: 'Ala', mode: 'podboj', params: { seed: 'stara-korona', size: 512, type: 'kontynent' }, opts: { ...DEFAULT_OPTIONS, kses: { houses: 6 } }, faction: 'europa' });
const code = [...a.msgs].reverse().find((m: any) => m.t === 'lobby').code;
rs.handle(b, { t: 'join', name: 'Bolek', code, faction: 'azja' });
rs.handle(a, { t: 'start' });
for (let t = 0; t < 300; t += 10) { rs.advance(code, 10); clock += 10000; }
rs.handle(a, { t: 'evening' });
for (let t = 0; t < 4; t++) { rs.advance(code, 1); clock += 1000; }
const s = a.saves.filter((x: any) => !x.auto).pop() ?? a.saves.pop();
console.log(VER, 'korona', `v${s.d.v}`, s.auto ? 'auto' : 'koniec wieczoru', `${Math.round(JSON.stringify(s.d).length / 1024)} KB`, 'zapisów:', a.saves.length);
writeFileSync(`${OUT}/${VER}-korona.zapis.json.gz`, gzipSync(JSON.stringify(s.d)));
