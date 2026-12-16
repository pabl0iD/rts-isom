// 0.67: mapa jak rycina. Rysowana z danych świata (próbki generatora, jak minimapa), nie ze zrzutu 3D: pergamin,
// morze kreskowane, kontur brzegu, góry i lasy znakami, granice wpływów rodów, grody, miejsca bitew (skrzyżowane
// miecze), spalone grody, kurhany i trasa wypraw. Rysujemy raz, na końcu gry albo wieczoru (≈50–150 ms, poza grą).
import { T, isWaterLevel } from '../sim/terrain';
import type { World } from '../sim/world';
import { REALM_FROM } from '../sim/regions';

export const INK = '#3a2612', INK2 = 'rgba(58,38,18,', RED = '#9b2a1c';

export interface RycinaBld { kind: string; team: number; x: number; y: number; size: number; }
export interface RycinaIn {
  world: World;
  buildings: RycinaBld[];
  /** Drużyny graczy (rody): ich budowle wyznaczają granice. Reszta (ludy, bestie) to osady albo nic. */
  rulers: number[];
  color: (team: number) => string;
  battles: { x: number; y: number; w: number }[];
  /** Spalone albo zdobyte grody (z kroniki). */
  ruins: { x: number; y: number }[];
  barrows: { x: number; y: number }[];
  /** Trasa wypraw: odcinki (każdy to lista punktów w kafelkach). */
  track: [number, number][][];
  /** Mgła: tylko poznane ziemie (latopis wieczoru: nie zdradzamy, gdzie stoją cudze grody). */
  known?: (x: number, y: number) => boolean;
  /** Wycinek świata (kwadrat w kafelkach): latopis wieczoru pokazuje tylko poznane ziemie, w powiększeniu. */
  region?: { x0: number; y0: number; L: number };
}

/** Barwa drużyny przygaszona do sepii (rycina kolorowana ręcznie). */
export function sepiaTint(hex: string, k = 0.45): string {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const sr = 150, sg = 110, sb = 60;
  return `rgb(${Math.round(r * (1 - k) + sr * k)},${Math.round(g * (1 - k) + sg * k)},${Math.round(b * (1 - k) + sb * k)})`;
}

function rnd(seed: number) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }

