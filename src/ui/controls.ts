import { fill, h } from './dom';
import { icon, type IconName } from './icons';

export interface ButtonOptions {
  icon?: IconName;
  label: string;
  /** One word to go under the icon where there is no room beside it and no tooltip to read. */
  short?: string;
  /** Show only the icon. The label becomes the accessible name and tooltip. */
  iconOnly?: boolean;
  kind?: 'plain' | 'primary' | 'quiet' | 'danger';
  /** Keyboard shortcut, shown in the tooltip. */
  key?: string;
  onClick: () => void;
}

export function button(o: ButtonOptions): HTMLButtonElement {
  const tip = o.key ? `${o.label} (${o.key})` : o.iconOnly ? o.label : undefined;
  return h(
    'button',
    { type: 'button', class: `btn ${o.kind ?? 'plain'}${o.iconOnly ? ' icon-only' : ''}`, title: tip, 'aria-label': o.iconOnly ? o.label : undefined, 'data-short': o.short, onclick: o.onClick },
    o.icon && icon(o.icon),
    !o.iconOnly && h('span', null, o.label),
  );
}

/** A short explanation. The player can switch all of these off. */
export const tip = (text: string, tag: 'p' | 'small' = 'p', more?: HTMLElement): HTMLElement => h(tag, { class: 'hint tip' }, text, more);
/** Advice about a key, left out where there is no keyboard. */
export const keyHint = (text: string): HTMLElement => h('span', { class: 'with-keys' }, ` ${text}`);

export interface Slider {
  el: HTMLElement;
  set(v: number): void;
}

const HOLD_MS = 400;
const REPEAT_MS = 60;

/** A range input between two buttons that move it one step. Holding a button keeps it moving. Call `sync` after setting the value. */
export function stepped(input: HTMLInputElement, o: { down: string; up: string; icons?: [IconName, IconName] }): { el: HTMLElement; sync(): void } {
  const [less, more] = o.icons ?? ['minus', 'plus'];
  const side = (by: -1 | 1, label: string, name: IconName) => {
    let wait = 0;
    let repeat = 0;
    let held = false;
    const move = () => {
      const before = input.value;
      if (by > 0) input.stepUp();
      else input.stepDown();
      if (input.value !== before) input.dispatchEvent(new Event('input', { bubbles: true }));
      sync();
    };
    const stop = () => {
      clearTimeout(wait);
      clearInterval(repeat);
    };
    // The slider itself takes the arrow keys, so these stay out of the tab order.
    const b = h('button', { type: 'button', class: 'nudge', title: label, 'aria-label': label, tabindex: -1, onclick: () => {
      if (!held) move();
      held = false;
    } }, icon(name, 14));
    // Waiting before the first repeat also keeps a finger that is only scrolling past from changing anything.
    b.addEventListener('pointerdown', (e) => {
      stop();
      held = false;
      if (e.button !== 0) return;
      wait = window.setTimeout(() => {
        held = true;
        repeat = window.setInterval(() => (b.disabled || !b.isConnected ? stop() : move()), REPEAT_MS);
      }, HOLD_MS);
    });
    for (const end of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(end, stop);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    return b;
  };
  const lower = side(-1, o.down, less);
  const higher = side(1, o.up, more);
  const sync = () => {
    for (const [b, end] of [[lower, input.min], [higher, input.max]] as const) {
      const off = input.disabled || input.valueAsNumber === Number(end);
      // A disabled button that keeps focus swallows every keyboard shortcut.
      if (off && document.activeElement === b) b.blur();
      b.disabled = off;
    }
  };
  return { el: h('div', { class: 'stepped' }, lower, input, higher), sync };
}

export function slider(o: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  format?: (v: number) => string;
  /** What it does, in a few plain words. Null only where the text beside it already says so. */
  hint: string | null;
  onInput: (v: number) => void;
}): Slider {
  const format = o.format ?? String;
  const out = h('output', null);
  const input = h('input', { type: 'range', min: o.min, max: o.max, step: o.step, 'aria-label': o.label });
  const track = stepped(input, { down: `Lower ${o.label}`, up: `Raise ${o.label}` });
  const show = (v: number) => {
    out.textContent = format(v);
    input.setAttribute('aria-valuetext', format(v));
    input.style.setProperty('--fill', `${((v - o.min) / (o.max - o.min)) * 100}%`);
    track.sync();
  };
  input.addEventListener('input', () => {
    show(input.valueAsNumber);
    o.onInput(input.valueAsNumber);
  });
  const set = (v: number) => {
    input.valueAsNumber = v;
    show(v);
  };
  set(o.value);
  return { el: h('div', { class: 'slider' }, h('span', { class: 'slider-label' }, o.label), out, track.el, o.hint && tip(o.hint, 'small')), set };
}

export interface Segmented<T> {
  el: HTMLElement;
  set(v: T): void;
}

