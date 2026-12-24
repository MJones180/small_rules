import { ground, JOINTS, LINKS } from '../sim/creatures';
import { FIRE_H, FIRE_LEVELS, FIRE_W, FireGame, LAND, type FireLevel } from '../sim/games/fire';
import { HERD_LEVELS, HerdGame, SCARE, type HerdLevel } from '../sim/games/herd';
import { LAMP_LEVELS, LampGame, LIFE_H, LIFE_W, spotIndex, type LampLevel } from '../sim/games/lamps';
import { RACE_LEVELS, RaceGame, RACES, RUNNERS } from '../sim/games/race';
import { SWALLOW_LEVELS, SwallowGame, WIN_SIZE } from '../sim/games/swallow';
import type { Moment } from '../sim/watch';
import type { GamesLook } from '../store/look';
import { button, segmented } from '../ui/controls';
import type { Dish, DishPress } from '../ui/dish';
import { h, inkOn, plural } from '../ui/dom';
import type { IconName } from '../ui/icons';
import { looks } from '../ui/looks';

export interface PlayCard {
  title: string;
  text: string;
  controls: HTMLElement[];
}
/** One attempt at one level. */
export interface Play {
  phase: 'ready' | 'play' | 'won' | 'lost';
  readonly rate: number;
  readonly world: readonly [number, number];
  readonly cursorStep: number;
  readonly steps: number;
  step(): void;
  draw(dish: Dish, look: GamesLook): void;
  hover?(p: { x: number; y: number }): void;
  press?(p: DishPress): void;
  drag?(p: DishPress): void;
  meta(): string;
  /** 1 to 3, read once the level is won. */
  stars(): number;
  verdict(): string;
  /** Shown over the dish while waiting for the player. */
  card?(): PlayCard | null;
  /** Buttons for the panel. */
  tools?: HTMLElement;
  notes: Moment[];
  /** After a win: what the maker of a level has shown to be possible. */
  proof?(): object;
}
/** What a game may ask of the screen it runs on. */
export interface Host {
  begin(): void;
  changed(): void;
}
export interface GameInfo {
  id: string;
  name: string;
  icon: IconName;
  line: string;
  how: string[];
  stars: string;
  idea: string;
  levels: { name: string }[];
  create(level: number, seed: number, host: Host): Play;
  /** Play a level someone made. Only for games with an editor. */
  make?(level: never, seed: number, host: Host): Play;
}

/** Rounded up first, so 59.5 seconds reads 1:00 and not 0:60. */
const time = (left: number) => {
  const s = Math.ceil(left);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const note = (pitch: number, pan: number, level = 0.6): Moment => ({ note: { pitch, pan, level } });
const start = (host: Host, label = 'Start') => button({ icon: 'play', label, kind: 'primary', onClick: () => host.begin() });

function clear(dish: Dish, look: GamesLook): CanvasRenderingContext2D {
  const { ctx, canvas } = dish;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = look.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dish.scale, 0, 0, dish.scale, 0, 0);
  return ctx;
}
/** Time left, along the top edge. */
function timeBar(ctx: CanvasRenderingContext2D, look: GamesLook, share: number): void {
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = share < 0.2 ? look.danger : look.goal;
  ctx.fillRect(0, 0, 680 * share, 4);
  ctx.globalAlpha = 1;
}
const disc = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
};

// Sheepdog --------------------------------------------------------------------

