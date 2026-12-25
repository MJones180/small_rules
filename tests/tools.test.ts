import { beforeEach, expect, test, vi } from 'vitest';
import { presetList } from '../src/modes/preset-list';
import { History } from '../src/modes/mode';
import { SIMS } from '../src/ui/nav';
import { keepDrafts, readDraft } from '../src/store/drafts';
import { search } from '../src/ui/finder';
import { FLOCK_PRESETS } from '../src/modes/flock';
import { defaultFlockRules } from '../src/sim/flock';

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
});

test('undo and redo retrace the same states', () => {
  let now = { n: 0 };
  const history = new History(() => now);
  const set = (n: number) => {
    history.record(now, `k${n}`);
    now = { n };
  };
  set(1);
  set(2);
  const go = (to: { n: number } | undefined) => to && (now = to);
  go(history.undo());
  go(history.undo());
  expect(now.n).toBe(0);
  expect(history.undo()).toBeUndefined();
  go(history.redo());
  go(history.redo());
  expect(now.n).toBe(2);
  expect(history.redo()).toBeUndefined();
  go(history.undo());
  set(5);
  // A new change replaces the future that was undone.
  expect(history.undoneSize).toBe(0);
  go(history.undo());
  expect(now.n).toBe(1);
});

test('search needs every word and puts names first', () => {
  const items = [{ name: 'Reef', place: 'Chemistry', line: 'Grows like coral' }, { name: 'Coral', place: 'Chemistry' }, { name: 'Hawk', place: 'Flocks' }];
  const names = (q: string) => search(items, q).map((x) => x.name);
  expect(names('coral')).toEqual(['Coral', 'Reef']);
  expect(names('CHEM reef')).toEqual(['Reef']);
  expect(names('hawk chemistry')).toEqual([]);
  expect(names('  ')).toHaveLength(3);
});

test('search also looks through longer descriptions, last of all', () => {
  const items = [{ name: 'Moon trip', place: 'Gravity', more: 'Apollo 13 got home this way.' }, { name: 'Apollo', place: 'Test' }];
  const names = (q: string) => search(items, q).map((x) => x.name);
  expect(names('apollo')).toEqual(['Apollo', 'Moon trip']);
  // Only from the start of a word, or short words would match everything.
  expect(names('pollo')).toEqual(['Apollo']);
  expect(names('c++ (')).toEqual([]);
});

test('every simulation has presets to find', () => {
  const list = presetList();
  expect(new Set(list.map((p) => p.mode))).toEqual(new Set(SIMS));
  expect(list.every((p) => p.name && p.about)).toBe(true);
});

test('drafts come back, and damaged ones are ignored', () => {
  const rules = { ...defaultFlockRules(), ...FLOCK_PRESETS[1]!.rules };
  keepDrafts({ flock: { specimen: { mode: 'flock', name: 'Mine', seed: 9, rules } } });
  keepDrafts({ sand: { preset: 'Volcano' } });
  expect(readDraft('flock')).toMatchObject({ specimen: { name: 'Mine', seed: 9, rules } });
  expect(readDraft('sand')).toEqual({ preset: 'Volcano' });
  expect(readDraft('slime')).toBeNull();
  localStorage.setItem('petri.drafts', '{"flock":{"specimen":{"mode":"flock"}},"sand":null}');
  expect(readDraft('flock')).toBeNull();
  expect(readDraft('sand')).toBeNull();
  localStorage.setItem('petri.drafts', 'nonsense');
  expect(readDraft('flock')).toBeNull();
});
