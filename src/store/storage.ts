import { embedded } from '../embed';
import { checkSpecimen, type Specimen } from './codec';

/** localStorage that never throws: private windows and full disks just forget. The prefix is the app's first name, kept so that nobody loses what they saved. */
export const storage = {
  get(key: string): unknown {
    try {
      return JSON.parse(localStorage.getItem(`petri.${key}`) ?? 'null');
    } catch {
      return null;
    }
  },
  set(key: string, value: unknown): boolean {
    if (embedded) return true;
    try {
      localStorage.setItem(`petri.${key}`, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
};

export type SavedSpecimen = Specimen & { id: string; thumb: string; saved: number };

export const gallery = {
  all(): SavedSpecimen[] {
    const raw = storage.get('gallery');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((item) => {
      try {
        const { id, thumb, saved } = item as SavedSpecimen;
        const safeThumb = typeof thumb === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(thumb) ? thumb : '';
        return [{ ...checkSpecimen(item), id: String(id), thumb: safeThumb, saved: Number(saved) || 0 }];
      } catch {
        return [];
      }
    });
  },
  add(specimen: Specimen, thumb: string): boolean {
    const entry: SavedSpecimen = { ...specimen, id: crypto.randomUUID?.() ?? `${Date.now()}-${specimen.seed}`, thumb, saved: Date.now() };
    return storage.set('gallery', [entry, ...this.all()]);
  },
  rename(id: string, name: string): void {
    storage.set('gallery', this.all().map((s) => (s.id === id ? { ...s, name } : s)));
  },
  remove(id: string): void {
    storage.set('gallery', this.all().filter((s) => s.id !== id));
  },
  replace(items: SavedSpecimen[]): void {
    storage.set('gallery', items);
  },
};
