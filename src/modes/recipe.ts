import { ChemistrySim } from '../sim/chemistry';
import type { Difficulty } from '../sim/puzzle';
import { specimenName } from '../sim/names';
import { firstGuess, RECIPE_DISH, RECIPE_LEVELS, RECIPE_PASS, RECIPE_RANGE, recipeRules, type Ingredient, type RecipeMatch, type RecipePuzzle } from '../sim/recipe';
import type { Specimen } from '../store/codec';
import { fieldAppearance } from '../ui/appearance';
import { section, slider, tip, type Slider } from '../ui/controls';
import { Dish } from '../ui/dish';
import { fill, h, plural } from '../ui/dom';
import { looks } from '../ui/looks';
import { draftRecipeFor, scoreMix } from './assay';
import { DetectiveMode } from './detective';
import { gradient } from './field';
import type { App } from './mode';

type Mix = Record<Ingredient, number>;
const WORDS: Record<Ingredient, { label: string; hint: string; digits: number }> = {
  feed: { label: 'Feed', hint: 'How fast fresh food flows in', digits: 3 },
  kill: { label: 'Removal', hint: 'How fast the growing chemical is washed away', digits: 4 },
  spreadV: { label: 'Spread', hint: 'How far the growing chemical reaches. Mostly changes the size of the pattern', digits: 2 },
};
const SIZE = RECIPE_DISH.width;

/** Match a living pattern by finding what it was mixed from. */
export class RecipeMode extends DetectiveMode<RecipePuzzle> {
  readonly id = 'recipe';
  readonly rate = 60;
  private target = new Dish('Target pattern', 'This is the pattern to match.');
  private mine = new Dish('Your pattern', 'It follows the recipe you have set.');
  readonly dishes = [this.target, this.mine];
  readonly stage: HTMLElement;
  readonly panel: HTMLElement;
  private a = new ChemistrySim(1, recipeRules(RECIPE_LEVELS[0]!.recipe));
  private b = new ChemistrySim(1, recipeRules(RECIPE_LEVELS[0]!.recipe));
  private mix: Mix = { ...RECIPE_LEVELS[0]!.recipe };
  private sliders = h('div', { class: 'mix' });
  private made: Partial<Record<Ingredient, Slider>> = {};
  private trials: { mix: Mix; match: RecipeMatch }[] = [];
  private trialList = h('ol', { class: 'trials' });
  private outs = [h('div', { class: 'readout' }), h('div', { class: 'readout' })];
  private image = h('canvas', { width: SIZE, height: SIZE });
  private pixels = this.image.getContext('2d')!;
  private data = this.pixels.createImageData(SIZE, SIZE);
  private ramp = new Uint32Array(256);

  constructor(app: App) {
    super(app, 'recipe', RECIPE_LEVELS, { check: 'Compare patterns', hint: 'Hint' });
    for (const d of this.dishes) d.setWorld(SIZE, SIZE);
    this.stage = h('div', { class: 'pair' },
      h('figure', null, h('figcaption', null, 'Target'), this.target.el, this.outs[0]!),
      h('figure', null, h('figcaption', null, 'Your dish'), this.mine.el, this.outs[1]!));
    this.panel = h('div', { class: 'panel-inner' }, ...this.top(),
      section('The recipe', tip('Both dishes start from the same drops. When you move a slider, yours regrows and catches up with the target.'), this.sliders, h('div', { class: 'row' }, this.checkBtn, this.hintBtn), this.result),
      section('Trials', this.trialList),
      this.more(),
      fieldAppearance('chemistry'));
  }

