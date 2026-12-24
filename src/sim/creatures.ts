import { Rng } from './rng';
import type { Simulation } from './types';

/**
 * Walking machines, bred rather than designed. A body is six joints linked by
 * muscles that lengthen and shorten in rhythm. The genome holds where the
 * joints sit, which muscles exist, and how each one beats. The score is only
 * how far the body gets, or how high it jumps.
 */
export type CreatureGoal = 'far' | 'high';

export interface CreatureRules {
  population: number;
  mutation: number;
  elite: number;
  gravity: number;
  /** Height of the hills, 0 for flat ground. */
  hills: number;
  /** Steps each generation gets. */
  life: number;
  goal: CreatureGoal;
  /** A body drawn by hand, or null to begin with random tangles. */
  body: CreatureBody | null;
  /** Keep the drawn body as it is, and let breeding change only the rhythm. */
  keepBody: boolean;
}
export interface CreatureBody {
  /** Six joints: x, y, and grip from 0 to 1. */
  joints: [number, number, number][];
  /** Which entries of LINKS have a muscle. Joints next to each other in the list always do. */
  links: number[];
}
/** How far joints may be from the middle, and how high. */
export const BODY_SPAN = 33;
export const BODY_TALL = 52;

export const CREATURE_LIMITS = {
  population: [10, 150],
  mutation: [0, 0.4],
  elite: [0, 10],
  gravity: [0.02, 0.4],
  hills: [0, 40],
  life: [200, 1500],
} as const;

export const defaultCreatureRules = (): CreatureRules => ({ population: 60, mutation: 0.08, elite: 3, gravity: 0.14, hills: 0, life: 600, goal: 'far', body: null, keepBody: true });

export const JOINTS = 6;
/** Every pair of joints can be linked. */
export const LINKS: readonly (readonly [number, number])[] = Array.from({ length: JOINTS }, (_, a) => Array.from({ length: JOINTS - a - 1 }, (_, b) => [a, a + b + 1] as const)).flat();
/** Joint genes: x, y, grip. Muscle genes: present, strength of beat, timing. Then one shared tempo. */
export const CREATURE_GENES = JOINTS * 3 + LINKS.length * 3 + 1;
const MUSCLES_AT = JOINTS * 3;
/** Time to land and come to rest before the clock starts. */
export const SETTLE = 60;
const STIFF = 0.16;
const DAMP = 0.08;
const AIR = 0.004;
const TOP_SPEED = 9;
const SUBSTEPS = 2;

export interface CreatureRecord {
  generation: number;
  best: number;
  average: number;
}

/** Ground height at a place. Rolling, and level around the start. */
export function ground(x: number, hills: number): number {
  if (!hills) return 0;
  const ease = Math.min(1, Math.max(0, (Math.abs(x) - 40) / 120));
  return hills * ease * (0.6 * Math.sin(x * 0.021) + 0.4 * Math.sin(x * 0.047 + 1));
}

const squash = (v: number) => 1 / (1 + Math.exp(-v));
const unsquash = (v: number) => {
  const p = Math.min(0.98, Math.max(0.02, v));
  return Math.log(p / (1 - p));
};
/** Write a drawn body into a genome. How the muscles beat is left as it was. */
export function wearBody(dna: Float32Array, at: number, body: CreatureBody): void {
  body.joints.forEach(([x, y, grip], j) => {
    dna[at + j * 3] = unsquash(x / 70 + 0.5);
    dna[at + j * 3 + 1] = unsquash(y / 55);
    dna[at + j * 3 + 2] = unsquash(grip) / 1.5;
  });
  for (let k = 0; k < LINKS.length; k++) dna[at + MUSCLES_AT + k * 3] = body.links.includes(k) ? 1 : -1;
}

export class CreatureSim implements Simulation<CreatureRules> {
  rules!: CreatureRules;
  steps = 0;
  n = 0;
  generation = 1;
  clock = 0;
  dna = new Float32Array(0);
  /** JOINTS entries per creature. Up is positive. */
  x = new Float32Array(0);
  y = new Float32Array(0);
  private vx = new Float32Array(0);
  private vy = new Float32Array(0);
  grip = new Float32Array(0);
  /** LINKS entries per creature. Resting length, 0 where there is no muscle. */
  rest = new Float32Array(0);
  private beat = new Float32Array(0);
  private phase = new Float32Array(0);
  private tempo = new Float32Array(0);
  private from = new Float32Array(0);
  private peak = new Float32Array(0);
  history: CreatureRecord[] = [];
  /** The best genome of every generation so far. */
  champions: Float32Array[] = [];
  /** How many of this generation are unchanged copies. They come first. */
  elites = 0;
  private rng = new Rng(1);

  constructor(seed = 1, rules: CreatureRules = defaultCreatureRules()) {
    this.reset(seed, rules);
  }

