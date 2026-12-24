import type { PuzzleKind } from '../modes/mode';
import { dateKey, FIRST_DAY, isPastDate, longDate, solvedKeys, today } from '../store/progress';
import { button, dialog } from './controls';
import { fill, h, plural } from './dom';
import { icon } from './icons';
import { NAMES } from './overview';

let box: ReturnType<typeof dialog> | null = null;

/** Every daily puzzle so far, a month at a time. */
export function openCalendar(kind: PuzzleKind, current: string, load: (day: string) => void): void {
  box ??= dialog('Daily puzzles', 'small calendar');
  const { body, open, close } = box;
  const now = today();
  const solved = new Set(solvedKeys(kind));
  // Noon, so that no clock change can move a day.
  const from = new Date(`${isPastDate(current) ? current : now}T12:00:00`);
  const paint = (year: number, month: number, focus?: 'Earlier month' | 'Later month') => {
    const first = new Date(year, month, 1, 12);
    const days = Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => dateKey(new Date(year, month, i + 1, 12)));
    const step = (by: number, label: 'Earlier month' | 'Later month', off: boolean) => {
      const b = button({ icon: by < 0 ? 'left' : 'right', label, iconOnly: true, kind: 'quiet', onClick: () => {
        const to = new Date(year, month + by, 1);
        paint(to.getFullYear(), to.getMonth(), label);
      } });
      b.disabled = off;
      return b;
    };
    const count = days.filter((d) => solved.has(d)).length;
    fill(body,
      h('div', { class: 'calendar-head' }, step(-1, 'Earlier month', days[0]! <= FIRST_DAY), h('strong', { 'aria-live': 'polite' }, first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })), step(1, 'Later month', days.at(-1)! >= now)),
      h('div', { class: 'calendar-days' },
        ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => h('span', { class: 'weekday', 'aria-hidden': 'true' }, d)),
        days.map((d, i) => {
          const b = h('button', { type: 'button', class: `level${d === now ? ' today' : ''}`, style: i ? undefined : `grid-column-start:${first.getDay() + 1}`, 'aria-label': `${longDate(d)}${solved.has(d) ? ', solved' : ''}`, 'aria-pressed': String(d === current), onclick: () => { close(); load(d); } }, solved.has(d) ? icon('check', 16) : String(i + 1));
          b.disabled = !isPastDate(d);
          return b;
        })),
      h('p', { class: 'hint' }, `${NAMES[kind]}. ${count ? `${plural(count, 'day')} solved this month. ` : ''}Only a puzzle solved on its own day counts toward your streak.`));
    if (focus) {
      const b = body.querySelector<HTMLButtonElement>(`[aria-label='${focus}']`)!;
      (b.disabled ? body.querySelector<HTMLButtonElement>('.calendar-head button:not(:disabled)') : b)?.focus();
    }
  };
  paint(from.getFullYear(), from.getMonth());
  open();
}
