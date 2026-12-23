import { Rng } from '../rng';

export type Fence = readonly [number, number, number, number];
export interface HerdLevel {
  name: string;
  sheep: number;
  /** Where the flock starts: center and spread. */
  from: readonly [number, number, number];
  pen: { x: number; y: number; w: number; h: number; open: 'left' | 'right' | 'top' };
  fences: Fence[];
  seconds: number;
  /** Seconds for three stars. */
  par: number;
  /** How strongly sheep keep together. */
  cohere: number;
  /** Points a sensible dog would drive the flock through on the way to the pen. */
  path: readonly (readonly [number, number])[];
}

export const HERD_LEVELS: HerdLevel[] = [
  { name: 'First flock', sheep: 12, from: [220, 210, 50], pen: { x: 540, y: 130, w: 110, h: 160, open: 'left' }, fences: [], seconds: 45, par: 15, cohere: 1, path: [] },
  { name: 'Bigger flock', sheep: 32, from: [180, 150, 80], pen: { x: 550, y: 220, w: 110, h: 150, open: 'left' }, fences: [], seconds: 60, par: 28, cohere: 1, path: [] },
  { name: 'Gap in the wall', sheep: 20, from: [140, 210, 60], pen: { x: 550, y: 40, w: 110, h: 130, open: 'left' }, fences: [[340, 0, 340, 230], [340, 340, 340, 420]], seconds: 75, par: 32, cohere: 1.1, path: [[345, 285], [440, 230]] },
  { name: 'Strangers', sheep: 18, from: [280, 210, 170], pen: { x: 540, y: 130, w: 120, h: 160, open: 'left' }, fences: [], seconds: 100, par: 45, cohere: 0.25, path: [] },
  { name: 'The long way round', sheep: 24, from: [120, 110, 50], pen: { x: 530, y: 30, w: 120, h: 130, open: 'left' }, fences: [[230, 0, 230, 260], [440, 160, 440, 420]], seconds: 90, par: 32, cohere: 1.2, path: [[235, 335], [335, 210], [445, 90]] },
];
const W = 680;
const H = 420;
/** How near the dog may come before a sheep moves off. */
export const SCARE = 90;
const TOP = 1.5;

export class HerdGame {
  readonly n: number;
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  dog = { x: 60, y: 380, tx: 60, ty: 380, angle: 0 };
  steps = 0;
  penned = 0;
  readonly fences: Fence[];
  constructor(readonly level: HerdLevel, seed = 1) {
    const rng = new Rng(seed);
    this.n = level.sheep;
    this.x = new Float32Array(this.n);
    this.y = new Float32Array(this.n);
    this.vx = new Float32Array(this.n);
    this.vy = new Float32Array(this.n);
    const [cx, cy, spread] = level.from;
    for (let i = 0; i < this.n; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = spread * Math.sqrt(rng.next());
      this.x[i] = cx + Math.cos(a) * r;
      this.y[i] = Math.min(H - 20, Math.max(20, cy + Math.sin(a) * r));
    }
    const { x, y, w, h, open } = level.pen;
    const sides: Record<string, Fence> = { left: [x, y, x, y + h], right: [x + w, y, x + w, y + h], top: [x, y, x + w, y], bottom: [x, y + h, x + w, y + h] };
    this.fences = [...level.fences, ...Object.entries(sides).filter(([side]) => side !== open).map(([, f]) => f)];
  }

  inPen(i: number): boolean {
    const { x, y, w, h } = this.level.pen;
    return this.x[i]! > x + 4 && this.x[i]! < x + w && this.y[i]! > y && this.y[i]! < y + h;
  }

