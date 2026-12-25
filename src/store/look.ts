import type { Material } from '../sim/sand';

/** How things are drawn. Looks never touch a simulation: the same seed runs the same in any colors. */
export const SHAPES = ['circle', 'triangle', 'square', 'diamond', 'hexagon', 'star', 'cross', 'ring'] as const;
export type Shape = (typeof SHAPES)[number];
export const CELL_SHAPES = ['square', 'tile', 'circle', 'diamond'] as const;
export type CellShape = (typeof CELL_SHAPES)[number];
export const BODIES = ['microbe', ...SHAPES] as const;
export type Body = (typeof BODIES)[number];
export const SWIMMER_COLORS = ['family', 'score', 'single'] as const;

export interface ParticleLook {
  /** One entry per possible species, so colors survive adding and removing species. */
  species: { color: string; shape: Shape }[];
  background: string;
  size: number;
  glow: boolean;
  trails: boolean;
}
export interface AutomataLook {
  shape: CellShape;
}
export interface EvolutionLook {
  body: Body;
  low: string;
  high: string;
  left: string;
  right: string;
  food: string;
  background: string;
  size: number;
}
export interface GeneticsLook {
  body: Body;
  colorBy: (typeof SWIMMER_COLORS)[number];
  color: string;
  food: string;
  wall: string;
  background: string;
  size: number;
  path: boolean;
}
/** Three colors, blended from empty to full. */
export interface FieldLook {
  low: string;
  middle: string;
  high: string;
}
export interface CreatureLook {
  low: string;
  high: string;
  joint: string;
  ground: string;
  background: string;
  size: number;
}
export type SandLook = Record<Exclude<Material, 'air'> | 'background', string> & { grain: boolean };
export interface FlockLook {
  body: Body;
  low: string;
  high: string;
  hawk: string;
  background: string;
  size: number;
  trails: boolean;
}
export interface GravityLook {
  dust: string;
  planet: string;
  star: string;
  background: string;
  size: number;
  trails: boolean;
}
export interface EpidemicLook {
  healthy: string;
  ill: string;
  immune: string;
  vaccinated: string;
  background: string;
  size: number;
}
/** Shared by Rulebook and Lamplighter. Named for the games it was first made for, since saved settings use that name. */
export interface GamesLook {
  you: string;
  others: string;
  goal: string;
  danger: string;
  background: string;
}
export interface Looks {
  games: GamesLook;
  sand: SandLook;
  flock: FlockLook;
  gravity: GravityLook;
  epidemic: EpidemicLook;
  slime: FieldLook;
  creatures: CreatureLook;
  chemistry: FieldLook;
  lenia: FieldLook;
  particles: ParticleLook;
  automata: AutomataLook;
  evolution: EvolutionLook;
  genetics: GeneticsLook;
}

/** Order checked for color vision deficiency on the dish background. */
const DYES = ['#2f9be6', '#f0644f', '#1fa97c', '#cc950f', '#9a7bf0', '#d9559b'];
const DARK = '#0c1316';
const species = (colors: string[], shapes: readonly Shape[] = ['circle']) => colors.map((color, i) => ({ color, shape: shapes[i % shapes.length]! }));

const FIELD_STYLES: Record<string, FieldLook> = {
  Lagoon: { low: '#0c1316', middle: '#1b7f8c', high: '#d9f5c4' },
  Ember: { low: '#170d0b', middle: '#c9402b', high: '#ffd98a' },
  Violet: { low: '#100d1c', middle: '#7a4fd0', high: '#ffd3ea' },
  Paper: { low: '#f4f1e8', middle: '#6f9bb0', high: '#12324a' },
};

const SAND_COLORS: SandLook = { sand: '#dcb56b', water: '#2f86c9', stone: '#77827f', wood: '#8a5a37', plant: '#4fae5a', fire: '#ff8a2b', oil: '#5b4a63', lava: '#e8442a', steam: '#aebfc6', ice: '#a9dcf2', powder: '#4d5359', spring: '#7be0e6', background: DARK, grain: true };

