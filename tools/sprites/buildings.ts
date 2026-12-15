// Budynki z kodu (0.54): zamki frakcji w trzech stopniach (gród, kamienny zamek, siedziba Korony),
// domy według epok, świątynie frakcji, koszary i stajnia. Układ jak w page.ts: podstawa na kafelkach 0..n
// w osiach x i z, y w górę, widz patrzy od strony +x +z. Czysta czerwień (0xff1a1a) to barwa drużyny (maska).
import * as THREE from 'three';

export type Fac = 'europa' | 'azja' | 'arabia' | 'natura' | 'krasnoludy' | 'wikingowie';

const flat = (color: number, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: true });
const glow = (color: number, em: number) => { const m = flat(color, 0.4); m.emissive = new THREE.Color(em); return m; };
function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m;
}
function cyl(rt: number, rb: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 12): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); return m;
}
function cone(r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 12): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat); m.position.set(x, y, z); if (seg === 4) m.rotation.y = Math.PI / 4; return m;
}
function dome(r: number, mat: THREE.Material, x: number, y: number, z: number, sy = 1): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat); m.position.set(x, y, z); m.scale.y = sy; return m;
}
function blob(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), mat); m.scale.set(w, h, d); m.position.set(x, y, z); return m;
}
const RED = () => flat(0xff1a1a, 0.95);
/** Chorągiew drużyny na drzewcu (płachta zwrócona do widza). */
function banner(g: THREE.Group, x: number, y: number, z: number, h = 0.55, w = 0.26) {
  g.add(cyl(0.014, 0.014, h, flat(0x4a3420), x, y + h / 2, z, 6));
  const f = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.62), RED()); (f.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  f.position.set(x + w * 0.38, y + h - w * 0.32, z + w * 0.38); f.rotation.y = Math.PI / 4; g.add(f);
}
/** Dach dwuspadowy: kalenica wzdłuż osi x. */
function gable(g: THREE.Group, w: number, d: number, y: number, x: number, z: number, mat: THREE.Material, mat2: THREE.Material, pitch = 0.75, triMat?: THREE.Material) {
  const half = d / 2 / Math.cos(pitch) + 0.04;
  for (const sd of [-1, 1]) {
    const r = box(w, 0.06, half, sd > 0 ? mat : mat2, x, y + Math.sin(pitch) * half / 2, z + sd * Math.cos(pitch) * half / 2);
    r.rotation.x = sd * pitch; g.add(r);
  }
  // szczyty (trójkąty) z tej samej bryły co ściany
  const tri = new THREE.Shape(); tri.moveTo(-d / 2, 0); tri.lineTo(d / 2, 0); tri.lineTo(0, Math.tan(pitch) * d / 2); tri.closePath();
  for (const sx of [-1, 1]) { const t = new THREE.Mesh(new THREE.ShapeGeometry(tri), triMat ?? mat2); (t.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; t.position.set(x + sx * w / 2 * 0.97, y, z); t.rotation.y = Math.PI / 2; g.add(t); }
}
/** Blanki na murze wzdłuż odcinka. */
function crenels(g: THREE.Group, x0: number, z0: number, x1: number, z1: number, y: number, mat: THREE.Material, step = 0.2, s = 0.09) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.floor(L / step));
  for (let i = 0; i <= n; i += 2) { const t = i / n; g.add(box(s, s, s, mat, x0 + (x1 - x0) * t, y + s / 2, z0 + (z1 - z0) * t)); }
}
/** Częstokół z zaostrzonych pali wzdłuż odcinka (z przerwą na bramę, gdy gap). */
function palisade(g: THREE.Group, x0: number, z0: number, x1: number, z1: number, h: number, mat: THREE.Material, gap?: [number, number]) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 0.13);
  for (let i = 0; i <= n; i++) {
    const t = i / n; if (gap && t > gap[0] && t < gap[1]) continue;
    const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, hh = h * (0.92 + ((i * 37) % 7) / 50);
    g.add(cyl(0.05, 0.055, hh, mat, x, hh / 2, z, 6)); g.add(cone(0.05, 0.12, mat, x, hh + 0.06, z, 6));
  }
}

interface Pal { wall: number; wallD: number; roof: number; roof2: number; wood: number; trim: number; ground: number; }
const PAL: Record<Fac, Pal> = {
  europa: { wall: 0xa8a294, wallD: 0x868073, roof: 0xff1a1a, roof2: 0xd01515, wood: 0x6e4a2c, trim: 0xc9a24a, ground: 0x8a7a5c },
  azja: { wall: 0xe0d6c0, wallD: 0x8f8a80, roof: 0x3b4350, roof2: 0x2c323c, wood: 0x6a3a30, trim: 0xd8b14a, ground: 0x8d8670 },
  arabia: { wall: 0xdcc396, wallD: 0xbfa475, roof: 0xf0e8d6, roof2: 0x2aa88a, wood: 0x7a5232, trim: 0xd8b14a, ground: 0xc8ae7c },
  natura: { wall: 0x6b4a2e, wallD: 0x4e3622, roof: 0x3f7a35, roof2: 0x5c9a3e, wood: 0x6b4a2e, trim: 0xd8c86a, ground: 0x6a7a44 },
  krasnoludy: { wall: 0x948e84, wallD: 0x6f6a62, roof: 0x5a5652, roof2: 0x4a4744, wood: 0x5a3b22, trim: 0xc9a24a, ground: 0x6e6a60 },
  wikingowie: { wall: 0x7a5232, wallD: 0x4e3420, roof: 0x5a4a3a, roof2: 0x4a3c2e, wood: 0x7a5232, trim: 0xb8b0a0, ground: 0x7a6e50 },
};

/** Dach wieży w stylu frakcji (y: wierzch ściany, r: promień wieży). */
function towerRoof(g: THREE.Group, fac: Fac, x: number, y: number, z: number, r: number, P: Pal, tier: number) {
  const roof = flat(P.roof, 0.9), roof2 = flat(P.roof2, 0.9);
  if (fac === 'europa') { g.add(cone(r * 1.25, r * 2.4, roof, x, y + r * 1.2, z)); if (tier >= 2) g.add(blob(0.07, 0.07, 0.07, flat(P.trim, 0.3, 0.7), x, y + r * 2.5, z)); }
  else if (fac === 'azja') {
    // dwie kondygnacje dachu z wywiniętymi okapami
    for (let k = 0; k < 2; k++) { const rr = r * (1.55 - k * 0.45), yy = y + k * r * 0.75; g.add(cone(rr, r * 0.55, roof, x, yy + r * 0.27, z, 4)); g.add(box(rr * 1.45, 0.03, rr * 1.45, roof2, x, yy + 0.02, z)); }
    g.add(cyl(0.012, 0.012, r * 0.8, flat(P.trim, 0.3, 0.7), x, y + r * 1.75, z, 6));
  } else if (fac === 'arabia') { g.add(dome(r * 1.05, roof, x, y, z, 1.25)); g.add(cyl(r * 1.08, r * 1.08, 0.05, roof2, x, y + 0.02, z)); g.add(cone(0.03, 0.16, flat(P.trim, 0.3, 0.7), x, y + r * 1.4, z, 6)); }
  else if (fac === 'natura') { g.add(blob(r * 2.6, r * 1.8, r * 2.6, roof, x, y + r * 0.6, z)); g.add(blob(r * 1.7, r * 1.3, r * 1.7, roof2, x + r * 0.3, y + r * 1.3, z + r * 0.2)); }
  else if (fac === 'krasnoludy') { crenels(g, x - r, z + r, x + r, z + r, y, flat(P.wall), 0.12, 0.08); crenels(g, x + r, z - r, x + r, z + r, y, flat(P.wall), 0.12, 0.08); g.add(cyl(r * 0.45, r * 0.35, 0.12, flat(0x3a3734), x, y + 0.06, z)); g.add(cone(r * 0.35, 0.22, glow(0xffa030, 0xff6a00), x, y + 0.22, z, 6)); }
  else { g.add(cone(r * 1.3, r * 2.0, roof, x, y + r, z, 4)); }
}

/** Płachta w barwie drużyny zwisająca z lica budynku (+x albo +z), żeby siedzibę Korony było widać z daleka. */
function drape(g: THREE.Group, x: number, y: number, z: number, w: number, h: number, faceX: boolean) {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), RED()); (p.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  p.position.set(x, y - h / 2, z); if (faceX) p.rotation.y = Math.PI / 2; g.add(p);
  const tip = new THREE.Shape(); tip.moveTo(-w / 2, 0); tip.lineTo(w / 2, 0); tip.lineTo(0, -w * 0.45); tip.closePath();
  const t = new THREE.Mesh(new THREE.ShapeGeometry(tip), RED()); (t.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  t.position.set(x, y - h, z); if (faceX) t.rotation.y = Math.PI / 2; g.add(t);
  const rod = box(faceX ? 0.03 : w + 0.08, 0.03, faceX ? w + 0.08 : 0.03, flat(0xc9a24a, 0.3, 0.7), x, y + 0.01, z); g.add(rod);
}

/** Wieża narożna: okrągła albo kwadratowa, w stylu frakcji. */
function tower(g: THREE.Group, fac: Fac, x: number, z: number, h: number, r: number, P: Pal, tier: number) {
  const wall = flat(P.wall), wallD = flat(P.wallD);
  if (fac === 'natura') {
    // drzewo-strażnica: pień z korzeniami i koroną
    g.add(cyl(r * 0.55, r * 0.8, h, wall, x, h / 2, z, 8));
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; const rt = box(0.06, 0.12, r * 0.9, wallD, x + Math.cos(a) * r * 0.7, 0.05, z + Math.sin(a) * r * 0.7); rt.rotation.y = -a; g.add(rt); }
  } else if (fac === 'krasnoludy' || fac === 'wikingowie' || fac === 'azja') {
    g.add(box(r * 1.8, h, r * 1.8, fac === 'azja' ? flat(P.wallD) : wall, x, h / 2, z));
    if (fac === 'krasnoludy') g.add(box(r * 2, 0.08, r * 2, wallD, x, h - 0.04, z));
    if (fac === 'azja') g.add(box(r * 1.6, h * 0.5, r * 1.6, flat(P.wall), x, h * 0.75, z));
    if (fac === 'wikingowie') for (let i = 0; i < 4; i++) g.add(box(r * 1.84, 0.02, r * 1.84, wallD, x, 0.15 + i * h / 4, z));
  } else {
    g.add(cyl(r, r * 1.08, h, wall, x, h / 2, z));
    g.add(cyl(r * 1.08, r * 1.08, 0.05, wallD, x, h - 0.03, z));
  }
  towerRoof(g, fac, x, h, z, r, P, tier);
}

/**
 * Zamek 3×3. tier 0: gród (Osada, Gród), tier 1: zamek (Księstwo, Królestwo), tier 2: siedziba Korony.
 * Każda frakcja ma własną bryłę, ale te same elementy: dwór lub donżon, brama od strony widza i chorągwie drużyny.
 */
