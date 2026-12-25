import { BRAIN_GENES, SENSES } from '../sim/brain';
import { defaultGeneticsRules, FEELERS, FOOD_RADIUS, GENETICS_PRESETS, GeneticsSim, randomCourse, SIGHT, type Crossover, type GeneticsRules, type Mind, type Selection, type Wall, type Yardstick } from '../sim/genetics';
import { specimenName } from '../sim/names';
import { Rng } from '../sim/rng';
import { encodeSpecimen, type Specimen } from '../store/codec';
import type { GeneticsLook } from '../store/look';
import { flatAppearance } from '../ui/appearance';
import { LineChart } from '../ui/chart';
import { button, field, presets, section, segmented, select, slider, toggle, tip } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fill, fmt, h, inkOn, plural } from '../ui/dom';
import { BrainView } from '../ui/brain-view';
import { directionKey, genomeStrip, weightColor, weightKey } from '../ui/genome';
import { looks } from '../ui/looks';
import { shapePath } from '../ui/species';
import type { Moment } from '../sim/watch';
import { freshSeed, History, type App, type Mode, type Twin } from './mode';

type Tool = 'inspect' | 'wall' | 'erase' | 'food';
type Kept = { rules: GeneticsRules; name: string; preset: string | null };

const HINTS = {
  mind: {
    list: 'A fixed list of moves, followed blindly. Quick to evolve, but it only fits the course it was bred on.',
    brain: 'A small neural network that feels for walls and smells the food, then decides. The genes are its connections, so it can handle places it has never been.',
  } satisfies Record<Mind, string>,
  selection: {
    tournament: 'Draw three swimmers at random and let the best one breed. Steady pressure that still gives average swimmers a chance.',
    roulette: 'Every swimmer gets a slice of the wheel as wide as its score. Gentle: when scores are close, it hardly chooses at all.',
    top: 'Only the best fifth may breed. Fast, but variety disappears quickly.',
  } satisfies Record<Selection, string>,
  crossover: {
    cut: 'The child takes one parent’s genes up to a random point, then the other’s. Good runs of moves stay together.',
    mix: 'Each gene comes from either parent by coin flip. More shuffling, but it breaks up sequences that worked.',
    clone: 'One parent only. All new ideas have to come from mutation.',
  } satisfies Record<Crossover, string>,
  yardstick: {
    path: 'Distance is measured along the shortest route around the walls, so every step of real progress counts.',
    straight: 'Distance is measured through walls. Simple, and easily fooled by dead ends.',
  } satisfies Record<Yardstick, string>,
};

export class GeneticsMode implements Mode {
  readonly id = 'genetics';
  readonly rate = 60;
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  private seed = 4;
  private name = 'Open water';
  private preset: string | null = 'Open water';
  private sim = new GeneticsSim(this.seed, defaultGeneticsRules());
  private history = new History<Kept>(() => ({ rules: this.rules, name: this.name, preset: this.preset }));
  private dish = new Dish('Genetics dish', 'Arrow keys move a cursor. Enter uses the current tool.');
  private tool: Tool = 'inspect';
  private selected = -1;
  private draft: { x: number; y: number; to: { x: number; y: number } } | null = null;
  private note = h('p', { class: 'hint', role: 'status' });
  private made = h('div', { class: 'inspector' });
  private madeFor = '';
  private brain = new BrainView();
  private brainWords = h('p', { class: 'hint' });
  private brainSection!: HTMLDetailsElement;
  private colors: string[] = [];
  private sync: () => void = () => {};
  private refreshPanel: () => void = () => {};

  constructor(private app: App) {
    this.stage = this.dish.el;
    this.dish.onPress = (p) => this.press(p.x, p.y);
    this.dish.onDrag = (p) => {
      if (this.draft) this.draft.to = { x: p.x, y: p.y };
      else if (this.tool === 'food') this.moveFood(p.x, p.y);
      else if (this.tool === 'erase') this.erase(p.x, p.y);
    };
    this.dish.onRelease = () => this.finishWall();
    this.panel = this.buildPanel();
    looks.on('genetics', () => this.paintColors());
    this.paintColors();
    this.sync();
  }

