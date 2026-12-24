import { isStar, radiusOf, type GravitySim } from '../sim/gravity';
import type { Dish } from './dish';
import { h } from './dom';
import { looks } from './looks';

/** Draws space. Trails live on a sheet of their own, so they hold still while the dish is paused. */
export class GravityView {
  private sheet = h('canvas', null);
  private ink = this.sheet.getContext('2d')!;
  private from = new Map<number, [number, number]>();
  private at = -1;
  private frames = 0;
  private tints = new Map<string, string>();

  clear(): void {
    this.at = -1;
    this.from.clear();
    this.tints.clear();
    this.ink.clearRect(0, 0, this.sheet.width, this.sheet.height);
  }

  private color(mass: number): string {
    const look = looks.get('gravity');
    if (isStar(mass)) return look.star;
    // Every doubling is one shade nearer to a planet.
    const shade = Math.min(5, Math.round(Math.log2(mass)));
    const key = `${shade}`;
    if (!this.tints.has(key)) this.tints.set(key, `color-mix(in oklab, ${look.planet} ${shade * 20}%, ${look.dust})`);
    return this.tints.get(key)!;
  }

  draw(dish: Dish, sim: GravitySim): void {
    const { ctx, scale, canvas } = dish;
    const { sheet, ink, from } = this;
    const look = looks.get('gravity');
    if (sheet.width !== canvas.width || sheet.height !== canvas.height) [sheet.width, sheet.height] = [canvas.width, canvas.height];
    if (sim.steps < this.at) this.clear();
    if (look.trails && sim.steps !== this.at) {
      // Colors are whole numbers, so many tiny fades would stop short and leave a haze. A few larger ones do not.
      if (++this.frames % 3 === 0) {
        ink.globalCompositeOperation = 'destination-out';
        ink.globalAlpha = 0.12;
        ink.fillRect(0, 0, sheet.width, sheet.height);
      }
      ink.globalCompositeOperation = 'source-over';
      ink.globalAlpha = 0.5;
      ink.lineCap = 'round';
      for (let i = 0; i < sim.n; i++) {
        const [x, y, m, id] = [sim.x[i]! * scale, sim.y[i]! * scale, sim.mass[i]!, sim.id[i]!];
        const last = from.get(id);
        if (last) {
          ink.strokeStyle = this.color(m);
          ink.lineWidth = Math.max(0.6, Math.min(3, radiusOf(m) * 0.7)) * scale;
          ink.beginPath();
          ink.moveTo(last[0], last[1]);
          ink.lineTo(x, y);
          ink.stroke();
          [last[0], last[1]] = [x, y];
        } else from.set(id, [x, y]);
      }
      ink.globalAlpha = 1;
      // Forget bodies that are gone.
      if (from.size > sim.n * 2 + 50) from.clear();
    }
    this.at = sim.steps;
    ctx.fillStyle = look.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (look.trails) ctx.drawImage(sheet, 0, 0);
    for (let i = 0; i < sim.n; i++) {
      const m = sim.mass[i]!;
      const star = isStar(m);
      // Planets are drawn larger than they are, or they would be lost beside a star.
      const r = radiusOf(m) * look.size * scale * (star ? 1 : 1.6);
      const [x, y] = [sim.x[i]! * scale, sim.y[i]! * scale];
      ctx.fillStyle = this.color(m);
      if (star) {
        for (const [wide, alpha] of [[2.6, 0.08], [1.8, 0.14], [1.3, 0.25]] as const) {
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(x, y, r * wide, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
