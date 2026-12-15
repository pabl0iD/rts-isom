// Strona renderująca modele GLB (np. wygenerowane przez AI) do arkuszy sprite'ów gry.
// Uruchamia ją tools/sprites/run.mjs w przeglądarce z WebGL. Kamera, światło i skala są te same co w grze,
// więc modele z różnych źródeł wyglądają spójnie.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ART, PX, scene, shoot, yawForDir } from '../prerender/models';
import type { Sprite } from '../../src/client/sprites';
import { CASTLE_TINT, Fac, castleFit, makeDeposit, makeLeafTree, decorateCastle, decorateHouse, houseFit, makeCastle, makeHouse, makeAkademia, makeBiblioteka, makeKoszary, makeZupa, makeStajnia, makeTemple } from './buildings';

export interface TeamSpec { hue: [number, number]; sat?: number; }
/**
 * Postać. `hide`: siatki do ukrycia (np. zapasowa broń), `teamMeshes`: siatki w kolorze drużyny
 * (np. peleryna); bez nich kolor drużyny wyznacza zakres barwy `team`.
 */
export interface UnitSpec {
  /** 0.61: portret w dużej rozdzielczości (karta bohatera): ile razy większy niż klatka. */
  portrait?: number;
  file: string; height?: number; yaw?: number; clips?: { walk?: string; idle?: string; action?: string };
  team?: TeamSpec | null; hide?: string[]; teamMeshes?: string[];
  /** Broń i tarcze z osobnych plików przypinane do kości (np. handslot.r), jak w paczkach KayKit. */
  attach?: { file: string; bone: string }[];
  /** Jeździec na koniu narysowanym kodem: lekki (kocyk) albo bojowy (kropierz w barwach drużyny). */
  mount?: 'horse' | 'warhorse';
  /** Złota korona na głowie (król). */
  crown?: boolean;
  /** Broda w podanym kolorze (krasnolud). */
  beard?: string;
  /** Krępa sylwetka: mnożnik szerokości i wysokości (krasnolud). */
  squash?: [number, number];
  /** Nakrycie głowy narysowane kodem (stroje nacji). */
  hat?: { kind: HatKind; color?: string; /** Opaska i czub w barwie drużyny (siatka TeamHat: dopisz do teamMeshes). */ team?: boolean };
  /** Broń i rekwizyty narysowane kodem w dłoni (kość handslot.r albo handslot.l). */
  props?: { kind: PropKind; bone?: string; color?: string }[];
  /** Grupa arkuszy: jednostki nacji trafiają do osobnych arkuszy, wczytywanych tylko dla nacji w grze. */
  group?: string;
  /** Przebarwienie siatek: nazwa siatki → kolor mnożony z teksturą (bohaterowie). */
  tint?: Record<string, string>;
  /** Przemalowanie siatek na jednolity kolor (bez tekstury): gdy mnożenie nie wystarczy, np. zielony kaptur na piaskowy. */
  paint?: Record<string, string>;
  /** Rozmiar sprite'a i kotwica: [szer., wys., kotwica x, kotwica y] w px przy zoomie 1. */
  box?: [number, number, number, number];
  /** Model narysowany kodem zamiast pliku (zwierzęta, bestie, drzewiec). */
  proc?: ProcKind;
}
/** Budynek: jeden plik z maską koloru albo `teamFiles`, gotowe warianty w kolejności drużyn gry. */
export interface BuildingSpec { file?: string; teamFiles?: string[]; fit?: number; yaw?: number; team?: TeamSpec | null; flag?: boolean; /** Budynek z kodu: zagroda, dwór, gontyna, obóz szejka (z rekwizytami z plików). */ proc?: 'pen' | 'dwor' | 'gontyna' | 'oboz' | 'chata' | 'namiot' | 'wieza' | 'warsztat' | 'castle' | 'house' | 'temple' | 'koszary' | 'stajnia' | 'castlekit' | 'housekit' | 'akademia' | 'biblioteka' | 'uniwersytet' | 'zupa'; props?: string[]; /** 0.54: frakcja i stopień (epoka) budynku z kodu */ fac?: Fac; tier?: number; }
export interface ObjectSpec { files: string[]; /** Obiekt z kodu (ośnieżony świerk). */ proc?: 'spruce' | 'leaf' | 'deposit'; height?: number; yaw?: number; /** Przebarwienie materiałów (np. żyła złota, ruda żelaza). */ tint?: string; /** Grudki kruszcu na skale. */ nuggets?: string; }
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
const BUILDING_SIZE: Record<string, number> = { akademia: 3, biblioteka: 3, zupa: 2, warsztat: 3, townhall: 3, barracks: 3, stable: 3, farm: 3, house: 2, storehouse: 2, forge: 2, pen: 3, market: 3, dwor: 3, gontyna: 2, chata: 2, namiot: 2, namiot_szejka: 3, studnia: 2, klasztor: 3, wieza: 2 };
const OBJECT_ID: Record<string, number> = { oak: 1, pine: 2, bush: 3, stone: 4, gold: 5, iron: 6, spruce: 7 };
/** Rozmiar sprite'a i kotwica (px przy zoomie 1) oraz docelowa wysokość obiektu (w szerokościach kafelka). */
const OBJECT_BOX: Record<string, [number, number, number, number, number]> = {
  oak: [68, 86, 34, 76, 1.7], pine: [52, 92, 26, 82, 1.95], bush: [34, 26, 17, 20, 0.4], stone: [60, 44, 30, 32, 0.5], gold: [60, 44, 30, 32, 0.5], iron: [60, 44, 30, 32, 0.5], spruce: [54, 98, 27, 88, 2.05],
};
const DEFAULT_TEAM: TeamSpec = { hue: [345, 15], sat: 0.45 };
/** Barwa drużyny z niebieskich dachów KayKit (domy). */
const BLUE_TEAM: TeamSpec = { hue: [185, 245], sat: 0.45 };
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
  // dwustronne płachty (kropierz, chorągwie) widać często od tyłu: maska musi je rysować tak samo
  const white2 = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), black2 = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
  s.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    saved.push([m, m.material]);
    if (m.material instanceof THREE.ShadowMaterial) { m.visible = false; return; }
    let team = false;
    for (let p: THREE.Object3D | null = m; p; p = p.parent) if (names.has(p.name)) { team = true; break; }
    const two = !Array.isArray(m.material) && m.material.side === THREE.DoubleSide;
    m.material = team ? (two ? white2 : white) : (two ? black2 : black);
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
  // (0.51: obłe bryły zamiast pudełek) tułów: beczka z wyraźną klatką piersiową i zadem
  const blb = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 2), m); o.scale.set(w, h, d); o.position.set(x, y, z); return o; };
  // jedna kapsuła zamiast trzech kulek (koraliki były widać pod światło), lekko wypukła pierś i zad wtopione w nią
  const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.4, 6, 14), coat); trunk.rotation.x = Math.PI / 2; trunk.scale.set(1, 1, 1.08); trunk.position.set(0, 0.53, 0); body.add(trunk);
  body.add(blb(0.25, 0.27, 0.3, coat, 0, 0.535, 0.19));
  body.add(blb(0.27, 0.27, 0.32, coat, 0, 0.545, -0.2));
  // szyja: wysoka i wąska bryła (jak u konia, nie walec), pochylona ku przodowi
  const neck = blb(0.12, 0.38, 0.2, coat, 0, 0.72, 0.36); neck.rotation.x = 0.55; body.add(neck);
  const head = new THREE.Group(); head.position.set(0, 0.85, 0.54); head.rotation.x = 0.55; body.add(head);
  head.add(blb(0.12, 0.13, 0.17, coat, 0, 0, 0));
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.17, 8), coat); muzzle.rotation.x = Math.PI / 2; muzzle.position.set(0, -0.02, 0.13); head.add(muzzle);
  head.add(blb(0.085, 0.075, 0.06, dark, 0, -0.025, 0.215));
  for (const sx of [-0.04, 0.04]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.08, 4), coat); ear.position.set(sx, 0.09, -0.04); head.add(ear); }
  for (const sx of [-0.055, 0.055]) head.add(blb(0.02, 0.02, 0.02, flat(0x0a0806), sx, 0.02, 0.04));
  // grzywa: szereg kępek wzdłuż szyi, ogon: dwa zwężające się pasma
  for (let i = 0; i < 5; i++) { const t = i / 4; const tuft = blb(0.045, 0.09, 0.08, dark, 0, 0.67 + t * 0.2, 0.27 + t * 0.15); tuft.rotation.x = 0.6; body.add(tuft); }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.42, 7), dark); tail.position.set(0, 0.38, -0.44); tail.rotation.x = Math.PI + 0.3; tail.scale.z = 0.7; body.add(tail);
  const teamNames: string[] = [];
  if (war) {
    // kropierz: płachta w barwach drużyny i zbroja na łbie
    const cloth = flat(0xff1a1a, 0.95);
    // kropierz układa się na obłym tułowiu i opada fałdą (bez pudła)
    const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 2), cloth); c1.scale.set(0.34, 0.32, 0.84); c1.position.set(0, 0.53, -0.01); c1.name = 'Caparison'; body.add(c1);
    // (0.55) zamiast walca dwie boczne płachty rozcięte z przodu i z tyłu: widać nogi, sylwetka konia zostaje
    const c2 = new THREE.Group(); c2.name = 'Caparison2';
    for (const sx of [-1, 1]) { const pnl = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.22), cloth); (pnl.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; pnl.rotation.y = Math.PI / 2; pnl.rotation.x = 0; pnl.position.set(sx * 0.17, 0.4, -0.01); pnl.rotation.z = sx * 0.12; pnl.name = 'Caparison2'; c2.add(pnl); }
    const hem = flat(0xd8c070, 0.4, 0.5);
    for (const sx of [-1, 1]) c2.add(box(0.012, 0.025, 0.62, hem, sx * 0.185, 0.29, -0.01));
    body.add(c2);
    teamNames.push('Caparison', 'Caparison2');
    head.add(blb(0.135, 0.1, 0.21, flat(0xb0b4ba, 0.4, 0.6), 0, 0.035, 0.04));
  } else {
    // derka: czasza okrywająca grzbiet i boki (zamiast pudełka), w barwach drużyny
    const blanket = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.48), flat(0xff1a1a, 0.95));
    (blanket.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    blanket.scale.set(0.34, 0.5, 0.36); blanket.position.set(0, 0.43, -0.02); blanket.name = 'Blanket';
    body.add(blanket); teamNames.push('Blanket');
  }
  // siodło: niska czasza z łękiem
  const saddle = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.3), flat(0x5a3a1e)); saddle.scale.set(0.3, 0.3, 0.26); saddle.position.set(0, 0.55, -0.02); body.add(saddle);
  body.add(blb(0.12, 0.06, 0.04, flat(0x4a2e16), 0, 0.665, 0.1));
  const legs: THREE.Object3D[] = [];
  for (const [x, z] of [[-0.09, 0.24], [0.09, 0.24], [-0.09, -0.24], [0.09, -0.24]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.44, z);
    // noga zwężająca się ku pęcinie, udo obłe, kopyto ścięte
    pivot.add(blb(0.1, 0.16, 0.12, coat, 0, -0.03, 0));
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.05, 0.32, 7), coat); shin.position.y = -0.22; pivot.add(shin);
    const hf = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.06, 7), hoof); hf.position.set(0, -0.41, 0.005); pivot.add(hf);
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

/** Gęsta broda z wąsami: stożek ku dołowi i dwa wałki pod nosem. */
function makeBeard(color: string): THREE.Group {
  const g = new THREE.Group(), m = flat(new THREE.Color(color).getHex(), 0.9, 0);
  const b = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 8), m);
  b.rotation.x = Math.PI; b.scale.z = 0.55; b.position.set(0, -0.1, 0); g.add(b);
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.07, 3, 6), m);
    w.rotation.z = sx * 1.2; w.position.set(sx * 0.045, 0.0, 0.015); g.add(w);
  }
  return g;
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

// ---------- zwierzęta i bestie ----------

type ProcKind = 'cow' | 'pig' | 'sheep' | 'wolf' | 'bear' | 'golem' | 'treant' | 'wagon' | 'dragon' | 'snowwolf' | 'reindeer' | 'mudgolem' | 'lisciec' | 'blackdragon' | 'ram' | 'catapult' | 'trebuchet' | 'mudsnake' | 'boat' | 'cog' | 'galley' | 'warship' | 'longship';
interface Creature { root: THREE.Group; body: THREE.Group; head: THREE.Group; legs: THREE.Object3D[]; arms: THREE.Object3D[]; biped: boolean; teamNames: string[];
  /** Machina: koła kręcą się w marszu, a akcję rysuje własna funkcja. */ wheels?: boolean; act?: (a: number | null) => void;
  /** Wąż: cała poza (pełzanie i ukąszenie) z własnej funkcji. */ slither?: (t: number | null, a: number | null) => void; }

// ---------- stroje nacji: nakrycia głowy i broń narysowane kodem ----------