  private get rules(): GeneticsRules {
    return this.sim.rules;
  }

  // Course --------------------------------------------------------------------

  private press(x: number, y: number): void {
    if (this.tool === 'wall') this.draft = { x, y, to: { x, y } };
    else if (this.tool === 'food') this.moveFood(x, y);
    else if (this.tool === 'erase') this.erase(x, y);
    else {
      let best = -1;
      let near = 24;
      for (let i = 0; i < this.sim.n; i++) {
        const d = Math.hypot(this.sim.x[i]! - x, this.sim.y[i]! - y);
        if (d < near) [near, best] = [d, i];
      }
      this.selected = best;
      this.refresh();
    }
  }

  private moveFood(x: number, y: number): void {
    const { width, height, walls } = this.rules;
    const food = { x: Math.min(width - 16, Math.max(16, x)), y: Math.min(height - 16, Math.max(16, y)) };
    if (!walls.some((w) => touches(w, food, 6))) this.change({ food }, 'food');
  }

  private erase(x: number, y: number): void {
    const left = this.rules.walls.filter((w) => !touches(w, { x, y }, 5));
    if (left.length < this.rules.walls.length) this.change({ walls: left }, 'walls');
  }

  private draftWall(): Wall | null {
    if (!this.draft) return null;
    const { x, y, to } = this.draft;
    // A thin drag still makes a wall thick enough to stop a swimmer.
    const w = Math.max(10, Math.abs(to.x - x));
    const hh = Math.max(10, Math.abs(to.y - y));
    return { x: Math.round(Math.min(x, to.x)), y: Math.round(Math.min(y, to.y)), w: Math.round(w), h: Math.round(hh) };
  }

  private finishWall(): void {
    const wall = this.draftWall();
    this.draft = null;
    if (!wall || wall.w + wall.h < 32) return;
    this.note.textContent = '';
    if (touches(wall, this.rules.start, 12) || touches(wall, this.rules.food, FOOD_RADIUS)) this.note.textContent = 'Walls cannot cover the start or the food.';
    else if (this.rules.walls.length >= 30) this.note.textContent = 'That is the most walls a dish can hold.';
    else this.change({ walls: [...this.rules.walls, wall] }, `wall${this.rules.walls.length}`);
  }

  // Rules ---------------------------------------------------------------------

  private keep(key: string): void {
    this.history.record({ rules: this.rules, name: this.name, preset: this.preset }, key);
  }

  private change(patch: Partial<GeneticsRules>, key: string): void {
    this.keep(key);
    if (this.preset) {
      this.preset = null;
      this.name = specimenName(this.seed + this.history.size);
    }
    this.sim.setRules({ ...this.rules, ...patch });
    this.sync();
  }

  private show(rules: GeneticsRules, seed: number, name: string, preset: string | null): void {
    this.keep(`load ${name} ${seed}`);
    this.name = name;
    this.preset = preset;
    this.sim.setRules(structuredClone(rules));
    this.reset(seed);
    this.sync();
  }

  private rename(name: string): void {
    this.keep('rename');
    this.name = name;
    this.app.changed();
  }

  load(s: Specimen & { mode: 'genetics' }): void {
    if (s.look) looks.wear('genetics', s.look);
    this.show(s.rules, s.seed, s.name, null);
  }

