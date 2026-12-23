/** `vite-node scripts/ecology.ts [preset]`. Long unattended runs of each evolution preset, to check populations persist and genes move. */
import { EVOLUTION_PRESETS, EvolutionSim, defaultEvolutionRules, GENES } from '../src/sim/evolution';
const only = process.argv[2];
for (const [name, p] of Object.entries(EVOLUTION_PRESETS)) {
  if (only && only !== name) continue;
  for (const seed of [1, 2]) {
    const sim = new EvolutionSim(seed, { ...defaultEvolutionRules(), ...p.rules });
    const t = performance.now();
    for (let i = 0; i <= 20000; i++) {
      if (i % 4000 === 0) {
        const s = sim.stats();
        console.log(name.padEnd(7), seed, String(i).padStart(6), 'pop', String(s.population).padStart(4), 'food', String(s.food).padStart(4), 'eaten', String(s.eaten).padStart(5), GENES.map((g) => `${g} ${s[g]!.toFixed(1)}`).join('  '), 'size p10/p90', [0.1, 0.9].map((q) => [...sim.genes.size.slice(0, sim.n)].sort((a, b) => a - b)[Math.floor(q * sim.n)]?.toFixed(1)).join('/'));
      }
      if (name === 'Divide' && i === 4000) sim.setWall(true);
      if (name === 'Divide' && i === 16000) { console.log('   sides', JSON.stringify(sim.history.at(-1)!.sides)); sim.setWall(false); }
      sim.step();
    }
    console.log('   ', ((performance.now() - t) / 20000).toFixed(2), 'ms/step');
  }
}