/** Pergamin: ciepły gradient, plamki i ciemniejsze brzegi. */
export function parchment(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed = 7) {
  const gr = g.createLinearGradient(x, y, x + w * 0.3, y + h);
  gr.addColorStop(0, '#f1e4c2'); gr.addColorStop(0.55, '#ead9b0'); gr.addColorStop(1, '#dfc796');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  const r = rnd(seed);
  for (let i = 0; i < (w * h) / 900; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(120,80,30,${0.03 + r() * 0.05})` : `rgba(255,250,230,${0.05 + r() * 0.08})`;
    const s = 1 + r() * 3; g.beginPath(); g.arc(x + r() * w, y + r() * h, s, 0, Math.PI * 2); g.fill();
  }
  // kilka większych przebarwień
  for (let i = 0; i < 6; i++) {
    const cx = x + r() * w, cy = y + r() * h, rr = 40 + r() * Math.min(w, h) * 0.25;
    const sp = g.createRadialGradient(cx, cy, 0, cx, cy, rr); sp.addColorStop(0, 'rgba(150,100,40,0.07)'); sp.addColorStop(1, 'rgba(150,100,40,0)');
    g.fillStyle = sp; g.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
  }
  const vg = g.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.35, x + w / 2, y + h / 2, Math.max(w, h) * 0.75);
  vg.addColorStop(0, 'rgba(90,55,20,0)'); vg.addColorStop(1, 'rgba(90,55,20,0.28)');
  g.fillStyle = vg; g.fillRect(x, y, w, h);
}

// ---------- znaki ----------
function castle(g: CanvasRenderingContext2D, x: number, y: number, s: number, flag: string | null, ruined = false) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.lineWidth = 1.3 / s; g.strokeStyle = INK; g.fillStyle = '#efe0bb';
  g.beginPath();
  if (!ruined) {
    // trzy wieże z blankami
    g.moveTo(-9, 4); g.lineTo(-9, -7); g.lineTo(-7.5, -7); g.lineTo(-7.5, -9); g.lineTo(-6, -9); g.lineTo(-6, -7); g.lineTo(-4.5, -7); g.lineTo(-4.5, -3);
    g.lineTo(-2.5, -3); g.lineTo(-2.5, -11); g.lineTo(-1, -11); g.lineTo(-1, -13); g.lineTo(1, -13); g.lineTo(1, -11); g.lineTo(2.5, -11); g.lineTo(2.5, -3);
    g.lineTo(4.5, -3); g.lineTo(4.5, -7); g.lineTo(6, -7); g.lineTo(6, -9); g.lineTo(7.5, -9); g.lineTo(7.5, -7); g.lineTo(9, -7); g.lineTo(9, 4);
  } else {
    g.moveTo(-9, 4); g.lineTo(-9, -5); g.lineTo(-7, -7); g.lineTo(-5, -4); g.lineTo(-3, -6); g.lineTo(-1, -2); g.lineTo(2, -8); g.lineTo(4, -3); g.lineTo(6, -5); g.lineTo(9, -1); g.lineTo(9, 4);
  }
  g.closePath(); g.fill(); g.stroke();
  // brama
  g.beginPath(); g.moveTo(-1.6, 4); g.lineTo(-1.6, 0.5); g.arc(0, 0.5, 1.6, Math.PI, 0); g.lineTo(1.6, 4); g.fillStyle = INK; g.fill();
  if (flag && !ruined) {
    g.beginPath(); g.moveTo(0, -13); g.lineTo(0, -19); g.stroke();
    g.beginPath(); g.moveTo(0, -19); g.lineTo(6, -17.5); g.lineTo(0, -16); g.closePath(); g.fillStyle = flag; g.fill(); g.lineWidth = 0.7; g.stroke();
  }
  if (ruined) { g.strokeStyle = 'rgba(58,38,18,.55)'; g.lineWidth = 0.8; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-3 + i * 3, -8); g.bezierCurveTo(-5 + i * 3, -12, -1 + i * 3, -13, -3 + i * 3, -17); g.stroke(); } }
  g.restore();
}
function tower(g: CanvasRenderingContext2D, x: number, y: number, s: number, flag: string | null) {
  g.save(); g.translate(x, y); g.scale(s, s); g.lineWidth = 1.2 / s; g.strokeStyle = INK; g.fillStyle = "#efe0bb";
  g.beginPath(); g.moveTo(-3.5, 3); g.lineTo(-3.5, -6); g.lineTo(-2, -6); g.lineTo(-2, -7.5); g.lineTo(-0.7, -7.5); g.lineTo(-0.7, -6); g.lineTo(0.7, -6); g.lineTo(0.7, -7.5); g.lineTo(2, -7.5); g.lineTo(2, -6); g.lineTo(3.5, -6); g.lineTo(3.5, 3); g.closePath(); g.fill(); g.stroke();
  if (flag) { g.fillStyle = flag; g.fillRect(-1.5, -3, 3, 3); }
  g.restore();
}
function hut(g: CanvasRenderingContext2D, x: number, y: number) {
  g.save(); g.translate(x, y); g.lineWidth = 1; g.strokeStyle = INK; g.fillStyle = '#efe0bb';
  for (const [dx, dy] of [[-3, 0], [3, 1]]) { g.beginPath(); g.moveTo(dx - 3, dy + 2); g.lineTo(dx - 3, dy - 1); g.lineTo(dx, dy - 4); g.lineTo(dx + 3, dy - 1); g.lineTo(dx + 3, dy + 2); g.closePath(); g.fill(); g.stroke(); }
  g.restore();
}
export function swords(g: CanvasRenderingContext2D, x: number, y: number, s: number, color = RED) {
  g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = 'round';
  for (const k of [-1, 1]) {
    g.save(); g.rotate(k * Math.PI / 4);
    g.strokeStyle = '#f1e4c2'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -9); g.lineTo(0, 7); g.stroke();
    g.strokeStyle = color; g.lineWidth = 1.8; g.beginPath(); g.moveTo(0, -9); g.lineTo(0, 5); g.stroke();
    g.lineWidth = 1.6; g.beginPath(); g.moveTo(-3, 4); g.lineTo(3, 4); g.stroke();
    g.beginPath(); g.moveTo(0, 4); g.lineTo(0, 8); g.stroke();
    g.restore();
  }
  g.restore();
}
function mound(g: CanvasRenderingContext2D, x: number, y: number) {
  g.save(); g.strokeStyle = INK; g.fillStyle = 'rgba(120,90,40,.35)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x - 5, y + 2); g.quadraticCurveTo(x, y - 6, x + 5, y + 2); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x, y - 3); g.moveTo(x - 2, y - 7); g.lineTo(x + 2, y - 7); g.stroke();
  g.restore();
}
function peak(g: CanvasRenderingContext2D, x: number, y: number, s: number, snow: boolean) {
  g.save(); g.strokeStyle = INK; g.lineWidth = 1.1; g.lineJoin = 'round';
  g.fillStyle = snow ? '#f7f0dc' : '#e6d3a6';
  g.beginPath(); g.moveTo(x - 6 * s, y + 3 * s); g.lineTo(x - 0.5 * s, y - 6 * s); g.lineTo(x + 6 * s, y + 3 * s); g.closePath(); g.fill(); g.stroke();
  // cień na prawym zboczu kreskami
  g.lineWidth = 0.7; g.strokeStyle = 'rgba(58,38,18,.6)';
  for (let i = 1; i <= 3; i++) { const t = i / 4; g.beginPath(); g.moveTo(x - 0.5 * s + t * 5.5 * s, y - 6 * s + t * 9 * s); g.lineTo(x + 1 * s * t, y + 3 * s); g.stroke(); }
  g.restore();
}
function tree(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.save(); g.strokeStyle = INK; g.lineWidth = 0.9; g.fillStyle = '#d9c48f';
  g.beginPath(); g.moveTo(x, y + 2.5 * s); g.lineTo(x, y); g.stroke();
  g.beginPath(); g.arc(x, y - 1.8 * s, 2.3 * s, 0, Math.PI * 2); g.fill(); g.stroke();
  g.restore();
}
/** Róża wiatrów (północ zgodnie z widokiem gry: góra ekranu). */
export function compass(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.save(); g.translate(x, y);
  g.strokeStyle = INK; g.lineWidth = 1.2;
  g.beginPath(); g.arc(0, 0, r * 0.62, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(0, 0, r * 0.55, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 - Math.PI / 2, long = i % 2 === 0, L = long ? r : r * 0.6, w = long ? r * 0.16 : r * 0.1;
    for (const side of [-1, 1]) {
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * L, Math.sin(a) * L); g.lineTo(Math.cos(a + side * Math.PI / 2) * w, Math.sin(a + side * Math.PI / 2) * w); g.closePath();
      g.fillStyle = side < 0 ? (i === 0 ? RED : INK) : '#f1e4c2'; g.fill(); g.stroke();
    }
  }
  g.fillStyle = RED; g.font = `700 ${Math.round(r * 0.36)}px Cinzel, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillText('N', 0, -r - 4);
  g.restore();
}

/**
 * Rycina świata w romb W×H (H = W/2, jak widok izometryczny gry). Zwraca płótno z przezroczystymi rogami,
 * żeby stronica mogła w nich położyć medaliony z kadrami.
 */
export function drawRycina(inp: RycinaIn, W: number): HTMLCanvasElement {
  const H = Math.round(W / 2), WS = inp.world.size, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const x0 = inp.region?.x0 ?? 0, y0 = inp.region?.y0 ?? 0, S = inp.region?.L ?? WS;
  const n = Math.min(S, W >= 700 ? 220 : 160), step = S / n;
  // próbki terenu: 0 ląd, 1 woda; góry, las, wysokość
  const water = new Uint8Array(n * n), mount = new Uint8Array(n * n), forest = new Uint8Array(n * n), known = new Uint8Array(n * n), hgt = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = Math.min(WS - 1, x0 + Math.floor((i + 0.5) * step)), y = Math.min(WS - 1, y0 + Math.floor((j + 0.5) * step)), b = inp.world.gen.base(x, y), k = j * n + i;
    water[k] = isWaterLevel(b.terrain) ? 1 : 0;
    mount[k] = b.terrain === T.ROCK ? 1 : b.terrain === T.SNOW ? 2 : 0;
    forest[k] = b.terrain === T.FOREST || b.wood ? 1 : 0;
    hgt[k] = b.height;
    known[k] = !inp.known || inp.known(x, y) ? 1 : 0;
  }
  const k = W / (2 * S), oy = 0;
  const P = (x: number, y: number): [number, number] => [W / 2 + ((x - x0) - (y - y0)) * k, oy + ((x - x0) + (y - y0)) * k / 2];
  /** Czy punkt (w pikselach) leży w rombie (wycinek: reszta świata poza kadrem). */
  const inside = ([px, py]: [number, number]) => Math.abs(px - W / 2) / (W / 2) + Math.abs(py - H / 2) / (H / 2) <= 1.02;
  const iso = (gg: CanvasRenderingContext2D) => gg.setTransform(k * step, k * step / 2, -k * step, k * step / 2, W / 2, oy);
  // maski w siatce próbek
  const mask = (f: (k: number) => string | null) => {
    const m = document.createElement('canvas'); m.width = n; m.height = n;
    const mg = m.getContext('2d')!, img = mg.createImageData(n, n);
    for (let q = 0; q < n * n; q++) { const col = f(q); if (!col) continue; const v = parseInt(col.slice(1), 16), o = q * 4; img.data[o] = v >> 16; img.data[o + 1] = (v >> 8) & 255; img.data[o + 2] = v & 255; img.data[o + 3] = 255; }
    mg.putImageData(img, 0, 0); return m;
  };
  const layer = () => { const l = document.createElement('canvas'); l.width = W; l.height = H; return l; };
  // 1. romb świata: woda
  const rh = new Path2D(); rh.moveTo(W / 2, 0); rh.lineTo(W, H / 2); rh.lineTo(W / 2, H); rh.lineTo(0, H / 2); rh.closePath();
  g.save(); g.clip(rh);
  parchment(g, 0, 0, W, H, S);
  g.fillStyle = 'rgba(120,95,55,.16)'; g.fillRect(0, 0, W, H);
  // kreskowanie morza (linie poziome, co 4 px)
  g.strokeStyle = 'rgba(70,50,25,.32)'; g.lineWidth = 0.8;
  for (let y = 2; y < H; y += 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  // 2. ląd: kontur brzegu (maska przesunięta na boki) i jasny pergamin
  const landM = mask(q => (water[q] ? null : '#000000'));
  const land = layer(), lg = land.getContext('2d')!;
  iso(lg); lg.imageSmoothingEnabled = true; lg.drawImage(landM, 0, 0); lg.setTransform(1, 0, 0, 1, 0, 0);
  const tinted = (src: HTMLCanvasElement, col: string) => { const t = layer(), tg = t.getContext('2d')!; tg.drawImage(src, 0, 0); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = col; tg.fillRect(0, 0, W, H); return t; };
  // dalekie linie przybrzeżne (jak na starych mapach), potem kontur
  const halo = tinted(land, 'rgba(70,50,25,.22)');
  for (const d of [7, 5]) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d / 2], [0, -d / 2], [d * 0.7, d * 0.35], [-d * 0.7, -d * 0.35], [d * 0.7, -d * 0.35], [-d * 0.7, d * 0.35]]) g.drawImage(halo, dx, dy);
  const lp = layer(), lpg = lp.getContext('2d')!; parchment(lpg, 0, 0, W, H, S + 3); lpg.globalCompositeOperation = 'destination-in'; lpg.drawImage(land, 0, 0);
  // przerwa w liniach przybrzeżnych tuż przy lądzie
  const gap = tinted(land, '#e3d0a2');
  for (const [dx, dy] of [[3.5, 0], [-3.5, 0], [0, 2], [0, -2]]) g.drawImage(gap, dx, dy);
  const edge = tinted(land, INK);
  for (const [dx, dy] of [[1.3, 0], [-1.3, 0], [0, 1], [0, -1]]) g.drawImage(edge, dx, dy);
  g.drawImage(lp, 0, 0);
  // cieniowanie wysokości (delikatne)
  const sh = mask(q => (water[q] ? null : hgt[q] > 0.55 ? '#7a5a2c' : null));
  g.save(); g.globalAlpha = 0.12; iso(g); g.drawImage(sh, 0, 0); g.restore();
  g.restore();
  // 3. granice wpływów rodów: najbliższa budowla rodu w promieniu (gród waży więcej)
  const m = Math.min(n, 120), ms = S / m, own = new Int16Array(m * m).fill(-1);
  const anchors = inp.buildings.filter(b => inp.rulers.includes(b.team));
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const x = x0 + (i + 0.5) * ms, y = y0 + (j + 0.5) * ms;
    const wi = Math.min(n - 1, Math.floor((x - x0) / step)), wj = Math.min(n - 1, Math.floor((y - y0) / step));
    if (water[wj * n + wi]) continue;
    let best = -1, bd = Infinity;
    for (const b of anchors) {
      const R = b.kind === 'townhall' ? 22 : b.kind === 'forteca' || b.kind === 'warownia' ? 16 : b.kind === 'baszta' ? 10 : 7;
      const d = ((b.x + b.size / 2 - x) ** 2 + (b.y + b.size / 2 - y) ** 2) / (R * R);
      if (d < 1 && d < bd) { bd = d; best = b.team; }
    }
    own[j * m + i] = best;
  }
  // barwne pole (lawowanie) i kropkowana granica
  g.save(); g.clip(rh);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const o = own[j * m + i]; if (o < 0) continue;
    const [ax, ay] = P(x0 + i * ms, y0 + j * ms), [bx, by] = P(x0 + (i + 1) * ms, y0 + j * ms), [cx, cy] = P(x0 + (i + 1) * ms, y0 + (j + 1) * ms), [dx, dy] = P(x0 + i * ms, y0 + (j + 1) * ms);
    g.fillStyle = sepiaTint(inp.color(o), 0.35); g.globalAlpha = 0.22;
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(cx, cy); g.lineTo(dx, dy); g.closePath(); g.fill();
  }
  g.globalAlpha = 1; g.lineWidth = Math.max(1.4, W / 520); g.setLineDash([3, 2.5]);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const o = own[j * m + i];
    const seg = (o2: number, x1: number, y1: number, x2: number, y2: number) => {
      if (o2 === o) return;
      const t = o >= 0 ? o : o2; if (t < 0) return;
      const [a, b] = P(x1, y1), [c2, d] = P(x2, y2);
      g.strokeStyle = sepiaTint(inp.color(t), 0.2); g.beginPath(); g.moveTo(a, b); g.lineTo(c2, d); g.stroke();
    };
    if (i + 1 < m) seg(own[j * m + i + 1], x0 + (i + 1) * ms, y0 + j * ms, x0 + (i + 1) * ms, y0 + (j + 1) * ms);
    if (j + 1 < m) seg(own[(j + 1) * m + i], x0 + i * ms, y0 + (j + 1) * ms, x0 + (i + 1) * ms, y0 + (j + 1) * ms);
  }
  g.setLineDash([]);
  // 4. góry i lasy znakami (rzadka siatka z przesunięciem, od tyłu do przodu)
  const r = rnd(S * 31 + 7), gs = Math.max(2, Math.round(n / (W / 13))), glyphs: [number, number, number][] = [];
  for (let j = 0; j < n; j += gs) for (let i = 0; i < n; i += gs) {
    const ii = Math.min(n - 1, i + Math.floor(r() * gs)), jj = Math.min(n - 1, j + Math.floor(r() * gs)), q = jj * n + ii;
    if (water[q] || !known[q]) continue;
    if (mount[q]) { if (r() < 0.55) glyphs.push([ii, jj, mount[q]]); }
    else if (forest[q] && r() < 0.8) glyphs.push([ii, jj, 0]);
  }
  glyphs.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
  const gsz = Math.max(0.8, Math.min(1.6, W / 700));
  for (const [i, j, t] of glyphs) { const [x, y] = P(x0 + (i + 0.5) * step, y0 + (j + 0.5) * step); if (t) peak(g, x, y, gsz * 1.1, t === 2); else tree(g, x, y, gsz); }
  // 5. trakty i nazwy krain (wielkie mapy)
  if (WS >= REALM_FROM) {
    const realm = inp.world.gen.realm;
    g.strokeStyle = 'rgba(90,60,25,.7)'; g.lineWidth = 1.2; g.setLineDash([5, 3]);
    for (const line of realm.roads) { g.beginPath(); for (let q = 0; q < line.length; q += 2) { const [x, y] = P(line[q], line[q + 1]); if (q) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }
    g.setLineDash([]);
    g.font = `italic ${Math.round(W / 70)}px "Alegreya Sans", Georgia, serif`; g.textAlign = 'center'; g.fillStyle = 'rgba(58,38,18,.8)';
    const placed: [number, number][] = [];
    for (const reg of realm.regions) {
      if (!reg.land) continue;
      const [x, y] = P(reg.x, reg.y);
      if (!inside([x, y])) continue;
      const wi = Math.min(n - 1, Math.max(0, Math.floor((reg.x - x0) / step))), wj = Math.min(n - 1, Math.max(0, Math.floor((reg.y - y0) / step)));
      if (!known[wj * n + wi]) continue;
      if (placed.some(([a, b]) => Math.abs(a - x) < W / 9 && Math.abs(b - y) < W / 40)) continue;
      placed.push([x, y]); g.fillText(reg.name, x, y + 4);
    }
  }
  // 6. nieznane ziemie (latopis wieczoru): mgła pergaminu
  if (inp.known) {
    const fog = mask(q => (known[q] ? null : '#e8d6ab'));
    g.save(); iso(g); g.imageSmoothingEnabled = true; g.drawImage(fog, 0, 0); g.restore();
  }
  g.restore();
  // ramka rombu
  g.save(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke(rh); g.restore();
  // 7. trasa wypraw: czerwona kropkowana linia ze strzałką
  g.save(); g.strokeStyle = RED; g.lineWidth = Math.max(1.6, W / 450); g.setLineDash([2, 4]); g.lineCap = 'round';
  for (const seg of inp.track) {
    if (seg.length < 2 || !seg.every(p => inside(P(p[0], p[1])))) continue;
    g.beginPath(); seg.forEach(([x, y], q) => { const [a, b] = P(x, y); if (q) g.lineTo(a, b); else g.moveTo(a, b); }); g.stroke();
    const [x1, y1] = P(...seg[seg.length - 2]), [x2, y2] = P(...seg[seg.length - 1]), a = Math.atan2(y2 - y1, x2 - x1);
    g.setLineDash([]); g.fillStyle = RED; g.beginPath(); g.moveTo(x2 + Math.cos(a) * 6, y2 + Math.sin(a) * 6); g.lineTo(x2 + Math.cos(a + 2.5) * 6, y2 + Math.sin(a + 2.5) * 6); g.lineTo(x2 + Math.cos(a - 2.5) * 6, y2 + Math.sin(a - 2.5) * 6); g.closePath(); g.fill(); g.setLineDash([2, 4]);
  }
  g.restore();
  // 8. budowle: grody, warownie, osady ludów
  const bs = Math.max(0.9, Math.min(2.2, (W / 560) * Math.min(1.5, Math.sqrt(WS / S))));
  const blds = inp.buildings.slice().sort((a, b) => a.x + a.y - b.x - b.y);
  const nearIt = (x: number, y: number, list: [number, number][], d: number) => list.some(([a, b]) => Math.abs(a - x) < d && Math.abs(b - y) < d);
  const huts: [number, number][] = [];
  for (const b of blds) {
    const [x, y] = P(b.x + b.size / 2, b.y + b.size / 2);
    if (!inside([x, y])) continue;
    if (inp.rulers.includes(b.team)) {
      if (b.kind === 'townhall') castle(g, x, y, bs, sepiaTint(inp.color(b.team), 0.15));
      else if (b.kind === 'forteca' || b.kind === 'warownia') tower(g, x, y, bs * 1.05, sepiaTint(inp.color(b.team), 0.15));
    } else if ((b.kind === 'chata' || b.kind === 'namiot' || b.kind === 'dwor' || b.kind === 'klasztor' || b.kind === 'gontyna' || b.kind === 'namiot_szejka') && !nearIt(x, y, huts, 14 * bs)) { huts.push([x, y]); hut(g, x, y); }
    else if (b.kind === 'nekropolia') castle(g, x, y, bs * 0.9, '#2a2a2a', true);
  }
  for (const rr of inp.ruins) { const q = P(rr.x, rr.y); if (inside(q)) castle(g, q[0], q[1], bs * 0.9, null, true); }
  for (const m2 of inp.barrows.slice(0, 40)) { const q = P(m2.x, m2.y); if (inside(q)) mound(g, q[0], q[1]); }
  // 9. bitwy na wierzchu
  for (const b of inp.battles) { const q = P(b.x, b.y); if (inside(q)) swords(g, q[0], q[1], bs * (b.w >= 3 ? 1.25 : b.w >= 2 ? 1 : 0.8)); }
  return c;
}
