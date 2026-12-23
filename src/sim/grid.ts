/**
 * Uniform grid over a wrapping world. Items are counting-sorted by cell, so a
 * cell's members are `order[start[c] .. start[c + 1]]`.
 *
 * Cells are at least `radius` wide, so everything within `radius` of a point is
 * in the 3x3 block around it. Worlds too small for three distinct cells per axis
 * collapse that axis to one cell, and callers use minimum-image distance.
 */
export class SpatialGrid {
  cols = 1;
  rows = 1;
  order = new Uint32Array(0);
  start = new Uint32Array(2);
  private cellOf = new Uint32Array(0);
  private fill = new Uint32Array(2);
  private width = 1;
  private height = 1;

  build(x: Float32Array, y: Float32Array, n: number, width: number, height: number, radius: number): void {
    this.width = width;
    this.height = height;
    const cols = Math.floor(width / radius);
    const rows = Math.floor(height / radius);
    this.cols = cols < 3 ? 1 : cols;
    this.rows = rows < 3 ? 1 : rows;
    const cells = this.cols * this.rows;
    if (this.order.length < n) {
      this.order = new Uint32Array(n);
      this.cellOf = new Uint32Array(n);
    }
    if (this.start.length < cells + 1) {
      this.start = new Uint32Array(cells + 1);
      this.fill = new Uint32Array(cells + 1);
    }
    const { start, fill, order, cellOf } = this;
    start.fill(0);
    for (let i = 0; i < n; i++) {
      const c = this.cellAt(x[i]!, y[i]!);
      cellOf[i] = c;
      start[c + 1]!++;
    }
    for (let c = 0; c < cells; c++) start[c + 1]! += start[c]!;
    fill.set(start);
    for (let i = 0; i < n; i++) order[fill[cellOf[i]!]!++] = i;
  }

  cellAt(x: number, y: number): number {
    const cx = Math.min(this.cols - 1, Math.floor((x / this.width) * this.cols));
    const cy = Math.min(this.rows - 1, Math.floor((y / this.height) * this.rows));
    return cy * this.cols + cx;
  }

  /** Distinct cells that can hold neighbors of anything in cell `c`. Returns how many were written. */
  block(c: number, out: Int32Array): number {
    const { cols, rows } = this;
    const cx = c % cols;
    const cy = (c / cols) | 0;
    let n = 0;
    for (let j = rows === 1 ? 0 : -1; j <= (rows === 1 ? 0 : 1); j++) {
      const ny = (cy + j + rows) % rows;
      for (let i = cols === 1 ? 0 : -1; i <= (cols === 1 ? 0 : 1); i++) {
        out[n++] = ny * cols + ((cx + i + cols) % cols);
      }
    }
    return n;
  }
}
