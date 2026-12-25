import type { LabMode, Specimen } from '../store/codec';

export interface Reading {
  stats: Record<string, number>;
  /** Rules that differ from where the lesson began. */
  changed: string[];
  rules: Record<string, unknown>;
}
export interface Lesson {
  id: string;
  title: string;
  mode: LabMode;
  /** Starting preset. */
  preset: string;
  /** Rules to change from the preset before starting. */
  setup?: Record<string, unknown>;
  brief: string;
  goal: string;
  hint: string;
  learned: string;
  /** How far along, from 0 to 1. The goal is met at 1. */
  progress: (r: Reading) => number;
  /** A condition that must hold, in words, when it is being broken. */
  limit?: (r: Reading) => string | null;
  /** One way to do it. Used by the tests to prove each lesson can be finished. */
  answer: Record<string, unknown>;
}

const only = (allowed: string[], words: string) => (r: Reading) => (r.changed.every((k) => allowed.includes(k)) ? null : words);
/** How far `v` has come from `from` toward `to`. */
const toward = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));

export const LESSONS: Lesson[] = [
  {
    id: 'settle', title: 'Stop the chase', mode: 'particles', preset: 'Chase',
    brief: 'These clumps never rest, because each species chases one that runs away from it.',
    goal: 'Bring the dish almost to a standstill by changing only the Attraction grid.',
    hint: 'Chasing needs a one-sided feeling. Make each pair feel the same about each other: whatever A feels for B, let B feel for A.',
    learned: 'When feelings are mutual, every pair can find a distance that suits both, so motion dies away. One-sided feelings keep feeding energy in.',
    limit: only(['matrix'], 'Only the Attraction grid may change. Undo the other settings.'),
    progress: (r) => (r.changed.length ? toward(r.stats.speed!, 1.2, 0.2) : 0),
    answer: { matrix: [0.5, 0.2, 0.2, 0.2, 0.2, 0.5, 0.2, 0.2, 0.2, 0.2, 0.5, 0.2, 0.2, 0.2, 0.2, 0.5] },
  },
  {
    id: 'cell', title: 'Build a cell', mode: 'particles', preset: 'Lattice', setup: { matrix: [0, 0, 0, 0], reach: 45 },
    brief: 'Two species that feel nothing. Give them feelings, and make one wrap itself around the other.',
    goal: 'Get at least 60% of the particles into groups with a clear core and skin.',
    hint: 'The core should love itself. The skin should be drawn to the core but dislike its own kind, so it spreads out thinly.',
    learned: 'No rule mentions inside or outside. The layers come from who likes to be crowded and who does not.',
    limit: only(['matrix'], 'Only the Attraction grid may change. Undo the other settings.'),
    progress: (r) => Math.min(toward(r.stats.grouped!, 0, 0.6), toward(r.stats.layers!, 0, 0.45)),
    answer: { matrix: [0.8, 0.2, 0.6, -0.4] },
  },
  {
    id: 'explode', title: 'Fill the grid with life', mode: 'automata', preset: 'Game of Life',
    brief: 'In Conway’s Game of Life a dead cell needs exactly 3 living neighbors to be born. That balance keeps the grid mostly empty.',
    goal: 'Get more than 30% of the grid alive by editing a single number.',
    hint: 'Look at the rule that turns dead cells into living ones, and make birth a little easier.',
    learned: 'One number separates a world of small moving patterns from one that fills up with life. Interesting rules tend to sit right on such an edge.',
    limit: (r) => (r.changed.includes('one number') || r.changed.length === 0 ? null : 'That is more than one number. Undo until only one differs.'),
    progress: (r) => toward(r.stats.state1! / (r.stats.state0! + r.stats.state1!), 0.2, 0.3),
    answer: { birth: 2 },
  },
  {
    id: 'stripes', title: 'Turn spots into stripes', mode: 'chemistry', preset: 'Leopard',
    brief: 'A leopard and a tiger may be running the same reaction at slightly different settings.',
    goal: 'Fill more than 50% of the dish with stripes by moving only the Removal slider.',
    hint: 'Removal is what keeps spots apart and small. Ease it down a few notches, and give the pattern time to grow.',
    learned: 'Small changes in one rate switch the whole pattern. That may be how related animals ended up with such different coats.',
    limit: only(['kill'], 'Only Removal may change. Undo the other settings.'),
    progress: (r) => (r.changed.length ? toward(r.stats.coverage!, 0.2, 0.5) : 0),
    answer: { kill: 0.06 },
  },
  {
    id: 'fragile', title: 'How fragile is life?', mode: 'lenia', preset: 'Gliders',
    brief: 'These gliders look sturdy. Find out how little it takes to end them.',
    goal: 'Make every glider vanish while moving Tolerance by no more than 0.002.',
    hint: 'A lower tolerance means fewer places are good enough to grow in.',
    learned: 'Gliders survive only in a very narrow range of settings. With most rules close to these, nothing lives at all.',
    limit: (r) => (r.changed.some((k) => k !== 'tolerance') ? 'Only Tolerance may change. Undo the other settings.' : Math.abs((r.rules.tolerance as number) - 0.015) > 0.00201 ? 'That is too big a push. Stay within 0.002 of where it began.' : null),
    progress: (r) => (r.changed.length ? 1 - toward(r.stats.coverage!, 0.0005, 0.03) : 0),
    answer: { tolerance: 0.0132 },
  },
  {
    id: 'collapse', title: 'Make an ecosystem collapse', mode: 'evolution', preset: 'Meadow',
    brief: 'This world has been feeding itself for a long time. It looks stable.',
    goal: 'Drive everyone to extinction using only one slider under Environment.',
    hint: 'Raising costs only breeds thriftier organisms. Try cutting the food off instead, but let the population grow first: a crowd starves faster than a few.',
    learned: 'A steady hardship is something evolution can adapt to. A sudden famine in a crowded world is not: everyone goes hungry at once, before thriftier children can be born.',
    limit: (r) => (r.changed.length > 1 ? 'You have moved more than one slider. Undo until only one differs.' : null),
    progress: (r) => (r.changed.length ? 1 - toward(r.stats.population!, 0, 100) : 0),
    answer: { food: 5, after: 1500 },
  },
  {
    id: 'apart', title: 'Split one species into two', mode: 'evolution', preset: 'Divide',
    brief: 'Food is richer on the left. While everyone can cross, their genes keep mixing.',
    goal: 'Raise the wall, then wait until organisms on one side have stayed at least 25% larger, on average, than on the other for 2,000 steps.',
    hint: 'Raise wall is under World events. Then speed time up to 4× and watch the size chart. If the gap closes, the count starts again.',
    learned: 'Keep two groups apart in different conditions, and each adapts to its own side. Given long enough, one species becomes two. Nobody has to plan it.',
    progress: (r) => toward(r.stats.apart!, 0, 2000),
    answer: { wall: true },
  },
  {
    id: 'flock', title: 'Turn a swarm into a flock', mode: 'flock', preset: 'Gnats',
    brief: 'These gnats keep each other company but go nowhere. Something is missing.',
    goal: 'Get them to 90% agreement by moving only Matching.',
    hint: 'Matching makes each one copy the heading of its neighbors. Go past 1× and give the news time to spread.',
    learned: 'Nobody told the swarm where to go. Copying your neighbors is enough for hundreds to agree on a direction, and which direction it will be is anyone’s guess.',
    limit: only(['align'], 'Only Matching may change. Undo the other settings.'),
    progress: (r) => toward(r.stats.order!, 0.1, 0.9),
    answer: { align: 2.5 },
  },
  {
    id: 'orbits', title: 'Save the solar system', mode: 'gravity', preset: 'Planets', setup: { fade: 3.2 },
    brief: 'Here gravity fades much faster with distance than ours does. Every planet starts on a perfect circle, yet none of them can stay on it.',
    goal: 'Keep all five planets for 1,500 steps by moving only Fades with distance.',
    hint: 'Let gravity fade more gently. The planets start over each time you move the slider.',
    learned: 'When gravity fades with the cube of distance or faster, a circle is like a pencil on its tip: the slightest nudge ends it. Ours fades with the square, and so there are planets.',
    limit: (r) => (r.changed.some((k) => k !== 'fade') ? 'Only Fades with distance may change. Undo the other settings.' : r.changed.length && r.stats.planets! < 5 ? 'A planet is gone. Move the slider to start again.' : null),
    progress: (r) => (r.changed.length && r.stats.planets === 5 ? toward(r.stats.step!, 0, 1500) : 0),
    answer: { fade: 2 },
  },
  {
    id: 'circle', title: 'Make an orbit circular', mode: 'gravity', preset: 'Ellipse',
    brief: 'This planet starts at the point nearest its star, moving much faster than a circle there needs. So it overshoots, and climbs four times as far out before falling back.',
    goal: 'Turn its path into a circle, or very nearly one, by moving only Starting speed.',
    hint: 'It is too fast for a circle at that distance. Slow the start down a little at a time, and watch Shape under Study an orbit.',
    learned: 'At each distance there is one speed that makes a circle. A little faster and the other side of the orbit moves out. A little slower and it moves in.',
    limit: only(['spin'], 'Only Starting speed may change. Undo the other settings.'),
    progress: (r) => (r.changed.length ? toward(r.stats.stretch!, 0.598, 0.05) : 0),
    answer: { spin: 0.8 },
  },
  {
    id: 'curve', title: 'Flatten the curve', mode: 'epidemic', preset: 'Outbreak',
    brief: 'Left alone, about four in ten people end up ill at the same time. Suppose the hospitals can only cope with a quarter.',
    goal: 'See the outbreak through to its end without more than 25% ill at once, moving only Stay home.',
    hint: 'Set Stay home before the numbers climb, to 80% or more. Then speed time up to 4× and wait.',
    learned: 'Fewer meetings slow the spread, so the same illness is stretched over more time. Many people still caught it, but never too many at once.',
    limit: (r) => (r.changed.some((k) => k !== 'home') ? 'Only Stay home may change. Undo the other settings.' : r.stats.peak! > 0.25 ? 'More than 25% were ill at once. Press Start over and act sooner.' : null),
    progress: (r) => (r.changed.length === 0 ? 0 : r.stats.ill === 0 ? 1 : Math.min(0.95, r.stats.immune!)),
    answer: { home: 0.85 },
  },
  {
    id: 'garden', title: 'Make the desert bloom', mode: 'sand', preset: 'Garden', setup: { rain: 0 },
    brief: 'A few dry shoots sit on the sand. They have not grown at all.',
    goal: 'Cover 4% of the dish with plants, using only the Rain slider.',
    hint: 'Plants grow by drinking water they touch. Let it rain until pools form around them.',
    learned: 'Plants here are made of water and nothing else, so growth is limited by whatever is scarcest. Ecologists call that a limiting factor.',
    limit: only(['rain'], 'Only Rain may change. Undo the other settings.'),
    progress: (r) => toward(r.stats.plant!, 0.003, 0.04),
    answer: { rain: 0.5 },
  },
  {
    id: 'mutation', title: 'Get evolution unstuck', mode: 'creatures', preset: 'First steps', setup: { mutation: 0, elite: 0 },
    brief: 'These creatures copy their parents perfectly. They improve at first, by recombining what the first generation happened to have, and then they stop.',
    goal: 'Breed a champion that covers 60 m, changing only Mutation.',
    hint: 'Try around 8%, then skip ahead 50 generations. Much more than that scrambles good bodies as fast as they appear.',
    learned: 'Selection can only choose among what exists. Mutation is the sole source of anything new, and it works best in small doses.',
    limit: only(['mutation'], 'Only Mutation may change. Undo the other settings.'),
    progress: (r) => toward(r.stats.best!, 0, 60),
    answer: { mutation: 0.08 },
  },
  {
    id: 'pocket', title: 'Escape a dead end', mode: 'genetics', preset: 'The pocket',
    brief: 'The swimmers crowd into a dead end, because it happens to be close to the food as the crow flies.',
    goal: 'Get 20% of a generation to the food without touching the walls or the food.',
    hint: 'The swimmers are doing exactly what earns them points. Change Measure distance, then skip ahead.',
    learned: 'A genetic algorithm maximizes the score you wrote, not the result you meant. Measuring the right thing helps more than adding more of everything else.',
    limit: (r) => (r.changed.some((k) => ['walls', 'food', 'start'].includes(k)) ? 'The walls and the food have to stay put. Undo that change.' : null),
    progress: (r) => toward(r.stats.arrived!, 0, 0.2),
    answer: { yardstick: 'path' },
  },
];

/** Which rules differ. Automata report whether the difference comes down to one number. */
export function changedRules(from: Specimen, to: Specimen): string[] {
  const [a, b] = [from.rules, to.rules] as unknown as Record<string, unknown>[];
  const keys = Object.keys(a!).filter((k) => JSON.stringify(a![k]) !== JSON.stringify(b![k]));
  if (from.mode !== 'automata' || !keys.length) return keys;
  const numbers = (v: unknown): string[] => (JSON.stringify(v).match(/-?[\d.]+|[^\d.-]+/g) ?? []);
  // “Exactly 3” is stored as a least and a most, but it is one number to whoever edits it.
  const exact = (v: unknown) => JSON.parse(JSON.stringify(v), (_, x) => (x && typeof x === 'object' && 'min' in x && x.min === x.max ? { state: x.state, exactly: x.min } : x));
  const one = (a: unknown, b: unknown) => {
    const [x, y] = [numbers(a), numbers(b)];
    return x.length === y.length && x.filter((v, i) => v !== y[i]).length === 1;
  };
  return one(from.rules, to.rules) || one(exact(from.rules), exact(to.rules)) ? ['one number'] : keys;
}