type HatKind = 'kasa' | 'kabuto' | 'turban' | 'szyszak' | 'rogaty' | 'lisc' | 'kapalin' | 'wilk' | 'kaptur';
/** Nakrycie głowy w skali głowy KayKit (szerokość ok. 0,26), środek dna w (0, 0, 0). */
/** Barwa drużyny widoczna z każdej strony: opaska wokół nakrycia i czub (koński włos) na szczycie. */
function addTeamHat(g: THREE.Group, kind: HatKind) {
  const red = flat(0xff1a1a, 0.95);
  const band = new THREE.Mesh(new THREE.TorusGeometry(kind === 'kasa' ? 0.125 : 0.142, 0.022, 6, 18), red); band.rotation.x = Math.PI / 2; band.position.y = 0.0; band.name = 'TeamHat'; g.add(band);
  const top = kind === 'szyszak' ? 0.2 : kind === 'kasa' ? 0.09 : 0.12;
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.16), red); crest.position.set(0, top + 0.02, -0.03); crest.name = 'TeamHat'; g.add(crest);
}
function makeHat(kind: HatKind, color?: string): THREE.Group {
  const g = new THREE.Group();
  const c = (hex: number) => flat(color ? new THREE.Color(color).getHex() : hex, 0.8);
  const metal = (hex: number) => flat(hex, 0.35, 0.7);
  if (kind === 'kasa') {
    // słomiany kapelusz: szeroki płaski stożek
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.09, 16), c(0xd8b866)); cone.position.y = 0.04; g.add(cone);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.125, 0.03, 12), flat(0x6a3a22)); band.position.y = 0.0; g.add(band);
  } else if (kind === 'kabuto') {
    // hełm samuraja: kopuła, szerokie płyty karku i złoty grzebień
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal(0x2a2226)); dome.position.y = -0.02; g.add(dome);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.165, 0.035, 14, 1, true), c(0x9a2a24)); (brim.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; brim.position.y = -0.03; g.add(brim);
    for (const sx of [-1, 1]) { const horn = box(0.025, 0.12, 0.02, metal(0xe0b040), sx * 0.05, 0.12, 0.12); horn.rotation.z = -sx * 0.45; g.add(horn); }
  } else if (kind === 'turban') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.05, 8, 16), c(0xf4ecd8)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.02; g.add(ring);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), c(0xf4ecd8)); top.position.y = 0.03; g.add(top);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022), flat(0x2a8a5a, 0.2, 0.3)); gem.position.set(0, 0.05, 0.15); g.add(gem);
  } else if (kind === 'szyszak') {
    // spiczasty hełm wschodni z kolcem i czerwoną kitą
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.2, 12), metal(0xb8b0a0)); cone.position.y = 0.08; g.add(cone);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.145, 0.04, 12), metal(0xc9a24a)); rim.position.y = -0.01; g.add(rim);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.09, 6), metal(0xc9a24a)); spike.position.y = 0.22; g.add(spike);
  } else if (kind === 'rogaty') {
    // krasnoludzki hełm z rogami
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal(0x8a8e94)); dome.position.y = -0.02; g.add(dome);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.15, 0.035, 12), metal(0xb08a3a)); rim.position.y = -0.02; g.add(rim);
    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16, 8), flat(0xeee2c8, 0.6));
      horn.position.set(sx * 0.16, 0.06, 0); horn.rotation.z = -sx * 1.0; g.add(horn);
    }
  } else if (kind === 'wilk') {
    // wilcza skóra na głowie berserkera: szara czapa z pyskiem nad czołem i uszami
    const fur = c(0x8a8a86), dark = flat(0x3a3a38);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), fur); cap.position.y = -0.02; g.add(cap);
    const snout = box(0.07, 0.05, 0.09, fur, 0, 0.06, 0.12); snout.rotation.x = 0.3; g.add(snout);
    g.add(box(0.035, 0.025, 0.02, dark, 0, 0.075, 0.17));
    for (const sx of [-1, 1]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 4), fur); ear.position.set(sx * 0.07, 0.12, 0.01); g.add(ear); }
  } else if (kind === 'kaptur') {
    // kaptur habitu z otworem na twarz: szeroki, opadający na kark
    const m = c(0x6b4a2e); (m as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 8, Math.PI * 0.75, Math.PI * 1.5, 0, Math.PI * 0.62), m); hood.position.y = -0.05; hood.scale.set(1, 1.1, 1.05); g.add(hood);
    const cowl = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 14, Math.PI * 1.4), m); cowl.rotation.set(Math.PI / 2, 0, Math.PI * 0.8); cowl.position.y = -0.14; g.add(cowl);
  } else if (kind === 'lisc') {
    // kaptur z liści (Królestwo Natury)
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), c(0x4f7a3a)); hood.position.y = -0.04; g.add(hood);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, leaf = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.09, 4), flat(i % 2 ? 0x6fa84a : 0x3f6a2e));
      leaf.position.set(Math.cos(a) * 0.09, 0.1, Math.sin(a) * 0.09); leaf.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); g.add(leaf);
    }
  } else {
    // kapalin: żelazny kapelusz z rondem
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal(0x9aa0a8)); dome.position.y = -0.01; g.add(dome);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.17, 0.025, 16), metal(0x8a9098)); brim.position.y = -0.01; g.add(brim);
  }
  return g;
}

type PropKind = 'spear' | 'yari' | 'bow' | 'scimitar' | 'katana' | 'hammer' | 'staff' | 'woodspear' | 'banner' | 'cross' | 'axe2' | 'lance';
/** Broń w skali modelu (H: wysokość postaci w jednostkach pliku); rękojeść w (0, 0, 0), ostrze w stronę +Y. */
function makeProp(kind: PropKind, H: number, color?: string): THREE.Group {
  const g = new THREE.Group(), k = H / 2.6;
  const wood = flat(color ? new THREE.Color(color).getHex() : 0x7a5230), steel = flat(0xc8ccd2, 0.3, 0.8), gold = flat(0xd8a838, 0.35, 0.7);
  const cyl = (r: number, h: number, m: THREE.Material, y: number) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r * k, r * k, h * k, 6), m); c.position.y = y * k; g.add(c); return c; };
  if (kind === 'spear' || kind === 'yari' || kind === 'woodspear') {
    // drzewce i grot grubsze niż w rzeczywistości: w sprite'cie 36 px cienka włócznia znikała (włócznik wyglądał jak miecznik)
    cyl(0.055, 2.9, wood, 0.75);
    const head = new THREE.Mesh(kind === 'yari' ? new THREE.ConeGeometry(0.07 * k, 0.55 * k, 4) : new THREE.ConeGeometry(0.13 * k, 0.46 * k, 4), kind === 'woodspear' ? flat(0x5a4a3a) : steel);
    head.position.y = (2.2 + (kind === 'yari' ? 0.27 : 0.23)) * k; g.add(head);
  } else if (kind === 'lance') {
    // kopia jeźdźca trzymana pionowo przy prawym boku (kość chest), z proporcem w barwie drużyny (siatka Banner)
    const side = new THREE.Group(); side.position.set(-0.42 * k, 0, 0.12 * k); g.add(side);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * k, 0.045 * k, 3.4 * k, 6), wood); pole.position.y = 0.6 * k; side.add(pole);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09 * k, 0.4 * k, 4), steel); tip.position.y = 2.5 * k; side.add(tip);
    const pen = new THREE.Mesh(new THREE.BoxGeometry(0.02 * k, 0.4 * k, 0.8 * k, 1, 2, 4), flat(0xff1a1a, 0.95));
    pen.position.set(0, 2.05 * k, -0.4 * k); pen.rotation.y = -Math.PI / 4; pen.name = 'Banner';
    const pp = pen.geometry.attributes.position as THREE.BufferAttribute;
    for (let q = 0; q < pp.count; q++) { const z = pp.getZ(q), t = (z / k + 0.4) / 0.8; pp.setY(q, pp.getY(q) * (0.35 + 0.65 * t)); pp.setX(q, pp.getX(q) + Math.sin(z * 8 / k) * 0.04 * k); }
    pen.geometry.computeVertexNormals(); side.add(pen);
  } else if (kind === 'bow') {
    // łuk: łuk torusa i cięciwa
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.68 * k, 0.05 * k, 6, 16, Math.PI * 0.9), wood);
    arc.rotation.z = Math.PI / 2 - Math.PI * 0.45; arc.position.x = -0.25 * k; g.add(arc);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.006 * k, 0.006 * k, 1.08 * k, 4), flat(0xeeeeee)); str.position.x = -0.25 * k + 0.55 * k * Math.cos(Math.PI * 0.45) * 0.0 + 0.02 * k; g.add(str);
  } else if (kind === 'scimitar' || kind === 'katana') {
    cyl(0.04, 0.32, flat(0x3a2418), 0.1);
    g.add(box(0.22 * k, 0.04 * k, 0.07 * k, gold, 0, 0.28 * k, 0));
    const n = kind === 'katana' ? 1.2 : 1.0;
    for (let i = 0; i < 6; i++) {
      // ostrze z odcinków lekko wygiętych (szabla mocniej)
      const seg = box(0.08 * k * (kind === 'scimitar' ? 1 + i * 0.12 : 0.85), (n / 6) * k, 0.02 * k, steel, (kind === 'scimitar' ? 0.012 * i * i : 0.004 * i * i) * k, (0.3 + (i + 0.5) * n / 6) * k, 0);
      seg.rotation.z = -(kind === 'scimitar' ? 0.06 : 0.025) * i; g.add(seg);
    }
  } else if (kind === 'banner') {
    // chorągiew na plecach (jak u husarza): drzewce za karkiem, płat w barwach drużyny (maska), złoty grot
    const back = new THREE.Group(); back.position.set(0, 0, -0.32 * k); g.add(back);
    // (0.51: większa chorągiew i wyżej: wcześniej 6 px w grze, chorąży mylił się z miecznikiem)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * k, 0.04 * k, 2.9 * k, 6), wood); pole.position.y = 1.0 * k; back.add(pole);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.02 * k, 1.0 * k, 1.15 * k, 1, 4, 6), flat(0xff1a1a, 0.95));
    cloth.position.set(-0.4 * k, 1.85 * k, -0.4 * k); cloth.rotation.y = -Math.PI / 4; cloth.name = 'Banner';
    const pos = cloth.geometry.attributes.position as THREE.BufferAttribute;
    for (let q = 0; q < pos.count; q++) { const z = pos.getZ(q); pos.setX(q, pos.getX(q) + Math.sin(z * 8 / k) * 0.05 * k); }
    cloth.geometry.computeVertexNormals(); back.add(cloth);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07 * k, 0.26 * k, 4), gold); tip.position.y = 2.55 * k; back.add(tip);
  } else if (kind === 'cross') {
    // pastorał kapłana: wysoka laska ze złotym krzyżem (z daleka odróżnia go od chłopa w bieli)
    // wysoki i gruby krzyż: widać go nad głową z każdej strony
    cyl(0.045, 2.7, wood, 0.65);
    g.add(box(0.13 * k, 0.7 * k, 0.13 * k, gold, 0, 2.45 * k, 0));
    g.add(box(0.5 * k, 0.13 * k, 0.13 * k, gold, 0, 2.55 * k, 0));
  } else if (kind === 'axe2') {
    // drugi topór berserkera (w lewej ręce)
    cyl(0.035, 0.9, wood, 0.3);
    const blade = box(0.36 * k, 0.3 * k, 0.04 * k, steel, 0.16 * k, 0.72 * k, 0); g.add(blade);
  } else if (kind === 'hammer') {
    cyl(0.04, 1.1, wood, 0.35);
    g.add(box(0.42 * k, 0.24 * k, 0.24 * k, flat(0x8a8e94, 0.35, 0.7), 0, 0.95 * k, 0));
    g.add(box(0.46 * k, 0.05 * k, 0.26 * k, gold, 0, 0.95 * k, 0));
  } else {
    cyl(0.04, 2.2, wood, 0.6);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 * k), gold); orb.position.y = 1.78 * k; g.add(orb);
  }
  return g;
}

/** Taran: rama na czterech kołach, daszek ze skór (barwa drużyny) i belka z żelazną głowicą. */
function makeRam(): Creature {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const wood = flat(0x7a5230), woodD = flat(0x4e3420), iron = flat(0x45464c, 0.45, 0.6);
  body.add(box(0.5, 0.06, 1.1, woodD, 0, 0.3, 0));
  for (const [x, z] of [[-0.22, -0.48], [0.22, -0.48], [-0.22, 0.48], [0.22, 0.48]]) body.add(box(0.06, 0.55, 0.06, wood, x, 0.57, z));
  body.add(box(0.5, 0.05, 1.12, woodD, 0, 0.85, 0));
  // dach dwuspadowy ze skór w barwie drużyny
  for (const sd of [-1, 1]) { const r = box(0.34, 0.03, 1.2, flat(0xff1a1a, 0.95), sd * 0.15, 0.98, 0, sd < 0 ? 'Roof1' : 'Roof2'); r.rotation.z = sd * 0.75; body.add(r); }
  // belka na łańcuchach: kołysze się przy uderzeniu
  const log = new THREE.Group(); log.position.set(0, 0.6, 0); body.add(log);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.25, 8), flat(0x6a4426)); beam.rotation.x = Math.PI / 2; log.add(beam);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 8), iron); tip.rotation.x = Math.PI / 2; tip.position.z = 0.68; log.add(tip);
  const legs: THREE.Object3D[] = [];
  for (const [x, z] of [[-0.3, -0.38], [0.3, -0.38], [-0.3, 0.38], [0.3, 0.38]]) {
    const p = new THREE.Group(); p.position.set(x, 0.17, z); body.add(p);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 10), woodD); w.rotation.z = Math.PI / 2; p.add(w);
    p.add(box(0.07, 0.3, 0.04, wood, 0, 0, 0));
    legs.push(p);
  }
  return { root, body, head: log, legs, arms: [], biped: false, teamNames: ['Roof1', 'Roof2'], wheels: true,
    act: a => { log.position.z = a === null ? 0 : (a < 0.5 ? -0.25 * (a / 0.5) : -0.25 + 0.45 * Math.min(1, (a - 0.5) / 0.2)); } };
}

/** Katapulta: rama na kołach, ramię miotające z łyżką i przeciwwaga; chorągiewka drużyny. */
function makeCatapult(): Creature {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const wood = flat(0x7a5230), woodD = flat(0x4e3420), rope = flat(0xcdb27a, 1);
  body.add(box(0.12, 0.08, 1.0, woodD, -0.25, 0.3, 0), box(0.12, 0.08, 1.0, woodD, 0.25, 0.3, 0));
  body.add(box(0.6, 0.08, 0.12, woodD, 0, 0.3, 0.4), box(0.6, 0.08, 0.12, woodD, 0, 0.3, -0.4));
  for (const x of [-0.25, 0.25]) { const a = box(0.08, 0.6, 0.08, wood, x, 0.58, -0.05); a.rotation.x = 0.25; body.add(a); }
  body.add(box(0.6, 0.07, 0.07, wood, 0, 0.84, -0.1));
  const arm = new THREE.Group(); arm.position.set(0, 0.84, -0.1); body.add(arm);
  const beam = box(0.08, 0.08, 1.1, wood, 0, 0, 0.25); arm.add(beam);
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), woodD); cup.rotation.x = Math.PI; cup.position.set(0, 0.05, 0.8); arm.add(cup);
  arm.add(box(0.2, 0.2, 0.2, flat(0x5a5650), 0, -0.1, -0.32));
  arm.add(box(0.03, 0.03, 0.4, rope, 0, 0.02, 0.5));
  body.add(box(0.025, 0.45, 0.025, flat(0x4a3420), 0.3, 0.6, 0.42), box(0.02, 0.12, 0.2, flat(0xff1a1a, 0.95), 0.3, 0.76, 0.52, 'Pennant'));
  const legs: THREE.Object3D[] = [];
  for (const [x, z] of [[-0.34, -0.38], [0.34, -0.38], [-0.34, 0.38], [0.34, 0.38]]) {
    const p = new THREE.Group(); p.position.set(x, 0.17, z); body.add(p);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 10), woodD); w.rotation.z = Math.PI / 2; p.add(w);
    p.add(box(0.07, 0.3, 0.04, wood, 0, 0, 0));
    legs.push(p);
  }
  arm.rotation.x = 0.45;
  return { root, body, head: arm, legs, arms: [], biped: false, teamNames: ['Pennant'], wheels: true,
    act: a => { arm.rotation.x = a === null ? 0.45 : a < 0.35 ? 0.45 + 0.3 * (a / 0.35) : 0.75 - 2.1 * Math.min(1, (a - 0.35) / 0.25); } };
}

