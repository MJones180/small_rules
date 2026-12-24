import { Rng } from './rng';
import type { Simulation } from './types';

/**
 * An illness moving through a crowd. Healthy people near an ill one may catch
 * it, stay ill for a while, and then become immune. Doctors have used this
 * three-box model, called SIR, since 1927. Nobody dies here: the subject is
 * how things spread.
 */
export interface EpidemicRules {
  people: number;
  /** Chance per step of catching it from one ill person in range. */
  catching: number;
  /** How close is close enough. */
  range: number;
  /** Steps a person stays ill. */
  ill: number;
  /** Steps immunity lasts, 0 for good. */
  immunity: number;
  /** Share of people who are immune from the start. */
  vaccinated: number;
  /** Share of people who stay put. */
  home: number;
  /** Share of the ill who stop meeting others soon after they fall ill. */
  isolate: number;
  /** Towns along each side: 1 is one crowd, 2 is four towns, 3 is nine. */
  towns: number;
  /** Trips per person per thousand steps, when there is more than one town. */
  travel: number;
  first: number;
  width: number;
  height: number;
}
export const EPIDEMIC_LIMITS = {
  people: [50, 1500], catching: [0, 0.2], range: [4, 30], ill: [60, 1500], immunity: [0, 4000], vaccinated: [0, 0.95], home: [0, 0.95], isolate: [0, 1], towns: [1, 3], travel: [0, 3], first: [1, 20], width: [200, 1360], height: [120, 840],
} as const;
export const defaultEpidemicRules = (): EpidemicRules => ({ people: 600, catching: 0.007, range: 13, ill: 320, immunity: 0, vaccinated: 0, home: 0, isolate: 0, towns: 1, travel: 0.2, first: 3, width: 680, height: 420 });

export const HEALTHY = 0;
export const ILL = 1;
export const IMMUNE = 2;
export const VACCINATED = 3;
const PACE = 1.1;
const RIDE = 7;
/** Steps before an ill person notices and may isolate. */
const NOTICE = 90;
/** How many recent patients the reproduction number is averaged over. */
const RECENT = 60;

export class EpidemicSim implements Simulation<EpidemicRules> {
  rules!: EpidemicRules;
  steps = 0;
  n = 0;
  x = new Float32Array(0);
  y = new Float32Array(0);
  private angle = new Float32Array(0);
  state = new Uint8Array(0);
  /** Steps left ill, or left immune. */
  private left = new Float32Array(0);
  /** Each person's fixed place in line, from 0 to 1. Whoever is below a share follows that measure. */
  private luck = new Float32Array(0);
  /** Town each person is in, and -1 or the town they are riding to. */
  private town = new Uint8Array(0);
  private to = new Int8Array(0);
  private goalX = new Float32Array(0);
  private goalY = new Float32Array(0);
  /** How many others each person has infected this time round. */
  private passed = new Uint16Array(0);
  private caught = new Uint8Array(0);
  counts = [0, 0, 0, 0];
  peak = 0;
  /** People who have been ill at least once. */
  ever = 0;
  /** How many others each of the latest patients infected. */
  private recent: number[] = [];
  private rng = new Rng(1);

  constructor(seed = 1, rules: EpidemicRules = defaultEpidemicRules()) {
    this.reset(seed, rules);
  }

