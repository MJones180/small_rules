import type { Moment } from '../sim/watch';
import type { Specimen } from '../store/codec';
import { checkLevel, decodeLevel, encodeLevel, madeLevels, type KeptLevel, type MadeLevel } from '../store/levels';
import { storage } from '../store/storage';
import { flatAppearance } from '../ui/appearance';
import { button, section, tip, toast } from '../ui/controls';
import { EDITABLE, openEditor } from './editor';
import { Dish } from '../ui/dish';
import { fill, h } from '../ui/dom';
import { icon } from '../ui/icons';
import { looks } from '../ui/looks';
import { freshSeed, type App, type Caption, type Mode } from './mode';
import { GAMES, retry, type GameInfo, type Play } from './plays';

const starRow = (n: number) => h('span', { class: 'stars', role: 'img', 'aria-label': `${n} of 3 stars` }, [1, 2, 3].map((k) => h('i', { class: k <= n ? 'on' : '' }, '★')));

/** 'herd-2' and so on: which game and which level, counted from 1. */
function parse(key: string): { game: GameInfo; level: number } | null {
  const [id, n] = key.split('-');
  const game = GAMES.find((g) => g.id === id);
  const level = Number(n) - 1;
  return game && Number.isInteger(level) && game.levels[level] ? { game, level } : null;
}
const MADE = 'made-';
export const isGameKey = (key: string): boolean => (key.startsWith(MADE) ? decodeLevel(key.slice(MADE.length)) !== null : parse(key) !== null);
interface Where {
  game: GameInfo;
  level: number;
  /** A level someone drew. It has an id if it was drawn here. */
  made?: MadeLevel & { id?: string };
}

export class GamesMode implements Mode {
  readonly id = 'games';
  readonly game = true;
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  private dish = new Dish('Game', 'Arrow keys move a cursor. Enter presses.');
  readonly dishes = [this.dish];
  private info: GameInfo = GAMES[0]!;
  private level = 0;
  private made: Where['made'] | null = null;
  private play!: Play;
  private best: Record<string, number> = {};
  private card = h('div', { class: 'game-card', role: 'status' });
  private list = h('div', { class: 'game-list', role: 'group', 'aria-label': 'Games' });
  private levels = h('div', { class: 'levels', role: 'group', 'aria-label': 'Levels' });
  private tools = h('div', { class: 'game-tools' });
  private how = h('ul', { class: 'bullets' });
  private starRule = tip('');
  private idea = h('p', null);
  private yours = h('div', { class: 'made-list' });

  constructor(private app: App) {
    const saved = storage.get('games') as { best?: Record<string, unknown>; last?: unknown } | null;
    for (const [key, n] of Object.entries(saved?.best ?? {})) if (isGameKey(key) && [1, 2, 3].includes(n as number)) this.best[key] = n as number;
    this.dish.onHover = (p) => this.play.hover?.(p);
    this.dish.onPress = (p) => this.act(() => this.play.press?.(p));
    this.dish.onDrag = (p) => this.act(() => this.play.drag?.(p));
    // The buttons a game needs sit right under it, where they cannot be missed.
    this.stage = h('div', { class: 'game-stage' }, this.dish.el, this.tools);
    this.dish.overlay.append(this.card);
    this.panel = h('div', { class: 'panel-inner' },
      section('Games', this.list),
      section('Level', this.levels, this.starRule),
      section('Your levels', this.yours, h('div', { class: 'row' }, button({ icon: 'hammer', label: 'Make a level', onClick: () => this.edit(EDITABLE.find((g) => g === this.info.id) ?? 'herd') }))),
      section('How to play', this.how),
      section('The idea behind it', this.idea),
      flatAppearance('games', { colors: [{ key: 'you', label: 'You' }, { key: 'others', label: 'Others' }, { key: 'goal', label: 'Goal' }, { key: 'danger', label: 'Danger' }, { key: 'background', label: 'Background' }], extra: [tip('Runners in the races wear your Particles colors.')] }),
    );
    const last = parse(typeof saved?.last === 'string' ? saved.last : '');
    this.load(last ?? { game: this.info, level: 0 });
  }

  get gameId(): string {
    return this.info.id;
  }
  /** Open the level editor, starting from nothing. */
  make(): void {
    this.edit('herd');
  }
  private edit(from: KeptLevel | (typeof EDITABLE)[number]): void {
    openEditor(from, { play: (made) => this.playMade(made), closed: () => this.paintYours() });
  }
  private playMade(made: MadeLevel & { id?: string }): void {
    this.load({ game: GAMES.find((g) => g.id === made.game)!, level: 0, made });
  }
  begin(): void {
    this.paintYours();
  }

