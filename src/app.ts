import { AutomataMode } from './modes/automata';
import { EvolutionMode } from './modes/evolution';
import { GeneticsMode } from './modes/genetics';
import type { App as Services, Mode, ModeId } from './modes/mode';
import { freshSeed } from './modes/mode';
import { ParticleMode } from './modes/particles';
import { isPuzzleKey, PuzzleMode } from './modes/puzzle';
import { decodeSpecimen, encodeSpecimen, type Specimen } from './store/codec';
import { gallery, storage } from './store/storage';
import { button, dialog, segmented, toast } from './ui/controls';
import { fill, h } from './ui/dom';
import { createGallery } from './ui/gallery';
import { icon } from './ui/icons';
import { sound } from './ui/sound';

const TABS: { id: ModeId; label: string }[] = [
  { id: 'particles', label: 'Particles' },
  { id: 'automata', label: 'Automata' },
  { id: 'evolution', label: 'Evolution' },
  { id: 'genetics', label: 'Genetics' },
  { id: 'puzzle', label: 'Puzzles' },
];
const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;
/** A slow frame may run at most this long before the simulation gives up catching up. */
const BUDGET_MS = 14;
const THEMES = ['auto', 'light', 'dark'] as const;

const SHORTCUTS: [string, string][] = [
  ['Space', 'Play or pause'], ['.', 'Single step'], ['[ and ]', 'Slower, faster'], ['R', 'Restart with the same seed'], ['N', 'New seed'], ['X', 'Randomize rules'],
  ['Z', 'Undo rule change'], ['S', 'Save to gallery'], ['L', 'Copy share link'], ['G', 'Open gallery'], ['H', 'How it works'], ['1 to 5', 'Switch mode'], ['Arrows, Enter', 'Move and press inside a focused dish'],
];

export class App implements Services {
  private modes = new Map<ModeId, Mode>();
  private mode!: Mode;
  private playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  private speed: number = 1;
  private owed = 0;
  private last = 0;
  private lastRefresh = 0;
  private captionQueued = false;
  /** Whether focus was last moved by keyboard rather than by pointer. */
  private tabbing = false;

  private title = h('h1', null);
  private nameInput = h('input', { type: 'text', class: 'title-input', maxlength: 60, 'aria-label': 'Name of this dish', title: 'Rename', hidden: true, spellcheck: 'false' });
  private pen = h('button', { type: 'button', class: 'btn quiet icon-only pen', title: 'Rename', 'aria-label': 'Rename', hidden: true, onclick: () => { this.nameInput.focus(); this.nameInput.select(); } }, icon('pen', 16));
  private note = h('p', { class: 'note' });
  private meta = h('p', { class: 'meta' });
  private stage = h('div', { class: 'stage' });
  private panel = h('aside', { class: 'panel', 'aria-label': 'Controls' });
  private tabs = new Map<ModeId, HTMLButtonElement>();
  private playBtn = button({ icon: 'play', label: 'Play', iconOnly: true, kind: 'primary', key: 'Space', onClick: () => this.setPlaying(!this.playing) });
  private undoBtn = button({ icon: 'undo', label: 'Undo', key: 'Z', onClick: () => this.mode.undo() });
  private saveBtn = button({ icon: 'save', label: 'Save', key: 'S', onClick: () => this.saveCurrent() });
  private speedSeg = segmented<number>({ label: 'Speed', options: SPEEDS.map((v) => ({ value: v, label: `${v}×`.replace('0.25', '¼').replace('0.5', '½') })), value: 1, onChange: (v) => (this.speed = v) });
  private openGallery = createGallery({ open: (s) => this.open(s), copyLink: (s) => this.copyLink(`s=${encodeSpecimen(s)}`) });
  private saveBox = this.createSaveDialog();
  private helpBox = this.createHelp();

  constructor(root: HTMLElement) {
    this.applyTheme();
    this.listenForNames();
    root.append(this.layout());
    this.setPlaying(this.playing);
    addEventListener('pointerdown', () => (this.tabbing = false), true);
    addEventListener('keydown', (e) => {
      if (e.key === 'Tab' || e.key.startsWith('Arrow')) this.tabbing = true;
      this.onKey(e);
    });
    addEventListener('hashchange', () => this.route());
    if (!this.route()) this.switchTo(TABS.find((t) => t.id === storage.get('mode'))?.id ?? 'particles');
    requestAnimationFrame((t) => {
      this.last = t;
      this.frame(t);
    });
  }

