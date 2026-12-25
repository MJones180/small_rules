import type { Moment } from '../sim/watch';
import type { LabMode, Specimen } from '../store/codec';
import type { Dish } from '../ui/dish';

export type ModeId = LabMode | PuzzleKind;
/** The kinds of puzzle share one tab. */
export const PUZZLE_KINDS = ['puzzle', 'rulebook', 'recipe', 'lamps'] as const;
export type PuzzleKind = (typeof PUZZLE_KINDS)[number];
export const isPuzzleKind = (id: ModeId): id is PuzzleKind => (PUZZLE_KINDS as readonly string[]).includes(id);

export interface Caption {
  title: string;
  /** Specimen names are set in the notebook's italic; plain titles are not. */
  note: string;
  meta: string;
  /** Set once the player has left a preset, when the name is theirs to choose. */
  rename?: (name: string) => void;
}

/** A copy of the dish that keeps its old rules, for running beside the real one. */
export interface Twin {
  dish: Dish;
  steps(): number;
  step(): void;
  render(): void;
  /** How much of the dish differs from the real one, from 0 to 1. */
  apart(): number;
  /** Disturb the copy as little as possible, and say what was touched. */
  nudge(): string;
}

/** What the shell offers to modes. */
export interface App {
  /** Call after anything the caption or toolbar shows may have changed. */
  changed(): void;
  open(specimen: Specimen): void;
  save(specimen: Specimen, thumb: string): void;
  copy(text: string, done: string): void;
  setPlaying(on: boolean): void;
  isPlaying(): boolean;
  chime(kind: 'win' | 'tick'): void;
  visit(id: ModeId): void;
}

export interface Mode {
  readonly id: ModeId;
  /** Waits for the player to press Step or Play. */
  readonly startsPaused?: boolean;
  /** Asked first when the player presses Play. Returns true if it dealt with it. */
  onPlay?(): boolean;
  /** Called each time the screen is shown. */
  begin?(): void;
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
  redo(): void;
  canRedo(): boolean;
  caption(): Caption;
  /** Start a preset by name. Absent on screens without presets. */
  pickPreset?(name: string): void;
  readonly presetNames?: string[];
  /** null when there is nothing the player may save yet. */
  specimen(): Specimen | null;
  thumbnail(): string;
  /** URL hash that reopens what is on screen. */
  link(): string;

  /** The dishes on show, for captions and clips. */
  readonly dishes: Dish[];
  /** Steps since the dish was started. */
  steps(): number;
  /** Everything needed to return to this moment. */
  snapshot(): unknown;
  restore(snapshot: never): void;
  /** Start a copy of the dish as it is now. Absent where there is nothing to compare. */
  twin?(): Twin;
  /** What has happened since this was last asked. */
  moments(): Moment[];
  /** Current measurements, for lessons. */
  stats(): Record<string, number>;
  /** First refusal on a key press or release. Returns true if it was used. */
  handleKey?(key: string, down: boolean): boolean;
}

/** Undo and redo for rules. Rapid edits to the same control collapse into one entry. */
export class History<R> {
  private stack: R[] = [];
  private undone: R[] = [];
  private lastKey = '';
  private lastTime = 0;

  /** `now` reads the current state, so that undoing it can itself be undone. */
  constructor(private now: () => R) {}

  record(before: R, key: string): void {
    const now = performance.now();
    const same = key === this.lastKey && now - this.lastTime < 900;
    this.lastKey = key;
    this.lastTime = now;
    this.undone = [];
    if (same) return;
    this.stack.push(structuredClone(before));
    if (this.stack.length > 100) this.stack.shift();
  }
  undo(): R | undefined {
    return this.swap(this.stack, this.undone);
  }
  redo(): R | undefined {
    return this.swap(this.undone, this.stack);
  }
  private swap(from: R[], to: R[]): R | undefined {
    this.lastKey = '';
    const state = from.pop();
    if (state !== undefined) to.push(structuredClone(this.now()));
    return state;
  }
  clear(): void {
    this.stack = [];
    this.undone = [];
    this.lastKey = '';
  }
  get size(): number {
    return this.stack.length;
  }
  get undoneSize(): number {
    return this.undone.length;
  }
}

/** Seeds for things the player asks to be random. The simulations themselves never call this. */
export const freshSeed = (): number => 1 + Math.floor(Math.random() * 99998);
