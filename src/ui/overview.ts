import { ABOUT } from '../modes/about';
import type { ModeId } from '../modes/mode';
import { button } from './controls';
import { h } from './dom';

export const NAMES: Record<ModeId, string> = { particles: 'Particles', flock: 'Flocks', automata: 'Automata', sand: 'Sand', chemistry: 'Chemistry', lenia: 'Lenia', slime: 'Slime', evolution: 'Evolution', genetics: 'Genetics', creatures: 'Creatures', puzzle: 'Attraction puzzles', rulebook: 'Rulebook puzzles', recipe: 'Recipe puzzles', games: 'Games' };

export const GROUPS: { title: string; about: string; screens: ModeId[] }[] = [
  { title: 'Crowds', about: 'Many small movers, each reacting only to what is near it.', screens: ['particles', 'flock', 'slime'] },
  { title: 'Grids', about: 'Space is cut into cells, and every cell looks at the cells around it.', screens: ['automata', 'sand', 'chemistry', 'lenia'] },
  { title: 'Things that evolve', about: 'Whatever does well leaves more copies, with small changes. Improvement takes care of itself.', screens: ['evolution', 'genetics', 'creatures'] },
  { title: 'To play', about: 'Put what you have learned to use, with levels to beat.', screens: ['games', 'puzzle', 'rulebook', 'recipe'] },
];

/** The dashboard: every screen, what it does, what sets it apart, and what it shows. */
export function createOverview(o: { open: (id: ModeId) => void; explain: (id: ModeId) => void }): HTMLElement {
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
    h('p', { class: 'lead' }, 'Petri is a set of small worlds to play with. In each one, many tiny parts follow a few simple rules, and something appears that nobody put there: a flock, a coral, a creature that walks. Scientists call this emergence. Pick a world, change its rules, and see what happens.'),
    GROUPS.map((g) => h('section', null, h('h2', null, g.title), h('p', null, g.about), h('ul', { class: 'screens' }, g.screens.map(card)))),
    h('section', null, h('h2', null, 'How they differ at a glance'),
      h('div', { class: 'table-scroll' }, h('table', { class: 'compare-table' },
        h('thead', null, h('tr', null, ['Screen', 'Made of', 'Is there a goal?', 'What it shows'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', null, GROUPS.flatMap((g) => g.screens).map((id) => h('tr', null, h('th', { scope: 'row' }, h('button', { type: 'button', onclick: () => o.open(id) }, NAMES[id])), h('td', null, ABOUT[id].made), h('td', null, ABOUT[id].goal), h('td', null, ABOUT[id].shows))))))),
  ));
}
