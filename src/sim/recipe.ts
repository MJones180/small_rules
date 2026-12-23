import { Rng } from './rng';
import { ChemistrySim, type ChemistryRules } from './chemistry';

/** What the player can set. */
export type Ingredient = 'feed' | 'kill' | 'spreadV';
export interface RecipePuzzle {
  recipe: Record<Ingredient, number>;
  hidden: Ingredient[];
  /** Where the hidden sliders begin. */
  start: Partial<Record<Ingredient, number>>;
  seed: number;
}
export const RECIPE_DISH = { spreadU: 1, drops: 22, width: 110, height: 110 } as const;
export const RECIPE_RANGE: Record<Ingredient, readonly [number, number, number]> = { feed: [0.01, 0.08, 0.001], kill: [0.045, 0.07, 0.0005], spreadV: [0.3, 0.6, 0.01] };
export const recipeRules = (r: Record<Ingredient, number>): ChemistryRules => ({ ...RECIPE_DISH, ...r });
export const firstGuess = (p: RecipePuzzle): Record<Ingredient, number> => ({ ...p.recipe, ...p.start });

/** What a pattern looks like, wherever its spots happen to be. */
export interface Taste {
  /** Share of the dish covered, and average strength. */
  cover: number[];
  /** How alike two places are at growing distances. This gives the size and spacing of the pattern. */
  texture: number[];
  /** How much changes in a short while. */
  motion: number;
}
const LAGS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16];
export const RIPE = 420;

export function taste(sim: ChemistrySim): Taste {
  const { width: w, height: h } = sim.rules;
  const v = sim.v.slice();
  const n = v.length;
  let sum = 0, sq = 0, on = 0;
  for (let i = 0; i < n; i++) {
    sum += v[i]!;
    sq += v[i]! * v[i]!;
    if (v[i]! > 0.12) on++;
  }
  const mean = sum / n;
  const spread = sq / n - mean * mean;
  const texture = LAGS.map((lag) => {
    if (spread < 1e-5) return 1;
    let s = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = v[y * w + x]! - mean;
      s += a * (v[y * w + ((x + lag) % w)]! + v[((y + lag) % h) * w + x]! - 2 * mean);
    }
    return s / (2 * n * spread);
  });
  for (let k = 0; k < 12; k++) sim.step();
  let moved = 0;
  for (let i = 0; i < n; i++) moved += Math.abs(sim.v[i]! - v[i]!);
  return { cover: [on / n, mean * 3, Math.sqrt(Math.max(0, spread)) * 4], texture, motion: moved / n };
}
export function tasteOf(recipe: Record<Ingredient, number>, seeds: readonly number[]): Taste {
  const all = seeds.map((seed) => {
    const sim = new ChemistrySim(seed, recipeRules(recipe));
    for (let i = 0; i < RIPE; i++) sim.step();
    return taste(sim);
  });
  const avg = (pick: (t: Taste) => number[]) => pick(all[0]!).map((_, i) => all.reduce((s, t) => s + pick(t)[i]!, 0) / all.length);
  return { cover: avg((t) => t.cover), texture: avg((t) => t.texture), motion: avg((t) => [t.motion])[0]! };
}

export interface RecipeMatch {
  total: number;
  cover: number;
  texture: number;
  motion: number;
}
export function compareTaste(a: Taste, b: Taste): RecipeMatch {
  const gap = (p: number[], q: number[]) => p.reduce((s, v, i) => s + Math.abs(v - q[i]!), 0) / p.length;
  const cover = gap(a.cover, b.cover) / 0.12;
  const texture = gap(a.texture, b.texture) / 0.12;
  const motion = Math.abs(Math.log((a.motion + 0.002) / (b.motion + 0.002))) / 1.2;
  const pct = (d: number) => 100 * Math.exp(-0.9 * d);
  return { total: pct(0.45 * cover + 0.4 * texture + 0.15 * motion), cover: pct(cover), texture: pct(texture), motion: pct(motion) };
}

/** Winning score. Only the true recipe scores 100, and one notch away on a slider usually still passes. */
export const RECIPE_PASS = 80;
let known: { key: string; taste: Taste } | null = null;
/** Both dishes start from the same drops, so the true recipe always scores exactly 100. */
export function scoreRecipe(p: RecipePuzzle, mix: Record<Ingredient, number>): RecipeMatch {
  const seeds = [p.seed, p.seed + 1];
  const key = JSON.stringify([p.recipe, seeds]);
  if (known?.key !== key) known = { key, taste: tasteOf(p.recipe, seeds) };
  return compareTaste(known.taste, tasteOf(mix, seeds));
}
export const snap = (k: Ingredient, v: number): number => {
  const [min, max, step] = RECIPE_RANGE[k];
  return Number(Math.min(max, Math.max(min, Math.round(v / step) * step)).toFixed(4));
};

