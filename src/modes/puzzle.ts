import { FingerprintRecorder, type Match } from '../sim/fingerprint';
import { LEVELS } from '../sim/levels';
import { specimenName } from '../sim/names';
import { ParticleSim } from '../sim/particles';
import { blankGuess, hintFor, isGrownKey, PASS, PUZZLE_DISH, puzzleRules, type Puzzle } from '../sim/puzzle';
import { ParticleWatcher, type Moment } from '../sim/watch';
import type { Specimen } from '../store/codec';
import { decodePuzzle } from '../store/codec';
import { isPastDate, longDate, today } from '../store/progress';
import { storage } from '../store/storage';
import { openMaker } from './maker';
import { particleAppearance } from '../ui/appearance';
import { openCalendar } from '../ui/calendar';
import { button, section } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fill, fmt, h, plural } from '../ui/dom';
import { icon } from '../ui/icons';
import { looks } from '../ui/looks';
import { endless, puzzleKinds } from '../ui/puzzle-kinds';
import { MatrixEditor } from '../ui/matrix';
import { speciesMark } from '../ui/species';
import { drawParticles, drawPointer } from '../ui/particle-view';
import { prepare, prepareGrown, score, type Prepared } from './assay';
import { freshSeed, History, type App, type Mode } from './mode';

interface Trial {
  guess: number[];
  match: Match;
}
interface Record_ {
  best: number;
  trials: number;
  hints: number;
  /** A daily puzzle solved after its day. */
  late?: true;
}

/** 'level-3' or a date such as '2026-12-22'. */
type PuzzleKey = string;
const levelKey = (n: number): PuzzleKey => `level-${n}`;
const levelOf = (key: PuzzleKey): number => (key.startsWith('level-') ? Number(key.slice(6)) : 0);

export function isPuzzleKey(key: string): boolean {
  if (isGrownKey(key)) return true;
  if (key.startsWith('level-')) return /^level-\d{1,2}$/.test(key) && levelOf(key) >= 1 && levelOf(key) <= LEVELS.length;
  return isPastDate(key);
}

export class PuzzleMode implements Mode {
  readonly id = 'puzzle';
  readonly rate = 60;
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  private key: PuzzleKey = '';
  private ready: Prepared | null = null;
  private guess: number[] = [];
  private trials: Trial[] = [];
  private hints = 0;
  private solved = false;
  private busy = false;
  private seed = 1;
  /** Set while playing a puzzle someone sent. */
  private made: (Puzzle & { title: string }) | null = null;
  private history = new History<number[]>(() => this.guess);
  private targetSim = new ParticleSim(1, { ...PUZZLE_DISH, species: 2, matrix: [0, 0, 0, 0] });
  private mySim = new ParticleSim(2, { ...PUZZLE_DISH, species: 2, matrix: [0, 0, 0, 0] });
  private targetDish = new Dish('Target creature', 'This is the behavior to match.');
  private myDish = new Dish('Your dish', 'Arrow keys move a cursor, Enter attracts, Shift Enter repels.');
  private notes = [this.targetSim, this.mySim].map((sim) => ({ sim, el: h('div', { class: 'readout' }), speed: [] as number[], clumps: 0 }));
  private late = false;
  private records: Record<PuzzleKey, Record_> = {};

  private levelGrid = h('div', { class: 'levels', role: 'group', 'aria-label': 'Levels' });
  private result = h('div', { class: 'result', role: 'status' });
  private trialList = h('ol', { class: 'trials' });
  private matrix = new MatrixEditor((i, v) => this.edit(i, v), 0.1);
  private compareBtn = button({ icon: 'compare', label: 'Compare dishes', kind: 'primary', onClick: () => void this.compare() });
  private hintBtn = button({ icon: 'hint', label: 'Hint for this value', onClick: () => this.hint() });

  private kinds;
  private appearance = particleAppearance({ species: () => this.puzzle?.species ?? 2 });

