import { AUTOMATA_LIMITS, type AutomataRules, type CellRule } from '../sim/automata';
import { EVOLUTION_LIMITS, type EvolutionRules } from '../sim/evolution';
import { PARTICLE_LIMITS, type ParticleRules } from '../sim/particles';

/** Anything that can be saved or shared. Pure data: links never carry code. */
export type Specimen = { name: string; seed: number } & (
  | { mode: 'particles'; rules: ParticleRules }
  | { mode: 'automata'; rules: AutomataRules; cells?: string }
  | { mode: 'evolution'; rules: EvolutionRules }
);
export type LabMode = Specimen['mode'];

export const MAX_LINK = 16000;
export const MAX_NAME = 60;

class Invalid extends Error {}
type Dict = Record<string, unknown>;

const dict = (v: unknown): Dict => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Invalid('expected an object');
  return v as Dict;
};
const num = (v: unknown, [lo, hi]: readonly [number, number], whole = false): number => {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Invalid('expected a number');
  const c = Math.min(hi, Math.max(lo, v));
  return whole ? Math.round(c) : c;
};
const list = (v: unknown, [lo, hi]: readonly [number, number]): unknown[] => {
  if (!Array.isArray(v) || v.length < lo || v.length > hi) throw new Invalid('unexpected list length');
  return v;
};
const text = (v: unknown, max: number): string => {
  if (typeof v !== 'string') throw new Invalid('expected text');
  // Control characters have no place in a name.
  return v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
};

export function checkParticles(input: unknown): ParticleRules {
  const v = dict(input);
  const L = PARTICLE_LIMITS;
  const species = num(v.species, L.species, true);
  return {
    species,
    count: num(v.count, L.count, true),
    reach: num(v.reach, L.reach),
    friction: num(v.friction, L.friction),
    force: num(v.force, L.force),
    width: num(v.width, L.width, true),
    height: num(v.height, L.height, true),
    matrix: list(v.matrix, [species * species, species * species]).map((x) => num(x, [-1, 1])),
  };
}

export function checkAutomata(input: unknown): AutomataRules {
  const v = dict(input);
  const L = AUTOMATA_LIMITS;
  const neighborhood = v.neighborhood === 4 ? 4 : 8;
  const states = list(v.states, L.states).map((s) => {
    const d = dict(s);
    if (typeof d.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(d.color)) throw new Invalid('expected a color');
    return { name: text(d.name, 20) || 'state', color: d.color, weight: num(d.weight, [0, 1]) };
  });
  const state = (x: unknown) => {
    const n = num(x, [0, 1000], true);
    if (n >= states.length) throw new Invalid('rule names a missing state');
    return n;
  };
  const rules = list(v.rules, L.rules).map((r): CellRule => {
    const d = dict(r);
    const rule: CellRule = { from: state(d.from), to: state(d.to), chance: num(d.chance, [0, 1]) };
    if (d.neighbor !== undefined) {
      const n = dict(d.neighbor);
      const min = num(n.min, [0, neighborhood], true);
      rule.neighbor = { state: state(n.state), min, max: num(n.max, [min, neighborhood], true) };
    }
    return rule;
  });
  return { states, rules, neighborhood, width: num(v.width, L.width, true), height: num(v.height, L.height, true) };
}

export function checkEvolution(input: unknown): EvolutionRules {
  const v = dict(input);
  const L = EVOLUTION_LIMITS;
  return {
    food: num(v.food, L.food),
    foodEnergy: num(v.foodEnergy, L.foodEnergy),
    mutation: num(v.mutation, L.mutation),
    hardship: num(v.hardship, L.hardship),
    slope: num(v.slope, L.slope),
    founders: num(v.founders, L.founders, true),
    width: num(v.width, L.width, true),
    height: num(v.height, L.height, true),
  };
}

/** Throws if the input is not a specimen. Out-of-range numbers are clamped. */
export function checkSpecimen(input: unknown): Specimen {
  const v = dict(input);
  const base = { name: text(v.name, MAX_NAME) || 'Unnamed specimen', seed: num(v.seed, [0, 0xffffffff], true) };
  switch (v.mode) {
    case 'particles':
      return { ...base, mode: 'particles', rules: checkParticles(v.rules) };
    case 'evolution':
      return { ...base, mode: 'evolution', rules: checkEvolution(v.rules) };
    case 'automata': {
      const rules = checkAutomata(v.rules);
      const out: Specimen = { ...base, mode: 'automata', rules };
      if (typeof v.cells === 'string' && unpackCells(v.cells, rules.width * rules.height)) out.cells = v.cells;
      return out;
    }
    default:
      throw new Invalid('unknown mode');
  }
}

const toUrl = (s: string) => s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromUrl = (s: string) => s.replace(/-/g, '+').replace(/_/g, '/');

export function encodeSpecimen(s: Specimen): string {
  const bytes = new TextEncoder().encode(JSON.stringify(s));
  return toUrl(btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')));
}

/** Returns null for anything malformed, oversized, or out of bounds. */
export function decodeSpecimen(code: string): Specimen | null {
  if (code.length > MAX_LINK) return null;
  try {
    const bytes = Uint8Array.from(atob(fromUrl(code)), (c) => c.charCodeAt(0));
    return checkSpecimen(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  } catch {
    return null;
  }
}

/** Run-length encoding: 3 bits of state, 5 bits of run length. */
export function packCells(cells: Uint8Array): string {
  let out = '';
  for (let i = 0; i < cells.length; ) {
    let run = 1;
    while (run < 32 && cells[i + run] === cells[i]) run++;
    out += String.fromCharCode((cells[i]! << 5) | (run - 1));
    i += run;
  }
  return toUrl(btoa(out));
}

export function unpackCells(code: string, size: number): Uint8Array | null {
  try {
    const raw = atob(fromUrl(code));
    const cells = new Uint8Array(size);
    let at = 0;
    for (let i = 0; i < raw.length; i++) {
      const byte = raw.charCodeAt(i);
      const run = (byte & 31) + 1;
      if (at + run > size) return null;
      cells.fill(byte >> 5, at, at + run);
      at += run;
    }
    return at === size ? cells : null;
  } catch {
    return null;
  }
}
