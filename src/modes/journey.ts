import type { PuzzleKind } from './mode';
import type { LabMode } from '../store/codec';

/** What a step asks for. The first three are ticked by solving. The last is ticked by having a go. */
export type StepTask =
  | { lesson: string }
  | { puzzle: PuzzleKind; level: number }
  | { daily: true }
  | { tryOut: 'dish' | 'universe' | 'body' | 'level' | 'bench'; on?: LabMode; preset?: string };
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
      { id: 'hawk', title: 'Send in a hawk', why: 'Watch fear cross the flock faster than any bird can fly.', task: { tryOut: 'dish', on: 'flock', preset: 'Hawk' } },
      { id: 'bench-flock', title: 'Find where a flock falls apart', why: 'Run dozens of flocks at once and read the answer off a graph.', task: { tryOut: 'bench', on: 'flock', preset: 'Starlings' } },
    ],
  },
  {
    title: 'Gravity', idea: 'One rule about pulling builds planets out of dust, and keeps them from falling.',
    steps: [
      { id: 'worlds', title: 'Grow some planets', why: 'Start with nothing but dust and a star.', task: { tryOut: 'dish', on: 'gravity', preset: 'New worlds' } },
      { id: 'orbits', title: 'Save the solar system', why: 'Find out what orbits need in order to last.', task: { lesson: 'orbits' } },
      { id: 'eight', title: 'Disturb three circling stars', why: 'Three stars can share one path, until somebody adds a moon.', task: { tryOut: 'dish', on: 'gravity', preset: 'Figure eight' } },
    ],
  },
  {
    title: 'How orbits work', idea: 'An orbit is a fall that keeps missing. Change the speed, and you change the shape of the fall.',
    steps: [
      { id: 'ellipse', title: 'Watch a planet speed up', why: 'See why the near side of an orbit is always the fast side.', task: { tryOut: 'dish', on: 'gravity', preset: 'Ellipse' } },
      { id: 'circle', title: 'Make an orbit circular', why: 'Find the one speed that makes a circle.', task: { lesson: 'circle' } },
      { id: 'launch', title: 'Launch a rocket', why: 'Going up is easy. Find out what it takes to stay there.', task: { tryOut: 'dish', on: 'gravity', preset: 'Launch' } },
      { id: 'transfer', title: 'Fly to a higher orbit', why: 'Two short burns, the way real missions get to Mars.', task: { tryOut: 'dish', on: 'gravity', preset: 'Change orbits' } },
      { id: 'meet', title: 'Catch a space station', why: 'It is ahead of you, so slow down. Find out why that works.', task: { tryOut: 'dish', on: 'gravity', preset: 'Catch up' } },
      { id: 'slingshot', title: 'Steal speed from a planet', why: 'Find out how the Voyager probes left the solar system.', task: { tryOut: 'dish', on: 'gravity', preset: 'Slingshot' } },
      { id: 'moon', title: 'Fly to the Moon', why: 'Put it all together: pick your moment, coast, and brake.', task: { tryOut: 'dish', on: 'gravity', preset: 'Moon trip' } },
      { id: 'trojans', title: 'Find where dust is safe', why: 'Turn along with a planet, and watch where dust can stay.', task: { tryOut: 'dish', on: 'gravity', preset: 'Trojans' } },
    ],
  },
  {
    title: 'Life on a grid', idea: 'Squares that only count their neighbors can grow, copy themselves, and burn down a forest.',
    steps: [
      { id: 'explode', title: 'Fill the grid with life', why: 'Change one rule of the most famous grid there is.', task: { lesson: 'explode' } },
      { id: 'rulebook', title: 'Fill in a rulebook', why: 'Step a grid by hand and fill in the rule that is missing.', task: { puzzle: 'rulebook', level: 1 } },
      { id: 'lamps', title: 'Light the lamps', why: 'Place a few cells and predict where the rules will carry them.', task: { puzzle: 'lamps', level: 1 } },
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
      { id: 'bench-fire', title: 'When does a whole forest burn?', why: 'Plant it a little thicker each time, and find where one spark takes everything.', task: { tryOut: 'bench', on: 'automata', preset: 'Dry forest' } },
      { id: 'fuse', title: 'Cut a fuse', why: 'Clear a gap with Air before the flame arrives, and everything past it is safe.', task: { tryOut: 'dish', on: 'sand', preset: 'Fuse' } },
      { id: 'collapse', title: 'Make an ecosystem collapse', why: 'Harder than it sounds, because life adapts.', task: { lesson: 'collapse' } },
    ],
  },
  {
    title: 'Evolution', idea: 'Copy what works, change it a little, and repeat. That is all evolution needs.',
    steps: [
      { id: 'mutation', title: 'Get evolution unstuck', why: 'See why evolution stalls when copies are perfect.', task: { lesson: 'mutation' } },
      { id: 'pocket', title: 'Escape a dead end', why: 'Evolution chases the score you give it, even into a dead end.', task: { lesson: 'pocket' } },
      { id: 'body', title: 'Draw your own creature', why: 'Give it a body, and let evolution teach it to walk.', task: { tryOut: 'body', on: 'creatures', preset: 'First steps' } },
    ],
  },
  {
    title: 'Make your own', idea: 'You know the pieces now. Put them together.',
    steps: [
      { id: 'universe', title: 'Evolve new rules', why: 'Let evolution work on the Attraction grid itself until it does something you like.', task: { tryOut: 'universe', on: 'particles', preset: 'Chase' } },
      { id: 'level', title: 'Make a puzzle', why: 'Draw a Lamplighter level, solve it, and send it to a friend.', task: { tryOut: 'level' } },
      { id: 'daily', title: 'Solve a puzzle of the day', why: 'Four new ones appear every day.', task: { daily: true } },
    ],
  },
];
export const STEPS: JourneyStep[] = JOURNEY.flatMap((c) => c.steps);