  constructor(private app: App) {
    this.kinds = puzzleKinds(app, 'puzzle');
    const saved = storage.get('puzzles');
    if (saved && typeof saved === 'object') {
      for (const [k, v] of Object.entries(saved as Record<string, Record_>)) {
        if (isPuzzleKey(k) && Number.isFinite(v?.best)) this.records[k] = { best: v.best, trials: Number(v.trials) || 1, hints: Number(v.hints) || 0, ...(v.late && { late: true }) };
      }
    }
    for (const [dish, sim] of [[this.targetDish, () => this.targetSim], [this.myDish, () => this.mySim]] as const) {
      dish.setWorld(PUZZLE_DISH.width, PUZZLE_DISH.height);
      const pull = (x: number, y: number, s: number) => (sim().pointer = { x, y, strength: s * 0.9, radius: 110 });
      dish.onPress = (p) => pull(p.x, p.y, p.alt ? -1 : 1);
      dish.onDrag = (p) => pull(p.x, p.y, sim().pointer.strength < 0 ? -1 : 1);
      dish.onRelease = () => (sim().pointer.strength = 0);
    }
    this.stage = h(
      'div',
      { class: 'pair' },
      h('figure', null, h('figcaption', null, 'Target'), this.targetDish.el, this.notes[0]!.el),
      h('figure', null, h('figcaption', null, 'Your dish'), this.myDish.el, this.notes[1]!.el),
    );
    this.panel = h(
      'div',
      { class: 'panel-inner' },
      this.kinds.el,
      section('Levels', this.levelGrid, button({ icon: 'puzzle', label: 'Make a puzzle for a friend', onClick: () => openMaker(this.app) })),
      section(
        'Rules of attraction',
        h('p', { class: 'hint' }, 'Dashed values are unknown. Adjust them until your dish behaves like the target. Particles never line up exactly, so watch spacing, speed, and clumps.'),
        this.matrix.el,
        h('div', { class: 'row' }, this.compareBtn, this.hintBtn),
        this.result,
      ),
      section('Trials', this.trialList),
      endless((d) => void this.load(`grow-${d}-${freshSeed()}`)),
      this.appearance.el,
    );
  }

  /** Called when the mode is shown, so its worker only starts if needed. */
  begin(): void {
    this.kinds.sync();
    if (this.key) return;
    const next = LEVELS.findIndex((_, i) => !this.records[levelKey(i + 1)]);
    void this.load(levelKey(next < 0 ? LEVELS.length : next + 1));
  }

  async load(key: PuzzleKey): Promise<void> {
    this.key = key;
    this.late = isPastDate(key) && key !== today();
    this.made = key.startsWith('made-') ? decodePuzzle(key.slice(5)) : null;
    this.ready = null;
    this.trials = [];
    this.hints = 0;
    this.solved = false;
    this.busy = false;
    this.history.clear();
    const n = levelOf(key);
    // Levels can show right away. A daily puzzle has to be grown first.
    const known = this.made ?? LEVELS[n - 1];
    if (known) this.lay(known);
    else this.stage.classList.add('growing');
    this.paint();
    try {
      const ready = await (known ? prepare(this.puzzle!) : this.loadDaily(key));
      if (this.key !== key) return;
      this.ready = ready;
      if (!known) this.lay(ready.puzzle);
    } catch {
      if (this.key === key) fill(this.result, h('p', null, 'This puzzle could not be prepared. Pick it again to retry.'));
      return;
    }
    this.stage.classList.remove('growing');
    this.paint();
  }

  private async loadDaily(date: string): Promise<Prepared> {
    if (isGrownKey(date)) return prepareGrown(date);
    const cached = storage.get('daily') as (Prepared & { date: string; version: number }) | null;
    if (cached?.date === date && cached.version === 2 && cached.puzzle?.matrix && cached.target?.spacing) return cached;
    const ready = await prepareGrown(date);
    storage.set('daily', { ...ready, date, version: 2 });
    return ready;
  }

  private puzzle: Puzzle | null = null;

  private lay(p: Puzzle): void {
    const { species, matrix, hidden, seed } = p;
    this.puzzle = { species, matrix, hidden, seed };
    this.guess = blankGuess(this.puzzle);
    this.seed = seed;
    this.matrix.setEditable(hidden);
    this.stage.classList.remove('growing');
    this.restart();
  }

  private restart(): void {
    const p = this.puzzle;
    if (!p) return;
    this.targetSim.reset(this.seed, puzzleRules(p));
    this.mySim.reset(this.seed + 1, puzzleRules(p, this.guess));
    this.matrix.set(p.species, this.guess);
    this.appearance.sync();
  }

