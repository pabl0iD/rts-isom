// Dźwięk i muzyka syntezowane na bieżąco (Web Audio): żadnych plików, więc nic nie trzeba pobierać ani licencjonować.
// Zdarzenia dźwiękowe są odczytywane ze stanu gry (trafienia, strzały, polegli, praca chłopów, komunikaty),
// dzięki czemu działa to tak samo w grze lokalnej i sieciowej.
import type { Session } from './session';
import { toScreen } from './iso';

type Sfx = 'clash' | 'hit' | 'bolt' | 'magic' | 'death' | 'chop' | 'mine' | 'build' | 'horn' | 'chime' | 'select' | 'order' | 'collapse' | 'win' | 'lose';

interface Listener { x: number; y: number; zoom: number; w: number; h: number; }

/** Skala doryjska od D: średniowieczne brzmienie bez fałszów. */
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noise!: AudioBuffer;
  /** Szum deszczu albo wiatru (zapętlony), głośność według pogody. */
  private weatherGain: GainNode | null = null;
  private weatherFilter: BiquadFilterNode | null = null;
  private fxSeen = new Set<string>();
  private plucks = new Map<number, AudioBuffer>();
  private lastHp = new Map<number, number>();
  private seenShots = new Map<string, number>();
  private corpseN = 0;
  private bldSeen = new Map<number, { x: number; y: number }>();
  private workT = new Map<number, number>();
  private msgN = 0;
  private budget = 0;
  private hornT = -99;
  private ended = false;
  private nextNote = 0;
  private bar = 0;
  private step16 = 0;
  private chord = 0;
  sfxOn = true;
  musicOn = true;

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem('rts-iso-audio') || '{}');
      if (typeof s.sfx === 'boolean') this.sfxOn = s.sfx;
      if (typeof s.music === 'boolean') this.musicOn = s.music;
    } catch { /* brak pamięci */ }
  }

  private save() { try { localStorage.setItem('rts-iso-audio', JSON.stringify({ sfx: this.sfxOn, music: this.musicOn })); } catch { /* bez zapisu */ } }

  /** Przeglądarki pozwalają włączyć dźwięk dopiero po geście gracza (kliknięcie, klawisz). */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(ctx.destination);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.sfxOn ? 0.9 : 0; this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.musicOn ? 0.32 : 0; this.musicBus.connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.startMusic();
  }

  setSfx(on: boolean) { this.sfxOn = on; this.save(); if (this.ctx) this.sfxBus.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.05); }
  setMusic(on: boolean) { this.musicOn = on; this.save(); if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.32 : 0, this.ctx.currentTime, 0.3); }

  /** Nowa gra: zapomnij stan poprzedniej (żeby nie zagrać setek „trafień” naraz). */
  reset() {
    this.lastHp.clear(); this.seenShots.clear(); this.bldSeen.clear(); this.workT.clear();
    this.corpseN = 0; this.msgN = -1; this.ended = false; this.hornT = -99;
  }

  // ---------- klocki syntezy ----------

  private env(g: GainNode, t: number, a: number, peak: number, dec: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  private out(vol: number, pan: number): AudioNode {
    const ctx = this.ctx!;
    const g = ctx.createGain(); g.gain.value = vol;
    const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p); p.connect(this.sfxBus);
    return g;
  }

  private tone(dest: AudioNode, type: OscillatorType, f0: number, f1: number, t: number, a: number, dec: number, peak: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + dec);
    const g = ctx.createGain(); this.env(g, t, a, peak, dec);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + a + dec + 0.05);
  }

  private hiss(dest: AudioNode, filter: BiquadFilterType, f0: number, f1: number, q: number, t: number, a: number, dec: number, peak: number) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = filter; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + a + dec);
    const g = ctx.createGain(); this.env(g, t, a, peak, dec);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 0.5); s.stop(t + a + dec + 0.05);
  }

  /** Jeden efekt dźwiękowy; vol 0..1, pan −1..1. */
  play(name: Sfx, vol = 1, pan = 0) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.sfxOn || vol < 0.03) return;
    const t = ctx.currentTime + 0.005, o = this.out(vol, pan);
    const r = (a: number, b: number) => a + Math.random() * (b - a);
    switch (name) {
      case 'clash': {
        const k = r(0.9, 1.15);
        for (const [f, p] of [[2140, 0.12], [3310, 0.08], [4870, 0.05], [6020, 0.03]]) this.tone(o, 'sine', f * k, f * k * 0.98, t, 0.002, r(0.12, 0.22), p);
        this.hiss(o, 'highpass', 3000, 3000, 0.7, t, 0.001, 0.05, 0.25);
        break;
      }
      case 'hit': this.hiss(o, 'lowpass', 700, 200, 0.8, t, 0.002, 0.09, 0.5); this.tone(o, 'sine', 140, 70, t, 0.002, 0.08, 0.3); break;
      case 'bolt': this.tone(o, 'triangle', r(190, 230), 80, t, 0.001, 0.13, 0.35); this.hiss(o, 'bandpass', 2600, 1200, 2, t, 0.001, 0.06, 0.25); break;
      case 'magic':
        this.hiss(o, 'bandpass', 380, 2400, 4, t, 0.06, 0.4, 0.4);
        this.tone(o, 'sine', 880 * r(0.95, 1.05), 1760, t, 0.05, 0.4, 0.07);
        break;
      case 'death': {
        const f = r(150, 230);
        const ctx2 = ctx, sw = ctx2.createOscillator(); sw.type = 'sawtooth';
        sw.frequency.setValueAtTime(f, t); sw.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.4);
        const bp = ctx2.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = r(650, 900); bp.Q.value = 3;
        const g = ctx2.createGain(); this.env(g, t, 0.02, 0.22, 0.38);
        sw.connect(bp); bp.connect(g); g.connect(o); sw.start(t); sw.stop(t + 0.45);
        break;
      }
      case 'chop': this.hiss(o, 'bandpass', r(800, 1100), 600, 3, t, 0.001, 0.08, 0.45); this.tone(o, 'sine', r(170, 210), 120, t, 0.001, 0.07, 0.3); break;
      case 'mine': for (const f of [r(1700, 2000), r(2600, 2900)]) this.tone(o, 'sine', f, f, t, 0.001, 0.12, 0.12); this.hiss(o, 'highpass', 2500, 2500, 1, t, 0.001, 0.03, 0.2); break;
      case 'build': this.hiss(o, 'bandpass', r(1300, 1700), 900, 2, t, 0.001, 0.05, 0.35); this.tone(o, 'square', r(280, 340), 200, t, 0.001, 0.04, 0.08); break;
      case 'horn': {
        for (const [f, d] of [[146.8, 0], [220, 0.02]]) {
          const sw = ctx.createOscillator(); sw.type = 'sawtooth'; sw.frequency.value = f;
          const lfo = ctx.createOscillator(); lfo.frequency.value = 5; const lg = ctx.createGain(); lg.gain.value = 2.5; lfo.connect(lg); lg.connect(sw.frequency);
          const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(400, t); lp.frequency.linearRampToValueAtTime(1300, t + 0.3); lp.frequency.linearRampToValueAtTime(600, t + 1.3);
          const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.25, t + d + 0.15); g.gain.setValueAtTime(0.25, t + 1.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
          sw.connect(lp); lp.connect(g); g.connect(o); sw.start(t + d); sw.stop(t + 1.6); lfo.start(t); lfo.stop(t + 1.6);
        }
        break;
      }
      case 'chime': for (const [f, p, dl] of [[880, 0.16, 0], [1318.5, 0.12, 0.12], [1760, 0.08, 0.24]]) this.tone(o, 'sine', f, f, t + dl, 0.003, 1.1, p); break;
      case 'select': this.tone(o, 'sine', 1250, 1100, t, 0.001, 0.04, 0.12); break;
      case 'order': this.tone(o, 'triangle', 520, 520, t, 0.002, 0.06, 0.15); this.tone(o, 'triangle', 780, 780, t + 0.07, 0.002, 0.07, 0.12); break;
      case 'collapse': this.hiss(o, 'lowpass', 600, 90, 0.7, t, 0.03, 1.4, 0.7); this.tone(o, 'sine', 70, 40, t, 0.02, 1.0, 0.4); break;
      case 'win': case 'lose': {
        const notes = name === 'win' ? [62, 66, 69, 74, 74] : [62, 60, 57, 53];
        notes.forEach((n, i) => {
          const tt = t + i * (name === 'win' ? 0.22 : 0.35), len = i === notes.length - 1 ? 1.4 : 0.3;
          const sw = ctx.createOscillator(); sw.type = 'sawtooth'; sw.frequency.value = midi(n);
          const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500;
          const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.2, tt + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, tt + len);
          sw.connect(lp); lp.connect(g); g.connect(o); sw.start(tt); sw.stop(tt + len + 0.05);
        });
        break;
      }
    }
  }

  // ---------- zdarzenia z gry ----------

  /** Głośność i panorama dla punktu na mapie: ciszej poza ekranem, panorama według położenia na ekranie. */
  private spatial(L: Listener, x: number, y: number, z: number): [number, number] {
    const [sx, sy] = toScreen(x, y, z);
    const dx = (sx - L.x) * L.zoom, dy = (sy - L.y) * L.zoom;
    const nx = dx / (L.w / 2), ny = dy / (L.h / 2);
    const d = Math.hypot(nx, ny);
    const zoomK = Math.min(1, 0.35 + L.zoom * 0.65);
    return [Math.max(0, 1 - Math.max(0, d - 0.8) * 0.9) * zoomK, nx * 0.7];
  }

  /** Raz na klatkę: wyciąga z gry zdarzenia i gra odpowiednie dźwięki (z limitem, żeby bitwa nie zagłuszała). */
  observe(s: Session, L: Listener, dt: number) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.budget = Math.min(10, this.budget + dt * 14);
    const vis = s.vision;
    const seen = (x: number, y: number, team: number) => !vis || s.friendly(team, s.me) || vis.visible(x, y);
    const fire = (name: Sfx, x: number, y: number, z: number, vol: number) => {
      if (this.budget < 1) return;
      const [v, p] = this.spatial(L, x, y, z);
      if (v * vol < 0.05) return;
      this.budget -= 1;
      this.play(name, v * vol, p);
    };
    const now = s.time;
    for (const u of s.units) {
      const prev = this.lastHp.get(u.id);
      if (prev !== undefined && u.hp < prev - 0.5 && seen(u.x, u.y, u.team)) fire(Math.random() < 0.7 ? 'clash' : 'hit', u.x, u.y, u.z, 0.7);
      this.lastHp.set(u.id, u.hp);
      if (u.working && u.team === s.me) {
        const next = this.workT.get(u.id) ?? now + Math.random();
        if (now >= next) {
          this.workT.set(u.id, now + 0.9 + Math.random() * 0.3);
          const kind: Sfx | null = u.type !== 'peasant' ? null : u.carry === 'wood' ? 'chop' : u.carry === 'stone' || u.carry === 'gold' || u.carry === 'iron' ? 'mine' : u.carry === 'food' ? null : 'build';
          if (kind) fire(kind, u.x, u.y, u.z, 0.45);
        }
      }
    }
    if (this.lastHp.size > s.units.length * 2 + 100) {
      const alive = new Set(s.units.map(u => u.id));
      for (const id of this.lastHp.keys()) if (!alive.has(id)) { this.lastHp.delete(id); this.workT.delete(id); }
    }
    for (const p of s.projectiles) {
      const key = `${Math.round(p.sx * 20)},${Math.round(p.sy * 20)},${Math.round(p.tx * 4)},${Math.round(p.ty * 4)}`;
      if (this.seenShots.has(key)) continue;
      this.seenShots.set(key, now);
      if (!vis || vis.visible(p.sx, p.sy)) fire(p.kind === 1 ? 'magic' : 'bolt', p.sx, p.sy, p.sz, 0.6);
    }
    if (this.seenShots.size > 300) for (const [k, t] of this.seenShots) if (now - t > 4) this.seenShots.delete(k);
    if (s.corpses.length > this.corpseN) {
      for (const c of s.corpses.slice(this.corpseN)) if (seen(c.x, c.y, c.team)) fire('death', c.x, c.y, c.z, 0.55);
    }
    this.corpseN = s.corpses.length;
    // czary
    for (const e of s.effects) {
      const key = `${e.k},${Math.round(e.t * 10)},${Math.round(e.x)},${Math.round(e.y)}`;
      if (this.fxSeen.has(key)) continue;
      this.fxSeen.add(key);
      if (!vis || vis.visible(e.x, e.y)) fire(e.k === 6 ? 'chime' : e.k === 4 ? 'collapse' : 'magic', e.x, e.y, 0, e.k === 4 ? 0.5 : 0.8);
    }
    if (this.fxSeen.size > 200) this.fxSeen.clear();
    // deszcz i wiatr
    const w = s.weather;
    if (!this.weatherGain) {
      const src = this.ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
      this.weatherFilter = this.ctx.createBiquadFilter(); this.weatherGain = this.ctx.createGain(); this.weatherGain.gain.value = 0;
      src.connect(this.weatherFilter); this.weatherFilter.connect(this.weatherGain); this.weatherGain.connect(this.sfxBus);
      src.start();
    }
    const target = w.kind === 'deszcz' ? 0.09 * w.k : w.kind === 'snieg' ? 0.05 * w.k : w.kind === 'mgla' ? 0.02 * w.k : 0;
    this.weatherFilter!.type = w.kind === 'deszcz' ? 'highpass' : 'lowpass';
    this.weatherFilter!.frequency.value = w.kind === 'deszcz' ? 1800 : 500;
    this.weatherGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.8);
    const ids = new Set<number>();
    for (const b of s.buildings) { ids.add(b.id); if (!this.bldSeen.has(b.id)) this.bldSeen.set(b.id, { x: b.x + b.size / 2, y: b.y + b.size / 2 }); }
    for (const [id, p] of this.bldSeen) if (!ids.has(id)) { this.bldSeen.delete(id); fire('collapse', p.x, p.y, 0, 0.8); }
    const msgs = s.messages;
    if (this.msgN < 0) this.msgN = msgs.length;
    for (const m of msgs.slice(Math.min(this.msgN, msgs.length))) {
      if (m.kind === 'alert' && now - this.hornT > 6) { this.hornT = now; this.play('horn', 0.8); }
      else if (m.text.startsWith('Ukończono')) this.play('chime', 0.6);
    }
    this.msgN = msgs.length;
    if (s.outcome && !this.ended) { this.ended = true; this.play(s.outcome === 'win' ? 'win' : 'lose', 0.9); }
  }

  // ---------- muzyka ----------

  /** Szarpana struna (Karplus-Strong), liczona raz dla każdej wysokości. */
  private pluck(note: number): AudioBuffer {
    let b = this.plucks.get(note);
    if (b) return b;
    const ctx = this.ctx!, sr = ctx.sampleRate, len = Math.floor(sr * 2.2);
    b = ctx.createBuffer(1, len, sr);
    const d = b.getChannelData(0), N = Math.max(2, Math.round(sr / midi(note)));
    const ring = new Float32Array(N);
    for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
    let idx = 0;
    const decay = 0.994 - Math.max(0, note - 60) * 0.0004;
    for (let i = 0; i < len; i++) {
      const nxt = (idx + 1) % N;
      const v = (ring[idx] + ring[nxt]) * 0.5 * decay;
      d[i] = ring[idx]; ring[idx] = v; idx = nxt;
    }
    this.plucks.set(note, b);
    return b;
  }

  private playPluck(note: number, t: number, vol: number) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource(); s.buffer = this.pluck(note);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    const g = ctx.createGain(); g.gain.value = vol;
    const p = ctx.createStereoPanner(); p.pan.value = (Math.random() - 0.5) * 0.5;
    s.connect(lp); lp.connect(g); g.connect(p); p.connect(this.musicBus);
    s.start(t); s.stop(t + 2.2);
  }

  private drone(root: number, t: number, len: number) {
    const ctx = this.ctx!;
    for (const [n, v] of [[root, 0.12], [root + 7, 0.07]]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.8); g.gain.setValueAtTime(v, t + len - 0.8); g.gain.linearRampToValueAtTime(0.0001, t + len);
      o.connect(lp); lp.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + len + 0.05);
    }
  }

  private drum(t: number, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.25);
    const g = ctx.createGain(); this.env(g, t, 0.003, vol, 0.3);
    o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + 0.35);
  }

  /** Generowana muzyka w stylu dawnej lutni: progresja akordów w skali doryjskiej, burdon i bęben. */
  private startMusic() {
    const ctx = this.ctx!;
    this.nextNote = ctx.currentTime + 0.5;
    const beat = 60 / 76 / 2; // ósemki przy 76 BPM
    const progression = [0, 0, 6, 6, 3, 3, 4, 0]; // stopnie skali: i, VII, IV, v
    const scale = (deg: number, oct = 0) => 50 + DORIAN[((deg % 7) + 7) % 7] + 12 * (Math.floor(deg / 7) + oct);
    let melody = 7;
    setInterval(() => {
      if (!this.ctx) return;
      while (this.nextNote < ctx.currentTime + 0.4) {
        const t = this.nextNote, st = this.step16;
        if (st % 8 === 0) {
          this.chord = progression[this.bar % progression.length];
          if (this.musicOn) this.drone(scale(this.chord, -1), t, beat * 8);
        }
        if (this.musicOn) {
          // arpeggio akordu na pierwszych taktach, potem wolniejsza melodia nad nim
          const arp = [0, 2, 4, 7, 4, 2, 0, 4][st % 8];
          if (st % 2 === 0 || Math.random() < 0.35) this.playPluck(scale(this.chord + arp), t, 0.18);
          if (st % 4 === 0 && Math.random() < 0.8) {
            melody += [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)];
            melody = Math.max(4, Math.min(14, melody));
            this.playPluck(scale(melody, 1), t + (Math.random() < 0.3 ? beat / 2 : 0), 0.14);
          }
          if (st % 8 === 0) this.drum(t, 0.35);
          else if (st % 8 === 5 && Math.random() < 0.6) this.drum(t, 0.15);
        }
        this.nextNote += beat;
        this.step16 = (st + 1) % 8;
        if (this.step16 === 0) this.bar++;
      }
    }, 120);
  }
}
