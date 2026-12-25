import { G, GravitySim } from './gravity';

/** The shape of one body's path around another, worked out from where it is and how fast it moves. */
export interface Orbit {
  /** Index of the body it goes around. */
  around: number;
  /** 0 is a circle, just under 1 a long thin ellipse, and 1 or more never comes back. */
  stretch: number;
  nearest: number;
  /** Infinity when it is leaving for good. */
  farthest: number;
  /** Steps for one trip around. Infinity when it is leaving for good. */
  period: number;
  distance: number;
  /** Speed as seen from the body it goes around. */
  speed: number;
  /** Direction of the nearest point, in radians. */
  tilt: number;
  /** 1 when it turns the way the scenes do, -1 the other way. */
  way: 1 | -1;
}

/** The heavier body that pulls hardest on this one, or -1. */
export function anchorOf(sim: GravitySim, i: number): number {
  let best = -1;
  let most = 0;
  for (let j = 0; j < sim.n; j++) {
    if (j === i || sim.mass[j]! <= sim.mass[i]!) continue;
    const d2 = (sim.x[j]! - sim.x[i]!) ** 2 + (sim.y[j]! - sim.y[i]!) ** 2;
    if (sim.mass[j]! / d2 > most) [best, most] = [j, sim.mass[j]! / d2];
  }
  return best;
}

/**
 * The orbit a body would follow if only it and its anchor existed. Null when
 * there is nothing to go around, or when gravity does not fade as ours does,
 * because then paths are not ellipses at all.
 */
export function orbitOf(sim: GravitySim, i: number): Orbit | null {
  const around = anchorOf(sim, i);
  const mu = around < 0 ? 0 : G * sim.rules.pull * (sim.mass[around]! + sim.mass[i]!);
  if (!mu || sim.rules.fade !== 2) return null;
  const x = sim.x[i]! - sim.x[around]!;
  const y = sim.y[i]! - sim.y[around]!;
  const vx = sim.vx[i]! - sim.vx[around]!;
  const vy = sim.vy[i]! - sim.vy[around]!;
  const distance = Math.hypot(x, y);
  const speed = Math.hypot(vx, vy);
  if (!distance) return null;
  // The energy of motion minus the depth of the well. Below zero, it can never climb out.
  const energy = speed ** 2 / 2 - mu / distance;
  // How much it swings around. This never changes, so it must hurry when close.
  const swing = x * vy - y * vx;
  const ex = (vy * swing) / mu - x / distance;
  const ey = (-vx * swing) / mu - y / distance;
  const stretch = Math.hypot(ex, ey);
  const nearest = swing ** 2 / mu / (1 + stretch);
  const half = -mu / (2 * energy);
  const bound = energy < 0 && stretch < 1;
  return {
    around, stretch, nearest, distance, speed,
    farthest: bound ? half * (1 + stretch) : Infinity,
    period: bound ? 2 * Math.PI * Math.sqrt(half ** 3 / mu) : Infinity,
    tilt: stretch > 1e-4 ? Math.atan2(ey, ex) : Math.atan2(y, x),
    way: swing < 0 ? -1 : 1,
  };
}

/** Points on an orbit, measured from the body it goes around. */
export function orbitPath(o: Orbit, points: number, reach: number): [number, number][] {
  const p = o.nearest * (1 + o.stretch);
  // An open path only exists on one side. Stop where it gets farther than `reach`.
  const limit = p / o.stretch / reach - 1 / o.stretch;
  const end = o.farthest <= reach ? Math.PI : Math.acos(Math.max(-1, Math.min(1, limit)));
  return Array.from({ length: points + 1 }, (_, k) => {
    const a = -end + (2 * end * k) / points;
    const r = p / (1 + o.stretch * Math.cos(a));
    return [Math.cos(a + o.tilt) * r, Math.sin(a + o.tilt) * r];
  });
}

/** Kepler's equation, for the angle E in E - e sin E = mean. It has no direct solution, so close in on it. */
function kepler(mean: number, e: number): number {
  let E = e > 0.8 ? Math.PI : mean;
  for (let i = 0; i < 30; i++) E -= (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E));
  return E;
}

