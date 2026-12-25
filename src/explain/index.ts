import type { ModeId } from '../modes/mode';
import type { ParticleRules } from '../sim/particles';
import automataSource from '../sim/automata.ts?raw';
import brainSource from '../sim/brain.ts?raw';
import creaturesSource from '../sim/creatures.ts?raw';
import slimeSource from '../sim/slime.ts?raw';
import epidemicSource from '../sim/epidemic.ts?raw';
import flockSource from '../sim/flock.ts?raw';
import gravitySource from '../sim/gravity.ts?raw';
import orbitSource from '../sim/orbit.ts?raw';
import lampSource from '../sim/lamps.ts?raw';
import rulebookSource from '../sim/rulebook.ts?raw';
import recipeSource from '../sim/recipe.ts?raw';
import sandSource from '../sim/sand.ts?raw';
import chemistrySource from '../sim/chemistry.ts?raw';
import leniaSource from '../sim/lenia.ts?raw';
import universeSource from '../sim/universe.ts?raw';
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
  'src/sim/rulebook.ts': rulebookSource, 'src/sim/recipe.ts': recipeSource, 'src/sim/lamps.ts': lampSource,
  'src/sim/epidemic.ts': epidemicSource, 'src/sim/flock.ts': flockSource, 'src/sim/gravity.ts': gravitySource, 'src/sim/orbit.ts': orbitSource, 'src/sim/sand.ts': sandSource, 'src/sim/creatures.ts': creaturesSource, 'src/sim/slime.ts': slimeSource, 'src/sim/brain.ts': brainSource, 'src/sim/chemistry.ts': chemistrySource, 'src/sim/lenia.ts': leniaSource, 'src/sim/universe.ts': universeSource,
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

