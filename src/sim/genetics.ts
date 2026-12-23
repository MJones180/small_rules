import { Rng } from './rng';
import { clamp, type Simulation } from './types';

/**
 * A genetic algorithm in the open. Each swimmer carries a genome: a list of
 * directions to push in, followed blindly from first to last. Nobody steers.
 * Whoever ends nearer the food is likelier to have children, and that is the
 * only thing that ever pulls the population toward an answer.
 */
export type Selection = 'tournament' | 'roulette' | 'top';
export type Crossover = 'cut' | 'mix' | 'clone';
export type Yardstick = 'straight' | 'path';

export interface Wall {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GeneticsRules {
  population: number;
  /** Genes per swimmer. Each one is a direction held for HOLD steps. */
  genes: number;
  /** Chance that any one gene changes when it is copied. */
  mutation: number;
  selection: Selection;
  crossover: Crossover;
  /** How many of the best are copied unchanged. */
  elite: number;
  /** How distance to the food is judged: through walls, or around them. */
  yardstick: Yardstick;
  walls: Wall[];
  start: { x: number; y: number };
  food: { x: number; y: number };
  width: number;
  height: number;
}

export const GENETICS_LIMITS = {
  population: [10, 400],
  genes: [10, 90],
  mutation: [0, 0.3],
  elite: [0, 10],
  walls: [0, 30],
  width: [300, 1400],
  height: [300, 900],
} as const;

export const HOLD = 8;
export const PUSH = 0.13;
export const DRAG = 0.05;
export const FOOD_RADIUS = 13;
export const TOURNAMENT = 3;
export const TOP_SHARE = 0.2;
const CRASH_FACTOR = 0.6;
const TILE = 10;
const TAU = Math.PI * 2;

export const defaultGeneticsRules = (): GeneticsRules => ({
  population: 150, genes: 50, mutation: 0.02, selection: 'tournament', crossover: 'cut', elite: 2, yardstick: 'path',
  walls: [], start: { x: 60, y: 210 }, food: { x: 610, y: 210 }, width: 680, height: 420,
});

export type Fate = 'swimming' | 'crashed' | 'arrived';
const FATES: readonly Fate[] = ['swimming', 'crashed', 'arrived'];

export interface GenerationRecord {
  generation: number;
  best: number;
  average: number;
  /** Share of swimmers that reached the food. */
  arrived: number;
  /** 0 when every genome is the same, 1 when they are all unrelated. */
  diversity: number;
}

/** Score from 0 to 100. The first 50 are for getting close, the rest for arriving early. */
export function fitness(startDistance: number, endDistance: number, fate: Fate, arrivedAt: number, life: number): number {
  if (fate === 'arrived') return 50 + 50 * (1 - arrivedAt / life);
  const closeness = clamp(1 - endDistance / startDistance, 0, 1);
  return 50 * closeness * closeness * (fate === 'crashed' ? CRASH_FACTOR : 1);
}

/** Pick one parent. `scores` is indexed by swimmer, `ranked` lists swimmers best first. */
export function selectParent(how: Selection, scores: ArrayLike<number>, ranked: readonly number[], rng: Rng): number {
  const n = scores.length;
  if (how === 'top') return ranked[rng.int(Math.max(1, Math.round(n * TOP_SHARE)))]!;
  if (how === 'tournament') {
    let best = rng.int(n);
    for (let k = 1; k < TOURNAMENT; k++) {
      const rival = rng.int(n);
      if (scores[rival]! > scores[best]!) best = rival;
    }
    return best;
  }
  let total = 0;
  for (let i = 0; i < n; i++) total += scores[i]!;
  let spin = rng.next() * total;
  for (let i = 0; i < n; i++) {
    spin -= scores[i]!;
    if (spin < 0) return i;
  }
  return rng.int(n);
}

export class GeneticsSim implements Simulation<GeneticsRules> {
  rules!: GeneticsRules;
  n = 0;
  steps = 0;
  generation = 1;
  /** Steps into the current generation. */
  clock = 0;
  history: GenerationRecord[] = [];

