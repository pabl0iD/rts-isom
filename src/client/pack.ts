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

export async function loadSpritePack(): Promise<SpritePack | null> {
  const p = window.__SPRITES__;
  if (!p) return null;
  const imgs = new Map<string, HTMLImageElement>();
  await Promise.all(p.json.sheets.map(name => new Promise<void>((res, rej) => {
    const im = new Image();
    im.onload = () => res(); im.onerror = () => rej(new Error(`nie wczytano ${name}`));
    im.src = p.images[name]; imgs.set(name, im);
  })));
  const cut = (r: Rect, kind: 'color' | 'mask') => {
    const c = document.createElement('canvas'); c.width = r[3]; c.height = r[4];
    c.getContext('2d')!.drawImage(imgs.get(`${kind}-${r[0]}.png`)!, r[1], r[2], r[3], r[4], 0, 0, r[3], r[4]);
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
    pack.units[type as UnitType] = TEAM_COLORS.map(col => frames.map(f => ({ img: tinted(f.base, f.mask, col), ax: u.ax, ay: u.ay, w: u.w, h: u.h })));
    pack.count++;
  }
  for (const [kind, b] of Object.entries(p.json.buildings)) {
    if (b.teams) {
      // gotowe warianty kolorystyczne z modelu (np. niebieski, czerwony, zielony, żółty)
      const teams = b.teams;
      pack.buildings[kind as BuildingKind] = TEAM_COLORS.map((_, i) => ({ img: cut(teams[i % teams.length], 'color'), ax: b.ax, ay: b.ay, w: b.w, h: b.h }));
    } else if (b.c) {
      const base = cut(b.c, 'color'), mask = b.m ? cut(b.m, 'mask') : null;
      pack.buildings[kind as BuildingKind] = TEAM_COLORS.map(col => ({ img: tinted(base, mask, col), ax: b.ax, ay: b.ay, w: b.w, h: b.h }));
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
      gate: wl.gate.map(gt => { const base = cut(gt.c, 'color'), mask = gt.m ? cut(gt.m, 'mask') : null; return TEAM_COLORS.map(col => sp(tinted(base, mask, col))); }),
    };
    pack.count++;
  }
  return pack;
}
