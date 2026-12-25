import { defaultSandRules, M, MATERIALS, SandSim, type Material, type SandRules } from '../sim/sand';
import type { Moment } from '../sim/watch';
import { packCells, unpackCells, type Specimen } from '../store/codec';
import { flatAppearance } from '../ui/appearance';
import { LineChart } from '../ui/chart';
import { button, keyHint, presets, section, slider, tip, toggle } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fmt, h } from '../ui/dom';
import { looks } from '../ui/looks';
import { RuleMode, type RulePreset } from './base';
import type { App, Twin } from './mode';

export const SAND_PRESETS: RulePreset<SandRules>[] = [
  { name: 'Garden', seed: 3, about: 'Rain falls, pools fill, and plants drink them.', rules: { scene: 'garden', rain: 0.3 }, detail: 'A plant grows by turning water it touches into more plant. It will not grow into a spot that is already crowded, so it branches and leaves gaps. Nothing here knows what a branch is. Add a Spring on the wooden ledges to make a waterfall, then see what grows below it.' },
  { name: 'Volcano', seed: 3, about: 'Lava meets the sea and builds new land.', rules: { scene: 'volcano', growth: 0.05 }, detail: 'Lava is a slow, heavy liquid. Where it touches water, the lava sets into stone and the water boils into steam, which rises, cools, and rains back down. The new stone gets in the way of the lava behind it, so the coast builds outward in lumps, much as real islands do.' },
  { name: 'House fire', seed: 3, about: 'A small spark in an oily corner.', rules: { scene: 'cabin' }, detail: 'Each burning cell has a small chance per step of lighting each piece of fuel it touches: oil quickly, plants fairly fast, wood slowly. Whether the house survives is a question of luck, because a fire dies when it fails to spread before it burns out. Try several seeds, then turn Burning up or add wind.' },
  { name: 'Fuse', seed: 3, about: 'One spark, a long wait, a chain reaction.', rules: { scene: 'fuse' }, detail: 'Gunpowder is just sand that lights very easily, so flame races along it. Vines carry the fire from one shelf to the next more slowly. Cut a gap with Air before the flame arrives and everything past it is safe, which is exactly how a firebreak works.' },
  { name: 'Hourglass', seed: 3, about: 'Grains that cannot see each other make a perfect cone.', rules: { scene: 'hourglass' }, detail: 'Each grain follows one rule: fall down if you can, otherwise slide down one side. The heap below keeps the same slope as it grows, because any grain on a steeper spot has room to slide. Real sand does the same, and its angle depends only on the kind of grain.' },
  { name: 'Glacier', seed: 3, about: 'Ice on one shore, fire on the other.', rules: { scene: 'glacier', growth: 0.03 }, detail: 'Ice slowly freezes the water it touches. Lava boils water away and melts any ice it reaches. The lake between them is pulled both ways. Pour lava on the ice and you get meltwater, steam, and new stone all at once.' },
  { name: 'Empty tray', seed: 3, about: 'Nothing here yet. Pour something.', rules: { scene: 'empty' }, detail: 'A stone floor and nothing else. Pick a material below and drag in the dish. Build something with Stone or Wood first, since everything else falls. Press Save to keep what you have made.' },
];

/** What each material is and does, in the order they are offered. */
const ABOUT: [Material, string, string][] = [
  ['sand', 'Sand', 'Falls and piles up. Sinks through water.'],
  ['water', 'Water', 'Flows to its own level, puts out fire, and feeds plants.'],
  ['stone', 'Stone', 'Never moves and never burns. Good for building.'],
  ['wood', 'Wood', 'Stays where you put it. Burns slowly.'],
  ['plant', 'Plant', 'Grows into any water it touches. Burns fairly fast.'],
  ['fire', 'Fire', 'Lights whatever burns, then dies. Drag it over fuel to set it alight.'],
  ['oil', 'Oil', 'Flows, floats on water, and catches fire easily.'],
  ['lava', 'Lava', 'Slow and heavy. Lights fuel, melts ice, and sets into stone in water.'],
  ['steam', 'Steam', 'Rises, then cools back into water.'],
  ['ice', 'Ice', 'Holds still and slowly freezes water beside it. Heat melts it.'],
  ['powder', 'Gunpowder', 'Falls like sand. One spark and it is gone.'],
  ['spring', 'Spring', 'Never moves and never runs dry. Water pours out of it.'],
  ['air', 'Air', 'Clears whatever is there.'],
];

