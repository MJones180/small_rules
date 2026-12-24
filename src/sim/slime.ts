import { Rng } from './rng';
import type { Simulation } from './types';

/**
 * Slime mold, after Jeff Jones's 2010 model of Physarum. Each crawler smells
 * the trail at three points ahead, turns toward the strongest, steps forward,
 * and leaves some trail of its own. Trails spread and fade. No crawler knows
 * about any other, or about the network they are building.
 */
export type SlimeStart = 'scatter' | 'disc';

export interface SlimeRules {
  crawlers: number;
  /** Angle in degrees between the middle feeler and each side one. */
  spread: number;
  /** How far ahead the feelers reach, in cells. */
  reach: number;
  /** Degrees a crawler can turn in one step. */
  turn: number;
  speed: number;
  /** Share of the trail lost each step. */
  fade: number;
  start: SlimeStart;
  /** Pieces of food placed at the start. */
  food: number;
  width: number;
  height: number;
}

export const SLIME_LIMITS = {
  crawlers: [200, 30000],
  spread: [5, 120],
  reach: [2, 30],
  turn: [2, 120],
  speed: [0.3, 3],
  fade: [0.01, 0.4],
  food: [0, 30],
  width: [100, 480],
  height: [60, 300],
} as const;

export const defaultSlimeRules = (): SlimeRules => ({ crawlers: 9000, spread: 30, reach: 9, turn: 45, speed: 1, fade: 0.08, start: 'scatter', food: 0, width: 340, height: 210 });

const DEPOSIT = 0.35;
const FOOD_RADIUS = 3;

export class SlimeSim implements Simulation<SlimeRules> {
  rules!: SlimeRules;
  steps = 0;
  /** Trail strength, roughly 0 to 1. */
  field = new Float32Array(0);
  readonly gain = 0.9;
  private next = new Float32Array(0);
  /** Cells that give off scent for good. */
  food = new Uint8Array(0);
  x = new Float32Array(0);
  y = new Float32Array(0);
  heading = new Float32Array(0);
  private rng = new Rng(1);

  constructor(seed = 1, rules: SlimeRules = defaultSlimeRules()) {
    this.reset(seed, rules);
  }

  reset(seed: number, rules: SlimeRules): void {
    this.rules = rules;
    this.steps = 0;
    this.rng = new Rng(seed);
    const size = rules.width * rules.height;
    this.field = new Float32Array(size);
    this.next = new Float32Array(size);
    this.food = new Uint8Array(size);
    this.x = this.y = this.heading = new Float32Array(0);
    for (let i = 0; i < rules.food; i++) this.paint(this.rng.range(20, rules.width - 20), this.rng.range(20, rules.height - 20), FOOD_RADIUS, 1);
    this.populate(rules.crawlers);
  }

  setRules(rules: SlimeRules): void {
    this.rules = rules;
    this.populate(rules.crawlers);
  }

  /** Grow or shrink the crowd without disturbing whoever stays. */
  private populate(count: number): void {
    const { rng, rules } = this;
    const had = this.x.length;
    if (count === had) return;
    const grow = (a: Float32Array) => {
      const out = new Float32Array(count);
      out.set(a.subarray(0, count));
      return out;
    };
    this.x = grow(this.x);
    this.y = grow(this.y);
    this.heading = grow(this.heading);
    const [cx, cy, R] = [rules.width / 2, rules.height / 2, rules.height * 0.38];
    for (let i = had; i < count; i++) {
      const a = rng.next() * Math.PI * 2;
      this.heading[i] = rng.next() * Math.PI * 2;
      if (rules.start === 'scatter') {
        this.x[i] = rng.next() * rules.width;
        this.y[i] = rng.next() * rules.height;
      } else {
        const r = R * 0.6 * Math.sqrt(rng.next());
        this.x[i] = cx + Math.cos(a) * r;
        this.y[i] = cy + Math.sin(a) * r;
      }
    }
  }

