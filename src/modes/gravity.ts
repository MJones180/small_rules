import { defaultGravityRules, GravitySim, isStar, PLANET, radiusOf, SCENES, STAR, type GravityRules, type Scene } from '../sim/gravity';
import type { Moment } from '../sim/watch';
import { flatAppearance } from '../ui/appearance';
import { LineChart } from '../ui/chart';
import { button, field, presets, section, segmented, slider, tip, toast, toggle } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fmt, h, plural } from '../ui/dom';
import { GravityView } from '../ui/gravity-view';
import { looks } from '../ui/looks';
import { RuleMode, type RulePreset } from './base';
import type { App, Twin } from './mode';

export const GRAVITY_PRESETS: RulePreset<GravityRules>[] = [
  { name: 'New worlds', seed: 1, about: 'Dust around a young star gathers into planets.', rules: {}, detail: 'Four hundred specks of dust circle a star. Whenever two touch they become one, and the heavier one pulls a little harder on the rest. Within about 15 seconds a dozen or so planets have swept up most of the dust. Then they start to disturb each other, and fewer and larger ones remain.' },
  { name: 'Planets', seed: 3, about: 'Five worlds in steady circles.', rules: { scene: 'planets' }, detail: 'Each planet falls toward the star all the time, but moves sideways just fast enough to keep missing it. Inner ones have to go faster. Throw in a star of your own and see how much a tidy system can take.' },
  { name: 'Figure eight', seed: 1, about: 'Three stars chasing each other along one path.', rules: { scene: 'eight' }, detail: 'Three bodies pulling on each other almost always end in chaos. This is one of the rare exceptions, found by computer in 1993. The three stars must be equal and start just so. Click to add a single moon and see whether the dance survives.' },
  { name: 'Two suns', seed: 1, about: 'Dust circling a pair of stars.', rules: { scene: 'suns', count: 400 }, detail: 'Two equal stars circle each other. Dust far away feels them as one, and can still build planets. Dust that comes close is stirred up, and either falls in or is flung out of the dish for good.' },
  { name: 'Galaxies', seed: 1, about: 'Two swirls pass through each other.', rules: { scene: 'galaxies', count: 500, merge: false }, detail: 'Each swirl is a heavy center with 250 light bodies around it. Nothing collides here, just as stars in real galaxies almost never do. The pull alone draws the swirls out into long tails and bridges, and throws many bodies clear.' },
  { name: 'Collapse', seed: 1, about: 'A slowly turning cloud falls in on itself.', rules: { scene: 'cloud', count: 400 }, detail: 'There is no star to begin with, only an even cloud. Any spot that is slightly crowded pulls in more, so the cloud breaks into clumps, and the clumps swallow each other. Turn Starting speed down to 0% and it all falls into a single star.' },
];
const SCENE_NAMES: Record<Scene, string> = { disc: 'Star and dust', planets: 'Star and planets', eight: 'Figure eight', suns: 'Two suns', galaxies: 'Two galaxies', cloud: 'Cloud' };
const SIZES = [{ value: 1, label: 'Moon' }, { value: 20, label: 'Planet' }, { value: 300, label: 'Giant' }, { value: STAR / 2, label: 'Star' }] as const;
/** Pixels per step for each pixel dragged. */
const THROW = 0.025;
/** Drags shorter than this count as a click. */
const CLICK = 5;

export class GravityMode extends RuleMode<GravityRules> {
  readonly id = 'gravity';
  readonly rate = 60;
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  protected dish = new Dish('Space', 'Arrow keys move a cursor. Enter picks a spot, arrows then aim, and Enter again lets go.');
  protected sim = new GravitySim(1, defaultGravityRules());
  private view = new GravityView();
  private size: number = 20;
  private aim: { x: number; y: number; tx: number; ty: number } | null = null;
  private samples: { step: number; bodies: number }[] = [];
  private chart = new LineChart('Bodies over time', { height: 90, axis: true, format: (v) => fmt(Math.round(v)) });
  private counts = { bodies: h('output', null), planets: h('output', null), merges: h('output', null), lost: h('output', null) };

  constructor(app: App) {
    super(app, GRAVITY_PRESETS, defaultGravityRules);
    this.stage = this.dish.el;
    this.dish.onPress = (p) => (this.aim = { x: p.x, y: p.y, tx: p.x, ty: p.y });
    this.dish.onDrag = (p) => this.aim && Object.assign(this.aim, { tx: p.x, ty: p.y });
    this.dish.onRelease = () => this.launch();
    this.dish.onResize = () => this.view.clear();
    looks.on('gravity', () => this.view.clear());
    this.panel = this.buildPanel();
    this.sync();
  }

