import type { Dish } from './dish';
import { h } from './dom';

/** The dishes on show as one image, side by side, at the size they are drawn. */
export async function takePicture(dishes: Dish[]): Promise<Blob> {
  const all = dishes.map((d) => d.canvas);
  const gap = all.length > 1 ? Math.round(all[0]!.width * 0.02) : 0;
  const out = h('canvas', { width: all.reduce((w, c) => w + c.width + gap, -gap), height: Math.max(...all.map((c) => c.height)) });
  const ctx = out.getContext('2d')!;
  let x = 0;
  for (const c of all) {
    ctx.drawImage(c, x, 0);
    x += c.width + gap;
  }
  return new Promise((done, fail) => out.toBlob((b) => (b ? done(b) : fail(new Error('no picture'))), 'image/png'));
}