export function makeCastle(fac: Fac, tier: number): THREE.Group {
  const g = new THREE.Group(), P = PAL[fac], c = 1.5;
  const wall = flat(P.wall), wallD = flat(P.wallD), wood = flat(P.wood), woodD = flat(0x4a3220), trim = flat(P.trim, 0.3, 0.7);
  g.add(box(2.92, 0.06, 2.92, flat(P.ground, 1), c, 0.03, c));
  // ---- obwód: częstokół (gród) albo mur z wieżami ----
  const lo = 0.16, hi = 2.84;
  if (tier === 0 || fac === 'wikingowie' || fac === 'natura') {
    const mat = fac === 'natura' ? flat(0x5a4028) : woodD, h = tier === 0 ? 0.5 : 0.62;
    if (fac === 'wikingowie' && tier > 0) for (const [x0, z0, x1, z1] of [[lo, lo, hi, lo], [lo, lo, lo, hi], [hi, lo, hi, hi], [lo, hi, hi, hi]]) g.add(box(Math.abs(x1 - x0) + 0.12, 0.18, Math.abs(z1 - z0) + 0.12, flat(0x8d877c), (x0 + x1) / 2, 0.09, (z0 + z1) / 2));
    palisade(g, lo, lo, hi, lo, h, mat); palisade(g, lo, lo, lo, hi, h, mat);
    palisade(g, hi, lo, hi, hi, h, mat, [0.36, 0.64]); palisade(g, lo, hi, hi, hi, h, mat, [0.36, 0.64]);
    if (fac === 'natura') for (const [x, z] of [[lo, hi], [hi, lo], [hi, hi], [lo, lo]]) g.add(blob(0.42, 0.34, 0.42, flat(P.roof2, 0.95), x, h + 0.05, z)); // żywopłot z liści na narożach
    if (fac === 'wikingowie') for (let i = 0; i < 4; i++) { const sh = cyl(0.11, 0.11, 0.03, i % 2 ? RED() : flat(0xd8cfb8), lo + 0.45 + i * 0.32, h * 0.55, hi + 0.04, 10); sh.rotation.x = Math.PI / 2; g.add(sh); }
    // wieżyczka bramy z bali
    for (const [x, z] of [[hi, c - 0.42], [hi, c + 0.42], [c - 0.42, hi], [c + 0.42, hi]]) { g.add(box(0.16, h + 0.35, 0.16, woodD, x, (h + 0.35) / 2, z)); }
    if (tier > 0) for (const [x, z] of [[lo, lo], [hi, lo], [lo, hi], [hi, hi]].slice(0, tier === 2 ? 4 : 2)) tower(g, fac, x, z, 1.05 + tier * 0.2, 0.2, P, tier);
  } else {
    const h = tier === 2 ? 0.72 : 0.6, t = 0.16;
    g.add(box(hi - lo, h, t, wall, c, h / 2, lo)); g.add(box(t, h, hi - lo, wall, lo, h / 2, c));
    for (const [x0, z0, x1, z1] of [[lo, lo, hi, lo], [lo, lo, lo, hi]]) crenels(g, x0, z0, x1, z1, h, wall);
    // przód: mur z bramą (dwa odcinki i łuk)
    for (const s of [-1, 1]) {
      g.add(box(t, h, 0.95, wall, hi, h / 2, c + s * 0.95)); g.add(box(0.95, h, t, wall, c + s * 0.95, h / 2, hi));
      crenels(g, hi, c + s * 0.5, hi, c + s * 1.4, h, wall); crenels(g, c + s * 0.5, hi, c + s * 1.4, hi, h, wall);
    }
    g.add(box(t + 0.04, 0.18, 0.5, wallD, hi, h - 0.09, c)); g.add(box(0.5, 0.18, t + 0.04, wallD, c, h - 0.09, hi));
    if (fac === 'arabia') for (const [x0, z0, x1, z1] of [[lo, lo, hi, lo], [lo, lo, lo, hi]]) { const L = Math.hypot(x1 - x0, z1 - z0); for (let i = 1; i < 8; i++) { const tt = i / 8; g.add(cone(0.06, 0.12, wall, x0 + (x1 - x0) * tt, h + 0.06, z0 + (z1 - z0) * tt, 4)); } void L; }
    const corners: [number, number][] = tier === 2 ? [[lo, lo], [hi, lo], [lo, hi], [hi, hi]] : [[lo, lo], [hi, lo], [lo, hi]];
    for (const [x, z] of corners) tower(g, fac, x, z, h + (fac === 'arabia' ? 0.75 : 0.5) + tier * 0.15, fac === 'arabia' ? 0.13 : fac === 'krasnoludy' ? 0.24 : 0.2, P, tier);
    // wrota
    g.add(box(0.03, h * 0.6, 0.34, woodD, hi + 0.085, h * 0.3, c)); g.add(box(0.34, h * 0.6, 0.03, woodD, c, h * 0.3, hi + 0.085));
  }
  // ---- siedziba w środku ----
  const k = tier === 0 ? 0.9 : tier === 1 ? 1.1 : 1.25, kh = tier === 0 ? 0.7 : tier === 1 ? 1.15 : 1.5, kx = c - 0.15, kz = c - 0.15;
  if (fac === 'europa') {
    if (tier === 0) { g.add(box(k * 1.2, kh, k, wood, kx, kh / 2, kz)); for (let i = 0; i < 5; i++) g.add(box(k * 1.22, 0.02, k + 0.02, woodD, kx, 0.12 + i * 0.13, kz)); gable(g, k * 1.3, k, kh, kx, kz, flat(P.roof, 0.9), flat(P.roof2, 0.9)); }
    else {
      g.add(box(k, kh, k, wall, kx, kh / 2, kz)); crenels(g, kx - k / 2, kz + k / 2, kx + k / 2, kz + k / 2, kh, wall, 0.15); crenels(g, kx + k / 2, kz - k / 2, kx + k / 2, kz + k / 2, kh, wall, 0.15);
      tower(g, fac, kx - k / 2 + 0.05, kz - k / 2 + 0.05, kh + 0.55 + tier * 0.25, 0.22, P, tier);
      g.add(cone(k * 0.42, 0.6, flat(P.roof, 0.9), kx + 0.15, kh + 0.3, kz + 0.15, 4));
    }
  } else if (fac === 'azja') {
    const floors = tier + 1;
    g.add(box(k * 1.1, 0.12, k * 1.1, wallD, kx, 0.06, kz));
    for (let f = 0; f < floors; f++) {
      const s = k * (1 - f * 0.18), y = 0.12 + f * 0.5;
      g.add(box(s * 0.82, 0.38, s * 0.82, flat(P.wall), kx, y + 0.19, kz));
      for (const [px, pz] of [[1, 1], [1, -1], [-1, 1]]) g.add(box(0.05, 0.38, 0.05, flat(P.wood), kx + px * s * 0.42, y + 0.19, kz + pz * s * 0.42));
      g.add(cone(s * 0.95, 0.24, flat(P.roof, 0.9), kx, y + 0.5, kz, 4)); g.add(box(s * 1.36, 0.03, s * 1.36, flat(P.roof2), kx, y + 0.39, kz));
    }
    g.add(cyl(0.015, 0.015, 0.4, trim, kx, 0.12 + floors * 0.5 + 0.3, kz, 6));
  } else if (fac === 'arabia') {
    const s = k * 0.95, hh = kh * 0.8;
    g.add(box(s, hh, s, wall, kx, hh / 2, kz));
    for (const sd of [[1, 0], [0, 1]]) for (let i = -1; i <= 1; i++) g.add(box(sd[0] ? 0.03 : 0.12, 0.22, sd[0] ? 0.12 : 0.03, flat(0x3a2a1a), kx + (sd[0] ? s / 2 + 0.01 : i * 0.28), hh * 0.55, kz + (sd[1] ? s / 2 + 0.01 : i * 0.28)));
    g.add(cyl(s * 0.36, s * 0.38, 0.12, wallD, kx, hh + 0.06, kz));
    g.add(dome(s * 0.37, flat(P.roof2, 0.6), kx, hh + 0.12, kz, 1.2)); g.add(cone(0.035, 0.2, trim, kx, hh + 0.12 + s * 0.45, kz, 6));
    if (tier > 0) { g.add(cyl(0.06, 0.07, kh + 0.9, wall, kx + s / 2 + 0.15, (kh + 0.9) / 2, kz - s / 2), cyl(0.09, 0.09, 0.06, wallD, kx + s / 2 + 0.15, kh + 0.55, kz - s / 2)); g.add(dome(0.08, flat(P.roof2, 0.6), kx + s / 2 + 0.15, kh + 0.9, kz - s / 2, 1.3)); }
  } else if (fac === 'natura') {
    // dom w pradawnym drzewie: gruby pień z drzwiami i ogromna korona
    const r = 0.32 + tier * 0.08, th = 0.9 + tier * 0.45;
    g.add(cyl(r * 0.8, r * 1.15, th, wall, kx, th / 2, kz, 10));
    for (let i = 0; i < 5; i++) { const a = i * 1.25; const rt = box(0.09, 0.14, r * 1.3, wallD, kx + Math.cos(a) * r, 0.07, kz + Math.sin(a) * r); rt.rotation.y = -a; g.add(rt); }
    g.add(box(0.2, 0.32, 0.03, flat(0x2a1a0e), kx + 0.12, 0.2, kz + r * 0.98));
    g.add(blob(0.12, 0.12, 0.03, glow(0xf6e08a, 0xb08a20), kx - 0.1, th * 0.6, kz + r * 0.85));
    const cr = 1.0 + tier * 0.3;
    g.add(blob(cr * 1.3, cr * 0.75, cr * 1.3, flat(P.roof, 0.95), kx, th + cr * 0.2, kz));
    g.add(blob(cr * 0.9, cr * 0.6, cr * 0.9, flat(P.roof2, 0.95), kx + 0.25, th + cr * 0.5, kz + 0.2));
    g.add(blob(cr * 0.7, cr * 0.5, cr * 0.7, flat(P.roof2, 0.95), kx - 0.3, th + cr * 0.45, kz - 0.25));
    if (tier >= 2) for (const [x, z] of [[0.4, 0.4], [-0.45, 0.2], [0.1, -0.5]]) g.add(blob(0.09, 0.09, 0.09, glow(0xffe680, 0xc0a020), kx + x, th + 0.15, kz + z));
  } else if (fac === 'krasnoludy') {
    // brama w zboczu: stopniowana kamienna góra z wielkimi wrotami i złotym obramieniem
    const steps = 2 + tier;
    for (let s = 0; s < steps; s++) { const w = k * (1.25 - s * 0.22), h = 0.36; g.add(box(w, h, w, s % 2 ? wallD : wall, kx, h / 2 + s * h, kz)); }
    const top = steps * 0.36;
    g.add(box(0.5, 0.56, 0.05, flat(0x2e2a26), kx + 0.05, 0.28, kz + k * 0.625 + 0.01));
    g.add(box(0.6, 0.06, 0.07, trim, kx + 0.05, 0.6, kz + k * 0.625 + 0.02)); for (const s of [-1, 1]) g.add(box(0.06, 0.58, 0.07, trim, kx + 0.05 + s * 0.29, 0.29, kz + k * 0.625 + 0.02));
    g.add(cyl(0.14, 0.1, 0.1, flat(0x3a3734), kx, top + 0.05, kz)); g.add(cone(0.12, 0.26, glow(0xffa030, 0xff6a00), kx, top + 0.23, kz, 6));
  } else {
    // wikingowie: długi dom z wygiętym dachem i smoczymi łbami na szczytach
    const L = k * 1.55, D = k * 0.75, hh = 0.42 + tier * 0.08;
    g.add(box(L, hh, D, wood, kx, hh / 2, kz)); for (let i = 0; i < 4; i++) g.add(box(L + 0.02, 0.02, D + 0.02, woodD, kx, 0.08 + i * hh / 4, kz));
    gable(g, L + 0.15, D + 0.2, hh, kx, kz, flat(tier >= 1 ? 0x5d7a3a : P.roof, 0.95), flat(tier >= 1 ? 0x4c6630 : P.roof2, 0.95), 0.95);
    const ridge = hh + Math.tan(0.95) * (D + 0.2) / 2;
    for (const s of [-1, 1]) { const nk = box(0.05, 0.3, 0.05, woodD, kx + s * (L / 2 + 0.06), ridge + 0.08, kz); nk.rotation.z = -s * 0.5; g.add(nk); g.add(blob(0.1, 0.07, 0.06, woodD, kx + s * (L / 2 + 0.16), ridge + 0.2, kz)); }
    g.add(box(0.22, 0.3, 0.03, flat(0x2e1d10), kx + 0.1, 0.15, kz + D / 2 + 0.01));
    if (tier === 2) for (let i = 0; i < 3; i++) { const sh = cyl(0.1, 0.1, 0.03, i === 1 ? trim : RED(), kx - 0.35 + i * 0.35, hh * 0.6, kz + D / 2 + 0.03, 10); sh.rotation.x = Math.PI / 2; g.add(sh); }
  }
  // ---- chorągwie drużyny: na siedzibie i (od zamku) przy bramie; Korona: złote zwieńczenia ----
  const keepTop = fac === 'natura' ? 0.9 + tier * 0.45 + (1 + tier * 0.3) * 0.9 : fac === 'krasnoludy' ? (2 + tier) * 0.36 + 0.3 : fac === 'azja' ? 0.12 + (tier + 1) * 0.5 + 0.2 : fac === 'europa' && tier > 0 ? kh : kh + 0.35;
  banner(g, kx + 0.05, keepTop, kz - 0.05, 0.6 + tier * 0.15, 0.28 + tier * 0.04);
  if (tier >= 1) { banner(g, hi + 0.02, 0.5, c - 0.5, 0.75); banner(g, c - 0.5, 0.5, hi + 0.02, 0.75); }
  if (tier >= 2) {
    // płachty drużyny na licach siedziby: wyraźny skok między zamkiem a siedzibą Korony
    const off: Partial<Record<Fac, [number, number, number]>> = {
      europa: [k / 2 + 0.012, kh - 0.12, 0.3], azja: [k * 0.41 + 0.012, 0.95, 0.24], arabia: [k * 0.475 + 0.012, kh * 0.78, 0.26],
      krasnoludy: [k * 0.405 + 0.012, 1.08, 0.2], wikingowie: [k * 0.375 + 0.012, 0.5, 0.2],
    };
    const o = off[fac];
    if (o) {
      for (const s of [-1, 1]) {
        if (fac !== 'wikingowie') drape(g, kx + o[0], o[1], kz + s * o[2], 0.18, o[1] * 0.55, true);
        drape(g, kx + s * o[2], o[1], kz + (fac === 'wikingowie' ? k * 0.375 + 0.012 : o[0]), 0.18, o[1] * 0.55, false);
      }
    } else for (const [x, z] of [[0.55, 0.2], [-0.2, 0.55]]) banner(g, kx + x, 1.6, kz + z, 0.9, 0.34);
    // korona nad bramą i złote tarcze
    const cr = new THREE.Group(); cr.position.set(hi + 0.04, 0.95, c + 0.02);
    cr.add(cyl(0.12, 0.11, 0.07, trim, 0, 0, 0, 10)); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; cr.add(cone(0.025, 0.08, trim, Math.cos(a) * 0.1, 0.07, Math.sin(a) * 0.1, 4)); }
    g.add(cr); banner(g, lo + 0.1, 0.9, hi - 0.1, 0.7); banner(g, hi - 0.1, 0.9, lo + 0.1, 0.7);
  }
  return g;
}

