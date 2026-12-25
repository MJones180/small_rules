import { CreatureSim, defaultCreatureRules, ground, JOINTS, LINKS, SETTLE, type CreatureGoal, type CreatureRules } from '../sim/creatures';
import { BODIES } from '../sim/bodies';
import { Rng } from '../sim/rng';
import type { Moment } from '../sim/watch';
import { encodeSpecimen, type Specimen } from '../store/codec';
import { flatAppearance } from '../ui/appearance';
import { openBuilder } from './builder';
import { LineChart } from '../ui/chart';
import { button, field, presets, section, segmented, slider, tip, toggle } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fmt, h, inkOn } from '../ui/dom';
import { looks } from '../ui/looks';
import { freshSeed, History, type App, type Mode, type Twin } from './mode';

export const CREATURE_PRESETS: { name: string; about: string; detail: string; rules: Partial<CreatureRules> }[] = [
  { name: 'First steps', about: 'Six joints, some muscles, and one goal: go right.', rules: {}, detail: 'Every body here starts as a random tangle. Most just twitch. A few happen to drag themselves along, and those have the most children. Nobody designed a leg or a stride, yet after thirty generations you will usually see one. Press “Race the ancestors” to watch the progress side by side.' },
  { name: 'Hill country', about: 'The same race over rolling ground.', rules: { hills: 18 }, detail: 'A gait tuned for flat ground tends to stall on a slope. Hills reward bodies that can climb and that land well after a drop, so look for longer legs and a livelier bounce than on the flat.' },
  { name: 'Jumpers', about: 'Only height counts.', rules: { goal: 'high' }, detail: 'The score is how high the lowest joint gets off the ground, so rearing up does not count. Bodies turn into springs: they crouch, then every muscle pushes at once. The setup is the same as before, and only the way of scoring has changed.' },
  { name: 'On the moon', about: 'Weak gravity and long, slow bounds.', rules: { gravity: 0.04 }, detail: 'With less weight on each foot there is less grip, so walking works badly and leaping works well. The astronauts found the same thing. Turn gravity back up on a trained population and watch it fall on its face.' },
];

/** World units shown across the dish: close up for one runner, farther back for a race or a high jump. */
const [CLOSE, WIDE] = [340, 620];
const FLOOR = 0.76; // where level ground sits, from the top
type Kept = { rules: CreatureRules; name: string; preset: string | null };

export class CreatureMode implements Mode {
  readonly id = 'creatures';
  readonly rate = 60;
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  private seed = 3;
  private name = 'First steps';
  private preset: string | null = 'First steps';
  private sim = new CreatureSim(3, defaultCreatureRules());
  private history = new History<Kept>(() => ({ rules: this.rules, name: this.name, preset: this.preset }));
  private dish = new Dish('Creature track', 'The camera follows whoever is in front.');
  private cameras = new WeakMap<CreatureSim, { x: number; lift: number; across: number }>();
  /** Champions of past generations on one track, while racing. */
  private race: { sim: CreatureSim; genomes: Float32Array[]; names: string[] } | null = null;
  /** Wild creatures being bred in the background to race against a drawn body. */
  private rival: { sim: CreatureSim; until: number } | null = null;
  private skipTo = 0;
  private told = 1;
  private sync: () => void = () => {};
  private refreshPanel: () => void = () => {};

  constructor(private app: App) {
    this.stage = this.dish.el;
    this.panel = this.buildPanel();
    this.sync();
  }

