import { specimenName } from '../sim/names';
import { chaseMatrix, defaultParticleRules, ParticleSim, randomMatrix, resizeMatrix, type ParticleRules } from '../sim/particles';
import { Rng } from '../sim/rng';
import { encodeSpecimen, type Specimen } from '../store/codec';
import { particleAppearance } from '../ui/appearance';
import { button, field, keyHint, presets, section, segmented, slider, tip } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fmt, h } from '../ui/dom';
import { looks } from '../ui/looks';
import { MatrixEditor } from '../ui/matrix';
import { drawParticles, drawPointer } from '../ui/particle-view';
import { openBreeder } from './breeder';
import { openUniverse } from './universe';
import { particlesApart, ParticleWatcher } from '../sim/watch';
import { findClusters } from '../sim/clusters';
import { freshSeed, History, type App, type Mode, type Twin } from './mode';

type Preset = { name: string; about: string; detail: string; seed: number; rules: () => ParticleRules };

const own = (matrix: number[], extra: Partial<ParticleRules> = {}) => (): ParticleRules => ({
  ...defaultParticleRules(),
  species: Math.sqrt(matrix.length),
  matrix,
  ...extra,
});

export const PARTICLE_PRESETS: Preset[] = [
  { name: 'Chase', about: 'Each species hunts the next and flees the last.', detail: 'Four species stand in a ring. Each is strongly drawn to the next one (+1), backs away from the one behind it (−0.5), and likes its own kind (+0.5). So the hunter wants to close in on something that wants to get away. Those two pulls never cancel out, which is why the clumps keep running instead of settling.', seed: 7, rules: defaultParticleRules },
  { name: 'Cells', about: 'Cores gather a skin around themselves.', detail: 'The first species clings to itself (+0.7) and packs into cores. The second is drawn to those cores (+0.6) but dislikes its own kind (−0.3), so it spreads over them like a skin. The third likes the skin but avoids the core, so it gathers on the outside. Nothing says “build a cell”. The layers fall out of who likes whom.', seed: 12, rules: own([0.7, 0.25, -0.2, 0.6, -0.3, 0.1, -0.2, 0.35, 0.3], { reach: 45, count: 900 }) },
  { name: 'Food chain', about: 'Six species in a ring, each after the next.', detail: 'The same rule as Chase, with six species in place of four: love the next, avoid the last, like your own. Every species now ignores three of the others, so chases can pass through each other. Look for trains, where one species follows a second that is itself following a third.', seed: 3, rules: own(chaseMatrix(6), { count: 780 }) },
  { name: 'Truce', about: 'Everyone keeps to their own kind.', detail: 'Each species is strongly drawn to itself (+0.8) and pushed away by everyone else (−0.4). The mix sorts itself into single-species clumps that hold each other at a distance. Feelings are mutual here, so nobody chases anybody, and the dish slowly goes quiet.', seed: 5, rules: own([0.8, -0.4, -0.4, -0.4, 0.8, -0.4, -0.4, -0.4, 0.8]) },
  { name: 'Lattice', about: 'Mutual distaste settles into order.', detail: 'Two species that each dislike their own kind (−0.6) but like the other (+0.4). The best place to stand is next to a stranger and far from your own, so they take turns and settle into an even, alternating pattern. Higher friction helps it hold still, much as salt forms a crystal.', seed: 9, rules: own([-0.6, 0.4, 0.4, -0.6], { count: 700, friction: 0.25 }) },
];

const WORLDS = [
  { value: '680x420', label: 'Small' },
  { value: '960x594', label: 'Medium' },
  { value: '1280x792', label: 'Large' },
];

export class ParticleMode implements Mode {
  readonly id = 'particles';
  readonly rate = 60;
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  private seed = PARTICLE_PRESETS[0]!.seed;
  private name = PARTICLE_PRESETS[0]!.name;
  private preset: Preset | null = PARTICLE_PRESETS[0]!;
  private sim = new ParticleSim(this.seed, defaultParticleRules());
  private history = new History<{ rules: ParticleRules; name: string; preset: string | null }>(() => ({ rules: this.rules, name: this.name, preset: this.preset?.name ?? null }));
  private dish = new Dish('Particle dish', 'Arrow keys move a cursor, Enter attracts, Shift Enter repels.');
  private tool: 1 | -1 = 1;
  private fresh = true;
  private sync: () => void = () => {};

  constructor(private app: App) {
    this.stage = this.dish.el;
    this.dish.onPress = (p) => this.pull(p.x, p.y, p.alt ? -this.tool : this.tool);
    this.dish.onDrag = (p) => this.pull(p.x, p.y, this.sim.pointer.strength < 0 ? -1 : 1);
    this.dish.onRelease = () => (this.sim.pointer.strength = 0);
    this.dish.onResize = () => (this.fresh = true);
    this.panel = this.buildPanel();
    this.sync();
  }

