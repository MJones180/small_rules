import type { ParticleSim } from '../sim/particles';
import type { ParticleLook } from '../store/look';
import { h } from './dom';
import { looks } from './looks';
import { shapePath } from './species';

interface Sprites {
  half: number;
  halo: HTMLCanvasElement[];
  body: HTMLCanvasElement[];
}
const cache = new Map<string, Sprites>();
looks.on('particles', () => cache.clear());

/** Mix a color toward white. */
const lighten = (hex: string, t: number): string =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + 255 * t).toString(16).padStart(2, '0')).join('')}`;

/** Particle images, drawn once per size and reused every frame. */
function sprites(r: number, look: ParticleLook): Sprites {
  const key = r.toFixed(1);
  const hit = cache.get(key);
  if (hit) return hit;
  if (cache.size > 24) cache.clear();
  const half = Math.ceil(r * 4.2);
  const layer = (draw: (ctx: CanvasRenderingContext2D, sp: ParticleLook['species'][number]) => void) =>
    look.species.map((sp) => {
      const c = h('canvas', { width: half * 2, height: half * 2 });
      const ctx = c.getContext('2d')!;
      ctx.translate(half, half);
      draw(ctx, sp);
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
  const body = layer((ctx, sp) => {
    const fill = ctx.createRadialGradient(-r * 0.25, -r * 0.3, 0, 0, 0, r * 1.2);
    fill.addColorStop(0, look.glow ? lighten(sp.color, 0.6) : sp.color);
    fill.addColorStop(0.6, sp.color);
    ctx.fillStyle = fill;
    ctx.beginPath();
    shapePath(ctx, sp.shape, r);
    ctx.fill('evenodd');
  });
  const made = { half, halo, body };
  cache.set(key, made);
  return made;
}

export function drawParticles(ctx: CanvasRenderingContext2D, sim: ParticleSim, scale: number, fresh = false, trails = false): void {
  const look = looks.get('particles');
  const { width, height } = ctx.canvas;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = trails && !fresh ? 0.16 : 1;
  ctx.fillStyle = look.background;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 1;
  const { half, halo, body } = sprites(Math.max(1.2, 2.5 * scale * look.size), look);
  // Halos add up like light. Bodies do not, so species stay readable in a crowd.
  for (const [imgs, blend] of [[halo, 'lighter'], [body, 'source-over']] as const) {
    if (imgs === halo && !look.glow) continue;
    ctx.globalCompositeOperation = blend;
    // Trails keep old halos on screen, so each new one adds less.
    ctx.globalAlpha = imgs === halo && trails ? 0.22 : 1;
    for (let i = 0; i < sim.n; i++) ctx.drawImage(imgs[sim.species[i]!]!, (sim.x[i]! * scale - half) | 0, (sim.y[i]! * scale - half) | 0);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

export function drawPointer(ctx: CanvasRenderingContext2D, sim: ParticleSim, scale: number): void {
  const { x, y, strength, radius } = sim.pointer;
  if (!strength) return;
  ctx.strokeStyle = 'rgba(140,150,150,.7)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash(strength > 0 ? [] : [6, 6]);
  ctx.beginPath();
  ctx.arc(x * scale, y * scale, radius * scale * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}
