# Small Rules

Small worlds where simple rules create surprising things: simulations to play with, and puzzles about what makes them work.

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # about 20 seconds; scoring tests run in parallel
npm run build      # typecheck and bundle to dist/
npm run calibrate  # reprint the puzzle scoring distributions
npm run levels     # search for new campaign levels
```

- `src/sim` holds the simulations. It is compiled without DOM types, so any browser access is a type error.
- `src/sim/genetics.ts` is a small genetic algorithm: swimmers whose genomes are lists of directions, scored on reaching food.
- `src/sim/brain.ts` is the swimmers’ neural network, and `src/sim/universe.ts` breeds whole particle rule sets toward a goal.
- `src/sim/creatures.ts` breeds walking bodies, `src/sim/slime.ts` is a slime mold, and `src/sim/chemistry-map.ts` grows every Chemistry recipe at once.
- `src/sim/gravity.ts` pulls every pair of bodies together and merges those that touch. `src/ui/gravity-view.ts` draws them and their trails.
- `src/sim/flock.ts` is boids with hawks, and `src/sim/sand.ts` is a falling-sand tray with 12 materials.
- `src/modes/about.ts` holds the plain-words introduction to each screen, shown in its panel. `src/ui/overview.ts` is the front page, with a picture and one line for each. Sliders and switches must be given a hint, or they do not compile.
- `public/overview` holds the front page pictures, which are captures of the screens.
- `src/sim/rulebook.ts` and `src/sim/recipe.ts` hold the logic and pattern puzzles, with their levels and fairness checks. `src/modes/detective.ts` is their shared screen.
- `src/sim/lamps.ts` holds the Lamplighter puzzles, their levels, and the maker of new ones. `src/modes/lamps.ts` is the screen.
- `src/sim/epidemic.ts` spreads an illness through a moving crowd.
- `src/sim/orbit.ts` works out the shape of an orbit for the Gravity screen: nearest and farthest points, time per trip, and slices of equal time.
- `src/sim/bench.ts` lists what the Experiment dialog can change and measure on each screen. `src/modes/bench.ts` runs the trials on background threads and draws the graph.
- `src/sim/bodies.ts` holds starting bodies for the creature builder (`src/modes/builder.ts`).
- `src/modes/editor.ts` is the Lamplighter level editor. `src/store/levels.ts` checks, keeps, and encodes the levels people make.
- `src/modes/journey.ts` lists the steps of the Journey, and `src/ui/journey.ts` draws the page. `src/store/progress.ts` works out what is done, solved, and in a row.
- `src/ui/finder.ts` is the search box for every screen, preset, lesson, and daily puzzle. `src/modes/preset-list.ts` lists the presets it knows.
- `src/store/drafts.ts` remembers what each simulation was showing, so a reload picks up there.
- `src/ui/calendar.ts` lists past daily puzzles. One solved after its day is marked `late` and does not count toward the streak.
- `src/store/backup.ts` saves and merges backups. `src/offline.ts` and `scripts/sw.js` keep a copy of the built app for use without a connection.
- `src/modes/base.ts` is the shared base for screens with presets and flat rules.
- `src/sim/watch.ts` notices events for the live captions and the sound. Every simulation has `snapshot()` and `restore()`, which the time machine and Compare rely on.
- `src/modes/lessons.ts` lists the lessons. `tests/lessons.test.ts` proves that each can be finished and that none is won by waiting.
- `src/modes` connects each simulation to a canvas and a control panel.
- `src/ui` holds shared controls, charts, and drawing. `src/store` holds the gallery, appearance settings, and share link validation.
- `src/explain` is the How it works popup. Its code samples are cut from the source at build time; a test fails if one stops matching.
- `src/app.ts` is the shell: fixed timestep loop, transport bar, routing, and shortcuts.
- `scripts/perf.ts`, `scripts/ecology.ts`, and `scripts/daily.ts` check speed, population stability, and daily puzzles. Run them with `npx vite-node`.

## Putting it online

`npm run build` makes a folder of plain files, `dist/`, that works on any static host and in any folder. It needs HTTPS for the offline copy.

Hosted on Cloudflare Workers as a static site, at https://small-rules.mjones.page. Every push to `main` goes live.

Shared links get a preview picture from that address. To put it up somewhere else, set the address when building: `SITE_URL=https://example.com npm run build`.

`wrangler.jsonc` and `public/_headers` are for Cloudflare. Connect the repository under Workers & Pages with the build command `npm run build` and the deploy command `npx wrangler deploy`.

## Showing a dish on another page

Press Share, then Copy embed code. The HTML it copies is a frame that runs that dish with Play, Restart, and a link back to the full app. It adds `?embed` to the address, which `src/embed.ts` reads. A frame saves nothing, and it waits while it is out of view.

## Puzzle scoring

Dishes are compared by behavior: spacing between species, speed, who closes in on whom, and clumping. On screened rule sets, the correct rules reach 85% in 98 to 100% of fresh seeds and random rules never did, so 85% is the winning score. Rule sets that settle differently from seed to seed are rejected.

The app was called Petri at first. Saved data still uses that name, and so do the seeds of the daily puzzles, so changing either would lose progress or change past puzzles.