  private layout(): HTMLElement {
    for (const t of TABS) this.tabs.set(t.id, h('button', { type: 'button', onclick: () => this.switchTo(t.id) }, t.label));
    const soundBtn = button({ icon: 'soundOff', label: 'Turn sound on', iconOnly: true, kind: 'quiet', onClick: async () => {
      const on = await sound.toggle();
      soundBtn.replaceChildren(icon(on ? 'soundOn' : 'soundOff'));
      soundBtn.title = on ? 'Turn sound off' : 'Turn sound on';
      soundBtn.setAttribute('aria-label', soundBtn.title);
    } });
    const themeBtn = button({ icon: 'auto', label: 'Theme', iconOnly: true, kind: 'quiet', onClick: () => {
      const now = this.theme();
      storage.set('theme', THEMES[(THEMES.indexOf(now) + 1) % THEMES.length]);
      this.applyTheme();
      showTheme();
    } });
    const showTheme = () => {
      const t = this.theme();
      themeBtn.replaceChildren(icon(({ auto: 'auto', light: 'sun', dark: 'moon' } as const)[t]));
      themeBtn.title = `Theme: ${t === 'auto' ? 'match system' : t}`;
      themeBtn.setAttribute('aria-label', themeBtn.title);
    };
    showTheme();
    const panelBtn = button({ icon: 'panel', label: 'Hide controls', iconOnly: true, kind: 'quiet', onClick: () => {
      const hidden = document.body.classList.toggle('panel-hidden');
      panelBtn.title = hidden ? 'Show controls' : 'Hide controls';
      panelBtn.setAttribute('aria-label', panelBtn.title);
    } });
    panelBtn.classList.add('panel-toggle');

    return h(
      'div',
      { class: 'shell' },
      h('header', { class: 'topbar' },
        h('span', { class: 'brand' }, h('img', { src: `${import.meta.env.BASE_URL}favicon.svg`, alt: '', width: 24, height: 24 }), 'Petri'),
        h('nav', { 'aria-label': 'Modes' }, [...this.tabs.values()]),
        h('div', { class: 'topbar-end' },
          button({ icon: 'sigma', label: 'How it works', kind: 'quiet', key: 'H', onClick: () => void this.explain() }),
          button({ icon: 'gallery', label: 'Gallery', kind: 'quiet', key: 'G', onClick: () => this.openGallery() }),
          soundBtn, themeBtn,
          button({ icon: 'help', label: 'Shortcuts', iconOnly: true, kind: 'quiet', key: '?', onClick: () => this.helpBox.open() }),
          panelBtn)),
      h('main', null,
        h('div', { class: 'heading' }, h('div', { class: 'names' }, h('div', { class: 'name-row' }, this.title, this.nameInput, this.pen), this.note), this.meta),
        this.stage,
        h('div', { class: 'transport', role: 'toolbar', 'aria-label': 'Simulation' },
          h('div', { class: 'group' },
            button({ icon: 'reset', label: 'Restart with same seed', iconOnly: true, key: 'R', onClick: () => this.mode.reset() }),
            button({ icon: 'dice', label: 'New seed', iconOnly: true, key: 'N', onClick: () => this.mode.reset(freshSeed()) }),
            this.playBtn,
            button({ icon: 'step', label: 'Single step', iconOnly: true, key: '.', onClick: () => this.stepOnce() }),
            this.speedSeg.el),
          h('div', { class: 'group words' },
            button({ icon: 'shuffle', label: 'Randomize', key: 'X', onClick: () => this.mode.randomize() }),
            this.undoBtn,
            this.saveBtn,
            button({ icon: 'link', label: 'Share', key: 'L', onClick: () => this.copyLink(this.mode.link()) })))),
      this.panel,
    );
  }

  // Modes and links -----------------------------------------------------------

  private getMode(id: ModeId): Mode {
    let m = this.modes.get(id);
    if (!m) {
      m = { particles: () => new ParticleMode(this), automata: () => new AutomataMode(this), evolution: () => new EvolutionMode(this), genetics: () => new GeneticsMode(this), puzzle: () => new PuzzleMode(this) }[id]();
      this.modes.set(id, m);
    }
    return m;
  }

  private switchTo(id: ModeId, begin = true): void {
    this.mode = this.getMode(id);
    storage.set('mode', id);
    this.stage.replaceChildren(this.mode.stage);
    this.panel.replaceChildren(this.mode.panel);
    this.panel.scrollTop = 0;
    this.owed = 0;
    for (const [key, el] of this.tabs) {
      if (key === id) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    }
    if (begin && this.mode instanceof PuzzleMode) this.mode.begin();
    this.mode.refresh();
    this.changed();
  }

