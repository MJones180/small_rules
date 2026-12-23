import { SpatialGrid } from './grid';
import { Rng } from './rng';
import { clamp, type Simulation } from './types';

export interface FlockRules {
  count: number;
  /** How far a bird sees. */
  sight: number;
  /** The gap each bird tries to keep. */
  space: number;
  separate: number;
  align: number;
  cohere: number;
  /** Random turning, in radians per step. */
  noise: number;
  speed: number;
  hawks: number;
  width: number;
  height: number;
}
export const FLOCK_LIMITS = { count: [20, 2000], sight: [10, 80], space: [2, 40], separate: [0, 3], align: [0, 3], cohere: [0, 3], noise: [0, 1.5], speed: [0.5, 5], hawks: [0, 6], width: [200, 1360], height: [120, 840] } as const;
export const defaultFlockRules = (): FlockRules => ({ count: 700, sight: 34, space: 11, separate: 1, align: 1, cohere: 1, noise: 0.05, speed: 2.2, hawks: 0, width: 680, height: 420 });

/** How close a hawk may come before birds bolt. */
export const FEAR = 75;
/** Cosine of the angle behind which a bird sees nothing. */
const BLIND = -0.7;

export class FlockSim implements Simulation<FlockRules> {
  rules!: FlockRules;
  steps = 0;
  n = 0;
  x = new Float32Array(0);
  y = new Float32Array(0);
  vx = new Float32Array(0);
  vy = new Float32Array(0);
  hawks: { x: number; y: number; vx: number; vy: number }[] = [];
  /** Where the player is calling from (pull 1) or scaring (pull -1). */
  pointer = { x: 0, y: 0, pull: 0, radius: 150 };
  private nx = new Float32Array(0);
  private ny = new Float32Array(0);
  private grid = new SpatialGrid();
  private block = new Int32Array(9);
  private rng = new Rng(1);

  constructor(seed = 1, rules = defaultFlockRules()) {
    this.reset(seed, rules);
  }
  reset(seed: number, rules: FlockRules): void {
    this.rng = new Rng(seed);
    this.steps = this.n = 0;
    this.hawks = [];
    this.setRules(rules);
  }
  setRules(rules: FlockRules): void {
    this.rules = rules;
    if (rules.count !== this.n) {
      for (const key of ['x', 'y', 'vx', 'vy'] as const) {
        const next = new Float32Array(rules.count);
        next.set(this[key].subarray(0, rules.count));
        this[key] = next;
      }
      this.nx = new Float32Array(rules.count);
      this.ny = new Float32Array(rules.count);
      for (let i = this.n; i < rules.count; i++) {
        const a = this.rng.range(0, Math.PI * 2);
        this.x[i] = this.rng.range(0, rules.width);
        this.y[i] = this.rng.range(0, rules.height);
        this.vx[i] = Math.cos(a) * rules.speed;
        this.vy[i] = Math.sin(a) * rules.speed;
      }
      this.n = rules.count;
    }
    while (this.hawks.length < rules.hawks) this.hawks.push({ x: this.rng.range(0, rules.width), y: 0, vx: 0, vy: rules.speed });
    this.hawks.length = rules.hawks;
  }

