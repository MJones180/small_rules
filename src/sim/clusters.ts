import { SpatialGrid } from './grid';
import { delta, type ParticleSim } from './particles';

/** A group of particles that all touch, directly or through one another. */
export interface Cluster {
  members: number[];
  x: number;
  y: number;
  /** Members of each species. */
  species: number[];
  /** How empty the middle is: 0 for a filled disc or worse, 1 for a perfect ring. */
  hollow: number;
  /** How strongly species sit at different depths: 0 mixed, near 1 for a clear core and skin. */
  layers: number;
}

const LINK = 0.24; // of reach, the same distance puzzles use
const DISC = 0.354; // spread of distances from the center of an evenly filled disc
const grid = new SpatialGrid();
let parent = new Int32Array(0);

const find = (i: number): number => {
  while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
  return i;
};

/** Groups of at least `min` particles, largest first. */
export function findClusters(sim: ParticleSim, min = 6): Cluster[] {
  const { n, x, y, species } = sim;
  const { width, height, reach } = sim.rules;
  const link = reach * LINK;
  if (parent.length < n) parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  // Cells wider than the link distance keep the grid small for short reaches.
  grid.build(x, y, n, width, height, Math.max(link, 10));
  const block = new Int32Array(9);
  for (let c = 0; c < grid.cols * grid.rows; c++) {
    if (grid.start[c] === grid.start[c + 1]) continue;
    const blocks = grid.block(c, block);
    for (let k = grid.start[c]!; k < grid.start[c + 1]!; k++) {
      const i = grid.order[k]!;
      for (let b = 0; b < blocks; b++) {
        for (let m = grid.start[block[b]!]!; m < grid.start[block[b]! + 1]!; m++) {
          const j = grid.order[m]!;
          if (j <= i) continue;
          const dx = delta(x[j]! - x[i]!, width);
          const dy = delta(y[j]! - y[i]!, height);
          if (dx * dx + dy * dy < link * link) {
            const [a, z] = [find(i), find(j)];
            if (a !== z) parent[a] = z;
          }
        }
      }
    }
  }
  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    const g = groups.get(root);
    if (g) g.push(i);
    else groups.set(root, [i]);
  }
  const out: Cluster[] = [];
  for (const members of groups.values()) if (members.length >= min) out.push(describe(members, sim, species));
  return out.sort((a, b) => b.members.length - a.members.length);
}

function describe(members: number[], sim: ParticleSim, species: Uint8Array): Cluster {
  const { x, y } = sim;
  const { width, height, species: S } = sim.rules;
  // Measure from one member so groups across the wrapping edge stay whole.
  const [ox, oy] = [x[members[0]!]!, y[members[0]!]!];
  let cx = 0;
  let cy = 0;
  for (const i of members) {
    cx += delta(x[i]! - ox, width);
    cy += delta(y[i]! - oy, height);
  }
  cx /= members.length;
  cy /= members.length;
  const count = new Array<number>(S).fill(0);
  const depth = new Array<number>(S).fill(0);
  let sum = 0;
  let square = 0;
  for (const i of members) {
    const d = Math.hypot(delta(x[i]! - ox, width) - cx, delta(y[i]! - oy, height) - cy);
    sum += d;
    square += d * d;
    count[species[i]!]!++;
    depth[species[i]!]! += d;
  }
  const mean = sum / members.length;
  const spread = Math.sqrt(Math.max(0, square / members.length - mean * mean)) / (mean || 1);
  const depths = depth.flatMap((d, s) => (count[s]! >= Math.max(3, members.length * 0.12) ? [d / count[s]!] : []));
  return {
    members, species: count,
    x: (ox + cx + width) % width, y: (oy + cy + height) % height,
    hollow: Math.max(0, 1 - spread / DISC),
    layers: depths.length > 1 ? Math.min(1, (Math.max(...depths) - Math.min(...depths)) / (mean || 1)) : 0,
  };
}
