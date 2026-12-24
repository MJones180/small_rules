import { LINKS, type CreatureBody } from './creatures';

const link = (pairs: [number, number][]): number[] => pairs.map(([a, b]) => LINKS.findIndex(([x, y]) => x === Math.min(a, b) && y === Math.max(a, b))).sort((a, b) => a - b);
/** Joints next to each other in the list are always linked, so every body holds together. */
export const SPINE = link([[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]]);
const body = (joints: CreatureBody['joints'], extra: [number, number][]): CreatureBody => ({ joints, links: [...new Set([...SPINE, ...link(extra)])].sort((a, b) => a - b) });

/** Starting points for drawing a body. */
export const BODIES: { name: string; about: string; body: CreatureBody }[] = [
  { name: 'Hopper', about: 'A tall frame on two feet', body: body([[-14, 0, 0.9], [-20, 24, 0.5], [-8, 42, 0.5], [10, 42, 0.5], [18, 22, 0.5], [12, 0, 0.9]], [[1, 4], [0, 4], [1, 5], [2, 4], [1, 3]]) },
  { name: 'Worm', about: 'Low, long, and bendy', body: body([[-32, 0, 0.8], [-19, 15, 0.3], [-6, 0, 0.5], [7, 15, 0.3], [20, 0, 0.8], [32, 15, 0.3]], [[0, 2], [2, 4], [1, 3], [3, 5]]) },
  { name: 'Table', about: 'A stiff top with a leg at each end', body: body([[-24, 0, 0.9], [-24, 22, 0.5], [-8, 28, 0.5], [8, 28, 0.5], [24, 22, 0.5], [24, 0, 0.9]], [[1, 3], [2, 4], [0, 2], [3, 5], [1, 4]]) },
  { name: 'Wheel', about: 'A ring that may learn to roll', body: body([[-10, 0, 0.8], [-21, 18, 0.8], [-10, 36, 0.8], [10, 36, 0.8], [21, 18, 0.8], [10, 0, 0.8]], [[0, 5], [0, 3], [1, 4], [2, 5]]) },
];
