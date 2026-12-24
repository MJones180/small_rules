import type { ModeId } from '../modes/mode';
import { button } from './controls';
import { STEPS } from '../modes/journey';
import { doneSteps } from '../store/progress';
import { fill, h } from './dom';

export const NAMES: Record<ModeId, string> = { particles: 'Particles', flock: 'Flocks', gravity: 'Gravity', epidemic: 'Epidemic', automata: 'Automata', sand: 'Sand', chemistry: 'Chemistry', lenia: 'Lenia', slime: 'Slime', evolution: 'Evolution', genetics: 'Genetics', creatures: 'Creatures', puzzle: 'Attraction puzzles', rulebook: 'Rulebook puzzles', recipe: 'Recipe puzzles', lamps: 'Lamplighter puzzles' };

/** One line each, for menus. */
export const LINES: Record<ModeId, string> = {
  particles: 'Dots that chase, flee, and build cells', flock: 'Birds that turn as one', slime: 'Trails that become road networks', epidemic: 'Slow an illness in a crowd', gravity: 'Grow planets and fly between orbits',
  automata: 'Cells that follow rules you write', sand: 'Pour, grow, melt, and burn', chemistry: 'Spots, stripes, and coral', lenia: 'Soft creatures that glide',
  evolution: 'Survival, hunters, and new species', genetics: 'Breed swimmers that find food', creatures: 'Bodies that learn to walk',
  puzzle: 'Find what the particles feel', rulebook: 'Work out the rules of a grid', recipe: 'Match a growing pattern', lamps: 'Aim living patterns at the lamps',
};

export const GROUPS: { title: string; about: string; screens: ModeId[] }[] = [
  { title: 'Crowds', about: 'Many small movers, each reacting to the others around it.', screens: ['particles', 'flock', 'epidemic', 'gravity'] },
  { title: 'Grids', about: 'Space is cut into cells, and every cell looks at the cells around it.', screens: ['automata', 'sand', 'chemistry', 'lenia'] },
  { title: 'Living things', about: 'Creatures with a few simple habits. Most of them improve from one generation to the next.', screens: ['slime', 'evolution', 'genetics', 'creatures'] },
  { title: 'Puzzles', about: 'The same worlds, with something hidden in them. Each kind has levels, a new puzzle every day, and an endless supply.', screens: ['puzzle', 'rulebook', 'recipe', 'lamps'] },
];

/** The front page: a way in, and a picture of every screen. */
export function createOverview(o: { open: (id: ModeId) => void; journey: () => void; surprise: () => void; watch: () => void }): { el: HTMLElement; paint(): void } {
  const start = h('div', { class: 'row overview-start' });
  const card = (id: ModeId) => h('li', null, h('button', { type: 'button', class: 'screen', onclick: () => o.open(id) },
    h('img', { src: `${import.meta.env.BASE_URL}overview/${id}.jpg`, alt: '', width: 640, height: 360, loading: 'lazy' }),
    h('strong', null, NAMES[id].replace(' puzzles', '')),
    h('span', null, LINES[id])));
  const el = h('div', { class: 'overview', role: 'region', 'aria-label': 'Overview' }, h('div', { class: 'overview-inner' },
    h('h1', null, 'Simple rules, surprising worlds'),
    h('p', { class: 'lead' }, 'In each of these small worlds, many tiny parts follow a few simple rules, and something appears that nobody put there: a flock, a coral, a creature that walks. Pick one, change its rules, and see what happens. The dark picture each one runs in is called its dish.'),
    start,
    GROUPS.map((g) => h('section', null, h('h2', null, g.title), h('ul', { class: 'screens' }, g.screens.map(card)))),
  ));
  return {
    el,
    paint() {
      const done = STEPS.filter(doneSteps()).length;
      fill(start,
        button({ icon: 'journey', label: done && done < STEPS.length ? 'Continue the journey' : 'Take the journey', kind: 'primary', onClick: o.journey }),
        button({ icon: 'dice', label: 'Surprise me', onClick: o.surprise }),
        button({ icon: 'ambient', label: 'Just watch', onClick: o.watch }),
        h('p', { class: 'hint' }, done ? `${done} of ${STEPS.length} steps done` : 'The journey is a guided path through all of it.'));
    },
  };
}
