# Petri: an emergence lab and puzzle game

> This is the original plan. The app is now called Small Rules and has grown well past it. See README.md for how it is today.

## Vision

A browser toy where simple rules produce surprising life. The player changes
rules, watches what emerges, and tries to work out why.

There are four modes:

1. **Particle Lab:** particles attract and repel each other by species.
2. **Automata Lab:** grid cells follow simple if/then rules the player can edit.
3. **Evolution:** organisms with genes compete, reproduce, and mutate.
4. **Petri:** a puzzle game. See a creature, discover the rules that grow it.

## Principles

- Watching must be fun before any game is added on top.
- Never script an outcome. Behavior must come from local rules.
- Every change should have a visible effect within a second or two.
- Anything interesting can be saved, named, and shared.

## Tech

- Vite, TypeScript, Canvas 2D, and Vitest. No backend, accounts, or AI calls.
- Keep simulation code separate from rendering and UI, with no DOM access.
- Use a seeded random generator everywhere in the simulations. The same seed,
  rules, and world size must replay identically on the same machine.
- Use a fixed timestep, so speed doesn't depend on the monitor's refresh rate.
- Store particles and grids in typed arrays.
- Support mouse, touch, and keyboard. Start paused if the user prefers reduced
  motion.

Every simulation implements roughly this interface:

```ts
interface Simulation<Rules> {
  reset(seed: number, rules: Rules): void;
  setRules(rules: Rules): void;
  step(): void;
  stats(): Record<string, number>;
}
```

## Shared controls

Play, pause, single step, speed, reset with same seed, new seed, randomize
rules, undo rule change, save to gallery, and copy share link.

---

## Mode 1: Particle Lab

The world wraps at its edges. Each particle belongs to a species. A matrix
holds how each species feels about every other, from -1 (repel) to +1 (attract).
It is deliberately not symmetric: A can chase B while B flees A.

For each pair closer than `reach`, let `q = distance / reach`:

- If `q < 0.3`: force = `q / 0.3 - 1` (always repels, prevents collapse)
- Otherwise: force = `attraction * (1 - abs(2q - 1.3) / 0.7)`

Each step:

- `velocity = velocity * (1 - friction) + totalForce * forceScale`
- `position = position + velocity`, then wrap

Starting values that work, in CSS pixels at about 60 steps per second: 4
species, 600 particles, reach 70, friction 0.15, forceScale 0.08, on a world
about 680 by 420.

Features:

- Clickable color-coded matrix, plus force, reach, friction, and count sliders
- Drag to attract particles, with a modifier key or toggle to repel
- **Breed:** combine two saved universes by picking each matrix value from one
  parent, with a small chance of mutation. Show several offspring to choose from.
- Use a spatial grid for neighbor lookups. Aim for 2,000 particles at 60 fps on
  a typical laptop.

"Chase" preset: each species feels +0.5 toward itself, +1 toward the next
species, -0.5 toward the previous one, and 0 toward the rest.

---

## Mode 2: Automata Lab

A grid where every cell has a state and all cells update at the same time. Read
from one buffer and write to another.

Players build rules as sentences, not code:

> If I am **[tree]** and **[at least 1]** neighbor is **[fire]**, become
> **[fire]** with **[100%]** chance.

```ts
interface CellRule {
  from: number;
  neighbor?: { state: number; min: number; max: number };
  to: number;
  chance: number; // 0 to 1
}
```

Check rules in order. The first rule whose state and neighbor conditions match
gets its chance roll. If the roll succeeds, apply it and stop. If it fails,
continue to the next rule. If nothing applies, the cell stays the same.

Features:

- 2 to 6 states with editable names and colors
- 8-cell or 4-cell neighborhoods
- Paint cells, randomize, clear, and drag to reorder rules
- A live population chart for each state
- Click a cell to see which rule last changed it, and why

Presets, all written in the same rule format:

