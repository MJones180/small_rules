import { draftLamps, LAMP_LEVELS, LampGame, LIFE_H, LIFE_W, PATTERNS, spotIndex, type LampLevel, type Spot } from '../sim/lamps';
import type { Difficulty } from '../sim/puzzle';
import type { Moment } from '../sim/watch';
import { decodeLevel, encodeLevel, madeLevels, type KeptLevel, type MadeLevel } from '../store/levels';
import { flatAppearance } from '../ui/appearance';
import { button, section, tip, toast } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fill, h, plural } from '../ui/dom';
import { drawLamps } from '../ui/lamp-board';
import { looks } from '../ui/looks';
import { DetectiveMode } from './detective';
import { openEditor } from './editor';
import type { App } from './mode';

const MADE = 'made-';
type Verdict = { won: boolean; say: (Node | string)[] };

/** Choose the first living cells so that the Game of Life reaches every lamp. */
export class LampMode extends DetectiveMode<LampLevel> {
  readonly id = 'lamps';
  readonly rate = 9;
  readonly startsPaused = true;
  private dish = new Dish('The board', 'Arrow keys move a cursor. Enter places or removes a cell.');
  readonly dishes = [this.dish];
  readonly stage = h('div', { class: 'solo' }, this.dish.el);
  readonly panel: HTMLElement;
  /** Placing cells, watching a try, or looking at how it ended. */
  private phase: 'edit' | 'run' | 'done' = 'edit';
  private placed = new Set<number>();
  private g = new LampGame(LAMP_LEVELS[0]!, []);
  private adding = true;
  private lit = 0;
  private notes: Moment[] = [];
  private finish: ((v: Verdict) => void) | null = null;
  /** Set while playing a level that was drawn in this browser. */
  private mine: KeptLevel | null = null;
  private yours = h('div', { class: 'made-list' });
  private editBtn = button({ icon: 'edit', label: 'Move my cells', onClick: () => this.reset() });
  private clearBtn = button({ icon: 'eraser', label: 'Clear', kind: 'quiet', onClick: () => {
    this.placed.clear();
    this.reset();
  } });

  constructor(app: App) {
    super(app, 'lamps', LAMP_LEVELS.map((l) => ({ ...l, title: l.name })), { check: 'Bring it to life', hint: 'Show one cell' });
    this.dish.setWorld(LIFE_W, LIFE_H);
    this.dish.cursorStep = 1;
    this.dish.onPress = (p) => {
      if (this.phase === 'done' && !this.solved) return this.reset();
      const i = this.cellAt(p);
      this.adding = !this.placed.has(i);
      this.set(i);
    };
    this.dish.onDrag = (p) => this.set(this.cellAt(p));
    const guide = section('Field guide', h('ul', { class: 'guide' }, PATTERNS.map(({ name, about, cells }) => {
      const [w, hgt] = [Math.max(...cells.map((c) => c[0])) + 1, Math.max(...cells.map((c) => c[1])) + 1];
      return h('li', null, h('div', { class: 'cells', 'aria-hidden': 'true', style: `grid-template-columns:repeat(${w},9px)` }, Array.from({ length: w * hgt }, (_, i) => h('i', { class: cells.some(([x, y]) => y * w + x === i) ? 'on' : '' }))),
        h('div', null, h('strong', null, name), h('p', null, about)));
    })), tip('Turn or flip a pattern and it still works, just in another direction.'));
    guide.open = false;
    this.panel = h('div', { class: 'panel-inner' }, ...this.top(),
      section('Your cells', tip('Click inside the dashed box to place living cells. A cell survives with 2 or 3 living neighbors, and an empty one comes alive with exactly 3.'), h('div', { class: 'row' }, this.checkBtn, this.hintBtn, this.editBtn, this.clearBtn), this.result),
      guide,
      this.more(),
      section('Your levels', this.yours, h('div', { class: 'row' }, button({ icon: 'hammer', label: 'Make a level', onClick: () => this.make() }))),
      flatAppearance('games', { colors: [{ key: 'you', label: 'Your cells' }, { key: 'others', label: 'Cells already there' }, { key: 'goal', label: 'Lamps' }, { key: 'danger', label: 'Thorns' }, { key: 'background', label: 'Background' }], extra: [tip('These colors are shared with Rulebook.')] }));
    this.paintYours();
  }