  /** Directions in radians, `genes` of them per swimmer. */
  dna = new Float32Array(0);
  x = new Float32Array(0);
  y = new Float32Array(0);
  vx = new Float32Array(0);
  vy = new Float32Array(0);
  fate = new Uint8Array(0);
  arrivedAt = new Uint32Array(0);
  /** Which first-generation swimmer this one descends from, through its first parent. */
  founder = new Uint16Array(0);

  /** How each living swimmer was made. Null in the first generation. */
  origin: { dna: Float32Array; scores: Float32Array; a: Int16Array; b: Int16Array; fromB: Uint8Array; mutated: Uint8Array; elite: number } | null = null;
  /** Path of the previous generation's best swimmer, as x, y pairs. */
  bestPath: number[] = [];
  private paths = new Float32Array(0);
  private distances = new Float32Array(0);
  private cols = 1;
  private rows = 1;
  private rng = new Rng(1);

  constructor(seed = 1, rules: GeneticsRules = defaultGeneticsRules()) {
    this.reset(seed, rules);
  }

  get life(): number {
    return this.rules.genes * HOLD;
  }

  reset(seed: number, rules: GeneticsRules): void {
    this.rng = new Rng(seed);
    this.rules = rules;
    this.steps = 0;
    this.generation = 1;
    this.history = [];
    this.origin = null;
    this.bestPath = [];
    this.n = rules.population;
    this.dna = Float32Array.from({ length: this.n * rules.genes }, () => this.rng.next() * TAU);
    this.founder = Uint16Array.from({ length: this.n }, (_, i) => i);
    this.survey();
    this.launch();
  }

  /** Rules apply right away. A new population or genome size takes hold in the next generation. */
  setRules(rules: GeneticsRules): void {
    const genes = this.rules.genes;
    this.rules = rules;
    if (rules.genes !== genes) {
      // Keep what was learned: extend genomes with fresh genes, or cut them short.
      const old = this.dna;
      this.dna = Float32Array.from({ length: this.n * rules.genes }, (_, k) => {
        const g = k % rules.genes;
        return g < genes ? old[Math.floor(k / rules.genes) * genes + g]! : this.rng.next() * TAU;
      });
      this.origin = null;
      this.launch();
    }
    this.survey();
  }

  private launch(): void {
    const { n } = this;
    this.x = new Float32Array(n).fill(this.rules.start.x);
    this.y = new Float32Array(n).fill(this.rules.start.y);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.fate = new Uint8Array(n);
    this.arrivedAt = new Uint32Array(n);
    this.paths = new Float32Array(n * this.rules.genes * 2);
    this.clock = 0;
  }

  step(): void {
    const { x, y, vx, vy, fate, dna, paths } = this;
    const { genes, food, walls, width, height } = this.rules;
    const gene = Math.floor(this.clock / HOLD);
    const mark = this.clock % HOLD === 0;
    this.clock++;
    this.steps++;
    for (let i = 0; i < this.n; i++) {
      if (mark) {
        paths[(i * genes + gene) * 2] = x[i]!;
        paths[(i * genes + gene) * 2 + 1] = y[i]!;
      }
      if (fate[i]) continue;
      const push = dna[i * genes + gene]!;
      vx[i] = vx[i]! * (1 - DRAG) + Math.cos(push) * PUSH;
      vy[i] = vy[i]! * (1 - DRAG) + Math.sin(push) * PUSH;
      const px = (x[i]! += vx[i]!);
      const py = (y[i]! += vy[i]!);
      if (Math.hypot(px - food.x, py - food.y) < FOOD_RADIUS) {
        fate[i] = 2;
        this.arrivedAt[i] = this.clock;
      } else if (px < 3 || py < 3 || px > width - 3 || py > height - 3 || walls.some((w) => px > w.x - 2 && px < w.x + w.w + 2 && py > w.y - 2 && py < w.y + w.h + 2)) {
        fate[i] = 1;
      }
    }
    if (this.clock >= this.life) this.breed();
  }

  /** Run whole generations at once. */
  skip(generations: number): void {
    const until = this.generation + generations;
    while (this.generation < until) this.step();
  }

  score(i: number): number {
    const { start } = this.rules;
    return fitness(this.distance(start.x, start.y), this.distance(this.x[i]!, this.y[i]!), FATES[this.fate[i]!]!, this.arrivedAt[i]!, this.life);
  }

