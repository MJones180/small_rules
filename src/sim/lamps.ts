import type { Difficulty } from './puzzle';
import { Rng } from './rng';

export const LIFE_W = 34;
export const LIFE_H = 21;
export type Spot = readonly [number, number];
export interface LampLevel {
  name: string;
  /** Where the player may place cells: x, y, width, height. */
  zone: readonly [number, number, number, number];
  lamps: readonly Spot[];
  thorns: readonly Spot[];
  /** Cells already on the board. */
  fixed: readonly Spot[];
  budget: number;
  /** Generations before the lamps go cold. */
  steps: number;
  /** One known solution. */
  answer: readonly Spot[];
}

/** One generation of the Game of Life. Outside the board nothing lives. */
export function lifeStep(cells: Uint8Array): Uint8Array {
  // Few cells are alive, so each one tells its neighbors rather than every square asking around.
  const near = new Uint8Array(cells.length);
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    const x = i % LIFE_W;
    for (let row = i - LIFE_W; row <= i + LIFE_W; row += LIFE_W) {
      if (row < 0 || row >= cells.length) continue;
      if (x > 0) near[row - 1]!++;
      if (row !== i) near[row]!++;
      if (x < LIFE_W - 1) near[row + 1]!++;
    }
  }
  for (let i = 0; i < cells.length; i++) near[i] = near[i] === 3 || (near[i] === 2 && cells[i]) ? 1 : 0;
  return near;
}
export const spotIndex = ([x, y]: Spot): number => y * LIFE_W + x;

export class LampGame {
  cells: Uint8Array;
  lit: boolean[];
  /** Everywhere life has been, for the picture. */
  trail = new Uint8Array(LIFE_W * LIFE_H);
  steps = 0;
  burst = false;
  constructor(readonly level: LampLevel, placed: Iterable<number>) {
    this.cells = new Uint8Array(LIFE_W * LIFE_H);
    for (const i of placed) this.cells[i] = 1;
    for (const s of level.fixed) this.cells[spotIndex(s)] = 1;
    this.lit = level.lamps.map(() => false);
    this.look();
  }
  private look(): void {
    this.level.lamps.forEach((s, k) => (this.lit[k] ||= this.cells[spotIndex(s)] === 1));
    if (this.level.thorns.some((s) => this.cells[spotIndex(s)])) this.burst = true;
    this.cells.forEach((c, i) => c && (this.trail[i] = 1));
  }
  step(): void {
    this.cells = lifeStep(this.cells);
    this.steps++;
    this.look();
  }
  get won(): boolean {
    return !this.burst && this.lit.every(Boolean);
  }
  get over(): boolean {
    return this.won || this.burst || this.steps >= this.level.steps;
  }
}

