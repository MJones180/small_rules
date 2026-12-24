import { ABOUT } from '../modes/about';
import type { ModeId } from '../modes/mode';
import { button } from './controls';
import { h } from './dom';

export const NAMES: Record<ModeId, string> = { particles: 'Particles', flock: 'Flocks', epidemic: 'Epidemic', automata: 'Automata', sand: 'Sand', chemistry: 'Chemistry', lenia: 'Lenia', slime: 'Slime', evolution: 'Evolution', genetics: 'Genetics', creatures: 'Creatures', puzzle: 'Attraction puzzles', rulebook: 'Rulebook puzzles', recipe: 'Recipe puzzles', lamps: 'Lamplighter puzzles' };

/** One line each, for menus. */
export const LINES: Record<ModeId, string> = {
  particles: 'Dots that chase, flee, and build cells', flock: 'Birds that turn as one', slime: 'Trails that become road networks', epidemic: 'Slow an illness in a crowd',
  automata: 'Cells that follow rules you write', sand: 'Pour, grow, melt, and burn', chemistry: 'Spots, stripes, and coral', lenia: 'Soft creatures that glide',
  evolution: 'Survival, hunters, and new species', genetics: 'Breed swimmers that find food', creatures: 'Bodies that learn to walk',
  puzzle: 'Find what the particles feel', rulebook: 'Work out the rules of a grid', recipe: 'Match a growing pattern', lamps: 'Aim living patterns at the lamps',
};

export const GROUPS: { title: string; about: string; screens: ModeId[] }[] = [
  { title: 'Crowds', about: 'Many small movers, each reacting only to what is near it.', screens: ['particles', 'flock', 'slime', 'epidemic'] },
  { title: 'Grids', about: 'Space is cut into cells, and every cell looks at the cells around it.', screens: ['automata', 'sand', 'chemistry', 'lenia'] },
  { title: 'Evolving life', about: 'Whatever does well leaves more copies, with small changes. Improvement takes care of itself.', screens: ['evolution', 'genetics', 'creatures'] },
  { title: 'Puzzles', about: 'The same worlds, with something hidden in them. Each kind has levels, a new puzzle every day, and an endless supply.', screens: ['puzzle', 'rulebook', 'recipe', 'lamps'] },
];

/** The dashboard: every screen, what it does, what sets it apart, and what it shows. */
export function createOverview(o: { open: (id: ModeId) => void; explain: (id: ModeId) => void; journey: () => void }): HTMLElement {
  const card = (id: ModeId) => {
    const a = ABOUT[id];
    return h('li', { class: 'screen' },
      h('button', { type: 'button', class: 'screen-image', tabindex: -1, 'aria-hidden': 'true', onclick: () => o.open(id) }, h('img', { src: `${import.meta.env.BASE_URL}overview/${id}.jpg`, alt: '', width: 640, height: 360, loading: 'lazy' })),
      h('div', { class: 'screen-body' },
        h('h3', null, NAMES[id]),
        h('p', null, a.what),
        h('dl', null,
          h('div', null, h('dt', null, 'Why it is unique'), h('dd', null, a.unique)),
          h('div', null, h('dt', null, 'What it shows'), h('dd', null, a.shows))),
        h('div', { class: 'row' }, button({ label: `Open ${NAMES[id]}`, kind: 'primary', onClick: () => o.open(id) }), button({ icon: 'sigma', label: 'The math', kind: 'quiet', onClick: () => o.explain(id) }))));
  };
  return h('div', { class: 'overview', role: 'region', 'aria-label': 'Overview' }, h('div', { class: 'overview-inner' },
    h('h1', null, 'Simple rules, surprising worlds'),
    h('p', { class: 'lead' }, 'Small Rules is a set of small worlds to play with. In each one, many tiny parts follow a few simple rules, and something appears that nobody put there: a flock, a coral, a creature that walks. Scientists call this emergence. Pick a world, change its rules, and see what happens.'),
    h('div', { class: 'row overview-start' }, button({ icon: 'journey', label: 'Take the journey', kind: 'primary', onClick: o.journey }), h('p', { class: 'hint' }, 'A guided path through all of it. Or just pick something below.')),
    GROUPS.map((g) => h('section', null, h('h2', null, g.title), h('p', null, g.about), h('ul', { class: 'screens' }, g.screens.map(card)))),
    h('section', null, h('h2', null, 'How they differ at a glance'),
      h('div', { class: 'table-scroll' }, h('table', { class: 'compare-table' },
        h('thead', null, h('tr', null, ['Screen', 'Made of', 'Is there a goal?', 'What it shows'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', null, GROUPS.flatMap((g) => g.screens).map((id) => h('tr', null, h('th', { scope: 'row' }, h('button', { type: 'button', onclick: () => o.open(id) }, NAMES[id])), h('td', null, ABOUT[id].made), h('td', null, ABOUT[id].goal), h('td', null, ABOUT[id].shows))))))),
  ));
}
