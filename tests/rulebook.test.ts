import { expect, test } from 'vitest';
import { askable, bookName, draftBook, prove, RULEBOOK_LEVELS, simOf, type RulebookPuzzle } from '../src/sim/rulebook';

/** Every single wrong answer has to be caught, or the puzzle would have two solutions. */
function fair(p: RulebookPuzzle, name: string): void {
  const can = askable(p);
  for (const i of p.hidden) expect(can, `${name} entry ${i}`).toContain(i);
  expect(prove(p, p.book), name).toEqual({ solved: true, split: 0, match: 100 });
  for (const i of p.hidden) expect(prove(p, p.book.map((v, k) => (k === i ? !v : v))).solved, `${name} entry ${i}`).toBe(false);
  expect(prove(p, p.book.map((v, k) => (p.hidden.includes(k) ? false : v))).solved, `${name} left blank`).toBe(false);
}

test('every rulebook level has exactly one answer', () => {
  for (const l of RULEBOOK_LEVELS) {
    fair(l, l.title);
    // With few unknowns, try every combination.
    if (l.hidden.length > 6) continue;
    let answers = 0;
    for (let m = 0; m < 1 << l.hidden.length; m++) answers += Number(prove(l, l.book.map((v, k) => (l.hidden.includes(k) ? Boolean(m & (1 << l.hidden.indexOf(k))) : v))).solved);
    expect(answers, l.title).toBe(1);
  }
});

test('made rulebooks are fair, lively, and repeatable', () => {
  for (const count of [4, 7, 11]) for (let seed = 1; seed <= 25; seed++) {
    const p = draftBook(seed * 311, count);
    expect(p.hidden).toHaveLength(count);
    fair(p, bookName(p.book));
    expect(draftBook(seed * 311, count)).toEqual(p);
  }
});

test('the first level is the Game of Life', () => {
  const [first] = RULEBOOK_LEVELS;
  expect(bookName(first!.book)).toBe('B3/S23');
  const sim = simOf(first!);
  sim.cells.fill(0);
  for (const i of [27, 28, 29]) sim.cells[i] = 1;
  sim.step();
  expect([...sim.cells].flatMap((c, i) => (c ? [i] : []))).toEqual([2, 28, 54]);
});
