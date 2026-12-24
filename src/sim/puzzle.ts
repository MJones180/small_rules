import { compare, measure, type Fingerprint, type Match } from './fingerprint';
import type { ParticleRules } from './particles';
import { hashString, Rng } from './rng';

export interface Puzzle {
  species: number;
  matrix: number[];
  /** Indices into `matrix` the player has to work out. */
  hidden: number[];
  seed: number;
}

/**
 * Winning score. From `npm run calibrate`: on screened rule sets, the correct
 * rules reach 85 in 98-100% of fresh seeds, and fully random rules in 0%.
 */
export const PASS = 85;

export const PUZZLE_DISH = { count: 240, reach: 70, friction: 0.15, force: 0.08, width: 420, height: 420 } as const;

const TARGET_SEEDS = [101, 202, 303];

export const puzzleRules = (p: Puzzle, matrix: number[] = p.matrix): ParticleRules => ({ ...PUZZLE_DISH, species: p.species, matrix });

/** What the player starts with: known values, and 0 for everything hidden. */
export const blankGuess = (p: Puzzle): number[] => p.matrix.map((v, i) => (p.hidden.includes(i) ? 0 : v));

export const targetFingerprint = (p: Puzzle): Fingerprint => measure(puzzleRules(p), TARGET_SEEDS);

/** Score a guess against the target. Uses fresh dishes, so the same guess always earns the same score. */
export function scoreGuess(p: Puzzle, target: Fingerprint, guess: number[], seeds: readonly number[] = [11, 12]): Match {
  return compare(target, measure(puzzleRules(p, guess), seeds));
}

export type Verdict = 'ok' | 'static' | 'blob' | 'dust' | 'zero passes' | 'inconsistent';

/** Reject puzzles that are dull, trivial, or unfair. Cheap checks come first. */
export function screen(p: Puzzle): Verdict {
  // A short look settles most rejections at a third of the cost of a full measurement.
  const glance = { settle: 300, window: 200, every: 10 };
  const early = measure(puzzleRules(p), [TARGET_SEEDS[0]!], glance);
  if (early.clusters[1]! > 0.6) return 'blob';
  if (early.clusters[2]! > 0.75) return 'dust';
  if (compare(early, measure(puzzleRules(p, blankGuess(p)), [21], glance)).total > 78) return 'zero passes';

  const once = measure(puzzleRules(p), [TARGET_SEEDS[0]!]);
  if (once.speed.reduce((a, b) => a + b, 0) / p.species < 0.12) return 'static';
  if (once.clusters[1]! > 0.5) return 'blob';
  if (once.clusters[2]! > 0.6) return 'dust';
  if (scoreGuess(p, once, blankGuess(p), [21]).total > 65) return 'zero passes';
  const target = targetFingerprint(p);
  if (scoreGuess(p, target, blankGuess(p)).total > 65) return 'zero passes';
  for (const seed of [31, 32, 33]) {
    if (scoreGuess(p, target, p.matrix, [seed]).total < PASS + 2) return 'inconsistent';
  }
  return scoreGuess(p, target, p.matrix).total < PASS + 4 ? 'inconsistent' : 'ok';
}

/** Random rules in clean tenths. Hidden values are far enough from 0 to matter. */
export function draftPuzzle(rng: Rng, species: number, hiddenCount: number): Puzzle {
  const matrix = Array.from({ length: species * species }, () => Math.round(rng.range(-1, 1) * 10) / 10 + 0);
  const order = matrix.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const hidden = order.slice(0, hiddenCount).sort((a, b) => a - b);
  for (const i of hidden) {
    if (Math.abs(matrix[i]!) < 0.4) matrix[i] = (rng.chance(0.5) ? 1 : -1) * (Math.round(rng.range(0.4, 1) * 10) / 10);
  }
  return { species, matrix, hidden, seed: 1 + rng.int(99999) };
}

export const DAILY_TRIES = 120;

export const DIFFICULTIES = ['gentle', 'tricky', 'fiendish'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
/** Species and unknowns for grown puzzles. The seed picks one. */
const SIZES: Record<Difficulty, readonly (readonly [number, number])[]> = { gentle: [[2, 1], [2, 2]], tricky: [[2, 3], [2, 4], [3, 3]], fiendish: [[3, 5], [3, 6], [3, 8]] };
const GROWN = /^grow-(gentle|tricky|fiendish)-([1-9]\d{0,4})$/;
export const isGrownKey = (key: string): boolean => GROWN.test(key);
/** The nth candidate for a key: a date for the daily puzzle, or 'grow-tricky-123' for an endless one. */
export function candidate(key: string, n: number): Puzzle {
  const m = GROWN.exec(key);
  if (!m) return dailyCandidate(key, n);
  const sizes = SIZES[m[1] as Difficulty];
  const [species, hidden] = sizes[Number(m[2]) % sizes.length]!;
  return draftPuzzle(new Rng(hashString(`${key} ${n}`)), species, hidden);
}

/**
 * The nth candidate for a date. Candidates are independent, so they can be
 * screened in parallel: the daily puzzle is the first one that passes.
 * Weekends are harder.
 */
export function dailyCandidate(date: string, n: number): Puzzle {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const [species, hidden] = ([[3, 3], [2, 1], [2, 2], [2, 2], [2, 3], [3, 2], [3, 3]] as const)[day]!;
  return draftPuzzle(new Rng(hashString(`petri ${date} ${n}`)), species, hidden);
}

export function dailyPuzzle(date: string): Puzzle {
  let n = 0;
  while (n < DAILY_TRIES - 1 && screen(dailyCandidate(date, n)) !== 'ok') n++;
  return dailyCandidate(date, n);
}

/** What a date asks of the Rulebook and Recipe puzzles. Weekends are harder, as with the first kind. */
export function dailyDraft(kind: string, date: string): { difficulty: Difficulty; seed: number } {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return { difficulty: (['fiendish', 'gentle', 'gentle', 'tricky', 'tricky', 'tricky', 'fiendish'] as const)[day]!, seed: 1 + (hashString(`petri ${kind} ${date}`) % 99999) };
}

export type Hint = 'higher' | 'lower' | 'close';
export function hintFor(p: Puzzle, guess: number[], index: number): Hint {
  const d = p.matrix[index]! - guess[index]!;
  return Math.abs(d) < 0.1 ? 'close' : d > 0 ? 'higher' : 'lower';
}
