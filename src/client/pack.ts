// Wczytywanie arkuszy sprite'ów wyrenderowanych z modeli 3D (tools/sprites). Build osadza je w stronie jako
// window.__SPRITES__. Czego brakuje w arkuszach, to zostaje narysowane kodem (sprites.ts).
import type { BuildingKind, UnitType } from '../sim/rules';
import { ObjectSprites, Sprite, TEAM_COLORS, UnitSprites, WallSprites } from './sprites';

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

/** Tablica, której elementy powstają przy pierwszym odczycie (barwy drużyn liczone tylko dla tych, które grają). */
function lazyArray<T>(n: number, make: (i: number) => T): T[] {
  const arr: T[] = new Array(n);
  for (let i = 0; i < n; i++) {
    Object.defineProperty(arr, i, {
      configurable: true, enumerable: true,
      get() { const v = make(i); Object.defineProperty(arr, i, { value: v, configurable: true, enumerable: true, writable: true }); return v; },
    });
  }
  return arr;
}

export async function loadSpritePack(): Promise<SpritePack | null> {
  const p = window.__SPRITES__;
  if (!p) return null;
  const S = spriteScale();
  const imgs = new Map<string, HTMLImageElement>();
  await Promise.all(p.json.sheets.map(name => new Promise<void>((res, rej) => {
    const im = new Image();
    im.onload = () => res(); im.onerror = () => rej(new Error(`nie wczytano ${name}`));
    im.src = p.images[name]; imgs.set(name, im);
  })));
  const cut = (r: Rect, kind: 'color' | 'mask') => {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(r[3] * S)); c.height = Math.max(1, Math.round(r[4] * S));
    c.getContext('2d')!.drawImage(imgs.get(`${kind}-${r[0]}.png`)!, r[1], r[2], r[3], r[4], 0, 0, c.width, c.height);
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
  for (const im of imgs.values()) im.src = '';
  imgs.clear();
  return pack;
}
