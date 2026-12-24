import { G, type GravitySim } from './gravity';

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

/** Angles, from the nearest point, that cut a closed orbit into stretches of equal time. */
export function equalTimes(o: Orbit, parts: number): number[] {
  const e = o.stretch;
  return Array.from({ length: parts + 1 }, (_, k) => {
    const mean = (2 * Math.PI * k) / parts;
    // Kepler's equation has no direct solution, so close in on it.
    let E = e > 0.8 ? Math.PI : mean;
    for (let i = 0; i < 30; i++) E -= (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E));
    const turn = 2 * Math.atan(Math.sqrt((1 + e) / (1 - e)) * Math.tan(E / 2));
    return turn < -1e-9 || (k === parts && turn < 1) ? turn + 2 * Math.PI : turn;
  });
}
