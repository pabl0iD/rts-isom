// 0.67 „Pamiątki po partii”: stronica latopisu iluminowanego (płótno 1080×1350 albo 1200×630) i udostępnianie.
// Treść (zdarzenia, pieśń, imiona) składa src/sim/latopis.ts; rycinę rysuje rycina.ts; kadry daje chwile.ts.
import type { LatopisEvent } from '../sim/latopis';
import { INK, RED, compass, parchment, swords } from './rycina';

/** Lekkie dane latopisu (tekst), trzymane w Albumie partii. */
export interface LatopisCard {
  id: string;
  when: number;
  ver: string;
  seed: string;
  heading: string;
  /** Podtytuł: tryb, mapa, czas gry, data. */
  sub: string;
  outcome: 'win' | 'lose' | 'evening' | null;
  me: string;
  events: LatopisEvent[];
  song: string[];
  worthy: string[];
  /** Podpisy kadrów (w kolejności kadrów). */
  caps?: string[];
}

export type Format = 'pion' | 'poziom';
export const SIZES: Record<Format, [number, number]> = { pion: [1080, 1350], poziom: [1200, 630] };

const GOLD = '#c99a2e', GOLD2 = '#f3d57a', BLUE = '#24407a', BROWN = '#6a4a20';

export async function fontsReady() {
  try {
    await Promise.all(['700 40px Cinzel', '600 30px Cinzel', '500 30px "Alegreya Sans"', '400 30px "Alegreya Sans"', 'italic 400 30px "Alegreya Sans"', '700 30px "Alegreya Sans"'].map(f => document.fonts.load(f, 'ĄŁŚŻ')));
  } catch { /* bez czcionek: Georgia */ }
}

