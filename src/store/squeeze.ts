/**
 * Squeezes a grid of cells into as few bytes as it can, for links. Each cell is
 * guessed from the one to its left and the one above, and only surprises cost
 * space: an adaptive arithmetic coder. The first two bytes are a checksum.
 */
const FIRST = 2048; // an even guess, out of 4096
const guesses = (bits: number): Uint16Array => new Uint16Array(1 << (3 * bits)).fill(FIRST << 4);
const place = (cells: Uint8Array, i: number, width: number, bits: number): number => (((i % width ? cells[i - 1]! : 0) << bits) | (i >= width ? cells[i - width]! : 0)) << bits;
/** Where to cut the range, given the chance of a 1. */
const cut = (lo: number, hi: number, p: number): number => lo + Math.floor(((hi - lo) * Math.min(4095, Math.max(1, p >> 4))) / 4096);
const learn = (odds: Uint16Array, at: number, bit: number): void => {
  odds[at]! += bit ? (65535 - odds[at]!) >> 4 : -(odds[at]! >> 4);
};
const checksum = (cells: Uint8Array): number => cells.reduce((sum, c) => (sum * 31 + c + 1) % 65521, 7);

export function squeeze(cells: Uint8Array, width: number, bits: number): Uint8Array {
  const sum = checksum(cells);
  const out = [sum >> 8, sum & 255];
  const odds = guesses(bits);
  let [lo, hi] = [0, 0xffffffff];
  for (let i = 0; i < cells.length; i++) {
    const from = place(cells, i, width, bits);
    let node = 1;
    for (let b = bits - 1; b >= 0; b--) {
      const bit = (cells[i]! >> b) & 1;
      const mid = cut(lo, hi, odds[from + node]!);
      if (bit) hi = mid;
      else lo = mid + 1;
      learn(odds, from + node, bit);
      node = node * 2 + bit;
      while (lo >>> 24 === hi >>> 24) {
        out.push(hi >>> 24);
        lo = (lo << 8) >>> 0;
        hi = ((hi << 8) | 255) >>> 0;
      }
    }
  }
  // Enough of a number inside the final range. Missing bytes read as zero.
  out.push((lo >>> 24) + 1);
  return Uint8Array.from(out);
}

/** Returns null if the bytes are damaged. */
export function unsqueeze(bytes: Uint8Array, size: number, width: number, bits: number): Uint8Array | null {
  const cells = new Uint8Array(size);
  const odds = guesses(bits);
  let at = 2;
  const next = (): number => bytes[at++] ?? 0;
  let [lo, hi, x] = [0, 0xffffffff, 0];
  for (let k = 0; k < 4; k++) x = ((x << 8) | next()) >>> 0;
  for (let i = 0; i < size; i++) {
    const from = place(cells, i, width, bits);
    let node = 1;
    for (let b = 0; b < bits; b++) {
      const mid = cut(lo, hi, odds[from + node]!);
      const bit = x <= mid ? 1 : 0;
      if (bit) hi = mid;
      else lo = mid + 1;
      learn(odds, from + node, bit);
      node = node * 2 + bit;
      while (lo >>> 24 === hi >>> 24) {
        lo = (lo << 8) >>> 0;
        hi = ((hi << 8) | 255) >>> 0;
        x = ((x << 8) | next()) >>> 0;
      }
    }
    cells[i] = node - (1 << bits);
  }
  return checksum(cells) === bytes[0]! * 256 + bytes[1]! ? cells : null;
}
