export interface Simulation<Rules> {
  reset(seed: number, rules: Rules): void;
  setRules(rules: Rules): void;
  step(): void;
  stats(): Record<string, number>;
}

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
