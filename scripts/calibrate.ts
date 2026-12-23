/**
 * Do correct rules pass and random rules fail? Prints both score distributions.
 * Work is sharded over worker processes: `npm run calibrate` (about a minute).
 */
import { spawn } from 'node:child_process';
import { compare, measure } from '../src/sim/fingerprint';
import { randomMatrix, type ParticleRules } from '../src/sim/particles';
import { Rng } from '../src/sim/rng';

const SHARDS = 6;
const PER_SHARD = 4;
type Scores = Record<'same' | 'near' | 'one' | 'random', number[]> & { rejected: number };

function shard(S: number, index: number): Scores {
  const out: Scores = { same: [], near: [], one: [], random: [], rejected: 0 };
  const rules = (matrix: number[]): ParticleRules => ({
    species: S, count: 240, reach: 70, friction: 0.15, force: 0.08, width: 420, height: 420, matrix,
  });
  for (let p = 0; p < PER_SHARD; p++) {
    const rng = new Rng(1000 * S + index * 100 + p);
    const m = randomMatrix(S, rng);
    const target = measure(rules(m), [1, 2, 3]);
    const score = (mm: number[], s: number) => compare(target, measure(rules(mm), [s, s + 500])).total;
    // Same screening a generated puzzle gets: it must settle the same way each time.
    if (Math.min(score(m, 11), score(m, 12), score(m, 13)) < 87) { out.rejected++; continue; }
    for (let k = 0; k < 4; k++) out.same.push(score(m, 100 + k));
    for (let k = 0; k < 4; k++) out.random.push(score(randomMatrix(S, rng), 200 + k));
    for (let k = 0; k < 2; k++) {
      const o = [...m];
      const i = rng.int(S * S);
      o[i] = m[i]! > 0 ? m[i]! - rng.range(0.4, 1) : m[i]! + rng.range(0.4, 1);
      out.one.push(score(o, 300 + k));
      const c = [...m];
      c[i] = Math.max(-1, Math.min(1, m[i]! + (k ? 0.1 : -0.1)));
      out.near.push(score(c, 400 + k));
    }
  }
  return out;
}

const [, , s, i] = process.argv;
if (s) {
  console.log(JSON.stringify(shard(Number(s), Number(i))));
} else {
  const run = (S: number, index: number) => new Promise<Scores>((done, fail) => {
    const p = spawn('npx', ['vite-node', 'scripts/calibrate.ts', String(S), String(index)]);
    let text = '';
    p.stdout.on('data', (d) => (text += d));
    p.on('close', (code) => (code ? fail(new Error(`shard failed: ${code}`)) : done(JSON.parse(text))));
  });
  for (const S of [2, 3]) {
    const parts = await Promise.all(Array.from({ length: SHARDS }, (_, k) => run(S, k)));
    console.log(`\n${S} species (${parts.reduce((a, r) => a + r.rejected, 0)} of ${SHARDS * PER_SHARD} rule sets rejected as inconsistent)`);
    for (const key of ['same', 'near', 'one', 'random'] as const) {
      const v = parts.flatMap((r) => r[key]).sort((a, b) => a - b);
      const q = (p: number) => v[Math.min(v.length - 1, Math.floor(p * v.length))]!.toFixed(0).padStart(3);
      const pass = (t: number) => ((100 * v.filter((x) => x >= t).length) / v.length).toFixed(0).padStart(3) + '%';
      console.log(`${key.padEnd(7)} n=${String(v.length).padEnd(3)} min ${q(0)}  p5 ${q(0.05)}  med ${q(0.5)}  p95 ${q(0.95)}  max ${q(1)}  | pass at 75: ${pass(75)}  80: ${pass(80)}  85: ${pass(85)}  90: ${pass(90)}`);
    }
  }
}