  reset(seed: number, rules: CreatureRules): void {
    this.rules = rules;
    this.rng = new Rng(seed);
    this.steps = 0;
    this.generation = 1;
    this.elites = 0;
    this.history = [];
    this.champions = [];
    this.dna = Float32Array.from({ length: rules.population * CREATURE_GENES }, () => this.rng.normal());
    if (rules.body) for (let c = 0; c < rules.population; c++) wearBody(this.dna, c * CREATURE_GENES, rules.body);
    this.launch();
  }

  /** Goals and ground change at once. Population takes hold with the next generation. */
  setRules(rules: CreatureRules): void {
    this.rules = rules;
  }

  /** Stand these genomes at the start line. */
  line(genomes: Float32Array[]): void {
    this.dna = new Float32Array(genomes.length * CREATURE_GENES);
    genomes.forEach((g, i) => this.dna.set(g, i * CREATURE_GENES));
    this.launch();
  }

  private launch(): void {
    const { dna } = this;
    const n = (this.n = dna.length / CREATURE_GENES);
    this.clock = 0;
    for (const key of ['x', 'y', 'vx', 'vy', 'grip'] as const) this[key] = new Float32Array(n * JOINTS);
    for (const key of ['rest', 'beat', 'phase'] as const) this[key] = new Float32Array(n * LINKS.length);
    this.tempo = new Float32Array(n);
    this.from = new Float32Array(n);
    this.peak = new Float32Array(n);
    for (let c = 0; c < n; c++) {
      const g = c * CREATURE_GENES;
      const at = c * JOINTS;
      let low = Infinity;
      let mid = 0;
      for (let j = 0; j < JOINTS; j++) {
        this.x[at + j] = (squash(dna[g + j * 3]!) - 0.5) * 70;
        this.y[at + j] = squash(dna[g + j * 3 + 1]!) * 55;
        this.grip[at + j] = squash(dna[g + j * 3 + 2]! * 1.5);
        low = Math.min(low, this.y[at + j]!);
        mid += this.x[at + j]! / JOINTS;
      }
      for (let j = 0; j < JOINTS; j++) {
        this.x[at + j]! -= mid;
        this.y[at + j]! += 2 - low;
      }
      LINKS.forEach(([a, b], k) => {
        const m = g + MUSCLES_AT + k * 3;
        // Neighbors in the list are always linked, so a body never falls apart.
        if (b !== a + 1 && dna[m]! < 0.1) return;
        this.rest[c * LINKS.length + k] = Math.max(6, Math.hypot(this.x[at + a]! - this.x[at + b]!, this.y[at + a]! - this.y[at + b]!));
        this.beat[c * LINKS.length + k] = 0.4 * Math.tanh(dna[m + 1]! * 0.7);
        this.phase[c * LINKS.length + k] = dna[m + 2]! * Math.PI;
      });
      this.tempo[c] = 0.04 + 0.12 * squash(dna[g + CREATURE_GENES - 1]!);
    }
  }

  center(c: number): number {
    let sum = 0;
    for (let j = 0; j < JOINTS; j++) sum += this.x[c * JOINTS + j]!;
    return sum / JOINTS;
  }

  /** How far muscle k is stretched or squeezed from rest by its own beat, from -1 to 1. */
  flex(c: number, k: number): number {
    if (this.clock < SETTLE) return 0;
    const i = c * LINKS.length + k;
    return (this.beat[i]! / 0.4) * Math.sin(this.clock * this.tempo[c]! + this.phase[i]!);
  }

  /** Meters covered, or height of the best jump, with ten units to the meter. */
  score(c: number): number {
    if (this.clock <= SETTLE) return 0;
    return this.rules.goal === 'high' ? this.peak[c]! / 10 : Math.max(0, this.center(c) - this.from[c]!) / 10;
  }

  step(): void {
    this.move();
    this.steps++;
    if (this.clock >= this.rules.life) this.breed();
  }