/** Dom 2×2: tier 0 chałupa pod strzechą, tier 2 dom murowany z piętrem i dachówką (tier 1 to model KayKit). */
export function makeHouse(tier: number): THREE.Group {
  const g = new THREE.Group(), c = 1;
  if (tier === 0) {
    const log = flat(0x80573a), logD = flat(0x5a3b22), straw = flat(0xcfae62, 1), strawD = flat(0xa98a44, 1);
    g.add(box(1.25, 0.46, 0.95, log, c, 0.23, c)); for (let i = 0; i < 4; i++) g.add(box(1.27, 0.022, 0.97, logD, c, 0.06 + i * 0.12, c));
    g.add(box(0.24, 0.32, 0.03, flat(0x2e1d10), c + 0.2, 0.16, c + 0.49));
    gable(g, 1.45, 1.05, 0.46, c, c, straw, strawD, 0.85);
    g.add(box(0.12, 0.3, 0.12, flat(0x8d877c), c - 0.4, 0.95, c - 0.15));
    for (let i = 0; i < 3; i++) g.add(box(0.45, 0.08, 0.08, flat(0x9a7048), c + 0.55, 0.05 + i * 0.08, c + 0.62));
    // barwa drużyny: płachta na płocie
    g.add(box(0.03, 0.3, 0.03, logD, c - 0.62, 0.15, c + 0.66)); g.add(box(0.22, 0.14, 0.02, RED(), c - 0.5, 0.22, c + 0.66));
    return g;
  }
  if (tier === 1) {
    // dom z bali na kamiennej podmurówce, gontowy dach w barwie drużyny, ganek i stos drewna
    const log = flat(0x8a5f3a), logD = flat(0x5a3b22), stone = flat(0x8d877c), sh = flat(0xff1a1a, 0.9), shD = flat(0xd01515, 0.9);
    g.add(box(1.32, 0.12, 1.02, stone, c, 0.06, c));
    g.add(box(1.28, 0.5, 0.98, log, c, 0.37, c)); for (let i = 0; i < 4; i++) g.add(box(1.3, 0.022, 1.0, logD, c, 0.18 + i * 0.12, c));
    g.add(box(0.24, 0.34, 0.03, flat(0x2e1d10), c + 0.25, 0.29, c + 0.5));
    g.add(box(0.16, 0.14, 0.03, glow(0xf6d68a, 0x6a4a10), c - 0.3, 0.42, c + 0.5));
    gable(g, 1.5, 1.15, 0.62, c, c, sh, shD, 0.78);
    g.add(box(0.13, 0.42, 0.13, stone, c - 0.42, 1.05, c - 0.2));
    for (const x of [0.06, 0.44]) g.add(box(0.04, 0.3, 0.04, logD, c + x, 0.27, c + 0.7));
    const pr = box(0.52, 0.03, 0.26, shD, c + 0.25, 0.44, c + 0.62); pr.rotation.x = 0.25; g.add(pr);
    for (let i = 0; i < 3; i++) g.add(box(0.08, 0.08, 0.36, flat(0x9a7048), c + 0.72, 0.05 + i * 0.08, c - 0.1 + (i % 2) * 0.02));
    return g;
  }
  const wall = flat(0xe4dccb), beam = flat(0x5a3b22), stone = flat(0x8d877c), tile = flat(0xff1a1a, 0.9), tileD = flat(0xd01515, 0.9);
  g.add(box(1.35, 0.42, 1.05, stone, c, 0.21, c));
  g.add(box(1.4, 0.48, 1.1, wall, c, 0.66, c));
  for (const x of [-0.69, 0, 0.69]) g.add(box(0.05, 0.48, 1.12, beam, c + x, 0.66, c));
  for (const z of [-0.54, 0.54]) { const d = box(1.42, 0.05, 0.05, beam, c, 0.66, c + z); d.rotation.z = 0.32; g.add(d); }
  g.add(box(0.26, 0.34, 0.03, flat(0x2e1d10), c + 0.25, 0.17, c + 0.53));
  for (const x of [-0.35, 0.35]) g.add(box(0.16, 0.16, 0.03, glow(0xf6d68a, 0x6a4a10), c + x, 0.68, c + 0.56));
  gable(g, 1.6, 1.2, 0.9, c, c, tile, tileD, 0.8);
  g.add(box(0.14, 0.4, 0.14, stone, c + 0.45, 1.35, c - 0.2));
  return g;
}

/** Świątynia 2×2 według frakcji (Europejczycy zostają przy gontynie). */
export function makeTemple(fac: Fac): THREE.Group {
  const g = new THREE.Group(), c = 1, P = PAL[fac], trim = flat(P.trim, 0.3, 0.7);
  g.add(box(1.9, 0.06, 1.9, flat(P.ground, 1), c, 0.03, c));
  if (fac === 'azja') {
    g.add(box(1.2, 0.14, 1.2, flat(0x8f8a80), c, 0.07, c));
    for (let f = 0; f < 3; f++) { const s = 0.85 - f * 0.18, y = 0.14 + f * 0.42; g.add(box(s * 0.8, 0.3, s * 0.8, flat(P.wall), c, y + 0.15, c)); g.add(cone(s * 0.92, 0.22, flat(P.roof, 0.9), c, y + 0.4, c, 4)); g.add(box(s * 1.3, 0.03, s * 1.3, flat(P.roof2), c, y + 0.3, c)); }
    g.add(cyl(0.012, 0.012, 0.45, trim, c, 1.6, c, 6));
    // brama torii przed świątynią
    const tor = flat(0x6a3a30);
    for (const s of [-1, 1]) g.add(cyl(0.035, 0.035, 0.62, tor, c + 0.75, 0.31, c + 0.15 + s * 0.3, 8));
    g.add(box(0.07, 0.06, 0.82, flat(0x2c323c), c + 0.75, 0.66, c + 0.15)); g.add(box(0.05, 0.04, 0.68, tor, c + 0.75, 0.55, c + 0.15));
    banner(g, c - 0.7, 0.05, c + 0.7, 0.75);
  } else if (fac === 'arabia') {
    g.add(box(1.2, 0.6, 1.2, flat(P.wall), c, 0.3, c));
    for (const [x, z] of [[0.61, 0], [0, 0.61]]) g.add(box(x ? 0.03 : 0.3, 0.42, x ? 0.3 : 0.03, flat(0x3a2a1a), c + x, 0.24, c + z));
    g.add(cyl(0.42, 0.44, 0.1, flat(P.wallD), c, 0.65, c)); g.add(dome(0.42, flat(P.roof2, 0.6), c, 0.7, c, 1.25)); g.add(cone(0.03, 0.2, trim, c, 1.3, c, 6));
    g.add(cyl(0.07, 0.08, 1.4, flat(P.wall), c - 0.68, 0.7, c - 0.68)); g.add(cyl(0.1, 0.1, 0.05, flat(P.wallD), c - 0.68, 1.15, c - 0.68)); g.add(dome(0.085, flat(P.roof2, 0.6), c - 0.68, 1.4, c - 0.68, 1.3));
    banner(g, c + 0.72, 0.05, c + 0.72, 0.7);
  } else if (fac === 'natura') {
    // kamienny krąg: wysokie głazy z nadprożami, ołtarz ze światłem w środku i dwie młode brzozy
    const st = flat(0x9a988a), stD = flat(0x7a786c);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2, h = 0.62 + (i % 2) * 0.12; const m = box(0.16, h, 0.11, i % 3 ? st : stD, c + Math.cos(a) * 0.72, h / 2, c + Math.sin(a) * 0.72); m.rotation.y = -a; g.add(m); }
    for (const a of [0.2 + Math.PI / 8 * 1, 0.2 + Math.PI / 8 * 9]) { const l = box(0.12, 0.08, 0.5, stD, c + Math.cos(a) * 0.72, 0.78, c + Math.sin(a) * 0.72); l.rotation.y = -a; g.add(l); }
    g.add(box(0.36, 0.2, 0.26, flat(0x77736c), c, 0.1, c)); g.add(blob(0.16, 0.16, 0.16, glow(0xffe680, 0xc0a020), c, 0.3, c));
    for (const [x, z] of [[-0.75, 0.6], [0.7, -0.7]]) { g.add(cyl(0.025, 0.035, 0.6, flat(0xe8e4d8), c + x, 0.3, c + z, 6)); g.add(blob(0.3, 0.36, 0.3, flat(P.roof2, 0.95), c + x, 0.72, c + z)); }
    banner(g, c - 0.75, 0.05, c + 0.65, 0.7);
  } else if (fac === 'krasnoludy') {
    // kamienna kaplica przodków z runami i ogniem przed wrotami
    g.add(box(1.3, 0.75, 1.1, flat(P.wall), c, 0.375, c)); g.add(box(1.4, 0.08, 1.2, flat(P.wallD), c, 0.79, c));
    g.add(box(1.0, 0.3, 0.8, flat(P.wall), c, 0.98, c)); g.add(cone(0.55, 0.35, flat(P.roof), c, 1.3, c, 4));
    g.add(box(0.36, 0.5, 0.04, flat(0x2e2a26), c + 0.1, 0.25, c + 0.56)); g.add(box(0.44, 0.05, 0.06, trim, c + 0.1, 0.52, c + 0.57));
    for (const [x, z] of [[0.75, 0.55], [-0.6, 0.72]]) { const st = box(0.14, 0.5, 0.1, flat(0x6f6b66), c + x, 0.25, c + z); g.add(st); g.add(box(0.06, 0.18, 0.01, glow(0x8fd8ff, 0x2a7aff), c + x, 0.3, c + z + 0.055)); }
    g.add(cyl(0.12, 0.09, 0.1, flat(0x3a3734), c + 0.75, 0.05, c - 0.3)); g.add(cone(0.1, 0.22, glow(0xffa030, 0xff6a00), c + 0.75, 0.21, c - 0.3, 6));
    banner(g, c - 0.72, 0.05, c - 0.5, 0.75);
  } else {
    // wikingowie: drewniany hof z piętrowym dachem i smoczymi łbami
    const wood = flat(P.wood), woodD = flat(0x4e3420), roof = flat(0x4a3c2e, 0.95), roof2 = flat(0x3a2e22, 0.95);
    g.add(box(1.0, 0.45, 0.85, wood, c, 0.225, c)); for (let i = 0; i < 3; i++) g.add(box(1.02, 0.02, 0.87, woodD, c, 0.08 + i * 0.14, c));
    g.add(cone(0.85, 0.42, roof, c, 0.66, c, 4)); g.add(box(0.5, 0.26, 0.45, wood, c, 0.98, c)); g.add(cone(0.48, 0.42, roof2, c, 1.32, c, 4));
    for (const [x, z] of [[0.62, 0.55], [-0.62, 0.55], [0.62, -0.55]]) { const nk = box(0.04, 0.22, 0.04, woodD, c + x, 0.62, c + z); g.add(nk); g.add(blob(0.08, 0.06, 0.05, woodD, c + x * 1.08, 0.75, c + z * 1.08)); }
    g.add(box(0.2, 0.3, 0.03, flat(0x2e1d10), c + 0.15, 0.15, c + 0.43));
    banner(g, c + 0.75, 0.05, c + 0.72, 0.72);
  }
  return g;
}

