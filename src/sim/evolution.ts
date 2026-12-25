import { Rng } from './rng';
import { clamp, type Simulation } from './types';

export const GENES = ['speed', 'sense', 'size', 'birth'] as const;
export type Gene = (typeof GENES)[number];

export const GENE_RANGE: Record<Gene, readonly [number, number]> = {
  speed: [0.2, 3.5],
  sense: [8, 160],
  size: [2, 14],
  birth: [40, 320],
};

export interface EvolutionRules {
  /** Food pieces that regrow per 100 steps. */
  food: number;
  /** Energy in one piece of food. */
  foodEnergy: number;
  /** Typical size of a mutation, as a fraction of each gene's value. */
  mutation: number;
  /** Multiplier on every energy cost. */
  hardship: number;
  /** 0 spreads food evenly, 1 makes the left half far richer than the right. */
  slope: number;
  founders: number;
  /** Hunters at the start. They cannot eat plants, only grazers. 0 leaves everyone a grazer. */
  hunters: number;
  width: number;
  height: number;
}

export const EVOLUTION_LIMITS = {
  food: [5, 300],
  foodEnergy: [5, 80],
  mutation: [0, 0.4],
  hardship: [0.4, 2.5],
  slope: [0, 1],
  founders: [2, 200],
  hunters: [0, 40],
  width: [400, 1400],
  height: [300, 900],
} as const;

export const defaultEvolutionRules = (): EvolutionRules => ({
  food: 170, foodEnergy: 30, mutation: 0.1, hardship: 1, slope: 0.4, founders: 60, hunters: 0, width: 960, height: 594,
});

export const EVOLUTION_PRESETS: Record<string, { about: string; detail: string; rules: Partial<EvolutionRules> }> = {
  Meadow: { about: 'Steady food, gentle living.', detail: 'The plain version, to compare the others with. 170 pieces of food grow every 100 steps, about two thirds of them on the left. Organisms spend energy to live, move, and sense, and split in two when they have saved enough. Children copy their parent with changes of around 10%. Nobody is told what a good body is: genes that waste energy simply leave fewer copies.', rules: {} },
  Desert: { about: 'Scarce, rich meals reward those who can find them.', detail: 'Only 32 pieces of food grow every 100 steps, less than a fifth of Meadow, but each holds more than twice the energy. Most of the time is spent searching, so the question is whether seeing farther is worth what it costs. Watch the sense range and population charts. The population stays small, so luck matters more here.', rules: { food: 32, foodEnergy: 70, hardship: 0.9 } },
  Bloom: { about: 'Food everywhere. Crowds follow, then hunters.', detail: 'Food grows quickly, but each piece holds less energy. Crowds build up, and a crowd is itself a food source: any organism can eat another that is under 72% of its size. That makes being big pay twice, as a hunter and as something too large to hunt. Watch the size chart.', rules: { food: 260, foodEnergy: 22, founders: 40 } },
  'Arms race': {
    about: 'Hunters and grazers, each shaping the other.',
    detail: 'Two kinds share this world. Grazers eat plants. Hunters eat only grazers, up to 1.3 times their own size. Every faster hunter makes slow grazers rarer, and every faster grazer starves slow hunters, so each side keeps moving the goalposts for the other. Numbers rise and fall in waves. If hunters nearly die out, a few strangers arrive. Watch the family tree split.',
    rules: { hunters: 14, food: 250, founders: 90 },
  },
  Divide: { about: 'One rich side, one poor. Raise the wall and wait.', detail: 'Three quarters of the food that would land on the right is moved to the left, so the left is seven times richer. With no wall, organisms wander across and their genes stay mixed. Press Raise wall and nobody can cross. Each side adapts to its own conditions, and the gene charts split into two lines.', rules: { slope: 1 } },
};

export const CAPACITY = 1600;
const FOOD_CAPACITY = 2600;
const BIN = 40;
/** An animal can eat others smaller than this fraction of its own size. */
export const PREY_RATIO = 0.72;
const EVENT_STEPS = 900;
export const WALL_HALF = 5;

/** In a world with hunters, one can take grazers up to this many times its own size. */
export const HUNTER_REACH = 1.3;
const REST_AFTER_MEAL = 30;
/** A child this far from its species' first member, in shared gene distance, starts a new species. */
export const SPLIT = 0.62;

