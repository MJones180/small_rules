import { expect, test } from 'vitest';
import { LEVELS } from '../src/sim/levels';
import { blankGuess, PASS, scoreGuess, targetFingerprint } from '../src/sim/puzzle';
import { Rng } from '../src/sim/rng';

/** Shared by the scoring test files, which split the levels so they run in parallel. */
export function scoringTests(from: number, to: number): void {
  test(`levels ${from} to ${to}: correct rules pass, blank and random rules do not`, { timeout: 120_000 }, () => {
    let right = 0;
    let wrong = 0;
    const trials = 6;
    const picked = LEVELS.slice(from - 1, to);
    for (const [i, level] of picked.entries()) {
      const rng = new Rng(from * 100 + i);
      const target = targetFingerprint(level);
      expect(scoreGuess(level, target, level.matrix).total, level.title).toBeGreaterThanOrEqual(PASS);
      expect(scoreGuess(level, target, blankGuess(level)).total, level.title).toBeLessThan(PASS - 10);
      for (let k = 0; k < trials; k++) {
        // Fresh dish seeds each time: a score must not depend on lucky starting positions.
        const seeds = [1000 + k * 2, 1001 + k * 2];
        if (scoreGuess(level, target, level.matrix, seeds).total >= PASS) right++;
        const random = level.matrix.map(() => rng.range(-1, 1));
        if (scoreGuess(level, target, random, seeds).total >= PASS) wrong++;
      }
    }
    expect(right / (picked.length * trials)).toBeGreaterThanOrEqual(0.95);
    expect(wrong / (picked.length * trials)).toBeLessThanOrEqual(0.05);
  });
}
