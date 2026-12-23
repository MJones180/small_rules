import { h } from './dom';

/** Direction as color, all the way round the wheel. Right is blue, down is violet, left is orange, up is green. */
export const directionColor = (angle: number): string => `oklch(0.72 0.14 ${(((angle / (Math.PI * 2)) * 360 + 240) % 360).toFixed(0)})`;

/** A genome as a strip of colors, one per gene. Marked genes get a notch underneath. */
export function genomeStrip(genes: ArrayLike<number>, o: { label: string; dim?: (g: number) => boolean; marked?: (g: number) => boolean }): HTMLElement {
  return h('div', { class: 'genome', role: 'img', 'aria-label': o.label },
    Array.from(genes, (a, g) => h('i', { class: `${o.dim?.(g) ? 'dim' : ''}${o.marked?.(g) ? ' marked' : ''}`, style: `background:${directionColor(a)}` })));
}

export const directionKey = (): HTMLElement =>
  h('div', { class: 'legend' }, [['→', 0], ['↓', 0.25], ['←', 0.5], ['↑', 0.75]].map(([arrow, turn]) =>
    h('span', { class: 'legend-item' }, h('i', { style: `background:${directionColor((turn as number) * Math.PI * 2)}` }), arrow as string)));