  private edit(i: number, v: number): void {
    this.history.record(this.guess, `m${i}`);
    this.guess = this.guess.map((old, k) => (k === i ? v : old));
    this.mySim.setRules(puzzleRules(this.puzzle!, this.guess));
    if (!this.solved) fill(this.result);
    this.app.changed();
  }

  private setGuess(guess: number[]): void {
    this.guess = [...guess];
    this.mySim.setRules(puzzleRules(this.puzzle!, this.guess));
    this.matrix.set(this.puzzle!.species, this.guess);
    this.app.changed();
  }

  private async compare(): Promise<void> {
    if (!this.ready || this.busy) return;
    const { key, ready } = this;
    const guess = [...this.guess];
    this.busy = true;
    this.paint();
    let match: Match | null = null;
    try {
      match = await score(ready, guess);
    } catch {
      /* reported below */
    }
    if (this.key !== key) return;
    this.busy = false;
    if (!match) {
      this.paint();
      fill(this.result, h('p', null, 'The comparison did not finish. Try again.'));
      return;
    }
    this.trials.push({ guess, match });
    const won = match.total >= PASS;
    if (won && !this.solved) {
      this.solved = true;
      const old = this.records[key];
      const now = { best: Math.round(match.total), trials: this.trials.length, hints: this.hints, ...((old ? old.late : this.late) && { late: true as const }) };
      if (!this.made && (!old || now.hints < old.hints || (now.hints === old.hints && now.trials < old.trials))) this.records[key] = now;
      if (!this.made) storage.set('puzzles', this.records);
      this.kinds.sync();
    }
    this.app.chime(won ? 'win' : 'tick');
    this.paint();
  }

  private hint(): void {
    const p = this.puzzle;
    const i = this.matrix.selection;
    if (!p || !p.hidden.includes(i)) return;
    this.hints++;
    const hint = hintFor(p, this.guess, i);
    this.matrix.setNote(i, { higher: '↑', lower: '↓', close: '✓' }[hint]);
    if (!this.solved) fill(this.result, h('p', null, { higher: 'The true value is higher.', lower: 'The true value is lower.', close: 'This value is right.' }[hint]));
    this.app.changed();
  }

  private paint(): void {
    const n = levelOf(this.key);
    const mark = (key: PuzzleKey) => this.records[key] && icon('check', 12);
    fill(
      this.levelGrid,
      LEVELS.map((l, i) => h('button', { type: 'button', class: 'level', title: l.title, 'aria-label': `Level ${i + 1}: ${l.title}${this.records[levelKey(i + 1)] ? ', solved' : ''}`, 'aria-pressed': String(n === i + 1), onclick: () => void this.load(levelKey(i + 1)) }, String(i + 1), mark(levelKey(i + 1)))),
      h('button', { type: 'button', class: 'level daily', 'aria-pressed': String(this.key === today()), onclick: () => void this.load(today()) }, 'Daily puzzle', mark(today())),
      h('button', { type: 'button', class: 'level archive', onclick: () => openCalendar('puzzle', this.key, (d) => void this.load(d)) }, 'Earlier days'),
    );
    this.compareBtn.disabled = !this.ready || this.busy;
    this.compareBtn.querySelector('span')!.textContent = this.busy ? 'Comparing…' : this.ready ? 'Compare dishes' : n || this.made ? 'Preparing…' : isGrownKey(this.key) ? 'Growing a puzzle…' : this.key === today() ? 'Growing today’s puzzle…' : 'Growing that day’s puzzle…';
    this.hintBtn.disabled = !this.ready;
    this.stage.classList.toggle('solved', this.solved);
    this.paintResult();
    fill(
      this.trialList,
      this.trials.length === 0 && h('li', { class: 'empty' }, `No guesses yet. Set your values, then press Compare dishes. ${PASS}% or better solves the puzzle.`),
      this.trials.map((t, i) => {
        const part = (label: string, v: number) => h('span', null, label, ' ', h('b', null, `${Math.round(v)}%`));
        return h(
          'li',
          null,
          h('button', { type: 'button', title: 'Return to these values', onclick: () => { this.history.record(this.guess, `trial${i}`); this.setGuess(t.guess); } },
            h('span', { class: 'trial-n' }, `Trial ${i + 1}`),
            h('span', { class: `meter${t.match.total >= PASS ? ' pass' : ''}`, style: `--pass:${PASS}%` }, h('i', { style: `width:${t.match.total}%` })),
            h('b', { class: 'trial-score' }, `${Math.floor(t.match.total)}%`),
            h('span', { class: 'trial-parts' }, part('Spacing', t.match.spacing), part('Motion', t.match.motion), part('Clumps', t.match.clusters))),
        );
      }).reverse(),
    );
    this.app.changed();
  }