/** A small set of exclusive choices, as native radio buttons. */
export function segmented<T extends string | number>(o: {
  label: string;
  options: readonly { value: T; label: string; icon?: IconName }[];
  value: T;
  onChange: (v: T) => void;
}): Segmented<T> {
  const name = `seg-${Math.random().toString(36).slice(2)}`;
  const inputs = o.options.map((opt) =>
    h('input', { type: 'radio', name, 'aria-label': opt.label, onchange: () => o.onChange(opt.value) }),
  );
  const set = (v: T) => o.options.forEach((opt, i) => (inputs[i]!.checked = opt.value === v));
  set(o.value);
  const el = h(
    'div',
    { class: 'segmented', role: 'radiogroup', 'aria-label': o.label },
    o.options.map((opt, i) => h('label', null, inputs[i]!, h('span', null, opt.icon && icon(opt.icon, 16), opt.label))),
  );
  return { el, set };
}

export function toggle(o: { label: string; value: boolean; hint: string | null; onChange: (v: boolean) => void }): { el: HTMLElement; set(v: boolean): void } {
  const input = h('input', { type: 'checkbox', role: 'switch', onchange: () => o.onChange(input.checked) });
  input.checked = o.value;
  return { el: h('label', { class: 'toggle' }, h('span', null, o.label, o.hint && tip(o.hint, 'small')), input), set: (v) => (input.checked = v) };
}

export const field = (label: string, control: HTMLElement, hint?: string): HTMLElement => {
  const row = h('div', { class: 'field' }, h('span', { class: 'field-label' }, label), control);
  return hint ? h('div', { class: 'explained' }, row, tip(hint)) : row;
};

export function select<T extends string | number>(o: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}): HTMLSelectElement {
  const el = h(
    'select',
    { 'aria-label': o.label, onchange: () => o.onChange(o.options[el.selectedIndex]!.value) },
    o.options.map((opt) => h('option', { value: opt.value }, opt.label)),
  );
  el.selectedIndex = Math.max(0, o.options.findIndex((opt) => opt.value === o.value));
  return el;
}

/** Collapsible panel section. */
export function section(title: string, ...children: Parameters<typeof h>[2][]): HTMLDetailsElement {
  return h('details', { class: 'section', open: true }, h('summary', null, h('h2', null, title), icon('chevron', 16)), h('div', { class: 'section-body' }, ...children));
}

/** Preset picker: a row of choices, and what the current one is actually doing. */
export function presets(o: { items: { name: string; group?: string; about: string; detail: string }[]; onPick: (name: string) => void }): { el: HTMLElement; set(name: string | null, title?: string): void } {
  const buttons = o.items.map((p) => h('button', { type: 'button', class: 'chip', title: p.about, onclick: () => o.onPick(p.name) }, p.name));
  const groups = [...new Set(o.items.map((p) => p.group))];
  const detail = h('p', { class: 'preset-detail' });
  let from: string | undefined;
  const back = button({ icon: 'undo', label: 'Back to the scene', onClick: () => from && o.onPick(from) });
  const backRow = h('div', { class: 'row', hidden: true }, back);
  return {
    el: h('div', { class: 'presets' }, groups.map((g) => h('div', null, g && h('p', { class: 'chips-title' }, g), h('div', { class: 'chips', role: 'group', 'aria-label': g ?? 'Scenes' }, buttons.filter((_, i) => o.items[i]!.group === g)))), detail, backRow),
    /** `title` is what the dish is called, which says which scene a changed one came from. */
    set: (name, title = '') => {
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(o.items[i]!.name === name)));
      from = name === null ? o.items.find((p) => title === `${p.name}, changed`)?.name : undefined;
      backRow.hidden = !from;
      back.querySelector('span')!.textContent = `Back to ${from}`;
      detail.textContent = o.items.find((p) => p.name === name)?.detail ?? (from ? `You have changed ${from}, so this one is yours. Save keeps it, and its name above the dish can be edited.` : 'This one is your own. Click its name above the dish to rename it.');
    },
  };
}

export function dialog(title: string, className = ''): { el: HTMLDialogElement; body: HTMLElement; open(): void; close(): void; onClose(fn: () => void): void } {
  const body = h('div', { class: 'dialog-body' });
  const el = h(
    'dialog',
    { class: `dialog ${className}`, 'aria-label': title },
    h('header', null, h('h2', null, title), button({ icon: 'close', label: 'Close', iconOnly: true, kind: 'quiet', onClick: () => el.close() })),
    body,
  );
  // A press that starts and ends on the backdrop closes the dialog.
  let pressed = false;
  el.addEventListener('pointerdown', (e) => (pressed = e.target === el));
  el.addEventListener('click', (e) => pressed && e.target === el && el.close());
  document.body.append(el);
  return { el, body, open: () => !el.open && el.showModal(), close: () => el.close(), onClose: (fn) => el.addEventListener('close', fn) };
}

let toastTimer = 0;
export function toast(message: string, action?: { label: string; run: () => void }): void {
  let host = document.querySelector<HTMLElement>('.toast');
  if (!host) {
    host = h('div', { class: 'toast', role: 'status', popover: 'manual' });
    document.body.append(host);
  }
  const box = host;
  const hide = () => box.matches(':popover-open') && box.hidePopover();
  fill(
    box,
    h('span', null, message),
    action && h('button', { type: 'button', onclick: () => { action.run(); hide(); } }, action.label),
  );
  // Reopening moves the toast above any dialog opened since.
  hide();
  box.showPopover();
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(hide, action ? 7000 : 3200);
}
