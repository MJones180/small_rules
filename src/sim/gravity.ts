import { Rng } from './rng';
import { anchorOf, orbitOf } from './orbit';
import type { Simulation } from './types';

export const SCENES = ['disc', 'planets', 'eight', 'suns', 'galaxies', 'cloud', 'ellipse', 'speeds', 'transfer', 'slingshot', 'moons', 'trojans', 'meet', 'rosette', 'launch', 'moon'] as const;
export type Scene = (typeof SCENES)[number];
export interface GravityRules {
  scene: Scene;
  /** Specks of dust at the start. Scenes without dust ignore it. */
  count: number;
  /** Strength of gravity. */
  pull: number;
  /** The power of distance that gravity fades with. Ours is 2. */
  fade: number;
  /** Starting speed as a share of the speed of a circular orbit. */
  spin: number;
  /** Thin gas that slows everything down. */
  gas: number;
  /** Whether bodies that touch become one. If not, they pass through each other. */
  merge: boolean;
  width: number;
  height: number;
}
export const GRAVITY_LIMITS = { count: [20, 500], pull: [0, 3], fade: [1, 3.5], spin: [0, 1.4], gas: [0, 1], width: [200, 1360], height: [120, 840] } as const;
export const defaultGravityRules = (): GravityRules => ({ scene: 'disc', count: 400, pull: 1, fade: 2, spin: 1, gas: 0, merge: true, width: 680, height: 420 });

export const G = 0.125;
/** The distance at which gravity is equally strong whatever its fade. */
const EVEN = 100;
export const STAR = 6000;
/** Bodies at least this heavy, and lighter than a star, are counted as planets. */
export const PLANET = 8;
/** A spacecraft, or a rock too small to matter. It feels the pull of others, but its own is nothing next to theirs. */
export const PROBE = 0.01;
export const isStar = (mass: number): boolean => mass >= STAR / 6;
/** What a body can hold by hand. The dust already there counts too. */
export const MOST = 600;
/** How far from the star the planets of the later scenes circle. */
export const FAR = 150;
const SUBSTEPS = 2;
/** Speeds in the scene of one throw at many speeds. The last two are past the point of no return, at 1.414. */
export const THROWS = [0.7, 0.85, 1, 1.12, 1.22, 1.3, 1.43, 1.6];
/** How far ahead of the ship the station starts, in radians. Four burns of -1% make up for it in one lap. */
export const LEAD = 0.663;
export const SLING = { from: 80, speed: 1.17, mass: 100, lead: 0.97, spread: 0.5, probes: 24 };
/** The planet of the launch scene is far larger than its mass would make it, so that there is ground to stand on. */
export const GROUND = 90;
/** Its rocket: the engine's push, how many steps it fires for, and the share of that spent tipping over. */
export const ROCKET = { planet: 400, push: 0.0115, burn: 86, turn: 0.35 };
/** The trip to the Moon: both masses, the orbits of the ship and the Moon, and how far ahead the Moon should be, in radians, when the ship leaves. */
export const TRIP = { planet: 450, moon: 36, from: 45, far: 170, lead: 1.4 };
export const radiusOf = (mass: number): number => 0.8 * Math.cbrt(mass);

export class GravitySim implements Simulation<GravityRules> {
  rules!: GravityRules;
  steps = 0;
  n = 0;
  x = new Float64Array(MOST);
  y = new Float64Array(MOST);
  vx = new Float64Array(MOST);
  vy = new Float64Array(MOST);
  mass = new Float64Array(MOST);
  /** Stays with a body for life. The heavier one keeps its number when two merge. */
  id = new Int32Array(MOST);
  merges = 0;
  /** Bodies flung so far away that they are no longer followed. */
  lost = 0;
  /** Steps since liftoff in the launch scene. -1 while the rocket stands on the ground. */
  flown = -1;
  /** Speed the engine has added or taken off since the first burn. */
  spent = 0;
  /** How far the rocket tips over from straight up, in radians. */
  tip = 0;
  private born = 0;
  private seed = 1;
  private ax = new Float64Array(MOST);
  private ay = new Float64Array(MOST);

