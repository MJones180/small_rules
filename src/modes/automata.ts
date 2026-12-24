import { AUTOMATA_PRESETS, AutomataSim, randomRules, type AutomataRules, type CellRule } from '../sim/automata';
import { specimenName } from '../sim/names';
import { Rng } from '../sim/rng';
import { linkFor, packCells, unpackCells, type Specimen } from '../store/codec';
import { LineChart } from '../ui/chart';
import { automataAppearance } from '../ui/appearance';
import { button, field, presets, section, segmented, select, slider, tip } from '../ui/controls';
import { Dish, type DishPress } from '../ui/dish';
import { fill, fmt, h, plural } from '../ui/dom';
import { icon } from '../ui/icons';
import { looks } from '../ui/looks';
import { shapePath } from '../ui/species';
import type { Moment } from '../sim/watch';
import { freshSeed, History, type App, type Mode, type Twin } from './mode';

const NEW_COLORS = ['#7be0b0', '#f0c85a', '#e0567a', '#4a7fe0', '#b98cf0', '#ff8a3d'];
/** Whole-grid color sets. The first color is the background state. */
const PALETTES: Record<string, string[]> = {
  Lagoon: ['#0f1c24', '#7be0b0', '#2f9be6', '#f0c85a', '#b98cf0', '#e0567a'],
  Ember: ['#1a0f0c', '#ff8a3d', '#ffd98a', '#d7263d', '#8c4a5a', '#fff1d0'],
  Paper: ['#f4f1e8', '#12324a', '#c2402b', '#14785a', '#a8841f', '#6b4fc4'],
  Mono: ['#101416', '#e8eeec', '#8b9995', '#55625f', '#bcc8c4', '#2f3a3c'],
};
const CHART_POINTS = 240;
const SIZES = [
  { value: 96, label: 'Coarse' },
  { value: 160, label: 'Medium' },
  { value: 256, label: 'Fine' },
];

type Tool = 'paint' | 'inspect';
type Compare = 'always' | 'exactly' | 'at least' | 'at most' | 'between';

export class AutomataMode implements Mode {
  readonly id = 'automata';
  readonly rate = 15;
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  private seed = 21;
  private name = 'Rock paper scissors';
  private preset: string | null = this.name;
  private sim = new AutomataSim(this.seed, AUTOMATA_PRESETS[this.name]!.make());
  private history = new History<{ rules: AutomataRules; name: string; preset: string | null }>(() => ({ rules: this.rules, name: this.name, preset: this.preset }));
  private dish = new Dish('Automata grid', 'Arrow keys move a cursor. Enter starts and stops painting, or inspects a cell.');
  private brush = 1;
  private radius = 1;
  private tool: Tool = 'paint';
  /** Hand-made starting pattern. Null means the seed decides. */
  private pattern: Uint8Array | null = null;
  private lastPaint: { x: number; y: number } | null = null;
  private inspected: { x: number; y: number } | null = null;

  private image = document.createElement('canvas');
  private pixels!: ImageData;
  private palette = new Uint32Array(6);
  private card = h('div', { class: 'cell-card', hidden: true, role: 'status' });
  private chart = new LineChart('Population of each state over time', { height: 110, fromZero: true, axis: true, format: fmt });
  private samples: { step: number; pop: number[] }[] = [];

  private stateList = h('div', { class: 'state-list' });
  private ruleList = h('ol', { class: 'rule-list' });
  private syncControls: () => void = () => {};

  constructor(private app: App) {
    this.stage = this.dish.el;
    this.dish.overlay.append(this.card);
    this.dish.onPress = (p) => this.press(p);
    this.dish.onDrag = (p) => (this.tool === 'paint' ? this.paintTo(p) : this.inspect(p));
    this.dish.onRelease = () => {
      this.lastPaint = null;
    };
    this.panel = this.buildPanel();
    this.sync();
  }

  private get rules(): AutomataRules {
    return this.sim.rules;
  }

  // Pointer -----------------------------------------------------------------

  private cellAt(p: { x: number; y: number }) {
    return { x: Math.floor(p.x), y: Math.floor(p.y) };
  }

  private press(p: DishPress): void {
    if (this.tool === 'inspect' || p.alt) this.inspect(p);
    else {
      this.hideCard();
      this.lastPaint = null;
      this.paintTo(p);
    }
  }

