import { expect, test } from 'vitest';
import { CHEMISTRY_PRESETS } from '../src/modes/chemistry';
import { LENIA_PRESETS } from '../src/modes/lenia';
import { changedRules, LESSONS, type Reading } from '../src/modes/lessons';
import { PARTICLE_PRESETS } from '../src/modes/particles';
import { AUTOMATA_PRESETS, AutomataSim, type AutomataRules } from '../src/sim/automata';
import { CreatureSim, defaultCreatureRules } from '../src/sim/creatures';
import { defaultFlockRules, FlockSim } from '../src/sim/flock';
import { defaultSandRules, SandSim } from '../src/sim/sand';
import { EPIDEMIC_PRESETS } from '../src/modes/epidemic';
import { defaultEpidemicRules, EpidemicSim } from '../src/sim/epidemic';
import { GRAVITY_PRESETS } from '../src/modes/gravity';
import { defaultGravityRules, GravitySim } from '../src/sim/gravity';
import { FLOCK_PRESETS } from '../src/modes/flock';
import { SAND_PRESETS } from '../src/modes/sand';
import { ChemistrySim, defaultChemistryRules } from '../src/sim/chemistry';
import { findClusters } from '../src/sim/clusters';
import { apartFor, defaultEvolutionRules, EVOLUTION_PRESETS, EvolutionSim } from '../src/sim/evolution';
import { defaultGeneticsRules, GENETICS_PRESETS, GeneticsSim } from '../src/sim/genetics';
import { defaultLeniaRules, LeniaSim } from '../src/sim/lenia';
import { ParticleSim } from '../src/sim/particles';
import type { Specimen } from '../src/store/codec';

interface Bench {
  rules: object;
  setRules(r: never): void;
  step(): void;
  stats(): Record<string, number>;
}
const get = <T extends { name: string }>(list: T[], name: string) => list.find((p) => p.name === name)!;

/** The same dish the app would open for a lesson. */
function bench(mode: string, preset: string, setup = {}): Bench {
  if (mode === 'particles') {
    const p = get(PARTICLE_PRESETS, preset);
    const sim = new ParticleSim(p.seed, { ...p.rules(), ...setup });
    const base = sim.stats.bind(sim);
    sim.stats = () => {
      const groups = findClusters(sim, 12);
      const inside = groups.reduce((a, g) => a + g.members.length, 0);
      return { ...base(), grouped: inside / sim.n, layers: groups.reduce((a, g) => a + g.layers * g.members.length, 0) / (inside || 1) };
    };
    return sim as unknown as Bench;
  }
  if (mode === 'automata') return new AutomataSim(21, AUTOMATA_PRESETS[preset]!.make()) as unknown as Bench;
  if (mode === 'chemistry') return new ChemistrySim(get(CHEMISTRY_PRESETS, preset).seed, { ...defaultChemistryRules(), ...get(CHEMISTRY_PRESETS, preset).rules }) as unknown as Bench;
  if (mode === 'creatures') return new CreatureSim(3, { ...defaultCreatureRules(), ...setup }) as unknown as Bench;
  if (mode === 'epidemic') return new EpidemicSim(1, { ...defaultEpidemicRules(), ...get(EPIDEMIC_PRESETS, preset).rules, ...setup }) as unknown as Bench;
  if (mode === 'flock') return new FlockSim(1, { ...defaultFlockRules(), ...get(FLOCK_PRESETS, preset).rules, ...setup }) as unknown as Bench;
  if (mode === 'gravity') return new GravitySim(get(GRAVITY_PRESETS, preset).seed, { ...defaultGravityRules(), ...get(GRAVITY_PRESETS, preset).rules, ...setup }) as unknown as Bench;
  if (mode === 'sand') return new SandSim(3, { ...defaultSandRules(), ...get(SAND_PRESETS, preset).rules, ...setup }) as unknown as Bench;
  if (mode === 'lenia') return new LeniaSim(get(LENIA_PRESETS, preset).seed, { ...defaultLeniaRules(), ...get(LENIA_PRESETS, preset).rules }) as unknown as Bench;
  if (mode === 'genetics') return new GeneticsSim(4, { ...defaultGeneticsRules(), ...GENETICS_PRESETS[preset]!.rules }) as unknown as Bench;
  const evo = new EvolutionSim(4, { ...defaultEvolutionRules(), ...EVOLUTION_PRESETS[preset]!.rules });
  const base = evo.stats.bind(evo);
  evo.stats = () => ({ ...base(), apart: apartFor(evo.history) });
  return evo as unknown as Bench;
}

const LIMIT: Record<string, number> = { chemistry: 2400, automata: 600, genetics: 30_000, evolution: 20_000, creatures: 40_000, lenia: 1500, flock: 4000, gravity: 3000, epidemic: 6000, sand: 5000, particles: 2500 };

test.each(LESSONS.map((l) => [l.id, l] as const))('lesson %s is not won by waiting, and can be won', (_, l) => {
  const run = (answer: Record<string, unknown> | null) => {
    const sim = bench(l.mode, l.preset, l.setup);
    const from = { mode: l.mode, rules: structuredClone(sim.rules) } as unknown as Specimen;
    const { after = 0, ...change } = answer ?? {};
    for (let i = 0; i < (after as number); i++) sim.step();
    if (answer?.wall) (sim as unknown as EvolutionSim).setWall(true);
    else if (answer?.birth) {
      const rules = structuredClone(sim.rules) as AutomataRules;
      rules.rules[0]!.neighbor!.min = answer.birth as number;
      sim.setRules(rules as never);
    } else if (answer) sim.setRules({ ...sim.rules, ...change } as never);
    let best = 0;
    for (let i = 1; i <= LIMIT[l.mode]!; i++) {
      sim.step();
      if (i % 50) continue;
      const r: Reading = { stats: sim.stats(), changed: changedRules(from, { mode: l.mode, rules: sim.rules } as unknown as Specimen), rules: sim.rules as Record<string, unknown> };
      // Doing nothing may break a condition, such as letting too many fall ill. The answer never does.
      if (answer) expect(l.limit?.(r) ?? null).toBeNull();
      best = Math.max(best, l.progress(r));
      if (best >= 1) return { best, at: i };
    }
    return { best, at: -1 };
  };
  const [idle, solved] = [run(null), run(l.answer)];
  expect(idle.best).toBeLessThan(1);
  expect(solved.best).toBe(1);
}, 30_000);

test('“exactly 3” counts as one number, and two edits do not', () => {
  const dish = (edit: (r: AutomataRules) => void): Specimen => {
    const rules = AUTOMATA_PRESETS['Game of Life']!.make();
    edit(rules);
    return { mode: 'automata', name: 'x', seed: 1, rules };
  };
  const from = dish(() => {});
  expect(changedRules(from, from)).toEqual([]);
  expect(changedRules(from, dish((r) => Object.assign(r.rules[0]!.neighbor!, { min: 2, max: 2 })))).toEqual(['one number']);
  expect(changedRules(from, dish((r) => (r.rules[0]!.neighbor!.min = 2)))).toEqual(['one number']);
  expect(changedRules(from, dish((r) => {
    Object.assign(r.rules[0]!.neighbor!, { min: 2, max: 2 });
    r.rules[1]!.neighbor!.max = 2;
  }))).not.toEqual(['one number']);
});