const TRACKED = ['water', 'plant', 'fire'] as const;

export class SandMode extends RuleMode<SandRules> {
  readonly id = 'sand';
  readonly rate = 60;
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  protected dish = new Dish('Sand tray', 'Arrow keys move a cursor. Enter starts and stops pouring.');
  protected sim = new SandSim();
  /** A picture to begin from in place of the scene, once something has been drawn and saved. */
  private picture: Uint8Array | null = null;
  private painted = false;
  private tool: Material = 'sand';
  private brush = 4;
  private held: { x: number; y: number; m: number } | null = null;
  private image = h('canvas');
  private pixels: ImageData | null = null;
  private shades = new Uint32Array(MATERIALS.length * 16);
  private samples: { step: number; share: number[] }[] = [];
  private chart = new LineChart('Water, plants, and fire over time, as a share of the dish', { height: 90, axis: true, fromZero: true, format: (v) => `${+v.toFixed(v < 10 ? 1 : 0)}%` });

  constructor(app: App) {
    super(app, SAND_PRESETS, defaultSandRules);
    this.start(this.seed, this.presetRules(SAND_PRESETS[0]!));
    this.stage = this.dish.el;
    this.dish.cursorStep = 3;
    const press = (p: { x: number; y: number; alt: boolean }) => {
      this.held = { x: p.x, y: p.y, m: p.alt ? M.air : M[this.tool] };
      this.pour();
    };
    this.dish.onPress = press;
    this.dish.onDrag = press;
    this.dish.onRelease = () => (this.held = null);
    this.panel = this.buildPanel();
    looks.on('sand', () => this.mix());
    this.mix();
    this.sync();
  }

  private pour(): void {
    if (!this.held) return;
    this.sim.paint(this.held.x, this.held.y, this.brush, this.held.m);
    if (!this.painted) {
      this.painted = true;
      this.keep('pour');
      this.leavePreset();
      this.sync();
    }
  }

  protected start(seed: number, rules: SandRules): void {
    this.seed = seed;
    this.sim.reset(seed, rules, this.picture);
    this.painted = false;
    this.samples = [];
    this.told = { fire: 0, plant: 0, stone: 0, at: 0 };
  }
  protected override show(rules: SandRules, seed: number, name: string, preset: string | null, picture: Uint8Array | null = null): void {
    this.picture = picture;
    super.show(rules, seed, name, preset);
  }
  override load(s: Specimen & { mode: 'sand' }): void {
    if (s.look) looks.wear('sand', s.look);
    this.show(s.rules, s.seed, s.name, null, s.cells ? unpackCells(s.cells, s.rules.width * s.rules.height, 4) : null);
  }
  override specimen(): Specimen {
    const s = super.specimen() as Specimen & { mode: 'sand' };
    // Something poured in by hand cannot be regrown from the seed, so keep the picture as it is now.
    if (this.painted) s.cells = packCells(this.sim.cells, 4);
    else if (this.picture) s.cells = packCells(this.picture, 4);
    return s;
  }
  protected randomRules(pick: (lo: number, hi: number) => number): Partial<SandRules> {
    const scenes = SAND_PRESETS.slice(0, -1);
    return { scene: scenes[Math.floor(pick(0, scenes.length))]!.rules.scene!, wind: +pick(-0.8, 0.8).toFixed(1), rain: Math.random() < 0.5 ? 0 : +pick(0.1, 0.8).toFixed(2), burn: +pick(0.5, 2.5).toFixed(1), growth: +pick(0, 0.8).toFixed(2) };
  }

