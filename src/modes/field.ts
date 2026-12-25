import type { Moment } from '../sim/watch';
import type { FieldLook } from '../store/look';
import { fieldAppearance } from '../ui/appearance';
import { LineChart } from '../ui/chart';
import { button, field, keyHint, presets, section, segmented, slider, tip } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fmt, h } from '../ui/dom';
import { looks } from '../ui/looks';
import { specimenName } from '../sim/names';
import { freshSeed, History, type App, type Mode, type Twin } from './mode';
import { encodeSpecimen, type Specimen } from '../store/codec';

/** 256 colors from a look's three, as packed pixels. */
export function gradient(look: FieldLook, out = new Uint32Array(256)): Uint32Array {
  const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const stops = [rgb(look.low), rgb(look.middle), rgb(look.high)];
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * 2;
    const [a, b] = [stops[Math.min(1, Math.floor(t))]!, stops[Math.min(1, Math.floor(t)) + 1]!];
    const f = t - Math.min(1, Math.floor(t));
    const [r, g, bl] = a.map((v, k) => Math.round(v + (b[k]! - v) * f)) as [number, number, number];
    out[i] = 0xff000000 | (bl << 16) | (g << 8) | r;
  }
  return out;
}

/** A simulation whose state is a grid of amounts. */
export interface FieldSim<R> {
  rules: R;
  steps: number;
  readonly field: Float32Array;
  readonly gain: number;
  reset(seed: number, rules: R): void;
  setRules(rules: R): void;
  step(): void;
  paint(x: number, y: number, radius: number, amount: number): void;
  coverage(): number;
  snapshot(): unknown;
  restore(s: never): void;
  stats(): Record<string, number>;
}

export type FieldId = 'chemistry' | 'lenia' | 'slime';

export interface FieldPreset<R> {
  name: string;
  about: string;
  detail: string;
  seed: number;
  rules: Partial<R>;
}

interface Size {
  width: number;
  height: number;
}
type Kept<R> = { rules: R; name: string; preset: string | null };

export interface FieldSetup<R extends Size> {
  id: FieldId;
  rate: number;
  presets: FieldPreset<R>[];
  defaults: () => R;
  create: () => FieldSim<R>;
  sliders: { key: keyof R & string; label: string; min: number; max: number; step: number; hint: string; format?: (v: number) => string }[];
  rulesTitle: string;
  /** Extra buttons under the presets. */
  tools?: (rules: () => R, change: (patch: Partial<R>, key: string, restart?: boolean) => void) => HTMLElement;
  /** Extra controls for the rules section, given a way to apply changes. */
  extra?: (change: (patch: Partial<R>, key: string, restart?: boolean) => void) => { el: HTMLElement; sync: (r: R) => void };
  brush: { add: string; remove: string; size: number };
  random: (rules: R, pick: (lo: number, hi: number) => number) => Partial<R>;
  /** Name for the amount shown in the chart. */
  amount: string;
}

/** The screen shared by Chemistry and Lenia: a grid of amounts, drawn as a color gradient. */
export class FieldMode<R extends Size> implements Mode {
  readonly id: FieldId;
  readonly rate: number;
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  readonly dishes: Dish[];
  private dish: Dish;
  private sim: FieldSim<R>;
  private seed: number;
  private name: string;
  private preset: string | null;
  private history = new History<Kept<R>>(() => ({ rules: this.rules, name: this.name, preset: this.preset }));
  private tool: 1 | 0 = 1;
  private brush: number;
  private image = document.createElement('canvas');
  private pixels: ImageData | null = null;
  private ramp = new Uint32Array(256);
  private samples: { step: number; cover: number }[] = [];
  private lastCover = 0;
  private lastTold = 0;
  private chart = new LineChart('Share of the dish filled over time', { height: 80, axis: true, range: [0, 100], format: (v) => `${Math.round(v)}%` });
  private sync: () => void = () => {};

  constructor(private app: App, private o: FieldSetup<R>) {
    this.id = o.id;
    this.rate = o.rate;
    const first = o.presets[0]!;
    this.seed = first.seed;
    this.name = this.preset = first.name;
    this.brush = o.brush.size;
    this.sim = o.create();
    this.sim.reset(first.seed, { ...o.defaults(), ...first.rules });
    this.dish = new Dish(`${o.id[0]!.toUpperCase()}${o.id.slice(1)} dish`, 'Arrow keys move a cursor. Enter starts and stops painting.');
    this.dishes = [this.dish];
    this.dish.onPress = (p) => this.dab(p.x, p.y, p.alt);
    this.dish.onDrag = (p) => this.dab(p.x, p.y, p.alt);
    this.stage = this.dish.el;
    this.panel = this.buildPanel();
    looks.on(o.id, () => this.mixRamp());
    this.mixRamp();
    this.sync();
  }

