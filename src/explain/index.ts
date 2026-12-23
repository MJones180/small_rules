import type { ModeId } from '../modes/mode';
import type { ParticleRules } from '../sim/particles';
import automataSource from '../sim/automata.ts?raw';
import evolutionSource from '../sim/evolution.ts?raw';
import fingerprintSource from '../sim/fingerprint.ts?raw';
import geneticsSource from '../sim/genetics.ts?raw';
import gridSource from '../sim/grid.ts?raw';
import particlesSource from '../sim/particles.ts?raw';
import rngSource from '../sim/rng.ts?raw';
import appSource from '../app.ts?raw';
import { dialog } from '../ui/controls';
import { fill, h } from '../ui/dom';
import { costFigure, crossoverFigure, forceFigure, gridFigure, neighborFigure, selectionFigure } from './figures';
import { cases, frac, gap, math, root, row, sub, sum, sup } from './math';
import { cutSource, SNIPPETS, type SnippetId } from './snippets';

const SOURCES: Record<string, string> = {
  'src/sim/particles.ts': particlesSource, 'src/sim/grid.ts': gridSource, 'src/sim/automata.ts': automataSource, 'src/sim/evolution.ts': evolutionSource,
  'src/sim/genetics.ts': geneticsSource, 'src/sim/fingerprint.ts': fingerprintSource, 'src/sim/rng.ts': rngSource, 'src/app.ts': appSource,
};

const p = (...c: Parameters<typeof h>[2][]) => h('p', null, ...c);
const h3 = (t: string) => h('h3', null, t);
const formula = (...parts: Parameters<typeof math>) => h('div', { class: 'formula' }, math(...parts));

