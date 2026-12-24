import { specimenName } from '../sim/names';
import type { Moment } from '../sim/watch';
import { linkFor, type LabMode, type Specimen } from '../store/codec';
import type { Looks } from '../store/look';
import type { Dish } from '../ui/dish';
import { looks } from '../ui/looks';
import { freshSeed, History, type App, type Mode, type Twin } from './mode';

export interface RulePreset<R> {
  name: string;
  /** Heading this preset is listed under. */
  group?: string;
  about: string;
  detail: string;
  seed: number;
  rules: Partial<R>;
}

/** What screens with presets, a flat set of rules, and one dish have in common. */
export abstract class RuleMode<R extends object> implements Mode {
  abstract readonly id: LabMode;
  abstract readonly stage: HTMLElement;
  abstract readonly panel: HTMLElement;
  abstract readonly rate: number;
  protected abstract readonly dish: Dish;
  protected abstract readonly sim: { rules: R; steps: number; setRules(r: R): void; step(): void; snapshot(): unknown; restore(s: never): void; stats(): Record<string, number> };
  protected seed: number;
  protected name: string;
  protected preset: string | null;
  protected history = new History<{ rules: R; name: string; preset: string | null }>(() => ({ rules: this.rules, name: this.name, preset: this.preset }));
  protected sync: () => void = () => {};

  constructor(protected app: App, protected presets: RulePreset<R>[], private defaults: () => R) {
    this.seed = presets[0]!.seed;
    this.name = this.preset = presets[0]!.name;
  }
  protected presetRules(p: RulePreset<R>): R {
    return { ...this.defaults(), ...p.rules };
  }

  /** Begin again from a seed. */
  protected abstract start(seed: number, rules: R): void;
  protected abstract randomRules(pick: (lo: number, hi: number) => number): Partial<R>;
  protected abstract meta(): string;
  abstract render(): void;
  abstract refresh(): void;
  abstract twin(): Twin;
  abstract moments(): Moment[];

  get rules(): R {
    return this.sim.rules;
  }
  protected keep(key: string): void {
    this.history.record({ rules: this.rules, name: this.name, preset: this.preset }, key);
  }
  /** The dish is no longer the preset, so it gets a name of its own. */
  protected leavePreset(): void {
    if (!this.preset) return;
    this.preset = null;
    this.name = specimenName(this.seed + this.history.size);
  }
  protected change(patch: Partial<R>, key: string, restart = false): void {
    this.keep(key);
    this.leavePreset();
    const rules = { ...this.rules, ...patch };
    if (restart) this.start(this.seed, rules);
    else this.sim.setRules(rules);
    this.sync();
  }
  protected show(rules: R, seed: number, name: string, preset: string | null): void {
    this.keep(`load ${name} ${seed}`);
    this.name = name;
    this.preset = preset;
    this.start(seed, { ...rules });
    this.sync();
  }
  load(s: Specimen): void {
    if (s.look) looks.wear(this.id, s.look as Looks[LabMode]);
    this.show(s.rules as unknown as R, s.seed, s.name, null);
  }
  get presetNames(): string[] {
    return this.presets.map((p) => p.name);
  }
  pickPreset(name: string): void {
    const p = this.presets.find((x) => x.name === name)!;
    this.show(this.presetRules(p), p.seed, p.name, p.name);
  }

  get dishes(): Dish[] {
    return [this.dish];
  }
  step(): void {
    this.sim.step();
  }
  steps(): number {
    return this.sim.steps;
  }
  snapshot(): unknown {
    return this.sim.snapshot();
  }
  restore(s: never): void {
    this.sim.restore(s);
    this.sync();
  }
  stats(): Record<string, number> {
    return this.sim.stats();
  }
  reset(seed = this.seed): void {
    this.start(seed, this.rules);
    this.app.changed();
  }
  randomize(): void {
    const seed = freshSeed();
    this.show({ ...this.rules, ...this.randomRules((lo, hi) => lo + Math.random() * (hi - lo)) }, seed, specimenName(seed), null);
  }
  undo(): void {
    this.goTo(this.history.undo());
  }
  redo(): void {
    this.goTo(this.history.redo());
  }
  private goTo(before: ReturnType<typeof this.history.undo>): void {
    if (!before) return;
    this.name = before.name;
    this.preset = before.preset;
    this.sim.setRules(before.rules);
    this.sync();
  }
  canUndo(): boolean {
    return this.history.size > 0;
  }
  canRedo(): boolean {
    return this.history.undoneSize > 0;
  }
  caption() {
    return {
      title: this.name,
      note: this.presets.find((p) => p.name === this.preset)?.about ?? '',
      meta: this.meta(),
      rename: this.preset ? undefined : (name: string) => {
        this.keep('rename');
        this.name = name;
        this.app.changed();
      },
    };
  }
  specimen(): Specimen {
    return { mode: this.id, name: this.name, seed: this.seed, rules: structuredClone(this.rules), look: looks.custom(this.id) } as unknown as Specimen;
  }
  thumbnail(): string {
    return this.dish.thumbnail();
  }
  link(): string {
    return linkFor(this.specimen()).hash;
  }
}