class HerdPlay implements Play {
  phase: Play['phase'] = 'ready';
  readonly rate = 60;
  readonly world = [680, 420] as const;
  readonly cursorStep = 20;
  notes: Moment[] = [];
  private g: HerdGame;
  private before = 0;
  constructor(level: HerdLevel, seed: number, private host: Host) {
    this.g = new HerdGame(level, seed);
  }
  get steps() {
    return this.g.steps;
  }
  step(): void {
    const { g } = this;
    g.step();
    if (g.penned > this.before) this.notes.push(note(0.3 + (0.7 * g.penned) / g.n, 0.8));
    this.before = g.penned;
    if (g.won) this.phase = 'won';
    else if (g.left <= 0) this.phase = 'lost';
  }
  hover(p: { x: number; y: number }): void {
    this.g.dog.tx = p.x;
    this.g.dog.ty = p.y;
  }
  proof = () => ({ par: Math.ceil((this.g.steps / 60) * 1.2) });
  meta = () => `${this.g.penned} of ${this.g.n} in the pen · ${time(this.g.left)}`;
  stars = () => (this.g.steps / 60 <= this.g.level.par ? 3 : this.g.steps / 60 <= this.g.level.par * 1.7 ? 2 : 1);
  verdict = () => (this.phase === 'won' ? `All ${this.g.n} sheep home in ${Math.ceil(this.g.steps / 60)} seconds. Three stars takes ${this.g.level.par}.` : `Time ran out with ${this.g.penned} of ${this.g.n} in the pen. Get behind the flock and walk, don’t charge.`);
  card = () => ({ title: 'Bring them home', text: 'Move the pointer and the dog follows. Sheep walk away from it, so get behind them and push toward the green pen.', controls: [start(this.host)] });
  draw(dish: Dish, look: GamesLook): void {
    const { g } = this;
    const ctx = clear(dish, look);
    const { pen } = g.level;
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = look.goal;
    ctx.fillRect(pen.x, pen.y, pen.w, pen.h);
    ctx.globalAlpha = 1;
    ctx.lineCap = 'round';
    g.fences.forEach(([x1, y1, x2, y2], i) => {
      ctx.strokeStyle = i < g.level.fences.length ? look.others : look.goal;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    });
    ctx.strokeStyle = look.you;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.25;
    disc(ctx, g.dog.x, g.dog.y, SCARE);
    ctx.stroke();
    ctx.globalAlpha = 1;
    for (let i = 0; i < g.n; i++) {
      const v = Math.hypot(g.vx[i]!, g.vy[i]!) || 1;
      ctx.fillStyle = look.others;
      disc(ctx, g.x[i]!, g.y[i]!, 6.5);
      ctx.fill();
      ctx.fillStyle = g.inPen(i) ? look.goal : look.background;
      disc(ctx, g.x[i]! + (g.vx[i]! / v) * 4, g.y[i]! + (g.vy[i]! / v) * 4, 2.6);
      ctx.fill();
    }
    const { x, y, angle } = g.dog;
    ctx.fillStyle = look.you;
    ctx.beginPath();
    for (const [k, r] of [[0, 13], [2.5, 9], [Math.PI, 4], [-2.5, 9]] as const) ctx.lineTo(x + Math.cos(angle + k) * r, y + Math.sin(angle + k) * r);
    ctx.fill();
    timeBar(ctx, look, g.left / g.level.seconds);
  }
}

// Firebreak -------------------------------------------------------------------

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const blend = (a: string, b: string, t: number) => rgb(a).map((v, i) => v * (1 - t) + rgb(b)[i]! * t);

