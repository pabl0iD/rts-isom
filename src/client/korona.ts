// Korona w kliencie: adres serwera, konto w tej przeglądarce i panel ze stanem świata (sezon, rody, korona, ranking).
import type { KoronaInfo, KoronaMe } from '../net/protocol';
import { FACTIONS } from '../sim/rules';
import { holdText } from '../sim/war';
import { UNITY_RULE } from '../sim/korona-rules';

/** Konto Korony zapamiętane w przeglądarce (osobno dla każdego serwera). */
export interface KoronaAccount { name: string; key: string; season?: number; house?: number; }
const STORE = 'korona-konta';

/** Adres stanu Korony (HTTP) z adresu serwera gry (WebSocket). */
export function koronaApi(wsUrl: string): string | null {
  try {
    const u = new URL(wsUrl);
    if (u.protocol !== 'ws:' && u.protocol !== 'wss:') return null;
    u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
    u.pathname = '/api/korona'; u.search = ''; u.hash = '';
    return u.toString();
  } catch { return null; }
}
const hostOf = (wsUrl: string) => { try { return new URL(wsUrl).host; } catch { return wsUrl; } };

export function loadAccount(wsUrl: string): KoronaAccount | null {
  try { return (JSON.parse(localStorage.getItem(STORE) || '{}') as Record<string, KoronaAccount>)[hostOf(wsUrl)] ?? null; } catch { return null; }
}
export function saveAccount(wsUrl: string, a: KoronaAccount) {
  try {
    const all = JSON.parse(localStorage.getItem(STORE) || '{}') as Record<string, KoronaAccount>;
    all[hostOf(wsUrl)] = a;
    localStorage.setItem(STORE, JSON.stringify(all));
  } catch { /* bez pamięci: konto tylko do końca sesji */ }
}

