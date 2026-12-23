import { defaultSlimeRules, SlimeSim, type SlimeRules, type SlimeStart } from '../sim/slime';
import { field, segmented, slider } from '../ui/controls';
import { fmt, h } from '../ui/dom';
import { FieldMode, type FieldPreset } from './field';
import type { App } from './mode';

export const SLIME_PRESETS: FieldPreset<SlimeRules>[] = [
  { name: 'Roads', seed: 3, about: 'A road network that nobody planned.', rules: {}, detail: 'Thousands of crawlers each smell three spots ahead, turn toward the strongest trail, and leave more trail behind them. A path that is used gets stronger and attracts more users, while a path nobody takes fades. Out of that comes a net of roads that keeps shortening itself.' },
  { name: 'Foraging', seed: 3, about: 'Food in the dish becomes stops on the network.', rules: { food: 9, crawlers: 6000, fade: 0.15, reach: 14 }, detail: 'The bright dots are food, which never stops smelling. Crawlers link them up, then trim away detours. In 2010, researchers laid out food like the cities around Tokyo, and real slime mold grew something close to the actual rail network. Add your own food with the brush and watch the roads reroute.' },
  { name: 'Honeycomb', seed: 3, about: 'Fast crawlers with long feelers build wide cells.', rules: { speed: 2, reach: 18, spread: 45, turn: 20, crawlers: 14000 }, detail: 'Feelers that reach far cannot see small gaps, so small holes close and only large ones survive. Turning slowly keeps the roads smooth. The walls pull tight much as soap films do, and meet three at a time.' },
  { name: 'Veins', seed: 3, about: 'Narrow feelers, thick branching trunks.', rules: { spread: 22, reach: 14, turn: 22, fade: 0.05 }, detail: 'With its feelers close together, a crawler notices only what is almost straight ahead, so it commits to a road and rarely leaves it. Trails fade slowly here, which gives old trunks time to thicken before they are abandoned.' },
  { name: 'Crowd', seed: 3, about: 'Twice the traffic, a much finer net.', rules: { crawlers: 18000 }, detail: 'The same crawlers as Roads, with twice as many of them. There is enough traffic to keep far more streets alive, so the net stays fine for longer. Lower the number and watch whole districts fall into disuse.' },
];

export const createSlime = (app: App): FieldMode<SlimeRules> =>
  new FieldMode<SlimeRules>(app, {
    id: 'slime', rate: 60, presets: SLIME_PRESETS, defaults: defaultSlimeRules, create: () => new SlimeSim(), rulesTitle: 'Crawlers', amount: 'Trails',
    sliders: [
      { key: 'crawlers', label: 'Crawlers', min: 500, max: 20000, step: 500, format: fmt, hint: 'How many share the dish' },
      { key: 'reach', label: 'Feeler length', min: 2, max: 30, step: 1, hint: 'How far ahead each one smells' },
      { key: 'spread', label: 'Feeler angle', min: 5, max: 120, step: 1, format: (v) => `${v}°`, hint: 'How far apart the feelers are' },
      { key: 'turn', label: 'Turning', min: 2, max: 120, step: 1, format: (v) => `${v}°`, hint: 'How sharply they can turn in one step' },
      { key: 'speed', label: 'Speed', min: 0.3, max: 3, step: 0.1, format: (v) => v.toFixed(1), hint: 'Distance covered in one step' },
      { key: 'fade', label: 'Fading', min: 0.01, max: 0.4, step: 0.01, format: (v) => `${Math.round(v * 100)}%`, hint: 'Share of the trail lost each step' },
    ],
    extra: (change) => {
      const start = segmented<SlimeStart>({ label: 'Start as', options: [{ value: 'scatter', label: 'Scattered' }, { value: 'disc', label: 'One blob' }], value: 'scatter', onChange: (v) => change({ start: v }, 'start', true) });
      const food = slider({ label: 'Food at the start', min: 0, max: 30, step: 1, value: 0, hint: 'Restarts the dish', onInput: (v) => change({ food: v }, 'food', true) });
      return { el: h('div', { class: 'section-body flush' }, field('Start as', start.el, 'Where the crawlers begin'), food.el), sync: (r) => { start.set(r.start); food.set(r.food); } };
    },
    brush: { add: 'Food', remove: 'Erase', size: 3 },
    random: (_, pick) => ({ spread: Math.round(pick(15, 70)), reach: Math.round(pick(6, 20)), turn: Math.round(pick(15, 60)), speed: +pick(0.8, 2).toFixed(1), fade: +pick(0.05, 0.16).toFixed(2), crawlers: Math.round(pick(12, 30)) * 500, food: Math.random() < 0.5 ? 0 : Math.round(pick(4, 14)) }),
  });