export const DEFAULT_LOOKS: Looks = {
  games: { you: '#f5c06a', others: '#eef4f1', goal: '#34b98a', danger: '#f0644f', background: DARK },
  sand: SAND_COLORS,
  flock: { body: 'triangle', low: '#2f9be6', high: '#f5c06a', hawk: '#f0644f', background: DARK, size: 1, trails: false },
  gravity: { dust: '#b9c7cc', planet: '#2f9be6', star: '#ffd27a', background: DARK, size: 1, trails: true },
  epidemic: { healthy: '#2f9be6', ill: '#f0644f', immune: '#6d7c80', vaccinated: '#cc950f', background: DARK, size: 1 },
  slime: { low: '#11110c', middle: '#a8861d', high: '#fff3b0' },
  creatures: { low: '#2f9be6', high: '#f0a13c', joint: '#eef4f1', ground: '#24322f', background: DARK, size: 1 },
  chemistry: FIELD_STYLES.Lagoon!,
  lenia: FIELD_STYLES.Violet!,
  particles: { species: species(DYES), background: DARK, size: 1, glow: true, trails: false },
  automata: { shape: 'square' },
  evolution: { body: 'microbe', low: '#22a7cf', high: '#eef7a6', left: '#2f9be6', right: '#cc950f', food: '#a9bb80', background: DARK, size: 1 },
  genetics: { body: 'microbe', colorBy: 'family', color: '#7be0b0', food: '#f0c85a', wall: '#7f8f8b', background: DARK, size: 1, path: true },
};

/** Ready-made starting points for each screen. Each one lists only what it changes. */
export const STYLES: { [K in keyof Looks]: Record<string, Partial<Looks[K]>> } = {
  particles: {
    Dye: { species: species(DYES), background: DARK, glow: true, size: 1 },
    Shapes: { species: species(DYES, SHAPES), background: DARK, glow: false, size: 1.3 },
    Ember: { species: species(['#ff6b35', '#ffc145', '#d7263d', '#fff1d0', '#a63a50', '#f79d84']), background: '#170d0b', glow: true, size: 1 },
    Paper: { species: species(['#1f66b8', '#c2402b', '#14785a', '#8a6100', '#6b4fc4', '#a8326f'], SHAPES), background: '#f4f1e8', glow: false, size: 1.2 },
  },
  sand: {
    Natural: { ...SAND_COLORS },
    Candy: { sand: '#ffd166', water: '#5ec8f2', stone: '#8d86c9', wood: '#c77d5b', plant: '#5fe0a0', fire: '#ff5d8f', oil: '#7a4fd0', lava: '#ff3864', steam: '#ffe3f1', ice: '#c9f2ff', powder: '#5a5478', spring: '#9bf6ff', background: '#1a1430' },
    Paper: { sand: '#c9a24a', water: '#1f66b8', stone: '#a9a698', wood: '#7a4c2c', plant: '#2f7d4a', fire: '#e06a1b', oil: '#4a3b57', lava: '#c2402b', steam: '#c3d0d6', ice: '#7fc0dd', powder: '#33383c', spring: '#1ba3ad', background: '#f4f1e8' },
  },
  flock: {
    Dusk: { ...DEFAULT_LOOKS.flock },
    Ember: { low: '#c9402b', high: '#ffd98a', hawk: '#ffffff', background: '#170d0b' },
    Paper: { low: '#1f66b8', high: '#12324a', hawk: '#c2402b', background: '#f4f1e8' },
  },
  gravity: {
    Night: { ...DEFAULT_LOOKS.gravity },
    Ember: { dust: '#a3705a', planet: '#ff6b35', star: '#fff1d0', background: '#170d0b' },
    Paper: { dust: '#8a8a7c', planet: '#1f66b8', star: '#c2402b', background: '#f4f1e8' },
  },
  epidemic: {
    Ward: { ...DEFAULT_LOOKS.epidemic },
    Ember: { healthy: '#e8d5b0', ill: '#ff4b2e', immune: '#7a5a50', vaccinated: '#ffb84d', background: '#170d0b' },
    Paper: { healthy: '#1f66b8', ill: '#c2402b', immune: '#a3a294', vaccinated: '#8a6100', background: '#f4f1e8' },
  },
  slime: { 'Slime mold': { low: '#11110c', middle: '#a8861d', high: '#fff3b0' }, ...FIELD_STYLES },
  creatures: {
    Pond: { ...DEFAULT_LOOKS.creatures },
    Ember: { low: '#a3324a', high: '#ffd98a', joint: '#fff1d0', ground: '#3b211b', background: '#170d0b' },
    Ink: { low: '#1f66b8', high: '#c2402b', joint: '#15201e', ground: '#ddd8c8', background: '#f4f1e8' },
  },
  games: {
    Night: { ...DEFAULT_LOOKS.games },
    Ember: { you: '#ffd98a', others: '#fff1d0', goal: '#d79a5b', danger: '#ff4b2e', background: '#170d0b' },
    Paper: { you: '#1f66b8', others: '#4a4a42', goal: '#14785a', danger: '#c2402b', background: '#f4f1e8' },
  },
  chemistry: FIELD_STYLES,
  lenia: FIELD_STYLES,
  automata: { Pixels: { shape: 'square' }, Tiles: { shape: 'tile' }, Beads: { shape: 'circle' }, Diamonds: { shape: 'diamond' } },
  evolution: {
    Pond: { ...DEFAULT_LOOKS.evolution },
    Ember: { low: '#a3324a', high: '#ffd98a', food: '#8c6a5a', background: '#170d0b', left: '#ff8a3d', right: '#e8d5b0' },
    Ink: { low: '#9db0bf', high: '#12324a', food: '#a8a083', background: '#f4f1e8', left: '#1f66b8', right: '#b0541f' },
  },
  genetics: {
    Pond: { ...DEFAULT_LOOKS.genetics },
    Ember: { colorBy: 'score', color: '#ff8a3d', food: '#fff1d0', wall: '#6b4b43', background: '#170d0b' },
    Ink: { colorBy: 'score', color: '#1f66b8', food: '#c2402b', wall: '#8d897b', background: '#f4f1e8' },
  },
};