  private get rules(): CreatureRules {
    return this.sim.rules;
  }
  private keep(key: string): void {
    this.history.record({ rules: this.rules, name: this.name, preset: this.preset }, key);
  }
  private change(patch: Partial<CreatureRules>, key: string): void {
    this.keep(key);
    if (this.preset) {
      this.preset = null;
      this.name += ', changed';
    }
    this.sim.setRules({ ...this.rules, ...patch });
    this.race?.sim.setRules(this.rules);
    this.sync();
  }
  private show(rules: CreatureRules, seed: number, name: string, preset: string | null): void {
    this.keep(`load ${name} ${seed}`);
    this.name = name;
    this.preset = preset;
    this.sim.setRules({ ...rules });
    this.reset(seed);
    this.sync();
  }
  load(s: Specimen & { mode: 'creatures' }): void {
    if (s.look) looks.wear('creatures', s.look);
    this.show(s.rules, s.seed, s.name, null);
  }
  readonly presetNames = CREATURE_PRESETS.map((p) => p.name);
  pickPreset(name: string): void {
    this.show({ ...defaultCreatureRules(), ...CREATURE_PRESETS.find((p) => p.name === name)!.rules }, 3, name, name);
  }

  private startRace(): void {
    const { champions } = this.sim;
    const picks = Math.min(6, champions.length);
    // Spread over the whole history, always with the first and the latest.
    const at = [...new Set(Array.from({ length: picks }, (_, i) => Math.round((i / Math.max(1, picks - 1)) * (champions.length - 1))))];
    this.line(at.map((i) => champions[i]!), at.map((i) => `Gen ${i + 1}`));
  }
  drawBody(): void {
    openBuilder(this.rules.body ?? BODIES[0]!.body, (body) => {
      this.change({ body }, 'body');
      this.reset();
      this.app.setPlaying(true);
      this.sync();
    });
  }
  private line(genomes: Float32Array[], names: string[]): void {
    const sim = new CreatureSim(1, this.rules);
    sim.line(genomes);
    this.race = { sim, genomes, names };
    this.app.setPlaying(true);
  }
  /** Breed wild bodies for as many generations as the drawn one has had, then line up both champions. */
  private challenge(): void {
    this.race = null;
    this.rival = { sim: new CreatureSim(this.seed + 1, { ...this.rules, body: null }), until: this.sim.history.length };
    this.app.setPlaying(true);
  }

