/** How long upcoming daily puzzles take to generate, and whether each one is sound. */
import { dailyPuzzle, screen } from '../src/sim/puzzle';
const start = Date.parse(process.argv[2] ?? '2026-12-22');
for (let d = 0; d < 7; d++) {
  const date = new Date(start + d * 864e5).toISOString().slice(0, 10);
  const t = performance.now();
  const p = dailyPuzzle(date);
  console.log(date, `${((performance.now() - t) / 1000).toFixed(1)}s`, `${p.species} species, ${p.hidden.length} hidden`, screen(p));
}
