import { CORE, pairForce, type ParticleRules } from '../sim/particles';
import { TOURNAMENT } from '../sim/genetics';
import { button, select, slider } from '../ui/controls';
import { fill, fmt, h, plural, signed } from '../ui/dom';
import { directionKey, genomeStrip } from '../ui/genome';
import { looks } from '../ui/looks';
import { shapeIcon } from '../ui/species';

const figure = (...children: Parameters<typeof h>[2][]) => h('div', { class: 'figure' }, ...children);

/** Build an inline SVG. Only ever given markup made here from numbers and checked colors. */
function svg(width: number, height: number, label: string): { el: SVGSVGElement; draw: (markup: string) => void } {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', `0 0 ${width} ${height}`);
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', label);
  return { el, draw: (markup) => (el.innerHTML = markup) };
}

/** The force curve for a chosen pair, in both directions, at a distance the reader drags. */
export function forceFigure(rules: ParticleRules): HTMLElement {
  const S = rules.species;
  const { species } = looks.get('particles');
  const names = looks.names();
  let a = 0;
  let b = S > 1 ? 1 : 0;
  let d = Math.round(rules.reach * 0.6);
  const plot = svg(600, 230, 'Force between two particles at every distance');
  const scene = svg(600, 74, 'The two particles and the way each one is pulled');
  const words = h('p', { class: 'figure-words' });
  const feeling = (x: number, y: number) => rules.matrix[x * S + y]!;
  const px = (q: number) => 44 + q * 536;
  const py = (f: number) => 112 - f * 92;
  const curve = (m: number) => Array.from({ length: 101 }, (_, i) => `${i ? 'L' : 'M'}${px(i / 100).toFixed(1)} ${py(pairForce(i / 100, m)).toFixed(1)}`).join('');

  const paint = () => {
    const q = d / rules.reach;
    const [ab, ba] = [feeling(a, b), feeling(b, a)];
    const [fa, fb] = [pairForce(q, ab), pairForce(q, ba)];
    const [ca, cb] = [species[a]!.color, species[b]!.color];
    const same = a === b;
    plot.draw(`
      <rect class="zone" x="${px(0)}" y="20" width="${px(CORE) - px(0)}" height="184"/>
      <path class="axis" d="M${px(0)} ${py(0)}H${px(1)}M${px(0)} 20V204"/>
      <text x="36" y="${py(1) + 4}" text-anchor="end">+1</text><text x="36" y="${py(0) + 4}" text-anchor="end">0</text><text x="36" y="${py(-1) + 4}" text-anchor="end">−1</text>
      <text x="${px(CORE / 2)}" y="8" text-anchor="middle">personal space</text><text x="${px((1 + CORE) / 2)}" y="8" text-anchor="middle">feelings apply</text>
      <text x="${px(0)}" y="222">touching</text><text x="${px(1)}" y="222" text-anchor="end">${rules.reach} px, out of reach</text>
      ${same ? '' : `<path class="curve" stroke="${cb}" stroke-dasharray="6 5" d="${curve(ba)}"/>`}<path class="curve" stroke="${ca}" d="${curve(ab)}"/>
      <path class="probe" d="M${px(q)} 20V204"/>
      ${same ? '' : `<circle cx="${px(q)}" cy="${py(fb)}" r="5" fill="${cb}"/>`}<circle cx="${px(q)}" cy="${py(fa)}" r="5" fill="${ca}"/>`);
    const xa = 300 - d * 1.4;
    const xb = 300 + d * 1.4;
    const arrow = (x: number, dir: number, color: string) => {
      const len = dir * 90;
      if (Math.abs(len) < 3) return '';
      const s = Math.sign(len);
      return `<path d="M${x} 58h${len}m${-7 * s} -5l${7 * s} 5l${-7 * s} 5" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    };
    scene.draw(`<path class="axis" d="M${xa} 28H${xb}"/><text x="300" y="20" text-anchor="middle">${d} px</text>${arrow(xa, fa, ca)}${arrow(xb, -fb, cb)}<g class="spot" transform="translate(${xa} 28)"></g><g class="spot" transform="translate(${xb} 28)"></g>`);
    scene.el.querySelectorAll('.spot').forEach((g, i) => {
      const mark = shapeIcon(species[i ? b : a]!.shape, i ? cb : ca).firstElementChild!;
      mark.setAttribute('transform', 'scale(1.8)');
      g.append(mark);
    });
    const verb = (f: number) => (Math.abs(f) < 0.005 ? 'feels nothing' : `is ${f > 0 ? 'pulled closer' : 'pushed away'} with force ${signed(f)}`);
    fill(words, h('strong', null, names[a]!), ` ${verb(fa)}`, same ? ', and so is its twin.' : [', while ', h('strong', null, names[b]!.toLowerCase()), ` ${verb(fb)}.`],
      q < CORE ? ' Inside personal space everyone pushes apart, whatever they feel.' : same || Math.abs(fa - fb) < 0.01 ? '' : ' The two are not equal and opposite, which is what makes chasing possible.');
  };
  const options = Array.from({ length: S }, (_, i) => ({ value: i, label: names[i]! }));
  const pick = (label: string, value: number, set: (v: number) => void) => select({ label, options, value, onChange: (v) => { set(v); paint(); } });
  paint();
  return figure(
    h('div', { class: 'figure-bar' }, pick('First species', a, (v) => (a = v)), h('span', null, 'meets'), pick('Second species', b, (v) => (b = v))),
    plot.el, scene.el,
    slider({ hint: null, label: 'Distance between them', min: 1, max: rules.reach, step: 1, value: d, format: (v) => `${v} px`, onInput: (v) => { d = v; paint(); } }).el, words);
}

/** How much work the grid saves, for the dish on screen. */
export function gridFigure(rules: ParticleRules): HTMLElement {
  const cols = Math.max(1, Math.floor(rules.width / rules.reach));
  const rows = Math.max(1, Math.floor(rules.height / rules.reach));
  const w = 600;
  const hh = (w * rules.height) / rules.width;
  const cw = w / cols;
  const ch = hh / rows;
  const cx = Math.floor(cols / 2);
  const cy = Math.floor(rows / 2);
  const x = (cx + 0.4) * cw;
  const y = (cy + 0.6) * ch;
  const pic = svg(w, hh, 'The dish divided into squares, with the nine squares around one particle lit');
  let cells = '';
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) cells += `<rect class="${Math.abs(i - cx) < 2 && Math.abs(j - cy) < 2 ? 'zone' : 'plain'}" x="${i * cw}" y="${j * ch}" width="${cw}" height="${ch}"/>`;
  pic.draw(`${cells}<circle class="probe" cx="${x}" cy="${y}" r="${(rules.reach / rules.width) * w}"/><circle cx="${x}" cy="${y}" r="5" fill="${looks.get('particles').species[0]!.color}"/>`);
  const all = rules.count * (rules.count - 1);
  const near = cols < 3 || rows < 3 ? all : Math.round((rules.count * rules.count * 9) / (cols * rows));
  return figure(pic.el, h('p', { class: 'figure-words' }, `Your dish has ${fmt(rules.count)} particles. Checking every pair would take `, h('strong', null, fmt(all)), ' checks per step. Looking only in the nine nearest squares takes about ', h('strong', null, fmt(near)), ', sixty times a second.'));
}

/** Click neighbors on and off and see what Game of Life does with the middle cell. */
export function neighborFigure(): HTMLElement {
  const on = [false, true, false, false, true, true, false, false, true];
  const words = h('p', { class: 'figure-words' });
  const cells = on.map((_, i) => h('button', { type: 'button', 'aria-label': i === 4 ? 'The cell itself' : `Neighbor ${i < 4 ? i + 1 : i}`, onclick: () => { on[i] = !on[i]; paint(); } }));
  const paint = () => {
    cells.forEach((c, i) => c.setAttribute('aria-pressed', String(on[i])));
    const n = on.filter((v, i) => v && i !== 4).length;
    const next = n === 3 || (on[4]! && n === 2);
    fill(words, `The middle cell is ${on[4] ? 'alive' : 'dead'} with `, h('strong', null, plural(n, 'live neighbor')), '. Next step it is ', h('strong', null, next ? 'alive' : 'dead'), on[4] ? (next ? ': two or three is comfortable.' : n < 2 ? ': too lonely.' : ': too crowded.') : next ? ': exactly three makes a birth.' : ': only exactly three makes a birth.');
  };
  paint();
  return figure(h('div', { class: 'nine' }, cells), words);
}

/** What a body costs to run, split into its parts. */
export function costFigure(): HTMLElement {
  const g = { size: 4.5, speed: 1.1, sense: 45 };
  const bar = h('div', { class: 'stack', role: 'img', 'aria-label': 'Energy cost split by cause' });
  const key = h('div', { class: 'legend' });
  const words = h('p', { class: 'figure-words' });
  const colors = ['var(--ink-3)', 'var(--accent)', 'var(--good)', 'var(--repel)'];
  const paint = () => {
    const v = g.speed * 0.85;
    const parts: [string, number][] = [['Staying alive', 0.012], ['Body', 0.00022 * g.size ** 3], ['Senses', 0.0007 * g.sense], ['Moving', 0.0085 * g.size * v * v]];
    const total = parts.reduce((s, [, c]) => s + c, 0);
    fill(bar, parts.map(([, c], i) => h('i', { style: `flex:${c * 1000};background:${colors[i]}` })));
    fill(key, parts.map(([name, c], i) => h('span', { class: 'legend-item' }, h('i', { style: `background:${colors[i]}` }), `${name} ${Math.round((c / total) * 100)}%`)));
    fill(words, 'This body burns ', h('strong', null, total.toFixed(3)), ' energy per step while heading for food. One 30-energy meal lasts ', h('strong', null, `${fmt(Math.round(30 / total))} steps`), '.');
  };
  paint();
  const s = (key: 'size' | 'speed' | 'sense', label: string, min: number, max: number, step: number) => slider({ hint: null, label, min, max, step, value: g[key], format: (v) => String(+v.toFixed(1)), onInput: (v) => { g[key] = v; paint(); } }).el;
  return figure(bar, key, h('div', { class: 'three' }, s('size', 'Size', 2, 14, 0.5), s('speed', 'Speed', 0.2, 3.5, 0.1), s('sense', 'Sense range', 8, 160, 1)), words);
}

/** Make a child by hand. */
export function crossoverFigure(): HTMLElement {
  const N = 30;
  const TAU = Math.PI * 2;
  // Two parents with recognizable habits, so the cut is easy to see.
  const A = Array.from({ length: N }, (_, g) => Math.sin(g / 5) * 0.8 + TAU);
  const B = Array.from({ length: N }, (_, g) => Math.PI * 0.75 + Math.cos(g / 4) * 0.7);
  let cut = 12;
  let changed = new Map<number, number>();
  const strips = h('div', { class: 'strands' });
  const strand = (label: string, el: HTMLElement) => h('div', { class: 'strand' }, h('span', { class: 'field-label' }, label), el);
  const paint = () => fill(strips,
    strand('First parent', genomeStrip(A, { label: 'First parent', dim: (g) => g >= cut })),
    strand('Second parent', genomeStrip(B, { label: 'Second parent', dim: (g) => g < cut })),
    strand('Child', genomeStrip(A.map((v, g) => changed.get(g) ?? (g < cut ? v : B[g]!)), { label: 'Child', marked: (g) => changed.has(g) })));
  paint();
  return figure(strips,
    slider({ hint: null, label: 'Cut after gene', min: 0, max: N, step: 1, value: cut, onInput: (v) => { cut = v; paint(); } }).el,
    h('div', { class: 'figure-bar' }, button({ icon: 'dice', label: 'Mutate', onClick: () => { changed = new Map(Array.from({ length: 3 }, () => [Math.floor(Math.random() * N), Math.random() * TAU])); paint(); } }), directionKey()));
}

/** Chance of being chosen as a parent, by rank, under each selection method. */
export function selectionFigure(): HTMLElement {
  const scores = [48, 41, 36, 30, 25, 21, 16, 11, 7, 3];
  const n = scores.length;
  const total = scores.reduce((a, b) => a + b, 0);
  const methods: [string, number[]][] = [
    ['Tournament of three', scores.map((_, r) => ((n - r) ** TOURNAMENT - (n - r - 1) ** TOURNAMENT) / n ** TOURNAMENT)],
    ['Roulette', scores.map((s) => s / total)],
    ['Top fifth', scores.map((_, r) => (r < n / 5 ? 5 / n : 0))],
  ];
  return figure(
    h('div', { class: 'three odds' }, methods.map(([name, p]) => h('div', null, h('div', { class: 'bars', role: 'img', 'aria-label': `${name}: best ${Math.round(p[0]! * 100)}%, worst ${(p[n - 1]! * 100).toFixed(1)}%` }, p.map((v, r) => h('i', { style: `height:${v * 190}%`, title: `Rank ${r + 1}, score ${scores[r]}: ${(v * 100).toFixed(1)}%` }))), h('strong', null, name), h('span', { class: 'hint' }, `best ${Math.round(p[0]! * 100)}%, worst ${+(p[n - 1]! * 100).toFixed(1)}%`)))),
    h('p', { class: 'figure-words' }, 'Chance of being picked as a parent, for ten swimmers ranked best to worst.'));
}
