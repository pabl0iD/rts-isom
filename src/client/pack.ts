// Wczytywanie arkuszy sprite'ów wyrenderowanych z modeli 3D (tools/sprites). Build osadza je w stronie jako
// window.__SPRITES__. Czego brakuje w arkuszach, to zostaje narysowane kodem (sprites.ts).
import type { BuildingKind, UnitType } from '../sim/rules';
import { ObjectSprites, Sprite, TEAM_COLORS, UnitSprites, WallSprites, lazyArray } from './sprites';

type Rect = [number, number, number, number, number];
interface Box { w: number; h: number; ax: number; ay: number; }
interface PackJson {
  version: number;
  sheets: string[];
  units: Record<string, Box & { frames: { c: Rect; m: Rect | null }[]; g?: string; portrait?: { w: number; h: number; c: Rect; m: Rect | null } }>;
  /** Arkusze nacji (osobne, w znacznikach <script type="text/plain" id="spr:…">): nazwa grupy → pliki. */
  groups?: Record<string, string[]>;
  buildings: Record<string, Box & { c?: Rect; m?: Rect | null; teams?: Rect[] }>;
  objects: Record<string, (Box & { c: Rect })[]>;
  walls?: Box & { post: Rect; arms: Rect[]; gate: { c: Rect; m: Rect | null }[] };
}

declare global { interface Window { __SPRITES__?: { json: PackJson; images: Record<string, string> } } }

export interface SpritePack {
  units: Partial<UnitSprites>;
  buildings: Partial<Record<BuildingKind, Sprite[]>>;
  objects: ObjectSprites;
  walls: WallSprites | null;
  count: number;
}

/**
 * Skala arkuszy w pamięci: telefony i urządzenia z małą pamięcią dostają połowę rozdzielczości
 * (czterokrotnie mniej pamięci; przy dużych arkuszach przeglądarka na telefonie potrafiła zamknąć kartę).
 */
export function spriteScale(): number {
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return matchMedia('(pointer:coarse)').matches || mem <= 4 ? 0.5 : 1;
}


/** Postęp wczytywania: ułamek 0..1 i opis etapu. */
export type Progress = (frac: number, label: string) => void;