  private buildPanel(): HTMLElement {
    const picker = presets({ items: CREATURE_PRESETS, onPick: (name) => this.pickPreset(name) });
    const out = { generation: h('output', null), best: h('output', null), average: h('output', null) };
    const chart = new LineChart('Best and average score in each generation', { height: 110, axis: true, fromZero: true, format: (v) => `${Math.round(v)} m`, unit: 'generation', empty: 'Drawn once two generations have finished' });
    const skips = [1, 10, 50].map((n) => button({ label: `+${n}`, onClick: () => { this.race = null; this.skipTo = this.sim.generation + n; this.refresh(); } }));
    const skipping = h('p', { class: 'hint', role: 'status' });
    const raceBtn = button({ icon: 'race', label: 'Race the ancestors', onClick: () => { if (this.race) this.race = null; else this.startRace(); this.refresh(); } });
    const raceNote = h('p', { class: 'hint' });
    const rivalBtn = button({ icon: 'goal', label: 'Race a wild one', onClick: () => { this.challenge(); this.refresh(); } });
    const drawn = h('p', { class: 'preset-detail' });
    const keepBody = toggle({ label: 'Keep my body', value: true, hint: 'On, breeding only changes the rhythm. Off, it may redesign the body too.', onChange: (v) => this.change({ keepBody: v }, 'keepBody') });
    const wild = button({ icon: 'dice', label: 'Back to wild bodies', kind: 'quiet', onClick: () => { this.change({ body: null }, 'body'); this.reset(); } });
    const build = button({ icon: 'edit', label: 'Draw a body', onClick: () => this.drawBody() });
    const num = (key: 'population' | 'mutation' | 'elite' | 'gravity' | 'hills' | 'life', o: { label: string; min: number; max: number; step: number; hint: string; format?: (v: number) => string }) => ({ key, ...slider({ ...o, value: this.rules[key], onInput: (v) => this.change({ [key]: v }, key) }) });
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const world = [
      num('gravity', { label: 'Gravity', min: 0.02, max: 0.4, step: 0.01, format: (v) => `${(v / 0.14).toFixed(1)}×`, hint: 'Compared with normal' }),
      num('hills', { label: 'Hills', min: 0, max: 40, step: 1, format: (v) => (v ? String(v) : 'Flat'), hint: 'Height of the ground' }),
    ];
    const breeding = [
      num('mutation', { label: 'Mutation', min: 0, max: 0.4, step: 0.01, format: pct, hint: 'Chance that each gene changes when it is copied' }),
      num('elite', { label: 'Elites', min: 0, max: 10, step: 1, hint: 'How many of the best are copied unchanged' }),
      num('population', { label: 'Population', min: 10, max: 150, step: 10, hint: 'Takes hold next generation' }),
      num('life', { label: 'Time on the track', min: 200, max: 1500, step: 50, format: fmt, hint: 'Steps each generation gets' }),
    ];
    const goal = segmented<CreatureGoal>({ label: 'Score', options: [{ value: 'far', label: 'Distance' }, { value: 'high', label: 'Jump height' }], value: 'far', onChange: (v) => this.change({ goal: v }, 'goal') });
    this.sync = () => {
      picker.set(this.preset, this.name);
      for (const s of [...world, ...breeding]) s.set(this.rules[s.key]);
      goal.set(this.rules.goal);
      const mine = !!this.rules.body;
      keepBody.set(this.rules.keepBody);
      keepBody.el.hidden = wild.hidden = rivalBtn.hidden = !mine;
      build.querySelector('span')!.textContent = mine ? 'Edit my body' : 'Draw a body';
      drawn.textContent = mine ? 'Everyone starts with the body you drew, each with a different rhythm. Skip ahead and see whether they learn to use it.' : 'Place six joints, choose the muscles between them, and let evolution teach your body to move.';
      this.app.changed();
    };
    this.refreshPanel = () => {
      const past = this.sim.history;
      const last = past.at(-1);
      const css = getComputedStyle(document.documentElement);
      out.generation.textContent = fmt(this.sim.generation);
      out.best.textContent = last ? `${last.best.toFixed(1)} m` : '–';
      out.average.textContent = last ? `${last.average.toFixed(1)} m` : '–';
      chart.set(past.map((r) => r.generation), [
        { name: 'Best', color: css.getPropertyValue('--accent'), values: past.map((r) => r.best) },
        { name: 'Average', color: css.getPropertyValue('--ink-3'), values: past.map((r) => r.average) },
      ]);
      const left = this.skipTo - this.sim.generation;
      skipping.hidden = left <= 0;
      skipping.textContent = `Breeding, ${left} to go…`;
      for (const b of skips) b.disabled = left > 0;
      raceBtn.disabled = past.length < 2 || left > 0 || !!this.rival;
      rivalBtn.disabled = past.length < 1 || left > 0 || !!this.rival;
      const stuck = !!this.rules.body && past.length >= 8 && past.at(-1)!.best < 2;
      raceBtn.setAttribute('aria-pressed', String(!!this.race));
      raceNote.textContent = stuck ? 'This body hardly moves. Try taller legs, more muscles crossing the middle, or feet with different grip.' : this.rival ? `Breeding a rival, generation ${this.rival.sim.generation} of ${this.rival.until}…` : past.length < 2 ? 'Needs two finished generations.' : this.race ? 'Breeding waits while they race.' : 'Puts the champions of past generations on one track.';
    };
    const metric = (label: string, o: HTMLElement, color?: string) => h('div', { class: 'metric' }, h('span', { class: 'legend-item' }, color && h('i', { style: `background:var(${color})` }), label), o);
    return h('div', { class: 'panel-inner' },
      section('Scenes', picker.el),
      section('Progress', metric('Generation', out.generation), h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Skip ahead'), h('div', { class: 'row' }, skips)), skipping, chart.el,
        h('div', { class: 'gene-charts tight' }, metric('Best', out.best, '--accent'), metric('Average', out.average, '--ink-3')),
        tip('One generation is one round: everybody runs, then the best have children.'),
        h('div', { class: 'row' }, raceBtn, rivalBtn), raceNote),
      section('Your own creature', drawn, h('div', { class: 'row' }, build, wild), keepBody.el),
      section('World', field('Score', goal.el, 'What the creatures are bred for'), world.map((s) => s.el)),
      section('Breeding', breeding.map((s) => s.el)),
      flatAppearance('creatures', { sizeLabel: 'Joint size', colors: [{ key: 'high', label: 'Pushing' }, { key: 'low', label: 'Pulling' }, { key: 'joint', label: 'Joints' }, { key: 'ground', label: 'Ground' }, { key: 'background', label: 'Sky' }], extra: [h('p', { class: 'hint' }, 'Muscles change color as they beat. A solid joint grips the ground, and a hollow one slides.')] }),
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
    this.race = this.rival = null;
    this.skipTo = 0;
    this.sim.restore(s);
    this.told = this.sim.generation;
    this.sync();
    this.refresh();
  }
  twin(): Twin {
    this.race = null;
    const sim = new CreatureSim(1, this.rules);
    sim.restore(this.sim.snapshot());
    const dish = new Dish('The original track', 'It keeps the old rules.');
    return {
      dish, steps: () => sim.steps, step: () => sim.step(), render: () => this.draw(dish, sim),
      apart: () => {
        const n = Math.min(sim.n, this.sim.n);
        let far = 0;
        for (let c = 0; c < n; c++) if (Math.abs(sim.center(c) - this.sim.center(c)) > 5) far++;
        return far / Math.max(1, n);
      },
      nudge: () => {
        for (let c = 0; c < sim.n; c++) sim.x[c * JOINTS]! += 0.01;
        return 'one joint of each creature';
      },
    };
  }
  moments(): Moment[] {
    const { sim } = this;
    if (this.race) return [];
    if (sim.generation < this.told) this.told = sim.generation;
    if (sim.generation === this.told) return [];
    this.told = sim.generation;
    const [prev, last] = [sim.history.at(-2), sim.history.at(-1)];
    if (!last) return [];
    const note = { pitch: Math.min(1, last.best / (this.rules.goal === 'high' ? 20 : 150)), pan: 0.5, level: 0.6 };
    const mark = this.rules.goal === 'high' ? 10 : 50;
    const passed = Math.floor(last.best / mark) * mark;
    const before = Math.max(0, ...sim.history.slice(0, -1).map((r) => r.best));
    if (prev && passed > 0 && before < passed) return [{ text: `Generation ${last.generation} is the first to pass ${passed} m.`, note: { ...note, level: 0.9 } }];
    if (prev && last.best > before * 1.3) return [{ text: `A breakthrough: the record went from ${before.toFixed(1)} m to ${last.best.toFixed(1)} m.`, note }];
    return [{ note }];
  }
  stats(): Record<string, number> {
    return this.sim.stats();
  }

  step(): void {
    if (this.rival || this.skipTo > this.sim.generation) return; // render does the work, a slice at a time
    if (!this.race) return this.sim.step();
    const { sim } = this.race;
    sim.move();
    if (sim.clock >= this.rules.life) sim.line(this.race.genomes);
  }

  render(): void {
    if (this.skipTo > this.sim.generation) {
      const start = performance.now();
      while (performance.now() - start < 24 && this.skipTo > this.sim.generation) this.sim.step();
      if (this.skipTo <= this.sim.generation) this.told = this.sim.generation;
    }
    if (this.rival) {
      const { sim, until } = this.rival;
      const start = performance.now();
      while (performance.now() - start < 24 && sim.history.length < until) sim.step();
      if (sim.history.length >= until) {
        this.rival = null;
        this.line([this.sim.champions.at(-1)!, sim.champions.at(-1)!], ['Yours', 'Wild']);
      }
    }
    this.draw(this.dish, this.race?.sim ?? this.sim, this.race?.names);
  }

  private draw(dish: Dish, sim: CreatureSim, names?: string[]): void {
    const { ctx, canvas } = dish;
    const look = looks.get('creatures');
    const ink = inkOn(look.background);
    let lead = 0;
    for (let c = 1; c < sim.n; c++) if (sim.score(c) > sim.score(lead)) lead = c;
    const { hills } = this.rules;
    let head = this.rules.goal === 'high' ? (this.sim.history.at(-1)?.best ?? 0) * 10 : 0;
    const lift = ground(sim.center(lead), hills);
    for (let j = lead * JOINTS; j < (lead + 1) * JOINTS; j++) head = Math.max(head, sim.y[j]! - lift);
    const across = names ? WIDE : Math.min(WIDE, Math.max(CLOSE, ((head + 40) / FLOOR) * (canvas.width / canvas.height)));
    const at = { x: sim.center(lead), lift, across };
    // The camera drifts after the leader and jumps back for a new start.
    let cam = this.cameras.get(sim);
    if (!cam || sim.clock < SETTLE) this.cameras.set(sim, (cam = at));
    else {
      cam.x += (at.x - cam.x) * 0.08;
      cam.lift += (at.lift - cam.lift) * 0.05;
      cam.across += (at.across - cam.across) * 0.08;
    }
    const s = canvas.width / cam.across;
    // Words and marks keep their size however close the camera is.
    const t = canvas.width / WIDE;
    const left = cam.x - cam.across * 0.55;
    const X = (x: number) => (x - left) * s;
    const Y = (y: number) => canvas.height * FLOOR - (y - cam.lift) * s;

    ctx.globalAlpha = 1;
    ctx.fillStyle = look.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = look.ground;
    ctx.beginPath();
    ctx.moveTo(0, canvas.height);
    for (let x = 0; x <= cam.across + 5; x += 5) ctx.lineTo(x * s, Y(ground(left + x, hills)));
    ctx.lineTo(canvas.width, canvas.height);
    ctx.fill();

    ctx.font = `500 ${11 * t}px 'Roboto Variable', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const inkBelow = inkOn(look.ground);
    for (let m = Math.ceil(left / 100) * 100; m < left + cam.across; m += 100) {
      const y = Y(ground(m, hills));
      ctx.strokeStyle = ctx.fillStyle = inkBelow;
      ctx.lineWidth = t;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(X(m), y);
      ctx.lineTo(X(m), y + 7 * t);
      ctx.stroke();
      ctx.globalAlpha = 0.75;
      ctx.fillText(m === 0 ? 'Start' : `${m < 0 ? '−' : ''}${Math.abs(m) / 10} m`, X(m), y + 11 * t);
    }
    const last = this.sim.history.at(-1);
    if (last && !names) {
      const high = this.rules.goal === 'high';
      ctx.strokeStyle = ctx.fillStyle = ink;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1.5 * t;
      ctx.setLineDash([5 * t, 5 * t]);
      ctx.beginPath();
      const [fx, fy] = [last.best * 10, cam.lift + last.best * 10];
      if (high) [ctx.moveTo(0, Y(fy)), ctx.lineTo(canvas.width, Y(fy))];
      else [ctx.moveTo(X(fx), 0), ctx.lineTo(X(fx), Y(ground(fx, hills)))];
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.textAlign = 'left';
      ctx.fillText(`Last best, ${last.best.toFixed(1)} m`, high ? 12 * t : X(fx) + 7 * t, high ? Y(fy) + 6 * t : 14 * t);
    }

    // Everyone else, as one faint tangle.
    ctx.lineCap = 'round';
    if (!names) {
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      for (let c = 0; c < sim.n; c++) {
        if (c === lead) continue;
        for (let k = 0; k < LINKS.length; k++) {
          if (!sim.rest[c * LINKS.length + k]) continue;
          const [a, b] = LINKS[k]!;
          ctx.moveTo(X(sim.x[c * JOINTS + a]!), Y(sim.y[c * JOINTS + a]!));
          ctx.lineTo(X(sim.x[c * JOINTS + b]!), Y(sim.y[c * JOINTS + b]!));
        }
      }
      ctx.stroke();
    }
    const labels: { x: number; y: number }[] = [];
    const stars = names ? names.map((_, c) => c) : [lead];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (const c of stars) {
      for (let k = 0; k < LINKS.length; k++) {
        if (!sim.rest[c * LINKS.length + k]) continue;
        const [a, b] = LINKS[k]!;
        const flex = sim.flex(c, k);
        ctx.strokeStyle = `color-mix(in oklab, ${look.high} ${Math.round(50 + flex * 50)}%, ${look.low})`;
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = (3.6 - flex * 1.4) * s;
        ctx.beginPath();
        ctx.moveTo(X(sim.x[c * JOINTS + a]!), Y(sim.y[c * JOINTS + a]!));
        ctx.lineTo(X(sim.x[c * JOINTS + b]!), Y(sim.y[c * JOINTS + b]!));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      let top = -Infinity;
      for (let j = c * JOINTS; j < (c + 1) * JOINTS; j++) {
        top = Math.max(top, sim.y[j]!);
        ctx.beginPath();
        ctx.arc(X(sim.x[j]!), Y(sim.y[j]!), 4.2 * s * look.size, 0, Math.PI * 2);
        ctx.fillStyle = sim.grip[j]! > 0.5 ? look.joint : look.background;
        ctx.strokeStyle = look.joint;
        ctx.lineWidth = 1.6 * s;
        ctx.fill();
        ctx.stroke();
      }
      if (names) {
        ctx.fillStyle = ink;
        // Step up past any label already there.
        const at = { x: X(sim.center(c)), y: Y(top) - 9 * s };
        for (let hit = true; hit; ) {
          hit = labels.some((l) => Math.abs(l.x - at.x) < 46 * s && Math.abs(l.y - at.y) < 13 * s);
          if (hit) at.y -= 4 * s;
        }
        labels.push(at);
        ctx.fillText(names[c]!, at.x, at.y);
      }
    }
    // Racers left far behind are named at the edge.
    if (names) {
      const gone = stars.filter((c) => X(sim.center(c)) < 0).map((c) => names[c]);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.globalAlpha = 0.7;
      if (gone.length) ctx.fillText(`← ${gone.join(', ')}`, 12 * s, 14 * s);
    }
    ctx.globalAlpha = 1;
  }

  refresh(): void {
    this.refreshPanel();
  }
  reset(seed = this.seed): void {
    this.seed = seed;
    this.race = this.rival = null;
    this.skipTo = 0;
    this.told = 1;
    this.sim.reset(seed, this.rules);
    this.app.changed();
  }
  randomize(): void {
    const seed = freshSeed();
    const rng = new Rng(seed);
    this.show({ ...this.rules, gravity: +rng.range(0.04, 0.3).toFixed(2), hills: rng.chance(0.5) ? 0 : rng.int(30), goal: rng.chance(0.75) ? 'far' : 'high' }, seed, 'Random rules', null);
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
    this.race?.sim.setRules(before.rules);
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
      note: CREATURE_PRESETS.find((p) => p.name === this.preset)?.about ?? '',
      meta: this.race ? `Racing ${this.race.names.length} champions · seed ${this.seed}` : `Generation ${fmt(this.sim.generation)} · step ${this.sim.clock} of ${fmt(this.rules.life)} · seed ${this.seed}`,
      rename: this.preset ? undefined : (name: string) => {
        this.keep('rename');
        this.name = name;
        this.app.changed();
      },
    };
  }
  specimen(): Specimen {
    return { mode: 'creatures', name: this.name, seed: this.seed, rules: structuredClone(this.rules), look: looks.custom('creatures') };
  }
  thumbnail(): string {
    return this.dish.thumbnail();
  }
  link(): string {
    return `s=${encodeSpecimen(this.specimen())}`;
  }
}