  private paintTo(p: DishPress): void {
    if (p.alt) return;
    const to = this.cellAt(p);
    const from = this.lastPaint ?? to;
    const n = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y), 1);
    for (let i = 0; i <= n; i++) {
      this.sim.paint(Math.round(from.x + ((to.x - from.x) * i) / n), Math.round(from.y + ((to.y - from.y) * i) / n), this.brush, this.radius);
    }
    this.lastPaint = to;
    this.pattern = this.sim.cells.slice();
  }

  private inspect(p: { x: number; y: number }): void {
    this.inspected = this.cellAt(p);
    this.updateCard();
  }

  private hideCard(): void {
    this.inspected = null;
    this.card.hidden = true;
  }

  private updateCard(): void {
    if (!this.inspected) return;
    const { x, y } = this.inspected;
    if (x >= this.rules.width || y >= this.rules.height) return this.hideCard();
    const e = this.sim.explain(x, y);
    const state = (i: number) => this.rules.states[i]?.name ?? 'a removed state';
    let why: string;
    if (e.painted) why = `You painted this cell at step ${fmt(e.step)}.`;
    else if (!e.rule) why = 'No rule has changed this cell yet.';
    else {
      const nb = e.rule.neighbor;
      const ago = this.sim.steps - e.step;
      why = `Was ${state(e.from)}. ${nb ? `${plural(e.matched, 'neighbor was', 'neighbors were')} ${state(nb.state)}, so it` : 'It'} became ${state(e.rule.to)}${e.rule.chance < 1 ? ` on a ${percent(e.rule.chance)} chance` : ''}, ${ago ? `${plural(ago, 'step')} ago` : 'just now'}.`;
    }
    const index = e.rule ? this.rules.rules.findIndex((r) => JSON.stringify(r) === JSON.stringify(e.rule)) : -1;
    fill(this.card, h('strong', null, swatch(this.rules.states[e.to]!.color), state(e.to)), h('span', null, why), index >= 0 && h('span', { class: 'cell-card-rule' }, `Rule ${index + 1}`));
    this.card.hidden = false;
    const left = (x + 0.5) / this.rules.width;
    const top = (y + 0.5) / this.rules.height;
    this.card.style.left = `${left * 100}%`;
    this.card.style.top = `${top * 100}%`;
    this.card.style.translate = `${left > 0.6 ? 'calc(-100% - 14px)' : '14px'} ${top > 0.6 ? 'calc(-100% - 10px)' : '10px'}`;
  }

  // Rules -------------------------------------------------------------------

  private change(rules: AutomataRules, key: string, rebuild = true): void {
    this.history.record({ rules: this.rules, name: this.name, preset: this.preset }, key);
    // New colors do not change what the rules do, so a recolored preset is still that preset.
    if (this.preset && !key.startsWith('color')) {
      this.preset = null;
      this.name = specimenName(this.seed + this.history.size);
    }
    if (this.pattern && (rules.width !== this.rules.width || rules.height !== this.rules.height)) this.pattern = null;
    this.sim.setRules(rules);
    this.sync(rebuild);
  }

  private setRule(i: number, rule: CellRule, rebuild = true): void {
    this.change({ ...this.rules, rules: this.rules.rules.map((r, k) => (k === i ? rule : r)) }, `rule${i}`, rebuild);
  }

  private moveRule(from: number, to: number): void {
    const rules = [...this.rules.rules];
    if (to < 0 || to >= rules.length || from === to) return;
    rules.splice(to, 0, ...rules.splice(from, 1));
    this.change({ ...this.rules, rules }, 'move');
  }

  private removeState(s: number): void {
    const shift = (v: number) => (v > s ? v - 1 : v);
    const rules = this.rules.rules
      .filter((r) => r.from !== s && r.to !== s && r.neighbor?.state !== s)
      .map((r) => ({ ...r, from: shift(r.from), to: shift(r.to), neighbor: r.neighbor && { ...r.neighbor, state: shift(r.neighbor.state) } }));
    // Close the gap in the grid before the state list shrinks.
    this.sim.setCells(this.sim.cells.map((c) => (c === s ? 0 : shift(c))));
    this.brush = Math.min(this.brush, this.rules.states.length - 2);
    this.pattern = null;
    this.change({ ...this.rules, states: this.rules.states.filter((_, i) => i !== s), rules }, 'state');
    this.samples = [];
  }

  private show(rules: AutomataRules, seed: number, name: string, preset: string | null, cells: Uint8Array | null = null): void {
    this.history.record({ rules: this.rules, name: this.name, preset: this.preset }, `load ${name} ${seed}`);
    this.name = name;
    this.preset = preset;
    this.pattern = cells;
    this.seed = seed;
    this.sim.setRules(rules);
    this.brush = Math.min(1, rules.states.length - 1);
    this.restart();
    this.sync();
  }

  private rename(name: string): void {
    this.history.record({ rules: this.rules, name: this.name, preset: null }, 'rename');
    this.name = name;
    this.app.changed();
  }

  load(s: Specimen & { mode: 'automata' }): void {
    if (s.look) looks.wear('automata', s.look);
    this.show(s.rules, s.seed, s.name, null, s.cells ? unpackCells(s.cells, s.rules.width * s.rules.height) : null);
  }

  // Panel -------------------------------------------------------------------

  private buildPanel(): HTMLElement {
    const picker = presets({
      items: Object.entries(AUTOMATA_PRESETS).map(([name, p]) => ({ name, about: p.about, detail: p.detail })),
      onPick: (name) => this.pickPreset(name),
    });
    const tool = segmented<Tool>({
      label: 'Tool',
      options: [{ value: 'paint', label: 'Paint', icon: 'paint' }, { value: 'inspect', label: 'Inspect', icon: 'crosshair' }],
      value: 'paint',
      onChange: (v) => {
        this.tool = v;
        this.hideCard();
      },
    });
    const hood = segmented<4 | 8>({
      label: 'Neighbors',
      options: [{ value: 8, label: '8 cells' }, { value: 4, label: '4 cells' }],
      value: 8,
      onChange: (neighborhood) => {
        const rules = this.rules.rules.map((r) =>
          r.neighbor ? { ...r, neighbor: { ...r.neighbor, min: Math.min(r.neighbor.min, neighborhood), max: r.neighbor.max >= this.rules.neighborhood ? neighborhood : Math.min(r.neighbor.max, neighborhood) } } : r,
        );
        this.change({ ...this.rules, neighborhood, rules }, 'hood');
      },
    });
    const size = segmented<number>({
      label: 'Grid',
      options: SIZES,
      value: 160,
      onChange: (width) => this.change({ ...this.rules, width, height: Math.round(width * 0.625) }, 'size'),
    });
    const addRule = button({
      icon: 'plus',
      label: 'Add rule',
      onClick: () => this.change({ ...this.rules, rules: [...this.rules.rules, { from: 0, neighbor: { state: 1, min: 1, max: this.rules.neighborhood }, to: 1, chance: 1 }] }, 'add'),
    });
    const addState = button({
      icon: 'plus',
      label: 'Add state',
      onClick: () => {
        const used = new Set(this.rules.states.map((s) => s.color.toLowerCase()));
        const color = NEW_COLORS.find((c) => !used.has(c)) ?? '#cccccc';
        this.change({ ...this.rules, states: [...this.rules.states, { name: `state ${this.rules.states.length + 1}`, color, weight: 0.2 }] }, 'state');
        this.samples = [];
      },
    });
    this.syncControls = () => {
      picker.set(this.preset);
      hood.set(this.rules.neighborhood);
      size.set(this.rules.width);
      addState.disabled = this.rules.states.length >= 6;
      addRule.disabled = this.rules.rules.length >= 40;
    };
    return h(
      'div',
      { class: 'panel-inner' },
      section('Presets', picker.el),
      section(
        'States',
        this.stateList,
        h('div', { class: 'row' }, addState),
        tip('The brush paints with the state you select here. The percentage is its share of the grid.'),
        field('Tool', tool.el, 'Paint draws in the dish. Inspect tells you what a cell will do next, and why.'),
        slider({ label: 'Brush size', min: 0, max: 8, step: 1, value: this.radius, hint: 'Width of the brush, in cells', format: (v) => String(v * 2 + 1), onInput: (v) => (this.radius = v) }).el,
        h(
          'div',
          { class: 'row' },
          button({ icon: 'dice', label: 'Scatter cells', onClick: () => this.reset(freshSeed()) }),
          button({
            icon: 'eraser',
            label: 'Clear',
            onClick: () => {
              this.sim.clear();
              this.pattern = this.sim.cells.slice();
              this.hideCard();
            },
          }),
        ),
      ),
      section('Rules', h('p', { class: 'hint' }, 'Each cell checks these from the top and follows the first one that fits. If none fits, it stays as it is. A percentage means the rule only sometimes applies.'), this.ruleList, h('div', { class: 'row' }, addRule), field('Neighbors', hood.el, '8 counts the diagonals. 4 counts only up, down, left, and right.'), field('Grid', size.el, 'A finer grid has more, smaller cells.')),
      section(
        'Appearance',
        automataAppearance().styles,
        field('Colors', h('div', { class: 'palettes', role: 'group', 'aria-label': 'Color sets' }, Object.entries(PALETTES).map(([name, colors]) =>
          h('button', { type: 'button', class: 'palette', title: name, 'aria-label': `${name} colors`, onclick: () => this.change({ ...this.rules, states: this.rules.states.map((s, i) => ({ ...s, color: colors[i]! })) }, `color set ${name}`) }, colors.slice(0, 4).map((c) => h('i', { style: `background:${c}` })))))),
        h('p', { class: 'hint' }, 'Click the square beside a state above to pick its exact color.'),
      ),
      section('Population', this.chart.el, tip('How many cells are in each state over time, in that state’s color.')),
    );
  }

  private sync(rebuild = true): void {
    if (rebuild) {
      this.buildStates();
      this.buildRules();
    }
    this.syncControls();
    const { width, height } = this.rules;
    this.dish.setWorld(width, height);
    this.dish.cursorStep = 1;
    this.app.changed();
  }

  private buildStates(): void {
    const { states } = this.rules;
    const patch = (i: number, p: Partial<(typeof states)[number]>, kind = 'state') =>
      this.change({ ...this.rules, states: this.rules.states.map((s, k) => (k === i ? { ...s, ...p } : s)) }, `${kind}${i}`, false);
    fill(
      this.stateList,
      states.map((s, i) => {
        const radio = h('input', { type: 'radio', name: 'brush', 'aria-label': `Paint with ${s.name}`, onchange: () => (this.brush = i) });
        radio.checked = i === this.brush;
        const name = h('input', { type: 'text', value: s.name, maxlength: 20, 'aria-label': `Name of state ${i + 1}`, onchange: () => {
          patch(i, { name: name.value.trim() || s.name });
          this.sync();
        } });
        const color = h('input', { type: 'color', value: s.color, 'aria-label': `Color of ${s.name}`, oninput: () => patch(i, { color: color.value }, 'color'), onchange: () => this.sync() });
        return h(
          'div',
          { class: 'state-row' },
          h('label', { class: 'brush', title: 'Paint with this state' }, radio, h('span', null, icon('paint', 14))),
          color,
          name,
          h('output', { 'data-pop': i }),
          states.length > 2 && button({ icon: 'close', label: `Remove ${s.name}`, iconOnly: true, kind: 'quiet', onClick: () => this.removeState(i) }),
        );
      }),
    );
  }

  private buildRules(): void {
    const { rules, states } = this.rules;
    const pick = (value: number, label: string, onChange: (v: number) => void) =>
      h('span', { class: 'token state', style: `--c:${states[value]!.color}` }, select({ label, options: states.map((s, i) => ({ value: i, label: s.name })), value, onChange }));
    fill(this.ruleList, rules.length === 0 && h('li', { class: 'empty' }, 'No rules yet, so nothing will change. Add one to start.'), rules.map((r, i) => this.ruleRow(r, i, pick)));
  }

  private ruleRow(r: CellRule, i: number, pick: (value: number, label: string, onChange: (v: number) => void) => HTMLElement): HTMLElement {
    const max = this.rules.neighborhood;
    const nb = r.neighbor;
    const kind: Compare = !nb ? 'always' : nb.min === nb.max ? 'exactly' : nb.max === max ? 'at least' : nb.min === 0 ? 'at most' : 'between';
    const setKind = (k: Compare) => {
      if (k === 'always') return this.setRule(i, { from: r.from, to: r.to, chance: r.chance });
      const n = nb ? (kind === 'at most' ? nb.max : nb.min) : 1;
      const range = { exactly: [n, n], 'at least': [Math.min(n, max - 1), max], 'at most': [0, Math.min(Math.max(1, n), max - 1)], between: [Math.min(Math.max(1, n), max - 2), Math.min(Math.max(1, n) + 1, max - 1)] }[k] as [number, number];
      this.setRule(i, { ...r, neighbor: { state: nb?.state ?? 1, min: range[0], max: range[1] } });
    };
    const count = (value: number, label: string, onChange: (v: number) => void) => {
      const input = h('input', { type: 'number', class: 'token', min: 0, max, value, 'aria-label': label, onchange: () => onChange(Math.min(max, Math.max(0, Math.round(input.valueAsNumber || 0)))) });
      return input;
    };
    const chance = h('input', { type: 'number', class: 'token pct', min: 0, max: 100, step: 'any', value: +(r.chance * 100).toPrecision(6), 'aria-label': 'Chance in percent', onchange: () =>
      this.setRule(i, { ...r, chance: Math.min(1, Math.max(0, (chance.valueAsNumber || 0) / 100)) }) });
    const setNb = (p: Partial<NonNullable<CellRule['neighbor']>>) => this.setRule(i, { ...r, neighbor: { ...nb!, ...p } });

    const grip = h('button', { type: 'button', class: 'grip', 'aria-label': `Move rule ${i + 1}. Use the up and down arrow keys.`, title: 'Drag to reorder' }, icon('grip', 16));
    grip.addEventListener('keydown', (e) => {
      const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1;
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      this.moveRule(i, to);
      this.ruleList.querySelectorAll<HTMLElement>('.grip')[Math.min(Math.max(to, 0), this.rules.rules.length - 1)]?.focus();
    });
    const row = h(
      'li',
      { class: 'rule' },
      grip,
      h(
        'p',
        null,
        'If I am ', pick(r.from, 'Current state', (from) => this.setRule(i, { ...r, from })),
        nb ? ' and ' : ' ',
        h('span', { class: 'token' }, select<Compare>({
          label: 'Neighbor condition',
          options: [{ value: 'always', label: 'always' }, { value: 'exactly', label: 'exactly' }, { value: 'at least', label: 'at least' }, { value: 'at most', label: 'at most' }, { value: 'between', label: 'between' }],
          value: kind,
          onChange: setKind,
        })),
        nb && [
          ' ',
          kind === 'at most'
            ? count(nb.max, 'Most neighbors', (v) => setNb({ max: v }))
            : count(nb.min, 'Fewest neighbors', (v) => setNb(kind === 'exactly' ? { min: v, max: v } : { min: v, max: Math.max(v, nb.max) })),
          kind === 'between' && [' and ', count(nb.max, 'Most neighbors', (v) => setNb({ min: Math.min(v, nb.min), max: v }))],
          (kind === 'at most' ? nb.max : nb.min) === 1 && kind !== 'between' ? ' neighbor is ' : ' neighbors are ',
          pick(nb.state, 'Neighbor state', (state) => setNb({ state })),
        ],
        nb ? ', become ' : ' become ', pick(r.to, 'New state', (to) => this.setRule(i, { ...r, to })),
        ' with ', chance, '% chance.',
      ),
      button({ icon: 'close', label: `Delete rule ${i + 1}`, iconOnly: true, kind: 'quiet', onClick: () => this.change({ ...this.rules, rules: this.rules.rules.filter((_, k) => k !== i) }, 'delete') }),
    );
    this.dragToReorder(grip, row, i);
    return row;
  }

  private dragToReorder(grip: HTMLElement, row: HTMLElement, index: number): void {
    grip.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      const rows = [...this.ruleList.children] as HTMLElement[];
      const mids = rows.map((r) => r.getBoundingClientRect().top + r.offsetHeight / 2);
      let to = index;
      row.classList.add('dragging');
      const move = (m: PointerEvent) => {
        const dy = m.clientY - e.clientY;
        row.style.translate = `0 ${dy}px`;
        const at = mids[index]! + dy;
        to = mids.filter((mid, k) => k !== index && mid < at).length;
        rows.forEach((r, k) => {
          if (k === index) return;
          const shift = k > index && k <= to ? -1 : k < index && k >= to ? 1 : 0;
          r.style.translate = shift ? `0 ${shift * (row.offsetHeight + 8)}px` : '';
        });
      };
      const end = () => {
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', end);
        grip.removeEventListener('pointercancel', end);
        row.classList.remove('dragging');
        rows.forEach((r) => (r.style.translate = ''));
        this.moveRule(index, to);
      };
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', end);
      grip.addEventListener('pointercancel', end);
    });
  }

  // Mode --------------------------------------------------------------------

  step(): void {
    this.sim.step();
    this.samples.push({ step: this.sim.steps, pop: this.sim.population });
    if (this.samples.length > CHART_POINTS) this.samples.shift();
  }

  render(): void {
    this.draw(this.dish, this.sim);
  }

  private draw(dish: Dish, sim: AutomataSim): void {
    const { width, height, states } = sim.rules;
    if (this.image.width !== width || this.image.height !== height || !this.pixels) {
      this.image.width = width;
      this.image.height = height;
      this.pixels = this.image.getContext('2d')!.createImageData(width, height);
    }
    states.forEach((s, i) => {
      const c = parseInt(s.color.slice(1), 16);
      this.palette[i] = 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | (c >> 16);
    });
    const px = new Uint32Array(this.pixels.data.buffer);
    const { cells } = sim;
    for (let i = 0; i < cells.length; i++) px[i] = this.palette[cells[i]!]!;
    this.image.getContext('2d')!.putImageData(this.pixels, 0, 0);
    const { ctx, canvas } = dish;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.image, 0, 0, canvas.width, canvas.height);
    const mask = this.cellMask(dish, sim.rules);
    if (mask) ctx.drawImage(mask, 0, 0);
    const mark = this.inspected;
    if (mark) {
      const s = dish.scale;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.strokeRect(mark.x * s - 2, mark.y * s - 2, s + 4, s + 4);
    }
    dish.drawCursor();
  }

  private masks = new Map<string, HTMLCanvasElement>();

  /** Everything outside the cell shape, in the background state's color. Drawn once, then laid over each frame. */
  private cellMask(dish: Dish, rules: AutomataRules): HTMLCanvasElement | null {
    const { shape } = looks.get('automata');
    if (shape === 'square') return null;
    const { width, height, states } = rules;
    const { canvas, scale } = dish;
    const key = [shape, width, height, canvas.width, canvas.height, states[0]!.color].join();
    const made = this.masks.get(key);
    if (made) return made;
    if (this.masks.size > 3) this.masks.clear();
    const mask = h('canvas', { width: canvas.width, height: canvas.height });
    this.masks.set(key, mask);
    const ctx = mask.getContext('2d')!;
    ctx.fillStyle = states[0]!.color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (shape === 'tile') ctx.roundRect((x + 0.07) * scale, (y + 0.07) * scale, scale * 0.86, scale * 0.86, scale * 0.2);
        else {
          ctx.setTransform(1, 0, 0, 1, (x + 0.5) * scale, (y + 0.5) * scale);
          const r = scale * (shape === 'circle' ? 0.45 : 0.36);
          ctx.moveTo(r, 0);
          shapePath(ctx, shape, r);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
        }
      }
    }
    ctx.fill();
    return mask;
  }

  readonly presetNames = Object.keys(AUTOMATA_PRESETS);
  pickPreset(name: string): void {
    this.show(AUTOMATA_PRESETS[name]!.make(), 21, name, name);
  }

  get dishes() {
    return [this.dish];
  }
  steps(): number {
    return this.sim.steps;
  }
  snapshot(): unknown {
    return { sim: this.sim.snapshot(), pattern: this.pattern };
  }
  restore(s: never): void {
    const { sim, pattern } = s as { sim: ReturnType<AutomataSim['snapshot']>; pattern: Uint8Array | null };
    this.sim.restore(sim);
    this.pattern = pattern;
    this.brush = Math.min(this.brush, sim.rules.states.length - 1);
    this.samples = this.samples.filter((p) => p.step <= sim.steps && p.pop.length === sim.rules.states.length);
    this.hideCard();
    this.sync();
  }
  twin(): Twin {
    const sim = new AutomataSim(1, this.rules);
    sim.restore(this.sim.snapshot());
    const dish = new Dish('The original grid', 'It keeps the old rules.');
    dish.setWorld(this.rules.width, this.rules.height);
    return {
      dish, steps: () => sim.steps, step: () => sim.step(), render: () => this.draw(dish, sim),
      nudge: () => {
        const s = sim.snapshot();
        // Touch a busy spot: the first cell past the middle that is not in the empty state.
        const mid = (s.cells.length + s.rules.width) >> 1;
        const at = s.cells.findIndex((c, i) => i >= mid && c !== 0);
        const i = at < 0 ? mid : at;
        s.cells[i] = (s.cells[i]! + 1) % s.rules.states.length;
        sim.restore(s);
        return 'one cell';
      },
      apart: () => {
        const [a, b] = [sim.cells, this.sim.cells];
        return a.length === b.length ? a.reduce((n, c, i) => n + (c === b[i] ? 0 : 1), 0) / a.length : 1;
      },
    };
  }
  private shares: number[] = [];
  private told = 0;
  moments(): Moment[] {
    const out: Moment[] = [];
    const { states } = this.rules;
    const now = this.sim.population.map((p) => p / this.sim.cells.length);
    if (this.sim.steps < this.told) this.shares = [];
    if (this.sim.steps - this.told < 8 && this.shares.length) return out;
    if (this.shares.length === now.length) {
      now.forEach((v, i) => {
        const was = this.shares[i]!;
        const name = states[i]!.name;
        if (v === 0 && was > 0) out.push({ text: `The last ${name} cell is gone.`, note: { pitch: 0, pan: 0.5, level: 0.8 } });
        else if (was === 0 && v > 0) out.push({ text: `The first ${name} has appeared.`, note: { pitch: 0.9, pan: 0.5, level: 0.6 } });
        else if (v > 0.5 && was <= 0.5 && i > 0) out.push({ text: `More than half the grid is now ${name}.` });
        else if (was > 0.08 && v < was * 0.6) out.push({ text: `A sudden drop in ${name}: ${percent(was)} to ${percent(v)}.` });
      });
      const change = now.reduce((a, v, i) => a + Math.abs(v - this.shares[i]!), 0);
      const lead = now.indexOf(Math.max(...now.slice(1)));
      out.push({ note: { pitch: Math.min(1, now[lead]! * 1.4), pan: lead / states.length, level: Math.min(0.7, 0.1 + change * 4) } });
    }
    this.shares = now;
    this.told = this.sim.steps;
    return out;
  }
  stats(): Record<string, number> {
    return this.sim.stats();
  }

  refresh(): void {
    this.updateCard();
    const { states } = this.rules;
    this.stateList.querySelectorAll<HTMLElement>('[data-pop]').forEach((el, i) => (el.textContent = percent(this.sim.population[i]! / this.sim.cells.length)));
    this.chart.set(this.samples.map((s) => s.step), states.map((s, i) => ({ name: s.name, color: s.color, values: this.samples.map((p) => p.pop[i] ?? 0) })));
  }

  reset(seed?: number): void {
    // Asking for a new seed replaces a hand-made pattern. Resetting returns to it.
    if (seed !== undefined) {
      this.pattern = null;
      this.seed = seed;
    }
    this.restart();
  }

  private restart(): void {
    this.sim.reset(this.seed, this.rules);
    if (this.pattern) this.sim.setCells(this.pattern);
    this.samples = [];
    this.hideCard();
    this.app.changed();
  }
  randomize(): void {
    const seed = freshSeed();
    this.show(randomRules(this.rules, new Rng(seed)), seed, specimenName(seed), null);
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
    this.brush = Math.min(this.brush, before.rules.states.length - 1);
    this.sim.setRules(before.rules);
    this.samples = [];
    this.sync();
  }
  canUndo(): boolean {
    return this.history.size > 0;
  }
  canRedo(): boolean {
    return this.history.undoneSize > 0;
  }
  caption() {
    const { width, height } = this.rules;
    return {
      title: this.name,
      note: this.preset ? AUTOMATA_PRESETS[this.preset]!.about : '',
      meta: `${width} × ${height} cells · ${this.pattern ? 'hand-painted' : `seed ${this.seed}`} · step ${fmt(this.sim.steps)}`,
      rename: this.preset ? undefined : (name: string) => this.rename(name),
    };
  }
  specimen(): Specimen {
    const out: Specimen = { mode: 'automata', name: this.name, seed: this.seed, rules: structuredClone(this.rules), look: looks.custom('automata') };
    if (this.pattern) out.cells = packCells(this.pattern);
    return out;
  }
  thumbnail(): string {
    return this.dish.thumbnail();
  }
  link(): string {
    return linkFor(this.specimen()).hash;
  }
}

const swatch = (color: string) => h('i', { class: 'swatch', style: `background:${color}` });
const percent = (v: number): string => {
  const p = v * 100;
  return `${p === 0 || p >= 10 ? Math.round(p) : p >= 0.1 ? p.toFixed(1) : +p.toPrecision(1)}%`;
};
