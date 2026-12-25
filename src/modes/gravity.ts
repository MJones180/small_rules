import { defaultGravityRules, FAR, GravitySim, GROUND, isStar, PLANET, radiusOf, ROCKET, SCENES, STAR, THROWS, TRIP, type GravityRules, type Scene } from '../sim/gravity';
import { closestPass, forecast, orbitOf, type Forecast, type Orbit } from '../sim/orbit';
import type { Moment } from '../sim/watch';
import { flatAppearance } from '../ui/appearance';
import { LineChart } from '../ui/chart';
import { button, field, presets, section, segmented, slider, tip, toast, toggle } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fill, fmt, h, plural } from '../ui/dom';
import { frameOf, GravityView, type Watching } from '../ui/gravity-view';
import { looks } from '../ui/looks';
import { RuleMode, type RulePreset } from './base';
import type { App, Twin } from './mode';

export const GRAVITY_PRESETS: RulePreset<GravityRules>[] = [
  { group: 'Worlds and stars', name: 'New worlds', seed: 1, about: 'Dust around a young star gathers into planets.', rules: {}, detail: 'Four hundred specks of dust circle a star. Whenever two touch they become one, and the heavier one pulls a little harder on the rest. Within about 15 seconds a dozen or so planets have swept up most of the dust. Then they start to disturb each other, and fewer and larger ones remain.' },
  { group: 'Worlds and stars', name: 'Planets', seed: 3, about: 'Five worlds in steady circles.', rules: { scene: 'planets' }, detail: 'Each planet falls toward the star all the time, but moves sideways just fast enough to keep missing it. Inner ones have to go faster. Throw in a star of your own and see how much a tidy system can take.' },
  { group: 'Worlds and stars', name: 'Figure eight', seed: 1, about: 'Three stars chasing each other along one path.', rules: { scene: 'eight' }, detail: 'Three bodies pulling on each other almost always end in chaos. This is one of the rare exceptions, found by computer in 1993. The three stars must be equal and start just so. Click to add a single moon and see whether the dance survives.' },
  { group: 'Worlds and stars', name: 'Two suns', seed: 1, about: 'Dust circling a pair of stars.', rules: { scene: 'suns', count: 400 }, detail: 'Two equal stars circle each other. Dust far away feels them as one, and can still build planets. Dust that comes close is stirred up, and either falls in or is flung out of the dish for good.' },
  { group: 'Worlds and stars', name: 'Galaxies', seed: 1, about: 'Two swirls pass through each other.', rules: { scene: 'galaxies', count: 500, merge: false }, detail: 'Each swirl is a heavy center with 250 light bodies around it. Nothing collides here, just as stars in real galaxies almost never do. The pull alone draws the swirls out into long tails and bridges, and throws many bodies clear.' },
  { group: 'Worlds and stars', name: 'Collapse', seed: 1, about: 'A slowly turning cloud falls in on itself.', rules: { scene: 'cloud', count: 400 }, detail: 'There is no star to begin with, only an even cloud. Any spot that is slightly crowded pulls in more, so the cloud breaks into clumps, and the clumps swallow each other. Turn Starting speed down to 0% and it all falls into a single star.' },
  { group: 'How orbits work', name: 'Ellipse', seed: 1, about: 'A planet that speeds up and slows down as it goes.', rules: { scene: 'ellipse' }, detail: 'Most orbits are ellipses: ovals with the star off to one side. The planet falls toward the star and speeds up, swings past, then climbs away and slows down. Every shaded slice takes the same time to cross and has the same area. Johannes Kepler worked that out in 1609, almost 80 years before Newton explained why.' },
  { group: 'How orbits work', name: 'Eight speeds', seed: 1, about: 'The same throw from the same place, at eight speeds.', rules: { scene: 'speeds' }, detail: 'Eight probes leave one spot, all heading right. The third moves at exactly the speed for a circle. Slower ones dip toward the star, and faster ones swing farther out before coming back. The last two leave at more than 1.41 times the circle speed. That is escape speed, and they never return.' },
  { group: 'How orbits work', name: 'Launch', seed: 1, about: 'Get a rocket from the ground into orbit.', rules: { scene: 'launch' }, detail: 'Getting high is the easy part. Go straight up and you come straight back down. To stay up, you have to move sideways so fast that the ground curves away as you fall, which is why real rockets start tipping over soon after liftoff. Choose how far yours tips, launch it, and fire the engine once more at the top. The paths of your last few tries stay on screen to compare. There is no air here. On Earth, rockets also climb first to get above the thick air.' },
  { group: 'How orbits work', name: 'Change orbits', seed: 1, about: 'Fly a ship to a higher orbit with two short burns.', rules: { scene: 'transfer' }, detail: 'You cannot steer straight at a higher orbit. Speeding up raises the far side of your path instead. So speed up once to reach the dashed ring, coast half way around, then speed up again to stay there. Real missions to Mars use the same two burns, called a Hohmann transfer. Use the Engine buttons: the instructions follow along as you fly.' },
  { group: 'How orbits work', name: 'Catch up', seed: 1, about: 'A station is ahead of you. Reach it by slowing down.', rules: { scene: 'meet' }, detail: 'Your ship and a station share one orbit, and the station is ahead. Speeding up is the obvious thing to do, and it is wrong: it lifts you into a longer path, so you fall behind. Slow down instead. You drop onto a shorter inside track, gain on the station, and meet it a lap later. The Gemini astronauts learned this the hard way in 1965.' },
  { group: 'How orbits work', name: 'Slingshot', seed: 1, about: 'Probes steal speed from a passing giant.', rules: { scene: 'slingshot' }, detail: 'Two dozen probes fly out to meet a giant planet, each arriving at a slightly different moment. Those that pass behind it are dragged along and gain speed, some enough to leave the star for good. Those that pass in front lose speed and drop back. A few crash. The Voyager probes used this trick to leave the solar system.' },
  { group: 'How orbits work', name: 'Eight moons', seed: 1, about: 'How far from its planet can a moon stay?', rules: { scene: 'moons' }, detail: 'Eight moons circle a giant planet, which circles a star. Each starts at the right speed for its distance. Close to the planet, its pull wins. Farther out, the star tugs harder on one side of the orbit than on the other, and the moon soon comes loose. Set Watch from to Still to see where they go.' },
  { group: 'How orbits work', name: 'Trojans', seed: 1, about: 'Two safe places on a planet’s own path.', rules: { scene: 'trojans', count: 200 }, detail: 'Dust is spread all along the path of a planet, and the view turns with the planet so that both stand still. Close passes by the planet slowly clear the path, except in two places: a sixth of the way around, ahead and behind. These are two of the five Lagrange points. Jupiter has thousands of asteroids in its pair, called Trojans. Speed time up to 4× and give it half a minute.' },
  { group: 'How orbits work', name: 'Moon trip', seed: 1, about: 'Leave at the right moment, coast, and brake.', rules: { scene: 'moon' }, detail: 'Everything from the other flights in one trip. The Moon keeps moving, so you aim for where it will be and not where it is, and you have to leave at the right moment. When you get there you are going too fast to stay, so you brake. If you do not, the Moon swings you around and throws you back toward home. Apollo 13 used a path like that to get its crew back in 1970. Distances and sizes here are squeezed to fit: the real Moon is 30 Earths away.' },
  { group: 'How orbits work', name: 'Turning ellipse', seed: 1, about: 'An orbit that never quite closes.', rules: { scene: 'rosette', fade: 2.1 }, detail: 'Here gravity fades slightly faster with distance than ours does. The planet still swings in and out, but the whole oval turns by about 21° on every lap and draws a flower. Speed time up to 4× to see it bloom. Mercury’s orbit turns too, far more slowly. Pulls from other planets explain most of it. The rest puzzled astronomers for decades, until Einstein’s theory of gravity in 1915. Set Fades with distance to 2 to make the oval stand still.' },
];
const SCENE_NAMES: Record<Scene, string> = { disc: 'Star and dust', planets: 'Star and planets', eight: 'Figure eight', suns: 'Two suns', galaxies: 'Two galaxies', cloud: 'Cloud', ellipse: 'One planet, long orbit', speeds: 'Eight speeds', transfer: 'Ship and target', slingshot: 'Probes and giant', moons: 'Planet with moons', trojans: 'Shared path', meet: 'Ship and station', rosette: 'Turning orbit', launch: 'Rocket on the ground', moon: 'Ship, planet and Moon' };
/** Scenes with no dust to count. */
const NO_DUST: Scene[] = ['planets', 'eight', 'ellipse', 'speeds', 'transfer', 'slingshot', 'moons', 'meet', 'rosette', 'launch', 'moon'];
/** Scenes with a ship to fly. */
export const FLIGHTS: Scene[] = ['transfer', 'meet', 'launch', 'moon'];
/** What to follow when a scene opens, by body number, and from where. */
const OPENING: Partial<Record<Scene, { subject: number; watching?: Watching; times?: boolean; long?: boolean }>> = {
  planets: { subject: 3 }, ellipse: { subject: 1, times: true }, speeds: { subject: 3 }, transfer: { subject: 1 }, slingshot: { subject: 6 }, moons: { subject: 2, watching: 'ride' }, trojans: { subject: 1, watching: 'turn' }, meet: { subject: 1 }, rosette: { subject: 1, long: true }, launch: { subject: 1, long: true }, moon: { subject: 1 },
};
/** How close to the ring counts as being on it. */
const NEAR_ENOUGH = 8;
/** How close to the station, in distance and in speed, counts as having met it. */
const BESIDE = 15;
const MATCHED = 0.045;
/** An orbit this far above the ground is safe. */
const CLEAR = GROUND + 6;
/** How many earlier flights stay on screen. */
const TRIES = 4;
/** A pass this close to the Moon is close enough to brake into orbit, and an orbit within this distance of it will last. */
const PASS = 16;
const HELD = 20;
/** Beyond this, the Moon has lost it again. The planet's pull makes such an orbit wobble, so this leaves some room. */
const GONE = 50;
/** Its surface as drawn. */
const MOON = radiusOf(TRIP.moon);
const shapeName = (o: Orbit): string => (o.stretch < 0.03 ? 'Circle' : o.stretch < 0.2 ? 'Nearly a circle' : o.stretch < 0.7 ? 'Ellipse' : o.farthest < Infinity ? 'Long ellipse' : 'Open, never returns');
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
  protected dish = new Dish('Space', 'Arrow keys move a cursor. When adding, Enter picks a spot, arrows then aim, and Enter again lets go. When studying, Enter picks the nearest body.');
  protected sim = new GravitySim(1, defaultGravityRules());
  private view = new GravityView();
  private size: number = 20;
  private tool: 'add' | 'study' = 'add';
  /** Number of the body being studied. */
  private subject: number | null = null;
  private watching: Watching = 'still';
  private path = true;
  private times = false;
  private opened: Scene | null = null;
  private arrived = false;
  /** Time stands still at the far side of the transfer, so that the second burn needs no quick reactions. */
  private waiting = false;
  private closing = false;
  /** Whether this trip has been past the Moon. */
  private visited = false;
  private course: { key: string; plan: Forecast | null } | null = null;
  /** How far the next rocket tips over, in degrees. */
  private tip = 20;
  /** Where this flight has been, as step, x and y, and the flights before it. */
  private track: [number, number, number][] = [];
  private tries: { tip: number; path: [number, number, number][] }[] = [];
  private syncLaunch: () => void = () => {};
  /** On a phone the main Play button is far from the instructions, so here is another beside them. */
  private resume = button({ icon: 'play', label: 'Play', onClick: () => { this.app.setPlaying(true); this.refreshStudy(); } });
  private speeds: { step: number; speed: number }[] = [];
  private speedChart = new LineChart('Speed of the studied body over time', { height: 80, axis: true, fromZero: true, format: (v) => v.toFixed(1), empty: 'Study an orbit to see its speed here' });
  private facts = { around: h('output', null), shape: h('output', null), distance: h('output', null), nearest: h('output', null), farthest: h('output', null), speed: h('output', null), period: h('output', null) };
  private mission = h('p', { class: 'mission', role: 'status', hidden: true });
  private noOrbit = h('p', { class: 'hint' });
  private factList = h('div', { class: 'orbit-facts' });
  private burns: HTMLButtonElement[] = [];
  /** The flight controls again, on the dish itself, so that nobody has to look away from the ship. */
  private flightFacts = h('p', { class: 'hint', hidden: true });
  private hudText = h('p', null);
  private hudFacts = h('p', { class: 'hud-facts' });
  private hud = h('div', { class: 'hud', hidden: true, role: 'group', 'aria-label': 'Fly the ship' });
  private syncStudy: () => void = () => {};
  private aim: { x: number; y: number; tx: number; ty: number } | null = null;
  private samples: { step: number; bodies: number }[] = [];
  private chart = new LineChart('Bodies over time', { height: 90, axis: true, format: (v) => fmt(Math.round(v)) });
  private counts = { bodies: h('output', null), planets: h('output', null), merges: h('output', null), lost: h('output', null) };

  constructor(app: App) {
    super(app, GRAVITY_PRESETS, defaultGravityRules);
    this.stage = this.dish.el;
    this.dish.onPress = (p) => {
      if ((this.tool === 'study') !== p.alt) this.pick(p.x, p.y);
      else this.aim = { x: p.x, y: p.y, tx: p.x, ty: p.y };
    };
    this.dish.onDrag = (p) => this.aim && Object.assign(this.aim, { tx: p.x, ty: p.y });
    this.dish.onRelease = () => this.launch();
    this.dish.onResize = () => this.view.clear();
    looks.on('gravity', () => this.view.clear());
    this.panel = this.buildPanel();
    this.sync();
  }

  protected start(seed: number, rules: GravityRules): void {
    this.seed = seed;
    // Time was stopped by the flight, not by the player.
    if (this.waiting) this.app.setPlaying(true);
    this.sim.reset(seed, rules);
    this.begun();
  }
  private begun(): void {
    this.samples = [];
    this.speeds = [];
    this.aim = null;
    this.arrived = this.waiting = this.closing = this.visited = false;
    this.course = null;
    const { scene } = this.rules;
    // The view moves in on the Moon at the end of a trip, so move back out for the next one.
    if (scene === 'moon') this.watching = 'still';
    if (scene !== this.opened) this.tries = [];
    else if (this.track.length > 5) {
      const tip = this.flownTip;
      this.tries = [...this.tries.filter((t) => t.tip !== tip), { tip, path: this.track }].slice(-TRIES);
    }
    this.track = [];
    if (scene !== this.opened) {
      const o = OPENING[scene];
      this.opened = scene;
      this.subject = o?.subject ?? null;
      this.watching = o?.watching ?? 'still';
      this.times = o?.times ?? false;
      this.view.long = o?.long ?? false;
      this.tool = o ? 'study' : 'add';
    }
    this.syncStudy();
    this.told = { planets: this.sim.stats().planets!, merges: 0, lost: 0, at: 0 };
    this.view.clear();
  }
  protected randomRules(pick: (lo: number, hi: number) => number): Partial<GravityRules> {
    // The orbit scenes are set up to show one thing, which random rules would only blur.
    const scene = SCENES[Math.floor(pick(0, 6))] ?? 'disc';
    return { scene, count: Math.round(pick(10, 50)) * 10, pull: +pick(0.5, 1.8).toFixed(1), fade: Math.random() < 0.6 ? 2 : +pick(1.4, 2.6).toFixed(1), spin: +pick(0.7, 1.25).toFixed(2), gas: Math.random() < 0.7 ? 0 : +pick(0.05, 0.4).toFixed(2), merge: scene !== 'galaxies' };
  }

  /** What a press and drag asks for. A click asks for a circle around whatever pulls hardest there. */
  private aimed(): { x: number; y: number; vx: number; vy: number } {
    const { x, y, tx, ty } = this.aim!;
    const frame = frameOf(this.sim, this.watching);
    const [px, py] = frame.from(x, y);
    if (Math.hypot(tx - x, ty - y) < CLICK) return { x: px, y: py, ...this.sim.circling(px, py) };
    const [dx, dy] = frame.spin(tx - x, ty - y);
    return { x: px, y: py, vx: dx * THROW * frame.zoom + frame.vx, vy: dy * THROW * frame.zoom + frame.vy };
  }
  /** Study whatever is nearest to a press. */
  private pick(x: number, y: number): void {
    const { sim } = this;
    const frame = frameOf(sim, this.watching);
    let best = -1;
    let least = 40;
    for (let i = 0; i < sim.n; i++) {
      const [px, py] = frame.to(sim.x[i]!, sim.y[i]!);
      const d = Math.hypot(px - x, py - y);
      if (d < least && i !== sim.heaviest()) [best, least] = [i, d];
    }
    if (best < 0) return toast('Nothing there to study. Click closer to a planet, a moon, or a speck.');
    this.subject = sim.id[best]!;
    this.speeds = [];
    this.syncStudy();
  }
  private burn(share: number): void {
    // The ship is what these fly, even if someone has clicked on the planet since.
    if (FLIGHTS.includes(this.rules.scene)) this.subject = 1;
    const i = this.subject === null ? -1 : this.sim.find(this.subject);
    if (i >= 0) this.sim.burn(i, share);
    this.refreshStudy();
  }
  private flownTip = 0;
  /** Send the rocket up, or put a new one on the ground if this one has already gone. */
  private liftOff(): void {
    if (this.sim.flown >= 0 || this.sim.find(1) < 0) this.reset();
    else {
      this.subject = 1;
      this.flownTip = this.tip;
      this.sim.liftOff((this.tip * Math.PI) / 180);
      this.app.setPlaying(true);
    }
    this.refreshStudy();
  }
  private launch(): void {
    if (!this.aim) return;
    const { x, y, vx, vy } = this.aimed();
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
    const scene = h('select', { 'aria-label': 'Start with', onchange: () => this.change({ scene: SCENES[scene.selectedIndex]! }, 'scene') }, SCENES.map((s) => h('option', { value: s }, SCENE_NAMES[s])));
    const beginning = [
      num('spin', { label: 'Starting speed', min: 0, max: 1.4, step: 0.05, format: (v) => `${Math.round(v * 100)}%`, hint: '100% is just right for a circle. Starts over.' }),
      num('count', { label: 'Dust', min: 20, max: 500, step: 10, format: fmt, hint: 'How many specks there are. Starts over.' }),
    ];
    const size = segmented<number>({ label: 'Add a', options: SIZES, value: this.size, onChange: (v) => (this.size = v) });
    size.el.classList.add('wide');
    const tool = segmented<'add' | 'study'>({ label: 'Clicking in the dish', options: [{ value: 'add', label: 'Add a body' }, { value: 'study', label: 'Study an orbit' }], value: this.tool, onChange: (v) => { this.tool = v; this.syncStudy(); } });
    tool.el.classList.add('wide');
    const watch = segmented<Watching>({ label: 'Watch from', options: [{ value: 'still', label: 'Still' }, { value: 'ride', label: 'Close up' }, { value: 'turn', label: 'Turning' }], value: 'still', onChange: (v) => (this.watching = v) });
    watch.el.classList.add('wide');
    const path = toggle({ label: 'Draw its path', value: true, hint: 'Where it would go if only it and the body it circles existed. The arrow shows its speed and direction.', onChange: (v) => (this.path = v) });
    const times = toggle({ label: 'Shade equal times', value: false, hint: 'Cuts the path into 12 slices that take equally long to cross', onChange: (v) => (this.times = v) });
    const long = toggle({ label: 'Long trails', value: false, hint: 'Lets old paths show for much longer', onChange: (v) => (this.view.long = v) });
    const engine = () => [-0.05, -0.01, 0.01, 0.05].map((share) => {
      const text = `${share > 0 ? '+' : '−'}${Math.abs(share * 100)}%`;
      return h('button', { type: 'button', class: 'btn', 'aria-label': `${share > 0 ? 'Speed up' : 'Slow down'} by ${Math.abs(share * 100)}%`, onclick: () => this.burn(share) }, text);
    });
    const [here, there] = [engine(), engine()];
    this.burns = [...here, ...there];
    // Before liftoff there is an angle to choose, and only then an engine to steer with.
    const lean = slider({ label: 'Tip over by', min: 0, max: 90, step: 5, value: this.tip, format: (v) => (v === 0 ? 'Straight up' : v === 90 ? '90°, flat' : `${v}°`), hint: 'How far the rocket leans from straight up while its engine runs', onInput: (v) => setTip(v) });
    const go = [0, 1].map(() => h('button', { type: 'button', class: 'btn', onclick: () => this.liftOff() }));
    const tipText = h('span', { class: 'tip-now' });
    const setTip = (v: number) => {
      this.tip = Math.max(0, Math.min(90, v));
      lean.set(this.tip);
      tipText.textContent = `${this.tip}°`;
    };
    setTip(this.tip);
    const turn = (by: number) => h('button', { type: 'button', class: 'btn', 'aria-label': by > 0 ? 'Tip over further' : 'Tip over less', onclick: () => setTip(this.tip + by) }, by > 0 ? '+' : '−');
    const hudTip = h('div', { class: 'burns tipping' }, h('span', null, 'Tip over by'), turn(-5), tipText, turn(5));
    const hudBurns = h('div', { class: 'burns' }, there);
    fill(this.hud, this.hudText, this.hudFacts, hudTip, hudBurns, go[1]!);
    const engineField = field('Engine', h('div', { class: 'burns', role: 'group', 'aria-label': 'Engine' }, here), 'Speeds up or slows down the body you are studying, without turning it. This works while paused.');
    this.syncLaunch = () => {
      const launching = this.rules.scene === 'launch';
      const waiting = launching && this.sim.flown < 0 && this.sim.find(1) >= 0;
      lean.el.hidden = hudTip.hidden = !waiting;
      engineField.hidden = hudBurns.hidden = waiting || (launching && this.sim.find(1) < 0);
      for (const b of go) {
        b.hidden = !launching;
        b.classList.toggle('primary', waiting);
        const text = waiting ? 'Launch' : 'Try another launch';
        if (b.textContent !== text) b.textContent = text;
      }
    };
    this.dish.overlay.append(this.hud);
    const adding = h('div', { class: 'explained' }, size.el, tip('Click to put it in orbit, or drag to throw it. The dotted line shows roughly where it will go. What you add is not saved or shared with the dish.'));
    this.syncStudy = () => {
      tool.set(this.tool);
      watch.set(this.watching);
      times.set(this.times);
      long.set(this.view.long);
      adding.hidden = this.tool !== 'add';
      this.refreshStudy();
    };
    const trails = toggle({ label: 'Leave trails', value: true, hint: 'Shows where each body has just been', onChange: (v) => looks.change('gravity', { trails: v }) });
    this.sync = () => {
      const { rules } = this;
      picker.set(this.preset, this.name);
      for (const s of [...law, ...beginning]) s.set(rules[s.key]);
      merge.set(rules.merge);
      scene.selectedIndex = SCENES.indexOf(rules.scene);
      // These scenes are a handful of large bodies.
      beginning[1]!.el.hidden = NO_DUST.includes(rules.scene);
      this.dish.setWorld(rules.width, rules.height);
      if (this.sim.steps === 0) this.begun();
      this.app.changed();
    };
    const count = (label: string, out: HTMLElement) => h('div', { class: 'metric' }, h('span', null, label), out);
    fill(this.factList, count('Going around', this.facts.around), count('Shape', this.facts.shape), count('Distance now', this.facts.distance), count('Nearest', this.facts.nearest), count('Farthest', this.facts.farthest), count('Speed now', this.facts.speed), count('One trip takes', this.facts.period), tip('Distances are in pixels. The whole view is 680 wide and 420 high.'));
    return h('div', { class: 'panel-inner' },
      section('Scenes', picker.el),
      section('When you click in the dish', tool.el, adding),
      section('Orbit', this.mission, this.flightFacts, this.noOrbit,
        lean.el, engineField, h('div', { class: 'row' }, this.resume, go[0]!),
        this.factList,
        path.el, times.el, long.el, field('Watch from', watch.el, 'Close up follows the largest planet. Turning goes around with it, so the planet and star both stand still.'),
        h('p', { class: 'hint' }, 'Its speed over time, as seen from the heaviest body'), this.speedChart.el),
      section('The law of gravity', law.map((s) => s.el), merge.el),
      section('The beginning', field('Start with', scene, 'Changes only the bodies. The Scenes section sets everything at once.'), beginning.map((s) => s.el), h('div', { class: 'row' }, button({ icon: 'reset', label: 'Start over', onClick: () => this.reset() }))),
      section('Head count', count('Bodies', this.counts.bodies), count('Planets', this.counts.planets), count('Mergers', this.counts.merges), count('Flung away', this.counts.lost), this.chart.el, tip(`A planet here is anything with the mass of ${PLANET} specks of dust or more that is too light to be a star.`)),
      flatAppearance('gravity', { sizeLabel: 'Body size', colors: [{ key: 'dust', label: 'Dust' }, { key: 'planet', label: 'Planets' }, { key: 'star', label: 'Stars' }, { key: 'background', label: 'Sky' }], extra: [trails.el, tip('Color shows mass, from dust through planets to stars.')], onSync: () => trails.set(looks.get('gravity').trails) }),
    );
  }

  override step(): void {
    const before = this.climb();
    const gap = this.gap();
    const lead = this.lead();
    const away = this.moonAway();
    this.sim.step();
    this.waiting = false;
    if (gap) {
      const now = this.gap();
      const closing = !!now && now.far < gap.far;
      // As near as it will get this time around.
      if (this.closing && !closing && now && now.far < BESIDE && !this.arrived) {
        this.waiting = true;
        this.app.setPlaying(false);
      }
      this.closing = closing;
    }
    if (lead !== null && away !== null) {
      const [now, then] = [this.moonAway(), this.lead()];
      if (this.sim.spent === 0) {
        if (lead > TRIP.lead && then !== null && then <= TRIP.lead) this.hold();
      } else if (now !== null) {
        const closing = now < away;
        if (this.closing && !closing && now < PASS * 2 && !this.held()) {
          this.visited = true;
          this.watching = 'ride';
          this.hold();
          this.syncStudy();
        }
        this.closing = closing;
        // Leaving again, so move back out to see where to.
        if (away <= GONE && now > GONE && this.watching === 'ride') {
          this.watching = 'still';
          this.syncStudy();
        }
      }
    }
    if (this.sim.rules.scene === 'launch') {
      const i = this.sim.find(1);
      if (i >= 0 && this.sim.flown > 0 && this.sim.steps % 4 === 0 && this.track.length < 500) this.track.push([this.sim.steps, this.sim.x[i]!, this.sim.y[i]!]);
      // At the top, a little speed goes furthest. One that went straight up has none to build on.
      if (before > 0 && this.climb() <= 0 && !this.sim.firing && !this.arrived && this.sim.tip > 0) {
        this.waiting = true;
        this.app.setPlaying(false);
      }
    } else if (before > 0 && this.climb() <= 0 && !this.arrived) {
      const o = orbitOf(this.sim, this.sim.find(1));
      if (o && Math.abs(o.farthest - FAR) <= NEAR_ENOUGH && o.farthest - o.nearest > NEAR_ENOUGH * 2) {
        this.waiting = true;
        this.app.setPlaying(false);
      }
    }
    if (this.sim.steps % 5 === 0 && this.subject !== null) {
      const [i, star] = [this.sim.find(this.subject), this.sim.heaviest()];
      if (i >= 0) this.speeds.push({ step: this.sim.steps, speed: Math.hypot(this.sim.vx[i]! - this.sim.vx[star]!, this.sim.vy[i]! - this.sim.vy[star]!) });
      if (this.speeds.length > 400) this.speeds.splice(0, 100);
    }
    if (this.sim.steps % 20 === 0) {
      this.samples.push({ step: this.sim.steps, bodies: this.sim.n });
      if (this.samples.length > 400) this.samples = this.samples.filter((_, i) => i % 2 === 0);
    }
  }
  render(): void {
    const frame = frameOf(this.sim, this.watching);
    this.view.draw(this.dish, this.sim, frame);
    if (this.rules.scene === 'transfer') this.view.target(this.dish, this.sim, frame);
    if (this.rules.scene === 'launch') {
      this.view.past(this.dish, this.sim, frame, this.tries);
      const ship = this.sim.find(1);
      if (ship >= 0 && this.sim.firing) this.view.flame(this.dish, this.sim, frame, ship);
    }
    const plan = this.plan();
    if (plan) this.view.ahead(this.dish, this.sim, frame, plan, 2);
    if (this.rules.scene === 'moon' && this.sim.find(2) >= 0 && frame.zoom === 1) this.view.tag(this.dish, this.sim, frame, this.sim.find(2), 'Moon');
    if (this.rules.scene === 'meet' && this.sim.find(2) >= 0) this.view.tag(this.dish, this.sim, frame, this.sim.find(2), 'Station');
    if (this.rules.scene === 'speeds') this.view.names(this.dish, this.sim, frame, new Map(THROWS.map((v, k) => [k + 1, `${Math.round(v * this.rules.spin * 100)}%`])));
    const i = this.subject === null ? -1 : this.sim.find(this.subject);
    // An ellipse only holds its shape in a view that does not turn.
    if (i >= 0) this.view.study(this.dish, this.sim, frame, i, { path: this.path && this.watching !== 'turn' && !this.grounded && !plan, times: this.times });
    if (this.aim) this.drawAim();
    this.dish.drawCursor();
  }
  private drawAim(): void {
    const { ctx, scale } = this.dish;
    const { x, y, tx, ty } = this.aim!;
    const frame = frameOf(this.sim, this.watching);
    const from = this.aimed();
    const look = looks.get('gravity');
    const path = this.sim.path(from.x, from.y, from.vx - frame.vx, from.vy - frame.vy, 420);
    ctx.fillStyle = look.dust;
    ctx.globalAlpha = 0.75;
    for (let i = 0; i < path.length; i += 12) {
      ctx.beginPath();
      const [px, py] = frame.to(path[i]!, path[i + 1]!);
      ctx.arc(px * scale, py * scale, scale, 0, Math.PI * 2);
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
  private hold(): void {
    this.waiting = true;
    this.app.setPlaying(false);
  }
  /** How far ahead of the ship the Moon is, in radians. */
  private lead(): number | null {
    const { sim } = this;
    const [p, i, j] = [sim.find(0), sim.find(1), sim.find(2)];
    if (sim.rules.scene !== 'moon' || p < 0 || i < 0 || j < 0) return null;
    const turn = Math.atan2(sim.y[j]! - sim.y[p]!, sim.x[j]! - sim.x[p]!) - Math.atan2(sim.y[i]! - sim.y[p]!, sim.x[i]! - sim.x[p]!);
    return ((turn % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  }
  private moonAway(): number | null {
    const { sim } = this;
    const [i, j] = [sim.find(1), sim.find(2)];
    return sim.rules.scene !== 'moon' || i < 0 || j < 0 ? null : Math.hypot(sim.x[i]! - sim.x[j]!, sim.y[i]! - sim.y[j]!);
  }
  /** Whether the Moon has hold of the ship, on a path that neither hits it nor strays far. */
  private held(): boolean {
    const { sim } = this;
    const i = sim.find(1);
    const o = sim.rules.scene !== 'moon' || i < 0 ? null : orbitOf(sim, i);
    return !!o && sim.id[o.around] === 2 && o.nearest > MOON + 1 && o.farthest < (this.arrived ? GONE : HELD);
  }
  /** The flight ahead, once the ship has left and until the Moon has it. Kept until something changes. */
  private plan(): Forecast | null {
    const { sim } = this;
    if (sim.rules.scene !== 'moon' || sim.spent === 0 || this.held()) return null;
    const key = `${sim.steps} ${sim.spent} ${sim.n} ${sim.rules.pull} ${sim.rules.gas} ${sim.rules.merge}`;
    if (this.course?.key !== key) this.course = { key, plan: forecast(sim, 1, 2) };
    return this.course.plan;
  }
  /** Where the trip to the Moon stands, in words. */
  private trip(): string {
    const { sim } = this;
    const i = sim.find(1);
    if (sim.find(2) < 0) return 'The Moon is gone. Press Restart to try again.';
    if (i < 0) return this.visited && this.watching === 'still' ? 'The ship came all the way back and hit the planet. Press Restart for another trip.' : 'The ship has crashed. Press Restart, and leave a little more room next time.';
    const o = orbitOf(sim, i);
    if (!o) return 'Set Fades with distance back to 2 to fly this one.';
    if (sim.spent === 0) {
      return this.waiting
        ? 'Step 1 of 3. The Moon is now 80° ahead, so this is the moment to leave, and time is paused for you. Press +5% about six times, until Closest pass reads under 16. Then press Play.'
        : 'You are circling the planet. Wait for the right moment to leave. Time will pause when it comes.';
    }
    if (this.held()) {
      if (!this.arrived) this.app.chime('win');
      this.arrived = true;
      return 'You made it. The ship is in orbit around the Moon.';
    }
    if (this.arrived) return 'You reached the Moon, and have now left it again. Press Restart to fly another trip.';
    if (this.waiting && this.visited) return `Step 3 of 3. This is as close as you get, and time is paused for you. Slow down until Farthest reads under ${HELD}, or press Play without braking and see where the Moon throws you.`;
    const plan = this.plan();
    if (!plan) return 'Too many bodies are in the way to plan the flight. Press Restart to clear them.';
    if (plan.least <= MOON + 1) return 'This path runs into the Moon. Change your speed a little, so that you just miss it.';
    if (plan.least < PASS) return this.visited ? 'You are coming back for another pass. Time will pause when you are closest.' : 'Step 2 of 3. Good. Now coast. The Moon will be there when you are. Time will pause when you are closest.';
    if (this.visited) return o.nearest < TRIP.from * 1.5 && o.farthest < Infinity ? 'You did not brake enough to stay, so the Moon has swung you around and back toward the planet. Press Restart for another trip.' : 'You did not brake enough to stay, so the Moon has flung you away. Press Restart for another trip.';
    return o.farthest < TRIP.far - 20 ? 'Your path does not reach the Moon yet. Keep speeding up.' : `You will miss the Moon by ${Math.round(plan.least)} px. Try a little more or less speed, or press Restart to wait for a better moment.`;
  }
  /** Whether the rocket is still standing on the ground. */
  private get grounded(): boolean {
    return this.sim.rules.scene === 'launch' && this.sim.flown < 0 && this.subject === 1;
  }
  /** Where the launch stands, in words. */
  private ascent(): string {
    const { sim } = this;
    const i = sim.find(1);
    if (i < 0) return this.track.length * 4 <= ROCKET.burn + 4 ? 'The rocket hit the ground. It leaned over so far that its engine could not hold it up.' : 'The rocket fell back to the ground. It went high, but had too little sideways speed to stay up.';
    if (sim.flown < 0) return 'Step 1 of 2. Choose how far the rocket tips over as it climbs, then launch.';
    const o = orbitOf(sim, i);
    if (!o) return 'Set Fades with distance back to 2 to fly this one.';
    if (sim.firing) return 'The engine is running. The white line is the path the rocket would follow if it stopped now.';
    if (o.farthest === Infinity) return 'Too fast. The rocket is leaving the planet for good unless you slow down now.';
    if (o.nearest >= CLEAR) {
      if (!this.arrived) this.app.chime('win');
      this.arrived = true;
      const share = Math.round((sim.spent / (ROCKET.push * ROCKET.burn)) * 100);
      return `You are in orbit. Your extra burns used ${share}% as much fuel as the launch did. Can you get there with less?`;
    }
    this.arrived = false;
    if (sim.tip === 0) return 'Straight up means straight back down. There is no sideways speed to keep it from falling.';
    if (this.waiting) return 'Step 2 of 2. This is the top, and time is paused for you. Speed up until the whole path clears the ground, then press Play.';
    return this.climb() > 0 ? 'The engine is off and the rocket is coasting. Its path still runs into the ground. Time will pause at the top.' : 'It is falling, and its path runs into the ground. Speed up, quickly.';
  }
  /** How fast the ship is moving away from the star. 0 when there is no ship to fly. */
  private climb(): number {
    const { sim } = this;
    if (sim.rules.scene !== 'transfer' && sim.rules.scene !== 'launch') return 0;
    const [i, star] = [sim.find(1), sim.heaviest()];
    if (i < 0) return 0;
    return (sim.x[i]! - sim.x[star]!) * (sim.vx[i]! - sim.vx[star]!) + (sim.y[i]! - sim.y[star]!) * (sim.vy[i]! - sim.vy[star]!);
  }
  /** Distance and difference in speed between the ship and the station. */
  private gap(): { far: number; speed: number } | null {
    const { sim } = this;
    if (sim.rules.scene !== 'meet') return null;
    const [i, j] = [sim.find(1), sim.find(2)];
    return i < 0 || j < 0 ? null : { far: Math.hypot(sim.x[i]! - sim.x[j]!, sim.y[i]! - sim.y[j]!), speed: Math.hypot(sim.vx[i]! - sim.vx[j]!, sim.vy[i]! - sim.vy[j]!) };
  }
  /** Where the meeting with the station stands, in words. */
  private meeting(): string {
    const { sim } = this;
    const gap = this.gap();
    if (!gap) return 'The ship is lost. Press Restart to try again.';
    const [ship, station] = [orbitOf(sim, sim.find(1)), orbitOf(sim, sim.find(2))];
    if (!ship || !station) return 'Set Fades with distance back to 2 to fly this one.';
    if (gap.far < BESIDE && gap.speed < MATCHED) {
      if (!this.arrived) this.app.chime('win');
      this.arrived = true;
    }
    if (this.arrived) return 'You made it. The ship and the station now travel side by side.';
    if (this.waiting) return 'Step 2 of 2. You are beside the station, but moving slower, and time is paused for you. Speed up by as much as you slowed down, to stay with it.';
    if (ship.period > station.period * 1.002) return 'Now a lap takes you longer than the station, so it is pulling away. Slow down to take a shorter path.';
    const pass = closestPass(sim, sim.find(1), sim.find(2));
    if (pass !== null && pass < 10) return 'Good. Now let the ship coast for a lap. Time will pause when you are beside the station.';
    return 'Step 1 of 2. The station is ahead. Slow down, 1% at a time, until Closest next lap reads under 10.';
  }
  /** Where the flight to the ring stands, in words. */
  private flight(o: Orbit | null): string {
    const planet = this.sim.find(2);
    if (this.sim.find(1) < 0) return planet >= 0 && this.sim.mass[planet]! > 8 ? 'You reached the planet itself. That takes good timing as well as the right speed.' : 'The ship is lost. Press Restart to try again.';
    if (!o) return 'Set Fades with distance back to 2 to fly this one.';
    if (o.farthest - o.nearest < NEAR_ENOUGH * 2 && Math.abs(o.farthest - FAR) <= NEAR_ENOUGH && Math.abs(o.nearest - FAR) <= NEAR_ENOUGH) {
      if (!this.arrived) this.app.chime('win');
      this.arrived = true;
      return 'You made it. The ship now circles on the dashed ring. To come back down, slow down twice in the same way.';
    }
    if (this.arrived) return 'You have already made it once. Press Restart to fly it again.';
    if (o.farthest === Infinity) return 'Too fast. The ship is leaving the star for good unless you slow down now.';
    if (o.farthest > FAR + NEAR_ENOUGH) return `Too far. Slow down until Farthest reads about ${FAR}, where the ring is.`;
    if (o.farthest < FAR - NEAR_ENOUGH) return `Step 1 of 2. Speed up until Farthest reads about ${FAR}, so the path just touches the dashed ring.`;
    return this.waiting ? 'Step 2 of 2. The ship is at the far side, and time is paused for you. Speed up until Nearest reads about 150 too, then press Play.' : 'Good. Now let the ship coast. Time will pause when it reaches the far side of its path.';
  }
  private refreshStudy(): void {
    const { sim, facts } = this;
    const i = this.subject === null ? -1 : sim.find(this.subject);
    const o = i < 0 ? null : orbitOf(sim, i);
    const { scene } = this.rules;
    this.mission.hidden = !FLIGHTS.includes(scene);
    if (!this.mission.hidden) {
      const text = scene === 'moon' ? this.trip() : scene === 'launch' ? this.ascent() : scene === 'meet' ? this.meeting() : this.flight(sim.find(1) < 0 ? null : orbitOf(sim, sim.find(1)));
      if (this.mission.textContent !== text) this.mission.textContent = text;
      this.mission.classList.toggle('done', this.arrived);
    }
    this.hud.hidden = this.mission.hidden;
    if (!this.hud.hidden && this.hudText.textContent !== this.mission.textContent) this.hudText.textContent = this.mission.textContent;
    const gap = this.gap();
    const pass = gap && !this.arrived ? closestPass(sim, sim.find(1), sim.find(2)) : null;
    const rocket = scene === 'launch' ? sim.find(1) : -1;
    this.flightFacts.hidden = !gap && rocket < 0 && scene !== 'moon';
    this.syncLaunch();
    this.resume.hidden = this.mission.hidden || this.app.isPlaying() || sim.find(1) < 0 || (scene === 'launch' && sim.flown < 0);
    if (scene === 'moon') {
      const [away, plan, lead] = [this.moonAway(), this.plan(), this.lead()];
      const near = o && sim.id[o.around] === 2 && this.subject === 1;
      this.hudFacts.textContent = this.flightFacts.textContent = away === null || lead === null ? ''
        : near ? `Moon ${Math.round(away)} px away · Farthest ${o.farthest < Infinity ? Math.round(o.farthest) : 'no limit'}`
        : sim.spent === 0 ? `Moon ${Math.round((lead * 180) / Math.PI)}° ahead`
        : `Moon ${Math.round(away)} px away${plan && !this.visited ? ` · Closest pass ${Math.round(plan.least)} px` : ''}`;
    } else if (scene === 'launch') {
      const path = rocket < 0 || sim.flown < 0 ? null : orbitOf(sim, rocket);
      const height = rocket < 0 ? 0 : Math.max(0, Math.hypot(sim.x[rocket]! - sim.x[sim.heaviest()]!, sim.y[rocket]! - sim.y[sim.heaviest()]!) - GROUND - 1);
      this.hudFacts.textContent = this.flightFacts.textContent = rocket < 0 ? '' : `Height ${Math.round(height)} px${path ? ` · Lowest point ${path.nearest < GROUND ? 'underground' : `${Math.round(path.nearest - GROUND)} px up`}` : ''}`;
    } else if (gap) this.hudFacts.textContent = this.flightFacts.textContent = `Station ${Math.round(gap.far)} px away${this.waiting || this.arrived ? ` · Speed difference ${gap.speed.toFixed(2)}` : pass === null ? '' : ` · Closest next lap ${Math.round(pass)} px`}`;
    else this.hudFacts.textContent = o ? `Nearest ${Math.round(o.nearest)} · Farthest ${o.farthest < Infinity ? Math.round(o.farthest) : 'no limit'}` : '';
    for (const b of this.burns) b.disabled = i < 0;
    const grounded = this.grounded;
    this.factList.hidden = !o || grounded;
    this.noOrbit.hidden = !!o || scene === 'launch';
    if (!o || grounded) {
      this.noOrbit.textContent = this.subject === null ? 'Choose Study an orbit above, then click a body in the dish to see its orbit.' : i < 0 ? 'The body you were studying is gone. Click another one.' : this.rules.fade !== 2 ? 'Ellipses only happen when gravity fades with distance at exactly 2. Watch the trail to see what this one does instead.' : 'This body has nothing heavier to go around.';
      return;
    }
    const far = o.farthest < Infinity;
    const heavy = sim.mass[o.around]!;
    facts.around.textContent = scene === 'moon' && sim.id[o.around] === 2 ? 'The Moon' : isStar(heavy) ? 'The star' : heavy >= PLANET ? 'A planet' : 'A speck';
    facts.shape.textContent = shapeName(o);
    facts.distance.textContent = `${Math.round(o.distance)} px`;
    facts.nearest.textContent = `${Math.round(o.nearest)} px`;
    facts.farthest.textContent = far ? `${fmt(Math.round(o.farthest))} px` : 'No limit';
    facts.speed.textContent = `${o.speed.toFixed(2)} px a step`;
    facts.period.textContent = far ? `${(o.period / this.rate).toFixed(1)} s at 1×` : 'Never comes back';
  }
  refresh(): void {
    this.refreshStudy();
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent');
    this.speedChart.set(this.speeds.map((p) => p.step), [{ name: 'Speed', color: accent, values: this.speeds.map((p) => p.speed) }]);
    const s = this.sim.stats();
    for (const k of ['bodies', 'planets', 'merges', 'lost'] as const) this.counts[k].textContent = fmt(s[k]!);
    this.chart.set(this.samples.map((p) => p.step), [{ name: 'Bodies', color: accent, values: this.samples.map((p) => p.bodies) }]);
  }
  override restore(s: never): void {
    super.restore(s);
    this.view.clear();
    this.aim = null;
    this.samples = this.samples.filter((p) => p.step <= this.sim.steps);
    this.speeds = this.speeds.filter((p) => p.step <= this.sim.steps);
    this.track = this.track.filter((p) => p[0] <= this.sim.steps);
    this.waiting = this.arrived = this.closing = false;
    if (this.sim.rules.scene === 'moon') {
      this.visited = false;
      this.watching = 'still';
    }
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
      dish, steps: () => sim.steps, step: () => sim.step(), render: () => view.draw(dish, sim, frameOf(sim, this.watching)),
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
    // In the orbit scenes, what matters happens to probes and ships.
    const probes = NO_DUST.includes(sim.rules.scene) && sim.rules.scene !== 'planets' && sim.rules.scene !== 'eight';
    const pan = Math.min(1, Math.max(0, sim.x[sim.n - 1]! / sim.rules.width));
    if (planets > 0 && !was.planets) return [{ text: 'The first planet has formed.', note: { pitch: 0.8, pan, level: 0.7 } }];
    if (lost > was.lost) return [{ text: probes ? 'One has escaped for good.' : 'Something was flung out, never to return.', note: { pitch: 1, pan, level: 0.4 } }];
    if (merges > was.merges) {
      const text = sim.rules.scene === 'launch' ? 'The rocket has crashed.' : probes ? 'One has crashed.' : planets < was.planets ? 'A world has been swallowed.' : was.merges === 0 ? 'Specks are starting to stick together.' : undefined;
      return [{ text, note: { pitch: isStar(sim.mass[big]!) ? 0.2 : 0.4, pan, level: Math.min(0.6, 0.15 + (merges - was.merges) * 0.05) } }];
    }
    return [];
  }
}
