import { Rng } from './rng';

/** Eighteen yes-or-no answers: entries 0 to 8 say whether an empty cell with that many living neighbors comes alive, 9 to 17 whether a living one survives. */
export type Book = boolean[];
export interface RulebookPuzzle {
  book: Book;
  /** Entries the player has to work out. */
  hidden: number[];
  /** Count only the four sides instead of all eight cells around. */
  sides: boolean;
  seed: number;
  /** Share of cells alive at the start. */
  density: number;
}
export const BOARD = 26;
const CELLS = BOARD * BOARD;

export const bookOf = (birth: string, survive: string): Book => Array.from({ length: 18 }, (_, i) => (i < 9 ? birth : survive).includes(String(i % 9)));
export const bookName = (b: Book): string => `B${b.slice(0, 9).flatMap((v, i) => (v ? [i] : [])).join('')}/S${b.slice(9).flatMap((v, i) => (v ? [i] : [])).join('')}`;

const around = (sides: boolean) => {
  const near = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [dx, dy] as const)).filter(([dx, dy]) => (dx || dy) && (!sides || !dx || !dy));
  return Array.from({ length: CELLS }, (_, i) => near.map(([dx, dy]) => ((Math.floor(i / BOARD) + dy + BOARD) % BOARD) * BOARD + (((i % BOARD) + dx + BOARD) % BOARD)));
};
const NEAR = [around(false), around(true)] as const;

export class RulebookSim {
  cells: Uint8Array = new Uint8Array(CELLS);
  steps = 0;
  constructor(public book: Book, readonly sides: boolean, seed: number, density: number) {
    const rng = new Rng(seed);
    for (let i = 0; i < CELLS; i++) this.cells[i] = Number(rng.next() < density);
  }
  /** Cells that count as neighbors of this one. The board wraps at its edges. */
  neighbors(i: number): number[] {
    return NEAR[Number(this.sides)]![i]!;
  }
  count(i: number): number {
    let n = 0;
    for (const j of this.neighbors(i)) n += this.cells[j]!;
    return n;
  }
  /** Which of the eighteen entries decides this cell's next moment. */
  entry(i: number): number {
    return this.count(i) + (this.cells[i] ? 9 : 0);
  }
  step(): void {
    const next = new Uint8Array(CELLS);
    for (let i = 0; i < CELLS; i++) next[i] = Number(this.book[this.entry(i)]);
    this.cells = next;
    this.steps++;
  }
}

/** Generations a guess must match, and on how many boards it has never seen. */
export const PROOF = 40;
export const simOf = (p: RulebookPuzzle, book = p.book, seed = p.seed): RulebookSim => new RulebookSim(book, p.sides, seed, p.density);

export interface Proof {
  solved: boolean;
  /** Generation at which the first difference showed up, or 0. */
  split: number;
  /** Share of cells that came out right after one step, 0 to 100. */
  match: number;
}
/** Compare the guess with the truth on the board in view and on two fresh ones. */
export function prove(p: RulebookPuzzle, guess: Book): Proof {
  let split = 0;
  let wrong = 0;
  for (const seed of [p.seed, p.seed + 1, p.seed + 2]) {
    const a = simOf(p, p.book, seed);
    const b = simOf(p, guess, seed);
    for (let t = 1; t <= PROOF; t++) {
      a.step();
      b.step();
      const off = a.cells.reduce((s, c, i) => s + Number(c !== b.cells[i]), 0);
      if (t === 1) wrong += off;
      if (!off) continue;
      split = split ? Math.min(split, t) : t;
      break;
    }
  }
  return { solved: split === 0, split, match: 100 * (1 - wrong / (3 * CELLS)) };
}

/** How often each entry decides a cell while the board runs. Only entries that come up can fairly be asked. */
export function evidence(p: Omit<RulebookPuzzle, 'hidden'>, steps = PROOF): number[] {
  const seen = new Array<number>(18).fill(0);
  const sim = simOf({ ...p, hidden: [] });
  for (let t = 0; t < steps; t++) {
    for (let i = 0; i < CELLS; i++) seen[sim.entry(i)]!++;
    sim.step();
  }
  return seen;
}
/** Entries seen often enough to be found by looking. */
export const askable = (p: Omit<RulebookPuzzle, 'hidden'>): number[] => evidence(p).flatMap((n, i) => (n >= 25 ? [i] : []));