  private buildPanel(): HTMLElement {
    const picker = presets({
      items: Object.entries(GENETICS_PRESETS).map(([name, p]) => ({ name, about: p.about, detail: p.detail })),
      onPick: (name) => this.pickPreset(name),
    });

    const facts = { generation: h('output', null), best: h('output', null), average: h('output', null), arrived: h('output', null), diversity: h('output', null) };
    const scores = new LineChart('Best and average score in each generation', { height: 110, range: [0, 100], axis: true, format: (v) => String(Math.round(v)), unit: 'generation' });
    const variety = new LineChart('Diversity in each generation', { height: 48, range: [0, 1], format: (v) => `${Math.round(v * 100)}%`, unit: 'generation' });
    const skip = (n: number) => button({ label: `+${n}`, onClick: () => { this.sim.skip(n); this.refresh(); this.app.changed(); } });

    const num = (key: 'population' | 'genes' | 'mutation' | 'elite', o: { label: string; min: number; max: number; step: number; hint: string; format?: (v: number) => string }) => ({
      key,
      ...slider({ ...o, value: this.rules[key], onInput: (v) => this.change({ [key]: v }, key) }),
    });
    const sliders = [
      num('mutation', { label: 'Mutation', min: 0, max: 0.3, step: 0.005, format: (v) => `${+(v * 100).toFixed(1)}%`, hint: 'Chance that each gene changes when it is copied' }),
      num('elite', { label: 'Elites', min: 0, max: 10, step: 1, hint: 'How many of the best are copied unchanged' }),
      num('population', { label: 'Population', min: 10, max: 400, step: 10, hint: 'Swimmers per generation. Takes hold next generation' }),
      num('genes', { label: 'Genes', min: 10, max: 90, step: 5, hint: 'Moves per swimmer. More genes also means a longer life' }),
      // For brains the same setting only decides how long they live.
      num('genes', { label: 'Lifetime', min: 10, max: 90, step: 5, hint: 'How long each generation gets to swim' }),
    ];
    const shuffle = toggle({ label: 'New course every generation', hint: 'Rewards swimmers that can handle any course, not just one', value: this.rules.shuffle, onChange: (v) => this.change({ shuffle: v }, 'shuffle') });
    const choice = <K extends 'mind' | 'selection' | 'crossover' | 'yardstick'>(key: K, label: string, options: { value: GeneticsRules[K]; label: string }[]) => {
      const hint = h('p', { class: 'hint' });
      const seg = segmented<GeneticsRules[K]>({ label, options, value: this.rules[key], onChange: (v) => this.change({ [key]: v }, key) });
      const texts = HINTS[key] as Record<string, string>;
      return { el: h('div', { class: 'choice' }, h('span', { class: 'field-label' }, label), seg.el, hint), sync: () => { seg.set(this.rules[key]); hint.textContent = texts[this.rules[key]]!; } };
    };
    const choices = [
      choice('mind', 'What the genes describe', [{ value: 'list', label: 'A list of moves' }, { value: 'brain', label: 'A brain' }]),
      choice('selection', 'Who gets to breed', [{ value: 'tournament', label: 'Tournament' }, { value: 'roulette', label: 'Roulette' }, { value: 'top', label: 'Top fifth' }]),
      choice('crossover', 'How parents combine', [{ value: 'cut', label: 'One cut' }, { value: 'mix', label: 'Coin flips' }, { value: 'clone', label: 'Clone' }]),
      choice('yardstick', 'Measure distance', [{ value: 'path', label: 'Around walls' }, { value: 'straight', label: 'Straight line' }]),
    ];
    const tool = segmented<Tool>({
      label: 'Tool',
      options: [{ value: 'inspect', label: 'Inspect' }, { value: 'wall', label: 'Wall' }, { value: 'erase', label: 'Erase' }, { value: 'food', label: 'Food' }],
      value: this.tool,
      onChange: (v) => {
        this.tool = v;
        this.note.textContent = { inspect: 'Click a swimmer to see its parents.', wall: 'Drag to draw a wall.', erase: 'Click a wall to remove it.', food: 'Drag the food somewhere new and watch everyone readjust.' }[v];
      },
    });
    this.note.textContent = 'Click a swimmer to see its parents.';
    const fresh = button({ icon: 'dice', label: 'Try a new course', onClick: () => this.change(randomCourse(this.rules, new Rng(freshSeed())), 'course') });
    const clear = button({ icon: 'eraser', label: 'Clear walls', onClick: () => this.change({ walls: [] }, 'clear') });

    const by = select<GeneticsLook['colorBy']>({ label: 'Color by', options: [{ value: 'family', label: 'Family' }, { value: 'score', label: 'Score so far' }, { value: 'single', label: 'One color' }], value: 'family', onChange: (v) => looks.change('genetics', { colorBy: v }) });
    const path = toggle({ label: 'Show last best route', hint: 'The path of the previous generation’s winner', value: true, onChange: (v) => looks.change('genetics', { path: v }) });
    const appearance = flatAppearance('genetics', {
      sizeLabel: 'Swimmer size',
      colors: [{ key: 'color', label: 'Swimmers', also: (): Record<string, string> => (looks.get('genetics').colorBy === 'family' ? { colorBy: 'single' } : {}) }, { key: 'food', label: 'Food' }, { key: 'wall', label: 'Walls' }, { key: 'background', label: 'Background' }],
      extra: [field('Color by', by), path.el, h('p', { class: 'hint' }, 'Family gives each first-generation swimmer its own color and passes it down. Watch how few families last.')],
      onSync: () => {
        const look = looks.get('genetics');
        by.value = look.colorBy;
        path.set(look.path);
      },
    });

    this.sync = () => {
      picker.set(this.preset);
      for (const s of sliders) s.set(this.rules[s.key]);
      for (const c of choices) c.sync();
      const brains = this.rules.mind === 'brain';
      sliders[3]!.el.hidden = brains;
      sliders[4]!.el.hidden = !brains;
      this.brainSection.hidden = !brains;
      shuffle.set(this.rules.shuffle);
      this.dish.setWorld(this.rules.width, this.rules.height);
      this.madeFor = '';
      this.app.changed();
    };

    this.refreshPanel = () => {
      clear.disabled = this.rules.walls.length === 0;
      const past = this.sim.history;
      const last = past.at(-1);
      const pct = (v: number | undefined) => (v === undefined ? '–' : `${Math.round(v * 100)}%`);
      facts.generation.textContent = fmt(this.sim.generation);
      facts.best.textContent = last ? String(Math.round(last.best)) : '–';
      facts.average.textContent = last ? String(Math.round(last.average)) : '–';
      facts.arrived.textContent = pct(last?.arrived);
      facts.diversity.textContent = pct(last?.diversity);
      const x = past.map((r) => r.generation);
      const css = getComputedStyle(document.documentElement);
      scores.set(x, [
        { name: 'Best', color: css.getPropertyValue('--accent'), values: past.map((r) => r.best) },
        { name: 'Average', color: css.getPropertyValue('--ink-3'), values: past.map((r) => r.average) },
      ]);
      variety.set(x, [{ name: 'Diversity', color: css.getPropertyValue('--ink-2'), values: past.map((r) => r.diversity) }]);
      this.paintMade();
    };

    this.brainSection = section('Inside a brain', this.brainWords, this.brain.el, weightKey());
    const metric = (label: string, out: HTMLElement, color?: string) => h('div', { class: 'metric' }, h('span', { class: 'legend-item' }, color && h('i', { style: `background:var(${color})` }), label), out);
    return h(
      'div',
      { class: 'panel-inner' },
      section('Scenes', picker.el),
      section('Progress',
        h('div', { class: 'metric' }, h('span', null, 'Generation'), facts.generation),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Skip ahead'), h('div', { class: 'row' }, skip(1), skip(10), skip(50))),
        scores.el,
        h('div', { class: 'gene-charts tight' }, metric('Best score', facts.best, '--accent'), metric('Average', facts.average, '--ink-3'), metric('Arrived', facts.arrived), metric('Diversity', facts.diversity)),
        variety.el,
        tip('A score of 50 or less means it never arrived. Diversity is how different the swimmers still are from each other, and at 0% they are all alike.')),
      this.brainSection,
      section('How a swimmer is made', this.made),
      section('The algorithm', choices.map((c) => c.el), sliders.map((s) => s.el)),
      section('Course', field('Tool', tool.el), this.note, h('div', { class: 'row' }, fresh, clear), shuffle.el),
      appearance,
    );
  }

