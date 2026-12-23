import { expect, test } from 'vitest';
import { CHEMISTRY_PRESETS } from '../src/modes/chemistry';
import { LENIA_PRESETS } from '../src/modes/lenia';
import { BRAIN_GENES, SENSES, think } from '../src/sim/brain';
import { ChemistryMap } from '../src/sim/chemistry-map';
import { CREATURE_PRESETS } from '../src/modes/creatures';
import { SLIME_PRESETS } from '../src/modes/slime';
import { CreatureSim, defaultCreatureRules, SETTLE } from '../src/sim/creatures';
import { defaultSlimeRules, SlimeSim } from '../src/sim/slime';
import { ChemistrySim, defaultChemistryRules } from '../src/sim/chemistry';
import { findClusters } from '../src/sim/clusters';
import { defaultEvolutionRules, EVOLUTION_PRESETS, EvolutionSim } from '../src/sim/evolution';
import { defaultGeneticsRules, GENETICS_PRESETS, GeneticsSim } from '../src/sim/genetics';
import { defaultLeniaRules, LeniaSim } from '../src/sim/lenia';
import { ParticleSim } from '../src/sim/particles';
import { enlarge, LIFETIME, UniverseBreeder } from '../src/sim/universe';
import { ParticleWatcher } from '../src/sim/watch';
import { decodePuzzle, decodeSpecimen, encodePuzzle, encodeSpecimen, type Specimen } from '../src/store/codec';

const run = (s: { step(): void }, n: number) => {
  for (let i = 0; i < n; i++) s.step();
};

test.each(CHEMISTRY_PRESETS.map((p) => [p.name, p] as const))('chemistry preset %s stays alive', (_, p) => {
  const sim = new ChemistrySim(p.seed, { ...defaultChemistryRules(), ...p.rules });
  run(sim, 500);
  expect(sim.coverage()).toBeGreaterThan(0.05);
}, 20_000);

test.each(LENIA_PRESETS.map((p) => [p.name, p] as const))('Lenia preset %s stays alive', (_, p) => {
  const sim = new LeniaSim(p.seed, { ...defaultLeniaRules(), ...p.rules });
  run(sim, 800);
  expect(sim.mass()).toBeGreaterThan(20);
}, 20_000);

test('a glider travels without changing size', () => {
  const sim = new LeniaSim(2, { ...defaultLeniaRules(), count: 1 });
  run(sim, 100);
  const [mass, cells] = [sim.mass(), sim.cells.slice()];
  run(sim, 60);
  expect(Math.abs(sim.mass() - mass) / mass).toBeLessThan(0.05);
  expect(sim.cells.reduce((a, v, i) => a + Math.abs(v - cells[i]!), 0) / mass).toBeGreaterThan(0.5);
});

