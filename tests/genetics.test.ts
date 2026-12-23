import { expect, test } from 'vitest';
import { defaultGeneticsRules, fitness, GENETICS_PRESETS, GeneticsSim, selectParent, type GeneticsRules } from '../src/sim/genetics';
import { Rng } from '../src/sim/rng';

const grow = (patch: Partial<GeneticsRules>, generations: number, seed = 4) => {
  const sim = new GeneticsSim(seed, { ...defaultGeneticsRules(), ...patch });
  sim.skip(generations);
  return sim;
};

test('the same seed breeds the same population', () => {
  const [a, b] = [grow({}, 5), grow({}, 5)];
  expect(a.dna).toEqual(b.dna);
  expect(a.history).toEqual(b.history);
  expect(grow({}, 5, 9).dna).not.toEqual(a.dna);
});

test('selection finds the food', () => {
  const { history } = grow({}, 40);
  expect(history[0]!.arrived).toBe(0);
  expect(history.at(-1)!.arrived).toBeGreaterThan(0.4);
  expect(history.at(-1)!.average).toBeGreaterThan(history[0]!.average + 30);
});

test('elites keep the best score from falling', () => {
  const { history } = grow({ elite: 2 }, 30);
  for (let i = 1; i < history.length; i++) expect(history[i]!.best).toBeGreaterThanOrEqual(history[i - 1]!.best - 1e-6);
});

test('without mutation, diversity runs out and every gene is inherited', () => {
  const sim = grow(GENETICS_PRESETS['No mutation']!.rules, 1);
  const { origin } = sim;
  const { genes } = sim.rules;
  for (let i = 0; i < sim.n; i++) {
    for (let g = 0; g < genes; g++) {
      const parent = origin!.fromB[i * genes + g] ? origin!.b[i]! : origin!.a[i]!;
      expect(sim.dna[i * genes + g]).toBe(origin!.dna[parent * genes + g]);
    }
  }
  sim.skip(80);
  expect(sim.history.at(-1)!.diversity).toBeLessThan(0.01);
});

test('the yardstick decides whether the pocket is a trap', () => {
  const { rules } = GENETICS_PRESETS['The pocket']!;
  expect(grow(rules, 60).history.at(-1)!.arrived).toBe(0);
  expect(grow({ ...rules, yardstick: 'path' }, 60).history.at(-1)!.arrived).toBeGreaterThan(0.2);
});

test('scores reward closeness, then arriving, then arriving early', () => {
  const far = fitness(100, 80, 'swimming', 0, 400);
  const near = fitness(100, 10, 'swimming', 0, 400);
  const late = fitness(100, 0, 'arrived', 390, 400);
  expect(far).toBeLessThan(near);
  expect(near).toBeLessThan(late);
  expect(late).toBeLessThan(fitness(100, 0, 'arrived', 100, 400));
  expect(fitness(100, 10, 'crashed', 0, 400)).toBeLessThan(near);
});

test.each(['tournament', 'roulette', 'top'] as const)('%s prefers better parents', (how) => {
  const scores = [1, 5, 10, 40, 3, 8, 2, 20, 6, 4];
  const ranked = [...scores.keys()].sort((a, b) => scores[b]! - scores[a]!);
  const rng = new Rng(1);
  let sum = 0;
  for (let i = 0; i < 2000; i++) sum += scores[selectParent(how, scores, ranked, rng)]!;
  expect(sum / 2000).toBeGreaterThan(13); // a blind pick averages 9.9
});

test('population and genome changes keep the run going', () => {
  const sim = grow({}, 3);
  sim.setRules({ ...sim.rules, population: 40, genes: 70 });
  sim.skip(2);
  expect(sim.n).toBe(40);
  expect(sim.dna.length).toBe(40 * 70);
  expect(sim.dna.every(Number.isFinite)).toBe(true);
});