  private paintResult(): void {
    const last = this.trials.at(-1);
    const n = levelOf(this.key);
    if (this.solved) {
      const win = [...this.trials].find((t) => t.match.total >= PASS)!;
      fill(
        this.result,
        h('div', { class: 'win' },
          h('strong', null, `Solved with a ${Math.floor(win.match.total)}% match`),
          h('p', null, `${plural(this.trials.indexOf(win) + 1, 'trial')}, ${plural(this.hints, 'hint')}. ${win.guess.every((v, i) => Math.abs(v - this.puzzle!.matrix[i]!) < 0.05) ? 'You found the exact rules.' : 'Your rules differ from the original but behave the same.'}`),
          h('div', { class: 'row' },
            n > 0 && n < LEVELS.length && button({ icon: 'right', label: 'Next puzzle', kind: 'primary', onClick: () => void this.load(levelKey(n + 1)) }),
            isGrownKey(this.key) && button({ icon: 'dice', label: 'Another one', kind: 'primary', onClick: () => void this.load(`grow-${this.key.split('-')[1]}-${freshSeed()}`) }),
            button({ icon: 'link', label: 'Copy result', onClick: () => this.app.copy(this.resultText(), 'Result copied') }),
            button({ icon: 'flask', label: 'Open in lab', onClick: () => this.app.open(this.specimen()!) }))),
      );
    } else if (this.busy) fill(this.result, h('p', null, 'Growing two fresh dishes with your rules…'));
    else if (last) {
      const parts = [['spacing', last.match.spacing], ['motion', last.match.motion], ['clumps', last.match.clusters]] as const;
      const worst = [...parts].sort((a, b) => a[1] - b[1])[0]![0];
      fill(this.result, h('p', null, h('strong', null, `${Math.floor(last.match.total)}% match. `), `The biggest difference is ${{ spacing: 'how far apart the species sit', motion: 'how fast they move and who chases whom', clumps: 'the number and size of clumps' }[worst]}.`));
    } else fill(this.result);
  }

  private resultText(): string {
    const n = levelOf(this.key);
    const upTo = this.trials.slice(0, this.trials.findIndex((t) => t.match.total >= PASS) + 1);
    const bars = upTo.map((t) => (t.match.total >= PASS ? '🟩' : t.match.total >= 60 ? '🟨' : '⬜')).join('');
    return `Small Rules: Attraction ${n ? `level ${n}` : this.made ? this.made.title || 'puzzle' : isGrownKey(this.key) ? 'endless puzzle' : this.key}\n${bars} ${Math.floor(upTo.at(-1)?.match.total ?? 0)}%, ${plural(this.hints, 'hint')}\n${location.origin}${location.pathname}#${this.link()}`;
  }

  get dishes() {
    return [this.targetDish, this.myDish];
  }
  steps(): number {
    return this.mySim.steps;
  }
  snapshot(): unknown {
    return { target: this.targetSim.snapshot(), mine: this.mySim.snapshot(), puzzle: this.puzzle };
  }
  restore(s: never): void {
    const { target, mine, puzzle } = s as { target: ReturnType<ParticleSim['snapshot']>; mine: ReturnType<ParticleSim['snapshot']>; puzzle: Puzzle };
    if (puzzle !== this.puzzle || !puzzle) return;
    this.targetSim.restore(target);
    // Going back in time does not undo the player's guess.
    this.mySim.restore({ ...mine, rules: puzzleRules(puzzle, this.guess) });
    this.app.changed();
  }
  private watcher = new ParticleWatcher();
  private heard = 0;
  /** Notes only. Working out what is happening is the puzzle. */
  moments(): Moment[] {
    if (Math.abs(this.mySim.steps - this.heard) < 40) return [];
    this.heard = this.mySim.steps;
    return this.watcher.look(this.mySim, looks.names()).flatMap((m) => (m.note ? [{ note: m.note }] : []));
  }
  stats(): Record<string, number> {
    return this.mySim.stats();
  }

