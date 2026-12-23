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
  width: [400, 1400],
  height: [300, 900],
} as const;

export const defaultEvolutionRules = (): EvolutionRules => ({
  food: 170, foodEnergy: 30, mutation: 0.1, hardship: 1, slope: 0.4, founders: 60, width: 960, height: 594,
});

export const EVOLUTION_PRESETS: Record<string, { about: string; detail: string; rules: Partial<EvolutionRules> }> = {
  Meadow: { about: 'Steady food, gentle living.', detail: 'The baseline. 170 pieces of food grow every 100 steps, about two thirds of them on the left. Organisms spend energy to live, move, and sense, and split in two when they have saved enough. Children copy their parent with changes of around 10%. Nobody is told what a good body is: genes that waste energy simply leave fewer copies.', rules: {} },
  Desert: { about: 'Scarce, rich meals reward those who can find them.', detail: 'Only 32 pieces of food grow every 100 steps, less than a fifth of Meadow, but each holds more than twice the energy. Most of the time is spent searching, so the question is whether seeing farther is worth what it costs. Watch the sense range and population charts. The population stays small, so luck matters more here.', rules: { food: 32, foodEnergy: 70, hardship: 0.9 } },
  Bloom: { about: 'Food everywhere. Crowds follow, then hunters.', detail: 'Food grows quickly, but each piece holds less energy. Crowds build up, and a crowd is itself a food source: any organism can eat another that is under 72% of its size. That makes being big pay twice, as a hunter and as something too large to hunt. Watch the size chart.', rules: { food: 260, foodEnergy: 22, founders: 40 } },
  Divide: { about: 'One rich side, one poor. Raise the wall and wait.', detail: 'Three quarters of the food that would land on the right is moved to the left, so the left is seven times richer. With no wall, organisms wander across and their genes stay mixed. Press Raise wall and nobody can cross. Each side adapts to its own conditions, and the gene charts split into two lines.', rules: { slope: 1 } },
};

export const CAPACITY = 1600;
const FOOD_CAPACITY = 2600;
const BIN = 40;
/** An animal can eat others smaller than this fraction of its own size. */
export const PREY_RATIO = 0.72;
const EVENT_STEPS = 900;
export const WALL_HALF = 5;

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

/** Permanent record of every organism that has lived, indexed by id. */
class Registry {
  count = 0;
  parent = new Int32Array(4096);
  born = new Uint32Array(4096);
  died = new Uint32Array(4096);
  founder = new Int32Array(4096);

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
    this.record();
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

  private add(x: number, y: number, energy: number, parent: number, side: number, speed: number, sense: number, size: number, birth: number): void {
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
          for (let k = this.foodStart[c]!; k < (this.foodStart[c + 1] ?? this.foodN); k++) {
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
            const canEat = other < size * PREY_RATIO;
            const canBeEaten = size < other * PREY_RATIO;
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
        energy[i]! += meal(energy[prey]!, genes.size[prey]!);
        dead[prey] = 1;
        this.eaten++;
      }

      // Costs: living scales with body and senses, moving with body and speed squared.
      energy[i]! -= rules.hardship * (0.012 + 0.00022 * size * size * size + 0.0007 * sense + 0.0085 * size * v * v);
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
          speed * vary(rng, m), sense * vary(rng, m), size * vary(rng, m), genes.birth[i]! * vary(rng, m),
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
    if (this.steps % this.sampleEvery === 0) this.record();
  }

  /** Drop the dead and the eaten, keeping arrays packed. */
  private sweep(): void {
    let k = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.dead[i]) {
        this.registry.died[this.id[i]!] = this.steps;
        this.deaths++;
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
