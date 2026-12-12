// Wczytywanie arkuszy sprite'ów wyrenderowanych z modeli 3D (tools/sprites). Build osadza je w stronie jako
// window.__SPRITES__. Czego brakuje w arkuszach, to zostaje narysowane kodem (sprites.ts).
import type { BuildingKind, UnitType } from '../sim/rules';
import { ObjectSprites, Sprite, TEAM_COLORS, UnitSprites, WallSprites, lazyArray } from './sprites';

type Rect = [number, number, number, number, number];
interface Box { w: number; h: number; ax: number; ay: number; }
interface PackJson {
  version: number;
  sheets: string[];
  units: Record<string, Box & { frames: { c: Rect; m: Rect | null }[] }>;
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


export async function loadSpritePack(): Promise<SpritePack | null> {
  const p = window.__SPRITES__;
  if (!p) return null;
  const S = spriteScale();
  // arkusze dekodujemy po kolei i od razu w docelowej skali: na telefonie to 1/4 pamięci pełnych 4096×4096
  const imgs = new Map<string, { src: CanvasImageSource; k: number; free(): void }>();
  for (const name of p.json.sheets) imgs.set(name, await decodeSheet(p.images[name], S));
  const cut = (r: Rect, kind: 'color' | 'mask') => {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(r[3] * S)); c.height = Math.max(1, Math.round(r[4] * S));
    const im = imgs.get(`${kind}-${r[0]}.png`)!, k = im.k;
    c.getContext('2d')!.drawImage(im.src, r[1] * k, r[2] * k, r[3] * k, r[4] * k, 0, 0, c.width, c.height);
    return c;
  };
  /** Szare miejsca z maski mnożone przez kolor drużyny; przezroczystość zostaje z obrazu bazowego. */
  const tinted = (base: HTMLCanvasElement, mask: HTMLCanvasElement | null, color: string) => {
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
  };
  const pack: SpritePack = { units: {}, buildings: {}, objects: {}, walls: null, count: 0 };
  for (const [type, u] of Object.entries(p.json.units)) {
    const frames = u.frames.map(f => ({ base: cut(f.c, 'color'), mask: f.m ? cut(f.m, 'mask') : null }));
    pack.units[type as UnitType] = lazyArray(TEAM_COLORS.length, ci => frames.map(f => ({ img: tinted(f.base, f.mask, TEAM_COLORS[ci]), ax: u.ax, ay: u.ay, w: u.w, h: u.h })));
    pack.count++;
  }
  for (const [kind, b] of Object.entries(p.json.buildings)) {
    if (b.teams) {
      // gotowe warianty kolorystyczne z modelu (np. niebieski, czerwony, zielony, żółty)
      // cięte od razu: po wczytaniu duże arkusze są zwalniane
      const cuts = b.teams.map(r => cut(r, 'color'));
      pack.buildings[kind as BuildingKind] = TEAM_COLORS.map((_, i) => ({ img: cuts[i % cuts.length], ax: b.ax, ay: b.ay, w: b.w, h: b.h }));
    } else if (b.c) {
      const base = cut(b.c, 'color'), mask = b.m ? cut(b.m, 'mask') : null;
      pack.buildings[kind as BuildingKind] = lazyArray(TEAM_COLORS.length, ci => ({ img: tinted(base, mask, TEAM_COLORS[ci]), ax: b.ax, ay: b.ay, w: b.w, h: b.h }));
    }
    pack.count++;
  }
  for (const [id, list] of Object.entries(p.json.objects)) {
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
  return pack;
}

/** Dekoduje arkusz z adresu data: w skali S (createImageBitmap z resize), a gdy się nie da, zwykłym obrazem. */
async function decodeSheet(url: string, S: number): Promise<{ src: CanvasImageSource; k: number; free(): void }> {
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
