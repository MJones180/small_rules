import type { LabMode, Specimen } from '../store/codec';

export type ModeId = LabMode | 'puzzle';

export interface Caption {
  title: string;
  /** Specimen names are set in the notebook's italic; plain titles are not. */
  note: string;
  meta: string;
  /** Set once the player has left a preset, when the name is theirs to choose. */
  rename?: (name: string) => void;
}

/** What the shell offers to modes. */
export interface App {
  /** Call after anything the caption or toolbar shows may have changed. */
  changed(): void;
  open(specimen: Specimen): void;
  save(specimen: Specimen, thumb: string): void;
  copy(text: string, done: string): void;
  setPlaying(on: boolean): void;
  chime(kind: 'win' | 'tick'): void;
}

export interface Mode {
  readonly id: ModeId;
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  /** Simulation steps per second at normal speed. */
  readonly rate: number;
  step(): void;
  render(): void;
  /** Slower updates: charts, counters, inspectors. About five times a second. */
  refresh(): void;
  reset(seed?: number): void;
  randomize(): void;
  undo(): void;
  canUndo(): boolean;
  caption(): Caption;
  /** null when there is nothing the player may save yet. */
  specimen(): Specimen | null;
  thumbnail(): string;
  /** URL hash that reopens what is on screen. */
  link(): string;
}

/** Undo stack for rules. Rapid edits to the same control collapse into one entry. */
export class History<R> {
  private stack: R[] = [];
  private lastKey = '';
  private lastTime = 0;

  record(before: R, key: string): void {
    const now = performance.now();
    const same = key === this.lastKey && now - this.lastTime < 900;
    this.lastKey = key;
    this.lastTime = now;
    if (same) return;
    this.stack.push(structuredClone(before));
    if (this.stack.length > 100) this.stack.shift();
  }
  undo(): R | undefined {
    this.lastKey = '';
    return this.stack.pop();
  }
  clear(): void {
    this.stack = [];
    this.lastKey = '';
  }
  get size(): number {
    return this.stack.length;
  }
}

/** Seeds for things the player asks to be random. The simulations themselves never call this. */
export const freshSeed = (): number => 1 + Math.floor(Math.random() * 99998);
