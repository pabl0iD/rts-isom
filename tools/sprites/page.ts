// Strona renderująca modele GLB (np. wygenerowane przez AI) do arkuszy sprite'ów gry.
// Uruchamia ją tools/sprites/run.mjs w przeglądarce z WebGL. Kamera, światło i skala są te same co w grze,
// więc modele z różnych źródeł wyglądają spójnie.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ART, PX, scene, shoot, yawForDir } from '../prerender/models';
import type { Sprite } from '../../src/client/sprites';

export interface TeamSpec { hue: [number, number]; sat?: number; }
export interface UnitSpec { file: string; height?: number; yaw?: number; clips?: { walk?: string; idle?: string; action?: string }; team?: TeamSpec | null; }
export interface BuildingSpec { file: string; fit?: number; yaw?: number; team?: TeamSpec | null; flag?: boolean; }
export interface ObjectSpec { files: string[]; height?: number; yaw?: number; }
export interface Manifest {
  units?: Record<string, UnitSpec>;
  buildings?: Record<string, BuildingSpec>;
  objects?: Record<string, ObjectSpec>;
}

/** Wynik: arkusze PNG (data URL) i opis, gdzie leży każdy sprite. */
export interface PackResult { sheets: { name: string; url: string }[]; json: unknown; log: string[]; }

const UNIT_FRAMES = 8;
const BUILDING_SIZE: Record<string, number> = { townhall: 3, barracks: 3, farm: 3, house: 2, storehouse: 2 };
const OBJECT_ID: Record<string, number> = { oak: 1, pine: 2, bush: 3, stone: 4, gold: 5 };
/** Rozmiar sprite'a i kotwica (px przy zoomie 1) oraz docelowa wysokość obiektu (w szerokościach kafelka). */
const OBJECT_BOX: Record<string, [number, number, number, number, number]> = {
  oak: [68, 86, 34, 76, 1.7], pine: [52, 92, 26, 82, 1.95], bush: [34, 26, 17, 20, 0.4], stone: [60, 44, 30, 32, 0.5], gold: [60, 44, 30, 32, 0.5],
};
const DEFAULT_TEAM: TeamSpec = { hue: [345, 15], sat: 0.45 };
const VPX = PX * Math.cos(Math.PI / 6); // pionowe piksele na jednostkę wysokości

const loader = new GLTFLoader();

function b64ToBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

async function load(files: Record<string, string>, name: string) {
  if (!files[name]) throw new Error(`brak pliku ${name}`);
  return loader.parseAsync(b64ToBuffer(files[name]), '');
}

/** Ustawia model: obrót, skala do docelowej wysokości lub podstawy, środek nad punktem (cx, cz), spód na ziemi. */
function place(root: THREE.Object3D, opts: { yaw?: number; height?: number; footprint?: number; maxRadius?: number; cx?: number; cz?: number }) {
  root.rotation.y = ((opts.yaw ?? 0) * Math.PI) / 180;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  let k = 1;
  if (opts.height) k = opts.height / Math.max(size.y, 1e-6);
  if (opts.footprint) k = opts.footprint / Math.max(size.x, size.z, 1e-6);
  if (opts.maxRadius) k = Math.min(k, (opts.maxRadius * 2) / Math.max(size.x, size.z, 1e-6));
  root.scale.multiplyScalar(k);
  root.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(root);
  const c = b2.getCenter(new THREE.Vector3());
  root.position.x += (opts.cx ?? 0) - c.x;
  root.position.z += (opts.cz ?? 0) - c.z;
  root.position.y -= b2.min.y;
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root);
}