  /** Open whatever the URL describes. Returns false if there was nothing usable. */
  private route(): boolean {
    const hash = location.hash.slice(1);
    if (!hash) return false;
    history.replaceState(null, '', location.pathname + location.search);
    if (hash.startsWith('s=')) {
      const s = decodeSpecimen(hash.slice(2));
      if (s) {
        this.open(s);
        return true;
      }
    } else if (hash.startsWith('p=') && isPuzzleKey(hash.slice(2))) {
      this.switchTo('puzzle', false);
      void (this.mode as PuzzleMode).load(hash.slice(2));
      return true;
    }
    toast('That link is damaged or from another version, so it was not opened.');
    return false;
  }

  open(s: Specimen): void {
    const m = this.getMode(s.mode);
    if (s.mode === 'particles') (m as ParticleMode).load(s);
    else if (s.mode === 'automata') (m as AutomataMode).load(s);
    else if (s.mode === 'evolution') (m as EvolutionMode).load(s);
    else (m as GeneticsMode).load(s);
    this.switchTo(s.mode);
  }

  // Services ------------------------------------------------------------------

  changed(): void {
    if (this.captionQueued) return;
    this.captionQueued = true;
    queueMicrotask(() => {
      this.captionQueued = false;
      if (this.mode) this.paintCaption();
    });
  }

  private paintCaption(): void {
    const c = this.mode.caption();
    if (this.title.textContent !== c.title) this.title.textContent = c.title;
    // Presets have fixed names. Anything else is the player's to name.
    this.title.hidden = !!c.rename;
    this.nameInput.hidden = this.pen.hidden = !c.rename;
    if (document.activeElement !== this.nameInput && this.nameInput.value !== c.title) {
      this.nameInput.value = c.title;
      this.nameInput.size = Math.max(4, c.title.length);
    }
    if (this.note.textContent !== c.note) this.note.textContent = c.note;
    this.meta.textContent = c.meta;
    const savable = this.mode.id !== 'puzzle' || this.mode.specimen() !== null;
    for (const [btn, enabled] of [[this.undoBtn, this.mode.canUndo()], [this.saveBtn, savable]] as const) {
      // A disabled button that keeps focus swallows every keyboard shortcut.
      if (!enabled && document.activeElement === btn) btn.blur();
      btn.disabled = !enabled;
    }
    this.saveBtn.title = savable ? 'Save to gallery (S)' : 'Solve the puzzle to save its creature';
  }

  private listenForNames(): void {
    const el = this.nameInput;
    el.addEventListener('input', () => (el.size = Math.max(4, el.value.length)));
    el.addEventListener('change', () => {
      const name = el.value.trim();
      const c = this.mode.caption();
      if (name && name !== c.title) c.rename?.(name);
      else el.value = c.title;
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') el.value = this.mode.caption().title;
      if (e.key === 'Enter' || e.key === 'Escape') el.blur();
    });
  }

  /** The math and the code behind the current screen. Loaded on first use. */
  private async explain(): Promise<void> {
    try {
      const { openExplain } = await import('./explain');
      openExplain(this.mode.id, (this.getMode('particles') as ParticleMode).rules);
    } catch {
      toast('That page could not be loaded. Check your connection and try again.');
    }
  }

  setPlaying(on: boolean): void {
    this.playing = on;
    this.owed = 0;
    this.playBtn.replaceChildren(icon(on ? 'pause' : 'play', 20));
    this.playBtn.title = `${on ? 'Pause' : 'Play'} (Space)`;
    this.playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play');
  }

  chime(kind: 'win' | 'tick'): void {
    sound.chime(kind);
  }

  copy(text: string, done: string): void {
    navigator.clipboard.writeText(text).then(() => toast(done), () => toast('The browser blocked copying. Allow clipboard access and try again.'));
  }

  private copyLink(hash: string): void {
    this.copy(`${location.origin}${location.pathname}#${hash}`, 'Link copied');
  }

  save(specimen: Specimen, thumb: string): void {
    if (gallery.add(specimen, thumb)) toast(`Saved ${specimen.name}`, { label: 'Open gallery', run: () => this.openGallery() });
    else toast('Your browser’s storage is full. Delete a few specimens and try again.');
  }

