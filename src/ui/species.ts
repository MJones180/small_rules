/** Species colors, named after what you see. Order checked for color vision deficiency on the dish background. */
export const SPECIES = [
  { name: 'Blue', color: '#2f9be6', light: '#a6dbff' },
  { name: 'Coral', color: '#f0644f', light: '#ffc4b8' },
  { name: 'Green', color: '#1fa97c', light: '#9ff0d2' },
  { name: 'Amber', color: '#cc950f', light: '#ffe09a' },
  { name: 'Violet', color: '#9a7bf0', light: '#dccfff' },
  { name: 'Rose', color: '#d9559b', light: '#ffc0e0' },
] as const;

type Path = Pick<CanvasRenderingContext2D, 'moveTo' | 'lineTo' | 'closePath' | 'arc' | 'rect'>;

/** Each species also has a shape, so color never has to carry identity alone. */
export function speciesPath(ctx: Path, s: number, r: number): void {
  const poly = (n: number, turn: number, k = 1) => {
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2;
      const rr = r * k;
      if (i) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
  };
  switch (s) {
    case 0: ctx.arc(0, 0, r, 0, Math.PI * 2); break;
    case 1: poly(3, -Math.PI / 2, 1.3); break;
    case 2: poly(4, Math.PI / 4, 1.22); break;
    case 3: poly(4, 0, 1.3); break;
    case 4: poly(6, 0, 1.12); break;
    default:
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
        const rr = i % 2 ? r * 0.6 : r * 1.4;
        if (i) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
  }
}

/** The species marker used in panels: its color and its shape. */
export function speciesMark(s: number): SVGSVGElement {
  const d: string[] = [];
  const f = (n: number) => n.toFixed(2);
  speciesPath(
    {
      moveTo: (x, y) => d.push(`M${f(x)} ${f(y)}`),
      lineTo: (x, y) => d.push(`L${f(x)} ${f(y)}`),
      closePath: () => d.push('Z'),
      arc: (_x, _y, r) => d.push(`M${r} 0A${r} ${r} 0 1 1 ${-r} 0A${r} ${r} 0 1 1 ${r} 0Z`),
      rect: () => {},
    } as Path,
    s, 5,
  );
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '-8 -8 16 16');
  svg.setAttribute('class', 'mark');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d.join(''));
  path.setAttribute('fill', SPECIES[s]!.color);
  svg.append(path);
  return svg;
}
