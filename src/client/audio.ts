// Dźwięk i muzyka syntezowane na bieżąco (Web Audio): żadnych plików, więc nic nie trzeba pobierać ani licencjonować.
// Zdarzenia dźwiękowe są odczytywane ze stanu gry (trafienia, strzały, polegli, praca chłopów, komunikaty),
// dzięki czemu działa to tak samo w grze lokalnej i sieciowej.
import type { Session } from './session';
import { toScreen, toTile } from './iso';
import { T } from '../sim/terrain';
import { UNITS, daylight } from '../sim/rules';

type Sfx = 'clash' | 'hit' | 'bolt' | 'magic' | 'death' | 'chop' | 'mine' | 'build' | 'horn' | 'chime' | 'select' | 'order' | 'collapse' | 'win' | 'lose' | 'poor' | 'locked';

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
  /** Zdrowie moich budynków (oblężenie: ubytek z rąk wroga). */
  private bldHp = new Map<number, number>();
  private seenShots = new Map<string, number>();
  private corpseN = 0;
  private bldSeen = new Map<number, { x: number; y: number }>();
  private workT = new Map<number, number>();
  private msgN = 0;
  private budget = 0;
  private hornT = -99;
  /** Kiedy (performance.now) zabrzmiała odmowa: tłumi „rozkaz” zaraz po niej i dublowanie przez komunikat z symulacji. */
  private denyT = -1e9;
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
    this.heat = 0; this.festT = -99; this.want = 'osada'; this.siege = 0; this.threatT = -99; this.bldHp.clear();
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

  /** Przycisk niedostępny: brak surowców (sakiewka) albo blokada (zamek). Rozkaz wołany zaraz po nim milknie. */
  deny(kind: 'poor' | 'locked') {
    const now = performance.now();
    if (now - this.denyT < 250) return;
    this.denyT = now;
    this.play(kind, 0.6);
  }

  /** Jeden efekt dźwiękowy; vol 0..1, pan −1..1. */
  play(name: Sfx, vol = 1, pan = 0) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.sfxOn || vol < 0.03) return;
    if (name === 'order' && performance.now() - this.denyT < 300) return;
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
      // 0.70: odmowy rozróżnialne na ucho. Brak surowców: miękkie puknięcie sakiewki i dwa niskie, opadające tony.
      case 'poor':
        this.hiss(o, 'lowpass', 900, 260, 0.7, t, 0.003, 0.06, 0.22);
        this.tone(o, 'sine', 330, 300, t, 0.004, 0.09, 0.15);
        this.tone(o, 'sine', 262, 236, t + 0.1, 0.004, 0.12, 0.13);
        break;
      // Zablokowane (epoka, badanie, wymagania): stłumiony trzask zapadki i krótki zgrzyt zamka.
      case 'locked':
        this.hiss(o, 'bandpass', 2300, 1500, 4, t, 0.001, 0.03, 0.3);
        this.tone(o, 'sawtooth', 105, 82, t + 0.012, 0.004, 0.085, 0.05);
        this.hiss(o, 'bandpass', 1250, 1000, 5, t + 0.075, 0.001, 0.028, 0.24);
        break;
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
      if (prev !== undefined && u.hp < prev - 0.5 && seen(u.x, u.y, u.team)) {
        fire(Math.random() < 0.7 ? 'clash' : 'hit', u.x, u.y, u.z, 0.7);
        // napięcie walki: trafienia moich albo przy moich ludziach, tylko w widoku kamery
        const [v] = this.spatial(L, u.x, u.y, u.z);
        if (v > 0.15 && (u.team === s.me || s.friendly(u.team, s.me) || s.units.length < 400)) this.heat = Math.min(20, this.heat + 0.35);
      }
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
    for (const b of s.buildings) {
      ids.add(b.id); if (!this.bldSeen.has(b.id)) this.bldSeen.set(b.id, { x: b.x + b.size / 2, y: b.y + b.size / 2 });
      // oblężenie: moje gotowe budynki tracą zdrowie (pożar też się liczy, bo zwykle idzie za szturmem)
      if (b.team === s.me && b.done) {
        const prev = this.bldHp.get(b.id);
        // (po rundzie 10) liczy się tylko ułamek utraconego zdrowia i tylko przy wrogim wojsku obok (wilk czy pożar to jeszcze nie szturm)
        if (prev !== undefined && b.hp < prev - 0.5) {
          const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
          const foes = s.units.filter(u => u.hp > 0 && s.enemy(u.team, s.me) && !UNITS[u.type].animal && !UNITS[u.type].beast && Math.abs(u.x - cx) < 10 && Math.abs(u.y - cy) < 10).length;
          if (foes >= 3 || s.units.some(u => u.hp > 0 && s.enemy(u.team, s.me) && (u.type === 'taran' || u.type === 'katapulta' || u.type === 'trebusz') && Math.hypot(u.x - cx, u.y - cy) < 14))
            this.siege = Math.min(15, this.siege + Math.min(4, (prev - b.hp) / Math.max(1, b.maxHp) * 40));
        }
        this.bldHp.set(b.id, b.hp);
      }
    }
    if (this.bldHp.size > s.buildings.length + 50) for (const id of [...this.bldHp.keys()]) if (!ids.has(id)) this.bldHp.delete(id);
    for (const [id, p] of this.bldSeen) if (!ids.has(id)) { this.bldSeen.delete(id); fire('collapse', p.x, p.y, 0, 0.8); }
    const msgs = s.messages;
    if (this.msgN < 0) this.msgN = msgs.length;
    for (const m of msgs.slice(Math.min(this.msgN, msgs.length))) {
      if (m.kind === 'alert' && now - this.hornT > 6) { this.hornT = now; this.play('horn', 0.8); }
      else if (m.text.startsWith('Ukończono')) this.play('chime', 0.6);
      // odmowa z symulacji (np. budowa z mapy, skrót): ten sam sygnał, chyba że przycisk już zabrzmiał
      else if (m.kind === 'warn' && performance.now() - this.denyT > 1500) {
        if (/^Za mało|za mało surowców/.test(m.text)) this.deny('poor');
        else if (/potrzebna epoka|najpierw zbadaj|^Najpierw|jeszcze nie:|Możesz mieć tylko jednego/i.test(m.text)) this.deny('locked');
      }
    }
    this.msgN = msgs.length;
    this.pickMood(s, L, dt);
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

  // ---------- motywy ----------

  /** Flet: sinus z wibratem i miękkim atakiem. */
  private flute(note: number, t: number, len: number, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = midi(note);
    const vib = ctx.createOscillator(); vib.frequency.value = 5.2;
    const vg = ctx.createGain(); vg.gain.value = midi(note) * 0.006;
    vib.connect(vg); vg.connect(o.frequency);
    const breath = ctx.createBufferSource(); breath.buffer = this.noise;
    const bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = midi(note) * 2; bf.Q.value = 6;
    const bg = ctx.createGain(); bg.gain.value = vol * 0.25;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.09); g.gain.setValueAtTime(vol * 0.85, t + len * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + len);
    breath.connect(bf); bf.connect(bg); bg.connect(g);
    const p = ctx.createStereoPanner(); p.pan.value = 0.2;
    o.connect(g); g.connect(p); p.connect(this.musicBus);
    o.start(t); vib.start(t); breath.start(t, Math.random()); o.stop(t + len + 0.05); vib.stop(t + len + 0.05); breath.stop(t + len + 0.05);
  }

  /** Róg wojenny: dwie rozstrojone piły przez filtr, który otwiera się z atakiem (dźwięk dęty, mosiężny). */
  horn(note: number, t: number, len: number, vol: number) {
    const ctx = this.ctx!, f = midi(note);
    // (po rundzie 10) szczyt filtra do 2,4 kHz: róg słychać też w głośniku telefonu
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1;
    lp.frequency.setValueAtTime(f * 1.5, t); lp.frequency.linearRampToValueAtTime(Math.min(f * 4, 2400), t + 0.12); lp.frequency.linearRampToValueAtTime(Math.min(f * 2.5, 1600), t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.1); g.gain.setValueAtTime(vol * 0.8, t + len * 0.75); g.gain.linearRampToValueAtTime(0.0001, t + len);
    const p = ctx.createStereoPanner(); p.pan.value = -0.15;
    for (const d of [-6, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(lp); o.start(t); o.stop(t + len + 0.05); }
    lp.connect(g); g.connect(p); p.connect(this.musicBus);
  }

  /** Dzwonek (prosta synteza FM): zimny, szklisty dźwięk północy. */
  private bell(note: number, t: number, vol: number) {
    const ctx = this.ctx!, f = midi(note);
    const c = ctx.createOscillator(); c.type = 'sine'; c.frequency.value = f;
    const m = ctx.createOscillator(); m.type = 'sine'; m.frequency.value = f * 3.51;
    const mg = ctx.createGain(); mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 1.6);
    m.connect(mg); mg.connect(c.frequency);
    const g = ctx.createGain(); this.env(g, t, 0.004, vol, 2.6);
    const p = ctx.createStereoPanner(); p.pan.value = (Math.random() - 0.5) * 0.8;
    c.connect(g); g.connect(p); p.connect(this.musicBus);
    c.start(t); m.start(t); c.stop(t + 2.8); m.stop(t + 2.8);
  }

  /** Plama smyczków: dwa rozstrojone trójkąty z powolnym wejściem. */
  private pad(notes: number[], t: number, len: number, vol: number) {
    const ctx = this.ctx!;
    for (const n of notes) for (const det of [-6, 6]) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = midi(n); o.detune.value = det;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + len + 0.05);
    }
  }

  /** Bęben o zadanej wysokości (kocioł, tom) i grzechotka z szumu. */
  private tom(t: number, f: number, vol: number, dec = 0.3) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.45, t + dec * 0.8);
    const g = ctx.createGain(); this.env(g, t, 0.003, vol, dec);
    o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + dec + 0.05);
  }
  private shaker(t: number, vol: number) { this.hiss(this.musicBus, 'highpass', 7000, 5000, 0.7, t, 0.002, 0.07, vol); }

  /** Bieżący motyw muzyczny (pokazywany w podpowiedzi przycisku Muzyka). */
  get theme(): string { return THEMES[this.mood].name; }
  private mood: Mood = 'osada';
  private want: Mood = 'osada';
  private moodBars = 0;
  /** Napięcie walki: rośnie przy widocznych trafieniach, opada z czasem. */
  private heat = 0;
  /** Oblężenie: rośnie, gdy wróg niszczy moje budynki; opada wolniej niż napięcie walki. */
  private siege = 0;
  /** Ostatnia zapowiedź zagrożenia (pochód umarłych, najazd, bunt, potwór idzie na osadę). */
  private threatT = -99;
  /** Wielka bitwa: dodatkowa warstwa bębnów i rogów w motywie bitwy. */
  get intense(): boolean { return this.heat > 12 || this.siege > 10; }
  private festT = -99;

  /** Wybór motywu z sytuacji w grze (wołany z observe). */
  private pickMood(s: Session, L: Listener, dt: number) {
    this.heat = Math.max(0, this.heat - dt * 0.6);
    this.siege *= Math.exp(-dt / 10);
    const now = s.time;
    if (s.outcome === 'win') { this.want = 'swieto'; return; }
    const msgs = s.messages.slice(-4);
    if (msgs.some(m => /turniej|nowa epoka|zwycięstwo|wesele|święto/i.test(m.text) && now - m.t < 2)) this.festT = now;
    if (msgs.some(m => m.kind === 'alert' && /na twoją osadę|nadciąga|pochód umarłych|bunt|leci na|pod stolicą/i.test(m.text) && now - m.t < 2)) this.threatT = now;
    const [tx, ty] = toTile(L.x, L.y);
    const R = Math.max(12, 18 / Math.max(0.3, L.zoom));
    const vis = s.vision;
    const boss = s.units.some(u => (u.type === 'eenhedver' || u.type === 'grambuar' || u.type === 'smok' || u.type === 'lisciec') && u.hp > 0
      && Math.hypot(u.x - tx, u.y - ty) < R * 1.4 && (!vis || vis.visible(Math.floor(u.x), Math.floor(u.y))));
    // oblężenie osady jest ważniejsze niż potwór w kadrze: to najmocniejszy motyw
    if (this.siege > 6 || (this.mood === 'oblezenie' && this.siege > 2)) this.want = 'oblezenie';
    else if (boss) this.want = 'grozba';
    else if (this.heat > 6) { this.want = 'bitwa'; this.threatT = -99; }
    else if (this.mood === 'bitwa' && this.heat > 1.5) this.want = 'bitwa';
    else if (now - this.threatT < 45) this.want = 'grozba';
    else if (now - this.festT < 40) this.want = 'swieto';
    else {
      const tt = s.world.inBounds(Math.floor(tx), Math.floor(ty)) ? s.world.terrain(Math.floor(tx), Math.floor(ty)) : -1;
      if (tt === T.SNOWFIELD || tt === T.ICE) this.want = 'polnoc';
      else if (daylight(now) < 0.45) this.want = 'noc';
      else this.want = 'osada';
    }
  }

  /** Generowana muzyka: motywy z własną skalą, tempem, instrumentami i bębnami, zmieniane na granicy taktów. */
  private melody = 7;
  private startMusic() {
    const ctx = this.ctx!;
    this.nextNote = ctx.currentTime + 0.5;
    setInterval(() => {
      if (!this.ctx || this.ctx !== ctx) return;
      while (this.nextNote < ctx.currentTime + 0.4) this.tick();
    }, 120);
  }

  /** Jedna ósemka muzyki w czasie this.nextNote (wspólne dla gry i dla renderu offline). */
  private tick() {
    const t = this.nextNote, st = this.step16;
    // zmiana motywu na początku taktu; walka, groza i oblężenie wchodzą od razu, reszta po co najmniej dwóch taktach
    if (st === 0) {
      this.moodBars++;
      const urgent = this.want === 'bitwa' || this.want === 'grozba' || this.want === 'oblezenie';
      if (this.want !== this.mood && (urgent || this.moodBars >= 2)) {
        // nagła zmiana motywu: krótkie przyciszenie zamiast twardego cięcia
        if (urgent && this.musicOn && this.musicBus) { const gn = this.musicBus.gain; gn.cancelScheduledValues(t - 0.2); gn.setValueAtTime(0.32, Math.max(0, t - 0.2)); gn.linearRampToValueAtTime(0.1, t - 0.02); gn.linearRampToValueAtTime(0.32, t + 0.3); }
        this.mood = this.want; this.moodBars = 0; this.bar = 0; this.melody = 7;
      }
    }
    const th = THEMES[this.mood];
    const beat = 60 / th.bpm / 2;
    const scale = (deg: number, oct = 0) => th.root + th.scale[((deg % 7) + 7) % 7] + 12 * (Math.floor(deg / 7) + oct);
    if (st === 0) {
      this.chord = th.prog[this.bar % th.prog.length];
      if (this.musicOn) {
        if (th.drone) this.drone(scale(this.chord, th.droneOct ?? -1), t, beat * 8);
        if (th.pad) this.pad([scale(this.chord), scale(this.chord + 2), scale(this.chord + 4)], t, beat * 8, th.pad);
      }
    }
    if (this.musicOn) {
      const arp = th.arp[st % th.arp.length];
      // ścisłe motywy (oblężenie) grają ostinato bez losowych ozdobników: rytm ma być równy jak marsz
      if (arp !== null && (th.strict || st % 2 === 0 || Math.random() < th.busy)) {
        const n = scale(this.chord + arp);
        if (th.lead === 'bell') this.bell(n + 12, t, 0.07); else this.playPluck(n, t, th.pluck * (th.strict && st % 4 !== 0 ? 0.7 : 1));
      }
      if (th.motif) {
        // melodia z dźwięków akordu w stałej frazie (bez błądzenia i przesunięć)
        if (st === 0 || (st === 4 && th.motif.length > 4)) {
          const k = (this.bar * (th.motif.length > 4 ? 2 : 1) + (st === 4 ? 1 : 0)) % th.motif.length;
          const n = scale(this.chord + th.motif[k], 1), len = beat * (th.motif.length > 4 ? 3.6 : 7.4);
          if (th.lead === 'horn') this.horn(n, t, len, 0.085); else if (th.lead === 'flute') this.flute(n, t, len, 0.075); else this.playPluck(n, t, 0.14);
        }
      } else if (st % th.every === 0 && Math.random() < 0.8) {
        this.melody += [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)];
        this.melody = Math.max(4, Math.min(14, this.melody));
        const n = scale(this.melody, 1), off = Math.random() < 0.3 ? beat / 2 : 0;
        if (th.lead === 'flute') this.flute(n, t + off, beat * th.every * 0.9, 0.075);
        else if (th.lead === 'horn') this.horn(n, t, beat * th.every * 0.95, 0.085);
        else if (th.lead === 'bell') this.bell(n, t + off, 0.12);
        else this.playPluck(n, t + off, 0.14);
      }
      th.drums(this, st, t, this.bar);
      // wielka bitwa albo szturm: róg co dwa takty i mocniejsze uderzenia na mocnych częściach (bez rozbijania wzoru)
      if (this.intense && (this.mood === 'bitwa' || this.mood === 'oblezenie')) {
        if (st === 0 && this.bar % 2 === 1) this.horn(scale(this.chord, 0), t, beat * 3.5, 0.075);
        if (st === 0 || st === 4) this.hit('kick', t, 0.35);
      }
    }
    this.nextNote += beat;
    this.step16 = (st + 1) % 8;
    if (this.step16 === 0) this.bar++;
  }

  /**
   * Render motywu bez gry (podgląd i testy): czysta muzyka w OfflineAudioContext, równo w takcie.
   * intense: warstwa wielkiej bitwy.
   */
  async renderTheme(mood: Mood, seconds: number, intense = false): Promise<AudioBuffer> {
    const sr = 44100, off = new OfflineAudioContext(2, Math.ceil(sr * seconds), sr);
    const keep = { ctx: this.ctx, master: this.master, musicBus: this.musicBus, sfxBus: this.sfxBus, noise: this.noise, nextNote: this.nextNote, step16: this.step16, bar: this.bar, mood: this.mood, want: this.want, heat: this.heat, siege: this.siege, musicOn: this.musicOn };
    this.ctx = off as unknown as AudioContext;
    this.master = off.createGain(); this.master.gain.value = 0.8;
    const comp = off.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; this.master.connect(comp); comp.connect(off.destination);
    this.musicBus = off.createGain(); this.musicBus.gain.value = 0.32; this.musicBus.connect(this.master);
    this.sfxBus = off.createGain(); this.sfxBus.connect(this.master);
    this.noise = off.createBuffer(1, sr, sr); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.mood = mood; this.want = mood; this.nextNote = 0.05; this.step16 = 0; this.bar = 0; this.musicOn = true;
    this.heat = intense ? 15 : 0; this.siege = intense ? 20 : 0;
    while (this.nextNote < seconds - 0.5) this.tick();
    Object.assign(this, keep);
    return off.startRendering();
  }

  /** Dla wzorców bębnów w motywach. */
  hit(kind: 'kick' | 'tom' | 'low' | 'shake' | 'war', t: number, vol: number) {
    // kocioł wojenny: krótszy (0,3 s, każda ósemka osobno) i z trzaskiem skóry na ataku, słyszalnym w telefonie
    if (kind === 'war') { this.tom(t, 70, vol, 0.3); this.hiss(this.musicBus, 'bandpass', 2200, 1800, 1.2, t, 0.001, 0.015, vol * 0.25); return; }
    if (kind === 'kick') this.drum(t, vol);
    else if (kind === 'tom') this.tom(t, 160, vol, 0.22);
    else if (kind === 'low') this.tom(t, 70, vol, 0.6);
    else this.shaker(t, vol);
  }
}

