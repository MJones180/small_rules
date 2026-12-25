import type { ParticleRules } from '../sim/particles';
import { enlarge, GOALS, LIFETIME, LITTER, UniverseBreeder, type Goal } from '../sim/universe';
import { LineChart } from '../ui/chart';
import { button, dialog, segmented, select, field } from '../ui/controls';
import { fmt, h } from '../ui/dom';
import { icon } from '../ui/icons';
import { drawParticles } from '../ui/particle-view';
import { freshSeed } from './mode';

const GOAL_INFO: Record<Goal, { label: string; words: string }> = {
  crawl: { label: 'Something that crawls', words: 'Scores how far particles really travel, times the share that travel in groups. Jittering on the spot earns nothing.' },
  cells: { label: 'Cells with layers', words: 'Scores groups whose species sit at different depths, such as a core wearing a skin.' },
  rings: { label: 'Rings', words: 'Scores groups that are hollow in the middle. The hardest goal here, and the slowest to improve.' },
  giants: { label: 'One giant', words: 'Scores a few large groups over many small ones. Watch how quickly it settles for a single blob: the easiest answer is often the dullest.' },
  restless: { label: 'Never sits still', words: 'Scores plain speed. Breeding will happily give you chaos, because that is exactly what was asked for.' },
  surprise: { label: 'Surprise me', words: 'There is no target. A dish scores for behaving unlike anything seen so far, so the search keeps moving on instead of settling. This is called novelty search.' },
};
const SPEEDS = [{ value: 1, label: '1×' }, { value: 4, label: '4×' }, { value: 40, label: 'Max' }];

let current: { open(pick: (rules: ParticleRules, seed: number) => void): void } | null = null;
export function openUniverse(pick: (rules: ParticleRules, seed: number) => void): void {
  current ??= create();
  current.open(pick);
}

/** A wall of small dishes, bred toward a goal by a genetic algorithm. */
function create() {
  const box = dialog('Evolve new rules', 'wide universe');
  let pick: (rules: ParticleRules, seed: number) => void = () => {};
  let goal: Goal = 'crawl';
  let species = 3;
  let speed = 4;
  let running = true;
  let frame = 0;
  const breeder = new UniverseBreeder(freshSeed(), species, goal);

  const words = h('p', { class: 'preset-detail' });
  const generation = h('output', null);
  const best = h('output', null);
  const progress = h('i');
  const chart = new LineChart('Best and average score in each generation', { height: 84, range: [0, 100], axis: true, unit: 'generation', empty: 'Drawn after two generations' });
  const playBtn = button({ icon: 'pause', label: 'Pause', onClick: () => { running = !running; paintPlay(); } });
  const paintPlay = () => {
    playBtn.replaceChildren(icon(running ? 'pause' : 'play'), h('span', null, running ? 'Pause' : 'Resume'));
  };
  const minis = Array.from({ length: LITTER }, (_, i) => {
    const canvas = h('canvas', { width: 510, height: 315 });
    const tag = h('span', null);
    const el = h('button', { type: 'button', class: 'mini', onclick: () => {
      const u = breeder.population[i]!;
      pick(enlarge(u.rules), u.seed);
      box.close();
    } }, canvas, tag);
    return { el, tag, ctx: canvas.getContext('2d', { alpha: false })! };
  });

  const restart = () => {
    breeder.reset(freshSeed(), species, goal);
    paint();
  };
  const paint = () => {
    words.textContent = GOAL_INFO[goal].words;
    generation.textContent = fmt(breeder.generation);
    const last = breeder.history.at(-1);
    best.textContent = last ? String(Math.round(last.best)) : '–';
    const css = getComputedStyle(document.documentElement);
    chart.set(breeder.history.map((_, i) => i + 1), [
      { name: 'Best', color: css.getPropertyValue('--accent'), values: breeder.history.map((r) => r.best) },
      { name: 'Average', color: css.getPropertyValue('--ink-3'), values: breeder.history.map((r) => r.average) },
    ]);
    breeder.population.forEach((u, i) => {
      // Elites were copied from the top of the last generation, so their score is already known.
      const kept = u.parents && u.parents[0] === u.parents[1] && u.rules === breeder.last[u.parents[0]]?.rules;
      const says = !u.parents ? (breeder.generation === 1 ? 'Random' : 'Newcomer') : kept ? `Champion, scored ${Math.round(breeder.last[u.parents[0]]!.score)}` : `Child of ${u.parents[0] === u.parents[1] ? `no. ${u.parents[0] + 1}` : `no. ${u.parents[0] + 1} and no. ${u.parents[1] + 1}`}`;
      minis[i]!.tag.textContent = says;
      minis[i]!.el.setAttribute('aria-label', `Open dish ${i + 1}. ${says}`);
    });
  };

  const goalPick = select<Goal>({ label: 'Goal', options: GOALS.map((g) => ({ value: g, label: GOAL_INFO[g].label })), value: goal, onChange: (v) => { goal = v; restart(); } });
  const metric = (label: string, out: HTMLElement) => h('div', { class: 'metric' }, h('span', null, label), out);
  box.body.append(
    h('aside', null,
      h('label', { class: 'field stacked' }, h('span', { class: 'field-label' }, 'Breed toward'), goalPick),
      words,
      field('Species', segmented({ label: 'Species', options: [2, 3, 4, 5].map((v) => ({ value: v, label: String(v) })), value: species, onChange: (v) => { species = v; restart(); } }).el),
      field('Speed', segmented({ label: 'Speed', options: SPEEDS, value: speed, onChange: (v) => (speed = v) }).el),
      h('div', { class: 'row' }, playBtn, button({ icon: 'reset', label: 'Start over', onClick: restart })),
      h('div', null, metric('Generation', generation), h('div', { class: 'bar' }, progress)),
      h('div', null, metric('Best score', best), chart.el),
      h('p', { class: 'hint' }, 'The genes are the Attraction grid, reach, friction, and force. The two best survive, one newcomer arrives, and the rest are children. Click any dish to open it on the Particles screen.')),
    h('div', { class: 'wall' }, minis.map((m) => m.el)),
  );

  const loop = () => {
    if (running) {
      const start = performance.now();
      for (let k = 0; k < speed; k++) {
        if (breeder.step()) paint();
        if (performance.now() - start > 11) break;
      }
    }
    progress.style.width = `${(breeder.clock / LIFETIME) * 100}%`;
    breeder.population.forEach((u, i) => drawParticles(minis[i]!.ctx, u.sim, 1.5));
    frame = requestAnimationFrame(loop);
  };
  box.onClose(() => cancelAnimationFrame(frame));
  return {
    open(onPick: typeof pick) {
      pick = onPick;
      box.open();
      paint();
      cancelAnimationFrame(frame);
      loop();
    },
  };
}
