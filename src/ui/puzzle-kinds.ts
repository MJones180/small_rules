import type { App, PuzzleKind } from '../modes/mode';
import { LEVELS } from '../sim/levels';
import { DIFFICULTIES, type Difficulty } from '../sim/puzzle';
import { RECIPE_LEVELS } from '../sim/recipe';
import { RULEBOOK_LEVELS } from '../sim/rulebook';
import { storage } from '../store/storage';
import { button, section, segmented, tip } from './controls';
import { h } from './dom';

const KINDS: { id: PuzzleKind; store: string; name: string; line: string; levels: number }[] = [
  { id: 'puzzle', store: 'puzzles', name: 'Attraction', line: 'What do these particles feel?', levels: LEVELS.length },
  { id: 'rulebook', store: 'rulebook', name: 'Rulebook', line: 'Which rules is this grid following?', levels: RULEBOOK_LEVELS.length },
  { id: 'recipe', store: 'recipe', name: 'Recipe', line: 'What is this pattern made from?', levels: RECIPE_LEVELS.length },
];

/** The switch between kinds of puzzle, at the top of each one's panel. */
export function puzzleKinds(app: App, current: PuzzleKind): { el: HTMLElement; sync(): void } {
  const pick = segmented({ label: 'Kind of puzzle', options: KINDS.map((k) => ({ value: k.id, label: k.name })), value: current, onChange: (id) => {
    app.visit(id);
    // This screen keeps its own setting for when the player comes back.
    pick.set(current);
  } });
  pick.el.classList.add('wide');
  const note = h('p', { class: 'hint' });
  const sync = () => {
    const k = KINDS.find((o) => o.id === current)!;
    const done = Object.keys((storage.get(k.store) ?? {}) as object).filter((key) => key.startsWith('level-')).length;
    note.textContent = `${k.line} ${done} of ${k.levels} levels solved.`;
  };
  sync();
  return { el: section('Kind of puzzle', pick.el, note), sync };
}

/** Pick a difficulty and get a puzzle nobody has seen. */
export function endless(onNew: (d: Difficulty) => void): HTMLElement {
  let level: Difficulty = 'gentle';
  const names: Record<Difficulty, string> = { gentle: 'Gentle', tricky: 'Tricky', fiendish: 'Fiendish' };
  return section('Endless', segmented({ label: 'Difficulty', options: DIFFICULTIES.map((d) => ({ value: d, label: names[d] })), value: level, onChange: (v) => (level = v) }).el, h('div', { class: 'row' }, button({ icon: 'dice', label: 'New puzzle', onClick: () => onNew(level) })), tip('Makes a fresh puzzle and checks that it can be solved. Share sends the same one to a friend.'));
}
