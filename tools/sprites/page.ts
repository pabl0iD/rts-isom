// Strona renderująca modele GLB (np. wygenerowane przez AI) do arkuszy sprite'ów gry.
// Uruchamia ją tools/sprites/run.mjs w przeglądarce z WebGL. Kamera, światło i skala są te same co w grze,
// więc modele z różnych źródeł wyglądają spójnie.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ART, PX, scene, shoot, yawForDir } from '../prerender/models';
import type { Sprite } from '../../src/client/sprites';

export interface TeamSpec { hue: [number, number]; sat?: number; }
/**
 * Postać. `hide`: siatki do ukrycia (np. zapasowa broń), `teamMeshes`: siatki w kolorze drużyny
 * (np. peleryna); bez nich kolor drużyny wyznacza zakres barwy `team`.
 */
export interface UnitSpec {
  file: string; height?: number; yaw?: number; clips?: { walk?: string; idle?: string; action?: string };
  team?: TeamSpec | null; hide?: string[]; teamMeshes?: string[];
  /** Broń i tarcze z osobnych plików przypinane do kości (np. handslot.r), jak w paczkach KayKit. */
  attach?: { file: string; bone: string }[];
  /** Jeździec na koniu narysowanym kodem: lekki (kocyk) albo bojowy (kropierz w barwach drużyny). */
  mount?: 'horse' | 'warhorse';
  /** Złota korona na głowie (król). */
  crown?: boolean;
  /** Rozmiar sprite'a i kotwica: [szer., wys., kotwica x, kotwica y] w px przy zoomie 1. */
  box?: [number, number, number, number];
}
/** Budynek: jeden plik z maską koloru albo `teamFiles`, gotowe warianty w kolejności drużyn gry. */
export interface BuildingSpec { file?: string; teamFiles?: string[]; fit?: number; yaw?: number; team?: TeamSpec | null; flag?: boolean; }
export interface ObjectSpec { files: string[]; height?: number; yaw?: number; /** Przebarwienie materiałów (np. żyła złota, ruda żelaza). */ tint?: string; /** Grudki kruszcu na skale. */ nuggets?: string; }
export interface Manifest {
  /** Mury narysowane kodem (słup, ramiona, bramy). */
  walls?: boolean;
  units?: Record<string, UnitSpec>;
  buildings?: Record<string, BuildingSpec>;
  objects?: Record<string, ObjectSpec>;
}

/** Wynik: arkusze PNG (data URL) i opis, gdzie leży każdy sprite. */
export interface PackResult { sheets: { name: string; url: string }[]; json: unknown; log: string[]; }

const UNIT_FRAMES = 8;
const BUILDING_SIZE: Record<string, number> = { townhall: 3, barracks: 3, stable: 3, farm: 3, house: 2, storehouse: 2 };
const OBJECT_ID: Record<string, number> = { oak: 1, pine: 2, bush: 3, stone: 4, gold: 5, iron: 6 };
/** Rozmiar sprite'a i kotwica (px przy zoomie 1) oraz docelowa wysokość obiektu (w szerokościach kafelka). */
const OBJECT_BOX: Record<string, [number, number, number, number, number]> = {
  oak: [68, 86, 34, 76, 1.7], pine: [52, 92, 26, 82, 1.95], bush: [34, 26, 17, 20, 0.4], stone: [60, 44, 30, 32, 0.5], gold: [60, 44, 30, 32, 0.5], iron: [60, 44, 30, 32, 0.5],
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

/** Maska z drugiego renderu: wskazane siatki na biało, reszta na czarno (z zachowaniem zasłaniania). */
function meshMask(s: THREE.Scene, sp: Sprite, names: Set<string>): HTMLCanvasElement | null {
  const saved: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff }), black = new THREE.MeshBasicMaterial({ color: 0x000000 });
  s.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    saved.push([m, m.material]);
    if (m.material instanceof THREE.ShadowMaterial) { m.visible = false; return; }
    let team = false;
    for (let p: THREE.Object3D | null = m; p; p = p.parent) if (names.has(p.name)) { team = true; break; }
    m.material = team ? white : black;
  });
  const shot = shoot(s, sp.w, sp.h, sp.ax, sp.ay);
  for (const [m, mat] of saved) { m.material = mat; if (mat instanceof THREE.ShadowMaterial) m.visible = true; }
  const W = sp.img.width, H = sp.img.height;
  const bg = sp.img.getContext('2d', { willReadFrequently: true })!, base = bg.getImageData(0, 0, W, H);
  const md = shot.img.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, W, H);
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const og = out.getContext('2d')!, od = og.createImageData(W, H);
  let any = false;
  for (let i = 0; i < base.data.length; i += 4) {
    if (md.data[i] < 110 || base.data[i + 3] < 8) continue;
    const d = base.data, lum = Math.min(255, (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) * 1.5 + 30);
    d[i] = d[i + 1] = d[i + 2] = lum;
    od.data[i] = od.data[i + 1] = od.data[i + 2] = 255; od.data[i + 3] = d[i + 3];
    any = true;
  }
  if (!any) return null;
  bg.putImageData(base, 0, 0); og.putImageData(od, 0, 0);
  return out;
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

