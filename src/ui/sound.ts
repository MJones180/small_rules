import { storage } from '../store/storage';

/** Two and a half octaves of a minor pentatonic scale: any notes from it sound fine together. */
const SCALE = [110, 130.8, 146.8, 164.8, 196, 220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3];

/** A quiet drone, with notes played by whatever happens in the dish. Off until asked for. */
class Sound {
  on = false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private filter!: BiquadFilterNode;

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
  }

  /** Play something that happened. Pitch and level run from 0 to 1, pan from left (0) to right (1). */
  play(n: { pitch: number; pan: number; level: number }, order = 0): void {
    if (!this.on || !this.ctx) return;
    this.note(SCALE[Math.round(Math.min(1, Math.max(0, n.pitch)) * (SCALE.length - 1))]!, order * 0.1, 0.02 + n.level * 0.1, n.pan * 1.6 - 0.8);
  }

  chime(kind: 'win' | 'tick'): void {
    if (!this.on || !this.ctx) return;
    if (kind === 'tick') this.note(330, 0, 0.12);
    else [440, 523.3, 659.3, 880].forEach((f, i) => this.note(f, i * 0.12, 0.16));
  }

  private note(freq: number, delay: number, level: number, pan = 0): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const o = new OscillatorNode(ctx, { type: 'sine', frequency: freq });
    const g = new GainNode(ctx, { gain: 0 });
    g.gain.linearRampToValueAtTime(level, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g).connect(new StereoPannerNode(ctx, { pan })).connect(this.master);
    o.start(t);
    o.stop(t + 1.7);
  }
}
export const sound = new Sound();
