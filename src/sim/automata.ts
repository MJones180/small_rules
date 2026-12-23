import { Rng } from './rng';
import type { Simulation } from './types';

export interface CellRule {
  from: number;
  neighbor?: { state: number; min: number; max: number };
  to: number;
  chance: number; // 0 to 1
}

export interface CellState {
  name: string;
  color: string;
  /** Share of the dish this state gets when it is randomized. */
  weight: number;
}

export interface AutomataRules {
  states: CellState[];
  rules: CellRule[];
  neighborhood: 4 | 8;
  width: number;
  height: number;
}

export const AUTOMATA_LIMITS = {
  states: [2, 6],
  rules: [0, 40],
  width: [16, 320],
  height: [10, 200],
} as const;

/** Why a cell last changed. */
export interface CellHistory {
  /** null when the cell was painted or has not changed since the reset. */
  rule: CellRule | null;
  painted: boolean;
  step: number;
  from: number;
  to: number;
  /** How many neighbors were in the rule's state at that moment. */
  matched: number;
}

const NONE = 0;
const PAINTED = 1;

/** Edges wrap. All cells update together: read from `cells`, write to `next`, swap. */
export class AutomataSim implements Simulation<AutomataRules> {
  rules!: AutomataRules;
  cells = new Uint8Array(0);
  steps = 0;
  population: number[] = [];

  private next = new Uint8Array(0);
  private rng = new Rng(1);
  /** Rules grouped by the state they apply to, in order. */
  private byState: { rule: CellRule; id: number }[][] = [];
  /** Every rule that has been active since the reset, so old changes stay explainable after edits. */
  private registry: CellRule[] = [];
  private lastRule = new Uint16Array(0);
  private lastStep = new Uint32Array(0);
  private lastFrom = new Uint8Array(0);
  private lastMatched = new Uint8Array(0);

  constructor(seed: number, rules: AutomataRules) {
    this.reset(seed, rules);
  }

  reset(seed: number, rules: AutomataRules): void {
    this.rng = new Rng(seed);
    this.registry = [];
    this.allocate(rules.width * rules.height);
    this.compile(rules);
    this.steps = 0;
    const total = rules.states.reduce((s, c) => s + c.weight, 0) || 1;
    for (let i = 0; i < this.cells.length; i++) {
      let r = this.rng.next() * total;
      let s = 0;
      while (s < rules.states.length - 1 && r >= rules.states[s]!.weight) r -= rules.states[s++]!.weight;
      this.cells[i] = s;
    }
    this.count();
  }

  setRules(rules: AutomataRules): void {
    if (rules.width !== this.rules.width || rules.height !== this.rules.height) {
      this.resizeTo(rules);
    }
    this.compile(rules);
    for (let i = 0; i < this.cells.length; i++) {
      if (this.cells[i]! >= rules.states.length) this.cells[i] = 0;
    }
    this.count();
  }

  private allocate(size: number): void {
    this.cells = new Uint8Array(size);
    this.next = new Uint8Array(size);
    this.lastRule = new Uint16Array(size);
    this.lastStep = new Uint32Array(size);
    this.lastFrom = new Uint8Array(size);
    this.lastMatched = new Uint8Array(size);
  }

  /** Repeat or crop the current pattern to fill the new size. */
  private resizeTo(rules: AutomataRules): void {
    const old = this.cells;
    const { width: w, height: h } = this.rules;
    this.allocate(rules.width * rules.height);
    for (let y = 0; y < rules.height; y++) {
      for (let x = 0; x < rules.width; x++) this.cells[y * rules.width + x] = old[(y % h) * w + (x % w)]!;
    }
  }

  private compile(rules: AutomataRules): void {
    this.rules = rules;
    if (this.registry.length > 60000) {
      this.registry = [];
      this.lastRule.fill(NONE);
    }
    this.byState = rules.states.map(() => []);
    for (const rule of rules.rules) {
      let id = this.registry.findIndex((r) => sameRule(r, rule));
      if (id < 0) id = this.registry.push(structuredCopy(rule)) - 1;
      this.byState[rule.from]?.push({ rule, id: id + 2 });
    }
  }