export interface RecipeLevel extends RecipePuzzle {
  title: string;
  note: string;
}
export const RECIPE_LEVELS: RecipeLevel[] = [
  { title: 'Washed out', note: 'Your dish is fading. Is too much being taken away?', recipe: { feed: 0.055, kill: 0.062, spreadV: 0.5 }, hidden: ['kill'], start: { kill: 0.067 }, seed: 101 },
  { title: 'Feeding time', note: 'Same kind of spots, different appetite.', recipe: { feed: 0.03, kill: 0.062, spreadV: 0.5 }, hidden: ['feed'], start: { feed: 0.066 }, seed: 101 },
  { title: 'Close ridges', note: 'Watch how ridges end, and whether they join.', recipe: { feed: 0.029, kill: 0.057, spreadV: 0.5 }, hidden: ['kill'], start: { kill: 0.0625 }, seed: 101 },
  { title: 'Fine print', note: 'The right pattern at the wrong size.', recipe: { feed: 0.054, kill: 0.063, spreadV: 0.5 }, hidden: ['spreadV'], start: { spreadV: 0.36 }, seed: 101 },
  { title: 'Cell division', note: 'Two unknowns. Find spots first, then make them split.', recipe: { feed: 0.037, kill: 0.065, spreadV: 0.5 }, hidden: ['feed', 'kill'], start: { feed: 0.055, kill: 0.0615 }, seed: 101 },
  { title: 'Holes', note: 'Here the gaps are the pattern.', recipe: { feed: 0.039, kill: 0.058, spreadV: 0.5 }, hidden: ['feed', 'kill'], start: { feed: 0.028, kill: 0.0625 }, seed: 101 },
  { title: 'Flare', note: 'Some of these spots will not sit still.', recipe: { feed: 0.025, kill: 0.06, spreadV: 0.5 }, hidden: ['feed', 'kill'], start: { feed: 0.04, kill: 0.0625 }, seed: 101 },
  { title: 'From scratch', note: 'Three unknowns. Size, then coverage, then detail.', recipe: { feed: 0.04, kill: 0.06, spreadV: 0.4 }, hidden: ['feed', 'kill', 'spreadV'], start: { feed: 0.062, kill: 0.0635, spreadV: 0.52 }, seed: 101 },
];

/** Neither blank nor one solid color, so there is something to compare. */
export function patterned(mix: Record<Ingredient, number>, seed: number): boolean {
  const { cover, motion } = tasteOf(mix, [seed]);
  return cover[0]! > 0.05 && cover[0]! < 0.95 && motion > 0.0002;
}

/** A new recipe for a seed: a small step from a mixture known to be lively, checked so that the start is clearly wrong. */
export function draftRecipe(seed: number, unknowns: number): RecipePuzzle {
  const rng = new Rng(seed);
  for (let tries = 0; ; tries++) {
    const base = RECIPE_LEVELS[rng.int(RECIPE_LEVELS.length)]!.recipe;
    const recipe = { feed: snap('feed', base.feed + rng.range(-0.004, 0.004)), kill: snap('kill', base.kill + rng.range(-0.001, 0.001)), spreadV: snap('spreadV', base.spreadV + rng.range(-0.04, 0.04)) };
    const hidden = (['feed', 'kill', 'spreadV'] as Ingredient[]).map((k) => ({ k, r: rng.next() })).sort((a, b) => a.r - b.r).slice(0, unknowns).map((o) => o.k);
    const start: RecipePuzzle['start'] = {};
    for (const k of hidden) start[k] = snap(k, recipe[k] + (rng.chance(0.5) ? 1 : -1) * { feed: 0.02, kill: 0.0045, spreadV: 0.12 }[k] * rng.range(0.8, 1.3));
    const p = { recipe, hidden, start, seed: 1 + rng.int(99999) };
    if (!patterned(recipe, p.seed) || !patterned(firstGuess(p), p.seed)) continue;
    // Clearly wrong at first, though after many tries a near miss will do.
    if (scoreRecipe(p, firstGuess(p)).total < (tries > 25 ? 75 : 58)) return p;
  }
}
