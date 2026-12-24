import { BOARD, draftBook, prove, RULEBOOK_LEVELS, RulebookSim, simOf, type RulebookPuzzle } from '../sim/rulebook';
import type { Difficulty } from '../sim/puzzle';
import { flatAppearance } from '../ui/appearance';
import { section, tip } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fill, h, inkOn, plural } from '../ui/dom';
import { looks } from '../ui/looks';
import { DetectiveMode } from './detective';
import type { App } from './mode';

type Puzzle = RulebookPuzzle & { looks?: number };
const UNKNOWNS: Record<Difficulty, [number, number | undefined]> = { gentle: [4, undefined], tricky: [7, 5], fiendish: [11, 6] };
const crowd = (entry: number) => plural(entry % 9, 'living neighbor');

/** Work out which rules a grid follows by stepping it and looking closely. */
export class RulebookMode extends DetectiveMode<Puzzle> {
  readonly id = 'rulebook';
  readonly rate = 3;
  readonly startsPaused = true;
  private target = new Dish('The mystery grid', 'Arrow keys move a cursor. Enter puts the lens on a cell.');
  private mine = new Dish('Your rules', 'Starts from the same cells and follows the rules you have set.');
  readonly dishes = [this.target, this.mine];
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  private a = new RulebookSim(new Array<boolean>(18).fill(false), false, 1, 0.3);
  private b = this.a;
  /** null while the player has not decided. */
  private guess: (boolean | null)[] = [];
  private lens = -1;
  private used = 0;
  private lensOut = h('div', { class: 'readout lens', role: 'status' });
  private sameOut = h('div', { class: 'readout' });
  private pages = h('div', { class: 'book' });
  /** What the lens has shown: entry to outcome. */
  private notes = new Map<number, boolean>();
  private notebook = h('ul', { class: 'notebook' });

  constructor(app: App) {
    super(app, 'rulebook', RULEBOOK_LEVELS, { check: 'Check my rules', hint: 'Reveal one rule' });
    for (const d of this.dishes) {
      d.setWorld(BOARD, BOARD);
      d.cursorStep = 1;
      d.onPress = (p) => this.look(Math.floor(p.y) * BOARD + Math.floor(p.x));
    }
    this.stage = h('div', { class: 'pair' },
      h('figure', null, h('figcaption', null, 'Mystery grid'), this.target.el, this.lensOut),
      h('figure', null, h('figcaption', null, 'Your rules'), this.mine.el, this.sameOut));
    this.panel = h('div', { class: 'panel-inner' }, ...this.top(),
      section('The rulebook', tip('Click a dashed number to set it. ? means you have not decided, and counts as no.'), this.pages, h('div', { class: 'row' }, this.checkBtn, this.hintBtn), this.result),
      section('Notebook', this.notebook),
      this.more(),
      flatAppearance('games', { colors: [{ key: 'others', label: 'Living cells' }, { key: 'you', label: 'Lens' }, { key: 'background', label: 'Empty cells' }], extra: [tip('These colors are shared with Lamplighter.')] }));
  }

  protected draft(d: Difficulty, seed: number): Puzzle {
    const [count, looks] = UNKNOWNS[d];
    return { ...draftBook(seed, count), looks };
  }
  protected lay(): void {
    const p = this.puzzle!;
    this.guess = p.book.map((v, i) => (p.hidden.includes(i) ? null : v));
    this.used = 0;
    this.notes.clear();
    this.reset();
    this.paintBook();
    this.paintNotes();
    this.app.setPlaying(false);
  }
  private get book(): boolean[] {
    return this.guess.map((v) => v === true);
  }
  /** Your grid always shows what your rules would have done from the start. */
  private replay(): void {
    this.b = simOf(this.puzzle!, this.book);
    while (this.b.steps < this.a.steps) this.b.step();
    this.paintLens();
  }
  private get left(): number {
    return (this.puzzle?.looks ?? Infinity) - this.used;
  }
  private seenHere = new Set<number>();
  private look(i: number): void {
    if (!this.puzzle) return;
    if (!this.seenHere.has(i)) {
      if (this.left <= 0) {
        fill(this.lensOut, h('span', null, 'The lens is used up. Count by eye from here.'));
        return;
      }
      this.used++;
      this.seenHere.add(i);
    }
    this.lens = i;
    this.paintLens();
    this.app.changed();
  }
  private paintLens(was?: { entry: number; now: boolean }): void {
    const left = this.puzzle?.looks === undefined ? '' : ` ${plural(Math.max(0, this.left), 'look')} left.`;
    let text = `Click a cell to put the lens on it.${left}`;
    if (was) text = `It was ${was.entry < 9 ? 'empty' : 'alive'} with ${crowd(was.entry)}, and ${was.entry < 9 ? (was.now ? 'came alive' : 'stayed empty') : was.now ? 'survived' : 'died'}.`;
    else if (this.lens >= 0) text = `${this.a.cells[this.lens] ? 'Alive' : 'Empty'}, with ${crowd(this.a.entry(this.lens))}. Now press Step.`;
    fill(this.lensOut, h('span', null, text));
    const off = this.a.cells.reduce((s, c, i) => s + Number(c !== this.b.cells[i]), 0);
    fill(this.sameOut, h('span', null, this.a.steps === 0 ? 'Same start as the mystery grid' : off ? `${plural(off, 'cell')} different` : 'Identical so far'));
  }
  private paintBook(): void {
    const p = this.puzzle!;
    const top = p.sides ? 4 : 8;
    const row = (from: number, words: string) => h('div', { class: 'page' }, h('p', null, words), h('div', { class: 'entries', role: 'group', 'aria-label': words, style: `--n:${top + 1}` }, Array.from({ length: top + 1 }, (_, k) => {
      const i = from + k;
      const open = p.hidden.includes(i);
      const v = this.guess[i]!;
      const state = v === null ? 'undecided' : v ? 'yes' : 'no';
      return h('button', { type: 'button', class: `entry ${state}${open ? ' open' : ''}`, disabled: !open || this.solved, 'aria-label': `${words} ${plural(k, 'neighbor')}: ${state}`, onclick: () => this.set(i, v === null ? true : v ? false : null) }, h('b', null, String(k)), h('small', null, v === null ? '?' : v ? 'yes' : 'no'));
    })));
    fill(this.pages, row(0, `An empty cell comes alive when it has this many living neighbors${p.sides ? ' (four sides only)' : ''}`), row(9, 'A living cell survives when it has this many'));
  }
  private set(i: number, v: boolean | null): void {
    this.guess[i] = v;
    this.replay();
    const entry = [...this.pages.querySelectorAll('.entry')].indexOf(document.activeElement as Element);
    this.paintBook();
    (this.pages.querySelectorAll('.entry')[entry] as HTMLElement | undefined)?.focus();
    if (!this.solved) this.say('');
  }
  private paintNotes(): void {
    fill(this.notebook, this.notes.size ? [...this.notes].sort(([a], [b]) => a - b).map(([e, now]) => h('li', null, `${e < 9 ? 'Empty' : 'Alive'} with ${e % 9}`, h('b', null, now ? 'alive' : 'empty'))) : h('li', { class: 'empty' }, 'What the lens shows you is written down here.'));
  }

