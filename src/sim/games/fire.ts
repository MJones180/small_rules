import { Rng } from '../rng';

export const LAND = { bare: 0, grass: 1, trees: 2, house: 3, water: 4, burning: 5, ash: 6 } as const;
export const FIRE_W = 136;
export const FIRE_H = 84;
export interface FireLevel {
  name: string;
  seed: number;
  wind: readonly [number, number];
  /** Cells the player may clear. */
  budget: number;
  sparks: readonly (readonly [number, number])[];
  /** Top left corners of 5 by 5 houses. */
  houses: readonly (readonly [number, number])[];
  /** How much of the land is woods, 0 to 1. */
  woods: number;
  /** Chance per step that a burning tree throws a spark. */
  sparky: number;
  /** Where a river crosses from top to bottom. */
  river?: number;
  /** Strokes that save enough: x1, y1, x2, y2. Used to prove the level can be won. */
  answer: readonly (readonly [number, number, number, number])[];
}
const ring = (x: number, y: number, x2: number, y2: number) => [[x, y, x2, y], [x2, y, x2, y2], [x2, y2, x, y2], [x, y2, x, y]] as const;
export const FIRE_LEVELS: FireLevel[] = [
  { name: 'Three houses', seed: 4, wind: [0.5, 0], budget: 330, sparks: [[8, 42]], houses: [[96, 34], [106, 40], [97, 46]], sparky: 0.001, woods: 0.3, answer: ring(91, 29, 115, 56) },
  { name: 'Two hamlets', seed: 7, wind: [0.6, 0.2], budget: 540, sparks: [[6, 14], [8, 60]], houses: [[60, 10], [69, 13], [100, 60], [109, 64], [104, 70]], sparky: 0.001, woods: 0.4, answer: [...ring(56, 6, 78, 22), ...ring(96, 56, 118, 79)] },
  { name: 'Across the river', seed: 11, wind: [0.9, -0.1], budget: 530, sparks: [[6, 20], [10, 50], [6, 74]], houses: [[80, 12], [92, 22], [86, 40], [100, 52], [84, 66], [110, 30]], sparky: 0.0026, woods: 0.55, river: 60, answer: [[69, 0, 69, 83], [72, 0, 72, 83]] },
  { name: 'Dry gale', seed: 15, wind: [1, 0.4], budget: 690, sparks: [[4, 4], [4, 30], [30, 4]], houses: [[70, 30], [80, 34], [74, 42], [84, 44], [110, 66], [120, 70]], sparky: 0.0002, woods: 0.6, answer: [...ring(64, 24, 95, 54), ...ring(104, 60, 131, 81)] },
];

/** Chance per step of catching from one burning neighbor, and how long each kind burns. */
const CATCH = [0, 0.05, 0.03, 0.02, 0, 0, 0];
const LASTS = [0, 14, 34, 40, 0, 0, 0];

export class FireGame {
  land = new Uint8Array(FIRE_W * FIRE_H);
  /** What a burning cell used to be, and how long it has left. */
  was = new Uint8Array(FIRE_W * FIRE_H);
  left = new Uint8Array(FIRE_W * FIRE_H);
  used = 0;
  steps = 0;
  lit = false;
  private rng: Rng;
  constructor(readonly level: FireLevel, seed = level.seed) {
    const rng = (this.rng = new Rng(level.seed));
    const { land } = this;
    // Woods are smooth blobs: random waves added up and cut at a level.
    const waves = Array.from({ length: 7 }, () => [rng.range(-0.13, 0.13), rng.range(-0.13, 0.13), rng.range(0, 7)] as const);
    const height = (x: number, y: number) => waves.reduce((s, [a, b, c]) => s + Math.sin(a * x + b * y + c), 0);
    const sorted = Array.from(land, (_, i) => height(i % FIRE_W, (i / FIRE_W) | 0)).sort((a, b) => b - a);
    const cut = sorted[Math.floor(sorted.length * level.woods)]!;
    for (let i = 0; i < land.length; i++) {
      const x = i % FIRE_W;
      const y = (i / FIRE_W) | 0;
      land[i] = level.river && Math.abs(x - (level.river + 5 * Math.sin(y / 9))) < 1.6 ? LAND.water : height(x, y) > cut ? LAND.trees : LAND.grass;
    }
    for (const [hx, hy] of level.houses) for (let y = -1; y < 6; y++) for (let x = -1; x < 6; x++) {
      land[(hy + y) * FIRE_W + hx + x] = x < 0 || y < 0 || x > 4 || y > 4 ? LAND.grass : LAND.house;
    }
    // The land is always the same. How the fire runs depends on the seed.
    this.rng = new Rng(seed);
  }
  /** Clear a small patch. Returns how many cells it used. */
  dig(cx: number, cy: number): number {
    let dug = 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
      const x = Math.floor(cx) + dx;
      const y = Math.floor(cy) + dy;
      const i = y * FIRE_W + x;
      if (x < 0 || y < 0 || x >= FIRE_W || y >= FIRE_H || this.used >= this.level.budget) continue;
      if (this.land[i] !== LAND.grass && this.land[i] !== LAND.trees) continue;
      this.land[i] = LAND.bare;
      this.used++;
      dug++;
    }
    return dug;
  }
  digLine(x1: number, y1: number, x2: number, y2: number): number {
    const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1)));
    let dug = 0;
    for (let k = 0; k <= n; k++) dug += this.dig(x1 + ((x2 - x1) * k) / n + 0.01, y1 + ((y2 - y1) * k) / n + 0.01);
    return dug;
  }
  light(): void {
    this.lit = true;
    for (const [sx, sy] of this.level.sparks) for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) this.ignite((sy + y) * FIRE_W + sx + x);
  }
  private ignite(i: number): void {
    const what = this.land[i]!;
    if (!LASTS[what]) return;
    this.was[i] = what;
    this.left[i] = LASTS[what]! * this.rng.range(0.7, 1.3);
    this.land[i] = LAND.burning;
  }
  step(): void {
    const { land, rng, level } = this;
    const { wind } = level;
    this.steps++;
    const front: number[] = [];
    for (let i = 0; i < land.length; i++) if (land[i] === LAND.burning) front.push(i);
    for (const i of front) {
      const x = i % FIRE_W;
      const y = (i / FIRE_W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= FIRE_W || ny >= FIRE_H) continue;
        const j = ny * FIRE_W + nx;
        const p = CATCH[land[j]!]!;
        // Fire runs with the wind and struggles against it. Corners are farther away.
        if (p && rng.chance((p * Math.exp((dx * wind[0] + dy * wind[1]) * 1.1)) / (dx && dy ? 1.5 : 1))) this.ignite(j);
      }
      // Burning trees throw sparks downwind, which can cross a thin gap.
      if (this.was[i] === LAND.trees && rng.chance(level.sparky)) {
        const far = rng.range(2, 6);
        const nx = Math.round(x + wind[0] * far + rng.normal() * 0.8);
        const ny = Math.round(y + wind[1] * far + rng.normal() * 0.8);
        if (nx >= 0 && ny >= 0 && nx < FIRE_W && ny < FIRE_H) this.ignite(ny * FIRE_W + nx);
      }
      if (--this.left[i]! <= 0) land[i] = LAND.ash;
    }
  }
  /** A house counts as saved while most of it stands. */
  saved(): number {
    return this.level.houses.filter(([hx, hy]) => {
      let stands = 0;
      for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (this.land[(hy + y) * FIRE_W + hx + x] === LAND.house) stands++;
      return stands > 15;
    }).length;
  }
  get out(): boolean {
    return this.lit && !this.land.includes(LAND.burning);
  }
}
