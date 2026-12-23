import { CreatureSim, defaultCreatureRules, type CreatureRules } from '../creatures';
import { Rng } from '../rng';

export interface RaceLevel {
  name: string;
  rules: Partial<CreatureRules>;
}
export const RACE_LEVELS: RaceLevel[] = [
  { name: 'Flat track', rules: {} },
  { name: 'Hill climb', rules: { hills: 18 } },
  { name: 'Moon derby', rules: { gravity: 0.04 } },
];
export const RACES = 8;
export const RUNNERS = 5;
export const START_COINS = 100;

/** Eight races between creatures from five separate family lines. */
export class RaceGame {
  readonly rules: CreatureRules;
  private lines: CreatureSim[];
  sim: CreatureSim;
  race = 1;
  coins = START_COINS;
  /** Generation each runner comes from. */
  bred: number[] = [];
  private rng: Rng;
  constructor(level: RaceLevel, seed = 1) {
    this.rules = { ...defaultCreatureRules(), population: 24, life: 480, ...level.rules };
    this.rng = new Rng(seed);
    this.lines = Array.from({ length: RUNNERS }, () => new CreatureSim(this.rng.int(1e6) + 1, this.rules));
    this.sim = new CreatureSim(1, { ...this.rules, population: RUNNERS });
    this.lineUp();
  }
  /** Early fields are uneven. Later ones are bred longer and closer matched. */
  private lineUp(): void {
    const top = this.race + 2;
    this.bred = this.lines.map(() => 1 + this.rng.int(top));
    this.lines.forEach((l, i) => l.champions.length < this.bred[i]! && l.skip(this.bred[i]! - l.champions.length));
    this.sim.line(this.lines.map((l, i) => l.champions[this.bred[i]! - 1]!));
  }
  /** Runners from first to last. */
  order(): number[] {
    return this.bred.map((_, i) => i).sort((a, b) => this.sim.score(b) - this.sim.score(a));
  }
  get done(): boolean {
    return this.sim.clock >= this.rules.life;
  }
  /** A winner pays four times the stake. Second place gives it back. */
  settle(pick: number, stake: number): number {
    const place = this.order().indexOf(pick);
    const back = place === 0 ? stake * 4 : place === 1 ? stake : 0;
    this.coins += back - stake;
    return place;
  }
  next(): void {
    this.race++;
    this.lineUp();
  }
}