/** Real code from the running app, cut out of its source file. */
function code(id: SnippetId): HTMLElement {
  const { file } = SNIPPETS[id];
  const body = h('code', null);
  // Just enough coloring to tell comments and keywords from the rest.
  for (const part of cutSource(SOURCES[file]!, id).split(/(\/\/[^\n]*|\/\*[\s\S]*?\*\/|\b(?:const|let|for|if|else|return|while|continue|break|function|of|new)\b)/)) {
    if (/^\/[/*]/.test(part)) body.append(h('i', null, part));
    else if (/^[a-z]+$/.test(part) && part.length < 9 && /^(const|let|for|if|else|return|while|continue|break|function|of|new)$/.test(part)) body.append(h('b', null, part));
    else body.append(part);
  }
  return h('figure', { class: 'code' }, h('figcaption', null, file), h('pre', { tabindex: 0 }, body));
}

type Topic = ModeId | 'design';
const TOPICS: { id: Topic; label: string; build: (rules: ParticleRules) => (Node | string)[] }[] = [
  {
    id: 'particles', label: 'Particles',
    build: (rules) => [
      p('Every particle follows one rule: look at everything within reach, add up the pushes and pulls, and move. There is no leader and no plan. Shapes in the dish are what that rule adds up to.'),
      h3('The force between two particles'),
      p('Distance is first turned into a fraction of the reach, ', h('em', null, 'q'), '. Then the force depends on ', h('em', null, 'q'), ' and on ', h('em', null, 'm'), ', the number in the attraction matrix for “how I feel about you”.'),
      formula('q', '=', frac('d', 'reach'), '\u2003', row('F', '(', 'q', ')'), '=', cases([row(frac('q', '0.3'), '−', '1'), row('q', '<', '0.3')], [row('m', '(', '1', '−', frac(row('|', '2', 'q', '−', '1.3', '|'), '0.7'), ')'), row('0.3', '≤', 'q', '<', '1')], ['0', row('q', '≥', '1')])),
      p('Closer than 30% of the reach, everyone pushes apart, which stops the dish from collapsing to a point. Beyond that, the force grows to its full strength at 65% of the reach and fades to nothing at the edge.'),
      forceFigure(rules),
      code('force'),
      h3('From force to motion'),
      p('Each step, a particle adds the forces from all its neighbors, each pointing along the line between them. Friction removes a share of its speed, and what is left moves it.'),
      formula('v', '←', 'v', '(', '1', '−', 'friction', ')', '+', 'force', '×', sum('neighbors'), gap(), 'F', '(', sub('q', 'j'), ')', sub('u', 'j'), '\u2003', 'x', '←', 'x', '+', 'v'),
      p('Here ', h('em', null, 'u'), ' is the unit vector: an arrow of length 1 pointing at the neighbor. Friction balances the push, so speeds level off instead of growing forever.'),
      p(h('strong', null, 'This is not real physics. '), 'Newton’s third law says forces come in equal and opposite pairs. Here A can love B while B runs from A, so energy appears from nowhere and patterns can stay in motion.'),
      h3('Does the shape of a particle matter?'),
      p('No. Circles, stars, and squares are only drawn differently. The math treats every particle as a point at its center, and only its species decides how it behaves. That is why you can restyle a dish without changing what happens in it.'),
      h3('Doing it fast'),
      p('Comparing every particle with every other one gets slow quickly: twice the particles means four times the work. Since nothing beyond the reach matters, the dish is cut into squares at least one reach wide. Anything close enough to matter must be in the same square or one of the eight around it.'),
      gridFigure(rules),
      p('The dish also wraps: its left edge touches its right, and its top touches its bottom. Distances always take the shorter way round.'),
      code('particleStep'),
    ],
  },
  {
    id: 'automata', label: 'Automata',
    build: () => [
      p('A cellular automaton is a grid where every cell is in one of a few states. Each step, every cell looks at its neighbors and decides what to be next.'),
      h3('Counting neighbors'),
      p('A rule reads: if I am in state ', h('em', null, 's'), ', and the number of neighbors in state ', h('em', null, 't'), ' is between a minimum and a maximum, become state ', h('em', null, 'r'), ' with some chance.'),
      formula(sub('N', 't'), '=', sum('8 neighbors'), '[', 'state', '=', 't', ']', '\u2003', 'fires if', 'min', '≤', sub('N', 't'), '≤', 'max', 'and', 'roll', '<', 'chance'),
      p('Try it with Game of Life. Click any cell:'),
      neighborFigure(),
      p('Rules are checked from the top, and the first one that fires wins. That is why their order matters.'),
      h3('Everyone changes at once'),
      p('If cells updated one by one, the first would change what the second sees, and patterns would smear in the direction of the loop. So there are two grids: read from the old one, write to the new one, then swap. The edges wrap around, so no cell is special.'),
      h3('A small trick'),
      p('Counting six states separately for every cell would be slow. Instead all the counts live in a single number, four binary digits per state. Adding a neighbor adds 1 in the right place, and one shift reads any count back out.'),
      code('automataStep'),
    ],
  },
  {
    id: 'evolution', label: 'Evolution',
    build: () => [
      p('Each organism has four genes: speed, sense range, size, and how much energy it saves before dividing. Nothing scores them. An organism that runs out of energy dies, one that saves enough splits in two, and everything else follows from that.'),
      h3('The price of a body'),
      formula('cost', '=', 'hardship', '×', '(', '0.012', '+', '0.00022', gap(), sup('size', '3'), '+', '0.0007', gap(), 'sense', '+', '0.0085', gap(), 'size', gap(), sup('v', '2'), ')'),
      p('Size is cubed because bodies have volume. Speed is squared, as kinetic energy is. So being big, fast, and sharp-eyed all at once is ruinous, and evolution has to pick a compromise.'),
      costFigure(),
      code('cost'),
      h3('Deciding what to chase'),
      p('An organism judges everything edible in range by energy gained for the distance traveled, and heads for the best. Others count as food if they are under 72% of its own size, and as a threat if the reverse is true. Prey that can run is treated as farther away.'),
      formula(sub('value', 'food'), '=', frac('energy', row('d', '+', '4')), '\u2003', sub('value', 'prey'), '=', frac(row('0.7', gap(), 'energy', '+', '0.8', gap(), sup('size', '2')), row('d', '(', '1', '+', frac('their speed', 'my speed'), ')', '+', '4'))),
      h3('Inheritance'),
      p('Dividing shares energy equally. The child copies each gene, multiplied by a random factor near 1. The bell curve makes small changes common and large ones rare.'),
      formula(sub('gene', 'child'), '=', sub('gene', 'parent'), '×', '(', '1', '+', 'mutation', '×', 'z', ')', '\u2003', 'z', '∼', 'N', '(', '0', ',', '1', ')'),
      code('birth'),
      h3('Is this a genetic algorithm?'),
      p('Not quite. It has inheritance, mutation, and selection, but no goal and no score. The Genetics screen uses the same ingredients with a goal added, to solve a problem on purpose.'),
    ],
  },
  {
    id: 'genetics', label: 'Genetics',
    build: () => [
      p('A genetic algorithm solves problems by breeding answers. You need just two things: a way to write an answer as a list of numbers (the genome), and a way to score it (the fitness function). Then repeat four steps: score everyone, choose parents, combine them, and mutate the result.'),
      h3('1. The genome'),
      p('Here an answer is a list of directions, each held for 8 steps. Swimmers cannot see or react. They play their list from start to finish, so all the cleverness has to be in the genes.'),
      h3('2. Scoring'),
      p('Getting closer earns up to 50 points, and squaring rewards the last stretch most. Arriving earns 50 more, scaled by how early. Hitting a wall costs 40% of the points for closeness.'),
      formula('score', '=', cases([row('50', '+', '50', '(', '1', '−', frac('t', 'life'), ')'), 'arrived at step t'], [row('50', sup(row('(', '1', '−', frac('d', sub('d', '0')), ')'), '2')), 'stopped at distance d'])),
      p('The population will do exactly what the score rewards, which is not always what you meant. In ', h('strong', null, 'The pocket'), ', a careless yardstick rewards swimming into a dead end.'),
      code('fitness'),
      h3('3. Choosing parents'),
      p('Better swimmers should breed more often, but not exclusively. Too little pressure and nothing improves. Too much and everyone is soon related, with no fresh ideas left. That tension, between using what works and exploring what might, is the heart of the subject.'),
      selectionFigure(),
      code('select'),
      h3('4. Crossover and mutation'),
      p('Crossover joins two parents, so a good start from one can meet a good finish from the other. Mutation then changes a few genes at random. It is the only source of anything new. Try both:'),
      crossoverFigure(),
      code('breed'),
      h3('Keeping the best'),
      p('A few elites are copied without change, so the best answer found is not lost to an unlucky mutation. With a fixed course, that means the best score never goes down.'),
      h3('Diversity'),
      p('Treat each direction as an arrow of length 1 and average the arrows for one gene over the whole population. If all agree, the average has length 1. If they point everywhere, they cancel to nearly 0.'),
      formula('diversity', '=', '1', '−', root(sup('mean cos', '2'), '+', sup('mean sin', '2'))),
      h3('Things to try'),
      h('ul', { class: 'bullets' },
        h('li', null, 'Let a population solve a course, then move the food. A varied population adapts, and one of clones struggles.'),
        h('li', null, 'Set Elites to 0 and watch the best score start to wobble.'),
        h('li', null, 'Color by family and count how many founders still have descendants after ten generations.')),
    ],
  },
  {
    id: 'puzzle', label: 'Puzzles',
    build: () => [
      p('Two dishes with the same rules never match particle for particle, because tiny differences grow quickly. So a puzzle compares what dishes do, not where their particles are.'),
      h3('A behavioral fingerprint'),
      h('ul', { class: 'bullets' },
        h('li', null, h('strong', null, 'Spacing: '), 'how crowded each distance is around each species, compared with an even spread.'),
        h('li', null, h('strong', null, 'Motion: '), 'how fast each species moves, and how quickly it closes in on each other one.'),
        h('li', null, h('strong', null, 'Clumps: '), 'how many there are, how large, and how many particles are on their own.')),
      p('Each dish settles for 700 steps and is then sampled for 700 more. The target averages three fresh dishes and your guess averages two, so luck plays a small part.'),
      h3('The score'),
      formula('D', '=', '0.45', sub('D', 'spacing'), '+', '0.35', sub('D', 'motion'), '+', '0.20', sub('D', 'clumps'), '\u2003', 'match', '=', '100', sup('e', row('−', '1.1', 'D'))),
      p('An identical dish would score 100, and every bit of difference costs a share of what is left. The line is 85 because, in testing, the correct rules reached it in at least 98% of runs and random rules never did.'),
      code('compare'),
    ],
  },
  {
    id: 'design', label: 'How it is built',
    build: () => [
      p('Petri is TypeScript drawing on a canvas. There is no server and no framework, and nothing leaves your browser unless you share a link.'),
      h3('Two halves that barely know each other'),
      h('div', { class: 'flow' },
        h('div', null, h('strong', null, 'Simulation'), h('span', null, 'src/sim'), h('p', null, 'Pure math. It cannot touch the page: the compiler rejects any attempt.')),
        h('div', null, h('strong', null, 'Screens'), h('span', null, 'src/modes'), h('p', null, 'Connect one simulation to a dish and its controls.')),
        h('div', null, h('strong', null, 'Shell'), h('span', null, 'src/app.ts'), h('p', null, 'Runs the clock, the toolbar, links, and shortcuts.'))),
      p('Every simulation answers to the same few calls: reset, set rules, step. That is why the toolbar works the same everywhere, and why the simulations can be tested without a screen.'),
      h3('A steady clock'),
      p('Screens refresh at different rates, so the app counts how much time has passed and runs that many fixed steps. If a frame is too slow it gives up on catching up, rather than falling further behind.'),
      code('loop'),
      h3('Randomness you can repeat'),
      p('Every random choice comes from a small generator started with the seed. The same seed gives the same numbers in the same order, so a short link can bring back a whole world. Dragging, painting mid-run, and world events are your own doing, and are not part of the seed.'),
      code('rng'),
      h3('Keeping it quick'),
      h('ul', { class: 'bullets' },
        h('li', null, 'Positions and speeds live in flat arrays of numbers instead of thousands of small objects.'),
        h('li', null, 'Each particle is drawn once as a tiny picture, then stamped.'),
        h('li', null, 'Puzzle scoring runs on a background thread, so the dishes never stutter.')),
      h3('Safe links'),
      p('A link holds plain data, never code. Each value is checked and held within limits before it is used, and anything damaged is refused.'),
      p('The code on these pages is cut from the files the app is running, so it cannot fall out of date.'),
    ],
  },
];

let open_: ((topic: Topic, rules: ParticleRules) => void) | null = null;

export function openExplain(topic: Topic, rules: ParticleRules): void {
  open_ ??= create();
  open_(topic, rules);
}

function create() {
  const box = dialog('How it works', 'wide explain');
  const article = h('article', { tabindex: -1 });
  let rules!: ParticleRules;
  const tabs = TOPICS.map((t) => h('button', { type: 'button', onclick: () => show(t.id) }, t.label));
  const show = (id: Topic) => {
    const t = TOPICS.find((x) => x.id === id)!;
    TOPICS.forEach((x, i) => (x === t ? tabs[i]!.setAttribute('aria-current', 'page') : tabs[i]!.removeAttribute('aria-current')));
    fill(article, h('h2', null, t.label), t.build(rules));
    article.scrollTop = 0;
  };
  box.body.append(h('nav', { 'aria-label': 'Topics' }, tabs), article);
  return (topic: Topic, live: ParticleRules) => {
    rules = live;
    show(topic);
    box.open();
    article.focus();
  };
}
