import type { Dish } from './dish';
import { h, inkOn } from './dom';

const FPS = 30;
const SECONDS = 6;
const BLEND = 1; // second of overlap that hides the seam

/**
 * Record a short clip that loops without a jump. The first second is held back,
 * then faded over the last one, so the final frame leads straight into the first.
 */
export async function recordClip(dishes: () => Dish[], onProgress: (left: number) => void): Promise<{ blob: Blob; type: string }> {
  const type = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error('unsupported');
  const first = dishes();
  const gap = first.length > 1 ? 16 : 0;
  const [cw, ch] = [first[0]!.canvas.width, first[0]!.canvas.height];
  const k = Math.min(1, 1280 / (cw * first.length + gap));
  // Video encoders want even dimensions.
  const even = (v: number) => Math.max(2, Math.round((v * k) / 2) * 2);
  const out = h('canvas', { width: even(cw * first.length + gap), height: even(ch) });
  const ctx = out.getContext('2d', { alpha: false })!;
  const draw = () => {
    const now = dishes();
    if (now.length !== first.length) return;
    now.forEach((d, i) => ctx.drawImage(d.canvas, i * (out.width + gap * k) / now.length, 0, (out.width - gap * k * (now.length - 1)) / now.length, out.height));
  };
  ctx.fillStyle = inkOn('#ffffff');
  ctx.fillRect(0, 0, out.width, out.height);
  const held: HTMLCanvasElement[] = [];
  const recorder = new MediaRecorder(out.captureStream(FPS), { mimeType: type, videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((done, fail) => {
    recorder.onstop = () => done();
    recorder.onerror = () => fail(new Error('recording failed'));
  });

  const start = performance.now();
  let frame = -1;
  await new Promise<void>((done) => {
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      const f = Math.floor(t * FPS);
      if (f !== frame) {
        frame = f;
        draw();
        if (t < BLEND) {
          const copy = h('canvas', { width: out.width, height: out.height });
          copy.getContext('2d')!.drawImage(out, 0, 0);
          held.push(copy);
        } else {
          const into = t - SECONDS; // seconds into the closing blend
          if (into > 0) {
            ctx.globalAlpha = Math.min(1, into / BLEND);
            ctx.drawImage(held[Math.min(held.length - 1, Math.floor((into / BLEND) * held.length))]!, 0, 0);
            ctx.globalAlpha = 1;
          }
          if (recorder.state === 'inactive') recorder.start();
        }
        onProgress(Math.max(0, SECONDS + BLEND - t));
      }
      if (t < SECONDS + BLEND) requestAnimationFrame(tick);
      else done();
    };
    requestAnimationFrame(tick);
  });
  recorder.stop();
  await stopped;
  return { blob: new Blob(chunks, { type }), type };
}
