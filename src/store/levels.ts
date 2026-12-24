import { LIFE_H, LIFE_W, type LampLevel, type Spot } from '../sim/lamps';
import { dict, fromUrl, Invalid, list, num, text, toUrl } from './codec';
import { storage } from './storage';

/** A Lamplighter level drawn by a player. `won` says that its maker has solved it. */
export interface MadeLevel {
  game: 'lamps';
  won: boolean;
  level: LampLevel;
}
export type KeptLevel = MadeLevel & { id: string };

const name = (v: unknown) => text(v, 40) || 'Untitled level';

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
  if (v.game !== 'lamps') throw new Invalid('unknown game');
  return { game: 'lamps', won: v.won === true, level: checkLamps(dict(v.level)) };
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

export const BLANK: LampLevel = { name: 'My level', zone: [13, 7, 8, 7], lamps: [[17, 3], [17, 17]], thorns: [], fixed: [], budget: 8, steps: 40, answer: [] };
