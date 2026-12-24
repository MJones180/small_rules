import { FIRE_H, FIRE_W, type FireLevel } from '../sim/games/fire';
import type { Fence, HerdLevel } from '../sim/games/herd';
import { LIFE_H, LIFE_W, type LampLevel, type Spot } from '../sim/games/lamps';
import { dict, fromUrl, Invalid, list, num, oneOf, text, toUrl } from './codec';
import { storage } from './storage';

/** A level drawn by a player. `won` says that its maker has beaten it. */
export type MadeLevel = { won: boolean } & ({ game: 'herd'; level: HerdLevel } | { game: 'fire'; level: FireLevel } | { game: 'lamps'; level: LampLevel });
export type MadeGame = MadeLevel['game'];
export type KeptLevel = MadeLevel & { id: string };

export const HERD_FIELD = [680, 420] as const;
const name = (v: unknown) => text(v, 40) || 'Untitled level';

function checkHerd(v: ReturnType<typeof dict>): HerdLevel {
  const [W, H] = HERD_FIELD;
  const pen = dict(v.pen);
  const from = list(v.from, [3, 3]);
  const w = num(pen.w, [60, 220], true);
  const h = num(pen.h, [60, 220], true);
  return {
    name: name(v.name), sheep: num(v.sheep, [3, 40], true), from: [num(from[0], [30, W - 30], true), num(from[1], [30, H - 30], true), num(from[2], [20, 170], true)],
    pen: { x: num(pen.x, [10, W - w - 10], true), y: num(pen.y, [10, H - h - 10], true), w, h, open: oneOf(pen.open, ['left', 'right', 'top']) },
    fences: list(v.fences, [0, 14]).map((f): Fence => {
      const [a, b, c, d] = list(f, [4, 4]);
      return [num(a, [0, W], true), num(b, [0, H], true), num(c, [0, W], true), num(d, [0, H], true)];
    }),
    seconds: num(v.seconds, [20, 180], true), par: num(v.par, [3, 180], true), cohere: num(v.cohere, [0.2, 1.5]), path: [],
  };
}
function checkFire(v: ReturnType<typeof dict>): FireLevel {
  const wind = list(v.wind, [2, 2]);
  const spot = (margin: number) => (p: unknown): Spot => {
    const [x, y] = list(p, [2, 2]);
    return [num(x, [1, FIRE_W - margin], true), num(y, [1, FIRE_H - margin], true)];
  };
  return {
    name: name(v.name), seed: num(v.seed, [1, 99999], true), wind: [num(wind[0], [-1.2, 1.2]), num(wind[1], [-1.2, 1.2])], budget: num(v.budget, [50, 1200], true), sparks: list(v.sparks, [1, 6]).map(spot(2)),
    houses: list(v.houses, [1, 9]).map(spot(7)), woods: num(v.woods, [0.02, 0.9]), sparky: num(v.sparky, [0, 0.004]), ...(v.river ? { river: num(v.river, [10, FIRE_W - 10], true) } : {}), answer: [],
  };
}
function checkLamps(v: ReturnType<typeof dict>): LampLevel {
  const z = list(v.zone, [4, 4]);
  const zw = num(z[2], [3, 16], true);
  const zh = num(z[3], [3, 16], true);
  const zone = [num(z[0], [0, LIFE_W - zw], true), num(z[1], [0, LIFE_H - zh], true), zw, zh] as const;
  const spots = (x: unknown, range: readonly [number, number]): Spot[] => {
    const all = list(x, range).map((p): Spot => {
      const [a, b] = list(p, [2, 2]);
      return [num(a, [0, LIFE_W - 1], true), num(b, [0, LIFE_H - 1], true)];
    });
    return all.filter(([a, b], i) => all.findIndex(([c, d]) => a === c && b === d) === i);
  };
  const budget = num(v.budget, [1, 24], true);
  const inside = ([x, y]: Spot) => x >= zone[0] && y >= zone[1] && x < zone[0] + zw && y < zone[1] + zh;
  return { name: name(v.name), zone, lamps: spots(v.lamps, [1, 12]), thorns: spots(v.thorns, [0, 60]), fixed: spots(v.fixed, [0, 60]), budget, steps: num(v.steps, [5, 150], true), answer: spots(v.answer, [0, budget]).filter(inside) };
}

/** Throws if the input is not a level. Out-of-range numbers are clamped. */
export function checkLevel(input: unknown): MadeLevel {
  const v = dict(input);
  const level = dict(v.level);
  const won = v.won === true;
  switch (v.game) {
    case 'herd': return { game: 'herd', won, level: checkHerd(level) };
    case 'fire': return { game: 'fire', won, level: checkFire(level) };
    case 'lamps': return { game: 'lamps', won, level: checkLamps(level) };
    default: throw new Invalid('unknown game');
  }
}

export function encodeLevel({ game, won, level }: MadeLevel): string {
  const bytes = new TextEncoder().encode(JSON.stringify({ game, won, level }));
  return toUrl(btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')));
}
export function decodeLevel(code: string): MadeLevel | null {
  if (code.length > 8000) return null;
  try {
    return checkLevel(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(fromUrl(code)), (c) => c.charCodeAt(0)))));
  } catch {
    return null;
  }
}

/** Levels made in this browser. */
export const madeLevels = {
  all(): KeptLevel[] {
    const raw = storage.get('levels');
    return (Array.isArray(raw) ? raw : []).flatMap((x) => {
      try {
        return typeof x?.id === 'string' ? [{ ...checkLevel(x), id: x.id }] : [];
      } catch {
        return [];
      }
    });
  },
  /** Add it, or replace the one with the same id. */
  keep(level: KeptLevel): boolean {
    const all = this.all();
    const at = all.findIndex((l) => l.id === level.id);
    if (at < 0) all.unshift(level);
    else all[at] = level;
    return storage.set('levels', all);
  },
  remove(id: string): void {
    storage.set('levels', this.all().filter((l) => l.id !== id));
  },
  replace(all: KeptLevel[]): void {
    storage.set('levels', all);
  },
};

export const BLANK: { [K in MadeGame]: Extract<MadeLevel, { game: K }>['level'] } = {
  herd: { name: 'My sheepdog level', sheep: 15, from: [150, 210, 60], pen: { x: 530, y: 140, w: 120, h: 140, open: 'left' }, fences: [], seconds: 60, par: 60, cohere: 1, path: [] },
  fire: { name: 'My firebreak level', seed: 21, wind: [0.6, 0], budget: 400, sparks: [[8, 42]], houses: [[90, 30], [102, 44]], woods: 0.35, sparky: 0.001, answer: [] },
  lamps: { name: 'My lamplighter level', zone: [13, 7, 8, 7], lamps: [[17, 3], [17, 17]], thorns: [], fixed: [], budget: 8, steps: 40, answer: [] },
};
