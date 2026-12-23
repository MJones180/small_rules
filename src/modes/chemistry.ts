import { ChemistrySim, CHEMISTRY_LIMITS, defaultChemistryRules, type ChemistryRules } from '../sim/chemistry';
import { FieldMode, type FieldPreset } from './field';
import { button } from '../ui/controls';
import { openMap } from './map';
import type { App } from './mode';

export const CHEMISTRY_PRESETS: FieldPreset<ChemistryRules>[] = [
  { name: 'Coral', seed: 7, about: 'Branches that grow until they meet.', rules: { feed: 0.0545, kill: 0.062 }, detail: 'One chemical turns the other into more of itself, and both spread. At the edge of a patch there is fresh food, so the edge pushes outward. Behind it the food is used up, so gaps stay open. That is why it branches and never fills in, as real coral does when it competes for nutrients.' },
  { name: 'Leopard', seed: 7, about: 'Spots that divide like cells.', rules: { feed: 0.035, kill: 0.065 }, detail: 'Each spot sits in a ring of water it has stripped of food. When it grows too wide, its middle starves and it pinches in two. The halves back away from each other until the dish is evenly spotted. Alan Turing suggested in 1952 that animal coats could form this way.' },
  { name: 'Fingerprints', seed: 7, about: 'Ridges that run side by side.', rules: { feed: 0.029, kill: 0.057 }, detail: 'With a little less removal than Coral, spots stretch into stripes instead of splitting. Every ridge starves the water on both sides, so ridges settle at one regular distance from each other. The spacing comes from how fast the chemicals spread, not from any ruler.' },
  { name: 'Storm', seed: 7, about: 'Never settles, never repeats.', rules: { feed: 0.026, kill: 0.051 }, detail: 'Growth here outruns the food supply. Fronts sweep across the dish, burn out behind themselves, and are reignited from the side. It sits on the border between a pattern that freezes and one that dies.' },
  { name: 'Pulse', seed: 7, about: 'Spots that flare, starve, and return.', rules: { feed: 0.025, kill: 0.06 }, detail: 'Spots multiply until they crowd each other, then whole patches starve at once. The empty water recovers and its neighbors move back in. The total stays steady while the picture never does.' },
  { name: 'Bubbles', seed: 7, about: 'The gaps become the pattern.', rules: { feed: 0.039, kill: 0.058 }, detail: 'Removal is so weak that the growing chemical nearly fills the dish. What is left are holes, which push apart and spread out evenly. It is Leopard turned inside out.' },
];

export const createChemistry = (app: App): FieldMode<ChemistryRules> =>
  new FieldMode<ChemistryRules>(app, {
    id: 'chemistry', rate: 60, presets: CHEMISTRY_PRESETS, defaults: defaultChemistryRules, create: () => new ChemistrySim(), rulesTitle: 'Reaction', amount: 'Growth',
    sliders: [
      { key: 'feed', label: 'Feed', min: 0.01, max: 0.09, step: 0.0005, format: (v) => v.toFixed(4), hint: 'How fast fresh food flows in' },
      { key: 'kill', label: 'Removal', min: 0.045, max: 0.072, step: 0.0005, format: (v) => v.toFixed(4), hint: 'How fast the growing chemical is taken away' },
      { key: 'spreadU', label: 'Food spreads', min: 0.5, max: 1, step: 0.05, format: (v) => v.toFixed(2), hint: 'How quickly food evens out' },
      { key: 'spreadV', label: 'Growth spreads', min: CHEMISTRY_LIMITS.spreadV[0], max: CHEMISTRY_LIMITS.spreadV[1], step: 0.05, format: (v) => v.toFixed(2), hint: 'How quickly the growing chemical wanders. Patterns need this to be slower than food' },
    ],
    tools: (rules, change) => button({ icon: 'map', label: 'Map of patterns', onClick: () => openMap(rules(), CHEMISTRY_PRESETS.map((p) => ({ name: p.name, feed: p.rules.feed!, kill: p.rules.kill! })), (r) => change(r, 'map', true)) }),
    brush: { add: 'Seed', remove: 'Wash', size: 4 },
    // Living patterns lie along a narrow band, so follow it and stray only slightly.
    random: (_, pick) => {
      const feed = pick(0.018, 0.062);
      const ridge = 0.0405 + 0.94 * feed - 9.6 * feed * feed;
      return { feed: +feed.toFixed(4), kill: +(ridge + pick(-0.0015, 0.0025)).toFixed(4) };
    },
  });
