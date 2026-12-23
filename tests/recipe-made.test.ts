import { expect, test } from 'vitest';
import { draftRecipe, firstGuess, patterned, RECIPE_PASS, scoreRecipe } from '../src/sim/recipe';

test('made recipes are solvable and start out wrong', () => {
  for (const [seed, unknowns] of [[5, 1], [6, 2], [7, 3], [8, 2]] as const) {
    const p = draftRecipe(seed, unknowns);
    expect(p.hidden).toHaveLength(unknowns);
    expect(scoreRecipe(p, p.recipe).total).toBeCloseTo(100, 6);
    expect(scoreRecipe(p, firstGuess(p)).total).toBeLessThan(RECIPE_PASS);
    expect(patterned(firstGuess(p), p.seed)).toBe(true);
  }
}, 60_000);
