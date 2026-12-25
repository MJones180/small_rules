import { defaultEpidemicRules, EpidemicSim, HEALTHY, ILL, IMMUNE, VACCINATED, type EpidemicRules } from '../sim/epidemic';
import type { Moment } from '../sim/watch';
import { flatAppearance } from '../ui/appearance';
import { LineChart } from '../ui/chart';
import { button, field, keyHint, presets, section, segmented, slider, tip } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fmt, h } from '../ui/dom';
import { looks } from '../ui/looks';
import { RuleMode, type RulePreset } from './base';
import type { App, Twin } from './mode';

export const EPIDEMIC_PRESETS: RulePreset<EpidemicRules>[] = [
  { name: 'Outbreak', seed: 1, about: 'Three people fall ill in a crowd that has never met this before.', rules: {}, detail: 'At first almost nothing happens. Then each ill person infects a couple more, those infect a couple more, and the curve shoots up. It turns around on its own once so many people are immune that the illness keeps running into dead ends. A few people never catch it at all.' },
  { name: 'Flatten the curve', seed: 1, about: 'The same illness, with most people staying put.', rules: { home: 0.7 }, detail: 'Seven in ten people stay where they are, so each ill person meets fewer others. Most people still catch it in the end, but far fewer are ill at the same time. That matters when there are only so many hospital beds.' },
  { name: 'Herd immunity', seed: 1, about: 'Half the crowd is vaccinated, and the other half is safer for it.', rules: { vaccinated: 0.5 }, detail: 'The illness mostly meets people it cannot infect, so chains of infection die out before they grow. Look at who is protected: many healthy people here never had a shot. The vaccinated people around them are what keeps them safe.' },
  { name: 'Home when ill', seed: 1, about: 'Only the ill change what they do.', rules: { isolate: 0.8 }, detail: 'Eight in ten people keep away from others once they notice they are ill, which takes about a second and a half here. Everyone else carries on as normal. It often stops the outbreak early, because it acts on the few people who matter most.' },
  { name: 'Nine towns', seed: 2, about: 'Separate towns, and a few travelers.', rules: { catching: 0.01, towns: 3, travel: 0.1 }, detail: 'Inside a town the illness spreads fast. Between towns it can only move with a traveler, so some towns are hit early, some late, and some may be spared. Turn Travel off and it stays in the first town. Turn it up and the towns behave like one crowd.' },
  { name: 'Waves', seed: 1, about: 'Immunity fades, so it keeps coming back.', rules: { immunity: 700 }, detail: 'People who recover are safe for a while and can then catch it again. Each wave uses up the healthy, fades, and waits for immunity to wear off. The waves slowly blur together, because people stop falling ill at the same time.' },
];

type Brush = typeof ILL | typeof VACCINATED;
const REACH = 34;

export class EpidemicMode extends RuleMode<EpidemicRules> {
  readonly id = 'epidemic';
  readonly rate = 60;
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  protected dish = new Dish('Crowd', 'Arrow keys move a cursor. Enter uses the brush.');
  protected sim = new EpidemicSim(1, defaultEpidemicRules());
  private brush: Brush = VACCINATED;
  private hover: { x: number; y: number } | null = null;
  private samples: { step: number; counts: number[] }[] = [];
  private chart = new LineChart('Healthy, ill, and immune people over time', { height: 120, axis: true, range: [0, 100], format: (v) => `${Math.round(v)}%` });
  private outs = { ill: h('output', null), healthy: h('output', null), immune: h('output', null), peak: h('output', null), spread: h('output', null), spared: h('output', null) };
  private told = { ill: 0, peak: 0, over: false, at: 0 };

  constructor(app: App) {
    super(app, EPIDEMIC_PRESETS, defaultEpidemicRules);
    this.stage = this.dish.el;
    const use = (p: { x: number; y: number; alt: boolean }) => {
      this.hover = p;
      this.sim.touch(p.x, p.y, REACH, p.alt ? (this.brush === ILL ? VACCINATED : ILL) : this.brush);
      this.app.changed();
    };
    this.dish.onPress = use;
    this.dish.onDrag = use;
    this.dish.onHover = (p) => (this.hover = p);
    this.dish.canvas.addEventListener('pointerleave', () => (this.hover = null));
    this.panel = this.buildPanel();
    this.sync();
  }