/**
 * Pakowanie półkowe do arkuszy 4096 px. Piksele trafiają od razu do zwykłej tablicy w pamięci JS:
 * przy setkach renderów przeglądarka potrafi wyczyścić duże płótna trzymane na karcie graficznej.
 */
class Packer {
  private bufs: Uint8ClampedArray[] = [];
  private x = 0; private y = 0; private row = 0; private maxY = 0;
  constructor(readonly name: string, readonly W = 4096, readonly H = 4096) {}
  add(c: HTMLCanvasElement): [number, number, number, number, number] {
    if (this.x + c.width > this.W) { this.x = 0; this.y += this.row; this.row = 0; }
    if (!this.bufs.length || this.y + c.height > this.H) { this.bufs.push(new Uint8ClampedArray(this.W * this.H * 4)); this.x = 0; this.y = 0; this.row = 0; this.maxY = 0; }
    const s = this.bufs.length - 1, buf = this.bufs[s];
    const src = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    for (let j = 0; j < c.height; j++) buf.set(src.subarray(j * c.width * 4, (j + 1) * c.width * 4), ((this.y + j) * this.W + this.x) * 4);
    const r: [number, number, number, number, number] = [s, this.x, this.y, c.width, c.height];
    this.x += c.width + 2; this.row = Math.max(this.row, c.height + 2);
    this.maxY = Math.max(this.maxY, this.y + c.height);
    return r;
  }
  /** Płótna arkuszy; ostatni przycięty do zajętej wysokości. */
  finish(): HTMLCanvasElement[] {
    return this.bufs.map((buf, i) => {
      const h = i === this.bufs.length - 1 ? Math.max(1, this.maxY) : this.H;
      const c = document.createElement('canvas'); c.width = this.W; c.height = h;
      c.getContext('2d')!.putImageData(new ImageData(buf.slice(0, this.W * h * 4), this.W, h), 0, 0);
      return c;
    });
  }
}

// ---------- koń, korona, mury: modele narysowane kodem w stylu KayKit (płaskie barwy, proste bryły) ----------

const flat = (color: number, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: true });
function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0, name = ''): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.name = name;
  return m;
}

