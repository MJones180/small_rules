/**
 * A neural network small enough to draw. Eight senses feed six hidden cells,
 * which feed two outputs: how to turn and how hard to push. Every connection
 * has a strength, and those strengths are the genome.
 */
export const SENSES = 8;
export const HIDDEN = 6;
export const OUTPUTS = 2;
export const BRAIN_GENES = (SENSES + 1) * HIDDEN + (HIDDEN + 1) * OUTPUTS;

export const SENSE_NAMES = ['wall far left', 'wall left', 'wall ahead', 'wall right', 'wall far right', 'food to the side', 'food ahead', 'distance to food'];

/** Activity of the hidden cells after the last call, for drawing. */
export const hidden = new Float32Array(HIDDEN);

/** Turn from -1 to 1 and push from 0 to 1. Each cell adds up its weighted inputs and squashes the total. */
export function think(genes: Float32Array, at: number, senses: Float32Array, from: number): [turn: number, push: number] {
  for (let h = 0; h < HIDDEN; h++) {
    let sum = genes[at++]!; // the cell's own leaning, whatever it senses
    for (let s = 0; s < SENSES; s++) sum += genes[at++]! * senses[from + s]!;
    hidden[h] = Math.tanh(sum);
  }
  let turn = genes[at++]!;
  for (let h = 0; h < HIDDEN; h++) turn += genes[at++]! * hidden[h]!;
  let push = genes[at++]!;
  for (let h = 0; h < HIDDEN; h++) push += genes[at++]! * hidden[h]!;
  return [Math.tanh(turn), (Math.tanh(push) + 1) / 2];
}
