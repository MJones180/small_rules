import type { PuzzleKind } from '../modes/mode';
import { storage } from './storage';

export const dateKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = (): string => dateKey(new Date());
/** A real date that has already begun. Tomorrow's puzzle stays a secret. */
export const isPastDate = (key: string): boolean => /^20\d\d-\d\d-\d\d$/.test(key) && !Number.isNaN(Date.parse(key)) && key <= today();
export const longDate = (key: string): string => new Date(`${key}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

/** Where each kind of puzzle keeps what has been solved. */
export const PUZZLE_STORE: Record<PuzzleKind, string> = { puzzle: 'puzzles', rulebook: 'rulebook', recipe: 'recipe' };
export function solvedKeys(kind: PuzzleKind): string[] {
  const saved = storage.get(PUZZLE_STORE[kind]);
  return saved && typeof saved === 'object' ? Object.keys(saved) : [];
}
export const levelsSolved = (kind: PuzzleKind): number => solvedKeys(kind).filter((k) => k.startsWith('level-')).length;
export const solvedToday = (kind: PuzzleKind): boolean => solvedKeys(kind).includes(today());

/** Days in a row with at least one daily puzzle solved. Today only counts once it is done, but does not break the run before that. */
export function streakOf(days: ReadonlySet<string>, now: Date): number {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  if (!days.has(dateKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  for (; days.has(dateKey(d)); d.setDate(d.getDate() - 1)) n++;
  return n;
}
export const streak = (): number => streakOf(new Set((['puzzle', 'rulebook', 'recipe'] as const).flatMap(solvedKeys).filter((k) => /^20\d\d-/.test(k))), new Date());
