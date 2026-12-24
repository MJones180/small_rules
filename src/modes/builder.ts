import { BODIES, SPINE } from '../sim/bodies';
import { BODY_SPAN, BODY_TALL, JOINTS, LINKS, type CreatureBody } from '../sim/creatures';
import { button, dialog, field, segmented } from '../ui/controls';
import { fill, h } from '../ui/dom';

const W = 90;
const H = 62;
const FLOOR = 56;
const svg = (tag: string, attrs: Record<string, string | number>) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};
let box: ReturnType<typeof dialog> | null = null;

/** Draw a body: drag joints, and click two of them to add or remove a muscle. */
export function openBuilder(from: CreatureBody, done: (body: CreatureBody) => void): void {
  box ??= dialog('Draw a body', 'wide builder');
  const view = box;
  let body = structuredClone(from);
  let picked: number | null = null;
  const lines = svg('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
  const board = h('div', { class: 'body-board' }, lines);
  const about = h('p', { class: 'hint', role: 'status' });
  const px = (x: number) => ((x + W / 2) / W) * 100;
  const py = (y: number) => ((FLOOR - y) / H) * 100;
  const grip = segmented<number>({ label: 'Grip', options: [{ value: 0.1, label: 'Slides' }, { value: 0.5, label: 'Some' }, { value: 0.9, label: 'Grips' }], value: 0.5, onChange: (v) => {
    if (picked !== null) body.joints[picked]![2] = v;
    paint();
  } });
  const gripRow = field('Grip of this joint', grip.el);

  const pick = (j: number) => {
    if (picked === null || picked === j) picked = picked === j ? null : j;
    else {
      const k = LINKS.findIndex(([a, b]) => a === Math.min(picked!, j) && b === Math.max(picked!, j));
      if (SPINE.includes(k)) picked = j;
      else {
        body.links = body.links.includes(k) ? body.links.filter((x) => x !== k) : [...body.links, k].sort((a, b) => a - b);
        picked = null;
      }
    }
    paint();
  };
  const place = (j: number, x: number, y: number) => {
    const at = body.joints[j]!;
    at[0] = Math.round(Math.min(BODY_SPAN, Math.max(-BODY_SPAN, x)));
    at[1] = Math.round(Math.min(BODY_TALL, Math.max(0, y)));
    paint();
  };
  const dots = Array.from({ length: JOINTS }, (_, j) => {
    const dot = h('button', { type: 'button', class: 'joint' }, String(j + 1));
    let down: { x: number; y: number; moved: boolean } | null = null;
    dot.addEventListener('pointerdown', (e) => {
      dot.setPointerCapture(e.pointerId);
      down = { x: e.clientX, y: e.clientY, moved: false };
    });
    dot.addEventListener('pointermove', (e) => {
      if (!down) return;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) down.moved = true;
      if (!down.moved) return;
      const r = board.getBoundingClientRect();
      place(j, ((e.clientX - r.left) / r.width) * W - W / 2, FLOOR - ((e.clientY - r.top) / r.height) * H);
    });
    let dragged = false;
    dot.addEventListener('pointerup', () => {
      dragged = !!down?.moved;
      down = null;
    });
    dot.addEventListener('pointercancel', () => (down = null));
    dot.addEventListener('click', () => {
      if (dragged) dragged = false;
      else pick(j);
    });
    dot.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, 2], ArrowDown: [0, -2] }[e.key];
      if (!d) return;
      e.preventDefault();
      place(j, body.joints[j]![0] + d[0]!, body.joints[j]![1] + d[1]!);
    });
    board.append(dot);
    return dot;
  });

  function paint(): void {
    lines.replaceChildren(svg('rect', { class: 'body-ground', x: 0, y: FLOOR, width: W, height: H - FLOOR }),
      ...body.links.map((k) => {
        const [a, b] = LINKS[k]!.map((j) => body.joints[j]!) as unknown as [number[], number[]];
        return svg('line', { class: SPINE.includes(k) ? 'spine' : 'muscle', x1: a[0]! + W / 2, y1: FLOOR - a[1]!, x2: b[0]! + W / 2, y2: FLOOR - b[1]! });
      }));
    dots.forEach((dot, j) => {
      const [x, y, g] = body.joints[j]!;
      dot.style.left = `${px(x)}%`;
      dot.style.top = `${py(y)}%`;
      dot.classList.toggle('grips', g > 0.5);
      dot.setAttribute('aria-pressed', String(picked === j));
      dot.setAttribute('aria-label', `Joint ${j + 1}, ${g > 0.7 ? 'grips' : g < 0.3 ? 'slides' : 'some grip'}. Arrow keys move it. Press it and then another joint to add or remove a muscle.`);
    });
    gripRow.hidden = picked === null;
    if (picked !== null) grip.set([0.1, 0.5, 0.9].reduce((a, b) => (Math.abs(b - body.joints[picked!]![2]) < Math.abs(a - body.joints[picked!]![2]) ? b : a)));
    about.textContent = picked === null ? `${body.links.length} muscles. Drag a joint to move it, or click one to choose it.` : `Joint ${picked + 1} is chosen. Click another joint to add or remove the muscle between them.`;
  }

  fill(view.body,
    h('div', null, board, about),
    h('div', { class: 'builder-side' },
      h('h3', null, 'Start from'),
      h('div', { class: 'chips' }, BODIES.map((b) => h('button', { type: 'button', class: 'chip', title: b.about, onclick: () => { body = structuredClone(b.body); picked = null; paint(); } }, b.name))),
      gripRow,
      h('h3', null, 'What makes a good body'),
      h('ul', { class: 'bullets' },
        h('li', null, 'Joints next to each other in number are always linked, which holds the body together.'),
        h('li', null, 'Muscles that cross the middle keep it from folding flat.'),
        h('li', null, 'Solid joints grip the ground. A mix of gripping and sliding feet helps it go one way.'),
        h('li', null, 'Some bodies never learn to walk. That is worth finding out too.')),
      h('div', { class: 'row' }, button({ icon: 'play', label: 'Teach it to walk', kind: 'primary', onClick: () => { view.close(); done(structuredClone(body)); } }))));
  paint();
  view.open();
}