  protected start(seed: number, rules: EpidemicRules): void {
    this.seed = seed;
    this.sim.reset(seed, rules);
    this.samples = [];
    this.told = { ill: 0, peak: 0, over: false, at: 0 };
  }
  protected randomRules(pick: (lo: number, hi: number) => number): Partial<EpidemicRules> {
    const some = (hi: number) => (Math.random() < 0.6 ? 0 : +pick(0.1, hi).toFixed(2));
    return { catching: +pick(0.004, 0.02).toFixed(3), ill: Math.round(pick(16, 50)) * 10, immunity: Math.random() < 0.6 ? 0 : Math.round(pick(5, 20)) * 100, vaccinated: some(0.5), home: some(0.7), isolate: some(0.8), towns: Math.random() < 0.6 ? 1 : 2 + Math.floor(pick(0, 2)), travel: +pick(0.05, 0.6).toFixed(2) };
  }

  private buildPanel(): HTMLElement {
    const picker = presets({ items: EPIDEMIC_PRESETS, onPick: (name) => this.pickPreset(name) });
    type Key = 'people' | 'catching' | 'range' | 'ill' | 'immunity' | 'vaccinated' | 'home' | 'isolate' | 'travel' | 'first';
    const num = (key: Key, o: { label: string; min: number; max: number; step: number; hint: string; format?: (v: number) => string }, restart = false) => ({ key, ...slider({ ...o, value: this.rules[key], onInput: (v) => this.change({ [key]: v }, key, restart) }) });
    const pct = (v: number) => (v ? `${Math.round(v * 100)}%` : 'Nobody');
    const seconds = (v: number) => `${(v / 60).toFixed(1)} s`;
    const measures = [
      num('home', { label: 'Stay home', min: 0, max: 0.95, step: 0.05, format: pct, hint: 'Share of people who stay where they are' }),
      num('isolate', { label: 'Home when ill', min: 0, max: 1, step: 0.05, format: pct, hint: 'Share of the ill who keep away from others once they notice' }),
      num('vaccinated', { label: 'Vaccinated', min: 0, max: 0.95, step: 0.05, format: pct, hint: 'Moving this up gives out more shots at once. Restart to take them back.' }),
    ];
    const illness = [
      num('catching', { label: 'Contagion', min: 0, max: 0.05, step: 0.001, format: (v) => `${(v * 100).toFixed(1)}%`, hint: 'Chance of catching it in each step spent near an ill person' }),
      num('range', { label: 'Distance it jumps', min: 4, max: 30, step: 1, hint: 'How near counts as near' }),
      num('ill', { label: 'Time ill', min: 60, max: 1500, step: 20, format: seconds, hint: 'How long a person can pass it on, at 1× speed' }),
      num('immunity', { label: 'Immunity lasts', min: 0, max: 4000, step: 100, format: (v) => (v ? seconds(v) : 'For good'), hint: 'How long recovered people stay safe' }),
    ];
    const people = [
      num('people', { label: 'People', min: 50, max: 1500, step: 50, format: fmt, hint: 'A denser crowd means more meetings. Starts over.' }, true),
      num('first', { label: 'First patients', min: 1, max: 20, step: 1, hint: 'How many are ill at the start. Starts over.' }, true),
      num('travel', { label: 'Travel', min: 0, max: 1, step: 0.02, format: (v) => (v ? `${v.toFixed(2)}` : 'None'), hint: 'Trips to another town, per person in every 1,000 steps' }),
    ];
    const towns = segmented<number>({ label: 'Towns', options: [{ value: 1, label: 'One' }, { value: 2, label: 'Four' }, { value: 3, label: 'Nine' }], value: 1, onChange: (v) => this.change({ towns: v }, 'towns', true) });
    const brush = segmented<Brush>({ label: 'Brush', options: [{ value: VACCINATED, label: 'Vaccinate' }, { value: ILL, label: 'Infect' }], value: VACCINATED, onChange: (v) => (this.brush = v) });
    this.sync = () => {
      picker.set(this.preset, this.name);
      for (const s of [...measures, ...illness, ...people]) s.set(this.rules[s.key]);
      towns.set(this.rules.towns);
      this.dish.setWorld(this.rules.width, this.rules.height);
      this.app.changed();
    };
    const metric = (label: string, out: HTMLElement, key?: 'healthy' | 'ill' | 'immune') => {
      const dot = key && h('i', null);
      if (dot) {
        const paint = () => (dot.style.background = looks.get('epidemic')[key]);
        looks.on('epidemic', paint);
        paint();
      }
      return h('div', { class: 'metric' }, h('span', { class: 'legend-item' }, dot, label), out);
    };
    return h('div', { class: 'panel-inner' },
      section('Scenes', picker.el),
      section('The curve', this.chart.el, metric('Healthy', this.outs.healthy, 'healthy'), metric('Ill now', this.outs.ill, 'ill'), metric('Immune', this.outs.immune, 'immune'),
        metric('Most ill at once', this.outs.peak), metric('Never caught it', this.outs.spared), metric('Each patient infected', this.outs.spread),
        tip('The last number is called R: how many others each ill person infects, on average. Above 1 the outbreak grows, and below 1 it shrinks.')),
      section('Measures', measures.map((s) => s.el)),
      section('The illness', illness.map((s) => s.el)),
      section('The crowd', field('Towns', towns.el, 'Separate towns, joined only by travelers. Starts over.'), people.map((s) => s.el), h('div', { class: 'row' }, button({ icon: 'reset', label: 'Start over', onClick: () => this.reset() }))),
      section('Brush', field('Drag to', brush.el), tip('Changes the healthy people under the pointer.', 'p', keyHint('Hold Shift to do the opposite.'))),
      flatAppearance('epidemic', { sizeLabel: 'Person size', colors: [{ key: 'healthy', label: 'Healthy' }, { key: 'ill', label: 'Ill' }, { key: 'immune', label: 'Recovered' }, { key: 'vaccinated', label: 'Vaccinated' }, { key: 'background', label: 'Background' }], extra: [tip('Ill people are drawn larger with a ring, and vaccinated people are hollow, so color is never the only clue.')] }),
    );
  }

