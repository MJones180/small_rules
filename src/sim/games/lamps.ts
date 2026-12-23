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
  const next = new Uint8Array(cells.length);
  for (let y = 0; y < LIFE_H; y++) for (let x = 0; x < LIFE_W; x++) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && x + dx >= 0 && y + dy >= 0 && x + dx < LIFE_W && y + dy < LIFE_H) n += cells[(y + dy) * LIFE_W + x + dx]!;
    }
    next[y * LIFE_W + x] = n === 3 || (n === 2 && cells[y * LIFE_W + x]) ? 1 : 0;
  }
  return next;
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
export const LAMP_LEVELS: LampLevel[] = [
  { name: 'First spark', zone: [14, 8, 7, 5], lamps: [[17, 9], [17, 11]], thorns: [], fixed: [], budget: 3, steps: 20, answer: [[16, 10], [17, 10], [18, 10]] },
  { name: 'Four corners', zone: [12, 8, 9, 5], lamps: [[16, 3], [16, 17], [9, 10], [23, 10]], thorns: [], fixed: [], budget: 9, steps: 30, answer: [13, 14, 15, 16, 17, 18, 19].map((x) => [x, 10] as const) },
  { name: 'Traveler', zone: [2, 2, 6, 6], lamps: [[10, 10], [18, 18]], thorns: [], fixed: [], budget: 7, steps: 70, answer: GLIDER },
  { name: 'Thread the needle', zone: [2, 2, 9, 9], lamps: [[18, 18]], thorns: [[14, 10], [15, 11], [16, 12], [9, 13], [10, 14], [11, 15], [2, 12], [12, 2]], fixed: [], budget: 7, steps: 70, answer: GLIDER },
  { name: 'Far shore', zone: [1, 7, 8, 8], lamps: [[20, 9], [33, 10]], thorns: [[20, 6], [20, 16]], fixed: [], budget: 11, steps: 60, answer: [[2, 9], [5, 9], [6, 10], [2, 11], [6, 11], [3, 12], [4, 12], [5, 12], [6, 12]] },
  { name: 'Collision', zone: [2, 2, 6, 6], lamps: [[16, 12], [17, 18], [9, 15]], thorns: [], fixed: [[29, 3], [28, 4], [28, 5], [29, 5], [30, 5]], budget: 7, steps: 75, answer: GLIDER },
  { name: 'Big bang', zone: [14, 7, 7, 7], lamps: [[0, 9], [20, 1], [18, 16]], thorns: [], fixed: [], budget: 6, steps: 80, answer: [[17, 9], [18, 9], [16, 10], [17, 10], [17, 11]] },
];
