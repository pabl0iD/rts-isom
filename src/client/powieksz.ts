// 0.68: powiększenie stronicy latopisu. Na telefonie stronica w oknie jest za drobna, więc stuknięcie otwiera ją
// na pełnym ekranie: szczypanie dwoma palcami powiększa (do 6×), jeden palec przesuwa, dwukrotne stuknięcie
// przełącza powiększenie 2,5× w miejscu stuknięcia, kółko myszy powiększa przy kursorze. Zamyka przycisk ✕,
// stuknięcie (gdy stronica nie jest powiększona albo w ciemne tło), Escape i „Wstecz”.

const MAX = 6, TAP_MS = 300, TAP_PX = 10, DOUBLE_MS = 300;

export class Powieksz {
  readonly box: HTMLDivElement;
  private c: HTMLCanvasElement;
  private hint: HTMLDivElement;
  /** Rozmiar stronicy dopasowanej do ekranu (px CSS) i jej przesunięcie oraz skala. */
  private fw = 1; private fh = 1; private s = 1; private tx = 0; private ty = 0;
  private pts = new Map<number, { x: number; y: number }>();
  private pinch: { d: number; mx: number; my: number; s: number; tx: number; ty: number } | null = null;
  private drag: { x: number; y: number; tx: number; ty: number } | null = null;
  private down: { x: number; y: number; t: number; moved: boolean; multi: boolean } | null = null;
  private lastTap: { x: number; y: number; t: number } | null = null;
  private tapTimer = 0;