type Mood = 'osada' | 'noc' | 'bitwa' | 'grozba' | 'polnoc' | 'swieto' | 'oblezenie';
interface Theme {
  name: string; bpm: number; root: number; scale: number[]; prog: number[];
  /** Burdon w basie i plama smyczków (głośność; 0 = brak). */
  drone: boolean; pad: number;
  /** Instrument melodii, wzór arpeggia (stopnie od akordu; null = pauza), gęstość ozdobników, co ile ósemek nuta melodii. */
  lead: 'pluck' | 'flute' | 'bell' | 'horn'; arp: (number | null)[]; busy: number; every: number; pluck: number;
  drums: (a: GameAudio, st: number, t: number, bar: number) => void;
  /** Oktawa burdonu względem tonacji (domyślnie −1). */
  droneOct?: number;
  /** Ścisły rytm: ostinato bez losowych ozdobników. */
  strict?: boolean;
  /** Melodia z dźwięków akordu w stałej frazie (stopnie od akordu; 4 = nuta na takt, 8 = dwie). */
  motif?: number[];
}
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10], PHRYGIAN = [0, 1, 3, 5, 7, 8, 10], MIXOLYDIAN = [0, 2, 4, 5, 7, 9, 10], HARMONIC = [0, 1, 4, 5, 7, 8, 10];
const THEMES: Record<Mood, Theme> = {
  // dzień w osadzie: dawna lutnia w skali doryjskiej
  osada: {
    name: 'Osada', bpm: 76, root: 50, scale: DORIAN, prog: [0, 0, 6, 6, 3, 3, 4, 0], drone: true, pad: 0,
    lead: 'pluck', arp: [0, 2, 4, 7, 4, 2, 0, 4], busy: 0.35, every: 4, pluck: 0.26,
    drums: (a, st, t) => { if (st === 0) a.hit('kick', t, 0.45); else if (st === 5 && Math.random() < 0.6) a.hit('kick', t, 0.15); },
  },
  // noc: wolny flet nad smyczkami, rzadkie struny
  noc: {
    name: 'Noc', bpm: 58, root: 45, scale: AEOLIAN, prog: [0, 0, 5, 5, 3, 3, 4, 4], drone: false, pad: 0.045,
    lead: 'flute', arp: [0, null, 4, null, 7, null, 4, null], busy: 0, every: 8, pluck: 0.1,
    drums: (a, st, t) => { if (st === 0 && Math.random() < 0.5) a.hit('low', t, 0.18); },
  },
  // bitwa: szybko, frygijsko, kotły i tomy
  bitwa: {
    name: 'Bitwa', bpm: 116, root: 45, scale: PHRYGIAN, prog: [0, 0, 1, 0, 6, 6, 1, 0], drone: true, pad: 0,
    lead: 'pluck', arp: [0, 0, 4, 0, 1, 0, 4, 7], busy: 0.3, every: 2, pluck: 0.2,
    drums: (a, st, t) => { if (st === 0 || st === 3 || st === 6) a.hit('low', t, 0.42); if (st === 2 || st === 7) a.hit('tom', t, 0.22); if (st % 2) a.hit('shake', t, 0.05); },
  },
  // groza: potwór w pobliżu (smok, Grambuar, Liściec): wolne, ciężkie kroki i skala harmoniczna
  grozba: {
    name: 'Groza', bpm: 60, root: 43, droneOct: 0, scale: HARMONIC, prog: [0, 0, 1, 1, 0, 0, 5, 4], drone: true, pad: 0.03,
    lead: 'pluck', arp: [0, null, null, 1, null, null, 0, null], busy: 0.1, every: 4, pluck: 0.16,
    drums: (a, st, t) => { if (st === 0 || st === 4) a.hit('low', t, 0.5); if (st === 6 && Math.random() < 0.5) a.hit('tom', t, 0.18); },
  },
  // oblężenie: wróg szturmuje osadę: szybkie kotły co ósemkę, rogi i ostra skala harmoniczna (najmocniejszy motyw)
  oblezenie: {
    name: 'Oblężenie', bpm: 120, root: 43, scale: HARMONIC, prog: [0, 0, 1, 1, 5, 5, 4, 4], drone: true, pad: 0.035,
    lead: 'horn', arp: [0, null, 0, 0, null, 0, 1, null], busy: 0, every: 8, pluck: 0.28, strict: true,
    motif: [4, 2, 0, 1, 4, 5, 4, 2],
    // marsz wojenny: fraza dwutaktowa (takt A: DUM . . DUM DUM . DUM ., takt B narasta), co cztery takty przejście na tomach
    drums: (a, st, t, bar) => {
      const fill = bar % 4 === 3, b = bar % 2 === 1;
      if (st === 0) { a.hit('war', t, 0.7); a.hit('kick', t, 0.5); }
      else if (st === 3 || st === 4 || st === 6) a.hit('war', t, st === 4 ? 0.6 : 0.45);
      else if (b && !fill && (st === 5 || st === 7)) a.hit('war', t, 0.36);
      if (fill && st >= 4) a.hit('tom', t, 0.2 + (st - 4) * 0.05);
      else if (st === 2 || (!b && st === 6)) a.hit('tom', t, 0.18);
      if (st % 2 === 1) a.hit('shake', t, 0.05);
    },
  },
  // mroźna północ: dzwonki i smyczki, bez bębnów
  polnoc: {
    name: 'Mroźna północ', bpm: 66, root: 52, scale: AEOLIAN, prog: [0, 0, 2, 2, 5, 5, 4, 4], drone: false, pad: 0.03,
    lead: 'bell', arp: [0, null, 4, null, 2, null, 7, null], busy: 0, every: 4, pluck: 0.1,
    drums: (a, st, t) => { if (st === 0 && Math.random() < 0.3) a.hit('shake', t, 0.04); },
  },
  // święto: turniej, nowa epoka, zwycięstwo: taneczny miksolidyjski z grzechotką
  swieto: {
    name: 'Święto', bpm: 104, root: 50, scale: MIXOLYDIAN, prog: [0, 0, 3, 3, 6, 6, 4, 0], drone: true, pad: 0,
    lead: 'flute', arp: [0, 4, 2, 4, 0, 4, 2, 7], busy: 0.5, every: 2, pluck: 0.16,
    drums: (a, st, t) => { if (st === 0 || st === 4) a.hit('kick', t, 0.35); if (st === 2 || st === 6) a.hit('tom', t, 0.16); a.hit('shake', t, st % 2 ? 0.04 : 0.07); },
  },
};
