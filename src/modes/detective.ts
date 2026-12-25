import { dailyDraft, type Difficulty } from '../sim/puzzle';
import type { Moment } from '../sim/watch';
import type { Specimen } from '../store/codec';
import { isPastDate, longDate, today } from '../store/progress';
import { storage } from '../store/storage';
import { openCalendar } from '../ui/calendar';
import { button, section } from '../ui/controls';
import type { Dish } from '../ui/dish';
import { fill, fmt, h, plural } from '../ui/dom';
import { icon } from '../ui/icons';
import { endless, puzzleKinds } from '../ui/puzzle-kinds';
import { freshSeed, type App, type Caption, type Mode, type PuzzleKind } from './mode';

interface Solved {
  checks: number;
  hints: number;
  /** A daily puzzle solved after its day. */
  late?: true;
}
const NEW = /^(gentle|tricky|fiendish)-([1-9]\d{0,4})$/;

/** What the Rulebook, Recipe, and Lamplighter screens have in common: levels, endless puzzles, checks, hints, and the solved box. */
export abstract class DetectiveMode<P extends object> implements Mode {
  abstract readonly id: Exclude<PuzzleKind, 'puzzle'>;
  abstract readonly rate: number;
  abstract readonly dishes: Dish[];
  abstract readonly stage: HTMLElement;
  abstract readonly panel: HTMLElement;
  /** 'level-3' or 'tricky-8123'. */
  protected key = '';
  protected puzzle: P | null = null;
  protected checks = 0;
  protected hints = 0;
  private late = false;
  protected solved = false;
  protected busy = false;
  protected result = h('div', { class: 'result', role: 'status' });
  protected checkBtn: HTMLButtonElement;
  protected hintBtn: HTMLButtonElement;
  private records: Record<string, Solved> = {};
  /** One square per check, for sharing without giving anything away. */
  private squares = '';
  private grid = h('div', { class: 'levels', role: 'group', 'aria-label': 'Levels' });
  private kinds;

  constructor(protected app: App, kind: Exclude<PuzzleKind, 'puzzle'>, private levels: (P & { title: string; note: string })[], words: { check: string; hint: string }) {
    const saved = storage.get(kind);
    if (saved && typeof saved === 'object') for (const [k, v] of Object.entries(saved as Record<string, Solved>)) if (this.valid(k) && Number.isFinite(v?.checks)) this.records[k] = { checks: v.checks, hints: Number(v.hints) || 0, ...(v.late && { late: true }) };
    this.kinds = puzzleKinds(app, kind);
    this.checkBtn = button({ icon: 'compare', label: words.check, kind: 'primary', onClick: () => void this.check() });
    this.hintBtn = button({ icon: 'hint', label: words.hint, onClick: () => {
      if (!this.puzzle || this.solved) return;
      this.hints++;
      this.say(this.giveHint());
      this.app.changed();
    } });
  }
  /** Level picker and endless mode, for the top of the panel. */
  protected top(): HTMLElement[] {
    return [this.kinds.el, section('Levels', this.grid)];
  }
  protected more = () => endless((d) => void this.load(`${d}-${freshSeed()}`));

  protected abstract draft(d: Difficulty, seed: number): P | Promise<P>;
  /** Set the dishes up for `this.puzzle`. */
  protected abstract lay(): void;
  /** Returns whether it is solved, and what to say if not. */
  protected abstract judge(): Promise<{ won: boolean; say: (Node | string)[] }>;
  protected abstract giveHint(): string;
  protected abstract praise(): string;
  protected abstract size(): string;

  /** A puzzle that lives in its own key, such as one a friend drew. */
  protected custom(_key: string): (P & { title: string; note: string }) | null {
    return null;
  }
  /** Called once a custom puzzle is solved. Returns buttons for the solved box. */
  protected customWon(): (HTMLElement | false)[] {
    return [];
  }

