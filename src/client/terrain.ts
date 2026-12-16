// Teren rysowany przez WebGL2: łagodna powierzchnia z wysokości narożników, oświetlona jednym słońcem
// (tym samym kierunkiem co sprite'y), z nieregularnymi przejściami między terenami, kamienistymi stromiznami,
// animowaną wodą z pianą przy brzegu i cieniami chmur. Jednostki, drzewa i budynki rysuje warstwa 2D nad nim.
import { MAX_LEVEL } from '../sim/mapgen';
import { TERRAIN_COUNT } from '../sim/terrain';
import { CHUNK, World } from '../sim/world';
import { TEX_SIZE, buildTerrainTextures } from './art';
import { HH, HW, LH } from './iso';
import { FOG_EXPLORED, FOG_VISIBLE, Vision } from '../sim/vision';

const VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec2 aChunk;
uniform highp sampler2D uHeight;
uniform vec2 uCam;
uniform vec2 uScale;
uniform float uSize;
uniform float uDepth;
out vec2 vTile;
out float vH;
out vec3 vN;
float H(vec2 c) { c = clamp(c, vec2(0.0), vec2(uSize)); return texelFetch(uHeight, ivec2(c), 0).r; }
void main() {
  vec2 c = min(aChunk + aCorner, vec2(uSize));
  float h = H(c);
  // 1 poziom terenu to ${(LH / (HW * Math.SQRT2 * Math.cos(Math.PI / 6))).toFixed(4)} szerokości kafelka (rzut 2:1, kamera 30°)
  const float K = ${(LH / (HW * Math.SQRT2 * Math.cos(Math.PI / 6))).toFixed(4)};
  float hl = H(c - vec2(1.0, 0.0)), hr = H(c + vec2(1.0, 0.0)), hu = H(c - vec2(0.0, 1.0)), hd = H(c + vec2(0.0, 1.0));
  // do cieniowania rzeźba jest przesadzona (×3), jak na mapach plastycznych: zbocza są wtedy dobrze widoczne
  vN = normalize(vec3((hl - hr) * 1.5 * K, 1.0, (hu - hd) * 1.5 * K));
  vTile = c;
  vH = h;
  vec2 s = vec2((c.x - c.y) * ${HW.toFixed(1)}, (c.x + c.y) * ${HH.toFixed(1)} - h * ${LH.toFixed(1)});
  vec2 clip = (s - uCam) * uScale;
  float d = (c.x + c.y) * 0.6124 + h * K * 0.5;
  gl_Position = vec4(clip.x, -clip.y, 1.0 - 2.0 * d / uDepth, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
precision highp usampler2D;
precision highp sampler2DArray;
in vec2 vTile;
in float vH;
in vec3 vN;
uniform usampler2D uInfo;
uniform sampler2DArray uTex;
uniform float uTime;
uniform float uSize;
uniform float uGrid;
uniform float uClouds;
uniform sampler2D uFog;
uniform float uLight;
uniform float uSnow;
uniform float uFrozen;
out vec4 outColor;
const vec3 SUN = normalize(vec3(-0.3, 0.9, 0.7));
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
uvec4 info(ivec2 t) { return texelFetch(uInfo, clamp(t, ivec2(0), ivec2(int(uSize) - 1)), 0); }
vec3 water(uint t, vec2 p) {
  vec3 a = texture(uTex, vec3(p * 0.5 + uTime * vec2(0.025, 0.012), float(t))).rgb;
  vec3 b = texture(uTex, vec3(p * vec2(0.37, -0.37) + uTime * vec2(-0.015, 0.02), float(t))).rgb;
  vec3 c = (a + b) * 0.5;
  float g = vnoise(p * 3.0 + uTime * vec2(0.35, 0.22));
  return c + smoothstep(0.84, 0.97, g) * 0.13;
}
vec3 ground(uint t, uint look, vec2 p) {
  if (t <= 1u) return water(t, p);
  vec3 c = texture(uTex, vec3(p * 0.5, float(t))).rgb;
  return c * (0.95 + float((look >> 2u) & 3u) * 0.035);
}
void main() {
  vec2 p = vTile;
  if (p.x < 0.0 || p.y < 0.0 || p.x > uSize || p.y > uSize) discard;
  uvec4 center = info(ivec2(floor(p)));
  if (center.r == 255u) { outColor = vec4(0.07, 0.10, 0.12, 1.0); return; }
  // mieszanie czterech najbliższych kafelków z nieregularną, "poszarpaną" granicą
  vec2 q = p - 0.5;
  ivec2 i0 = ivec2(floor(q));
  vec2 f = fract(q);
  vec2 n = vec2(vnoise(p * 2.7), vnoise(p * 2.7 + 17.3)) - 0.5 + (vec2(vnoise(p * 7.0), vnoise(p * 7.0 + 5.1)) - 0.5) * 0.35;
  vec2 g = smoothstep(0.18, 0.82, clamp(f + n * 0.6, 0.0, 1.0));
  // wagi czterech sąsiednich kafelków jako vec4 (sterowniki ARM Mali odrzucają konstruktory tablic float[4](...))
  highp vec4 w = vec4((1.0 - g.x) * (1.0 - g.y), g.x * (1.0 - g.y), (1.0 - g.x) * g.y, g.x * g.y);
  vec3 col = vec3(0.0);
  float sum = 0.0, wet = 0.0;
  for (int k = 0; k < 4; k++) {
    ivec2 o = ivec2(k & 1, k >> 1);
    float wk0 = k == 0 ? w.x : k == 1 ? w.y : k == 2 ? w.z : w.w;
    uvec4 ti = info(i0 + o);
    if (ti.r == 255u) ti = center;
    // zima: płycizny i brody skute lodem
    bool ice = uFrozen > 0.5 && (ti.r == 1u || ti.r == 10u || (ti.r == 0u && ti.b == 1u));
    vec3 c = ice ? texture(uTex, vec3(p * 0.5, 12.0)).rgb * (0.96 + 0.06 * vnoise(p * 1.7)) : ground(ti.r, ti.g, p);
    float wk = wk0 * wk0 * (0.55 + dot(c, vec3(0.4)));
    col += c * wk; sum += wk;
    if (ti.r <= 1u && !ice) wet += wk0;
  }
  col /= max(sum, 1e-4);
  // duże plamy barwy na przestrzeni kilkunastu kafelków: teren nie wygląda jak powtarzany wzór
  float macro = vnoise(p * 0.055) * 0.6 + vnoise(p * 0.13 + 7.0) * 0.4;
  col *= mix(mix(vec3(0.9, 0.93, 0.9), vec3(1.07, 1.04, 0.93), macro), vec3(1.0), wet);
  // stromizny odsłaniają ziemię albo skałę
  vec3 N = normalize(vN);
  float slope = 1.0 - N.y;
  float cliff = smoothstep(0.3, 0.5, slope) * (1.0 - wet);
  vec3 rock = texture(uTex, vec3(p * 0.5, vH > 3.4 ? 8.0 : 6.0)).rgb * 0.92;
  col = mix(col, rock, cliff * 0.85);
  // śnieg na najwyższych szczytach, z poszarpaną granicą
  float snow = smoothstep(7.0, 8.0, vH + n.x * 1.4) * (1.0 - wet);
  col = mix(col, texture(uTex, vec3(p * 0.5, 9.0)).rgb, snow * 0.92);
  // zimowa pokrywa śnieżna: płaty śniegu poza wodą, grubsze na płaskim
  float drift = smoothstep(0.25, 0.65, vnoise(p * 0.45) * 0.6 + vnoise(p * 1.9) * 0.4 + uSnow * 0.55 - 0.25);
  col = mix(col, texture(uTex, vec3(p * 0.5, 11.0)).rgb * 1.02, uSnow * drift * 0.85 * (1.0 - wet) * (1.0 - cliff * 0.6));
  // słońce: płaski teren zachowuje kolor tekstury, zbocza od słońca ciemnieją, ku słońcu jaśnieją
  float light = (0.42 + 0.7 * max(dot(N, SUN), 0.0)) / (0.42 + 0.7 * SUN.y);
  light *= 0.97 + min(vH, 6.0) * 0.012; // wyżej odrobinę jaśniej, w dolinach ciemniej
  col *= mix(light, 1.0, wet);
  // piana na styku wody i lądu
  float band = 1.0 - abs(wet - 0.5) * 2.0;
  float foam = smoothstep(0.3, 0.85, band) * (0.55 + 0.45 * sin(uTime * 1.7 + vnoise(p * 2.2) * 6.283));
  col = mix(col, vec3(0.93, 0.95, 0.9), foam * 0.45 * step(0.02, wet));
  // przesuwające się cienie chmur
  float cl = vnoise(p * 0.035 + uTime * vec2(0.012, 0.007)) * 0.65 + vnoise(p * 0.09 + uTime * vec2(0.02, 0.011)) * 0.35;
  col *= 1.0 - smoothstep(0.56, 0.74, cl) * 0.17 * uClouds;
  // noc: chłodne, ciemne barwy (dzień = 1)
  col *= mix(vec3(0.3, 0.36, 0.6), vec3(1.0), uLight);
  // mgła wojny: nieodkryte czarne, odkryte przygaszone i wyblakłe, widoczne w pełnych barwach
  float fv = texture(uFog, p / uSize).r;
  float seen = smoothstep(0.08, 0.42, fv), vis = smoothstep(0.6, 0.92, fv);
  vec3 dim = mix(vec3(dot(col, vec3(0.3, 0.55, 0.15))), col, 0.45) * 0.5;
  col = mix(vec3(0.035, 0.04, 0.045), mix(dim, col, vis), seen);
  if (uGrid > 0.0) {
    vec2 fp = fract(p);
    vec2 e = min(fp, 1.0 - fp) / max(fwidth(p), vec2(1e-4));
    col *= 1.0 - (1.0 - smoothstep(0.0, 1.2, min(e.x, e.y))) * 0.28;
  }
  outColor = vec4(col, 1.0);
}`;

const LODS = [1, 2, 4, 8];

export class TerrainGL {
  readonly gl: WebGL2RenderingContext;
  private prog!: WebGLProgram;
  private vaos: { vao: WebGLVertexArrayObject; count: number }[] = [];
  private inst!: WebGLBuffer;
  private instData = new Float32Array(2 * 4096);
  private heightTex: WebGLTexture | null = null;
  private infoTex: WebGLTexture | null = null;
  private fogTex: WebGLTexture | null = null;
  private fogRev = -1;
  private fogSrc: Vision | null = null;
  /** Jasność doby: 1 dzień, 0 noc. */
  light = 1;
  /** Zima: pokrywa śnieżna 0…1 i lód na płyciznach. */
  snow = 0;
  frozen = false;
  private terrainTex!: WebGLTexture;
  private world: World | null = null;
  private uploaded = new Set<number>();
  private u: Record<string, WebGLUniformLocation | null> = {};
  stats = { chunks: 0, generated: 0 };

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: !matchMedia('(pointer:coarse)').matches, alpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('Ta przeglądarka nie obsługuje WebGL2, potrzebnego do rysowania terenu.');
    this.gl = gl;
    this.init();
  }

  /**
   * Po utracie kontekstu (telefon zwalnia pamięć karty graficznej, gdy przeglądarka idzie w tło)
   * odtwarza wszystkie zasoby: shadery, siatki, tekstury i dane bieżącej mapy.
   */
  restore() {
    this.vaos = []; this.heightTex = null; this.infoTex = null; this.fogTex = null;
    this.init();
    if (this.world) this.setWorld(this.world);
  }

  private init() {
    const gl = this.gl;
    this.prog = this.program(VS, FS);
    for (const name of ['uHeight', 'uInfo', 'uTex', 'uCam', 'uScale', 'uSize', 'uDepth', 'uTime', 'uGrid', 'uClouds', 'uFog', 'uLight', 'uSnow', 'uFrozen']) this.u[name] = gl.getUniformLocation(this.prog, name);
    this.inst = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.bufferData(gl.ARRAY_BUFFER, this.instData.byteLength, gl.DYNAMIC_DRAW);
    for (const step of LODS) this.vaos.push(this.mesh(step));
    // tekstury terenu: warstwy tablicy, z mipmapami do dalekiego zoomu
    this.terrainTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.terrainTex);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, TEX_SIZE, TEX_SIZE, TERRAIN_COUNT, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildTerrainTextures());
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  }

  private program(vs: string, fs: string): WebGLProgram {
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Błąd shadera: ' + gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Błąd programu: ' + gl.getProgramInfoLog(p));
    return p;
  }

  /** Siatka jednego chunka: narożniki co `step` kafelków (rzadsza przy oddaleniu). */
  private mesh(step: number) {
    const gl = this.gl, n = CHUNK / step + 1;
    const v = new Float32Array(n * n * 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { v[(j * n + i) * 2] = i * step; v[(j * n + i) * 2 + 1] = j * step; }
    const idx = new Uint16Array((n - 1) * (n - 1) * 6);
    let k = 0;
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx.set([a, b, d, a, d, c], k); k += 6;
    }
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
    const ib = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: idx.length };
  }

  setWorld(world: World) {
    const gl = this.gl, S = world.size;
    this.world = world;
    this.uploaded.clear();
    if (this.heightTex) gl.deleteTexture(this.heightTex);
    if (this.infoTex) gl.deleteTexture(this.infoTex);
    this.heightTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, S + 1, S + 1);
    this.nearest();
    this.infoTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.infoTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8UI, S, S);
    this.nearest();
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const empty = new Uint8Array(S * S * 4).fill(255);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, S, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, empty);
    // mgła wojny: jeden bajt na kafelek, filtrowanie liniowe daje miękkie brzegi
    if (this.fogTex) gl.deleteTexture(this.fogTex);
    this.fogTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.fogTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, S, S);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, S, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(S * S).fill(255));
    this.fogRev = -1; this.fogSrc = null;
  }

  /** Przenosi zmieniony fragment mgły wojny do tekstury (null: wszystko widoczne). */
  setFog(v: Vision | null) {
    const gl = this.gl, w = this.world;
    if (!w || !this.fogTex) return;
    if (v !== this.fogSrc) {
      this.fogSrc = v; this.fogRev = -1;
      if (v) v.dirty = { x0: 0, y0: 0, x1: w.size - 1, y1: w.size - 1 };
      else {
        gl.bindTexture(gl.TEXTURE_2D, this.fogTex);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w.size, w.size, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(w.size * w.size).fill(255));
      }
    }
    if (!v || v.revision === this.fogRev) return;
    this.fogRev = v.revision;
    const d = v.takeDirty();
    if (!d) return;
    const W = d.x1 - d.x0 + 1, H = d.y1 - d.y0 + 1, S = w.size;
    const buf = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      const row = (d.y0 + y) * S + d.x0;
      for (let x = 0; x < W; x++) {
        const st = v.state(row + x);
        buf[y * W + x] = st === FOG_VISIBLE ? 255 : st === FOG_EXPLORED ? 120 : 0;
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, this.fogTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, d.x0, d.y0, W, H, gl.RED, gl.UNSIGNED_BYTE, buf);
  }

  private nearest() {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private upload(cx: number, cy: number) {
    const gl = this.gl, w = this.world!, c = w.chunk(cx, cy);
    const x0 = cx * CHUNK, y0 = cy * CHUNK;
    const info = new Uint8Array(CHUNK * CHUNK * 4);
    for (let i = 0; i < CHUNK * CHUNK; i++) {
      info[i * 4] = c.terrain[i]; info[i * 4 + 1] = c.look[i];
      // jezioro (zimą skute lodem, w przeciwieństwie do morza)
      if (c.terrain[i] === 0 && w.lakeAt(x0 + (i % CHUNK), y0 + Math.floor(i / CHUNK))) info[i * 4 + 2] = 1;
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.bindTexture(gl.TEXTURE_2D, this.infoTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, CHUNK, CHUNK, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, info);
    gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, CHUNK + 1, CHUNK + 1, gl.RED, gl.FLOAT, c.corners);
    this.uploaded.add(cy * w.chunksPerSide + cx);
  }

  render(cam: { x: number; y: number; zoom: number }, dpr: number, time: number, grid: boolean, clouds: boolean) {
    const gl = this.gl, w = this.world;
    if (gl.isContextLost()) return;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.071, 0.102, 0.122, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!w) return;
    const z = cam.zoom, cssW = this.canvas.width / dpr, cssH = this.canvas.height / dpr;
    const l = cam.x - cssW / 2 / z, r = cam.x + cssW / 2 / z, t = cam.y - cssH / 2 / z, b = cam.y + cssH / 2 / z;
    const n = w.chunksPerSide;
    const visible: number[] = [];
    const missing: [number, number, number][] = [];
    for (let cy = 0; cy < n; cy++) for (let cx = 0; cx < n; cx++) {
      const x0 = cx * CHUNK, y0 = cy * CHUNK;
      const minX = (x0 - y0 - CHUNK) * HW, maxX = (x0 - y0 + CHUNK) * HW;
      const minY = (x0 + y0) * HH - MAX_LEVEL * LH, maxY = (x0 + y0 + 2 * CHUNK) * HH;
      if (maxX < l || minX > r || maxY < t || minY > b) continue;
      if (w.hasChunk(cx, cy)) {
        if (!this.uploaded.has(cy * n + cx)) this.upload(cx, cy);
        visible.push(x0, y0);
      } else {
        const mx = (minX + maxX) / 2 - cam.x, my = (minY + maxY) / 2 - cam.y;
        missing.push([cx, cy, mx * mx + my * my]);
      }
    }
    // brakujące chunki generujemy stopniowo, najpierw te najbliżej środka ekranu
    missing.sort((a, b) => a[2] - b[2]);
    const t0 = performance.now();
    for (let i = 0; i < missing.length; i++) {
      if (i >= 2 && performance.now() - t0 > 8) break;
      const [cx, cy] = missing[i];
      w.chunk(cx, cy);
      this.upload(cx, cy);
      visible.push(cx * CHUNK, cy * CHUNK);
      this.stats.generated++;
    }
    const count = visible.length / 2;
    this.stats.chunks = count;
    if (!count) return;
    if (this.instData.length < visible.length) this.instData = new Float32Array(visible.length * 2);
    this.instData.set(visible);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.bufferData(gl.ARRAY_BUFFER, this.instData.subarray(0, visible.length), gl.DYNAMIC_DRAW);

    gl.useProgram(this.prog);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.heightTex); gl.uniform1i(this.u.uHeight, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.infoTex); gl.uniform1i(this.u.uInfo, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.terrainTex); gl.uniform1i(this.u.uTex, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.fogTex); gl.uniform1i(this.u.uFog, 3);
    gl.uniform1f(this.u.uLight, this.light);
    gl.uniform1f(this.u.uSnow, this.snow);
    gl.uniform1f(this.u.uFrozen, this.frozen ? 1 : 0);
    gl.uniform2f(this.u.uCam, cam.x, cam.y);
    gl.uniform2f(this.u.uScale, (2 * z * dpr) / this.canvas.width, (2 * z * dpr) / this.canvas.height);
    gl.uniform1f(this.u.uSize, w.size);
    gl.uniform1f(this.u.uDepth, w.size * 2 * 0.6124 + 8);
    gl.uniform1f(this.u.uTime, time);
    gl.uniform1f(this.u.uGrid, grid && z >= 0.5 ? 1 : 0);
    gl.uniform1f(this.u.uClouds, clouds ? 1 : 0);
    const lod = z >= 0.5 ? 0 : z >= 0.25 ? 1 : z >= 0.13 ? 2 : 3;
    const m = this.vaos[lod];
    gl.bindVertexArray(m.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, count);
    gl.bindVertexArray(null);
  }

  /** Ile razy kadr przez blit nie wyszedł (próbujemy kolejnego formatu bufora pośredniego, potem zwykły zrzut). */
  private grabFail = 0;

  /**
   * 0.67: kadr terenu bez zatrzymania klatki. Wołać tuż po render() (bufor rysunku jest ważny tylko w tej klatce):
   * blit wycinka (sx, sy, sw, sh w pikselach płótna, od góry) do małego bufora ow×oh na karcie, odczyt do bufora
   * pikseli (PBO) i płot; dane odbieramy kilka klatek później, gdy karta skończy. Żadnych wywołań, które czekają
   * na kartę (getError, readPixels do pamięci). Bufor wielopróbkowy (wygładzanie na komputerze) najpierw
   * rozwiązujemy w buforze tej samej wielkości (RGB8, a gdy to nie działa: RGBA8).
   * Zwraca null, gdy się nie da: wtedy zwykły zrzut.
   */
  grab(sx: number, sy: number, sw: number, sh: number, ow: number, oh: number): Promise<ImageData | null> | null {
    const gl = this.gl;
    if (gl.isContextLost()) return null;
    const ms = (gl.getParameter(gl.SAMPLES) as number) > 0, fmts = ms ? [gl.RGB8, gl.RGBA8] : [0];
    if (this.grabFail >= fmts.length) return null;
    const W = this.canvas.width, H = this.canvas.height, y0 = H - sy - sh;
    const made: { rb: WebGLRenderbuffer; fb: WebGLFramebuffer }[] = [];
    const target = (fmt: number, w: number, h: number) => {
      const rb = gl.createRenderbuffer()!, fb = gl.createFramebuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, fmt, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb); gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
      made.push({ rb, fb }); return fb;
    };
    const pbo = gl.createBuffer()!;
    const free = () => { for (const m of made) { gl.deleteFramebuffer(m.fb); gl.deleteRenderbuffer(m.rb); } gl.deleteBuffer(pbo); };
    try {
      let src: WebGLFramebuffer | null = null;
      if (ms) {
        // rozwiązanie wielopróbkowego bufora: ten sam prostokąt, bez skalowania
        const big = target(fmts[this.grabFail], W, H);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
        gl.blitFramebuffer(sx, y0, sx + sw, y0 + sh, sx, y0, sx + sw, y0 + sh, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        src = big;
      }
      const small = target(gl.RGBA8, ow, oh);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src);
      // odwrócone Y celu: wiersz 0 bufora to góra obrazu, więc odczyt daje od razu kolejność ImageData
      gl.blitFramebuffer(sx, y0, sx + sw, y0 + sh, 0, oh, ow, 0, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, small);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, ow * oh * 4, gl.STREAM_READ);
      gl.readPixels(0, 0, ow, oh, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    } catch { free(); return null; } finally {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (!sync) { free(); return null; }
    // sprawdzamy płot co klatkę (rAF): zegary setTimeout bywają głodzone przy ciężkich klatkach
    return new Promise(res => {
      let n = 0;
      const poll = () => {
        if (gl.isContextLost()) { res(null); return; }
        const st = gl.clientWaitSync(sync, 0, 0);
        if (st === gl.TIMEOUT_EXPIRED && ++n < 240) { requestAnimationFrame(poll); return; }
        gl.deleteSync(sync);
        if (st === gl.WAIT_FAILED || st === gl.TIMEOUT_EXPIRED) { free(); res(null); return; }
        const px = new Uint8ClampedArray(ow * oh * 4);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        free();
        // pusty odczyt (blit odrzucony przez sterownik): następnym razem inny format albo zwykły zrzut
        let any = false;
        for (let i = 0; i < px.length && !any; i += 4 * 97) any = px[i] + px[i + 1] + px[i + 2] > 0;
        if (!any) { this.grabFail++; res(null); return; }
        for (let i = 3; i < px.length; i += 4) px[i] = 255;
        res(new ImageData(px, ow, oh));
      };
      requestAnimationFrame(poll);
    });
  }
}
