import { expect, test } from 'vitest';
import { AUTOMATA_PRESETS, AutomataSim } from '../src/sim/automata';
import { CreatureSim } from '../src/sim/creatures';
import { defaultEpidemicRules, EpidemicSim } from '../src/sim/epidemic';
import { FlockSim, defaultFlockRules } from '../src/sim/flock';
import { GravitySim } from '../src/sim/gravity';
import { defaultSandRules, SandSim } from '../src/sim/sand';
import { SlimeSim } from '../src/sim/slime';
import { ChemistrySim } from '../src/sim/chemistry';
import { defaultEvolutionRules, EvolutionSim } from '../src/sim/evolution';
import { defaultGeneticsRules, GENETICS_PRESETS, GeneticsSim } from '../src/sim/genetics';
import { LeniaSim } from '../src/sim/lenia';
import { ParticleSim } from '../src/sim/particles';

interface Rewindable {
  step(): void;
  stats(): Record<string, number>;
  snapshot(): unknown;
  restore(s: never): void;
}
const cases: [string, () => Rewindable, number][] = [
  ['particles', () => new ParticleSim(3), 200],
  ['automata', () => new AutomataSim(3, AUTOMATA_PRESETS['Forest fire']!.make()), 80],
  ['chemistry', () => new ChemistrySim(3), 40],
  ['flock', () => new FlockSim(3, { ...defaultFlockRules(), hawks: 2 }), 150],
  ['gravity', () => new GravitySim(3), 300],
  ['epidemic', () => new EpidemicSim(3, { ...defaultEpidemicRules(), towns: 2, immunity: 200, first: 12, isolate: 0.4 }), 300],
  ['sand', () => new SandSim(3, { ...defaultSandRules(), scene: 'volcano', rain: 0.4, wind: 0.5 }), 200],
  ['slime', () => new SlimeSim(3), 60],
  ['creatures', () => new CreatureSim(3), 700],
  ['lenia', () => new LeniaSim(3), 60],
  ['evolution', () => new EvolutionSim(3, { ...defaultEvolutionRules(), hunters: 8 }), 700],
  ['move lists', () => new GeneticsSim(3), 900],
  ['brains', () => new GeneticsSim(3, { ...defaultGeneticsRules(), ...GENETICS_PRESETS['Unseen mazes']!.rules }), 900],
];

test.each(cases)('%s: going back and running again gives the same future', (_, make, steps) => {
  const run = (s: Rewindable, n: number) => {
    for (let i = 0; i < n; i++) s.step();
  };
  const sim = make();
  run(sim, steps);
  const saved = sim.snapshot();
  const then = sim.stats();
  run(sim, steps);
  const future = sim.stats();
  const after = sim.snapshot();
  sim.restore(saved as never);
  expect(sim.stats()).toEqual(then);
  run(sim, steps);
  expect(sim.stats()).toEqual(future);
  // A separate dish given the same moment follows the same path.
  const other = make();
  other.restore(saved as never);
  run(other, steps);
  expect(other.stats()).toEqual(future);
  const strip = (s: unknown) => JSON.stringify(s, (k, v) => (k === 'registry' ? undefined : ArrayBuffer.isView(v) ? Array.from(v as Float32Array) : v));
  expect(strip(other.snapshot())).toBe(strip(after));
}, 20_000);
