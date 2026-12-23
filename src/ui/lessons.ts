import { changedRules, LESSONS, type Lesson } from '../modes/lessons';
import type { Mode } from '../modes/mode';
import type { Specimen } from '../store/codec';
import { storage } from '../store/storage';
import { button, dialog } from './controls';
import { fill, h } from './dom';
import { icon } from './icons';

const MODE_NAMES = { particles: 'Particles', automata: 'Automata', chemistry: 'Chemistry', lenia: 'Lenia', sand: 'Sand', flock: 'Flocks', slime: 'Slime', creatures: 'Creatures', evolution: 'Evolution', genetics: 'Genetics' };
/** The goal has to hold this many looks in a row, so a lucky flicker does not count. */
const HOLD = 5;

/** The list of lessons, and the card that follows the one in progress. */
export class LessonGuide {
  readonly card = h('section', { class: 'lesson-card', hidden: true, 'aria-label': 'Lesson' });
  private box = dialog('Lessons', 'wide');
  private lesson: Lesson | null = null;
  private from: Specimen | null = null;
  private streak = 0;
  private won = false;
  private done: Set<string>;
  private bar = h('i');
  private status = h('p', { role: 'status' });

  constructor(private o: { start: (l: Lesson) => Specimen; won: () => void }) {
    const saved = storage.get('lessons');
    this.done = new Set(Array.isArray(saved) ? saved.filter((x) => LESSONS.some((l) => l.id === x)) : []);
  }

  open(): void {
    fill(this.box.body,
      h('p', { class: 'hint', style: 'margin-bottom:14px' }, `Short experiments with a goal. ${this.done.size} of ${LESSONS.length} done.`),
      h('ul', { class: 'lessons' }, LESSONS.map((l) => h('li', null, h('button', { type: 'button', onclick: () => { this.box.close(); this.begin(l); } },
        h('strong', null, l.title), this.done.has(l.id) && icon('check', 16), h('span', null, l.goal), h('small', null, MODE_NAMES[l.mode]))))));
    this.box.open();
  }

  private begin(l: Lesson): void {
    this.lesson = null; // stay quiet while the dish is being set up
    this.from = structuredClone(this.o.start(l));
    this.lesson = l;
    this.streak = 0;
    this.won = false;
    this.paint();
    this.card.parentElement?.scrollTo({ top: 0 });
  }
  private end(): void {
    this.lesson = null;
    this.card.hidden = true;
  }

  private paint(showHint = false): void {
    const l = this.lesson!;
    const next = LESSONS[LESSONS.indexOf(l) + 1];
    this.card.classList.toggle('won', this.won);
    this.card.hidden = false;
    fill(this.card,
      h('header', null, h('h2', null, l.title), button({ icon: 'close', label: 'Leave this lesson', iconOnly: true, kind: 'quiet', onClick: () => this.end() })),
      this.won ? h('p', null, l.learned) : [h('p', null, l.brief), h('p', { class: 'goal' }, l.goal)],
      h('div', { class: 'bar' }, this.bar),
      this.status,
      showHint && !this.won && h('p', null, l.hint),
      h('div', { class: 'row' },
        this.won ? next && button({ icon: 'right', label: 'Next lesson', kind: 'primary', onClick: () => this.begin(next) }) : !showHint && button({ icon: 'hint', label: 'Hint', onClick: () => this.paint(true) }),
        button({ icon: 'reset', label: 'Start over', onClick: () => this.begin(l) })));
  }

  /** Called a few times a second with whatever is on screen. */
  update(mode: Mode): void {
    const l = this.lesson;
    if (!l) return;
    this.card.hidden = mode.id !== l.mode;
    if (this.won || mode.id !== l.mode) return;
    const now = mode.specimen()!;
    const reading = { stats: mode.stats(), changed: changedRules(this.from!, now), rules: now.rules as unknown as Record<string, unknown> };
    const broken = l.limit?.(reading) ?? null;
    const share = broken ? 0 : l.progress(reading);
    this.bar.style.width = `${share * 100}%`;
    this.status.className = broken ? 'warn' : 'hint';
    const words = broken ?? `${Math.floor(share * 100)}% of the way`;
    if (this.status.textContent !== words) this.status.textContent = words;
    this.streak = share >= 1 ? this.streak + 1 : 0;
    if (this.streak < HOLD) return;
    this.won = true;
    this.done.add(l.id);
    storage.set('lessons', [...this.done]);
    this.status.className = 'hint';
    this.status.textContent = 'Goal met.';
    this.o.won();
    this.paint();
  }
}
