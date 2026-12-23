import type { ParticleSim } from '../sim/particles';
import { h } from './dom';
import { SPECIES, speciesPath } from './species';

export interface ParticleStyle {
  trails: boolean;
  shapes: boolean;
}

interface Sprites {
  half: number;
  halo: HTMLCanvasElement[];
  body: HTMLCanvasElement[];
}
const cache = new Map<string, Sprites>();

/** Glowing particle images, drawn once per size and reused every frame. */
function sprites(r: number, shapes: boolean): Sprites {
  const key = `${r.toFixed(1)}${shapes}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (cache.size > 24) cache.clear();
  const half = Math.ceil(r * 4.2);
  const layer = (draw: (ctx: CanvasRenderingContext2D, sp: (typeof SPECIES)[number], s: number) => void) =>
    SPECIES.map((sp, s) => {
      const c = h('canvas', { width: half * 2, height: half * 2 });
      const ctx = c.getContext('2d')!;
      ctx.translate(half, half);
      draw(ctx, sp, s);
      return c;
    });
  const halo = layer((ctx, sp) => {
    const glow = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, half);
    glow.addColorStop(0, `${sp.color}4d`);
    glow.addColorStop(0.35, `${sp.color}18`);
    glow.addColorStop(1, `${sp.color}00`);
    ctx.fillStyle = glow;
    ctx.fillRect(-half, -half, half * 2, half * 2);
  });
  const body = layer((ctx, sp, s) => {
    const fill = ctx.createRadialGradient(-r * 0.25, -r * 0.3, 0, 0, 0, r * 1.2);
    fill.addColorStop(0, shapes ? sp.color : sp.light);
    fill.addColorStop(0.6, sp.color);
    fill.addColorStop(1, sp.color);
    ctx.fillStyle = fill;
    ctx.beginPath();
    speciesPath(ctx, shapes ? s : 0, shapes ? r * 1.15 : r);
    ctx.fill();
  });
  const made = { half, halo, body };
  cache.set(key, made);
  return made;
}

export const DISH_COLOR = '#0c1316';

export function drawParticles(ctx: CanvasRenderingContext2D, sim: ParticleSim, scale: number, style: ParticleStyle, fresh = false): void {
  const { width, height } = ctx.canvas;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = style.trails && !fresh ? 0.16 : 1;
  ctx.fillStyle = DISH_COLOR;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 1;
  const { half, halo, body } = sprites(Math.max(1.2, 2.5 * scale), style.shapes);
  // Halos add up like light. Bodies do not, so species stay readable in a crowd.
  for (const [imgs, blend] of [[halo, 'lighter'], [body, 'source-over']] as const) {
    if (imgs === halo && style.shapes) continue;
    ctx.globalCompositeOperation = blend;
    // Trails keep old halos on screen, so each new one adds less.
    ctx.globalAlpha = imgs === halo && style.trails ? 0.22 : 1;
    for (let i = 0; i < sim.n; i++) ctx.drawImage(imgs[sim.species[i]!]!, (sim.x[i]! * scale - half) | 0, (sim.y[i]! * scale - half) | 0);
  }
}

export function drawPointer(ctx: CanvasRenderingContext2D, sim: ParticleSim, scale: number): void {
  const { x, y, strength, radius } = sim.pointer;
  if (!strength) return;
  ctx.strokeStyle = 'rgba(255,255,255,.35)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash(strength > 0 ? [] : [6, 6]);
  ctx.beginPath();
  ctx.arc(x * scale, y * scale, radius * scale * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}