  /** The family record of one swimmer: both parents, where it was cut, what mutated. */
  private paintMade(): void {
    const { sim } = this;
    const i = this.selected >= 0 && this.selected < sim.n ? this.selected : Math.min(sim.origin?.elite ?? 0, sim.n - 1);
    const key = `${i} ${sim.generation} ${this.selected >= 0} ${sim.origin !== null}`;
    if (key === this.madeFor) return;
    this.madeFor = key;
    const genes = sim.genomeLength;
    const brains = this.rules.mind === 'brain';
    const color = brains ? weightColor : undefined;
    const key_ = brains ? weightKey : directionKey;
    const own = sim.dna.subarray(i * genes, (i + 1) * genes);
    const o = sim.origin;
    const row = (label: string, detail: string, strip: HTMLElement) => h('div', { class: 'strand' }, h('div', { class: 'metric' }, h('span', null, label), h('b', null, detail)), strip);
    if (!o) {
      fill(this.made,
        h('p', { class: 'hint' }, brains ? 'Each swimmer is a list of connection strengths. In the first generation they are all random.' : 'Each swimmer is a list of moves, read left to right. In the first generation every move is random.'),
        row(`Swimmer ${i + 1}`, plural(genes, 'gene'), genomeStrip(own, { label: 'Random genome', color })), key_());
      return;
    }
    const [a, b] = [o.a[i]!, o.b[i]!];
    const fromB = (g: number) => o.fromB[i * genes + g] === 1;
    const mutated = (g: number) => o.mutated[i * genes + g] === 1;
    const count = Array.from({ length: genes }, (_, g) => mutated(g)).filter(Boolean).length;
    const parent = (p: number) => o.dna.subarray(p * genes, (p + 1) * genes);
    const elite = i < o.elite;
    fill(this.made,
      h('p', { class: 'hint' },
        elite ? 'An elite: one of last generation’s best, copied without any change.'
        : a === b ? `One parent, copied with ${plural(count, 'mutation')}.`
        : `The bright stretches of each parent were passed on. ${count ? `Then ${plural(count, 'gene')} mutated, marked below.` : 'Nothing mutated this time.'}`),
      row(a === b ? 'Parent' : 'First parent', `scored ${Math.round(o.scores[a]!)}`, genomeStrip(parent(a), { label: 'Genome of the first parent', color, dim: fromB })),
      a !== b && row('Second parent', `scored ${Math.round(o.scores[b]!)}`, genomeStrip(parent(b), { label: 'Genome of the second parent', color, dim: (g) => !fromB(g) })),
      row(`Swimmer ${i + 1}${elite ? ', elite' : ''}`, count ? plural(count, 'mutation') : 'exact copies', genomeStrip(own, { label: 'Genome of this swimmer', color, marked: mutated })),
      key_(),
    );
  }