export type Weather = 'normal' | 'famine' | 'boom';

/** Averages over the living, sampled as the world runs. */
export interface EvolutionSample {
  step: number;
  population: number;
  food: number;
  genes: Record<Gene, number>;
  /** Gene averages for the left and right halves while the wall is up. */
  sides: [Record<Gene, number>, Record<Gene, number>] | null;
}

/** Steps for which one side of the wall has stayed at least `least` larger than the other, up to now. */
export function apartFor(history: EvolutionSample[], least = 0.25): number {
  let since = -1;
  for (let i = history.length - 1; i >= 0; i--) {
    const s = history[i]!.sides;
    if (!s || !(Math.abs(s[0].size - s[1].size) >= least * Math.min(s[0].size, s[1].size))) break;
    since = history[i]!.step;
  }
  return since < 0 ? 0 : history.at(-1)!.step - since;
}

/** One branch of the family tree. */
export interface Species {
  id: number;
  parent: number;
  born: number;
  /** 0 while anyone is left. */
  died: number;
  hunter: boolean;
  count: number;
  peak: number;
  /** Genes of its first member, which newcomers are measured against. */
  type: [number, number, number, number];
}

const LOG_SPAN = GENES.map((g) => Math.log(GENE_RANGE[g][1] / GENE_RANGE[g][0]));
/** How different two genomes are, comparing each gene by ratio. */
export function geneDistance(a: readonly number[], b: readonly number[]): number {
  let sum = 0;
  for (let k = 0; k < 4; k++) sum += ((Math.log(a[k]! / b[k]!) / LOG_SPAN[k]!) * 2.5) ** 2;
  return Math.sqrt(sum);
}

/** Permanent record of every organism that has lived, indexed by id. */
class Registry {
  count = 0;
  parent = new Int32Array(4096);
  born = new Uint32Array(4096);
  died = new Uint32Array(4096);
  founder = new Int32Array(4096);

  /** A separate copy as it stood when `count` organisms had been born, at `step`. */
  upTo(count: number, step: number): Registry {
    const out = new Registry();
    out.count = count;
    out.parent = this.parent.slice();
    out.born = this.born.slice();
    out.founder = this.founder.slice();
    out.died = this.died.map((d, i) => (i < count && d <= step ? d : 0));
    return out;
  }

  add(parent: number, step: number): number {
    if (this.count === this.parent.length) {
      const grow = <T extends Int32Array | Uint32Array>(a: T, b: T) => (b.set(a), b);
      const size = this.count * 2;
      this.parent = grow(this.parent, new Int32Array(size));
      this.born = grow(this.born, new Uint32Array(size));
      this.died = grow(this.died, new Uint32Array(size));
      this.founder = grow(this.founder, new Int32Array(size));
    }
    const id = this.count++;
    this.parent[id] = parent;
    this.born[id] = step;
    this.died[id] = 0;
    this.founder[id] = parent < 0 ? id : this.founder[parent]!;
    return id;
  }
}

export class EvolutionSim implements Simulation<EvolutionRules> {
  rules!: EvolutionRules;
  n = 0;
  steps = 0;
  x = new Float32Array(CAPACITY);
  y = new Float32Array(CAPACITY);
  heading = new Float32Array(CAPACITY);
  energy = new Float32Array(CAPACITY);
  age = new Uint32Array(CAPACITY);
  id = new Int32Array(CAPACITY);
  /** Side of the wall the organism's line was on when the wall last went up: 0 none, 1 left, 2 right. */
  side = new Uint8Array(CAPACITY);
  hunter = new Uint8Array(CAPACITY);
  /** Steps left to digest a kill. */
  rest = new Uint8Array(CAPACITY);
  species = new Int32Array(CAPACITY);
  /** Every species that has ever lived, indexed by id. */
  tree: Species[] = [];
  /** An organism steered by the player, by id, and the way they are pointing. Null angle means coasting. */
  pilot: { id: number; angle: number | null } | null = null;
  genes: Record<Gene, Float32Array> = {
    speed: new Float32Array(CAPACITY),
    sense: new Float32Array(CAPACITY),
    size: new Float32Array(CAPACITY),
    birth: new Float32Array(CAPACITY),
  };

  foodN = 0;
  foodX = new Float32Array(FOOD_CAPACITY);
  foodY = new Float32Array(FOOD_CAPACITY);

