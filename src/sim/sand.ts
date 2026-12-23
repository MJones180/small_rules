import { Rng } from './rng';
import type { Simulation } from './types';

/** Every material, in the order their numbers are stored. New ones go at the end, or old links change meaning. */
export const MATERIALS = ['air', 'sand', 'water', 'stone', 'wood', 'plant', 'fire', 'oil', 'lava', 'steam', 'ice', 'powder', 'spring'] as const;
export type Material = (typeof MATERIALS)[number];
export const M = Object.fromEntries(MATERIALS.map((m, i) => [m, i])) as Record<Material, number>;

export const SAND_SCENES = ['garden', 'volcano', 'cabin', 'fuse', 'hourglass', 'glacier', 'empty'] as const;
export type SandScene = (typeof SAND_SCENES)[number];

export interface SandRules {
  scene: SandScene;
  /** From -1 (left) to 1 (right). */
  wind: number;
  /** From 0 (dry) to 1 (downpour). */
  rain: number;
  /** Multiplies how readily things catch fire. */
  burn: number;
  /** Chance per step that a plant grows into water it touches. */
  growth: number;
  width: number;
  height: number;
}
export const SAND_LIMITS = { wind: [-1, 1], rain: [0, 1], burn: [0, 3], growth: [0, 1], width: [80, 320], height: [50, 200] } as const;
export const defaultSandRules = (): SandRules => ({ scene: 'garden', wind: 0, rain: 0, burn: 1, growth: 0.4, width: 240, height: 148 });

/** Heavier things sink through lighter ones. Solids that never move are infinitely heavy. */
const WEIGHT = [0, 5, 3, Infinity, Infinity, Infinity, 0.1, 2, 4, 0.1, Infinity, 4.5, Infinity];
/** Chance per step of catching fire from one burning neighbor. */
const FLAMMABLE = [0, 0, 0, 0, 0.022, 0.08, 0, 0.12, 0, 0, 0, 0.6, 0];

export class SandSim implements Simulation<SandRules> {
  rules!: SandRules;
  steps = 0;
  cells = new Uint8Array(0);
  /** Steps left for fire and steam. */
  age = new Uint8Array(0);
  /** A shade for each grain, which travels with it. Only for drawing. */
  tone = new Uint8Array(0);
  private moved = new Uint8Array(0);
  private rng = new Rng(1);

  constructor(seed = 1, rules = defaultSandRules()) {
    this.reset(seed, rules);
  }

  reset(seed: number, rules: SandRules, picture: Uint8Array | null = null): void {
    this.rules = rules;
    this.steps = 0;
    this.rng = new Rng(seed);
    const size = rules.width * rules.height;
    this.cells = new Uint8Array(size);
    this.age = new Uint8Array(size);
    this.tone = new Uint8Array(size);
    this.moved = new Uint8Array(size);
    for (let i = 0; i < size; i++) this.tone[i] = this.rng.int(256);
    if (picture?.length === size) {
      this.cells.set(picture);
      for (let i = 0; i < size; i++) this.age[i] = this.lifetime(picture[i]!);
    } else this.build(rules.scene);
  }
  setRules(rules: SandRules): void {
    this.rules = rules;
  }

  private lifetime(m: number): number {
    return m === M.fire ? 25 + this.rng.int(35) : m === M.steam ? 120 + this.rng.int(130) : 0;
  }
  private put(i: number, m: number): void {
    this.cells[i] = m;
    this.age[i] = this.lifetime(m);
    this.moved[i] = 1;
  }