  protected start(seed: number, rules: GravityRules): void {
    this.seed = seed;
    this.sim.reset(seed, rules);
    this.begun();
  }
  private begun(): void {
    this.samples = [];
    this.aim = null;
    this.told = { planets: this.sim.stats().planets!, merges: 0, lost: 0, at: 0 };
    this.view.clear();
  }
  protected randomRules(pick: (lo: number, hi: number) => number): Partial<GravityRules> {
    const scene = SCENES[Math.floor(pick(0, SCENES.length))] ?? 'disc';
    return { scene, count: Math.round(pick(10, 50)) * 10, pull: +pick(0.5, 1.8).toFixed(1), fade: Math.random() < 0.6 ? 2 : +pick(1.4, 2.6).toFixed(1), spin: +pick(0.7, 1.25).toFixed(2), gas: Math.random() < 0.7 ? 0 : +pick(0.05, 0.4).toFixed(2), merge: scene !== 'galaxies' };
  }

  /** What a press and drag asks for. A click asks for a circle around whatever pulls hardest there. */
  private aimed(): { vx: number; vy: number } {
    const { x, y, tx, ty } = this.aim!;
    return Math.hypot(tx - x, ty - y) < CLICK ? this.sim.circling(x, y) : { vx: (tx - x) * THROW, vy: (ty - y) * THROW };
  }
  private launch(): void {
    if (!this.aim) return;
    const { x, y } = this.aim;
    const { vx, vy } = this.aimed();
    this.aim = null;
    if (!this.sim.add(x, y, vx, vy, this.size)) toast('The dish is full. Wait for a few bodies to merge, or restart.');
  }

  private buildPanel(): HTMLElement {
    const picker = presets({ items: GRAVITY_PRESETS, onPick: (name) => this.pickPreset(name) });
    type Key = 'count' | 'pull' | 'fade' | 'spin' | 'gas';
    const num = (key: Key, o: { label: string; min: number; max: number; step: number; hint: string; format: (v: number) => string }) => ({ key, ...slider({ ...o, value: this.rules[key], onInput: (v) => this.change({ [key]: v }, key) }) });
    const law = [
      num('pull', { label: 'Gravity', min: 0, max: 3, step: 0.1, format: (v) => (v ? `${v.toFixed(1)}×` : 'Off'), hint: 'How hard everything pulls on everything else' }),
      num('fade', { label: 'Fades with distance', min: 1, max: 3.5, step: 0.1, format: (v) => (v === 2 ? '2, as in nature' : v.toFixed(1)), hint: 'At 2, twice as far means a quarter of the pull. Starts over.' }),
      num('gas', { label: 'Gas', min: 0, max: 1, step: 0.05, format: (v) => (v ? `${Math.round(v * 100)}%` : 'None'), hint: 'Slows everything down, so orbits shrink' }),
    ];
    const merge = toggle({ label: 'Merge on contact', value: true, hint: 'If off, bodies pass through each other', onChange: (v) => this.change({ merge: v }, 'merge') });
    const scene = h('select', { 'aria-label': 'Scene', onchange: () => this.change({ scene: SCENES[scene.selectedIndex]! }, 'scene') }, SCENES.map((s) => h('option', { value: s }, SCENE_NAMES[s])));
    const beginning = [
      num('spin', { label: 'Starting speed', min: 0, max: 1.4, step: 0.05, format: (v) => `${Math.round(v * 100)}%`, hint: '100% is just right for a circle. Starts over.' }),
      num('count', { label: 'Dust', min: 20, max: 500, step: 10, format: fmt, hint: 'How many specks there are. Starts over.' }),
    ];
    const size = segmented<number>({ label: 'Add a', options: SIZES, value: this.size, onChange: (v) => (this.size = v) });
    size.el.classList.add('wide');
    const trails = toggle({ label: 'Leave trails', value: true, hint: 'Shows where each body has just been', onChange: (v) => looks.change('gravity', { trails: v }) });
    this.sync = () => {
      const { rules } = this;
      picker.set(this.preset);
      for (const s of [...law, ...beginning]) s.set(rules[s.key]);
      merge.set(rules.merge);
      scene.selectedIndex = SCENES.indexOf(rules.scene);
      // These scenes are a handful of large bodies.
      beginning[1]!.el.hidden = rules.scene === 'planets' || rules.scene === 'eight';
      this.dish.setWorld(rules.width, rules.height);
      if (this.sim.steps === 0) this.begun();
      this.app.changed();
    };
    const count = (label: string, out: HTMLElement) => h('div', { class: 'metric' }, h('span', null, label), out);
    return h('div', { class: 'panel-inner' },
      section('Presets', picker.el),
      section('Add your own', size.el, tip('Click in the dish to put one in orbit, or drag to throw it. The dotted line shows where it will go if nothing gets in the way. What you add is not part of a saved replay.')),
      section('The law of gravity', law.map((s) => s.el), merge.el),
      section('The beginning', field('Scene', scene, 'What the dish starts with'), beginning.map((s) => s.el), h('div', { class: 'row' }, button({ icon: 'reset', label: 'Start over', onClick: () => this.reset() }))),
      section('Head count', count('Bodies', this.counts.bodies), count('Planets', this.counts.planets), count('Mergers', this.counts.merges), count('Flung away', this.counts.lost), this.chart.el, tip(`A planet here is anything with the mass of ${PLANET} specks of dust or more that is too light to be a star.`)),
      flatAppearance('gravity', { sizeLabel: 'Body size', colors: [{ key: 'dust', label: 'Dust' }, { key: 'planet', label: 'Planets' }, { key: 'star', label: 'Stars' }, { key: 'background', label: 'Sky' }], extra: [trails.el, tip('Color shows mass, from dust through planets to stars.')], onSync: () => trails.set(looks.get('gravity').trails) }),
    );
  }