interface Horse { root: THREE.Group; legs: THREE.Object3D[]; saddleY: number; teamNames: string[]; }
/** Koń zwrócony w stronę +Z (tak jak postacie KayKit). Nogi mają osie obrotu w biodrach. */
function makeHorse(war: boolean): Horse {
  const root = new THREE.Group();
  const coat = flat(war ? 0x5e4636 : 0x8a5a34), dark = flat(0x2a1c12), hoof = flat(0x1e1712);
  const body = new THREE.Group(); root.add(body);
  body.add(box(0.26, 0.24, 0.62, coat, 0, 0.5, 0));
  body.add(box(0.22, 0.2, 0.18, coat, 0, 0.52, 0.34));
  // szyja i głowa
  const neck = box(0.15, 0.32, 0.16, coat, 0, 0.7, 0.4); neck.rotation.x = -0.55; body.add(neck);
  const head = box(0.13, 0.13, 0.28, coat, 0, 0.84, 0.56); head.rotation.x = 0.35; body.add(head);
  body.add(box(0.135, 0.06, 0.08, dark, 0, 0.8, 0.69));
  for (const sx of [-0.04, 0.04]) body.add(box(0.03, 0.08, 0.03, coat, sx, 0.95, 0.47));
  const mane = box(0.04, 0.3, 0.1, dark, 0, 0.76, 0.36); mane.rotation.x = -0.55; body.add(mane);
  const tail = box(0.06, 0.28, 0.07, dark, 0, 0.44, -0.36); tail.rotation.x = 0.35; body.add(tail);
  const teamNames: string[] = [];
  if (war) {
    // kropierz: płachta w barwach drużyny i zbroja na łbie
    const cloth = flat(0xff1a1a, 0.95);
    const c1 = box(0.3, 0.2, 0.66, cloth, 0, 0.42, 0, 'Caparison'); body.add(c1);
    const c2 = box(0.31, 0.1, 0.5, cloth, 0, 0.3, 0, 'Caparison2'); body.add(c2);
    teamNames.push('Caparison', 'Caparison2');
    body.add(box(0.14, 0.05, 0.22, flat(0xb0b4ba, 0.4, 0.6), 0, 0.9, 0.55));
  } else {
    const blanket = box(0.3, 0.14, 0.26, flat(0xff1a1a, 0.95), 0, 0.58, -0.02, 'Blanket');
    body.add(blanket); teamNames.push('Blanket');
  }
  body.add(box(0.28, 0.05, 0.22, flat(0x5a3a1e), 0, 0.64, -0.02));
  const legs: THREE.Object3D[] = [];
  for (const [x, z] of [[-0.09, 0.24], [0.09, 0.24], [-0.09, -0.24], [0.09, -0.24]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.44, z);
    pivot.add(box(0.075, 0.36, 0.08, coat, 0, -0.18, 0));
    pivot.add(box(0.08, 0.06, 0.09, hoof, 0, -0.41, 0.005));
    body.add(pivot); legs.push(pivot);
  }
  return { root, legs, saddleY: 0.67, teamNames };
}

/** Kłus: nogi po przekątnej w parach; t = 0..1 w cyklu, null = postój. */
function poseHorse(h: Horse, t: number | null) {
  const a = t === null ? 0 : Math.sin(t * Math.PI * 2) * 0.55;
  h.legs[0].rotation.x = a; h.legs[3].rotation.x = a;
  h.legs[1].rotation.x = -a; h.legs[2].rotation.x = -a;
  h.root.children[0].position.y = t === null ? 0 : Math.abs(Math.sin(t * Math.PI * 2)) * 0.025;
}

function makeCrown(): THREE.Group {
  const g = new THREE.Group(), gold = flat(0xf2c33a, 0.35, 0.8);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.115, 0.07, 10, 1, true), gold);
  (ring.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  g.add(ring);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 4), gold);
    tip.position.set(Math.cos(a) * 0.11, 0.07, Math.sin(a) * 0.11); g.add(tip);
  }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.025), flat(0xd8203a, 0.2, 0.3));
  gem.position.set(0, 0, 0.12); g.add(gem);
  return g;
}

/** Ścieżki animacji nóg i bioder bierze z pozy siedzącej, resztę (ręce, tułów) z akcji: jeździec walczy w siodle. */
function riderClip(sit: THREE.AnimationClip, upper: THREE.AnimationClip | undefined): THREE.AnimationClip {
  const lower = (n: string) => /hips|leg|foot|toes|knee/i.test(n.split('.')[0]);
  const tracks = sit.tracks.filter(t => lower(t.name)).concat((upper ?? sit).tracks.filter(t => !lower(t.name)));
  return new THREE.AnimationClip(`rider-${upper?.name ?? 'sit'}`, upper?.duration ?? sit.duration, tracks);
}

