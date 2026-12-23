import { findClusters, type Cluster } from './clusters';
import type { EvolutionSim } from './evolution';
import { delta, type ParticleSim } from './particles';

/** Something that just happened. Text goes to the caption, the note to the speakers. Either may be missing. */
export interface Moment {
  text?: string;
  /** Pitch and level from 0 to 1, and position from 0 (left) to 1 (right). */
  note?: { pitch: number; pan: number; level: number };
}

/** Follows clumps from one look to the next, so it can tell when they join and split. */
export class ParticleWatcher {
  private before: Cluster[] = [];
  private owner = new Int32Array(0);
  private turn = 0;
  private calm = 0;
  private wasCalm = false;
  private layered = false;

  reset(): void {
    this.before = [];
    this.calm = 0;
    this.wasCalm = this.layered = false;
  }

  look(sim: ParticleSim, names: string[]): Moment[] {
    const out: Moment[] = [];
    const now = findClusters(sim, 8);
    const { width } = sim.rules;
    const main = (c: Cluster) => names[c.species.indexOf(Math.max(...c.species))]!.toLowerCase();

    if (this.before.length && this.owner.length === sim.n) {
      const heirs = this.before.map(() => 0);
      for (const c of now) {
        const from = new Map<number, number>();
        for (const i of c.members) if (this.owner[i]! >= 0) from.set(this.owner[i]!, (from.get(this.owner[i]!) ?? 0) + 1);
        // A clump counts as inherited when most of the old one is in it.
        const parents = [...from].filter(([p, k]) => k > this.before[p]!.members.length * 0.6 && this.before[p]!.members.length >= 10);
        if (parents.length > 1) {
          out.push({
            text: `${parents.length === 2 ? 'Two clumps' : `${parents.length} clumps`} just merged into one of ${c.members.length}, mostly ${main(c)}.`,
            note: { pitch: 0.25, pan: c.x / width, level: 0.9 },
          });
        }
        for (const [p, k] of from) if (k >= 8 && k > this.before[p]!.members.length * 0.25) heirs[p]!++;
      }
      heirs.forEach((k, p) => {
        const old = this.before[p]!;
        if (k > 1 && old.members.length >= 20) out.push({ text: `A clump of ${old.members.length} just split ${k === 2 ? 'in two' : `into ${k}`}.`, note: { pitch: 0.8, pan: old.x / width, level: 0.7 } });
      });
    }

    let speed = 0;
    for (let i = 0; i < sim.n; i++) speed += Math.hypot(sim.vx[i]!, sim.vy[i]!) / sim.n;
    this.calm = speed < 0.12 ? this.calm + 1 : 0;
    if (this.calm > 3 && !this.wasCalm && sim.steps > 200) out.push({ text: now.length ? `The dish has settled into ${now.length} quiet ${now.length === 1 ? 'clump' : 'clumps'}.` : 'Everyone has found a spot and stopped moving.' });
    this.wasCalm = this.calm > 3;
    const cells = now.filter((c) => c.members.length >= 16 && c.layers > 0.55);
    if (cells.length >= 2 && !this.layered) out.push({ text: `${cells.length} clumps have a clear core and skin.` });
    this.layered = cells.length >= 2;

    // Play the clumps in turn, left to right: big ones low, small ones high.
    if (now.length) {
      const c = [...now].sort((a, b) => a.x - b.x)[this.turn++ % now.length]!;
      out.push({ note: { pitch: 1 - Math.min(1, Math.log2(c.members.length / 8) / 5), pan: c.x / width, level: Math.min(0.6, 0.15 + speed * 0.25) } });
    }

    this.before = now;
    if (this.owner.length !== sim.n) this.owner = new Int32Array(sim.n);
    this.owner.fill(-1);
    now.forEach((c, k) => c.members.forEach((i) => (this.owner[i] = k)));
    return out;
  }
}

/** Share of particles that are no longer where their twin is. */
export function particlesApart(a: ParticleSim, b: ParticleSim): number {
  if (a.n !== b.n) return 1;
  let n = 0;
  for (let i = 0; i < a.n; i++) if (Math.hypot(delta(a.x[i]! - b.x[i]!, a.rules.width), delta(a.y[i]! - b.y[i]!, a.rules.height)) > 12) n++;
  return n / a.n;
}

export class EvolutionWatcher {
  private births = 0;
  private eaten = 0;
  private told = new Set<number>();
  private mark = 0;
  private steps = 0;
  private hunters = 0;

  reset(sim: EvolutionSim): void {
    this.births = sim.births;
    this.eaten = sim.eaten;
    this.steps = sim.steps;
    this.mark = sim.n;
    this.told = new Set(sim.tree.filter((s) => s.peak >= 10 || s.parent < 0).map((s) => s.id));
    this.hunters = this.countHunters(sim);
  }
  private countHunters = (sim: EvolutionSim) => sim.hunter.subarray(0, sim.n).reduce((a, b) => a + b, 0);

  look(sim: EvolutionSim): Moment[] {
    if (sim.steps < this.steps) this.reset(sim);
    const out: Moment[] = [];
    if (sim.eaten > this.eaten) out.push({ note: { pitch: 0.1 + (sim.eaten % 3) * 0.07, pan: 0.5, level: Math.min(0.8, 0.3 + (sim.eaten - this.eaten) * 0.1) } });
    if (sim.births > this.births) out.push({ note: { pitch: 0.55 + (sim.births % 5) * 0.1, pan: sim.x[sim.n - 1]! / sim.rules.width, level: 0.35 } });
    for (const s of sim.tree) {
      if (s.count >= 10 && !this.told.has(s.id)) {
        this.told.add(s.id);
        const from = sim.tree[s.parent];
        if (!from) continue;
        // Name the gene that moved most.
        const change = s.type.map((v, k) => Math.log(v / from.type[k]!));
        const k = change.indexOf(change.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a)));
        const how = [['slower', 'faster'], ['shorter-sighted', 'farther-sighted'], ['smaller', 'larger'], ['quicker to divide', 'slower to divide']][k]![change[k]! > 0 ? 1 : 0]!;
        out.push({ text: `A new ${sim.rules.hunters ? (s.hunter ? 'hunter' : 'grazer') : ''} species has taken hold, ${how} than its ancestors.`.replace('  ', ' '), note: { pitch: 1, pan: 0.5, level: 0.6 } });
      }
    }
    if (sim.steps - this.steps < 240 && this.mark > 0) {
      this.births = sim.births;
      this.eaten = sim.eaten;
      return out;
    }
    const n = sim.n;
    if (n === 0 && this.mark > 0) out.push({ text: 'Everyone is gone.' });
    else if (n < this.mark * 0.6) out.push({ text: `The population is crashing: ${this.mark} to ${n}.` });
    else if (this.mark > 0 && n > this.mark * 1.6 && n > 40) out.push({ text: `The population is booming: ${this.mark} to ${n}.` });
    if (sim.rules.hunters) {
      const h = this.countHunters(sim);
      if (h < 8 && this.hunters >= 8) out.push({ text: `Hunters are nearly gone. Only ${h} left.` });
      else if (h > (n - h) * 1.2 && this.hunters <= (n - this.hunters) * 1.2) out.push({ text: 'Hunters now outnumber their prey. That cannot last.' });
      this.hunters = h;
    }
    this.births = sim.births;
    this.eaten = sim.eaten;
    this.mark = n;
    this.steps = sim.steps;
    return out;
  }
}