- **Game of Life:** a dead cell is born with exactly 3 live neighbors. A live
  cell survives with 2 or 3, and otherwise dies.
- **Brian's Brain:** off turns on with exactly 2 on neighbors. On becomes dying.
  Dying becomes off.
- **Forest fire:** empty grows a tree at 1%. A tree burns if any neighbor is
  burning, or by lightning at 0.01%. Burning becomes empty.
- **Rock paper scissors:** a cell becomes the state that beats it when at least
  3 neighbors have that state. Look for spirals.

---

## Mode 3: Evolution

Individual organisms live in a world where food regrows. Each has energy, age,
and a genome:

| Gene | Benefit | Cost |
| --- | --- | --- |
| Speed | Reaches food first | Uses more energy moving |
| Sense range | Finds food farther away | Uses energy constantly |
| Size | Can eat much smaller organisms | Uses more energy to live |
| Birth threshold | Offspring start with more energy | Reproduces less often |

- Organisms move toward food or prey they sense, flee larger threats, and
  otherwise wander.
- Eating adds energy. Living and moving spend it. Zero energy means death.
- Above the birth threshold, an organism splits its energy with a child whose
  genes have small random mutations.
- Do not add a fitness score. Survival is the only selection.
- Color organisms by a selected gene and chart gene averages over time.
- Click an organism to see its genes, age, ancestors, and living descendants.
- Let the player trigger a famine, a food boom, or a wall that splits the
  population. Removing the wall later should be interesting.

---

## Mode 4: Petri, the puzzle game

The player sees a target creature running live beside their own dish. Some of
the target's Particle Lab matrix is hidden. They adjust the unknown rules until
their dish behaves the same way.

### Scoring: the hardest part

Do not compare pixels or particle positions. These systems are chaotic, so
identical rules can look different. Compare **behavioral fingerprints**:

- Distribution of distances between each pair of species
- Average speed of each species
- Number and size of clusters

Let the simulation settle, average the fingerprint over a time window, and
convert the difference from the target into a 0 to 100% match. Reward matching
behavior even if the matrix differs from the original.

**Prove this works before building levels.** Test it across many seeds:

- The correct rules with different seeds should nearly always pass.
- Random rules should rarely pass.
- Set the winning threshold from those results. If the two groups overlap too
  much, improve the fingerprint first.

### Progression

- Levels 1 to 3: two species, one hidden rule
- Levels 4 to 7: two or three species, two or three hidden rules
- Levels 8 to 10: three species, most rules hidden
- Hints reveal whether one value is too high or too low
- Later: a daily puzzle generated from the date, with a shareable result

Reject generated levels that are static, collapse into one blob, or can be
passed by leaving the hidden values at zero.

---

## Gallery and sharing

- Save specimens locally with a name, thumbnail, mode, rules, and seed.
- Share links store the same data in the URL. Validate it and enforce limits on
  load. Never run code from a link.

## Look and feel

A naturalist's field notebook crossed with a microscope: a calm interface, vivid
organisms, and the dish as the star. Keep controls collapsible. Do not rely on
color alone in the matrix. Show the numbers too.

## Build order

1. **Foundation:** app shell, seeded random, fixed timestep, shared controls
2. **Particle Lab:** simulation, matrix editor, presets, gallery
3. **Automata Lab:** rule engine, sentence editor, painting, four presets
4. **Petri prototype:** fingerprint, scoring tests, three levels
5. **Evolution:** organisms, genes, charts, world events
6. **Polish:** breeding, share links, ten levels, daily puzzle, sound

## Required tests

- The same seed and rules give the same result after 1,000 steps.
- Spatial grid lookups find the same neighbors as a brute-force check.
- A Game of Life blinker returns to its starting shape after 2 steps.
- Rule order and chance follow the behavior described above.
- Petri scoring separates correct rules from random rules across many seeds.

## Not in scope

Multiplayer, accounts, a server, 3D, or a native mobile app.