  private saveCurrent(): void {
    const s = this.mode.specimen();
    if (s) this.saveBox(s, this.mode.thumbnail());
  }

  private createSaveDialog() {
    const box = dialog('Save to gallery', 'small');
    let pending: { s: Specimen; thumb: string } | null = null;
    const image = h('img', { alt: '' });
    const name = h('input', { type: 'text', maxlength: 60, required: true, id: 'save-name' });
    const form = h('form', { class: 'save-form', onsubmit: (e: Event) => {
      e.preventDefault();
      if (pending) this.save({ ...pending.s, name: name.value.trim() || pending.s.name }, pending.thumb);
      box.close();
    } }, image, h('label', { class: 'field stacked' }, h('span', { class: 'field-label' }, 'Name'), name), h('button', { type: 'submit', class: 'btn primary' }, h('span', null, 'Save specimen')));
    box.body.append(form);
    return (s: Specimen, thumb: string) => {
      pending = { s, thumb };
      image.src = thumb;
      name.value = s.name;
      box.open();
      name.select();
    };
  }

  private createHelp() {
    const box = dialog('Keyboard shortcuts', 'small');
    fill(box.body, h('dl', { class: 'keys' }, SHORTCUTS.map(([k, what]) => h('div', null, h('dt', null, k.split(/( and | to |, )/).map((p, i) => (i % 2 ? p : h('kbd', null, p)))), h('dd', null, what)))));
    return box;
  }

  private theme(): (typeof THEMES)[number] {
    return THEMES.find((t) => t === storage.get('theme')) ?? 'auto';
  }
  private applyTheme(): void {
    const t = this.theme();
    if (t === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
  }

  private onKey(e: KeyboardEvent): void {
    const el = e.target as HTMLElement;
    if (document.querySelector('dialog[open]') || el.closest('input:not([type=range],[type=radio],[type=checkbox]), select, textarea')) return;
    const undo = e.key.toLowerCase() === 'z';
    if (e.altKey || ((e.ctrlKey || e.metaKey) && !undo)) return;
    if (e.key === ' ') {
      // Space belongs to a control reached by keyboard. After a mouse click it still means play or pause.
      if (el.closest('button, summary, input, a')) {
        if (this.tabbing) return;
        el.blur(); // Firefox clicks a focused button on key up regardless.
      }
      e.preventDefault();
      this.setPlaying(!this.playing);
      return;
    }
    const by = (d: number) => {
      const i = Math.min(SPEEDS.length - 1, Math.max(0, SPEEDS.indexOf(this.speed as 1) + d));
      this.speed = SPEEDS[i]!;
      this.speedSeg.set(this.speed);
    };
    const action: Record<string, () => void> = {
      '.': () => this.stepOnce(), '[': () => by(-1), ']': () => by(1), r: () => this.mode.reset(), n: () => this.mode.reset(freshSeed()), x: () => this.mode.randomize(),
      z: () => this.mode.undo(), s: () => this.saveCurrent(), l: () => this.copyLink(this.mode.link()), g: () => this.openGallery(), h: () => void this.explain(), '?': () => this.helpBox.open(),
      1: () => this.switchTo('particles'), 2: () => this.switchTo('automata'), 3: () => this.switchTo('evolution'), 4: () => this.switchTo('genetics'), 5: () => this.switchTo('puzzle'),
    };
    const run = action[e.key.toLowerCase()];
    if (!run) return;
    e.preventDefault();
    run();
  }

  // Loop ----------------------------------------------------------------------

  private stepOnce(): void {
    this.setPlaying(false);
    this.mode.step();
    this.mode.refresh();
    this.changed();
  }

  /** Fixed timestep: steps depend on elapsed time, never on the monitor's refresh rate. */
  private frame(now: number): void {
    const dt = Math.min(100, now - this.last) / 1000;
    this.last = now;
    if (this.playing) {
      this.owed += dt * this.mode.rate * this.speed;
      const start = performance.now();
      while (this.owed >= 1) {
        this.mode.step();
        this.owed--;
        if (performance.now() - start > BUDGET_MS) {
          this.owed = 0;
          break;
        }
      }
    }
    this.mode.render();
    if (now - this.lastRefresh > 200) {
      this.lastRefresh = now;
      this.mode.refresh();
      this.paintCaption();
      sound.mood(this.playing ? Math.min(1, 0.3 + this.speed * 0.15) : 0);
    }
    requestAnimationFrame((t) => this.frame(t));
  }
}