  /** Score this generation, choose parents, and replace everyone with their children. */
  private breed(): void {
    const { rules, rng, dna, founder } = this;
    const { genes } = rules;
    const scores = Float32Array.from({ length: this.n }, (_, i) => this.score(i));
    const ranked = Array.from(scores.keys()).sort((a, b) => scores[b]! - scores[a]!);
    const best = ranked[0]!;
    this.history.push({
      generation: this.generation, best: scores[best]!, average: scores.reduce((s, v) => s + v, 0) / this.n,
      arrived: this.fate.reduce((s, f) => s + (f === 2 ? 1 : 0), 0) / this.n, diversity: this.diversity(),
    });
    if (this.history.length > 600) this.history.shift();
    this.bestPath = Array.from(this.paths.subarray(best * genes * 2, (best + 1) * genes * 2));

    const n = rules.population;
    const elite = Math.min(rules.elite, n, this.n);
    const child = new Float32Array(n * genes);
    const line = new Uint16Array(n);
    const origin = { dna, scores, a: new Int16Array(n), b: new Int16Array(n), fromB: new Uint8Array(n * genes), mutated: new Uint8Array(n * genes), elite };
    for (let c = 0; c < n; c++) {
      const kept = c < elite;
      const a = kept ? ranked[c]! : selectParent(rules.selection, scores, ranked, rng);
      const b = kept || rules.crossover === 'clone' ? a : selectParent(rules.selection, scores, ranked, rng);
      const cut = rng.int(genes);
      origin.a[c] = a;
      origin.b[c] = b;
      line[c] = founder[a]!;
      for (let g = 0; g < genes; g++) {
        const at = c * genes + g;
        const second = a !== b && (rules.crossover === 'mix' ? rng.chance(0.5) : g >= cut);
        let gene = dna[(second ? b : a) * genes + g]!;
        if (!kept && rng.chance(rules.mutation)) {
          // Usually a nudge, sometimes a completely new direction.
          gene = rng.chance(0.2) ? rng.next() * TAU : (gene + rng.normal() * 0.6 + TAU) % TAU;
          origin.mutated[at] = 1;
        }
        origin.fromB[at] = second ? 1 : 0;
        child[at] = gene;
      }
    }
    this.origin = origin;
    this.dna = child;
    this.founder = line;
    this.n = n;
    this.generation++;
    this.launch();
  }

  /** How spread out the directions are at each gene, averaged over the genome. */
  diversity(): number {
    const { genes } = this.rules;
    let sum = 0;
    for (let g = 0; g < genes; g++) {
      let c = 0;
      let s = 0;
      for (let i = 0; i < this.n; i++) {
        c += Math.cos(this.dna[i * genes + g]!);
        s += Math.sin(this.dna[i * genes + g]!);
      }
      sum += Math.max(0, 1 - Math.hypot(c, s) / this.n);
    }
    return sum / genes;
  }

  // Distance ------------------------------------------------------------------

  distance(x: number, y: number): number {
    const { food, yardstick } = this.rules;
    const straight = Math.hypot(x - food.x, y - food.y);
    if (yardstick === 'straight') return straight;
    const d = this.distances[this.tile(x, y)]!;
    // Tiles are coarse, so close in the straight line is the better measure.
    return Number.isFinite(d) ? Math.max(d, straight) : this.rules.width + this.rules.height;
  }

  private tile(x: number, y: number): number {
    return clamp(Math.floor(y / TILE), 0, this.rows - 1) * this.cols + clamp(Math.floor(x / TILE), 0, this.cols - 1);
  }

