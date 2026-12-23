import { storage } from '../store/storage';

/** A quiet drone that follows the dish, plus a few chimes. Off until asked for. */
class Sound {
  on = false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private filter!: BiquadFilterNode;
  private lastNote = 0;

  async toggle(): Promise<boolean> {
    this.on = !this.on;
    storage.set('sound', this.on);
    if (this.on) {
      this.start();
      await this.ctx!.resume();
    }
    if (this.ctx) this.master.gain.setTargetAtTime(this.on ? 0.5 : 0, this.ctx.currentTime, 0.25);
    return this.on;
  }

  private start(): void {
    if (this.ctx) return;
    const ctx = (this.ctx = new AudioContext());
    this.master = new GainNode(ctx, { gain: 0 });
    this.filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 300, Q: 0.5 });
    const drone = new GainNode(ctx, { gain: 0.05 });
    for (const [f, d] of [[110, 0], [110, 5], [164.8, -4], [220, 3]] as const) {
      const o = new OscillatorNode(ctx, { type: 'triangle', frequency: f, detune: d });
      o.connect(this.filter);
      o.start();
    }
    this.filter.connect(drone).connect(this.master).connect(ctx.destination);
  }

  /** `energy` from 0 to 1: brighter and busier when the dish is. */
  mood(energy: number): void {
    if (!this.on || !this.ctx) return;
    this.filter.frequency.setTargetAtTime(200 + energy * 1200, this.ctx.currentTime, 0.5);
    if (this.ctx.currentTime - this.lastNote > 2.4 - energy * 1.8 && Math.random() < 0.4) this.note([220, 261.6, 329.6, 392, 440, 523.3][Math.floor(Math.random() * 6)]!, 0, 0.05);
  }

  chime(kind: 'win' | 'tick'): void {
    if (!this.on || !this.ctx) return;
    if (kind === 'tick') this.note(330, 0, 0.12);
    else [440, 523.3, 659.3, 880].forEach((f, i) => this.note(f, i * 0.12, 0.16));
  }

  private note(freq: number, delay: number, level: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    this.lastNote = ctx.currentTime;
    const o = new OscillatorNode(ctx, { type: 'sine', frequency: freq });
    const g = new GainNode(ctx, { gain: 0 });
    g.gain.linearRampToValueAtTime(level, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 1.7);
  }
}
export const sound = new Sound();