class FirePlay implements Play {
  phase: Play['phase'] = 'ready';
  readonly rate = 30;
  readonly world = [FIRE_W, FIRE_H] as const;
  readonly cursorStep = 2;
  notes: Moment[] = [];
  private g: FireGame;
  private at: { x: number; y: number } | null = null;
  private image = h('canvas', { width: FIRE_W, height: FIRE_H });
  private pixels = this.image.getContext('2d')!;
  private data = this.pixels.createImageData(FIRE_W, FIRE_H);
  private safe: number;
  tools: HTMLElement;
  constructor(level: FireLevel, host: Host) {
    this.g = new FireGame(level);
    this.safe = this.g.level.houses.length;
    const light = button({ icon: 'boom', label: 'Light the fire', kind: 'primary', onClick: () => {
      light.disabled = true;
      this.g.light();
      host.begin();
    } });
    this.tools = h('div', { class: 'row' }, light);
  }
  get steps() {
    return this.g.steps;
  }
  step(): void {
    this.g.step();
    const saved = this.g.saved();
    if (saved < this.safe) this.notes.push({ text: 'A house has burned down.', ...note(0.1, 0.5) });
    this.safe = saved;
    if (this.g.out) this.phase = saved * 2 >= this.g.level.houses.length ? 'won' : 'lost';
  }
  press(p: DishPress): void {
    this.at = p;
    this.g.dig(p.x, p.y);
  }
  drag(p: DishPress): void {
    if (this.at) this.g.digLine(this.at.x, this.at.y, p.x, p.y);
    this.at = p;
  }
  meta = () => `${this.g.level.budget - this.g.used} of ${this.g.level.budget} digging left · ${this.g.saved()} of ${this.g.level.houses.length} houses standing`;
  stars = () => {
    const share = this.g.saved() / this.g.level.houses.length;
    return share === 1 ? 3 : share >= 0.75 ? 2 : 1;
  };
  verdict = () => {
    const [saved, all] = [this.g.saved(), this.g.level.houses.length];
    return this.phase === 'won' ? (saved === all ? 'Every house is still standing.' : `You saved ${saved} of ${all} houses. Save them all for three stars.`) : `Only ${saved} of ${all} houses survived. You need at least half. Bare ground cannot burn, so close every gap.`;
  };
  draw(dish: Dish, look: GamesLook): void {
    const { g, data } = this;
    const { background: bg } = look;
    const tones = [blend(bg, look.others, 0.42), blend(bg, look.goal, 0.38), blend(bg, look.goal, 0.75), rgb(look.you), rgb('#2f86c9'), rgb(look.danger), blend(bg, look.others, 0.1)];
    for (let i = 0; i < g.land.length; i++) {
      const c = tones[g.land[i]!]!;
      // Flames flicker, and the land has a little grain.
      const k = g.land[i] === LAND.burning ? 0.75 + 0.5 * (((i * 7 + g.steps * 3) % 11) / 11) : 0.94 + 0.12 * (((i * 31) % 17) / 17);
      for (let n = 0; n < 3; n++) data.data[i * 4 + n] = c[n]! * k;
      data.data[i * 4 + 3] = 255;
    }
    this.pixels.putImageData(data, 0, 0);
    const ctx = clear(dish, look);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.image, 0, 0);
    const mark = (x: number, y: number, r: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.6;
      disc(ctx, x, y, r);
      ctx.stroke();
    };
    if (!g.lit) for (const [x, y] of g.level.sparks) mark(x + 0.5, y + 0.5, 3.4 + Math.sin(performance.now() / 250) * 0.8, look.danger);
    if (!g.lit) for (const [x, y] of g.level.sparks) {
      ctx.fillStyle = look.danger;
      disc(ctx, x + 0.5, y + 0.5, 1.5);
      ctx.fill();
    }
    // Wind arrow, in the lower left corner.
    const [wx, wy] = g.level.wind;
    const a = Math.atan2(wy, wx);
    const len = 5 + Math.hypot(wx, wy) * 5;
    ctx.save();
    ctx.translate(4, FIRE_H - 5);
    ctx.scale(0.62, 0.62);
    ctx.fillStyle = look.background;
    ctx.globalAlpha = 0.75;
    ctx.fillRect(-3, -5.5, 32, 10.5);
    ctx.globalAlpha = 1;
    ctx.fillStyle = ctx.strokeStyle = look.others;
    ctx.font = "500 4px 'Instrument Sans Variable', sans-serif";
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('Wind', 0, 0);
    ctx.translate(17 - (Math.cos(a) * len) / 2 + 2, -(Math.sin(a) * len) / 2);
    ctx.rotate(a);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.moveTo(len - 2.4, -2);
    ctx.lineTo(len, 0);
    ctx.lineTo(len - 2.4, 2);
    ctx.stroke();
    ctx.restore();
  }
}

// Lamplighter -----------------------------------------------------------------