/**
 * Trebusz (0.63): machina z przeciwwagą, większa od katapulty. Płozy z kołami, dwie ramy w kształcie litery A
 * z osią na szczycie, długie ramię (długi koniec z procą do tyłu, krótki ze skrzynią przeciwwagi do przodu),
 * koryto pod ramą, w którym leży proca z kamieniem, i chorągiewka drużyny. Model patrzy w +Z (kierunek strzału).
 * Klatki akcji: naciąg, ramię w połowie obrotu (proca wlecze się za końcem), ramię za pionem z procą przerzuconą
 * przed ramę (kamień już wyrzucony). Przeciwwaga zawsze wisi pionowo.
 */
function makeTrebuchet(): Creature {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const wood = flat(0x7a5230), woodD = flat(0x4e3420), iron = flat(0x45464c, 0.45, 0.6), rope = flat(0xcdb27a, 1), stoneM = flat(0x8a857c);
  // płozy i poprzeczki
  for (const x of [-0.3, 0.3]) body.add(box(0.12, 0.1, 1.5, woodD, x, 0.3, 0));
  for (const z of [-0.65, 0, 0.65]) body.add(box(0.72, 0.08, 0.1, woodD, 0, 0.3, z));
  // dwie ramy A: stopy na płozach (z = ±0.42), szczyt w osi (y = 1.35); zastrzał w połowie wysokości
  const AY = 1.35, FY = 0.35, FZ = 0.42, tilt = Math.atan2(FZ, AY - FY), len = Math.hypot(FZ, AY - FY) + 0.06;
  for (const x of [-0.26, 0.26]) {
    for (const sd of [-1, 1]) {
      const b = box(0.08, len, 0.08, wood, x, (AY + FY) / 2, sd * FZ / 2); b.rotation.x = -sd * tilt; body.add(b);
    }
    const yb = 0.72, zb = FZ * (AY - yb) / (AY - FY) + 0.05;
    body.add(box(0.06, 0.06, 2 * zb, wood, x, yb, 0));
    // ukośne podpory od tyłu płozy do ramy (sztywność, czytelna sylwetka)
    const by0 = 0.35, bz0 = -0.72, by1 = 0.9, bz1 = -FZ * (AY - 0.9) / (AY - FY);
    const sp = box(0.06, Math.hypot(by1 - by0, bz1 - bz0), 0.06, woodD, x, (by0 + by1) / 2, (bz0 + bz1) / 2); sp.rotation.x = Math.atan2(bz1 - bz0, by1 - by0); body.add(sp);
  }
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.66, 8), iron); axle.rotation.z = Math.PI / 2; axle.position.set(0, AY, 0); body.add(axle);
  for (const x of [-0.33, 0.33]) body.add(box(0.03, 0.1, 0.1, iron, x, AY, 0));
  // koryto między płozami za osią: tu leży proca
  body.add(box(0.16, 0.05, 0.9, woodD, 0, 0.36, -0.8));
  for (const x of [-0.09, 0.09]) body.add(box(0.02, 0.06, 0.9, woodD, x, 0.39, -0.8));
  // ramię: oś obrotu na osi, długi koniec do tyłu (z = −1.35), krótki do przodu (z = +0.45)
  const arm = new THREE.Group(); arm.position.set(0, AY, 0); body.add(arm);
  arm.add(box(0.09, 0.09, 1.8, wood, 0, 0, -0.45));
  for (const z of [-1.0, -0.4, 0.3]) arm.add(box(0.1, 0.1, 0.04, iron, 0, 0, z));
  // przeciwwaga: skrzynia z kamieniami na zawiasie krótkiego końca, wisi pionowo
  const cw = new THREE.Group(); cw.position.set(0, 0, 0.45); arm.add(cw);
  cw.add(box(0.04, 0.12, 0.04, iron, -0.13, -0.05, 0), box(0.04, 0.12, 0.04, iron, 0.13, -0.05, 0), box(0.3, 0.03, 0.03, iron, 0, -0.01, 0));
  cw.add(box(0.36, 0.3, 0.3, flat(0x6b6258), 0, -0.26, 0));
  cw.add(box(0.4, 0.04, 0.04, iron, 0, -0.17, 0.14), box(0.4, 0.04, 0.04, iron, 0, -0.17, -0.14));
  cw.add(box(0.4, 0.04, 0.32, iron, 0, -0.38, 0));
  for (const [x, z] of [[-0.09, -0.06], [0.08, 0.05], [0.0, -0.02]]) cw.add(blob(0.12, 0.09, 0.12, stoneM, x, -0.1, z, 1));
  // proca: dwie liny i sakwa z kamieniem na długim końcu; liny biegną wzdłuż −z w układzie procy
  const sling = new THREE.Group(); sling.position.set(0, 0, -1.35); arm.add(sling);
  for (const x of [-0.035, 0.035]) { const r = box(0.018, 0.018, 0.55, rope, x, 0, -0.275); sling.add(r); }
  const pouch = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), flat(0x6a4a2a, 1)); pouch.scale.y = 0.6; pouch.position.set(0, -0.01, -0.56); sling.add(pouch);
  const shot = blob(0.1, 0.09, 0.1, stoneM, 0, 0.03, -0.56, 1); sling.add(shot);
  // chorągiewka drużyny na przednim rogu
  body.add(box(0.025, 0.55, 0.025, flat(0x4a3420), 0.34, 0.6, 0.72), box(0.02, 0.14, 0.24, flat(0xff1a1a, 0.95), 0.34, 0.8, 0.82, 'Pennant'));
  // koła z piastami (kręcą się w marszu)
  const legs: THREE.Object3D[] = [];
  for (const [x, z] of [[-0.4, -0.55], [0.4, -0.55], [-0.4, 0.55], [0.4, 0.55]]) {
    const p = new THREE.Group(); p.position.set(x, 0.2, z); body.add(p);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 12), woodD); w.rotation.z = Math.PI / 2; p.add(w);
    p.add(box(0.08, 0.34, 0.05, wood, 0, 0, 0), box(0.08, 0.05, 0.34, wood, 0, 0, 0));
    legs.push(p);
  }
  // kąty (obrót wokół x): ujemny = długi koniec nisko z tyłu (naciąg), dodatni = w górze. Proca: kąt w świecie
  // (ramię + proca) π = liny leżą poziomo w korycie ku przodowi; 2,65 = przerzucona nad przód ramy.
  const pose = (a: number | null) => {
    const r = a === null || a < 0.2 ? -0.75 : a < 0.5 ? 0.6 : 1.75;
    arm.rotation.x = r; cw.rotation.x = -r;
    const world = a === null ? Math.PI - 0.02 : a < 0.2 ? Math.PI - 0.3 : a < 0.5 ? -0.85 : 2.65;
    sling.rotation.x = world - r;
    shot.visible = a === null || a < 0.5;
  };
  pose(null);
  return { root, body, head: arm, legs, arms: [], biped: false, teamNames: ['Pennant'], wheels: true, act: pose };
}

/** Czworonóg zwrócony w stronę +Z: tułów, głowa na przodzie i cztery nogi z osiami w biodrach. */
function quadruped(o: { len: number; w: number; h: number; y: number; leg: number; legW: number; coat: number; dark: number; head: [number, number, number]; neck?: number }): Creature {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const coat = flat(o.coat), dark = flat(o.dark);
  body.add(box(o.w, o.h, o.len, coat, 0, o.y, 0));
  const head = new THREE.Group(); head.position.set(0, o.y + o.h * 0.25 + (o.neck ?? 0), o.len / 2 + o.head[2] * 0.35); body.add(head);
  head.add(box(o.head[0], o.head[1], o.head[2], coat, 0, 0, o.head[2] * 0.3));
  const legs: THREE.Object3D[] = [];
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const pv = new THREE.Group(); pv.position.set(x * (o.w / 2 - o.legW / 2), o.y - o.h / 2 + 0.02, z * (o.len / 2 - o.legW));
    pv.add(box(o.legW, o.leg, o.legW, coat, 0, -o.leg / 2, 0));
    pv.add(box(o.legW * 1.05, 0.04, o.legW * 1.1, dark, 0, -o.leg + 0.02, 0));
    body.add(pv); legs.push(pv);
  }
  return { root, body, head, legs, arms: [], biped: false, teamNames: [] };
}

/** Zaokrąglona bryła (kula przeskalowana do wymiarów) w miejscu (x, y, z). */
function blob(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0, detail = 2): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, detail), mat);
  m.scale.set(w, h, d); m.position.set(x, y, z);
  return m;
}

/**
 * Zwierzę hodowlane w łagodniejszym stylu: obły tułów, zwężające się nogi z kopytami, okrągły łeb z oczami.
 * Zwraca te same części co quadruped (nogi do animacji marszu, łeb do pasienia się).
 */
function softQuadruped(o: { len: number; w: number; h: number; y: number; leg: number; legW: number; coat: number; hoof: number; head: [number, number, number]; neck?: number; headDrop?: number }): Creature {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const coat = flat(o.coat, 0.9), hoof = flat(o.hoof, 0.7);
  body.add(blob(o.w, o.h, o.len, coat, 0, o.y, 0, 2));
  // kark: łagodne przejście tułowia w łeb
  body.add(blob(o.w * 0.7, o.h * 0.75, o.len * 0.35, coat, 0, o.y + o.h * 0.12 + (o.neck ?? 0) * 0.5, o.len * 0.38, 1));
  const head = new THREE.Group(); head.position.set(0, o.y + o.h * 0.2 + (o.neck ?? 0) - (o.headDrop ?? 0), o.len / 2 + o.head[2] * 0.3); body.add(head);
  head.add(blob(o.head[0], o.head[1], o.head[2], coat, 0, 0, o.head[2] * 0.25, 2));
  const eye = flat(0x141010, 0.3), shine = flat(0xffffff, 0.2);
  for (const sd of [-1, 1]) {
    head.add(blob(0.028, 0.03, 0.02, eye, sd * o.head[0] * 0.42, o.head[1] * 0.15, o.head[2] * 0.45, 1));
    head.add(blob(0.009, 0.009, 0.006, shine, sd * o.head[0] * 0.44, o.head[1] * 0.2, o.head[2] * 0.5, 0));
  }
  const legs: THREE.Object3D[] = [];
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const pv = new THREE.Group(); pv.position.set(x * (o.w / 2 - o.legW * 0.7), o.y - o.h * 0.3, z * (o.len / 2 - o.legW * 1.6)); 
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(o.legW * 0.55, o.legW * 0.4, o.leg, 8), coat);
    leg.position.y = -o.leg / 2; pv.add(leg);
    const h = new THREE.Mesh(new THREE.CylinderGeometry(o.legW * 0.42, o.legW * 0.5, 0.04, 8), hoof);
    h.position.y = -o.leg - 0.005; pv.add(h);
    body.add(pv); legs.push(pv);
  }
  return { root, body, head, legs, arms: [], biped: false, teamNames: [] };
}

/** Wóz kupiecki: koń w dyszlu, skrzynia na kołach i plandeka (w barwach ludu). */
function makeWagon(): Creature {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const h = makeHorse(false);
  h.root.position.z = 0.55; body.add(h.root);
  const wood = flat(0x7a5230), woodD = flat(0x4e3420), iron = flat(0x3a3a3e, 0.5, 0.5);
  body.add(box(0.56, 0.08, 0.95, woodD, 0, 0.36, -0.42));
  body.add(box(0.56, 0.22, 0.06, wood, 0, 0.5, 0.03), box(0.56, 0.22, 0.06, wood, 0, 0.5, -0.87));
  body.add(box(0.06, 0.22, 0.95, wood, -0.27, 0.5, -0.42), box(0.06, 0.22, 0.95, wood, 0.27, 0.5, -0.42));
  // plandeka: półwalec z płótna (czerwień zamieni się na barwę ludu)
  const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.86, 12, 1, true, -Math.PI / 2, Math.PI), flat(0xff1a1a, 0.95));
  (cloth.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  cloth.rotation.x = Math.PI / 2; cloth.rotation.z = Math.PI / 2; cloth.position.set(0, 0.6, -0.42); cloth.name = 'Canopy'; body.add(cloth);
  // towary: worki i beczka z tyłu
  body.add(box(0.16, 0.14, 0.16, flat(0xcdb27a, 1), -0.12, 0.48, -0.95), box(0.16, 0.14, 0.16, flat(0xb89a62, 1), 0.12, 0.48, -0.95));
  for (const [x, z] of [[-0.31, -0.12], [0.31, -0.12], [-0.31, -0.75], [0.31, -0.75]]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 12), woodD);
    wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.17, z); body.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.07, 8), iron);
    hub.rotation.z = Math.PI / 2; hub.position.set(x, 0.17, z); body.add(hub);
  }
  body.add(box(0.04, 0.04, 0.6, woodD, -0.14, 0.42, 0.3), box(0.04, 0.04, 0.6, woodD, 0.14, 0.42, 0.3));
  return { root, body, head: new THREE.Group(), legs: h.legs, arms: [], biped: false, teamNames: [...h.teamNames, 'Canopy'] };
}

