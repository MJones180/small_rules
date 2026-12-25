import { expect, test } from 'vitest';
import { CHEMISTRY_PRESETS } from '../src/modes/chemistry';
import { LENIA_PRESETS } from '../src/modes/lenia';
import { BRAIN_GENES, SENSES, think } from '../src/sim/brain';
import { ChemistryMap } from '../src/sim/chemistry-map';
import { CREATURE_PRESETS } from '../src/modes/creatures';
import { Rng } from '../src/sim/rng';
import { ABOUT } from '../src/modes/about';
import { AUTOMATA_PRESETS, AutomataSim } from '../src/sim/automata';
import { GROUPS } from '../src/ui/overview';
import { defaultEpidemicRules, EpidemicSim } from '../src/sim/epidemic';
import { defaultGravityRules } from '../src/sim/gravity';
import { defaultFlockRules, FlockSim } from '../src/sim/flock';
import { defaultSandRules, M, MATERIALS, SandSim } from '../src/sim/sand';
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
import { decodePuzzle, decodeSpecimen, encodePuzzle, encodeSpecimen, linkFor, packCells, type Specimen } from '../src/store/codec';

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
    { mode: 'epidemic', name: 'e', seed: 9, rules: { ...defaultEpidemicRules(), towns: 3, home: 0.4 } },
    { mode: 'gravity', name: 'h', seed: 10, rules: { ...defaultGravityRules(), scene: 'suns', merge: false } },
    { mode: 'flock', name: 'f', seed: 7, rules: defaultFlockRules() },
    { mode: 'sand', name: 'g', seed: 8, rules: defaultSandRules(), cells: packCells(new SandSim(8).cells, 4) },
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

test('sand is never created or destroyed, and settles into even slopes', () => {
  const sim = new SandSim(5, { ...defaultSandRules(), scene: 'empty' });
  sim.paint(120, 40, 14, M.sand);
  const before = sim.count()[M.sand]!;
  run(sim, 500);
  expect(before).toBeGreaterThan(100);
  expect(sim.count()[M.sand]).toBe(before);
  const { width: w, height: h } = sim.rules;
  const top = Array.from({ length: w }, (_, x) => {
    for (let y = 0; y < h; y++) if (sim.cells[y * w + x] !== M.air) return y;
    return h;
  });
  for (let x = 1; x < w; x++) expect(Math.abs(top[x]! - top[x - 1]!)).toBeLessThanOrEqual(1);
});

test('oil floats on water, and water returns after boiling', () => {
  const box = new Uint8Array(240 * 148).fill(M.stone);
  for (let y = 60; y < 100; y++) for (let x = 100; x < 140; x++) box[y * 240 + x] = y < 70 ? M.water : y < 80 ? M.oil : M.air;
  const sim = new SandSim(1);
  sim.reset(1, defaultSandRules(), box);
  run(sim, 900);
  const depth = (m: number) => {
    const rows = [...sim.cells].flatMap((c, i) => (c === m ? [Math.floor(i / 240)] : []));
    return rows.reduce((a, b) => a + b, 0) / rows.length;
  };
  expect(depth(M.oil)).toBeLessThan(depth(M.water) - 5);
  sim.reset(1, defaultSandRules(), box.map((c) => (c === M.water ? M.steam : c === M.oil ? M.air : c)));
  run(sim, 400);
  expect(sim.count()[M.water]).toBe(400);
});

test('the fuse burns through every shelf', () => {
  const sim = new SandSim(3, { ...defaultSandRules(), scene: 'fuse' });
  const before = sim.count()[M.powder]!;
  run(sim, 3000);
  expect(sim.count()[M.powder]! / before).toBeLessThan(0.1);
});

test('birds agree when steady and disagree when shaky', () => {
  const order = (noise: number) => {
    const sim = new FlockSim(2, { ...defaultFlockRules(), noise });
    run(sim, 1000);
    return sim.order();
  };
  expect(order(0.05)).toBeGreaterThan(0.9);
  expect(order(0.7)).toBeLessThan(0.25);
});

