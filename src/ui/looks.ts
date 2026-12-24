import { checkLook, DEFAULT_LOOKS, sameLook, speciesNames, type Looks } from '../store/look';
import { storage } from '../store/storage';

const saved = (storage.get('looks') ?? {}) as Partial<Record<keyof Looks, unknown>>;
const current: Looks = {
  games: checkLook('games', saved.games),
  sand: checkLook('sand', saved.sand),
  flock: checkLook('flock', saved.flock),
  gravity: checkLook('gravity', saved.gravity),
  epidemic: checkLook('epidemic', saved.epidemic),
  slime: checkLook('slime', saved.slime),
  creatures: checkLook('creatures', saved.creatures),
  chemistry: checkLook('chemistry', saved.chemistry),
  lenia: checkLook('lenia', saved.lenia),
  particles: checkLook('particles', saved.particles),
  automata: checkLook('automata', saved.automata),
  evolution: checkLook('evolution', saved.evolution),
  genetics: checkLook('genetics', saved.genetics),
};
const listeners: { mode: keyof Looks; run: () => void }[] = [];

/** The looks in use on each screen. Particle looks are shared by the lab, the puzzles, and the breeder. */
export const looks = {
  get<K extends keyof Looks>(mode: K): Looks[K] {
    return current[mode];
  },
  /** The player's own choice, remembered for next time. */
  change<K extends keyof Looks>(mode: K, patch: Partial<Looks[K]>): void {
    this.wear(mode, { ...current[mode], ...patch });
    storage.set('looks', current);
  },
  /** A look that came with a specimen. Shown, but not remembered unless the player edits it. */
  wear<K extends keyof Looks>(mode: K, look: Looks[K]): void {
    current[mode] = structuredClone(look);
    for (const l of listeners) if (l.mode === mode) l.run();
  },
  on(mode: keyof Looks, run: () => void): void {
    listeners.push({ mode, run });
  },
  /** For saving: undefined when nothing was customized, which keeps links short. */
  custom<K extends keyof Looks>(mode: K): Looks[K] | undefined {
    return sameLook(current[mode], DEFAULT_LOOKS[mode]) ? undefined : structuredClone(current[mode]);
  },
  names: (): string[] => speciesNames(current.particles),
};
