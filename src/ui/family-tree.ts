import type { Species } from '../sim/evolution';
import { fmt, h, plural } from './dom';

const LANE = 13;
const MOST = 18;
/** Species that never got this big are left out, or the tree would be mostly twigs. */
const WORTH = 8;

interface Lane {
  s: Species;
  y: number;
  from: number; // y of the ancestor it split from, or -1
}

/** Every species that mattered, as a line from its birth to its end. Thicker lines had more members. */
export class FamilyTree {
  readonly el: HTMLElement;
  private canvas = h('canvas', { role: 'img', 'aria-label': 'Family tree of species over time' });
  private words = h('p', { class: 'hint' });
  private lanes: Lane[] = [];

  constructor(onPick: (id: number) => void) {
    const wrap = h('div', { class: 'tree' }, this.canvas);
    this.el = h('div', { class: 'tree-box' }, wrap, this.words);
    this.canvas.addEventListener('click', (e) => {
      const y = e.offsetY;
      const near = [...this.lanes].sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
      if (near) onPick(near.s.id);
    });
  }

  set(tree: Species[], now: number, color: (id: number) => string, picked: number): void {
    const roots = tree.filter((s) => s.parent < 0);
    const shown = new Set([...tree].filter((s) => s.parent < 0 || s.peak >= WORTH).sort((a, b) => Number(b.parent < 0) - Number(a.parent < 0) || Number(b.count > 0) - Number(a.count > 0) || b.peak - a.peak).slice(0, MOST));
    // Skipped species hand their children to the nearest ancestor on show.
    const home = (s: Species): Species | null => {
      let p = s.parent;
      while (p >= 0 && !shown.has(tree[p]!)) p = tree[p]!.parent;
      return p < 0 ? null : tree[p]!;
    };
    const children = new Map<Species | null, Species[]>();
    for (const s of shown) {
      const p = home(s);
      children.set(p, [...(children.get(p) ?? []), s]);
    }
    this.lanes = [];
    // Latest child first, so no branch crosses another.
    const place = (s: Species, from: number) => {
      const y = this.lanes.length * LANE + LANE / 2 + 2;
      this.lanes.push({ s, y, from });
      for (const c of (children.get(s) ?? []).sort((a, b) => b.born - a.born)) place(c, y);
    };
    for (const r of roots) place(r, -1);

    const w = this.canvas.parentElement!.clientWidth;
    const tall = Math.max(1, this.lanes.length) * LANE + 4;
    if (!w) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(tall * dpr);
    this.canvas.style.height = `${tall}px`;
    const ctx = this.canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);
    const css = getComputedStyle(this.canvas);
    const x = (step: number) => 3 + (step / Math.max(1, now)) * (w - 12);
    ctx.lineCap = 'round';
    for (const { s, y, from } of this.lanes) {
      const [a, b] = [x(s.born), x(s.count > 0 ? now : s.died)];
      ctx.globalAlpha = picked >= 0 && picked !== s.id ? 0.3 : 1;
      if (from >= 0) {
        ctx.strokeStyle = css.getPropertyValue('--line-strong');
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(a, from);
        ctx.lineTo(a, y);
        ctx.stroke();
      }
      ctx.strokeStyle = s.count > 0 ? color(s.id) : css.getPropertyValue('--ink-3');
      ctx.lineWidth = 1.5 + Math.min(5.5, Math.sqrt(s.peak) * 0.4);
      ctx.beginPath();
      ctx.moveTo(a, y);
      ctx.lineTo(Math.max(a + 0.1, b), y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const alive = tree.filter((s) => s.count > 0);
    const chosen = tree[picked];
    this.words.textContent = chosen
      ? `${chosen.hunter ? 'Hunters' : 'Grazers'}, ${chosen.count ? `${fmt(chosen.count)} alive` : 'extinct'}, ${fmt(chosen.peak)} at their peak. Click again to show everyone.`
      : `${plural(alive.length, 'species', 'species')} alive, ${fmt(tree.length - alive.length)} gone. Gray lines died out, and the smallest species are not drawn. Click a line to find it in the dish.`;
  }
}
