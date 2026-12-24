import type { LabMode } from '../store/codec';

/** What a step asks for. The first three are ticked by winning. The last is ticked by having a go. */
export type StepTask =
  | { lesson: string }
  /** A link to a puzzle level or a game level, which is also where its record is kept. */
  | { puzzle: 'puzzle' | 'rulebook' | 'recipe'; level: number }
  | { game: string }
  | { daily: true }
  | { tryOut: 'universe' | 'body' | 'level' | 'bench'; on?: LabMode; preset?: string };
export interface JourneyStep {
  id: string;
  title: string;
  why: string;
  task: StepTask;
}
export interface Chapter {
  title: string;
  idea: string;
  steps: JourneyStep[];
}

export const JOURNEY: Chapter[] = [
  {
    title: 'Push and pull', idea: 'Dots that feel a tug toward some neighbors and away from others are enough to build a cell.',
    steps: [
      { id: 'settle', title: 'Stop the chase', why: 'See what one number in the rules can do.', task: { lesson: 'settle' } },
      { id: 'cell', title: 'Build a cell', why: 'Use four numbers to wrap one kind of dot in another.', task: { lesson: 'cell' } },
      { id: 'attraction', title: 'Find a hidden rule', why: 'Now work backward: watch a dish and work out its numbers.', task: { puzzle: 'puzzle', level: 1 } },
    ],
  },
  {
    title: 'Moving as one', idea: 'A flock has no leader. Each bird copies its nearest neighbors, and the crowd turns together.',
    steps: [
      { id: 'flock', title: 'Turn a swarm into a flock', why: 'Find the rule that makes them agree.', task: { lesson: 'flock' } },
      { id: 'herd', title: 'Herd some sheep', why: 'The same rules, but now you are the hawk.', task: { game: 'herd-1' } },
      { id: 'bench-flock', title: 'Find where a flock falls apart', why: 'Run dozens of flocks at once and read the answer off a graph.', task: { tryOut: 'bench', on: 'flock', preset: 'Starlings' } },
    ],
  },
  {
    title: 'Life on a grid', idea: 'Squares that only count their neighbors can grow, copy themselves, and burn down a forest.',
    steps: [
      { id: 'explode', title: 'Set Life off', why: 'Change one rule of the most famous grid there is.', task: { lesson: 'explode' } },
      { id: 'rulebook', title: 'Read a rulebook', why: 'Step a grid by hand and fill in the rule that is missing.', task: { puzzle: 'rulebook', level: 1 } },
      { id: 'lamps', title: 'Light the lamps', why: 'Place a few cells and let the rules carry them.', task: { game: 'lamps-1' } },
      { id: 'garden', title: 'Make the desert bloom', why: 'Grids can hold water, sand, and plants too.', task: { lesson: 'garden' } },
    ],
  },
  {
    title: 'Patterns from nothing', idea: 'Two chemicals that spread at different speeds paint spots, stripes, and coral.',
    steps: [
      { id: 'stripes', title: 'Turn spots into stripes', why: 'A tiny change of recipe gives a different animal.', task: { lesson: 'stripes' } },
      { id: 'recipe', title: 'Match a pattern', why: 'Find the recipe from the picture alone.', task: { puzzle: 'recipe', level: 1 } },
      { id: 'fragile', title: 'How fragile is life?', why: 'Find the edge between a living blob and an empty dish.', task: { lesson: 'fragile' } },
    ],
  },
  {
    title: 'Tipping points', idea: 'Push a system a little and nothing happens. Push it a little more and everything does.',
    steps: [
      { id: 'curve', title: 'Flatten the curve', why: 'Keep an illness from hitting everyone at once.', task: { lesson: 'curve' } },
      { id: 'bench-epidemic', title: 'How many vaccines are enough?', why: 'Test every answer from none to nearly all.', task: { tryOut: 'bench', on: 'epidemic', preset: 'Outbreak' } },
      { id: 'fire', title: 'Stop a fire', why: 'A gap in the right place protects everything behind it.', task: { game: 'fire-1' } },
      { id: 'collapse', title: 'Break an ecosystem', why: 'Harder than it sounds, because life adapts.', task: { lesson: 'collapse' } },
    ],
  },
  {
    title: 'Improvement without a designer', idea: 'Copy what works, change it a little, and repeat. That is all evolution needs.',
    steps: [
      { id: 'mutation', title: 'Where new ideas come from', why: 'See why evolution stalls when copies are perfect.', task: { lesson: 'mutation' } },
      { id: 'pocket', title: 'Escape the pocket', why: 'Evolution chases the score you give it, even into a dead end.', task: { lesson: 'pocket' } },
      { id: 'race', title: 'Bet on a runner', why: 'Judge evolved bodies by their first few strides.', task: { game: 'race-1' } },
      { id: 'body', title: 'Draw your own creature', why: 'Give it a body, and let evolution teach it to walk.', task: { tryOut: 'body', on: 'creatures', preset: 'First steps' } },
    ],
  },
  {
    title: 'Make your own', idea: 'You know the pieces now. Put them together.',
    steps: [
      { id: 'universe', title: 'Breed a universe', why: 'Evolve the rules of attraction themselves until they do something you like.', task: { tryOut: 'universe', on: 'particles', preset: 'Chase' } },
      { id: 'level', title: 'Make a level', why: 'Draw a game level, beat it, and send it to a friend.', task: { tryOut: 'level' } },
      { id: 'daily', title: 'Solve a puzzle of the day', why: 'Three new ones appear every day.', task: { daily: true } },
    ],
  },
];
export const STEPS: JourneyStep[] = JOURNEY.flatMap((c) => c.steps);