/** Koszary 3×3: długi budynek z bali, plac ćwiczeń z kukłami, stojak z bronią i chorągiew. */
export function makeKoszary(): THREE.Group {
  const g = new THREE.Group(), wood = flat(0x7a5232), woodD = flat(0x4e3420), stone = flat(0x8d877c), roof = flat(0x5e4a38, 0.95), roof2 = flat(0x4c3c2c, 0.95), metal = flat(0xb0b4ba, 0.4, 0.6);
  g.add(box(2.92, 0.06, 2.92, flat(0x8a7a5c, 1), 1.5, 0.03, 1.5));
  g.add(box(2.6, 0.05, 1.3, flat(0x9c8a64, 1), 1.5, 0.065, 2.2));
  // długi budynek z tyłu: kamienna podmurówka, bale, dach dwuspadowy
  g.add(box(2.4, 0.18, 1.0, stone, 1.4, 0.09, 0.85));
  g.add(box(2.3, 0.5, 0.9, wood, 1.4, 0.43, 0.85)); for (let i = 0; i < 4; i++) g.add(box(2.32, 0.02, 0.92, woodD, 1.4, 0.24 + i * 0.12, 0.85));
  gable(g, 2.5, 1.1, 0.68, 1.4, 0.85, roof, roof2, 0.7);
  for (const x of [0.75, 1.4, 2.05]) g.add(box(0.22, 0.32, 0.03, flat(0x2e1d10), x, 0.34, 1.31));
  g.add(box(0.12, 0.35, 0.12, stone, 2.3, 1.2, 0.7));
  // tarcze drużyny na ścianie
  for (const x of [1.08, 1.72]) { const sh = cyl(0.11, 0.11, 0.03, RED(), x, 0.48, 1.32, 10); sh.rotation.x = Math.PI / 2; g.add(sh); g.add(blob(0.04, 0.04, 0.02, metal, x, 0.48, 1.345)); }
  // kukły do ćwiczeń i stojak z włóczniami
  for (const [x, z] of [[0.75, 2.1], [1.35, 2.35]]) {
    g.add(cyl(0.025, 0.025, 0.55, woodD, x, 0.3, z, 6)); g.add(box(0.36, 0.04, 0.04, woodD, x, 0.45, z));
    g.add(blob(0.18, 0.28, 0.14, flat(0xc9a45a, 1), x, 0.4, z)); g.add(blob(0.11, 0.11, 0.11, flat(0xc9a45a, 1), x, 0.62, z));
  }
  g.add(box(0.06, 0.5, 0.06, woodD, 2.1, 0.25, 2.0), box(0.06, 0.5, 0.06, woodD, 2.6, 0.25, 2.0), box(0.56, 0.05, 0.06, woodD, 2.35, 0.42, 2.0));
  for (let i = 0; i < 4; i++) { const sp = cyl(0.012, 0.012, 0.75, woodD, 2.17 + i * 0.12, 0.4, 2.05, 5); sp.rotation.x = -0.15; g.add(sp); g.add(cone(0.025, 0.08, metal, 2.17 + i * 0.12, 0.79, 2.0, 4)); }
  // tarcza strzelnicza
  const tg = cyl(0.18, 0.18, 0.04, flat(0xe0d6c0), 2.35, 0.32, 2.65, 14); tg.rotation.x = Math.PI / 2 - 0.25; g.add(tg);
  const tc = cyl(0.07, 0.07, 0.045, RED(), 2.35, 0.32, 2.66, 12); tc.rotation.x = Math.PI / 2 - 0.25; g.add(tc);
  // płot wokół placu
  for (let i = 0; i < 9; i++) g.add(box(0.05, 0.26, 0.05, woodD, 0.2 + i * 0.33, 0.13, 2.88));
  g.add(box(2.7, 0.04, 0.04, wood, 1.5, 0.2, 2.88));
  banner(g, 2.75, 0.05, 1.45, 1.0, 0.34);
  return g;
}

/** Akademia wojenna 3×3 (0.60): jasny, tynkowany gmach z łupkowym dachem i wieżą z zegarem, przed nim piaszczysta
 *  arena do pojedynków ze stojakiem broni; celowo inna niż szary zamek i drewniane koszary. */
export function makeAkademia(): THREE.Group {
  const g = new THREE.Group(), wall = flat(0xe8dcc0), wallD = flat(0xc9b896), stone = flat(0x9a9284), roof = flat(0x55606a, 0.9), roof2 = flat(0x434c55, 0.9);
  const woodD = flat(0x4e3420), metal = flat(0xb0b4ba, 0.4, 0.6), win = flat(0x2a2a3a, 0.5), sand = flat(0xd8c08a, 1);
  g.add(box(2.92, 0.06, 2.92, flat(0x8f8a6a, 1), 1.5, 0.03, 1.5));
  // gmach z tyłu (x 0.2–2.1): kamienna podmurówka, dwie kondygnacje, gzyms, dach dwuspadowy; wieża stoi osobno obok,
  // żeby dach nie przenikał jej ścian
  g.add(box(1.98, 0.16, 1.15, stone, 1.15, 0.08, 0.8));
  g.add(box(1.9, 0.95, 1.05, wall, 1.15, 0.63, 0.8));
  g.add(box(1.96, 0.05, 1.11, wallD, 1.15, 0.62, 0.8), box(1.96, 0.06, 1.11, wallD, 1.15, 1.1, 0.8));
  gable(g, 2.02, 1.2, 1.13, 1.15, 0.8, roof, roof2, 0.62);
  // okna łukowe w dwóch rzędach i portal
  for (const x of [0.42, 0.78, 1.52, 1.88]) for (const y of [0.4, 0.85]) { g.add(box(0.16, 0.2, 0.03, win, x, y, 1.335)); g.add(cyl(0.08, 0.08, 0.03, win, x, y + 0.1, 1.335, 10).rotateX(Math.PI / 2)); }
  g.add(box(0.36, 0.48, 0.04, flat(0x5a3a20), 1.15, 0.4, 1.34)); g.add(box(0.48, 0.06, 0.08, wallD, 1.15, 0.67, 1.35));
  g.add(box(0.5, 0.06, 0.3, stone, 1.15, 0.09, 1.48));
  // wieża z zegarem obok gmachu (x 2.24–2.76, wolna przestrzeń między nimi), ostry łupkowy dach nad gzymsem
  const TX = 2.5, TZ = 0.75;
  g.add(box(0.6, 0.16, 0.6, stone, TX, 0.08, TZ));
  g.add(box(0.52, 1.75, 0.52, wall, TX, 1.0, TZ), box(0.6, 0.07, 0.6, wallD, TX, 1.9, TZ));
  for (const y of [0.45, 0.95]) { g.add(box(0.13, 0.2, 0.03, win, TX, y, TZ + 0.275)); g.add(box(0.03, 0.2, 0.13, win, TX + 0.275, y, TZ)); }
  const cl = cyl(0.16, 0.16, 0.03, flat(0xf2ead6), TX, 1.55, TZ + 0.275, 14); cl.rotation.x = Math.PI / 2; g.add(cl);
  g.add(box(0.02, 0.12, 0.02, flat(0x222222), TX, 1.58, TZ + 0.295), box(0.1, 0.02, 0.02, flat(0x222222), TX + 0.04, 1.55, TZ + 0.295));
  g.add(cone(0.44, 0.75, roof, TX, 2.31, TZ, 4).rotateY(Math.PI / 4));
  banner(g, TX, 2.62, TZ, 0.45, 0.28);
  // arena: piaszczysty krąg z niskim obramowaniem, dwie kukły, stojak z mieczami i włóczniami
  g.add(cyl(0.78, 0.78, 0.04, sand, 1.25, 0.07, 2.15, 20));
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; g.add(box(0.1, 0.08, 0.06, stone, 1.25 + Math.cos(a) * 0.8, 0.1, 2.15 + Math.sin(a) * 0.8).rotateY(-a)); }
  for (const [x, z] of [[0.95, 2.05], [1.55, 2.3]]) {
    g.add(cyl(0.025, 0.025, 0.55, woodD, x, 0.33, z, 6)); g.add(box(0.36, 0.04, 0.04, woodD, x, 0.48, z));
    g.add(blob(0.18, 0.28, 0.14, flat(0xc9a45a, 1), x, 0.43, z)); g.add(blob(0.11, 0.11, 0.11, flat(0xc9a45a, 1), x, 0.65, z));
  }
  g.add(box(0.06, 0.5, 0.06, woodD, 2.3, 0.25, 1.95), box(0.06, 0.5, 0.06, woodD, 2.75, 0.25, 1.95), box(0.5, 0.05, 0.06, woodD, 2.52, 0.42, 1.95));
  for (let i = 0; i < 3; i++) { const sw = box(0.025, 0.42, 0.012, metal, 2.37 + i * 0.13, 0.33, 2.0); sw.rotation.z = 0.08; g.add(sw); }
  for (let i = 0; i < 2; i++) { const sp = cyl(0.012, 0.012, 0.75, woodD, 2.66 + i * 0.07, 0.4, 2.0, 5); g.add(sp); g.add(cone(0.025, 0.08, metal, 2.66 + i * 0.07, 0.8, 2.0, 4)); }
  // tarcza drużyny nad portalem
  for (const x of [1.15]) { const sh = cyl(0.13, 0.13, 0.04, RED(), x, 0.88, 1.35, 12); sh.rotation.x = Math.PI / 2; g.add(sh); }
  banner(g, 0.3, 0.05, 2.7, 0.9, 0.3);
  return g;
}

/** Okno łukowe na ścianie: prostokąt i półkole szyby, kamienne obramienie; faceX: okno na ścianie +x (inaczej +z). */
function archWindow(g: THREE.Group, x: number, y0: number, z: number, w: number, h: number, faceX: boolean, glass: THREE.Material, frame: THREE.Material) {
  const r = w / 2, rot = faceX ? Math.PI / 2 : 0;
  const pane = box(faceX ? 0.025 : w, h, faceX ? w : 0.025, glass, x, y0 + h / 2, z); g.add(pane);
  const arc = new THREE.Mesh(new THREE.CircleGeometry(r, 12, 0, Math.PI), glass); arc.position.set(x, y0 + h, z); arc.rotation.y = rot; g.add(arc);
  (arc.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  // obramienie: parapet i łuk z kamienia, słupek dzielący szybę
  g.add(box(faceX ? 0.05 : w + 0.08, 0.04, faceX ? w + 0.08 : 0.05, frame, x, y0 - 0.02, z));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.012, 0.022, 4, 12, Math.PI), frame); ring.position.set(x, y0 + h, z); ring.rotation.y = rot; g.add(ring);
  g.add(box(faceX ? 0.03 : 0.018, h + r * 0.8, faceX ? 0.018 : 0.03, frame, x, y0 + (h + r * 0.8) / 2, z));
}

