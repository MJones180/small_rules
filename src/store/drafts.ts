import type { ModeId } from '../modes/mode';
import { checkSpecimen, type LabMode, type Specimen } from './codec';
import { storage } from './storage';

/** What each screen was showing when the page was last left: a preset by name, or the player's own rules. */
export type Draft = { preset: string } | { specimen: Specimen };
type Drafts = Partial<Record<LabMode, Draft>>;

export function readDraft(id: ModeId): Draft | null {
  const all = storage.get('drafts');
  if (typeof all !== 'object' || all === null || !Object.hasOwn(all, id)) return null;
  const raw = (all as Record<string, unknown>)[id] as { preset?: unknown; specimen?: unknown } | null;
  if (typeof raw?.preset === 'string') return { preset: raw.preset };
  try {
    const specimen = checkSpecimen(raw?.specimen);
    return specimen.mode === id ? { specimen } : null;
  } catch {
    return null;
  }
}

/** Add to what is kept, leaving screens that were not visited this time as they were. */
export function keepDrafts(drafts: Drafts): void {
  const before = storage.get('drafts');
  storage.set('drafts', { ...(typeof before === 'object' ? before : null), ...drafts });
}
