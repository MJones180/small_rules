import { FAR, GROUND, isStar, PLANET, radiusOf, type GravitySim } from '../sim/gravity';
import { equalTimes, orbitOf, orbitPath, type Forecast } from '../sim/orbit';
import type { Dish } from './dish';
import { h } from './dom';
import { looks } from './looks';

/** Hold still, ride with the largest planet, or turn with it as it goes around. */
export type Watching = 'still' | 'ride' | 'turn';
/** Riding along also moves closer, since moons are close to their planet. */
const CLOSER = 2.5;

/** Turns places in space into places in the dish, and back. */
export interface Frame {
  /** The planet being followed, or -1. */
  id: number;
  vx: number;
  vy: number;
  zoom: number;
  to(x: number, y: number): [number, number];
  from(x: number, y: number): [number, number];
  /** Turn a direction in the dish into one in space. */
  spin(x: number, y: number): [number, number];
}
export function frameOf(sim: GravitySim, watching: Watching): Frame {
  let planet = -1;
  // On the trip to the Moon, the Moon is what there is to see up close.
  if (sim.rules.scene === 'moon') planet = sim.find(2);
  else for (let i = 0; i < sim.n; i++) if (sim.mass[i]! >= PLANET && !isStar(sim.mass[i]!) && (planet < 0 || sim.mass[i]! > sim.mass[planet]!)) planet = i;
  const star = sim.heaviest();
  const [mx, my] = [sim.rules.width / 2, sim.rules.height / 2];
  if (watching === 'still' || planet < 0 || planet === star) return { id: -1, vx: 0, vy: 0, zoom: 1, to: (x, y) => [x, y], from: (x, y) => [x, y], spin: (x, y) => [x, y] };
  const ride = watching === 'ride';
  const at = ride ? planet : star;
  const [ox, oy] = [sim.x[at]!, sim.y[at]!];
  const angle = ride ? 0 : Math.atan2(sim.y[planet]! - oy, sim.x[planet]! - ox);
  const zoom = ride ? CLOSER : 1;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const spin = (x: number, y: number): [number, number] => [(x * c - y * s) / zoom, (x * s + y * c) / zoom];
  return {
    id: sim.id[planet]!, vx: ride ? sim.vx[at]! : 0, vy: ride ? sim.vy[at]! : 0, zoom, spin,
    to: (x, y) => [mx + ((x - ox) * c + (y - oy) * s) * zoom, my + ((y - oy) * c - (x - ox) * s) * zoom],
    from: (x, y) => {
      const [dx, dy] = spin(x - mx, y - my);
      return [ox + dx, oy + dy];
    },
  };
}

