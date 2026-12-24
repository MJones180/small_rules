import { expect, test } from 'vitest';
import { JOURNEY, STEPS } from '../src/modes/journey';
import { LESSONS } from '../src/modes/lessons';
import { BENCH } from '../src/sim/bench';

test('every step of the journey leads somewhere real', () => {
  expect(new Set(STEPS.map((s) => s.id)).size).toBe(STEPS.length);
  for (const { task, id } of STEPS) {
    if ('lesson' in task) expect(LESSONS.some((l) => l.id === task.lesson), id).toBe(true);
    if ('tryOut' in task && task.tryOut === 'bench') expect(task.on! in BENCH, id).toBe(true);
  }
});
test('the journey includes every lesson but the ones that repeat an idea', () => {
  const taken = STEPS.flatMap((s) => ('lesson' in s.task ? [s.task.lesson] : []));
  expect(new Set(taken).size).toBe(taken.length);
  expect(LESSONS.map((l) => l.id).filter((id) => !taken.includes(id))).toEqual(['apart']);
  expect(JOURNEY.every((c) => c.steps.length >= 3)).toBe(true);
});
