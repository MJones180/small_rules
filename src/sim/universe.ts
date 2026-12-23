import { findClusters } from './clusters';
import { ParticleSim, randomMatrix, type ParticleRules } from './particles';
import { Rng } from './rng';
import { clamp } from './types';

/**
 * A genetic algorithm over whole particle universes. The genome is the rules:
 * the attraction matrix plus reach, friction, and force. Each universe is grown,
 * watched for a while, and scored on what it did.
 */
export const GOALS = ['crawl', 'cells', 'rings', 'giants', 'restless', 'surprise'] as const;
export type Goal = (typeof GOALS)[number];

export const LITTER = 12;
const SETTLE = 300;
const WATCH = 320;
const WINDOW = 80;
export const LIFETIME = SETTLE + WATCH;
const DISH = { count: 160, width: 340, height: 210 } as const;

/** What a universe did while it was watched. Each value runs from about 0 to 1. */
export interface Behavior {
  /** Distance particles actually get somewhere, rather than jitter. */
  travel: number;
  speed: number;
  grouped: number;
  hollow: number;
  layers: number;
  giants: number;
  groups: number;
}

export interface Universe {
  rules: ParticleRules;
  seed: number;
  sim: ParticleSim;
  score: number;
  behavior: Behavior;
  parents: [number, number] | null;
}

const blank = (): Behavior => ({ travel: 0, speed: 0, grouped: 0, hollow: 0, layers: 0, giants: 0, groups: 0 });
const soft = (v: number, scale: number) => 1 - Math.exp(-v / scale);

export const GOAL_SCORE: Record<Exclude<Goal, 'surprise'>, (b: Behavior) => number> = {
  // Traveling alone is easy, so only groups on the move count.
  crawl: (b) => b.travel * b.grouped,
  cells: (b) => b.layers * b.grouped,
  rings: (b) => b.hollow * Math.sqrt(b.grouped),
  giants: (b) => b.giants,
  restless: (b) => b.speed,
};

export class UniverseBreeder {
  goal: Goal = 'crawl';
  generation = 1;
  clock = 0;
  population: Universe[] = [];
  history: { best: number; average: number }[] = [];
  /** Behaviors seen in earlier generations, which "surprise" tries to get away from. */
  private archive: number[][] = [];
  private rng = new Rng(1);
  private tally: { drift: Float32Array[]; net: number; windows: number; samples: number; sum: Behavior }[] = [];

  constructor(seed: number, public species: number, goal: Goal) {
    this.reset(seed, species, goal);
  }

  reset(seed: number, species: number, goal: Goal): void {
    this.rng = new Rng(seed);
    this.species = species;
    this.goal = goal;
    this.generation = 1;
    this.history = [];
    this.archive = [];
    this.raise(Array.from({ length: LITTER }, () => ({ rules: this.random(), seed: this.fresh(), parents: null })));
  }

  private fresh = () => 1 + this.rng.int(99998);
  private random(): ParticleRules {
    const { rng } = this;
    return {
      ...DISH, species: this.species, matrix: randomMatrix(this.species, rng),
      reach: Math.round(rng.range(40, 75)), friction: +rng.range(0.08, 0.3).toFixed(2), force: +rng.range(0.05, 0.12).toFixed(3),
    };
  }

  private raise(litter: Pick<Universe, 'rules' | 'seed' | 'parents'>[]): void {
    this.population = litter.map((l) => ({ ...l, sim: new ParticleSim(l.seed, l.rules), score: 0, behavior: blank() }));
    this.tally = litter.map(() => ({ drift: [new Float32Array(DISH.count), new Float32Array(DISH.count)], net: 0, windows: 0, samples: 0, sum: blank() }));
    this.clock = 0;
  }

  /** Advance every universe one step. Returns true when a new generation has just begun. */
  step(): boolean {
    this.clock++;
    const watched = this.clock - SETTLE;
    this.population.forEach(({ sim }, k) => {
      sim.step();
      if (watched <= 0) return;
      const t = this.tally[k]!;
      const [dx, dy] = t.drift as [Float32Array, Float32Array];
      for (let i = 0; i < sim.n; i++) {
        dx[i]! += sim.vx[i]!;
        dy[i]! += sim.vy[i]!;
      }
      if (watched % WINDOW === 0) {
        let net = 0;
        for (let i = 0; i < sim.n; i++) net += Math.hypot(dx[i]!, dy[i]!);
        t.net += net / sim.n / WINDOW;
        t.windows++;
        dx.fill(0);
        dy.fill(0);
      }
      if (watched % 40 === 0) this.look(sim, t);
    });
    if (this.clock < LIFETIME) return false;
    this.breed();
    return true;
  }