  // Mode ----------------------------------------------------------------------

  private paintColors(): void {
    const look = looks.get('genetics');
    const dark = inkOn(look.background) === '#ffffff';
    if (look.colorBy === 'family') this.colors = Array.from({ length: 400 }, (_, i) => `oklch(${dark ? 0.78 : 0.55} 0.13 ${((i * 137.5) % 360).toFixed(0)})`);
    else this.colors = Array.from({ length: 21 }, (_, i) => `color-mix(in oklab, ${look.color} ${look.colorBy === 'single' ? 100 : 35 + i * 3.25}%, ${dark ? '#4a5658' : '#c9c5b8'})`);
  }

  readonly presetNames = Object.keys(GENETICS_PRESETS);
  pickPreset(name: string): void {
    this.show({ ...defaultGeneticsRules(), ...GENETICS_PRESETS[name]!.rules }, 4, name, name);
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
    this.told = this.sim.generation;
    if (this.selected >= this.sim.n) this.selected = -1;
    this.sync();
    this.refresh();
  }
  twin(): Twin {
    const sim = new GeneticsSim(1, this.rules);
    sim.restore(this.sim.snapshot());
    const dish = new Dish('The original population', 'It keeps the old rules.');
    dish.setWorld(this.rules.width, this.rules.height);
    return {
      dish, steps: () => sim.steps, step: () => sim.step(), render: () => this.draw(dish, sim),
      nudge: () => {
        // Genomes may be shared with snapshots, so change a copy.
        sim.dna = sim.dna.slice();
        sim.dna[0]! += 0.05;
        return 'one gene of one swimmer';
      },
      apart: () => {
        const n = Math.min(sim.n, this.sim.n);
        let far = 0;
        for (let i = 0; i < n; i++) if (Math.hypot(sim.x[i]! - this.sim.x[i]!, sim.y[i]! - this.sim.y[i]!) > 12) far++;
        return far / Math.max(1, n);
      },
    };
  }
  private told = 1;
  private arrivals = 0;
  moments(): Moment[] {
    const out: Moment[] = [];
    const { sim } = this;
    const pan = 0.5;
    const home = sim.fate.reduce((a, f) => a + Number(f === 2), 0);
    if (home > this.arrivals) out.push({ note: { pitch: 0.4 + 0.6 * (sim.clock / sim.life), pan: this.rules.food.x / this.rules.width, level: Math.min(0.7, 0.2 + (home - this.arrivals) * 0.05) } });
    this.arrivals = home;
    if (sim.generation < this.told) this.told = sim.generation;
    if (sim.generation === this.told) return out;
    this.told = sim.generation;
    const [prev, last] = [sim.history.at(-2), sim.history.at(-1)];
    if (!last) return out;
    out.push({ note: { pitch: last.average / 100, pan, level: 0.5 } });
    if (last.arrived > 0 && !sim.history.slice(0, -1).some((r) => r.arrived > 0)) out.push({ text: `Generation ${last.generation} is the first to reach the food.`, note: { pitch: 1, pan, level: 0.8 } });
    else if (prev && last.best > prev.best + 8) out.push({ text: `A breakthrough: the best score jumped from ${Math.round(prev.best)} to ${Math.round(last.best)}.` });
    else if (prev && prev.average - last.average > 12) out.push({ text: `The average fell from ${Math.round(prev.average)} to ${Math.round(last.average)}.` });
    else if (prev && last.diversity < 0.15 && prev.diversity >= 0.15) out.push({ text: 'Almost everyone is alike now. Progress will be slow from here.' });
    else if (prev && last.arrived > 0.5 && prev.arrived <= 0.5) out.push({ text: 'More than half of them now reach the food.' });
    return out;
  }
  stats(): Record<string, number> {
    return this.sim.stats();
  }

