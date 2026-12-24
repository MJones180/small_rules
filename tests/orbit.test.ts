import { expect, test } from 'vitest';
import { defaultGravityRules, FAR, GravitySim, type GravityRules } from '../src/sim/gravity';
import { equalTimes, orbitOf, orbitPath } from '../src/sim/orbit';

const make = (patch: Partial<GravityRules>, seed = 1) => new GravitySim(seed, { ...defaultGravityRules(), ...patch });
const run = (sim: GravitySim, n: number) => {
  for (let i = 0; i < n; i++) sim.step();
  return sim;
};
const from = (s: GravitySim, i: number, j = 0) => [s.x[i]! - s.x[j]!, s.y[i]! - s.y[j]!] as const;

test('a planet keeps to its predicted path, and is back after one predicted trip', () => {
  const sim = make({ scene: 'ellipse' });
  const o = orbitOf(sim, 1)!;
  expect(o.stretch).toBeCloseTo(0.6, 1);
  const path = orbitPath(o, 400, 2000);
  const [x, y] = from(sim, 1);
  let far = 0;
  for (let k = 0; k < Math.round(o.period); k++) {
    sim.step();
    const [px, py] = from(sim, 1);
    far = Math.max(far, Math.hypot(px, py));
    expect(Math.min(...path.map(([a, b]) => Math.hypot(a - px, b - py)))).toBeLessThan(3);
  }
  expect(Math.abs(far - o.farthest)).toBeLessThan(2);
  const [bx, by] = from(sim, 1);
  expect(Math.hypot(bx - x, by - y)).toBeLessThan(6);
});

test('equal times really are equal, and so are the areas they sweep', () => {
  const sim = make({ scene: 'ellipse' });
  const o = orbitOf(sim, 1)!;
  const cuts = equalTimes(o, 12);
  expect(cuts[0]).toBeCloseTo(0, 6);
  expect(cuts[12]).toBeCloseTo(Math.PI * 2, 6);
  cuts.slice(1).forEach((c, i) => expect(c).toBeGreaterThan(cuts[i]!));
  const p = o.nearest * (1 + o.stretch);
  const area = (a: number, b: number) => {
    let sum = 0;
    for (let k = 0; k < 2000; k++) sum += ((p / (1 + o.stretch * Math.cos(a + ((b - a) * (k + 0.5)) / 2000))) ** 2 / 2) * ((b - a) / 2000);
    return sum;
  };
  const areas = cuts.slice(1).map((c, i) => area(cuts[i]!, c));
  areas.forEach((a) => expect(a / areas[0]!).toBeCloseTo(1, 3));
  run(sim, Math.round(o.period / 12) * 3);
  const [x, y] = from(sim, 1);
  expect(Math.atan2(y, x) - o.tilt).toBeCloseTo(cuts[3]!, 1);
});

test('of eight throws, only the two past escape speed are gone for good', () => {
  const sim = make({ scene: 'speeds' });
  expect(orbitOf(sim, 3)!.stretch).toBeLessThan(0.01);
  expect(Array.from({ length: 8 }, (_, i) => orbitOf(sim, i + 1)!.period === Infinity)).toEqual([...Array(6).fill(false), true, true]);
  expect(run(sim, 2500).lost).toBe(2);
});

test('two burns with the buttons there are reach the higher orbit', () => {
  const sim = make({ scene: 'transfer' });
  for (const b of [0.05, 0.05, 0.01]) sim.burn(1, b);
  expect(Math.abs(orbitOf(sim, 1)!.farthest - FAR)).toBeLessThan(6);
  run(sim, Math.round(orbitOf(sim, 1)!.period / 2));
  for (const b of [0.05, 0.05, 0.05]) sim.burn(sim.find(1), b);
  const o = orbitOf(sim, sim.find(1))!;
  expect(Math.abs(o.farthest - FAR)).toBeLessThan(6);
  expect(Math.abs(o.nearest - FAR)).toBeLessThan(6);
});

test('a slingshot throws some out and holds others back', () => {
  const start = orbitOf(make({ scene: 'slingshot' }), 2)!.period;
  const sim = run(make({ scene: 'slingshot' }), 300);
  const ends = Array.from({ length: 24 }, (_, k) => sim.find(k + 2)).filter((i) => i >= 0).map((i) => orbitOf(sim, i)!);
  expect(ends.filter((o) => o.period === Infinity).length).toBeGreaterThanOrEqual(3);
  // A shorter trip means less energy than it began with.
  expect(ends.filter((o) => o.period < start * 0.99).length).toBeGreaterThanOrEqual(3);
});

test('only close moons stay, and dust gathers 60 degrees from the planet', () => {
  for (const seed of [1, 2, 3]) {
    const sim = run(make({ scene: 'moons' }, seed), 1500);
    const near = Array.from({ length: 8 }, (_, k) => sim.find(k + 2)).map((i) => i >= 0 && Math.hypot(...from(sim, i, sim.find(1))) < 40);
    expect(near[0], `seed ${seed}`).toBe(true);
    expect(near.slice(4).filter(Boolean).length, `seed ${seed}`).toBeLessThanOrEqual(1);
  }
  const sim = run(make({ scene: 'trojans', count: 200 }), 6000);
  const [px, py] = from(sim, sim.find(1));
  let [safe, rest] = [0, 0];
  for (let i = 0; i < sim.n; i++) {
    const [x, y] = from(sim, i);
    if (sim.mass[i]! > 1 || Math.abs(Math.hypot(x, y) - FAR) > 40) continue;
    const a = Math.abs(Math.atan2(px * y - py * x, px * x + py * y)) * (180 / Math.PI);
    if (a > 20 && a < 110) safe++;
    else rest++;
  }
  expect(safe).toBeGreaterThan(60);
  expect(rest).toBeLessThan(safe / 5);
});

test('there is no ellipse without the right law, or without anything to circle', () => {
  expect(orbitOf(make({ scene: 'ellipse', fade: 1.9 }), 1)).toBeNull();
  expect(orbitOf(make({ scene: 'ellipse', pull: 0 }), 1)).toBeNull();
  expect(orbitOf(make({ scene: 'ellipse' }), 0)).toBeNull();
});
