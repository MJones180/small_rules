import { expect, test } from 'vitest';
import automata from '../src/sim/automata.ts?raw';
import brain from '../src/sim/brain.ts?raw';
import creatures from '../src/sim/creatures.ts?raw';
import slime from '../src/sim/slime.ts?raw';
import epidemic from '../src/sim/epidemic.ts?raw';
import gravity from '../src/sim/gravity.ts?raw';
import orbit from '../src/sim/orbit.ts?raw';
import flock from '../src/sim/flock.ts?raw';
import rulebook from '../src/sim/rulebook.ts?raw';
import recipe from '../src/sim/recipe.ts?raw';
import lamps from '../src/sim/lamps.ts?raw';
import sand from '../src/sim/sand.ts?raw';
import chemistry from '../src/sim/chemistry.ts?raw';
import lenia from '../src/sim/lenia.ts?raw';
import universe from '../src/sim/universe.ts?raw';
import evolution from '../src/sim/evolution.ts?raw';
import fingerprint from '../src/sim/fingerprint.ts?raw';
import genetics from '../src/sim/genetics.ts?raw';
import particles from '../src/sim/particles.ts?raw';
import rng from '../src/sim/rng.ts?raw';
import app from '../src/app.ts?raw';
import { cutSource, SNIPPETS, type SnippetId } from '../src/explain/snippets';
import { defaultGeneticsRules } from '../src/sim/genetics';
import { defaultParticleRules } from '../src/sim/particles';
import { decodeSpecimen, encodeSpecimen, type Specimen } from '../src/store/codec';
import { checkLook, DEFAULT_LOOKS, SHAPES, speciesNames } from '../src/store/look';

test('looks travel with a specimen', () => {
  const look = structuredClone(DEFAULT_LOOKS.particles);
  look.species[1] = { color: '#123456', shape: 'star' };
  const all: Specimen[] = [
    { mode: 'particles', name: 'a', seed: 1, rules: defaultParticleRules(), look },
    { mode: 'genetics', name: 'b', seed: 2, rules: { ...defaultGeneticsRules(), walls: [{ x: 100, y: 0, w: 10, h: 50 }] }, look: { ...DEFAULT_LOOKS.genetics, body: 'hexagon' } },
  ];
  for (const s of all) expect(decodeSpecimen(encodeSpecimen(s))).toEqual(s);
});

test('unsafe looks fall back to the defaults', () => {
  const bad = { species: [{ color: 'red"/><script>', shape: 'skull' }], background: 'url(x)', size: 900, glow: 'yes' };
  expect(checkLook('particles', bad)).toEqual({ ...DEFAULT_LOOKS.particles, size: 2.5 });
  expect(checkLook('evolution', null)).toEqual(DEFAULT_LOOKS.evolution);
});

test('species names stay distinct', () => {
  expect(speciesNames(DEFAULT_LOOKS.particles)).toEqual(['Blue', 'Coral', 'Green', 'Amber', 'Violet', 'Rose']);
  const same = { ...DEFAULT_LOOKS.particles, species: SHAPES.slice(0, 6).map((shape, i) => ({ color: '#ff0000', shape: i < 2 ? ('circle' as const) : shape })) };
  expect(new Set(speciesNames(same)).size).toBe(6);
});

test('genetics links with unknown options are refused', () => {
  const s = { mode: 'genetics', name: 'a', seed: 1, rules: { ...defaultGeneticsRules(), selection: 'magic' } };
  expect(decodeSpecimen(encodeSpecimen(s as unknown as Specimen))).toBeNull();
});

test('every code sample still matches its source', () => {
  const files: Record<string, string> = {
    'src/sim/rulebook.ts': rulebook, 'src/sim/recipe.ts': recipe, 'src/sim/lamps.ts': lamps, 'src/sim/epidemic.ts': epidemic, 'src/sim/flock.ts': flock, 'src/sim/gravity.ts': gravity, 'src/sim/orbit.ts': orbit, 'src/sim/sand.ts': sand, 'src/sim/creatures.ts': creatures, 'src/sim/slime.ts': slime, 'src/sim/brain.ts': brain, 'src/sim/chemistry.ts': chemistry, 'src/sim/lenia.ts': lenia, 'src/sim/universe.ts': universe,
    'src/sim/automata.ts': automata, 'src/sim/evolution.ts': evolution, 'src/sim/fingerprint.ts': fingerprint, 'src/sim/genetics.ts': genetics,
    'src/sim/particles.ts': particles, 'src/sim/rng.ts': rng, 'src/app.ts': app,
  };
  for (const id of Object.keys(SNIPPETS) as SnippetId[]) {
    const lines = cutSource(files[SNIPPETS[id].file]!, id).split('\n').length;
    expect(lines, id).toBeGreaterThan(1);
    expect(lines, id).toBeLessThan(40);
  }
});
