/** A few helpers for writing MathML, which every current browser typesets natively. */
const NS = 'http://www.w3.org/1998/Math/MathML';
type Part = string | number | Element;

const el = (tag: string, parts: Part[] = [], attrs: Record<string, string> = {}): Element => {
  const out = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) out.setAttribute(k, v);
  out.append(...parts.map(atom));
  return out;
};

/** Numbers, single letters, operators, and words each get their own MathML element. */
function atom(p: Part): Element {
  if (p instanceof Element) return p;
  const text = String(p);
  const leaf = document.createElementNS(NS, /^[\d.,%]+$/.test(text) ? 'mn' : /^\p{L}$/u.test(text) ? 'mi' : /^[\p{L}\p{N}][\p{L}\p{N} .%]*$/u.test(text) ? 'mtext' : 'mo');
  leaf.textContent = text;
  return leaf;
}

export const row = (...p: Part[]) => el('mrow', p);
export const frac = (a: Part, b: Part) => el('mfrac', [a, b]);
export const sub = (a: Part, b: Part) => el('msub', [a, b]);
export const sup = (a: Part, b: Part) => el('msup', [a, b]);
export const sum = (under: Part) => el('munder', ['∑', under]);
export const root = (...p: Part[]) => el('msqrt', p);
export const cases = (...lines: [Part, Part][]) =>
  row('{', el('mtable', lines.map(([value, when]) => el('mtr', [el('mtd', [value]), el('mtd', [when])])), { displaystyle: 'true' }));
/** The small gap that stands for multiplication. */
export const gap = () => el('mspace', [], { width: '0.2em' });
export const math = (...p: Part[]): Element => el('math', [row(...p)], { display: 'block' });
