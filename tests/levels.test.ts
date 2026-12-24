import { expect, test } from 'vitest';
import { LAMP_LEVELS, LampGame } from '../src/sim/lamps';
import { BLANK, checkLevel, decodeLevel, encodeLevel } from '../src/store/levels';

test('drawn levels survive a trip through a link', () => {
  const made = checkLevel({ game: 'lamps', won: true, level: BLANK });
  expect(decodeLevel(encodeLevel(made))).toEqual(made);
  expect(() => new LampGame(BLANK, [])).not.toThrow();
});
test('a drawn level can hold everything the built-in ones do', () => {
  for (const { note: _, ...level } of LAMP_LEVELS) expect(checkLevel({ game: 'lamps', level }).level).toEqual(level);
});
test('nonsense is refused and numbers out of range are clamped', () => {
  for (const bad of ['', '!!!!', 'e30', btoa('{"game":"herd","level":{}}'), btoa('{"game":"lamps","level":{"zone":"big"}}'), 'A'.repeat(9000)]) expect(decodeLevel(bad)).toBeNull();
  const { level, won } = checkLevel({ game: 'lamps', level: { ...BLANK, zone: [99, -4, 500, 1], budget: 1e9 } });
  expect(level.zone[0] + level.zone[2]).toBeLessThanOrEqual(34);
  expect(level.budget).toBe(24);
  expect(won).toBe(false);
});
