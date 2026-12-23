import { SpatialGrid } from './grid';
import { Rng } from './rng';
import { clamp, type Simulation } from './types';

export const MAX_SPECIES = 6;
export const PARTICLE_LIMITS = {
  species: [1, MAX_SPECIES],
  count: [50, 2500],
  reach: [20, 120],
  friction: [0.02, 0.6],
  force: [0.01, 0.3],
  width: [300, 1400],
  height: [300, 900],
} as const;

export interface ParticleRules {
  species: number;
  count: number;
  reach: number;
  friction: number;
  force: number;
  width: number;
  height: number;
  /** Row-major: matrix[a * species + b] is how a feels about b, from -1 to +1. */
  matrix: number[];
}

/** Below this fraction of `reach`, every pair repels. */
export const CORE = 0.3;

/** Force on a particle toward its neighbor, for distance `q` as a fraction of reach. */
export function pairForce(q: number, attraction: number): number {
  if (q >= 1) return 0;
  if (q < CORE) return q / CORE - 1;
  return attraction * (1 - Math.abs(2 * q - 1.3) / 0.7);
}

export const defaultParticleRules = (): ParticleRules => ({
  species: 4,
  count: 600,
  reach: 70,
  friction: 0.15,
  force: 0.08,
  width: 680,
  height: 420,
  matrix: chaseMatrix(4),
});

/** Each species likes itself, chases the next one, and avoids the previous one. */
export function chaseMatrix(species: number): number[] {
  const m = new Array<number>(species * species).fill(0);
  for (let a = 0; a < species; a++) {
    m[a * species + ((a + species - 1) % species)] = -0.5;
    m[a * species + ((a + 1) % species)] = 1;
    m[a * species + a] = 0.5;
  }
  return m;
}

export function randomMatrix(species: number, rng: Rng): number[] {
  return Array.from({ length: species * species }, () => Math.round(rng.range(-1, 1) * 20) / 20);
}

/** Resize a matrix, keeping values that still apply. */
export function resizeMatrix(matrix: number[], from: number, to: number): number[] {
  return Array.from({ length: to * to }, (_, i) => {
    const a = Math.floor(i / to);
    const b = i % to;
    return a < from && b < from ? matrix[a * from + b]! : a === b ? 0.4 : 0;
  });
}

/** Each value comes from one parent, with a small chance of mutation. */
export function breedMatrices(a: number[], b: number[], rng: Rng, mutation = 0.08): number[] {
  return a.map((v, i) => {
    let out = rng.chance(0.5) ? v : b[i]!;
    if (rng.chance(mutation)) out = clamp(out + rng.normal() * 0.45, -1, 1);
    return Math.round(out * 100) / 100;
  });
}

export class ParticleSim implements Simulation<ParticleRules> {
  rules: ParticleRules = defaultParticleRules();
  n = 0;
  steps = 0;
  x = new Float32Array(0);
  y = new Float32Array(0);
  vx = new Float32Array(0);
  vy = new Float32Array(0);
  species = new Uint8Array(0);
  readonly grid = new SpatialGrid();

  /** Optional outside force: positive strength attracts, negative repels. */
  pointer = { x: 0, y: 0, strength: 0, radius: 130 };

  private rng = new Rng(1);
  private sx = new Float32Array(0);
  private sy = new Float32Array(0);
  private ss = new Uint8Array(0);
  private cells = new Int32Array(9);

  constructor(seed = 1, rules: ParticleRules = defaultParticleRules()) {
    this.reset(seed, rules);
  }

  reset(seed: number, rules: ParticleRules): void {
    this.rng = new Rng(seed);
    this.rules = rules;
    this.n = 0;
    this.steps = 0;
    this.resize(rules.count);
    this.assignSpecies();
  }

  setRules(rules: ParticleRules): void {
    const old = this.rules;
    this.rules = rules;
    if (rules.width !== old.width || rules.height !== old.height) {
      const kx = rules.width / old.width;
      const ky = rules.height / old.height;
      for (let i = 0; i < this.n; i++) {
        this.x[i] = wrap(this.x[i]! * kx, rules.width);
        this.y[i] = wrap(this.y[i]! * ky, rules.height);
      }
    }
    if (rules.count !== this.n) this.resize(rules.count);
    this.assignSpecies();
  }

  private assignSpecies(): void {
    for (let i = 0; i < this.n; i++) this.species[i] = i % this.rules.species;
  }

  private resize(count: number): void {
    if (this.x.length < count) {
      const grow = (a: Float32Array) => {
        const b = new Float32Array(count);
        b.set(a);
        return b;
      };
      this.x = grow(this.x);
      this.y = grow(this.y);
      this.vx = grow(this.vx);
      this.vy = grow(this.vy);
      this.species = new Uint8Array(count);
      this.sx = new Float32Array(count);
      this.sy = new Float32Array(count);
      this.ss = new Uint8Array(count);
    }
    for (let i = this.n; i < count; i++) {
      this.x[i] = wrap(this.rng.next() * this.rules.width, this.rules.width);
      this.y[i] = wrap(this.rng.next() * this.rules.height, this.rules.height);
      this.vx[i] = 0;
      this.vy[i] = 0;
    }
    this.n = count;
  }

