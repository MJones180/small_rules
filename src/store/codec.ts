import { AUTOMATA_LIMITS, type AutomataRules, type CellRule } from '../sim/automata';
import { CHEMISTRY_LIMITS, type ChemistryRules } from '../sim/chemistry';
import { BODY_SPAN, BODY_TALL, CREATURE_LIMITS, JOINTS, LINKS, type CreatureBody, type CreatureRules } from '../sim/creatures';
import { EPIDEMIC_LIMITS, type EpidemicRules } from '../sim/epidemic';
import { FLOCK_LIMITS, type FlockRules } from '../sim/flock';
import { GRAVITY_LIMITS, SCENES, type GravityRules } from '../sim/gravity';
import { MATERIALS, SAND_LIMITS, SAND_SCENES, type SandRules } from '../sim/sand';
import { SLIME_LIMITS, type SlimeRules } from '../sim/slime';
import { EVOLUTION_LIMITS, type EvolutionRules } from '../sim/evolution';
import { GENETICS_LIMITS, type GeneticsRules } from '../sim/genetics';
import type { Puzzle } from '../sim/puzzle';
import { LENIA_LIMITS, type LeniaRules } from '../sim/lenia';
import { PARTICLE_LIMITS, type ParticleRules } from '../sim/particles';
import { checkLook, type Looks } from './look';
import { squeeze, unsqueeze } from './squeeze';

/** Anything that can be saved or shared. Pure data: links never carry code. */
export type Specimen = { name: string; seed: number } & (
  | { mode: 'particles'; rules: ParticleRules; look?: Looks['particles'] }
  | { mode: 'automata'; rules: AutomataRules; cells?: string; look?: Looks['automata'] }
  | { mode: 'evolution'; rules: EvolutionRules; look?: Looks['evolution'] }
  | { mode: 'genetics'; rules: GeneticsRules; look?: Looks['genetics'] }
  | { mode: 'chemistry'; rules: ChemistryRules; look?: Looks['chemistry'] }
  | { mode: 'slime'; rules: SlimeRules; look?: Looks['slime'] }
  | { mode: 'creatures'; rules: CreatureRules; look?: Looks['creatures'] }
  | { mode: 'sand'; rules: SandRules; cells?: string; look?: Looks['sand'] }
  | { mode: 'epidemic'; rules: EpidemicRules; look?: Looks['epidemic'] }
  | { mode: 'flock'; rules: FlockRules; look?: Looks['flock'] }
  | { mode: 'gravity'; rules: GravityRules; look?: Looks['gravity'] }
  | { mode: 'lenia'; rules: LeniaRules; look?: Looks['lenia'] }
);
export type LabMode = Specimen['mode'];

/** The longest link that will be read. Older links could be this long. */
export const MAX_LINK = 16000;
/** The longest that will be made. Chat apps start to cut links off beyond this. */
export const LONGEST = 5000;
/** Bits per cell in a drawing. */
const DEPTH = { sand: 4, automata: 3 } as const;
export const MAX_NAME = 60;

export class Invalid extends Error {}
type Dict = Record<string, unknown>;

export const dict = (v: unknown): Dict => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Invalid('expected an object');
  return v as Dict;
};
export const num = (v: unknown, [lo, hi]: readonly [number, number], whole = false): number => {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Invalid('expected a number');
  const c = Math.min(hi, Math.max(lo, v));
  return whole ? Math.round(c) : c;
};
export const list = (v: unknown, [lo, hi]: readonly [number, number]): unknown[] => {
  if (!Array.isArray(v) || v.length < lo || v.length > hi) throw new Invalid('unexpected list length');
  return v;
};
export const text = (v: unknown, max: number): string => {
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
    // Links from before hunters existed do not mention them.
    hunters: v.hunters === undefined ? 0 : num(v.hunters, L.hunters, true),
    width: num(v.width, L.width, true),
    height: num(v.height, L.height, true),
  };
}

export const oneOf = <T extends string>(x: unknown, options: readonly T[]): T => {
  const hit = options.find((o) => o === x);
  if (!hit) throw new Invalid('unknown option');
  return hit;
};