  private pull(x: number, y: number, sign: number): void {
    this.sim.pointer = { x, y, strength: sign * 0.9, radius: 130 };
  }

  get rules(): ParticleRules {
    return this.sim.rules;
  }

  readonly presetNames = PARTICLE_PRESETS.map((p) => p.name);
  pickPreset(name: string): void {
    const p = PARTICLE_PRESETS.find((x) => x.name === name)!;
    this.show(p.rules(), p.seed, p.name, p);
  }

  /** Apply an edit to the running dish. */
  private change(patch: Partial<ParticleRules>, key: string): void {
    this.history.record({ rules: this.rules, name: this.name, preset: this.preset?.name ?? null }, key);
    if (this.preset) {
      this.preset = null;
      this.name = specimenName(this.seed + this.history.size);
    }
    this.sim.setRules({ ...this.rules, ...patch });
    this.sync();
  }

  private show(rules: ParticleRules, seed: number, name: string, preset: Preset | null): void {
    this.history.record({ rules: this.rules, name: this.name, preset: this.preset?.name ?? null }, `load ${name} ${seed}`);
    this.seed = seed;
    this.name = name;
    this.preset = preset;
    this.sim.reset(seed, structuredClone(rules));
    this.watcher.reset();
    this.fresh = true;
    this.sync();
  }

  private rename(name: string): void {
    this.history.record({ rules: this.rules, name: this.name, preset: null }, 'rename');
    this.name = name;
    this.app.changed();
  }

  load(s: Specimen & { mode: 'particles' }): void {
    if (s.look) looks.wear('particles', s.look);
    this.show(s.rules, s.seed, s.name, null);
  }

  private buildPanel(): HTMLElement {
    const picker = presets({
      items: PARTICLE_PRESETS,
      onPick: (name) => this.pickPreset(name),
    });
    const matrix = new MatrixEditor((i, v) => {
      const next = [...this.rules.matrix];
      next[i] = v;
      this.change({ matrix: next }, `m${i}`);
    });
    const count = h('output', null);
    const setSpecies = (n: number) =>
      this.change({ species: n, matrix: resizeMatrix(this.rules.matrix, this.rules.species, n) }, 'species');
    const fewer = button({ icon: 'minus', label: 'Remove a species', iconOnly: true, onClick: () => setSpecies(this.rules.species - 1) });
    const more = button({ icon: 'plus', label: 'Add a species', iconOnly: true, onClick: () => setSpecies(this.rules.species + 1) });

    const num = (key: 'count' | 'reach' | 'friction' | 'force', o: { label: string; min: number; max: number; step: number; hint: string; format?: (v: number) => string }) => {
      const s = slider({ ...o, value: this.rules[key], onInput: (v) => this.change({ [key]: v }, key) });
      return { key, ...s };
    };
    const sliders = [
      num('count', { label: 'Particles', min: 50, max: 2000, step: 10, format: fmt, hint: 'How many particles share the dish' }),
      num('reach', { label: 'Reach', min: 20, max: 120, step: 1, hint: 'How far each particle can feel others' }),
      num('friction', { label: 'Friction', min: 0.02, max: 0.6, step: 0.01, format: (v) => v.toFixed(2), hint: 'How quickly motion dies away' }),
      num('force', { label: 'Force', min: 0.01, max: 0.3, step: 0.01, format: (v) => v.toFixed(2), hint: 'How strongly feelings turn into motion' }),
    ];
    const appearance = particleAppearance({ species: () => this.rules.species, trails: true });
    looks.on('particles', () => (this.fresh = true));
    const world = segmented({
      label: 'Dish size',
      options: WORLDS,
      value: '680x420',
      onChange: (v) => {
        const [width, height] = v.split('x').map(Number) as [number, number];
        this.change({ width, height }, 'world');
      },
    });

    this.sync = () => {
      const r = this.rules;
      picker.set(this.preset?.name ?? null);
      matrix.set(r.species, r.matrix);
      count.textContent = String(r.species);
      fewer.disabled = r.species <= 1;
      more.disabled = r.species >= 6;
      for (const s of sliders) s.set(r[s.key]);
      world.set(`${r.width}x${r.height}`);
      appearance.sync();
      this.dish.setWorld(r.width, r.height);
      this.app.changed();
    };

    return h(
      'div',
      { class: 'panel-inner' },
      section('Presets', picker.el, h('div', { class: 'row' }, button({ icon: 'goal', label: 'Evolve a universe', onClick: () => this.breedUniverse() }), button({ icon: 'dna', label: 'Breed two', onClick: () => this.breed() }))),
      section('Attraction', tip('Pick a square, then drag it up or down or use the slider. The two directions are separate: A can chase B while B runs away.'), matrix.el, field('Species', h('div', { class: 'stepper' }, fewer, count, more), 'How many kinds of particle there are')),
      appearance.el,
      section('Physics', sliders.map((s) => s.el), field('Dish size', world.el, 'A larger dish gives everyone more room')),
      section(
        'Pointer',
        field('Drag to', segmented<1 | -1>({ label: 'Drag to', options: [{ value: 1, label: 'Attract' }, { value: -1, label: 'Repel' }], value: 1, onChange: (v) => (this.tool = v) }).el),
        h('p', { class: 'hint' }, keyHint('Hold Shift while dragging to do the opposite.')),
      ),
    );
  }