/**
 * Statki: kadłub z klepek zwężony na dziobie i rufie, maszt z żaglem w barwach drużyny (czerwień = maska),
 * łódź rybacka z rybakiem i siecią, koga z kasztelami, galera z wiosłami i tarczami, okręt z katapultą.
 * Kołysanie na fali w marszu; wiosła galery wiosłują.
 */
function makeShip(kind: 'boat' | 'cog' | 'galley' | 'warship' | 'longship'): Creature {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const wood = flat(0x8a5c34), woodD = flat(0x5a3a20), woodL = flat(0xa8784a), rope = flat(0xcdb27a, 1), team = flat(0xff1a1a, 0.95);
  const cloth = (m: THREE.Mesh) => { (m.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; return m; };
  const L = kind === 'boat' ? 0.9 : kind === 'galley' ? 1.9 : kind === 'cog' ? 1.6 : kind === 'longship' ? 1.9 : 2.0;
  const W = kind === 'boat' ? 0.34 : kind === 'galley' ? 0.46 : kind === 'cog' ? 0.62 : kind === 'longship' ? 0.44 : 0.66;
  const H = kind === 'boat' ? 0.16 : kind === 'galley' || kind === 'longship' ? 0.2 : 0.3;
  // kadłub: deski warstwami, każda węższa ku dołowi; dziób i rufa ze zwężających się klinów
  for (let i = 0; i < 3; i++) {
    const k = 1 - i * 0.18;
    body.add(box(W * k, H / 3, L * (0.78 - i * 0.06), i % 2 ? woodD : wood, 0, H - (i + 0.5) * (H / 3), 0));
  }
  for (const sd of [1, -1]) {
    const bow = new THREE.Mesh(new THREE.ConeGeometry(W * 0.5, L * 0.24, 4, 1), sd > 0 ? wood : woodD);
    bow.rotation.x = sd * Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.scale.set(1, 1, H / W * 1.6);
    bow.position.set(0, H * 0.62, sd * L * 0.47); body.add(bow);
  }
  body.add(box(W * 1.04, 0.03, L * 0.8, woodL, 0, H + 0.01, 0)); // pokład
  for (const sd of [-1, 1]) body.add(box(0.03, 0.05, L * 0.8, woodD, sd * W * 0.52, H + 0.03, 0)); // burty
  const mast = (z: number, h: number, sw: number, sh: number, square: boolean) => {
    body.add(box(0.04, h, 0.04, woodD, 0, H + h / 2, z));
    body.add(box(sw * 1.05, 0.025, 0.025, woodD, 0, H + h - 0.04, z));
    const sail = cloth(box(sw, sh, 0.02, team, 0, H + h - 0.06 - sh / 2, z + 0.03, 'Sail'));
    if (!square) { sail.scale.x = 0.8; sail.rotation.y = 0.25; }
    body.add(sail);
    body.add(box(0.01, h * 0.9, 0.01, rope, 0, H + h * 0.45, z - 0.25));
  };
  let oars: THREE.Object3D[] = [], arm: THREE.Object3D | null = null;
  if (kind === 'boat') {
    mast(0.1, 0.55, 0.3, 0.32, false);
    // rybak i sieć
    body.add(box(0.1, 0.16, 0.09, flat(0x8c6a43), 0, H + 0.08, -0.22), box(0.08, 0.08, 0.08, flat(0xe0b890), 0, H + 0.2, -0.22));
    body.add(box(0.11, 0.03, 0.11, flat(0xb89a5a, 1), 0, H + 0.25, -0.22));
    const net = new THREE.Group(); net.position.set(0.16, H + 0.08, -0.25); body.add(net);
    net.add(box(0.2, 0.01, 0.16, flat(0x6a6a52, 1), 0.08, 0, 0));
    arm = net;
  } else if (kind === 'cog') {
    mast(0, 1.0, 0.62, 0.55, true);
    // kasztele na dziobie i rufie
    body.add(box(W * 0.95, 0.18, 0.36, woodL, 0, H + 0.09, -L * 0.3), box(W * 0.9, 0.14, 0.26, woodL, 0, H + 0.07, L * 0.32));
    for (const z of [-L * 0.3, L * 0.32]) for (const sd of [-1, 1]) body.add(box(0.03, 0.06, 0.3, woodD, sd * W * 0.48, H + 0.2, z));
    body.add(box(0.12, 0.1, 0.12, flat(0x8a6a40), 0.1, H + 0.05, 0.05), box(0.1, 0.12, 0.1, flat(0x7a5530), -0.1, H + 0.06, -0.08)); // ładunek
  } else if (kind === 'longship') {
    // drakkar: pasiasty żagiel, smocza głowa na dziobie, zwinięty ogon na rufie, tarcze i wiosła wzdłuż burt
    body.add(box(0.04, 0.8, 0.04, woodD, 0, H + 0.4, 0.02));
    body.add(box(0.6, 0.025, 0.025, woodD, 0, H + 0.76, 0.02));
    for (let i = 0; i < 5; i++) body.add(cloth(box(0.56, 0.1, 0.02, i % 2 ? team : flat(0xeee4c8, 0.95), 0, H + 0.7 - i * 0.1, 0.05, i % 2 ? 'Sail' : undefined)));
    const neck = new THREE.Group(); neck.position.set(0, H + 0.05, L * 0.5); body.add(neck);
    for (let i = 0; i < 5; i++) { const seg = box(0.06 - i * 0.004, 0.07, 0.08, woodD, 0, i * 0.07, i * 0.02 - i * i * 0.006); neck.add(seg); }
    neck.add(box(0.08, 0.07, 0.14, woodD, 0, 0.36, 0.0), box(0.03, 0.05, 0.03, flat(0xd8a838, 0.4, 0.6), 0, 0.38, 0.07));
    const tail = new THREE.Group(); tail.position.set(0, H + 0.05, -L * 0.5); body.add(tail);
    for (let i = 0; i < 4; i++) tail.add(box(0.05, 0.07, 0.07, woodD, 0, i * 0.07, -i * 0.02 + i * i * 0.008));
    for (let i = 0; i < 7; i++) for (const sd of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 10), i % 2 ? team : flat(0xd8b860));
      sh.rotation.z = Math.PI / 2; sh.position.set(sd * W * 0.55, H + 0.05, -0.6 + i * 0.2); if (i % 2) sh.name = 'Sail';
      body.add(sh);
    }
    for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) {
      const o = new THREE.Group(); o.position.set(sd * W * 0.5, H * 0.7, -0.45 + i * 0.22);
      const blade = box(0.4, 0.02, 0.035, woodL, sd * 0.2, -0.05, 0); blade.rotation.z = sd * 0.35; o.add(blade);
      body.add(o); oars.push(o);
    }
  } else if (kind === 'galley') {
    mast(0.05, 0.75, 0.44, 0.36, true);
    body.add(box(W * 0.9, 0.12, 0.3, woodL, 0, H + 0.06, -L * 0.34));
    // taran na dziobie i tarcze na burtach
    const ram = box(0.06, 0.06, 0.22, flat(0x6a6a70, 0.4, 0.6), 0, H * 0.3, L * 0.56); body.add(ram);
    for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 10), i % 2 ? team : flat(0xd8c8a0));
      sh.rotation.z = Math.PI / 2; sh.position.set(sd * W * 0.55, H + 0.05, -0.5 + i * 0.2); if (i % 2) sh.name = 'Sail';
      body.add(sh);
    }
    for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) {
      const o = new THREE.Group(); o.position.set(sd * W * 0.5, H * 0.7, -0.45 + i * 0.22);
      const blade = box(0.42, 0.02, 0.04, woodL, sd * 0.21, -0.05, 0); blade.rotation.z = sd * 0.35; o.add(blade);
      body.add(o); oars.push(o);
    }
  } else {
    mast(-0.35, 1.0, 0.6, 0.5, true); mast(0.45, 0.75, 0.42, 0.36, true);
    body.add(box(W * 0.95, 0.2, 0.38, woodL, 0, H + 0.1, -L * 0.36));
    // katapulta na śródokręciu
    const cat = new THREE.Group(); cat.position.set(0, H + 0.02, 0.05); body.add(cat);
    cat.add(box(0.32, 0.05, 0.36, woodD, 0, 0.03, 0), box(0.04, 0.2, 0.04, woodD, -0.12, 0.14, 0), box(0.04, 0.2, 0.04, woodD, 0.12, 0.14, 0));
    const a = new THREE.Group(); a.position.set(0, 0.2, 0); cat.add(a);
    a.add(box(0.04, 0.04, 0.42, wood, 0, 0, -0.14), box(0.1, 0.05, 0.1, rope, 0, 0.03, -0.34));
    arm = a;
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) body.add(box(0.03, 0.06, 0.08, flat(0x2a2a2e, 0.5, 0.4), sd * W * 0.53, H - 0.02, -0.4 + i * 0.4)); // otwory działowe
  }
  const pose = (t: number | null, a: number | null) => {
    const ph = t === null ? 0 : t * Math.PI * 2;
    body.rotation.z = Math.sin(ph) * 0.05; body.rotation.x = Math.cos(ph) * 0.025;
    body.position.y = t === null ? 0 : Math.abs(Math.sin(ph)) * 0.01;
    oars.forEach((o, i) => { o.rotation.y = (t === null ? 0 : Math.sin(ph + (i % 2) * 0.1) * 0.45) * (o.position.x > 0 ? 1 : -1); o.rotation.z = (t === null ? 0 : Math.cos(ph)) * 0.2 * (o.position.x > 0 ? 1 : -1); });
    if (arm) {
      if (kind === 'warship') arm.rotation.x = a === null ? 0.5 : a < 0.3 ? 0.5 + a * 2 : 1.1 - Math.min(1, (a - 0.3) / 0.2) * 2.2;
      else arm.rotation.z = a === null ? 0 : -Math.sin(a * Math.PI) * 0.9;
    }
  };
  return { root, body, head: new THREE.Group(), legs: [], arms: [], biped: false, teamNames: ['Sail'], slither: pose };
}

/** Wąż błotny z Nawii: grube, oślizgłe cielsko w pręgi, uniesiony łeb, żółte ślepia, kapiące błoto. */
function makeMudSnake(): Creature {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const skin = flat(0x4e5a34, 0.45, 0.05), skinD = flat(0x2e3620, 0.5), belly = flat(0x8a8a5a, 0.6), mud = flat(0x4a3a28, 1);
  const N = 15, segs: THREE.Mesh[] = [];
  const stripe = flat(0xa8a84a, 0.5);
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1), r = 0.045 + Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.05 + k * 0.015;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), i % 4 === 2 ? stripe : i % 2 ? skinD : skin);
    m.scale.set(1, 0.7, 1.35);
    // ciało wije się w literę S i zwija ogonem, więc z każdej strony widać węża, a nie słupek
    m.position.set(Math.sin(k * Math.PI * 2.4) * 0.2 * (1 - k * 0.4), r * 0.7, -0.62 + k * 0.74);
    body.add(m); segs.push(m);
  }
  // szyja i łeb uniesione nad ziemię
  const neck = new THREE.Group(); neck.position.set(0, 0.12, 0.18); body.add(neck);
  const n1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), skin); n1.scale.set(1, 1.2, 1); n1.position.set(0, 0.1, 0.03); neck.add(n1);
  const head = new THREE.Group(); head.position.set(0, 0.24, 0.1); neck.add(head);
  const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), skin); skull.scale.set(1.05, 0.7, 1.35); head.add(skull);
  head.add(box(0.15, 0.04, 0.12, belly, 0, -0.06, 0.08));
  const eye = flat(0xffe04a, 0.3); (eye as THREE.MeshStandardMaterial).emissive = new THREE.Color(0x7a6000);
  for (const x of [-0.075, 0.075]) head.add(box(0.035, 0.03, 0.03, eye, x, 0.04, 0.1));
  const tongue = box(0.015, 0.01, 0.12, flat(0xb02020), 0, -0.03, 0.22); head.add(tongue);
  // grzebień z kolców i grudy błota na grzbiecie
  for (let i = 2; i < N - 1; i += 2) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.08, 5), skinD); sp.position.set(0, segs[i].position.y * 2 + 0.02, segs[i].position.z); body.add(sp); }
  for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), mud); b.position.set((i % 2 ? 1 : -1) * 0.09, 0.03, -0.5 + i * 0.16); body.add(b); }
  const base = segs.map(m => m.position.x);
  const slither = (t: number | null, a: number | null) => {
    const ph = t === null ? 0.15 : t * Math.PI * 2;
    segs.forEach((m, i) => { m.position.x = base[i] + Math.sin(ph + i * 0.9) * 0.05 * (1 - i / N * 0.6) * (t === null ? 0.5 : 1); });
    neck.position.x = Math.sin(ph + N * 0.9) * 0.03;
    // ukąszenie: łeb cofa się, potem wypad do przodu i w dół
    if (a === null) { neck.rotation.x = 0; head.position.z = 0.1; tongue.visible = t !== null && Math.sin(ph * 2) > 0; }
    else {
      const k = a < 0.4 ? -a / 0.4 : (a - 0.4) / 0.6;
      neck.rotation.x = a < 0.4 ? -0.35 * (a / 0.4) : 0.55 * Math.sin(Math.min(1, k) * Math.PI);
      head.position.z = 0.1 + (a < 0.4 ? -0.05 : 0.14 * Math.sin(Math.min(1, k) * Math.PI));
      tongue.visible = a > 0.5;
    }
  };
  return { root, body, head, legs: [], arms: [], biped: false, teamNames: [], slither };
}

/** Ośnieżony świerk: piętra ciemnej zieleni z czapami śniegu. */
function makeSpruce(seed: number): THREE.Group {
  const g = new THREE.Group();
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const needles = flat(0x24452f, 1), needlesL = flat(0x2f5a3a, 1), snow = flat(0xf1f5fa, 0.85), bark = flat(0x4a3424);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.5, 6), bark); trunk.position.y = 0.25; g.add(trunk);
  const tiers = 5, h0 = 0.3, top = 1.9 + rnd() * 0.2;
  for (let i = 0; i < tiers; i++) {
    const k = i / (tiers - 1), r = 0.5 * (1 - k) + 0.12, y = h0 + k * (top - h0 - 0.35);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, 0.55, 8), i % 2 ? needlesL : needles);
    cone.position.y = y + 0.27; cone.rotation.y = rnd() * 3; g.add(cone);
    // czapa śniegu na górnej połowie piętra, lekko przesunięta jak nawiana wiatrem
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.78, 0.3, 8), snow);
    cap.position.set(-0.02, y + 0.42, 0.02); cap.rotation.y = rnd() * 3; g.add(cap);
  }
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 6), snow); tip.position.y = top + 0.05; g.add(tip);
  return g;
}