export function checkChemistry(input: unknown): ChemistryRules {
  const v = dict(input);
  const L = CHEMISTRY_LIMITS;
  return {
    feed: num(v.feed, L.feed), kill: num(v.kill, L.kill), spreadU: num(v.spreadU, L.spreadU), spreadV: num(v.spreadV, L.spreadV),
    drops: num(v.drops, L.drops, true), width: num(v.width, L.width, true), height: num(v.height, L.height, true),
  };
}

export function checkLenia(input: unknown): LeniaRules {
  const v = dict(input);
  const L = LENIA_LIMITS;
  return {
    radius: num(v.radius, L.radius, true), center: num(v.center, L.center), tolerance: num(v.tolerance, L.tolerance), pace: num(v.pace, L.pace, true),
    start: oneOf(v.start, ['gliders', 'soup']), count: num(v.count, L.count, true), width: num(v.width, L.width, true), height: num(v.height, L.height, true),
  };
}

export function checkSlime(input: unknown): SlimeRules {
  const v = dict(input);
  const L = SLIME_LIMITS;
  return {
    crawlers: num(v.crawlers, L.crawlers, true), spread: num(v.spread, L.spread), reach: num(v.reach, L.reach), turn: num(v.turn, L.turn), speed: num(v.speed, L.speed), fade: num(v.fade, L.fade),
    start: oneOf(v.start, ['scatter', 'disc']), food: num(v.food, L.food, true), width: num(v.width, L.width, true), height: num(v.height, L.height, true),
  };
}

export function checkSand(input: unknown): SandRules {
  const v = dict(input);
  const L = SAND_LIMITS;
  return { scene: oneOf(v.scene, SAND_SCENES), wind: num(v.wind, L.wind), rain: num(v.rain, L.rain), burn: num(v.burn, L.burn), growth: num(v.growth, L.growth), width: num(v.width, L.width, true), height: num(v.height, L.height, true) };
}

export function checkEpidemic(input: unknown): EpidemicRules {
  const v = dict(input);
  const L = EPIDEMIC_LIMITS;
  return {
    people: num(v.people, L.people, true), catching: num(v.catching, L.catching), range: num(v.range, L.range), ill: num(v.ill, L.ill), immunity: num(v.immunity, L.immunity),
    vaccinated: num(v.vaccinated, L.vaccinated), home: num(v.home, L.home), isolate: num(v.isolate, L.isolate), towns: num(v.towns, L.towns, true), travel: num(v.travel, L.travel),
    first: num(v.first, L.first, true), width: num(v.width, L.width, true), height: num(v.height, L.height, true),
  };
}

export function checkFlock(input: unknown): FlockRules {
  const v = dict(input);
  const L = FLOCK_LIMITS;
  return {
    count: num(v.count, L.count, true), sight: num(v.sight, L.sight), space: num(v.space, L.space), separate: num(v.separate, L.separate), align: num(v.align, L.align), cohere: num(v.cohere, L.cohere),
    noise: num(v.noise, L.noise), speed: num(v.speed, L.speed), hawks: num(v.hawks, L.hawks, true), width: num(v.width, L.width, true), height: num(v.height, L.height, true),
  };
}

export function checkGravity(input: unknown): GravityRules {
  const v = dict(input);
  const L = GRAVITY_LIMITS;
  return {
    scene: oneOf(v.scene, SCENES), count: num(v.count, L.count, true), pull: num(v.pull, L.pull), fade: num(v.fade, L.fade), spin: num(v.spin, L.spin), gas: num(v.gas, L.gas),
    merge: v.merge === true, width: num(v.width, L.width, true), height: num(v.height, L.height, true),
  };
}

export function checkCreatures(input: unknown): CreatureRules {
  const v = dict(input);
  const L = CREATURE_LIMITS;
  return {
    population: num(v.population, L.population, true), mutation: num(v.mutation, L.mutation), elite: num(v.elite, L.elite, true), gravity: num(v.gravity, L.gravity),
    hills: num(v.hills, L.hills), life: num(v.life, L.life, true), goal: oneOf(v.goal, ['far', 'high']),
    // Links from before bodies could be drawn do not mention them.
    body: v.body === undefined || v.body === null ? null : checkBody(v.body), keepBody: v.keepBody !== false,
  };
}
function checkBody(input: unknown): CreatureBody {
  const v = dict(input);
  return {
    joints: list(v.joints, [JOINTS, JOINTS]).map((j) => {
      const [x, y, grip] = list(j, [3, 3]);
      return [num(x, [-BODY_SPAN, BODY_SPAN]), num(y, [0, BODY_TALL]), num(grip, [0, 1])];
    }),
    links: [...new Set(list(v.links, [0, LINKS.length]).map((k) => num(k, [0, LINKS.length - 1], true)))].sort((a, b) => a - b),
  };
}

