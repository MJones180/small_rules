import { expect, test } from 'vitest';
import { AUTOMATA_PRESETS, AutomataSim, type AutomataRules, type CellRule } from '../src/sim/automata';

const states = ['a', 'b', 'c'].map((name) => ({ name, color: '#000000', weight: 1 }));
const make = (rules: CellRule[], size = 20, neighborhood: 4 | 8 = 8): AutomataRules => ({ states, rules, neighborhood, width: size, height: size });
const blank = (rules: AutomataRules, seed = 1) => {
  const sim = new AutomataSim(seed, rules);
  sim.clear();
  return sim;
};
const life = () => ({ ...AUTOMATA_PRESETS['Game of Life']!.make(), width: 20, height: 20 });

test('every preset replays identically after 1,000 steps', () => {
  for (const preset of Object.values(AUTOMATA_PRESETS)) {
    const rules = { ...preset.make(), width: 60, height: 40 };
    const [a, b] = [new AutomataSim(9, rules), new AutomataSim(9, rules)];
    for (let i = 0; i < 1000; i++) a.step();
    for (let i = 0; i < 1000; i++) b.step();
    expect(b.cells).toEqual(a.cells);
  }
});

test('a blinker returns to its starting shape after 2 steps', () => {
  const sim = blank(life());
  for (const x of [9, 10, 11]) sim.paint(x, 10, 1);
  const start = sim.cells.slice();
  sim.step();
  expect(sim.cells).not.toEqual(start);
  expect(sim.population[1]).toBe(3);
  sim.step();
  expect(sim.cells).toEqual(start);
});

test('a glider crosses the wrapping edge intact', () => {
  const sim = blank(life());
  for (const [x, y] of [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]] as const) sim.paint(x, y, 1);
  const start = sim.cells.slice();
  for (let i = 0; i < 80; i++) sim.step(); // one cell diagonally every 4 steps
  expect(sim.cells).toEqual(start);
});

test('the first matching rule wins', () => {
  const sim = blank(make([{ from: 0, to: 1, chance: 1 }, { from: 0, to: 2, chance: 1 }]));
  sim.step();
  expect(sim.population).toEqual([0, 400, 0]);
});

test('a failed roll falls through to the next rule', () => {
  const never = blank(make([{ from: 0, to: 1, chance: 0 }, { from: 0, to: 2, chance: 1 }]));
  never.step();
  expect(never.population).toEqual([0, 0, 400]);

  const half = blank(make([{ from: 0, to: 1, chance: 0.5 }, { from: 0, to: 2, chance: 0.5 }], 100), 3);
  half.step();
  expect(half.population[1]! / 10000).toBeCloseTo(0.5, 1);
  expect(half.population[2]! / 10000).toBeCloseTo(0.25, 1);
});

test('a rule that keeps a cell the same still stops later rules', () => {
  const sim = blank(make([{ from: 0, to: 0, chance: 1 }, { from: 0, to: 1, chance: 1 }]));
  sim.step();
  expect(sim.population).toEqual([400, 0, 0]);
});

test('neighbor limits are inclusive, and corners only count with 8 neighbors', () => {
  const rule: CellRule = { from: 0, neighbor: { state: 1, min: 1, max: 1 }, to: 2, chance: 1 };
  for (const [n, touched] of [[8, 8], [4, 4]] as const) {
    const sim = blank(make([rule], 20, n));
    sim.paint(5, 5, 1);
    sim.step();
    expect(sim.population[2]).toBe(touched);
  }
});

test('cells remember which rule changed them, even after rules are edited', () => {
  const rule: CellRule = { from: 0, neighbor: { state: 1, min: 1, max: 8 }, to: 2, chance: 1 };
  const sim = blank(make([rule]));
  sim.paint(5, 5, 1);
  expect(sim.explain(5, 5).painted).toBe(true);
  sim.step();
  sim.setRules(make([]));
  sim.step();
  expect(sim.explain(6, 5)).toEqual({ rule, painted: false, step: 1, from: 0, to: 2, matched: 1 });
  expect(sim.explain(15, 15).rule).toBeNull();
});