  // Levels people make --------------------------------------------------------

  valid(key: string): boolean {
    return key.startsWith(MADE) ? decodeLevel(key.slice(MADE.length)) !== null : super.valid(key);
  }
  protected custom(key: string) {
    if (!key.startsWith(MADE)) return null;
    const made = decodeLevel(key.slice(MADE.length));
    return made && { ...made.level, title: made.level.name, note: this.mine ? 'Your own level.' : made.won ? 'Someone made this for you, and has solved it.' : 'Someone made this. They have not solved it yet.' };
  }
  async load(key: string): Promise<void> {
    if (!key.startsWith(MADE)) this.mine = null;
    await super.load(key);
    this.paintYours();
  }
  /** Open the level editor, starting from nothing or from a level made earlier. */
  make(from?: KeptLevel): void {
    openEditor(from ?? null, { play: (l) => this.playMine(l), closed: () => this.paintYours() });
  }
  private playMine(l: KeptLevel): void {
    this.mine = l;
    void this.load(MADE + encodeLevel(l));
  }
  protected customWon(): (HTMLElement | false)[] {
    if (!this.mine) return [];
    if (!this.mine.won) {
      // Solving it proves that it can be won, and gives the friend's hints something to go on.
      const answer = [...this.placed].map((i): Spot => [i % LIFE_W, Math.floor(i / LIFE_W)]);
      this.mine = { ...this.mine, won: true, level: { ...this.mine.level, answer } };
      madeLevels.keep(this.mine);
      this.key = MADE + encodeLevel(this.mine);
      this.paintYours();
    }
    const l = this.mine;
    return [button({ icon: 'link', label: 'Copy the link', kind: 'primary', onClick: () => this.send(l) })];
  }
  private send(l: MadeLevel): void {
    this.app.copy(`${location.origin}${location.pathname}#p=lamps-${MADE}${encodeLevel(l)}`, 'Link copied. It opens straight into your level.');
  }
  private paintYours(): void {
    const all = madeLevels.all();
    fill(this.yours, all.length === 0 && tip('Draw your own level, solve it, and send it to a friend.'), all.map((l) => h('div', { class: 'made', 'aria-current': this.mine?.id === l.id ? 'true' : undefined },
      h('button', { type: 'button', class: 'made-play', onclick: () => this.playMine(l) }, h('strong', null, l.level.name), h('small', null, l.won ? 'Ready to share' : 'Not solved yet')),
      button({ icon: 'edit', label: `Edit ${l.level.name}`, iconOnly: true, kind: 'quiet', onClick: () => this.make(l) }),
      l.won && button({ icon: 'link', label: `Copy a link to ${l.level.name}`, iconOnly: true, kind: 'quiet', onClick: () => this.send(l) }),
      button({ icon: 'trash', label: `Delete ${l.level.name}`, iconOnly: true, kind: 'quiet', onClick: () => {
        madeLevels.remove(l.id);
        this.paintYours();
        toast(`Deleted ${l.level.name}`, { label: 'Undo', run: () => { madeLevels.replace(all); this.paintYours(); } });
      } }))));
  }

  // Playing -------------------------------------------------------------------

