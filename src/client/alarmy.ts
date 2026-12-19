// Wizualne alarmy (0.70): gdy ktoś napada na gracza, oprócz rogu (audio.ts) i komunikatu:
// - krótkie czerwone pulsowanie krawędzi ekranu (najwyżej raz na 8 s; przy ograniczeniu ruchu sama ramka),
// - strzałka przy krawędzi widoku w stronę zagrożenia, gdy jest poza kadrem (stuknięcie: kamera tam),
// - mocniejszy, dłuższy punkt na minimapie (minimap.ts, ping.alarm).
// Tylko interfejs: czyta komunikaty sesji (te same w grze lokalnej i sieciowej), niczego nie wysyła.
import type { GameMessage } from '../sim/game';

/** Alarmy, które nie są zagrożeniem (wieści, pogłoski, cudze zwycięstwa): bez winiety i strzałki. */
const NIE_ZAGROZENIE = /Pogłoska|Wieść niesie|Kamień wróżebny|pokonał legendarnego|Wkraczasz do Nawii|składają hołd|legło w gruzach|zrywa sojusz|łamie przysięgę|słabnie/;

const WINIETA_CO = 8000;   // ms: najrzadziej tyle między pulsowaniami
const WINIETA_TRWA = 1300; // ms
const STRZALKA_TRWA = 6000; // ms
const MARGINES = 44;        // px od krawędzi widoku

export interface AlarmyWidok {
  /** Pozycja kafelka na ekranie (px CSS). */
  naEkranie(x: number, y: number): [number, number];
  /** Prostokąt widocznej części mapy (między listwami). */
  kadr(): { l: number; t: number; r: number; b: number };
  /** Przeniesienie kamery na kafelek (jak „skocz do ostatniego alarmu”). */
  skocz(x: number, y: number): void;
}

export class Alarmy {
  private winieta = document.createElement('div');
  private strzalka = document.createElement('button');
  private widziane = new WeakSet<GameMessage>();
  private winietaT = -1e9;
  private winietaTimer = 0;
  private cel: { x: number; y: number; t: number } | null = null;
  private start = true;

  constructor(private w: AlarmyWidok) {
    this.winieta.className = 'alarmWin';
    this.winieta.setAttribute('aria-hidden', 'true');
    const s = this.strzalka;
    s.type = 'button';
    s.className = 'alarmStr';
    s.hidden = true;
    s.title = 'Zagrożenie poza widokiem: pokaż (Spacja)';
    s.setAttribute('aria-label', 'Zagrożenie poza widokiem: pokaż na mapie');
    s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3.5L21 12 5 20.5 8.5 12z" fill="#d12a1c" stroke="#ffd6b8" stroke-width="2" stroke-linejoin="round"/></svg><b>!</b>';
    s.addEventListener('pointerdown', e => e.stopPropagation());
    s.addEventListener('click', e => {
      e.stopPropagation();
      if (this.cel) this.w.skocz(this.cel.x, this.cel.y);
      this.ukryj();
    });
    document.body.append(this.winieta, s);
  }

  /** Nowa gra: zapomnij dawne alarmy (komunikaty z wczytanego zapisu nie budzą alarmu). */
  reset() {
    this.start = true; this.cel = null; this.winietaT = -1e9;
    this.winieta.classList.remove('on'); this.ukryj();
  }

  /**
   * Przegląd nowych komunikatów (co ~0,2 s). Zwraca miejsce nowego zagrożenia (do minimapy) albo null.
   * `czas` to czas gry: alarmy starsze niż 3 s pomijamy (wczytanie zapisu, powrót do gry sieciowej).
   */
  przegladaj(msgs: readonly GameMessage[], czas: number): { x: number; y: number } | null {
    let nowy: GameMessage | null = null;
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      if (this.widziane.has(m)) continue;
      this.widziane.add(m);
      if (this.start || m.kind !== 'alert' || m.x === undefined || m.y === undefined || czas - m.t > 3 || NIE_ZAGROZENIE.test(m.text)) continue;
      if (!nowy || m.t > nowy.t) nowy = m;
    }
    this.start = false;
    if (!nowy) return null;
    const now = performance.now();
    if (now - this.winietaT >= WINIETA_CO) {
      this.winietaT = now;
      const v = this.winieta;
      v.classList.remove('on'); void v.offsetWidth; v.classList.add('on');
      clearTimeout(this.winietaTimer);
      this.winietaTimer = window.setTimeout(() => v.classList.remove('on'), WINIETA_TRWA);
    }
    this.cel = { x: nowy.x! + 0.5, y: nowy.y! + 0.5, t: now };
    this.klatka();
    return { x: nowy.x!, y: nowy.y! };
  }

  /** Co klatkę: położenie i obrót strzałki (tani rachunek, tylko gdy jest cel). */
  klatka() {
    const c = this.cel;
    if (!c) return;
    if (performance.now() - c.t > STRZALKA_TRWA) { this.ukryj(); return; }
    const k = this.w.kadr();
    const [px, py] = this.w.naEkranie(c.x, c.y);
    if (px >= k.l + 8 && px <= k.r - 8 && py >= k.t + 8 && py <= k.b - 8) { this.ukryj(); return; } // miejsce weszło w kadr
    const cx = (k.l + k.r) / 2, cy = (k.t + k.b) / 2, dx = px - cx, dy = py - cy;
    const hx = (k.r - k.l) / 2 - MARGINES, hy = (k.b - k.t) / 2 - MARGINES;
    if (hx <= 0 || hy <= 0) { this.strzalka.hidden = true; return; }
    const f = Math.min(hx / Math.max(1e-6, Math.abs(dx)), hy / Math.max(1e-6, Math.abs(dy)));
    const s = this.strzalka;
    s.style.left = `${Math.round(cx + dx * f)}px`;
    s.style.top = `${Math.round(cy + dy * f)}px`;
    s.style.setProperty('--kat', `${Math.atan2(dy, dx)}rad`);
    s.hidden = false;
  }

  private ukryj() { this.cel = null; this.strzalka.hidden = true; }
}
