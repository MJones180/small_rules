import { Rng } from './rng';
import { clamp, type Simulation } from './types';

/**
 * Lenia: the Game of Life with everything made smooth. Cells hold any value
 * from 0 to 1, neighbors are weighted by a soft ring, and each cell grows or
 * shrinks a little depending on how close its neighborhood is to a sweet spot.
 */
export type LeniaStart = 'gliders' | 'soup';

export interface LeniaRules {
  /** Radius of the ring each cell senses. */
  radius: number;
  /** The neighborhood value that makes a cell grow. */
  center: number;
  /** How far from the center still counts as good. */
  tolerance: number;
  /** Steps per unit of time. Higher is smoother and slower. */
  pace: number;
  start: LeniaStart;
  /** How many gliders or patches of soup to begin with. */
  count: number;
  width: number;
  height: number;
}

export const LENIA_LIMITS = {
  radius: [6, 18],
  center: [0.08, 0.4],
  tolerance: [0.005, 0.08],
  pace: [4, 30],
  count: [1, 24],
  width: [60, 240],
  height: [40, 150],
} as const;

export const defaultLeniaRules = (): LeniaRules => ({ radius: 13, center: 0.15, tolerance: 0.015, pace: 10, start: 'gliders', count: 5, width: 170, height: 105 });

/** Orbium, the first glider found in Lenia, by Bert Wang-Chak Chan. Hundredths, 20 by 20. */
const ORBIUM = [
  '0,0,0,0,0,0,10,14,10,0,0,3,3,0,0,30,0,0,0,0', '0,0,0,0,0,8,24,30,30,18,14,15,16,15,9,20,0,0,0,0', '0,0,0,0,0,15,34,44,46,38,18,14,11,13,19,18,45,0,0,0', '0,0,0,0,6,13,39,50,50,37,6,0,0,0,2,16,68,0,0,0',
  '0,0,0,11,17,17,33,40,38,28,14,0,0,0,0,0,18,42,0,0', '0,0,9,18,13,6,8,26,32,32,27,0,0,0,0,0,0,82,0,0', '27,0,16,12,0,0,0,25,38,44,45,34,0,0,0,0,0,22,17,0', '0,7,20,2,0,0,0,31,48,57,60,57,0,0,0,0,0,0,49,0',
  '0,59,19,0,0,0,0,20,57,69,76,76,49,0,0,0,0,0,36,0', '0,58,19,0,0,0,0,0,67,83,90,92,87,12,0,0,0,0,22,7', '0,0,46,0,0,0,0,0,70,93,100,100,100,61,0,0,0,0,18,11', '0,0,82,0,0,0,0,0,47,100,100,98,100,96,27,0,0,0,19,10',
  '0,0,46,0,0,0,0,0,25,100,100,84,92,97,54,14,4,10,21,5', '0,0,0,40,0,0,0,0,9,80,100,82,80,85,63,31,18,19,20,1', '0,0,0,36,10,0,0,0,5,54,86,79,74,72,60,39,28,24,13,0', '0,0,0,1,30,7,0,0,8,36,64,70,64,60,51,39,29,19,4,0',
  '0,0,0,0,10,24,14,10,15,29,45,53,52,46,40,31,21,8,0,0', '0,0,0,0,0,8,21,21,22,29,36,39,37,33,26,18,9,0,0,0', '0,0,0,0,0,0,3,13,19,22,24,24,23,18,13,5,0,0,0,0', '0,0,0,0,0,0,0,0,2,6,8,9,7,5,1,0,0,0,0,0',
].map((r) => r.split(',').map((v) => Number(v) / 100));

/** Growth between -1 and +1: best when the neighborhood equals `center`. */
export const growth = (u: number, center: number, width: number): number => 2 * Math.exp(-((u - center) ** 2) / (2 * width * width)) - 1;

/** Weight of a neighbor at distance `r`, as a fraction of the radius: a soft ring that peaks halfway out. */
export const ring = (r: number): number => (r <= 0 || r >= 1 ? 0 : Math.exp(4 - 1 / (r * (1 - r))));

export class LeniaSim implements Simulation<LeniaRules> {
  rules!: LeniaRules;
  steps = 0;
  cells = new Float32Array(0);
  readonly gain = 1;
  private sum = new Float32Array(0);
  /** One entry per kernel row: vertical offset, first horizontal offset, and weights. */
  private kernel: { dy: number; from: number; weights: Float32Array }[] = [];

  constructor(seed = 1, rules: LeniaRules = defaultLeniaRules()) {
    this.reset(seed, rules);
  }
  get field(): Float32Array {
    return this.cells;
  }