  /** One step of physics, without breeding at the end. */
  move(): void {
    const { x, y, vx, vy, rest } = this;
    const { gravity, hills } = this.rules;
    const M = LINKS.length;
    for (let s = 0; s < SUBSTEPS; s++) {
      for (let c = 0; c < this.n; c++) {
        const at = c * JOINTS;
        for (let k = 0; k < M; k++) {
          const i = c * M + k;
          if (!rest[i]) continue;
          const a = at + LINKS[k]![0];
          const b = at + LINKS[k]![1];
          const dx = x[b]! - x[a]!;
          const dy = y[b]! - y[a]!;
          const d = Math.hypot(dx, dy) || 0.001;
          const [ux, uy] = [dx / d, dy / d];
          const want = rest[i]! * (1 + 0.4 * this.flex(c, k));
          // A spring toward the wanted length, with damping along it. Equal and opposite, so no body can push itself.
          const f = STIFF * (d - want) + DAMP * ((vx[b]! - vx[a]!) * ux + (vy[b]! - vy[a]!) * uy);
          vx[a]! += f * ux;
          vy[a]! += f * uy;
          vx[b]! -= f * ux;
          vy[b]! -= f * uy;
        }
        for (let j = at; j < at + JOINTS; j++) {
          vy[j]! -= gravity / SUBSTEPS;
          vx[j]! *= 1 - AIR;
          vy[j]! *= 1 - AIR;
          const v = Math.hypot(vx[j]!, vy[j]!);
          if (v > TOP_SPEED) {
            vx[j]! *= TOP_SPEED / v;
            vy[j]! *= TOP_SPEED / v;
          }
          x[j]! += vx[j]! / SUBSTEPS;
          y[j]! += vy[j]! / SUBSTEPS;
          const floor = ground(x[j]!, hills);
          if (y[j]! < floor) {
            y[j] = floor;
            // Uphill push is lost and grip holds the foot. A foot with no grip slides.
            const slope = (ground(x[j]! + 1, hills) - floor) || 0;
            const along = (vx[j]! + vy[j]! * slope) / (1 + slope * slope);
            const kept = along * (1 - 0.9 * this.grip[j]!);
            vx[j] = kept;
            vy[j] = Math.max(kept * slope, 0);
          }
        }
      }
    }
    this.clock++;
    for (let c = 0; c < this.n; c++) {
      if (this.clock === SETTLE) this.from[c] = this.center(c);
      else if (this.clock > SETTLE) {
        let low = Infinity;
        for (let j = c * JOINTS; j < (c + 1) * JOINTS; j++) low = Math.min(low, y[j]! - ground(x[j]!, hills));
        if (low > this.peak[c]!) this.peak[c] = low;
      }
    }
  }

  /** Run whole generations at once. */
  skip(generations: number): void {
    const until = this.generation + generations;
    while (this.generation < until) this.step();
  }

  private breed(): void {
    const { rng, rules, dna } = this;
    const scores = Array.from({ length: this.n }, (_, c) => this.score(c));
    // A drawn body may only know how to go backward at first. Going back less is then the first step forward.
    const merit = rules.body && rules.goal === 'far' ? scores.map((s, c) => s || this.center(c) - this.from[c]!) : scores;
    const ranked = scores.map((_, i) => i).sort((a, b) => merit[b]! - merit[a]!);
    const genome = (c: number) => dna.slice(c * CREATURE_GENES, (c + 1) * CREATURE_GENES);
    this.history.push({ generation: this.generation, best: scores[ranked[0]!]!, average: scores.reduce((a, b) => a + b, 0) / this.n });
    this.champions.push(genome(ranked[0]!));

    const pick = () => ranked[Math.min(rng.int(this.n), rng.int(this.n), rng.int(this.n))]!;
    const next = new Float32Array(rules.population * CREATURE_GENES);
    this.elites = Math.min(rules.elite, rules.population, this.n);
    for (let c = 0; c < rules.population; c++) {
      if (c < this.elites) {
        next.set(genome(ranked[c]!), c * CREATURE_GENES);
        continue;
      }
      const [a, b] = [pick(), pick()];
      // Joints and muscles are inherited whole, so a leg and its rhythm stay together.
      let source = a;
      for (let g = 0; g < CREATURE_GENES; g++) {
        if (g % 3 === 0) source = rng.chance(0.75) ? a : b;
        let v = dna[source * CREATURE_GENES + g]!;
        if (rng.chance(rules.mutation)) v = rng.chance(0.15) ? rng.normal() : v + rng.normal() * 0.35;
        next[c * CREATURE_GENES + g] = v;
      }
      if (rules.body && rules.keepBody) wearBody(next, c * CREATURE_GENES, rules.body);
    }
    this.dna = next;
    this.generation++;
    this.launch();
  }

  snapshot() {
    const body = { x: this.x.slice(), y: this.y.slice(), vx: this.vx.slice(), vy: this.vy.slice(), from: this.from.slice(), peak: this.peak.slice() };
    return { rules: this.rules, steps: this.steps, generation: this.generation, clock: this.clock, elites: this.elites, rng: this.rng.state, dna: this.dna, history: this.history.slice(), champions: this.champions.slice(), body };
  }
  restore(s: ReturnType<CreatureSim['snapshot']>): void {
    this.rules = s.rules;
    this.dna = s.dna; // genomes are never changed in place
    this.launch();
    Object.assign(this, { steps: s.steps, generation: s.generation, clock: s.clock, elites: s.elites, history: s.history.slice(), champions: s.champions.slice() });
    this.rng.state = s.rng;
    this.x.set(s.body.x);
    this.y.set(s.body.y);
    this.vx.set(s.body.vx);
    this.vy.set(s.body.vy);
    this.from.set(s.body.from);
    this.peak.set(s.body.peak);
  }

  stats(): Record<string, number> {
    const last = this.history.at(-1);
    return { step: this.steps, generation: this.generation, best: last?.best ?? 0, average: last?.average ?? 0 };
  }
}
