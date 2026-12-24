import { Rng } from './rng';
import type { Simulation } from './types';

/**
 * Two chemicals on a wrapping grid (the Gray-Scott model). U is fed in
 * everywhere. V turns U into more V, and is slowly removed. U spreads twice as
 * fast as V, and that mismatch is what turns an even mixture into patterns.
 */
export interface ChemistryRules {
  feed: number;
  kill: number;
  /** How fast U and V spread. */
  spreadU: number;
  spreadV: number;
  /** Drops of V in the starting dish. */
  drops: number;
  width: number;
  height: number;
}

export const CHEMISTRY_LIMITS = {
  feed: [0.005, 0.1],
  kill: [0.03, 0.075],
  spreadU: [0.4, 1],
  spreadV: [0.1, 0.6],
  drops: [1, 80],
  width: [80, 400],
  height: [50, 250],
} as const;

/** Reactions per simulation step. Patterns grow slowly, so each step does several. */
export const REACTIONS = 8;

export const defaultChemistryRules = (): ChemistryRules => ({ feed: 0.0545, kill: 0.062, spreadU: 1, spreadV: 0.5, drops: 14, width: 256, height: 158 });

export class ChemistrySim implements Simulation<ChemistryRules> {
  rules!: ChemistryRules;
  steps = 0;
  u = new Float32Array(0);
  v = new Float32Array(0);
  private nextU = new Float32Array(0);
  private nextV = new Float32Array(0);

  constructor(seed = 1, rules: ChemistryRules = defaultChemistryRules()) {
    this.reset(seed, rules);
  }

  /** What the dish shows, roughly 0 to 1. */
  get field(): Float32Array {
    return this.v;
  }
  readonly gain = 2.6;

  reset(seed: number, rules: ChemistryRules): void {
    this.rules = rules;
    this.steps = 0;
    const size = rules.width * rules.height;
    this.u = new Float32Array(size).fill(1);
    this.v = new Float32Array(size);
    this.nextU = new Float32Array(size);
    this.nextV = new Float32Array(size);
    const rng = new Rng(seed);
    for (let i = 0; i < rules.drops; i++) this.paint(rng.next() * rules.width, rng.next() * rules.height, 2 + rng.next() * 4, 1);
  }

  setRules(rules: ChemistryRules): void {
    this.rules = rules;
  }

  /** Add V (amount 1) or wash the spot clean (amount 0). */
  paint(x: number, y: number, radius: number, amount: number): void {
    const { width: w, height: h } = this.rules;
    const r = Math.ceil(radius);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const i = ((((Math.floor(y) + dy) % h) + h) % h) * w + ((((Math.floor(x) + dx) % w) + w) % w);
        this.u[i] = amount ? 0.5 : 1;
        this.v[i] = amount ? 0.5 : 0;
      }
    }
  }

  step(): void {
    for (let k = 0; k < REACTIONS; k++) this.react();
    this.steps++;
  }

  private react(): void {
    const { u, v, nextU, nextV } = this;
    const { width: w, height: h, feed, kill, spreadU, spreadV } = this.rules;
    const drain = feed + kill;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const up = (y ? y - 1 : h - 1) * w;
      const down = (y === h - 1 ? 0 : y + 1) * w;
      // Three columns above, beside, and below this cell. Moving one cell along needs only the next column.
      let uAL = u[up + w - 1]!, uL = u[row + w - 1]!, uBL = u[down + w - 1]!;
      let vAL = v[up + w - 1]!, vL = v[row + w - 1]!, vBL = v[down + w - 1]!;
      let uA = u[up]!, a = u[row]!, uB = u[down]!;
      let vA = v[up]!, b = v[row]!, vB = v[down]!;
      for (let x = 0; x < w; x++) {
        const r = x === w - 1 ? 0 : x + 1;
        const uAR = u[up + r]!, uR = u[row + r]!, uBR = u[down + r]!;
        const vAR = v[up + r]!, vR = v[row + r]!, vBR = v[down + r]!;
        // How much more there is around this cell than in it.
        const flowU = 0.2 * (uA + uB + uL + uR) + 0.05 * (uAL + uAR + uBL + uBR) - a;
        const flowV = 0.2 * (vA + vB + vL + vR) + 0.05 * (vAL + vAR + vBL + vBR) - b;
        const reaction = a * b * b;
        nextU[row + x] = a + spreadU * flowU - reaction + feed * (1 - a);
        nextV[row + x] = b + spreadV * flowV + reaction - drain * b;
        uAL = uA; uL = a; uBL = uB;
        uA = uAR; a = uR; uB = uBR;
        vAL = vA; vL = b; vBL = vB;
        vA = vAR; b = vR; vB = vBR;
      }
    }
    this.u = nextU;
    this.v = nextV;
    this.nextU = u;
    this.nextV = v;
  }

  snapshot() {
    return { rules: this.rules, steps: this.steps, u: this.u.slice(), v: this.v.slice() };
  }
  restore(s: ReturnType<ChemistrySim['snapshot']>): void {
    this.rules = s.rules;
    this.steps = s.steps;
    this.u = s.u.slice();
    this.v = s.v.slice();
    this.nextU = new Float32Array(s.u.length);
    this.nextV = new Float32Array(s.u.length);
  }

  /** Share of the dish holding a visible amount of V. */
  coverage(): number {
    let n = 0;
    for (let i = 0; i < this.v.length; i++) if (this.v[i]! > 0.12) n++;
    return n / this.v.length;
  }
  stats(): Record<string, number> {
    return { step: this.steps, coverage: this.coverage() };
  }
}