const GLIDER: readonly Spot[] = [[4, 3], [5, 4], [3, 5], [4, 5], [5, 5]];
export const LAMP_LEVELS: (LampLevel & { note: string })[] = [
  { name: 'First spark', note: 'Three cells are enough, if they are the right three.', zone: [14, 8, 7, 5], lamps: [[17, 9], [17, 11]], thorns: [], fixed: [], budget: 3, steps: 20, answer: [[16, 10], [17, 10], [18, 10]] },
  { name: 'Four corners', note: 'Life spreads the same way in every direction.', zone: [12, 8, 9, 5], lamps: [[16, 3], [16, 17], [9, 10], [23, 10]], thorns: [], fixed: [], budget: 9, steps: 30, answer: [13, 14, 15, 16, 17, 18, 19].map((x) => [x, 10] as const) },
  { name: 'Traveler', note: 'You cannot reach the far lamp. Something has to walk there.', zone: [2, 2, 6, 6], lamps: [[10, 10], [18, 18]], thorns: [], fixed: [], budget: 7, steps: 70, answer: GLIDER },
  { name: 'Thread the needle', note: 'A traveler again, but now the path matters.', zone: [2, 2, 9, 9], lamps: [[18, 18]], thorns: [[14, 10], [15, 11], [16, 12], [9, 13], [10, 14], [11, 15], [2, 12], [12, 2]], fixed: [], budget: 7, steps: 70, answer: GLIDER },
  { name: 'Far shore', note: 'There is a faster way to cross than walking.', zone: [1, 7, 8, 8], lamps: [[20, 9], [33, 10]], thorns: [[20, 6], [20, 16]], fixed: [], budget: 11, steps: 60, answer: [[2, 9], [5, 9], [6, 10], [2, 11], [6, 11], [3, 12], [4, 12], [5, 12], [6, 12]] },
  { name: 'Collision', note: 'Another traveler is coming the other way.', zone: [2, 2, 6, 6], lamps: [[16, 12], [17, 18], [9, 15]], thorns: [], fixed: [[29, 3], [28, 4], [28, 5], [29, 5], [30, 5]], budget: 7, steps: 75, answer: GLIDER },
  { name: 'Big bang', note: 'Very few cells, a very big mess.', zone: [14, 7, 7, 7], lamps: [[0, 9], [20, 1], [18, 16]], thorns: [], fixed: [], budget: 6, steps: 80, answer: [[17, 9], [18, 9], [16, 10], [17, 10], [17, 11]] },
  { name: 'Passing traffic', note: 'Something is already on its way. Decide whether to use it or dodge it.', zone: [20, 11, 8, 8], lamps: [[33, 15], [27, 10], [30, 20]], thorns: [[18, 13], [18, 16], [19, 8], [22, 8], [25, 8], [25, 4], [31, 5], [27, 6]], fixed: [[7, 7], [6, 7], [7, 6], [6, 6], [23, 8], [22, 7], [24, 6], [23, 6], [22, 6]], budget: 6, steps: 65, answer: [[23, 16], [22, 16], [24, 15], [23, 15], [23, 14]] },
  { name: 'Two errands', note: 'One traveler cannot do it all. Send two.', zone: [25, 7, 8, 8], lamps: [[21, 8], [19, 13], [19, 18], [13, 12]], thorns: [[25, 5], [28, 5], [24, 16], [28, 2], [31, 4], [29, 16], [24, 2], [32, 16], [22, 18], [27, 18], [21, 0], [30, 0]], fixed: [[16, 13], [15, 12], [17, 11], [16, 11], [15, 11], [19, 16], [19, 15], [19, 14]], budget: 11, steps: 65, answer: [[32, 12], [31, 13], [30, 11], [30, 12], [30, 13], [28, 8], [27, 9], [26, 7], [26, 8], [26, 9]] },
  { name: 'Full sail', note: 'A glider is too slow for this one.', zone: [9, 10, 9, 6], lamps: [[23, 8], [16, 1], [20, 4]], thorns: [[19, 12], [11, 8], [7, 10], [12, 17], [19, 15], [18, 8], [15, 17], [12, 4]], fixed: [[1, 16], [1, 15], [1, 14]], budget: 10, steps: 60, answer: [[17, 11], [17, 14], [16, 10], [15, 10], [15, 14], [14, 10], [14, 11], [14, 12], [14, 13]] },
  { name: 'Fork in the road', note: 'The block is in the way. That may be the point.', zone: [17, 9, 8, 8], lamps: [[28, 0], [18, 18], [23, 5], [10, 15]], thorns: [[26, 12], [26, 16], [22, 18], [26, 6], [15, 5], [18, 6], [31, 2], [28, 4], [14, 8], [20, 4], [29, 9], [20, 20]], fixed: [[12, 15], [12, 16], [13, 15], [13, 16]], budget: 11, steps: 65, answer: [[20, 14], [19, 15], [18, 13], [18, 14], [18, 15], [18, 11], [19, 10], [17, 9], [18, 9], [19, 9]] },
  { name: 'Opposite ways', note: 'The lamps are in different corners, and the clock is short.', zone: [23, 5, 8, 7], lamps: [[14, 20], [25, 4], [22, 0], [18, 14]], thorns: [[29, 3], [32, 8], [26, 13], [30, 13], [32, 4], [23, 13], [21, 7], [21, 4], [21, 10], [32, 11], [21, 15], [28, 15]], fixed: [[18, 11], [17, 10], [16, 12], [16, 11], [16, 10], [11, 5], [10, 6], [12, 7], [11, 7], [10, 7]], budget: 11, steps: 55, answer: [[25, 10], [24, 11], [23, 9], [23, 10], [23, 11], [29, 8], [28, 7], [30, 6], [29, 6], [28, 6]] },
  { name: 'Leave the light on', note: 'One of these lamps is closer than it looks.', zone: [24, 1, 8, 8], lamps: [[23, 2], [19, 7], [33, 9], [27, 13]], thorns: [[33, 4], [31, 12], [17, 11], [33, 1], [24, 14], [21, 15], [30, 15], [15, 13], [13, 15], [13, 4], [33, 14], [27, 16]], fixed: [[11, 3], [10, 4], [12, 5], [11, 5], [10, 5], [28, 17], [29, 18], [30, 16], [30, 17], [30, 18]], budget: 11, steps: 60, answer: [[29, 5], [30, 6], [28, 7], [29, 7], [30, 7], [27, 3], [26, 4], [28, 5], [27, 5], [26, 5]] },
  { name: 'Straight and narrow', note: 'A clear lane to the right, and thorns on every other way out.', zone: [7, 3, 9, 7], lamps: [[21, 9], [33, 7], [6, 8], [27, 6]], thorns: [[12, 1], [5, 3], [9, 11], [12, 11], [17, 4], [3, 5], [6, 11], [7, 1], [15, 1], [15, 11], [17, 13], [6, 14]], fixed: [[1, 8], [2, 7], [3, 9], [3, 8], [3, 7]], budget: 13, steps: 60, answer: [[8, 7], [8, 8], [8, 9], [14, 6], [11, 6], [15, 7], [15, 8], [11, 8], [15, 9], [14, 9], [13, 9], [12, 9]] },
  { name: 'Grand finale', note: 'Everything you have learned, at once.', zone: [14, 8, 8, 6], lamps: [[24, 10], [16, 1], [32, 14], [23, 15]], thorns: [[18, 6], [19, 16], [22, 5], [16, 15], [24, 7], [19, 2], [12, 4], [27, 8], [12, 13], [13, 16], [24, 18], [24, 3]], fixed: [[30, 5], [29, 4], [31, 3], [30, 3], [29, 3], [11, 7], [11, 8]], budget: 15, steps: 70, answer: [[17, 9], [17, 12], [16, 8], [15, 8], [15, 12], [14, 8], [14, 9], [14, 10], [14, 11], [18, 11], [19, 12], [20, 10], [20, 11], [20, 12]] },
];

