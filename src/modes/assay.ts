import type { Fingerprint, Match } from '../sim/fingerprint';
import type { Ingredient, RecipeMatch, RecipePuzzle } from '../sim/recipe';
import { DAILY_TRIES, candidate, type Puzzle, type Verdict } from '../sim/puzzle';
import type { Request } from './assay.worker';

type Unsent = Request extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never;
export interface Prepared {
  puzzle: Puzzle;
  target: Fingerprint;
}

/** One worker with promise-shaped requests. */
class Assistant {
  private worker = new Worker(new URL('./assay.worker.ts', import.meta.url), { type: 'module' });
  private waiting = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private nextId = 1;
  failed = false;

  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<{ id: number; result: unknown }>) => {
      this.waiting.get(data.id)?.resolve(data.result);
      this.waiting.delete(data.id);
    };
    this.worker.onerror = () => this.stop();
  }

  send<T>(request: Unsent): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.waiting.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.worker.postMessage({ ...request, id });
    });
  }

  stop(): void {
    this.failed = true;
    this.worker.terminate();
    for (const w of this.waiting.values()) w.reject(new Error('The scoring worker stopped.'));
    this.waiting.clear();
  }
}

let main: Assistant | null = null;
const assistant = (): Assistant => (main && !main.failed ? main : (main = new Assistant()));

export const prepare = (puzzle: Puzzle) => assistant().send<Prepared>({ type: 'prepare', puzzle });
/** Whether a puzzle can be won by the right answer and only by that. */
export const check = (puzzle: Puzzle) => assistant().send<Verdict>({ type: 'check', puzzle });
export const score = (p: Prepared, guess: number[]) => assistant().send<Match>({ type: 'score', puzzle: p.puzzle, target: p.target, guess });

export const draftRecipeFor = (seed: number, unknowns: number) => assistant().send<RecipePuzzle>({ type: 'draft-recipe', seed, unknowns });
export const scoreMix = (recipe: RecipePuzzle, mix: Record<Ingredient, number>) => assistant().send<RecipeMatch>({ type: 'score-recipe', recipe, mix });

/** Screen candidates on several workers at once, then take the earliest that passed. */
export async function prepareGrown(key: string): Promise<Prepared> {
  const crew = Array.from({ length: Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) }, () => new Assistant());
  let next = 0;
  let found = DAILY_TRIES - 1;
  try {
    await Promise.all(
      crew.map(async (a) => {
        // Keep going until every candidate before the best so far has been checked.
        for (let n = next++; n < found; n = next++) {
          if ((await a.send<Verdict>({ type: 'screen', date: key, n })) === 'ok') found = Math.min(found, n);
        }
      }),
    );
  } finally {
    for (const a of crew) a.stop();
  }
  return prepare(candidate(key, found));
}
