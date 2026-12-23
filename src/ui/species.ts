import type { Shape } from '../store/look';
import { looks } from './looks';

type Path = Pick<CanvasRenderingContext2D, 'moveTo' | 'lineTo' | 'closePath' | 'arc'>;

/** Outline of a shape around the origin, sized so that all shapes carry similar visual weight. */
export function shapePath(ctx: Path, shape: Shape, r: number): void {
  const poly = (n: number, turn: number, radius: (i: number) => number) => {
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2;
      if (i) ctx.lineTo(Math.cos(a) * radius(i), Math.sin(a) * radius(i));
      else ctx.moveTo(Math.cos(a) * radius(i), Math.sin(a) * radius(i));
    }
    ctx.closePath();
  };
  switch (shape) {
    case 'circle': ctx.arc(0, 0, r, 0, Math.PI * 2); break;
    case 'triangle': poly(3, -Math.PI / 2, () => r * 1.35); break;
    case 'square': poly(4, Math.PI / 4, () => r * 1.25); break;
    case 'diamond': poly(4, 0, () => r * 1.35); break;
    case 'hexagon': poly(6, 0, () => r * 1.12); break;
    case 'star': poly(10, -Math.PI / 2, (i) => (i % 2 ? r * 0.6 : r * 1.4)); break;
    case 'cross': {
      const a = r * 0.42;
      const b = r * 1.25;
      [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]].forEach(([x, y], i) => (i ? ctx.lineTo(x!, y!) : ctx.moveTo(x!, y!)));
      ctx.closePath();
      break;
    }
    case 'ring':
      ctx.arc(0, 0, r * 1.2, 0, Math.PI * 2);
      ctx.moveTo(r * 0.62, 0);
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  }
}

/** The same outline as an inline SVG, for buttons and markers. Fill with the even-odd rule so rings stay open. */
export function shapeIcon(shape: Shape, color = 'currentColor', className = 'mark'): SVGSVGElement {
  const d: string[] = [];
  const f = (n: number) => n.toFixed(2);
  shapePath(
    {
      moveTo: (x, y) => d.push(`M${f(x)} ${f(y)}`),
      lineTo: (x, y) => d.push(`L${f(x)} ${f(y)}`),
      closePath: () => d.push('Z'),
      arc: (_x, _y, r) => d.push(`M${f(r)} 0A${f(r)} ${f(r)} 0 1 1 ${f(-r)} 0A${f(r)} ${f(r)} 0 1 1 ${f(r)} 0Z`),
    },
    shape, 5,
  );
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '-8 -8 16 16');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d.join(''));
  path.setAttribute('fill', color);
  path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  return svg;
}

/** The marker for a species, wearing its current color and shape. */
export function speciesMark(s: number): SVGSVGElement {
  const { color, shape } = looks.get('particles').species[s]!;
  return shapeIcon(shape, color);
}