  private buildPanel(): HTMLElement {
    const picker = presets({ items: SAND_PRESETS, onPick: (name) => this.pickPreset(name) });
    const words = h('p', { class: 'preset-detail', role: 'status' });
    const choose = (m: Material) => {
      this.tool = m;
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(ABOUT[i]![0] === m)));
      words.textContent = ABOUT.find(([id]) => id === m)![2];
    };
    const buttons = ABOUT.map(([m, label, about]) => h('button', { type: 'button', title: about, onclick: () => choose(m) }, h('i', { 'data-material': m }), label));
    choose(this.tool);
    this.swatches = buttons.map((b) => b.querySelector('i')!);
    const num = (key: 'wind' | 'rain' | 'burn' | 'growth', o: { label: string; min: number; max: number; step: number; hint: string; format: (v: number) => string }) => ({ key, ...slider({ ...o, value: this.rules[key], onInput: (v) => this.change({ [key]: v }, key) }) });
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const sliders = [
      num('rain', { label: 'Rain', min: 0, max: 1, step: 0.05, format: (v) => (v ? pct(v) : 'None'), hint: 'How much water falls from the top' }),
      num('wind', { label: 'Wind', min: -1, max: 1, step: 0.1, format: (v) => (Math.abs(v) < 0.05 ? 'Still' : `${pct(Math.abs(v))} ${v < 0 ? 'left' : 'right'}`), hint: 'Pushes falling grains, rain, flames, and steam sideways' }),
      num('burn', { label: 'Burning', min: 0, max: 3, step: 0.1, format: (v) => (v ? `${v.toFixed(1)}×` : 'Fireproof'), hint: 'How easily fuel catches fire' }),
      num('growth', { label: 'Plant growth', min: 0, max: 1, step: 0.05, format: (v) => (v ? pct(v) : 'None'), hint: 'Chance per step that a plant drinks water it touches' }),
    ];
    const grain = toggle({ label: 'Grain', value: true, hint: 'Gives every grain its own slight shade', onChange: (v) => looks.change('sand', { grain: v }) });
    this.sync = () => {
      picker.set(this.preset, this.name);
      for (const s of sliders) s.set(this.rules[s.key]);
      this.dish.setWorld(this.rules.width, this.rules.height);
      this.app.changed();
    };
    return h('div', { class: 'panel-inner' },
      section('Scenes', picker.el),
      section('Pour', h('div', { class: 'materials', role: 'group', 'aria-label': 'Material' }, buttons), words,
        slider({ label: 'Brush size', min: 1, max: 14, step: 1, value: this.brush, hint: 'Width of the stream', onInput: (v) => (this.brush = v) }).el,
        h('div', { class: 'row' }, button({ icon: 'eraser', label: 'Empty the tray', onClick: () => this.pickPreset('Empty tray') })),
        tip('Drag in the dish to pour. It works while paused too.', 'p', keyHint('Hold Shift to clear instead.'))),
      section('Weather', sliders.map((s) => s.el)),
      section('In the dish', this.chart.el, h('div', { class: 'legend' }, TRACKED.map((m) => h('span', { class: 'legend-item' }, h('i', { 'data-material': m }), ABOUT.find(([id]) => id === m)![1]))), tip('How much of the dish each one covers, over time.')),
      flatAppearance('sand', { colors: [...ABOUT.slice(0, -1).map(([key, label]) => ({ key, label })), { key: 'background', label: 'Air' }], extra: [grain.el], onSync: () => grain.set(looks.get('sand').grain) }),
    );
  }
  private swatches: HTMLElement[] = [];

  /** Sixteen shades of every material, as packed pixels. */
  private mix(): void {
    const look = looks.get('sand');
    MATERIALS.forEach((m, i) => {
      const hex = m === 'air' ? look.background : look[m];
      const rgb = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
      const depth = m === 'air' || !look.grain ? 0 : m === 'water' || m === 'oil' || m === 'steam' ? 0.05 : m === 'fire' || m === 'lava' ? 0.3 : 0.16;
      for (let s = 0; s < 16; s++) {
        const [r, g, b] = rgb.map((v) => Math.min(255, Math.max(0, Math.round(v * (1 + (s / 15 - 0.6) * depth * 2))))) as [number, number, number];
        this.shades[i * 16 + s] = 0xff000000 | (b << 16) | (g << 8) | r;
      }
    });
    for (const el of [...this.swatches, ...this.panel.querySelectorAll<HTMLElement>('.legend [data-material]')]) {
      const m = el.dataset.material as Material;
      el.style.background = m === 'air' ? look.background : look[m];
    }
  }

  private draw(dish: Dish, sim: SandSim): void {
    const { width, height } = sim.rules;
    if (!this.pixels || this.image.width !== width || this.image.height !== height) {
      this.image.width = width;
      this.image.height = height;
      this.pixels = this.image.getContext('2d')!.createImageData(width, height);
    }
    const px = new Uint32Array(this.pixels.data.buffer);
    const { cells, tone } = sim;
    for (let i = 0; i < px.length; i++) {
      const c = cells[i]!;
      // Flames and lava shimmer. Everything else keeps its shade.
      px[i] = this.shades[c * 16 + ((c === M.fire || c === M.lava ? tone[i]! + sim.steps * (c === M.fire ? 23 : 3) : tone[i]!) & 255) / 16 | 0]!;
    }
    this.image.getContext('2d')!.putImageData(this.pixels, 0, 0);
    dish.ctx.imageSmoothingEnabled = false;
    dish.ctx.drawImage(this.image, 0, 0, dish.canvas.width, dish.canvas.height);
  }

  override step(): void {
    this.pour();
    this.sim.step();
    if (this.sim.steps % 20 === 0) {
      const n = this.sim.count();
      this.samples.push({ step: this.sim.steps, share: TRACKED.map((m) => (n[M[m]]! / this.sim.cells.length) * 100) });
      if (this.samples.length > 400) this.samples = this.samples.filter((_, i) => i % 2 === 0);
    }
  }
  render(): void {
    this.draw(this.dish, this.sim);
    this.dish.drawCursor();
  }
  refresh(): void {
    const look = looks.get('sand');
    this.chart.set(this.samples.map((s) => s.step), TRACKED.map((m, i) => ({ name: ABOUT.find(([id]) => id === m)![1], color: look[m], values: this.samples.map((s) => s.share[i]!) })));
  }
  override restore(s: never): void {
    super.restore(s);
    this.samples = this.samples.filter((p) => p.step <= this.sim.steps);
  }
  protected meta(): string {
    return `${this.picture ? 'Hand-made start' : `Seed ${this.seed}`} · step ${fmt(this.sim.steps)}`;
  }
  twin(): Twin {
    const sim = new SandSim();
    sim.restore(this.sim.snapshot());
    const dish = new Dish('The original tray', 'It keeps the old rules.');
    dish.setWorld(this.rules.width, this.rules.height);
    return {
      dish, steps: () => sim.steps, step: () => sim.step(), render: () => this.draw(dish, sim),
      apart: () => {
        let n = 0;
        for (let i = 0; i < sim.cells.length; i++) if (sim.cells[i] !== this.sim.cells[i]) n++;
        return n / sim.cells.length;
      },
      nudge: () => {
        // The first loose grain from the top, or failing that anything at all.
        const loose = [M.sand, M.water, M.lava, M.powder, M.oil];
        const i = sim.cells.findIndex((c) => loose.includes(c));
        sim.cells[i < 0 ? 0 : i] = i < 0 ? M.sand : M.air;
        return i < 0 ? 'the dish by adding one grain' : 'the dish by removing one grain';
      },
    };
  }

  private told = { fire: 0, plant: 0, stone: 0, at: 0 };
  moments(): Moment[] {
    const { told, sim } = this;
    if (sim.steps < told.at) this.told = { fire: 0, plant: 0, stone: 0, at: sim.steps };
    if (sim.steps - told.at < 30) return [];
    const n = sim.count();
    const [fire, plant, stone] = [n[M.fire]!, n[M.plant]!, n[M.stone]!];
    const out: Moment[] = [];
    if (fire > 60 && told.fire <= 60) out.push({ text: 'The fire is spreading.', note: { pitch: 0.8, pan: 0.5, level: 0.8 } });
    else if (fire === 0 && told.fire > 0) out.push({ text: 'The fire has burned out.', note: { pitch: 0.1, pan: 0.5, level: 0.5 } });
    else if (told.stone && stone > told.stone + 8 && n[M.lava]) out.push({ text: 'Lava is reaching water and setting into stone.', note: { pitch: 0.3, pan: 0.5, level: 0.6 } });
    const grown = Math.floor((plant / sim.cells.length) * 50);
    if (told.at && grown > told.plant) out.push({ text: `Plants now cover ${grown * 2}% of the dish.`, note: { pitch: 0.6, pan: 0.5, level: 0.5 } });
    if (fire) out.push({ note: { pitch: 0.4 + (fire % 7) * 0.08, pan: 0.5, level: Math.min(0.5, 0.1 + fire / 600) } });
    this.told = { fire, plant: grown, stone, at: sim.steps };
    return out;
  }
}
