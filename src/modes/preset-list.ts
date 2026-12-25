import { AUTOMATA_PRESETS } from '../sim/automata';
import { EVOLUTION_PRESETS } from '../sim/evolution';
import { GENETICS_PRESETS } from '../sim/genetics';
import type { LabMode } from '../store/codec';
import { CHEMISTRY_PRESETS } from './chemistry';
import { CREATURE_PRESETS } from './creatures';
import { EPIDEMIC_PRESETS } from './epidemic';
import { FLOCK_PRESETS } from './flock';
import { GRAVITY_PRESETS } from './gravity';
import { LENIA_PRESETS } from './lenia';
import { PARTICLE_PRESETS } from './particles';
import { SAND_PRESETS } from './sand';
import { SLIME_PRESETS } from './slime';

type Named = { name: string; about: string; detail?: string };
const keyed = (all: Record<string, { about: string; detail?: string }>): Named[] => Object.entries(all).map(([name, p]) => ({ name, about: p.about, detail: p.detail }));

/** Every preset on every screen, without starting any of them. */
export const presetList = (): (Named & { mode: LabMode })[] =>
  (Object.entries({
    particles: PARTICLE_PRESETS, flock: FLOCK_PRESETS, gravity: GRAVITY_PRESETS, slime: SLIME_PRESETS, epidemic: EPIDEMIC_PRESETS, automata: keyed(AUTOMATA_PRESETS), sand: SAND_PRESETS,
    chemistry: CHEMISTRY_PRESETS, lenia: LENIA_PRESETS, evolution: keyed(EVOLUTION_PRESETS), genetics: keyed(GENETICS_PRESETS), creatures: CREATURE_PRESETS,
  } satisfies Record<LabMode, Named[]>) as [LabMode, Named[]][]).flatMap(([mode, all]) => all.map(({ name, about, detail }) => ({ mode, name, about, detail })));