function makeCreature(kind: ProcKind): Creature {
  switch (kind) {
    case 'wagon': return makeWagon();
    case 'ram': return makeRam();
    case 'catapult': return makeCatapult();
    case 'trebuchet': return makeTrebuchet();
    case 'mudsnake': return makeMudSnake();
    case 'boat': case 'cog': case 'galley': case 'warship': case 'longship': return makeShip(kind);
    case 'snowwolf': {
      // wilk śnieżny: większy, biało-srebrny, z niebieskimi oczami
      const c = quadruped({ len: 0.56, w: 0.19, h: 0.21, y: 0.38, leg: 0.28, legW: 0.06, coat: 0xe9edf2, dark: 0x9aa6b4, head: [0.15, 0.15, 0.22], neck: 0.07 });
      c.head.add(box(0.09, 0.08, 0.13, flat(0xf6f8fb), 0, -0.03, 0.2));
      for (const x of [-0.045, 0.045]) c.head.add(box(0.04, 0.09, 0.03, flat(0xc8d2dc), x, 0.11, 0.02));
      const eye = flat(0x8fe3ff, 0.3); (eye as THREE.MeshStandardMaterial).emissive = new THREE.Color(0x1a6a9a);
      for (const x of [-0.045, 0.045]) c.head.add(box(0.03, 0.02, 0.01, eye, x, 0.03, 0.15));
      c.body.add(box(0.24, 0.12, 0.2, flat(0xf4f6f9), 0, 0.5, 0.18)); // grzywa
      const tail = box(0.07, 0.07, 0.26, flat(0xdfe5ec), 0, 0.42, -0.36); tail.rotation.x = 0.4; c.body.add(tail);
      return c;
    }
    case 'reindeer': {
      const c = quadruped({ len: 0.6, w: 0.22, h: 0.24, y: 0.5, leg: 0.4, legW: 0.06, coat: 0x8a6a4e, dark: 0x3a2a1e, head: [0.13, 0.14, 0.24], neck: 0.16 });
      c.body.add(box(0.24, 0.16, 0.18, flat(0xe6ddd0), 0, 0.6, 0.26)); // jasna grzywa na piersi
      c.head.add(box(0.08, 0.07, 0.08, flat(0x2a201a), 0, -0.04, 0.2));
      const horn = flat(0xd8c8a8);
      for (const sd of [-1, 1]) {
        const a = box(0.025, 0.3, 0.025, horn, sd * 0.06, 0.2, -0.02); a.rotation.z = -sd * 0.4; a.rotation.x = -0.3; c.head.add(a);
        const b1 = box(0.02, 0.14, 0.02, horn, sd * 0.13, 0.3, 0.06); b1.rotation.x = 0.6; c.head.add(b1);
        const b2 = box(0.02, 0.12, 0.02, horn, sd * 0.16, 0.36, -0.08); b2.rotation.z = -sd * 0.7; c.head.add(b2);
      }
      return c;
    }
    case 'mudgolem': {
      // golem błotny: obła bryła mokrej ziemi, trzciny, kapiące błoto
      const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
      const mud = flat(0x5a4632, 1), mudD = flat(0x3e3022, 1), wet = flat(0x6e5a40, 0.3), reed = flat(0x8a8a4a, 1);
      const torso = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), mud); torso.scale.set(1, 1.1, 0.85); torso.position.y = 0.92; body.add(torso);
      for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08 + (i % 3) * 0.03, 0), i % 2 ? wet : mudD); b.position.set(Math.cos(i * 1.7) * 0.27, 0.8 + (i % 3) * 0.15, Math.sin(i * 1.7) * 0.22); body.add(b); }
      for (let i = 0; i < 5; i++) { const r = box(0.02, 0.32, 0.02, reed, -0.12 + i * 0.06, 1.33, -0.08 + (i % 2) * 0.1); r.rotation.z = (i - 2) * 0.15; body.add(r); }
      const head = new THREE.Group(); head.position.set(0, 1.2, 0.1); body.add(head);
      head.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), mudD));
      const glow = flat(0xc8f06a, 0.3); (glow as THREE.MeshStandardMaterial).emissive = new THREE.Color(0x5a8a10);
      for (const x of [-0.06, 0.06]) head.add(box(0.045, 0.03, 0.02, glow, x, 0.02, 0.14));
      const arms: THREE.Object3D[] = [], legs: THREE.Object3D[] = [];
      for (const x of [-1, 1]) {
        const a = new THREE.Group(); a.position.set(x * 0.34, 1.08, 0);
        const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.5, 6), mud); fore.position.y = -0.24; a.add(fore);
        const fist = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), mudD); fist.position.y = -0.5; a.add(fist);
        body.add(a); arms.push(a);
        const l = new THREE.Group(); l.position.set(x * 0.15, 0.62, 0);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.55, 6), mudD); leg.position.y = -0.3; l.add(leg);
        body.add(l); legs.push(l);
      }
      return { root, body, head, legs, arms, biped: true, teamNames: [] };
    }
    case 'lisciec': {
      // Liściec: ogromny ent, kora porośnięta mchem, korona liści i gałęzie zamiast rąk
      const c = makeCreature('treant');
      c.root.traverse(o => { if (o.name === 'TeamBand') o.visible = false; });
      const moss = flat(0x4f7a2e, 1), leafA = flat(0x5d8f2f, 1), leafB = flat(0x86a83a, 1), shroom = flat(0xc8b48a);
      c.body.add(box(0.16, 0.18, 0.06, moss, 0.06, 0.9, 0.17), box(0.12, 0.1, 0.06, moss, -0.08, 0.7, 0.18));
      for (let i = 0; i < 8; i++) {
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13 + (i % 3) * 0.04, 0), i % 2 ? leafA : leafB);
        const a = (i / 8) * Math.PI * 2; b.position.set(Math.cos(a) * 0.3, 0.32 + (i % 2) * 0.12, Math.sin(a) * 0.3); c.head.add(b);
      }
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.02, 0.04, 8), shroom); cap.position.set(-0.17, 0.62, 0.12); c.body.add(cap);
      for (const a of c.arms) { const t = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), leafA); t.position.set(0, -0.5, 0.04); a.add(t); }
      c.head.scale.setScalar(1.15);
      return c;
    }
    case 'blackdragon': {
      // Eenhedver: czarny smok, czerwone ślepia i żarzące się łuski na grzbiecie
      const c = makeCreature('dragon');
      const black = 0x4a4556, belly = 0x7a6470, glowC = 0xff4a1a;
      c.root.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mat = (m.material as THREE.MeshStandardMaterial).clone();
        const hex = mat.color.getHex();
        if (hex === 0xc9b46a) mat.color.setHex(belly);
        else if (hex === 0xffc030) { mat.color.setHex(glowC); mat.emissive = new THREE.Color(0xcc1a00); }
        else if (hex === 0x6a2a2a) mat.color.setHex(0x5a2230);
        else if (hex === 0xe8dcc0) mat.color.setHex(0xc8c4cc);
        else if (hex === 0x2f5f2c) { mat.color.setHex(0x7a1a10); mat.emissive = new THREE.Color(0x4a0a00); }
        else mat.color.setHex(black);
        m.material = mat;
      });
      return c;
    }
    case 'cow': {
      // krowa łaciata: obły tułów, czarne łaty, różowy pysk z nozdrzami, zakręcone rogi, uszy, wymię i ogon z kitą
      const c = softQuadruped({ len: 0.62, w: 0.3, h: 0.3, y: 0.44, leg: 0.3, legW: 0.075, coat: 0xf6f2ea, hoof: 0x3a302a, head: [0.17, 0.17, 0.22], neck: 0.06 });
      const black = flat(0x2a2522, 0.9), pink = flat(0xeaa6a0, 0.8), horn = flat(0xe8dcc2, 0.6), dark = flat(0x7a4a40, 0.8);
      for (const [w, h, d, x, y, z] of [[0.2, 0.17, 0.22, 0.07, 0.5, -0.1], [0.16, 0.13, 0.15, -0.09, 0.47, 0.13], [0.12, 0.1, 0.12, 0.1, 0.4, 0.2], [0.14, 0.12, 0.12, -0.11, 0.42, -0.22]] as number[][])
        c.body.add(blob(w, h, d, black, x, y, z, 1));
      c.head.add(blob(0.07, 0.07, 0.07, black, 0.05, 0.05, 0.08, 1));
      c.head.add(blob(0.15, 0.1, 0.1, pink, 0, -0.045, 0.16, 2));
      for (const sd of [-1, 1]) {
        c.head.add(blob(0.022, 0.018, 0.01, dark, sd * 0.03, -0.04, 0.21, 0));
        const ear = blob(0.09, 0.035, 0.05, flat(0xf0e6da), sd * 0.12, 0.04, 0.02, 1); ear.rotation.z = sd * -0.3; c.head.add(ear);
        const h1 = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.1, 6), horn);
        h1.position.set(sd * 0.075, 0.1, 0.01); h1.rotation.z = sd * -0.9; h1.rotation.x = -0.3; c.head.add(h1);
      }
      c.body.add(blob(0.12, 0.08, 0.13, pink, 0, 0.29, -0.12, 1));
      for (const [x, z] of [[-0.03, -0.09], [0.03, -0.09], [-0.03, -0.15], [0.03, -0.15]]) c.body.add(blob(0.02, 0.05, 0.02, pink, x, 0.25, z, 0));
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 5), flat(0xf0eadf)); tail.position.set(0, 0.42, -0.33); tail.rotation.x = 0.15; c.body.add(tail);
      c.body.add(blob(0.04, 0.07, 0.04, black, 0, 0.29, -0.35, 1));
      return c;
    }
    case 'pig': {
      // świnia: pulchna, różowa, z ryjkiem i nozdrzami, oklapniętymi uszami i zakręconym ogonkiem
      const c = softQuadruped({ len: 0.5, w: 0.3, h: 0.27, y: 0.29, leg: 0.15, legW: 0.07, coat: 0xf2b0aa, hoof: 0x8a5a55, head: [0.2, 0.19, 0.18], neck: 0.01, headDrop: 0.03 });
      const snoutM = flat(0xe08e88, 0.7), dark = flat(0x7a3a36, 0.8);
      const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.06, 12), snoutM);
      snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.025, 0.15); c.head.add(snout);
      for (const sd of [-1, 1]) {
        c.head.add(blob(0.018, 0.026, 0.01, dark, sd * 0.02, -0.025, 0.182, 0));
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.09, 4), flat(0xe89a94));
        ear.position.set(sd * 0.07, 0.1, 0.04); ear.rotation.set(0.9, 0, sd * -0.5); c.head.add(ear);
      }
      // ogonek-sprężynka
      const tail = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 5, 10, Math.PI * 1.6), snoutM);
      tail.position.set(0, 0.34, -0.26); tail.rotation.y = Math.PI / 2; c.body.add(tail);
      c.body.add(blob(0.2, 0.08, 0.3, flat(0xf7c4be, 0.9), 0, 0.39, 0, 1)); // jaśniejszy grzbiet
      return c;
    }
    case 'sheep': {
      // owca: gęste, kłębiaste runo z wielu kul różnej wielkości, ciemny pyszczek z odstającymi uszami i czapeczką wełny
      const c = softQuadruped({ len: 0.42, w: 0.24, h: 0.22, y: 0.34, leg: 0.2, legW: 0.05, coat: 0x2e2b2a, hoof: 0x141210, head: [0.12, 0.14, 0.15], neck: 0.04 });
      const wool = flat(0xf5f1e6, 1), woolS = flat(0xe6dfcf, 1);
      c.body.children[0].visible = false; c.body.children[1].visible = false;
      let s = 7;
      const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
      for (let i = 0; i < 30; i++) {
        const a = rnd() * Math.PI * 2, z = -0.2 + rnd() * 0.42, r = 0.07 + rnd() * 0.05;
        c.body.add(blob(r * 2, r * 1.8, r * 2, i % 4 ? wool : woolS, Math.cos(a) * 0.1, 0.36 + Math.sin(a) * 0.08 + 0.03, z, 1));
      }
      c.head.add(blob(0.13, 0.08, 0.1, wool, 0, 0.07, 0.0, 1));
      for (const sd of [-1, 1]) { const ear = blob(0.08, 0.03, 0.04, flat(0x3a3634), sd * 0.09, 0.03, 0.0, 1); ear.rotation.z = sd * 0.25; c.head.add(ear); }
      c.body.add(blob(0.07, 0.07, 0.07, wool, 0, 0.38, -0.25, 1));
      return c;
    }
    case 'wolf': {
      const c = quadruped({ len: 0.48, w: 0.16, h: 0.18, y: 0.34, leg: 0.26, legW: 0.05, coat: 0x7c7f86, dark: 0x34363a, head: [0.13, 0.13, 0.2], neck: 0.06 });
      c.head.add(box(0.08, 0.07, 0.12, flat(0x9a9da3), 0, -0.03, 0.18));
      for (const x of [-0.04, 0.04]) c.head.add(box(0.035, 0.08, 0.03, flat(0x5d6066), x, 0.1, 0.02));
      const eye = flat(0xffd24a, 0.4); (eye as THREE.MeshStandardMaterial).emissive = new THREE.Color(0x6a4a00);
      for (const x of [-0.04, 0.04]) c.head.add(box(0.025, 0.02, 0.01, eye, x, 0.03, 0.135));
      const tail = box(0.05, 0.05, 0.22, flat(0x6a6d73), 0, 0.38, -0.32); tail.rotation.x = 0.5; c.body.add(tail);
      return c;
    }
    case 'dragon': {
      // smok: łuskowate cielsko, długa szyja z rogatym łbem, ogon i błoniaste skrzydła
      const c = quadruped({ len: 0.9, w: 0.42, h: 0.36, y: 0.5, leg: 0.32, legW: 0.13, coat: 0x3e7a3a, dark: 0x1f3a1c, head: [0.2, 0.17, 0.3], neck: 0.32 });
      const scale = flat(0x2f5f2c), belly = flat(0xc9b46a), horn = flat(0xe8dcc0), wing = flat(0x9a2f2a, 0.9);
      c.body.add(box(0.3, 0.12, 0.7, belly, 0, 0.34, 0.02));
      for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.17, 4), scale); sp.position.set(0, 0.79, 0.38 - i * 0.15); c.body.add(sp); }
      const neck = box(0.16, 0.16, 0.36, flat(0x3e7a3a), 0, 0.72, 0.5); neck.rotation.x = -0.7; c.body.add(neck);
      for (const x of [-0.06, 0.06]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.14, 5), horn); h.position.set(x, 0.12, -0.04); h.rotation.x = -0.6; c.head.add(h); }
      const eye = flat(0xffc030, 0.3); (eye as THREE.MeshStandardMaterial).emissive = new THREE.Color(0xff8a00);
      for (const x of [-0.07, 0.07]) c.head.add(box(0.03, 0.025, 0.02, eye, x, 0.04, 0.2));
      // zaokrąglone cielsko (z tyłu i z boku nie wygląda już jak skrzynia) i dłuższy ogon
      c.body.add(blob(0.5, 0.4, 1.0, flat(0x3e7a3a), 0, 0.52, -0.02, 1));
      c.body.add(blob(0.36, 0.3, 0.42, flat(0x3e7a3a), 0, 0.6, 0.34, 1));
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.95, 7), flat(0x3e7a3a)); tail.rotation.x = -Math.PI / 2 - 0.22; tail.position.set(0, 0.42, -0.9); c.body.add(tail);
      for (const sd of [-1, 1]) {
        const shape = new THREE.Shape(); shape.moveTo(0, 0.05); shape.lineTo(0.75, 0.3); shape.lineTo(0.68, -0.12); shape.lineTo(0.5, -0.16); shape.lineTo(0.36, -0.34); shape.lineTo(0.18, -0.3); shape.lineTo(0, -0.22); shape.lineTo(0, 0.05);  // szeroka błona (z tyłu nie znika w kreskę)
        // skrzydło jako całość (błona i kość wzdłuż przedniej krawędzi), rozpostarte poziomo i lekko uniesione
        // (wcześniej w płaszczyźnie pionowej: z boku go nie było widać)
        const wg = new THREE.Group();
        const wm = new THREE.Mesh(new THREE.ShapeGeometry(shape), wing); wg.add(wm);
        // druga strona błony (lustro z odwróconym nawinięciem): od tyłu skrzydła też widać
        const wb = new THREE.Mesh(wm.geometry, wing); wb.scale.z = -1; wb.rotation.y = Math.PI; wb.scale.x = -1; wg.add(wb);
        const bone = box(0.8, 0.035, 0.035, flat(0x3a1414), 0.38, 0.125, 0.01); bone.rotation.z = Math.atan2(0.25, 0.75); wg.add(bone);
        wg.scale.set(sd * 1.25, 1.25, 1); wg.position.set(sd * 0.16, 0.8, 0.12); wg.rotation.set(-Math.PI / 2 + 0.35, sd * 0.1, sd * 0.32); c.body.add(wg);
      }
      c.head.scale.setScalar(1.2);
      // łeb na końcu szyi (wcześniej wisiał oderwany przed nią)
      c.head.position.y += 0.02; c.head.position.z += 0.1;
      return c;
    }
    case 'bear': {
      const c = quadruped({ len: 0.64, w: 0.34, h: 0.34, y: 0.44, leg: 0.28, legW: 0.11, coat: 0x5c3d25, dark: 0x2a1a10, head: [0.22, 0.2, 0.22], neck: 0.04 });
      c.body.add(box(0.36, 0.14, 0.24, flat(0x543621), 0, 0.62, 0.12));
      c.head.add(box(0.11, 0.09, 0.1, flat(0x8a6a4a), 0, -0.04, 0.16));
      for (const x of [-0.08, 0.08]) c.head.add(box(0.05, 0.05, 0.03, flat(0x4a3020), x, 0.12, 0));
      return c;
    }
    case 'golem': {
      const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
      const stone = flat(0x8f8a82), dark = flat(0x6d6962), moss = flat(0x5b7a3a, 1);
      body.add(box(0.56, 0.5, 0.38, stone, 0, 0.95, 0));
      body.add(box(0.4, 0.2, 0.3, dark, 0, 0.66, 0));
      body.add(box(0.3, 0.06, 0.2, moss, 0.1, 1.21, 0.05));
      const head = new THREE.Group(); head.position.set(0, 1.28, 0.04); body.add(head);
      head.add(box(0.24, 0.2, 0.22, stone, 0, 0.04, 0));
      const glow = flat(0x6ff3ff, 0.3); (glow as THREE.MeshStandardMaterial).emissive = new THREE.Color(0x2ac0e0);
      for (const x of [-0.06, 0.06]) head.add(box(0.05, 0.03, 0.02, glow, x, 0.06, 0.115));
      const arms: THREE.Object3D[] = [], legs: THREE.Object3D[] = [];
      for (const x of [-1, 1]) {
        const a = new THREE.Group(); a.position.set(x * 0.36, 1.12, 0);
        a.add(box(0.2, 0.38, 0.2, stone, 0, -0.18, 0), box(0.24, 0.26, 0.24, dark, 0, -0.48, 0.02));
        body.add(a); arms.push(a);
        const l = new THREE.Group(); l.position.set(x * 0.15, 0.62, 0);
        l.add(box(0.2, 0.42, 0.22, dark, 0, -0.3, 0), box(0.24, 0.12, 0.28, stone, 0, -0.56, 0.03));
        body.add(l); legs.push(l);
      }
      return { root, body, head, legs, arms, biped: true, teamNames: [] };
    }
    case 'treant': {
      const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
      // jaśniejsza kora i jesienna, szeroka korona: w lesie drzewiec nie ginie wśród zwykłych drzew
      const bark = flat(0x9a7046), barkD = flat(0x6e4c2c), leaf = flat(0x8fb43a, 1), leaf2 = flat(0xc99a2e, 1);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.75, 7), bark); trunk.position.y = 0.9; body.add(trunk);
      // szarfa w barwach drużyny
      const sash = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 5, 10), flat(0xff1a1a, 0.9)); sash.name = 'TeamBand';
      sash.rotation.x = Math.PI / 2; sash.position.y = 0.78; body.add(sash);
      const head = new THREE.Group(); head.position.set(0, 1.28, 0); body.add(head);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15 + (i % 3) * 0.03, 0), i % 2 ? leaf : leaf2);
        b.position.set(Math.cos(a) * 0.28, 0.08 + (i % 3) * 0.07, Math.sin(a) * 0.28); head.add(b);
      }
      const top = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), leaf); top.position.y = 0.28; head.add(top);
      const glow = flat(0xffe36a, 0.3); (glow as THREE.MeshStandardMaterial).emissive = new THREE.Color(0x8a6a00);
      for (const x of [-0.06, 0.06]) { const e = box(0.04, 0.03, 0.02, glow, x, 1.08, 0.18); body.add(e); }
      const arms: THREE.Object3D[] = [], legs: THREE.Object3D[] = [];
      for (const x of [-1, 1]) {
        const a = new THREE.Group(); a.position.set(x * 0.2, 1.12, 0);
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.5, 5), barkD); br.position.set(x * 0.08, -0.22, 0); br.rotation.z = x * 0.35; a.add(br);
        const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 0), leaf2); tuft.position.set(x * 0.17, -0.45, 0.02); a.add(tuft);
        body.add(a); arms.push(a);
        const l = new THREE.Group(); l.position.set(x * 0.1, 0.55, 0);
        const root1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.5, 6), barkD); root1.position.y = -0.27; l.add(root1);
        body.add(l); legs.push(l);
      }
      return { root, body, head, legs, arms, biped: true, teamNames: ['TeamBand'] };
    }
  }
}