  step(): void {
    const { n, x, y, vx, vy, species, grid, sx, sy, ss, cells } = this;
    const { reach, matrix, width, height, force } = this.rules;
    const S = this.rules.species;
    const keep = 1 - this.rules.friction;
    const r2 = reach * reach;
    const inv = 1 / reach;
    const halfW = width / 2;
    const halfH = height / 2;

    grid.build(x, y, n, width, height, reach);
    const { order, start } = grid;
    for (let k = 0; k < n; k++) {
      const i = order[k]!;
      sx[k] = x[i]!;
      sy[k] = y[i]!;
      ss[k] = species[i]!;
    }

    const total = grid.cols * grid.rows;
    for (let c = 0; c < total; c++) {
      const from = start[c]!;
      const to = start[c + 1]!;
      if (from === to) continue;
      const blocks = grid.block(c, cells);
      for (let k = from; k < to; k++) {
        const px = sx[k]!;
        const py = sy[k]!;
        const row = ss[k]! * S;
        let fx = 0;
        let fy = 0;
        for (let b = 0; b < blocks; b++) {
          const nc = cells[b]!;
          const end = start[nc + 1]!;
          for (let j = start[nc]!; j < end; j++) {
            let dx = sx[j]! - px;
            let dy = sy[j]! - py;
            if (dx > halfW) dx -= width;
            else if (dx < -halfW) dx += width;
            if (dy > halfH) dy -= height;
            else if (dy < -halfH) dy += height;
            const d2 = dx * dx + dy * dy;
            if (d2 >= r2 || d2 === 0) continue;
            const d = Math.sqrt(d2);
            const q = d * inv;
            const f = (q < CORE ? q / CORE - 1 : matrix[row + ss[j]!]! * (1 - Math.abs(2 * q - 1.3) / 0.7)) / d;
            fx += dx * f;
            fy += dy * f;
          }
        }
        const i = order[k]!;
        vx[i] = vx[i]! * keep + fx * force;
        vy[i] = vy[i]! * keep + fy * force;
      }
    }

    if (this.pointer.strength !== 0) this.applyPointer();
    for (let i = 0; i < n; i++) {
      x[i] = wrap(x[i]! + vx[i]!, width);
      y[i] = wrap(y[i]! + vy[i]!, height);
    }
    this.steps++;
  }

  private applyPointer(): void {
    const { pointer: p, x, y, vx, vy } = this;
    const { width, height } = this.rules;
    for (let i = 0; i < this.n; i++) {
      const dx = delta(p.x - x[i]!, width);
      const dy = delta(p.y - y[i]!, height);
      const d = Math.hypot(dx, dy);
      if (d > p.radius || d < 1) continue;
      const f = (p.strength * (1 - d / p.radius)) / d;
      vx[i]! += dx * f;
      vy[i]! += dy * f;
    }
  }

  snapshot() {
    const { n } = this;
    return { rules: this.rules, n, steps: this.steps, rng: this.rng.state, x: this.x.slice(0, n), y: this.y.slice(0, n), vx: this.vx.slice(0, n), vy: this.vy.slice(0, n) };
  }
  restore(s: ReturnType<ParticleSim['snapshot']>): void {
    this.setRules(s.rules);
    this.x.set(s.x);
    this.y.set(s.y);
    this.vx.set(s.vx);
    this.vy.set(s.vy);
    this.steps = s.steps;
    this.rng.state = s.rng;
    this.pointer.strength = 0;
  }

  /** Indices within reach of particle i, found through the grid. */
  neighborsOf(i: number): number[] {
    const { x, y, grid, cells } = this;
    const { reach, width, height } = this.rules;
    grid.build(x, y, this.n, width, height, reach);
    const out: number[] = [];
    const blocks = grid.block(grid.cellAt(x[i]!, y[i]!), cells);
    for (let b = 0; b < blocks; b++) {
      for (let k = grid.start[cells[b]!]!; k < grid.start[cells[b]! + 1]!; k++) {
        const j = grid.order[k]!;
        if (j === i) continue;
        const dx = delta(x[j]! - x[i]!, width);
        const dy = delta(y[j]! - y[i]!, height);
        if (dx * dx + dy * dy < reach * reach) out.push(j);
      }
    }
    return out;
  }

  stats(): Record<string, number> {
    let speed = 0;
    for (let i = 0; i < this.n; i++) speed += Math.hypot(this.vx[i]!, this.vy[i]!);
    return { step: this.steps, particles: this.n, speed: this.n ? speed / this.n : 0 };
  }
}

/** Shortest signed offset on a wrapping axis. */
export function delta(d: number, size: number): number {
  if (d > size / 2) return d - size;
  if (d < -size / 2) return d + size;
  return d;
}

function wrap(v: number, size: number): number {
  const w = v - Math.floor(v / size) * size;
  // Float32 storage can round values just under `size` up to it.
  return Math.fround(w) >= size ? 0 : w;
}
