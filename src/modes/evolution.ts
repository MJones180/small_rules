import { defaultEvolutionRules, EVOLUTION_PRESETS, EvolutionSim, GENE_RANGE, GENES, WALL_HALF, type EvolutionRules, type Gene } from '../sim/evolution';
import { specimenName } from '../sim/names';
import { Rng } from '../sim/rng';
import { encodeSpecimen, type Specimen } from '../store/codec';
import { inkOn } from '../ui/dom';
import { LineChart } from '../ui/chart';
import { flatAppearance } from '../ui/appearance';
import { button, field, presets, section, select, slider } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fill, fmt, h, plural } from '../ui/dom';
import { looks } from '../ui/looks';
import { shapePath } from '../ui/species';
import { freshSeed, History, type App, type Mode } from './mode';

const GENE_INFO: Record<Gene, { label: string; format: (v: number) => string }> = {
  speed: { label: 'Speed', format: (v) => v.toFixed(2) },
  sense: { label: 'Sense range', format: (v) => v.toFixed(0) },
  size: { label: 'Size', format: (v) => v.toFixed(1) },
  birth: { label: 'Birth threshold', format: (v) => v.toFixed(0) },
};
type ColorBy = Gene | 'side';

/** From the low color to the high one, blended so the steps look even. */
let RAMP: string[] = [];
let SIDE_COLORS: string[] = [];
const readLook = () => {
  const { low, high, left, right } = looks.get('evolution');
  RAMP = Array.from({ length: 24 }, (_, i) => `color-mix(in oklab, ${high} ${((i / 23) * 100).toFixed(1)}%, ${low})`);
  SIDE_COLORS = ['#a9b7b4', left, right];
};
readLook();

export class EvolutionMode implements Mode {
  readonly id = 'evolution';
  readonly rate = 60;
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  private seed = 4;
  private name = 'Meadow';
  private preset: string | null = 'Meadow';
  private sim = new EvolutionSim(this.seed, defaultEvolutionRules());
  private history = new History<{ rules: EvolutionRules; name: string; preset: string | null }>();
  private dish = new Dish('Evolution dish', 'Arrow keys move a cursor. Enter selects the nearest organism.');
  private colorBy: ColorBy = 'size';
  private selected = -1;
  private kin = new Set<number>();
  private sync: () => void = () => {};
  private refreshPanel: () => void = () => {};
  private inspector = h('div', { class: 'inspector' });
  private inspectorSection!: HTMLDetailsElement;

  constructor(private app: App) {
    this.stage = this.dish.el;
    this.dish.onPress = (p) => this.pick(p.x, p.y);
    this.panel = this.buildPanel();
    this.sync();
  }

  private get rules(): EvolutionRules {
    return this.sim.rules;
  }

