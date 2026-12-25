import { defaultFlockRules, FlockSim, type FlockRules } from '../sim/flock';
import type { Moment } from '../sim/watch';
import { flatAppearance } from '../ui/appearance';
import { LineChart } from '../ui/chart';
import { button, field, keyHint, presets, section, segmented, slider, tip, toggle } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fmt, h } from '../ui/dom';
import { looks } from '../ui/looks';
import { shapePath } from '../ui/species';
import { RuleMode, type RulePreset } from './base';
import type { App, Twin } from './mode';

export const FLOCK_PRESETS: RulePreset<FlockRules>[] = [
  { name: 'Starlings', seed: 1, about: 'Nobody leads, yet everyone turns together.', rules: {}, detail: 'Each bird does three things: keep a small gap, match the heading of the birds it can see, and stay near the middle of them. It knows nothing about the flock as a whole. Small groups form first, then meet and merge, and after about ten seconds nearly every bird flies the same way.' },
  { name: 'Hawk', seed: 1, about: 'A flock under attack splits and closes again.', rules: { hawks: 2, cohere: 1.6 }, detail: 'The hawks chase whichever bird is nearest, and birds bolt from any hawk that comes close. Their neighbors never see the hawk. They copy the turn, and so do the birds beyond them, which is how a warning crosses the flock faster than any bird can fly. The hawks never catch anyone here.' },
  { name: 'Fish school', seed: 2, about: 'Close company, with long sight.', rules: { align: 0.35, cohere: 2.2, sight: 50, noise: 0.02, space: 9, count: 500, speed: 1.6 }, detail: 'Staying together matters more than agreeing on a direction, and each fish sees farther. That packs them into dense shoals that bend and stretch as they swim. Matching is weak, so a shoal takes longer to settle on one heading.' },
  { name: 'Gnats', seed: 1, about: 'Company without agreement.', rules: { align: 0, cohere: 2, noise: 0.3 }, detail: 'Matching is switched off. Gnats gather and keep their distance, but never copy each other’s heading, so the swarm goes nowhere in particular. Raise Matching a little at a time and watch the Agreement chart. A swarm becomes a flock.' },
  { name: 'Tipping point', seed: 3, about: 'Balanced on the edge between order and noise.', rules: { noise: 0.4 }, detail: 'Every bird now steers with a shaky hand. Groups form, agree for a while, and fall apart. Lower Wobble a little and order takes hold everywhere. Raise it a little and nobody agrees on anything. Physicists compare this jump to iron becoming magnetic as it cools.' },
];

const TURNS = 48;

export class FlockMode extends RuleMode<FlockRules> {
  readonly id = 'flock';
  readonly rate = 60;
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  protected dish = new Dish('Flock', 'Arrow keys move a cursor. Enter starts and stops calling the birds.');
  protected sim = new FlockSim(1, defaultFlockRules());
  private pull: 1 | -1 = 1;
  private fresh = true;
  private sprites: { size: number; birds: HTMLCanvasElement[]; hawk: HTMLCanvasElement } | null = null;
  private samples: { step: number; order: number }[] = [];
  private chart = new LineChart('Agreement over time', { height: 90, axis: true, range: [0, 100], format: (v) => `${Math.round(v)}%` });
  private agreement = h('output', null);

  constructor(app: App) {
    super(app, FLOCK_PRESETS, defaultFlockRules);
    this.stage = this.dish.el;
    const call = (p: { x: number; y: number; alt: boolean }) => Object.assign(this.sim.pointer, { x: p.x, y: p.y, pull: p.alt ? -this.pull : this.pull });
    this.dish.onPress = call;
    this.dish.onDrag = call;
    this.dish.onRelease = () => (this.sim.pointer.pull = 0);
    this.dish.onResize = () => (this.fresh = true);
    looks.on('flock', () => {
      this.sprites = null;
      this.fresh = true;
    });
    this.panel = this.buildPanel();
    this.sync();
  }

  protected start(seed: number, rules: FlockRules): void {
    this.seed = seed;
    this.sim.reset(seed, rules);
    this.samples = [];
    this.told = { order: 0, at: 0 };
    this.fresh = true;
  }
  protected randomRules(pick: (lo: number, hi: number) => number): Partial<FlockRules> {
    return { separate: +pick(0.4, 2).toFixed(1), align: +pick(0, 2).toFixed(1), cohere: +pick(0, 2.4).toFixed(1), noise: +pick(0, 0.5).toFixed(2), sight: Math.round(pick(18, 50)), space: Math.round(pick(6, 18)), speed: +pick(1.2, 3.4).toFixed(1), hawks: Math.random() < 0.6 ? 0 : 1 + Math.floor(pick(0, 3)) };
  }