  open(key: string): void {
    const sent = key.startsWith(MADE) ? decodeLevel(key.slice(MADE.length)) : null;
    if (sent) return this.playMade(sent);
    const to = parse(key);
    if (to) this.load(to);
  }
  pickPreset(name: string): void {
    const game = GAMES.find((g) => g.name === name);
    if (game) this.load({ game, level: this.next(game) });
  }
  /** The first level without a star, or the last one. */
  private next(game: GameInfo): number {
    const i = game.levels.findIndex((_, k) => !this.best[`${game.id}-${k + 1}`]);
    return i < 0 ? game.levels.length - 1 : i;
  }
  private get key(): string {
    return `${this.info.id}-${this.level + 1}`;
  }

  private load(to: Where): void {
    this.info = to.game;
    this.level = to.level;
    this.made = to.made ?? null;
    if (!this.made) this.store();
    this.deal(this.fresh());
  }
  private fresh = (): Play => (this.made ? this.info.make!(this.made.level as never, freshSeed(), this.host) : this.info.create(this.level, freshSeed(), this.host));
  private store(): void {
    storage.set('games', { best: this.best, last: this.key });
  }
  private host = {
    begin: () => {
      this.play.phase = 'play';
      this.app.setPlaying(true);
      this.dish.canvas.focus({ preventScroll: true });
      this.paintCard();
      this.app.changed();
    },
    changed: () => {
      this.paintCard();
      this.app.changed();
    },
  };
  private deal(play: Play): void {
    this.play = play;
    this.dish.setWorld(...play.world);
    this.dish.cursorStep = play.cursorStep;
    this.dish.canvas.setAttribute('aria-label', `${this.info.name}. ${this.info.how.join(' ')} Arrow keys move, Enter presses.`);
    this.app.setPlaying(true);
    this.paintPanel();
    this.paintCard();
    this.app.changed();
  }
  private act(run: () => void): void {
    run();
    this.app.changed();
  }

  private paintPanel(): void {
    const total = (g: GameInfo) => g.levels.reduce((s, _, i) => s + (this.best[`${g.id}-${i + 1}`] ?? 0), 0);
    fill(this.list, GAMES.map((g) => h('button', { type: 'button', class: 'game', 'aria-pressed': String(g === this.info), onclick: () => this.load({ game: g, level: this.next(g) }) },
      icon(g.icon, 20), h('span', null, h('strong', null, g.name), h('small', null, g.line)), h('span', { class: 'tally', 'aria-label': `${total(g)} of ${g.levels.length * 3} stars` }, `${total(g)}/${g.levels.length * 3}`, h('i', null, '★')))));
    fill(this.levels, this.info.levels.map((l, i) => h('button', { type: 'button', class: 'level starred', title: l.name, 'aria-label': `Level ${i + 1}, ${l.name}`, 'aria-pressed': String(i === this.level && !this.made), onclick: () => this.load({ game: this.info, level: i }) },
      String(i + 1), starRow(this.best[`${this.info.id}-${i + 1}`] ?? 0))));
    fill(this.tools, this.play.tools);
    fill(this.how, this.info.how.map((t) => h('li', null, t)));
    this.starRule.textContent = this.info.stars;
    this.idea.textContent = this.info.idea;
    this.paintYours();
  }
  private paintYours(): void {
    const all = madeLevels.all();
    fill(this.yours, all.length === 0 && tip('Draw your own Sheepdog, Firebreak, or Lamplighter level, beat it, and send it to a friend.'), all.map((l) => h('div', { class: 'made', 'aria-current': this.made?.id === l.id ? 'true' : undefined },
      h('button', { type: 'button', class: 'made-play', onclick: () => this.playMade(l) }, h('strong', null, l.level.name), h('small', null, `${GAMES.find((g) => g.id === l.game)!.name}, ${l.won ? 'ready to share' : 'not beaten yet'}`)),
      button({ icon: 'edit', label: `Edit ${l.level.name}`, iconOnly: true, kind: 'quiet', onClick: () => this.edit(l) }),
      l.won && button({ icon: 'link', label: `Copy a link to ${l.level.name}`, iconOnly: true, kind: 'quiet', onClick: () => this.send(l) }),
      button({ icon: 'trash', label: `Delete ${l.level.name}`, iconOnly: true, kind: 'quiet', onClick: () => {
        madeLevels.remove(l.id);
        this.paintYours();
        toast(`Deleted ${l.level.name}`, { label: 'Undo', run: () => { madeLevels.replace(all); this.paintYours(); } });
      } }))));
  }
  private send(l: MadeLevel): void {
    this.app.copy(`${location.origin}${location.pathname}#g=${MADE}${encodeLevel(l)}`, 'Link copied. It opens straight into your level.');
  }

