import { JOURNEY, STEPS, type JourneyStep } from '../modes/journey';
import { LESSONS } from '../modes/lessons';
import { GAMES } from '../modes/plays';
import { LEVELS } from '../sim/levels';
import { RECIPE_LEVELS } from '../sim/recipe';
import { RULEBOOK_LEVELS } from '../sim/rulebook';
import { doneSteps, lessonsDone, levelsSolved, starsWon, streak } from '../store/progress';
import { backupControls } from './backup';
import { button } from './controls';
import { fill, h, plural } from './dom';
import { icon } from './icons';

const KIND = (s: JourneyStep): string => ('lesson' in s.task ? 'Lesson' : 'game' in s.task ? 'Game' : 'tryOut' in s.task ? 'Try it' : 'Puzzle');

/** One path through the whole app, and how far along it you are. */
export class JourneyPage {
  private inner = h('div', { class: 'overview-inner journey' });
  readonly el = h('div', { class: 'overview', role: 'region', 'aria-label': 'Journey' }, this.inner);
  private backup = backupControls();
  constructor(private o: { go: (s: JourneyStep) => void }) {}

  paint(): void {
    const done = doneSteps();
    const count = STEPS.filter(done).length;
    const next = STEPS.find((s) => !done(s));
    const stars = Object.values(starsWon()).reduce((a, b) => a + b, 0);
    const maxStars = GAMES.reduce((n, g) => n + g.levels.length * 3, 0);
    const levels = LEVELS.length + RULEBOOK_LEVELS.length + RECIPE_LEVELS.length;
    const solved = levelsSolved('puzzle') + levelsSolved('rulebook') + levelsSolved('recipe');
    const tile = (value: string, of: string, label: string) => h('li', null, h('b', null, value), of && h('span', null, of), h('small', null, label));
    fill(this.inner,
      h('h1', null, 'The journey'),
      h('p', { class: 'lead' }, `One path through everything here, in ${JOURNEY.length} short chapters. Each idea comes with something to try, something to work out, or something to win. Skip around as much as you like.`),
      h('div', { class: 'journey-top' },
        h('div', { class: 'journey-next' },
          h('div', { class: 'bar', role: 'progressbar', 'aria-label': 'Journey', 'aria-valuemin': 0, 'aria-valuemax': STEPS.length, 'aria-valuenow': count }, h('i', { style: `width:${(count / STEPS.length) * 100}%` })),
          h('p', null, next ? `${count} of ${plural(STEPS.length, 'step')} done` : 'You have finished the whole journey.'),
          next && button({ icon: 'play', label: `${count ? 'Next' : 'Begin'}: ${next.title}`, kind: 'primary', onClick: () => this.o.go(next) })),
        h('ul', { class: 'tally' },
          tile(String(lessonsDone().length), `of ${LESSONS.length}`, 'Lessons'), tile(String(solved), `of ${levels}`, 'Puzzle levels'), tile(String(stars), `of ${maxStars}`, 'Game stars'), tile(String(streak()), '', 'Day streak'))),
      h('ol', { class: 'chapters' }, JOURNEY.map((c, i) => h('li', null,
        h('header', null, h('span', { class: 'chapter-n', 'aria-hidden': 'true' }, String(i + 1)), h('div', null, h('h2', null, c.title), h('p', null, c.idea))),
        h('ul', { class: 'steps' }, c.steps.map((s) => h('li', null, h('button', { type: 'button', class: done(s) ? 'done' : s === next ? 'next' : '', onclick: () => this.o.go(s) },
          h('span', { class: 'tick' }, done(s) && icon('check', 14)), h('span', { class: 'step-words' }, h('strong', null, s.title), h('small', null, s.why)), h('em', null, done(s) ? 'Done' : KIND(s))))))))),
      this.backup);
  }
}
