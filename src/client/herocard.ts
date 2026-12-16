// 0.61: karta bohatera („Poczet”). Pionowa karta 1080×1350 jak karta do gry: imię i przydomek z czynów, wizerunek
// z prerenderowanego sprite'a w barwie drużyny na tle krainy, statystyki, czary, przedmioty, czyny i pieczęcie.
// Ramka zależy od czynów (nie od losu): lniana → srebrna → złota → legendarna, a po śmierci żałobna z kirem.
// Karty zostają w przeglądarce jako Poczet bohaterów (od 0.66 w IndexedDB, wcześniej w localStorage).

import { readPoczet, writePoczet } from './saves';

export type Rarity = 'len' | 'srebro' | 'zloto' | 'legenda' | 'zaloba';

export interface CardData {
  /** Klucz karty: ziarno mapy + numer jednostki (ta sama postać nadpisuje swoją kartę). */
  key: string;
  name: string;
  epithet: string;
  /** Klasa i frakcja słownie, np. „Wojownik · Europejczycy”. */
  role: string;
  lvl: number;
  /** Stopień weterana (gdy to nie bohater). */
  rank?: string;
  atk: number; hp: number; armor: number; mana?: number;
  spells: { name: string; extra?: boolean }[];
  items: { name: string; color: string }[];
  kills: number; beasts: number;
  /** Minuty w służbie. */
  service: number;
  dead: boolean;
  /** Gdzie poległ (słownie) — karta żałobna. */
  fell?: string;
  seals: string[];
  rarity: Rarity;
  seed: string;
  ver: string;
  /** Barwa drużyny (#rrggbb) i barwa krainy pod wizerunkiem. */
  team: string;
  land: string;
  /** Pora roku (tło): wiosna, lato, jesien, zima albo brak. */
  season?: string;
  saved?: number;
}

const FR: Record<Rarity, [string, string, string]> = {
  len: ['#d9c9a0', '#8d7a55', 'Lniana'],
  srebro: ['#eef1f5', '#7f8a98', 'Srebrna'],
  zloto: ['#ffe39a', '#a8741a', 'Złota'],
  legenda: ['#f8dc7a', '#7a4cc8', 'Legendarna'],
  zaloba: ['#4a4a4a', '#0c0c0c', 'Żałobna'],
};