/** Szyld z księgą: wysięgnik z żelaza i tablica w barwie drużyny z otwartą księgą (prostopadle do ściany +z). */
function bookSign(g: THREE.Group, x: number, y: number, z: number) {
  const iron = flat(0x3a3a40, 0.5, 0.6);
  g.add(box(0.025, 0.025, 0.26, iron, x, y, z + 0.13));
  const brace = box(0.015, 0.015, 0.2, iron, x, y - 0.07, z + 0.07); brace.rotation.x = 0.75; g.add(brace);
  for (const dz of [0.1, 0.22]) g.add(box(0.008, 0.06, 0.008, iron, x, y - 0.04, z + dz));
  g.add(box(0.025, 0.16, 0.2, RED(), x, y - 0.15, z + 0.16));
  // otwarta księga na obu stronach tablicy
  const page = flat(0xf2ead6, 0.9);
  for (const sx of [-1, 1]) for (const dz of [-0.04, 0.04]) {
    const p = box(0.006, 0.08, 0.075, page, x + sx * 0.016, y - 0.15, z + 0.16 + dz); p.rotation.x = dz > 0 ? 0.12 : -0.12; g.add(p);
  }
  for (const sx of [-1, 1]) g.add(box(0.008, 0.09, 0.01, flat(0x5a3a20), x + sx * 0.018, y - 0.15, z + 0.16));
}

/**
 * Biblioteka 3×3 (0.63): kamienny gmach z czerwonobrunatnym dachem, duże łukowe okna czytelni, rozeta nad portalem,
 * przez otwarte drzwi widać regały z księgami; szyld z księgą w barwie drużyny, przed wejściem ogród z pulpitem.
 * Uniwersytet (uni): ten sam gmach i dodatkowo wieża z kopułą obserwatorium i sferą armilarną za prawym narożem gmachu,
 * skrzydło z krużgankiem po lewej stronie dziedzińca, trawnik ze studnią. Bryły rozstawione z odstępami: wieża stoi
 * za okapem gmachu (z < 0,4), skrzydło przed jego fasadą (z > 1,75), więc nic nie przenika dachów.
 */
export function makeBiblioteka(uni: boolean): THREE.Group {
  const g = new THREE.Group();
  const wall = flat(0xcfc4a6), wallD = flat(0xa89c80), stone = flat(0x8f887a), roof = flat(0xa0643c, 0.9), roof2 = flat(0x7a5434, 0.9);
  const wood = flat(0x7a5232), woodD = flat(0x4e3420), glass = flat(0x2f3d5a, 0.35, 0.2), dark = flat(0x1e150e, 1), sand = flat(0xd8c08a, 1);
  const bookCols = [0x6e3a1a, 0x2a4a7a, 0x3a5a2a, 0x8a6a2a, 0x5a2a4a, 0xb08a4a];
  g.add(box(2.92, 0.06, 2.92, flat(0x8f8a6a, 1), 1.5, 0.03, 1.5));
  // gmach wzdłuż osi x (x 0,35–2,65, z 0,55–1,55): podmurówka, ściany z ciosu z pasami spoin, gzyms, dach
  const HX = 1.5, HZ = 1.05, FZ = HZ + 0.5;
  g.add(box(2.36, 0.18, 1.08, stone, HX, 0.15, HZ));
  g.add(box(2.3, 1.14, 1.0, wall, HX, 0.63, HZ));
  for (const y of [0.42, 0.62, 0.82, 1.02]) g.add(box(2.31, 0.012, 1.01, wallD, HX, y, HZ));
  for (const x of [0.35, 2.65]) for (const z of [0.55, 1.55]) for (let i = 0; i < 5; i++) g.add(box(0.1, 0.1, 0.1, wallD, x, 0.3 + i * 0.2, z));
  g.add(box(2.38, 0.06, 1.08, stone, HX, 1.19, HZ));
  gable(g, 2.42, 1.16, 1.21, HX, HZ, roof, roof2, 0.8, wall);
  // portal: kamienne węgary i łuk, w głębi regały z księgami, uchylone skrzydła drzwi
  const PY = 0.24, PH = 0.38, PW = 0.36;
  g.add(box(PW, PH, 0.02, dark, HX, PY + PH / 2, FZ + 0.005));
  const inArc = new THREE.Mesh(new THREE.CircleGeometry(PW / 2, 12, 0, Math.PI), dark); inArc.position.set(HX, PY + PH, FZ + 0.012); g.add(inArc);
  for (let s = 0; s < 3; s++) {
    const y = PY + 0.03 + s * 0.12;
    g.add(box(PW - 0.02, 0.012, 0.02, wood, HX, y, FZ + 0.018));
    let x = HX - PW / 2 + 0.02, k = s * 2;
    while (x < HX + PW / 2 - 0.035) {
      const w = 0.022 + ((k * 7) % 3) * 0.006, h = 0.075 + ((k * 5) % 4) * 0.008;
      g.add(box(w, h, 0.02, flat(bookCols[k % bookCols.length], 0.8), x + w / 2, y + 0.006 + h / 2, FZ + 0.02));
      x += w + 0.004; k++;
    }
  }
  for (const sx of [-1, 1]) g.add(box(0.06, PH, 0.06, stone, HX + sx * (PW / 2 + 0.03), PY + PH / 2, FZ + 0.02));
  const pArc = new THREE.Mesh(new THREE.TorusGeometry(PW / 2 + 0.03, 0.035, 5, 14, Math.PI), stone); pArc.position.set(HX, PY + PH, FZ + 0.02); g.add(pArc);
  // schody przed portalem (podmurówka kończy się na z = 1,59)
  g.add(box(0.64, 0.06, 0.3, stone, HX, 0.09, 1.74), box(0.56, 0.06, 0.2, stone, HX, 0.15, 1.69), box(0.48, 0.06, 0.1, stone, HX, 0.21, 1.64));
  // rozeta nad portalem
  const rose = cyl(0.12, 0.12, 0.03, flat(0x3a4a7a, 0.4), HX, 1.0, FZ + 0.01, 16); rose.rotation.x = Math.PI / 2; g.add(rose);
  const roseR = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.016, 5, 20), stone); roseR.position.set(HX, 1.0, FZ + 0.02); g.add(roseR);
  for (let i = 0; i < 4; i++) { const sp = box(0.012, 0.24, 0.01, stone, HX, 1.0, FZ + 0.03); sp.rotation.z = i * Math.PI / 4; g.add(sp); }
  g.add(cyl(0.03, 0.03, 0.02, flat(0xd8b860, 0.4, 0.5), HX, 1.0, FZ + 0.035, 8).rotateX(Math.PI / 2));
  // duże łukowe okna czytelni: fasada (po dwa z każdej strony portalu) i ściana szczytowa od widza (+x)
  for (const x of [0.58, 0.95, 2.05, 2.42]) archWindow(g, x, 0.32, FZ + 0.012, 0.2, 0.5, false, glass, stone);
  for (const z of [0.8, 1.3]) archWindow(g, 2.662, 0.32, z, 0.2, 0.5, true, glass, stone);
  bookSign(g, 1.86, 0.9, FZ);
  // przybudówka skryptorium z tyłu po lewej, dach jednospadowy opada od gmachu, komin
  g.add(box(0.7, 0.6, 0.32, wallD, 0.65, 0.36, 0.36));
  const lean = box(0.78, 0.05, 0.42, roof2, 0.65, 0.73, 0.34); lean.rotation.x = -0.35; g.add(lean);
  g.add(box(0.1, 0.4, 0.1, stone, 0.42, 0.9, 0.3));
  // ogród przed wejściem: ścieżka, stos ksiąg przy schodach
  g.add(box(0.4, 0.02, 1.05, sand, HX, uni ? 0.09 : 0.07, 2.4));
  for (let i = 0; i < 3; i++) { const b = box(0.16, 0.05, 0.12, flat([0x6e3a1a, 0x2a4a7a, 0x3a5a2a][i], 0.8), 1.98, 0.085 + i * 0.05, 1.74); b.rotation.y = i * 0.35 - 0.3; g.add(b); }
  // pulpit z otwartą księgą
  const lect = (x: number, z: number, yaw: number) => {
    const l = new THREE.Group(); l.position.set(x, 0.06, z); l.rotation.y = yaw; g.add(l);
    l.add(box(0.06, 0.35, 0.06, woodD, 0, 0.175, 0), box(0.2, 0.03, 0.16, woodD, 0, 0.015, 0));
    const top = new THREE.Group(); top.position.set(0, 0.37, 0); top.rotation.x = 0.35; l.add(top);
    top.add(box(0.24, 0.03, 0.18, wood, 0, 0, 0));
    for (const sx of [-1, 1]) { const p = box(0.11, 0.01, 0.16, flat(0xf2ead6, 0.9), sx * 0.058, 0.02, 0); p.rotation.z = -sx * 0.08; top.add(p); }
  };
  const bench = (x: number, z: number, yaw: number) => {
    const b = new THREE.Group(); b.position.set(x, 0.06, z); b.rotation.y = yaw; g.add(b);
    b.add(box(0.5, 0.05, 0.14, wood, 0, 0.16, 0));
    for (const sx of [-1, 1]) b.add(box(0.06, 0.14, 0.12, stone, sx * 0.19, 0.07, 0));
  };
  const bush = (x: number, z: number, s = 1) => { g.add(blob(0.24 * s, 0.2 * s, 0.24 * s, flat(0x4f7a3a, 1), x, 0.06 + 0.09 * s, z)); g.add(blob(0.14 * s, 0.12 * s, 0.14 * s, flat(0x5f8a44, 1), x + 0.06 * s, 0.06 + 0.17 * s, z + 0.04 * s)); };
  if (!uni) {
    // Biblioteka: dwa krzewy po bokach ścieżki, pulpit, ławka
    bush(0.9, 2.1); bush(2.15, 2.15);
    lect(2.05, 2.6, -0.5);
    bench(0.85, 2.6, 0.2);
    banner(g, 0.25, 0.05, 2.75, 0.9, 0.3);
    return g;
  }
  // ---- Uniwersytet ----
  // dziedziniec: trawnik (ścieżka nad nim), studnia, krzew i pulpit
  g.add(box(1.75, 0.02, 1.05, flat(0x6f9a4a, 1), 1.95, 0.07, 2.38));
  g.add(cyl(0.15, 0.16, 0.18, stone, 2.25, 0.15, 2.3, 12)); g.add(cyl(0.11, 0.11, 0.02, flat(0x2a4a6a, 0.3), 2.25, 0.235, 2.3, 12));
  for (const sx of [-1, 1]) g.add(box(0.03, 0.32, 0.03, woodD, 2.25 + sx * 0.14, 0.38, 2.3));
  g.add(box(0.32, 0.03, 0.03, woodD, 2.25, 0.54, 2.3));
  bush(2.62, 1.95, 0.8);
  lect(1.95, 2.75, -0.3);
  // skrzydło z krużgankiem po lewej stronie dziedzińca (x 0,3–0,95, z 1,8–2,85; dach wzdłuż z, okap z ≥ 1,74)
  const WX = 0.625, WZ = 2.33, WL = 1.05, WD = 0.65;
  g.add(box(WD + 0.06, 0.12, WL + 0.06, stone, WX, 0.09, WZ));
  g.add(box(WD, 0.78, WL, wall, WX, 0.45, WZ));
  for (const y of [0.4, 0.6]) g.add(box(WD + 0.01, 0.012, WL + 0.01, wallD, WX, y, WZ));
  g.add(box(WD + 0.06, 0.05, WL + 0.06, stone, WX, 0.85, WZ));
  const wr = new THREE.Group(); wr.position.set(WX, 0, WZ); wr.rotation.y = Math.PI / 2; g.add(wr);
  gable(wr, WL + 0.1, WD + 0.1, 0.87, 0, 0, roof, roof2, 0.8, wall);
  archWindow(g, WX, 0.32, WZ + WL / 2 + 0.012, 0.16, 0.3, false, glass, stone);
  // krużganek od dziedzińca: kolumny, belka i daszek opadający od ściany skrzydła
  const CX = WX + WD / 2 + 0.17;
  for (let i = 0; i < 5; i++) { const z = 1.92 + i * 0.2; g.add(cyl(0.035, 0.04, 0.5, wallD, CX, 0.33, z, 8)); g.add(box(0.08, 0.04, 0.08, stone, CX, 0.6, z)); }
  g.add(box(0.07, 0.07, 0.9, stone, CX, 0.65, 2.32));
  const porch = box(0.26, 0.035, 0.98, roof2, CX - 0.05, 0.74, 2.32); porch.rotation.z = -0.45; g.add(porch);
  for (const z of [2.0, 2.4]) archWindow(g, WX + WD / 2 + 0.012, 0.3, z, 0.12, 0.22, true, glass, stone);
  bench(2.5, 2.8, 0);
  banner(g, WX, 1.25, WZ + WL / 2 + 0.02, 0.45, 0.26);
  // wieża z obserwatorium za prawym narożem gmachu (x 2,25–2,63, z 0–0,38): okap gmachu kończy się na z ≈ 0,42
  const TX = 2.44, TZ = 0.19, TS = 0.38, TH = 2.25;
  g.add(box(TS + 0.08, 0.16, TS + 0.08, stone, TX, 0.08, TZ));
  g.add(box(TS, TH, TS, wall, TX, TH / 2, TZ));
  for (const y of [0.5, 0.9, 1.7]) g.add(box(TS + 0.01, 0.012, TS + 0.01, wallD, TX, y, TZ));
  g.add(box(TS + 0.06, 0.06, TS + 0.06, stone, TX, 1.3, TZ), box(TS + 0.1, 0.07, TS + 0.1, stone, TX, TH, TZ));
  for (const y of [0.55, 0.95]) archWindow(g, TX + TS / 2 + 0.012, y, TZ, 0.1, 0.18, true, glass, stone);
  archWindow(g, TX + TS / 2 + 0.012, 1.5, TZ, 0.11, 0.22, true, glass, stone);
  archWindow(g, TX, 1.42, TZ + TS / 2 + 0.012, 0.11, 0.2, false, glass, stone);
  // zegar na ścianie od fasady (nad dachem gmachu)
  const cl = cyl(0.12, 0.12, 0.025, flat(0xf2ead6), TX, 1.92, TZ + TS / 2 + 0.012, 14); cl.rotation.x = Math.PI / 2; g.add(cl);
  const clR = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.014, 4, 16), flat(0xd8b860, 0.4, 0.5)); clR.position.set(TX, 1.92, TZ + TS / 2 + 0.02); g.add(clR);
  g.add(box(0.015, 0.08, 0.015, flat(0x222222), TX, 1.95, TZ + TS / 2 + 0.03), box(0.07, 0.015, 0.015, flat(0x222222), TX + 0.03, 1.92, TZ + TS / 2 + 0.03));
  // bęben i kopuła w patynie, szczelina obserwatorium, sfera armilarna na słupku
  const patina = flat(0x5f9a86, 0.6, 0.3), gold = flat(0xd8b860, 0.35, 0.6);
  g.add(cyl(0.25, 0.25, 0.14, wallD, TX, TH + 0.105, TZ, 16));
  const dm = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), patina); dm.position.set(TX, TH + 0.175, TZ); g.add(dm);
  // szczelina od widza (+x +z): ciemne płytki wzdłuż południka kopuły
  const slit = new THREE.Group(); slit.position.set(TX, TH + 0.175, TZ); slit.rotation.y = Math.PI / 4; g.add(slit);
  for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4 * (Math.PI / 2) * 0.8; const sl = box(0.06, 0.07, 0.02, dark, 0, Math.sin(t) * 0.25, Math.cos(t) * 0.25); sl.rotation.x = -t; slit.add(sl); }
  g.add(box(0.02, 0.12, 0.02, gold, TX, TH + 0.175 + 0.25 + 0.05, TZ));
  const ay = TH + 0.175 + 0.25 + 0.2;
  for (const r of [0, Math.PI / 2]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 20), gold); t.position.set(TX, ay, TZ); t.rotation.y = r + Math.PI / 4; g.add(t); }
  const eq = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.01, 6, 20), gold); eq.position.set(TX, ay, TZ); eq.rotation.x = Math.PI / 2 - 0.4; g.add(eq);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), gold).translateX(TX).translateY(ay).translateZ(TZ));
  return g;
}

