import { expect, test } from 'vitest';
import { PREVIEW, RACE_STARS } from '../src/modes/plays';
import { RACE_LEVELS, RaceGame, RACES, START_COINS } from '../src/sim/games/race';
import { Rng } from '../src/sim/rng';

test.each(RACE_LEVELS.map((l) => [l.name, l] as const))('%s: watching the first strides pays, and blind bets do not', (_, level) => {
  const rng = new Rng(2);
  const coins = { watch: [] as number[], blind: [] as number[] };
  for (let seed = 1; seed <= 6; seed++) {
    const g = new RaceGame(level, seed);
    // Bets do not change a race, so both bettors can watch the same ones.
    const purse = { watch: START_COINS, blind: START_COINS };
    for (;;) {
      while (g.sim.clock < PREVIEW) g.sim.move();
      const picks = { watch: g.order()[0]!, blind: rng.int(5) };
      while (!g.done) g.sim.move();
      for (const who of ['watch', 'blind'] as const) {
        if (purse[who] < 10) continue;
        g.coins = purse[who];
        g.settle(picks[who], Math.min(purse[who], 25));
        purse[who] = g.coins;
      }
      if (g.race >= RACES) break;
      g.next();
    }
    coins.watch.push(purse.watch);
    coins.blind.push(purse.blind);
  }
  const wins = (list: number[]) => list.filter((c) => c >= RACE_STARS[0]).length;
  expect(wins(coins.watch), `${coins.watch} against ${coins.blind}`).toBeGreaterThanOrEqual(5);
  expect(wins(coins.blind), `${coins.blind}`).toBeLessThan(wins(coins.watch));
}, 30_000);
