import { expect, test } from 'vitest';
import { breedMatrices, chaseMatrix, defaultParticleRules, delta, pairForce, ParticleSim, randomMatrix } from '../src/sim/particles';
import { Rng } from '../src/sim/rng';

const run = (sim: ParticleSim, steps: number) => {
  for (let i = 0; i < steps; i++) sim.step();
  return sim;
};

test('same seed and rules replay identically after 1,000 steps', () => {
  const a = run(new ParticleSim(42, defaultParticleRules()), 1000);
  const b = new ParticleSim(7, defaultParticleRules());
  run(b, 50);
  b.reset(42, defaultParticleRules());
  run(b, 1000);
  expect(b.x).toEqual(a.x);
  expect(b.y).toEqual(a.y);
  expect(b.vx).toEqual(a.vx);
  expect(run(new ParticleSim(43, defaultParticleRules()), 1000).x).not.toEqual(a.x);
});

test.each([
  [680, 420, 70],
  [500, 300, 120], // too small for a 3-row grid
  [300, 300, 120], // one cell on both axes
  [960, 600, 33],
])('grid neighbors match brute force on %i x %i with reach %i', (width, height, reach) => {
  const sim = run(new ParticleSim(5, { ...defaultParticleRules(), width, height, reach, count: 400 }), 60);
  for (let i = 0; i < sim.n; i++) {
    const brute: number[] = [];
    for (let j = 0; j < sim.n; j++) {
      const dx = delta(sim.x[j]! - sim.x[i]!, width);
      const dy = delta(sim.y[j]! - sim.y[i]!, height);
      if (j !== i && dx * dx + dy * dy < reach * reach) brute.push(j);
    }
    expect(sim.neighborsOf(i).sort((a, b) => a - b)).toEqual(brute);
  }
});

test('one step matches forces summed directly from the spec formula', () => {
  const rules = { ...defaultParticleRules(), count: 200, matrix: randomMatrix(4, new Rng(3)) };
  const sim = run(new ParticleSim(9, rules), 20);
  const before = { x: sim.x.slice(), y: sim.y.slice(), vx: sim.vx.slice() };
  sim.step();
  for (let i = 0; i < sim.n; i++) {
    let fx = 0;
    for (let j = 0; j < sim.n; j++) {
      const dx = delta(before.x[j]! - before.x[i]!, rules.width);
      const d = Math.hypot(dx, delta(before.y[j]! - before.y[i]!, rules.height));
      if (j !== i && d > 0) fx += (dx / d) * pairForce(d / rules.reach, rules.matrix[(i % 4) * 4 + (j % 4)]!);
    }
    expect(sim.vx[i]!).toBeCloseTo(before.vx[i]! * 0.85 + fx * 0.08, 4);
  }
});

test('force is repulsive in the core and follows attraction outside it', () => {
  expect(pairForce(0.1, 1)).toBeCloseTo(-2 / 3);
  expect(pairForce(0.3, 1)).toBeCloseTo(0);
  expect(pairForce(0.65, 0.8)).toBeCloseTo(0.8);
  expect(pairForce(0.65, -0.8)).toBeCloseTo(-0.8);
  expect(pairForce(1, 1)).toBe(0);
});

test('changing rules mid-run keeps particles in the world', () => {
  const sim = run(new ParticleSim(1), 100);
  sim.setRules({ ...sim.rules, count: 900, species: 3, matrix: chaseMatrix(3), width: 400, height: 300 });
  run(sim, 100);
  sim.setRules({ ...sim.rules, count: 100 });
  run(sim, 10);
  expect(sim.n).toBe(100);
  for (let i = 0; i < sim.n; i++) {
    expect(sim.x[i]!).toBeGreaterThanOrEqual(0);
    expect(sim.x[i]!).toBeLessThan(400);
    expect(sim.species[i]!).toBeLessThan(3);
  }
});

test('breeding takes every value from a parent when nothing mutates', () => {
  const a = new Array(16).fill(0.5);
  const b = new Array(16).fill(-0.5);
  const child = breedMatrices(a, b, new Rng(1), 0);
  expect(child.every((v) => Math.abs(v) === 0.5)).toBe(true);
  expect(new Set(child).size).toBe(2);
  expect(breedMatrices(a, b, new Rng(1), 1).some((v) => Math.abs(v) !== 0.5)).toBe(true);
});