  /** Fill a disc. Loose materials are sprinkled so that they pour and do not land as a block. */
  paint(cx: number, cy: number, radius: number, m: number): void {
    const { width: w, height: h } = this.rules;
    const loose = radius > 1 && m !== M.air && WEIGHT[m]! < Infinity;
    for (let y = Math.max(0, Math.ceil(cy - radius)); y <= Math.min(h - 1, cy + radius); y++) {
      for (let x = Math.max(0, Math.ceil(cx - radius)); x <= Math.min(w - 1, cx + radius); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > radius * radius || (loose && this.rng.chance(0.6))) continue;
        const i = y * w + x;
        // Pouring fills empty space and leaves what is there. Fire can also be held against things.
        if (m !== M.air && WEIGHT[m]! < Infinity && this.cells[i] !== M.air && !(m === M.fire && FLAMMABLE[this.cells[i]!])) continue;
        this.put(i, m);
      }
    }
  }

  step(): void {
    const { cells, moved, rng, rules } = this;
    const { width: w, height: h } = rules;
    moved.fill(0);
    this.steps++;
    if (rules.rain > 0) {
      for (let drops = rules.rain * w * 0.03; drops > 0; drops--) {
        const x = rng.int(w);
        if (rng.next() < drops && cells[x] === M.air) this.put(x, M.water);
      }
    }
    for (let y = h - 1; y >= 0; y--) {
      // Sweeping rows in a random direction keeps piles symmetric.
      const right = rng.chance(0.5);
      for (let k = 0; k < w; k++) {
        const x = right ? k : w - 1 - k;
        const i = y * w + x;
        if (moved[i]) continue;
        switch (cells[i]) {
          case M.sand: case M.powder: this.fall(i, x, y); break;
          case M.water: case M.oil: if (!this.fall(i, x, y)) this.spread(i, x, y, 5); break;
          case M.lava: this.heat(i, x, y); if (cells[i] === M.lava && rng.chance(0.25) && !this.fall(i, x, y)) this.spread(i, x, y, 1); break;
          case M.fire: { const fed = this.heat(i, x, y); if (cells[i] === M.fire) this.flicker(i, x, y, fed); break; }
          case M.steam: this.rise(i, x, y); break;
          case M.plant: this.grow(x, y); break;
          case M.ice: this.freeze(x, y); break;
          case M.spring: this.pour(i, x, y); break;
        }
      }
    }
  }

  private swap(i: number, j: number): void {
    for (const a of [this.cells, this.age, this.tone]) {
      const t = a[i]!;
      a[i] = a[j]!;
      a[j] = t;
    }
    this.moved[i] = this.moved[j] = 1;
  }
  /** Move to (x, y) if what is there is lighter. */
  private sink(i: number, x: number, y: number): boolean {
    const { width: w, height: h } = this.rules;
    if (x < 0 || x >= w || y >= h || y < 0) return false;
    const j = y * w + x;
    if (WEIGHT[this.cells[j]!]! >= WEIGHT[this.cells[i]!]! || this.moved[j]) return false;
    this.swap(i, j);
    return true;
  }

  /** Straight down if possible, otherwise down one side. This alone makes sand pile into cones. */
  private fall(i: number, x: number, y: number): boolean {
    const { wind } = this.rules;
    if (wind && this.rng.chance(Math.abs(wind) * 0.6) && this.sink(i, x + Math.sign(wind), y + 1)) return true;
    if (this.sink(i, x, y + 1)) return true;
    const side = this.rng.chance(0.5) ? 1 : -1;
    return this.sink(i, x + side, y + 1) || this.sink(i, x - side, y + 1);
  }

  /** Liquids also run sideways, which is what makes them find their level. */
  private spread(i: number, x: number, y: number, far: number): void {
    const { cells, moved, rules: { width: w, height: h } } = this;
    const me = WEIGHT[cells[i]!]!;
    const side = this.rng.chance(0.5) ? 1 : -1;
    for (const d of [side, -side]) {
      let to = -1;
      for (let s = 1; s <= far; s++) {
        const nx = x + d * s;
        if (nx < 0 || nx >= w || moved[y * w + nx] || WEIGHT[cells[y * w + nx]!]! >= me) break;
        to = y * w + nx;
        if (y + 1 < h && WEIGHT[cells[to + w]!]! < me) break; // a drop to run down
      }
      if (to >= 0) return this.swap(i, to);
    }
  }

  private rise(i: number, x: number, y: number): void {
    // Steam cools back into water, so boiling never loses any.
    if (this.age[i]!-- <= 1) return this.put(i, M.water);
    const drift = Math.sign(this.rules.wind) * (this.rng.chance(Math.abs(this.rules.wind)) ? 1 : 0) || this.rng.int(3) - 1;
    if (this.float(i, x + drift, y - 1) || this.float(i, x, y - 1)) return;
    this.float(i, x + drift, y);
  }
  /** Gases move only into air, or bubble up through liquids. */
  private float(i: number, x: number, y: number): boolean {
    const { width: w } = this.rules;
    if (x < 0 || x >= w || y < 0) return false;
    const j = y * w + x;
    const there = this.cells[j]!;
    if (this.moved[j] || (there !== M.air && there !== M.water && there !== M.oil)) return false;
    this.swap(i, j);
    return true;
  }

  /** What fire and lava do to the four cells they touch. True if one of them is fuel. */
  private heat(i: number, x: number, y: number): boolean {
    const { cells, rng, rules: { width: w, height: h, burn } } = this;
    const hot = cells[i]!;
    let fuel = false;
    for (const j of [y > 0 ? i - w : -1, x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y < h - 1 ? i + w : -1]) {
      if (j < 0) continue;
      const there = cells[j]!;
      if (FLAMMABLE[there]! > 0) {
        fuel = true;
        if (rng.chance(FLAMMABLE[there]! * burn)) this.put(j, M.fire);
      } else if (there === M.ice) {
        if (rng.chance(0.08)) this.put(j, M.water);
      } else if (there === M.water) {
        // Lava sets into stone and flames go out. Either way the water boils.
        this.put(j, M.steam);
        this.put(i, hot === M.lava ? M.stone : M.air);
        return false;
      }
    }
    return fuel;
  }
  private flicker(i: number, x: number, y: number, fed: boolean): void {
    if (this.age[i]!-- <= 1) return this.put(i, M.air);
    // A flame clings to its fuel and drifts up once that is gone.
    if (!fed && this.rng.chance(0.5)) {
      const lean = Math.sign(this.rules.wind) * (this.rng.chance(Math.abs(this.rules.wind)) ? 1 : 0) || this.rng.int(3) - 1;
      const j = (y - 1) * this.rules.width + x + lean;
      if (y > 0 && x + lean >= 0 && x + lean < this.rules.width && this.cells[j] === M.air && !this.moved[j]) this.swap(i, j);
    }
  }

  /** Turn water it touches into more plant, unless that spot is already crowded. */
  private grow(x: number, y: number): void {
    const { cells, rng, rules: { width: w, height: h, growth } } = this;
    const nx = x + rng.int(3) - 1;
    const ny = y + rng.int(3) - 1;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h || cells[ny * w + nx] !== M.water || !rng.chance(growth)) return;
    let crowd = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (nx + dx >= 0 && nx + dx < w && ny + dy >= 0 && ny + dy < h && cells[(ny + dy) * w + nx + dx] === M.plant) crowd++;
    }
    if (crowd <= 2) this.put(ny * w + nx, M.plant);
  }
  private freeze(x: number, y: number): void {
    const { cells, rng, rules: { width: w, height: h } } = this;
    const nx = x + rng.int(3) - 1;
    const ny = y + rng.int(3) - 1;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
    const there = cells[ny * w + nx];
    if (there === M.steam || (there === M.water && rng.chance(0.004))) this.put(ny * w + nx, there === M.steam ? M.water : M.ice);
  }
  private pour(i: number, x: number, y: number): void {
    const { width: w, height: h } = this.rules;
    const j = this.rng.chance(0.5) && y < h - 1 ? i + w : this.rng.chance(0.5) ? (x > 0 ? i - 1 : i) : x < w - 1 ? i + 1 : i;
    if (this.cells[j] === M.air && this.rng.chance(0.5)) this.put(j, M.water);
  }

  // Scenes ---------------------------------------------------------------------

  private build(scene: SandScene): void {
    const { width: w, height: h } = this.rules;
    const { rng } = this;
    // Scenes are drawn on a 240 by 148 page and scaled to the grid.
    const box = (x: number, y: number, bw: number, bh: number, m: Material, fill = 1) => {
      for (let j = Math.round((y / 148) * h); j < Math.round(((y + bh) / 148) * h); j++) {
        for (let i = Math.round((x / 240) * w); i < Math.round(((x + bw) / 240) * w); i++) if (i >= 0 && j >= 0 && i < w && j < h && (fill === 1 || rng.chance(fill))) this.put(j * w + i, M[m]);
      }
    };
    /** A hill whose top follows `top`, in page units. */
    const land = (top: (x: number) => number, m: Material) => {
      for (let x = 0; x < 240; x++) box(x, top(x), 1, 148 - top(x), m);
    };
    switch (scene) {
      case 'garden':
        land((x) => 134 - 9 * Math.sin(x / 26) - 5 * Math.sin(x / 11), 'sand');
        land((x) => 140 - 9 * Math.sin(x / 26) - 5 * Math.sin(x / 11), 'stone');
        for (let k = 0; k < 9; k++) {
          const x = 14 + k * 26 + rng.int(8);
          box(x, 131 - 9 * Math.sin(x / 26) - 5 * Math.sin(x / 11), 2, 3, 'plant');
        }
        box(30, 44, 44, 3, 'wood');
        box(160, 66, 50, 3, 'wood');
        box(184, 60, 2, 6, 'plant');
        box(50, 38, 2, 6, 'plant');
        break;
      case 'volcano':
        land((x) => Math.min(140, 46 + Math.abs(x - 92) * 1.05 + 3 * Math.sin(x / 5)), 'stone');
        box(82, 44, 20, 78, 'lava');
        box(78, 42, 4, 24, 'stone');
        box(102, 62, 4, 10, 'air');
        box(170, 104, 70, 38, 'air');
        box(176, 110, 64, 32, 'water');
        for (let k = 0; k < 10; k++) box(114 + k * 6, 63 + k * 6.3, 1, 4, 'plant');
        break;
      case 'cabin':
        box(0, 136, 240, 12, 'stone');
        for (const [x, wide] of [[34, 62], [144, 62]] as const) {
          box(x, 92, 3, 44, 'wood');
          box(x + wide - 3, 92, 3, 44, 'wood');
          box(x, 110, wide, 3, 'wood');
          for (let k = 0; k < 20; k++) box(x - 6 + k * 1.9, 90 - k, wide + 12 - k * 3.8, 2, 'wood');
        }
        box(37, 130, 26, 6, 'oil');
        box(96, 126, 48, 10, 'plant', 0.5);
        box(44, 126, 6, 6, 'fire');
        box(0, 14, 240, 2, 'air');
        break;
      case 'fuse': {
        box(0, 142, 240, 6, 'stone');
        for (let k = 0; k < 5; k++) {
          const y = 26 + k * 23;
          box(k % 2 ? 26 : 0, y + 3, 214, 3, 'stone');
          box(k % 2 ? 28 : 2, y, 210, 3, 'powder');
          // A vine carries the flame down to the next shelf.
          if (k < 4) box(k % 2 ? 24 : 213, y, 3, 25, 'plant');
          for (let q = 0; q < 6; q++) box(40 + q * 32, y - 5, 6, 5, q % 2 ? 'powder' : 'plant');
        }
        box(2, 20, 5, 6, 'fire');
        break;
      }
      case 'hourglass':
        for (let y = 0; y < 148; y++) {
          const half = 2 + Math.max(0, Math.abs(y - 74) - 2) * 1.15;
          const edge = Math.min(half, 78);
          box(0, y, 120 - edge, 1, 'stone');
          box(120 + edge, y, 120 - edge, 1, 'stone');
          if (y > 16 && y < 70) box(120 - edge, y, edge * 2, 1, 'sand');
        }
        break;
      case 'glacier':
        land((x) => 128 - 26 * Math.exp(-(((x - 40) / 34) ** 2)) - 20 * Math.exp(-(((x - 205) / 26) ** 2)), 'stone');
        land((x) => 200 - 128 * Math.exp(-(((x - 48) / 44) ** 2)), 'ice');
        box(86, 118, 86, 14, 'water');
        box(198, 86, 14, 22, 'lava');
        box(194, 84, 4, 22, 'stone');
        for (let k = 0; k < 8; k++) box(150 + k * 5, 121 - k * 2, 2, 3, 'plant');
        break;
      case 'empty':
        box(0, 142, 240, 6, 'stone');
        break;
    }
    this.moved.fill(0);
  }

  // Looking and rewinding ------------------------------------------------------

  /** How many cells hold each material. */
  count(): number[] {
    const n = MATERIALS.map(() => 0);
    for (const c of this.cells) n[c]!++;
    return n;
  }
  snapshot() {
    return { rules: { ...this.rules }, steps: this.steps, rng: this.rng.state, cells: this.cells.slice(), age: this.age.slice(), tone: this.tone.slice() };
  }
  restore(s: ReturnType<SandSim['snapshot']>): void {
    this.rules = { ...s.rules };
    this.steps = s.steps;
    this.rng.state = s.rng;
    this.cells = s.cells.slice();
    this.age = s.age.slice();
    this.tone = s.tone.slice();
    this.moved = new Uint8Array(s.cells.length);
  }
  stats(): Record<string, number> {
    const n = this.count();
    return { step: this.steps, ...Object.fromEntries(MATERIALS.map((m, i) => [m, n[i]! / this.cells.length])) };
  }
}