  wall = false;
  weather: Weather = 'normal';
  weatherLeft = 0;
  births = 0;
  deaths = 0;
  eaten = 0;
  registry = new Registry();
  history: EvolutionSample[] = [];

  private sampleEvery = 20;
  private rng = new Rng(1);
  private cols = 1;
  private rows = 1;
  private foodStart = new Uint32Array(2);
  private foodOrder = new Uint32Array(FOOD_CAPACITY);
  private orgStart = new Uint32Array(2);
  private orgOrder = new Uint32Array(CAPACITY);
  private foodGone = new Uint8Array(FOOD_CAPACITY);
  private dead = new Uint8Array(CAPACITY);
  private foodDebt = 0;

  constructor(seed = 1, rules: EvolutionRules = defaultEvolutionRules()) {
    this.reset(seed, rules);
  }

  reset(seed: number, rules: EvolutionRules): void {
    this.rng = new Rng(seed);
    this.rules = rules;
    this.n = this.steps = this.foodN = this.births = this.deaths = this.eaten = this.foodDebt = 0;
    this.wall = false;
    this.weather = 'normal';
    this.weatherLeft = 0;
    this.registry = new Registry();
    this.history = [];
    this.tree = [];
    this.pilot = null;
    this.sampleEvery = 20;
    this.layout();
    for (let i = 0; i < Math.min(FOOD_CAPACITY, rules.food * 4); i++) this.growFood();
    const rng = this.rng;
    for (let i = 0; i < rules.founders; i++) {
      this.add(
        rng.range(20, rules.width - 20), rng.range(20, rules.height - 20), 70, -1, 0,
        1.1 * vary(rng, 0.2), 45 * vary(rng, 0.2), 4.5 * vary(rng, 0.15), 120 * vary(rng, 0.2),
      );
    }
    if (rules.hunters) this.invite(rules.hunters);
    this.record();
  }

  /** Hunters wander in from outside, about as quick as the world they enter: at the start, and again if they nearly die out. */
  private invite(count: number): void {
    let pace = 0;
    for (let i = 0; i < this.n; i++) pace += this.genes.speed[i]! / this.n;
    pace = Math.max(1.35, pace * 1.1);
    const { rng, rules } = this;
    for (let i = 0; i < count && this.n < CAPACITY; i++) {
      this.add(rng.range(20, rules.width - 20), rng.range(20, rules.height - 20), 90, -1, 0, pace * vary(rng, 0.2), 70 * vary(rng, 0.15), 5.5 * vary(rng, 0.12), 190 * vary(rng, 0.1), 1, -1);
    }
  }

  setRules(rules: EvolutionRules): void {
    const resized = rules.width !== this.rules.width || rules.height !== this.rules.height;
    this.rules = rules;
    if (!resized) return;
    this.layout();
    for (let i = 0; i < this.n; i++) {
      this.x[i] = clamp(this.x[i]!, 4, rules.width - 4);
      this.y[i] = clamp(this.y[i]!, 4, rules.height - 4);
    }
    for (let i = 0; i < this.foodN; i++) {
      this.foodX[i] = clamp(this.foodX[i]!, 4, rules.width - 4);
      this.foodY[i] = clamp(this.foodY[i]!, 4, rules.height - 4);
    }
  }

  private layout(): void {
    this.cols = Math.ceil(this.rules.width / BIN);
    this.rows = Math.ceil(this.rules.height / BIN);
    this.foodStart = new Uint32Array(this.cols * this.rows + 1);
    this.orgStart = new Uint32Array(this.cols * this.rows + 1);
  }

  // World events ------------------------------------------------------------

  famine(): void {
    this.weather = 'famine';
    this.weatherLeft = EVENT_STEPS;
    // Most standing food withers at once.
    let keep = 0;
    for (let i = 0; i < this.foodN; i++) {
      if (this.rng.chance(0.75)) continue;
      this.foodX[keep] = this.foodX[i]!;
      this.foodY[keep++] = this.foodY[i]!;
    }
    this.foodN = keep;
  }

  boom(): void {
    this.weather = 'boom';
    this.weatherLeft = EVENT_STEPS;
    for (let i = 0; i < 250; i++) this.growFood();
  }

