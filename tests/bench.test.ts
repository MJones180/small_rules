import { describe, expect, it, test } from 'vitest';
import { BENCH, benchSpec, readKnob, settings, tippingPoint, trial, writeKnob, type BenchMode } from '../src/sim/bench';
import { AUTOMATA_PRESETS, AutomataSim } from '../src/sim/automata';
import { BODIES } from '../src/sim/bodies';
import { CreatureSim, defaultCreatureRules } from '../src/sim/creatures';
import { defaultEpidemicRules } from '../src/sim/epidemic';
import { decodeSpecimen as decode, encodeSpecimen as encode } from '../src/store/codec';

describe('experiment bench', () => {
  it('spreads settings over the whole slider without repeats', () => {
    for (const mode of Object.keys(BENCH) as BenchMode[]) for (const k of benchSpec(mode).knobs) {
      const xs = settings(k, 20);
      expect(xs[0]).toBeCloseTo(k.min, 6);
      expect(xs.at(-1)).toBeCloseTo(k.max, 6);
      expect(new Set(xs).size).toBe(xs.length);
    }
  });
  it('gives the same answer for the same seed, and finds that vaccines work', () => {
    const run = (v: number) => trial('epidemic', defaultEpidemicRules(), 'vaccinated', v, 2);
    expect(run(0)).toEqual(run(0));
    expect(run(0.8).ever!).toBeLessThan(run(0).ever! / 3);
  });
  it('only calls a jump a tipping point when one step stands out', () => {
    expect(tippingPoint([1, 2, 3, 4, 5], [1, 1, 0.1, 0, 0])).toMatchObject({ from: 2, to: 3 });
    expect(tippingPoint([1, 2, 3, 4, 5], [0, 1, 2, 3, 4])).toBeNull();
    expect(tippingPoint([1, 2, 3, 4], [2, 2, 2, 2])).toBeNull();
  });
});

describe('experiments on a grid', () => {
  const forest = AUTOMATA_PRESETS['Dry forest']!.make();
  it('offers a share to start with, and a chance for every rule, on every preset', () => {
    for (const [name, p] of Object.entries(AUTOMATA_PRESETS)) {
      const rules = p.make();
      const { knobs, measures } = benchSpec('automata', rules);
      expect(knobs, name).toHaveLength(1 + rules.rules.length);
      expect(measures, name).toHaveLength(rules.states.length + 1);
      for (const k of knobs) expect(readKnob('automata', writeKnob('automata', rules, k.key, 0.4), k.key), name).toBeCloseTo(0.4, 6);
    }
  });
  it('finds the edge between a small fire and a lost forest', () => {
    const burnt = (share: number) => trial('automata', forest, 'start', share, 1).state3! / share;
    expect(burnt(0.3)).toBeLessThan(0.15);
    expect(burnt(0.5)).toBeGreaterThan(0.9);
  });
  it('sees a settled grid as still, and a restless one as busy', () => {
    const change = (name: string, at: number) => trial('automata', AUTOMATA_PRESETS[name]!.make(), 'start', at, 1).changed!;
    expect(change('Cave', 0.47)).toBeLessThan(0.001);
    expect(change('Rock paper scissors', 0.6)).toBeGreaterThan(0.05);
  });
});

test('Day and night treats its two colors alike', () => {
  const rules = AUTOMATA_PRESETS['Day and night']!.make();
  const [a, b] = [new AutomataSim(4, rules), new AutomataSim(4, rules)];
  b.setCells(a.cells.map((c) => 1 - c));
  for (let i = 0; i < 60; i++) { a.step(); b.step(); }
  expect(b.cells).toEqual(a.cells.map((c) => 1 - c));
});

describe('drawn bodies', () => {
  it('all learn to move, and keep their muscles while they do', () => {
    for (const { name, body } of BODIES) {
      const sim = new CreatureSim(1, { ...defaultCreatureRules(), body });
      const muscles = (c: number) => Array.from({ length: 15 }, (_, k) => sim.dna[c * (sim.dna.length / sim.n) + 18 + k * 3]! >= 0.1);
      const first = muscles(0);
      sim.skip(12);
      expect(sim.history.at(-1)!.best, name).toBeGreaterThan(5);
      expect(muscles(3), name).toEqual(first);
    }
  });
  it('travel in links, and older links without one still open', () => {
    const rules = { ...defaultCreatureRules(), body: BODIES[2]!.body };
    const s = { v: 1, mode: 'creatures', name: 'Mine', seed: 4, rules } as never;
    expect((decode(encode(s)) as unknown as { rules: typeof rules }).rules.body).toEqual(rules.body);
    const { body: _b, keepBody: _k, ...old } = defaultCreatureRules();
    expect((decode(encode({ v: 1, mode: 'creatures', name: 'Old', seed: 4, rules: old } as never)) as unknown as { rules: typeof rules }).rules.body).toBeNull();
  });
});