/**
 * Żupa solna 2×2 (0.63; miejsce na mapie, bez barwy drużyny): szyb w cembrowinie z kołowrotem pod daszkiem,
 * hałda soli i bałwany solne, beczki, drewniana szopa-skład. Bogata: większa hałda, drugi szyb z żurawiem
 * i warzelnia z dymiącym kominem.
 */
export function makeZupa(rich: boolean): THREE.Group {
  const g = new THREE.Group(), wood = flat(0x7a5232), woodD = flat(0x4e3420), rope = flat(0xcdb27a, 1), roofW = flat(0x6f5a46, 0.95), roofW2 = flat(0x5a4838, 0.95);
  const salt = flat(0xf1f0ea, 1), saltD = flat(0xdcdcd4, 1), saltB = flat(0xc9d2da, 1), stone = flat(0x8d877c);
  g.add(box(1.92, 0.05, 1.92, flat(0x9a9278, 1), 1, 0.025, 1));
  g.add(cyl(0.55, 0.6, 0.02, flat(0xe8e6dc, 1), 0.75, 0.06, 0.8, 18));
  // szyb: cembrowina z bali, czarny otwór
  const SX = 0.75, SZ = 0.8;
  g.add(box(0.62, 0.16, 0.62, woodD, SX, 0.13, SZ));
  for (const y of [0.1, 0.16]) g.add(box(0.64, 0.015, 0.64, flat(0x3e2a1a), SX, y, SZ));
  g.add(box(0.46, 0.02, 0.46, flat(0x0d0a08, 1), SX, 0.21, SZ));
  // kołowrót: słupy, wał z nawiniętą liną, korba, lina z kubłem nad otworem
  for (const sx of [-1, 1]) g.add(box(0.07, 0.74, 0.07, wood, SX + sx * 0.35, 0.43, SZ));
  const shaft = cyl(0.07, 0.07, 0.8, wood, SX, 0.66, SZ, 10); shaft.rotation.z = Math.PI / 2; g.add(shaft);
  for (const dx of [-0.07, 0, 0.07]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 4, 12), rope); t.position.set(SX + dx, 0.66, SZ); t.rotation.y = Math.PI / 2; g.add(t); }
  g.add(box(0.03, 0.2, 0.03, flat(0x45464c, 0.5, 0.6), SX + 0.415, 0.57, SZ), box(0.12, 0.03, 0.03, wood, SX + 0.47, 0.48, SZ));
  g.add(box(0.015, 0.25, 0.015, rope, SX, 0.465, SZ + 0.075));
  g.add(cyl(0.07, 0.06, 0.1, woodD, SX, 0.29, SZ + 0.075, 10));
  // daszek z gontu na czterech słupkach
  for (const [dx, dz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) g.add(box(0.05, 0.94, 0.05, woodD, SX + dx, 0.53, SZ + dz));
  for (const dz of [-0.4, 0.4]) g.add(box(0.85, 0.05, 0.05, woodD, SX, 0.98, SZ + dz));
  gable(g, 0.95, 0.85, 1.0, SX, SZ, roofW, roofW2, 0.6);
  // hałda soli (stożki) z niebieskawym cieniem
  const k = rich ? 1.35 : 1, HXc = rich ? 1.5 : 1.45, HZc = rich ? 1.45 : 1.4;
  g.add(cone(0.32 * k, 0.4 * k, salt, HXc, 0.05 + 0.2 * k, HZc, 12));
  g.add(cone(0.22 * k, 0.28 * k, saltD, rich ? 1.64 : 1.66, 0.05 + 0.14 * k, rich ? 1.0 : 1.04, 10));
  g.add(cone(0.14 * k, 0.16 * k, saltB, HXc + 0.18 * k, 0.05 + 0.08 * k, HZc + 0.18 * k, 8));
  if (rich) g.add(cone(0.17, 0.22, salt, 1.2, 0.16, 1.76, 10));
  // bałwany solne (walce soli), jeden leżący
  const balw = flat(0xd9d6c8, 0.95);
  const BX = rich ? 0.9 : 0.38, BZ = rich ? 1.72 : 1.62;
  g.add(cyl(0.09, 0.11, 0.22, balw, BX, 0.16, BZ, 8), cyl(0.09, 0.11, 0.22, balw, BX + (rich ? -0.17 : 0.2), 0.16, BZ + 0.12, 8));
  const lying = cyl(0.09, 0.11, 0.22, balw, BX + 0.02, 0.15, BZ - 0.24, 8); lying.rotation.z = Math.PI / 2; lying.rotation.y = 0.3; g.add(lying);
  // beczki z obręczami
  for (const [x, z] of rich ? [[1.22, 0.14], [1.0, 0.1]] : [[1.15, 1.78], [0.93, 1.84]]) {
    g.add(cyl(0.1, 0.1, 0.22, woodD, x, 0.16, z, 10));
    for (const y of [0.09, 0.23]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.01, 4, 12), flat(0x45464c, 0.5, 0.6)); h.rotation.x = Math.PI / 2; h.position.set(x, y, z); g.add(h); }
  }
  if (!rich) {
    // szopa-skład z dachem jednospadowym i wrotami
    const DX = 1.62, DZ = 0.4;
    g.add(box(0.45, 0.32, 0.35, wood, DX, 0.21, DZ));
    for (let i = 0; i < 3; i++) g.add(box(0.46, 0.012, 0.36, woodD, DX, 0.12 + i * 0.1, DZ));
    const r = box(0.55, 0.04, 0.46, roofW, DX, 0.44, DZ); r.rotation.x = 0.3; g.add(r);
    g.add(box(0.16, 0.22, 0.02, flat(0x3e2a1a), DX + 0.05, 0.16, DZ + 0.18));
    g.add(box(0.12, 0.08, 0.1, flat(0xc8b890, 1), DX - 0.15, 0.09, DZ + 0.25));
    return g;
  }
  // drugi szyb z żurawiem (ramię nad otworem, przeciwwaga z kamieniem)
  const S2X = 0.4, S2Z = 1.6;
  g.add(box(0.42, 0.14, 0.42, woodD, S2X, 0.12, S2Z)); g.add(box(0.3, 0.02, 0.3, flat(0x0d0a08, 1), S2X, 0.2, S2Z));
  g.add(box(0.06, 0.9, 0.06, wood, 0.68, 0.5, S2Z));
  const crane = new THREE.Group(); crane.position.set(0.68, 0.92, S2Z); crane.rotation.z = -0.35; g.add(crane);
  crane.add(box(0.8, 0.05, 0.05, woodD, -0.08, 0, 0));
  crane.add(blob(0.1, 0.1, 0.1, stone, 0.28, -0.05, 0));
  g.add(box(0.012, 0.6, 0.012, rope, S2X, 0.72, S2Z), cyl(0.06, 0.05, 0.09, woodD, S2X, 0.38, S2Z, 8));
  // warzelnia: chata z dachem dwuspadowym, komin i para
  const WX = 1.62, WZ = 0.45;
  g.add(box(0.55, 0.38, 0.45, wood, WX, 0.24, WZ));
  for (let i = 0; i < 3; i++) g.add(box(0.56, 0.012, 0.46, woodD, WX, 0.13 + i * 0.11, WZ));
  gable(g, 0.65, 0.55, 0.43, WX, WZ, roofW, roofW2, 0.65);
  g.add(box(0.16, 0.22, 0.02, flat(0x3e2a1a), WX - 0.1, 0.17, WZ + 0.23));
  g.add(box(0.12, 0.45, 0.12, stone, WX + 0.15, 0.7, WZ - 0.08));
  const steam = flat(0xeeeeee, 1);
  g.add(blob(0.14, 0.11, 0.14, steam, WX + 0.16, 1.0, WZ - 0.06), blob(0.18, 0.13, 0.17, steam, WX + 0.2, 1.13, WZ - 0.02), blob(0.12, 0.1, 0.12, steam, WX + 0.27, 1.25, WZ + 0.02));
  return g;
}