/** A new puzzle for a seed: lively, not a flicker, and with `count` fair unknowns. */
export function draftBook(seed: number, count: number): RulebookPuzzle {
  const rng = new Rng(seed);
  for (;;) {
    const book = Array.from({ length: 18 }, (_, i) => i > 0 && rng.chance(i < 9 ? (i < 2 ? 0.08 : 0.32) : 0.42));
    const p = { book, sides: false, seed: 1 + rng.int(99999), density: 0.35 };
    const sim = simOf({ ...p, hidden: [] });
    for (let t = 0; t < 30; t++) sim.step();
    const before = sim.cells;
    const alive = before.reduce((a, b) => a + b, 0) / CELLS;
    sim.step();
    const changed = sim.cells.reduce((s, c, i) => s + Number(c !== before[i]), 0) / CELLS;
    if (alive < 0.06 || alive > 0.75 || changed < 0.03 || changed > 0.6) continue;
    const fair = askable(p);
    if (fair.length < count) continue;
    for (let i = fair.length - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [fair[i], fair[j]] = [fair[j]!, fair[i]!];
    }
    const hidden = fair.slice(0, count).sort((a, b) => a - b);
    // Every unknown starts as "no", so at least a third of them should be "yes".
    if (hidden.filter((i) => book[i]).length * 3 < count) continue;
    return { ...p, hidden };
  }
}

export interface RulebookLevel extends RulebookPuzzle {
  title: string;
  note: string;
  /** How many cells the lens may be put on. Left out where there is no limit. */
  looks?: number;
}
const level = (title: string, note: string, birth: string, survive: string, hidden: number[], density: number, o: { sides?: boolean; looks?: number } = {}): RulebookLevel => ({ title, note, book: bookOf(birth, survive), hidden, density, seed: 7, sides: o.sides ?? false, looks: o.looks });
export const RULEBOOK_LEVELS: RulebookLevel[] = [
  level('First page', 'Two entries are missing. Click a cell, press Step, and see what became of it.', '3', '23', [3, 11], 0.35),
  level('Close relative', 'It looks like the last one, and is not quite the same.', '36', '23', [3, 6, 12], 0.35),
  level('Short lives', 'Does anything here live to see a second step?', '2', '', [2, 3, 10, 11], 0.08),
  level('Four sides', 'Only the four sides count here. Diagonals are strangers.', '2', '123', [1, 2, 3, 10, 12], 0.3, { sides: true, looks: 4 }),
  level('Corridors', 'It builds a maze. The lens is limited from now on, so choose your cells.', '3', '12345', [2, 3, 10, 14, 15], 0.1, { looks: 4 }),
  level('Copycat', 'Every shape makes copies of itself. Look for a pattern in the numbers.', '1357', '1357', [1, 2, 3, 4, 5, 12], 0.05, { looks: 4 }),
  level('Majority', 'Cells follow the crowd, with one odd exception.', '4678', '35678', [3, 4, 5, 12, 13, 14], 0.5, { looks: 4 }),
  level('Day and night', 'Dark on light behaves like light on dark. Use that.', '3678', '34678', [3, 5, 6, 7, 12, 14, 15], 0.5, { looks: 5 }),
  level('Crossed lines', 'Four sides again, with most of the page gone.', '23', '124', [1, 2, 3, 10, 11, 12, 13], 0.4, { sides: true, looks: 4 }),
  level('Restless', 'It never settles, so there is always another chance to look.', '368', '245', [2, 3, 4, 6, 11, 12, 13, 14], 0.4, { looks: 5 }),
  level('Frontier', 'All the news is at the edges.', '35678', '5678', [3, 4, 5, 6, 7, 12, 13, 14, 15, 16], 0.55, { looks: 5 }),
  level('Blank book', 'Nearly everything is missing.', '36', '125', [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15], 0.35, { looks: 7 }),
];