  setWall(up: boolean): void {
    this.wall = up;
    if (!up) return;
    const mid = this.rules.width / 2;
    for (let i = 0; i < this.n; i++) {
      const left = this.x[i]! < mid;
      this.side[i] = left ? 1 : 2;
      const room = this.genes.size[i]! + WALL_HALF;
      if (Math.abs(this.x[i]! - mid) < room) this.x[i] = left ? mid - room : mid + room;
    }
  }

  // Simulation --------------------------------------------------------------

  private growFood(): void {
    if (this.foodN >= FOOD_CAPACITY) return;
    const { width, height, slope } = this.rules;
    let x = this.rng.range(6, width - 6);
    // With a slope, food landing on the right is often moved to the left.
    if (x > width / 2 && this.rng.chance(slope * 0.75)) x = width - x;
    if (this.wall && Math.abs(x - width / 2) < WALL_HALF + 3) return;
    this.foodX[this.foodN] = x;
    this.foodY[this.foodN++] = this.rng.range(6, height - 6);
  }

  private add(x: number, y: number, energy: number, parent: number, side: number, speed: number, sense: number, size: number, birth: number, hunter = 0, species = -1): void {
    const i = this.n++;
    const g = this.genes;
    this.x[i] = x;
    this.y[i] = y;
    this.heading[i] = this.rng.range(-Math.PI, Math.PI);
    this.energy[i] = energy;
    this.age[i] = 0;
    this.side[i] = side;
    this.dead[i] = 0;
    g.speed[i] = clamp(speed, ...GENE_RANGE.speed);
    g.sense[i] = clamp(sense, ...GENE_RANGE.sense);
    g.size[i] = clamp(size, ...GENE_RANGE.size);
    g.birth[i] = clamp(birth, ...GENE_RANGE.birth);
    this.id[i] = this.registry.add(parent, this.steps);
    this.hunter[i] = hunter;
    this.rest[i] = 0;
    this.species[i] = this.classify([g.speed[i]!, g.sense[i]!, g.size[i]!, g.birth[i]!], species, hunter === 1);
    const kind = this.tree[this.species[i]!]!;
    kind.died = 0;
    kind.count++;
    if (kind.count > kind.peak) kind.peak = kind.count;
  }

  /** Stay in the parent's species, join a close relative of it, or found a new one. */
  private classify(genes: [number, number, number, number], from: number, hunter: boolean): number {
    const { tree } = this;
    if (from < 0) {
      // Founders of a kind arrive together as one species.
      const first = tree.find((s) => s.parent < 0 && s.hunter === hunter);
      if (first) return first.id;
    } else {
      const home = tree[from]!;
      if (geneDistance(genes, home.type) < SPLIT) return from;
      let best = -1;
      let near = SPLIT * 0.8;
      for (const s of tree) {
        if (s.count === 0 || s.hunter !== hunter || (s.parent !== from && s.id !== home.parent && s.parent !== home.parent)) continue;
        const d = geneDistance(genes, s.type);
        if (d < near) [near, best] = [d, s.id];
      }
      if (best >= 0) return best;
    }
    tree.push({ id: tree.length, parent: from, born: this.steps, died: 0, hunter, count: 0, peak: 0, type: genes });
    return tree.length - 1;
  }

  private bin(x: Float32Array, y: Float32Array, n: number, start: Uint32Array, order: Uint32Array): void {
    start.fill(0);
    const { cols } = this;
    const at = (i: number) => ((y[i]! / BIN) | 0) * cols + ((x[i]! / BIN) | 0);
    for (let i = 0; i < n; i++) start[at(i)]!++;
    let sum = 0;
    for (let c = 0; c < start.length; c++) sum = start[c]! += sum;
    for (let i = n - 1; i >= 0; i--) order[--start[at(i)]!] = i;
  }