/** Barwy drużyny: piksele w wybranym zakresie barwy dostają odcień szarości, a maska zapamiętuje, gdzie były. */
function teamMask(sp: Sprite, team: TeamSpec | null | undefined): { base: HTMLCanvasElement; mask: HTMLCanvasElement | null } {
  if (!team) return { base: sp.img, mask: null };
  const W = sp.img.width, H = sp.img.height;
  const g = sp.img.getContext('2d', { willReadFrequently: true })!;
  const img = g.getImageData(0, 0, W, H), d = img.data;
  const m = document.createElement('canvas'); m.width = W; m.height = H;
  const mg = m.getContext('2d')!, md = mg.createImageData(W, H);
  const [h0, h1] = team.hue, smin = team.sat ?? 0.45;
  let any = false;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), v = mx, s = mx ? (mx - mn) / mx : 0;
    if (s < smin || v < 0.12) continue;
    let h = 0;
    const dd = mx - mn;
    if (mx === r) h = ((gg - b) / dd) % 6; else if (mx === gg) h = (b - r) / dd + 2; else h = (r - gg) / dd + 4;
    h = (h * 60 + 360) % 360;
    const inside = h0 <= h1 ? h >= h0 && h <= h1 : h >= h0 || h <= h1;
    if (!inside) continue;
    const lum = Math.min(255, (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) * 1.6);
    d[i] = d[i + 1] = d[i + 2] = lum;
    md.data[i] = md.data[i + 1] = md.data[i + 2] = 255; md.data[i + 3] = d[i + 3];
    any = true;
  }
  g.putImageData(img, 0, 0);
  if (!any) return { base: sp.img, mask: null };
  mg.putImageData(md, 0, 0);
  return { base: sp.img, mask: m };
}

/** Pakowanie półkowe do arkuszy o szerokości 4096 px. */
class Packer {
  sheets: HTMLCanvasElement[] = [];
  private x = 0; private y = 0; private row = 0;
  constructor(readonly name: string, readonly W = 4096, readonly H = 4096) {}
  add(c: HTMLCanvasElement): [number, number, number, number, number] {
    if (this.x + c.width > this.W) { this.x = 0; this.y += this.row; this.row = 0; }
    if (!this.sheets.length || this.y + c.height > this.H) { this.sheets.push(this.newSheet()); this.x = 0; this.y = 0; this.row = 0; }
    const s = this.sheets.length - 1;
    this.sheets[s].getContext('2d')!.drawImage(c, this.x, this.y);
    const r: [number, number, number, number, number] = [s, this.x, this.y, c.width, c.height];
    this.x += c.width + 2; this.row = Math.max(this.row, c.height + 2);
    return r;
  }
  private newSheet() { const c = document.createElement('canvas'); c.width = this.W; c.height = this.H; return c; }
  /** Przycina ostatni arkusz do zajętej wysokości. */
  finish(): HTMLCanvasElement[] {
    if (!this.sheets.length) return [];
    const last = this.sheets[this.sheets.length - 1], h = Math.min(this.H, this.y + this.row);
    const c = document.createElement('canvas'); c.width = this.W; c.height = Math.max(1, h);
    c.getContext('2d')!.drawImage(last, 0, 0);
    this.sheets[this.sheets.length - 1] = c;
    return this.sheets;
  }
}