export async function loadSpritePack(progress: Progress = () => {}): Promise<SpritePack | null> {
  const p = window.__SPRITES__;
  if (!p) return null;
  const S = spriteScale();
  // arkusze dekodujemy w osobnym wątku (Web Worker) i od razu w docelowej skali: główny wątek zostaje wolny,
  // a na telefonie to 1/4 pamięci pełnych 4096×4096
  const imgs = new Map<string, { src: CanvasImageSource; k: number; free(): void }>();
  const sheets = p.json.sheets;
  const total = Object.values(p.json.units).filter(u => !u.g).length + Object.keys(p.json.buildings).length + Object.keys(p.json.objects).length + 1;
  let done = 0;
  progress(0, 'Wczytuję grafikę');
  const decoded = await Promise.all(sheets.map(name => decodeSheet(p.images[name], S).then(r => { done++; progress(0.55 * done / sheets.length, 'Wczytuję grafikę'); return r; })));
  sheets.forEach((name, i) => imgs.set(name, decoded[i]));
  if (worker) { worker.terminate(); worker = undefined; }
  performance.mark('k:decoded');
  // krojenie arkuszy porcjami: co ok. 25 ms oddajemy wątek przeglądarce (przewijanie, pasek postępu)
  let slice = performance.now(), item = 0;
  const step = async () => {
    item++;
    if (performance.now() - slice > 25) { progress(0.55 + 0.45 * item / total, 'Przygotowuję postacie i budynki'); await new Promise(r => setTimeout(r, 0)); slice = performance.now(); }
  };
  const cut = cutter(imgs, S, '');
  const pack: SpritePack = { units: {}, buildings: {}, objects: {}, walls: null, count: 0 };
  for (const [type, u] of Object.entries(p.json.units)) {
    if (u.g) continue; // stroje nacji: osobno, dopiero gdy nacja jest w grze
    await step();
    pack.units[type as UnitType] = unitFrames(u, cut);
    if (u.portrait) PORTRAITS[type] = { base: cut(u.portrait.c, 'color'), mask: u.portrait.m ? cut(u.portrait.m, 'mask') : null };
    pack.count++;
  }
  for (const [kind, b] of Object.entries(p.json.buildings)) {
    await step();
    if (b.teams) {
      // gotowe warianty kolorystyczne z modelu (np. niebieski, czerwony, zielony, żółty)
      // cięte od razu: po wczytaniu duże arkusze są zwalniane
      const cuts = b.teams.map(r => cut(r, 'color'));
      // dalsze barwy (gracze 5–8, Horda): przemalowane miejsca, którymi różnią się dwa gotowe warianty
      pack.buildings[kind as BuildingKind] = lazyArray(TEAM_COLORS.length, i => ({ img: i < cuts.length ? cuts[i] : recolor(cuts, TEAM_COLORS[i]), ax: b.ax, ay: b.ay, w: b.w, h: b.h }));
    } else if (b.c) {
      const base = cut(b.c, 'color'), mask = b.m ? cut(b.m, 'mask') : null;
      pack.buildings[kind as BuildingKind] = lazyArray(TEAM_COLORS.length, ci => ({ img: tinted(base, mask, TEAM_COLORS[ci]), ax: b.ax, ay: b.ay, w: b.w, h: b.h }));
    }
    pack.count++;
  }
  for (const [id, list] of Object.entries(p.json.objects)) {
    await step();
    pack.objects[Number(id)] = list.map(o => ({ img: cut(o.c, 'color'), ax: o.ax, ay: o.ay, w: o.w, h: o.h }));
    pack.count++;
  }
  const wl = p.json.walls;
  if (wl) {
    const sp = (img: HTMLCanvasElement): Sprite => ({ img, ax: wl.ax, ay: wl.ay, w: wl.w, h: wl.h });
    pack.walls = {
      post: sp(cut(wl.post, 'color')),
      arms: wl.arms.map(r => sp(cut(r, 'color'))),
      gate: wl.gate.map(gt => { const base = cut(gt.c, 'color'), mask = gt.m ? cut(gt.m, 'mask') : null; return lazyArray(TEAM_COLORS.length, ci => sp(tinted(base, mask, TEAM_COLORS[ci]))); }),
    };
    pack.count++;
  }
  // arkusze są już pocięte: zwalniamy duże obrazy
  for (const im of imgs.values()) im.free();
  imgs.clear();
  p.images = {}; // napisy base64 (kilka MB) nie są już potrzebne
  progress(1, 'Gotowe');
  return pack;
}

/** 0.61: portrety bohaterów w dużej rozdzielczości (karta bohatera): podstawa i maska barwy drużyny. */
const PORTRAITS: Record<string, { base: HTMLCanvasElement; mask: HTMLCanvasElement | null }> = {};
/** Portret w barwie drużyny (null: brak w arkuszach, wtedy karta bierze zwykłą klatkę). */
export function portraitSprite(type: string, color: string): HTMLCanvasElement | null {
  const p = PORTRAITS[type];
  return p ? tinted(p.base, p.mask, color) : null;
}

type Img = { src: CanvasImageSource; k: number; free(): void };
/** Wycinanie prostokąta z arkusza (prefix: grupa nacji, np. „azja-”). */
function cutter(imgs: Map<string, Img>, S: number, prefix: string) {
  return (r: Rect, kind: 'color' | 'mask') => {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(r[3] * S)); c.height = Math.max(1, Math.round(r[4] * S));
    const im = imgs.get(`${prefix}${kind}-${r[0]}.png`)!, k = im.k;
    c.getContext('2d')!.drawImage(im.src, r[1] * k, r[2] * k, r[3] * k, r[4] * k, 0, 0, c.width, c.height);
    return c;
  };
}
/** Szare miejsca z maski mnożone przez kolor drużyny; przezroczystość zostaje z obrazu bazowego. */
/** Wariant budynku w nowej barwie: piksele różne w dwóch gotowych wariantach to barwy drużyny. */
function recolor(cuts: HTMLCanvasElement[], color: string): HTMLCanvasElement {
  const a = cuts[0], b = cuts[1] ?? cuts[0], W = a.width, H = a.height;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(b, 0, 0); const db = g.getImageData(0, 0, W, H).data;
  g.clearRect(0, 0, W, H); g.drawImage(a, 0, 0);
  const img = g.getImageData(0, 0, W, H), d = img.data;
  const cr = parseInt(color.slice(1, 3), 16), cg = parseInt(color.slice(3, 5), 16), cb = parseInt(color.slice(5, 7), 16);
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3] || Math.abs(d[i] - db[i]) + Math.abs(d[i + 1] - db[i + 1]) + Math.abs(d[i + 2] - db[i + 2]) < 60) continue;
    const v = Math.min(1.25, (Math.max(d[i], d[i + 1], d[i + 2]) / 255) * 1.35);
    d[i] = Math.min(255, cr * v); d[i + 1] = Math.min(255, cg * v); d[i + 2] = Math.min(255, cb * v);
  }
  g.putImageData(img, 0, 0);
  return c;
}

