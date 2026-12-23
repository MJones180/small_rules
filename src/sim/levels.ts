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
  { title: 'One clue', note: 'Only one feeling is written down. Work outward from it.', species: 2, matrix: [-0.7, 0.5, -0.9, -0.5], hidden: [0, 1, 3], seed: 28408 },
  { title: 'Blank slate', note: 'Two species and nothing given. Four feelings to find.', species: 2, matrix: [0.5, -0.8, 0.7, -0.5], hidden: [0, 1, 2, 3], seed: 92472 },
  { title: 'Runaway', note: 'Everything here moves fast. Slow it down and look again.', species: 2, matrix: [-0.9, 0.5, -1, 0.9], hidden: [0, 1, 2, 3], seed: 10088 },
  { title: 'Reluctant guest', note: 'One species is unwelcome. By whom, and how much?', species: 3, matrix: [0.2, -0.6, 0.5, 0.6, -0.5, -0.5, -0.4, -0.7, -0.7], hidden: [2, 6, 7], seed: 25435 },
  { title: 'One bond', note: 'Nearly everyone dislikes everyone. Find the exception.', species: 3, matrix: [-0.6, -0.9, -0.8, 0.1, -0.6, 0.8, -0.3, -0.6, -0.5], hidden: [0, 1, 2, 5], seed: 72016 },
  { title: 'Quiet majority', note: 'Little moves here, so the gaps have to do the talking.', species: 3, matrix: [-1, 0.5, -0.6, -0.4, -0.8, 0, 0, -0.8, 0], hidden: [0, 1, 2, 3, 7], seed: 21407 },
  { title: 'Round robin', note: 'Each one is after somebody. Settle who chases whom first.', species: 3, matrix: [-0.5, 0.9, -0.4, -1, -0.5, 0.7, 0.9, 0.6, -0.8], hidden: [0, 2, 3, 4, 7, 8], seed: 82565 },
  { title: 'Stampede', note: 'Fast, crowded, and almost unlabeled.', species: 3, matrix: [-0.8, -0.1, -0.7, 0.8, 0.6, -1, -0.9, 0.4, -0.7], hidden: [0, 2, 3, 4, 5, 6, 7], seed: 65957 },
  { title: 'Four of a kind', note: 'A fourth species joins. Sixteen feelings, four of them missing.', species: 4, matrix: [-0.1, -1, 0.1, -1, 0.8, 0.1, -0.9, -1, -0.4, 0.9, -0.8, 0.6, -0.7, -0.8, -0.5, -1], hidden: [3, 10, 11, 12], seed: 60071 },
  { title: 'Master class', note: 'One value to go on. Good luck.', species: 3, matrix: [-0.9, -1, -0.4, 1, -0.5, -0.5, -0.9, 0.9, -0.1], hidden: [0, 1, 2, 3, 4, 5, 6, 7], seed: 34231 },
];
