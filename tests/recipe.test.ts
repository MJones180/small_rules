import { expect, test } from 'vitest';
import { firstGuess, patterned, RECIPE_LEVELS, RECIPE_PASS, RECIPE_RANGE, scoreRecipe, snap, type Ingredient } from '../src/sim/recipe';

test.each(RECIPE_LEVELS.map((l) => [l.title, l] as const))('%s: the true recipe scores 100, the start fails, and the sliders can reach it', (_, l) => {
  for (const k of Object.keys(RECIPE_RANGE) as Ingredient[]) expect(snap(k, l.recipe[k])).toBeCloseTo(l.recipe[k], 6);
  expect(scoreRecipe(l, l.recipe).total).toBeCloseTo(100, 6);
  expect(scoreRecipe(l, firstGuess(l)).total).toBeLessThan(65);
  expect(patterned(firstGuess(l), l.seed), 'start shows a pattern').toBe(true);
  // Moving halfway from the start must not already win.
  const start = firstGuess(l);
  const half = { ...l.recipe };
  for (const k of l.hidden) half[k] = snap(k, (l.recipe[k] + start[k]) / 2);
  expect(scoreRecipe(l, half).total).toBeLessThan(RECIPE_PASS + 6);
}, 30_000);