  constructor(seed = 1, rules = defaultGravityRules()) {
    this.reset(seed, rules);
  }
  reset(seed: number, rules: GravityRules): void {
    this.seed = seed;
    this.rules = rules;
    this.steps = this.n = this.merges = this.lost = this.born = 0;
    this.flown = -1;
    this.tip = this.spent = 0;
    this.build(new Rng(seed));
  }
  /** Rules about the beginning start the dish over. The rest take hold at once. */
  setRules(rules: GravityRules): void {
    const old = this.rules;
    if ((['scene', 'count', 'spin', 'fade', 'width', 'height'] as const).some((k) => old[k] !== rules[k])) this.reset(this.seed, rules);
    else this.rules = rules;
  }

  /** Add a body. Returns false when the dish is full. */
  add(x: number, y: number, vx: number, vy: number, mass: number): boolean {
    if (this.n >= MOST) return false;
    const i = this.n++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.mass[i] = mass;
    this.id[i] = this.born++;
    return true;
  }

  /** Pull of a mass at a distance. */
  private strength(mass: number, d: number): number {
    const { pull, fade } = this.rules;
    return ((G * pull * mass) / (d * d)) * (d / EVEN) ** (2 - fade);
  }
  /** Speed that keeps something this far from a mass on a circle. */
  orbitSpeed(mass: number, d: number): number {
    return Math.sqrt(this.strength(mass, d) * d);
  }

  /** Add a body circling a star that is standing still, at some share of the right speed. */
  private circle(cx: number, cy: number, d: number, a: number, mass: number, share: number): void {
    const v = this.orbitSpeed(STAR, d) * share;
    this.add(cx + Math.cos(a) * d, cy + Math.sin(a) * d, -Math.sin(a) * v, Math.cos(a) * v, mass);
  }