  constructor() {
    const box = this.box = document.createElement('div');
    box.className = 'zoomview'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Powiększona stronica latopisu');
    this.c = document.createElement('canvas');
    const close = document.createElement('button');
    close.type = 'button'; close.className = 'zclose'; close.textContent = '✕'; close.title = 'Zamknij powiększenie'; close.setAttribute('aria-label', 'Zamknij powiększenie');
    close.addEventListener('click', e => { e.stopPropagation(); this.close(); });
    close.addEventListener('pointerdown', e => e.stopPropagation());
    this.hint = document.createElement('div');
    this.hint.className = 'zhint';
    this.hint.textContent = 'Rozsuń palce, by powiększyć · stuknij, by zamknąć';
    box.append(this.c, close, this.hint);
    document.body.append(box);
    box.addEventListener('pointerdown', e => this.onDown(e));
    box.addEventListener('pointermove', e => this.onMove(e));
    box.addEventListener('pointerup', e => this.onUp(e));
    box.addEventListener('pointercancel', e => { this.pts.delete(e.pointerId); this.pinch = null; this.drag = null; this.down = null; });
    box.addEventListener('wheel', e => { e.preventDefault(); this.zoomAt(e.clientX, e.clientY, this.s * Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    // przeglądarka nie powiększa całej strony i nie przewija okna pod spodem
    box.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    addEventListener('resize', () => { if (!this.box.hidden) this.fit(); });
  }

  get open(): boolean { return !this.box.hidden; }

  /** Pokazuje kopię stronicy (płótno w pełnej rozdzielczości) dopasowaną do ekranu. */
  show(page: HTMLCanvasElement) {
    this.c.width = page.width; this.c.height = page.height;
    this.c.getContext('2d')!.drawImage(page, 0, 0);
    this.box.hidden = false;
    this.hint.classList.remove('off');
    setTimeout(() => this.hint.classList.add('off'), 3500);
    this.fit();
  }

  close() {
    if (this.box.hidden) return;
    this.box.hidden = true;
    clearTimeout(this.tapTimer);
    this.pts.clear(); this.pinch = null; this.drag = null; this.down = null; this.lastTap = null;
    // płótno zwalniamy (pełna stronica to kilka MB pamięci)
    this.c.width = this.c.height = 1;
  }

  private fit() {
    const vw = innerWidth, vh = innerHeight, m = 8, k = Math.min((vw - 2 * m) / this.c.width, (vh - 2 * m) / this.c.height);
    this.fw = this.c.width * k; this.fh = this.c.height * k;
    this.c.style.width = `${this.fw}px`; this.c.style.height = `${this.fh}px`;
    this.s = 1; this.clamp(); this.apply();
  }

  /** Przy skali 1 stronica stoi na środku; powiększona nie odjeżdża od krawędzi ekranu. */
  private clamp() {
    const vw = innerWidth, vh = innerHeight, w = this.fw * this.s, h = this.fh * this.s;
    this.tx = w <= vw ? (vw - w) / 2 : Math.min(0, Math.max(vw - w, this.tx));
    this.ty = h <= vh ? (vh - h) / 2 : Math.min(0, Math.max(vh - h, this.ty));
  }
  private apply() { this.c.style.transform = `translate(${this.tx}px,${this.ty}px) scale(${this.s})`; }

  /** Powiększenie z punktem (x, y) ekranu w miejscu. */
  private zoomAt(x: number, y: number, ns: number) {
    ns = Math.max(1, Math.min(MAX, ns));
    const px = (x - this.tx) / this.s, py = (y - this.ty) / this.s;
    this.s = ns; this.tx = x - px * ns; this.ty = y - py * ns;
    this.clamp(); this.apply();
  }

  private onDown(e: PointerEvent) {
    this.box.setPointerCapture?.(e.pointerId);
    this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.hint.classList.add('off');
    if (this.pts.size === 1) {
      this.down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, multi: false };
      this.drag = { x: e.clientX, y: e.clientY, tx: this.tx, ty: this.ty };
    } else if (this.pts.size === 2) {
      const [a, b] = [...this.pts.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, s: this.s, tx: this.tx, ty: this.ty };
      this.drag = null;
      if (this.down) this.down.multi = true;
    }
  }

  private onMove(e: PointerEvent) {
    const p = this.pts.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > TAP_PX) this.down.moved = true;
    if (this.pinch && this.pts.size >= 2) {
      const [a, b] = [...this.pts.values()], P = this.pinch;
      const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const ns = Math.max(1, Math.min(MAX, P.s * d / P.d));
      // punkt stronicy pod środkiem palców na początku szczypania zostaje pod ich obecnym środkiem
      const px = (P.mx - P.tx) / P.s, py = (P.my - P.ty) / P.s;
      this.s = ns; this.tx = mx - px * ns; this.ty = my - py * ns;
      this.clamp(); this.apply();
    } else if (this.drag) {
      this.tx = this.drag.tx + e.clientX - this.drag.x; this.ty = this.drag.ty + e.clientY - this.drag.y;
      this.clamp(); this.apply();
    }
  }

  private onUp(e: PointerEvent) {
    this.pts.delete(e.pointerId);
    if (this.pts.size === 1) {
      // z dwóch palców został jeden: przesuwa od miejsca, w którym jest
      const [a] = [...this.pts.values()];
      this.pinch = null; this.drag = { x: a.x, y: a.y, tx: this.tx, ty: this.ty };
      return;
    }
    if (this.pts.size) return;
    this.pinch = null; this.drag = null;
    const d = this.down; this.down = null;
    if (!d || d.moved || d.multi || performance.now() - d.t > TAP_MS) return;
    const now = performance.now(), x = e.clientX, y = e.clientY;
    if (this.lastTap && now - this.lastTap.t < DOUBLE_MS && Math.hypot(x - this.lastTap.x, y - this.lastTap.y) < 40) {
      // dwa stuknięcia: zbliżenie w tym miejscu albo powrót do całej stronicy
      clearTimeout(this.tapTimer); this.lastTap = null;
      if (this.s > 1.05) { this.s = 1; this.clamp(); this.apply(); } else this.zoomAt(x, y, 2.5);
      return;
    }
    this.lastTap = { x, y, t: now };
    // jedno stuknięcie zamyka (po chwili, żeby nie zamknąć przy pierwszym z dwóch); powiększoną stronicę zamyka tylko stuknięcie w tło
    const onPage = x >= this.tx && x <= this.tx + this.fw * this.s && y >= this.ty && y <= this.ty + this.fh * this.s;
    clearTimeout(this.tapTimer);
    if (this.s <= 1.05 || !onPage) this.tapTimer = window.setTimeout(() => this.close(), DOUBLE_MS);
  }
}
