import { delta, ParticleSim, type ParticleRules } from './particles';

/**
 * A behavioral fingerprint: what a dish does, not where its particles are.
 *
 * - spacing:  for each pair of species, how crowded each distance band is
 *             relative to an even spread (a radial distribution function)
 * - speed:    average speed of each species
 * - pursuit:  how fast each species closes in on each other one. Spacing is
 *             symmetric, so without this "A chases B" looks like "B chases A".
 * - clusters: how many clumps, how big, and how many loners
 */
export interface Fingerprint {
  species: number;
  spacing: number[];
  speed: number[];
  pursuit: number[];
  clusters: number[];
}

const BINS = 12;
const RANGE = 1.5; // in multiples of reach
const LINK = 0.24; // particles closer than this fraction of reach share a cluster

export class FingerprintRecorder {
  private samples = 0;
  private readonly S: number;
  private readonly spacing: Float64Array;
  private readonly speed: Float64Array;
  private readonly closing: Float64Array;
  private readonly closingN: Float64Array;
  private readonly clusters = new Float64Array(3);
  private parent = new Int32Array(0);
  private size = new Int32Array(0);

  constructor(species: number) {
    this.S = species;
    this.spacing = new Float64Array(species * species * BINS);
    this.speed = new Float64Array(species);
    this.closing = new Float64Array(species * species);
    this.closingN = new Float64Array(species * species);
  }

  private find(i: number): number {
    const p = this.parent;
    while (p[i] !== i) {
      p[i] = p[p[i]!]!;
      i = p[i]!;
    }
    return i;
  }

