import { Rng } from '../rng';

export interface SwallowLevel {
  name: string;
  /** How many others share the water. */
  crowd: number;
  pace: number;
  /** How often a newcomer hunts instead of drifting. */
  hunters: number;
  seconds: number;
}
export const SWALLOW_LEVELS: SwallowLevel[] = [
  { name: 'Still pond', crowd: 26, pace: 0.6, hunters: 0, seconds: 120 },
  { name: 'Open water', crowd: 28, pace: 0.8, hunters: 0.12, seconds: 120 },
  { name: 'The deep', crowd: 28, pace: 0.9, hunters: 0.22, seconds: 120 },
];
export const WIN_SIZE = 46;
const START = 9;
const W = 680;
const H = 420;
interface Cell { x: number; y: number; vx: number; vy: number; r: number; hunts: boolean }

export class SwallowGame {
  me = { x: W / 2, y: H / 2, vx: 0, vy: 0, r: START, tx: W / 2, ty: H / 2 };
  others: Cell[] = [];
  steps = 0;
  eaten = 0;
  dead = false;
  private rng: Rng;
  constructor(readonly level: SwallowLevel, seed = 1) {
    this.rng = new Rng(seed);
    while (this.others.length < level.crowd) this.arrive(true);
  }
  /** Newcomers are sized around the player, so there is always a meal and always a threat. */
  private arrive(anywhere = false): void {
    const { rng, me, level } = this;
    const r = Math.min(80, Math.max(4, me.r * (rng.chance(0.62) ? rng.range(0.35, 0.85) : rng.range(1.15, 2.1))));
    const side = rng.int(4);
    let x = side === 0 ? -r : side === 1 ? W + r : rng.range(0, W);
    let y = side === 2 ? -r : side === 3 ? H + r : rng.range(0, H);
    if (anywhere) {
      do [x, y] = [rng.range(0, W), rng.range(0, H)];
      while (Math.hypot(x - me.x, y - me.y) < r + 110);
    }
    const a = Math.atan2(rng.range(0.1, 0.9) * H - y, rng.range(0.1, 0.9) * W - x);
    const v = level.pace * rng.range(0.5, 1.1) * (r > me.r ? 0.85 : 1.1);
    this.others.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r, hunts: r > me.r && rng.chance(level.hunters) });
  }
  step(): void {
    const { me, rng } = this;
    this.steps++;
    // Bigger bodies are slower.
    const top = 3.1 - me.r * 0.022;
    const dx = me.tx - me.x;
    const dy = me.ty - me.y;
    const d = Math.hypot(dx, dy);
    const want = Math.min(top, d * 0.12);
    me.vx += ((d ? dx / d : 0) * want - me.vx) * 0.16;
    me.vy += ((d ? dy / d : 0) * want - me.vy) * 0.16;
    me.x = Math.min(W - me.r, Math.max(me.r, me.x + me.vx));
    me.y = Math.min(H - me.r, Math.max(me.r, me.y + me.vy));
    this.others = this.others.filter((o) => {
      const gx = me.x - o.x;
      const gy = me.y - o.y;
      const gap = Math.hypot(gx, gy) || 1;
      if (o.hunts && gap < o.r + 130 && o.r > me.r * 1.05) {
        const v = Math.hypot(o.vx, o.vy);
        o.vx += (gx / gap) * 0.03;
        o.vy += (gy / gap) * 0.03;
        const k = Math.max(v, 0.6) / Math.hypot(o.vx, o.vy);
        o.vx *= k;
        o.vy *= k;
      }
      o.x += o.vx;
      o.y += o.vy;
      // Swallowing takes a real overlap, not a graze.
      if (gap < Math.max(o.r, me.r) * 0.85) {
        if (o.r < me.r * 0.95) {
          me.r = Math.sqrt(me.r * me.r + o.r * o.r * 0.3);
          this.eaten++;
          return false;
        }
        if (o.r > me.r * 1.05) this.dead = true;
      }
      return o.x > -o.r - 5 && o.x < W + o.r + 5 && o.y > -o.r - 5 && o.y < H + o.r + 5;
    });
    if (this.others.length < this.level.crowd && rng.chance(0.25)) this.arrive();
  }
  get left(): number {
    return Math.max(0, this.level.seconds - this.steps / 60);
  }
  get won(): boolean {
    return !this.dead && this.me.r >= WIN_SIZE;
  }
}
/** Tries sixteen headings and takes the one that nears a meal without nearing a threat. */
export function swallowBot(g: SwallowGame): void {
  const { me } = g;
  let best = -Infinity;
  let to: [number, number] = [me.x, me.y];
  for (let k = 0; k <= 16; k++) {
    const reach = k === 16 ? 0 : 60;
    const x = Math.min(W - me.r, Math.max(me.r, me.x + Math.cos((k * Math.PI) / 8) * reach));
    const y = Math.min(H - me.r, Math.max(me.r, me.y + Math.sin((k * Math.PI) / 8) * reach));
    let score = 0;
    let meal = 0;
    for (const o of g.others) {
      const d = Math.hypot(o.x + o.vx * 22 - x, o.y + o.vy * 22 - y);
      if (o.r < me.r * 0.95) meal = Math.max(meal, (o.r * o.r) / (d + 25));
      else score -= Math.max(0, o.r + me.r + 45 - Math.min(d, Math.hypot(o.x - x, o.y - y))) ** 2;
    }
    score += (meal / me.r) * 60;
    if (score > best) [best, to] = [score, [x, y]];
  }
  [me.tx, me.ty] = to;
}