/** Stajnia 3×3: otwarte boksy pod daszkiem, koń przy żłobie, siano i wybieg z płotem. */
export function makeStajnia(horse?: () => THREE.Object3D): THREE.Group {
  const g = new THREE.Group(), wood = flat(0x8a5f36), woodD = flat(0x5a3b22), roof = flat(0x6f5a46, 0.95), roof2 = flat(0x5a4838, 0.95), straw = flat(0xd6b864, 1), strawD = flat(0xb8984a, 1);
  g.add(box(2.92, 0.06, 2.92, flat(0x8a7a5c, 1), 1.5, 0.03, 1.5));
  g.add(box(1.6, 0.04, 1.2, flat(0xa08a58, 1), 2.1, 0.06, 2.15));
  // budynek z boksami: tylna ściana, przegrody, dach na słupach
  g.add(box(2.6, 0.75, 0.1, wood, 1.4, 0.375, 0.3)); g.add(box(0.1, 0.75, 1.0, wood, 0.15, 0.375, 0.8));
  for (let i = 0; i < 4; i++) g.add(box(0.06, 0.42, 0.75, woodD, 0.55 + i * 0.6, 0.21, 0.72));
  for (let i = 0; i < 5; i++) g.add(box(0.08, 0.78, 0.08, woodD, 0.2 + i * 0.6, 0.39, 1.25));
  gable(g, 2.75, 1.25, 0.78, 1.4, 0.75, roof, roof2, 0.55);
  // drzwi boksów (dolne połówki) i siano w środku
  for (let i = 0; i < 4; i++) { g.add(box(0.5, 0.3, 0.04, wood, 0.85 + i * 0.6 - 0.3 + 0.03, 0.17, 1.24)); g.add(blob(0.36, 0.14, 0.3, straw, 0.85 + i * 0.6 - 0.3, 0.08, 0.7)); }
  // koń przy żłobie na wybiegu
  if (horse) { const h = horse(); h.position.set(1.85, 0.06, 2.0); h.rotation.y = Math.PI / 2 + 0.5; h.scale.setScalar(0.8); g.add(h); }
  g.add(box(0.5, 0.14, 0.18, woodD, 2.45, 0.14, 2.55)); g.add(box(0.44, 0.03, 0.12, flat(0x4a7a9a, 0.3), 2.45, 0.21, 2.55));
  // bele siana
  for (const [x, z, r] of [[0.45, 2.3, 0.2], [0.75, 2.45, -0.3], [0.55, 2.62, 0.5]] as [number, number, number][]) { const b = cyl(0.13, 0.13, 0.22, r > 0 ? straw : strawD, x, 0.14, z, 10); b.rotation.z = Math.PI / 2; b.rotation.y = r; g.add(b); }
  // płot wybiegu
  for (let i = 0; i < 6; i++) { g.add(box(0.05, 0.3, 0.05, woodD, 1.3 + i * 0.3, 0.15, 2.85)); g.add(box(0.05, 0.3, 0.05, woodD, 2.85, 0.15, 1.5 + i * 0.27)); }
  g.add(box(1.6, 0.04, 0.04, wood, 2.07, 0.24, 2.85), box(1.6, 0.04, 0.04, wood, 2.07, 0.13, 2.85));
  g.add(box(0.04, 0.04, 1.4, wood, 2.85, 0.24, 2.17), box(0.04, 0.04, 1.4, wood, 2.85, 0.13, 2.17));
  // derki drużyny na płocie i chorągiew
  g.add(box(0.26, 0.18, 0.02, RED(), 1.6, 0.18, 2.87)); g.add(box(0.02, 0.18, 0.26, RED(), 2.87, 0.18, 1.8));
  banner(g, 0.2, 0.78, 1.3, 0.6, 0.3);
  return g;
}

// ---------- 0.56: modele KayKit jako podstawa, upiększane w kolejnych epokach ----------
// Zamek i dom KayKit w wersji z czerwonymi dachami: maska zamienia czerwień na barwę drużyny.
// Gród (Osada, Gród): sam model; zamek (Księstwo): niski mur z wieżyczkami i chorągwie;
// siedziba (Królestwo, Korona): wieżyczki ze złotem, wielkie chorągwie, korona nad bramą, pochodnie.
// Frakcję widać po dodatkach wokół zamku we wszystkich epokach.

const GROUND: Record<Fac, number> = { europa: 0x8a7a5c, azja: 0x8d8670, arabia: 0xc8ae7c, natura: 0x5e7a3e, krasnoludy: 0x77736a, wikingowie: 0x7a6e50 };

/** Pochodnia albo kosz z ogniem. */
function torch(g: THREE.Group, x: number, z: number, h = 0.45) {
  g.add(cyl(0.02, 0.025, h, flat(0x3a2a1a), x, h / 2, z, 6));
  g.add(cyl(0.05, 0.035, 0.06, flat(0x4a4744, 0.5, 0.6), x, h + 0.03, z, 8));
  g.add(cone(0.045, 0.12, glow(0xffb040, 0xff6a00), x, h + 0.11, z, 6));
}

/** Wieżyczka murów w stylu frakcji (niska, na naroże). */
function turret(g: THREE.Group, fac: Fac, x: number, z: number, h: number, gold: boolean) {
  const P = PAL[fac];
  const stone = flat(fac === 'arabia' ? P.wall : fac === 'natura' || fac === 'wikingowie' ? 0x8d877c : fac === 'azja' ? P.wallD : 0xa8a294);
  if (fac === 'wikingowie' || fac === 'natura') { g.add(box(0.26, h, 0.26, flat(0x5a3b22), x, h / 2, z)); g.add(cone(0.24, 0.3, fac === 'natura' ? flat(P.roof2, 0.95) : flat(0x4a3c2e), x, h + 0.15, z, 4)); }
  else if (fac === 'azja') { g.add(box(0.24, h, 0.24, stone, x, h / 2, z)); g.add(cone(0.24, 0.16, flat(P.roof), x, h + 0.08, z, 4)); g.add(box(0.34, 0.025, 0.34, flat(P.roof2), x, h + 0.01, z)); }
  else if (fac === 'arabia') { g.add(cyl(0.1, 0.11, h, stone, x, h / 2, z)); g.add(dome(0.1, flat(P.roof2, 0.6), x, h, z, 1.3)); }
  else { g.add(cyl(0.12, 0.13, h, stone, x, h / 2, z)); g.add(cone(0.15, 0.3, RED(), x, h + 0.15, z)); }
  if (gold) g.add(blob(0.06, 0.06, 0.06, flat(0xd8b14a, 0.3, 0.7), x, h + (fac === 'europa' || fac === 'wikingowie' || fac === 'natura' ? 0.32 : 0.2), z));
}

/** Niski mur obwodu (z przerwą na bramę od strony widza). */
function lowWall(g: THREE.Group, fac: Fac, lo: number, hi: number, h: number) {
  const P = PAL[fac];
  const mat = fac === 'wikingowie' || fac === 'natura' ? flat(0x5a3b22) : flat(fac === 'arabia' ? P.wall : fac === 'azja' ? P.wall : 0xa8a294);
  if (fac === 'wikingowie' || fac === 'natura') {
    palisade(g, lo, lo, hi, lo, h, mat); palisade(g, lo, lo, lo, hi, h, mat);
    palisade(g, hi, lo, hi, hi, h, mat, [0.38, 0.62]); palisade(g, lo, hi, hi, hi, h, mat, [0.38, 0.62]);
    return;
  }
  const t = 0.1, c = (lo + hi) / 2, L = hi - lo;
  g.add(box(L, h, t, mat, c, h / 2, lo)); g.add(box(t, h, L, mat, lo, h / 2, c));
  for (const s of [-1, 1]) { g.add(box(t, h, L * 0.36, mat, hi, h / 2, c + s * L * 0.32)); g.add(box(L * 0.36, h, t, mat, c + s * L * 0.32, h / 2, hi)); }
  if (fac === 'azja') for (const [x0, z0, x1, z1] of [[lo, lo, hi, lo], [lo, lo, lo, hi]]) g.add(box(Math.abs(x1 - x0) + 0.16 || 0.16, 0.03, Math.abs(z1 - z0) + 0.16 || 0.16, flat(P.roof), (x0 + x1) / 2, h + 0.015, (z0 + z1) / 2));
  else { crenels(g, lo, lo, hi, lo, h, mat, 0.16, 0.07); crenels(g, lo, lo, lo, hi, h, mat, 0.16, 0.07); for (const s of [-1, 1]) { crenels(g, hi, c + s * 0.18 * L, hi, c + s * 0.5 * L, h, mat, 0.16, 0.07); crenels(g, c + s * 0.18 * L, hi, c + s * 0.5 * L, hi, h, mat, 0.16, 0.07); } }
}

/** Dodatki frakcji wokół zamku (we wszystkich epokach). */
function factionProps(g: THREE.Group, fac: Fac, tier: number) {
  const P = PAL[fac];
  if (fac === 'azja') {
    // brama torii przed zamkiem i dwie kamienne latarnie
    const tor = flat(0x6a3a30);
    for (const s of [-1, 1]) g.add(cyl(0.035, 0.035, 0.6, tor, 2.72, 0.3, 1.5 + s * 0.28, 8));
    g.add(box(0.07, 0.06, 0.8, flat(P.roof2), 2.72, 0.63, 1.5)); g.add(box(0.05, 0.04, 0.64, tor, 2.72, 0.52, 1.5));
    for (const z of [0.55, 2.45]) { g.add(box(0.1, 0.22, 0.1, flat(0x8f8a80), 2.65, 0.11, z)); g.add(box(0.14, 0.06, 0.14, flat(0xd8cfa8), 2.65, 0.25, z)); g.add(cone(0.12, 0.08, flat(P.roof), 2.65, 0.32, z, 4)); }
  } else if (fac === 'arabia') {
    // minaret na prawym narożu i palma na lewym
    const mx = 2.88, mz = 0.12; // minaret zastępuje wieżyczkę w tym narożu
    g.add(cyl(0.09, 0.11, 1.9, flat(P.wall), mx, 0.95, mz)); g.add(cyl(0.14, 0.14, 0.06, flat(P.wallD), mx, 1.45, mz));
    g.add(dome(0.11, flat(P.roof2, 0.6), mx, 1.9, mz, 1.4)); g.add(cone(0.02, 0.14, flat(P.trim, 0.3, 0.7), mx, 2.1, mz, 6));
    g.add(cyl(0.03, 0.04, 0.8, flat(0x7a5a3a), 0.45, 0.4, 2.55, 6));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const l = box(0.34, 0.02, 0.07, flat(0x4a8a3a), 0.45 + Math.cos(a) * 0.15, 0.82, 2.55 + Math.sin(a) * 0.15); l.rotation.y = -a; l.rotation.z = -0.35; g.add(l); }
  } else if (fac === 'natura') {
    // pradawne drzewo na lewym narożu (korona nad murem) i żywopłot
    g.add(cyl(0.11, 0.17, 1.3, flat(P.wall), 0.25, 0.65, 2.75, 8));
    for (let i = 0; i < 4; i++) { const a = i * 1.6; const rt = box(0.06, 0.1, 0.28, flat(P.wallD), 0.25 + Math.cos(a) * 0.14, 0.05, 2.75 + Math.sin(a) * 0.14); rt.rotation.y = -a; g.add(rt); }
    g.add(blob(0.75, 0.6, 0.75, flat(P.roof, 0.95), 0.25, 1.5, 2.75)); g.add(blob(0.48, 0.38, 0.48, flat(P.roof2, 0.95), 0.4, 1.75, 2.62));
    for (const [x, z] of [[2.6, 0.45], [2.6, 2.6]]) g.add(blob(0.36, 0.3, 0.36, flat(P.roof2, 0.95), x, 0.15, z));
  } else if (fac === 'krasnoludy') {
    // skała z wykutym wejściem do kopalni na prawym narożu i kosze ognia przy bramie
    const rock = flat(0x8a857c), rockD = flat(0x6a665e);
    g.add(blob(0.48, 0.54, 0.42, rock, 2.3, 0.22, 0.6)); g.add(blob(0.3, 0.42, 0.33, rockD, 2.18, 0.34, 0.5));
    // wejście do kopalni na podłożu przed skałą (nie w płaszczyźnie muru)
    g.add(box(0.26, 0.24, 0.03, flat(0x2a2622), 2.0, 0.12, 0.33)); g.add(box(0.32, 0.04, 0.05, flat(P.trim, 0.3, 0.7), 2.0, 0.26, 0.34));
    for (const [x, z] of [[2.65, 1.1], [2.65, 1.9]]) { g.add(cyl(0.09, 0.07, 0.3, rockD, x, 0.15, z, 8)); g.add(cone(0.08, 0.2, glow(0xffa030, 0xff6a00), x, 0.38, z, 6)); }
  } else if (fac === 'wikingowie') {
    // smocze słupy przy bramie i tarcze na stojaku
    for (const z of [1.1, 1.9]) { g.add(cyl(0.04, 0.05, 0.7, flat(0x4e3420), 2.75, 0.35, z, 6)); g.add(blob(0.12, 0.08, 0.07, flat(0x4e3420), 2.8, 0.74, z)); g.add(cone(0.025, 0.08, flat(0x4e3420), 2.86, 0.8, z, 4)); }
    for (let i = 0; i < 3; i++) { const sh = cyl(0.11, 0.11, 0.03, i === 1 ? flat(0xd8cfb8) : RED(), 0.55 + i * 0.3, tier > 0 ? 0.24 : 0.2, tier > 0 ? 2.92 : 2.78, 10); sh.rotation.x = Math.PI / 2; g.add(sh); }
  } else {
    // Europejczycy: studnia przed zamkiem
    g.add(cyl(0.13, 0.14, 0.16, flat(0x8d877c), 2.6, 0.08, 2.55, 10)); g.add(box(0.03, 0.3, 0.03, flat(0x5a3b22), 2.5, 0.23, 2.55), box(0.03, 0.3, 0.03, flat(0x5a3b22), 2.7, 0.23, 2.55)); g.add(cone(0.16, 0.12, flat(0x6e4a2c), 2.6, 0.44, 2.55, 4));
  }
}