  sample(sim: ParticleSim): void {
    const { n, x, y, vx, vy, species } = sim;
    const { width, height, reach } = sim.rules;
    const { S, spacing, closing, closingN } = this;
    if (this.parent.length < n) {
      this.parent = new Int32Array(n);
      this.size = new Int32Array(n);
    }
    for (let i = 0; i < n; i++) this.parent[i] = i;
    const max = reach * RANGE;
    const max2 = max * max;
    const link2 = (reach * LINK) ** 2;
    const reach2 = reach * reach;
    const perBin = BINS / max;

    for (let i = 0; i < n; i++) {
      const a = species[i]!;
      const xi = x[i]!;
      const yi = y[i]!;
      const vxi = vx[i]!;
      const vyi = vy[i]!;
      this.speed[a]! += Math.sqrt(vxi * vxi + vyi * vyi);
      for (let j = i + 1; j < n; j++) {
        const dx = delta(x[j]! - xi, width);
        const dy = delta(y[j]! - yi, height);
        const d2 = dx * dx + dy * dy;
        if (d2 >= max2 || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const b = species[j]!;
        const bin = (d * perBin) | 0;
        spacing[(a * S + b) * BINS + bin]!++;
        spacing[(b * S + a) * BINS + bin]!++;
        if (d2 < reach2) {
          closing[a * S + b]! += (vxi * dx + vyi * dy) / d;
          closing[b * S + a]! -= (vx[j]! * dx + vy[j]! * dy) / d;
          closingN[a * S + b]!++;
          closingN[b * S + a]!++;
        }
        if (d2 < link2) {
          const ra = this.find(i);
          const rb = this.find(j);
          if (ra !== rb) this.parent[ra] = rb;
        }
      }
    }

    this.size.fill(0);
    for (let i = 0; i < n; i++) this.size[this.find(i)]!++;
    let count = 0;
    let weighted = 0;
    let loners = 0;
    for (let i = 0; i < n; i++) {
      const s = this.size[i]!;
      if (s >= 3) count++;
      else loners += s;
      weighted += s * s;
    }
    this.clusters[0]! += count / n;
    this.clusters[1]! += weighted / n / n; // share of the dish in a typical particle's cluster
    this.clusters[2]! += loners / n;
    this.samples++;
  }

  /** Clump count and share of loners, averaged over the samples so far. */
  clumps(particles: number): { count: number; loners: number } {
    return { count: (this.clusters[0]! / this.samples) * particles, loners: this.clusters[2]! / this.samples };
  }

  result(sim: ParticleSim): Fingerprint {
    const { S, samples } = this;
    const { width, height, reach } = sim.rules;
    const perSpecies = Array.from({ length: S }, (_, s) => Math.ceil((sim.n - s) / S));
    const width1 = (reach * RANGE) / BINS;
    const spacing: number[] = [];
    for (let a = 0; a < S; a++) {
      for (let b = a; b < S; b++) {
        for (let k = 0; k < BINS; k++) {
          const ring = Math.PI * width1 * width1 * ((k + 1) ** 2 - k ** 2);
          const expected = (perSpecies[a]! * perSpecies[b]! * ring) / (width * height);
          // The log keeps one very dense band from drowning out the rest.
          spacing.push(Math.log1p(this.spacing[(a * S + b) * BINS + k]! / samples / expected));
        }
      }
    }
    return {
      species: S,
      spacing,
      speed: Array.from(this.speed, (v, s) => v / samples / perSpecies[s]!),
      pursuit: Array.from(this.closing, (v, i) => (this.closingN[i] ? v / this.closingN[i]! : 0)),
      clusters: Array.from(this.clusters, (v) => v / samples),
    };
  }
}

export interface MeasureOptions {
  settle: number;
  window: number;
  every: number;
}
export const MEASURE: MeasureOptions = { settle: 700, window: 700, every: 10 };

/** Let a fresh dish settle, then average its behavior over a window. */
export function measure(rules: ParticleRules, seeds: readonly number[], opt: MeasureOptions = MEASURE): Fingerprint {
  return averageFingerprints(
    seeds.map((seed) => {
      const sim = new ParticleSim(seed, rules);
      for (let i = 0; i < opt.settle; i++) sim.step();
      const rec = new FingerprintRecorder(rules.species);
      for (let i = 0; i < opt.window; i++) {
        sim.step();
        if (i % opt.every === 0) rec.sample(sim);
      }
      return rec.result(sim);
    }),
  );
}

export function averageFingerprints(all: Fingerprint[]): Fingerprint {
  const avg = (key: 'spacing' | 'speed' | 'pursuit' | 'clusters') =>
    all[0]![key].map((_, i) => all.reduce((s, f) => s + f[key][i]!, 0) / all.length);
  return {
    species: all[0]!.species,
    spacing: avg('spacing'),
    speed: avg('speed'),
    pursuit: avg('pursuit'),
    clusters: avg('clusters'),
  };
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/** Raw differences, each roughly 0 for identical behavior and 1 for clearly different. */
export function differences(a: Fingerprint, b: Fingerprint) {
  const spacing = mean(a.spacing.map((v, i) => Math.abs(v - b.spacing[i]!))) / 0.5;
  const speed = mean(a.speed.map((v, i) => Math.abs(Math.log((v + 0.05) / (b.speed[i]! + 0.05))))) / 0.7;
  const scale = 0.05 + (mean(a.speed) + mean(b.speed)) / 2;
  const pursuit = mean(a.pursuit.map((v, i) => Math.abs(v - b.pursuit[i]!))) / scale / 0.3;
  const clusters =
    (Math.abs(Math.log((a.clusters[0]! + 0.01) / (b.clusters[0]! + 0.01))) / 0.9 +
      Math.abs(Math.sqrt(a.clusters[1]!) - Math.sqrt(b.clusters[1]!)) / 0.35 +
      Math.abs(a.clusters[2]! - b.clusters[2]!) / 0.3) /
    3;
  return { spacing, speed, pursuit, clusters };
}

export interface Match {
  /** Overall, 0 to 100. */
  total: number;
  spacing: number;
  motion: number;
  clusters: number;
}

export function compare(target: Fingerprint, other: Fingerprint): Match {
  const d = differences(target, other);
  const motion = (d.speed + d.pursuit) / 2;
  const total = 0.45 * d.spacing + 0.35 * motion + 0.2 * d.clusters;
  const pct = (v: number) => 100 * Math.exp(-1.1 * v);
  return { total: pct(total), spacing: pct(d.spacing), motion: pct(motion), clusters: pct(d.clusters) };
}
