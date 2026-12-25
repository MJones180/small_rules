import { dialog } from './controls';
import { fill, h } from './dom';
import { icon, type IconName } from './icons';

export interface Findable {
  name: string;
  /** What kind of thing it is, or where it lives. */
  place: string;
  line?: string;
  /** Words that also lead here, though they are not shown. */
  more?: string;
  icon: IconName;
  run: () => void;
}

const MOST = 40;
const plain = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Everything that has all the words, best matches first. Ties keep the order they came in. */
export function search<T extends Pick<Findable, 'name' | 'place' | 'line' | 'more'>>(items: readonly T[], query: string): T[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const score = (item: T): number => {
    const name = plain(item.name);
    const rest = plain(`${item.place} ${item.line ?? ''}`);
    const more = plain(item.more ?? '');
    let total = name === words.join(' ') ? 10 : 0;
    for (const w of words) {
      if (name.startsWith(w)) total += 5;
      else if (name.includes(` ${w}`)) total += 4;
      else if (name.includes(w)) total += 3;
      else if (` ${rest}`.includes(` ${w}`)) total += 2;
      else if (w.length > 2 && rest.includes(w)) total += 1;
      else if (w.length > 2 && new RegExp(`(^|[^a-z0-9])${w.replace(/[^a-z0-9]/g, '\\$&')}`).test(more)) total += 0.5;
      else return 0;
    }
    return total;
  };
  if (!words.length) return [...items];
  return items.map((item) => ({ item, s: score(item) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.item);
}

/** One box that finds any screen, preset, lesson, or daily puzzle. The list is made on first use. */
export function createFinder(make: () => Findable[]): () => void {
  const box = dialog('Find anything', 'finder');
  let all: Findable[] = [];
  let shown: Findable[] = [];
  let at = 0;
  const list = h('div', { class: 'finder-list', role: 'listbox', id: 'finder-list', 'aria-label': 'Results' });
  const input = h('input', { type: 'text', placeholder: 'Try “coral”, “hawk”, or “lesson”', 'aria-label': 'Find a screen, preset, lesson, or puzzle', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'finder-list', 'aria-autocomplete': 'list', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'go' });
  const mark = (to: number) => {
    at = to;
    [...list.children].forEach((el, i) => el.setAttribute('aria-selected', String(i === at)));
    if (shown.length) input.setAttribute('aria-activedescendant', `find-${at}`);
    else input.removeAttribute('aria-activedescendant');
  };
  const pick = (i: number) => {
    const item = shown[i];
    if (!item) return;
    box.close();
    item.run();
  };
  const paint = () => {
    shown = search(all, input.value).slice(0, MOST);
    fill(list, shown.length
      ? shown.map((f, i) => h('div', { class: 'menu-item', role: 'option', id: `find-${i}`, onclick: () => pick(i), onpointermove: () => at !== i && mark(i) },
        icon(f.icon), h('span', null, h('strong', null, f.name), f.line && h('small', null, f.line)), h('em', null, f.place)))
      : h('p', { class: 'hint' }, 'Nothing by that name. Try a shorter word.'));
    list.scrollTop = 0;
    mark(0);
  };
  input.addEventListener('input', paint);
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter') pick(at);
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && shown.length) {
      mark((at + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length);
      list.children[at]!.scrollIntoView({ block: 'nearest' });
    } else return;
    e.preventDefault();
  });
  box.body.append(input, list);
  return () => {
    all = make();
    input.value = '';
    box.open();
    paint();
    input.focus();
  };
}
