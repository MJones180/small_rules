import { AutomataMode } from './modes/automata';
import { createChemistry } from './modes/chemistry';
import { CreatureMode } from './modes/creatures';
import { createSlime } from './modes/slime';
import { FLIGHTS, GravityMode } from './modes/gravity';
import { EpidemicMode } from './modes/epidemic';
import { FlockMode } from './modes/flock';
import { SandMode } from './modes/sand';
import { EvolutionMode } from './modes/evolution';
import { GeneticsMode } from './modes/genetics';
import type { FieldMode } from './modes/field';
import { createLenia } from './modes/lenia';
import type { App as Services, Mode, ModeId, Twin } from './modes/mode';
import { isPuzzleKind, freshSeed, PUZZLE_KINDS, type PuzzleKind } from './modes/mode';
import { ParticleMode } from './modes/particles';
import { LampMode } from './modes/lamps';
import { isPuzzleKey, PuzzleMode } from './modes/puzzle';
import { RecipeMode } from './modes/recipe';
import { RulebookMode } from './modes/rulebook';
import { decodePuzzle, decodeSpecimen, linkFor, type Specimen } from './store/codec';
import { STEPS, type JourneyStep } from './modes/journey';
import { LESSONS } from './modes/lessons';
import { doneSteps, keepOldWins, markTried, today } from './store/progress';
import { keepDrafts, readDraft } from './store/drafts';
import { gallery, storage } from './store/storage';
import { AboutCard } from './ui/about';
import { JourneyPage } from './ui/journey';
import { embedCode, embedded } from './embed';
import { Nav, SIM_KEYS, SIMS, type Page } from './ui/nav';
import { createOverview, LINES, NAMES } from './ui/overview';
import { button, dialog, segmented, toast } from './ui/controls';
import { ExperimentBench, hasBench } from './modes/bench';
import { recordClip } from './ui/clip';
import { createFinder, type Findable } from './ui/finder';
import { takePicture } from './ui/picture';
import { presetList } from './modes/preset-list';
import { fill, fmt, h } from './ui/dom';
import { createGallery } from './ui/gallery';
import { LessonGuide } from './ui/lessons';
import { icon, type IconName } from './ui/icons';
import { sound } from './ui/sound';
import { Timeline } from './ui/timeline';

const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;
/** Captions stay up this long, and a new one waits at least as long as `CAPTION_GAP`. */
const CAPTION_MS = 5000;
const CAPTION_GAP = 2200;
/** How long each world stays up in ambient mode. */
const AMBIENT_MS = 40_000;
/** A slow frame may run at most this long before the simulation gives up catching up. */
const BUDGET_MS = 14;
const THEMES = ['auto', 'light', 'dark'] as const;

const SHORTCUTS: [string, string][] = [
  ['Space', 'Play or pause'], ['.', 'Single step'], ['[ and ]', 'Slower, faster'], ['R', 'Restart with the same seed'], ['N', 'New seed'], ['X', 'Randomize rules'],
  ['Z', 'Undo rule change'], ['Shift and Z', 'Redo'], ['S', 'Save to gallery'], ['L', 'Share'], ['G', 'Open gallery'], ['T', 'Lessons'], ['H', 'How it works'], ['O', 'Overview of every screen'], ['J', 'Journey'], ['1 to 0, -, =', 'Switch simulation, in menu order'], ['P', 'Puzzles'], ['F', 'Ambient mode, or a tour from the Overview. Then N skips ahead and Escape leaves'], ['C', 'Compare with a copy'], ['V', 'Record a clip'], ['I', 'Save a picture'], ['/', 'Find anything'], ['?', 'This help'], ['E', 'Experiment'], ['Arrows, Enter', 'Move and press inside a focused dish'],
];

const UNDER_THE_DISH: [IconName, string, string][] = [
  ['left', 'Timeline', 'Drag it back to an earlier moment, or use its arrows, then press Play to go on from there.'],
  ['split', 'Compare', 'Runs a copy with the old rules beside yours, so you can see what a change did. Nudge changes one thing in the copy by a tiny amount.'],
  ['captions', 'Live captions', 'Describes what just happened in the dish.'],
  ['picture', 'Save a picture', 'Saves what is in the dish right now as an image. On a phone, it opens the share menu.'],
  ['clip', 'Record a clip', 'Records a short looping video and saves it to your downloads.'],
  ['ambient', 'Ambient mode', 'Fills the screen and moves to a new world every 40 seconds. Just watch, on the Overview, tours every simulation.'],
  ['reset', 'Restart', 'Goes back to the start with the same seed, so the same rules play out again.'],
  ['dice', 'New seed', 'Keeps the rules but starts from a different random arrangement.'],
  ['step', 'Single step', 'Pauses and moves forward one step.'],
  ['shuffle', 'Randomize', 'Makes up new rules. Undo brings the old ones back.'],
  ['save', 'Save', 'Keeps this dish in your gallery, in this browser.'],
  ['link', 'Share', 'Copies a link that rebuilds this dish for anyone who opens it. On a phone, it opens the share menu.'],
  ['embed', 'Embed', 'After Share, choose Copy embed code for HTML that runs this dish inside a page of your own.'],
];
const TOP_RIGHT: [IconName, string, string][] = [
  ['sigma', 'How it works', 'The math and the real code behind each screen, and a list of words to know.'],
  ['chart', 'Experiment', 'In the panel beside the dish. Runs your dish at many settings of one slider and draws a graph.'],
  ['lesson', 'Lessons', 'Short experiments with a goal.'],
  ['find', 'Find anything', 'Type a word to jump to any screen, scene, lesson, or daily puzzle.'],
  ['gallery', 'Gallery', 'Everything you have saved, and a way to back it up along with your progress.'],
  ['soundOn', 'Sound', 'Plays notes when things happen in the dish.'],
  ['auto', 'Theme', 'Switches between light, dark, and whatever your device uses.'],
];