  private look(sim: ParticleSim, t: (typeof this.tally)[number]): void {
    const groups = findClusters(sim, 6);
    const { sum } = t;
    t.samples++;
    let speed = 0;
    for (let i = 0; i < sim.n; i++) speed += Math.hypot(sim.vx[i]!, sim.vy[i]!);
    sum.speed += soft(speed / sim.n, 3);
    for (const g of groups) {
      const share = g.members.length / sim.n;
      sum.grouped += share;
      if (g.members.length >= 12) {
        sum.hollow += g.hollow * share;
        sum.layers += g.layers * share;
      }
      sum.giants += share * share;
    }
    sum.groups += Math.min(1, groups.length / 12);
  }

  private judge(k: number): Behavior {
    const { sum, samples, net, windows } = this.tally[k]!;
    const b = blank();
    for (const key of Object.keys(b) as (keyof Behavior)[]) b[key] = sum[key] / samples;
    b.travel = soft(net / windows, 2);
    return b;
  }

  private breed(): void {
    const { rng, population } = this;
    population.forEach((u, k) => (u.behavior = this.judge(k)));
    if (this.goal === 'surprise') this.scoreNovelty();
    else for (const u of population) u.score = 100 * GOAL_SCORE[this.goal](u.behavior);
    const ranked = [...population].sort((a, b) => b.score - a.score);
    this.history.push({ best: ranked[0]!.score, average: population.reduce((s, u) => s + u.score, 0) / LITTER });
    this.last = ranked;

    const pick = () => ranked[Math.min(rng.int(LITTER), rng.int(LITTER), rng.int(LITTER))]!;
    // Chasing novelty means never standing still, so it keeps no elites.
    const elites = this.goal === 'surprise' ? 0 : 2;
    const next: Pick<Universe, 'rules' | 'seed' | 'parents'>[] = ranked.slice(0, elites).map((u, i) => ({ rules: u.rules, seed: u.seed, parents: [i, i] }));
    while (next.length < LITTER - 1) {
      const [a, b] = [pick(), pick()];
      next.push({ rules: this.cross(a.rules, b.rules), seed: this.fresh(), parents: [ranked.indexOf(a), ranked.indexOf(b)] });
    }
    // One stranger per generation keeps new ideas coming.
    next.push({ rules: this.random(), seed: this.fresh(), parents: null });
    this.generation++;
    this.raise(next);
  }
  /** Last generation, best first. */
  last: Universe[] = [];

  private cross(a: ParticleRules, b: ParticleRules): ParticleRules {
    const { rng } = this;
    const gene = (x: number, y: number, size: number, lo: number, hi: number, digits: number) =>
      +clamp((rng.chance(0.5) ? x : y) + (rng.chance(0.18) ? rng.normal() * size : 0), lo, hi).toFixed(digits);
    return {
      ...a,
      matrix: a.matrix.map((v, i) => gene(v, b.matrix[i]!, 0.4, -1, 1, 2)),
      reach: gene(a.reach, b.reach, 8, 25, 90, 0), friction: gene(a.friction, b.friction, 0.06, 0.04, 0.5, 2), force: gene(a.force, b.force, 0.03, 0.02, 0.2, 3),
    };
  }

  private scoreNovelty(): void {
    const points = this.population.map((u) => Object.values(u.behavior));
    const known = [...this.archive, ...points];
    this.population.forEach((u, k) => {
      const near = known.filter((p) => p !== points[k]).map((p) => Math.hypot(...p.map((v, i) => v - points[k]![i]!))).sort((a, b) => a - b).slice(0, 4);
      // A dish of loose dust is unusual, but not interesting.
      u.score = 100 * soft(near.reduce((a, b) => a + b, 0) / near.length, 0.35) * (0.3 + 0.7 * Math.min(1, u.behavior.grouped * 2));
    });
    const order = this.population.map((_, i) => i).sort((a, b) => this.population[b]!.score - this.population[a]!.score);
    for (const i of order.slice(0, 3)) this.archive.push(points[i]!);
  }
}

/** Rules at the scale of the main dish, with the same crowding as the small one. */
export function enlarge(r: ParticleRules): ParticleRules {
  return { ...r, width: 680, height: 420, count: DISH.count * 4 };
}