  private build(rng: Rng): void {
    const { scene, count, spin, width, height } = this.rules;
    const [cx, cy] = [width / 2, height / 2];
    const room = Math.min(width, height) / 2;
    /** Dust circling a center that may itself be moving. */
    const disc = (x: number, y: number, vx: number, vy: number, heart: number, n: number, from: number, to: number) => {
      for (let i = 0; i < n; i++) {
        // Even dust over the area, not over the radius.
        const d = Math.sqrt(rng.range(from * from, to * to));
        const a = rng.range(0, Math.PI * 2);
        const v = this.orbitSpeed(heart, d) * spin * (1 + rng.normal() * 0.03);
        this.add(x + Math.cos(a) * d, y + Math.sin(a) * d, vx - Math.sin(a) * v, vy + Math.cos(a) * v, 1);
      }
    };
    if (scene === 'disc') {
      this.add(cx, cy, 0, 0, STAR);
      disc(cx, cy, 0, 0, STAR, count, room * 0.25, room * 0.95);
    } else if (scene === 'planets') {
      this.add(cx, cy, 0, 0, STAR);
      for (let i = 0; i < 5; i++) {
        const d = room * 0.19 * 1.48 ** i;
        const a = rng.range(0, Math.PI * 2);
        const v = this.orbitSpeed(STAR, d) * spin;
        this.add(cx + Math.cos(a) * d, cy + Math.sin(a) * d, -Math.sin(a) * v, Math.cos(a) * v, [8, 9, 10, 12, 9][i]!);
      }
    } else if (scene === 'eight') {
      // Found by Cristopher Moore in 1993: three equal stars chasing each other along a figure eight.
      const size = width * 0.26;
      const m = STAR / 3;
      const v = Math.sqrt(this.strength(m, size) * size) * spin;
      const [px, py, qx, qy] = [0.97000436, -0.24308753, -0.93240737, -0.86473146];
      this.add(cx + px * size, cy + py * size, (-qx / 2) * v, (-qy / 2) * v, m);
      this.add(cx - px * size, cy - py * size, (-qx / 2) * v, (-qy / 2) * v, m);
      this.add(cx, cy, qx * v, qy * v, m);
    } else if (scene === 'suns') {
      const gap = room * 0.3;
      const v = this.orbitSpeed(STAR / 2, gap) * Math.SQRT1_2 * spin;
      this.add(cx - gap / 2, cy, 0, v, STAR / 2);
      this.add(cx + gap / 2, cy, 0, -v, STAR / 2);
      disc(cx, cy, 0, 0, STAR, count, room * 0.3, room * 0.95);
      // The suns turn clockwise here, so turn them to go with the dust.
      this.vy[0] = -v;
      this.vy[1] = v;
    } else if (scene === 'galaxies') {
      for (const side of [-1, 1]) {
        const [x, y, vx, vy] = [cx + side * width * 0.27, cy + side * height * 0.16, -side * 0.75, 0];
        this.add(x, y, vx, vy, STAR / 2);
        disc(x, y, vx, vy, STAR / 2, Math.floor(count / 2), room * 0.08, room * 0.45);
      }
    } else if (scene === 'rosette') {
      this.add(cx, cy, 0, 0, STAR);
      this.circle(cx, cy, 50, 0, 10, 1.22 * spin);
    } else if (scene === 'ellipse') {
      // The star sits to one side, so that the whole path fits.
      this.add(cx + 105, cy, 0, 0, STAR);
      this.circle(cx + 105, cy, 72, 0, 10, 1.265 * spin);
    } else if (scene === 'speeds') {
      this.add(cx, cy, 0, 0, STAR);
      for (const speed of THROWS) this.circle(cx, cy, 80, -Math.PI / 2, PROBE, speed * spin);
    } else if (scene === 'transfer') {
      this.add(cx, cy, 0, 0, STAR);
      this.circle(cx, cy, 90, 0, PROBE, spin);
      this.circle(cx, cy, FAR, rng.range(0, Math.PI * 2), 8, 1);
    } else if (scene === 'meet') {
      this.add(cx, cy, 0, 0, STAR);
      this.circle(cx, cy, 120, 0, PROBE, spin);
      this.circle(cx, cy, 120, LEAD, PROBE, 1);
    } else if (scene === 'launch') {
      this.add(cx, cy, 0, 0, ROCKET.planet);
      this.add(cx, cy - GROUND - 1, 0, 0, PROBE);
    } else if (scene === 'moon') {
      // Turned so that they meet at the lower right, clear of the instructions.
      const ahead = TRIP.lead + 1.6 + Math.PI;
      const [out, up] = [Math.cos(ahead), Math.sin(ahead)];
      const v = this.orbitSpeed(TRIP.planet + TRIP.moon, TRIP.far);
      const w = this.orbitSpeed(TRIP.planet, TRIP.from) * spin;
      this.add(cx, cy, 0, 0, TRIP.planet);
      this.add(cx - TRIP.from, cy, 0, -w, PROBE);
      this.add(cx + out * TRIP.far, cy + up * TRIP.far, -up * v, out * v, TRIP.moon);
    } else if (scene === 'slingshot') {
      this.add(cx, cy, 0, 0, STAR);
      // Aimed at where the giant will be, each a little earlier or later than the last.
      this.circle(cx, cy, FAR, SLING.lead, SLING.mass, 1);
      for (let i = 0; i < SLING.probes; i++) this.circle(cx, cy, SLING.from, SLING.spread * (i / (SLING.probes - 1) - 0.5), PROBE, SLING.speed * spin);
    } else if (scene === 'moons') {
      this.add(cx, cy, 0, 0, STAR);
      this.circle(cx, cy, FAR, 0, 300, 1);
      for (let i = 0; i < 8; i++) {
        const [d, a] = [8 + i * 5, rng.range(0, Math.PI * 2)];
        const v = this.orbitSpeed(300, d) * spin;
        this.add(this.x[1]! + Math.cos(a) * d, this.y[1]! + Math.sin(a) * d, this.vx[1]! - Math.sin(a) * v, this.vy[1]! + Math.cos(a) * v, PROBE);
      }
    } else if (scene === 'trojans') {
      this.add(cx, cy, 0, 0, STAR);
      this.circle(cx, cy, FAR, 0, 60, 1);
      // Dust all the way around the planet's own orbit.
      for (let i = 0; i < count; i++) this.circle(cx, cy, FAR + rng.range(-5, 5), 0.15 + ((Math.PI * 2 - 0.3) * (i + rng.next())) / count, PROBE, spin);
    } else {
      for (let i = 0; i < count; i++) {
        const d = Math.sqrt(rng.next()) * room * 0.95;
        const a = rng.range(0, Math.PI * 2);
        // A cloud turns as one, like a wheel.
        const v = this.orbitSpeed(count * 6, room) * 0.75 * spin * (d / room);
        this.add(cx + Math.cos(a) * d, cy + Math.sin(a) * d, -Math.sin(a) * v + rng.normal() * 0.05, Math.cos(a) * v + rng.normal() * 0.05, 6);
      }
    }
    // Start with no drift overall, or the whole scene would slowly leave the dish.
    let mx = 0, my = 0, all = 0;
    for (let i = 0; i < this.n; i++) {
      mx += this.vx[i]! * this.mass[i]!;
      my += this.vy[i]! * this.mass[i]!;
      all += this.mass[i]!;
    }
    for (let i = 0; i < this.n; i++) {
      this.vx[i]! -= mx / all;
      this.vy[i]! -= my / all;
    }
  }