  /** Place food (amount 1), or remove food and trail (amount 0). */
  paint(x: number, y: number, radius: number, amount: number): void {
    const { width: w, height: h } = this.rules;
    const r = Math.ceil(radius);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const i = ((((Math.floor(y) + dy) % h) + h) % h) * w + ((((Math.floor(x) + dx) % w) + w) % w);
        this.food[i] = amount ? 1 : 0;
        if (!amount) this.field[i] = 0;
      }
    }
  }

  step(): void {
    const { rng, field, x, y, heading } = this;
    const { width: w, height: h, reach, speed } = this.rules;
    const side = (this.rules.spread * Math.PI) / 180;
    const turn = (this.rules.turn * Math.PI) / 180;
    const smell = (px: number, py: number): number => {
      const cx = px < 0 ? px + w : px >= w ? px - w : px;
      const cy = py < 0 ? py + h : py >= h ? py - h : py;
      return field[(cy | 0) * w + (cx | 0)]!;
    };
    for (let i = 0; i < x.length; i++) {
      let a = heading[i]!;
      let cos = Math.cos(a);
      let sin = Math.sin(a);
      const ahead = smell(x[i]! + cos * reach, y[i]! + sin * reach);
      const left = smell(x[i]! + Math.cos(a - side) * reach, y[i]! + Math.sin(a - side) * reach);
      const right = smell(x[i]! + Math.cos(a + side) * reach, y[i]! + Math.sin(a + side) * reach);
      // Keep going if ahead smells best. If both sides beat it, pick one at random.
      if (ahead < left || ahead < right) {
        if (ahead < left && ahead < right) a += rng.chance(0.5) ? turn : -turn;
        else a += left > right ? -turn : turn;
        cos = Math.cos(a);
        sin = Math.sin(a);
      }
      let nx = x[i]! + cos * speed;
      let ny = y[i]! + sin * speed;
      nx = nx < 0 ? nx + w : nx >= w ? nx - w : nx;
      ny = ny < 0 ? ny + h : ny >= h ? ny - h : ny;
      // Rounding to 32 bits can land exactly on the far edge.
      x[i] = nx;
      y[i] = ny;
      if (x[i]! >= w) x[i] = 0;
      if (y[i]! >= h) y[i] = 0;
      heading[i] = a;
      // A trail can only get so strong. Without a limit, a few thick roads swallow everyone.
      const at = (y[i]! | 0) * w + (x[i]! | 0);
      field[at] = Math.min(1, field[at]! + DEPOSIT);
    }
    this.diffuse();
    this.steps++;
  }

  /** Trails blur into their surroundings and fade. Food never runs out. */
  private diffuse(): void {
    const { field, next, food } = this;
    const { width: w, height: h } = this.rules;
    const keep = (1 - this.rules.fade) / 9;
    for (let cy = 0; cy < h; cy++) {
      const row = cy * w;
      const up = (cy ? cy - 1 : h - 1) * w;
      const down = (cy === h - 1 ? 0 : cy + 1) * w;
      // Moving one cell along needs only the next column.
      let al = field[up + w - 1]!, l = field[row + w - 1]!, bl = field[down + w - 1]!;
      let am = field[up]!, m = field[row]!, bm = field[down]!;
      for (let cx = 0; cx < w; cx++) {
        const right = cx === w - 1 ? 0 : cx + 1;
        const ar = field[up + right]!, r = field[row + right]!, br = field[down + right]!;
        const sum = al + am + ar + l + m + r + bl + bm + br;
        next[row + cx] = food[row + cx] ? 1 : sum * keep;
        al = am; l = m; bl = bm;
        am = ar; m = r; bm = br;
      }
    }
    this.field = next;
    this.next = field;
  }

  coverage(): number {
    let n = 0;
    for (const v of this.field) if (v > 0.25) n++;
    return n / this.field.length;
  }

  snapshot() {
    return { rules: this.rules, steps: this.steps, rng: this.rng.state, field: this.field.slice(), food: this.food.slice(), x: this.x.slice(), y: this.y.slice(), heading: this.heading.slice() };
  }
  restore(s: ReturnType<SlimeSim['snapshot']>): void {
    this.rules = s.rules;
    this.steps = s.steps;
    this.rng.state = s.rng;
    this.field = s.field.slice();
    this.next = new Float32Array(s.field.length);
    this.food = s.food.slice();
    this.x = s.x.slice();
    this.y = s.y.slice();
    this.heading = s.heading.slice();
  }

  stats(): Record<string, number> {
    return { step: this.steps, coverage: this.coverage() };
  }
}