export const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

/** Read a look from a link or storage. Anything missing or unsafe falls back to the default. */
export function checkLook<K extends keyof Looks>(mode: K, input: unknown): Looks[K] {
  const v = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const base = DEFAULT_LOOKS[mode] as unknown as Record<string, unknown>;
  const allowed: Record<string, readonly unknown[]> = { shape: CELL_SHAPES, body: BODIES, colorBy: SWIMMER_COLORS };
  const out: Record<string, unknown> = {};
  for (const [key, fallback] of Object.entries(base)) {
    const got = v[key];
    if (key === 'species') {
      const list = Array.isArray(got) ? got : [];
      out[key] = DEFAULT_LOOKS.particles.species.map((d, i) => {
        const s = (list[i] ?? {}) as Partial<typeof d>;
        return { color: isColor(s.color) ? s.color : d.color, shape: SHAPES.find((x) => x === s.shape) ?? d.shape };
      });
    } else if (allowed[key]) out[key] = allowed[key].includes(got) ? got : fallback;
    else if (typeof fallback === 'number') out[key] = typeof got === 'number' && Number.isFinite(got) ? Math.min(2.5, Math.max(0.5, got)) : fallback;
    else if (typeof fallback === 'boolean') out[key] = typeof got === 'boolean' ? got : fallback;
    else out[key] = isColor(got) ? got : fallback;
  }
  return out as unknown as Looks[K];
}

export const sameLook = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Hue, chroma-ish spread, and lightness, enough to name a color in plain words. */
function colorWord(hex: string): string {
  const known = ['Blue', 'Coral', 'Green', 'Amber', 'Violet', 'Rose'][DYES.indexOf(hex)];
  if (known) return known;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const hi = Math.max(r, g, b);
  const lo = Math.min(r, g, b);
  const d = hi - lo;
  if (d < 0.12) return hi > 0.85 ? 'White' : hi < 0.2 ? 'Black' : 'Gray';
  if (lo > 0.75) return 'Cream';
  const hue = 60 * (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return ([[15, 'Red'], [42, 'Orange'], [68, 'Yellow'], [160, 'Green'], [190, 'Teal'], [250, 'Blue'], [290, 'Violet'], [335, 'Pink'], [361, 'Red']] as const).find(([top]) => hue < top)![1];
}

/** What to call each species, from how it looks. Look-alikes are told apart by shape, then by number. */
export function speciesNames(look: ParticleLook): string[] {
  const words = look.species.map((s) => colorWord(s.color));
  const full = words.map((w, i) => (words.indexOf(w) === words.lastIndexOf(w) ? w : `${w} ${look.species[i]!.shape}`));
  return full.map((w, i) => (full.indexOf(w) === full.lastIndexOf(w) ? w : `${words[i]!} ${full.slice(0, i + 1).filter((x) => x === w).length}`));
}
