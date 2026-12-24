/** Which stretch of each source file to show: from the line containing `from` up to and including the one containing `to`. */
export const SNIPPETS = {
  force: { file: 'src/sim/particles.ts', from: '/** Force on a particle toward its neighbor', to: '\n}' },
  particleStep: { file: 'src/sim/particles.ts', from: 'for (let k = from; k < to; k++) {', to: 'vy[i] = vy[i]! * keep + fy * force;' },
  automataStep: { file: 'src/sim/automata.ts', from: '// Neighbor counts packed', to: 'next[i] = rule.to;' },
  cost: { file: 'src/sim/evolution.ts', from: '// Costs: living scales', to: 'energy[i]! -= rules.hardship' },
  birth: { file: 'src/sim/evolution.ts', from: 'if (energy[i]! > genes.birth[i]!', to: 'this.births++;' },
  fitness: { file: 'src/sim/genetics.ts', from: '/** Score from 0 to 100.', to: '\n}' },
  select: { file: 'src/sim/genetics.ts', from: '/** Pick one parent.', to: '\n}' },
  breed: { file: 'src/sim/genetics.ts', from: 'const second = a !== b', to: 'child[at] = gene;' },
  crawl: { file: 'src/sim/slime.ts', from: '// Keep going if ahead smells best', to: 'else a += left > right' },
  spring: { file: 'src/sim/creatures.ts', from: 'const want = rest[i]!', to: 'vy[b]! -= f * uy;' },
  inherit: { file: 'src/sim/creatures.ts', from: '// Joints and muscles are inherited whole', to: 'next[c * CREATURE_GENES + g] = v;' },
  flock: { file: 'src/sim/flock.ts', from: '// 1. Keep your distance.', to: 'midY += dy;' },
  steer: { file: 'src/sim/flock.ts', from: 'let ax = separate * pushX', to: 'ay += align *' },
  pull: { file: 'src/sim/gravity.ts', from: '// Pull falls with the square', to: 'ay[j]! -= f' },
  orbit: { file: 'src/sim/orbit.ts', from: '// The energy of motion minus', to: 'const half =' },
  burn: { file: 'src/sim/gravity.ts', from: '/** Fire an engine', to: '\n  }' },
  join: { file: 'src/sim/gravity.ts', from: 'const share = mass[j]! / total;', to: 'mass[j] = 0;' },
  infect: { file: 'src/sim/epidemic.ts', from: 'if (state[j] !== HEALTHY || Math.hypot', to: 'this.passed[i]!++;' },
  fall: { file: 'src/sim/sand.ts', from: '/** Straight down if possible', to: '\n  }' },
  heat: { file: 'src/sim/sand.ts', from: '/** What fire and lava do', to: 'return fuel;' },
  ruleStep: { file: 'src/sim/rulebook.ts', from: '/** Which of the eighteen entries', to: 'this.steps++;' },
  taste: { file: 'src/sim/recipe.ts', from: 'export function compareTaste', to: '\n}' },
  lampStep: { file: 'src/sim/lamps.ts', from: '/** One generation of the Game of Life', to: 'return near;' },
  react: { file: 'src/sim/chemistry.ts', from: '// How much more there is', to: 'nextV[row + x] =' },
  growth: { file: 'src/sim/lenia.ts', from: '/** Growth between', to: 'Math.exp(4 - 1 /' },
  think: { file: 'src/sim/brain.ts', from: '/** Turn from -1 to 1', to: '\n}' },
  goals: { file: 'src/sim/universe.ts', from: 'export const GOAL_SCORE', to: '\n};' },
  novelty: { file: 'src/sim/universe.ts', from: 'const known = [...this.archive', to: 'u.score = 100' },
  species: { file: 'src/sim/evolution.ts', from: '/** How different two genomes are', to: '\n}' },
  compare: { file: 'src/sim/fingerprint.ts', from: 'export function compare(', to: '\n}' },
  rng: { file: 'src/sim/rng.ts', from: '/** Uniform in [0, 1). */', to: '\n  }' },
  loop: { file: 'src/app.ts', from: '/** Fixed timestep:', to: 'this.mode.render();' },
} as const;
export type SnippetId = keyof typeof SNIPPETS;

export function cutSource(source: string, id: SnippetId): string {
  const { from, to } = SNIPPETS[id];
  const at = source.indexOf(from);
  const end = source.indexOf(to, at);
  if (at < 0 || end < 0) throw new Error(`Snippet ${id} no longer matches its source`);
  const start = source.lastIndexOf('\n', at) + 1;
  const stop = source.indexOf('\n', end + to.length);
  const lines = source.slice(start, stop < 0 ? undefined : stop).split('\n');
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length));
  // Type-checker marks mean nothing to a reader.
  return lines.map((l) => l.slice(indent).replace(/(?<=[\])\w])!(?!=)/g, '')).join('\n');
}
