import { fill, h } from './dom';

export interface Series {
  name: string;
  /** CSS color. */
  color: string;
  values: ArrayLike<number>;
  dashed?: boolean;
}

/** Small line chart with one y-axis, a crosshair, and a tooltip listing every series. */
export class LineChart {
  readonly el: HTMLElement;
  private canvas = h('canvas', null);
  private tip = h('div', { class: 'chart-tip', hidden: true });
  private blank = h('p', { class: 'chart-empty', hidden: true });
  private series: Series[] = [];
  private x: ArrayLike<number> = [];
  private hover: number | null = null;
  private top = 1;
  private bottom = 0;

  constructor(
    label: string,
    private o: { height: number; format?: (v: number) => string; /** Fixed range, otherwise fitted. */ range?: readonly [number, number]; fromZero?: boolean; /** Show the scale beside the plot. */ axis?: boolean; /** What x counts. */ unit?: string; /** Said in the middle until there is a line to draw. */ empty?: string },
  ) {
    this.el = h('div', { class: 'chart', style: `height:${o.height}px`, role: 'img', 'aria-label': label }, this.canvas, this.blank, this.tip);
    this.blank.textContent = o.empty ?? '';
    new ResizeObserver(() => this.draw()).observe(this.el);
    this.el.addEventListener('pointermove', (e) => {
      const r = this.el.getBoundingClientRect();
      this.hover = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      this.draw();
    });
    this.el.addEventListener('pointerleave', () => {
      this.hover = null;
      this.draw();
    });
  }

  set(x: ArrayLike<number>, series: Series[]): void {
    this.x = x;
    this.series = series;
    this.draw();
  }

  private draw(): void {
    const w = this.el.clientWidth;
    const { height, format = (v: number) => String(Math.round(v)) } = this.o;
    if (!w) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (this.canvas.width !== Math.round(w * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(height * dpr);
    }
    const ctx = this.canvas.getContext('2d')!;
    const css = getComputedStyle(this.el);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, height);

    let lo = Infinity;
    let hi = -Infinity;
    for (const s of this.series) {
      for (let i = 0; i < s.values.length; i++) {
        const v = s.values[i]!;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    if (this.o.range) [lo, hi] = this.o.range;
    else if (Number.isFinite(lo)) {
      if (this.o.fromZero) lo = 0;
      const pad = Math.max((hi - lo) * 0.1, Math.abs(hi) * 0.02, 0.001);
      hi += pad;
      if (!this.o.fromZero) lo = Math.max(0, lo - pad);
    } else [lo, hi] = [0, 1];
    this.top = hi;
    this.bottom = lo;

    ctx.strokeStyle = css.getPropertyValue('--line');
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const y of [0.5, Math.round(height / 2) + 0.5, height - 0.5]) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    const x0 = this.o.axis ? 40 : 0;
    const plot = w - x0;
    if (x0) {
      ctx.fillStyle = css.getPropertyValue('--ink-3');
      ctx.font = `11px ${css.fontFamily}`;
      ctx.clearRect(0, 0, x0, height);
      const label = (v: number, y: number, base: CanvasTextBaseline) => {
        ctx.textBaseline = base;
        ctx.fillText(format(Math.round(v)), 0, y);
      };
      // Nothing to read off an empty chart, and no use in the same number twice.
      if (this.series.some((s) => s.values.length) || this.o.range) {
        const mid = (hi + lo) / 2;
        label(hi, 0, 'top');
        if (Math.round(mid) !== Math.round(hi) && Math.round(mid) !== Math.round(lo)) label(mid, height / 2, 'middle');
        if (Math.round(lo) !== Math.round(hi)) label(lo, height, 'bottom');
      }
    }

    const n = this.x.length;
    this.blank.hidden = !this.o.empty || n > 1;
    this.blank.style.left = `${x0}px`;
    if (n > 1) {
      const py = (v: number) => 2 + (1 - (v - this.bottom) / (this.top - this.bottom)) * (height - 4);
      ctx.lineJoin = 'round';
      for (const s of this.series) {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2;
        ctx.setLineDash(s.dashed ? [4, 3] : []);
        ctx.beginPath();
        let pen = false;
        for (let i = 0; i < n; i++) {
          const v = s.values[i]!;
          if (!Number.isFinite(v)) {
            pen = false;
            continue;
          }
          const px = x0 + (i / (n - 1)) * plot;
          if (pen) ctx.lineTo(px, py(v));
          else ctx.moveTo(px, py(v));
          pen = true;
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    if (this.hover === null || n < 2) {
      this.tip.hidden = true;
      return;
    }
    const i = Math.round(Math.max(0, (this.hover * w - x0) / plot) * (n - 1));
    const px = x0 + (i / (n - 1)) * plot;
    ctx.strokeStyle = css.getPropertyValue('--ink-3');
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, height);
    ctx.stroke();
    fill(
      this.tip,
      h('span', { class: 'chart-tip-step' }, `${this.o.unit ?? 'step'} ${this.x[i]!.toLocaleString('en-US')}`),
      this.series
        .filter((s) => Number.isFinite(s.values[i]!))
        .map((s) => h('span', { class: 'chart-tip-row' }, h('i', { style: `background:${s.color}` }), s.name, h('b', null, format(s.values[i]!)))),
    );
    this.tip.hidden = false;
    const tw = this.tip.offsetWidth;
    this.tip.style.left = `${px + 12 + tw > w ? Math.max(0, px - tw - 12) : px + 12}px`;
  }
}