function tinted(base: HTMLCanvasElement, mask: HTMLCanvasElement | null, color: string) {
  if (!mask) return base;
  const c = document.createElement('canvas'); c.width = base.width; c.height = base.height;
  const g = c.getContext('2d')!;
  g.drawImage(base, 0, 0);
  const t = document.createElement('canvas'); t.width = base.width; t.height = base.height;
  const tg = t.getContext('2d')!;
  tg.drawImage(mask, 0, 0);
  tg.globalCompositeOperation = 'source-in'; tg.fillStyle = color; tg.fillRect(0, 0, t.width, t.height);
  g.globalCompositeOperation = 'multiply'; g.drawImage(t, 0, 0);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(base, 0, 0);
  t.width = t.height = 0; // pomocnicze płótno zwalniamy od razu (na Androidzie trzyma pamięć karty graficznej)
  return c;
}
/** Klatki jednostki dla wszystkich barw drużyn (barwy liczone przy pierwszym użyciu). */
function unitFrames(u: Box & { frames: { c: Rect; m: Rect | null }[] }, cut: ReturnType<typeof cutter>): Sprite[][] {
  const frames = u.frames.map(f => ({ base: cut(f.c, 'color'), mask: f.m ? cut(f.m, 'mask') : null }));
  return lazyArray(TEAM_COLORS.length, ci => frames.map(f => ({ img: tinted(f.base, f.mask, TEAM_COLORS[ci]), ax: u.ax, ay: u.ay, w: u.w, h: u.h })));
}

/**
 * Stroje jednej nacji (np. „azja”): dekoduje jej arkusze (zapisane w stronie jako tekst) i tnie klatki.
 * Zwraca jednostki pod kluczami „typ@nacja”. Wołane przy starcie gry tylko dla nacji, które w niej są.
 */
export async function loadSpriteGroup(group: string): Promise<Record<string, Sprite[][]>> {
  const p = window.__SPRITES__;
  const names = p?.json.groups?.[group];
  if (!p || !names?.length) return {};
  const S = spriteScale();
  const imgs = new Map<string, Img>();
  for (const name of names) {
    const url = document.getElementById(`spr:${name}`)?.textContent?.trim();
    if (url) imgs.set(name, await decodeSheet(url, S));
  }
  if (worker) { worker.terminate(); worker = undefined; }
  const cut = cutter(imgs, S, `${group}-`);
  const out: Record<string, Sprite[][]> = {};
  let slice = performance.now();
  for (const [type, u] of Object.entries(p.json.units)) {
    if (u.g !== group) continue;
    if (!imgs.has(`${group}-color-${u.frames[0].c[0]}.png`)) continue;
    out[type] = unitFrames(u, cut);
    if (performance.now() - slice > 25) { await new Promise(r => setTimeout(r, 0)); slice = performance.now(); }
  }
  for (const im of imgs.values()) im.free();
  return out;
}