export function checkGenetics(input: unknown): GeneticsRules {
  const v = dict(input);
  const L = GENETICS_LIMITS;
  const width = num(v.width, L.width, true);
  const height = num(v.height, L.height, true);
  const point = (x: unknown) => {
    const p = dict(x);
    return { x: num(p.x, [10, width - 10]), y: num(p.y, [10, height - 10]) };
  };
  return {
    population: num(v.population, L.population, true),
    genes: num(v.genes, L.genes, true),
    mutation: num(v.mutation, L.mutation),
    selection: oneOf(v.selection, ['tournament', 'roulette', 'top']),
    crossover: oneOf(v.crossover, ['cut', 'mix', 'clone']),
    elite: num(v.elite, L.elite, true),
    yardstick: oneOf(v.yardstick, ['straight', 'path']),
    mind: v.mind === undefined ? 'list' : oneOf(v.mind, ['list', 'brain']),
    shuffle: v.shuffle === true,
    walls: list(v.walls, L.walls).map((x) => {
      const w = dict(x);
      return { x: num(w.x, [0, width]), y: num(w.y, [0, height]), w: num(w.w, [1, width]), h: num(w.h, [1, height]) };
    }),
    start: point(v.start),
    food: point(v.food),
    width,
    height,
  };
}

/** Throws if the input is not a specimen. Out-of-range numbers are clamped. */
export function checkSpecimen(input: unknown): Specimen {
  const v = dict(input);
  const base = { name: text(v.name, MAX_NAME) || 'Unnamed dish', seed: num(v.seed, [0, 0xffffffff], true) };
  const look = <K extends keyof Looks>(mode: K) => (v.look === undefined ? {} : { look: checkLook(mode, v.look) });
  switch (v.mode) {
    case 'particles':
      return { ...base, mode: 'particles', rules: checkParticles(v.rules), ...look('particles') };
    case 'evolution':
      return { ...base, mode: 'evolution', rules: checkEvolution(v.rules), ...look('evolution') };
    case 'chemistry':
      return { ...base, mode: 'chemistry', rules: checkChemistry(v.rules), ...look('chemistry') };
    case 'lenia':
      return { ...base, mode: 'lenia', rules: checkLenia(v.rules), ...look('lenia') };
    case 'epidemic':
      return { ...base, mode: 'epidemic', rules: checkEpidemic(v.rules), ...look('epidemic') };
    case 'flock':
      return { ...base, mode: 'flock', rules: checkFlock(v.rules), ...look('flock') };
    case 'gravity':
      return { ...base, mode: 'gravity', rules: checkGravity(v.rules), ...look('gravity') };
    case 'sand': {
      const rules = checkSand(v.rules);
      const out: Specimen = { ...base, mode: 'sand', rules, ...look('sand') };
      if (typeof v.cells === 'string' && unpackCells(v.cells, rules.width * rules.height, 4)?.every((c) => c < MATERIALS.length)) out.cells = v.cells;
      return out;
    }
    case 'slime':
      return { ...base, mode: 'slime', rules: checkSlime(v.rules), ...look('slime') };
    case 'creatures':
      return { ...base, mode: 'creatures', rules: checkCreatures(v.rules), ...look('creatures') };
    case 'genetics':
      return { ...base, mode: 'genetics', rules: checkGenetics(v.rules), ...look('genetics') };
    case 'automata': {
      const rules = checkAutomata(v.rules);
      const out: Specimen = { ...base, mode: 'automata', rules, ...look('automata') };
      if (typeof v.cells === 'string' && unpackCells(v.cells, rules.width * rules.height)) out.cells = v.cells;
      return out;
    }
    default:
      throw new Invalid('unknown mode');
  }
}

export const toUrl = (s: string) => s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromUrl = (s: string) => s.replace(/-/g, '+').replace(/_/g, '/');