  step(): void {
    const { cells, next, byState, rng } = this;
    const { width: w, height: h, neighborhood } = this.rules;
    const eight = neighborhood === 8;
    this.steps++;
    for (let y = 0; y < h; y++) {
      const up = (y === 0 ? h - 1 : y - 1) * w;
      const row = y * w;
      const down = (y === h - 1 ? 0 : y + 1) * w;
      for (let x = 0; x < w; x++) {
        const l = x === 0 ? w - 1 : x - 1;
        const r = x === w - 1 ? 0 : x + 1;
        const i = row + x;
        const state = cells[i]!;
        next[i] = state;
        const rules = byState[state]!;
        if (rules.length === 0) continue;
        // Neighbor counts packed 4 bits per state: at most 8 neighbors and 6 states fit in 24 bits.
        let counts =
          (1 << (cells[up + x]! << 2)) + (1 << (cells[down + x]! << 2)) + (1 << (cells[row + l]! << 2)) + (1 << (cells[row + r]! << 2));
        if (eight) {
          counts +=
            (1 << (cells[up + l]! << 2)) + (1 << (cells[up + r]! << 2)) + (1 << (cells[down + l]! << 2)) + (1 << (cells[down + r]! << 2));
        }
        for (let k = 0; k < rules.length; k++) {
          const { rule, id } = rules[k]!;
          const nb = rule.neighbor;
          let matched = 0;
          if (nb) {
            matched = (counts >> (nb.state << 2)) & 15;
            if (matched < nb.min || matched > nb.max) continue;
          }
          if (rule.chance < 1 && rng.next() >= rule.chance) continue;
          next[i] = rule.to;
          if (rule.to !== state) {
            this.lastRule[i] = id;
            this.lastStep[i] = this.steps;
            this.lastFrom[i] = state;
            this.lastMatched[i] = matched;
          }
          break;
        }
      }
    }
    this.cells = next;
    this.next = cells;
    this.count();
  }

  private count(): void {
    const pop = new Array<number>(this.rules.states.length).fill(0);
    for (let i = 0; i < this.cells.length; i++) pop[this.cells[i]!]!++;
    this.population = pop;
  }

  paint(x: number, y: number, state: number, radius = 0): void {
    const { width: w, height: h } = this.rules;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > radius * radius + 0.5) continue;
        const i = ((y + dy + h) % h) * w + ((x + dx + w) % w);
        if (this.cells[i] === state) continue;
        this.lastRule[i] = PAINTED;
        this.lastStep[i] = this.steps;
        this.lastFrom[i] = this.cells[i]!;
        this.cells[i] = state;
      }
    }
    this.count();
  }

  clear(state = 0): void {
    this.cells.fill(state);
    this.lastRule.fill(NONE);
    this.count();
  }

  /** Replace the whole pattern, for example from a saved specimen. */
  setCells(cells: Uint8Array): void {
    const top = this.rules.states.length;
    for (let i = 0; i < this.cells.length; i++) this.cells[i] = (cells[i] ?? 0) < top ? (cells[i] ?? 0) : 0;
    this.lastRule.fill(NONE);
    this.count();
  }

  /** Cell histories are left out, so inspecting right after a jump starts fresh. */
  snapshot() {
    return { rules: this.rules, steps: this.steps, rng: this.rng.state, cells: this.cells.slice() };
  }
  restore(s: ReturnType<AutomataSim['snapshot']>): void {
    this.setRules(s.rules);
    this.setCells(s.cells);
    this.steps = s.steps;
    this.rng.state = s.rng;
  }

  explain(x: number, y: number): CellHistory {
    const i = y * this.rules.width + x;
    const id = this.lastRule[i]!;
    return {
      rule: id >= 2 ? this.registry[id - 2]! : null,
      painted: id === PAINTED,
      step: this.lastStep[i]!,
      from: this.lastFrom[i]!,
      to: this.cells[i]!,
      matched: this.lastMatched[i]!,
    };
  }

  stats(): Record<string, number> {
    const out: Record<string, number> = { step: this.steps };
    this.population.forEach((n, s) => (out[`state${s}`] = n));
    return out;
  }
}

const structuredCopy = (r: CellRule): CellRule => ({ ...r, neighbor: r.neighbor && { ...r.neighbor } });

export function sameRule(a: CellRule, b: CellRule): boolean {
  return (
    a.from === b.from && a.to === b.to && a.chance === b.chance && !a.neighbor === !b.neighbor &&
    a.neighbor?.state === b.neighbor?.state && a.neighbor?.min === b.neighbor?.min && a.neighbor?.max === b.neighbor?.max
  );
}

const size = { width: 160, height: 100 } as const;
const when = (from: number, state: number, min: number, max: number, to: number, chance = 1): CellRule => ({
  from, neighbor: { state, min, max }, to, chance,
});