  step(): void {
    const { x, y, vx, vy, n, dog, level } = this;
    this.steps++;
    const gap = Math.hypot(dog.tx - dog.x, dog.ty - dog.y);
    if (gap > 0.5) {
      const go = Math.min(3, gap);
      dog.angle = Math.atan2(dog.ty - dog.y, dog.tx - dog.x);
      dog.x += Math.cos(dog.angle) * go;
      dog.y += Math.sin(dog.angle) * go;
    }
    const ax = new Float32Array(n);
    const ay = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let seen = 0, midX = 0, midY = 0, headX = 0, headY = 0;
      const home = this.inPen(i);
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dx = x[j]! - x[i]!;
        const dy = y[j]! - y[i]!;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d < 15) {
          ax[i]! -= (dx / d) * (1 - d / 15) * 0.5;
          ay[i]! -= (dy / d) * (1 - d / 15) * 0.5;
        }
        if (d < 90) {
          seen++;
          midX += dx;
          midY += dy;
          headX += vx[j]!;
          headY += vy[j]!;
        }
      }
      const dx = x[i]! - dog.x;
      const dy = y[i]! - dog.y;
      const d = Math.hypot(dx, dy) || 1;
      const fear = d < SCARE ? (1 - d / SCARE) * (home ? 0.12 : 0.55) : 0;
      ax[i]! += (dx / d) * fear;
      ay[i]! += (dy / d) * fear;
      if (seen) {
        // Frightened sheep bunch up. Calm ones hardly bother.
        const together = level.cohere * (d < SCARE * 1.8 ? 0.0016 : 0.0004);
        ax[i]! += (midX / seen) * together + (headX / seen - vx[i]!) * 0.03;
        ay[i]! += (midY / seen) * together + (headY / seen - vy[i]!) * 0.03;
      }
      if (home) {
        // Inside is comfortable: settle toward the back.
        ax[i]! += (level.pen.x + level.pen.w * 0.6 - x[i]!) * 0.0012;
        ay[i]! += (level.pen.y + level.pen.h / 2 - y[i]!) * 0.0006;
      }
      // Keep off the edges, so nobody gets stuck in a corner.
      ax[i]! += push(x[i]!) - push(W - x[i]!);
      ay[i]! += push(y[i]!) - push(H - y[i]!);
    }
    this.penned = 0;
    for (let i = 0; i < n; i++) {
      vx[i] = (vx[i]! + ax[i]!) * 0.92;
      vy[i] = (vy[i]! + ay[i]!) * 0.92;
      const v = Math.hypot(vx[i]!, vy[i]!);
      if (v > TOP) {
        vx[i]! *= TOP / v;
        vy[i]! *= TOP / v;
      }
      x[i] = Math.min(W - 6, Math.max(6, x[i]! + vx[i]!));
      y[i] = Math.min(H - 6, Math.max(6, y[i]! + vy[i]!));
      for (const f of this.fences) this.block(i, f);
      if (this.inPen(i)) this.penned++;
    }
  }
  /** Sheep never cross a fence. The dog can jump them. */
  private block(i: number, [x1, y1, x2, y2]: Fence): void {
    const { x, y, vx, vy } = this;
    const lx = x2 - x1;
    const ly = y2 - y1;
    const t = Math.min(1, Math.max(0, ((x[i]! - x1) * lx + (y[i]! - y1) * ly) / (lx * lx + ly * ly)));
    const dx = x[i]! - (x1 + lx * t);
    const dy = y[i]! - (y1 + ly * t);
    const d = Math.hypot(dx, dy) || 0.01;
    if (d >= 7) return;
    x[i] = x1 + lx * t + (dx / d) * 7;
    y[i] = y1 + ly * t + (dy / d) * 7;
    const into = (vx[i]! * dx + vy[i]! * dy) / d;
    if (into < 0) {
      vx[i]! -= (into * dx) / d;
      vy[i]! -= (into * dy) / d;
    }
  }
  get left(): number {
    return Math.max(0, this.level.seconds - this.steps / 60);
  }
  get won(): boolean {
    return this.penned === this.n;
  }
}
const push = (d: number): number => (d < 34 ? (1 - d / 34) * 0.3 : 0);

/** A simple sheepdog: circle behind the group that is farthest from home and walk it toward the next gap. Proves that levels can be won. */
export function dogBot(g: HerdGame): void {
  const { pen, path } = g.level;
  const goals = [...path, [pen.x + 30, pen.y + pen.h / 2] as const];
  const out = Array.from({ length: g.n }, (_, i) => i).filter((i) => !g.inPen(i));
  if (!out.length) return;
  const stage = (i: number) => {
    const k = goals.findIndex(([gx]) => gx > g.x[i]! + 5);
    return k < 0 ? goals.length - 1 : k;
  };
  const least = Math.min(...out.map(stage));
  let group = out.filter((i) => stage(i) === least);
  const mean = (a: Float32Array) => group.reduce((s, i) => s + a[i]!, 0) / group.length;
  let cx = mean(g.x);
  let cy = mean(g.y);
  let [tx, ty] = goals[least] as [number, number];
  const off = (i: number) => Math.hypot(g.x[i]! - cx, g.y[i]! - cy);
  const far = group.reduce((a, b) => (off(a) > off(b) ? a : b));
  let back = 30 + 5 * Math.sqrt(group.length);
  if (off(far) > 30 + 10 * Math.sqrt(group.length)) {
    [tx, ty] = [cx, cy];
    group = [far];
    [cx, cy] = [g.x[far]!, g.y[far]!];
    back = 38;
  }
  // Beside or behind the pen, a sheep first has to come back round the front.
  if (cx > pen.x - 12) [tx, ty] = [pen.x - 80, cy < pen.y + pen.h / 2 ? Math.min(cy, pen.y - 20) : Math.max(cy, pen.y + pen.h + 20)];
  const want = Math.atan2(cy - ty, cx - tx);
  const now = Math.atan2(g.dog.y - cy, g.dog.x - cx);
  const turn = Math.atan2(Math.sin(want - now), Math.cos(want - now));
  const behind = Math.abs(turn) < 0.6;
  const a = behind ? want : now + Math.sign(turn) * 0.5;
  const r = behind ? back : back + 60;
  g.dog.tx = Math.min(W, Math.max(0, cx + Math.cos(a) * r));
  g.dog.ty = Math.min(H, Math.max(0, cy + Math.sin(a) * r));
}
