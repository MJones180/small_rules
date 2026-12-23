import { ParticleSim } from '../sim/particles';
import { draftPuzzle, puzzleRules, type Puzzle, type Verdict } from '../sim/puzzle';
import { Rng } from '../sim/rng';
import { encodePuzzle } from '../store/codec';
import { button, dialog, field, segmented } from '../ui/controls';
import { h } from '../ui/dom';
import { MatrixEditor } from '../ui/matrix';
import { drawParticles } from '../ui/particle-view';
import { check } from './assay';
import { freshSeed, type App } from './mode';

const VERDICTS: Record<Verdict, string> = {
  ok: 'Fair. The right answer wins and guessing does not.',
  static: 'Too still. Almost nothing moves, so there is little to go on. Try stronger or less mutual feelings.',
  blob: 'Everything collapses into one blob, so different rules look the same. Add some repulsion.',
  dust: 'Nothing forms groups, so different rules look the same. Add some attraction.',
  'zero passes': 'Too easy. Leaving the hidden values at 0 nearly wins already. Hide stronger ones.',
  inconsistent: 'Unfair. The same rules turn out differently from run to run, so the right answer might not win.',
};

/** Random rules, preferring ones where something keeps moving. */
function lively(species: number): Puzzle {
  let best!: Puzzle;
  let most = -1;
  for (let k = 0; k < 6 && most < 0.4; k++) {
    const p = draftPuzzle(new Rng(freshSeed()), species, species === 2 ? 2 : 3);
    const sim = new ParticleSim(p.seed, puzzleRules(p));
    for (let i = 0; i < 250; i++) sim.step();
    const { speed } = sim.stats();
    if (speed! > most) [best, most] = [p, speed!];
  }
  return best;
}

let current: { open(): void } | null = null;
export function openMaker(app: App): void {
  current ??= create(app);
  current.open();
}

/** Write rules, hide some of them, and send the result to a friend. */
function create(app: App) {
  const box = dialog('Make a puzzle', 'wide maker');
  let puzzle: Puzzle = lively(2);
  let frame = 0;
  let turn = 0; // changes with every edit, so late answers are ignored
  const sim = new ParticleSim(puzzle.seed, puzzleRules(puzzle));
  const canvas = h('canvas', { width: 720, height: 720, role: 'img', 'aria-label': 'Preview of the target dish' });
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const title = h('input', { type: 'text', maxlength: 40, placeholder: 'Untitled puzzle', id: 'maker-title' });
  const verdict = h('p', { class: 'hint', role: 'status' });

  const matrix = new MatrixEditor((i, v) => {
    puzzle = { ...puzzle, matrix: puzzle.matrix.map((old, k) => (k === i ? v : old)) };
    sim.setRules(puzzleRules(puzzle));
    paint();
  }, 0.1);
  matrix.onSelect = () => paintHide();
  const hideBtn = button({ icon: 'puzzle', label: 'Hide this value', onClick: () => {
    const i = matrix.selection;
    const hidden = puzzle.hidden.includes(i) ? puzzle.hidden.filter((k) => k !== i) : [...puzzle.hidden, i].sort((a, b) => a - b);
    puzzle = { ...puzzle, hidden };
    paint();
  } });
  const paintHide = () => {
    const hidden = puzzle.hidden.includes(matrix.selection);
    hideBtn.setAttribute('aria-pressed', String(hidden));
    hideBtn.querySelector('span')!.textContent = hidden ? 'Hidden from your friend' : 'Hide this value';
  };
  const kinds = segmented<number>({ label: 'Species', options: [{ value: 2, label: '2' }, { value: 3, label: '3' }], value: 2, onChange: (v) => suggest(v) });
  const checkBtn = button({ icon: 'compare', label: 'Check that it is fair', onClick: () => void run() });
  const copyBtn = button({ icon: 'link', label: 'Copy puzzle link', kind: 'primary', onClick: () => app.copy(`${location.origin}${location.pathname}#c=${encodePuzzle(puzzle, title.value.trim())}`, 'Puzzle link copied') });

  const suggest = (species: number) => {
    puzzle = lively(species);
    sim.reset(puzzle.seed, puzzleRules(puzzle));
    matrix.setEditable(undefined);
    paint();
  };
  const paint = () => {
    turn++;
    matrix.set(puzzle.species, puzzle.matrix);
    puzzle.matrix.forEach((_, i) => matrix.setNote(i, puzzle.hidden.includes(i) ? '?' : ''));
    kinds.set(puzzle.species);
    paintHide();
    copyBtn.disabled = puzzle.hidden.length === 0;
    checkBtn.disabled = puzzle.hidden.length === 0;
    verdict.textContent = puzzle.hidden.length ? 'Not checked yet. A quick check catches puzzles that cannot be solved by watching.' : 'Hide at least one value to make this a puzzle.';
  };
  const run = async () => {
    const mine = turn;
    checkBtn.disabled = true;
    verdict.textContent = 'Growing test dishes…';
    let words = 'The check did not finish. Try again.';
    try {
      words = VERDICTS[await check(puzzle)];
    } catch {
      /* reported above */
    }
    if (mine !== turn) return;
    verdict.textContent = words;
    checkBtn.disabled = false;
  };

  box.body.append(
    h('figure', null, canvas, h('figcaption', { class: 'hint' }, 'Your friend sees this dish as the target.')),
    h('div', { class: 'maker-side' },
      h('label', { class: 'field stacked' }, h('span', { class: 'field-label' }, 'Title'), title),
      field('Species', kinds.el),
      matrix.el,
      h('div', { class: 'row' }, hideBtn, button({ icon: 'shuffle', label: 'Suggest rules', onClick: () => suggest(puzzle.species) })),
      verdict,
      h('div', { class: 'row' }, copyBtn, checkBtn),
      h('p', { class: 'hint' }, 'The link holds the whole puzzle, answer included, in scrambled form. A determined friend could dig it out.')),
  );
  const loop = () => {
    sim.step();
    drawParticles(ctx, sim, canvas.width / sim.rules.width);
    frame = requestAnimationFrame(loop);
  };
  box.onClose(() => cancelAnimationFrame(frame));
  return {
    open() {
      paint();
      box.open();
      cancelAnimationFrame(frame);
      loop();
    },
  };
}
