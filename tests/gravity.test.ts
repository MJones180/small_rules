import { expect, test } from 'vitest';
import { defaultGravityRules, GravitySim, MOST, type GravityRules } from '../src/sim/gravity';

const make = (patch: Partial<GravityRules>, seed = 1) => new GravitySim(seed, { ...defaultGravityRules(), ...patch });
const run = (sim: GravitySim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
  return sim;
};
const totals = (s: GravitySim) => {
  const t = { mass: 0, px: 0, py: 0 };
  for (let i = 0; i < s.n; i++) {
    t.mass += s.mass[i]!;
    t.px += s.mass[i]! * s.vx[i]!;
    t.py += s.mass[i]! * s.vy[i]!;
  }
  return t;
};

test('mergers lose no mass and no momentum', () => {
  const sim = make({});
  const before = totals(sim);
  run(sim, 600);
  expect(sim.merges).toBeGreaterThan(200);
  expect(sim.lost).toBe(0);
  const after = totals(sim);
  expect(after.mass).toBeCloseTo(before.mass, 6);
  // Next to one speck of dust moving at walking pace.
  expect(Math.hypot(after.px - before.px, after.py - before.py)).toBeLessThan(1e-6);
});

test('dust becomes planets', () => {
  for (const seed of [1, 2]) expect(run(make({}, seed), 900).stats().planets).toBeGreaterThanOrEqual(8);
  expect(run(make({ spin: 0 }), 1500).n).toBe(1);
});

test('planets keep their circles, and lose them when gravity fades too fast', () => {
  for (const seed of [1, 2, 3, 4]) {
    const sim = make({ scene: 'planets' }, seed);
    const far = () => Array.from({ length: sim.n - 1 }, (_, i) => Math.hypot(sim.x[i + 1]! - sim.x[0]!, sim.y[i + 1]! - sim.y[0]!));
    const start = far();
    run(sim, 3000);
    far().forEach((d, i) => expect(Math.abs(d / start[i]! - 1)).toBeLessThan(0.15));
    expect(run(make({ scene: 'planets', fade: 3.5 }, seed), 1000).stats().planets).toBeLessThanOrEqual(2);
  }
});

test('the figure eight comes back to where it began', () => {
  const sim = make({ scene: 'eight' });
  const from = [sim.x[2]!, sim.y[2]!];
  let nearest = Infinity;
  for (let i = 1; i < 20_000; i++) {
    sim.step();
    if (i > 19_000) nearest = Math.min(nearest, Math.hypot(sim.x[2]! - from[0]!, sim.y[2]! - from[1]!));
  }
  expect(sim.n).toBe(3);
  expect(nearest).toBeLessThan(15);
});

test('a click puts a body in orbit, and the preview tells the truth', () => {
  const sim = make({ scene: 'planets' });
  while (sim.n > 1) sim.n--;
  const [x, y] = [sim.x[0]! + 120, sim.y[0]!];
  const { vx, vy } = sim.circling(x, y);
  const path = sim.path(x, y, vx, vy, 300);
  sim.add(x, y, vx, vy, 1);
  for (let i = 0; i < 300; i++) {
    sim.step();
    expect(Math.abs(Math.hypot(sim.x[1]! - sim.x[0]!, sim.y[1]! - sim.y[0]!) - 120)).toBeLessThan(4);
  }
  expect(Math.hypot(sim.x[1]! - path.at(-2)!, sim.y[1]! - path.at(-1)!)).toBeLessThan(12);
});

test('a full dish refuses more, and an empty one is safe', () => {
  const sim = make({ scene: 'eight' });
  while (sim.add(10, 10, 0, 0, 1));
  expect(sim.n).toBe(MOST);
  sim.n = 0;
  run(sim, 3);
  expect(sim.stats().biggest).toBe(0);
  expect(sim.circling(5, 5)).toEqual({ vx: 0, vy: 0 });
});
