import type { Mode } from '../modes/mode';
import { stepped } from './controls';
import { fmt, h } from './dom';

const MOST = 140;
const FIRST_GAP = 20;

/**
 * The time machine. Keeps snapshots of the running dish at even steps, thinning
 * them as the run gets longer, and lets the player drag back to any of them.
 */
export class Timeline {
  readonly el: HTMLElement;
  private entries: { step: number; state: unknown }[] = [];
  private gap = FIRST_GAP;
  private at = -1; // entry being shown, or -1 while live
  private seen = 0;
  private range = h('input', { type: 'range', min: 0, max: 0, step: 1, 'aria-label': 'Travel through time' });
  private track = stepped(this.range, { down: 'Earlier', up: 'Later', icons: ['left', 'right'] });
  private label = h('output', null);

  constructor(private mode: () => Mode, private onTravel: () => void, ...tools: HTMLElement[]) {
    this.range.addEventListener('input', () => this.travel(this.range.valueAsNumber));
    this.el = h('div', { class: 'timeline' }, this.label, this.track.el, h('div', { class: 'group' }, tools));
  }

  clear(): void {
    this.entries = [];
    this.gap = this.firstGap();
    this.at = -1;
    this.seen = 0;
  }

  /** Where each step is worth studying, every one is kept. */
  private firstGap(): number {
    return this.mode().rate < 10 ? 1 : FIRST_GAP;
  }

  /** Call before and after every step. */
  observe(): void {
    const mode = this.mode();
    const step = mode.steps();
    // A dish at step 0 has just been restarted, perhaps with other rules.
    if (step < this.seen || (step === 0 && this.at < 0)) this.clear();
    this.seen = step;
    if (this.at >= 0) {
      if (step <= this.entries[this.at]!.step) return;
      // Time has moved on from here, so the old future no longer applies.
      this.entries.length = this.at + 1;
      this.at = -1;
    }
    const last = this.entries.at(-1);
    if (last && step - last.step < this.gap) return;
    this.entries.push({ step, state: mode.snapshot() });
    if (this.entries.length > MOST) {
      this.entries = this.entries.filter((_, i) => i % 2 === 0);
      this.gap *= 2;
    }
  }

  private travel(index: number): void {
    const to = this.entries[index];
    if (!to) return;
    this.onTravel();
    // Keep the present, so dragging back to the right end returns to it.
    const mode = this.mode();
    if (this.at < 0 && mode.steps() > this.entries.at(-1)!.step) this.entries.push({ step: mode.steps(), state: mode.snapshot() });
    this.at = index;
    this.seen = to.step;
    mode.restore(to.state as never);
    this.paint();
  }

  paint(): void {
    // Restarted while paused: what is kept belongs to the run before.
    if (this.mode().steps() < this.seen) this.clear();
    const top = Math.max(0, this.entries.length - 1);
    this.range.max = String(top);
    this.range.disabled = top === 0;
    const index = this.at < 0 ? top : this.at;
    if (document.activeElement !== this.range || this.at < 0) this.range.valueAsNumber = index;
    this.track.sync();
    this.range.style.setProperty('--fill', `${top ? (index / top) * 100 : 100}%`);
    const step = this.at < 0 ? this.mode().steps() : this.entries[this.at]!.step;
    const back = this.at < 0 ? 0 : this.entries[top]!.step - step;
    this.label.textContent = back ? `${fmt(back)} steps ago` : 'Now';
    this.range.setAttribute('aria-valuetext', `Step ${fmt(step)}`);
  }
}