  step(): void {
    this.steps++;
    for (let s = 0; s < SUBSTEPS; s++) {
      if (this.firing) this.thrust(1 / SUBSTEPS);
      this.advance(1 / SUBSTEPS);
      if (this.flown < 0) this.stand();
    }
    if (this.flown >= 0) this.flown++;
  }
  /** Light the engine of the rocket on the ground, to tip this far from straight up. */
  liftOff(tip: number): void {
    if (this.rules.scene !== 'launch' || this.flown >= 0) return;
    this.tip = tip;
    this.flown = 0;
  }
  get firing(): boolean {
    return this.rules.scene === 'launch' && this.flown >= 0 && this.flown < ROCKET.burn;
  }
  /** Push the rocket along. It leaves straight up, then tips over until it leans as far as it was told to. */
  private thrust(dt: number): void {
    const [i, p] = [this.find(1), this.find(0)];
    if (i < 0 || p < 0) return;
    const lean = this.tip * Math.min(1, this.flown / (ROCKET.burn * ROCKET.turn));
    const way = Math.atan2(this.y[i]! - this.y[p]!, this.x[i]! - this.x[p]!) + lean;
    this.vx[i]! += Math.cos(way) * ROCKET.push * dt;
    this.vy[i]! += Math.sin(way) * ROCKET.push * dt;
  }
  /** Until liftoff, the ground holds the rocket up. */
  private stand(): void {
    if (this.rules.scene !== 'launch') return;
    const [i, p] = [this.find(1), this.find(0)];
    if (i < 0 || p < 0) return;
    [this.x[i], this.y[i], this.vx[i], this.vy[i]] = [this.x[p]!, this.y[p]! - GROUND - 1, this.vx[p]!, this.vy[p]!];
  }
  /** How far a body reaches from its center. */
  sizeOf(i: number): number {
    return this.rules.scene === 'launch' && this.id[i] === 0 ? GROUND : radiusOf(this.mass[i]!);
  }