  protected draft(d: Difficulty, seed: number): Promise<RecipePuzzle> {
    return draftRecipeFor(seed, { gentle: 1, tricky: 2, fiendish: 3 }[d]);
  }
  protected lay(): void {
    const { hidden, recipe } = this.puzzle!;
    this.mix = firstGuess(this.puzzle!);
    this.trials = [];
    this.made = {};
    fill(this.sliders, (Object.keys(WORDS) as Ingredient[]).map((k) => {
      const { label, hint, digits } = WORDS[k];
      const [min, max, step] = RECIPE_RANGE[k];
      if (!hidden.includes(k)) return h('div', { class: 'metric' }, h('span', null, label), h('output', null, recipe[k].toFixed(digits)));
      const s = (this.made[k] = slider({ label, hint, min, max, step, value: this.mix[k], format: (v) => v.toFixed(digits), onInput: (v) => this.set({ ...this.mix, [k]: Number(v.toFixed(4)) }) }));
      return s.el;
    }));
    this.reset();
    this.paintTrials();
    this.app.setPlaying(true);
  }
  private set(mix: Mix): void {
    this.mix = mix;
    this.b.reset(this.puzzle!.seed, recipeRules(mix));
    if (!this.solved) this.say('');
  }
  protected async judge() {
    const mix = { ...this.mix };
    const match = await scoreMix(this.puzzle!, mix);
    this.trials.push({ mix, match });
    this.paintTrials();
    const worst = ([['cover', 'how much of the dish is covered'], ['texture', 'the size and spacing of the pattern'], ['motion', 'how much it moves']] as const).reduce((a, b) => (match[b[0]] < match[a[0]] ? b : a));
    return { won: match.total >= RECIPE_PASS, say: [h('strong', null, `${Math.floor(match.total)}% match. `), `The biggest difference is ${worst[1]}.`] };
  }
  private paintTrials(): void {
    fill(this.trialList, !this.trials.length && h('li', { class: 'empty' }, `No guesses yet. Set your values, then press Compare dishes. ${RECIPE_PASS}% or better solves the puzzle.`), this.trials.map((t, i) => {
      const part = (label: string, v: number) => h('span', null, label, ' ', h('b', null, `${Math.round(v)}%`));
      return h('li', null, h('button', { type: 'button', title: 'Return to these values', onclick: () => {
        this.set({ ...t.mix });
        for (const k of this.puzzle!.hidden) this.made[k]?.set(t.mix[k]);
      } }, h('span', { class: 'trial-n' }, `Trial ${i + 1}`), h('span', { class: `meter${t.match.total >= RECIPE_PASS ? ' pass' : ''}`, style: `--pass:${RECIPE_PASS}%` }, h('i', { style: `width:${t.match.total}%` })), h('b', { class: 'trial-score' }, `${Math.floor(t.match.total)}%`), h('span', { class: 'trial-parts' }, part('Cover', t.match.cover), part('Texture', t.match.texture), part('Motion', t.match.motion))));
    }).reverse());
  }
  protected giveHint(): string {
    const p = this.puzzle!;
    const far = (k: Ingredient) => Math.abs(p.recipe[k] - this.mix[k]) / RECIPE_RANGE[k][2];
    const k = p.hidden.reduce((a, b) => (far(b) > far(a) ? b : a));
    if (far(k) < 0.5) return 'Every value is right. Compare the patterns.';
    return `${WORDS[k].label} should be ${far(k) > 6 ? 'much ' : 'a little '}${p.recipe[k] > this.mix[k] ? 'higher' : 'lower'}.`;
  }
  protected praise = () => (this.puzzle!.hidden.every((k) => Math.abs(this.mix[k] - this.puzzle!.recipe[k]) < 1e-6) ? 'You found the exact recipe.' : `A ${Math.floor(this.trials.at(-1)!.match.total)}% match. Your recipe differs a little and grows the same kind of pattern.`);
  protected size = () => plural(this.puzzle!.hidden.length, 'hidden ingredient');

  step(): void {
    if (!this.puzzle) return;
    this.a.step();
    if (this.b.steps === this.a.steps - 1) this.b.step();
  }
  render(): void {
    if (!this.puzzle) return;
    // After a change, the new mixture is grown quickly until it is as old as the target.
    const start = performance.now();
    while (this.b.steps < this.a.steps && performance.now() - start < 9) this.b.step();
    gradient(looks.get('chemistry'), this.ramp);
    this.draw(this.target, this.a);
    this.draw(this.mine, this.b);
  }
  private draw(dish: Dish, sim: ChemistrySim): void {
    const px = new Uint32Array(this.data.data.buffer);
    for (let i = 0; i < px.length; i++) px[i] = this.ramp[Math.min(255, (sim.v[i]! * sim.gain * 255) | 0)]!;
    this.pixels.putImageData(this.data, 0, 0);
    dish.ctx.imageSmoothingEnabled = true;
    dish.ctx.imageSmoothingQuality = 'high';
    dish.ctx.drawImage(this.image, 0, 0, dish.canvas.width, dish.canvas.height);
    dish.drawCursor();
  }
  refresh(): void {
    if (!this.puzzle) return;
    [this.a, this.b].forEach((sim, i) => fill(this.outs[i]!, h('span', { class: 'readout-label' }, 'Covered'), h('span', null, h('b', null, `${Math.round(sim.coverage() * 100)}%`)), i === 1 && this.b.steps < this.a.steps && h('span', { class: 'readout-label' }, 'Catching up…')));
  }
  reset(): void {
    if (!this.puzzle) return;
    this.a.reset(this.puzzle.seed, recipeRules(this.puzzle.recipe));
    this.b.reset(this.puzzle.seed, recipeRules(this.mix));
  }
  steps = () => this.a.steps;
  snapshot(): unknown {
    return { sim: this.a.snapshot(), puzzle: this.puzzle };
  }
  restore(s: never): void {
    const { sim, puzzle } = s as { sim: ReturnType<ChemistrySim['snapshot']>; puzzle: RecipePuzzle };
    if (puzzle !== this.puzzle || !puzzle) return;
    this.a.restore(sim);
    if (this.b.steps > this.a.steps) this.b.reset(puzzle.seed, recipeRules(this.mix));
  }
  /** Yours to keep once you have found it. */
  specimen(): Specimen | null {
    return this.solved && this.puzzle ? { mode: 'chemistry', name: specimenName(this.puzzle.seed), seed: this.puzzle.seed, rules: recipeRules(this.puzzle.recipe) } : null;
  }
}