/** Ramka z czynów: legendarna za pogromcę wielkich bestii, złota od 8. poziomu, srebrna od 5. albo z artefaktem. */
export function rarityOf(lvl: number, beasts: number, artifact: boolean, dead: boolean, hero: boolean): Rarity {
  if (dead) return 'zaloba';
  if (beasts >= 3 || (hero && lvl >= 10)) return 'legenda';
  if (lvl >= 8) return 'zloto';
  if (lvl >= 5 || artifact) return 'srebro';
  return 'len';
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

/** Rysuje kartę; portret: płótno z wizerunkiem (pełna postać) albo obraz z zapisanej karty. */
export function drawCard(d: CardData, portrait: CanvasImageSource | null): HTMLCanvasElement {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const [f1, f2] = FR[d.rarity], dead = d.rarity === 'zaloba';
  // ramka
  const fg = g.createLinearGradient(0, 0, W, H);
  if (d.rarity === 'legenda') { fg.addColorStop(0, '#fbe7a0'); fg.addColorStop(0.35, '#d7a2ff'); fg.addColorStop(0.65, '#8fd6ff'); fg.addColorStop(1, '#f2c45a'); }
  else { fg.addColorStop(0, f1); fg.addColorStop(0.5, f2); fg.addColorStop(1, f1); }
  rr(g, 0, 0, W, H, 54); g.fillStyle = fg; g.fill();
  rr(g, 18, 18, W - 36, H - 36, 42); g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.45)'; g.stroke();
  // pergamin
  const pg = g.createLinearGradient(0, 40, 0, H - 40);
  pg.addColorStop(0, dead ? '#d6d2c8' : '#f3e7c8'); pg.addColorStop(1, dead ? '#a9a49a' : '#dcc596');
  rr(g, 40, 40, W - 80, H - 80, 30); g.fillStyle = pg; g.fill();
  g.lineWidth = 3; g.strokeStyle = '#5a4020'; g.stroke();
  // nagłówek
  g.textAlign = 'center'; g.fillStyle = '#2e1d0c';
  g.font = '700 74px Cinzel, Georgia, serif'; g.fillText(d.name, W / 2, 140, W - 160);
  if (d.epithet) { g.font = 'italic 44px "Alegreya Sans", Georgia, serif'; g.fillStyle = '#6a4a20'; g.fillText(d.epithet, W / 2, 196, W - 160); }
  g.font = '500 34px "Alegreya Sans", sans-serif'; g.fillStyle = '#4a3418';
  g.fillText(`${d.role} · ${d.lvl ? `poziom ${d.lvl}` : d.rank ?? ''}`, W / 2, 246, W - 160);
  // wizerunek: tło krainy (winieta), poświata w barwie drużyny, postać
  const px = 80, py = 272, pw = W - 160, ph = 600;
  g.save(); rr(g, px, py, pw, ph, 22); g.clip();
  const sky = g.createLinearGradient(0, py, 0, py + ph);
  const top = d.season === 'zima' ? '#dfe8f0' : d.season === 'jesien' ? '#e7c690' : d.season === 'wiosna' ? '#cfe8c8' : '#d8e6ef';
  sky.addColorStop(0, top); sky.addColorStop(0.55, d.land); sky.addColorStop(1, '#2a2a1c');
  g.fillStyle = sky; g.fillRect(px, py, pw, ph);
  const glow = g.createRadialGradient(W / 2, py + ph * 0.6, 10, W / 2, py + ph * 0.6, ph * 0.55);
  glow.addColorStop(0, d.team + 'cc'); glow.addColorStop(1, d.team + '00');
  g.fillStyle = glow; g.fillRect(px, py, pw, ph);
  if (portrait) {
    const iw = (portrait as HTMLCanvasElement).width || 100, ih = (portrait as HTMLCanvasElement).height || 100;
    // mała klatka (weteran bez portretu): mniejsze powiększenie, żeby nie rozmywać postaci
    const k = Math.min((ph * 0.9) / ih, (pw * 0.8) / iw, iw < 160 ? 3.4 : 99), dw = iw * k, dh = ih * k, dx = W / 2 - dw / 2, dy = py + ph - dh - 14;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    // cień pod stopami
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(W / 2, py + ph - 18, dw * 0.38, 16, 0, 0, Math.PI * 2); g.fill();
    g.filter = dead ? 'grayscale(1) contrast(1.1) drop-shadow(0 0 6px rgba(0,0,0,.6))' : 'drop-shadow(0 0 5px rgba(255,240,200,.55))';
    g.drawImage(portrait, dx, dy, dw, dh);
    g.filter = 'none';
  }
  const vg = g.createRadialGradient(W / 2, py + ph / 2, ph * 0.35, W / 2, py + ph / 2, ph * 0.85);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,10,0,.55)'); g.fillStyle = vg; g.fillRect(px, py, pw, ph);
  g.restore();
  rr(g, px, py, pw, ph, 22); g.lineWidth = 6; g.strokeStyle = f2; g.stroke();
  // kir na karcie żałobnej
  if (dead) {
    g.save(); g.translate(W - 70, 70); g.rotate(Math.PI / 4); g.fillStyle = '#111'; g.fillRect(-200, -26, 400, 52);
    g.fillStyle = '#ddd'; g.font = '600 26px Cinzel, serif'; g.fillText('POLEGŁ', 0, 9); g.restore();
  }
  // statystyki
  const stats: [string, string][] = [['Atak', String(d.atk)], ['Zdrowie', String(d.hp)], ['Pancerz', String(d.armor)]];
  if (d.mana) stats.push(['Mana', String(d.mana)]);
  const sw = (W - 160 - (stats.length - 1) * 20) / stats.length;
  stats.forEach(([k, v], i) => {
    const x = 80 + i * (sw + 20), y = 900;
    rr(g, x, y, sw, 104, 16); g.fillStyle = 'rgba(90,60,20,.12)'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#8a6a3a'; g.stroke();
    g.fillStyle = '#6a4a20'; g.font = '500 28px "Alegreya Sans", sans-serif'; g.fillText(k, x + sw / 2, y + 36);
    g.fillStyle = '#2e1d0c'; g.font = '700 48px Cinzel, serif'; g.fillText(v, x + sw / 2, y + 88);
  });
  // czary i przedmioty
  g.textAlign = 'left';
  let y = 1062;
  if (d.spells.length) {
    g.fillStyle = '#6a4a20'; g.font = '700 30px "Alegreya Sans", sans-serif'; g.fillText('Czary', 84, y);
    g.font = '500 32px "Alegreya Sans", sans-serif'; g.fillStyle = '#2e1d0c';
    g.fillText(d.spells.map(s => (s.extra ? '★ ' : '') + s.name).join('  ·  '), 200, y, W - 290);
    y += 54;
  }
  g.fillStyle = '#6a4a20'; g.font = '700 30px "Alegreya Sans", sans-serif'; g.fillText(d.lvl ? 'Rynsztunek' : 'Czyny', 84, y);
  if (d.lvl) {
    for (let i = 0; i < 4; i++) {
      const it = d.items[i], x = 262 + (i % 2) * 370, iy = y + Math.floor(i / 2) * 50;
      g.beginPath(); g.arc(x, iy - 10, 20, 0, Math.PI * 2); g.fillStyle = it ? it.color : 'rgba(90,60,20,.12)'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#5a4020'; g.stroke();
      g.fillStyle = it ? '#2e1d0c' : '#8a7550'; g.font = '500 28px "Alegreya Sans", sans-serif'; g.fillText(it ? it.name : 'wolne miejsce', x + 30, iy, 330);
    }
    y += 104;
    g.fillStyle = '#6a4a20'; g.font = '700 30px "Alegreya Sans", sans-serif'; g.fillText('Czyny', 84, y);
  }
  g.font = '500 32px "Alegreya Sans", sans-serif'; g.fillStyle = '#2e1d0c';
  g.fillText(`zabitych ${d.kills}${d.beasts ? ` · bestii ${d.beasts}` : ''}${d.service > 0 ? ` · w służbie ${d.service} min` : ''}${d.fell ? ` · poległ ${d.fell}` : ''}`, 200, y, W - 290);
  // pieczęcie osiągnięć (do trzech)
  d.seals.slice(0, 3).forEach((s, i) => {
    const x = W - 150 - i * 118, sy = py + ph - 64;
    g.beginPath(); for (let a = 0; a < 16; a++) { const r = a % 2 ? 46 : 52, t = a / 16 * Math.PI * 2; g.lineTo(x + Math.cos(t) * r, sy + Math.sin(t) * r); } g.closePath();
    g.fillStyle = dead ? '#3a3a3a' : '#9e2a1e'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#4a120c'; g.stroke();
    g.textAlign = 'center'; g.fillStyle = '#f6dcc0'; g.font = '700 19px Cinzel, serif';
    const words = s.split(' '); words.slice(0, 2).forEach((w, j) => g.fillText(w, x, sy + (words.length > 1 ? (j ? 18 : -4) : 7), 84));
  });
  // stopka
  g.textAlign = 'left'; g.fillStyle = '#6a4a20'; g.font = '500 24px "Alegreya Sans", sans-serif';
  g.fillText(`KORONA · Poczet · ${FR[d.rarity][2]} · mapa ${d.seed} · ${d.ver}`, 84, H - 84, W - 520);
  return c;
}

