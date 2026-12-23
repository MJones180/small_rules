import { breedMatrices, ParticleSim, resizeMatrix, type ParticleRules } from '../sim/particles';
import { Rng } from '../sim/rng';
import { gallery } from '../store/storage';
import { button, dialog, select } from '../ui/controls';
import { fill, h } from '../ui/dom';
import { drawParticles } from '../ui/particle-view';
import { freshSeed } from './mode';

interface Parent {
  name: string;
  rules: ParticleRules;
}

const OFFSPRING = 6;
const MINI = { width: 340, height: 210, count: 150 };

let current: { open(now: Parent, presets: Parent[], onPick: (rules: ParticleRules, seed: number) => void): void } | null = null;

/** Cross two universes and watch several offspring live before choosing one. */
export function openBreeder(now: Parent, presets: Parent[], onPick: (rules: ParticleRules, seed: number) => void): void {
  current ??= createBreeder();
  current.open(now, presets, onPick);
}

function createBreeder() {
  const box = dialog('Breed two universes', 'wide');
  let pick: (rules: ParticleRules, seed: number) => void = () => {};
  let parents: Parent[] = [];
  let chosen = [0, 1];
  let litter: { sim: ParticleSim; rules: ParticleRules; seed: number }[] = [];
  let frame = 0;

  const pickers = h('div', { class: 'breed-parents' });
  const minis = Array.from({ length: OFFSPRING }, (_, i) => {
    const canvas = h('canvas', { width: MINI.width * 1.5, height: MINI.height * 1.5 });
    const el = h('button', { type: 'button', class: 'mini', 'aria-label': `Choose offspring ${i + 1}`, onclick: () => {
      const child = litter[i]!;
      pick(child.rules, child.seed);
      box.close();
    } }, canvas);
    return { el, ctx: canvas.getContext('2d', { alpha: false })! };
  });
  box.body.append(
    pickers,
    h('div', { class: 'breed-grid' }, minis.map((m) => m.el)),
    h('footer', null, h('p', { class: 'hint' }, 'Each value comes from one parent. A few mutate. Pick an offspring to open it.'), button({ icon: 'shuffle', label: 'New litter', onClick: () => breed() })),
  );

  const breed = () => {
    const [a, b] = chosen.map((i) => parents[i]!.rules) as [ParticleRules, ParticleRules];
    const species = Math.max(a.species, b.species);
    const A = resizeMatrix(a.matrix, a.species, species);
    const B = resizeMatrix(b.matrix, b.species, species);
    litter = Array.from({ length: OFFSPRING }, () => {
      const seed = freshSeed();
      const rng = new Rng(seed);
      const body = rng.chance(0.5) ? a : b;
      const rules = { ...body, species, matrix: breedMatrices(A, B, rng) };
      const sim = new ParticleSim(seed, { ...rules, ...MINI });
      // Skip the first moments, when every dish is just noise.
      for (let k = 0; k < 120; k++) sim.step();
      return { sim, rules, seed };
    });
  };

  const showParents = () => {
    const options = parents.map((p, i) => ({ value: i, label: p.name }));
    fill(
      pickers,
      ['First parent', 'Second parent'].map((label, slot) =>
        h('label', { class: 'field stacked' }, h('span', { class: 'field-label' }, label), select({ label, options, value: chosen[slot]!, onChange: (v) => { chosen[slot] = v; breed(); } })),
      ),
    );
  };

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const loop = () => {
    litter.forEach(({ sim }, i) => {
      if (!still.matches) sim.step();
      drawParticles(minis[i]!.ctx, sim, 1.5, { trails: false, shapes: false });
    });
    frame = requestAnimationFrame(loop);
  };
  box.onClose(() => cancelAnimationFrame(frame));

  return {
    open(now: Parent, presets: Parent[], onPick: typeof pick) {
      pick = onPick;
      const saved = gallery.all().flatMap((s) => (s.mode === 'particles' ? [{ name: s.name, rules: s.rules }] : []));
      parents = [{ name: `${now.name} (on screen)`, rules: structuredClone(now.rules) }, ...saved, ...presets.filter((p) => p.name !== now.name)];
      chosen = [0, 1];
      showParents();
      breed();
      box.open();
      cancelAnimationFrame(frame);
      loop();
    },
  };
}