  get rules(): R {
    return this.sim.rules;
  }

  private dab(x: number, y: number, opposite: boolean): void {
    this.sim.paint(x, y, this.brush, opposite ? 1 - this.tool : this.tool);
  }

  private keep(key: string): void {
    this.history.record({ rules: this.rules, name: this.name, preset: this.preset }, key);
  }
  private change = (patch: Partial<R>, key: string, restart = false): void => {
    this.keep(key);
    if (this.preset) {
      this.preset = null;
      this.name = specimenName(this.seed + this.history.size);
    }
    const rules = { ...this.rules, ...patch };
    if (restart) this.start(this.seed, rules);
    else this.sim.setRules(rules);
    this.sync();
  };
  private start(seed: number, rules: R): void {
    this.seed = seed;
    this.sim.reset(seed, rules);
    this.samples = [];
    this.lastCover = this.lastTold = 0;
  }
  private show(rules: R, seed: number, name: string, preset: string | null): void {
    this.keep(`load ${name} ${seed}`);
    this.name = name;
    this.preset = preset;
    this.start(seed, { ...rules });
    this.sync();
  }
  load(s: Specimen & { mode: FieldId }): void {
    if (s.look) looks.wear(this.id, s.look);
    this.show(s.rules as unknown as R, s.seed, s.name, null);
  }

  private buildPanel(): HTMLElement {
    const { o } = this;
    const picker = presets({
      items: o.presets,
      onPick: (name) => this.pickPreset(name),
    });
    const sliders = o.sliders.map((s) => ({ key: s.key, ...slider({ ...s, value: this.rules[s.key] as number, onInput: (v) => this.change({ [s.key]: v } as unknown as Partial<R>, s.key) }) }));
    const extra = o.extra?.(this.change);
    this.sync = () => {
      picker.set(this.preset);
      for (const s of sliders) s.set(this.rules[s.key] as number);
      extra?.sync(this.rules);
      this.dish.setWorld(this.rules.width, this.rules.height);
      this.dish.cursorStep = 2;
      this.app.changed();
    };
    const tool = segmented<1 | 0>({ label: 'Brush', options: [{ value: 1, label: o.brush.add }, { value: 0, label: o.brush.remove }], value: 1, onChange: (v) => (this.tool = v) });
    return h('div', { class: 'panel-inner' },
      section('Scenes', picker.el, o.tools && h('div', { class: 'row' }, o.tools(() => this.rules, this.change))),
      section(o.rulesTitle, sliders.map((s) => s.el), extra?.el),
      section('Brush', field('Drag to', tool.el), slider({ label: 'Brush size', min: 1, max: 20, step: 1, value: this.brush, hint: 'Width of the brush, in cells', onInput: (v) => (this.brush = v) }).el,
        h('div', { class: 'row' }, button({ icon: 'eraser', label: 'Empty the dish', onClick: () => this.sim.paint(this.rules.width / 2, this.rules.height / 2, this.rules.width, 0) })),
        h('p', { class: 'hint' }, 'Painting is not part of a saved replay.', keyHint('Hold Shift while dragging to do the opposite.'))),
      fieldAppearance(o.id),
      section(`${o.amount} over time`, this.chart.el, tip('How much of the dish is more than faintly filled.')),
    );
  }

  private mixRamp(): void {
    gradient(looks.get(this.id), this.ramp);
  }

  private draw(dish: Dish, sim: FieldSim<R>): void {
    const { width, height } = sim.rules;
    if (!this.pixels || this.image.width !== width || this.image.height !== height) {
      this.image.width = width;
      this.image.height = height;
      this.pixels = this.image.getContext('2d')!.createImageData(width, height);
    }
    const px = new Uint32Array(this.pixels.data.buffer);
    const { field: f, gain } = sim;
    for (let i = 0; i < f.length; i++) px[i] = this.ramp[Math.min(255, (f[i]! * gain * 255) | 0)]!;
    this.image.getContext('2d')!.putImageData(this.pixels, 0, 0);
    dish.ctx.imageSmoothingEnabled = true;
    dish.ctx.imageSmoothingQuality = 'high';
    dish.ctx.drawImage(this.image, 0, 0, dish.canvas.width, dish.canvas.height);
    dish.drawCursor();
  }