  /** Move half way, feel the pull there, then move the other half. Orbits stay closed far longer this way. */
  private advance(dt: number): void {
    const { x, y, vx, vy, mass, ax, ay } = this;
    const { pull, fade, gas, merge, width, height } = this.rules;
    const touching: number[] = [];
    // Very close passes would need tiny steps, so the pull stops growing inside this distance.
    const soft = merge ? 1 : 30;
    // Nothing further apart than this can be touching.
    const reach = this.rules.scene === 'launch' ? (GROUND + 50) ** 2 : 2500;
    const n = this.n;
    for (let i = 0; i < n; i++) {
      x[i]! += (vx[i]! * dt) / 2;
      y[i]! += (vy[i]! * dt) / 2;
    }
    ax.fill(0, 0, n);
    ay.fill(0, 0, n);
    const bend = (2 - fade) / 2;
    for (let i = 0; i < n; i++) {
      const size = this.sizeOf(i);
      for (let j = i + 1; j < n; j++) {
        // Probes ignore each other.
        if (mass[i]! + mass[j]! <= PROBE * 2) continue;
        const dx = x[j]! - x[i]!;
        const dy = y[j]! - y[i]!;
        const d2 = dx * dx + dy * dy + soft;
        // Pull falls with the square of the distance, unless the slider says otherwise.
        let f = (G * pull) / (d2 * Math.sqrt(d2));
        if (bend) f *= (d2 / (EVEN * EVEN)) ** bend;
        // Each one is pulled by the other's mass.
        ax[i]! += f * mass[j]! * dx;
        ay[i]! += f * mass[j]! * dy;
        ax[j]! -= f * mass[i]! * dx;
        ay[j]! -= f * mass[i]! * dy;
        if (merge && d2 < reach && Math.sqrt(d2 - soft) < size + this.sizeOf(j)) touching.push(i, j);
      }
    }
    const keep = 1 - gas * 0.002 * dt;
    for (let i = 0; i < n; i++) {
      vx[i] = (vx[i]! + ax[i]! * dt) * keep;
      vy[i] = (vy[i]! + ay[i]! * dt) * keep;
      x[i]! += (vx[i]! * dt) / 2;
      y[i]! += (vy[i]! * dt) / 2;
    }
    for (let k = 0; k < touching.length; k += 2) this.join(touching[k]!, touching[k + 1]!);
    for (let i = 0; i < n; i++) {
      if (mass[i] && Math.hypot(x[i]! - width / 2, y[i]! - height / 2) > width * 2) {
        mass[i] = 0;
        this.lost++;
      }
    }
    this.tidy();
  }

  /** Two bodies become one. No mass is lost, and neither is any momentum. */
  private join(a: number, b: number): void {
    const { x, y, vx, vy, mass, id } = this;
    const [i, j] = mass[a]! >= mass[b]! ? [a, b] : [b, a];
    const total = mass[i]! + mass[j]!;
    if (!mass[j]) return; // already swallowed this step
    const share = mass[j]! / total;
    x[i]! += (x[j]! - x[i]!) * share;
    y[i]! += (y[j]! - y[i]!) * share;
    vx[i]! += (vx[j]! - vx[i]!) * share;
    vy[i]! += (vy[j]! - vy[i]!) * share;
    mass[i] = total;
    mass[j] = 0;
    id[j] = -1;
    this.merges++;
  }
  /** Close the gaps left by bodies that are gone. */
  private tidy(): void {
    let to = 0;
    for (let i = 0; i < this.n; i++) {
      if (!this.mass[i]) continue;
      if (to !== i) for (const list of [this.x, this.y, this.vx, this.vy, this.mass, this.id]) list[to] = list[i]!;
      to++;
    }
    this.n = to;
  }