  reset(seed: number, rules: LeniaRules): void {
    this.rules = rules;
    this.steps = 0;
    this.cells = new Float32Array(rules.width * rules.height);
    this.prepare();
    const rng = new Rng(seed);
    for (let k = 0; k < rules.count; k++) {
      // Spread starts over a jittered grid so gliders rarely begin on top of each other.
      const cols = Math.ceil(Math.sqrt((rules.count * rules.width) / rules.height));
      const rows = Math.ceil(rules.count / cols);
      const x = ((k % cols) + 0.35 + rng.next() * 0.3) * (rules.width / cols);
      const y = (Math.floor(k / cols) + 0.35 + rng.next() * 0.3) * (rules.height / rows);
      if (rules.start === 'gliders') this.glider(x, y, rng.int(4));
      else {
        const size = Math.round(rules.radius * rng.range(1.2, 2.2));
        for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) this.set(x + i, y + j, rng.next());
      }
    }
  }

  setRules(rules: LeniaRules): void {
    const remake = rules.radius !== this.rules.radius;
    this.rules = rules;
    if (remake) this.prepare();
  }

  private prepare(): void {
    const { radius: R, width, height } = this.rules;
    let total = 0;
    this.kernel = [];
    for (let dy = -R; dy <= R; dy++) {
      const half = Math.floor(Math.sqrt(Math.max(0, R * R - dy * dy)));
      const weights = Float32Array.from({ length: half * 2 + 1 }, (_, i) => ring(Math.hypot(i - half, dy) / R));
      total += weights.reduce((a, b) => a + b, 0);
      this.kernel.push({ dy, from: -half, weights });
    }
    for (const k of this.kernel) for (let i = 0; i < k.weights.length; i++) k.weights[i]! /= total;
    this.sum = new Float32Array((width + 2 * R) * (height + 2 * R));
  }

  private set(x: number, y: number, v: number): void {
    const { width: w, height: h } = this.rules;
    this.cells[(((Math.floor(y) % h) + h) % h) * w + (((Math.floor(x) % w) + w) % w)] = v;
  }

  /** Place an Orbium, turned by quarter turns and scaled to the current radius. */
  glider(x: number, y: number, turns: number): void {
    const k = this.rules.radius / 13;
    const n = Math.round(20 * k);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        let [a, b] = [Math.min(19, Math.floor(i / k)), Math.min(19, Math.floor(j / k))];
        for (let t = 0; t < turns; t++) [a, b] = [b, 19 - a];
        this.set(x + i - n / 2, y + j - n / 2, ORBIUM[b]![a]!);
      }
    }
  }

  paint(x: number, y: number, radius: number, amount: number): void {
    const r = Math.ceil(radius);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.hypot(dx, dy) / radius;
        // A soft dab: hard edges tend to die at once.
        if (d < 1) this.set(x + dx, y + dy, amount ? 0.9 * (1 - d * d) : 0);
      }
    }
  }

  step(): void {
    const { cells, sum, kernel } = this;
    const { radius: R, width: w, height: h, center, tolerance, pace } = this.rules;
    const W = w + 2 * R;
    sum.fill(0);
    // Every live cell adds itself to the cells that can sense it. Empty space costs nothing.
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const a = cells[y * w + x]!;
        if (a < 0.0005) continue;
        for (let k = 0; k < kernel.length; k++) {
          const { dy, from, weights } = kernel[k]!;
          const at = (y + R + dy) * W + x + R + from;
          for (let i = 0; i < weights.length; i++) sum[at + i]! += a * weights[i]!;
        }
      }
    }
    // Fold what spilled over each edge back in on the far side.
    const H = h + 2 * R;
    for (let y = 0; y < H; y++) {
      const row = y * W;
      for (let i = 0; i < R; i++) {
        sum[row + w + i]! += sum[row + i]!;
        sum[row + R + i]! += sum[row + R + w + i]!;
      }
    }
    for (let i = 0; i < R; i++) {
      for (let x = R; x < R + w; x++) {
        sum[(h + i) * W + x]! += sum[i * W + x]!;
        sum[(R + i) * W + x]! += sum[(R + h + i) * W + x]!;
      }
    }
    const inv = 1 / (2 * tolerance * tolerance);
    const dt = 1 / pace;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const d = sum[(y + R) * W + x + R]! - center;
        const g = 2 * Math.exp(-d * d * inv) - 1;
        cells[i] = clamp(cells[i]! + dt * g, 0, 1);
      }
    }
    this.steps++;
  }

  snapshot() {
    return { rules: this.rules, steps: this.steps, cells: this.cells.slice() };
  }
  restore(s: ReturnType<LeniaSim['snapshot']>): void {
    this.rules = s.rules;
    this.steps = s.steps;
    this.cells = s.cells.slice();
    this.prepare();
  }

  mass(): number {
    let m = 0;
    for (let i = 0; i < this.cells.length; i++) m += this.cells[i]!;
    return m;
  }
  coverage(): number {
    let n = 0;
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i]! > 0.1) n++;
    return n / this.cells.length;
  }
  stats(): Record<string, number> {
    return { step: this.steps, mass: this.mass(), coverage: this.coverage() };
  }
}
