import type { ChemistryRules } from '../sim/chemistry';
import { ChemistryMap } from '../sim/chemistry-map';
import { button, dialog } from '../ui/controls';
import { h } from '../ui/dom';
import { looks } from '../ui/looks';
import { gradient } from './field';
import { freshSeed } from './mode';

type Recipe = Pick<ChemistryRules, 'feed' | 'kill'>;
interface Place extends Recipe {
  name: string;
}
let current: { open(now: Recipe, places: Place[], pick: (r: Recipe) => void): void } | null = null;
export function openMap(now: Recipe, places: Place[], pick: (r: Recipe) => void): void {
  current ??= create();
  current.open(now, places, pick);
}

/** Every recipe in one picture, still growing while you look at it. */
function create() {
  const box = dialog('Map of patterns', 'wide map');
  let map = new ChemistryMap();
  let pick: (r: Recipe) => void = () => {};
  let frame = 0;
  const canvas = h('canvas', { width: map.width, height: map.height, tabindex: 0, role: 'button', 'aria-label': 'Map of patterns. Arrow keys move the crosshair, Enter opens the recipe under it.' });
  const pins = h('div', { class: 'pins' });
  const cross = h('i', { class: 'cross' });
  const words = h('output', null);
  const at = { x: 0.5, y: 0.5 };
  const aim = (x: number, y: number) => {
    at.x = Math.min(1, Math.max(0, x));
    at.y = Math.min(1, Math.max(0, y));
    cross.style.cssText = `left:${at.x * 100}%;top:${at.y * 100}%`;
    const r = recipe();
    words.textContent = `Feed ${r.feed.toFixed(4)}, removal ${r.kill.toFixed(4)}`;
  };
  const recipe = (): Recipe => {
    const r = ChemistryMap.recipe(at.x, at.y);
    return { feed: +r.feed.toFixed(4), kill: +r.kill.toFixed(4) };
  };
  const choose = () => {
    pick(recipe());
    box.close();
  };
  const point = (e: PointerEvent | MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    aim((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };
  canvas.addEventListener('pointermove', point);
  canvas.addEventListener('click', (e) => {
    point(e);
    choose();
  });
  canvas.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) aim(at.x + d[0]! * 0.01, at.y + d[1]! * 0.01);
    else if (e.key === 'Enter') choose();
    else return;
    e.preventDefault();
  });
  box.body.append(
    h('p', { class: 'preset-detail' }, 'Every spot in this picture follows its own recipe: removal grows to the right, and feed grows upward. Life fits in one thin crescent between a dish that empties and a dish that fills up. Click anywhere to grow that recipe in full.'),
    h('div', { class: 'map-frame' }, canvas, pins, cross),
    h('footer', null, words, button({ icon: 'dice', label: 'Grow it again', onClick: () => (map = new ChemistryMap(freshSeed())) })),
  );
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const image = ctx.createImageData(map.width, map.height);
  const px = new Uint32Array(image.data.buffer);
  const loop = () => {
    const start = performance.now();
    for (let k = 0; k < 16 && performance.now() - start < 11; k++) map.react();
    const ramp = gradient(looks.get('chemistry'));
    for (let i = 0; i < px.length; i++) px[i] = ramp[Math.min(255, (map.v[i]! * 2.6 * 255) | 0)]!;
    ctx.putImageData(image, 0, 0);
    frame = requestAnimationFrame(loop);
  };
  box.onClose(() => cancelAnimationFrame(frame));
  return {
    open(now: Recipe, places: Place[], onPick: typeof pick) {
      pick = onPick;
      pins.replaceChildren(...places.map((p) => {
        const { x, y } = ChemistryMap.place(p.feed, p.kill);
        return h('span', { style: `left:${x * 100}%;top:${y * 100}%` }, p.name);
      }));
      const here = ChemistryMap.place(now.feed, now.kill);
      aim(here.x, here.y);
      box.open();
      // Slide names down until none covers another.
      const taken: DOMRect[] = [];
      for (const el of [...pins.children].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top) as HTMLElement[]) {
        el.style.marginTop = '0';
        let r = el.getBoundingClientRect();
        let down = 0;
        for (const t of taken.sort((a, b) => a.top - b.top)) {
          if (r.left >= t.right || r.right <= t.left || r.top >= t.bottom || r.bottom <= t.top) continue;
          down += t.bottom - r.top + 2;
          el.style.marginTop = `${down}px`;
          r = el.getBoundingClientRect();
        }
        taken.push(r);
      }
      cancelAnimationFrame(frame);
      loop();
    },
  };
}