  step(): void {
    const { rules, rng, x, y, heading, energy, genes, dead } = this;
    const { width, height } = rules;
    const mid = width / 2;
    const chase = rules.hunters > 0;
    this.steps++;

    if (this.weatherLeft > 0 && --this.weatherLeft === 0) this.weather = 'normal';
    this.foodDebt += (rules.food / 100) * (this.weather === 'famine' ? 0.12 : this.weather === 'boom' ? 3 : 1);
    while (this.foodDebt >= 1) {
      this.foodDebt--;
      this.growFood();
    }

    this.bin(this.foodX, this.foodY, this.foodN, this.foodStart, this.foodOrder);
    this.bin(x, y, this.n, this.orgStart, this.orgOrder);
    this.foodGone.fill(0, 0, this.foodN);
    const alive = this.n;

    for (let i = 0; i < alive; i++) {
      if (dead[i]) continue;
      const size = genes.size[i]!;
      const sense = genes.sense[i]!;
      const speed = genes.speed[i]!;
      const xi = x[i]!;
      const yi = y[i]!;
      const leftSide = xi < mid;
      const hunts = this.hunter[i] === 1;
      const full = this.rest[i]! > 0;
      if (full) this.rest[i]!--;

      // Look around. Anything edible is judged by energy gained per distance.
      let threat = -1;
      let threatD = Infinity;
      let prey = -1;
      let food = -1;
      let bestValue = 0;
      const look = sense + size;
      const x0 = Math.max(0, ((xi - look) / BIN) | 0);
      const x1 = Math.min(this.cols - 1, ((xi + look) / BIN) | 0);
      const y0 = Math.max(0, ((yi - look) / BIN) | 0);
      const y1 = Math.min(this.rows - 1, ((yi + look) / BIN) | 0);
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const c = cy * this.cols + cx;
          if (!hunts) for (let k = this.foodStart[c]!; k < (this.foodStart[c + 1] ?? this.foodN); k++) {
            const f = this.foodOrder[k]!;
            if (this.foodGone[f]) continue;
            const fx = this.foodX[f]!;
            if (this.wall && fx < mid !== leftSide) continue;
            const d = Math.hypot(fx - xi, this.foodY[f]! - yi);
            if (d > look) continue;
            const value = rules.foodEnergy / (d + 4);
            if (value > bestValue) {
              bestValue = value;
              food = f;
              prey = -1;
            }
          }
          for (let k = this.orgStart[c]!; k < (this.orgStart[c + 1] ?? alive); k++) {
            const j = this.orgOrder[k]!;
            if (j === i || dead[j]) continue;
            const other = genes.size[j]!;
            const theirs = this.hunter[j] === 1;
            const canEat = chase ? hunts && !theirs && !full && other < size * HUNTER_REACH : other < size * PREY_RATIO;
            const canBeEaten = chase ? theirs && !hunts && size < other * HUNTER_REACH : size < other * PREY_RATIO;
            if (!canEat && !canBeEaten) continue;
            if (this.wall && x[j]! < mid !== leftSide) continue;
            const d = Math.hypot(x[j]! - xi, y[j]! - yi);
            if (d > look) continue;
            if (canBeEaten) {
              if (d < threatD) {
                threatD = d;
                threat = j;
              }
            } else {
              // Prey runs, so count it as farther away when it is faster.
              const value = meal(energy[j]!, other) / (d * (1 + genes.speed[j]! / speed) + 4);
              if (value > bestValue) {
                bestValue = value;
                prey = j;
                food = -1;
              }
            }
          }
        }
      }

      let turnTo = heading[i]!;
      let effort = 0.55;
      if (threat >= 0 && threatD < 25 + genes.size[threat]! * 5) {
        turnTo = Math.atan2(yi - y[threat]!, xi - x[threat]!);
        effort = 1;
      } else if (prey >= 0) {
        turnTo = Math.atan2(y[prey]! - yi, x[prey]! - xi);
        effort = 1;
      } else if (food >= 0) {
        turnTo = Math.atan2(this.foodY[food]! - yi, this.foodX[food]! - xi);
        effort = 0.85;
      } else {
        turnTo += rng.range(-0.35, 0.35);
        // Digesting means drifting, which costs almost nothing.
        if (full) effort = 0.2;
      }
      const steered = this.pilot?.id === this.id[i];
      if (steered) {
        turnTo = this.pilot!.angle ?? heading[i]!;
        effort = this.pilot!.angle === null ? 0.25 : 1;
      }
      let turn = turnTo - heading[i]!;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      heading[i] = heading[i]! + clamp(turn, -0.4, 0.4);

