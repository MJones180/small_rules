import { expect, test } from 'vitest';
import { defaultEvolutionRules, EvolutionSim, GENE_RANGE, GENES, WALL_HALF } from '../src/sim/evolution';

const run = (sim: EvolutionSim, steps: number) => {
  for (let i = 0; i < steps; i++) sim.step();
  return sim;
};

test('same seed and rules replay identically after 1,000 steps', () => {
  const a = run(new EvolutionSim(5), 1000);
  const b = run(new EvolutionSim(5), 1000);
  expect(b.stats()).toEqual(a.stats());
  expect(b.x).toEqual(a.x);
  expect(b.energy).toEqual(a.energy);
});

test('populations persist and genes stay in range', () => {
  for (const seed of [1, 2, 3]) {
    const sim = run(new EvolutionSim(seed), 4000);
    expect(sim.n).toBeGreaterThan(20);
    for (const g of GENES) {
      for (let i = 0; i < sim.n; i++) {
        expect(sim.genes[g][i]!).toBeGreaterThanOrEqual(Math.fround(GENE_RANGE[g][0]));
        expect(sim.genes[g][i]!).toBeLessThanOrEqual(GENE_RANGE[g][1]);
      }
    }
  }
});

test('nothing crosses the wall while it is up', () => {
  const sim = run(new EvolutionSim(2), 300);
  sim.setWall(true);
  const mid = sim.rules.width / 2;
  for (let s = 0; s < 1500; s++) {
    sim.step();
    for (let i = 0; i < sim.n; i++) {
      expect(sim.side[i]).toBe(sim.x[i]! < mid ? 1 : 2);
      expect(Math.abs(sim.x[i]! - mid)).toBeGreaterThan(WALL_HALF);
    }
  }
});

test('without food everyone starves', () => {
  const sim = new EvolutionSim(1, { ...defaultEvolutionRules(), food: 0 });
  expect(run(sim, 6000).n).toBe(0);
});

test('famine shrinks the population and a boom grows it', () => {
  const base = run(new EvolutionSim(4), 2500).n;
  const famine = run(new EvolutionSim(4), 2000);
  famine.famine();
  expect(run(famine, 500).n).toBeLessThan(base * 0.7);
  const boom = run(new EvolutionSim(4), 2000);
  boom.boom();
  expect(run(boom, 500).n).toBeGreaterThan(base * 1.2);
});

test('lineage agrees in both directions', () => {
  const sim = run(new EvolutionSim(3), 1500);
  const id = sim.id[sim.n - 1]!;
  const line = sim.ancestors(id);
  expect(line.length).toBeGreaterThan(0);
  for (const a of line) expect(sim.livingDescendants(a).map((i) => sim.id[i])).toContain(id);
  expect(sim.registry.founder[id]).toBe(line.at(-1));
});