  /** Swimming distance from every tile to the food, spread outward until nothing gets shorter. */
  private survey(): void {
    const { width, height, walls, food } = this.rules;
    this.cols = Math.ceil(width / TILE);
    this.rows = Math.ceil(height / TILE);
    const { cols, rows } = this;
    const blocked = Uint8Array.from({ length: cols * rows }, (_, t) => {
      const x = (t % cols) * TILE + TILE / 2;
      const y = Math.floor(t / cols) * TILE + TILE / 2;
      return walls.some((w) => x > w.x - 5 && x < w.x + w.w + 5 && y > w.y - 5 && y < w.y + w.h + 5) ? 1 : 0;
    });
    const d = new Float32Array(cols * rows).fill(Infinity);
    d[this.tile(food.x, food.y)] = 0;
    for (let changed = true; changed; ) {
      changed = false;
      for (const dir of [1, -1]) {
        for (let k = 0; k < d.length; k++) {
          const t = dir > 0 ? k : d.length - 1 - k;
          const cx = t % cols;
          const cy = (t / cols) | 0;
          let best = d[t]!;
          for (let j = -1; j <= 1; j++) {
            for (let i = -1; i <= 1; i++) {
              const nx = cx + i;
              const ny = cy + j;
              if ((!i && !j) || nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
              const from = ny * cols + nx;
              if (blocked[from] && d[from] !== 0) continue;
              best = Math.min(best, Math.fround(d[from]! + TILE * (i && j ? Math.SQRT2 : 1)));
            }
          }
          if (best < d[t]!) {
            d[t] = best;
            changed = true;
          }
        }
      }
    }
    this.distances = d;
  }

  stats(): Record<string, number> {
    const last = this.history.at(-1);
    return { step: this.steps, generation: this.generation, best: last?.best ?? 0, average: last?.average ?? 0, arrived: last?.arrived ?? 0, diversity: last?.diversity ?? 1 };
  }
}

/** A few random walls that leave both ends clear. */
export function randomWalls(rules: GeneticsRules, rng: Rng): Wall[] {
  return Array.from({ length: 2 + rng.int(3) }, () => {
    const h = 90 + rng.int(180);
    return { x: 140 + rng.int(rules.width - 280), y: rng.int(rules.height - h), w: 12, h };
  });
}

const wall = (x: number, y: number, h: number, w = 12): Wall => ({ x, y, w, h });

export const GENETICS_PRESETS: Record<string, { about: string; detail: string; rules: Partial<GeneticsRules> }> = {
  'Open water': {
    about: 'Nothing in the way. Watch random swimming turn into a plan.',
    detail: 'The first generation pushes in random directions and goes nowhere. A few drift slightly nearer the food, and they get more children. Within 20 to 40 generations most swimmers arrive, and after that the only way to score higher is to arrive sooner. No swimmer ever learns anything during its life: only the population does.',
    rules: {},
  },
  'Two gaps': {
    about: 'Two walls to thread. Solved one bend at a time.',
    detail: 'The route needs a dive, a climb, and a turn, in that order. The population solves the first gap, then the second, because an early gene that is right has to spread before the later ones matter. Expect 40 to 80 generations. Use the skip buttons.',
    rules: { walls: [wall(230, 0, 270), wall(430, 150, 270)], genes: 60 },
  },
  'The pocket': {
    about: 'A dead end that scores well. A lesson in local optima.',
    detail: 'Swimmers here are scored by straight-line distance, so the inside of the pocket looks great even though it leads nowhere. Going around means scoring worse first, and selection punishes that, so the population usually gets stuck. This is called a local optimum. Set the yardstick to Around walls and watch it escape.',
    rules: { yardstick: 'straight', walls: [wall(420, 110, 200), wall(300, 110, 12, 132), wall(300, 298, 12, 132)], genes: 60 },
  },
  'No mutation': {
    about: 'Selection with nothing new to select.',
    detail: 'Mutation is off, so every gene must come from the 60 swimmers that started. Crossover reshuffles them and scores rise at first, but each generation loses some variety and nothing replaces it. When diversity reaches zero everyone is a clone and progress stops for good. Raise mutation to 2% to bring it back to life.',
    rules: { mutation: 0, population: 60, walls: [wall(330, 90, 240)] },
  },
  'Too much mutation': {
    about: 'Good ideas are found, then scrambled.',
    detail: 'Nearly a third of all genes change in every child, and nobody is copied unchanged. With 50 genes, about 15 are scrambled each time, so a good swimmer almost never has a child as good as itself. The best score jumps around without climbing. Lower mutation, or keep a few elites, and it settles.',
    rules: { mutation: 0.3, elite: 0, walls: [wall(330, 90, 240)] },
  },
};
