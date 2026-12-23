import { hidden, HIDDEN, OUTPUTS, SENSE_NAMES, SENSES, think } from '../sim/brain';
import { h } from './dom';

const W = 316;
const TALL = 212;

/** One swimmer's neural network, drawn as it works: bright lines carry a strong signal right now. */
export class BrainView {
  readonly el = h('canvas', { class: 'brain', role: 'img', 'aria-label': 'Neural network of the selected swimmer. Senses on the left, decisions on the right.' });

  draw(genes: Float32Array, at: number, senses: Float32Array, from: number): void {
    const { el } = this;
    const w = el.clientWidth;
    if (!w) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (el.width !== Math.round(w * dpr)) el.width = Math.round(w * dpr);
    const k = el.width / W;
    if (el.height !== Math.round(TALL * k)) el.height = Math.round(TALL * k);
    const ctx = el.getContext('2d')!;
    const css = getComputedStyle(el);
    const color = (name: string) => css.getPropertyValue(name);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, W, TALL);

    const [turn, push] = think(genes, at, senses, from);
    const [xIn, xMid, xOut] = [104, 184, 262];
    const yIn = (i: number) => 14 + (i * (TALL - 28)) / (SENSES - 1);
    const yMid = (i: number) => 24 + (i * (TALL - 48)) / (HIDDEN - 1);
    const yOut = (i: number) => (i ? TALL * 0.68 : TALL * 0.32);
    const [plus, minus] = [color('--attract'), color('--repel')];
    const wire = (x1: number, y1: number, x2: number, y2: number, weight: number, signal: number) => {
      const flow = weight * signal;
      ctx.strokeStyle = flow >= 0 ? plus : minus;
      ctx.globalAlpha = Math.min(0.95, 0.05 + Math.abs(flow) * 0.55);
      ctx.lineWidth = 0.5 + Math.min(3, Math.abs(weight) * 0.9);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    for (let m = 0; m < HIDDEN; m++) for (let s = 0; s < SENSES; s++) wire(xIn, yIn(s), xMid, yMid(m), genes[at + m * (SENSES + 1) + 1 + s]!, senses[from + s]!);
    const outAt = at + HIDDEN * (SENSES + 1);
    for (let o = 0; o < OUTPUTS; o++) for (let m = 0; m < HIDDEN; m++) wire(xMid, yMid(m), xOut, yOut(o), genes[outAt + o * (HIDDEN + 1) + 1 + m]!, hidden[m]!);

    const node = (x: number, y: number, v: number, r: number) => {
      ctx.globalAlpha = 1;
      ctx.fillStyle = color('--surface');
      ctx.strokeStyle = color('--ink-3');
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = Math.min(1, Math.abs(v));
      ctx.fillStyle = v >= 0 ? plus : minus;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.stroke();
    };
    ctx.font = `11px ${css.fontFamily}`;
    ctx.textBaseline = 'middle';
    for (let s = 0; s < SENSES; s++) {
      node(xIn, yIn(s), senses[from + s]!, 5);
      ctx.fillStyle = color('--ink-2');
      ctx.textAlign = 'right';
      ctx.fillText(SENSE_NAMES[s]!, xIn - 10, yIn(s));
    }
    for (let m = 0; m < HIDDEN; m++) node(xMid, yMid(m), hidden[m]!, 6);
    const says = [Math.abs(turn) < 0.12 ? 'straight' : turn < 0 ? 'left' : 'right', `${Math.round(push * 100)}%`];
    ['Turn', 'Push'].forEach((label, o) => {
      node(xOut, yOut(o), o ? push : turn, 8);
      ctx.textAlign = 'left';
      ctx.fillStyle = color('--ink-2');
      ctx.fillText(label, xOut + 14, yOut(o) - 7);
      ctx.fillStyle = color('--ink');
      ctx.fillText(says[o]!, xOut + 14, yOut(o) + 7);
    });
  }
}
