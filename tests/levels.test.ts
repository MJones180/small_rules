import { describe, expect, it } from 'vitest';
import { FIRE_LEVELS, FireGame } from '../src/sim/games/fire';
import { HERD_LEVELS, HerdGame } from '../src/sim/games/herd';
import { LAMP_LEVELS, LampGame } from '../src/sim/games/lamps';
import { BLANK, checkLevel, decodeLevel, encodeLevel, type MadeLevel } from '../src/store/levels';

const plain = (x: unknown) => JSON.parse(JSON.stringify(x));

describe('levels people make', () => {
  it('survive a trip through a link', () => {
    for (const game of ['herd', 'fire', 'lamps'] as const) {
      const made = checkLevel({ game, won: true, level: BLANK[game] });
      expect(decodeLevel(encodeLevel(made))).toEqual(made);
    }
  });
  it('can hold every built-in level of the same game', () => {
    const all: [string, readonly object[]][] = [['herd', HERD_LEVELS], ['fire', FIRE_LEVELS], ['lamps', LAMP_LEVELS]];
    for (const [game, levels] of all) for (const level of levels) {
      const kept = plain(checkLevel({ game, won: false, level }).level);
      const { path: _p, answer: _a, ...rest } = plain(level);
      expect(kept).toMatchObject(rest);
    }
  });
  it('refuse nonsense and clamp what is out of range', () => {
    for (const bad of ['', '!!!!', 'e30', btoa('{"game":"chess","level":{}}'), btoa('{"game":"herd","level":{"sheep":"many"}}'), 'A'.repeat(9000)]) expect(decodeLevel(bad)).toBeNull();
    const wild = checkLevel({ game: 'herd', level: { ...BLANK.herd, sheep: 1e9, pen: { x: 9999, y: -50, w: 5000, h: 1, open: 'left' } } }) as Extract<MadeLevel, { game: 'herd' }>;
    expect(wild.level.sheep).toBe(40);
    expect(wild.level.pen.x + wild.level.pen.w).toBeLessThanOrEqual(680);
    expect(wild.won).toBe(false);
  });
  it('can all be started', () => {
    expect(() => new HerdGame(BLANK.herd, 1)).not.toThrow();
    expect(() => new FireGame(BLANK.fire)).not.toThrow();
    expect(() => new LampGame(BLANK.lamps, [])).not.toThrow();
  });
});