  step(): void {
    const { x, y, vx, vy, nx, ny, n, grid, block, rng, pointer } = this;
    const { width, height, sight, space, separate, align, cohere, noise, speed } = this.rules;
    const halfW = width / 2;
    const halfH = height / 2;
    this.steps++;
    grid.build(x, y, n, width, height, Math.max(sight, space));
    for (let i = 0; i < n; i++) {
      const mx = vx[i]!;
      const my = vy[i]!;
      const pace = Math.hypot(mx, my) || 1;
      let seen = 0;
      let headX = 0, headY = 0, midX = 0, midY = 0, pushX = 0, pushY = 0;
      const cells = grid.block(grid.cellAt(x[i]!, y[i]!), block);
      for (let c = 0; c < cells; c++) {
        const cell = block[c]!;
        for (let k = grid.start[cell]!; k < grid.start[cell + 1]!; k++) {
          const j = grid.order[k]!;
          if (j === i) continue;
          let dx = x[j]! - x[i]!;
          let dy = y[j]! - y[i]!;
          if (dx > halfW) dx -= width; else if (dx < -halfW) dx += width;
          if (dy > halfH) dy -= height; else if (dy < -halfH) dy += height;
          const d = Math.hypot(dx, dy) || 0.01;
          // 1. Keep your distance.
          if (d < space) {
            pushX -= (dx / d) * (1 - d / space);
            pushY -= (dy / d) * (1 - d / space);
          }
          if (d > sight || (dx * mx + dy * my) / (d * pace) < BLIND) continue;
          seen++;
          // 2. Match your neighbors' heading.
          headX += vx[j]!;
          headY += vy[j]!;
          // 3. Stay near the middle of them.
          midX += dx;
          midY += dy;
        }
      }
      let ax = separate * pushX * 0.35;
      let ay = separate * pushY * 0.35;
      if (seen) {
        ax += align * (headX / seen - mx) * 0.08 + cohere * (midX / seen / sight) * 0.1;
        ay += align * (headY / seen - my) * 0.08 + cohere * (midY / seen / sight) * 0.1;
      }
      for (const hawk of this.hawks) {
        const dx = wrap(x[i]! - hawk.x, width);
        const dy = wrap(y[i]! - hawk.y, height);
        const d = Math.hypot(dx, dy) || 1;
        if (d < FEAR) {
          ax += (dx / d) * (1 - d / FEAR) * 0.9;
          ay += (dy / d) * (1 - d / FEAR) * 0.9;
        }
      }
      if (pointer.pull) {
        const dx = wrap(pointer.x - x[i]!, width);
        const dy = wrap(pointer.y - y[i]!, height);
        const d = Math.hypot(dx, dy) || 1;
        if (d < pointer.radius) {
          ax += (dx / d) * pointer.pull * (pointer.pull > 0 ? 0.12 : 0.6 * (1 - d / pointer.radius));
          ay += (dy / d) * pointer.pull * (pointer.pull > 0 ? 0.12 : 0.6 * (1 - d / pointer.radius));
        }
      }
      // Turn a little at random, then settle back toward cruising speed.
      const turn = noise ? rng.normal() * noise : 0;
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      const ux = (mx + ax * speed) * cos - (my + ay * speed) * sin;
      const uy = (mx + ax * speed) * sin + (my + ay * speed) * cos;
      const now = Math.hypot(ux, uy) || 1;
      const want = clamp(now + (speed - now) * 0.15, speed * 0.6, speed * 1.6) / now;
      nx[i] = ux * want;
      ny[i] = uy * want;
    }
    // Everyone decides first, then everyone moves.
    for (let i = 0; i < n; i++) {
      vx[i] = nx[i]!;
      vy[i] = ny[i]!;
      x[i] = around(x[i]! + vx[i]!, width);
      y[i] = around(y[i]! + vy[i]!, height);
    }
    for (const hawk of this.hawks) this.hunt(hawk);
  }

  /** A hawk heads for the nearest bird. It only ever scatters them. */
  private hunt(hawk: FlockSim['hawks'][number]): void {
    const { width, height, speed } = this.rules;
    let best = Infinity;
    let tx = 1, ty = 0;
    for (let i = 0; i < this.n; i++) {
      const dx = wrap(this.x[i]! - hawk.x, width);
      const dy = wrap(this.y[i]! - hawk.y, height);
      const d = dx * dx + dy * dy;
      if (d < best) [best, tx, ty] = [d, dx, dy];
    }
    const d = Math.sqrt(best) || 1;
    hawk.vx += (tx / d) * speed * 0.05;
    hawk.vy += (ty / d) * speed * 0.05;
    const now = Math.hypot(hawk.vx, hawk.vy) || 1;
    const k = (speed * 1.25) / now;
    hawk.vx *= k;
    hawk.vy *= k;
    hawk.x = around(hawk.x + hawk.vx, width);
    hawk.y = around(hawk.y + hawk.vy, height);
  }

  /** 1 when every bird flies the same way, near 0 when headings cancel out. */
  order(): number {
    let sx = 0, sy = 0;
    for (let i = 0; i < this.n; i++) {
      const v = Math.hypot(this.vx[i]!, this.vy[i]!) || 1;
      sx += this.vx[i]! / v;
      sy += this.vy[i]! / v;
    }
    return Math.hypot(sx, sy) / Math.max(1, this.n);
  }
  snapshot() {
    return { rules: { ...this.rules }, steps: this.steps, rng: this.rng.state, x: this.x.slice(), y: this.y.slice(), vx: this.vx.slice(), vy: this.vy.slice(), hawks: this.hawks.map((k) => ({ ...k })) };
  }
  restore(s: ReturnType<FlockSim['snapshot']>): void {
    this.rules = { ...s.rules };
    this.steps = s.steps;
    this.rng.state = s.rng;
    this.n = s.x.length;
    this.x = s.x.slice();
    this.y = s.y.slice();
    this.vx = s.vx.slice();
    this.vy = s.vy.slice();
    this.nx = new Float32Array(this.n);
    this.ny = new Float32Array(this.n);
    this.hawks = s.hawks.map((k) => ({ ...k }));
  }
  stats(): Record<string, number> {
    return { step: this.steps, order: this.order() };
  }
}

const wrap = (d: number, size: number): number => (d > size / 2 ? d - size : d < -size / 2 ? d + size : d);
const around = (v: number, size: number): number => {
  const r = ((v % size) + size) % size;
  return r >= size ? 0 : r;
};
