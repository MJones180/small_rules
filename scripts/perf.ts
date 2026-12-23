/** Milliseconds per step for the heaviest supported dishes. */
import { measure } from '../src/sim/fingerprint';
import { ParticleSim, chaseMatrix, defaultParticleRules } from '../src/sim/particles';
for (const [count, width, height] of [[600, 680, 420], [2000, 960, 600], [2000, 680, 420]] as const) {
  const sim = new ParticleSim(1, { ...defaultParticleRules(), count, width, height });
  for (let i = 0; i < 300; i++) sim.step();
  const t = performance.now();
  for (let i = 0; i < 200; i++) sim.step();
  console.log(count, `${width}x${height}`, ((performance.now() - t) / 200).toFixed(2), 'ms/step');
}
const t = performance.now();
measure({ species: 3, count: 240, reach: 70, friction: 0.15, force: 0.08, width: 420, height: 420, matrix: chaseMatrix(3) }, [1, 2]);
console.log('assay of two dishes', (performance.now() - t).toFixed(0), 'ms');
