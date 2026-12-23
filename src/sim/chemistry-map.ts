import { Rng } from './rng';

/** Recipes across the map: removal grows to the right, feed grows upward. */
export const MAP_RANGE = { kill: [0.045, 0.07], feed: [0.01, 0.08] } as const;

/**
 * The same reaction as the Chemistry screen, except that every spot follows
 * its own recipe. Neighboring recipes are nearly equal, so each place shows
 * what a whole dish with its recipe would do.
 */
export class ChemistryMap {
  readonly width = 340;
  readonly height = 210;
  v = new Float32Array(this.width * this.height);
  private u = new Float32Array(this.width * this.height).fill(1);
  private nextU = new Float32Array(this.width * this.height);
  private nextV = new Float32Array(this.width * this.height);

  constructor(seed = 1) {
    const rng = new Rng(seed);
    for (let k = 0; k < 420; k++) {
      const [cx, cy] = [rng.int(this.width - 6) + 3, rng.int(this.height - 6) + 3];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) this.v[(cy + dy) * this.width + cx + dx] = this.u[(cy + dy) * this.width + cx + dx] = 0.5;
    }
  }

  /** The recipe at a place on the map, with x and y from 0 to 1 and y counted from the top. */
  static recipe(x: number, y: number): { feed: number; kill: number } {
    const { kill, feed } = MAP_RANGE;
    return { kill: kill[0] + (kill[1] - kill[0]) * x, feed: feed[1] - (feed[1] - feed[0]) * y };
  }
  static place(feed: number, kill: number): { x: number; y: number } {
    const r = MAP_RANGE;
    return { x: (kill - r.kill[0]) / (r.kill[1] - r.kill[0]), y: (r.feed[1] - feed) / (r.feed[1] - r.feed[0]) };
  }

  react(): void {
    const { u, v, nextU, nextV, width: w, height: h } = this;
    for (let y = 0; y < h; y++) {
      const { feed } = ChemistryMap.recipe(0, y / (h - 1));
      const row = y * w;
      // The edges are walls here: opposite sides follow very different recipes.
      const up = (y ? y - 1 : 0) * w;
      const down = (y === h - 1 ? y : y + 1) * w;
      for (let x = 0; x < w; x++) {
        const l = x ? x - 1 : 0;
        const r = x === w - 1 ? x : x + 1;
        const i = row + x;
        const a = u[i]!;
        const b = v[i]!;
        const flowU = 0.2 * (u[up + x]! + u[down + x]! + u[row + l]! + u[row + r]!) + 0.05 * (u[up + l]! + u[up + r]! + u[down + l]! + u[down + r]!) - a;
        const flowV = 0.2 * (v[up + x]! + v[down + x]! + v[row + l]! + v[row + r]!) + 0.05 * (v[up + l]! + v[up + r]! + v[down + l]! + v[down + r]!) - b;
        const reaction = a * b * b;
        nextU[i] = a + flowU - reaction + feed * (1 - a);
        nextV[i] = b + 0.5 * flowV + reaction - (feed + MAP_RANGE.kill[0] + ((MAP_RANGE.kill[1] - MAP_RANGE.kill[0]) * x) / (w - 1)) * b;
      }
    }
    [this.u, this.nextU] = [nextU, u];
    [this.v, this.nextV] = [nextV, v];
  }
}
