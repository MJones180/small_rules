import type { Puzzle } from './puzzle';

export interface Level extends Puzzle {
  title: string;
  note: string;
}

/** Found by `npm run levels`, which screens out dull, trivial, and unfair candidates. */
export const LEVELS: Level[] = [
  { title: 'The pursuer', note: 'One species is after the other. How badly does it want it?', species: 2, matrix: [0, 0.8, -0.9, -0.2], hidden: [1], seed: 73420 },
  { title: 'Cold shoulder', note: 'Something here keeps its distance. Watch the gaps.', species: 2, matrix: [-0.9, 0.6, -0.9, 0.2], hidden: [2], seed: 77332 },
  { title: 'Elbow room', note: 'How does a species feel about its own kind?', species: 2, matrix: [0, -0.4, 0.7, -1], hidden: [3], seed: 44732 },
  { title: 'Two unknowns', note: 'Change one value at a time and see what moves.', species: 2, matrix: [0.3, -0.3, 0.9, -0.6], hidden: [2, 3], seed: 86251 },
  { title: 'Escort', note: 'Tight company, constant motion.', species: 2, matrix: [-0.4, 0.8, -0.8, 0.4], hidden: [0, 1, 3], seed: 17991 },
  { title: 'Third party', note: 'A newcomer changes how the other two behave.', species: 3, matrix: [-0.5, -0.7, 0.7, 0.7, -0.9, -0.8, -1, -0.5, 0.2], hidden: [3, 4], seed: 15502 },
  { title: 'Core and shell', note: 'Who sits in the middle, and who gathers around?', species: 3, matrix: [0.5, -0.5, -0.6, 1, -0.7, -0.8, 0.8, 0, -0.7], hidden: [4, 5, 6], seed: 59557 },
  { title: 'Loose alliance', note: 'Most of the page is missing. Start with the fastest species.', species: 3, matrix: [-0.3, -0.6, 0.9, 0.3, -0.7, 0.7, -0.7, -0.4, 0.5], hidden: [2, 4, 5, 6, 8], seed: 31024 },
  { title: 'Colony', note: 'Slow, patient, and very particular about neighbors.', species: 3, matrix: [-0.6, 0, 0.7, -0.8, 0.8, 0.7, -0.4, -0.7, -0.7], hidden: [0, 2, 4, 5, 7, 8], seed: 22642 },
  { title: 'Nearly blank', note: 'Two values to go on. The rest is observation.', species: 3, matrix: [-0.9, 0.5, -0.4, -0.8, 0.7, -0.9, 0.7, 0.9, 0], hidden: [0, 1, 2, 3, 4, 6, 7], seed: 99992 },
];