  /** Where the body with this number is in the lists, or -1 if it is gone. */
  find(id: number): number {
    return this.id.subarray(0, this.n).indexOf(id);
  }
  /** Fire an engine: change the speed around whatever it circles, and not the direction. */
  burn(i: number, share: number): void {
    const a = anchorOf(this, i);
    const [ox, oy] = [this.vx[i]!, this.vy[i]!];
    const [vx, vy] = a < 0 ? [0, 0] : [this.vx[a]!, this.vy[a]!];
    this.vx[i] = vx + (this.vx[i]! - vx) * (1 + share);
    this.vy[i] = vy + (this.vy[i]! - vy) * (1 + share);
    this.spent += Math.hypot(this.vx[i]! - ox, this.vy[i]! - oy);
  }
  /** Index of the heaviest body, or -1 in an empty dish. */
  heaviest(): number {
    let best = -1;
    for (let i = 0; i < this.n; i++) if (best < 0 || this.mass[i]! > this.mass[best]!) best = i;
    return best;
  }
  /** Velocity for a circle around whatever pulls hardest here, turning the way the scenes do. */
  circling(x: number, y: number): { vx: number; vy: number } {
    let best = -1;
    let most = 0;
    for (let i = 0; i < this.n; i++) {
      const f = this.strength(this.mass[i]!, Math.hypot(this.x[i]! - x, this.y[i]! - y) + 1);
      if (this.mass[i]! >= PLANET && f > most) [best, most] = [i, f];
    }
    if (best < 0) return { vx: 0, vy: 0 };
    const dx = x - this.x[best]!;
    const dy = y - this.y[best]!;
    const d = Math.hypot(dx, dy) || 1;
    const v = this.orbitSpeed(this.mass[best]!, d);
    return { vx: this.vx[best]! - (dy / d) * v, vy: this.vy[best]! + (dx / d) * v };
  }
  /** Where something thrown from here would go if nothing else moved. */
  path(x: number, y: number, vx: number, vy: number, steps: number): number[] {
    const out: number[] = [];
    const soft = this.rules.merge ? 1 : 30;
    const heavy = Array.from({ length: this.n }, (_, i) => i).filter((i) => this.mass[i]! >= PLANET);
    for (let s = 0; s < steps; s++) {
      for (const i of heavy) {
        const dx = this.x[i]! - x;
        const dy = this.y[i]! - y;
        const d = Math.sqrt(dx * dx + dy * dy + soft);
        if (this.rules.merge && d < this.sizeOf(i)) return out;
        const f = this.strength(this.mass[i]!, d) / d;
        vx += f * dx;
        vy += f * dy;
      }
      x += vx;
      y += vy;
      out.push(x, y);
    }
    return out;
  }

  snapshot() {
    const { n } = this;
    return { rules: { ...this.rules }, seed: this.seed, steps: this.steps, flown: this.flown, tip: this.tip, spent: this.spent, merges: this.merges, lost: this.lost, born: this.born, x: this.x.slice(0, n), y: this.y.slice(0, n), vx: this.vx.slice(0, n), vy: this.vy.slice(0, n), mass: this.mass.slice(0, n), id: this.id.slice(0, n) };
  }
  restore(s: ReturnType<GravitySim['snapshot']>): void {
    this.rules = { ...s.rules };
    [this.flown, this.tip, this.spent] = [s.flown, s.tip, s.spent];
    [this.seed, this.steps, this.merges, this.lost, this.born, this.n] = [s.seed, s.steps, s.merges, s.lost, s.born, s.x.length];
    this.x.set(s.x);
    this.y.set(s.y);
    this.vx.set(s.vx);
    this.vy.set(s.vy);
    this.mass.set(s.mass);
    this.id.set(s.id);
  }
  stats(): Record<string, number> {
    let planets = 0;
    let all = 0;
    let most = 0;
    for (let i = 0; i < this.n; i++) {
      const m = this.mass[i]!;
      if (m >= PLANET && !isStar(m)) planets++;
      all += m;
      most = Math.max(most, m);
    }
    const lone = this.rules.scene === 'ellipse' ? this.find(1) : -1;
    // How far from a circle the planet of the ellipse scene goes. 0 is a circle.
    const stretch = lone < 0 ? 1 : (orbitOf(this, lone)?.stretch ?? 1);
    return { stretch, step: this.steps, bodies: this.n, planets, biggest: all ? most / all : 0, merges: this.merges, lost: this.lost };
  }
}
