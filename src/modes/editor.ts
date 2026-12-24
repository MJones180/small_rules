import type { FireLevel } from '../sim/games/fire';
import type { Fence, HerdLevel } from '../sim/games/herd';
import type { LampLevel, Spot } from '../sim/games/lamps';
import { BLANK, checkLevel, madeLevels, type KeptLevel, type MadeGame, type MadeLevel } from '../store/levels';
import { button, dialog, field, segmented, select, slider, tip, toast, toggle } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fill, h } from '../ui/dom';
import { looks } from '../ui/looks';
import { freshSeed } from './mode';
import { GAMES } from './plays';

const newId = (): string => crypto.randomUUID?.() ?? `${Date.now()}-${freshSeed()}`;
export const EDITABLE: readonly MadeGame[] = ['herd', 'fire', 'lamps'];
type Point = { x: number; y: number };

let shared: { box: ReturnType<typeof dialog>; dish: Dish } | null = null;

/** Draw a level. The board is the game's own picture, so what you see is what will be played. */
export function openEditor(from: KeptLevel | MadeGame, o: { play: (level: KeptLevel) => void; closed: () => void }): void {
  const { box, dish } = (shared ??= { box: dialog('Make a level', 'wide editor'), dish: new Dish('Level board', 'Arrow keys move a cursor. Enter uses the tool.') });
  let made: KeptLevel = typeof from === 'string' ? ({ id: newId(), game: from, won: false, level: structuredClone(BLANK[from]) } as KeptLevel) : structuredClone(from);
  let touched = false;
  let open = true;
  let tool = '';
  let start: Point | null = null;
  let now: Point | null = null;
  const host = { begin() {}, changed() {} };
  const side = h('div', { class: 'editor-side' });

  const preview = () => GAMES.find((g) => g.id === made.game)!.make!(made.level as never, 1, host);
  let picture = preview();
  /** Every change goes through the same checks as a link, so a level can never be drawn that could not be shared. */
  const edit = (patch: object) => {
    try {
      const next = checkLevel({ game: made.game, won: false, level: { ...made.level, answer: [], ...patch } });
      made = { ...next, id: made.id };
      touched = true;
      picture = preview();
    } catch {
      toast('A level needs at least one of those, and has room for only so many.');
    }
  };
  const near = (a: Spot, p: Point, r: number) => Math.hypot(a[0] - p.x, a[1] - p.y) < r;

  const TOOLS: Record<MadeGame, { id: string; label: string; hint: string; press?: (p: Point) => void; line?: (a: Point, b: Point) => void }[]> = {
    herd: [
      { id: 'fence', label: 'Fence', hint: 'Drag to build a fence. Sheep cannot cross it, but the dog can.', line: (a, b) => Math.hypot(a.x - b.x, a.y - b.y) > 12 && edit({ fences: [...(made.level as HerdLevel).fences, [a.x, a.y, b.x, b.y]] }) },
      { id: 'flock', label: 'Flock', hint: 'Click where the sheep should start.', press: (p) => edit({ from: [p.x, p.y, (made.level as HerdLevel).from[2]] }) },
      { id: 'pen', label: 'Pen', hint: 'Click where the middle of the pen should go.', press: (p) => { const { pen } = made.level as HerdLevel; edit({ pen: { ...pen, x: p.x - pen.w / 2, y: p.y - pen.h / 2 } }); } },
      { id: 'erase', label: 'Erase', hint: 'Click a fence to remove it.', press: (p) => edit({ fences: (made.level as HerdLevel).fences.filter((f) => fenceGap(f, p) > 14) }) },
    ],
    fire: [
      { id: 'house', label: 'House', hint: 'Click to build a house. Up to nine.', press: (p) => edit({ houses: [...(made.level as FireLevel).houses, [Math.floor(p.x) - 2, Math.floor(p.y) - 2]] }) },
      { id: 'spark', label: 'Fire', hint: 'Click where a fire should start. Up to six.', press: (p) => edit({ sparks: [...(made.level as FireLevel).sparks, [Math.floor(p.x), Math.floor(p.y)]] }) },
      { id: 'erase', label: 'Erase', hint: 'Click a house or a fire to remove it.', press: (p) => { const l = made.level as FireLevel; edit({ houses: l.houses.filter(([x, y]) => !near([x + 2.5, y + 2.5], p, 5)), sparks: l.sparks.filter((s) => !near(s, p, 4)) }); } },
    ],
    lamps: [
      { id: 'lamps', label: 'Lamp', hint: 'Click to add or remove a lamp. Life has to touch every one.', press: (p) => flip('lamps', p) },
      { id: 'thorns', label: 'Thorn', hint: 'Click to add or remove a thorn. Life must never touch one.', press: (p) => flip('thorns', p) },
      { id: 'fixed', label: 'Cell', hint: 'Click to add or remove a living cell that is there from the start.', press: (p) => flip('fixed', p) },
      { id: 'zone', label: 'Box', hint: 'Drag out the box where the player may place cells.', line: (a, b) => { const [x, y] = [Math.floor(Math.min(a.x, b.x)), Math.floor(Math.min(a.y, b.y))]; edit({ zone: [x, y, Math.floor(Math.max(a.x, b.x)) - x + 1, Math.floor(Math.max(a.y, b.y)) - y + 1] }); } },
    ],
  };
  const flip = (key: 'lamps' | 'thorns' | 'fixed', p: Point) => {
    const l = made.level as LampLevel;
    const at: Spot = [Math.floor(p.x), Math.floor(p.y)];
    const same = (s: Spot) => s[0] === at[0] && s[1] === at[1];
    const had = l[key].some(same);
    // One thing per square.
    const clean = Object.fromEntries((['lamps', 'thorns', 'fixed'] as const).map((k) => [k, l[k].filter((s) => !same(s))]));
    edit({ ...clean, ...(had ? {} : { [key]: [...clean[key]!, at] }) });
  };
  const current = () => TOOLS[made.game].find((t) => t.id === tool)!;

  const build = () => {
    tool = TOOLS[made.game][0]!.id;
    dish.setWorld(...picture.world);
    dish.cursorStep = picture.cursorStep;
    const hint = tip('');
    hint.classList.remove('tip');
    const say = () => (hint.textContent = current().hint);
    say();
    const num = (key: string, label: string, min: number, max: number, step: number, note: string, format?: (v: number) => string) => slider({ label, min, max, step, value: (made.level as unknown as Record<string, number>)[key]!, format, hint: note, onInput: (v) => edit({ [key]: v }) }).el;
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const title = h('input', { type: 'text', maxlength: 40, value: made.level.name, 'aria-label': 'Name of this level', oninput: () => { made.level = { ...made.level, name: title.value.trim() || 'Untitled level' } as never; touched = true; } });
    const controls: HTMLElement[] = [];
    if (made.game === 'herd') {
      const l = made.level;
      controls.push(num('sheep', 'Sheep', 3, 40, 1, 'More sheep are harder to keep together'),
        slider({ label: 'Spread', min: 20, max: 170, step: 5, value: l.from[2], hint: 'How scattered they start', onInput: (v) => { const { from: f } = made.level as HerdLevel; edit({ from: [f[0], f[1], v] }); } }).el,
        num('cohere', 'Togetherness', 0.2, 1.5, 0.05, 'How much they like to bunch up', (v) => `${v.toFixed(2)}×`), num('seconds', 'Time', 20, 180, 5, 'Seconds on the clock', (v) => `${v} s`),
        field('Pen opens', select({ label: 'Pen opens', options: [{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }, { value: 'top', label: 'Top' }], value: l.pen.open, onChange: (open) => edit({ pen: { ...(made.level as HerdLevel).pen, open } }) })));
    } else if (made.game === 'fire') {
      const [wx, wy] = made.level.wind;
      let [force, angle] = [Math.hypot(wx, wy), (Math.round((Math.atan2(wy, wx) * 180) / Math.PI) + 360) % 360];
      const wind = () => edit({ wind: [Math.cos((angle * Math.PI) / 180) * force, Math.sin((angle * Math.PI) / 180) * force] });
      controls.push(num('budget', 'Digging', 50, 1200, 10, 'How much ground the player can clear'), num('woods', 'Woods', 0.02, 0.9, 0.02, 'Woods burn longer and throw sparks', pct),
        slider({ label: 'Wind', min: 0, max: 1.2, step: 0.05, value: force, format: (v) => (v ? v.toFixed(2) : 'Calm'), hint: 'Fire runs with the wind', onInput: (v) => { force = v; wind(); } }).el,
        slider({ label: 'Wind blows to', min: 0, max: 355, step: 5, value: angle, format: (v) => ['Right', 'Lower right', 'Down', 'Lower left', 'Left', 'Upper left', 'Up', 'Upper right'][Math.round(v / 45) % 8]!, hint: 'The arrow on the board shows it', onInput: (v) => { angle = v; wind(); } }).el,
        toggle({ label: 'River', value: !!made.level.river, hint: 'Water never burns, but sparks can cross it', onChange: (on) => edit({ river: on ? 60 : undefined }) }).el,
        h('div', { class: 'row' }, button({ icon: 'dice', label: 'New land', onClick: () => edit({ seed: freshSeed() }) })));
    } else controls.push(num('budget', 'Cells allowed', 1, 24, 1, 'How many cells the player may place'), num('steps', 'Generations', 5, 150, 5, 'How long before the lamps go cold'));
    const go = button({ icon: 'play', label: 'Play it', kind: 'primary', onClick: () => {
      if (!keep()) return;
      box.close();
      o.play(made);
    } });
    fill(side,
      segmented<MadeGame>({ label: 'Game', options: EDITABLE.map((g) => ({ value: g, label: GAMES.find((x) => x.id === g)!.name })), value: made.game, onChange: (g) => {
        if (g === made.game) return;
        if (touched) keep();
        made = { id: newId(), game: g, won: false, level: structuredClone(BLANK[g]) } as KeptLevel;
        touched = false;
        picture = preview();
        build();
      } }).el,
      h('label', { class: 'field stacked' }, h('span', { class: 'field-label' }, 'Name'), title),
      field('Tool', segmented<string>({ label: 'Tool', options: TOOLS[made.game].map((t) => ({ value: t.id, label: t.label })), value: tool, onChange: (v) => { tool = v; say(); } }).el), hint, controls,
      h('div', { class: 'row' }, go), h('p', { class: 'hint' }, 'Beat it yourself and you can send it to a friend. That proves it can be won.'));
  };
  const keep = (): boolean => {
    if (madeLevels.keep(made)) return true;
    toast('Your browser’s storage is full. Delete a few levels or specimens and try again.');
    return false;
  };

  dish.onHover = (p) => (now = p);
  dish.onPress = (p) => {
    start = p;
    current().press?.(p);
  };
  dish.onDrag = (p) => (now = p);
  dish.onRelease = () => {
    if (start && now) current().line?.(start, now);
    start = null;
  };
  const frame = () => {
    if (!open) return;
    picture.draw(dish, looks.get('games'));
    const { ctx } = dish;
    if (start && now && current().line) {
      ctx.strokeStyle = looks.get('games').you;
      ctx.lineWidth = made.game === 'lamps' ? 0.15 : 4;
      ctx.beginPath();
      if (made.game === 'lamps') ctx.rect(Math.floor(Math.min(start.x, now.x)), Math.floor(Math.min(start.y, now.y)), Math.abs(Math.floor(now.x) - Math.floor(start.x)) + 1, Math.abs(Math.floor(now.y) - Math.floor(start.y)) + 1);
      else [ctx.moveTo(start.x, start.y), ctx.lineTo(now.x, now.y)];
      ctx.stroke();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    dish.drawCursor();
    requestAnimationFrame(frame);
  };
  box.el.addEventListener('close', () => {
    open = false;
    if (touched) keep();
    o.closed();
  }, { once: true });
  build();
  fill(box.body, dish.el, side);
  box.open();
  requestAnimationFrame(frame);
}

function fenceGap([x1, y1, x2, y2]: Fence, p: Point): number {
  const [lx, ly] = [x2 - x1, y2 - y1];
  const t = Math.min(1, Math.max(0, ((p.x - x1) * lx + (p.y - y1) * ly) / (lx * lx + ly * ly || 1)));
  return Math.hypot(p.x - x1 - lx * t, p.y - y1 - ly * t);
}
export type { MadeLevel };