  protected async draft(d: Difficulty, seed: number): Promise<LampLevel> {
    // Let the page say that a puzzle is being made before the work starts.
    await new Promise((done) => setTimeout(done, 40));
    return draftLamps(d, seed);
  }
  protected lay(): void {
    this.placed.clear();
    this.hintBtn.hidden = !this.puzzle!.answer.length;
    this.reset();
    this.app.setPlaying(false);
  }
  /** Nothing moves until the cells are placed, so Play means bringing them to life. */
  onPlay(): boolean {
    if (this.phase !== 'edit' || !this.puzzle || this.solved) return false;
    if (this.placed.size) void this.check();
    else toast('Place a cell or more in the dashed box first.');
    return true;
  }
  /** Back to placing cells, with the last ones still there. */
  reset(): void {
    if (!this.puzzle || this.phase === 'run') return;
    if (this.phase === 'done') this.app.setPlaying(false);
    this.phase = 'edit';
    this.g = new LampGame(this.puzzle, this.placed);
    this.lit = 0;
    this.paint();
  }
  private cellAt(p: { x: number; y: number }): number {
    const [x, y] = [Math.floor(p.x), Math.floor(p.y)];
    const [zx, zy, zw, zh] = this.puzzle?.zone ?? [0, 0, 0, 0];
    return x >= zx && y >= zy && x < zx + zw && y < zy + zh ? spotIndex([x, y]) : -1;
  }
  private set(i: number): void {
    if (i < 0 || this.phase !== 'edit' || !this.puzzle) return;
    if (!this.adding) this.placed.delete(i);
    else if (this.placed.size < this.puzzle.budget) this.placed.add(i);
    this.reset();
  }
  protected judge(): Promise<Verdict> {
    this.phase = 'edit';
    this.reset();
    this.phase = 'run';
    this.app.setPlaying(true);
    return new Promise((done) => (this.finish = done));
  }
  step(): void {
    if (this.phase === 'edit') return;
    // A try can be over before its first step, when the cells already sit on every lamp.
    if (!this.g.over) this.g.step();
    const lit = this.g.lit.filter(Boolean).length;
    if (lit > this.lit) this.notes.push({ note: { pitch: 0.4 + (0.6 * lit) / this.g.lit.length, pan: 0.5, level: 0.6 } });
    this.lit = lit;
    if (!this.g.over || this.phase !== 'run') return;
    this.phase = 'done';
    const left = this.g.lit.length - lit;
    this.finish?.({ won: this.g.won, say: [h('strong', null, this.g.burst ? 'Life touched a thorn. ' : `${plural(left, 'lamp')} stayed dark. `), 'Drag the timeline back to see what happened, or move your cells and try again.'] });
    this.finish = null;
  }
  protected paint(): void {
    super.paint();
    const running = this.busy || this.phase === 'run';
    if (!this.placed.size) this.checkBtn.disabled = true;
    if (running) this.hintBtn.disabled = true;
    this.editBtn.hidden = this.phase !== 'done' || this.solved;
    this.clearBtn.hidden = this.phase === 'done';
    this.clearBtn.disabled = running || !this.placed.size;
  }
  protected giveHint(): string {
    const want = this.puzzle!.answer.map(spotIndex);
    const next = want.find((i) => !this.placed.has(i));
    // Make room by removing cells that are not part of this answer.
    const spare = [...this.placed].filter((i) => !want.includes(i));
    if (next === undefined) for (const i of spare) this.placed.delete(i);
    else {
      if (this.placed.size >= this.puzzle!.budget) this.placed.delete(spare[0]!);
      this.placed.add(next);
    }
    this.reset();
    if (next !== undefined) return 'One cell of a working answer has been placed.';
    return spare.length ? 'The extra cells are gone. What is left works.' : 'These cells work. Bring them to life.';
  }
  protected praise(): string {
    const least = this.puzzle!.answer.length || this.placed.size;
    return this.placed.size <= least ? `Every lamp lit with ${plural(this.placed.size, 'cell')}.` : `Every lamp is lit. It can be done with ${least} cells.`;
  }
  protected size = () => (this.phase === 'edit' ? `${this.puzzle!.budget - this.placed.size} of ${plural(this.puzzle!.budget, 'cell')} left` : `${this.g.lit.filter(Boolean).length} of ${plural(this.g.lit.length, 'lamp')} lit`);

  steps = () => this.g.steps;
  snapshot(): unknown {
    const { cells, lit, trail, steps, burst } = this.g;
    return { cells, lit: [...lit], trail: trail.slice(), steps, burst, puzzle: this.puzzle };
  }
  restore(s: never): void {
    const { puzzle, trail, lit, ...rest } = s as { puzzle: LampLevel | null; cells: Uint8Array; lit: boolean[]; trail: Uint8Array; steps: number; burst: boolean };
    if (puzzle !== this.puzzle || !puzzle) return;
    if (this.phase === 'edit') this.phase = 'done';
    this.g = Object.assign(new LampGame(puzzle, []), rest, { trail: trail.slice(), lit: [...lit] });
    this.lit = lit.filter(Boolean).length;
    this.paint();
  }
  moments(): Moment[] {
    return this.notes.splice(0);
  }
  refresh(): void {}
  render(): void {
    if (this.puzzle) drawLamps(this.dish, looks.get('games'), this.puzzle, this.g, this.phase === 'edit' ? this.placed : undefined);
    this.dish.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.dish.drawCursor();
  }
}
