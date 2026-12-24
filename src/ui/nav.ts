import type { ModeId, PuzzleKind } from '../modes/mode';
import { isPuzzleKind, PUZZLE_KINDS } from '../modes/mode';
import { GAMES } from '../modes/plays';
import { solvedToday, streak } from '../store/progress';
import { fill, h, plural } from './dom';
import { icon, type IconName } from './icons';
import { GROUPS, LINES, NAMES } from './overview';

type MenuId = 'sims' | 'puzzles' | 'games';
export type Page = 'overview' | 'journey';
const SIM_GROUPS = GROUPS.filter((g) => g.title !== 'To play');
/** Number keys follow the order of the menu. */
export const SIMS: ModeId[] = SIM_GROUPS.flatMap((g) => g.screens);
export const SIM_KEYS = '1234567890-';

/** The top bar: two pages, and three menus that hold everything else. */
export class Nav {
  readonly el = h('nav', { 'aria-label': 'Main' });
  private pages = new Map<Page, HTMLButtonElement>();
  private tabs = new Map<MenuId, { button: HTMLButtonElement; where: HTMLElement; menu: HTMLElement; before?: () => void }>();
  private items = new Map<string, HTMLButtonElement>();
  private open: MenuId | null = null;

  constructor(o: { page: (p: Page) => void; go: (id: ModeId) => void; game: (name: string) => void; daily: (kind: PuzzleKind) => void }) {
    const page = (id: Page, label: string) => {
      const b = h('button', { type: 'button', class: 'tab', onclick: () => { this.close(); o.page(id); } }, label);
      this.pages.set(id, b);
      return b;
    };
    const sims = h('div', { class: 'menu-columns' }, SIM_GROUPS.map((g) => this.column(g.title, g.screens.map((id) => this.item(id, NAMES[id], LINES[id], { key: SIM_KEYS[SIMS.indexOf(id)], run: () => o.go(id) })), g.about)));
    const daily = h('div', { class: 'menu-list' });
    const foot = h('p', { class: 'menu-foot' });
    const paintDaily = () => {
      fill(daily, PUZZLE_KINDS.map((k) => this.item(`daily:${k}`, NAMES[k], '', { icon: solvedToday(k) ? 'check' : 'dice', note: solvedToday(k) ? 'Solved' : 'Play', run: () => o.daily(k) })));
      const n = streak();
      foot.textContent = n ? `${plural(n, 'day')} in a row. Any one of these keeps it going.` : 'Solve one a day to start a streak.';
    };
    const puzzles = h('div', { class: 'menu-columns' },
      this.column('Solve', PUZZLE_KINDS.map((id) => this.item(id, NAMES[id], LINES[id], { run: () => o.go(id) }))),
      h('section', null, h('h3', null, 'Today’s puzzles'), daily, foot));
    const games = h('div', { class: 'menu-columns' }, this.column('Play', GAMES.map((g) => this.item(`game:${g.id}`, g.name, g.line, { icon: g.icon, run: () => o.game(g.name) }))));
    this.el.append(page('overview', 'Overview'), page('journey', 'Journey'), this.tab('sims', 'Simulations', sims), this.tab('puzzles', 'Puzzles', puzzles, paintDaily), this.tab('games', 'Games', games));
    document.addEventListener('pointerdown', (e) => {
      if (this.open && !this.el.contains(e.target as Node)) this.close();
    });
    this.el.addEventListener('focusout', (e) => {
      if (this.open && e.relatedTarget && !this.el.contains(e.relatedTarget as Node)) this.close();
    });
    this.el.addEventListener('keydown', (e) => this.onKey(e));
  }

  private column(title: string, items: HTMLElement[], about?: string): HTMLElement {
    return h('section', null, h('h3', null, title), about && h('p', { class: 'menu-about' }, about), h('div', { class: 'menu-list' }, items));
  }
  private item(id: string, name: string, line: string, o: { key?: string; icon?: IconName; note?: string; run: () => void }): HTMLButtonElement {
    const b = h('button', { type: 'button', class: 'menu-item', onclick: () => { this.close(); o.run(); } },
      o.icon && icon(o.icon, 18), h('span', null, h('strong', null, name), line && h('small', null, line)), o.key ? h('kbd', null, o.key) : o.note && h('em', null, o.note));
    this.items.set(id, b);
    return b;
  }
  private tab(id: MenuId, label: string, content: HTMLElement, before?: () => void): HTMLElement {
    const menu = h('div', { class: `menu menu-${id}`, id: `menu-${id}`, hidden: true }, content);
    const where = h('span', { class: 'where' });
    const b = h('button', { type: 'button', class: 'tab', 'aria-expanded': 'false', 'aria-controls': `menu-${id}`, onclick: () => (this.open === id ? this.close() : this.show(id)) }, label, where, icon('chevron', 14));
    this.tabs.set(id, { button: b, where, menu, before });
    return h('div', { class: 'tab-slot' }, b, menu);
  }

  private show(id: MenuId): void {
    this.close();
    const t = this.tabs.get(id)!;
    t.before?.();
    t.menu.hidden = false;
    t.button.setAttribute('aria-expanded', 'true');
    this.open = id;
  }
  close(): void {
    if (!this.open) return;
    const t = this.tabs.get(this.open)!;
    t.menu.hidden = true;
    t.button.setAttribute('aria-expanded', 'false');
    this.open = null;
  }
  private onKey(e: KeyboardEvent): void {
    const tab = [...this.tabs].find(([, t]) => t.button === e.target);
    if (!this.open && tab && e.key === 'ArrowDown') this.show(tab[0]);
    if (!this.open) return;
    const { menu, button } = this.tabs.get(this.open)!;
    const all = [...menu.querySelectorAll<HTMLElement>('.menu-item')];
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      this.close();
      button.focus();
    } else if (e.key === 'ArrowDown') all[(at + 1) % all.length]!.focus();
    else if (e.key === 'ArrowUp') all[(at - 1 + all.length) % all.length]!.focus();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  /** Mark where the player is. `game` is the id of the game on screen. */
  mark(at: Page | ModeId, game?: string): void {
    const page = this.pages.has(at as Page);
    for (const [id, b] of this.pages) id === at ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
    const id = at as ModeId;
    const menu: MenuId | null = page ? null : id === 'games' ? 'games' : isPuzzleKind(id) ? 'puzzles' : 'sims';
    const item = page ? '' : id === 'games' ? `game:${game}` : id;
    for (const [k, t] of this.tabs) {
      if (k === menu) t.button.setAttribute('aria-current', 'page');
      else t.button.removeAttribute('aria-current');
      t.where.textContent = k === menu ? (id === 'games' ? GAMES.find((g) => g.id === game)?.name ?? '' : NAMES[id].replace(' puzzles', '')) : '';
    }
    for (const [k, b] of this.items) k === item ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
  }
}
