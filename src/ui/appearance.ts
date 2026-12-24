import { BODIES, DEFAULT_LOOKS, sameLook, SHAPES, STYLES, type Body, type Looks, type Shape } from '../store/look';
import { button, field, section, slider, tip, toggle } from './controls';
import { fill, h } from './dom';
import { icon } from './icons';
import { looks } from './looks';
import { shapeIcon } from './species';

const title = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export function colorInput(label: string, value: string, onInput: (v: string) => void): HTMLInputElement {
  const el = h('input', { type: 'color', value, title: label, 'aria-label': label, oninput: () => onInput(el.value) });
  return el;
}

/** A row of small shape buttons, one of which is on. */
export function shapePicker<T extends Body>(label: string, shapes: readonly T[], value: T, onPick: (s: T) => void): HTMLElement {
  return h('div', { class: 'shapes', role: 'group', 'aria-label': label }, shapes.map((s) =>
    h('button', { type: 'button', title: title(s), 'aria-label': `${label}: ${s}`, 'aria-pressed': String(s === value), onclick: () => onPick(s) }, s === 'microbe' ? icon('microbe', 16) : shapeIcon(s as Shape))));
}

/** Chips for ready-made styles. Lit when the current look matches one exactly. */
function styleChips<K extends keyof Looks>(mode: K): { el: HTMLElement; sync: () => void } {
  const entries = Object.entries(STYLES[mode]) as [string, Partial<Looks[K]>][];
  const chips = entries.map(([name, patch]) => h('button', { type: 'button', class: 'chip', onclick: () => looks.change(mode, structuredClone(patch)) }, name));
  return {
    el: h('div', { class: 'chips', role: 'group', 'aria-label': 'Styles' }, chips),
    sync: () => entries.forEach(([, patch], i) => chips[i]!.setAttribute('aria-pressed', String(Object.entries(patch).every(([k, v]) => sameLook(v, looks.get(mode)[k as keyof Looks[K]]))))),
  };
}

const resetButton = (mode: keyof Looks) => button({ icon: 'reset', label: 'Reset appearance', onClick: () => looks.change(mode, structuredClone(DEFAULT_LOOKS[mode])) });

/** Color and shape for each species in the dish, plus the dish itself. */
export function particleAppearance(o: { species: () => number; trails?: boolean }): { el: HTMLElement; sync: () => void } {
  const styles = styleChips('particles');
  const rows = h('div', { class: 'species-rows' });
  const background = colorInput('Background color', '#000000', (v) => looks.change('particles', { background: v }));
  const size = slider({ label: 'Particle size', hint: 'Only changes the drawing', min: 0.5, max: 2.5, step: 0.1, value: 1, format: (v) => `${v.toFixed(1)}×`, onInput: (v) => looks.change('particles', { size: v }) });
  const glow = toggle({ label: 'Glow', hint: 'A soft halo around each particle', value: true, onChange: (v) => looks.change('particles', { glow: v }) });
  const trails = toggle({ label: 'Leave trails', hint: 'Shows where each particle has just been', value: false, onChange: (v) => looks.change('particles', { trails: v }) });
  let built = '';
  const set = (i: number, patch: Partial<Looks['particles']['species'][number]>) =>
    looks.change('particles', { species: looks.get('particles').species.map((s, k) => (k === i ? { ...s, ...patch } : s)) });

  const sync = () => {
    const look = looks.get('particles');
    const n = o.species();
    const names = looks.names();
    styles.sync();
    // Rebuilding would close an open color picker, so only do it when shapes or the count change.
    const now = `${n} ${look.species.map((s) => s.shape).join()}`;
    if (now !== built) {
      built = now;
      const focus = rows.contains(document.activeElement) ? document.activeElement!.getAttribute('aria-label') : null;
      fill(rows, look.species.slice(0, n).map((s, i) => h('div', { class: 'species-row' }, colorInput(`Color of species ${i + 1}`, s.color, (color) => set(i, { color })), shapePicker(`Shape of species ${i + 1}`, SHAPES, s.shape, (shape) => set(i, { shape })))));
      if (focus) [...rows.querySelectorAll<HTMLElement>('[aria-label]')].find((e) => e.getAttribute('aria-label') === focus)?.focus();
    }
    rows.querySelectorAll<HTMLInputElement>('input').forEach((input, i) => {
      input.value = look.species[i]!.color;
      input.title = names[i]!;
      input.parentElement!.style.setProperty('--c', look.species[i]!.color);
    });
    rows.style.setProperty('--under', look.background);
    background.value = look.background;
    size.set(look.size);
    glow.set(look.glow);
    trails.set(look.trails);
  };
  looks.on('particles', sync);
  return { el: section('Appearance', styles.el, rows, size.el, field('Background', background), glow.el, o.trails && trails.el, h('div', { class: 'row' }, resetButton('particles'))), sync };
}

