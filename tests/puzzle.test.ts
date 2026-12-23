import { expect, test } from 'vitest';
import { LEVELS } from '../src/sim/levels';
import { PUZZLE_DISH, hintFor, screen, type Puzzle } from '../src/sim/puzzle';

const p = (matrix: number[], hidden: number[]): Puzzle => ({ species: 2, matrix, hidden, seed: 1 });

test('campaign follows the planned difficulty', () => {
  const plan = LEVELS.map((l) => [l.species, l.hidden.length]);
  expect(plan.slice(0, 3)).toEqual([[2, 1], [2, 1], [2, 1]]);
  for (const [s, h] of plan.slice(3, 7)) expect(s === 2 || s === 3 ? [2, 3] : []).toContain(h);
  for (const [s, h] of plan.slice(7)) expect(s === 3 && h! > 4).toBe(true);
  expect(PUZZLE_DISH.width).toBeGreaterThanOrEqual(PUZZLE_DISH.reach * 3);
});

test('screening rejects dishes that clump into one blob or pass at zero', { timeout: 60_000 }, () => {
  expect(screen(p([1, 1, 1, 1], [0]))).not.toBe('ok');
  expect(screen(p([-0.9, 0.6, -0.9, 0], [3]))).not.toBe('ok');
});

test('hints say which way to go', () => {
  const puzzle = p([0.5, 0, 0, 0], [0]);
  expect(hintFor(puzzle, [0, 0, 0, 0], 0)).toBe('higher');
  expect(hintFor(puzzle, [0.9, 0, 0, 0], 0)).toBe('lower');
  expect(hintFor(puzzle, [0.5, 0, 0, 0], 0)).toBe('close');
});