/**
 * Zamek z modelu KayKit (castle) upiększany z epokami. Zwraca dodatki; model ustawia page.ts
 * (skala castleFit(tier), środek castleCenter).
 */
export const castleFit = (tier: number) => tier === 0 ? 0.58 : tier === 1 ? 0.67 : 0.76;
export const castleCenter: [number, number] = [1.5, 1.5];
export function decorateCastle(fac: Fac, tier: number): THREE.Group {
  const g = new THREE.Group();
  g.add(box(2.92, 0.04, 2.92, flat(GROUND[fac], 1), 1.5, 0.02, 1.5));
  factionProps(g, fac, tier);
  if (tier === 0) { banner(g, 2.55, 0.02, 1.0, 0.6); return g; }
  // mur obwodu z wieżyczkami na narożach
  const lo = 0.12, hi = 2.88, h = tier === 1 ? 0.3 : 0.38;
  lowWall(g, fac, lo, hi, h);
  const corners: [number, number][] = [[lo, lo], [hi, lo], [lo, hi], [hi, hi]];
  // naroże zajęte przez znak frakcji (minaret Arabii, drzewo Natury) nie dostaje wieżyczki
  for (const [x, z] of corners) { if ((fac === 'arabia' && x === hi && z === lo) || (fac === 'natura' && x === lo && z === hi)) continue; turret(g, fac, x, z, h + 0.3 + (tier === 2 ? 0.15 : 0), tier === 2); }
  banner(g, hi + 0.02, h, 1.5 - 0.42, 0.6); banner(g, 1.5 - 0.42, h, hi + 0.02, 0.6);
  if (tier === 2) {
    // korona nad bramą, wielkie chorągwie i pochodnie
    const gold = flat(0xd8b14a, 0.3, 0.7);
    for (const s of [-1, 1]) { g.add(box(0.05, 0.6, 0.05, flat(0x8d877c), hi + 0.02, 0.3, 1.5 + s * 0.26)); }
    g.add(box(0.08, 0.06, 0.6, flat(0x8d877c), hi + 0.02, 0.62, 1.5));
    const cr = new THREE.Group(); cr.position.set(hi + 0.04, 0.72, 1.5);
    cr.add(cyl(0.11, 0.1, 0.07, gold, 0, 0, 0, 10)); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; cr.add(cone(0.024, 0.08, gold, Math.cos(a) * 0.09, 0.07, Math.sin(a) * 0.09, 4)); }
    g.add(cr);
    banner(g, lo + 0.05, h + 0.45, hi - 0.05, 0.8, 0.36); banner(g, hi - 0.05, h + 0.45, lo + 0.05, 0.8, 0.36);
    for (const [x, z] of [[hi + 0.1, 1.1], [hi + 0.1, 1.9], [1.1, hi + 0.1], [1.9, hi + 0.1]]) torch(g, x, z, 0.4);
  }
  return g;
}

/** Dom z modelu KayKit upiększany z epokami: tier 0 sam dom, 1 płot i drewutnia, 2 ogródek, latarnia, ławka i kwiaty. */
export const houseFit = (tier: number) => tier === 0 ? 0.72 : 0.7;
export function decorateHouse(tier: number, team = 0xff1a1a): THREE.Group {
  const g = new THREE.Group();
  if (tier === 0) return g;
  const wood = flat(0x8a5f36), woodD = flat(0x5a3b22);
  // płotek z przodu i z boku
  for (let i = 0; i < 6; i++) { g.add(box(0.04, 0.2, 0.04, woodD, 0.25 + i * 0.3, 0.1, 1.92)); g.add(box(0.04, 0.2, 0.04, woodD, 1.92, 0.1, 0.25 + i * 0.3)); }
  g.add(box(1.6, 0.03, 0.03, wood, 1.0, 0.15, 1.92)); g.add(box(0.03, 0.03, 1.6, wood, 1.92, 0.15, 1.0));
  for (let i = 0; i < 3; i++) g.add(box(0.08, 0.08, 0.36, flat(0x9a7048), 0.18, 0.05 + i * 0.08, 0.5 + (i % 2) * 0.02));
  if (tier >= 2) {
    // ogródek z kwiatami, latarnia i ławka; chorągiewka drużyny
    for (let i = 0; i < 5; i++) g.add(blob(0.1, 0.08, 0.1, flat([0xd84a6a, 0xf2c94a, 0xe8e4d8, 0x9a5ad8, 0xd84a6a][i], 0.9), 1.55 + (i % 3) * 0.12, 0.06, 1.55 + Math.floor(i / 3) * 0.14));
    g.add(box(0.3, 0.04, 0.1, wood, 1.7, 0.14, 0.45)); for (const s of [-1, 1]) g.add(box(0.03, 0.12, 0.08, woodD, 1.7 + s * 0.13, 0.06, 0.45));
    g.add(cyl(0.015, 0.015, 0.5, flat(0x2a2a2a, 0.5, 0.6), 1.85, 0.25, 1.85, 6)); g.add(box(0.07, 0.08, 0.07, glow(0xffd070, 0xb07010), 1.85, 0.52, 1.85));
    g.add(cyl(0.014, 0.014, 0.55, flat(0x4a3420), 0.15, 0.3, 1.85, 6));
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.12), flat(team, 0.9)); (f.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; f.position.set(0.23, 0.5, 1.93); f.rotation.y = Math.PI / 4; g.add(f);
  }
  return g;
}

/** Odcień kamienia zamku KayKit według frakcji (mnożony z teksturą; czerwone dachy zostają czerwone dla maski). */
/** (po rundzie 10) składowe powyżej 1 rozjaśniają teksturę zamiast ją brudzić. */
export const CASTLE_TINT: Record<Fac, [number, number, number]> = { europa: [1, 1, 1], azja: [1.12, 1.06, 1.0], arabia: [1.25, 1.1, 0.85], natura: [1.0, 1.08, 0.95], krasnoludy: [1.05, 0.98, 0.9], wikingowie: [1.1, 1.0, 0.85] };

// ---------- 0.58: surowce na mapie ----------

/** Drzewo liściaste: dąb (szeroka, ciemna korona) albo brzoza (biały pień w czarne kreski, jasna, smukła korona). */
export function makeLeafTree(seed: number, birch: boolean): THREE.Group {
  const g = new THREE.Group();
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  if (birch) {
    const bark = flat(0xe8e4d8), mark = flat(0x2a2622);
    g.add(cyl(0.045, 0.065, 1.2, bark, 0, 0.6, 0, 7));
    for (let i = 0; i < 5; i++) { const m = box(0.03, 0.025, 0.012, mark, 0.03, 0.2 + i * 0.2, 0.05); m.rotation.y = rnd() * 3; g.add(m); }
    const leaf = [flat(0x8fbf4a, 0.95), flat(0x76a83c, 0.95), flat(0xa6cc5a, 0.95)];
    for (let i = 0; i < 5; i++) g.add(blob(0.42 - i * 0.03, 0.5, 0.42 - i * 0.03, leaf[i % 3], (rnd() - 0.5) * 0.25, 1.0 + i * 0.18, (rnd() - 0.5) * 0.25));
  } else {
    const bark = flat(0x5a3e28);
    g.add(cyl(0.08, 0.13, 0.8, bark, 0, 0.4, 0, 7));
    for (const a of [0.6, 2.4, 4.2]) { const br = cyl(0.03, 0.05, 0.4, bark, Math.cos(a) * 0.12, 0.75, Math.sin(a) * 0.12, 5); br.rotation.z = Math.cos(a) * 0.7; br.rotation.x = -Math.sin(a) * 0.7; g.add(br); }
    const leaf = [flat(0x3f7a32, 0.95), flat(0x2f6428, 0.95), flat(0x4f8a3a, 0.95)];
    g.add(blob(0.95, 0.7, 0.95, leaf[0], 0, 1.15, 0));
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + rnd(); g.add(blob(0.5, 0.42, 0.5, leaf[(i + 1) % 3], Math.cos(a) * 0.32, 1.05 + rnd() * 0.25, Math.sin(a) * 0.32)); }
    g.add(blob(0.55, 0.4, 0.55, leaf[2], 0.05, 1.45, 0.05));
  }
  return g;
}

/**
 * Złoże: kamień (jasnoszare głazy), złoto (żyły i bryłki, które błyszczą), żelazo (ciemna skała z rdzawymi żyłami).
 * stage 0..2: pełne, nadgryzione, prawie wyczerpane (mniej i mniejszych brył).
 */
export function makeDeposit(kind: 'stone' | 'gold' | 'iron', variant: number, stage: number): THREE.Group {
  const g = new THREE.Group();
  let s = (variant + 1) * 7919 + (kind === 'gold' ? 13 : kind === 'iron' ? 29 : 3);
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const rock = kind === 'stone' ? [0xb4b2aa, 0x9a978e, 0xc8c6be] : kind === 'gold' ? [0x9a8a70, 0x85775f, 0xab9a7c] : [0x5e5c62, 0x4c4a50, 0x6a676e];
  const count = [6, 4, 2][stage], scale = [1, 0.8, 0.6][stage];
  const pieces: [number, number, number, number][] = [];
  for (let i = 0; i < 6; i++) { const a = i * 1.9 + rnd(), r = i === 0 ? 0 : 0.18 + rnd() * 0.16; pieces.push([Math.cos(a) * r, Math.sin(a) * r, (i === 0 ? 0.36 : 0.2 + rnd() * 0.1), rnd() * 3]); }
  for (let i = 0; i < count; i++) {
    const [x, z, r, rot] = pieces[i], rr = r * scale;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(rr, 0), flat(rock[i % 3], 0.9));
    m.position.set(x * scale, rr * 0.6, z * scale); m.scale.y = 0.75; m.rotation.set(rot, rot * 0.7, 0); g.add(m);
    if (kind !== 'stone') {
      // żyły i bryłki kruszcu na wierzchu bryły
      const ore = kind === 'gold' ? glow(0xffd23a, 0x6a4a00) : flat(0xc4582a, 0.6, 0.3);
      for (let k = 0; k < (i === 0 ? 4 : 2); k++) {
        const a = rnd() * Math.PI * 2, h = 0.45 + rnd() * 0.45;
        const n = new THREE.Mesh(new THREE.DodecahedronGeometry(rr * (kind === 'gold' ? 0.24 : 0.2), 0), ore);
        n.position.set(x * scale + Math.cos(a) * rr * 0.8, rr * (0.6 + h * 0.5), z * scale + Math.sin(a) * rr * 0.8); g.add(n);
      }
      const vein = box(rr * 1.4, rr * 0.08, rr * 0.12, ore, x * scale, rr * 0.95, z * scale + rr * 0.55); vein.rotation.y = rot; vein.rotation.z = 0.3; g.add(vein);
    }
  }
  if (kind === 'gold' && stage < 2) for (let i = 0; i < 3; i++) g.add(blob(0.05, 0.05, 0.05, glow(0xffe880, 0xa07a00), (rnd() - 0.5) * 0.6, 0.03, (rnd() - 0.5) * 0.6));
  return g;
}