/** Czas słownie, zwięźle: „9 d 4 h”, „3 h 20 min”, „12 min”. */
export function dur(sec: number): string {
  sec = Math.max(0, Math.round(sec));
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${Math.max(1, m)} min`;
}
const clock = (ms: number) => new Date(ms).toLocaleString('pl-PL', { weekday: 'short', hour: '2-digit', minute: '2-digit' });

/** „1 ziemia”, „3 ziemie”, „5 ziem”. */
export function lands(n: number): string {
  const m10 = n % 10, m100 = n % 100;
  return `${n} ${n === 1 ? 'ziemia' : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 'ziemie' : 'ziem'}`;
}

const LORD: Record<KoronaInfo['houses'][number]['lord'], string> = { gracze: 'gracze w grze', namiestnik: 'namiestnik', komputer: 'komputer' };

function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

/** Krótki stan na górny pasek w grze. */
export function koronaChip(i: KoronaInfo): string {
  // 0.64: Korona w sesjach: wieczór i czas do końca sezonu (czas gry)
  if (i.ses) return i.ses.over ? 'Korona · sezon rozstrzygnięty' : `Korona · wieczór ${i.ses.evening} · ${dur(i.ses.length - i.ses.played)}`;
  return i.state === 'trwa' ? `Korona · ${dur((i.ends - i.now) / 1000)}` : 'Korona · przerwa';
}

/**
 * Panel stanu Korony. pick: wybrany ród (pierwsze wejście w sezonie), mine: mój ród w tym sezonie (−1: jeszcze żaden).
 * onPick: kliknięcie rodu (null: wybór niemożliwy, np. w grze).
 */
export function renderKorona(box: HTMLElement, i: KoronaInfo | null, o: { mine: number; pick: number; me?: string; colors: string[]; onPick: ((t: number) => void) | null; onEvening?: () => void;
  /** 0.65, Korona w sesjach: widz (spóźniony gracz) obejmuje ród komputera albo dołącza do rodu, z którego ktoś jest w grze. */
  onLate?: (t: number, join: boolean) => void }) {
  if (!i) { box.replaceChildren(h('p', { className: 'kstat', textContent: 'Łączę z serwerem Korony…' })); return; }
  const kids: Node[] = [];
  if (i.note) kids.push(h('p', { className: 'kstat', innerHTML: `<b>${i.note}</b>` }));
  if (i.state === 'przerwa') {
    kids.push(h('p', { className: 'kstat', innerHTML: `<b>Przerwa między sezonami.</b> Sezon ${i.season} ruszy ${i.next ? clock(i.next) : 'za chwilę'}, na nowej mapie.` }));
  } else {
    if (i.ses) {
      const s = i.ses;
      kids.push(h('p', { className: 'kstat', innerHTML: `<b>Korona w sesjach</b> · wieczór ${s.evening} · sezon ${dur(s.played)} z ${dur(s.length)} (do końca <b>${dur(s.length - s.played)}</b> gry) · mapa ${i.size}×${i.size}` }));
      if (s.over) kids.push(h('p', { className: 'kstat', innerHTML: `<b>Sezon rozstrzygnięty:</b> ${s.over.winner} (${s.over.why}).` }));
      if (o.onLate && !s.over) kids.push(h('p', { className: 'klate', innerHTML: '<b>Wieczór już trwa.</b> Wybierz ród poniżej: <b>Obejmij</b> ród prowadzony przez komputer (wojsko, budowle i skarbiec zostają, dostajesz rozejm) albo <b>Dołącz do rodu</b> kolegi, który jest w grze (wspólne rządy). Do tego czasu oglądasz grę.' }));
      if (o.onEvening) {
        const eb = h('button', { type: 'button', className: 'kevening', textContent: 'Zakończ wieczór' });
        eb.addEventListener('click', o.onEvening);
        kids.push(eb, h('p', { className: 'sub', textContent: 'Ty jesteś gospodarzem: ten przycisk (albo Menu → Zapisy) zapisuje grę u wszystkich. Następnym razem pokój z „Kontynuuj Koronę” założy dowolny z was.' }));
      } else if (!o.onLate) kids.push(h('p', { className: 'sub', textContent: `Wieczór kończy gospodarz: ${s.host || '?'} (Menu → Zapisy → „Zakończ wieczór”). Zapis jest wtedy u wszystkich; następnym razem pokój z „Kontynuuj Koronę” założy dowolny z was.` }));
    } else {
      const day = Math.floor((i.now - i.started) / 86400e3) + 1, days = Math.round((i.ends - i.started) / 86400e3);
      kids.push(h('p', { className: 'kstat', innerHTML: `<b>Sezon ${i.season}</b> · dzień ${day} z ${days} · do końca <b>${dur((i.ends - i.now) / 1000)}</b> · mapa ${i.size}×${i.size}` }));
    }
    const byLands = [...i.houses].sort((a, b) => b.lands - a.lands), lead = byLands[0];
    const tie = !lead || lead.lands === byLands[1]?.lands;
    const crown = h('div', { className: 'crown' });
    crown.innerHTML = i.holder >= 0
      ? `<b>${i.houses[i.holder]?.name ?? '?'}</b> zbiera przewagę (${i.need}+ z ${i.total} ziem): korona za <b>${dur(i.holdLeft)}</b> trzymania. Gdy straci przewagę, postęp powoli maleje.`
      : `Koronę zdobywa jeden ród (sojusznicy się nie liczą), który utrzyma ${i.need} z ${i.total} ziem (${Math.round(i.share * 100)}%) łącznie przez ${holdText(i.hold)}. Liczą się grody, warownie i budowle w ich pobliżu. Po czasie sezonu wygrywa ród z największą liczbą ziem. ${tie ? `Na razie nikt nie prowadzi (najwięcej: ${lands(lead?.lands ?? 0)}).` : `Teraz prowadzi: <b>${lead.name}</b> (${lands(lead.lands)}).`}`;
    // 0.65: zjednoczenie ludów to chwała, nie koniec sezonu (jedno zdanie zasady + kto już zjednoczył)
    const uni = i.ses?.unified ?? [];
    crown.append(h('p', { className: 'kunity', textContent: UNITY_RULE + (uni.length ? ` Zjednoczyli ludy: ${uni.map(t => i.houses[t]?.name ?? '?').join(', ')}.` : '') }));
    const bar = h('div', { className: 'bar' }, h('i'));
    (bar.firstChild as HTMLElement).style.width = `${Math.min(100, ((lead?.lands ?? 0) / Math.max(1, i.need)) * 100)}%`;
    crown.append(bar);
    kids.push(crown);
    const list = h('div', { className: 'houses' });
    for (const x of i.houses) {
      const full = x.members >= i.maxMembers;
      // widz w sesjach: „Obejmij” ród komputera (żywy) albo „Dołącz do rodu” z kimś w grze
      const late = o.onLate && !i.ses?.over ? (x.open && x.alive ? 'take' : !x.open && x.online > 0 && !full ? 'join' : '') : '';
      const b = h('button', { type: 'button', className: 'house' + (x.team === o.mine ? ' mine' : x.team === o.pick ? ' on' : '') + (x.alive ? '' : ' down') + (late ? ' late' : ''), disabled: late ? false : !o.onPick || o.mine >= 0 || full });
      const sw = h('i', { className: 'sw' }); sw.style.background = o.colors[x.color] ?? '#888';
      const state = !x.alive ? `pokonany${x.revive >= 0 ? `, odrodzi się za ${dur(x.revive)}` : ''}`
        : i.ses ? `${x.open ? 'komputer · wolny' : sesLords(x)}${x.shield > 0 ? ` · rozejm ${dur(x.shield)}` : ''}${x.siege ? ' · oblegany' : ''}${x.ward ? ' · tarcza' : ''}${i.ses.unified?.includes(x.team) ? ' · zjednoczył ludy' : ''}`
        : `${x.open ? 'wolny: obejmie go każdy' : `${LORD[x.lord]}${x.elder ? ` (starszy: ${x.elder})` : ''} · z zaproszeniem`}${x.shield > 0 ? ` · rozejm ${dur(x.shield)}` : ''}${x.siege ? ' · oblegany' : ''}${x.ward ? ' · tarcza' : ''}`;
      b.append(sw, h('b', { textContent: x.name }), h('span', { className: 'n', textContent: lands(x.lands) }),
        h('small', { textContent: i.ses ? `${FACTIONS[x.faction]?.name ?? x.faction} · ${state}` : `${FACTIONS[x.faction]?.name ?? x.faction} · członków ${x.members}${x.online ? ` (w grze ${x.online})` : ''}${full ? ' · pełny' : ''} · ${state}` }));
      b.title = x.team === o.mine ? 'Twój ród w tym sezonie' : late === 'take' ? 'Obejmujesz ród prowadzony przez komputer: wojsko, budowle i skarbiec zostają, 10 minut rozejmu' : late === 'join' ? `Wspólne rządy z: ${(x.who ?? []).map(w => w.name).join(', ')} (wspólne wojsko, budowle i skarbiec)` : i.ses ? (x.open ? 'Ród prowadzi komputer: obejmie go nowy gracz (w poczekalni albo w trakcie wieczoru)' : `Władcy: ${(x.who ?? []).map(w => w.name).join(', ') || x.elder}`) : full ? 'Ród jest pełny' : x.open ? 'Ród prowadzi komputer: obejmiesz władzę (z rozejmem na start)' : 'Ród ma władcę: wejdziesz z kodem zaproszenia od starszego rodu';
      if (late) {
        b.append(h('em', { className: 'kact', textContent: late === 'take' ? 'Obejmij' : 'Dołącz do rodu' }));
        b.addEventListener('click', () => o.onLate!(x.team, late === 'join'));
      } else if (o.onPick && o.mine < 0 && !full) b.addEventListener('click', () => o.onPick!(x.team));
      list.append(b);
    }
    kids.push(list);
  }
  if (i.news?.length) {
    const ul = h('ul', { className: 'knews' });
    for (const n of i.news) ul.append(h('li', {}, h('span', { textContent: new Date(n.at).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) + ' ' }), n.text));
    kids.push(h('div', {}, h('h4', { className: 'kh', textContent: i.ses ? 'Wieści z tego wieczoru' : 'Wieści z ostatniej doby' }), ul));
  }
  if (i.ses?.evenings.length) {
    const ol = h('ol', { className: 'kevenings' });
    for (const e of [...i.ses.evenings].reverse()) ol.append(h('li', { value: e.no } as Partial<HTMLLIElement>, `Wieczór ${e.no} · ${new Date(e.at).toLocaleDateString('pl-PL', { day: 'numeric', month: 'numeric' })} · ${e.who.join(', ') || 'bez ludzi'}${e.lead ? ` · prowadził ${e.lead} (${lands(e.leadLands)})` : ''}${e.uni?.length ? ` · zjednoczenie ludów: ${e.uni.join(', ')}` : ''}`));
    kids.push(h('div', {}, h('h4', { className: 'kh', textContent: 'Kronika wieczorów' }), ol));
  }
  const ranks = h('div', { className: 'ranks' });
  const col = (title: string, rows: { name: string; text: string }[], empty: string) => {
    const ol = h('ol');
    for (const r of rows) ol.append(h('li', { className: r.name === o.me ? 'me' : '' }, r.name, ' ', h('span', { textContent: r.text })));
    ranks.append(h('div', {}, h('h4', { textContent: title }), rows.length ? ol : h('p', { className: 'sub', textContent: empty })));
  };
  col('Chwała w sezonie', i.seasonTop.map(r => ({ name: r.name, text: `${r.glory} · ${i.houses[r.house]?.name.replace('Ród ', '') ?? ''}${r.on ? ' · w grze' : ''}` })), 'Jeszcze nikt. Chwałę daje każde 5 minut gry z rozkazami: 1 + liczba ziem twojego rodu.');
  if (!i.ses) col('Ranking wszech czasów', i.top.map(r => ({ name: r.name, text: `${r.glory}${r.crowns ? ` · korony: ${r.crowns}` : ''}` })), 'Pusto: pierwszy sezon dopiero się toczy.');
  kids.push(ranks);
  if (i.last) kids.push(h('p', { className: 'sub', textContent: `Poprzedni sezon (${i.last.season}): ${i.last.winner}, ${i.last.why}.` }));
  box.replaceChildren(...kids);
}

/**
 * Korona w sesjach: władcy rodu i kto z nich jest w grze — „Ala ✓ i Darek ✓ (starszy: Ala)”, „Ala nieobecna: namiestnik”.
 * Jeden władca jak w 0.64: „Ala w grze”.
 */
function sesLords(x: KoronaInfo['houses'][number]): string {
  const who = x.who ?? [{ name: x.elder, on: x.online > 0 }];
  if (who.length < 2) return x.online ? `${who[0]?.name ?? x.elder} w grze` : `${who[0]?.name ?? x.elder} nieobecny: namiestnik`;
  const list = who.map(w => `${w.name}${w.on ? ' ✓' : ''}`).join(', ');
  return x.online ? `wspólne rządy: ${list} · starszy rodu: ${x.elder}${x.glory ? ` · chwała rodu ${x.glory}` : ''}` : `${list}: nikogo w grze, rządzi namiestnik`;
}

/** Mój ród (w grze): członkowie, a dla założyciela kod zaproszenia, nowy kod i wyrzucanie. */
export function renderMe(box: HTMLElement, me: KoronaMe | null, act: { invite(): void; kick(name: string): void; copy(code: string): void }) {
  if (!me) { box.replaceChildren(); return; }
  const div = h('div', { className: 'kme' });
  if (me.invite) {
    const p = h('p', {}, 'Kod zaproszenia do twojego rodu:', h('span', { className: 'code', textContent: me.invite }));
    const copy = h('button', { type: 'button', textContent: 'Kopiuj' }); copy.addEventListener('click', () => act.copy(me.invite!));
    const fresh = h('button', { type: 'button', textContent: 'Nowy kod', title: 'Stary kod przestanie działać' }); fresh.addEventListener('click', () => act.invite());
    div.append(p, copy, fresh, h('p', { className: 'sub', textContent: 'Podaj kod znajomym: wpiszą go w menu Korony przy pierwszym wejściu. Jako założyciel zapraszasz i wyrzucasz; skarbiec, dyplomację i decyzje prowadzi starszy w grze (najdawniejszy obecny członek).' }));
  } else if (me.elder) div.append(h('p', { textContent: 'Jesteś starszym w grze: prowadzisz skarbiec, dyplomację i decyzje rodu. Kod zaproszenia i wyrzucanie należą do założyciela.' }));
  else div.append(h('p', { textContent: 'Skarbiec, dyplomację i decyzje rodu prowadzi starszy (najdawniejszy członek w grze). Kod zaproszenia ma założyciel.' }));
  const ul = h('ul');
  for (const m of me.members) {
    const li = h('li', {}, `${m.name}${m.elder ? ' (założyciel)' : ''} · chwała ${m.glory}${m.on ? ' · w grze' : ''} `);
    if (me.invite && !m.elder) { const k = h('button', { type: 'button', textContent: 'Wyrzuć' }); k.addEventListener('click', () => act.kick(m.name)); li.append(k); }
    ul.append(li);
  }
  div.append(h('b', { textContent: `Członkowie rodu (${me.members.length})` }), ul);
  box.replaceChildren(div);
}
