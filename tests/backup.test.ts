import { expect, test, vi } from 'vitest';
import { mergeBackup } from '../src/store/backup';
import { dateKey, daysKept, keepOldWins, streakOf } from '../src/store/progress';
import { DIFFICULTIES, dailyDraft } from '../src/sim/puzzle';

test('restoring a backup only ever adds', () => {
  const mine = { games: { best: { 'herd-1': 3, 'fire-1': 1 }, last: 'herd-1' }, puzzles: { 'level-1': { best: 90, trials: 2, hints: 0 } }, lessons: ['cell'], gallery: [{ id: 'a' }], lineage: { steps: 900, bodies: 3 }, theme: 'dark' };
  const theirs = { games: { best: { 'herd-1': 1, 'fire-1': 2, 'lamps-1': 3 } }, puzzles: { 'level-1': { best: 99, trials: 1, hints: 4 }, 'level-2': { best: 88, trials: 1, hints: 0 } }, lessons: ['settle', 'cell', 7], gallery: [{ id: 'a' }, { id: 'b' }, 'junk'], lineage: { steps: 10, bodies: 1 }, theme: 'light' };
  const out = mergeBackup(mine, theirs) as typeof mine;
  expect(out.games).toEqual({ best: { 'herd-1': 3, 'fire-1': 2, 'lamps-1': 3 }, last: 'herd-1' });
  expect(out.puzzles).toEqual({ 'level-1': mine.puzzles['level-1'], 'level-2': theirs.puzzles['level-2'] });
  expect([...out.lessons].sort()).toEqual(['cell', 'settle']);
  expect(out.gallery).toEqual([{ id: 'a' }, { id: 'b' }]);
  expect(out.lineage).toEqual(mine.lineage);
  expect(out.theme).toBe('light');
  expect(mergeBackup(mine, {})).toMatchObject({ games: mine.games, puzzles: mine.puzzles, gallery: mine.gallery });
  expect(() => mergeBackup({}, { games: 'x', puzzles: [1], gallery: 5 })).not.toThrow();
});

test('streaks survive until the end of the next day', () => {
  const now = new Date(2026, 2, 1, 9);
  const days = (...back: number[]) => new Set(back.map((n) => dateKey(new Date(2026, 2, 1 - n))));
  expect(streakOf(days(0, 1, 2), now)).toBe(3);
  expect(streakOf(days(1, 2), now)).toBe(2);
  expect(streakOf(days(2, 3), now)).toBe(0);
  expect(streakOf(new Set(), now)).toBe(0);
});

test('every date gives each kind its own valid daily puzzle', () => {
  for (let d = 1; d <= 28; d++) {
    const date = `2027-02-${String(d).padStart(2, '0')}`;
    const [a, b] = [dailyDraft('rulebook', date), dailyDraft('recipe', date)];
    for (const x of [a, b]) {
      expect(DIFFICULTIES).toContain(x.difficulty);
      expect(x.seed).toBeGreaterThan(0);
      expect(x.seed).toBeLessThan(100_000);
    }
    expect(a.seed).not.toBe(b.seed);
    expect(dailyDraft('recipe', date)).toEqual(b);
  }
});

test('levels won when Lamplighter was a game still count, once', () => {
  const kept = new Map<string, string>([['petri.games', JSON.stringify({ best: { 'lamps-1': 3, 'lamps-2': 1, 'lamps-9': 3, 'herd-1': 3 } })], ['petri.lamps', JSON.stringify({ 'level-1': { checks: 4, hints: 0 } })]]);
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
  keepOldWins();
  keepOldWins();
  expect(JSON.parse(kept.get('petri.lamps')!)).toEqual({ 'level-1': { checks: 4, hints: 0 }, 'level-2': { checks: 1, hints: 1 } });
  vi.unstubAllGlobals();
});

test('a daily puzzle solved late does not count toward the streak', () => {
  const kept = new Map<string, string>([['petri.rulebook', JSON.stringify({ '2026-03-01': { checks: 1, hints: 0 }, '2026-02-28': { checks: 1, hints: 0, late: true }, 'level-1': { checks: 1, hints: 0 } })], ['petri.lamps', JSON.stringify({ '2026-02-27': { checks: 1, hints: 0 } })]]);
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
  expect([...daysKept()].sort()).toEqual(['2026-02-27', '2026-03-01']);
  vi.unstubAllGlobals();
  const day = (checks: number, late?: true) => ({ rulebook: { '2026-03-01': { checks, hints: 0, ...(late && { late }) } } });
  const merged = (a: object, b: object) => (mergeBackup(a as never, b as never).rulebook as Record<string, unknown>)['2026-03-01'];
  expect(merged(day(5), day(1, true))).toEqual({ checks: 1, hints: 0 });
  expect(merged(day(5, true), day(1, true))).toEqual({ checks: 1, hints: 0, late: true });
});