  private buildPanel(): HTMLElement {
    const picker = presets({ items: FLOCK_PRESETS, onPick: (name) => this.pickPreset(name) });
    type Key = 'count' | 'sight' | 'space' | 'separate' | 'align' | 'cohere' | 'noise' | 'speed' | 'hawks';
    const num = (key: Key, o: { label: string; min: number; max: number; step: number; hint: string; format?: (v: number) => string }) => ({ key, ...slider({ ...o, value: this.rules[key], onInput: (v) => this.change({ [key]: v }, key) }) });
    const times = (v: number) => (v ? `${v.toFixed(1)}×` : 'Off');
    const three = [
      num('separate', { label: 'Spacing', min: 0, max: 3, step: 0.1, format: times, hint: 'Rule 1: do not bump into anyone' }),
      num('align', { label: 'Matching', min: 0, max: 3, step: 0.05, format: (v) => (v ? `${v.toFixed(2).replace(/0$/, '')}×` : 'Off'), hint: 'Rule 2: fly the way your neighbors fly' }),
      num('cohere', { label: 'Togetherness', min: 0, max: 3, step: 0.1, format: times, hint: 'Rule 3: stay near the middle of your neighbors' }),
    ];
    const birds = [
      num('noise', { label: 'Wobble', min: 0, max: 1.5, step: 0.01, format: (v) => `${Math.round((v * 180) / Math.PI)}°`, hint: 'Typical size of a random turn, made at every step' }),
      num('sight', { label: 'Sight', min: 10, max: 80, step: 1, hint: 'How far away a neighbor can be and still count' }),
      num('space', { label: 'Personal space', min: 2, max: 40, step: 1, hint: 'The gap each bird tries to keep' }),
      num('speed', { label: 'Speed', min: 0.5, max: 5, step: 0.1, format: (v) => v.toFixed(1), hint: 'Cruising speed, in pixels per step' }),
      num('count', { label: 'Birds', min: 20, max: 2000, step: 20, format: fmt, hint: 'How many share the sky' }),
      num('hawks', { label: 'Hawks', min: 0, max: 6, step: 1, hint: 'Hunters that chase the nearest bird' }),
    ];
    const pull = segmented<1 | -1>({ label: 'Drag to', options: [{ value: 1, label: 'Call' }, { value: -1, label: 'Scare' }], value: 1, onChange: (v) => (this.pull = v) });
    const trails = toggle({ label: 'Leave trails', value: false, hint: 'Shows where each bird has just been', onChange: (v) => looks.change('flock', { trails: v }) });
    this.sync = () => {
      picker.set(this.preset, this.name);
      for (const s of [...three, ...birds]) s.set(this.rules[s.key]);
      this.dish.setWorld(this.rules.width, this.rules.height);
      this.app.changed();
    };
    return h('div', { class: 'panel-inner' },
      section('Scenes', picker.el),
      section('Agreement', h('div', { class: 'metric' }, h('span', null, 'Flying the same way'), this.agreement), this.chart.el, tip('100% means every bird has the same heading. Near 0%, their headings cancel out.')),
      section('The three rules', three.map((s) => s.el), h('div', { class: 'row' }, button({ icon: 'shuffle', label: 'Scatter the birds', onClick: () => this.reset() }))),
      section('Birds', birds.map((s) => s.el)),
      section('Pointer', field('Drag to', pull.el), tip('Birds near the pointer come to it or flee from it.', 'p', keyHint('Hold Shift to do the opposite.'))),
      flatAppearance('flock', { sizeLabel: 'Bird size', colors: [{ key: 'low', label: 'Flying left' }, { key: 'high', label: 'Flying right' }, { key: 'hawk', label: 'Hawks' }, { key: 'background', label: 'Sky' }], extra: [trails.el, tip('Color shows heading, so a turn sweeps through the flock as a wave of color.')], onSync: () => trails.set(looks.get('flock').trails) }),
    );
  }

  /** One small picture per heading, drawn once and then stamped. */
  private pictures(scale: number) {
    const look = looks.get('flock');
    const size = Math.max(1.4, 2.6 * scale * look.size);
    if (this.sprites?.size === size) return this.sprites;
    const make = (r: number, angle: number, color: string) => {
      const half = Math.ceil(r * 2.4);
      const c = h('canvas', { width: half * 2, height: half * 2 });
      const ctx = c.getContext('2d')!;
      ctx.translate(half, half);
      // Shapes point up, and headings are measured from the right.
      ctx.rotate(angle + Math.PI / 2);
      if (look.body === 'triangle') ctx.scale(0.72, 1.25);
      ctx.fillStyle = color;
      ctx.beginPath();
      shapePath(ctx, look.body === 'microbe' ? 'circle' : look.body, r);
      ctx.fill('evenodd');
      return c;
    };
    const birds = Array.from({ length: TURNS }, (_, k) => {
      const a = (k / TURNS) * Math.PI * 2;
      return make(size, a, `color-mix(in oklab, ${look.high} ${Math.round(50 + 50 * Math.cos(a))}%, ${look.low})`);
    });
    return (this.sprites = { size, birds, hawk: make(size * 2.4, 0, look.hawk) });
  }