  breedUniverse(): void {
    openUniverse((rules, seed) => this.show(rules, seed, specimenName(seed), null));
  }
  private breed(): void {
    openBreeder({ name: this.name, rules: this.rules }, PARTICLE_PRESETS.map((p) => ({ name: p.name, rules: p.rules() })), (rules, seed) =>
      this.show(rules, seed, specimenName(seed), null),
    );
  }

  get dishes() {
    return [this.dish];
  }
  steps(): number {
    return this.sim.steps;
  }
  snapshot(): unknown {
    return this.sim.snapshot();
  }
  restore(s: never): void {
    this.sim.restore(s);
    this.watcher.reset();
    this.fresh = true;
    this.sync();
  }
  twin(): Twin {
    const sim = new ParticleSim();
    sim.restore(this.sim.snapshot());
    const dish = new Dish('The original dish', 'It keeps the old rules.');
    dish.setWorld(this.rules.width, this.rules.height);
    return { dish, steps: () => sim.steps, step: () => sim.step(), apart: () => particlesApart(sim, this.sim), nudge: () => { sim.x[0]! += sim.x[0]! > 1 ? -0.01 : 0.01; return 'one particle by a hundredth of a pixel'; }, render: () => drawParticles(dish.ctx, sim, dish.scale, false, looks.get('particles').trails) };
  }
  private watcher = new ParticleWatcher();
  private looked = 0;
  moments() {
    // Every 40 steps is often enough to catch a merge, and cheap even in a full dish.
    if (Math.abs(this.sim.steps - this.looked) < 40) return [];
    this.looked = this.sim.steps;
    return this.watcher.look(this.sim, looks.names());
  }
  stats(): Record<string, number> {
    const groups = findClusters(this.sim, 12);
    const inside = groups.reduce((a, g) => a + g.members.length, 0);
    return { ...this.sim.stats(), groups: groups.length, grouped: inside / this.sim.n, layers: groups.reduce((a, g) => a + g.layers * g.members.length, 0) / (inside || 1) };
  }

  step(): void {
    this.sim.step();
  }
  render(): void {
    drawParticles(this.dish.ctx, this.sim, this.dish.scale, this.fresh, looks.get('particles').trails);
    this.fresh = false;
    drawPointer(this.dish.ctx, this.sim, this.dish.scale);
    this.dish.drawCursor();
  }
  refresh(): void {}

  reset(seed = this.seed): void {
    this.seed = seed;
    this.sim.reset(seed, this.rules);
    this.watcher.reset();
    this.fresh = true;
    this.app.changed();
  }
  randomize(): void {
    const seed = freshSeed();
    this.show({ ...this.rules, matrix: randomMatrix(this.rules.species, new Rng(seed)) }, seed, specimenName(seed), null);
  }
  undo(): void {
    this.goTo(this.history.undo());
  }
  redo(): void {
    this.goTo(this.history.redo());
  }
  private goTo(before: ReturnType<typeof this.history.undo>): void {
    if (!before) return;
    this.name = before.name;
    this.preset = PARTICLE_PRESETS.find((p) => p.name === before.preset) ?? null;
    this.sim.setRules(before.rules);
    this.sync();
  }
  canUndo(): boolean {
    return this.history.size > 0;
  }
  canRedo(): boolean {
    return this.history.undoneSize > 0;
  }
  caption() {
    return { title: this.name, note: this.preset?.about ?? '', meta: `${fmt(this.sim.n)} particles · seed ${this.seed} · step ${fmt(this.sim.steps)}`, rename: this.preset ? undefined : (name: string) => this.rename(name) };
  }
  specimen(): Specimen {
    return { mode: 'particles', name: this.name, seed: this.seed, rules: structuredClone(this.rules), look: looks.custom('particles') };
  }
  thumbnail(): string {
    return this.dish.thumbnail();
  }
  link(): string {
    return `s=${encodeSpecimen(this.specimen())}`;
  }
}