const KEY = 'korona.poczet';
const MAX_CARDS = 40;

export interface SavedCard { d: CardData; img: string; }

/**
 * 0.66: Poczet w IndexedDB (wcześniej localStorage: ok. 5 MB na całą stronę, a 40 kart z portretami potrafiło go
 * zapełnić). Karty trzymamy w pamięci (lista działa od razu), zapis idzie w tle; stary Poczet z localStorage
 * przenosimy przy starcie (initPoczet) i usuwamy stamtąd dopiero po udanym zapisie w bazie.
 */
let cache: SavedCard[] | null = null;
let idb = true;
const byNewest = (a: SavedCard, b: SavedCard) => (b.d.saved ?? 0) - (a.d.saved ?? 0);
function legacy(): SavedCard[] {
  try { const a = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(a) ? a : []; } catch { return []; }
}

export async function initPoczet(): Promise<void> {
  try {
    const db = await readPoczet<SavedCard>(), old = legacy();
    const list = [...old, ...db.filter(c => !old.some(o => o.d.key === c.d.key))].sort(byNewest).slice(0, MAX_CARDS);
    if (old.length) { await writePoczet(list); try { localStorage.removeItem(KEY); } catch { /* bez pamięci */ } }
    cache = list;
  } catch (e) { console.warn('Poczet: bez IndexedDB, zostaje localStorage', e); idb = false; cache = legacy(); }
}

export function loadPoczet(): SavedCard[] { return cache ??= legacy(); }

function store(list: SavedCard[]): boolean {
  cache = list;
  if (idb) { void writePoczet(list).catch(e => console.warn('Poczet: zapis nieudany', e)); return true; }
  try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; }
}

/** Zapisuje kartę w Poczcie (nadpisuje kartę tej samej postaci); portret jako mały obraz (WebP, gdzie się da). */
export function saveToPoczet(d: CardData, portrait: HTMLCanvasElement | null): boolean {
  try {
    let img = '';
    if (portrait) {
      const k = Math.min(1, 260 / Math.max(portrait.width, portrait.height)), t = document.createElement('canvas');
      t.width = Math.max(1, Math.round(portrait.width * k)); t.height = Math.max(1, Math.round(portrait.height * k));
      t.getContext('2d')!.drawImage(portrait, 0, 0, t.width, t.height);
      // WebP z przezroczystością (kilka razy mniejszy niż PNG); przeglądarka bez WebP odda PNG
      img = t.toDataURL('image/webp', 0.85);
    }
    const list = loadPoczet().filter(c => c.d.key !== d.key);
    list.unshift({ d: { ...d, saved: Date.now() }, img });
    return store(list.slice(0, MAX_CARDS));
  } catch { return false; }
}

export function removeFromPoczet(key: string) {
  store(loadPoczet().filter(c => c.d.key !== key));
}

/** Obraz portretu z zapisanej karty (data URL). */
export function imageOf(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}

/** Udostępnia kartę jako obrazek (telefon: arkusz udostępniania), inaczej pobiera plik PNG. */
export async function shareCard(c: HTMLCanvasElement, name: string) {
  const blob: Blob | null = await new Promise(r => c.toBlob(r, 'image/png'));
  if (!blob) return;
  const file = new File([blob], `Karta ${name}.png`.replace(/[^\p{L}\p{N} ._-]/gu, ''), { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) { try { await nav.share({ files: [file], title: `Korona: ${name}` }); return; } catch { /* anulowano */ } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