  valid(key: string): boolean {
    const n = /^level-(\d{1,2})$/.exec(key);
    return n ? Number(n[1]) >= 1 && Number(n[1]) <= this.levels.length : NEW.test(key) || isPastDate(key);
  }
  private get n(): number {
    return this.key.startsWith('level-') ? Number(this.key.slice(6)) : 0;
  }
  begin(): void {
    this.kinds.sync();
    if (this.key) return;
    const next = this.levels.findIndex((_, i) => !this.records[`level-${i + 1}`]);
    void this.load(`level-${next < 0 ? this.levels.length : next + 1}`);
  }
  async load(key: string): Promise<void> {
    this.key = key;
    this.late = isPastDate(key) && key !== today();
    this.checks = this.hints = 0;
    this.squares = '';
    this.solved = this.busy = false;
    this.puzzle = null;
    this.say('');
    const m = NEW.exec(key);
    this.paint();
    try {
      const day = isPastDate(key) ? dailyDraft(this.id, key) : null;
      const p = m ? await this.draft(m[1] as Difficulty, Number(m[2])) : day ? await this.draft(day.difficulty, day.seed)  : this.custom(key) ?? this.levels[this.n - 1]!;
      if (this.key !== key) return;
      this.puzzle = p;
    } catch {
      if (this.key === key) this.say('This puzzle could not be made. Try another one.');
      return;
    }
    this.lay();
    this.paint();
  }
  protected say(...what: (Node | string)[]): void {
    fill(this.result, what.some((w) => w !== '') && h('p', null, ...what));
  }
  protected async check(): Promise<void> {
    if (!this.puzzle || this.busy || this.solved) return;
    const { key } = this;
    this.busy = true;
    this.paint();
    let verdict: Awaited<ReturnType<typeof this.judge>> | null = null;
    try {
      verdict = await this.judge();
    } catch {
      /* reported below */
    }
    if (this.key !== key) return;
    this.busy = false;
    if (!verdict) this.say('The check did not finish. Try again.');
    else {
      this.checks++;
      this.solved = verdict.won;
      this.squares += verdict.won ? '🟩' : '⬜';
      this.app.chime(verdict.won ? 'win' : 'tick');
      if (verdict.won) {
        const old = this.records[key];
        if (!this.custom(key) && (!old || this.hints < old.hints || (this.hints === old.hints && this.checks < old.checks))) this.records[key] = { checks: this.checks, hints: this.hints, ...((old ? old.late : this.late) && { late: true }) };
        storage.set(this.id, this.records);
        this.kinds.sync();
        this.celebrate();
      } else this.say(...verdict.say);
    }
    this.paint();
  }
  private celebrate(): void {
    const next = this.n > 0 && this.n < this.levels.length;
    const s = this.specimen();
    fill(this.result, h('div', { class: 'win' }, h('strong', null, 'Solved'), h('p', null, `${plural(this.checks, 'check')}, ${plural(this.hints, 'hint')}. ${this.praise()}`),
      h('div', { class: 'row' },
        this.custom(this.key) && this.customWon(),
        next && button({ icon: 'right', label: 'Next puzzle', kind: 'primary', onClick: () => void this.load(`level-${this.n + 1}`) }),
        NEW.test(this.key) && button({ icon: 'dice', label: 'Another one', kind: 'primary', onClick: () => void this.load(`${this.key.split('-')[0]}-${freshSeed()}`) }),
        button({ icon: 'link', label: 'Copy result', onClick: () => this.app.copy(this.resultText(), 'Result copied') }),
        s && button({ icon: 'flask', label: 'Open as a simulation', onClick: () => this.app.open(s) }))));
  }
  private resultText(): string {
    const name = { rulebook: 'Rulebook', recipe: 'Recipe', lamps: 'Lamplighter' }[this.id];
    return `Small Rules: ${name} ${this.n ? `level ${this.n}` : isPastDate(this.key) ? this.key : this.custom(this.key) ? 'made by a player' : 'endless puzzle'}\n${this.squares} ${plural(this.checks, 'check')}, ${plural(this.hints, 'hint')}\n${location.origin}${location.pathname}#${this.link()}`;
  }
  protected paint(): void {
    const day = today();
    fill(this.grid, this.levels.map((l, i) => {
      const k = `level-${i + 1}`;
      return h('button', { type: 'button', class: 'level', title: l.title, 'aria-label': `Level ${i + 1}: ${l.title}${this.records[k] ? ', solved' : ''}`, 'aria-pressed': String(k === this.key), onclick: () => void this.load(k) }, String(i + 1), this.records[k] && icon('check', 12));
    }), h('button', { type: 'button', class: 'level daily', 'aria-pressed': String(this.key === day), onclick: () => void this.load(day) }, 'Daily puzzle', this.records[day] && icon('check', 12)),
      h('button', { type: 'button', class: 'level archive', onclick: () => openCalendar(this.id, this.key, (d) => void this.load(d)) }, 'Earlier days'));
    this.checkBtn.disabled = !this.puzzle || this.busy || this.solved;
    this.hintBtn.disabled = !this.puzzle || this.solved;
    this.stage?.classList.toggle('solved', this.solved);
    this.app.changed();
  }

  caption(): Caption {
    const l = this.levels[this.n - 1] ?? this.custom(this.key);
    if (isPastDate(this.key)) return { title: 'Daily puzzle', note: this.puzzle ? `${longDate(this.key)}. ${dailyDraft(this.id, this.key).difficulty === 'fiendish' ? 'Weekends are harder.' : 'Everyone gets the same one.'}` : 'Making today’s puzzle…', meta: this.puzzle ? `${this.size()} · step ${fmt(this.steps())}` : '' };
    const d = this.key.split('-')[0] ?? '';
    return { title: l ? l.title : 'Endless puzzle', note: l ? l.note : this.puzzle ? `${d.charAt(0).toUpperCase()}${d.slice(1)}. Made from scratch.` : 'Making a puzzle…', meta: this.puzzle ? `${this.size()} · step ${fmt(this.steps())}` : '' };
  }
  link(): string {
    return `p=${this.id}-${this.key}`;
  }
  randomize(): void {}
  undo(): void {}
  redo(): void {}
  canRedo(): boolean {
    return false;
  }
  canUndo(): boolean {
    return false;
  }
  moments(): Moment[] {
    return [];
  }
  stats(): Record<string, number> {
    return {};
  }
  specimen(): Specimen | null {
    return null;
  }
  thumbnail(): string {
    return this.dishes[0]!.thumbnail();
  }
  abstract step(): void;
  abstract render(): void;
  abstract refresh(): void;
  abstract reset(): void;
  abstract steps(): number;
  abstract snapshot(): unknown;
  abstract restore(s: never): void;
}