  private paintCard(): void {
    const { play } = this;
    const over = play.phase === 'won' || play.phase === 'lost';
    let body: (Node | null)[] = [];
    let main: HTMLElement | null = null;
    if (over) {
      const won = play.phase === 'won';
      const again = button({ icon: 'reset', label: 'Play again', kind: won ? 'plain' : 'primary', onClick: () => this.reset() });
      const mine = won && this.made?.id && this.made;
      const more = mine ? button({ icon: 'link', label: 'Copy the link', kind: 'primary', onClick: () => this.send(mine) }) : won && !this.made && this.level + 1 < this.info.levels.length && button({ icon: 'right', label: 'Next level', kind: 'primary', onClick: () => this.load({ game: this.info, level: this.level + 1 }) });
      main = more || again;
      body = [won ? starRow(play.stars()) : null, h('h3', null, won ? (play.stars() === 3 ? 'Perfect' : 'Well done') : 'Not this time'), h('p', null, mine ? 'You beat your own level, so it can be won. Send it to a friend.' : play.verdict()), h('div', { class: 'row' }, more || null, again)];
    } else if (play.phase === 'ready') {
      const c = play.card?.();
      if (c) body = [h('h3', null, c.title), h('p', null, c.text), ...c.controls];
    }
    this.card.replaceChildren(...body.filter((b): b is Node => b !== null));
    this.card.classList.toggle('on', body.length > 0);
    // The race stays in view while you choose.
    this.card.classList.toggle('high', this.info.id === 'race' && play.steps > 0);
    main?.focus({ preventScroll: true });
  }

  get rate(): number {
    return this.play.rate;
  }
  step(): void {
    if (this.play.phase !== 'play') return;
    this.play.step();
    const phase = this.play.phase as Play['phase'];
    if (phase === 'won' && this.made) {
      if (this.made.id) {
        // Whatever the maker managed becomes the mark to beat.
        const { id, game, level, won } = this.made;
        if (!won) {
          this.made = { ...checkLevel({ game, won: true, level: { ...level, ...this.play.proof?.() } }), id };
          madeLevels.keep(this.made as KeptLevel);
        }
        this.paintYours();
      }
    } else if (phase === 'won') {
      const stars = this.play.stars();
      if (stars > (this.best[this.key] ?? 0)) this.best[this.key] = stars;
      this.store();
      this.paintPanel();
    }
    if (phase === 'won' || phase === 'lost') {
      this.app.chime(phase === 'won' ? 'win' : 'tick');
      this.paintCard();
    }
  }
  render(): void {
    this.play.draw(this.dish, looks.get('games'));
    this.dish.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.dish.drawCursor();
  }
  refresh(): void {}
  /** Try the level again. */
  reset(): void {
    this.deal(retry(this.play, this.host, this.fresh));
  }
  caption(): Caption {
    if (this.made) return { title: this.made.level.name, note: `${this.info.name}. ${this.made.id ? 'Your own level.' : this.made.won ? 'Someone made this for you, and has beaten it.' : 'Someone made this. They have not beaten it yet.'}`, meta: this.play.meta() };
    const { name } = this.info.levels[this.level]!;
    return { title: this.info.name, note: `Level ${this.level + 1}. ${name}`, meta: this.play.meta() };
  }
  link(): string {
    return `g=${this.made ? MADE + encodeLevel(this.made) : this.key}`;
  }
  steps(): number {
    return this.play.steps;
  }
  moments(): Moment[] {
    return this.play.notes.splice(0);
  }
  stats(): Record<string, number> {
    return {};
  }
  thumbnail(): string {
    return this.dish.thumbnail();
  }
  // Games keep no rules of the player's own, so there is nothing to edit, save, or rewind.
  randomize(): void {}
  undo(): void {}
  canUndo(): boolean {
    return false;
  }
  specimen(): Specimen | null {
    return null;
  }
  snapshot(): unknown {
    return null;
  }
  restore(): void {}
}