  override step(): void {
    this.sim.step();
    if (this.sim.steps % 20 === 0) {
      this.samples.push({ step: this.sim.steps, bodies: this.sim.n });
      if (this.samples.length > 400) this.samples = this.samples.filter((_, i) => i % 2 === 0);
    }
  }
  render(): void {
    this.view.draw(this.dish, this.sim);
    if (this.aim) this.drawAim();
    this.dish.drawCursor();
  }
  private drawAim(): void {
    const { ctx, scale } = this.dish;
    const { x, y, tx, ty } = this.aim!;
    const { vx, vy } = this.aimed();
    const look = looks.get('gravity');
    const path = this.sim.path(x, y, vx, vy, 420);
    ctx.fillStyle = look.dust;
    ctx.globalAlpha = 0.75;
    for (let i = 0; i < path.length; i += 12) {
      ctx.beginPath();
      ctx.arc(path[i]! * scale, path[i + 1]! * scale, scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = look.star;
    ctx.lineWidth = 1.5 * scale;
    ctx.beginPath();
    ctx.arc(x * scale, y * scale, Math.max(4, radiusOf(this.size) + 2) * scale, 0, Math.PI * 2);
    if (Math.hypot(tx - x, ty - y) >= CLICK) {
      ctx.moveTo(x * scale, y * scale);
      ctx.lineTo(tx * scale, ty * scale);
    }
    ctx.stroke();
  }
  refresh(): void {
    const s = this.sim.stats();
    for (const k of ['bodies', 'planets', 'merges', 'lost'] as const) this.counts[k].textContent = fmt(s[k]!);
    this.chart.set(this.samples.map((p) => p.step), [{ name: 'Bodies', color: getComputedStyle(document.documentElement).getPropertyValue('--accent'), values: this.samples.map((p) => p.bodies) }]);
  }
  override restore(s: never): void {
    super.restore(s);
    this.view.clear();
    this.aim = null;
    this.samples = this.samples.filter((p) => p.step <= this.sim.steps);
  }
  protected meta(): string {
    return `${plural(this.sim.n, 'body', 'bodies')} · seed ${this.seed} · step ${fmt(this.sim.steps)}`;
  }

  twin(): Twin {
    const sim = new GravitySim(1, this.rules);
    sim.restore(this.sim.snapshot());
    const dish = new Dish('The original dish', 'It keeps the old rules.');
    dish.setWorld(this.rules.width, this.rules.height);
    const view = new GravityView();
    dish.onResize = () => view.clear();
    return {
      dish, steps: () => sim.steps, step: () => sim.step(), render: () => view.draw(dish, sim),
      apart: () => {
        const mine = new Map(Array.from({ length: this.sim.n }, (_, i) => [this.sim.id[i]!, i]));
        let off = Math.abs(sim.n - this.sim.n);
        for (let i = 0; i < sim.n; i++) {
          const j = mine.get(sim.id[i]!);
          if (j !== undefined && Math.hypot(sim.x[i]! - this.sim.x[j]!, sim.y[i]! - this.sim.y[j]!) > 8) off++;
        }
        return Math.min(1, off / Math.max(1, sim.n, this.sim.n));
      },
      nudge: () => {
        if (!sim.n) return 'nothing, since the dish is empty';
        sim.x[sim.n - 1]! += 0.01;
        return 'one body by a hundredth of a pixel';
      },
    };
  }

  private told = { planets: 0, merges: 0, lost: 0, at: 0 };
  moments(): Moment[] {
    const { sim, told } = this;
    if (sim.steps < told.at) Object.assign(told, { ...sim.stats(), at: sim.steps });
    if (sim.steps - told.at < 15) return [];
    const { planets, merges, lost } = sim.stats() as { planets: number; merges: number; lost: number };
    const was = { ...told };
    this.told = { planets, merges, lost, at: sim.steps };
    const big = sim.heaviest();
    if (big < 0) return [];
    const pan = Math.min(1, Math.max(0, sim.x[sim.n - 1]! / sim.rules.width));
    if (planets > 0 && !was.planets) return [{ text: 'The first planet has formed.', note: { pitch: 0.8, pan, level: 0.7 } }];
    if (lost > was.lost) return [{ text: 'Something was flung out, never to return.', note: { pitch: 1, pan, level: 0.4 } }];
    if (merges > was.merges) {
      const text = planets < was.planets ? 'A world has been swallowed.' : was.merges === 0 ? 'Specks are starting to stick together.' : undefined;
      return [{ text, note: { pitch: isStar(sim.mass[big]!) ? 0.2 : 0.4, pan, level: Math.min(0.6, 0.15 + (merges - was.merges) * 0.05) } }];
    }
    return [];
  }
}