async function build(manifest: Manifest, files: Record<string, string>): Promise<PackResult> {
  const log: string[] = [];
  const color = new Packer('color'), mask = new Packer('mask');
  const json: Record<string, unknown> = { version: 1, art: ART };
  const units: Record<string, unknown> = {}, buildings: Record<string, unknown> = {}, objects: Record<string, unknown[]> = {};

  for (const [type, spec] of Object.entries(manifest.units ?? {})) {
    if (!files[spec.file]) { log.push(`pomijam jednostkę ${type}: brak ${spec.file}`); continue; }
    const gltf = await load(files, spec.file);
    const root = gltf.scene;
    const holder = new THREE.Group(); holder.add(root);
    place(root, { yaw: spec.yaw, height: spec.height ?? 0.85, maxRadius: 0.45 });
    const mixer = new THREE.AnimationMixer(root);
    const clip = (name?: string) => (name ? gltf.animations.find(a => a.name === name) : undefined);
    const walk = clip(spec.clips?.walk) ?? gltf.animations[0], idle = clip(spec.clips?.idle), action = clip(spec.clips?.action);
    const pose = (c: THREE.AnimationClip | undefined, f: number) => {
      mixer.stopAllAction();
      if (!c) return;
      const a = mixer.clipAction(c); a.play(); mixer.setTime(c.duration * f);
    };
    const frames: unknown[] = [];
    for (let dir = 0; dir < 8; dir++) {
      holder.rotation.y = yawForDir(dir);
      for (let f = 0; f < UNIT_FRAMES; f++) {
        if (f < 4) pose(walk, f / 4);
        else if (f === 4) { if (idle) pose(idle, 0); else pose(walk, 0); }
        else pose(action ?? walk, action ? (f - 5) / 3 : (f - 5) / 6);
        // bez animacji marszu: lekkie kołysanie całym modelem
        holder.position.y = !walk && f < 4 ? Math.abs(Math.sin((f / 4) * Math.PI * 2)) * 0.03 : 0;
        const s = scene(1.5); s.add(holder);
        const sp = shoot(s, 36, 48, 18, 42);
        s.remove(holder);
        const t = teamMask(sp, spec.team === undefined ? DEFAULT_TEAM : spec.team);
        frames.push({ c: color.add(t.base), m: t.mask ? mask.add(t.mask) : null });
      }
    }
    units[type] = { w: 36, h: 48, ax: 18, ay: 42, frames };
    log.push(`jednostka ${type}: ${frames.length} klatek, animacje: ${gltf.animations.map(a => a.name).join(', ') || 'brak'}`);
  }

  for (const [kind, spec] of Object.entries(manifest.buildings ?? {})) {
    if (!files[spec.file]) { log.push(`pomijam budynek ${kind}: brak ${spec.file}`); continue; }
    const n = BUILDING_SIZE[kind] ?? 3;
    const root = (await load(files, spec.file)).scene;
    const box = place(root, { yaw: spec.yaw, footprint: n * (spec.fit ?? 0.86), cx: n / 2, cz: n / 2 });
    const s = scene(4); s.add(root);
    if (spec.flag) {
      // chorągiew w czystej czerwieni: maska zamieni ją na barwy drużyny
      const top = box.max.y;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.8, 6), new THREE.MeshStandardMaterial({ color: 0x4a3420 }));
      pole.position.set(n / 2, top + 0.35, n / 2); s.add(pole);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.24), new THREE.MeshStandardMaterial({ color: 0xff1a1a, side: THREE.DoubleSide }));
      flag.position.set(n / 2 + 0.15, top + 0.62, n / 2 - 0.15); flag.rotation.y = -Math.PI / 4; s.add(flag);
    }
    const hpx = (box.max.y + (spec.flag ? 0.85 : 0)) * VPX;
    const W = n * 64 + 24, top = Math.ceil(hpx) + 44;
    const sp = shoot(s, W, top + n * 32 + 8, W / 2, top);
    const t = teamMask(sp, spec.team === undefined ? DEFAULT_TEAM : spec.team);
    buildings[kind] = { w: sp.w, h: sp.h, ax: sp.ax, ay: sp.ay, c: color.add(t.base), m: t.mask ? mask.add(t.mask) : null };
    log.push(`budynek ${kind}: ${sp.w}×${sp.h}, wysokość ${box.max.y.toFixed(2)}`);
  }

  for (const [name, spec] of Object.entries(manifest.objects ?? {})) {
    const id = OBJECT_ID[name], boxDef = OBJECT_BOX[name];
    if (!id || !boxDef) { log.push(`nieznany obiekt ${name}`); continue; }
    const [w, h, ax, ay, height] = boxDef;
    const list: unknown[] = [];
    for (const file of spec.files) {
      if (!files[file]) { log.push(`pomijam ${name}: brak ${file}`); continue; }
      const root = (await load(files, file)).scene;
      place(root, { yaw: spec.yaw, height: spec.height ?? height, maxRadius: (Math.min(ax, w - ax) / PX) * 0.95 });
      const s = scene(3); s.add(root);
      const sp = shoot(s, w, h, ax, ay);
      list.push({ w, h, ax, ay, c: color.add(sp.img) });
    }
    if (list.length) { objects[id] = list; log.push(`obiekt ${name}: ${list.length} wariant(y)`); }
  }

  json.units = units; json.buildings = buildings; json.objects = objects;
  const sheets: { name: string; url: string }[] = [];
  color.finish().forEach((c, i) => sheets.push({ name: `color-${i}.png`, url: c.toDataURL('image/png') }));
  mask.finish().forEach((c, i) => sheets.push({ name: `mask-${i}.png`, url: c.toDataURL('image/png') }));
  json.sheets = sheets.map(s => s.name);
  return { sheets, json, log };
}

(window as unknown as { buildSprites: typeof build }).buildSprites = build;