export const AUTOMATA_PRESETS: Record<string, { about: string; detail: string; make: () => AutomataRules }> = {
  'Game of Life': {
    about: 'Three neighbors make a birth. Crowds and loneliness kill.',
    detail: 'Every cell counts the live cells among its 8 neighbors. A dead cell with exactly 3 comes alive. A live cell with 0 or 1 dies of loneliness, and one with 4 or more dies of crowding. There is no chance involved: the starting pattern decides everything. Random soup burns down to still blocks, blinkers that flip back and forth, and gliders that crawl across the grid.',
    make: () => ({
      ...size,
      neighborhood: 8,
      states: [
        { name: 'dead', color: '#141c20', weight: 0.78 },
        { name: 'alive', color: '#7be0b0', weight: 0.22 },
      ],
      rules: [when(0, 1, 3, 3, 1), when(1, 1, 0, 1, 0), when(1, 1, 4, 8, 0)],
    }),
  },
  "Brian's Brain": {
    about: 'Cells fire, tire, and rest. Nothing ever holds still.',
    detail: 'An off cell turns on when exactly 2 neighbors are on. An on cell always starts dying on the next step, and a dying cell always switches off. That forced rest stops a cell from firing twice in a row, so activity can only move forward. The result is waves and gliders that collide and make more of themselves.',
    make: () => ({
      ...size,
      neighborhood: 8,
      states: [
        { name: 'off', color: '#141c20', weight: 0.9 },
        { name: 'on', color: '#f4f1d0', weight: 0.1 },
        { name: 'dying', color: '#3f7fe0', weight: 0 },
      ],
      rules: [when(0, 1, 2, 2, 1), { from: 1, to: 2, chance: 1 }, { from: 2, to: 0, chance: 1 }],
    }),
  },
  'Forest fire': {
    about: 'Trees fill in slowly until lightning finds them.',
    detail: 'Empty ground grows a tree 1% of the time. A tree catches fire if any neighbor is burning, or from lightning, which has a 0.01% chance per tree per step. Fire burns out in one step. Slow growth and fast fire keep the forest near a tipping point: most fires are small, but once trees touch all the way across, one strike can clear the grid.',
    make: () => ({
      ...size,
      neighborhood: 8,
      states: [
        { name: 'empty', color: '#1b1a18', weight: 0.7 },
        { name: 'tree', color: '#3d9a5f', weight: 0.3 },
        { name: 'fire', color: '#ff8a3d', weight: 0 },
      ],
      rules: [
        { from: 0, to: 1, chance: 0.01 },
        when(1, 2, 1, 8, 2),
        { from: 1, to: 2, chance: 0.0001 },
        { from: 2, to: 0, chance: 1 },
      ],
    }),
  },
  'Rock paper scissors': {
    about: 'Each state is eaten by the next. Look for spirals.',
    detail: 'A cell is taken over when at least 3 of its neighbors are in the state that beats it: paper covers rock, scissors cut paper, rock breaks scissors. No state can win outright, because whatever eats it is itself being chased. Fronts sweep after each other, and wherever all three meet, they wind into a spiral.',
    make: () => ({
      ...size,
      neighborhood: 8,
      states: [
        { name: 'rock', color: '#4a7fe0', weight: 1 },
        { name: 'paper', color: '#f0c85a', weight: 1 },
        { name: 'scissors', color: '#e0567a', weight: 1 },
      ],
      rules: [when(0, 1, 3, 8, 1), when(1, 2, 3, 8, 2), when(2, 0, 3, 8, 0)],
    }),
  },
};

/** Random rules over the current states. Every state gets a way in and a way out. */
export function randomRules(base: AutomataRules, rng: Rng): AutomataRules {
  const S = base.states.length;
  const max = base.neighborhood;
  const rules: CellRule[] = [];
  const shift = 1 + rng.int(S - 1);
  for (let s = 0; s < S; s++) {
    const to = (s + (S === 2 ? 1 : shift)) % S;
    const min = 1 + rng.int(max === 8 ? 3 : 2);
    rules.push(when(s, rng.chance(0.7) ? to : rng.int(S), min, Math.min(max, min + rng.int(3)), to));
    if (rng.chance(0.5)) rules.push(when(s, rng.int(S), rng.int(3), Math.min(max, 3 + rng.int(4)), rng.int(S), rng.pick([1, 1, 0.5, 0.1])));
  }
  return { ...base, rules: rules.filter((r) => r.from !== r.to) };
}
