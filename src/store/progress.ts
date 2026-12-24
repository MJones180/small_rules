import type { JourneyStep } from '../modes/journey';
import type { PuzzleKind } from '../modes/mode';
import { storage } from './storage';

export const dateKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = (): string => dateKey(new Date());
/** A real date that has already begun. Tomorrow's puzzle stays a secret. */
export const isPastDate = (key: string): boolean => /^20\d\d-\d\d-\d\d$/.test(key) && !Number.isNaN(Date.parse(key)) && key <= today();
export const longDate = (key: string): string => new Date(`${key}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

/** How far back the calendar goes. */
export const FIRST_DAY = '2026-01-01';

/** Where each kind of puzzle keeps what has been solved. */
const KINDS: PuzzleKind[] = ['puzzle', 'rulebook', 'recipe', 'lamps'];
export const PUZZLE_STORE: Record<PuzzleKind, string> = { puzzle: 'puzzles', rulebook: 'rulebook', recipe: 'recipe', lamps: 'lamps' };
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
/** Days whose puzzle was solved while it was new. Catching up later is allowed, but it does not mend a streak. */
export const daysKept = (): Set<string> => new Set(KINDS.flatMap((kind) => {
  const saved = storage.get(PUZZLE_STORE[kind]) as Record<string, { late?: boolean } | null> | null;
  return solvedKeys(kind).filter((k) => /^20\d\d-/.test(k) && !saved![k]?.late);
}));
export const streak = (): number => streakOf(daysKept(), new Date());

const listOf = (key: string): string[] => {
  const v = storage.get(key);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
};
export const lessonsDone = (): string[] => listOf('lessons');
/** Lamplighter used to be a game with stars. Levels won back then still count, and restoring an old backup brings them along. */
export function keepOldWins(): void {
  const best = (storage.get('games') as { best?: Record<string, unknown> } | null)?.best;
  if (!best || typeof best !== 'object') return;
  const now = (storage.get('lamps') ?? {}) as Record<string, unknown>;
  const old = Object.entries(best).flatMap(([k, stars]) => (/^lamps-[1-7]$/.test(k) && !now[k.replace('lamps', 'level')] ? [[k.replace('lamps', 'level'), { checks: 1, hints: stars === 1 ? 1 : 0 }]] : []));
  if (old.length) storage.set('lamps', { ...now, ...Object.fromEntries(old) });
}
/** Remember that a step with nothing to win has been tried. */
export const markTried = (id: string): void => void storage.set('journey', [...new Set([...listOf('journey'), id])]);

/** A test for whether a step is done, read once from everything saved. It counts wins from before the journey was started. */
export function doneSteps(): (s: JourneyStep) => boolean {
  const [lessons, tried] = [new Set(lessonsDone()), new Set(listOf('journey'))];
  const daily = KINDS.some((k) => solvedKeys(k).some((d) => /^20\d\d-/.test(d)));
  return ({ id, task }) => {
    if ('lesson' in task) return lessons.has(task.lesson);
    if ('puzzle' in task) return solvedKeys(task.puzzle).includes(`level-${task.level}`);
    if ('daily' in task) return daily;
    return tried.has(id);
  };
}