  step(): void {
    this.targetSim.step();
    this.mySim.step();
  }
  render(): void {
    if (!this.puzzle) return;
    for (const [dish, sim] of [[this.targetDish, this.targetSim], [this.myDish, this.mySim]] as const) {
      drawParticles(dish.ctx, sim, dish.scale);
      drawPointer(dish.ctx, sim, dish.scale);
      dish.drawCursor();
    }
  }
  /** Field notes under each dish: rolling averages of what the player could measure by eye. */
  refresh(): void {
    if (!this.puzzle) return;
    for (const note of this.notes) {
      const { sim } = note;
      const S = sim.rules.species;
      const sum = new Array<number>(S).fill(0);
      for (let i = 0; i < sim.n; i++) sum[sim.species[i]!]! += Math.hypot(sim.vx[i]!, sim.vy[i]!);
      const rec = new FingerprintRecorder(S);
      rec.sample(sim);
      const blend = (old: number | undefined, v: number) => (old === undefined || sim.steps < 60 ? v : old + (v - old) * 0.12);
      note.speed = sum.map((v, s) => blend(note.speed[s], (v / sim.n) * S));
      note.clumps = blend(note.clumps, rec.clumps(sim.n).count);
      fill(
        note.el,
        h('span', { class: 'readout-label' }, 'Speed'),
        note.speed.map((v, s) => h('span', { title: `Average speed of ${looks.names()[s]!.toLowerCase()}` }, speciesMark(s), h('b', null, v.toFixed(2)))),
        h('span', { class: 'readout-label' }, 'Clumps'),
        h('span', { title: 'Groups of three or more touching particles' }, h('b', null, String(Math.round(note.clumps)))),
      );
    }
  }
  reset(seed = this.seed): void {
    this.seed = seed;
    this.restart();
    this.app.changed();
  }
  randomize(): void {
    if (!this.puzzle) return;
    this.history.record(this.guess, `random${freshSeed()}`);
    this.setGuess(this.guess.map((v, i) => (this.puzzle!.hidden.includes(i) ? Math.round(Math.random() * 20 - 10) / 10 : v)));
  }
  undo(): void {
    this.goTo(this.history.undo());
  }
  redo(): void {
    this.goTo(this.history.redo());
  }
  private goTo(before: ReturnType<typeof this.history.undo>): void {
    if (before) this.setGuess(before);
  }
  canUndo(): boolean {
    return this.history.size > 0;
  }
  canRedo(): boolean {
    return this.history.undoneSize > 0;
  }
  caption() {
    const n = levelOf(this.key);
    const level = LEVELS[n - 1];
    return {
      title: level ? level.title : this.made ? this.made.title || 'Untitled puzzle' : isGrownKey(this.key) ? 'Endless puzzle' : 'Daily puzzle',
      note: level ? level.note : this.made ? 'Someone made this one for you.' : isGrownKey(this.key) ? (this.puzzle ? 'Grown from scratch, then checked for fairness.' : 'This takes a few seconds. Many candidates turn out dull or unfair.') : longDate(this.key),
      meta: `${this.puzzle ? `${plural(this.puzzle.species, 'species', 'species')} · ${plural(this.puzzle.hidden.length, 'hidden rule')}` : ''} · step ${fmt(this.mySim.steps)}`,
    };
  }
  /** The creature can only be kept once its rules are known. */
  specimen(): Specimen | null {
    if (!this.solved || !this.puzzle) return null;
    return { mode: 'particles', name: specimenName(this.puzzle.seed), seed: this.puzzle.seed, rules: puzzleRules(this.puzzle) };
  }
  thumbnail(): string {
    return this.targetDish.thumbnail();
  }
  link(): string {
    return this.made ? `c=${this.key.slice(5)}` : `p=${this.key}`;
  }
}