  private draw(dish: Dish, sim: FlockSim, fresh: boolean): void {
    const { ctx, scale, canvas } = dish;
    const look = looks.get('flock');
    ctx.globalAlpha = look.trails && !fresh ? 0.14 : 1;
    ctx.fillStyle = look.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;
    const { birds, hawk } = this.pictures(scale);
    for (let i = 0; i < sim.n; i++) {
      const k = Math.round((Math.atan2(sim.vy[i]!, sim.vx[i]!) / (Math.PI * 2)) * TURNS + TURNS) % TURNS;
      const img = birds[k]!;
      ctx.drawImage(img, sim.x[i]! * scale - img.width / 2, sim.y[i]! * scale - img.height / 2);
    }
    for (const b of sim.hawks) {
      ctx.save();
      ctx.translate(b.x * scale, b.y * scale);
      ctx.rotate(Math.atan2(b.vy, b.vx));
      ctx.drawImage(hawk, -hawk.width / 2, -hawk.height / 2);
      ctx.restore();
    }
  }

  override step(): void {
    this.sim.step();
    if (this.sim.steps % 10 === 0) {
      this.samples.push({ step: this.sim.steps, order: this.sim.order() * 100 });
      if (this.samples.length > 400) this.samples = this.samples.filter((_, i) => i % 2 === 0);
    }
  }
  render(): void {
    this.draw(this.dish, this.sim, this.fresh);
    this.fresh = false;
    const { pointer } = this.sim;
    if (pointer.pull) {
      const { ctx, scale } = this.dish;
      ctx.strokeStyle = 'rgba(140,150,150,.7)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash(pointer.pull > 0 ? [] : [6, 6]);
      ctx.beginPath();
      ctx.arc(pointer.x * scale, pointer.y * scale, pointer.radius * scale * 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    this.dish.drawCursor();
  }
  refresh(): void {
    this.agreement.textContent = `${Math.round(this.sim.order() * 100)}%`;
    this.chart.set(this.samples.map((s) => s.step), [{ name: 'Agreement', color: getComputedStyle(document.documentElement).getPropertyValue('--accent'), values: this.samples.map((s) => s.order) }]);
  }
  override restore(s: never): void {
    super.restore(s);
    this.fresh = true;
    this.samples = this.samples.filter((p) => p.step <= this.sim.steps);
  }
  protected meta(): string {
    return `${fmt(this.sim.n)} birds · seed ${this.seed} · step ${fmt(this.sim.steps)}`;
  }
  twin(): Twin {
    const sim = new FlockSim(1, this.rules);
    sim.restore(this.sim.snapshot());
    const dish = new Dish('The original flock', 'It keeps the old rules.');
    dish.setWorld(this.rules.width, this.rules.height);
    let fresh = true;
    return {
      dish, steps: () => sim.steps, step: () => sim.step(),
      render: () => {
        this.draw(dish, sim, fresh);
        fresh = false;
      },
      apart: () => {
        if (sim.n !== this.sim.n) return 1;
        const { width, height } = sim.rules;
        let n = 0;
        for (let i = 0; i < sim.n; i++) {
          const dx = Math.abs(sim.x[i]! - this.sim.x[i]!);
          const dy = Math.abs(sim.y[i]! - this.sim.y[i]!);
          if (Math.hypot(Math.min(dx, width - dx), Math.min(dy, height - dy)) > 12) n++;
        }
        return n / sim.n;
      },
      nudge: () => {
        sim.x[0]! += sim.x[0]! > 1 ? -0.01 : 0.01;
        return 'one bird by a hundredth of a pixel';
      },
    };
  }

  private told = { order: 0, at: 0 };
  moments(): Moment[] {
    const { sim } = this;
    if (sim.steps < this.told.at) this.told = { order: sim.order(), at: sim.steps };
    if (sim.steps - this.told.at < 45) return [];
    const order = sim.order();
    const was = this.told.order;
    this.told = { order, at: sim.steps };
    // The more they agree, the higher and calmer the note.
    const note = { pitch: order, pan: ((sim.x[0]! / sim.rules.width) + 1) % 1, level: 0.25 + (1 - order) * 0.25 };
    if (order > 0.9 && was <= 0.9) return [{ text: 'Almost every bird now flies the same way.', note: { ...note, level: 0.7 } }];
    if (order > 0.5 && was <= 0.5) return [{ text: 'Groups are merging and starting to agree.', note }];
    if (order < 0.4 && was >= 0.4) return [{ text: 'The flock has lost its common heading.', note: { ...note, pitch: 0.1 } }];
    return [{ note }];
  }
}