  private pick(x: number, y: number): void {
    let best = -1;
    let bestD = 26;
    for (let i = 0; i < this.sim.n; i++) {
      const d = Math.hypot(this.sim.x[i]! - x, this.sim.y[i]! - y) - this.sim.genes.size[i]!;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    this.selected = best < 0 ? -1 : this.sim.id[best]!;
    this.updateInspector();
    if (best >= 0) {
      this.inspectorSection.open = true;
      this.inspectorSection.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  private change(patch: Partial<EvolutionRules>, key: string): void {
    this.history.record({ rules: this.rules, name: this.name, preset: this.preset }, key);
    if (this.preset) {
      this.preset = null;
      this.name = specimenName(this.seed + this.history.size);
    }
    this.sim.setRules({ ...this.rules, ...patch });
    this.sync();
  }

  private show(rules: EvolutionRules, seed: number, name: string, preset: string | null): void {
    this.history.record({ rules: this.rules, name: this.name, preset: this.preset }, `load ${name} ${seed}`);
    this.name = name;
    this.preset = preset;
    this.sim.setRules(structuredClone(rules));
    this.reset(seed);
    this.sync();
  }

  private rename(name: string): void {
    this.history.record({ rules: this.rules, name: this.name, preset: null }, 'rename');
    this.name = name;
    this.app.changed();
  }

  load(s: Specimen & { mode: 'evolution' }): void {
    if (s.look) looks.wear('evolution', s.look);
    this.show(s.rules, s.seed, s.name, null);
  }

  private buildPanel(): HTMLElement {
    const picker = presets({
      items: Object.entries(EVOLUTION_PRESETS).map(([name, p]) => ({ name, about: p.about, detail: p.detail })),
      onPick: (name) => this.show({ ...defaultEvolutionRules(), ...EVOLUTION_PRESETS[name]!.rules }, 4, name, name),
    });

    const famine = button({ icon: 'famine', label: 'Famine', onClick: () => { this.sim.famine(); this.refresh(); } });
    const boom = button({ icon: 'boom', label: 'Food boom', onClick: () => { this.sim.boom(); this.refresh(); } });
    const wall = button({
      icon: 'wall',
      label: 'Raise wall',
      onClick: () => {
        this.sim.setWall(!this.sim.wall);
        if (this.sim.wall) {
          this.colorBy = 'side';
          color.selectedIndex = 4;
          legend();
        }
        this.refresh();
      },
    });
    const eventNote = h('p', { class: 'hint', role: 'status' });

    const legendEl = h('div', { class: 'legend' });
    const legend = () => {
      if (this.colorBy === 'side') {
        fill(legendEl, ['Before the wall', 'Left line', 'Right line'].map((t, i) => h('span', { class: 'legend-item' }, h('i', { style: `background:${SIDE_COLORS[i]}` }), t)));
      } else {
        const [lo, hi] = GENE_RANGE[this.colorBy];
        fill(legendEl, h('span', null, GENE_INFO[this.colorBy].format(lo)), h('i', { class: 'ramp', style: `background:linear-gradient(90deg, ${RAMP.join(',')})` }), h('span', null, GENE_INFO[this.colorBy].format(hi)));
      }
    };
    const color = select<ColorBy>({
      label: 'Color by',
      options: [...GENES.map((g) => ({ value: g as ColorBy, label: GENE_INFO[g].label })), { value: 'side', label: 'Side of the wall' }],
      value: this.colorBy,
      onChange: (v) => {
        this.colorBy = v;
        legend();
      },
    });
    legend();

    const popNow = h('output', null);
    const popChart = new LineChart('Population over time', { height: 80, fromZero: true, axis: true, format: fmt });
    const genes = GENES.map((g) => ({ g, now: h('output', null), chart: new LineChart(`Average ${GENE_INFO[g].label} over time`, { height: 48, format: GENE_INFO[g].format }) }));
    const sideKey = h('div', { class: 'legend', hidden: true });
    const paintSides = () => fill(sideKey, ['Left', 'Right'].map((t, i) => h('span', { class: 'legend-item' }, h('i', { style: `background:${SIDE_COLORS[i + 1]}` }), t)), h('span', { class: 'legend-item' }, h('i', { class: 'ink' }), 'Everyone'));
    const appearance = flatAppearance('evolution', {
      sizeLabel: 'Body size on screen',
      colors: [{ key: 'low', label: 'Low gene' }, { key: 'high', label: 'High gene' }, { key: 'left', label: 'Left line' }, { key: 'right', label: 'Right line' }, { key: 'food', label: 'Food' }, { key: 'background', label: 'Background' }],
      onSync: () => {
        readLook();
        legend();
        paintSides();
      },
    });

    const num = (key: keyof EvolutionRules, o: { label: string; min: number; max: number; step: number; hint: string; format?: (v: number) => string }) => ({
      key,
      ...slider({ ...o, value: this.rules[key], onInput: (v) => this.change({ [key]: v }, key) }),
    });
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const sliders = [
      num('food', { label: 'Food growth', min: 5, max: 300, step: 5, hint: 'Pieces of food that grow every 100 steps' }),
      num('foodEnergy', { label: 'Food energy', min: 5, max: 80, step: 1, hint: 'Energy in each piece of food' }),
      num('mutation', { label: 'Mutation', min: 0, max: 0.4, step: 0.01, format: pct, hint: 'How much children differ from their parent' }),
      num('hardship', { label: 'Cost of living', min: 0.4, max: 2.5, step: 0.05, format: (v) => `${v.toFixed(2)}×`, hint: 'Multiplies every energy cost' }),
      num('slope', { label: 'Food favors the left', min: 0, max: 1, step: 0.05, format: pct, hint: 'How uneven the food supply is' }),
    ];

    this.sync = () => {
      picker.set(this.preset);
      for (const s of sliders) s.set(this.rules[s.key]);
      this.dish.setWorld(this.rules.width, this.rules.height);
      this.app.changed();
    };

    this.refreshPanel = () => {
      const { history: hist, weather, weatherLeft, wall: up } = this.sim;
      famine.setAttribute('aria-pressed', String(weather === 'famine'));
      boom.setAttribute('aria-pressed', String(weather === 'boom'));
      wall.setAttribute('aria-pressed', String(up));
      wall.querySelector('span')!.textContent = up ? 'Remove wall' : 'Raise wall';
      eventNote.textContent =
        weather !== 'normal' ? `${weather === 'famine' ? 'Famine' : 'Food boom'} ends in ${Math.ceil(weatherLeft / 60)} s.`
        : up ? 'The two sides now evolve apart. Remove the wall when they differ.'
        : 'Push the world and watch how the survivors change.';
      const x = hist.map((s) => s.step);
      const last = hist.at(-1);
      popNow.textContent = fmt(this.sim.n);
      popChart.set(x, [{ name: 'Alive', color: ink(), values: hist.map((s) => s.population) }]);
      const split = hist.some((s) => s.sides);
      sideKey.hidden = !split;
      for (const { g, now, chart } of genes) {
        now.textContent = last && Number.isFinite(last.genes[g]) ? GENE_INFO[g].format(last.genes[g]) : 'none';
        chart.set(x, [
          { name: 'Everyone', color: ink(), values: hist.map((s) => s.genes[g]) },
          ...(split ? [0, 1].map((k) => ({ name: k ? 'Right' : 'Left', color: SIDE_COLORS[k + 1]!, values: hist.map((s) => s.sides?.[k]![g] ?? NaN) })) : []),
        ]);
      }
    };

    this.inspectorSection = section('Selected organism', this.inspector);
    this.updateInspector();
    return h(
      'div',
      { class: 'panel-inner' },
      section('Presets', picker.el),
      section('World events', h('div', { class: 'row events' }, famine, boom, wall), eventNote),
      section('Population', field('Color by', color), legendEl, h('div', { class: 'metric' }, h('span', null, 'Alive'), popNow), popChart.el),
      this.inspectorSection,
      section('Average genes', sideKey, h('div', { class: 'gene-charts' }, genes.map(({ g, now, chart }) => h('div', null, h('div', { class: 'metric' }, h('span', null, GENE_INFO[g].label), now), chart.el)))),
      appearance,
      section('Environment', sliders.map((s) => s.el)),
    );
  }

  private updateInspector(): void {
    const { sim, selected: id } = this;
    this.kin.clear();
    if (id < 0) {
      fill(this.inspector, h('p', { class: 'hint' }, 'Click an organism to see its genes and family.'));
      return;
    }
    const i = sim.indexOf(id);
    const line = sim.ancestors(id);
    const children = sim.livingDescendants(id);
    for (const c of children) this.kin.add(sim.id[c]!);
    const parent = line[0];
    const row = (label: string, value: string | Node) => h('div', { class: 'fact' }, h('dt', null, label), h('dd', null, value));
    const alive = (a: number) => sim.registry.died[a] === 0;
    fill(
      this.inspector,
      h('div', { class: 'metric' }, h('strong', null, `Organism ${fmt(id + 1)}`), h('span', { class: `badge${i < 0 ? ' off' : ''}` }, i < 0 ? 'Died' : 'Alive')),
      i >= 0 &&
        h('div', { class: 'genes' }, GENES.map((g) => {
          const v = sim.genes[g][i]!;
          const [lo, hi] = GENE_RANGE[g];
          return h('div', { class: 'gene' }, h('span', null, GENE_INFO[g].label), h('span', { class: 'bar' }, h('i', { style: `width:${((v - lo) / (hi - lo)) * 100}%` })), h('b', null, GENE_INFO[g].format(v)));
        })),
      h(
        'dl',
        null,
        i >= 0 && row('Energy', `${Math.round(sim.energy[i]!)} of ${Math.round(sim.genes.birth[i]!)} to divide`),
        row(i >= 0 ? 'Age' : 'Lived', plural(i >= 0 ? sim.age[i]! : sim.registry.died[id]! - sim.registry.born[id]!, 'step')),
        row('Living descendants', fmt(children.length)),
        row('Ancestors', line.length ? `${plural(line.length, 'generation')}, back to founder ${fmt(line.at(-1)! + 1)}` : 'None, a founder'),
        parent !== undefined && row('Parent', `${fmt(parent + 1)}, ${alive(parent) ? 'alive' : 'dead'}`),
      ),
      h('div', { class: 'row' },
        parent !== undefined && button({ label: 'View parent', onClick: () => { this.selected = parent; this.updateInspector(); } }),
        button({ label: 'Deselect', kind: 'quiet', onClick: () => { this.selected = -1; this.updateInspector(); } }),
      ),
    );
  }

  step(): void {
    this.sim.step();
  }

  render(): void {
    const { ctx, scale: s, canvas } = this.dish;
    const { sim } = this;
    const { genes } = sim;
    const look = looks.get('evolution');
    ctx.fillStyle = look.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = look.food;
    ctx.beginPath();
    const fr = 1.5 * s;
    for (let i = 0; i < sim.foodN; i++) {
      const x = sim.foodX[i]! * s;
      const y = sim.foodY[i]! * s;
      ctx.moveTo(x + fr, y);
      ctx.arc(x, y, fr, 0, Math.PI * 2);
    }
    ctx.fill();

    if (sim.wall) {
      ctx.fillStyle = '#93a09c';
      const w = WALL_HALF * 0.8 * s;
      ctx.beginPath();
      ctx.roundRect((sim.rules.width / 2) * s - w / 2, 6 * s, w, canvas.height - 12 * s, w / 2);
      ctx.fill();
    }

    let picked = -1;
    const by = this.colorBy;
    for (let i = 0; i < sim.n; i++) {
      const id = sim.id[i]!;
      if (id === this.selected) picked = i;
      const x = sim.x[i]! * s;
      const y = sim.y[i]! * s;
      const r = genes.size[i]! * s * look.size;
      let color: string;
      if (by === 'side') color = SIDE_COLORS[sim.side[i]!]!;
      else {
        const [lo, hi] = GENE_RANGE[by];
        color = RAMP[Math.min(23, Math.max(0, Math.round(((genes[by][i]! - lo) / (hi - lo)) * 23)))]!;
      }
      const fullness = Math.min(1, sim.energy[i]! / genes.birth[i]!);
      if (look.body !== 'microbe') {
        ctx.translate(x, y);
        ctx.rotate(sim.heading[i]! + Math.PI / 2);
        ctx.beginPath();
        shapePath(ctx, look.body, r);
        ctx.fillStyle = ctx.strokeStyle = color;
        ctx.globalAlpha = 0.25 + 0.55 * fullness;
        ctx.fill('evenodd');
        ctx.globalAlpha = 1;
        ctx.lineWidth = Math.max(1, s * 0.9);
        ctx.stroke();
        ctx.resetTransform();
        if (this.kin.has(id)) this.ring(x, y, r * 1.35 + 3 * s, s);
        continue;
      }
      const cos = Math.cos(sim.heading[i]!);
      const sin = Math.sin(sim.heading[i]!);
      // Flagellum: longer and livelier in faster organisms.
      const len = r * (0.7 + genes.speed[i]! * 0.55);
      const wave = Math.sin(sim.age[i]! * 0.25 + id) * r * 0.55;
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = Math.max(1, r * 0.2);
      ctx.beginPath();
      ctx.moveTo(x - cos * r, y - sin * r);
      ctx.quadraticCurveTo(x - cos * (r + len * 0.5) - sin * wave, y - sin * (r + len * 0.5) + cos * wave, x - cos * (r + len), y - sin * (r + len));
      ctx.stroke();
      // Body: translucent membrane that fills in as energy rises.
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.15, r * 0.88, sim.heading[i]!, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.22 + 0.5 * fullness;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = Math.max(1, s * 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + cos * r * 0.3, y + sin * r * 0.3, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      if (this.kin.has(id)) this.ring(x, y, r * 1.15 + 3 * s, s);
    }

    if (picked >= 0) {
      const x = sim.x[picked]! * s;
      const y = sim.y[picked]! * s;
      this.ring(x, y, genes.size[picked]! * 1.25 * s * look.size + 4 * s, 2 * s);
      ctx.lineWidth = s;
      ctx.setLineDash([4 * s, 5 * s]);
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc(x, y, (genes.sense[picked]! + genes.size[picked]!) * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    this.dish.drawCursor();
  }

  /** A marker that shows up on light and dark backgrounds alike. */
  private ring(x: number, y: number, r: number, width: number): void {
    const { ctx } = this.dish;
    ctx.strokeStyle = inkOn(looks.get('evolution').background);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  refresh(): void {
    this.refreshPanel();
    if (this.selected >= 0) this.updateInspector();
  }

  reset(seed = this.seed): void {
    this.seed = seed;
    this.selected = -1;
    this.sim.reset(seed, this.rules);
    this.updateInspector();
    this.app.changed();
  }
  randomize(): void {
    const seed = freshSeed();
    const rng = new Rng(seed);
    const to = (v: number, step: number) => +(Math.round(v / step) * step).toFixed(2);
    this.show(
      { ...this.rules, food: to(rng.range(40, 280), 5), foodEnergy: to(rng.range(15, 65), 1), mutation: to(rng.range(0.04, 0.25), 0.01), hardship: to(rng.range(0.7, 1.4), 0.05), slope: to(rng.range(0, 1), 0.05) },
      seed, specimenName(seed), null,
    );
  }
  undo(): void {
    const before = this.history.undo();
    if (!before) return;
    this.name = before.name;
    this.preset = before.preset;
    this.sim.setRules(before.rules);
    this.sync();
  }
  canUndo(): boolean {
    return this.history.size > 0;
  }
  caption() {
    return {
      title: this.name,
      note: this.preset ? EVOLUTION_PRESETS[this.preset]!.about : '',
      meta: `${fmt(this.sim.n)} alive · ${fmt(this.sim.births)} born · seed ${this.seed} · step ${fmt(this.sim.steps)}`,
      rename: this.preset ? undefined : (name: string) => this.rename(name),
    };
  }
  specimen(): Specimen {
    return { mode: 'evolution', name: this.name, seed: this.seed, rules: structuredClone(this.rules), look: looks.custom('evolution') };
  }
  thumbnail(): string {
    return this.dish.thumbnail();
  }
  link(): string {
    return `s=${encodeSpecimen(this.specimen())}`;
  }
}

/** Canvas cannot read CSS variables, so look the ink color up when drawing. */
const ink = () => getComputedStyle(document.documentElement).getPropertyValue('--ink');