/** Patterns worth knowing. They are the vocabulary of every made puzzle, and the field guide shows them to the player. */
export const PATTERNS: { name: string; about: string; cells: readonly Spot[] }[] = [
  { name: 'Block', about: 'Never changes. Useful as a wall.', cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { name: 'Blinker', about: 'Flips between lying down and standing up.', cells: [[0, 0], [1, 0], [2, 0]] },
  { name: 'Glider', about: 'Walks one square diagonally every 4 generations.', cells: [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]] },
  { name: 'Spaceship', about: 'Flies straight, 2 squares every 4 generations.', cells: [[1, 0], [4, 0], [0, 1], [0, 2], [4, 2], [0, 3], [1, 3], [2, 3], [3, 3]] },
  { name: 'R-pentomino', about: 'Five cells that explode for a very long time.', cells: [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]] },
];
const [BLOCK, BLINKER, WALKER, SHIP, BOOM] = PATTERNS.map((p) => p.cells) as [readonly Spot[], readonly Spot[], readonly Spot[], readonly Spot[], readonly Spot[]];
/** Turn a pattern by quarter turns, perhaps mirror it, and slide it back to the corner. */
function turned(cells: readonly Spot[], turns: number, mirror: boolean): Spot[] {
  let out = cells.map(([x, y]): Spot => [mirror ? -x : x, y]);
  for (let i = 0; i < turns; i++) out = out.map(([x, y]): Spot => [-y, x]);
  const [left, top] = [Math.min(...out.map((c) => c[0])), Math.min(...out.map((c) => c[1]))];
  return out.map(([x, y]): Spot => [x - left, y - top]);
}
/** Put a randomly turned pattern somewhere inside a box, or give up if it does not fit. */
function place(rng: Rng, cells: readonly Spot[], [bx, by, bw, bh]: readonly [number, number, number, number]): Spot[] | null {
  const shape = turned(cells, rng.int(4), rng.next() < 0.5);
  const [w, h] = [Math.max(...shape.map((c) => c[0])) + 1, Math.max(...shape.map((c) => c[1])) + 1];
  if (w > bw || h > bh) return null;
  const [dx, dy] = [bx + rng.int(bw - w + 1), by + rng.int(bh - h + 1)];
  return shape.map(([x, y]): Spot => [x + dx, y + dy]);
}