  step(): void {
    this.sim.step();
    if (this.sim.steps % 10 === 0) {
      this.samples.push({ step: this.sim.steps, cover: this.sim.coverage() * 100 });
      if (this.samples.length > 400) this.samples = this.samples.filter((_, i) => i % 2 === 0);
    }
  }
  render(): void {
    this.draw(this.dish, this.sim);
  }
  refresh(): void {
    const color = getComputedStyle(document.documentElement).getPropertyValue('--accent');
    this.chart.set(this.samples.map((s) => s.step), [{ name: 'Filled', color, values: this.samples.map((s) => s.cover) }]);
  }
  reset(seed = this.seed): void {
    this.start(seed, this.rules);
    this.app.changed();
  }
  randomize(): void {
    const seed = freshSeed();
    this.show({ ...this.rules, ...this.o.random(this.rules, (lo, hi) => lo + Math.random() * (hi - lo)) }, seed, specimenName(seed), null);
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
    if (before.rules.width !== this.rules.width || before.rules.height !== this.rules.height) this.start(this.seed, before.rules);
    else this.sim.setRules(before.rules);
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
      note: this.o.presets.find((p) => p.name === this.preset)?.about ?? '',
      meta: `${Math.round(this.sim.coverage() * 100)}% filled · seed ${this.seed} · step ${fmt(this.sim.steps)}`,
      rename: this.preset ? undefined : (name: string) => {
        this.keep('rename');
        this.name = name;
        this.app.changed();
      },
    };
  }
  specimen(): Specimen {
    return { mode: this.id, name: this.name, seed: this.seed, rules: structuredClone(this.rules), look: looks.custom(this.id) } as unknown as Specimen;
  }
  thumbnail(): string {
    return this.dish.thumbnail();
  }
  link(): string {
    return `s=${encodeSpecimen(this.specimen())}`;
  }

  get presetNames(): string[] {
    return this.o.presets.map((p) => p.name);
  }
  pickPreset(name: string): void {
    const p = this.o.presets.find((x) => x.name === name)!;
    this.show({ ...this.o.defaults(), ...p.rules }, p.seed, p.name, p.name);
  }

  steps(): number {
    return this.sim.steps;
  }
  snapshot(): unknown {
    return this.sim.snapshot();
  }
  restore(s: never): void {
    this.sim.restore(s);
    this.samples = this.samples.filter((p) => p.step <= this.sim.steps);
    this.sync();
  }
  twin(): Twin {
    const sim = this.o.create();
    sim.restore(this.sim.snapshot() as never);
    const dish = new Dish('The original dish', 'It keeps the old rules.');
    dish.setWorld(this.rules.width, this.rules.height);
    return {
      dish, steps: () => sim.steps, step: () => sim.step(), render: () => this.draw(dish, sim),
      nudge: () => {
        let top = 0;
        sim.field.forEach((v, i) => v > sim.field[top]! && (top = i));
        sim.field[top]! *= 0.95;
        return 'one cell by 5%';
      },
      apart: () => {
        const [a, b] = [sim.field, this.sim.field];
        if (a.length !== b.length) return 1;
        let n = 0;
        for (let i = 0; i < a.length; i++) if (Math.abs(a[i]! - b[i]!) * sim.gain > 0.1) n++;
        return n / a.length;
      },
    };
  }
  moments(): Moment[] {
    const cover = this.sim.coverage();
    const out: Moment[] = [];
    if (this.sim.steps - this.lastTold < 60) return out;
    const change = cover - this.lastCover;
    if (this.lastCover > 0.005 && cover < 0.001) out.push({ text: 'The dish has gone blank. Nothing is left to grow.', note: { pitch: 0, pan: 0.5, level: 0.8 } });
    else if (this.lastTold > 0 && cover > 0.45 && this.lastCover <= 0.45) out.push({ text: `The pattern has spread over ${cover > 0.6 ? 'most' : 'about half'} of the dish.`, note: { pitch: 0.7, pan: 0.5, level: 0.6 } });
    else if (Math.abs(change) < 0.002 && cover > 0.02 && this.sim.steps > 500 && !this.settled) {
      this.settled = true;
      out.push({ text: `Growth has leveled off with ${Math.round(cover * 100)}% of the dish filled.` });
    }
    if (Math.abs(change) > 0.02) this.settled = false;
    // Hum along with the edge of the pattern.
    out.push({ note: { pitch: Math.min(1, cover * 1.6), pan: (this.sim.steps / 240) % 1, level: Math.min(0.7, 0.12 + Math.abs(change) * 12) } });
    this.lastCover = cover;
    this.lastTold = this.sim.steps;
    return out;
  }
  private settled = false;
  stats(): Record<string, number> {
    return this.sim.stats();
  }
}
