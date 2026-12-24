import { ChemistrySim, type ChemistryRules } from './chemistry';
import { CreatureSim, type CreatureRules } from './creatures';
import { EpidemicSim, type EpidemicRules } from './epidemic';
import { EvolutionSim, type EvolutionRules } from './evolution';
import { FlockSim, type FlockRules } from './flock';
import { GeneticsSim, type GeneticsRules } from './genetics';
import { GravitySim, type GravityRules } from './gravity';
import { LeniaSim, type LeniaRules } from './lenia';
import { ParticleSim, type ParticleRules } from './particles';
import { SandSim, type SandRules } from './sand';
import { SlimeSim, type SlimeRules } from './slime';

/**
 * The experiment bench: run one dish at many settings of one slider, several
 * times each, and measure what came of it. Everything but that one slider is
 * held the same, which is what makes it a fair test.
 */
interface Bench {
  setRules(r: never): void;
  step(): void;
  stats(): Record<string, number>;
}
export interface Knob {
  key: string;
  label: string;
  min: number;
  max: number;
  /** Values are rounded to this. */
  step: number;
  share?: boolean;
}
export interface Measure {
  key: string;
  label: string;
  /** Shown as a percentage. */
  share?: boolean;
  unit?: string;
  digits?: number;
  /** Read once at the end. Otherwise it is averaged over the last quarter of the run. */
  final?: boolean;
}
export interface BenchSpec {
  steps: number;
  seeds: number;
  knobs: Knob[];
  measures: Measure[];
  make(seed: number, rules: never): Bench;
}
const knob = (key: string, label: string, min: number, max: number, step: number, share = false): Knob => ({ key, label, min, max, step, share });

export const BENCH = {
  particles: {
    steps: 900, seeds: 3, make: (s: number, r: ParticleRules) => new ParticleSim(s, r),
    knobs: [knob('friction', 'Friction', 0.02, 0.6, 0.01), knob('force', 'Force', 0.01, 0.3, 0.005), knob('reach', 'Reach', 20, 120, 1), knob('count', 'Particles', 50, 1200, 10)],
    measures: [{ key: 'speed', label: 'Average speed', digits: 2 }],
  },
  flock: {
    steps: 1000, seeds: 2, make: (s: number, r: FlockRules) => new FlockSim(s, r),
    knobs: [knob('noise', 'Wobble', 0, 1, 0.01), knob('align', 'Matching', 0, 2, 0.05), knob('cohere', 'Togetherness', 0, 3, 0.1), knob('separate', 'Spacing', 0, 3, 0.1), knob('sight', 'Sight', 10, 80, 1), knob('count', 'Birds', 20, 1000, 20), knob('hawks', 'Hawks', 0, 6, 1)],
    measures: [{ key: 'order', label: 'Agreement', share: true }],
  },
  gravity: {
    steps: 1200, seeds: 3, make: (s: number, r: GravityRules) => new GravitySim(s, r),
    knobs: [knob('spin', 'Starting speed', 0, 1.4, 0.05, true), knob('fade', 'Fades with distance', 1, 3.5, 0.1), knob('gas', 'Gas', 0, 1, 0.05, true), knob('pull', 'Gravity', 0, 3, 0.1), knob('count', 'Dust', 20, 500, 20)],
    measures: [{ key: 'planets', label: 'Planets', digits: 1, final: true }, { key: 'bodies', label: 'Bodies left', final: true }, { key: 'lost', label: 'Flung away', final: true }],
  },
  slime: {
    steps: 500, seeds: 2, make: (s: number, r: SlimeRules) => new SlimeSim(s, r),
    knobs: [knob('spread', 'Feeler angle', 5, 120, 1), knob('reach', 'Feeler length', 2, 30, 0.5), knob('turn', 'Turning', 2, 120, 1), knob('fade', 'Fading', 0.01, 0.4, 0.01), knob('crawlers', 'Crawlers', 500, 15000, 100)],
    measures: [{ key: 'coverage', label: 'Dish covered by trails', share: true }],
  },
  epidemic: {
    steps: 5000, seeds: 5, make: (s: number, r: EpidemicRules) => new EpidemicSim(s, r),
    knobs: [knob('vaccinated', 'Vaccinated', 0, 0.95, 0.05, true), knob('home', 'Stay home', 0, 0.95, 0.05, true), knob('isolate', 'Home when ill', 0, 1, 0.05, true), knob('catching', 'Contagion', 0, 0.03, 0.001), knob('travel', 'Travel', 0, 1, 0.05), knob('people', 'People', 50, 1200, 50)],
    measures: [{ key: 'peak', label: 'Most ill at once', share: true, final: true }, { key: 'ever', label: 'Ever caught it', share: true, final: true }],
  },
  sand: {
    steps: 1500, seeds: 2, make: (s: number, r: SandRules) => new SandSim(s, r),
    knobs: [knob('rain', 'Rain', 0, 1, 0.05, true), knob('growth', 'Growth', 0, 1, 0.05, true), knob('burn', 'Fire', 0, 3, 0.1), knob('wind', 'Wind', -1, 1, 0.1)],
    measures: [{ key: 'plant', label: 'Covered by plants', share: true, digits: 1, final: true }, { key: 'water', label: 'Covered by water', share: true, digits: 1, final: true }, { key: 'wood', label: 'Wood left', share: true, digits: 1, final: true }],
  },
  chemistry: {
    steps: 450, seeds: 1, make: (s: number, r: ChemistryRules) => new ChemistrySim(s, r),
    knobs: [knob('kill', 'Removal', 0.045, 0.07, 0.0005), knob('feed', 'Feed', 0.01, 0.09, 0.001), knob('spreadV', 'Spread', 0.2, 0.6, 0.01)],
    measures: [{ key: 'coverage', label: 'Dish covered', share: true }],
  },
  lenia: {
    steps: 300, seeds: 2, make: (s: number, r: LeniaRules) => new LeniaSim(s, r),
    knobs: [knob('tolerance', 'Tolerance', 0.008, 0.03, 0.0005), knob('center', 'Best crowding', 0.1, 0.25, 0.005), knob('count', 'Creatures', 1, 24, 1)],
    measures: [{ key: 'coverage', label: 'Dish covered by life', share: true, digits: 1 }],
  },
  evolution: {
    steps: 4000, seeds: 3, make: (s: number, r: EvolutionRules) => new EvolutionSim(s, r),
    knobs: [knob('food', 'Food', 5, 200, 5), knob('foodEnergy', 'Food energy', 5, 80, 1), knob('hardship', 'Cost of living', 0.4, 2.5, 0.05), knob('mutation', 'Mutation', 0, 0.4, 0.01, true), knob('hunters', 'Hunters', 0, 40, 2)],
    measures: [{ key: 'population', label: 'Population' }, { key: 'size', label: 'Average size', digits: 2 }, { key: 'speed', label: 'Average speed', digits: 2 }, { key: 'sense', label: 'Average senses' }],
  },
  genetics: {
    steps: 24000, seeds: 3, make: (s: number, r: GeneticsRules) => new GeneticsSim(s, r),
    knobs: [knob('mutation', 'Mutation', 0, 0.3, 0.01, true), knob('population', 'Population', 10, 300, 10), knob('elite', 'Elites', 0, 10, 1)],
    measures: [{ key: 'arrived', label: 'Reached the food', share: true }, { key: 'best', label: 'Best score' }, { key: 'diversity', label: 'Variety left', share: true }],
  },
  creatures: {
    steps: 9000, seeds: 2, make: (s: number, r: CreatureRules) => new CreatureSim(s, r),
    knobs: [knob('mutation', 'Mutation', 0, 0.4, 0.01, true), knob('gravity', 'Gravity', 0.02, 0.4, 0.01), knob('hills', 'Hills', 0, 40, 1), knob('elite', 'Elites', 0, 10, 1)],
    measures: [{ key: 'best', label: 'Best score', unit: ' m', digits: 1, final: true }, { key: 'average', label: 'Average score', unit: ' m', digits: 1, final: true }],
  },
} satisfies Record<string, BenchSpec>;
export type BenchMode = keyof typeof BENCH;
export const benchSpec = (mode: BenchMode): BenchSpec => BENCH[mode] as BenchSpec;