/** Poza stworzenia: t = faza marszu (null: stoi), act = faza akcji 0..1 (null: brak). */
function poseCreature(c: Creature, t: number | null, act: number | null) {
  if (c.slither) { c.slither(t, act); return; }
  const s = t === null ? 0 : Math.sin(t * Math.PI * 2);
  if (c.wheels) {
    for (const w of c.legs) w.rotation.x = t === null ? 0 : t * Math.PI * 2;
    c.body.position.y = t === null ? 0 : Math.abs(s) * 0.01;
    c.act?.(act);
    return;
  }
  if (c.biped) {
    c.legs[0].rotation.x = s * 0.5; c.legs[1].rotation.x = -s * 0.5;
    c.arms[0].rotation.x = -s * 0.35; c.arms[1].rotation.x = s * 0.35;
    c.body.position.y = t === null ? 0 : Math.abs(s) * 0.03;
    if (act !== null) {
      // zamach oburącz i uderzenie
      const a = act < 0.34 ? -2.4 * (act / 0.34) : -2.4 + 2.9 * Math.min(1, (act - 0.34) / 0.3);
      c.arms[0].rotation.x = a; c.arms[1].rotation.x = a;
      c.body.rotation.x = act > 0.5 ? 0.12 : -0.05;
    } else c.body.rotation.x = 0;
  } else {
    c.legs[0].rotation.x = s * 0.5; c.legs[3].rotation.x = s * 0.5;
    c.legs[1].rotation.x = -s * 0.5; c.legs[2].rotation.x = -s * 0.5;
    c.body.position.y = t === null ? 0 : Math.abs(s) * 0.015;
    // akcja: głowa w dół (pasienie się) albo wypad i kłapnięcie
    c.head.rotation.x = act === null ? 0 : 0.5 + Math.sin(act * Math.PI * 2) * 0.25;
    c.body.position.z = act === null ? 0 : Math.sin(act * Math.PI) * 0.04;
  }
}

/** Dwór kniazia 3×3: dom z bali, stroma strzecha, skrzyżowane rogi na szczytach, częstokół z tyłu. */
function makeDwor(): THREE.Group {
  const g = new THREE.Group(), log = flat(0x7a5232), logD = flat(0x5a3b22), straw = flat(0xc9a45a, 1), strawD = flat(0xa8853e, 1), stone = flat(0x8d877c);
  g.add(box(2.5, 0.08, 1.9, stone, 1.5, 0.04, 1.55));
  g.add(box(2.2, 0.55, 1.5, log, 1.5, 0.35, 1.55));
  for (let i = 0; i < 5; i++) g.add(box(2.24, 0.025, 1.54, logD, 1.5, 0.13 + i * 0.11, 1.55));
  g.add(box(0.36, 0.42, 0.04, flat(0x2e1d10), 1.5, 0.29, 2.31));
  // strzecha: dwie połacie, kalenica wzdłuż osi X
  for (const sd of [-1, 1]) {
    const r = box(2.5, 0.08, 1.12, sd > 0 ? straw : strawD, 1.5, 0.92, 1.55 + sd * 0.4);
    r.rotation.x = sd * 0.82; g.add(r);
  }
  // skrzyżowane rogi (kozły) na obu szczytach
  for (const x of [0.28, 2.72]) for (const sd of [-1, 1]) {
    const h = box(0.05, 0.42, 0.05, logD, x, 1.42, 1.55 + sd * 0.07); h.rotation.x = sd * 0.6; g.add(h);
  }
  // niski częstokół za domem (0.60: wcześniej wysoki i na rycinie wyglądał, jakby przebijał strzechę)
  for (let i = 0; i < 11; i++) {
    const x = 0.2 + i * 0.26;
    g.add(box(0.09, 0.3, 0.09, logD, x, 0.15, 0.12));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.1, 4), logD); tip.position.set(x, 0.35, 0.12); g.add(tip);
  }
  return g;
}

/** Chata 2×2: niski dom z bali pod stromą strzechą, z drewutnią. */
function makeChata(): THREE.Group {
  const g = new THREE.Group(), log = flat(0x80573a), logD = flat(0x5a3b22), straw = flat(0xcfae62, 1), strawD = flat(0xa98a44, 1);
  g.add(box(1.3, 0.42, 1.0, log, 1.0, 0.21, 1.0));
  for (let i = 0; i < 4; i++) g.add(box(1.33, 0.022, 1.03, logD, 1.0, 0.06 + i * 0.11, 1.0));
  g.add(box(0.26, 0.32, 0.03, flat(0x2e1d10), 1.0, 0.16, 1.51));
  for (const sd of [-1, 1]) { const r = box(1.5, 0.07, 0.8, sd > 0 ? straw : strawD, 1.0, 0.66, 1.0 + sd * 0.29); r.rotation.x = sd * 0.85; g.add(r); }
  for (let i = 0; i < 3; i++) g.add(box(0.5, 0.08, 0.08, flat(0x9a7048), 1.6, 0.05 + i * 0.08, 1.55 + (i % 2) * 0.02));
  return g;
}

/** Namiot beduinów: niski, szeroki, z tkaniny z koziej sierści na tyczkach, z dywanem przed wejściem. */
function makeNamiot(big: boolean): THREE.Group {
  const g = new THREE.Group(), n = big ? 3 : 2, c = n / 2;
  const L = big ? 2.4 : 1.6, D = big ? 1.9 : 1.3, H = big ? 0.85 : 0.55;
  const cloth = flat(big ? 0xe9dfc6 : 0x3d3029, 1), cloth2 = flat(big ? 0xd8ccb0 : 0x2e241f, 1), stripe = flat(0x1f9e94, 0.9), pole = flat(0x5a3b22), rug = flat(0xa3342a, 1);
  const slope = Math.atan2(H, D / 2), len = Math.hypot(H, D / 2);
  for (const sd of [-1, 1]) {
    const r = box(L, 0.04, len, sd > 0 ? cloth : cloth2, c, H / 2 + 0.12, c + sd * D / 4); r.rotation.x = sd * slope; g.add(r);
    if (big) { const st = box(L + 0.01, 0.045, 0.1, stripe, c, H / 2 + 0.12, c + sd * D / 4); st.rotation.x = sd * slope; g.add(st); }
  }
  // tylna ściana i tyczki
  g.add(box(0.04, H, D * 0.9, cloth2, c - L / 2 + 0.02, H / 2 + 0.06, c));
  for (const x of [c - L / 2 + 0.05, c, c + L / 2 - 0.05]) g.add(box(0.05, H + 0.2, 0.05, pole, x, (H + 0.2) / 2, c));
  g.add(box(L * 0.55, 0.02, 0.5, rug, c + L * 0.1, 0.01, c + D / 2 + 0.25));
  if (big) {
    g.add(box(0.03, 0.9, 0.03, pole, c + L / 2 + 0.15, 0.45, c + D / 2));
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.2), flat(0x1f9e94, 0.9)); (f.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    f.position.set(c + L / 2 + 0.33, 0.8, c + D / 2); g.add(f);
  }
  return g;
}