/** Kod wątku dekodującego: base64 → Blob → ImageBitmap w docelowej skali (bez blokowania strony). */
const WORKER_SRC = `const imageSize = ${'${imageSizeSrc}'};
self.onmessage = async (e) => {
  const { id, url, S } = e.data;
  try {
    const comma = url.indexOf(','), type = (/^data:([^;,]+)/.exec(url) || [])[1] || 'application/octet-stream';
    const bin = atob(url.slice(comma + 1)), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type });
    let size = S < 1 ? imageSize(bytes.subarray(0, 32)) : null;
    if (S < 1 && !size) { const full = await createImageBitmap(blob); size = [full.width, full.height]; full.close(); }
    const opts = size ? { resizeWidth: Math.round(size[0] * S), resizeHeight: Math.round(size[1] * S), resizeQuality: 'high' } : {};
    const bm = await createImageBitmap(blob, opts);
    self.postMessage({ id, bm, k: size ? S : 1 }, [bm]);
  } catch (err) { self.postMessage({ id, err: String(err) }); }
};`;
let worker: Worker | null | undefined;
let workerSeq = 0;
function decodeWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    const src = WORKER_SRC.replace('${imageSizeSrc}', imageSize.toString());
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  } catch { worker = null; }
  return worker;
}
function decodeInWorker(url: string, S: number): Promise<{ bm: ImageBitmap; k: number }> {
  const w = decodeWorker();
  if (!w) return Promise.reject(new Error('brak wątku'));
  const id = ++workerSeq;
  return new Promise((res, rej) => {
    const timer = setTimeout(() => { w.removeEventListener('message', on); rej(new Error('wątek nie odpowiada')); }, 20000);
    const on = (e: MessageEvent) => {
      if (e.data?.id !== id) return;
      clearTimeout(timer); w.removeEventListener('message', on);
      if (e.data.err) rej(new Error(e.data.err)); else res({ bm: e.data.bm, k: e.data.k });
    };
    w.addEventListener('message', on);
    w.addEventListener('error', () => { clearTimeout(timer); rej(new Error('błąd wątku')); }, { once: true });
    w.postMessage({ id, url, S });
  });
}

/** Dekoduje arkusz z adresu data: w skali S: najpierw w osobnym wątku, potem na stronie (createImageBitmap z resize), na końcu zwykłym obrazem. */
async function decodeSheet(url: string, S: number): Promise<{ src: CanvasImageSource; k: number; free(): void }> {
  try { const { bm, k } = await decodeInWorker(url, S); return { src: bm, k, free: () => bm.close() }; }
  catch (e) { console.warn('Arkusz bez wątku:', e); }
  if (typeof createImageBitmap === 'function') {
    try {
      const blob = dataUrlBlob(url);
      let size = S < 1 ? imageSize(new Uint8Array(await blob.slice(0, 32).arrayBuffer())) : null;
      if (S < 1 && !size) { const full = await createImageBitmap(blob); size = [full.width, full.height]; full.close(); }
      const opts: ImageBitmapOptions = size ? { resizeWidth: Math.round(size[0] * S), resizeHeight: Math.round(size[1] * S), resizeQuality: 'high' } : {};
      const bm = await createImageBitmap(blob, opts);
      return { src: bm, k: size ? S : 1, free: () => bm.close() };
    } catch (e) { console.warn('Arkusz przez obraz:', e); }
  }
  const im = new Image();
  await new Promise<void>((res, rej) => { im.onload = () => res(); im.onerror = () => rej(new Error('nie wczytano arkusza')); im.src = url; });
  return { src: im, k: 1, free: () => { im.src = ''; } };
}

/** Wymiary obrazu z nagłówka PNG albo bezstratnego WebP (bez dekodowania pikseli). */
export function imageSize(b: Uint8Array): [number, number] | null {
  if (b[0] === 0x89 && b[1] === 0x50) return [(b[16] << 24 | b[17] << 16 | b[18] << 8 | b[19]) >>> 0, (b[20] << 24 | b[21] << 16 | b[22] << 8 | b[23]) >>> 0];
  const tag = String.fromCharCode(...b.slice(8, 16));
  if (tag === 'WEBPVP8L' && b[20] === 0x2f) {
    const v = b[21] | b[22] << 8 | b[23] << 16 | b[24] << 24;
    return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1];
  }
  return null;
}

/** Adres data: na Blob bez fetch (fetch dużego data: potrafi trwać kilkanaście sekund). */
function dataUrlBlob(url: string): Blob {
  const comma = url.indexOf(',');
  const type = /^data:([^;,]+)/.exec(url)?.[1] ?? 'application/octet-stream';
  const bin = atob(url.slice(comma + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}