/** Where a body on a closed orbit will be some steps from now, measured from what it goes around. */
export function later(o: Orbit, x: number, y: number, steps: number): [number, number] {
  const e = o.stretch;
  const a = (o.nearest + o.farthest) / 2;
  const turn = (Math.atan2(y, x) - o.tilt) * o.way;
  const E0 = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(turn / 2));
  const mean = E0 - e * Math.sin(E0) + (2 * Math.PI * steps) / o.period;
  const full = Math.PI * 2;
  const E = kepler(((mean % full) + full) % full, e);
  const [u, v] = [a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E) * o.way];
  return [u * Math.cos(o.tilt) - v * Math.sin(o.tilt), u * Math.sin(o.tilt) + v * Math.cos(o.tilt)];
}

/** How near two bodies going around the same star will come over the first one's next lap, once it has gone half way. */
export function closestPass(sim: GravitySim, i: number, j: number): number | null {
  const [a, b] = [orbitOf(sim, i), orbitOf(sim, j)];
  if (!a || !b || a.around !== b.around || a.period === Infinity || b.period === Infinity) return null;
  const [sx, sy] = [sim.x[a.around]!, sim.y[a.around]!];
  let least = Infinity;
  for (let k = 100; k <= 220; k++) {
    const t = (a.period * k) / 200;
    const [ax, ay] = later(a, sim.x[i]! - sx, sim.y[i]! - sy, t);
    const [bx, by] = later(b, sim.x[j]! - sx, sim.y[j]! - sy, t);
    least = Math.min(least, Math.hypot(ax - bx, ay - by));
  }
  return least;
}

/** The ship's flight as it will really go, with everything pulling on it, up to a little past its closest pass by a target. */
export interface Forecast {
  /** Ship x and y, then target x and y, for every other step. */
  path: [number, number, number, number][];
  /** Least distance from the target, and its place in the path. */
  least: number;
  at: number;
}
let scout: GravitySim | undefined;
export function forecast(sim: GravitySim, ship: number, target: number, steps = 900): Forecast | null {
  // Every body pulls on every other, so a crowd would take too long to run ahead.
  if (sim.n > 12 || sim.find(ship) < 0 || sim.find(target) < 0) return null;
  scout ??= new GravitySim();
  scout.restore(sim.snapshot());
  const out: Forecast = { path: [], least: Infinity, at: 0 };
  for (let k = 0; k < steps; k++) {
    const [i, j] = [scout.find(ship), scout.find(target)];
    if (i < 0 || j < 0) {
      // It may have hit the target, or something else on the way.
      const [x, y, tx, ty] = out.path.at(-1) ?? [0, 0, 0, 0];
      if (Math.hypot(x - tx, y - ty) < 10) [out.least, out.at] = [0, out.path.length - 1];
      break;
    }
    const spot: [number, number, number, number] = [scout.x[i]!, scout.y[i]!, scout.x[j]!, scout.y[j]!];
    const d = Math.hypot(spot[0] - spot[2], spot[1] - spot[3]);
    if (k % 2 === 0) out.path.push(spot);
    if (d < out.least) [out.least, out.at] = [d, out.path.length - 1];
    // Once it has met the target and moved well away, the rest is another story.
    if (out.least < 40 && out.path.length - out.at > 150) break;
    scout.step();
  }
  return out;
}

/** Angles, from the nearest point, that cut a closed orbit into stretches of equal time. */
export function equalTimes(o: Orbit, parts: number): number[] {
  const e = o.stretch;
  return Array.from({ length: parts + 1 }, (_, k) => {
    const mean = (2 * Math.PI * k) / parts;
    const E = kepler(mean, e);
    const turn = 2 * Math.atan(Math.sqrt((1 + e) / (1 - e)) * Math.tan(E / 2));
    return turn < -1e-9 || (k === parts && turn < 1) ? turn + 2 * Math.PI : turn;
  });
}