  private draw(dish: Dish, sim: EpidemicSim): void {
    const { ctx, scale: s, canvas } = dish;
    const look = looks.get('epidemic');
    ctx.globalAlpha = 1;
    ctx.fillStyle = look.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const { towns } = sim.rules;
    if (towns > 1) {
      ctx.strokeStyle = look.immune;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = s;
      for (let t = 0; t < towns * towns; t++) {
        const [x0, y0, x1, y1] = sim.box(t);
        ctx.beginPath();
        ctx.roundRect((x0 - 5) * s, (y0 - 5) * s, (x1 - x0 + 10) * s, (y1 - y0 + 10) * s, 10 * s);
        ctx.stroke();
      }
    }
    const r = 3.1 * s * look.size;
    const group = (state: number, radius: number) => {
      ctx.beginPath();
      for (let i = 0; i < sim.n; i++) {
        if (sim.state[i] !== state) continue;
        ctx.moveTo(sim.x[i]! * s + radius, sim.y[i]! * s);
        ctx.arc(sim.x[i]! * s, sim.y[i]! * s, radius, 0, Math.PI * 2);
      }
    };
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = look.immune;
    group(IMMUNE, r * 0.85);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = look.healthy;
    group(HEALTHY, r);
    ctx.fill();
    ctx.strokeStyle = look.vaccinated;
    ctx.lineWidth = 1.4 * s;
    group(VACCINATED, r * 0.9);
    ctx.stroke();
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = look.ill;
    group(ILL, sim.rules.range * s);
    ctx.fill();
    ctx.globalAlpha = 1;
    group(ILL, r * 1.3);
    ctx.fill();
  }
  render(): void {
    this.draw(this.dish, this.sim);
    const at = this.dish.cursor ?? this.hover;
    if (at) {
      const { ctx, scale } = this.dish;
      ctx.strokeStyle = looks.get('epidemic')[this.brush === ILL ? 'ill' : 'vaccinated'];
      ctx.lineWidth = 1.2 * scale;
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.arc(at.x * scale, at.y * scale, REACH * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    this.dish.drawCursor();
  }
  override step(): void {
    this.sim.step();
    if (this.sim.steps % 10 === 0) {
      this.samples.push({ step: this.sim.steps, counts: this.sim.counts.map((c) => (c / this.sim.n) * 100) });
      if (this.samples.length > 500) this.samples = this.samples.filter((_, i) => i % 2 === 0);
    }
  }
  refresh(): void {
    const { sim, outs, samples } = this;
    const s = sim.stats();
    const pct = (v: number) => `${v > 0 && v < 0.01 ? '<1' : Math.round(v * 100)}%`;
    outs.healthy.textContent = pct(s.healthy!);
    outs.ill.textContent = pct(s.ill!);
    outs.immune.textContent = pct(s.immune! + s.vaccinated!);
    outs.peak.textContent = pct(s.peak!);
    outs.spared.textContent = pct(1 - s.ever!);
    const r = sim.reproduction();
    outs.spread.textContent = r === null ? 'Too early to say' : `${r.toFixed(1)} others`;
    const look = looks.get('epidemic');
    this.chart.set(samples.map((p) => p.step), [
      { name: 'Healthy', color: look.healthy, values: samples.map((p) => p.counts[HEALTHY]!) },
      { name: 'Ill', color: look.ill, values: samples.map((p) => p.counts[ILL]!) },
      { name: 'Immune', color: look.immune, values: samples.map((p) => p.counts[IMMUNE]! + p.counts[VACCINATED]!) },
    ]);
  }
  override restore(s: never): void {
    super.restore(s);
    this.samples = this.samples.filter((p) => p.step <= this.sim.steps);
  }
  protected meta(): string {
    return `${fmt(this.sim.n)} people · ${fmt(this.sim.counts[ILL]!)} ill · seed ${this.seed} · step ${fmt(this.sim.steps)}`;
  }
  twin(): Twin {
    const sim = new EpidemicSim(1, this.rules);
    sim.restore(this.sim.snapshot());
    const dish = new Dish('The original crowd', 'It keeps the old rules.');
    dish.setWorld(this.rules.width, this.rules.height);
    return {
      dish, steps: () => sim.steps, step: () => sim.step(), render: () => this.draw(dish, sim),
      apart: () => {
        if (sim.n !== this.sim.n) return 1;
        let n = 0;
        for (let i = 0; i < sim.n; i++) if (sim.state[i] !== this.sim.state[i]) n++;
        return n / sim.n;
      },
      nudge: () => {
        const i = Math.max(0, sim.state.indexOf(HEALTHY));
        sim.touch(sim.x[i]!, sim.y[i]!, 0.01, VACCINATED);
        return 'by one extra vaccination';
      },
    };
  }

  moments(): Moment[] {
    const { sim, told } = this;
    if (sim.steps < told.at) this.told = { ill: sim.counts[ILL]!, peak: sim.peak, over: sim.counts[ILL] === 0, at: sim.steps };
    if (sim.steps - this.told.at < 45) return [];
    const ill = sim.counts[ILL]! / sim.n;
    const was = this.told;
    const over = ill === 0;
    this.told = { ill, peak: Math.max(was.peak, ill), over, at: sim.steps };
    const note = { pitch: 1 - Math.min(1, ill * 1.6), pan: 0.5, level: 0.25 + Math.min(0.5, ill) };
    if (over && !was.over) return [{ text: `The illness has died out. ${Math.round((1 - sim.ever / sim.n) * 100)}% never caught it.`, note: { ...note, pitch: 1, level: 0.8 } }];
    if (ill > 0.1 && was.ill <= 0.1) return [{ text: 'One person in ten is now ill, and it is speeding up.', note }];
    if (was.ill > 0.1 && ill < was.peak * 0.85 && was.ill >= was.peak * 0.85) return [{ text: 'Past the peak. It is running out of people to infect.', note }];
    return over ? [] : [{ note }];
  }
}