export function encodeSpecimen(s: Specimen): string {
  const bytes = new TextEncoder().encode(JSON.stringify(s));
  return toUrl(btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')));
}

/** The part of a link after the #. A painted picture that is too detailed for a link is left out, and `trimmed` says so. */
export function linkFor(s: Specimen): { hash: string; trimmed: boolean } {
  // Saved dishes also carry a thumbnail, which must stay out. Checking keeps only what belongs.
  const { cells, ...rest } = checkSpecimen(s) as Specimen & { cells?: string };
  const hash = `s=${encodeSpecimen(rest as Specimen)}`;
  if (!cells || (s.mode !== 'sand' && s.mode !== 'automata')) return { hash, trimmed: false };
  const { width, height } = s.rules;
  const drawing = squeeze(unpackCells(cells, width * height, DEPTH[s.mode])!, width, DEPTH[s.mode]);
  const full = `${hash}.${toUrl(btoa(String.fromCharCode(...drawing)))}`;
  return full.length > LONGEST ? { hash, trimmed: true } : { hash: full, trimmed: false };
}

/** Returns null for anything malformed, oversized, or out of bounds. */
export function decodeSpecimen(code: string): Specimen | null {
  if (code.length > MAX_LINK) return null;
  try {
    // A drawing, if there is one, follows a dot.
    const [words, drawing] = code.split('.').map((part) => Uint8Array.from(atob(fromUrl(part)), (c) => c.charCodeAt(0)));
    const s = checkSpecimen(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(words)));
    if (!drawing || (s.mode !== 'sand' && s.mode !== 'automata')) return s;
    const { width, height } = s.rules;
    const cells = unsqueeze(drawing, width * height, width, DEPTH[s.mode]);
    return cells && checkSpecimen({ ...s, cells: packCells(cells, DEPTH[s.mode]) });
  } catch {
    return null;
  }
}

/** Run-length encoding, one byte per run: `bits` for the state and the rest for the length. */
export function packCells(cells: Uint8Array, bits = 3): string {
  const longest = 1 << (8 - bits);
  let out = '';
  for (let i = 0; i < cells.length; ) {
    let run = 1;
    while (run < longest && cells[i + run] === cells[i]) run++;
    out += String.fromCharCode((cells[i]! << (8 - bits)) | (run - 1));
    i += run;
  }
  return toUrl(btoa(out));
}

export function unpackCells(code: string, size: number, bits = 3): Uint8Array | null {
  try {
    const raw = atob(fromUrl(code));
    const cells = new Uint8Array(size);
    let at = 0;
    for (let i = 0; i < raw.length; i++) {
      const byte = raw.charCodeAt(i);
      const run = (byte & ((1 << (8 - bits)) - 1)) + 1;
      if (at + run > size) return null;
      cells.fill(byte >> (8 - bits), at, at + run);
      at += run;
    }
    return at === size ? cells : null;
  } catch {
    return null;
  }
}

/** A puzzle someone made. The title is theirs, so treat it as text only. */
export function encodePuzzle(p: Puzzle, title: string): string {
  const bytes = new TextEncoder().encode(JSON.stringify([p.species, p.matrix.map((v) => Math.round(v * 10)), p.hidden, p.seed, title]));
  // Shuffled just enough that the answer cannot be read off the link by accident.
  return toUrl(btoa(Array.from(bytes, (b, i) => String.fromCharCode(b ^ ((i * 37 + 90) & 255))).join('')));
}

export function decodePuzzle(code: string): (Puzzle & { title: string }) | null {
  if (code.length > 1000) return null;
  try {
    const bytes = Uint8Array.from(atob(fromUrl(code)), (c, i) => c.charCodeAt(0) ^ ((i * 37 + 90) & 255));
    const [species, matrix, hidden, seed, title] = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown[];
    const S = num(species, [2, 3], true);
    if (!Array.isArray(matrix) || matrix.length !== S * S || !Array.isArray(hidden) || hidden.length < 1 || hidden.length > S * S) return null;
    const cells = [...new Set(hidden.map((i) => num(i, [0, S * S - 1], true)))].sort((a, b) => a - b);
    return { species: S, matrix: matrix.map((v) => num(v, [-10, 10], true) / 10), hidden: cells, seed: num(seed, [1, 99999], true), title: text(title, 40) };
  } catch {
    return null;
  }
}