  protected async judge() {
    const proof = prove(this.puzzle!, this.book);
    return { won: proof.solved, say: [h('strong', null, 'Not yet. '), `Your rules first go wrong at step ${proof.split}${proof.split === 1 ? `, with ${proof.match.toFixed(proof.match > 99 ? 1 : 0)}% of cells right` : '. The first moves are all correct, so look for a rare case'}.`] };
  }
  protected giveHint(): string {
    const p = this.puzzle!;
    const i = p.hidden.find((k) => (this.guess[k] === true) !== p.book[k]) ?? p.hidden.find((k) => this.guess[k] === null);
    if (i === undefined) return 'Everything you have set is right. Check your rules.';
    this.guess[i] = p.book[i]!;
    this.replay();
    this.paintBook();
    return `${i < 9 ? 'An empty cell' : 'A living cell'} with ${crowd(i)} ${i < 9 ? (p.book[i] ? 'comes alive' : 'stays empty') : p.book[i] ? 'survives' : 'dies'}. It is filled in for you.`;
  }
  protected praise = () => (this.checks === 1 && !this.hints ? 'Right the first time.' : 'Your rules match the mystery grid on boards it had never shown you.');
  protected size = () => plural(this.puzzle!.hidden.length, 'missing rule');

  step(): void {
    if (!this.puzzle) return;
    const entry = this.lens >= 0 ? this.a.entry(this.lens) : -1;
    this.a.step();
    this.b.step();
    this.seenHere.clear();
    if (entry >= 0) {
      const now = this.a.cells[this.lens] === 1;
      this.notes.set(entry, now);
      this.paintNotes();
      this.paintLens({ entry, now });
      this.lens = -1;
    } else this.paintLens();
  }
  reset(): void {
    if (!this.puzzle) return;
    this.a = simOf(this.puzzle);
    this.lens = -1;
    this.seenHere.clear();
    this.replay();
  }
  steps = () => this.a.steps;
  snapshot(): unknown {
    return { cells: this.a.cells, steps: this.a.steps, puzzle: this.puzzle };
  }
  restore(s: never): void {
    const { cells, steps, puzzle } = s as { cells: Uint8Array; steps: number; puzzle: Puzzle };
    if (puzzle !== this.puzzle) return;
    this.a.cells = cells;
    this.a.steps = steps;
    this.lens = -1;
    this.replay();
  }
  refresh(): void {}
  render(): void {
    this.draw(this.target, this.a);
    this.draw(this.mine, this.b);
  }
  private draw(dish: Dish, sim: RulebookSim): void {
    const { ctx, canvas } = dish;
    const look = looks.get('games');
    const s = canvas.width / BOARD;
    ctx.globalAlpha = 1;
    ctx.fillStyle = look.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = look.others;
    const gap = Math.max(1, Math.round(s * 0.08));
    for (let i = 0; i < sim.cells.length; i++) if (sim.cells[i]) {
      const x = Math.round((i % BOARD) * s);
      const y = Math.round(Math.floor(i / BOARD) * s);
      ctx.fillRect(x + gap, y + gap, Math.round(s) - gap, Math.round(s) - gap);
    }
    if (this.lens >= 0) {
      const near = sim.neighbors(this.lens);
      ctx.strokeStyle = ctx.fillStyle = look.you;
      for (const j of near) {
        ctx.globalAlpha = 0.35;
        ctx.fillRect((j % BOARD) * s, Math.floor(j / BOARD) * s, s, s);
      }
      ctx.globalAlpha = 1;
      ctx.lineWidth = Math.max(2, s * 0.16);
      ctx.strokeRect((this.lens % BOARD) * s, Math.floor(this.lens / BOARD) * s, s, s);
      if (dish === this.target && s > 14) {
        ctx.fillStyle = sim.cells[this.lens] ? inkOn(look.others) : look.you;
        ctx.font = `700 ${s * 0.7}px 'Instrument Sans Variable', sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(sim.count(this.lens)), ((this.lens % BOARD) + 0.5) * s, (Math.floor(this.lens / BOARD) + 0.54) * s);
      }
    }
    dish.drawCursor();
  }
}
