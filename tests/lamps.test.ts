import { expect, test } from 'vitest';
import { draftLamps, LAMP_LEVELS, LampGame, LIFE_W, luckOf, spotIndex, type LampLevel } from '../src/sim/lamps';
import { Rng } from '../src/sim/rng';

const play = (level: LampLevel, cells: number[]) => {
  const g = new LampGame(level, cells);
  while (!g.over) g.step();
  return g.won;
};
const fits = (level: LampLevel) => {
  const [zx, zy, zw, zh] = level.zone;
  expect(level.answer.length).toBeLessThanOrEqual(level.budget);
  for (const [x, y] of level.answer) expect(x >= zx && x < zx + zw && y >= zy && y < zy + zh).toBe(true);
};

test('every level has an answer that fits, and guessing almost never works', () => {
  const rng = new Rng(4);
  for (const level of LAMP_LEVELS) {
    const [zx, zy, zw, zh] = level.zone;
    fits(level);
    expect(play(level, level.answer.map(spotIndex)), level.name).toBe(true);
    expect(play(level, []), level.name).toBe(false);
    let lucky = 0;
    for (let k = 0; k < 300; k++) lucky += Number(play(level, Array.from({ length: level.budget }, () => spotIndex([zx + rng.int(zw), zy + rng.int(zh)]))));
    expect(lucky, level.name).toBeLessThan(15);
  }
});
test('the later levels are hard even for someone who knows the patterns', () => {
  expect(LAMP_LEVELS).toHaveLength(15);
  for (const level of LAMP_LEVELS.slice(7)) expect(luckOf(level, 1500, 3), level.name).toBeLessThan(0.012);
  for (const level of LAMP_LEVELS.slice(10)) expect(luckOf(level, 1500, 3), level.name).toBeLessThan(0.004);
});
test.each(['gentle', 'tricky', 'fiendish'] as const)('made %s puzzles can be solved, are not given away, and repeat', (d) => {
  const limit = { gentle: 0.12, tricky: 0.035, fiendish: 0.01 }[d];
  for (let seed = 1; seed <= 12; seed++) {
    const level = draftLamps(d, seed);
    fits(level);
    expect(play(level, level.answer.map(spotIndex))).toBe(true);
    expect(play(level, [])).toBe(false);
    expect(luckOf(level, 500, 77)).toBeLessThan(limit);
    if (seed < 4) expect(draftLamps(d, seed)).toEqual(level);
  }
});
test('one step of the grid is the Game of Life', () => {
  const blank: LampLevel = { ...LAMP_LEVELS[0]!, lamps: [[0, 0]], fixed: [] };
  const glider = [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]].map(([x, y]) => (y! + 5) * LIFE_W + x! + 5);
  const g = new LampGame(blank, glider);
  for (let i = 0; i < 4; i++) g.step();
  expect([...g.cells.keys()].filter((i) => g.cells[i])).toEqual(glider.map((i) => i + LIFE_W + 1).sort((a, b) => a - b));
});