  step(): void {
    this.sim.step();
  }

  /** The swimmer whose brain is on show: the selected one, or an elite. */
  private get subject(): number {
    return this.selected >= 0 && this.selected < this.sim.n ? this.selected : 0;
  }

  render(): void {
    this.draw(this.dish, this.sim);
    if (this.rules.mind !== 'brain') return;
    const i = this.subject;
    this.brain.draw(this.sim.dna, i * BRAIN_GENES, this.sim.senses, i * SENSES);
    const words = `Swimmer ${i + 1}${this.selected < 0 && this.sim.origin && this.sim.origin.elite > 0 ? ', last generation’s best' : ''}. ${this.selected < 0 ? 'Click any swimmer to look inside it.' : 'Its feelers are drawn in the dish.'}`;
    if (this.brainWords.textContent !== words) this.brainWords.textContent = words;
  }

  private draw(dish: Dish, sim: GeneticsSim): void {
    const { ctx, canvas, scale: s } = dish;
    const main = sim === this.sim;
    const look = looks.get('genetics');
    const ink = inkOn(look.background);
    const { walls, start, food } = sim.rules;
    ctx.globalAlpha = 1;
    ctx.fillStyle = look.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = look.wall;
    ctx.beginPath();
    for (const w of walls) ctx.roundRect(w.x * s, w.y * s, w.w * s, w.h * s, 4 * s);
    ctx.fill();
    const draft = this.draftWall();
    if (draft && main) {
      ctx.globalAlpha = 0.5;
      ctx.fillRect(draft.x * s, draft.y * s, draft.w * s, draft.h * s);
      ctx.globalAlpha = 1;
    }

    if (look.path && sim.bestPath.length) {
      ctx.strokeStyle = ink;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.5 * s;
      ctx.setLineDash([5 * s, 5 * s]);
      ctx.beginPath();
      for (let k = 0; k < sim.bestPath.length; k += 2) ctx.lineTo(sim.bestPath[k]! * s, sim.bestPath[k + 1]! * s);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.arc(start.x * s, start.y * s, 9 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = look.food;
    ctx.beginPath();
    ctx.arc(food.x * s, food.y * s, (FOOD_RADIUS + 5) * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(food.x * s, food.y * s, (FOOD_RADIUS - 4) * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `500 ${12 * s}px 'Roboto Variable', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.75;
    for (const [word, at, r] of [['Food', food, FOOD_RADIUS + 5], ['Start', start, 9]] as const) ctx.fillText(word, at.x * s, (at.y + r + 5 > sim.rules.height - 16 ? at.y - r - 18 : at.y + r + 5) * s);

    const r = 3.4 * s * look.size;
    for (let i = 0; i < sim.n; i++) {
      const x = sim.x[i]! * s;
      const y = sim.y[i]! * s;
      const speed = Math.hypot(sim.vx[i]!, sim.vy[i]!);
      const color = this.colors[look.colorBy === 'family' ? sim.founder[i]! % 400 : look.colorBy === 'single' ? 0 : Math.round(sim.score(i) / 5)]!;
      ctx.setTransform(1, 0, 0, 1, x, y);
      ctx.rotate(Math.atan2(sim.vy[i]!, sim.vx[i]!));
      ctx.globalAlpha = sim.fate[i] === 1 ? 0.25 : 0.9;
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.beginPath();
      if (look.body === 'microbe') {
        ctx.ellipse(0, 0, r * 1.35, r * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = Math.max(1, r * 0.35);
        ctx.beginPath();
        ctx.moveTo(-r * 1.3, 0);
        const wag = sim.fate[i] ? 0 : Math.sin(sim.clock * 0.5 + i) * r * 0.9;
        ctx.quadraticCurveTo(-r * 2.2, wag, -r * (2.2 + speed * 0.5), 0);
        ctx.stroke();
      } else {
        ctx.rotate(Math.PI / 2);
        shapePath(ctx, look.body, r);
        ctx.fill('evenodd');
      }
    }
    ctx.resetTransform();
    ctx.globalAlpha = 1;
    if (main && sim.rules.mind === 'brain' && sim.fate[this.subject] === 0) {
      const i = this.subject;
      const [x, y] = [sim.x[i]! * s, sim.y[i]! * s];
      ctx.strokeStyle = ink;
      ctx.lineWidth = s;
      FEELERS.forEach((turn, k) => {
        const felt = sim.senses[i * SENSES + k]!;
        const reach = (1 - felt) * SIGHT * s;
        const a = sim.heading[i]! + turn;
        ctx.globalAlpha = 0.15 + felt * 0.75;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }
    if (main && this.selected >= 0 && this.selected < sim.n) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.arc(sim.x[this.selected]! * s, sim.y[this.selected]! * s, r * 1.6 + 4 * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    dish.drawCursor();
  }

  refresh(): void {
    this.refreshPanel();
  }

  reset(seed = this.seed): void {
    this.seed = seed;
    this.selected = -1;
    this.madeFor = '';
    this.sim.reset(seed, this.rules);
    this.told = 1;
    this.arrivals = 0;
    this.app.changed();
  }
  randomize(): void {
    const seed = freshSeed();
    const rng = new Rng(seed);
    const rules = { ...this.rules, genes: 60 };
    this.show({ ...rules, ...randomCourse(rules, rng) }, seed, specimenName(seed), null);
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
    this.preset = before.preset;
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
    return {
      title: this.name,
      note: this.preset ? GENETICS_PRESETS[this.preset]!.about : '',
      meta: `Generation ${fmt(this.sim.generation)} · step ${this.sim.clock} of ${this.sim.life} · seed ${this.seed}`,
      rename: this.preset ? undefined : (name: string) => this.rename(name),
    };
  }
  specimen(): Specimen {
    return { mode: 'genetics', name: this.name, seed: this.seed, rules: structuredClone(this.rules), look: looks.custom('genetics') };
  }
  thumbnail(): string {
    return this.dish.thumbnail();
  }
  link(): string {
    return `s=${encodeSpecimen(this.specimen())}`;
  }
}

const touches = (w: Wall, p: { x: number; y: number }, room: number): boolean => p.x > w.x - room && p.x < w.x + w.w + room && p.y > w.y - room && p.y < w.y + w.h + room;
