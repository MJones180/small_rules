import { defaultLeniaRules, LeniaSim, type LeniaRules, type LeniaStart } from '../sim/lenia';
import { field, segmented, slider } from '../ui/controls';
import { h } from '../ui/dom';
import { FieldMode, type FieldPreset } from './field';
import type { App } from './mode';

export const LENIA_PRESETS: FieldPreset<LeniaRules>[] = [
  { name: 'Gliders', seed: 2, about: 'Soft creatures that swim on their own.', rules: { count: 3 }, detail: 'Each blob is an Orbium, found by Bert Chan in 2018. Its front edge sits where the neighborhood is just right, so it grows. Its back edge is too crowded, so it fades. The shape is rebuilt a little further along at every step, and it travels without anything being told to move.' },
  { name: 'Collision', seed: 1, about: 'Too many gliders in one pond.', rules: { count: 9 }, detail: 'The same creatures with less room. When two of them touch, the overlap tips both off balance. Some bounce, some vanish, and some burst into a growth that spreads over the whole dish. Try new seeds to see each ending.' },
  { name: 'Soup', seed: 3, about: 'Order out of random patches.', rules: { start: 'soup', count: 8, center: 0.14, tolerance: 0.018, radius: 8 }, detail: 'It begins with noise. Most of it dies in the first few steps because the neighborhood is too full or too empty. Whatever happens to sit near the sweet spot survives, and it organizes the space around itself.' },
  { name: 'Beads', seed: 3, about: 'A calm lattice with plenty of slack.', rules: { start: 'soup', count: 8, center: 0.18, tolerance: 0.026, radius: 10 }, detail: 'A wider tolerance lets cells survive in more places, so growth is steady instead of fragile. Blobs settle at a set distance from each other and hold still. More forgiving rules give a tamer world, and nothing here ever learns to swim.' },
];

export const createLenia = (app: App): FieldMode<LeniaRules> =>
  new FieldMode<LeniaRules>(app, {
    id: 'lenia', rate: 30, presets: LENIA_PRESETS, defaults: defaultLeniaRules, create: () => new LeniaSim(), rulesTitle: 'Growth', amount: 'Life',
    sliders: [
      { key: 'center', label: 'Sweet spot', min: 0.08, max: 0.4, step: 0.002, format: (v) => v.toFixed(3), hint: 'How full a neighborhood has to be for a cell to grow' },
      { key: 'tolerance', label: 'Tolerance', min: 0.005, max: 0.08, step: 0.0005, format: (v) => v.toFixed(4), hint: 'How far from the sweet spot still counts as good' },
      { key: 'radius', label: 'Sight', min: 6, max: 18, step: 1, hint: 'How many cells away each one can sense' },
      { key: 'pace', label: 'Smoothness', min: 4, max: 30, step: 1, hint: 'Steps per unit of time. Higher is smoother and slower' },
    ],
    extra: (change) => {
      const start = segmented<LeniaStart>({ label: 'Start with', options: [{ value: 'gliders', label: 'Gliders' }, { value: 'soup', label: 'Soup' }], value: 'gliders', onChange: (v) => change({ start: v }, 'start', true) });
      const count = slider({ label: 'How many', min: 1, max: 24, step: 1, value: 3, hint: 'Restarts the dish', onInput: (v) => change({ count: v }, 'count', true) });
      return { el: h('div', { class: 'section-body flush' }, field('Start with', start.el, 'Gliders are ready-made swimmers. Soup is random patches'), count.el), sync: (r) => { start.set(r.start); count.set(r.count); } };
    },
    brush: { add: 'Grow', remove: 'Erase', size: 9 },
    random: (r, pick) => {
      const center = pick(0.12, 0.24);
      return { center: +center.toFixed(3), tolerance: +(center * pick(0.148, 0.19)).toFixed(4), start: 'soup' as const, count: 8, radius: Math.min(r.radius, 11) };
    },
  });