      const v = speed * effort;
      let nx = xi + Math.cos(heading[i]!) * v;
      let ny = yi + Math.sin(heading[i]!) * v;
      const lo = size;
      if (nx < lo || nx > width - lo) {
        nx = clamp(nx, lo, width - lo);
        heading[i] = Math.PI - heading[i]!;
      }
      if (ny < lo || ny > height - lo) {
        ny = clamp(ny, lo, height - lo);
        heading[i] = -heading[i]!;
      }
      if (this.wall && Math.abs(nx - mid) < size + WALL_HALF) {
        nx = leftSide ? mid - size - WALL_HALF : mid + size + WALL_HALF;
        heading[i] = Math.PI - heading[i]!;
      }
      x[i] = nx;
      y[i] = ny;

      if (food >= 0 && Math.hypot(this.foodX[food]! - nx, this.foodY[food]! - ny) < size + 3) {
        this.foodGone[food] = 1;
        energy[i]! += rules.foodEnergy;
      } else if (prey >= 0 && Math.hypot(x[prey]! - nx, y[prey]! - ny) < size + genes.size[prey]! * 0.5) {
        energy[i]! += meal(energy[prey]!, genes.size[prey]!) + (chase ? 10 : 0);
        dead[prey] = 1;
        if (chase) this.rest[i] = REST_AFTER_MEAL;
        this.eaten++;
      }

      // Costs: living scales with body and senses, moving with body and speed squared.
      energy[i]! -= rules.hardship * (hunts ? 0.8 : 1) * (0.012 + 0.00022 * size * size * size + 0.0007 * sense + 0.0085 * size * v * v);
      this.age[i]!++;
      if (energy[i]! <= 0) {
        dead[i] = 1;
        continue;
      }