/** Appearance controls for the screens whose look is a flat list of settings. */
export function flatAppearance<K extends 'evolution' | 'genetics' | 'creatures' | 'flock' | 'gravity' | 'epidemic' | 'sand' | 'games'>(mode: K, o: {
  colors: { key: string; label: string; /** Settings that must change for this color to show. */ also?: () => Record<string, string> }[];
  sizeLabel?: string;
  extra?: HTMLElement[];
  onSync?: () => void;
}): HTMLElement {
  type Flat = Record<string, string | number | boolean>;
  const get = () => looks.get(mode) as unknown as Flat;
  const set = (patch: Flat) => looks.change(mode, patch as Partial<Looks[K]>);
  const styles = styleChips(mode);
  const bodies = h('div', null);
  const colors = o.colors.map(({ key, label, also }) => ({ key, label, input: colorInput(label, '#000000', (v) => set({ [key]: v, ...also?.() })) }));
  const size = o.sizeLabel && slider({ label: o.sizeLabel, hint: 'Only changes the drawing', min: 0.5, max: 2.5, step: 0.1, value: 1, format: (v) => `${v.toFixed(1)}×`, onInput: (v) => set({ size: v }) });
  let body = '';
  const sync = () => {
    const look = get();
    styles.sync();
    if (look.body && look.body !== body) {
      body = look.body as string;
      fill(bodies, shapePicker<Body>('Body shape', BODIES, look.body as Body, (b) => {
        set({ body: b });
        bodies.querySelector<HTMLElement>('[aria-pressed=true]')?.focus();
      }));
    }
    for (const c of colors) c.input.value = look[c.key] as string;
    if (size) size.set(look.size as number);
    o.onSync?.();
  };
  looks.on(mode, sync);
  sync();
  return section('Appearance', styles.el, 'body' in get() && field('Body', bodies), size && size.el, h('div', { class: 'swatches' }, colors.map((c) => h('label', null, c.input, c.label))), o.extra ?? [], h('div', { class: 'row' }, resetButton(mode)));
}

/** Three-color gradient for the screens that show amounts. */
export function fieldAppearance(mode: 'chemistry' | 'lenia' | 'slime'): HTMLElement {
  const styles = styleChips(mode);
  const inputs = ([['low', 'Empty'], ['middle', 'Halfway'], ['high', 'Full']] as const).map(([key, label]) => ({ key, label, input: colorInput(label, '#000000', (v) => looks.change(mode, { [key]: v })) }));
  const bar = h('i', { class: 'ramp' });
  const sync = () => {
    const look = looks.get(mode);
    styles.sync();
    for (const i of inputs) i.input.value = look[i.key];
    bar.style.background = `linear-gradient(90deg, ${look.low}, ${look.middle}, ${look.high})`;
  };
  looks.on(mode, sync);
  sync();
  return section('Appearance', styles.el, h('div', { class: 'legend' }, bar), h('div', { class: 'swatches thirds' }, inputs.map((c) => h('label', null, c.input, c.label))), tip('Every amount in between is a blend of these.'), h('div', { class: 'row' }, resetButton(mode)));
}

export function automataAppearance(): { styles: HTMLElement } {
  const styles = styleChips('automata');
  looks.on('automata', styles.sync);
  styles.sync();
  return { styles: styles.el };
}