/** Łamanie tekstu na wiersze o szerokości w (pierwsze `indentN` wierszy węższe o `indent`). */
function wrap(g: CanvasRenderingContext2D, text: string, w: number, indent = 0, indentN = 0): string[] {
  const words = text.split(' '), lines: string[] = [];
  let cur = '';
  for (const wd of words) {
    const lim = lines.length < indentN ? w - indent : w, t = cur ? `${cur} ${wd}` : wd;
    if (g.measureText(t).width > lim && cur) { lines.push(cur); cur = wd; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Ozdobna ramka stronicy: podwójna linia, pas z kwadracikami w barwach iluminacji, rozety w rogach. */
function border(g: CanvasRenderingContext2D, W: number, H: number) {
  const m = 22, b = 18;
  g.save();
  g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(m, m, W - 2 * m, H - 2 * m);
  g.lineWidth = 1.2; g.strokeRect(m + b + 6, m + b + 6, W - 2 * (m + b + 6), H - 2 * (m + b + 6));
  // pas: naprzemiennie czerwone, niebieskie i złote romby
  const cols = [RED, BLUE, GOLD];
  const band = (x1: number, y1: number, x2: number, y2: number) => {
    const len = Math.hypot(x2 - x1, y2 - y1), n = Math.floor(len / 22), dx = (x2 - x1) / n, dy = (y2 - y1) / n;
    for (let i = 0; i < n; i++) {
      const cx = x1 + dx * (i + 0.5), cy = y1 + dy * (i + 0.5), s = 5.5;
      g.fillStyle = cols[i % 3]; g.beginPath(); g.moveTo(cx, cy - s); g.lineTo(cx + s, cy); g.lineTo(cx, cy + s); g.lineTo(cx - s, cy); g.closePath(); g.fill();
      g.fillStyle = 'rgba(58,38,18,.55)'; g.beginPath(); g.arc(x1 + dx * (i + 1), y1 + dy * (i + 1), 1.6, 0, Math.PI * 2); g.fill();
    }
  };
  const o = m + b / 2 + 3;
  band(o + 18, o, W - o - 18, o); band(o + 18, H - o, W - o - 18, H - o); band(o, o + 18, o, H - o - 18); band(W - o, o + 18, W - o, H - o - 18);
  for (const [x, y] of [[o, o], [W - o, o], [o, H - o], [W - o, H - o]]) {
    g.fillStyle = GOLD; g.strokeStyle = INK; g.lineWidth = 1.2;
    g.beginPath(); for (let a = 0; a < 16; a++) { const r = a % 2 ? 7 : 13, t = a / 16 * Math.PI * 2; g.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r); } g.closePath(); g.fill(); g.stroke();
    g.fillStyle = RED; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

/** Inicjał iluminowany: złota litera na błękicie, złota ramka, białe wici. */
function initial(g: CanvasRenderingContext2D, ch: string, x: number, y: number, s: number) {
  g.save();
  const bg = g.createLinearGradient(x, y, x + s, y + s); bg.addColorStop(0, '#2f56a0'); bg.addColorStop(1, '#172c5a');
  g.fillStyle = bg; g.fillRect(x, y, s, s);
  g.strokeStyle = GOLD; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, s - 4, s - 4);
  g.strokeStyle = INK; g.lineWidth = 1.2; g.strokeRect(x, y, s, s);
  // wici i kropki
  g.strokeStyle = 'rgba(255,245,220,.75)'; g.lineWidth = 1.4;
  for (const [cx, cy, a0] of [[x + s * 0.2, y + s * 0.22, 0], [x + s * 0.8, y + s * 0.78, Math.PI], [x + s * 0.8, y + s * 0.22, Math.PI / 2], [x + s * 0.2, y + s * 0.78, -Math.PI / 2]]) {
    g.beginPath(); g.arc(cx, cy, s * 0.1, a0, a0 + Math.PI * 1.4); g.stroke();
    g.beginPath(); g.arc(cx, cy, s * 0.035, 0, Math.PI * 2); g.fillStyle = 'rgba(255,245,220,.8)'; g.fill();
  }
  g.font = `700 ${Math.round(s * 0.78)}px Cinzel, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const gr = g.createLinearGradient(x, y + s * 0.15, x, y + s * 0.85); gr.addColorStop(0, GOLD2); gr.addColorStop(0.5, '#e0b04a'); gr.addColorStop(1, '#9c6d18');
  g.lineWidth = 3; g.strokeStyle = '#3a2408'; g.strokeText(ch, x + s / 2, y + s * 0.54);
  g.fillStyle = gr; g.fillText(ch, x + s / 2, y + s * 0.54);
  g.restore();
}

/** Medalion z kadrem: złota ramka, kadr przycięty do środka, podpis na czerwonej wstędze. */
function medallion(g: CanvasRenderingContext2D, img: CanvasImageSource, x: number, y: number, w: number, h: number, cap?: string) {
  const iw = (img as HTMLImageElement).naturalWidth || (img as HTMLCanvasElement).width, ih = (img as HTMLImageElement).naturalHeight || (img as HTMLCanvasElement).height;
  const k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k;
  g.save();
  g.shadowColor = 'rgba(40,20,0,.45)'; g.shadowBlur = 10; g.shadowOffsetY = 3;
  g.fillStyle = GOLD; g.fillRect(x - 7, y - 7, w + 14, h + 14);
  g.restore();
  g.save();
  g.strokeStyle = INK; g.lineWidth = 1.2; g.strokeRect(x - 7, y - 7, w + 14, h + 14); g.strokeRect(x - 1, y - 1, w + 2, h + 2);
  // kadr w lekkiej sepii, żeby pasował do pergaminu
  g.filter = 'sepia(.35) saturate(.9) contrast(1.05)';
  g.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
  g.filter = 'none';
  const vg = g.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.35, x + w / 2, y + h / 2, Math.max(w, h) * 0.7);
  vg.addColorStop(0, 'rgba(60,30,0,0)'); vg.addColorStop(1, 'rgba(60,30,0,.4)'); g.fillStyle = vg; g.fillRect(x, y, w, h);
  if (cap) {
    g.font = `600 ${Math.max(13, Math.round(w / 13))}px Cinzel, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const tw = Math.min(w + 30, g.measureText(cap).width + 30), cy = y + h + 7, bx = x + w / 2 - tw / 2, bh = Math.max(20, w / 9);
    g.fillStyle = RED; g.beginPath(); g.moveTo(bx - 10, cy); g.lineTo(bx, cy - bh / 2); g.lineTo(bx + tw, cy - bh / 2); g.lineTo(bx + tw + 10, cy); g.lineTo(bx + tw, cy + bh / 2); g.lineTo(bx, cy + bh / 2); g.closePath(); g.fill();
    g.strokeStyle = '#5a1208'; g.stroke();
    g.fillStyle = '#f8e7c4'; g.fillText(cap, x + w / 2, cy + 1, tw - 14);
  }
  g.restore();
}

/** Ozdobnik: linia z rombem pośrodku. */
function divider(g: CanvasRenderingContext2D, cx: number, y: number, w: number) {
  g.save(); g.strokeStyle = INK; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(cx - w / 2, y); g.lineTo(cx - 14, y); g.moveTo(cx + 14, y); g.lineTo(cx + w / 2, y); g.stroke();
  g.fillStyle = RED; g.beginPath(); g.moveTo(cx, y - 7); g.lineTo(cx + 9, y); g.lineTo(cx, y + 7); g.lineTo(cx - 9, y); g.closePath(); g.fill(); g.stroke();
  for (const s of [-1, 1]) { g.fillStyle = GOLD; g.beginPath(); g.arc(cx + s * (w / 2 + 6), y, 3, 0, Math.PI * 2); g.fill(); }
  g.restore();
}

/** Tytuł dopasowany do szerokości (zmniejsza czcionkę). */
function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, size: number, font: (s: number) => string) {
  let s = size; g.font = font(s);
  while (g.measureText(text).width > w && s > size * 0.55) { s -= 2; g.font = font(s); }
  g.fillText(text, x, y, w);
}

interface Laid { e: LatopisEvent; lines: string[]; h: number; }

/** Układ zdarzeń w kolumnie: wysokość każdego; gdy się nie mieszczą, wypadają najlżejsze (poza pierwszym i ostatnim). */
function layEvents(g: CanvasRenderingContext2D, events: LatopisEvent[], w: number, lh: number, avail: number, capS: number, gap: number, fs: number, rubW: number): Laid[] {
  const font = g.font;
  // wysokość rubryki: dzień i do dwóch wierszy miejsca (kursywą, mniejszym pismem)
  const rub = (e: LatopisEvent) => { if (!e.gdzie) return fs * 1.1; g.font = `italic ${Math.round(fs * 0.66)}px "Alegreya Sans", Georgia, serif`; const n = Math.min(2, wrap(g, e.gdzie, rubW - 16).length); g.font = font; return fs * 0.95 + n * fs * 0.78 + 4; };
  const lay = (list: LatopisEvent[]) => list.map((e, i) => {
    const lines = i === 0 ? wrap(g, e.txt.slice(1), w, capS + 12, Math.ceil(capS / lh)) : wrap(g, e.txt, w);
    return { e, lines, h: Math.max(i === 0 ? capS + 4 : 0, lines.length * lh, rub(e)) + gap };
  });
  let list = events.slice(), out = lay(list);
  while (out.reduce((s, l) => s + l.h, 0) > avail && list.length > 2) {
    let wi = 1;
    for (let i = 1; i < list.length - 1; i++) if (list[i].w < list[wi].w || (list[i].w === list[wi].w && out[i].h > out[wi].h)) wi = i;
    list.splice(wi, 1); out = lay(list);
  }
  while (out.reduce((s, l) => s + l.h, 0) > avail && list.length > 1) { list.splice(0, 1); out = lay(list); }
  return out;
}

function drawEvents(g: CanvasRenderingContext2D, laid: Laid[], x: number, y: number, w: number, lh: number, fs: number, capS: number, rubW: number) {
  let cy = y;
  laid.forEach((l, i) => {
    // rubryka: dzień na czerwono, miejsce kursywą pod spodem
    g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    g.fillStyle = RED; g.font = `700 ${Math.round(fs * 0.78)}px Cinzel, Georgia, serif`;
    g.fillText(`Dzień ${l.e.day}`, x + rubW - 14, cy + fs * 0.95, rubW - 14);
    if (l.e.gdzie) { g.fillStyle = BROWN; g.font = `italic ${Math.round(fs * 0.66)}px "Alegreya Sans", Georgia, serif`; wrap(g, l.e.gdzie, rubW - 16).slice(0, 2).forEach((t, k) => g.fillText(t, x + rubW - 14, cy + fs * 0.95 + (k + 1) * fs * 0.78, rubW - 14)); }
    g.textAlign = 'left'; g.fillStyle = '#2b1a0c'; g.font = `500 ${fs}px "Alegreya Sans", Georgia, serif`;
    const tx = x + rubW;
    if (i === 0) initial(g, l.e.txt.charAt(0), tx, cy + 2, capS);
    l.lines.forEach((t, k) => {
      const ind = i === 0 && k * lh < capS ? capS + 12 : 0;
      g.fillText(t, tx + ind, cy + fs * 0.95 + k * lh, w - ind);
    });
    cy += l.h;
  });
  return cy;
}

function song(g: CanvasRenderingContext2D, lines: string[], cx: number, y: number, w: number, fs: number, twoCols: boolean): number {
  g.save();
  g.textAlign = 'center'; g.fillStyle = RED; g.font = `700 ${Math.round(fs * 0.8)}px Cinzel, Georgia, serif`;
  g.fillText('Pieśń gęślarza', cx, y + fs * 0.8);
  const lh = fs * 1.22, top = y + fs * 0.8 + lh * 0.95;
  g.fillStyle = '#3a2612'; g.font = `italic 400 ${fs}px "Alegreya Sans", Georgia, serif`;
  if (twoCols && lines.length > 4) {
    const half = Math.ceil(lines.length / 4) * 2, colW = w / 2;
    lines.forEach((l, i) => { const col = i < half ? 0 : 1, row = col ? i - half : i; g.fillText(l, cx - w / 4 + col * colW, top + row * lh, colW - 20); });
    g.restore(); return top + (half - 1) * lh + lh * 0.4;
  }
  lines.forEach((l, i) => g.fillText(l, cx, top + i * lh, w));
  g.restore(); return top + (lines.length - 1) * lh + lh * 0.4;
}

/** Rysuje stronicę latopisu. map: rycina (romb na przezroczystym tle), shots: kadry (najważniejsze pierwsze). */
export function drawLatopis(d: LatopisCard, map: CanvasImageSource | null, shots: CanvasImageSource[], fmt: Format): HTMLCanvasElement {
  const [W, H] = SIZES[fmt], c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  parchment(g, 0, 0, W, H, d.seed.length * 977 + d.when % 1000);
  border(g, W, H);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const caps = d.caps ?? [];
  if (fmt === 'pion') {
    // nagłówek
    g.fillStyle = RED; g.font = '700 28px Cinzel, Georgia, serif';
    g.fillText('L A T O P I S', W / 2, 104);
    g.fillStyle = '#2b1a0c'; fitText(g, d.heading, W / 2, 166, W - 200, 58, s => `700 ${s}px Cinzel, Georgia, serif`);
    g.fillStyle = BROWN; fitText(g, d.sub, W / 2, 206, W - 200, 28, s => `italic 400 ${s}px "Alegreya Sans", Georgia, serif`);
    divider(g, W / 2, 228, 560);
    // najpierw układ zdarzeń: gdy jest ich mało, rycina rośnie, a reszta miejsca rozkłada się nad i pod tekstem
    // rycina najmniej 340 px wysokości (gdy zdarzeń dużo), najwięcej 460 (gdy mało)
    const fs = 25, lh = 31, capS = 70, rubW = 170, x = 64, w = W - 2 * 64 - rubW, my = 244, mh0 = 340;
    g.font = `500 ${fs}px "Alegreya Sans", Georgia, serif`;
    const songH = Math.min(4, d.song.length) * 30.5 + 56, worthyH = d.worthy.length ? 44 : 0, bottom = H - 96;
    const laid = layEvents(g, d.events, w, lh, bottom - (my + mh0 + 22) - songH - worthyH - 24, capS, 10, fs, rubW);
    const evH = laid.length ? laid.reduce((a, l) => a + l.h, 0) : 50;
    const spare = Math.max(0, bottom - (my + mh0 + 22) - evH - 24 - songH - worthyH);
    const mh = mh0 + Math.min(120, spare), mw = mh * 2, mx = (W - mw) / 2, pad = (spare - Math.min(120, spare)) * 0.45;
    // rycina z medalionami w rogach
    if (map) g.drawImage(map, mx, my, mw, mh);
    const mdW = 196, mdH = 147;
    if (shots[0]) medallion(g, shots[0], 82, 262, mdW, mdH, caps[0]);
    if (shots[1]) { medallion(g, shots[1], W - 82 - mdW, 262, mdW, mdH, caps[1]); compass(g, W - 128, my + mh - 40, 38); }
    else compass(g, W - 150, 330, 52);
    legend(g, 70, my + mh - 74, 1);
    // zdarzenia
    const top = my + mh + 22 + pad;
    let y = laid.length ? drawEvents(g, laid, x, top, w, lh, fs, capS, rubW) : top + 10;
    if (!laid.length) { g.textAlign = 'center'; g.fillStyle = BROWN; g.font = 'italic 26px "Alegreya Sans", Georgia, serif'; g.fillText('Kronika milczy: ta wojna nie zostawiła wielkich wpisów.', W / 2, y + 30); y += 50; }
    divider(g, W / 2, y + 6, 360);
    y = song(g, d.song, W / 2, y + 16, W - 220, 25, true);
    footer(g, d, W, H, y);
  } else {
    // poziomo: rycina po lewej, tekst po prawej
    g.fillStyle = RED; g.font = '700 22px Cinzel, Georgia, serif'; g.textAlign = 'left';
    g.fillText('L A T O P I S', 74, 96);
    g.fillStyle = '#2b1a0c'; fitText(g, d.heading, 74, 144, 560, 40, s => `700 ${s}px Cinzel, Georgia, serif`);
    g.fillStyle = BROWN; fitText(g, d.sub, 74, 178, 560, 21, s => `italic 400 ${s}px "Alegreya Sans", Georgia, serif`);
    const mw = 500, mh = 250, mx = 90, my = 196;
    if (map) g.drawImage(map, mx, my, mw, mh);
    if (shots[0]) medallion(g, shots[0], 70, 206, 136, 102, caps[0]);
    compass(g, mx + mw - 20, my + 34, 26);
    // pieśń pod ryciną: pierwszy i ostatni dwuwiersz
    const sl = d.song.length > 4 ? [...d.song.slice(0, 2), ...d.song.slice(-2)] : d.song;
    g.textAlign = 'center';
    song(g, sl.slice(0, 4), mx + mw / 2, my + mh, mw, 16, true);
    // zdarzenia
    const x = 640, rubW = 128, w = 1200 - x - 64 - rubW, fs = 19, lh = 24, capS = 54;
    g.font = `500 ${fs}px "Alegreya Sans", Georgia, serif`;
    const laid = layEvents(g, d.events, w, lh, H - 80 - 92, capS, 8, fs, rubW);
    drawEvents(g, laid, x, 80, w, lh, fs, capS, rubW);
    footer(g, d, W, H, 0);
  }
  return c;
}

function legend(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.save(); g.font = `italic ${Math.round(17 * s)}px "Alegreya Sans", Georgia, serif`; g.textAlign = 'left'; g.fillStyle = INK; g.textBaseline = 'middle';
  swords(g, x + 10, y + 10, 0.9); g.fillText('bitwa', x + 26, y + 11);
  g.strokeStyle = RED; g.lineWidth = 2; g.setLineDash([2, 4]); g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 2, y + 36); g.lineTo(x + 20, y + 36); g.stroke(); g.setLineDash([]);
  g.fillText('wyprawa', x + 26, y + 36);
  g.strokeStyle = 'rgba(58,38,18,.8)'; g.lineWidth = 1.5; g.setLineDash([3, 2.5]); g.beginPath(); g.moveTo(x + 2, y + 61); g.lineTo(x + 20, y + 61); g.stroke(); g.setLineDash([]);
  g.fillText('granica', x + 26, y + 61);
  g.restore();
}