/** Evenly spaced settings from one end of the slider to the other, without repeats. */
export function settings(k: Knob, n: number): number[] {
  const at = (i: number) => {
    const v = k.min + Math.round(((k.max - k.min) * (i / (n - 1))) / k.step) * k.step;
    return +Math.min(k.max, v).toFixed(6);
  };
  return [...new Set(Array.from({ length: n }, (_, i) => at(i)))];
}

/** One run: grow the dish at this setting, and read every measure. */
export function trial(mode: BenchMode, rules: object, key: string, value: number, seed: number): Record<string, number> {
  const spec = benchSpec(mode);
  const sim = spec.make(seed, { ...rules, [key]: value } as never);
  const sums: Record<string, number> = {};
  let reads = 0;
  const every = Math.max(1, Math.floor(spec.steps / 60));
  for (let i = 1; i <= spec.steps; i++) {
    sim.step();
    if (i > spec.steps * 0.75 && i % every === 0) {
      reads++;
      const s = sim.stats();
      for (const m of spec.measures) sums[m.key] = (sums[m.key] ?? 0) + (s[m.key] || 0);
    }
  }
  const end = sim.stats();
  return Object.fromEntries(spec.measures.map((m) => [m.key, m.final ? end[m.key] || 0 : sums[m.key]! / reads]));
}

/** The widest jump between neighboring settings, if it stands out from the rest of the curve. */
export function tippingPoint(xs: number[], means: number[]): { from: number; to: number; share: number } | null {
  const range = Math.max(...means) - Math.min(...means);
  if (means.length < 4 || range <= 0) return null;
  let at = 0;
  for (let i = 1; i < means.length - 1; i++) if (Math.abs(means[i + 1]! - means[i]!) > Math.abs(means[at + 1]! - means[at]!)) at = i;
  const share = Math.abs(means[at + 1]! - means[at]!) / range;
  return share >= 0.35 ? { from: xs[at]!, to: xs[at + 1]!, share } : null;
}