test('every screen is introduced, with something to try by hand', () => {
  for (const a of Object.values(ABOUT)) expect(a.what && a.see && a.tries.length).toBeTruthy();
  expect(GROUPS.flatMap((g) => g.screens).sort()).toEqual(Object.keys(ABOUT).sort());
});

test('a drawing too detailed for a link is left out, and an impossible one is refused', () => {
  const dice = new Rng(5);
  const noisy = new Uint8Array(240 * 148).map(() => dice.int(MATERIALS.length));
  const s: Specimen = { mode: 'sand', name: 'n', seed: 1, rules: defaultSandRules(), cells: packCells(noisy, 4) };
  const { hash, trimmed } = linkFor(s);
  expect(trimmed).toBe(true);
  expect(decodeSpecimen(hash.slice(2))).toEqual({ mode: 'sand', name: 'n', seed: 1, rules: defaultSandRules() });
  const odd = { ...s, cells: packCells(new Uint8Array(240 * 148).fill(15), 4) };
  expect(linkFor(odd).hash.length).toBeLessThan(400);
  expect(decodeSpecimen(encodeSpecimen(odd))).not.toHaveProperty('cells');
});

test('links stay short: no thumbnail, and a drawing squeezed small', () => {
  const sim = new SandSim(3, { ...defaultSandRules(), scene: 'volcano' });
  for (let i = 0; i < 300; i++) sim.step();
  const s: Specimen = { mode: 'sand', name: 'Mine', seed: 3, rules: { ...defaultSandRules(), scene: 'volcano' }, cells: packCells(sim.cells, 4) };
  const { hash, trimmed } = linkFor({ ...s, id: 'x', saved: 1, thumb: 'data:image/jpeg;base64,'.padEnd(30000, 'A') } as Specimen);
  expect(trimmed).toBe(false);
  expect(hash.length).toBeLessThan(3000);
  expect(decodeSpecimen(hash.slice(2))).toEqual(s);
  // A link that lost its end is refused, not drawn wrong.
  expect(decodeSpecimen(hash.slice(2, -40))).toBeNull();
  const rules = AUTOMATA_PRESETS['Game of Life']!.make();
  const life: Specimen = { mode: 'automata', name: 'Soup', seed: 2, rules, cells: packCells(new AutomataSim(2, rules).cells) };
  const soup = linkFor(life);
  expect(soup.trimmed).toBe(false);
  expect(decodeSpecimen(soup.hash.slice(2))).toEqual(life);
});

test('an outbreak peaks and ends, and each measure does what its preset says', () => {
  const mean = (patch: object) => {
    const runs = [1, 2, 3, 4].map((seed) => {
      const sim = new EpidemicSim(seed, { ...defaultEpidemicRules(), ...patch });
      while (sim.counts[1] && sim.steps < 8000) sim.step();
      return sim.stats();
    });
    const of = (k: string) => runs.reduce((s, r) => s + r[k]!, 0) / runs.length;
    return { peak: of('peak'), ever: of('ever'), left: of('ill') };
  };
  const free = mean({});
  expect(free.left).toBe(0);
  expect(free.ever).toBeGreaterThan(0.7);
  expect(free.ever).toBeLessThan(1);
  expect(mean({ home: 0.7 }).peak).toBeLessThan(free.peak * 0.65);
  // Half are vaccinated, and most of the other half is spared too.
  expect(mean({ vaccinated: 0.5 }).ever).toBeLessThan(0.3);
  expect(mean({ isolate: 0.8 }).ever).toBeLessThan(free.ever / 3);
  // With no travel, the first town is the only one that suffers.
  expect(mean({ catching: 0.01, towns: 3, travel: 0 }).ever).toBeLessThan(1 / 9 + 0.01);
  expect(mean({ immunity: 700 }).left).toBeGreaterThan(0);
}, 20_000);
