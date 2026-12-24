import { LampGame, LIFE_H, LIFE_W, type Spot } from '../sim/lamps';
import { BLANK, checkLevel, madeLevels, type KeptLevel } from '../store/levels';
import { button, dialog, field, segmented, slider, tip, toast } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fill, h } from '../ui/dom';
import { drawLamps } from '../ui/lamp-board';
import { looks } from '../ui/looks';
import { freshSeed } from './mode';

const newId = (): string => crypto.randomUUID?.() ?? `${Date.now()}-${freshSeed()}`;
type Point = { x: number; y: number };

const NOTHING: ReadonlySet<number> = new Set();
let shared: { box: ReturnType<typeof dialog>; dish: Dish } | null = null;

/** Draw a level. The board is the puzzle's own picture, so what you see is what will be played. */
export function openEditor(from: KeptLevel | null, o: { play: (level: KeptLevel) => void; closed: () => void }): void {
  const { box, dish } = (shared ??= { box: dialog('Make a level', 'wide editor'), dish: new Dish('Level board', 'Arrow keys move a cursor. Enter uses the tool.') });
  let made: KeptLevel = from ? structuredClone(from) : { id: newId(), game: 'lamps', won: false, level: structuredClone(BLANK) };
  let touched = false;
  let open = true;
  let tool = '';
  let start: Point | null = null;
  let now: Point | null = null;
  const side = h('div', { class: 'editor-side' });

  const preview = () => new LampGame(made.level, []);
  let picture = preview();
  /** Every change goes through the same checks as a link, so a level can never be drawn that could not be shared. */
  const edit = (patch: object) => {
    try {
      const next = checkLevel({ game: 'lamps', won: false, level: { ...made.level, answer: [], ...patch } });
      made = { ...next, id: made.id };
      touched = true;
      picture = preview();
    } catch {
      toast('A level needs at least one of those, and has room for only so many.');
    }
  };

  const TOOLS: { id: string; label: string; hint: string; press?: (p: Point) => void; line?: (a: Point, b: Point) => void }[] = [
    { id: 'lamps', label: 'Lamp', hint: 'Click to add or remove a lamp. Life has to touch every one.', press: (p) => flip('lamps', p) },
    { id: 'thorns', label: 'Thorn', hint: 'Click to add or remove a thorn. Life must never touch one.', press: (p) => flip('thorns', p) },
    { id: 'fixed', label: 'Cell', hint: 'Click to add or remove a living cell that is there from the start.', press: (p) => flip('fixed', p) },
    { id: 'zone', label: 'Box', hint: 'Drag out the box where the player may place cells.', line: (a, b) => { const [x, y] = [Math.floor(Math.min(a.x, b.x)), Math.floor(Math.min(a.y, b.y))]; edit({ zone: [x, y, Math.floor(Math.max(a.x, b.x)) - x + 1, Math.floor(Math.max(a.y, b.y)) - y + 1] }); } },
  ];
  const flip = (key: 'lamps' | 'thorns' | 'fixed', p: Point) => {
    const l = made.level;
    const at: Spot = [Math.floor(p.x), Math.floor(p.y)];
    const same = (s: Spot) => s[0] === at[0] && s[1] === at[1];
    const had = l[key].some(same);
    // One thing per square.
    const clean = Object.fromEntries((['lamps', 'thorns', 'fixed'] as const).map((k) => [k, l[k].filter((s) => !same(s))]));
    edit({ ...clean, ...(had ? {} : { [key]: [...clean[key]!, at] }) });
  };
  const current = () => TOOLS.find((t) => t.id === tool)!;

  const build = () => {
    tool = TOOLS[0]!.id;
    dish.setWorld(LIFE_W, LIFE_H);
    dish.cursorStep = 1;
    const hint = tip('');
    hint.classList.remove('tip');
    const say = () => (hint.textContent = current().hint);
    say();
    const num = (key: 'budget' | 'steps', label: string, min: number, max: number, step: number, note: string) => slider({ label, min, max, step, value: made.level[key], hint: note, onInput: (v) => edit({ [key]: v }) }).el;
    const title = h('input', { type: 'text', maxlength: 40, value: made.level.name, 'aria-label': 'Name of this level', oninput: () => { made.level = { ...made.level, name: title.value.trim() || 'Untitled level' }; touched = true; } });
    const controls = [num('budget', 'Cells allowed', 1, 24, 1, 'How many cells the player may place'), num('steps', 'Generations', 5, 150, 5, 'How long before the lamps go cold')];
    const go = button({ icon: 'play', label: 'Play it', kind: 'primary', onClick: () => {
      if (!keep()) return;
      box.close();
      o.play(made);
    } });
    fill(side,
      h('label', { class: 'field stacked' }, h('span', { class: 'field-label' }, 'Name'), title),
      field('Tool', segmented<string>({ label: 'Tool', options: TOOLS.map((t) => ({ value: t.id, label: t.label })), value: tool, onChange: (v) => { tool = v; say(); } }).el), hint, controls,
      h('div', { class: 'row' }, go), h('p', { class: 'hint' }, 'Solve it yourself and you can send it to a friend. That proves it can be done.'));
  };
  const keep = (): boolean => {
    if (madeLevels.keep(made)) return true;
    toast('Your browser’s storage is full. Delete a few levels or saved dishes and try again.');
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
    drawLamps(dish, looks.get('games'), made.level, picture, NOTHING);
    const { ctx } = dish;
    if (start && now && current().line) {
      ctx.strokeStyle = looks.get('games').you;
      ctx.lineWidth = 0.15;
      ctx.beginPath();
      ctx.rect(Math.floor(Math.min(start.x, now.x)), Math.floor(Math.min(start.y, now.y)), Math.abs(Math.floor(now.x) - Math.floor(start.x)) + 1, Math.abs(Math.floor(now.y) - Math.floor(start.y)) + 1);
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