/** Gontyna 2×2: kwadratowa świątynia z ostrym dachem i czterolicy posąg przed wejściem. */
function makeGontyna(): THREE.Group {
  const g = new THREE.Group(), wood = flat(0x6a4a2c), woodL = flat(0xb08a5a), roof = flat(0x4e3d2c, 1), stone = flat(0x8d877c);
  g.add(box(1.2, 0.5, 1.2, wood, 0.85, 0.25, 0.85));
  const r = new THREE.Mesh(new THREE.ConeGeometry(0.98, 0.95, 4), roof); r.rotation.y = Math.PI / 4; r.position.set(0.85, 0.97, 0.85); g.add(r);
  g.add(box(0.3, 0.36, 0.04, flat(0x2a1a0e), 0.85, 0.18, 1.46));
  // posąg czterolicego boga
  g.add(box(0.16, 1.05, 0.16, woodL, 1.65, 0.52, 1.65));
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2, fx = Math.sin(a) * 0.085, fz = Math.cos(a) * 0.085;
    g.add(box(k % 2 ? 0.02 : 0.1, 0.03, k % 2 ? 0.1 : 0.02, flat(0x2a1a0e), 1.65 + fx, 0.88, 1.65 + fz));
  }
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.16, 4), roof); cap.position.set(1.65, 1.13, 1.65); g.add(cap);
  for (const [x, z] of [[1.35, 1.85], [1.9, 1.35], [1.92, 1.9]]) { const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.07), stone); st.position.set(x, 0.05, z); g.add(st); }
  return g;
}

/** Wieża magów 2×2: okrągła kamienna wieża, fioletowy stożkowy dach, świecące okna i chorągiew w barwach drużyny. */
function makeWieza(): THREE.Group {
  const g = new THREE.Group(), stone = flat(0x9a9284), stoneD = flat(0x7a7366), roof = flat(0x4a3a7a, 0.8), trim = flat(0xc9a24a, 0.5, 0.4);
  const glow = flat(0x9fd8ff, 0.3); (glow as THREE.MeshStandardMaterial).emissive = new THREE.Color(0x3a8aff);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.8, 0.5, 12), stoneD); base.position.set(1, 0.25, 1); g.add(base);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.62, 2.1, 12), stone); tower.position.set(1, 1.5, 1); g.add(tower);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 12), trim); ring.position.set(1, 2.6, 1); g.add(ring);
  const r = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.15, 12), roof); r.position.set(1, 3.22, 1); g.add(r);
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), glow); orb.position.set(1, 3.86, 1); g.add(orb);
  // okna od strony widza i drzwi
  for (const [y, a] of [[1.2, 0.5], [1.9, -0.3], [2.3, 0.9]] as [number, number][]) g.add(box(0.12, 0.22, 0.04, glow, 1 + Math.sin(a) * 0.55, y, 1 + Math.cos(a) * 0.55));
  g.add(box(0.26, 0.42, 0.05, flat(0x3a2412), 1, 0.45, 1.79));
  // kamienie runiczne u stóp
  for (const [x, z] of [[0.2, 1.7], [1.8, 1.75], [1.75, 0.25]]) { const st = box(0.12, 0.3, 0.08, stoneD, x, 0.15, z); g.add(st); g.add(box(0.06, 0.06, 0.01, glow, x, 0.2, z + 0.045)); }
  // chorągiew w czystej czerwieni: maska zamieni ją na barwy drużyny
  g.add(box(0.025, 0.6, 0.025, flat(0x4a3420), 1.45, 2.95, 1));
  g.add(box(0.26, 0.16, 0.02, flat(0xff1a1a, 0.95), 1.6, 3.15, 1));
  return g;
}

/** Warsztat oblężniczy 3×3: szopa z bali, sterty drewna, rama budowanej katapulty i chorągiew. */
function makeWarsztat(): THREE.Group {
  const g = new THREE.Group(), wood = flat(0x8a5f36), woodD = flat(0x5e4024), roof = flat(0x6f5a46), stone = flat(0x8d877c);
  g.add(box(2.7, 0.06, 2.6, flat(0x8a7350, 1), 1.5, 0.03, 1.5));
  for (const [x, z] of [[0.35, 0.4], [2.65, 0.4], [0.35, 1.7], [2.65, 1.7]]) g.add(box(0.12, 1.1, 0.12, woodD, x, 0.55, z));
  g.add(box(2.5, 0.9, 0.08, wood, 1.5, 0.45, 0.4));
  for (const sd of [-1, 1]) { const r = box(2.8, 0.06, 0.95, roof, 1.5, 1.28, 1.05 + sd * 0.38); r.rotation.x = sd * 0.5; g.add(r); }
  // budowana rama katapulty przed szopą
  g.add(box(0.1, 0.08, 0.8, woodD, 1.15, 0.12, 2.3), box(0.1, 0.08, 0.8, woodD, 1.65, 0.12, 2.3));
  for (const x of [1.15, 1.65]) { const a = box(0.07, 0.5, 0.07, wood, x, 0.38, 2.25); a.rotation.x = 0.25; g.add(a); }
  const arm = box(0.07, 0.07, 0.9, wood, 1.4, 0.6, 2.35); arm.rotation.x = 0.5; g.add(arm);
  // stos bali i koło
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.9, 8), flat(0x7a5230)); l.rotation.z = Math.PI / 2; l.position.set(2.35, 0.09 + i * 0.15, 2.3 + (i % 2) * 0.08); g.add(l); }
  const w = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 10), woodD); w.rotation.x = Math.PI / 2; w.position.set(0.55, 0.22, 2.4); g.add(w);
  g.add(box(0.3, 0.2, 0.3, stone, 0.6, 0.1, 1.95));
  // chorągiew w czystej czerwieni: maska zamieni ją na barwy drużyny
  g.add(box(0.03, 0.8, 0.03, flat(0x4a3420), 2.65, 1.7, 0.4));
  g.add(box(0.3, 0.18, 0.02, flat(0xff1a1a, 0.95), 2.82, 1.95, 0.4));
  return g;
}