class LampPlay implements Play {
  phase: Play['phase'] = 'ready';
  readonly rate = 9;
  readonly world = [LIFE_W, LIFE_H] as const;
  readonly cursorStep = 1;
  notes: Moment[] = [];
  private level;
  private placed = new Set<number>();
  private hints = 0;
  private g: LampGame;
  private adding = true;
  private lit = 0;
  tools: HTMLElement;
  private light: HTMLButtonElement;
  private hint: HTMLButtonElement;
  constructor(level: LampLevel, host: Host, before?: LampPlay) {
    this.level = level;
    // A failed try leaves the cells where they were, ready to be moved.
    if (before) [this.placed, this.hints] = [before.placed, before.hints];
    this.g = new LampGame(this.level, this.placed);
    this.light = button({ icon: 'play', label: 'Bring it to life', kind: 'primary', onClick: () => host.begin() });
    this.hint = button({ icon: 'hint', label: 'Show one cell', onClick: () => {
      const want = this.level.answer.map(spotIndex);
      const next = want.find((i) => !this.placed.has(i));
      if (next === undefined) for (const i of [...this.placed]) want.includes(i) || this.placed.delete(i);
      else {
        // Make room by removing a cell that is not part of this answer.
        const spare = [...this.placed].find((i) => !want.includes(i));
        if (spare !== undefined) this.placed.delete(spare);
        this.placed.add(next);
      }
      this.hints++;
      this.edited();
      host.changed();
    } });
    this.tools = h('div', { class: 'row' }, this.light, this.hint, button({ icon: 'eraser', label: 'Clear', kind: 'quiet', onClick: () => {
      if (this.phase !== 'ready') return;
      this.placed.clear();
      this.edited();
      host.changed();
    } }));
    this.hint.hidden = !level.answer.length;
    this.edited();
  }
  again(host: Host): LampPlay {
    return new LampPlay(this.level, host, this);
  }
  proof = () => ({ answer: [...this.placed].map((i) => [i % LIFE_W, Math.floor(i / LIFE_W)]) });
  /** The fewest cells known to work. A level its maker has not beaten has no such number yet. */
  private get least(): number {
    return this.level.answer.length || this.placed.size;
  }
  private edited(): void {
    this.g = new LampGame(this.level, this.placed);
    this.light.disabled = this.placed.size === 0;
  }
  get steps() {
    return this.g.steps;
  }
  step(): void {
    this.light.disabled = this.hint.disabled = true;
    this.g.step();
    const lit = this.g.lit.filter(Boolean).length;
    if (lit > this.lit) this.notes.push(note(0.4 + (0.6 * lit) / this.g.lit.length, 0.5));
    this.lit = lit;
    if (this.g.over) this.phase = this.g.won ? 'won' : 'lost';
  }
  press(p: DishPress): void {
    const i = this.cell(p);
    if (i < 0) return;
    this.adding = !this.placed.has(i);
    this.set(i);
  }
  drag(p: DishPress): void {
    const i = this.cell(p);
    if (i >= 0) this.set(i);
  }
  private cell(p: { x: number; y: number }): number {
    const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
    const [zx, zy, zw, zh] = this.level.zone;
    return this.phase === 'ready' && x >= zx && y >= zy && x < zx + zw && y < zy + zh ? spotIndex([x, y]) : -1;
  }
  private set(i: number): void {
    if (!this.adding) this.placed.delete(i);
    else if (this.placed.size < this.level.budget) this.placed.add(i);
    this.edited();
  }
  meta = () => (this.phase === 'ready' ? `${this.level.budget - this.placed.size} of ${plural(this.level.budget, 'cell')} left` : `${this.g.lit.filter(Boolean).length} of ${plural(this.g.lit.length, 'lamp')} lit · generation ${this.g.steps} of ${this.level.steps}`);
  stars = () => (this.hints ? 1 : this.placed.size <= this.least ? 3 : 2);
  verdict = () => {
    if (this.phase === 'won') return this.hints ? 'Every lamp is lit. Solve it without hints for more stars.' : this.placed.size <= this.least ? `Every lamp lit with only ${plural(this.placed.size, 'cell')}.` : `Every lamp is lit. It can be done with ${this.least} cells.`;
    return this.g.burst ? 'Life touched a thorn. Your cells are still there, so move a few and try again.' : 'The lamps went cold before life reached them all. Your cells are still there, so move a few and try again.';
  };
  draw(dish: Dish, look: GamesLook): void {
    const { g, level } = this;
    const ctx = clear(dish, look);
    const [zx, zy, zw, zh] = level.zone;
    const live = this.phase !== 'ready';
    ctx.strokeStyle = look.others;
    ctx.globalAlpha = 0.08;
    ctx.lineWidth = 0.04;
    ctx.beginPath();
    for (let x = 1; x < LIFE_W; x++) [ctx.moveTo(x, 0), ctx.lineTo(x, LIFE_H)];
    for (let y = 1; y < LIFE_H; y++) [ctx.moveTo(0, y), ctx.lineTo(LIFE_W, y)];
    ctx.stroke();
    if (!live) {
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = look.you;
      ctx.fillRect(zx, zy, zw, zh);
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = look.you;
      ctx.lineWidth = 0.08;
      ctx.setLineDash([0.4, 0.3]);
      ctx.strokeRect(zx, zy, zw, zh);
      ctx.setLineDash([]);
    }
    g.cells.forEach((c, i) => {
      if (!c && !g.trail[i]) return;
      ctx.globalAlpha = c ? 1 : 0.13;
      ctx.fillStyle = c && !live && !this.placed.has(i) ? look.others : look.you;
      ctx.beginPath();
      ctx.roundRect((i % LIFE_W) + 0.07, Math.floor(i / LIFE_W) + 0.07, 0.86, 0.86, 0.18);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    level.lamps.forEach(([x, y], k) => {
      ctx.strokeStyle = ctx.fillStyle = look.goal;
      if (g.lit[k]) {
        ctx.globalAlpha = 0.25;
        disc(ctx, x + 0.5, y + 0.5, 1.3);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      disc(ctx, x + 0.5, y + 0.5, 0.38);
      ctx.lineWidth = 0.16;
      if (g.lit[k]) ctx.fill();
      else ctx.stroke();
    });
    ctx.strokeStyle = look.danger;
    ctx.lineWidth = 0.18;
    ctx.beginPath();
    for (const [x, y] of level.thorns) {
      ctx.moveTo(x + 0.2, y + 0.2);
      ctx.lineTo(x + 0.8, y + 0.8);
      ctx.moveTo(x + 0.8, y + 0.2);
      ctx.lineTo(x + 0.2, y + 0.8);
    }
    ctx.stroke();
  }
}

// Big Fish --------------------------------------------------------------------

class SwallowPlay implements Play {
  phase: Play['phase'] = 'ready';
  readonly rate = 60;
  readonly world = [680, 420] as const;
  readonly cursorStep = 24;
  notes: Moment[] = [];
  private g: SwallowGame;
  private eaten = 0;
  constructor(level: number, seed: number, private host: Host) {
    this.g = new SwallowGame(SWALLOW_LEVELS[level]!, seed);
  }
  get steps() {
    return this.g.steps;
  }
  step(): void {
    const { g } = this;
    g.step();
    if (g.eaten > this.eaten) this.notes.push(note(g.me.r / WIN_SIZE, g.me.x / 680));
    this.eaten = g.eaten;
    if (g.won) this.phase = 'won';
    else if (g.dead || g.left <= 0) this.phase = 'lost';
  }
  hover(p: { x: number; y: number }): void {
    this.g.me.tx = p.x;
    this.g.me.ty = p.y;
  }
  private get grown() {
    return Math.min(100, Math.floor(((this.g.me.r - 9) / (WIN_SIZE - 9)) * 100));
  }
  meta = () => `${this.grown}% grown · ${time(this.g.left)}`;
  stars = () => (this.g.steps < 60 * 60 ? 3 : this.g.steps < 90 * 60 ? 2 : 1);
  verdict = () => (this.phase === 'won' ? `Fully grown after ${plural(this.g.eaten, 'meal')} and ${Math.ceil(this.g.steps / 60)} seconds. Three stars takes under a minute.` : this.g.dead ? `Swallowed at ${this.grown}% grown. Ringed cells are bigger than you, so keep clear of them.` : `Time ran out at ${this.grown}% grown. Bigger meals count for much more.`);
  card = () => ({ title: 'Eat or be eaten', text: 'Your cell swims toward the pointer. Swallow smaller cells to grow, and keep away from the ringed ones.', controls: [start(this.host)] });
  draw(dish: Dish, look: GamesLook): void {
    const { g } = this;
    const ctx = clear(dish, look);
    for (const o of g.others) {
      const threat = o.r > g.me.r * 1.05;
      ctx.fillStyle = ctx.strokeStyle = threat ? look.danger : o.r < g.me.r * 0.95 ? look.goal : look.others;
      ctx.globalAlpha = threat ? 0.35 : 0.85;
      disc(ctx, o.x, o.y, o.r);
      ctx.fill();
      if (threat) {
        ctx.globalAlpha = 1;
        ctx.lineWidth = o.hunts ? 3 : 1.5;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = look.you;
    disc(ctx, g.me.x, g.me.y, g.me.r);
    ctx.fill();
    ctx.fillStyle = inkOn(look.you);
    ctx.globalAlpha = 0.5;
    const v = Math.hypot(g.me.vx, g.me.vy) || 1;
    disc(ctx, g.me.x + (g.me.vx / v) * g.me.r * 0.35, g.me.y + (g.me.vy / v) * g.me.r * 0.35, g.me.r * 0.3);
    ctx.fill();
    ctx.globalAlpha = 1;
    timeBar(ctx, look, g.left / g.level.seconds);
  }
}

// Off to the races ------------------------------------------------------------

/** Ticks of the race shown before bets are taken, counting the time bodies take to land. */
export const PREVIEW = 130;
export const RACE_STARS = [150, 250, 400] as const;
const ACROSS = 460;

class RacePlay implements Play {
  phase: Play['phase'] = 'ready';
  readonly rate = 60;
  readonly world = [680, 420] as const;
  readonly cursorStep = 20;
  notes: Moment[] = [];
  steps = 0;
  private g: RaceGame;
  private stage: 'intro' | 'preview' | 'bet' | 'run' | 'paid' = 'intro';
  private pick = -1;
  private stake = 10;
  private place = 0;
  private cam: { x: number; lift: number } | null = null;
  constructor(level: number, seed: number, private host: Host) {
    this.g = new RaceGame(RACE_LEVELS[level]!, seed);
  }
  step(): void {
    const { g } = this;
    this.steps++;
    g.sim.move();
    if (this.stage === 'intro' || (this.stage === 'paid' && g.sim.clock < PREVIEW)) this.stage = 'preview';
    if (this.stage === 'preview' && g.sim.clock >= PREVIEW) {
      this.stage = 'bet';
      this.phase = 'ready';
      this.host.changed();
    } else if (g.done) {
      this.place = g.settle(this.pick, this.stake);
      this.notes.push(note(this.place === 0 ? 0.9 : 0.2, 0.5));
      this.stage = 'paid';
      this.phase = g.race < RACES && g.coins >= 10 ? 'ready' : g.coins >= RACE_STARS[0] ? 'won' : 'lost';
      this.host.changed();
    }
  }
  meta = () => `Race ${this.g.race} of ${RACES} · ${this.g.coins} coins${this.stage === 'run' ? ` · ${this.stake} on runner ${this.pick + 1}` : ''}`;
  stars = () => RACE_STARS.filter((c) => this.g.coins >= c).length;
  private result = () => ['Your runner came first.', 'Second place. You get your stake back.'][this.place] ?? `Your runner came ${['third', 'fourth', 'last'][this.place - 2]}. Runner ${this.g.order()[0]! + 1} won.`;
  verdict = () => `${this.result()} You finish with ${this.g.coins} coins. ${this.phase === 'won' ? `Three stars takes ${RACE_STARS[2]}.` : `You need ${RACE_STARS[0]} after ${RACES} races.`}`;
  card = (): PlayCard | null => {
    const { g, host } = this;
    if (this.stage === 'intro') return { title: 'Place your bets', text: `You have ${g.coins} coins and ${RACES} races. Each one pauses after the first strides, so you can judge the runners before you bet.`, controls: [start(host, 'Line them up')] };
    if (this.stage === 'paid') return { title: this.place === 0 ? `You win ${this.stake * 3} coins` : this.place === 1 ? 'Money back' : `You lose ${this.stake} coins`, text: this.result(), controls: [button({ icon: 'race', label: 'Next race', kind: 'primary', onClick: () => {
      g.next();
      this.cam = null;
      host.begin();
    } })] };
    if (this.stage !== 'bet') return null;
    const stakes = [10, 25, 50, 100].filter((v) => v <= g.coins);
    if (!stakes.includes(this.stake)) this.stake = stakes.at(-1)!;
    const seg = segmented({ label: 'Stake', options: stakes.map((v) => ({ value: v, label: String(v) })), value: this.stake, onChange: (v) => (this.stake = v) });
    const colors = looks.get('particles').species;
    return { title: 'Who wins?', text: 'First place pays 4 times your stake. Second gives it back.', controls: [
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Stake'), seg.el),
      h('div', { class: 'runners', role: 'group', 'aria-label': 'Bet on a runner' }, Array.from({ length: RUNNERS }, (_, i) => h('button', { type: 'button', 'aria-label': `Runner ${i + 1}, now at ${g.sim.score(i).toFixed(1)} meters`, style: `background:${colors[i]!.color};color:${inkOn(colors[i]!.color)}`, onclick: () => {
        this.pick = i;
        this.stage = 'run';
        host.begin();
      } }, String(i + 1)))),
    ] };
  };
  draw(dish: Dish, look: GamesLook): void {
    const { sim, rules } = this.g;
    const ctx = clear(dish, look);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const { canvas } = dish;
    const s = canvas.width / ACROSS;
    const lead = this.g.order()[0]!;
    const at = { x: sim.center(lead), lift: ground(sim.center(lead), rules.hills) };
    this.cam ??= { ...at };
    this.cam.x += (at.x - this.cam.x) * 0.08;
    this.cam.lift += (at.lift - this.cam.lift) * 0.05;
    const left = this.cam.x - ACROSS * 0.6;
    const X = (x: number) => (x - left) * s;
    const Y = (y: number) => canvas.height * 0.82 - (y - this.cam!.lift) * s;
    const [r, g, b] = blend(look.background, look.others, 0.16);
    ctx.fillStyle = `rgb(${r} ${g} ${b})`;
    ctx.beginPath();
    ctx.moveTo(0, canvas.height);
    for (let x = 0; x <= ACROSS; x += 5) ctx.lineTo(x * s, Y(ground(left + x, rules.hills)));
    ctx.lineTo(canvas.width, canvas.height);
    ctx.fill();
    ctx.font = `500 ${11 * s}px 'Instrument Sans Variable', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = look.others;
    ctx.globalAlpha = 0.7;
    for (let m = Math.ceil(left / 50) * 50; m < left + ACROSS; m += 50) ctx.fillText(m === 0 ? 'Start' : `${m / 10} m`, X(m), Y(ground(m, rules.hills)) + 9 * s);
    ctx.lineCap = 'round';
    const colors = looks.get('particles').species;
    const heads: { c: number; x: number; y: number }[] = [];
    for (let c = 0; c < sim.n; c++) {
      ctx.strokeStyle = ctx.fillStyle = colors[c]!.color;
      // Once you have bet, your runner stands out.
      ctx.globalAlpha = this.stage === 'run' && c !== this.pick ? 0.45 : 1;
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      for (let k = 0; k < LINKS.length; k++) {
        if (!sim.rest[c * LINKS.length + k]) continue;
        const [p, q] = LINKS[k]!;
        ctx.moveTo(X(sim.x[c * JOINTS + p]!), Y(sim.y[c * JOINTS + p]!));
        ctx.lineTo(X(sim.x[c * JOINTS + q]!), Y(sim.y[c * JOINTS + q]!));
      }
      ctx.stroke();
      let top = -Infinity;
      for (let j = c * JOINTS; j < (c + 1) * JOINTS; j++) {
        top = Math.max(top, sim.y[j]!);
        disc(ctx, X(sim.x[j]!), Y(sim.y[j]!), 4 * s);
        ctx.fill();
      }
      heads.push({ c, x: X(sim.center(c)), y: Y(top) - 18 * s });
    }
    // Number tags share one row above the pack, spread out so none is covered.
    heads.sort((p, q) => p.x - q.x);
    const row = Math.min(...heads.map((o) => o.y));
    const gap = 20 * s;
    heads.forEach((o, i) => i && (o.x = Math.max(o.x, heads[i - 1]!.x + gap)));
    const over = Math.max(0, heads.at(-1)!.x - (canvas.width - 12 * s));
    ctx.textBaseline = 'middle';
    for (const [i, { c, x }] of heads.entries()) {
      const at = Math.max(12 * s + i * gap, x - over);
      ctx.globalAlpha = this.stage === 'run' && c !== this.pick ? 0.55 : 1;
      ctx.fillStyle = colors[c]!.color;
      disc(ctx, at, row, 8.5 * s);
      ctx.fill();
      ctx.fillStyle = inkOn(colors[c]!.color);
      ctx.fillText(String(c + 1), at, row + 0.5 * s);
    }
    ctx.globalAlpha = 1;
    dish.ctx.setTransform(dish.scale, 0, 0, dish.scale, 0, 0);
    timeBar(ctx, look, Math.max(0, 1 - sim.clock / rules.life));
  }
}

export const GAMES: GameInfo[] = [
  {
    id: 'herd', name: 'Sheepdog', icon: 'pointer', line: 'Push a flock into a pen from behind.', levels: HERD_LEVELS,
    how: ['Move the pointer and the dog follows. On a phone, drag.', 'Sheep walk away from the dog when it enters the faint ring.', 'Get behind them and walk. If you charge, the flock splits.', 'The dog can jump fences. Sheep cannot.'],
    stars: 'Finish faster for more stars.',
    idea: 'The sheep use the same rules as Flocks: keep a gap, match your neighbors, stay together. You never steer a sheep. You only change what one part of the flock is reacting to.',
    create: (l, s, host) => new HerdPlay(HERD_LEVELS[l]!, s, host),
    make: (l: HerdLevel, s, host) => new HerdPlay(l, s, host),
  },
  {
    id: 'fire', name: 'Firebreak', icon: 'wall', line: 'Dig before the fire reaches the houses.', levels: FIRE_LEVELS,
    how: ['Drag to clear land. Bare ground cannot burn, but you can only dig so much.', 'Press Light the fire when you are ready. The red circles show where it starts.', 'You can keep digging while it burns, if you have any left.', 'Woods burn longer and throw sparks downwind, so make breaks wider there.'],
    stars: 'Save half the houses to win, and all of them for three stars.',
    idea: 'Each burning cell can only light the cells around it, like the Forest fire preset in Automata. A gap in the fuel stops it. Real fire crews clear strips of land for the same reason.',
    create: (l, _s, host) => new FirePlay(FIRE_LEVELS[l]!, host),
    make: (l: FireLevel, _s, host) => new FirePlay(l, host),
  },
  {
    id: 'lamps', name: 'Lamplighter', icon: 'hint', line: 'Aim living patterns at the lamps.', levels: LAMP_LEVELS,
    how: ['Click inside the dashed box to place living cells.', 'Press Bring it to life. From then on the Game of Life takes over: a cell survives with 2 or 3 living neighbors, and an empty cell with exactly 3 comes alive.', 'Life must touch every green lamp before the generations run out.', 'Keep off the red thorns.'],
    stars: 'Use few cells and no hints for three stars.',
    idea: 'You choose only the first moment. Some patterns blink, some explode, and one called a glider walks across the board forever. Finding out which is which is how people have explored this rule since 1970.',
    create: (l, _s, host) => new LampPlay(LAMP_LEVELS[l]!, host),
    make: (l: LampLevel, _s, host) => new LampPlay(l, host),
  },
  {
    id: 'swallow', name: 'Big Fish', icon: 'microbe', line: 'Eat what is smaller. Flee what is bigger.', levels: SWALLOW_LEVELS,
    how: ['Your cell swims toward the pointer. On a phone, drag.', 'Swallow green cells to grow. Bigger meals count for much more.', 'Ringed cells are bigger than you. Those with a thick ring will chase you.', 'You slow down as you grow.'],
    stars: 'Grow up in under a minute for three stars.',
    idea: 'Size is a trade, as it is in Evolution. Being big opens up more meals and removes most threats, but it costs speed. That is why nature has both whales and shrimp.',
    create: (l, s, host) => new SwallowPlay(l, s, host),
  },
  {
    id: 'race', name: 'Off to the Races', icon: 'race', line: 'Bet on creatures that evolved to run.', levels: RACE_LEVELS,
    how: ['Five creatures line up, each bred in its own family for a few generations.', 'The race pauses after a few strides. Pick a runner and a stake.', 'First place pays 4 times your stake, and second gives it back.', 'A steady stride often beats a fast start.'],
    stars: `Finish ${RACES} races with ${RACE_STARS[0]}, ${RACE_STARS[1]}, or ${RACE_STARS[2]} coins for one, two, or three stars.`,
    idea: 'Every runner is a champion from the Creatures screen’s kind of evolution. Families that were bred longer tend to be faster, but luck decides which tricks each family found.',
    create: (l, s, host) => new RacePlay(l, s, host),
  },
];
/** A lost lamp puzzle goes back to its drawing board. Everything else starts fresh. */
export const retry = (last: Play | null, host: Host, fresh: () => Play): Play => (last instanceof LampPlay && last.phase !== 'won' ? last.again(host) : fresh());
