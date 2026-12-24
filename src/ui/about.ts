import { ABOUT } from '../modes/about';
import type { ModeId } from '../modes/mode';
import { storage } from '../store/storage';
import { button, section, toggle } from './controls';
import { fill, h } from './dom';

/** The plain-words introduction at the top of every panel. It stays open until the player folds it away. */
export class AboutCard {
  readonly el = section('What am I looking at?');
  private id: ModeId | null = null;
  private closed: Set<string>;

  constructor(private o: { pick: (preset: string) => void; explain: () => void; experiment: (() => void); canExperiment: (id: ModeId) => boolean }) {
    const saved = storage.get('aboutClosed');
    this.closed = new Set(Array.isArray(saved) ? saved : []);
    this.el.classList.add('about');
    this.el.addEventListener('toggle', () => {
      if (!this.id || this.el.open === !this.closed.has(this.id)) return;
      if (this.el.open) this.closed.delete(this.id);
      else this.closed.add(this.id);
      storage.set('aboutClosed', [...this.closed]);
    });
    this.showHints(storage.get('hints') !== false);
  }
  private showHints(on: boolean): void {
    document.body.classList.toggle('no-tips', !on);
    storage.set('hints', on);
  }

  show(id: ModeId): void {
    this.id = id;
    const a = ABOUT[id];
    this.el.open = !this.closed.has(id);
    fill(this.el.querySelector('.section-body')!,
      h('p', null, a.what),
      h('p', null, a.see),
      h('div', { class: 'tries' }, h('h3', null, 'Try this'),
        h('ul', null, a.tries.map((t) => h('li', null, t.preset ? h('button', { type: 'button', onclick: () => this.o.pick(t.preset!) }, t.text) : t.text)))),
      h('div', { class: 'row' }, button({ icon: 'sigma', label: 'See the math', onClick: this.o.explain }), this.o.canExperiment(id) && button({ icon: 'chart', label: 'Experiment', key: 'E', onClick: this.o.experiment })),
      toggle({ label: 'Explain every control', value: !document.body.classList.contains('no-tips'), hint: null, onChange: (v) => this.showHints(v) }).el);
  }
}