const PLANS: Record<Difficulty, { mine: readonly (readonly Spot[])[]; count: number; board: number; lamps: number; thorns: number; luck: readonly [number, number] }> = {
  gentle: { mine: [WALKER, WALKER, SHIP], count: 1, board: 0, lamps: 2, thorns: 4, luck: [0.01, 0.08] },
  tricky: { mine: [WALKER, WALKER, SHIP, BOOM], count: 1, board: 2, lamps: 3, thorns: 8, luck: [0.0015, 0.02] },
  fiendish: { mine: [WALKER, WALKER, WALKER, SHIP, BLINKER], count: 2, board: 2, lamps: 4, thorns: 12, luck: [0, 0.003] },
};
/** Ways an informed player might fill the box: known patterns, dropped anywhere. */
function informedGuess(rng: Rng, zone: LampLevel['zone'], budget: number): number[] {
  const out = new Set<number>();
  for (let k = 1 + rng.int(2); k > 0; k--) for (const s of place(rng, rng.pick([BLINKER, WALKER, WALKER, WALKER, SHIP, BOOM]), zone) ?? []) out.add(spotIndex(s));
  return [...out].slice(0, budget);
}
/** How often an informed guess lights every lamp, from 0 to 1. */
export function luckOf(level: LampLevel, tries: number, seed = 1): number {
  const rng = new Rng(seed);
  let wins = 0;
  for (let i = 0; i < tries; i++) {
    const g = new LampGame(level, informedGuess(rng, level.zone, level.budget));
    while (!g.over) g.step();
    wins += Number(g.won);
  }
  return wins / tries;
}

/**
 * Make a puzzle backward: drop known patterns in the box, run them, and hang
 * lamps where life went late and thorns where wrong guesses tend to go. It is
 * kept if informed guesses rarely, but for the easier kinds sometimes, get
 * lucky. The answer is known to work because the lamps were hung along it.
 */