const onPhone = (): boolean => !!navigator.share && matchMedia('(pointer: coarse)').matches;
const canSend = (file: File): boolean => onPhone() && !!navigator.canShare?.({ files: [file] });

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
  private playBtn = button({ icon: 'play', label: 'Play', iconOnly: true, kind: 'primary', key: 'Space', onClick: () => this.togglePlay() });
  private undoBtn = button({ icon: 'undo', label: 'Undo', short: 'Undo', key: 'Z', onClick: () => this.mode.undo() });
  private redoBtn = button({ icon: 'redo', label: 'Redo', short: 'Redo', iconOnly: true, key: 'Shift+Z', onClick: () => this.mode.redo() });
  private saveBtn = button({ icon: 'save', label: 'Save', short: 'Save', key: 'S', onClick: () => this.saveCurrent() });
  private speedSeg = segmented<number>({ label: 'Speed', options: SPEEDS.map((v) => ({ value: v, label: `${v}×`.replace('0.25', '¼').replace('0.5', '½') })), value: 1, onChange: (v) => (this.speed = v) });
  private twin: { t: Twin; words: HTMLElement; split: number; nudged: string } | null = null;
  private compareBtn = button({ icon: 'split', label: 'Compare', short: 'Compare', key: 'C', onClick: () => this.toggleCompare() });
  private captionBtn = button({ icon: 'captions', label: 'Live captions', short: 'Captions', iconOnly: true, kind: 'quiet', onClick: () => this.toggleCaptions() });
  private clipBtn = button({ icon: 'clip', label: 'Record a looping clip', short: 'Clip', iconOnly: true, kind: 'quiet', key: 'V', onClick: () => void this.recordClip() });
  private pictureBtn = button({ icon: 'picture', label: 'Save a picture', short: 'Picture', iconOnly: true, kind: 'quiet', key: 'I', onClick: () => void this.savePicture() });
  private recording = false;
  private ambientBtn = button({ icon: 'ambient', label: 'Ambient mode', short: 'Ambient', iconOnly: true, kind: 'quiet', key: 'F', onClick: () => this.toggleAmbient() });
  /** Set while the dish fills the screen: what to come back to, and when to move on. */
  private ambient: { put: () => void; next: number; at: number; resume: boolean; tour: boolean; seen: ModeId[] } | null = null;
  private timeline = new Timeline(() => this.mode, () => {
    this.setPlaying(false);
    this.endCompare();
  }, this.compareBtn, this.captionBtn, this.pictureBtn, this.clipBtn, this.ambientBtn);
  private guide = new LessonGuide({
    start: (l) => {
      this.switchTo(l.mode);
      this.mode.pickPreset!(l.preset);
      const s = this.mode.specimen()!;
      if (l.setup) this.open({ ...s, name: l.title, rules: { ...s.rules, ...l.setup } } as Specimen);
      this.setPlaying(true);
      return this.mode.specimen()!;
    },
    won: () => this.chime('win'),
  });
  private about = new AboutCard({ explain: () => void this.explain(), experiment: () => this.experiment(), canExperiment: hasBench });
  private bench = new ExperimentBench({ open: (s) => { this.open(s); this.setPlaying(true); } });
  private overview = createOverview({ open: (id) => this.switchTo(id), journey: () => this.showPage('journey'), surprise: () => this.surprise(), watch: () => this.toggleAmbient(true) });
  private journey = new JourneyPage({ go: (s) => this.takeStep(s) });
  /** The journey step being worked on, until it is done. */
  private step: JourneyStep | null = null;
  private nav = new Nav({
    page: (p) => this.showPage(p),
    go: (id) => this.switchTo(id),
    daily: (kind) => this.playDaily(kind),
  });
  /** The dashboard is up, and the dishes behind it are standing still. */
  private onOverview = false;
  /** The screen named in the address, and whether we are only now arriving there, which should not add a step to the browser's history. */
  private place: Page | ModeId = 'overview';
  private arriving = true;
  private live = h('p', { class: 'live', role: 'status' });
  private liveSince = -Infinity;
  private liveStep = 0;
  private openGallery = createGallery({ open: (s) => this.open(s), copyLink: (s) => this.shareSpecimen(s) });
  private find = createFinder(() => this.findables());
  private saveBox = this.createSaveDialog();
  private helpBox = this.createHelp();

  constructor(root: HTMLElement) {
    keepOldWins();
    this.applyTheme();
    this.listenForNames();
    root.append(this.layout());
    if (embedded) this.frameUp();
    this.setPlaying(this.playing);
    this.captionBtn.setAttribute('aria-pressed', String(storage.get('captions') !== false));
    addEventListener('pointerdown', () => (this.tabbing = false), true);
    addEventListener('keydown', (e) => {
      if (e.key === 'Tab' || e.key.startsWith('Arrow')) this.tabbing = true;
      this.onKey(e);
    });
    // The current screen gets first refusal, which is how steering an organism takes over the arrows and letters.
    for (const type of ['keydown', 'keyup'] as const) {
      addEventListener(type, (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || (e.target as HTMLElement).closest?.('input[type=text], select')) return;
        if (!this.mode.handleKey?.(e.key, type === 'keydown')) return;
        e.preventDefault();
        e.stopPropagation();
      }, true);
    }
    // Browsers use Escape to leave full screen and do not pass it on.
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && this.ambient) this.toggleAmbient();
    });
    // Touch screens have no Escape key.
    this.stage.addEventListener('click', () => this.ambient && matchMedia('(pointer: coarse)').matches && this.toggleAmbient());
    // Back, Forward, and links opened in a tab that is already here.
    addEventListener('hashchange', () => {
      this.arriving = true;
      if (this.ambient) {
        // The new address says where to go, not the tour.
        this.ambient.tour = false;
        this.toggleAmbient();
      }
      document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());
      if (!this.route()) this.address(this.place);
      this.arriving = false;
    });
    addEventListener('visibilitychange', () => (document.hidden ? this.keepDishes() : this.stayAwake()));
    addEventListener('pagehide', () => this.keepDishes());
    if (!this.route()) {
      const last = (Object.keys(NAMES) as ModeId[]).find((id) => id === storage.get('mode'));
      this.switchTo(last ?? 'particles');
      // A first visit starts with the tour of what is here.
      if (!last && !embedded) {
        this.showPage('overview');
        storage.set('mode', null);
      }
    }
    this.arriving = false;
    requestAnimationFrame((t) => {
      this.last = t;
      this.frame(t);
    });
  }

  /** Whether any of an embedded dish can be seen. If not, it waits. */
  private inView = true;
  private embedPlay = h('button', { type: 'button', class: 'btn quiet icon-only', onclick: () => this.togglePlay() });
  /** Inside another page, show the dish and one strip of controls. */
  private frameUp(): void {
    document.body.classList.add('embedded');
    const open = h('a', { class: 'embed-open', target: '_blank', rel: 'noopener', href: location.pathname }, h('span', null, 'Open in Small Rules'), icon('out', 16));
    // The rules may have been changed by a link since the frame opened, so the address is made when it is needed.
    for (const type of ['pointerdown', 'focus', 'click']) open.addEventListener(type, () => (open.href = `${location.pathname}#${this.mode.link()}`));
    document.querySelector('main')!.append(h('div', { class: 'embed-bar' }, this.embedPlay, button({ icon: 'reset', label: 'Restart', iconOnly: true, kind: 'quiet', onClick: () => this.mode.reset() }), this.embedName, open));
    new IntersectionObserver(([e]) => (this.inView = e!.isIntersecting)).observe(this.stage);
  }
  private embedName = h('span', { class: 'embed-name' });
  private copyEmbed(s: Specimen): void {
    const { width, height } = this.getMode(s.mode).dishes[0]!;
    this.copy(embedCode(`${location.origin}${location.pathname}`, linkFor(s).hash, s.name, width, height, s.mode === 'gravity' && FLIGHTS.includes(s.rules.scene)), 'Embed code copied. Paste it into the HTML of any page.');
  }

  /** Past the top bar, to the dish or to the first thing on the page. */
  private skip(): void {
    const page = [...document.querySelectorAll<HTMLElement>('.stage canvas[tabindex], .overview button')].find((e) => e.checkVisibility());
    page?.focus();
  }

  private layout(): HTMLElement {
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
        h('button', { type: 'button', class: 'btn skip', onclick: () => this.skip() }, 'Skip to content'),
        h('button', { type: 'button', class: 'brand', title: 'Overview (O)', onclick: () => this.showPage('overview') }, h('img', { src: `${import.meta.env.BASE_URL}favicon.svg`, alt: '', width: 24, height: 24 }), 'Small Rules'),
        this.nav.el,
        h('div', { class: 'topbar-end' },
          button({ icon: 'find', label: 'Find anything', iconOnly: true, kind: 'quiet', key: '/', onClick: () => this.find() }),
          button({ icon: 'sigma', label: 'How it works', kind: 'quiet', key: 'H', onClick: () => void this.explain() }),
          button({ icon: 'lesson', label: 'Lessons', kind: 'quiet', key: 'T', onClick: () => this.guide.open() }),
          button({ icon: 'gallery', label: 'Gallery', kind: 'quiet', key: 'G', onClick: () => this.openGallery() }),
          soundBtn, themeBtn,
          button({ icon: 'help', label: 'Help', iconOnly: true, kind: 'quiet', key: '?', onClick: () => this.helpBox.open() }),
          panelBtn)),
      h('main', null,
        h('div', { class: 'heading' }, h('div', { class: 'names' }, h('div', { class: 'name-row' }, this.title, this.nameInput, this.pen), this.note), this.meta),
        this.stage,
        this.timeline.el,
        h('div', { class: 'transport', role: 'toolbar', 'aria-label': 'Simulation' },
          h('div', { class: 'group' },
            button({ icon: 'reset', label: 'Restart with same seed', short: 'Restart', iconOnly: true, key: 'R', onClick: () => this.mode.reset() }),
            button({ icon: 'dice', label: 'New seed', short: 'New seed', iconOnly: true, key: 'N', onClick: () => this.mode.reset(freshSeed()) }),
            this.playBtn,
            button({ icon: 'step', label: 'Single step', short: 'Step', iconOnly: true, key: '.', onClick: () => this.stepOnce() }),
            this.speedSeg.el),
          h('div', { class: 'group words' },
            button({ icon: 'shuffle', label: 'Randomize', short: 'Randomize', key: 'X', onClick: () => this.mode.randomize() }),
            this.undoBtn,
            this.redoBtn,
            this.saveBtn,
            button({ icon: 'link', label: 'Share', short: 'Share', key: 'L', onClick: () => this.share() })))),
      this.panel,
      this.overview.el,
      this.journey.el,
    );
  }

  // Modes and links -----------------------------------------------------------

  private getMode(id: ModeId): Mode {
    let m = this.modes.get(id);
    if (!m) {
      m = { particles: () => new ParticleMode(this), automata: () => new AutomataMode(this), chemistry: () => createChemistry(this), lenia: () => createLenia(this), slime: () => createSlime(this), creatures: () => new CreatureMode(this), flock: () => new FlockMode(this), epidemic: () => new EpidemicMode(this), gravity: () => new GravityMode(this), sand: () => new SandMode(this), evolution: () => new EvolutionMode(this), genetics: () => new GeneticsMode(this), puzzle: () => new PuzzleMode(this), rulebook: () => new RulebookMode(this), recipe: () => new RecipeMode(this), lamps: () => new LampMode(this) }[id]();
      this.modes.set(id, m);
      this.pickUp(m);
    }
    return m;
  }

  /** Put a screen back to what it showed when the page was last left. */
  private pickUp(m: Mode): void {
    const draft = readDraft(m.id);
    if (!draft) return;
    if ('specimen' in draft) this.fillIn(draft.specimen);
    else if (m.presetNames?.includes(draft.preset) && m.caption().title !== draft.preset) m.pickPreset!(draft.preset);
  }
  /** Phones close pages without warning, so this runs whenever the page is hidden. */
  private keepDishes(): void {
    // Ambient mode wanders. What the player had before it is not on screen.
    if (this.ambient) return;
    keepDrafts(Object.fromEntries([...this.modes.values()].filter((m) => m.presetNames).map((m) => {
      const { title, rename } = m.caption();
      if (!rename) return [m.id, { preset: title }];
      // Colors are remembered on their own.
      const { look: _, ...specimen } = m.specimen()!;
      return [m.id, { specimen }];
    })));
  }

  private findables(): Findable[] {
    const today = 'Today’s puzzle';
    return [
      { name: 'Overview', place: 'Page', line: 'A picture of every screen', icon: 'gallery', run: () => this.showPage('overview') },
      { name: 'Journey', place: 'Page', line: 'A guided path through all of it', icon: 'journey', run: () => this.showPage('journey') },
      ...SIMS.map((id): Findable => ({ name: NAMES[id], place: 'Simulation', line: LINES[id], icon: 'flask', run: () => this.switchTo(id) })),
      ...PUZZLE_KINDS.map((id): Findable => ({ name: NAMES[id], place: 'Puzzle', line: LINES[id], icon: 'puzzle', run: () => this.switchTo(id) })),
      ...PUZZLE_KINDS.map((id): Findable => ({ name: `${NAMES[id].replace(' puzzles', '')} of the day`, place: today, icon: 'dice', run: () => this.playDaily(id) })),
      ...LESSONS.map((l): Findable => ({ name: l.title, place: 'Lesson', line: l.goal, icon: 'lesson', run: () => this.guide.begin(l) })),
      ...presetList().map((p): Findable => ({ name: p.name, place: NAMES[p.mode], line: p.about, more: p.detail, icon: 'play', run: () => {
        this.guide.end();
        this.switchTo(p.mode);
        this.mode.pickPreset!(p.name);
        this.setPlaying(true);
      } })),
      { name: 'Surprise me', place: 'Action', line: 'Open a random world', icon: 'shuffle', run: () => this.surprise() },
      ...(isPuzzleKind(this.mode.id) ? [] : [{ name: 'Embed this dish', place: 'Action', line: 'Copy HTML that runs it inside another page', icon: 'embed' as const, run: () => this.copyEmbed(this.mode.specimen()!) }]),
      { name: 'How it works', place: 'Action', line: 'The math and the code', icon: 'sigma', run: () => void this.explain() },
      { name: 'Gallery', place: 'Action', line: 'Everything you have saved', icon: 'gallery', run: () => this.openGallery() },
      { name: 'Help', place: 'Action', line: 'What each button does, and keyboard shortcuts', icon: 'help', run: () => this.helpBox.open() },
    ];
  }

  private showPage(page: Page): void {
    this.endCompare();
    this.onOverview = true;
    document.body.classList.add('on-overview');
    this.nav.mark(page);
    this.address(page);
    document.title = page === 'journey' ? 'The journey · Small Rules' : 'Small Rules';
    if (page === 'journey') this.journey.paint();
    else this.overview.paint();
    for (const [el, id] of [[this.overview.el, 'overview'], [this.journey.el, 'journey']] as const) {
      el.hidden = page !== id;
      el.scrollTop = 0;
    }
    scrollTo(0, 0);
  }

  /** Give each screen an address of its own, so Back works and any screen can be linked to. */
  private address(at: Page | ModeId): void {
    this.place = at;
    if (location.hash === `#${at}`) return;
    history[this.arriving || embedded ? 'replaceState' : 'pushState'](null, '', `#${at}`);
  }

  /** Any world but the one on screen, with a new seed. */
  private surprise(): void {
    const any = <T>(from: readonly T[]): T => from[Math.floor(Math.random() * from.length)]!;
    this.switchTo(any(SIMS.filter((id) => id !== this.mode.id)));
    const names = this.mode.presetNames?.filter((n) => n !== 'Empty tray');
    if (names?.length) this.mode.pickPreset!(any(names));
    this.mode.reset(freshSeed());
    this.setPlaying(true);
  }

  private playDaily(kind: PuzzleKind): void {
    this.switchTo(kind, false);
    void (this.mode as PuzzleMode | RulebookMode | RecipeMode | LampMode).load(today());
  }

  /** Go to a step of the journey and set it up. */
  private takeStep(s: JourneyStep): void {
    const { task } = s;
    this.step = s;
    this.guide.end();
    if ('lesson' in task) this.guide.begin(LESSONS.find((l) => l.id === task.lesson)!);
    else if ('puzzle' in task) this.openLink(task.puzzle === 'puzzle' ? `p=level-${task.level}` : `p=${task.puzzle}-level-${task.level}`);
    else if ('daily' in task) this.playDaily('rulebook');
    else {
      this.switchTo(task.on ?? 'lamps');
      if (task.preset) this.mode.pickPreset!(task.preset);
      if (task.tryOut === 'bench') this.experiment();
      else if (task.tryOut === 'universe') (this.mode as ParticleMode).breedUniverse();
      else if (task.tryOut === 'body') (this.mode as CreatureMode).drawBody();
      else if (task.tryOut === 'level') (this.mode as LampMode).make();
      else this.setPlaying(true);
      markTried(s.id);
      // Whatever just opened covers the page, so the way onward waits until it closes.
      document.querySelector('dialog[open]')?.addEventListener('close', () => this.stepDone(), { once: true });
    }
  }
  /** Offer the next step once the current one has been won or tried. */
  private stepDone(): void {
    const done = doneSteps();
    if (!this.step || !done(this.step)) return;
    const { title } = this.step;
    const at = STEPS.indexOf(this.step);
    this.step = null;
    // Onward from here, and only then back to anything skipped.
    const next = [...STEPS.slice(at), ...STEPS].find((s) => !done(s));
    toast(next ? `Journey step done: ${title}` : 'That was the last step. You have finished the journey.', next ? { label: `Next: ${next.title}`, run: () => this.takeStep(next) } : { label: 'See it', run: () => this.showPage('journey') });
  }

  visit(id: ModeId): void {
    this.switchTo(id);
  }
  private switchTo(id: ModeId, begin = true): void {
    this.onOverview = false;
    document.body.classList.remove('on-overview');
    const next = this.getMode(id);
    const before = this.mode as Mode | undefined;
    this.mode = next;
    if (next !== before) {
      this.timeline.clear();
      if (next.startsPaused || before?.startsPaused) this.setPlaying(!next.startsPaused);
    }
    document.body.classList.toggle('in-detective', isPuzzleKind(id) && id !== 'puzzle');
    storage.set('mode', id);
    this.address(id);
    document.title = `${NAMES[id]} · Small Rules`;
    this.endCompare();
    this.stage.replaceChildren(this.mode.stage);
    this.mode.dishes.at(-1)!.overlay.append(this.live);
    this.say('');
    this.compareBtn.hidden = !this.mode.twin;
    this.panel.replaceChildren(this.guide.card, this.about.el, this.mode.panel);
    this.about.show(id);
    this.panel.scrollTop = 0;
    this.owed = 0;
    if (begin) this.mode.begin?.();
    this.mode.refresh();
    this.changed();
  }

  /** Open whatever the URL describes. Returns false if there was nothing usable. */
  private route(): boolean {
    const hash = location.hash.slice(1);
    if (!hash) return false;
    if (!embedded && (hash === 'overview' || hash === 'journey')) {
      // There is always a dish waiting behind a page.
      if (!this.mode) this.switchTo((Object.keys(NAMES) as ModeId[]).find((id) => id === storage.get('mode')) ?? 'particles');
      this.showPage(hash);
      return true;
    }
    if (Object.hasOwn(NAMES, hash)) {
      this.switchTo(hash as ModeId);
      return true;
    }
    return this.openLink(hash);
  }
  private openLink(hash: string): boolean {
    if (hash.startsWith('s=')) {
      const s = decodeSpecimen(hash.slice(2));
      if (s) {
        this.open(s);
        return true;
      }
    } else if (/^p=(rulebook|recipe|lamps)-/.test(hash)) {
      const [, kind, key] = /^p=(rulebook|recipe|lamps)-(.*)$/.exec(hash) as unknown as [string, Exclude<PuzzleKind, 'puzzle'>, string];
      const mode = this.getMode(kind) as RulebookMode | RecipeMode | LampMode;
      if (mode.valid(key)) {
        this.switchTo(kind, false);
        void mode.load(key);
        return true;
      }
    } else if (hash.startsWith('p=') && isPuzzleKey(hash.slice(2))) {
      this.switchTo('puzzle', false);
      void (this.mode as PuzzleMode).load(hash.slice(2));
      return true;
    }
    else if (hash.startsWith('g=')) {
      // Links from when there were games. Lamplighter is a puzzle now, and the others are gone.
      if (/^g=lamps-\d/.test(hash)) return this.openLink(hash.replace('g=lamps-', 'p=lamps-level-'));
      if (hash.startsWith('g=made-')) return this.openLink(hash.replace('g=made-', 'p=lamps-made-'));
      toast('That game is no longer here. The puzzles are where the challenge is now.');
      return false;
    }
    else if (hash.startsWith('c=') && decodePuzzle(hash.slice(2))) {
      this.switchTo('puzzle', false);
      void (this.mode as PuzzleMode).load(`made-${hash.slice(2)}`);
      return true;
    }
    toast('That link is damaged or from another version, so it was not opened.');
    return false;
  }

  open(s: Specimen): void {
    this.fillIn(s);
    this.switchTo(s.mode);
  }
  /** Load a specimen into its screen without going there. */
  private fillIn(s: Specimen): void {
    const m = this.getMode(s.mode);
    if (s.mode === 'particles') (m as ParticleMode).load(s);
    else if (s.mode === 'automata') (m as AutomataMode).load(s);
    else if (s.mode === 'evolution') (m as EvolutionMode).load(s);
    else if (s.mode === 'genetics') (m as GeneticsMode).load(s);
    else if (s.mode === 'epidemic') (m as EpidemicMode).load(s);
    else if (s.mode === 'gravity') (m as GravityMode).load(s);
    else if (s.mode === 'flock') (m as FlockMode).load(s);
    else if (s.mode === 'sand') (m as SandMode).load(s);
    else if (s.mode === 'creatures') (m as CreatureMode).load(s);
    else (m as unknown as FieldMode<{ width: number; height: number }>).load(s);
  }

  // Compare, captions, clips --------------------------------------------------

  private toggleCompare(): void {
    if (this.twin) return this.endCompare();
    const t = this.mode.twin?.();
    if (!t) return;
    const words = h('span', null);
    const nudge = button({ icon: 'nudge', label: 'Nudge', onClick: () => {
      if (!this.twin) return;
      this.twin.nudged = t.nudge();
      this.paintTwin();
    } });
    nudge.title = 'Disturb the copy by a tiny amount and see whether it matters';
    this.twin = { t, words, split: -1, nudged: '' };
    this.stage.replaceChildren(
      h('div', { class: 'pair compare' },
        h('figure', null, h('figcaption', null, 'Original rules', nudge), t.dish.el),
        h('figure', null, h('figcaption', null, 'Yours ', words), this.mode.stage)),
    );
    this.compareBtn.setAttribute('aria-pressed', 'true');
    this.paintTwin();
  }
  private endCompare(): void {
    if (!this.twin) return;
    this.twin = null;
    this.compareBtn.setAttribute('aria-pressed', 'false');
    this.stage.replaceChildren(this.mode.stage);
  }
  private paintTwin(): void {
    if (!this.twin) return;
    const { t, words } = this.twin;
    const apart = t.apart();
    if (apart === 0) this.twin.split = -1;
    else if (this.twin.split < 0) this.twin.split = this.mode.steps();
    const share = apart * 100;
    const { nudged } = this.twin;
    words.textContent = apart === 0 ? (nudged ? `Nudged ${nudged}. No visible difference.` : 'Identical so far. Change a rule or press Nudge.') : `${share < 1 ? 'Under 1' : Math.round(share)}% different, split at step ${fmt(this.twin.split)}`;
  }

  private toggleCaptions(): void {
    const on = this.captionBtn.getAttribute('aria-pressed') !== 'true';
    this.captionBtn.setAttribute('aria-pressed', String(on));
    storage.set('captions', on);
    if (!on) this.say('');
  }
  private say(text: string): void {
    this.live.textContent = text;
    this.live.classList.toggle('on', text !== '');
    this.liveSince = text ? performance.now() : -Infinity;
  }
  /** Turn what just happened in the dish into words and notes. */
  private narrate(now: number): void {
    // Words about a dish that has since been restarted or replaced would be wrong.
    if (this.mode.steps() < this.liveStep && !this.ambient) this.say('');
    this.liveStep = this.mode.steps();
    if (this.playing) {
      const moments = this.mode.moments();
      moments.flatMap((m) => (m.note ? [m.note] : [])).slice(0, 4).forEach((n, i) => sound.play(n, i));
      const news = moments.find((m) => m.text)?.text;
      if (news && this.captionBtn.getAttribute('aria-pressed') === 'true' && now - this.liveSince > CAPTION_GAP) return this.say(news);
    }
    if (this.live.textContent && now - this.liveSince > CAPTION_MS) this.say('');
  }

  /** Fill the screen with the dish and wander through this screen's worlds, each with a new seed. */
  private toggleAmbient(tour = false): void {
    if (this.ambient) {
      const { put, resume, tour: toured } = this.ambient;
      this.ambient = null;
      this.stayAwake();
      document.body.classList.remove('ambient');
      if (document.fullscreenElement) void document.exitFullscreen();
      put();
      this.setPlaying(resume);
      if (toured) {
        this.showPage('overview');
        this.arriving = false;
      }
      return;
    }
    this.endCompare();
    const resume = this.playing;
    if (tour) this.arriving = true;
    if (tour && isPuzzleKind(this.mode.id)) this.switchTo('particles');
    this.ambient = { put: this.keepDish(), next: tour ? 0 : performance.now() + AMBIENT_MS, at: 0, resume, tour, seen: [] };
    if (tour) this.switchTo(this.mode.id);
    document.body.classList.add('ambient');
    this.stayAwake();
    // Not every browser allows it, and the view works without.
    document.documentElement.requestFullscreen?.().catch(() => {});
    this.setPlaying(true);
    if (!tour) this.say(this.mode.presetNames ? 'Press N to move on, Escape to leave.' : 'Press Escape to leave.');
  }
  private awake: Promise<WakeLockSentinel | null> | null = null;
  /** Ambient mode is for watching, so the screen should not switch itself off. Browsers drop this whenever the page is hidden. */
  private stayAwake(): void {
    void this.awake?.then((lock) => lock?.release());
    this.awake = this.ambient ? (navigator.wakeLock?.request('screen').catch(() => null) ?? null) : null;
  }
  /** Remember the dish on screen. Returns what puts it back just as it was. */
  private keepDish(): () => void {
    const { mode } = this;
    if (!mode.presetNames) return () => {};
    const [specimen, moment, { title, rename }] = [mode.specimen()!, mode.snapshot(), mode.caption()];
    return () => {
      if (rename) this.fillIn(specimen);
      else {
        mode.pickPreset!(title);
        mode.reset(specimen.seed);
      }
      mode.restore(moment as never);
    };
  }
  /** On a tour, every simulation gets a turn before any comes round again. */
  private nextStop(a: NonNullable<App['ambient']>): void {
    a.put();
    if (a.seen.length >= SIMS.length) a.seen = a.seen.slice(-1);
    const left = SIMS.filter((id) => !a.seen.includes(id));
    const id = left[Math.floor(Math.random() * left.length)]!;
    a.seen.push(id);
    this.switchTo(id);
    a.put = this.keepDish();
    a.at = Math.floor(Math.random() * 100);
  }
  private wander(now: number): void {
    const a = this.ambient;
    const names = this.mode.presetNames;
    if (!a || !names || now < a.next) return;
    a.next = now + AMBIENT_MS;
    this.stage.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, fill: 'forwards' }).finished.then((fade) => {
      if (this.ambient === a) {
        if (a.tour) this.nextStop(a);
        const worlds = this.mode.presetNames!.filter((n) => n !== 'Empty tray');
        a.at = (a.tour ? a.at : Math.max(worlds.indexOf(this.mode.caption().title), a.at) + 1) % worlds.length;
        this.mode.pickPreset!(worlds[a.at]!);
        this.mode.reset(freshSeed());
        const c = this.mode.caption();
        this.say(a.tour ? `${NAMES[this.mode.id]}: ${c.title}. ${c.note}` : `${c.title}. ${c.note}`);
      }
      fade.cancel();
      this.stage.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900 });
    }, () => {});
  }

  private async savePicture(): Promise<void> {
    try {
      const file = this.named(await takePicture(this.twin ? [this.twin.t.dish, ...this.mode.dishes] : this.mode.dishes), 'png');
      // On a phone, the share sheet is the way to the photo library.
      if (canSend(file)) await this.send(file);
      else this.download(file, '');
    } catch {
      toast('The picture could not be saved. Try again.');
    }
  }
  private named(blob: Blob, kind: string): File {
    return new File([blob], `${this.mode.caption().title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'small-rules'}.${kind}`, { type: blob.type.split(';')[0] });
  }
  private download(file: File, note: string): void {
    const url = URL.createObjectURL(file);
    h('a', { href: url, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    toast(`Saved ${file.name} to your downloads.${note}`, canSend(file) ? { label: 'Share', run: () => void this.send(file) } : undefined);
  }
  private async send(file: File): Promise<void> {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) this.download(file, '');
    }
  }

  private async recordClip(): Promise<void> {
    if (this.recording) return;
    const { mode, twin } = this;
    this.recording = true;
    this.setPlaying(true);
    this.clipBtn.classList.add('recording');
    const shown = twin ? [twin.t.dish, ...mode.dishes] : mode.dishes;
    try {
      const { blob, type } = await recordClip(() => (this.mode === mode && this.twin === twin ? shown : []), (left) => (this.clipBtn.title = `Recording, ${Math.ceil(left)} s left`));
      this.download(this.named(blob, type.includes('mp4') ? 'mp4' : 'webm'), ' It loops without a jump.');
    } catch (e) {
      toast(e instanceof Error && e.message === 'unsupported' ? 'This browser cannot record video.' : 'The clip could not be recorded. Try again.');
    }
    this.recording = false;
    this.clipBtn.classList.remove('recording');
    this.clipBtn.title = 'Record a looping clip (V)';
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
    if (this.title.textContent !== c.title) this.title.textContent = this.embedName.textContent = c.title;
    // Presets have fixed names. Anything else is the player's to name.
    this.title.hidden = !!c.rename;
    if (!this.onOverview) this.nav.mark(this.mode.id);
    this.nameInput.hidden = this.pen.hidden = !c.rename;
    if (document.activeElement !== this.nameInput && this.nameInput.value !== c.title) {
      this.nameInput.value = c.title;
      this.nameInput.size = Math.max(4, c.title.length);
    }
    if (this.note.textContent !== c.note) this.note.textContent = c.note;
    this.meta.textContent = c.meta;
    const savable = !isPuzzleKind(this.mode.id) || this.mode.specimen() !== null;
    for (const [btn, enabled] of [[this.undoBtn, this.mode.canUndo()], [this.redoBtn, this.mode.canRedo()], [this.saveBtn, savable]] as const) {
      // A disabled button that keeps focus swallows every keyboard shortcut.
      if (!enabled && document.activeElement === btn) btn.blur();
      btn.disabled = !enabled;
    }
    this.saveBtn.title = savable ? 'Save to gallery (S)' : this.mode.id === 'rulebook' || this.mode.id === 'lamps' ? 'This kind of puzzle cannot be saved. Use Share to keep a link.' : 'Solve the puzzle to save what it hides';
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

  /** Test the dish on screen at many settings at once. */
  private experiment(): void {
    const s = this.mode.specimen();
    if (s && hasBench(s.mode)) this.bench.open(s);
    else toast('Experiments run on the simulations, not the puzzles. Try Flocks or Epidemic.');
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

  private togglePlay(): void {
    if (!this.playing && this.mode.onPlay?.()) return;
    this.setPlaying(!this.playing);
  }
  isPlaying(): boolean {
    return this.playing;
  }
  setPlaying(on: boolean): void {
    this.playing = on;
    this.owed = 0;
    this.playBtn.replaceChildren(icon(on ? 'pause' : 'play', 20));
    this.embedPlay.replaceChildren(icon(on ? 'pause' : 'play'));
    this.embedPlay.setAttribute('aria-label', on ? 'Pause' : 'Play');
    this.playBtn.title = `${on ? 'Pause' : 'Play'} (Space)`;
    this.playBtn.setAttribute('aria-label', on ? 'Pause' : 'Play');
  }

  chime(kind: 'win' | 'tick'): void {
    sound.chime(kind);
    // A moment later, once the win has been written down.
    if (kind === 'win') setTimeout(() => this.stepDone(), 60);
  }

  copy(text: string, done: string, more?: { label: string; run: () => void }): void {
    navigator.clipboard.writeText(text).then(() => toast(done, more), () => toast('The browser blocked copying. Allow clipboard access and try again.'));
  }

  private copyLink(hash: string, name: string, done = 'Link copied', more?: { label: string; run: () => void }): void {
    const url = `${location.origin}${location.pathname}#${hash}`;
    // Phones have a share sheet, which also offers to copy.
    if (!onPhone()) return this.copy(url, done, more);
    navigator.share({ title: `${name} · Small Rules`, url }).catch((e: unknown) => {
      if (!(e instanceof DOMException && e.name === 'AbortError')) this.copy(url, done);
    });
  }
  private shareSpecimen(s: Specimen): void {
    const { hash, trimmed } = linkFor(s);
    this.copyLink(hash, s.name, trimmed ? 'Link copied without your drawing, which is too detailed to fit. It holds the rules and the seed.' : undefined, { label: 'Copy embed code', run: () => this.copyEmbed(s) });
  }
  private share(): void {
    // Puzzles have links of their own.
    const s = isPuzzleKind(this.mode.id) ? null : this.mode.specimen();
    if (s) this.shareSpecimen(s);
    else this.copyLink(this.mode.link(), this.mode.caption().title);
  }

  save(specimen: Specimen, thumb: string): void {
    if (gallery.add(specimen, thumb)) toast(`Saved ${specimen.name}`, { label: 'Open gallery', run: () => this.openGallery() });
    else toast('Your browser’s storage is full. Delete a few saved dishes and try again.');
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
    } }, image, h('label', { class: 'field stacked' }, h('span', { class: 'field-label' }, 'Name'), name), h('button', { type: 'submit', class: 'btn primary' }, h('span', null, 'Save dish')));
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
    const box = dialog('Help', 'wide help');
    const list = (items: (readonly [IconName, string, string])[]) => h('ul', { class: 'help-list' }, items.map(([i, name, text]) => h('li', null, icon(i), h('p', null, h('strong', null, name), text))));
    const start = h('div', { class: 'help-start' }, h('h3', null, 'New here?'), h('ol', null,
      h('li', null, h('strong', null, 'Pick a simulation'), ' from the menu at the top. It starts running by itself. If it does not, press Play.'),
      h('li', null, h('strong', null, 'Click a scene'), ' in the panel. Each one shows something different, and the text under the buttons says what to look for.'),
      h('li', null, h('strong', null, 'Change one thing.'), ' Move a slider or drag in the dish, and see what happens. Nothing can break: Undo takes back a rule, and Restart begins again.')),
      h('p', null, 'Would you rather be shown around? The Journey, at the top, leads through everything in order.'));
    fill(box.body, start, h('div', null, h('h3', null, 'Under the dish'), list(UNDER_THE_DISH), h('h3', null, 'Everywhere else'), list(TOP_RIGHT)), h('div', null, h('h3', null, 'Keyboard shortcuts'), h('dl', { class: 'keys' }, SHORTCUTS.map(([k, what]) => h('div', null, h('dt', null, k.split(/( and | to |, )/).map((p, i) => (i % 2 ? p : h('kbd', null, p)))), h('dd', null, what))))));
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
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      if (embedded) return;
      e.preventDefault();
      if (this.ambient) this.toggleAmbient();
      return this.find();
    }
    if (this.ambient) {
      const key = e.key.toLowerCase();
      if (key === 'escape' || key === 'f') this.toggleAmbient();
      else if (key === 'n') this.ambient.next = 0;
      else if (key === ' ') this.setPlaying(!this.playing);
      else return;
      e.preventDefault();
      return;
    }
    const undo = e.key.toLowerCase() === 'z';
    if (e.altKey || ((e.ctrlKey || e.metaKey) && !undo)) return;
    if (e.key === ' ' && this.onOverview) return;
    if (e.key === ' ') {
      // Space belongs to a control reached by keyboard. After a mouse click it still means play or pause.
      if (el.closest('button, summary, input, a')) {
        if (this.tabbing) return;
        el.blur(); // Firefox clicks a focused button on key up regardless.
      }
      e.preventDefault();
      this.togglePlay();
      return;
    }
    const by = (d: number) => {
      const i = Math.min(SPEEDS.length - 1, Math.max(0, SPEEDS.indexOf(this.speed as 1) + d));
      this.speed = SPEEDS[i]!;
      this.speedSeg.set(this.speed);
    };
    const action: Record<string, () => void> = {
      '.': () => this.stepOnce(), '[': () => by(-1), ']': () => by(1), r: () => this.mode.reset(), n: () => this.mode.reset(freshSeed()), x: () => this.mode.randomize(),
      z: () => (e.shiftKey ? this.mode.redo() : this.mode.undo()), i: () => void this.savePicture(), '/': () => this.find(), s: () => this.saveCurrent(), l: () => this.share(), g: () => this.openGallery(), h: () => void this.explain(), '?': () => this.helpBox.open(),
      t: () => this.guide.open(), f: () => this.toggleAmbient(this.onOverview), c: () => this.toggleCompare(), v: () => void this.recordClip(), e: () => this.experiment(),
      ...Object.fromEntries(SIMS.map((id, i) => [SIM_KEYS[i]!, () => this.switchTo(id)])), p: () => this.switchTo('puzzle'),
    };
    action.o = () => this.showPage('overview');
    action.j = () => this.showPage('journey');
    const key = e.key.toLowerCase();
    const run = action[key];
    if (embedded && key !== '.' && key !== 'r') return;
    // With no dish on show, only the keys that lead somewhere work.
    if (!run || (this.onOverview && !`${SIM_KEYS}pghtojf?/`.includes(key))) return;
    e.preventDefault();
    run();
  }

  // Loop ----------------------------------------------------------------------

  /** One step of everything on show. */
  private advance(): void {
    this.timeline.observe();
    // A restart or a jump leaves the copy behind, and then there is nothing left to compare.
    if (this.twin && this.twin.t.steps() !== this.mode.steps()) this.endCompare();
    this.mode.step();
    this.twin?.t.step();
    this.timeline.observe();
  }

  private stepOnce(): void {
    this.setPlaying(false);
    this.advance();
    this.mode.refresh();
    this.changed();
  }

  /** Fixed timestep: steps depend on elapsed time, never on the monitor's refresh rate. */
  private frame(now: number): void {
    const dt = Math.min(100, now - this.last) / 1000;
    this.last = now;
    if (this.onOverview || !this.inView) {
      requestAnimationFrame((t) => this.frame(t));
      return;
    }
    if (this.playing) {
      this.owed += dt * this.mode.rate * this.speed;
      const start = performance.now();
      // A step can press pause, and then the rest of this frame's steps must not run.
      while (this.owed >= 1 && this.playing) {
        this.advance();
        this.owed--;
        if (performance.now() - start > BUDGET_MS) {
          this.owed = 0;
          break;
        }
      }
    }
    this.mode.render();
    this.twin?.t.render();
    if (now - this.lastRefresh > 200) {
      this.lastRefresh = now;
      this.mode.refresh();
      this.paintCaption();
      this.timeline.paint();
      this.paintTwin();
      this.narrate(now);
      this.guide.update(this.mode);
      this.wander(now);
      sound.mood(this.playing ? Math.min(1, 0.3 + this.speed * 0.15) : 0);
    }
    requestAnimationFrame((t) => this.frame(t));
  }
}
