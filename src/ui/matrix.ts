import { clamp } from '../sim/types';
import { stepped } from './controls';
import { fill, h, signed } from './dom';
import { looks } from './looks';
import { speciesMark } from './species';

const feeling = (v: number): string => {
  const a = Math.abs(v);
  if (a < 0.05) return 'ignores';
  const how = a < 0.35 ? 'slightly' : a < 0.7 ? '' : 'strongly';
  return ['is', how, v > 0 ? 'drawn to' : 'repelled by'].filter(Boolean).join(' ');
};

/**
 * Editable grid of how each species (row) feels about every other (column).
 * Click a cell to edit it below the grid, drag it up or down, or use arrow keys.
 */
export class MatrixEditor {
  readonly el = h('div', { class: 'matrix-editor' });
  private species = 0;
  private values: number[] = [];
  private selected = 0;
  private cells: HTMLButtonElement[] = [];
  private grid = h('div', { class: 'matrix', role: 'group', 'aria-label': 'Attraction matrix' });
  private sentence = h('p', { class: 'matrix-sentence' });
  private range = h('input', { type: 'range', min: -1, max: 1, class: 'diverging' });
  private track = stepped(this.range, { down: 'Lower this value', up: 'Raise this value' });
  private readout = h('output', null);
  private notes = new Map<number, string>();
  onSelect: () => void = () => {};

  constructor(
    private onChange: (index: number, value: number) => void,
    private step = 0.05,
    /** Cells the player may edit. All of them when undefined. */
    private editable?: number[],
  ) {
    this.range.step = String(step);
    looks.on('particles', () => {
      if (!this.species) return;
      this.paintHeads();
      this.paint();
    });
    this.range.addEventListener('input', () => this.edit(this.selected, this.range.valueAsNumber));
    this.el.append(
      h('div', { class: 'matrix-key' }, h('span', null, 'Row feels about column'), h('span', { class: 'matrix-scale' }, h('span', null, 'repel'), h('i'), h('span', null, 'attract'))),
      this.grid,
      h('div', { class: 'matrix-detail' }, this.sentence, this.track.el, this.readout),
    );
  }

  setEditable(cells: number[] | undefined): void {
    this.editable = cells;
    this.species = 0;
    this.selected = cells?.[0] ?? 0;
    this.notes.clear();
  }

  setNote(index: number, note: string): void {
    if (note) this.notes.set(index, note);
    else this.notes.delete(index);
    this.paint();
  }

  get selection(): number {
    return this.selected;
  }

  private canEdit = (i: number) => !this.editable || this.editable.includes(i);

  set(species: number, values: number[]): void {
    this.values = [...values];
    if (species !== this.species) {
      this.species = species;
      if (this.selected >= species * species) this.selected = 0;
      this.build();
    }
    this.paint();
  }

  private edit(i: number, v: number): void {
    const value = Math.round(clamp(Math.round(v / this.step) * this.step, -1, 1) * 100) / 100 + 0;
    if (!this.canEdit(i) || value === this.values[i]) return;
    this.values[i] = value;
    this.notes.delete(i); // a hint only speaks for the value it was asked about
    this.paint();
    this.onChange(i, value);
  }

  private select(i: number): void {
    this.selected = i;
    this.paint();
    this.onSelect();
  }

  private build(): void {
    const S = this.species;
    this.grid.style.setProperty('--n', String(S));
    this.cells = [];
    const head = (s: number) => h('span', { class: 'matrix-head', 'data-species': s });
    fill(this.grid, h('span'), Array.from({ length: S }, (_, b) => head(b)));
    for (let a = 0; a < S; a++) {
      this.grid.append(head(a));
      for (let b = 0; b < S; b++) {
        const cell = this.cell(a * S + b);
        this.cells.push(cell);
        this.grid.append(cell);
      }
    }
    this.paintHeads();
  }

  private paintHeads(): void {
    const names = looks.names();
    this.grid.querySelectorAll<HTMLElement>('[data-species]').forEach((el) => {
      const s = Number(el.dataset.species);
      el.title = names[s]!;
      fill(el, speciesMark(s));
    });
  }

  private cell(i: number): HTMLButtonElement {
    const locked = !this.canEdit(i);
    const el = h('button', { type: 'button', class: `cell${locked ? ' locked' : ''}${this.editable && !locked ? ' unknown' : ''}` });
    let start: { y: number; v: number } | null = null;
    el.addEventListener('pointerdown', (e) => {
      this.select(i);
      if (locked) return;
      start = { y: e.clientY, v: this.values[i]! };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (start && Math.abs(e.clientY - start.y) > 3) this.edit(i, start.v + (start.y - e.clientY) / 90);
    });
    el.addEventListener('pointerup', () => (start = null));
    el.addEventListener('pointercancel', () => (start = null));
    el.addEventListener('focus', () => this.select(i));
    el.addEventListener('keydown', (e) => {
      const S = this.species;
      const by = { '+': 1, '=': 1, '-': -1, _: -1 }[e.key];
      const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -S, ArrowDown: S }[e.key];
      if (by) this.edit(i, this.values[i]! + by * 0.1);
      else if (e.key === '0') this.edit(i, 0);
      else if (move) this.cells[i + move]?.focus();
      else return;
      e.preventDefault();
      // Some of these keys also switch screens.
      e.stopPropagation();
    });
    return el;
  }

  private paint(): void {
    const S = this.species;
    const names = looks.names();
    this.cells.forEach((el, i) => {
      const v = this.values[i]!;
      const [a, b] = [Math.floor(i / S), i % S];
      el.textContent = signed(v);
      el.style.setProperty('--v', `${Math.round(Math.abs(v) * 100)}%`);
      el.classList.toggle('neg', v < 0);
      el.classList.toggle('strong', Math.abs(v) > 0.95);
      el.setAttribute('aria-pressed', String(i === this.selected));
      el.tabIndex = i === this.selected ? 0 : -1;
      const note = this.notes.get(i);
      if (note) el.dataset.note = note;
      else delete el.dataset.note;
      el.setAttribute('aria-label', `${names[a]!} toward ${names[b]!}: ${signed(v)}${this.canEdit(i) ? '' : ', known'}${note ? `, hint: ${note}` : ''}`);
    });
    const v = this.values[this.selected] ?? 0;
    const a = Math.floor(this.selected / S);
    const b = this.selected % S;
    const editable = this.canEdit(this.selected);
    fill(this.sentence, h('strong', null, names[a]!), ` ${feeling(v)} `, h('strong', null, a === b ? 'its own kind' : names[b]!.toLowerCase()), '.');
    this.range.valueAsNumber = v;
    this.range.disabled = !editable;
    this.track.sync();
    this.range.setAttribute('aria-label', `${names[a]!} toward ${names[b]!}`);
    this.range.style.setProperty('--at', `${(v + 1) * 50}%`);
    this.readout.textContent = signed(v);
  }
}