  reset(seed: number, rules: EpidemicRules): void {
    this.rules = rules;
    const rng = (this.rng = new Rng(seed));
    const n = (this.n = rules.people);
    this.steps = this.peak = this.ever = 0;
    this.recent = [];
    for (const key of ['x', 'y', 'angle', 'left', 'luck', 'goalX', 'goalY'] as const) this[key] = new Float32Array(n);
    this.state = new Uint8Array(n);
    this.town = new Uint8Array(n);
    this.caught = new Uint8Array(n);
    this.passed = new Uint16Array(n);
    this.to = new Int8Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      this.town[i] = i % (rules.towns * rules.towns);
      const [x0, y0, x1, y1] = this.box(this.town[i]!);
      this.x[i] = rng.range(x0, x1);
      this.y[i] = rng.range(y0, y1);
      this.angle[i] = rng.range(0, Math.PI * 2);
      this.luck[i] = rng.next();
    }
    this.vaccinateTo(rules.vaccinated);
    // The first patients live in the first town, near its middle.
    const [x0, y0, x1, y1] = this.box(0);
    const near = Array.from({ length: n }, (_, i) => i).filter((i) => this.state[i] === HEALTHY && this.town[i] === 0);
    near.sort((a, b) => Math.hypot(this.x[a]! - (x0 + x1) / 2, this.y[a]! - (y0 + y1) / 2) - Math.hypot(this.x[b]! - (x0 + x1) / 2, this.y[b]! - (y0 + y1) / 2));
    for (const i of near.slice(0, rules.first)) this.infect(i);
    this.count();
  }

  /** Everything takes hold at once, except the number of people and the towns. */
  setRules(rules: EpidemicRules): void {
    const { people, towns, width, height } = this.rules;
    this.rules = { ...rules, people, towns, width, height };
    this.vaccinateTo(rules.vaccinated);
    this.count();
  }

  /** The edges of a town, a little inside its border. */
  box(t: number): [number, number, number, number] {
    const { towns, width, height } = this.rules;
    const [w, h] = [width / towns, height / towns];
    const gap = towns > 1 ? 9 : 5;
    const [cx, cy] = [t % towns, Math.floor(t / towns)];
    return [cx * w + gap, cy * h + gap, (cx + 1) * w - gap, (cy + 1) * h - gap];
  }

  private infect(i: number): void {
    this.state[i] = ILL;
    this.left[i] = this.rules.ill * this.rng.range(0.75, 1.25);
    this.passed[i] = 0;
    if (!this.caught[i]) this.ever++;
    this.caught[i] = 1;
  }
  /** Give shots to healthy people until this share of the crowd has had one. */
  private vaccinateTo(share: number): void {
    let have = this.state.reduce((s, v) => s + (v === VACCINATED ? 1 : 0), 0);
    for (let i = 0; i < this.n && have < share * this.n; i++) {
      if (this.state[i] !== HEALTHY) continue;
      this.state[i] = VACCINATED;
      have++;
    }
  }
  /** Change everyone within reach of a point: a shot for the healthy, or the illness. */
  touch(x: number, y: number, r: number, what: typeof ILL | typeof VACCINATED): number {
    let n = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.state[i] !== HEALTHY || Math.hypot(this.x[i]! - x, this.y[i]! - y) > r) continue;
      if (what === ILL) this.infect(i);
      else this.state[i] = VACCINATED;
      n++;
    }
    if (n) this.count();
    return n;
  }

  /** Whether this person is keeping still. */
  still(i: number): boolean {
    return this.luck[i]! < this.rules.home;
  }
  /** Whether this person is ill, has noticed, and keeps away from others. */
  apart(i: number): boolean {
    // Reading the line from the other end keeps the two measures independent.
    return this.state[i] === ILL && this.left[i]! < this.rules.ill - NOTICE && 1 - this.luck[i]! < this.rules.isolate;
  }

  step(): void {
    this.steps++;
    this.move();
    this.spread();
    const { state, left, rules } = this;
    for (let i = 0; i < this.n; i++) {
      if (state[i] === ILL && --left[i]! <= 0) {
        state[i] = IMMUNE;
        left[i] = rules.immunity * this.rng.range(0.7, 1.3);
        this.recent.push(this.passed[i]!);
        if (this.recent.length > RECENT) this.recent.shift();
      } else if (state[i] === IMMUNE && rules.immunity && --left[i]! <= 0) state[i] = HEALTHY;
    }
    this.count();
  }

  private move(): void {
    const { x, y, angle, to, rng, rules } = this;
    const all = rules.towns * rules.towns;
    for (let i = 0; i < this.n; i++) {
      if (to[i]! >= 0) {
        const dx = this.goalX[i]! - x[i]!;
        const dy = this.goalY[i]! - y[i]!;
        const d = Math.hypot(dx, dy);
        if (d < RIDE) {
          this.town[i] = to[i]!;
          to[i] = -1;
        } else {
          x[i]! += (dx / d) * RIDE;
          y[i]! += (dy / d) * RIDE;
        }
        continue;
      }
      if (this.still(i) || this.apart(i)) continue;
      if (all > 1 && rng.chance(rules.travel / 1000)) {
        to[i] = (this.town[i]! + 1 + rng.int(all - 1)) % all;
        const [x0, y0, x1, y1] = this.box(to[i]!);
        this.goalX[i] = rng.range(x0, x1);
        this.goalY[i] = rng.range(y0, y1);
        continue;
      }
      angle[i]! += rng.range(-0.18, 0.18);
      const [x0, y0, x1, y1] = this.box(this.town[i]!);
      let nx = x[i]! + Math.cos(angle[i]!) * PACE;
      let ny = y[i]! + Math.sin(angle[i]!) * PACE;
      if (nx < x0 || nx > x1) {
        angle[i] = Math.PI - angle[i]!;
        nx = Math.min(x1, Math.max(x0, nx));
      }
      if (ny < y0 || ny > y1) {
        angle[i] = -angle[i]!;
        ny = Math.min(y1, Math.max(y0, ny));
      }
      x[i] = nx;
      y[i] = ny;
    }
  }

  private spread(): void {
    const { x, y, state, to, rng, rules, n } = this;
    const { range, catching } = rules;
    // Sort the healthy into squares one range wide, so each ill person checks only those nearby.
    const cols = Math.ceil(rules.width / range) + 1;
    const squares = new Map<number, number[]>();
    for (let i = 0; i < n; i++) {
      if (state[i] !== HEALTHY || to[i]! >= 0) continue;
      const key = Math.floor(y[i]! / range) * cols + Math.floor(x[i]! / range);
      const list = squares.get(key);
      if (list) list.push(i);
      else squares.set(key, [i]);
    }
    for (let i = 0; i < n; i++) {
      if (state[i] !== ILL || to[i]! >= 0 || this.apart(i)) continue;
      const cx = Math.floor(x[i]! / range);
      const cy = Math.floor(y[i]! / range);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (cx + dx < 0 || cx + dx >= cols) continue;
        for (const j of squares.get((cy + dy) * cols + cx + dx) ?? []) {
          if (state[j] !== HEALTHY || Math.hypot(x[j]! - x[i]!, y[j]! - y[i]!) > range) continue;
          // Every step together is another throw of the dice.
          if (rng.chance(catching)) {
            this.infect(j);
            this.passed[i]!++;
          }
        }
      }
    }
  }

  private count(): void {
    this.counts = [0, 0, 0, 0];
    for (const s of this.state) this.counts[s]!++;
    this.peak = Math.max(this.peak, this.counts[ILL]! / this.n);
  }

  /** How many others a typical recent patient infected, or null before anyone has recovered. */
  reproduction(): number | null {
    return this.recent.length < 5 ? null : this.recent.reduce((a, b) => a + b, 0) / this.recent.length;
  }

  snapshot() {
    const copy = { x: this.x.slice(), y: this.y.slice(), angle: this.angle.slice(), state: this.state.slice(), left: this.left.slice(), luck: this.luck.slice(), town: this.town.slice(), to: this.to.slice(), goalX: this.goalX.slice(), goalY: this.goalY.slice(), passed: this.passed.slice(), caught: this.caught.slice() };
    return { rules: this.rules, steps: this.steps, n: this.n, peak: this.peak, ever: this.ever, recent: this.recent.slice(), rng: this.rng.state, copy };
  }
  restore(s: ReturnType<EpidemicSim['snapshot']>): void {
    const fresh = Object.fromEntries(Object.entries(s.copy).map(([k, v]) => [k, v.slice()]));
    Object.assign(this, { rules: s.rules, steps: s.steps, n: s.n, ever: s.ever, recent: s.recent.slice() }, fresh);
    this.rng.state = s.rng;
    this.count();
    this.peak = s.peak;
  }
  stats(): Record<string, number> {
    const [healthy, ill, immune, vaccinated] = this.counts.map((c) => c / this.n) as [number, number, number, number];
    return { step: this.steps, healthy, ill, immune, vaccinated, peak: this.peak, ever: this.ever / this.n, spread: this.reproduction() ?? 0 };
  }
}