type Topic = ModeId | 'design' | 'words';
const TOPICS: { id: Topic; label: string; build: (rules: ParticleRules) => (Node | string)[] }[] = [
  {
    id: 'particles', label: 'Particles',
    build: (rules) => [
      p('Every particle follows one rule: look at everything within reach, add up the pushes and pulls, and move. There is no leader and no plan. Shapes in the dish are what that rule adds up to.'),
      h3('The force between two particles'),
      p('Distance is first turned into a fraction of the reach, ', h('em', null, 'q'), '. Then the force depends on ', h('em', null, 'q'), ' and on ', h('em', null, 'm'), ', the number in the Attraction grid for “how I feel about you”.'),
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
      h3('Evolving new rules'),
      p('Evolve new rules breeds the Attraction grid instead of anything in the dish. A genome is the whole Attraction grid plus reach, friction, and force. Each dish settles for 300 steps, is watched for 320 more, and gets a score for what it did.'),
      code('goals'),
      p('The hard part is turning “it crawls” into a number. Breeding finds the cheapest way to raise the score, whether or not it is what you had in mind.'),
      p(h('strong', null, 'Surprise me '), 'has no goal at all. Each dish becomes a point described by seven measurements, and it scores by its distance to the four nearest points seen so far. Doing something new is the only way to do well.'),
      code('novelty'),
    ],
  },
  {
    id: 'flock', label: 'Flocks',
    build: () => [
      p('Craig Reynolds wrote this model in 1986 and called its birds “boids”. His insight was that a flock needs no plan: three habits per bird are enough.'),
      h3('The three rules'),
      p('Each step, a bird looks at the neighbors within its sight. It cannot see those directly behind it, though it still keeps its distance from them. From its neighbors it works out three pushes.'),
      h('ul', { class: 'bullets' },
        h('li', null, h('strong', null, 'Spacing: '), 'away from anyone too close, harder the closer they are.'),
        h('li', null, h('strong', null, 'Matching: '), 'toward the average velocity of the neighbors.'),
        h('li', null, h('strong', null, 'Togetherness: '), 'toward the average position of the neighbors.')),
      code('flock'),
      p('The three are weighted by their sliders and added up:'),
      formula('push', '=', sub('w', '1'), gap(), sum('too close'), gap(), 'away', '+', sub('w', '2'), '(', 'mean velocity', '−', 'v', ')', '+', sub('w', '3'), '(', 'mean position', '−', 'x', ')'),
      code('steer'),
      p('A random wobble turns the result a little, and the bird eases back to its cruising speed. All birds decide first and only then move, so nobody gets to react early.'),
      h3('Measuring agreement'),
      p('Give each bird an arrow of length 1 in the direction it flies, and average them all. Arrows that agree average to length 1. Arrows that point everywhere cancel out.'),
      formula('agreement', '=', '|', frac('1', 'n'), sum('birds'), gap(), frac('v', row('|', 'v', '|')), '|'),
      h3('The tipping point'),
      p('You might expect agreement to fade gradually as birds wobble more. It does not. In our tests, a wobble of 3° ended near 100% agreement, 23° swung between about 5% and 60%, and 40° stayed under 10%. Sudden changes like this are called phase transitions, and freezing water is one too.'),
      h3('How real birds differ'),
      p('Studies of starlings over Rome found that each bird follows its nearest six or seven neighbors, however far away they are. The birds here follow everyone within a fixed distance, which is simpler and looks much the same.'),
    ],
  },
  {
    id: 'gravity', label: 'Gravity',
    build: () => [
      p('Isaac Newton published this law in 1687. Everything pulls on everything else. The pull grows with both masses and shrinks with the square of the distance between them.'),
      h3('The pull between two bodies'),
      formula('F', '=', 'G', frac(row(sub('m', '1'), gap(), sub('m', '2')), sup('d', '2'))),
      p('Twice as far apart means a quarter of the pull. A body’s own mass cancels out of its own motion, so heavy and light things fall equally fast. Each step adds up the pull from every other body, pair by pair:'),
      code('pull'),
      p('There is no cutting space into squares here, as Particles does, because gravity never quite reaches zero. Four hundred specks make almost 80,000 pairs, and each step works through them all twice.'),
      h3('Why planets do not fall in'),
      p('They do fall, all the time. They also move sideways, fast enough that the star’s surface keeps curving out of the way. At a distance ', h('em', null, 'd'), ' from a mass ', h('em', null, 'M'), ' the right speed for a circle is'),
      formula('v', '=', root(frac(row('G', 'M'), 'd'))),
      p('Starting speed is a share of this. At 100% the dust moves in circles. Lower, and it dips toward the star. At about 141%, the square root of 2, it leaves for good.'),
      h3('The shape of an orbit'),
      p('Any other speed gives an ellipse, with the star at one of its two focus points and not in the middle. Two things about a body never change along the way, and together they fix the whole path. One is its energy: how fast it moves, minus how deep in the star’s pull it is.'),
      formula('energy', '=', frac(sup('v', '2'), '2'), '−', frac(row('G', 'M'), 'd')),
      p('If that is below zero, the body can never climb out, so it must come back. The other is its swing, or angular momentum: distance times sideways speed. Halve the distance and the sideways speed has to double. That is why planets hurry when they are close, and why equal times sweep out equal areas.'),
      code('orbit'),
      p('Stretch, which astronomers call eccentricity, is 0 for a circle and close to 1 for a long thin ellipse. At 1 or more the path is open. The Earth’s is 0.017, and Halley’s Comet’s is 0.97.'),
      h3('How long one trip takes'),
      p('Only the average of the nearest and farthest distances matters. Call it ', h('em', null, 'a'), '. Four times as far out, a trip takes eight times as long.'),
      formula('T', '=', '2', 'π', root(frac(sup('a', '3'), row('G', 'M')))),
      h3('Moving to another orbit'),
      p('An engine changes speed, not place. So after a burn, your new path still passes through the point where you fired, and the opposite side moves the most. Speed up and the far side rises. Slow down and it drops. Getting from one circle to another takes two burns: one to stretch the path until it touches the new circle, and one at the far side to round it off.'),
      code('burn'),
      p('There is a catch. Each burn speeds you up, yet you end up going slower than when you began. The climb in between costs more speed than the engine gave.'),
      h3('Getting off the ground'),
      p('Height alone does not make an orbit. A rocket that goes straight up stops, then falls back the way it came. To stay up, it must move sideways fast enough that the ground curves away as quickly as it falls. That is why rockets tip over soon after liftoff.'),
      p('Tip too little, and most of the speed goes into height, so the second burn has to supply the sideways part. Tip too far, and the engine can no longer hold the rocket up. While it leans at an angle ', h('em', null, 'a'), ' from straight up, only this much of its push works against gravity:'),
      formula('lift', '=', 'push', '×', 'cos', gap(), 'a'),
      p('The path always passes through the place where the engine last stopped. One burn from the ground therefore leaves a path that comes back down close to the ground, or runs into it. The second burn, at the top, lifts the low side.'),
      h3('Catching up'),
      p('Trip time depends on the size of the path, so on a shared orbit speed works backward. Slow down and you drop onto a shorter path, finish the lap sooner, and gain on whatever is ahead. Speed up and you climb onto a longer one and fall behind. To meet a station that is ahead by a share ', h('em', null, 's'), ' of a lap, you need a path whose trip time is shorter by that same share:'),
      formula(sub('T', 'ship'), '=', '(', '1', '−', 's', ')', gap(), sub('T', 'station')),
      p('One lap later you are both at the point where you burned. Undo the burn there, and you stay together.'),
      h3('Ellipses that turn'),
      p('When gravity fades with exactly the square of distance, a planet’s trip in and out takes exactly one lap, so the path closes. Any other rule spoils the match. At 2.1, the oval in the Turning ellipse scene turns by about 21° each lap. Mercury’s turns by about 0.16° in a century once the wobble of the Earth’s own axis is taken out. All but 0.012° of that comes from the pull of the other planets, and Einstein’s theory accounts for the rest.'),
      h3('Going to the Moon'),
      p('The Moon moves while you travel, so you leave when it is behind the place you are heading for. The trip covers half a lap of a long ellipse. If it takes a time ', h('em', null, 't'), ', and the Moon needs ', h('em', null, 'T'), ' for a full lap, then at departure the Moon should be ahead of you by about:'),
      formula('180°', '−', '360°', '×', frac('t', 'T')),
      p('Leaving a little faster shortens the trip, which makes the angle here about 80°. On arrival you fall toward the Moon and speed up, and with that extra speed you would climb straight out again. Only braking while you are close lets the Moon keep you.'),
      h3('The slingshot'),
      p('Seen from the planet, a probe flies past and leaves exactly as fast as it came, only in a new direction. But the planet itself is moving around the star. If the probe leaves in the direction the planet is going, it takes some of that motion with it. The planet slows down by the same momentum, which for something so heavy is far too little to notice.'),
      p('Try it with the Slingshot scene. Set Watch from to Close up, and each probe leaves about as fast as it arrived.'),
      h3('Places to park'),
      p('A planet and its star share five points where something small can keep pace with them. They are called Lagrange points. Three lie on the line through both, and drifting even a little from those makes things worse. The other two sit 60° ahead of the planet and 60° behind it. Dust there wanders in slow loops and stays, as long as the star is at least about 25 times as heavy as the planet.'),
      h3('How planets grow'),
      p('Two bodies that touch become one. Its mass is the sum of the two, and its speed is their average, weighted by mass. That keeps the total momentum exactly the same.'),
      code('join'),
      p('A larger body is a larger target and pulls harder, so it grows faster still. That head start is why a few planets end up with nearly all of the dust. Many astronomers think real planets began in much the same way, though it took them millions of years.'),
      h3('Three is a crowd'),
      p('With two bodies, the future can be written as a formula. With three or more it generally cannot, and tiny differences grow until two futures have nothing in common. The figure eight is a rare exception. In our tests it was still going after 20,000 steps.'),
      h3('What if gravity were different?'),
      p('Fades with distance changes the 2 in the formula. Near 2, orbits last. At 3 and above, no circle is safe: a planet slightly too close is pulled in, and one slightly too far drifts away. With the slider at 3.5, four test systems of five planets each kept two planets or fewer after 1,000 steps.'),
    ],
  },
  {
    id: 'epidemic', label: 'Epidemic',
    build: () => [
      p('Everyone is in one of three boxes: healthy, ill, or immune. Two Scottish scientists, Kermack and McKendrick, published this model in 1927. They wrote it as equations about whole populations. Here it is played out person by person.'),
      h3('How it spreads'),
      p('People wander, turning a little at each step. At every step an ill person rolls the dice once for each healthy person within reach.'),
      code('infect'),
      p('Time together adds up. If the chance per step is ', h('em', null, 'c'), ', the chance of having caught it after ', h('em', null, 't'), ' steps side by side is'),
      formula('1', '−', sup(row('(', '1', '−', 'c', ')'), 't')),
      p('At the usual setting of 0.7%, one second together carries about a 34% risk, and five seconds about 88%.'),
      h3('The number that decides everything'),
      p(h('em', null, 'R'), ' is how many others each patient infects. If it is 2, then 1 becomes 2, 4, 8, 16. If it is below 1, every round is smaller than the last and the outbreak ends. The panel counts it directly, by averaging over the latest 60 people to recover.'),
      p('R is not a fixed fact about the illness. It falls as people become immune, stay home, or move apart, and that is why every outbreak turns around.'),
      h3('Herd immunity'),
      p('If a share ', h('em', null, 'v'), ' of people is immune, that share of infections goes nowhere, and R shrinks to match. The outbreak cannot grow once'),
      formula('R', '×', '(', '1', '−', 'v', ')', '<', '1', '\u2003', 'or', '\u2003', 'v', '>', '1', '−', frac('1', 'R')),
      p('An illness with an R of 2 needs half the crowd immune. Measles, with an R of 12 or more, needs over 90%.'),
      p('In our tests of this screen, about 84% of people caught the illness when nobody was vaccinated. With half vaccinated it was about 14%, so roughly 36% of the crowd was spared without a shot of their own.'),
      h3('What it leaves out'),
      p('Real outbreaks have ages, households, schools, and people who change their minds. This is a picture of how spreading works, and not a forecast of any real illness.'),
    ],
  },
  {
    id: 'automata', label: 'Automata',
    build: () => [
      p('A cellular automaton is a grid where every cell is in one of a few states. Each step, every cell looks at its neighbors and decides what to be next.'),
      h3('Counting neighbors'),
      p('A rule reads: if I am in state ', h('em', null, 's'), ', and the number of neighbors in state ', h('em', null, 't'), ' is between a minimum and a maximum, become state ', h('em', null, 'r'), ' with some chance.'),
      formula(sub('N', 't'), '=', sum('8 neighbors'), '[', 'state', '=', 't', ']', '\u2003', 'fires if', '\u2002', 'min', '≤', sub('N', 't'), '≤', 'max', '\u2002', 'and', '\u2002', 'roll', '<', 'chance'),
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
    id: 'sand', label: 'Sand',
    build: () => [
      p('The tray is a grid, and each cell holds one material or air. On the Automata screen a cell changes its own state. Here, grains mostly trade places, so nothing is copied or lost as it moves.'),
      h3('Falling'),
      p('A loose grain looks at the cell below. If that holds something lighter, they swap. If not, it tries the two diagonals. That is the whole rule, and it is enough to make dunes and slopes.'),
      code('fall'),
      p('“Lighter” is what sorts materials. Oil is lighter than water and water is lighter than sand, so a mix settles into layers.'),
      h3('Flowing'),
      p('A liquid that cannot fall runs sideways, up to 5 cells per step, until it finds a drop. Lava runs 1 cell and moves only a quarter of the time, which is all that makes it look thick.'),
      h3('Burning'),
      p('Fire and lava check the four cells they touch. Each kind of fuel has its own chance of catching per step.'),
      h('ul', { class: 'bullets' }, h('li', null, 'Gunpowder: 60%'), h('li', null, 'Oil: 12%'), h('li', null, 'Plants: 8%'), h('li', null, 'Wood: 2.2%')),
      code('heat'),
      p('A flame lasts 25 to 59 steps. If a piece of fuel has chance ', h('em', null, 'p'), ' per step, the chance that it lights before the flame dies is:'),
      formula('1', '−', sup(row('(', '1', '−', 'p', ')'), 'steps')),
      p('For wood that is about 60% per neighbor, near the edge between a fire that spreads and one that fizzles. That is why the same house may burn down or survive.'),
      h3('Water goes around'),
      p('Boiled water becomes steam, which rises, cools, and falls again as water. Plants are different: they turn water into more plant for good.'),
      h3('Order matters'),
      p('Cells are updated in place, from the bottom row up, so a falling column moves together. Each row is swept left to right or right to left at random. A fixed direction would make piles lean.'),
    ],
  },
  {
    id: 'chemistry', label: 'Chemistry',
    build: () => [
      p('Two chemicals share a dish. ', h('em', null, 'U'), ' is food, fed in everywhere. ', h('em', null, 'V'), ' eats it to make more of itself, and is slowly washed away. This is the Gray-Scott model.'),
      h3('The reaction'),
      p('It takes one part food and two parts V to make three parts V, so growth depends on V squared. A little V does almost nothing. A patch of it takes off.'),
      formula(sub('U', 'new'), '=', 'U', '+', 'spread', '−', 'U', gap(), sup('V', '2'), '+', 'feed', '(', '1', '−', 'U', ')'),
      formula(sub('V', 'new'), '=', 'V', '+', 'spread', '+', 'U', gap(), sup('V', '2'), '−', '(', 'feed', '+', 'removal', ')', 'V'),
      code('react'),
      h3('Spreading'),
      p('Each cell drifts toward the average of its 8 neighbors, with the four sides weighted 0.2 and the corners 0.05. At the usual settings, food spreads twice as fast as V.'),
      h3('The map of patterns'),
      p('The map is one dish in which the recipe changes from place to place. Neighboring spots are almost alike, so each one shows what a whole dish with its recipe would do. The living part is a thin crescent.'),
      h3('Why patterns appear'),
      p('Spreading usually smooths things out. Here it does the opposite. V builds up in one spot, but the shortage of food it causes reaches farther than V does. So each patch helps itself and starves its surroundings, and that alone sets the spacing of spots and stripes. Alan Turing worked this out in 1952.'),
    ],
  },
  {
    id: 'lenia', label: 'Lenia',
    build: () => [
      p('Lenia is the Game of Life with its corners sanded off. Cells hold any value from 0 to 1, neighbors are counted with soft weights, and time moves in small steps.'),
      h3('1. Sense the neighborhood'),
      p('Each cell takes a weighted average of everything within its sight. The weights form a ring: neighbors halfway out count most, and the cell itself does not count at all.'),
      formula('u', '=', sum('neighbors'), gap(), row('K', '(', 'r', ')'), gap(), 'A', '\u2003', row('K', '(', 'r', ')'), '∝', sup('e', row('4', '−', frac('1', row('r', '(', '1', '−', 'r', ')'))))),
      h3('2. Grow or shrink'),
      p('If the average is close to the sweet spot, the cell grows. If not, it fades. The tolerance sets how close is close enough.'),
      formula(row('G', '(', 'u', ')'), '=', '2', sup('e', row('−', frac(sup(row('(', 'u', '−', 'center', ')'), '2'), row('2', gap(), sup('tolerance', '2'))))), '−', '1'),
      code('growth'),
      h3('3. Take a small step'),
      formula('A', '←', 'clip', '(', 'A', '+', frac(row('G', '(', 'u', ')'), 'smoothness'), ')'),
      p('Life asks the same questions with hard edges: exactly 3 neighbors, alive or dead, one whole step at a time. Blur each of them and Life’s blocky gliders become these.'),
    ],
  },
  {
    id: 'slime', label: 'Slime',
    build: () => [
      p('Real slime mold is a single cell with no brain, yet it can find short routes between pieces of food. This model, by Jeff Jones, reproduces the trick with crawlers that know nothing but smell.'),
      h3('What each crawler does'),
      p('It smells the trail at three points: straight ahead and a set angle to each side. If ahead is strongest it keeps going. Otherwise it turns toward the stronger side, or picks one at random if both beat the middle.'),
      code('crawl'),
      p('Then it takes a step and leaves some trail where it lands.'),
      h3('What the trail does'),
      p('Each step, every cell becomes the average of itself and its 8 neighbors, less a share that fades. Food is a cell whose scent never drops.'),
      formula('trail', '←', '(', '1', '−', 'fading', ')', '×', frac('1', '9'), sum('3 × 3 block'), gap(), 'trail'),
      h3('Why it makes roads'),
      p('Traffic strengthens a trail, and a stronger trail draws more traffic. That runaway is held in check by fading, which erases whatever is not used. Long detours need more upkeep than short links, so they are the first to go.'),
      p('Trails here have a top strength. Without that limit, our tests ended with a few thick roads that swallowed everyone.'),
    ],
  },
  {
    id: 'evolution', label: 'Evolution',
    build: () => [
      p('Each organism has four genes: speed, sense range, size, and how much energy it saves before dividing. Nothing scores them. An organism that runs out of energy dies, one that saves enough splits in two, and everything else follows from that.'),
      h3('The price of a body'),
      formula('cost', '=', 'hardship', '×', '(', '0.012', '+', '0.00022', gap(), sup('size', '3'), '+', '0.0007', gap(), 'sense', '+', '0.0085', gap(), 'size', gap(), sup('v', '2'), ')'),
      p('Size is cubed because bodies have volume. Speed is squared, as kinetic energy is. So being big, fast, and sharp-eyed all at once is ruinous, and evolution has to pick a compromise. In Arms race, hunters pay a fifth less than this.'),
      costFigure(),
      code('cost'),
      h3('Deciding what to chase'),
      p('An organism judges everything edible in range by energy gained for the distance traveled, and heads for the best. Others count as food if they are under 72% of its own size, and as a threat if the reverse is true. Prey that can run is treated as farther away. Arms race is different: only hunters eat others, and they can take prey up to 1.3 times their own size.'),
      formula(sub('value', 'food'), '=', frac('energy', row('d', '+', '4')), '\u2003', sub('value', 'prey'), '=', frac(row('0.7', gap(), 'energy', '+', '0.8', gap(), sup('size', '2')), row('d', '(', '1', '+', frac('their speed', 'my speed'), ')', '+', '4'))),
      h3('Inheritance'),
      p('Dividing shares energy equally. The child copies each gene, multiplied by a random factor near 1. The bell curve makes small changes common and large ones rare.'),
      formula(sub('gene', 'child'), '=', sub('gene', 'parent'), '×', '(', '1', '+', 'mutation', '×', 'z', ')', '\u2003', 'z', '∼', 'N', '(', '0', ',', '1', ')'),
      code('birth'),
      h3('When is it a new species?'),
      p('Each species remembers the genes of its first member. A newborn too far from those either joins a close relative or founds a species of its own. Genes are compared by ratio, so doubling in size counts the same for the large and the small. Real biologists argue about this line too, and here it only affects the family tree and the colors.'),
      code('species'),
      h3('Is this a genetic algorithm?'),
      p('Not quite. It has inheritance, mutation, and selection, but no goal and no score. The Genetics screen uses the same ingredients with a goal added, to solve a problem on purpose.'),
    ],
  },
  {
    id: 'genetics', label: 'Genetics',
    build: () => [
      p('A genetic algorithm solves problems by breeding answers. You need just two things: a way to write an answer as a list of numbers (the genome), and a way to score it (the fitness function). Then repeat four steps: score everyone, choose parents, combine them, and mutate the result.'),
      h3('1. The genome'),
      p('Here an answer is a list of directions, each held for 8 steps. These swimmers cannot see or react. They play their list from start to finish, so all the cleverness has to be in the genes.'),
      h3('Or: genes that build a brain'),
      p('Switch the genes to ', h('strong', null, 'A brain'), ' and they stop being moves. Eight senses feed six hidden cells, which feed two outputs: turn and push. Each cell multiplies its inputs by connection strengths, adds them up, and squashes the total to between −1 and 1. The genome is just those 68 strengths.'),
      formula('cell', '=', 'tanh', '(', sub('w', '0'), '+', sum('inputs'), gap(), sub('w', 'i'), gap(), sub('x', 'i'), ')'),
      code('think'),
      p('Nothing is trained in the usual sense. No swimmer ever learns during its life. Better brains just have more children. In testing, only 12 to 14% of swimmers bred on one fixed course reached the food on courses they had never seen. Of those bred on a new course every generation, 42 to 66% did.'),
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
    id: 'creatures', label: 'Creatures',
    build: () => [
      p('The same genetic algorithm as the Genetics screen, applied to bodies. The idea goes back to Karl Sims, who bred swimming and walking creatures in 1994.'),
      h3('The genome'),
      p('A creature is 64 numbers. Each of its 6 joints has a position and a grip. Each of the 15 possible muscles has a number that decides whether it exists, how strongly it beats, and when. One last number sets the tempo.'),
      h3('Muscles are springs'),
      p('A muscle is a spring whose resting length swells and shrinks in a wave. It pushes or pulls its two joints until they are the length it wants.'),
      formula('want', '=', 'rest', '(', '1', '+', '0.4', gap(), 'beat', gap(), row('sin', '(', 'tempo', gap(), 't', '+', 'timing', ')'), ')'),
      formula('force', '=', 'stiffness', '×', '(', 'length', '−', 'want', ')', '+', 'damping'),
      code('spring'),
      p('What one joint gains the other loses, so no creature can push itself along in midair. The only way to move is to push against the ground, and only a joint with grip can do that.'),
      h3('Inheritance'),
      p('A joint or a muscle is copied as a unit, so a leg and its rhythm stay together. Now and then a gene is nudged, and more rarely it is replaced.'),
      code('inherit'),
      p('There is no code for legs, feet, or walking. If you see them, they were found.'),
    ],
  },
  {
    id: 'puzzle', label: 'Attraction puzzles',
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
    id: 'rulebook', label: 'Rulebook puzzles',
    build: () => [
      p('A grid like this one is fully described by eighteen yes-or-no answers: nine for empty cells with 0 to 8 living neighbors, and nine for living ones. That makes 262,144 possible rulebooks, and Conway’s Game of Life is one of them.'),
      code('ruleStep'),
      h3('Why the answer is always unique'),
      p('A rule can only be asked about if it decides at least 25 cells during the first 40 steps. So if any answer is wrong, some cell must come out wrong too. That is also the test: your rules run for 40 steps on the board you saw and on two you have not seen, and every cell has to match.'),
      h3('Four sides'),
      p('Some levels count only the cells above, below, left, and right. Then there are five possible counts, and ten answers.'),
    ],
  },
  {
    id: 'recipe', label: 'Recipe puzzles',
    build: () => [
      p('The dishes run the model from the Chemistry screen. Feed, removal, and spread are the only differences between coral, spots, and holes.'),
      h3('The score'),
      p('Your recipe and the true one are each grown from the same drops, 420 steps, twice. Then three things are compared:'),
      h('ul', { class: 'bullets' },
        h('li', null, h('strong', null, 'Cover: '), 'how much of the dish is filled, and how strongly.'),
        h('li', null, h('strong', null, 'Texture: '), 'how alike two spots are when they lie 1 to 16 cells apart. This captures the width and spacing of ridges.'),
        h('li', null, h('strong', null, 'Motion: '), 'how much changes over the next 12 steps.')),
      formula('match', '=', '100', sup('e', row('−', '0.9', '(', '0.45', sub('D', 'cover'), '+', '0.4', sub('D', 'texture'), '+', '0.15', sub('D', 'motion'), ')'))),
      p('Because both start from the same drops, the true recipe always scores exactly 100. The line is 80, which leaves room to be a notch off.'),
      code('taste'),
    ],
  },
  {
    id: 'lamps', label: 'Lamplighter puzzles',
    build: () => [
      p('This is the Game of Life exactly as John Conway made it in 1970. A living cell survives with 2 or 3 living neighbors, and an empty one comes alive with exactly 3. The only change is that nothing lives beyond the edge.'),
      code('lampStep'),
      p('Every step follows from the one before, with no luck at all. Even so, there is no shortcut. To learn what a pattern does in 50 steps, somebody or something has to work through all 50.'),
      h3('How new puzzles are made'),
      p('Backward. The maker drops known patterns such as gliders into the box, runs them, and hangs lamps where life arrived late. That way there is always an answer. Then it lets 60 wrong guesses run and puts thorns where they like to go.'),
      h3('How hard is hard?'),
      p('Each new puzzle is tried by hundreds of informed guesses, which drop known patterns at random. A gentle puzzle is kept if at least 1 in 100 of them wins, and a fiendish one only if fewer than 1 in 300 do. If they win too often or too rarely, the maker starts again.'),
    ],
  },
  {
    id: 'words', label: 'Words to know',
    build: () => [
      p('The terms used around the app, in plain language.'),
      h('dl', { class: 'terms' },
        h('div', null, h('dt', null, 'Dish'), h('dd', null, 'The dark picture in the middle of the screen, where a simulation runs. It is named after the petri dishes that biologists grow things in.')),
        h('div', null, h('dt', null, 'Emergence'), h('dd', null, 'Order that appears from many small parts following simple rules, with nobody in charge. It is what this whole app is about.')),
        h('div', null, h('dt', null, 'Seed'), h('dd', null, 'The number that decides every random choice. The same rules with the same seed always play out the same way. A new seed gives the same rules a different start.')),
        h('div', null, h('dt', null, 'Step'), h('dd', null, 'One tick of the clock, in which everything in the dish is updated once. Speed changes how many steps run each second, not what happens in them.')),
        h('div', null, h('dt', null, 'Scene'), h('dd', null, 'A ready-made setup worth looking at: rules, and sometimes things you will not find in any other scene, such as a rocket. Change a rule and it becomes your own, and you can name it.')),
        h('div', null, h('dt', null, 'Species'), h('dd', null, 'In Particles, everyone of one color, who all follow the same feelings. In Evolution, a family whose genes have drifted far enough from the rest.')),
        h('div', null, h('dt', null, 'Cellular automaton'), h('dd', null, 'A grid of cells that each change by looking at their neighbors. Automata, Sand, and Lenia are all kinds of this.')),
        h('div', null, h('dt', null, 'Gene and genome'), h('dd', null, 'A gene is one number that is passed on, such as a body’s size. The genome is the full list.')),
        h('div', null, h('dt', null, 'Fitness'), h('dd', null, 'The score a genetic algorithm gives to each attempt. Evolution has no such score: whoever survives, survives.')),
        h('div', null, h('dt', null, 'Generation'), h('dd', null, 'One full round of trying, scoring, and breeding.')),
        h('div', null, h('dt', null, 'Selection'), h('dd', null, 'Choosing who gets to have children. The better the score, the better the odds.')),
        h('div', null, h('dt', null, 'Crossover'), h('dd', null, 'Building a child out of two parents’ genes.')),
        h('div', null, h('dt', null, 'Mutation'), h('dd', null, 'A small random change made when a gene is copied. It is the only source of anything truly new.')),
        h('div', null, h('dt', null, 'Elites'), h('dd', null, 'The best few, copied into the next generation without any change so that they cannot be lost.')),
        h('div', null, h('dt', null, 'Diversity'), h('dd', null, 'How different the members of a population still are. Without it, there is nothing left to select.')),
        h('div', null, h('dt', null, 'Local optimum'), h('dd', null, 'A solution that beats everything close to it, yet is not the best. Breeding gets stuck there, because every small change looks worse.')),
        h('div', null, h('dt', null, 'Chaos'), h('dd', null, 'When tiny differences grow until two futures have nothing in common. The rules can be exact and the result still impossible to predict.')),
        h('div', null, h('dt', null, 'Orbit'), h('dd', null, 'The path of something that keeps falling toward a star or planet and keeps missing it.')),
        h('div', null, h('dt', null, 'Burn'), h('dd', null, 'Firing a spacecraft’s engine for a moment to change its speed. The rest of the trip is coasting.')),
        h('div', null, h('dt', null, 'Escape speed'), h('dd', null, 'The speed at which something leaves a star or planet and never falls back. It is about 1.41 times the speed of a circular orbit at the same distance.')),
        h('div', null, h('dt', null, 'Tipping point'), h('dd', null, 'A setting where a small push changes the whole picture, such as the moment a swarm becomes a flock.')),
      ),
    ],
  },
  {
    id: 'design', label: 'How it is built',
    build: () => [
      p('Small Rules is TypeScript drawing on a canvas. It uses no framework, and everything runs in your browser. Your dishes, gallery, and progress stay there unless you share them. Cloudflare, which hosts the site, counts page visits.'),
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
      h3('Going back in time'),
      p('Running a simulation backward is impossible, since many pasts can lead to one present. Instead the app keeps snapshots, including the state of the random generator, so that going forward again repeats the same future. When there are too many it drops every other one.'),
      p('Compare works the same way: it gives a second dish the same snapshot. Both stay identical until you change a rule.'),
      h3('The butterfly effect'),
      p('In Compare, Nudge disturbs the copy as little as it can: one particle by a hundredth of a pixel, or one cell. In the particle dish the two futures soon have nothing in common. In many Chemistry dishes the disturbance simply heals. Both follow fixed rules with no dice. The difference is whether small errors grow or shrink, and that is what makes weather hard to forecast and tides easy.'),
      h3('Keeping it quick'),
      h('ul', { class: 'bullets' },
        h('li', null, 'Positions and speeds live in flat arrays of numbers instead of thousands of small objects.'),
        h('li', null, 'Each particle is drawn once as a tiny picture, then stamped.'),
        h('li', null, 'Puzzle scoring runs on a background thread, so the dishes never stutter.')),
      h3('Fair experiments'),
      p('One run can fool you, because luck plays a part. Experiment takes the rules on screen, changes a single slider, and runs the dish from the beginning at up to twenty settings. Most dishes are run several times at each setting, with different seeds. The dots show each run, so you can see how much luck matters, and the line joins the averages. If one step of the slider causes more than a third of the whole change, it is pointed out as the place where things tip.'),
      h3('Nothing to install, nothing to lose'),
      p('After the first visit the app keeps a copy of itself, so it opens without a connection. Your gallery and progress stay in this browser. A backup is one plain file, and restoring it only ever adds to what you have.'),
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
    // On a phone the topics are one long row.
    tabs[TOPICS.findIndex((t) => t.id === topic)]?.scrollIntoView({ block: 'nearest', inline: 'center' });
    article.focus();
  };
}