/** Zagroda 3×3: drewniany płot z furtką, stóg siana i koryto. */
function makePen(): THREE.Group {
  const g = new THREE.Group(), wood = flat(0x8a5f36), woodD = flat(0x6b4526), hay = flat(0xd9b44a, 1);
  const post = (x: number, z: number) => g.add(box(0.07, 0.42, 0.07, woodD, x, 0.21, z));
  const rail = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0), r = new THREE.Group();
    r.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); r.rotation.y = Math.atan2(x1 - x0, z1 - z0);
    r.add(box(0.04, 0.05, len, wood, 0, 0.3, 0), box(0.04, 0.05, len, wood, 0, 0.16, 0)); g.add(r);
  };
  const L = 0.1, R = 2.9;
  for (let i = 0; i <= 4; i++) { const v = L + (R - L) * i / 4; post(v, L); post(v, R); post(L, v); post(R, v); }
  rail(L, L, R, L); rail(L, L, L, R); rail(R, L, R, R);
  rail(L, R, 1.2, R); rail(1.8, R, R, R); // furtka od strony widza
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.36, 8), hay); stack.position.set(0.55, 0.18, 0.55); g.add(stack);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.2, 8), hay); cap.position.set(0.55, 0.46, 0.55); g.add(cap);
  g.add(box(0.6, 0.14, 0.22, woodD, 2.2, 0.07, 0.5), box(0.52, 0.04, 0.16, flat(0x4a8ec0, 0.3), 2.2, 0.13, 0.5));
  // trochę wydeptanej ziemi
  g.add(box(2.6, 0.01, 2.6, flat(0x8a7350, 1), 1.5, 0.005, 1.5));
  return g;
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
  // osobne arkusze dla grup (nacje): wczytywane w grze tylko dla nacji, które w niej są
  const groups = new Map<string, { color: Packer; mask: Packer }>();
  const packOf = (grp?: string) => {
    if (!grp) return { color, mask };
    let p = groups.get(grp);
    if (!p) groups.set(grp, p = { color: new Packer(grp + '-color'), mask: new Packer(grp + '-mask') });
    return p;
  };
  const json: Record<string, unknown> = { version: 1, art: ART };
  const units: Record<string, unknown> = {}, buildings: Record<string, unknown> = {}, objects: Record<string, unknown[]> = {};

  for (const [type, spec] of Object.entries(manifest.units ?? {})) {
    const { color: uc, mask: um } = packOf(spec.group);
    if (spec.proc) {
      // model narysowany kodem: te same 8 kierunków × 8 klatek co postacie z plików
      const c = makeCreature(spec.proc);
      const holder = new THREE.Group(); holder.add(c.root);
      poseCreature(c, null, null);
      place(c.root, { yaw: spec.yaw, height: spec.height ?? 0.5, maxRadius: (spec as { maxRadius?: number }).maxRadius ?? 0.9 });
      const [bw, bh, bax, bay] = spec.box ?? [48, 44, 24, 34];
      const teamNames = new Set(c.teamNames);
      const frames: unknown[] = [];
      for (let dir = 0; dir < 8; dir++) {
        holder.rotation.y = yawForDir(dir);
        for (let f = 0; f < UNIT_FRAMES; f++) {
          poseCreature(c, f < 4 ? f / 4 : null, f >= 5 ? (f - 5) / 3 : null);
          const s = scene(1.5); s.add(holder);
          const sp = shoot(s, bw, bh, bax, bay);
          const m = teamNames.size ? meshMask(s, sp, teamNames) : null;
          s.remove(holder);
          frames.push({ c: uc.add(sp.img), m: m ? um.add(m) : null });
        }
      }
      units[type] = { w: bw, h: bh, ax: bax, ay: bay, frames, ...(spec.group ? { g: spec.group } : {}) };
      log.push(`jednostka ${type}: ${frames.length} klatek, model z kodu (${spec.proc})`);
      continue;
    }
    if (!files[spec.file]) { log.push(`pomijam jednostkę ${type}: brak ${spec.file}`); continue; }
    const gltf = await load(files, spec.file);
    const root = gltf.scene;
    const hide = new Set(spec.hide ?? []);
    root.traverse(o => { if (hide.has(o.name)) o.visible = false; });
    if (spec.tint) root.traverse(o => {
      const col = spec.tint![o.name];
      const mesh = o as THREE.Mesh;
      if (!col || !mesh.isMesh) return;
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map(mt => { const c = mt.clone() as THREE.MeshStandardMaterial; c.color.multiply(new THREE.Color(col)); return c; });
      mesh.material = Array.isArray(mesh.material) ? mats : mats[0];
    });
    if (spec.paint) root.traverse(o => {
      const col = spec.paint![o.name];
      const mesh = o as THREE.Mesh;
      if (!col || !mesh.isMesh) return;
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map(mt => { const c = mt.clone() as THREE.MeshStandardMaterial; c.map = null; c.color = new THREE.Color(col); c.needsUpdate = true; return c; });
      mesh.material = Array.isArray(mesh.material) ? mats : mats[0];
    });
    // broń z osobnych plików: przypięta do kości dłoni, porusza się razem z animacją
    for (const a of spec.attach ?? []) {
      if (!files[a.file]) { log.push(`${type}: brak ${a.file}`); continue; }
      // GLTFLoader usuwa kropki z nazw węzłów (handslot.r → handslotr)
      const bone = root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(a.bone));
      if (!bone) { log.push(`${type}: brak kości ${a.bone}`); continue; }
      bone.add((await load(files, a.file)).scene);
    }
    // broń narysowana kodem (włócznia, łuk, szabla, katana, młot) w skali postaci z pliku
    // chorągiew na plecach dokładamy po dopasowaniu skali, żeby nie zmniejszała postaci
    const addProps = (late: boolean) => {
      root.updateMatrixWorld(true);
      const H = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3()).y || 2.6;
      for (const pr of spec.props ?? []) {
        if ((pr.kind === 'banner' || pr.kind === 'lance') !== late) continue;
        const bone = root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(pr.bone ?? 'handslot.r'));
        if (!bone) { log.push(`${type}: brak kości ${pr.bone}`); continue; }
        const prop = makeProp(pr.kind, H, pr.color);
        // kość ma własną skalę: rekwizyt w skali świata pliku
        const sc = bone.getWorldScale(new THREE.Vector3()); prop.scale.set(1 / sc.x, 1 / sc.y, 1 / sc.z);
        bone.add(prop);
      }
    };
    addProps(false);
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
    addProps(true);
    if (spec.squash) { rig.scale.set(spec.squash[0], spec.squash[1], spec.squash[0]); rig.updateMatrixWorld(true); }
    if (spec.beard) {
      pose(idle ?? walk, 0);
      holder.updateMatrixWorld(true);
      const head = root.getObjectByName('head');
      const hm = root.getObjectByName(spec.file.replace('.glb', '') + '_Head') ?? head;
      if (head && hm) {
        // ramka siatki ze skórą jest liczona raz (w pozie z place()) i zapamiętana: liczymy ją od nowa w bieżącej pozie (jeździec siedzi)
        if ((hm as THREE.SkinnedMesh).isSkinnedMesh) (hm as THREE.SkinnedMesh).computeBoundingBox();
        const bb = new THREE.Box3().setFromObject(hm);
        const beard = makeBeard(spec.beard);
        const k = (bb.max.x - bb.min.x) / 0.3;
        beard.scale.setScalar(k);
        beard.position.set((bb.min.x + bb.max.x) / 2, bb.min.y + (bb.max.y - bb.min.y) * 0.32, bb.max.z - 0.03 * k);
        holder.add(beard); holder.updateMatrixWorld(true);
        head.attach(beard);
      }
    }
    if (spec.crown) {
      pose(idle ?? walk, 0);
      const head = root.getObjectByName('head');
      const hm = root.getObjectByName(spec.file.replace('.glb', '') + '_Head') ?? head;
      if (head && hm) {
        // ramka siatki ze skórą jest liczona raz (w pozie z place()) i zapamiętana: liczymy ją od nowa w bieżącej pozie (jeździec siedzi)
        if ((hm as THREE.SkinnedMesh).isSkinnedMesh) (hm as THREE.SkinnedMesh).computeBoundingBox();
        const bb = new THREE.Box3().setFromObject(hm);
        const crown = makeCrown();
        const k = (bb.max.x - bb.min.x) / 0.26;
        crown.scale.setScalar(k);
        crown.position.set((bb.min.x + bb.max.x) / 2, bb.max.y - 0.015 * k, (bb.min.z + bb.max.z) / 2);
        holder.add(crown); holder.updateMatrixWorld(true);
        head.attach(crown);
      }
    }
    if (spec.hat) {
      pose(idle ?? walk, 0);
      holder.updateMatrixWorld(true);
      const head = root.getObjectByName('head');
      const hm = root.getObjectByName(spec.file.replace('.glb', '') + '_Head') ?? root.getObjectByName(spec.file.replace('.glb', '') + '_Head_Hooded') ?? head;
      if (head && hm) {
        // ramka siatki ze skórą jest liczona raz (w pozie z place()) i zapamiętana: liczymy ją od nowa w bieżącej pozie (jeździec siedzi)
        if ((hm as THREE.SkinnedMesh).isSkinnedMesh) (hm as THREE.SkinnedMesh).computeBoundingBox();
        const bb = new THREE.Box3().setFromObject(hm);
        const hat = makeHat(spec.hat.kind, spec.hat.color);
        if (spec.hat.team) addTeamHat(hat, spec.hat.kind);
        const k = (bb.max.x - bb.min.x) / 0.26;
        hat.scale.setScalar(k);
        hat.position.set((bb.min.x + bb.max.x) / 2, bb.max.y - 0.05 * k, (bb.min.z + bb.max.z) / 2);
        holder.add(hat); holder.updateMatrixWorld(true);
        head.attach(hat);
      }
    }
    const [bw, bh, bax, bay] = spec.box ?? (spec.mount ? [84, 80, 42, 66] : [36, 48, 18, 42]);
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
        frames.push({ c: uc.add(sp.img), m: m ? um.add(m) : null });
      }
    }
    // 0.61: portret do karty bohatera — ta sama poza postoju, przodem, kilka razy większy
    let portrait: unknown = undefined;
    if (spec.portrait) {
      const P = spec.portrait;
      holder.rotation.y = yawForDir(2) - 0.35; holder.position.y = 0;
      if (idle) pose(idle, 0.15); else pose(walk, 0);
      if (horse) poseHorse(horse, null);
      const s = scene(1.5); s.add(holder);
      const sp = shoot(s, bw * P, bh * P, bax * P, bay * P);
      const m = teamNames.size ? meshMask(s, sp, teamNames) : spec.team === null ? null : teamMask(sp, spec.team ?? DEFAULT_TEAM).mask;
      s.remove(holder);
      portrait = { w: bw * P, h: bh * P, c: uc.add(sp.img), m: m ? um.add(m) : null };
    }
    units[type] = { w: bw, h: bh, ax: bax, ay: bay, frames, ...(spec.group ? { g: spec.group } : {}), ...(portrait ? { portrait } : {}) };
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
    // 0.54: zamki, domy i świątynie frakcji według epok, własne koszary i stajnia (warianty: „rodzaj@wariant”)
    // 0.56: model KayKit (wersja z czerwonym dachem → barwa drużyny z maski) z dodatkami epoki i frakcji
    if (spec.proc === 'castlekit' || spec.proc === 'housekit') {
      const n = BUILDING_SIZE[kind.split('@')[0]] ?? 3, tier = spec.tier ?? 0, file = spec.file ?? (spec.proc === 'castlekit' ? 'building_castle_red.glb' : 'building_home_A_red.glb');
      if (!files[file]) { log.push(`pomijam budynek ${kind}: brak ${file}`); continue; }
      const root = (await load(files, file)).scene;
      const kit = spec.proc === 'castlekit';
      place(root, { yaw: spec.yaw, footprint: n * (kit ? castleFit(tier) : houseFit(tier)), cx: kit ? n / 2 - 0.12 : n / 2 - (tier ? 0.08 : 0), cz: kit ? n / 2 - 0.12 : n / 2 - (tier ? 0.08 : 0) });
      // dom: wersja z niebieskim dachem (czerwona ma też ceglane ściany), maska na błękit
      const blue = !kit && file.includes('_blue');
      if (kit && spec.fac && spec.fac !== 'europa') root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { const mat = (m.material as THREE.MeshStandardMaterial).clone(); mat.color = new THREE.Color(...CASTLE_TINT[spec.fac!]); m.material = mat; } });
      const g = new THREE.Group(); g.add(root); g.add(kit ? decorateCastle(spec.fac ?? 'europa', tier) : decorateHouse(tier, blue ? 0x1f5cff : 0xff1a1a));
      const s = scene(4); s.add(g);
      const bb = new THREE.Box3().setFromObject(g);
      const W = n * 64 + 24, top = Math.ceil(bb.max.y * VPX) + 44;
      const sp = shoot(s, W, top + n * 32 + 8, W / 2, top);
      const tm = teamMask(sp, blue ? BLUE_TEAM : DEFAULT_TEAM).mask;
      buildings[kind] = { w: sp.w, h: sp.h, ax: sp.ax, ay: sp.ay, c: color.add(sp.img), m: tm ? mask.add(tm) : null };
      log.push(`budynek ${kind}: model ${file} z dodatkami (${spec.fac ?? ''} ${tier})`);
      continue;
    }
    if (spec.proc === 'castle' || spec.proc === 'house' || spec.proc === 'temple' || spec.proc === 'koszary' || spec.proc === 'stajnia' || spec.proc === 'akademia'
      || spec.proc === 'biblioteka' || spec.proc === 'uniwersytet') {
      const n = BUILDING_SIZE[kind.split('@')[0]] ?? 3;
      const g = spec.proc === 'biblioteka' || spec.proc === 'uniwersytet' ? makeBiblioteka(spec.proc === 'uniwersytet') : spec.proc === 'castle' ? makeCastle(spec.fac ?? 'europa', spec.tier ?? 1) : spec.proc === 'house' ? makeHouse(spec.tier ?? 0)
        : spec.proc === 'temple' ? makeTemple(spec.fac ?? 'azja') : spec.proc === 'koszary' ? makeKoszary() : spec.proc === 'akademia' ? makeAkademia() : makeStajnia(() => makeHorse(false).root);
      const s = scene(4); s.add(g);
      const bb = new THREE.Box3().setFromObject(g);
      const W = n * 64 + 24, top = Math.ceil(bb.max.y * VPX) + 44;
      const sp = shoot(s, W, top + n * 32 + 8, W / 2, top);
      const tm = teamMask(sp, DEFAULT_TEAM).mask;
      buildings[kind] = { w: sp.w, h: sp.h, ax: sp.ax, ay: sp.ay, c: color.add(sp.img), m: tm ? mask.add(tm) : null };
      log.push(`budynek ${kind}: z kodu (${spec.proc}${spec.fac ? ' ' + spec.fac : ''}${spec.tier !== undefined ? ' ' + spec.tier : ''})`);
      continue;
    }
    // 0.63: żupa solna (miejsce na mapie): bez maski drużyny, właściciela pokazuje chorągiewka renderera
    if (spec.proc === 'zupa') {
      const n = BUILDING_SIZE[kind.split('@')[0]] ?? 2;
      const g = makeZupa((spec.tier ?? 0) >= 1);
      const s = scene(4); s.add(g);
      const bb = new THREE.Box3().setFromObject(g);
      const W = n * 64 + 24, top = Math.ceil(bb.max.y * VPX) + 44;
      const sp = shoot(s, W, top + n * 32 + 8, W / 2, top);
      buildings[kind] = { w: sp.w, h: sp.h, ax: sp.ax, ay: sp.ay, c: color.add(sp.img), m: null };
      log.push(`budynek ${kind}: z kodu (zupa${spec.tier ? ' bogata' : ''})`);
      continue;
    }
    if (spec.proc === 'dwor' || spec.proc === 'gontyna' || spec.proc === 'oboz' || spec.proc === 'chata' || spec.proc === 'namiot' || spec.proc === 'wieza' || spec.proc === 'warsztat') {
      const n = BUILDING_SIZE[kind] ?? 3;
      let g: THREE.Group;
      if (spec.proc === 'dwor') g = makeDwor();
      else if (spec.proc === 'gontyna') g = makeGontyna();
      else if (spec.proc === 'chata') g = makeChata();
      else if (spec.proc === 'namiot') g = makeNamiot(false);
      else if (spec.proc === 'wieza') g = makeWieza();
      else if (spec.proc === 'warsztat') g = makeWarsztat();
      else {
        // obóz szejka: duży namiot, chorągiew i skrzynie z kadzidłem
        g = makeNamiot(true);
        const parts: [string, number, number, number, number][] = [['crate_A_small.glb', 0.22, 0.35, 2.7, 0.3], ['crate_A_small.glb', 0.2, 0.62, 2.85, 1.1], ['barrel.glb', 0.26, 2.75, 0.45, 0]];
        for (const [f, h, x, z, yaw] of parts) {
          if (!files[f]) continue;
          const r = (await load(files, f)).scene; place(r, { height: h, maxRadius: 0.4 }); r.position.x += x; r.position.z += z; r.rotation.y = yaw; g.add(r);
        }
      }
      const s = scene(4); s.add(g);
      const bb = new THREE.Box3().setFromObject(g);
      const W = n * 64 + 24, top = Math.ceil(bb.max.y * VPX) + 44;
      const sp = shoot(s, W, top + n * 32 + 8, W / 2, top);
      const tm = spec.proc === 'wieza' || spec.proc === 'warsztat' ? teamMask(sp, DEFAULT_TEAM).mask : null;
      buildings[kind] = { w: sp.w, h: sp.h, ax: sp.ax, ay: sp.ay, c: color.add(sp.img), m: tm ? mask.add(tm) : null };
      log.push(`budynek ${kind}: z kodu (${spec.proc})`);
      continue;
    }
    if (spec.proc === 'pen') {
      const g = makePen();
      // rekwizyty KayKit (beczka, worek, wiadro) w rogach zagrody
      const spots: [number, number, number][] = [[2.55, 2.0, 0.5], [0.5, 2.3, 1.2], [2.5, 1.2, 2.4]];
      let i = 0;
      for (const f of spec.props ?? []) {
        if (!files[f] || i >= spots.length) continue;
        const r = (await load(files, f)).scene;
        place(r, { height: 0.32, maxRadius: 0.25 });
        r.position.x += spots[i][0]; r.position.z += spots[i][1]; r.rotation.y = spots[i][2]; i++;
        g.add(r);
      }
      const s = scene(4); s.add(g);
      const n = 3, W = n * 64 + 24, top = 60;
      const sp = shoot(s, W, top + n * 32 + 8, W / 2, top);
      buildings[kind] = { w: sp.w, h: sp.h, ax: sp.ax, ay: sp.ay, c: color.add(sp.img), m: null };
      log.push(`budynek ${kind}: płot z kodu + ${i} rekwizyty`);
      continue;
    }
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
    if (spec.proc === 'spruce') {
      for (let v = 0; v < 3; v++) {
        const root = makeSpruce(v + 1);
        place(root, { height: spec.height ?? height, maxRadius: (Math.min(ax, w - ax) / PX) * 0.95 });
        const s = scene(3); s.add(root);
        const sp = shoot(s, w, h, ax, ay);
        list.push({ w, h, ax, ay, c: color.add(sp.img) });
      }
    }
    // 0.58: drzewa liściaste (2 dęby, 2 brzozy) i złoża w 2 odmianach × 3 stopniach wyczerpania (kolejność: odmiana*3 + stopień)
    if (spec.proc === 'leaf') for (let v = 0; v < 4; v++) {
      const root = makeLeafTree(v + 1, v >= 2);
      place(root, { height: spec.height ?? height, maxRadius: (Math.min(ax, w - ax) / PX) * 0.95 });
      const s = scene(3); s.add(root); const sp = shoot(s, w, h, ax, ay); list.push({ w, h, ax, ay, c: color.add(sp.img) });
    }
    if (spec.proc === 'deposit') for (let v = 0; v < 2; v++) for (let st = 0; st < 3; st++) {
      const root = makeDeposit(name as 'stone' | 'gold' | 'iron', v, st);
      const full = makeDeposit(name as 'stone' | 'gold' | 'iron', v, 0);
      // skala z pełnego złoża (mniejsze stopnie zostają mniejsze), środek na kafelku
      const k = (Math.min(ax, w - ax) / PX) * 0.95 * 2 / Math.max(0.01, new THREE.Box3().setFromObject(full).getSize(new THREE.Vector3()).x);
      root.scale.setScalar(Math.min(k, 1.6)); root.position.set(0, 0, 0);
      const s = scene(3); s.add(root); const sp = shoot(s, w, h, ax, ay); list.push({ w, h, ax, ay, c: color.add(sp.img) });
    }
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
  const groupSheets: Record<string, string[]> = {};
  for (const [grp, p] of groups) {
    const names: string[] = [];
    p.color.finish().forEach((c, i) => { const name = `${grp}-color-${i}.png`; sheets.push({ name, url: c.toDataURL('image/png') }); names.push(name); });
    p.mask.finish().forEach((c, i) => { const name = `${grp}-mask-${i}.png`; sheets.push({ name, url: c.toDataURL('image/png') }); names.push(name); });
    groupSheets[grp] = names;
  }
  json.groups = groupSheets;
  return { sheets, json, log };
}

(window as unknown as { buildSprites: typeof build }).buildSprites = build;