export function draftLamps(difficulty: Difficulty, seed: number): LampLevel {
  const plan = PLANS[difficulty];
  const rng = new Rng(seed * 3 + ['gentle', 'tricky', 'fiendish'].indexOf(difficulty));
  let fallback: LampLevel | null = null;
  for (let attempt = 0; attempt < 400; attempt++) {
    const [zw, zh] = [6 + rng.int(4), 6 + rng.int(3)];
    const zone = [1 + rng.int(LIFE_W - zw - 1), 1 + rng.int(LIFE_H - zh - 1), zw, zh] as const;
    const mine: Spot[] = [];
    for (let k = 0; k < plan.count; k++) mine.push(...(place(rng, rng.pick(plan.mine), zone) ?? []));
    const answer = [...new Map(mine.map((s) => [spotIndex(s), s])).values()];
    if (answer.length < 5 || answer.length < mine.length) continue;
    const fixed: Spot[] = [];
    for (let k = 0; k < plan.board; k++) for (const s of place(rng, rng.pick([BLOCK, BLOCK, BLINKER, WALKER]), [1, 1, LIFE_W - 2, LIFE_H - 2]) ?? []) {
      const [x, y] = s;
      if (x < zone[0] - 2 || y < zone[1] - 2 || x > zone[0] + zw + 1 || y > zone[1] + zh + 1) fixed.push(s);
    }
    const steps = 45 + rng.int(6) * 5;
    const bare: LampLevel = { name: '', zone, lamps: [], thorns: [], fixed, budget: answer.length + 1 + (difficulty === 'gentle' ? 1 : 0), steps, answer };
    // When life first reaches each square, with the answer and without it.
    const first = (cells: Iterable<number>) => {
      const g = new LampGame(bare, cells);
      const at = new Int16Array(LIFE_W * LIFE_H).fill(-1);
      for (let t = 0; t <= steps; t++) {
        g.cells.forEach((c, i) => c && at[i]! < 0 && (at[i] = t));
        g.step();
      }
      return at;
    };
    const mineAt = first(answer.map(spotIndex));
    const idle = first([]);
    const far = (i: number, j: number) => ((i % LIFE_W) - (j % LIFE_W)) ** 2 + (Math.floor(i / LIFE_W) - Math.floor(j / LIFE_W)) ** 2;
    const late = [...mineAt.keys()].filter((i) => mineAt[i]! >= 10 && mineAt[i]! <= steps - 3 && idle[i]! < 0);
    if (late.length < plan.lamps * 3) continue;
    const lamps: number[] = [];
    for (let k = 0; k < 40 && lamps.length < plan.lamps; k++) {
      const i = rng.pick(late);
      if (lamps.every((j) => far(i, j) >= 25)) lamps.push(i);
    }
    if (lamps.length < plan.lamps) continue;
    // Thorns go where guesses go and the answer does not, but never beside the answer's own path by accident of timing.
    const heat = new Uint16Array(LIFE_W * LIFE_H);
    for (let k = 0; k < 60; k++) {
      const g = new LampGame(bare, informedGuess(rng, zone, bare.budget));
      while (g.steps < steps) g.step();
      g.trail.forEach((c, i) => c && heat[i]!++);
    }
    const inBox = (i: number) => { const [x, y] = [i % LIFE_W, Math.floor(i / LIFE_W)]; return x >= zone[0] - 1 && y >= zone[1] - 1 && x <= zone[0] + zw && y <= zone[1] + zh; };
    const thorns: number[] = [];
    for (const i of [...heat.keys()].filter((i) => heat[i]! > 1 && mineAt[i]! < 0 && idle[i]! < 0 && !inBox(i)).sort((a, b) => heat[b]! - heat[a]! || a - b)) {
      if (thorns.length >= plan.thorns) break;
      if ([...thorns, ...lamps].every((j) => far(i, j) >= 6)) thorns.push(i);
    }
    const spot = (i: number): Spot => [i % LIFE_W, Math.floor(i / LIFE_W)];
    const level = { ...bare, lamps: lamps.map(spot), thorns: thorns.map(spot) };
    const g = new LampGame(level, answer.map(spotIndex));
    while (!g.over) g.step();
    if (!g.won || g.steps < 15) continue;
    fallback ??= level;
    const quick = luckOf(level, 150, seed);
    if (quick > plan.luck[1] * 2) continue;
    const luck = luckOf(level, 600, seed + 1);
    if (luck >= plan.luck[0] && luck <= plan.luck[1]) return level;
  }
  return fallback!;
}
