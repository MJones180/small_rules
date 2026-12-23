import type { Fingerprint } from '../sim/fingerprint';
import { dailyCandidate, scoreGuess, screen, targetFingerprint, type Puzzle } from '../sim/puzzle';

/** Runs hidden dishes off the main thread so the visible ones never stutter. */
export type Request =
  | { id: number; type: 'prepare'; puzzle: Puzzle }
  | { id: number; type: 'check'; puzzle: Puzzle }
  | { id: number; type: 'screen'; date: string; n: number }
  | { id: number; type: 'score'; puzzle: Puzzle; target: Fingerprint; guess: number[] };

self.onmessage = ({ data }: MessageEvent<Request>) => {
  if (data.type === 'score') {
    self.postMessage({ id: data.id, result: scoreGuess(data.puzzle, data.target, data.guess) });
    return;
  }
  if (data.type === 'screen') {
    self.postMessage({ id: data.id, result: screen(dailyCandidate(data.date, data.n)) });
    return;
  }
  if (data.type === 'check') {
    self.postMessage({ id: data.id, result: screen(data.puzzle) });
    return;
  }
  self.postMessage({ id: data.id, result: { puzzle: data.puzzle, target: targetFingerprint(data.puzzle) } });
};
