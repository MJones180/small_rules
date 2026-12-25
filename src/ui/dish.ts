import { h } from './dom';

export interface DishPress {
  x: number;
  y: number;
  /** Shift, Alt, or the right button: the opposite of the current tool. */
  alt: boolean;
}

/**
 * The canvas a world is drawn on. Fits the world into the space available,
 * reports pointer and keyboard presses in world coordinates.
 */
export class Dish {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly overlay = h('div', { class: 'dish-overlay' });
  readonly dish: HTMLElement;
  readonly el: HTMLElement;
  /** Canvas pixels per world unit. */
  scale = 1;
  width = 680;
  height = 420;
  /** Keyboard cursor in world coordinates, while the dish has keyboard focus. */
  cursor: { x: number; y: number } | null = null;

  onPress: (p: DishPress) => void = () => {};
  onDrag: (p: DishPress) => void = () => {};
  onRelease: () => void = () => {};
  /** Every move of the pointer or keyboard cursor, pressed or not. */
  onHover: (p: { x: number; y: number }) => void = () => {};
  onResize: () => void = () => {};

  private held = false;
  /** The finger or mouse doing the drawing. Others are ignored, or the brush would jump between them. */
  private finger = -1;

  constructor(label: string, help: string) {
    this.canvas = h('canvas', { tabindex: 0, role: 'img', 'aria-label': `${label}. ${help}` });
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
    this.dish = h('div', { class: 'dish' }, this.canvas, this.overlay);
    this.el = h('div', { class: 'dish-slot' }, this.dish);
    // Fitting changes the height of the stage, so it waits for the browser to finish measuring.
    new ResizeObserver(() => requestAnimationFrame(() => this.fit())).observe(this.el);
    this.listen();
  }

  setWorld(width: number, height: number): void {
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.fit();
  }

  private fit(): void {
    const w = this.el.clientWidth;
    if (!w) return;
    // In stacked layouts the slot has no height of its own, so width decides.
    const stacked = getComputedStyle(this.el).getPropertyValue('--stacked').trim() === '1';
    // Tells the stage how tall the dish can get at this width, so that no gap opens up below it.
    this.el.parentElement?.style.setProperty('--want', `${Math.ceil((w * this.height) / this.width)}px`);
    const k = stacked ? w / this.width : Math.min(w / this.width, this.el.clientHeight / this.height);
    if (k <= 0) return;
    const cssW = Math.floor(this.width * k);
    const cssH = Math.floor(this.height * k);
    this.dish.style.width = `${cssW}px`;
    this.dish.style.height = `${cssH}px`;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));
    this.scale = this.canvas.width / this.width;
    this.onResize();
  }

  private toWorld(e: PointerEvent): DishPress {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: Math.min(this.width - 0.001, Math.max(0, ((e.clientX - r.left) / r.width) * this.width)),
      y: Math.min(this.height - 0.001, Math.max(0, ((e.clientY - r.top) / r.height) * this.height)),
      alt: e.shiftKey || e.altKey || (e.buttons & 2) !== 0,
    };
  }

  private listen(): void {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      if (this.held && !this.cursor) return;
      this.finger = e.pointerId;
      c.setPointerCapture(e.pointerId);
      this.cursor = null;
      this.held = true;
      this.onHover(this.toWorld(e));
      this.onPress(this.toWorld(e));
    });
    c.addEventListener('pointermove', (e) => {
      if (this.held && !this.cursor && e.pointerId !== this.finger) return;
      this.onHover(this.toWorld(e));
      if (this.held && !this.cursor) for (const p of e.getCoalescedEvents?.() ?? [e]) this.onDrag(this.toWorld(p));
    });
    const release = () => {
      if (!this.held) return;
      this.held = false;
      this.onRelease();
    };
    for (const end of ['pointerup', 'pointercancel'] as const) c.addEventListener(end, (e) => e.pointerId === this.finger && release());
    c.addEventListener('blur', () => {
      release();
      this.cursor = null;
    });
    // Arrows move a cursor, Enter presses, Enter again lets go.
    c.addEventListener('keydown', (e) => {
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (dir) {
        e.preventDefault();
        this.cursor ??= { x: this.width / 2, y: this.height / 2 };
        const pace = this.cursorStep * (e.shiftKey ? 5 : 1);
        this.cursor.x = (this.cursor.x + dir[0]! * pace + this.width) % this.width;
        this.cursor.y = (this.cursor.y + dir[1]! * pace + this.height) % this.height;
        this.onHover(this.cursor);
        if (this.held) this.onDrag({ ...this.cursor, alt: false });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this.cursor ??= { x: this.width / 2, y: this.height / 2 };
        if (this.held) release();
        else {
          this.held = true;
          this.onPress({ ...this.cursor, alt: e.shiftKey });
        }
      } else if (e.key === 'Escape') release();
    });
  }

  /** World units moved per arrow press. */
  cursorStep = 12;

  drawCursor(): void {
    if (!this.cursor) return;
    const { ctx, scale } = this;
    const x = this.cursor.x * scale;
    const y = this.cursor.y * scale;
    const r = 9 * (window.devicePixelRatio || 1);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5 * (window.devicePixelRatio || 1);
    ctx.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      ctx.moveTo(x + dx * r * 0.45, y + dy * r * 0.45);
      ctx.lineTo(x + dx * r * 1.5, y + dy * r * 1.5);
    }
    ctx.stroke();
  }

  thumbnail(): string {
    const w = 360;
    const out = h('canvas', { width: w, height: Math.round(w * 0.62) });
    const ctx = out.getContext('2d')!;
    const k = Math.max(out.width / this.canvas.width, out.height / this.canvas.height);
    const dw = this.canvas.width * k;
    const dh = this.canvas.height * k;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.canvas, (out.width - dw) / 2, (out.height - dh) / 2, dw, dh);
    return out.toDataURL('image/jpeg', 0.82);
  }
}