const STONE = () => flat(0xb3aa96, 0.95);
/** Słup muru na środku kafelka (świat: kafelek x → +X, y → +Z). */
function wallPost(): THREE.Group {
  const g = new THREE.Group(), st = STONE();
  g.add(box(0.42, 0.92, 0.42, st, 0, 0.46, 0));
  g.add(box(0.48, 0.08, 0.48, flat(0xa39a86, 0.95), 0, 0.94, 0));
  for (const [x, z] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) g.add(box(0.12, 0.14, 0.12, st, x, 1.05, z));
  return g;
}
/** Ramię muru od środka do krawędzi kafelka w stronę sąsiada (dx, dy). */
function wallArm(dx: number, dy: number): THREE.Group {
  const g = new THREE.Group(), st = STONE();
  const len = 0.5 * Math.hypot(dx, dy) + 0.02;
  const arm = new THREE.Group(); g.add(arm);
  arm.rotation.y = Math.atan2(dx, dy);
  arm.add(box(0.28, 0.72, len, st, 0, 0.36, len / 2));
  arm.add(box(0.32, 0.06, len, flat(0xa39a86, 0.95), 0, 0.74, len / 2));
  for (let k = 0; k < 2; k++) arm.add(box(0.3, 0.12, 0.1, st, 0, 0.83, 0.2 + k * (len - 0.25)));
  return g;
}
/** Brama: dwa filary, nadproże z chorągwią i drewniane wrota; along = 0: mur wzdłuż X, 1: wzdłuż Z. */
function wallGate(along: number): THREE.Group {
  const g = new THREE.Group(), st = STONE();
  const inner = new THREE.Group(); g.add(inner);
  inner.rotation.y = along ? Math.PI / 2 : 0;
  for (const x of [-0.36, 0.36]) {
    inner.add(box(0.26, 1.05, 0.38, st, x, 0.525, 0));
    for (const z of [-0.12, 0.12]) inner.add(box(0.1, 0.12, 0.1, st, x, 1.11, z));
  }
  inner.add(box(1.0, 0.2, 0.36, st, 0, 0.95, 0));
  inner.add(box(0.48, 0.66, 0.08, flat(0x6b4526), 0, 0.33, 0.02));
  for (const x of [-0.12, 0.12]) inner.add(box(0.03, 0.62, 0.1, flat(0x3a2a1a), x, 0.33, 0.03));
  // chorągiew w czystej czerwieni: maska zamieni ją na barwy drużyny
  const pole = box(0.025, 0.5, 0.025, flat(0x4a3420), 0, 1.3, 0); inner.add(pole);
  inner.add(box(0.22, 0.14, 0.02, flat(0xff1a1a, 0.95), 0.12, 1.45, 0));
  for (const x of [-0.5, 0.5]) inner.add(box(0.14, 0.72, 0.28, st, x * 1.08, 0.36, 0));
  return g;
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
    const hide = new Set(spec.hide ?? []);
    root.traverse(o => { if (hide.has(o.name)) o.visible = false; });
    // broń z osobnych plików: przypięta do kości dłoni, porusza się razem z animacją
    for (const a of spec.attach ?? []) {
      if (!files[a.file]) { log.push(`${type}: brak ${a.file}`); continue; }
      // GLTFLoader usuwa kropki z nazw węzłów (handslot.r → handslotr)
      const bone = root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(a.bone));
      if (!bone) { log.push(`${type}: brak kości ${a.bone}`); continue; }
      bone.add((await load(files, a.file)).scene);
    }
    const teamNames = new Set(spec.teamMeshes ?? []);
    const holder = new THREE.Group();
    const rig = new THREE.Group(); rig.add(root); holder.add(rig);
    const mixer = new THREE.AnimationMixer(root);
    const clip = (name?: string) => (name ? gltf.animations.find(a => a.name === name) : undefined);
    let walk = clip(spec.clips?.walk) ?? gltf.animations[0], idle = clip(spec.clips?.idle), action = clip(spec.clips?.action);
    const pose = (c: THREE.AnimationClip | undefined, f: number) => {
      mixer.stopAllAction();
      if (!c) return;
      const a = mixer.clipAction(c); a.play(); mixer.setTime(c.duration * f);
      root.updateMatrixWorld(true);
    };
    let horse: Horse | null = null;
    if (spec.mount) {
      // jeździec: nogi z pozy siedzącej, ręce z akcji; postać dosadzona biodrami do siodła
      const sit = clip('Sit_Chair_Idle') ?? clip('Sit_Chair_Pose');
      if (sit) { walk = riderClip(sit, idle); action = riderClip(sit, action); idle = riderClip(sit, idle); }
      place(root, { yaw: spec.yaw, height: spec.height ?? 0.62 });
      horse = makeHorse(spec.mount === 'warhorse');
      holder.add(horse.root);
      horse.teamNames.forEach(n => teamNames.add(n));
      pose(idle, 0);
      const hips = root.getObjectByName('hips');
      const hp = hips ? hips.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 0.25, 0);
      rig.position.set(0, horse.saddleY - hp.y + 0.03, -0.04 - hp.z);
    } else {
      place(root, { yaw: spec.yaw, height: spec.height ?? 0.7, maxRadius: 0.6 });
    }
    if (spec.crown) {
      pose(idle ?? walk, 0);
      const head = root.getObjectByName('head');
      const hm = root.getObjectByName(spec.file.replace('.glb', '') + '_Head') ?? head;
      if (head && hm) {
        const bb = new THREE.Box3().setFromObject(hm);
        const crown = makeCrown();
        const k = (bb.max.x - bb.min.x) / 0.26;
        crown.scale.setScalar(k);
        crown.position.set((bb.min.x + bb.max.x) / 2, bb.max.y - 0.015 * k, (bb.min.z + bb.max.z) / 2);
        holder.add(crown); holder.updateMatrixWorld(true);
        head.attach(crown);
      }
    }
    const [bw, bh, bax, bay] = spec.box ?? (spec.mount ? [60, 60, 30, 48] : [36, 48, 18, 42]);
    const frames: unknown[] = [];
    for (let dir = 0; dir < 8; dir++) {
      holder.rotation.y = yawForDir(dir);
      for (let f = 0; f < UNIT_FRAMES; f++) {
        if (f < 4) pose(walk, f / 4);
        else if (f === 4) { if (idle) pose(idle, 0); else pose(walk, 0); }
        else pose(action ?? walk, action ? (f - 5) / 3 : (f - 5) / 6);
        if (horse) poseHorse(horse, f < 4 ? f / 4 : null);
        // bez animacji marszu: lekkie kołysanie całym modelem
        else holder.position.y = !walk && f < 4 ? Math.abs(Math.sin((f / 4) * Math.PI * 2)) * 0.03 : 0;
        const s = scene(1.5); s.add(holder);
        const sp = shoot(s, bw, bh, bax, bay);
        const m = teamNames.size ? meshMask(s, sp, teamNames) : spec.team === null ? null : teamMask(sp, spec.team ?? DEFAULT_TEAM).mask;
        s.remove(holder);
        frames.push({ c: color.add(sp.img), m: m ? mask.add(m) : null });
      }
    }
    units[type] = { w: bw, h: bh, ax: bax, ay: bay, frames };
    const used = [walk, idle, action].map(c => c?.name ?? '—').join(' / ');
    log.push(`jednostka ${type}: ${frames.length} klatek${spec.mount ? ', na koniu' : ''}, animacje marsz/postój/akcja: ${used}`);
  }

  if (manifest.walls) {
    const W = 96, H = 96, AX = 48, AY = 64;
    const shot = (g: THREE.Object3D) => { const s = scene(2); s.add(g); return shoot(s, W, H, AX, AY); };
    const post = shot(wallPost());
    const dirs: [number, number][] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    const arms = dirs.map(([dx, dy]) => color.add(shot(wallArm(dx, dy)).img));
    const gate = [0, 1].map(along => {
      const sp = shot(wallGate(along));
      const t = teamMask(sp, DEFAULT_TEAM);
      return { c: color.add(sp.img), m: t.mask ? mask.add(t.mask) : null };
    });
    json.walls = { w: W, h: H, ax: AX, ay: AY, post: color.add(post.img), arms, gate };
    log.push('mury: słup, 8 ramion, 2 bramy');
  }

  for (const [kind, spec] of Object.entries(manifest.buildings ?? {})) {
    const list = spec.teamFiles ?? (spec.file ? [spec.file] : []);
    const missing = list.filter(f => !files[f]);
    if (!list.length || missing.length) { log.push(`pomijam budynek ${kind}: brak ${missing.join(', ') || 'pliku'}`); continue; }
    const n = BUILDING_SIZE[kind] ?? 3;
    const shots: { sp: Sprite; mask: HTMLCanvasElement | null }[] = [];
    let height = 0;
    for (const file of list) {
      const root = (await load(files, file)).scene;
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
      height = Math.max(height, box.max.y + (spec.flag ? 0.85 : 0));
      const W = n * 64 + 24, top = Math.ceil(height * VPX) + 44;
      const sp = shoot(s, W, top + n * 32 + 8, W / 2, top);
      const t = spec.teamFiles ? { mask: null } : teamMask(sp, spec.team === undefined ? DEFAULT_TEAM : spec.team);
      shots.push({ sp, mask: t.mask });
    }
    const first = shots[0].sp;
    if (spec.teamFiles) {
      buildings[kind] = { w: first.w, h: first.h, ax: first.ax, ay: first.ay, teams: shots.map(x => color.add(x.sp.img)) };
    } else {
      buildings[kind] = { w: first.w, h: first.h, ax: first.ax, ay: first.ay, c: color.add(first.img), m: shots[0].mask ? mask.add(shots[0].mask) : null };
    }
    log.push(`budynek ${kind}: ${first.w}×${first.h}, wysokość ${height.toFixed(2)}${spec.teamFiles ? `, ${list.length} warianty drużyn` : ''}`);
  }

  for (const [name, spec] of Object.entries(manifest.objects ?? {})) {
    const id = OBJECT_ID[name], boxDef = OBJECT_BOX[name];
    if (!id || !boxDef) { log.push(`nieznany obiekt ${name}`); continue; }
    const [w, h, ax, ay, height] = boxDef;
    const list: unknown[] = [];
    for (const file of spec.files) {
      if (!files[file]) { log.push(`pomijam ${name}: brak ${file}`); continue; }
      const root = (await load(files, file)).scene;
      if (spec.tint) {
        const tint = new THREE.Color(spec.tint);
        root.traverse(o => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const mat = (m.material as THREE.MeshStandardMaterial).clone();
          mat.color.multiply(tint); m.material = mat;
        });
      }
      place(root, { yaw: spec.yaw, height: spec.height ?? height, maxRadius: (Math.min(ax, w - ax) / PX) * 0.95 });
      const extra: THREE.Object3D[] = [];
      if (spec.nuggets) {
        // grudki kruszcu wystające ze skały
        const bb = new THREE.Box3().setFromObject(root), mat = flat(new THREE.Color(spec.nuggets).getHex(), 0.3, 0.7);
        let seed = file.length * 7 + list.length * 13;
        const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
        for (let i = 0; i < 7; i++) {
          const n = new THREE.Mesh(new THREE.DodecahedronGeometry(0.035 + rnd() * 0.03), mat);
          n.position.set(bb.min.x + (bb.max.x - bb.min.x) * (0.2 + rnd() * 0.6), bb.min.y + (bb.max.y - bb.min.y) * (0.35 + rnd() * 0.6), bb.min.z + (bb.max.z - bb.min.z) * (0.2 + rnd() * 0.6));
          extra.push(n);
        }
      }
      const s = scene(3); s.add(root, ...extra);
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