      if (energy[i]! > genes.birth[i]! && this.n < CAPACITY) {
        const half = energy[i]! / 2;
        energy[i] = half;
        const m = rules.mutation;
        this.add(
          clamp(nx + rng.range(-3, 3), 2, width - 2), clamp(ny + rng.range(-3, 3), 2, height - 2), half, this.id[i]!, this.side[i]!,
          speed * vary(rng, m), sense * vary(rng, m), size * vary(rng, m), genes.birth[i]! * vary(rng, m), this.hunter[i]!, this.species[i]!,
        );
        this.births++;
        if (this.wall) {
          const c = this.n - 1;
          const room = genes.size[c]! + WALL_HALF;
          if (leftSide) x[c] = Math.min(x[c]!, mid - room);
          else x[c] = Math.max(x[c]!, mid + room);
        }
      }
    }

    this.sweep();
    // Worlds with hunters are open: when one side is all but wiped out, a few strangers arrive.
    if (chase && this.steps % 600 === 0) {
      let hunters = 0;
      for (let i = 0; i < this.n; i++) hunters += this.hunter[i]!;
      if (hunters < 5) this.invite(Math.min(6, rules.hunters));
      if (this.n - hunters < 5) for (let i = 0; i < 12; i++) this.add(rng.range(20, width - 20), rng.range(20, height - 20), 70, -1, 0, 1.1 * vary(rng, 0.2), 45 * vary(rng, 0.2), 4.5 * vary(rng, 0.15), 120 * vary(rng, 0.2));
    }
    if (this.steps % this.sampleEvery === 0) this.record();
  }

  /** Drop the dead and the eaten, keeping arrays packed. */
  private sweep(): void {
    let k = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.dead[i]) {
        this.registry.died[this.id[i]!] = this.steps;
        this.deaths++;
        const kind = this.tree[this.species[i]!]!;
        if (--kind.count === 0) kind.died = this.steps;
        this.dead[i] = 0;
        continue;
      }
      if (k !== i) {
        this.x[k] = this.x[i]!;
        this.y[k] = this.y[i]!;
        this.heading[k] = this.heading[i]!;
        this.energy[k] = this.energy[i]!;
        this.age[k] = this.age[i]!;
        this.id[k] = this.id[i]!;
        this.side[k] = this.side[i]!;
        this.hunter[k] = this.hunter[i]!;
        this.rest[k] = this.rest[i]!;
        this.species[k] = this.species[i]!;
        this.dead[k] = 0;
        for (const g of GENES) this.genes[g][k] = this.genes[g][i]!;
      }
      k++;
    }
    this.n = k;
    k = 0;
    for (let i = 0; i < this.foodN; i++) {
      if (this.foodGone[i]) continue;
      this.foodX[k] = this.foodX[i]!;
      this.foodY[k++] = this.foodY[i]!;
    }
    this.foodN = k;
  }

  private averages(filter?: (i: number) => boolean): Record<Gene, number> {
    const out = { speed: 0, sense: 0, size: 0, birth: 0 };
    let n = 0;
    for (let i = 0; i < this.n; i++) {
      if (filter && !filter(i)) continue;
      n++;
      for (const g of GENES) out[g] += this.genes[g][i]!;
    }
    for (const g of GENES) out[g] = n ? out[g] / n : NaN;
    return out;
  }

  private record(): void {
    const mid = this.rules.width / 2;
    this.history.push({
      step: this.steps,
      population: this.n,
      food: this.foodN,
      genes: this.averages(),
      sides: this.wall ? [this.averages((i) => this.x[i]! < mid), this.averages((i) => this.x[i]! >= mid)] : null,
    });
    // Keep the whole run at bounded size by halving the resolution when full.
    if (this.history.length > 480) {
      this.history = this.history.filter((_, i) => i % 2 === 0);
      this.sampleEvery *= 2;
    }
  }

  // Snapshots ----------------------------------------------------------------

  snapshot() {
    const { n, foodN, registry } = this;
    const part = <T extends Float32Array | Uint8Array | Uint32Array | Int32Array>(a: T): T => a.slice(0, n) as T;
    return {
      rules: this.rules, n, steps: this.steps, foodN, wall: this.wall, weather: this.weather, weatherLeft: this.weatherLeft, births: this.births, deaths: this.deaths, eaten: this.eaten,
      sampleEvery: this.sampleEvery, foodDebt: this.foodDebt, rng: this.rng.state, history: this.history.slice(), tree: this.tree.map((s) => ({ ...s })), known: registry.count,
      body: { x: part(this.x), y: part(this.y), heading: part(this.heading), energy: part(this.energy), age: part(this.age), id: part(this.id), side: part(this.side), hunter: part(this.hunter), rest: part(this.rest), species: part(this.species) },
      genes: GENES.map((g) => part(this.genes[g])), foodX: this.foodX.slice(0, foodN), foodY: this.foodY.slice(0, foodN),
      /** Shared, not copied: the record only ever grows, so going back means forgetting its tail. */
      registry,
    };
  }
  restore(s: ReturnType<EvolutionSim['snapshot']>): void {
    this.setRules(s.rules);
    Object.assign(this, { n: s.n, steps: s.steps, foodN: s.foodN, wall: s.wall, weather: s.weather, weatherLeft: s.weatherLeft, births: s.births, deaths: s.deaths, eaten: s.eaten, sampleEvery: s.sampleEvery, foodDebt: s.foodDebt });
    this.rng.state = s.rng;
    this.history = s.history.slice();
    this.tree = s.tree.map((t) => ({ ...t }));
    this.registry = s.registry.upTo(s.known, s.steps);
    for (const [key, from] of Object.entries(s.body)) (this[key as 'x'] as Float32Array).set(from as Float32Array);
    GENES.forEach((g, k) => this.genes[g].set(s.genes[k]!));
    this.foodX.set(s.foodX);
    this.foodY.set(s.foodY);
    this.dead.fill(0);
    this.pilot = null;
  }

  // Lineage -----------------------------------------------------------------

  indexOf(id: number): number {
    for (let i = 0; i < this.n; i++) if (this.id[i] === id) return i;
    return -1;
  }

  /** Ancestor ids, nearest first. */
  ancestors(id: number): number[] {
    const out: number[] = [];
    for (let p = this.registry.parent[id]!; p >= 0; p = this.registry.parent[p]!) out.push(p);
    return out;
  }

  /** Living organisms that descend from `id`, not counting itself. */
  livingDescendants(id: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.n; i++) {
      // Parents always have smaller ids than their children, so the walk can stop early.
      let p = this.registry.parent[this.id[i]!]!;
      while (p > id) p = this.registry.parent[p]!;
      if (p === id) out.push(i);
    }
    return out;
  }

  stats(): Record<string, number> {
    return {
      step: this.steps, population: this.n, food: this.foodN, births: this.births, deaths: this.deaths, eaten: this.eaten,
      ...this.averages(),
    };
  }
}

const vary = (rng: Rng, amount: number): number => Math.max(0.3, 1 + rng.normal() * amount);

/** Energy gained by eating an organism: most of what it carried, plus its body. */
const meal = (energy: number, size: number): number => energy * 0.7 + size * size * 0.8;
