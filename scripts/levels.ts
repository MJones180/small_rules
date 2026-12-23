/**
 * Search for campaign levels. Prints screened candidates with how often random
 * guesses at the hidden values pass. `npm run levels` searches every level at once.
 */
import { spawn } from 'node:child_process';
import { draftPuzzle, scoreGuess, screen, targetFingerprint, PASS } from '../src/sim/puzzle';
import { Rng } from '../src/sim/rng';

const PLAN = [[2, 1], [2, 1], [2, 1], [2, 2], [2, 3], [3, 2], [3, 3], [3, 5], [3, 6], [3, 7]] as const;
const BUDGET = 45_000;
const arg = process.argv[2];
if (arg) {
  const level = Number(arg);
  const [S, H] = PLAN[level - 1]!;
  const rng = new Rng(7000 + level * 31);
  const end = performance.now() + BUDGET;
  while (performance.now() < end) {
    const p = draftPuzzle(rng, S, H);
    if (screen(p) !== 'ok') continue;
    const target = targetFingerprint(p);
    let lucky = 0;
    for (let k = 0; k < 8; k++) {
      const g = p.matrix.map((v, i) => (p.hidden.includes(i) ? Math.round(rng.range(-1, 1) * 10) / 10 : v));
      if (scoreGuess(p, target, g, [50 + k]).total >= PASS) lucky++;
    }
    const f = target;
    console.log(`L${level} lucky ${lucky}/8 speed ${(f.speed.reduce((a, b) => a + b) / S).toFixed(2)} clump ${f.clusters[1]!.toFixed(2)} loners ${f.clusters[2]!.toFixed(2)} ${JSON.stringify(p)}`);
  }
} else {
  const queue = PLAN.map((_, i) => i + 1);
  const worker = async () => {
    for (let l = queue.shift(); l; l = queue.shift()) {
      await new Promise((done) => spawn('npx', ['vite-node', 'scripts/levels.ts', String(l)], { stdio: 'inherit' }).on('close', done));
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
}