function footer(g: CanvasRenderingContext2D, d: LatopisCard, W: number, H: number, y: number) {
  g.save(); g.textAlign = 'center';
  if (d.worthy.length && y) {
    g.fillStyle = '#3a2612'; g.font = '500 22px "Alegreya Sans", Georgia, serif';
    const t = `Godni pamięci: ${d.worthy.join(', ')}`;
    g.fillText(t, W / 2, Math.min(H - 104, y + 32), W - 200);
  }
  g.fillStyle = BROWN; g.font = '600 17px Cinzel, Georgia, serif';
  // poziomo: stopka pod kolumną zdarzeń (pod ryciną stoi pieśń)
  const fx = W > H ? 900 : W / 2;
  g.fillText(`KORONA · ziarno ${d.seed} · ${new Date(d.when).toLocaleDateString('pl-PL')} · ${d.ver}`, fx, H - 64, W > H ? 470 : W - 200);
  g.restore();
}

/** Udostępnia obrazek (telefon: arkusz udostępniania z plikiem), inaczej pobiera PNG. */
export async function shareImage(c: HTMLCanvasElement, fileName: string, title: string, text?: string): Promise<'share' | 'file' | null> {
  const blob: Blob | null = await new Promise(r => c.toBlob(r, 'image/png'));
  if (!blob) return null;
  const file = new File([blob], `${fileName}.png`.replace(/[^\p{L}\p{N} ._-]/gu, ''), { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title, text }); return 'share'; } catch (e) {
      // gracz zamknął arkusz: nic nie pobieramy; inny błąd (np. brak gestu po długim kodowaniu): zostaje pobranie
      if ((e as Error)?.name === 'AbortError') return null;
    }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'file';
}
