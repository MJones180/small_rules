import { expect, test } from 'vitest';
import { GAMES } from '../src/modes/plays';
import { FIRE_LEVELS, FireGame } from '../src/sim/games/fire';
import { dogBot, HERD_LEVELS, HerdGame } from '../src/sim/games/herd';
import { LAMP_LEVELS, LampGame, LIFE_W, spotIndex } from '../src/sim/games/lamps';
import { SWALLOW_LEVELS, SwallowGame, swallowBot } from '../src/sim/games/swallow';
import { Rng } from '../src/sim/rng';

test('a simple dog pens every flock within the three-star time, and no dog pens none', () => {
  for (const level of HERD_LEVELS) for (const seed of [1, 2, 3, 4, 5, 6]) {
    const g = new HerdGame(level, seed);
    while (!g.won && g.left > 0) {
      dogBot(g);
      g.step();
    }
    expect(g.won, `${level.name}, seed ${seed}, penned ${g.penned}`).toBe(true);
    expect(g.steps / 60, level.name).toBeLessThanOrEqual(level.par);
    const idle = new HerdGame(level, seed);
    while (idle.left > 0) idle.step();
    expect(idle.won, level.name).toBe(false);
  }
}, 20_000);

test('sheep never pass through a fence', () => {
  const level = HERD_LEVELS[4]!;
  const g = new HerdGame(level, 3);
  const rng = new Rng(9);
  const side = (i: number, wall: number) => g.x[i]! > wall;
  for (let s = 0; s < 3000; s++) {
    if (s % 50 === 0) Object.assign(g.dog, { tx: rng.range(0, 680), ty: rng.range(0, 420) });
    const before = Array.from({ length: g.n }, (_, i) => side(i, 230));
    g.step();
    // The first wall stands from the top edge down to 260.
    for (let i = 0; i < g.n; i++) if (side(i, 230) !== before[i]) expect(g.y[i]!).toBeGreaterThan(255);
  }
});

test('every fire can be beaten within its budget, and burns the village if ignored', () => {
  for (const level of FIRE_LEVELS) {
    const run = (dig: boolean, seed?: number) => {
      const g = new FireGame(level, seed);
      if (dig) for (const line of level.answer) g.digLine(...line);
      expect(g.used).toBeLessThanOrEqual(level.budget);
      g.light();
      while (!g.out && g.steps < 5000) g.step();
      expect(g.out).toBe(true);
      return g.saved() / level.houses.length;
    };
    expect(run(true), level.name).toBeGreaterThanOrEqual(0.5);
    const tries = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => run(true, s));
    expect(tries.filter((v) => v >= 0.5).length, `${level.name} ${tries}`).toBeGreaterThanOrEqual(6);
    expect(run(false), level.name).toBeLessThan(0.5);
  }
});

test('every lamp level has an answer that fits, and guessing almost never works', () => {
  const rng = new Rng(4);
  for (const level of LAMP_LEVELS) {
    const run = (cells: number[]) => {
      const g = new LampGame(level, cells);
      while (!g.over) g.step();
      return g.won;
    };
    const [zx, zy, zw, zh] = level.zone;
    const answer = level.answer.map(spotIndex);
    expect(answer.length).toBeLessThanOrEqual(level.budget);
    for (const i of answer) {
      expect((i % LIFE_W) - zx).toBeGreaterThanOrEqual(0);
      expect(i % LIFE_W).toBeLessThan(zx + zw);
      expect(Math.floor(i / LIFE_W) - zy).toBeGreaterThanOrEqual(0);
      expect(Math.floor(i / LIFE_W)).toBeLessThan(zy + zh);
    }
    expect(run(answer), level.name).toBe(true);
    expect(run([]), level.name).toBe(false);
    let lucky = 0;
    for (let k = 0; k < 300; k++) lucky += Number(run(Array.from({ length: level.budget }, () => spotIndex([zx + rng.int(zw), zy + rng.int(zh)]))));
    expect(lucky, level.name).toBeLessThan(15);
  }
});

test('growing up takes skill: a careful swimmer often makes it and an idle one never does', () => {
  for (const level of SWALLOW_LEVELS) {
    let wins = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const g = new SwallowGame(level, seed);
      const idle = new SwallowGame(level, seed);
      while (!g.won && !g.dead && g.left > 0) {
        swallowBot(g);
        g.step();
      }
      while (!idle.won && !idle.dead && idle.left > 0) idle.step();
      wins += Number(g.won);
      expect(idle.won).toBe(false);
    }
    expect(wins, level.name).toBeGreaterThanOrEqual(5);
  }
});

test('the number of levels matches what the overview says', () => {
  expect(GAMES.reduce((s, g) => s + g.levels.length, 0)).toBe(22);
});
