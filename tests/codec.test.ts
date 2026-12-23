import { expect, test } from 'vitest';
import { AUTOMATA_PRESETS, AutomataSim } from '../src/sim/automata';
import { defaultEvolutionRules } from '../src/sim/evolution';
import { defaultParticleRules } from '../src/sim/particles';
import { decodeSpecimen, encodeSpecimen, MAX_LINK, packCells, unpackCells, type Specimen } from '../src/store/codec';

const particles: Specimen = { mode: 'particles', name: 'Été 🦠', seed: 12, rules: defaultParticleRules() };
const encodeAny = (v: unknown) => encodeSpecimen(v as Specimen);

test('specimens survive the round trip', () => {
  const life = AUTOMATA_PRESETS['Game of Life']!.make();
  const cells = packCells(new AutomataSim(1, life).cells);
  const all: Specimen[] = [
    particles,
    { mode: 'automata', name: 'x', seed: 1, rules: life, cells },
    { mode: 'evolution', name: 'y', seed: 2, rules: defaultEvolutionRules() },
  ];
  for (const s of all) expect(decodeSpecimen(encodeSpecimen(s))).toEqual(s);
});

test('out-of-range numbers are clamped', () => {
  const out = decodeSpecimen(encodeAny({ ...particles, rules: { ...particles.rules, count: 1e9, reach: -5 } }));
  expect(out?.rules).toMatchObject({ count: 2500, reach: 20 });
});

test.each([
  ['garbage', '%%%'],
  ['not json', btoa('hello')],
  ['oversized', 'A'.repeat(MAX_LINK + 1)],
  ['unknown mode', encodeAny({ ...particles, mode: 'evil' })],
  ['wrong matrix size', encodeAny({ ...particles, rules: { ...particles.rules, matrix: [1] } })],
  ['text for a number', encodeAny({ ...particles, seed: '1' })],
  ['missing rules', encodeAny({ mode: 'particles', name: 'a', seed: 1 })],
])('rejects %s', (_, code) => expect(decodeSpecimen(code)).toBeNull());

test('rejects automata rules that name missing states or unsafe colors', () => {
  const rules = AUTOMATA_PRESETS['Game of Life']!.make();
  const base = { mode: 'automata', name: 'a', seed: 1 };
  expect(decodeSpecimen(encodeAny({ ...base, rules: { ...rules, rules: [{ from: 0, to: 5, chance: 1 }] } }))).toBeNull();
  const states = [{ ...rules.states[0], color: 'red;background:url(x)' }, rules.states[1]];
  expect(decodeSpecimen(encodeAny({ ...base, rules: { ...rules, states } }))).toBeNull();
});

test('unknown fields are dropped', () => {
  expect(decodeSpecimen(encodeAny({ ...particles, extra: 1 }))).not.toHaveProperty('extra');
});

test('cell patterns pack and reject the wrong size', () => {
  const cells = Uint8Array.from({ length: 500 }, (_, i) => (i > 100 ? 0 : i % 6));
  expect(unpackCells(packCells(cells), 500)).toEqual(cells);
  expect(unpackCells(packCells(cells), 499)).toBeNull();
  expect(unpackCells(packCells(cells), 501)).toBeNull();
});