/** Draws space. Trails live on a sheet of their own, so they hold still while the dish is paused. */
export class GravityView {
  private sheet = h('canvas', null);
  private ink = this.sheet.getContext('2d')!;
  private from = new Map<number, [number, number]>();
  private at = -1;
  private frames = 0;
  private tints = new Map<string, string>();
  private following = -1;
  /** Let trails last about eighty times longer. */
  long = false;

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
    const shade = Math.max(0, Math.min(5, Math.round(Math.log2(mass))));
    const key = `${shade}`;
    if (!this.tints.has(key)) this.tints.set(key, `color-mix(in oklab, ${look.planet} ${shade * 20}%, ${look.dust})`);
    return this.tints.get(key)!;
  }

  draw(dish: Dish, sim: GravitySim, frame: Frame = frameOf(sim, 'still')): void {
    const { ctx, scale, canvas } = dish;
    const { sheet, ink, from } = this;
    const look = looks.get('gravity');
    if (sheet.width !== canvas.width || sheet.height !== canvas.height) [sheet.width, sheet.height] = [canvas.width, canvas.height];
    if (sim.steps < this.at || frame.id !== this.following) this.clear();
    this.following = frame.id;
    if (look.trails && sim.steps !== this.at) {
      // Colors are whole numbers, so many tiny fades would stop short and leave a haze. A few larger ones do not.
      if (++this.frames % (this.long ? 240 : 3) === 0) {
        ink.globalCompositeOperation = 'destination-out';
        ink.globalAlpha = 0.12;
        ink.fillRect(0, 0, sheet.width, sheet.height);
      }
      ink.globalCompositeOperation = 'source-over';
      ink.globalAlpha = 0.5;
      ink.lineCap = 'round';
      for (let i = 0; i < sim.n; i++) {
        const [px, py] = frame.to(sim.x[i]!, sim.y[i]!);
        const [x, y, m, id] = [px * scale, py * scale, sim.mass[i]!, sim.id[i]!];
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
    const big = sim.heaviest();
    const sun = big >= 0 && isStar(sim.mass[big]!) ? frame.to(sim.x[big]!, sim.y[big]!) : null;
    for (let i = 0; i < sim.n; i++) {
      const m = sim.mass[i]!;
      const star = isStar(m);
      // Planets are drawn larger than they are, or they would be lost beside a star. Close up, that would hide their moons.
      const ground = sim.sizeOf(i) === GROUND;
      const r = ground ? GROUND * frame.zoom * scale : Math.max(1.3, radiusOf(m) * (star || frame.zoom > 1 ? 1 : 1.6) * frame.zoom) * look.size * scale;
      const [px, py] = frame.to(sim.x[i]!, sim.y[i]!);
      const [x, y] = [px * scale, py * scale];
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
      if (star || r < 2.5 * scale) continue;
      // Planets are lit by their star, or from the upper left if there is none.
      const [dx, dy] = sun ? [sun[0] * scale - x, sun[1] * scale - y] : [-1, -1];
      const far = Math.hypot(dx, dy) || 1;
      const [lx, ly] = [x + (dx / far) * r * 0.55, y + (dy / far) * r * 0.55];
      const shade = ctx.createRadialGradient(lx, ly, 0, lx, ly, r * 1.6);
      shade.addColorStop(0, 'rgb(255 255 255 / 0.28)');
      shade.addColorStop(0.35, 'rgb(255 255 255 / 0)');
      shade.addColorStop(1, 'rgb(0 10 25 / 0.72)');
      ctx.fillStyle = shade;
      ctx.fill();
    }
  }

  /** Names for a few bodies, where there is room for them. */
  names(dish: Dish, sim: GravitySim, frame: Frame, words: ReadonlyMap<number, string>): void {
    const { ctx, scale } = dish;
    const [w, h] = [sim.rules.width, sim.rules.height];
    const taken: [number, number][] = [];
    ctx.save();
    ctx.fillStyle = looks.get('gravity').dust;
    ctx.font = `500 ${12 * scale}px 'Roboto Variable', sans-serif`;
    ctx.textAlign = 'center';
    for (const [id, word] of words) {
      const i = sim.find(id);
      if (i < 0) continue;
      const [x, y] = frame.to(sim.x[i]!, sim.y[i]!);
      if (x < 0 || y < 0 || x > w || y > h) continue;
      const at: [number, number] = [Math.max(20, Math.min(w - 20, x)), y < 24 ? y + 20 : y - 10];
      if (taken.some(([a, b]) => Math.abs(a - at[0]) < 34 && Math.abs(b - at[1]) < 14)) continue;
      taken.push(at);
      ctx.fillText(word, at[0] * scale, at[1] * scale);
    }
    ctx.restore();
  }
  /** A square around a body, with its name. */
  tag(dish: Dish, sim: GravitySim, frame: Frame, i: number, name: string): void {
    const { ctx, scale } = dish;
    const [x, y] = frame.to(sim.x[i]!, sim.y[i]!);
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = looks.get('gravity').planet;
    ctx.lineWidth = 1.5 * scale;
    ctx.strokeRect((x - 5) * scale, (y - 5) * scale, 10 * scale, 10 * scale);
    ctx.font = `500 ${12 * scale}px 'Roboto Variable', sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(name, x * scale, (y + 20) * scale);
    ctx.restore();
  }

  /** Where a flight will really go, and where its target will be when they are closest. */
  ahead(dish: Dish, sim: GravitySim, frame: Frame, f: Forecast, target: number): void {
    const { ctx, scale } = dish;
    const j = sim.find(target);
    if (j < 0 || !f.path.length) return;
    // Riding along with the target, only the distance from it matters.
    const riding = frame.id === target;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = '#fff';
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1.2 * scale;
    ctx.beginPath();
    for (const [x, y, tx, ty] of f.path) {
      const [px, py] = riding ? frame.to(x - tx + sim.x[j]!, y - ty + sim.y[j]!) : frame.to(x, y);
      ctx.lineTo(px * scale, py * scale);
    }
    ctx.stroke();
    if (!riding && f.least < 60) {
      const [, , tx, ty] = f.path[f.at]!;
      const [px, py] = frame.to(tx, ty);
      ctx.setLineDash([3 * scale, 3 * scale]);
      ctx.beginPath();
      ctx.arc(px * scale, py * scale, 6 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = `500 ${12 * scale}px 'Roboto Variable', sans-serif`;
      ctx.textAlign = 'center';
      ctx.globalAlpha = 0.9;
      ctx.fillText('Moon by then', Math.max(44, Math.min(sim.rules.width - 44, px)) * scale, (py + (py > sim.rules.height - 40 ? -14 : 22)) * scale);
    }
    ctx.restore();
  }

  /** The flame of a rocket whose engine is on. */
  flame(dish: Dish, sim: GravitySim, frame: Frame, i: number): void {
    const { ctx, scale } = dish;
    const [x, y] = frame.to(sim.x[i]!, sim.y[i]!);
    const way = Math.atan2(sim.vy[i]!, sim.vx[i]!) + Math.PI;
    ctx.save();
    ctx.strokeStyle = looks.get('gravity').star;
    ctx.lineCap = 'round';
    for (const [wide, long, alpha] of [[5, 7, 0.35], [2.5, 11, 0.9]] as const) {
      ctx.globalAlpha = alpha;
      ctx.lineWidth = wide * scale;
      ctx.beginPath();
      ctx.moveTo(x * scale, y * scale);
      ctx.lineTo((x + Math.cos(way) * long) * scale, (y + Math.sin(way) * long) * scale);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Paths of earlier flights, each marked at its top with how far that rocket tipped over. */
  past(dish: Dish, sim: GravitySim, frame: Frame, flights: { tip: number; path: [number, number, number][] }[]): void {
    const { ctx, scale } = dish;
    const p = sim.find(0);
    if (p < 0) return;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = looks.get('gravity').dust;
    ctx.lineWidth = scale;
    ctx.font = `500 ${12 * scale}px 'Roboto Variable', sans-serif`;
    ctx.textAlign = 'center';
    for (const { tip, path } of flights) {
      let [top, tx, ty] = [0, 0, 0];
      ctx.globalAlpha = 0.45;
      ctx.setLineDash([2 * scale, 4 * scale]);
      ctx.beginPath();
      for (const [, x, y] of path) {
        const [px, py] = frame.to(x, y);
        ctx.lineTo(px * scale, py * scale);
        const d = Math.hypot(x - sim.x[p]!, y - sim.y[p]!);
        if (d > top) [top, tx, ty] = [d, px, py];
      }
      ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.fillText(`${tip}°`, Math.max(16, Math.min(sim.rules.width - 16, tx)) * scale, Math.max(12, Math.min(sim.rules.height - 6, ty - 6)) * scale);
    }
    ctx.restore();
  }

  /** A dashed circle around the star, for a ship to aim at. */
  target(dish: Dish, sim: GravitySim, frame: Frame): void {
    const star = sim.heaviest();
    if (star < 0) return;
    const { ctx, scale } = dish;
    const [x, y] = frame.to(sim.x[star]!, sim.y[star]!);
    ctx.save();
    ctx.strokeStyle = looks.get('gravity').star;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.2 * scale;
    ctx.setLineDash([5 * scale, 6 * scale]);
    ctx.beginPath();
    ctx.arc(x * scale, y * scale, FAR * frame.zoom * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /** The predicted path of one body, with its nearest and farthest points, and an arrow for its speed. */
  study(dish: Dish, sim: GravitySim, frame: Frame, i: number, o: { path: boolean; times: boolean }): void {
    const { ctx, scale } = dish;
    const look = looks.get('gravity');
    const at = (x: number, y: number): [number, number] => {
      const [a, b] = frame.to(x, y);
      return [a * scale, b * scale];
    };
    const [x, y] = at(sim.x[i]!, sim.y[i]!);
    const orbit = orbitOf(sim, i);
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = '#fff';
    if (orbit && o.path) {
      const [ax, ay] = [sim.x[orbit.around]!, sim.y[orbit.around]!];
      const p = orbit.nearest * (1 + orbit.stretch);
      const spot = (turn: number): [number, number] => {
        const r = p / (1 + orbit.stretch * Math.cos(turn));
        return at(ax + Math.cos(turn + orbit.tilt) * r, ay + Math.sin(turn + orbit.tilt) * r);
      };
      if (o.times && orbit.farthest < 2000) {
        const cuts = equalTimes(orbit, 12);
        ctx.fillStyle = look.planet;
        ctx.globalAlpha = 0.28;
        for (let k = 0; k < 12; k += 2) {
          ctx.beginPath();
          ctx.moveTo(...at(ax, ay));
          for (let q = 0; q <= 24; q++) ctx.lineTo(...spot(cuts[k]! + ((cuts[k + 1]! - cuts[k]!) * q) / 24));
          ctx.fill();
        }
      }
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1.2 * scale;
      ctx.beginPath();
      for (const [dx, dy] of orbitPath(orbit, 180, 2000)) ctx.lineTo(...at(ax + dx, ay + dy));
      ctx.stroke();
      // On a circle every point is as near as any other.
      if (orbit.stretch > 0.03 && (orbit.nearest + orbit.farthest) * frame.zoom > 100) {
        ctx.font = `500 ${12 * scale}px 'Roboto Variable', sans-serif`;
        ctx.textAlign = 'center';
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#fff';
        for (const [turn, word] of [[0, 'Nearest'], [Math.PI, 'Farthest']] as const) {
          if (turn && orbit.farthest > 2000) continue;
          const [mx, my] = spot(turn);
          ctx.beginPath();
          ctx.arc(mx, my, 2.5 * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillText(word, Math.max(32 * scale, Math.min(ctx.canvas.width - 32 * scale, mx)), my + (my > ctx.canvas.height - 30 * scale ? -9 : 17) * scale);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.5 * scale;
    ctx.strokeStyle = look.star;
    const ring = Math.max(6, radiusOf(sim.mass[i]!) * (frame.zoom > 1 ? 1 : 1.6) * frame.zoom + 3) * scale;
    ctx.beginPath();
    ctx.arc(x, y, ring, 0, Math.PI * 2);
    ctx.stroke();
    if (orbit && o.path) {
      const [hx, hy] = at(sim.x[i]! + (sim.vx[i]! - sim.vx[orbit.around]!) * 10, sim.y[i]! + (sim.vy[i]! - sim.vy[orbit.around]!) * 10);
      const way = Math.atan2(hy - y, hx - x);
      const long = Math.hypot(hx - x, hy - y);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(way) * ring, y + Math.sin(way) * ring);
      ctx.lineTo(x + Math.cos(way) * (ring + long), y + Math.sin(way) * (ring + long));
      for (const bend of [2.6, -2.6]) {
        ctx.moveTo(x + Math.cos(way) * (ring + long), y + Math.sin(way) * (ring + long));
        ctx.lineTo(x + Math.cos(way) * (ring + long) + Math.cos(way + bend) * 6 * scale, y + Math.sin(way) * (ring + long) + Math.sin(way + bend) * 6 * scale);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}