test('clusters hold together across the wrapping edge', () => {
  const sim = new ParticleSim(1, { species: 1, matrix: [0], count: 12, reach: 60, friction: 0.1, force: 0.1, width: 300, height: 300 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    sim.x[i] = (Math.cos(a) * 24 + 300) % 300;
    sim.y[i] = 150 + Math.sin(a) * 24;
  }
  const [ring, ...rest] = findClusters(sim, 6);
  expect(rest).toHaveLength(0);
  expect(ring!.members).toHaveLength(12);
  expect(ring!.hollow).toBeGreaterThan(0.95);
  expect(Math.min(ring!.x, 300 - ring!.x)).toBeLessThan(1);
});

test('the watcher notices two clumps merging', () => {
  const sim = new ParticleSim(1, { species: 1, matrix: [0], count: 40, reach: 60, friction: 0.1, force: 0.1, width: 600, height: 400 });
  const place = (gap: number) => {
    for (let i = 0; i < 40; i++) {
      sim.x[i] = 200 + (i % 5) * 6 + (i < 20 ? 0 : gap);
      sim.y[i] = 200 + Math.floor((i % 20) / 5) * 6;
    }
  };
  const watcher = new ParticleWatcher();
  place(120);
  watcher.look(sim, ['Blue']);
  place(32);
  expect(watcher.look(sim, ['Blue']).map((m) => m.text).join()).toContain('Two clumps just merged into one of 40');
});

test('breeding universes improves the average and repeats from a seed', () => {
  const breed = () => {
    const b = new UniverseBreeder(1, 3, 'crawl');
    run(b, LIFETIME * 5);
    return b;
  };
  const a = breed();
  expect(a.history).toHaveLength(5);
  expect(a.history[4]!.average).toBeGreaterThan(a.history[0]!.average * 1.5);
  expect(breed().history).toEqual(a.history);
  // Any dish on the wall can be opened, saved, and shared.
  const s: Specimen = { mode: 'particles', name: 'bred', seed: a.population[3]!.seed, rules: enlarge(a.population[3]!.rules) };
  expect(decodeSpecimen(encodeSpecimen(s))).toEqual(s);
}, 60_000);

test('a brain with no connections goes straight at half power', () => {
  expect(think(new Float32Array(BRAIN_GENES), 0, new Float32Array(SENSES).fill(1), 0)).toEqual([0, 0.5]);
});

test('brains bred on changing courses learn to reach the food', () => {
  const sim = new GeneticsSim(4, { ...defaultGeneticsRules(), ...GENETICS_PRESETS['Unseen mazes']!.rules });
  sim.skip(50);
  const mean = (from: number, to: number) => sim.history.slice(from, to).reduce((a, r) => a + r.arrived, 0) / (to - from);
  expect(mean(40, 50)).toBeGreaterThan(mean(0, 10) + 0.15);
}, 20_000);

test('hunters eat only grazers, and both sides last', () => {
  const sim = new EvolutionSim(4, { ...defaultEvolutionRules(), ...EVOLUTION_PRESETS['Arms race']!.rules });
  let [hunters, grazers] = [0, 0];
  for (let k = 0; k < 20; k++) {
    run(sim, 200);
    const h = sim.hunter.subarray(0, sim.n).reduce((a, b) => a + b, 0);
    hunters += Number(h > 0);
    grazers += Number(sim.n - h > 0);
  }
  expect(sim.eaten).toBeGreaterThan(50);
  expect(hunters).toBeGreaterThan(15);
  expect(grazers).toBeGreaterThan(15);
  // The tree accounts for everyone alive, and nobody changes sides.
  expect(sim.tree.reduce((a, s) => a + s.count, 0)).toBe(sim.n);
  for (let i = 0; i < sim.n; i++) expect(sim.tree[sim.species[i]!]!.hunter).toBe(sim.hunter[i] === 1);
}, 20_000);

test('a steered organism goes where it is told', () => {
  const sim = new EvolutionSim(4, { ...defaultEvolutionRules(), founders: 2, food: 5 });
  sim.pilot = { id: sim.id[0]!, angle: 0 };
  sim.x[0] = 200;
  run(sim, 40);
  expect(sim.x[sim.indexOf(sim.pilot.id)]!).toBeGreaterThan(220);
});

test.each(CREATURE_PRESETS.map((p) => [p.name, p] as const))('creatures in %s improve, and champions replay exactly', (_, p) => {
  const rules = { ...defaultCreatureRules(), population: 40, ...p.rules };
  const sim = new CreatureSim(3, rules);
  sim.skip(20);
  expect(sim.history[19]!.best).toBeGreaterThan(sim.history[0]!.best * 1.3);
  const race = new CreatureSim(1, rules);
  race.line([sim.champions[0]!, sim.champions[19]!]);
  while (race.clock < rules.life) race.move();
  expect(race.score(0)).toBeCloseTo(sim.history[0]!.best, 5);
  expect(race.score(1)).toBeCloseTo(sim.history[19]!.best, 5);
}, 30_000);

test('a creature in midair cannot push itself sideways', () => {
  const sim = new CreatureSim(2, { ...defaultCreatureRules(), population: 10, gravity: 0 });
  sim.y = sim.y.map((v) => v + 5000);
  while (sim.clock < SETTLE + 300) sim.move();
  for (let c = 0; c < sim.n; c++) expect(sim.score(c)).toBeLessThan(0.1);
});

test.each(SLIME_PRESETS.map((p) => [p.name, p] as const))('slime preset %s forms roads, not mush', (_, p) => {
  const sim = new SlimeSim(p.seed, { ...defaultSlimeRules(), ...p.rules });
  run(sim, 700);
  expect(sim.coverage()).toBeGreaterThan(0.05);
  expect(sim.coverage()).toBeLessThan(0.6);
  expect(sim.x.every((x) => x >= 0 && x < sim.rules.width)).toBe(true);
}, 20_000);

test('the pattern map agrees with itself and lives only in the crescent', () => {
  const { feed, kill } = ChemistryMap.recipe(0.3, 0.8);
  expect(ChemistryMap.place(feed, kill).x).toBeCloseTo(0.3);
  expect(ChemistryMap.place(feed, kill).y).toBeCloseTo(0.8);
  const map = new ChemistryMap(1);
  for (let i = 0; i < 3000; i++) map.react();
  const near = (x: number, y: number) => {
    let sum = 0;
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) sum += map.v[Math.round(y * 209 + dy) * 340 + Math.round(x * 339 + dx)]! / 169;
    return sum;
  };
  const coral = ChemistryMap.place(0.0545, 0.062);
  expect(near(coral.x, coral.y)).toBeGreaterThan(0.05);
  expect(near(0.95, 0.9)).toBeLessThan(0.001);
}, 20_000);

test('new screens and made puzzles travel in links', () => {
  const all: Specimen[] = [
    { mode: 'slime', name: 's', seed: 5, rules: defaultSlimeRules() },
    { mode: 'creatures', name: 'w', seed: 6, rules: defaultCreatureRules() },
    { mode: 'chemistry', name: 'a', seed: 1, rules: defaultChemistryRules() },
    { mode: 'lenia', name: 'b', seed: 2, rules: defaultLeniaRules() },
    { mode: 'genetics', name: 'c', seed: 3, rules: { ...defaultGeneticsRules(), mind: 'brain', shuffle: true } },
    { mode: 'evolution', name: 'd', seed: 4, rules: { ...defaultEvolutionRules(), hunters: 9 } },
  ];
  for (const s of all) expect(decodeSpecimen(encodeSpecimen(s))).toEqual(s);
  const puzzle = { species: 2, matrix: [0.3, -1, 0.7, 0], hidden: [1, 2], seed: 77 };
  expect(decodePuzzle(encodePuzzle(puzzle, 'Für Zoë 🧫'))).toEqual({ ...puzzle, title: 'Für Zoë 🧫' });
  for (const bad of ['', '%%', 'AAAA', 'x'.repeat(2000), encodePuzzle({ ...puzzle, matrix: [1] }, ''), encodePuzzle({ ...puzzle, hidden: [] }, '')]) expect(decodePuzzle(bad)).toBeNull();
});

test('links from before brains and hunters still open', () => {
  const { mind: _m, shuffle: _s, ...oldGenetics } = defaultGeneticsRules();
  const { hunters: _h, ...oldEvolution } = defaultEvolutionRules();
  const open = (mode: string, rules: object) => decodeSpecimen(encodeSpecimen({ mode, name: 'old', seed: 1, rules } as unknown as Specimen))?.rules;
  expect(open('genetics', oldGenetics)).toEqual(defaultGeneticsRules());
  expect(open('evolution', oldEvolution)).toEqual(defaultEvolutionRules());
});
