import { gallery, storage } from './storage';

/** Everything worth keeping. Caches and the last open screen are left out. */
const SETTINGS = ['looks', 'theme', 'captions', 'hints', 'aboutClosed', 'lineage'] as const;
const RECORDS = ['puzzles', 'rulebook', 'recipe', 'lamps'] as const;
const LISTS = ['lessons', 'journey'] as const;
type Dict = Record<string, unknown>;
const dict = (v: unknown): Dict => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Dict) : {});

export function makeBackup(): string {
  const data: Dict = {};
  for (const key of ['gallery', 'games', 'levels', ...SETTINGS, ...RECORDS, ...LISTS]) {
    const v = storage.get(key);
    if (v !== null) data[key] = v;
  }
  return JSON.stringify({ kind: 'petri-backup', version: 1, saved: new Date().toISOString(), data });
}

/** Fewer hints is better, then fewer tries. */
const effort = (v: unknown): number => (Number(dict(v).hints) || 0) * 1000 + (Number(dict(v).trials ?? dict(v).checks) || 0);

/** Combine two sets of saved data. Nothing already earned is ever lost. */
export function mergeBackup(mine: Dict, theirs: Dict): Dict {
  const out: Dict = { ...mine };
  for (const key of SETTINGS) if (theirs[key] !== undefined) out[key] = theirs[key];
  const [a, b] = [dict(mine.lineage), dict(theirs.lineage)];
  if (mine.lineage && (Number(a.steps) || 0) >= (Number(b.steps) || 0)) out.lineage = mine.lineage;
  for (const key of RECORDS) {
    const merged = { ...dict(mine[key]) };
    for (const [k, v] of Object.entries(dict(theirs[key]))) {
      const old = merged[k];
      if (!old) merged[k] = v;
      else {
        // A daily puzzle solved on its day in either place was solved on its day.
        const { late, ...best } = dict(effort(v) < effort(old) ? v : old);
        merged[k] = late && dict(v).late && dict(old).late ? { ...best, late } : best;
      }
    }
    out[key] = merged;
  }
  for (const key of LISTS) out[key] = [...new Set([mine[key], theirs[key]].flatMap((v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])))];
  for (const key of ['gallery', 'levels']) {
    const seen = new Set<unknown>();
    out[key] = [mine[key], theirs[key]].flatMap((v) => (Array.isArray(v) ? v : [])).filter((x) => {
      const { id } = dict(x);
      return typeof id === 'string' && !seen.has(id) && seen.add(id);
    });
  }
  const best = { ...dict(dict(mine.games).best) };
  for (const [k, v] of Object.entries(dict(dict(theirs.games).best))) best[k] = Math.max(Number(best[k]) || 0, Number(v) || 0);
  out.games = { ...dict(mine.games), best };
  return out;
}

/** Add a backup file to what is here. Returns what went wrong, or null. The page should be reloaded afterwards. */
export function restoreBackup(text: string): string | null {
  let file: Dict;
  try {
    file = dict(JSON.parse(text));
  } catch {
    return 'That file could not be read. Pick a backup saved from here.';
  }
  if (file.kind !== 'petri-backup') return 'That file is not a backup from here.';
  const mine = dict(JSON.parse(makeBackup())).data as Dict;
  const merged = mergeBackup(mine, dict(file.data));
  for (const [key, v] of Object.entries(merged)) {
    if (storage.set(key, v)) continue;
    // Out of room: put everything back rather than leave half a backup.
    for (const [k, old] of Object.entries(mine)) storage.set(k, old);
    return 'There is not enough room in this browser’s storage. Delete a few specimens and try again.';
  }
  // Drop anything in the file that is not a valid specimen.
  gallery.replace(gallery.all());
  return null;
}
