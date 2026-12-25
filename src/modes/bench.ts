import { BENCH, benchSpec, readKnob, settings, tippingPoint, writeKnob, type BenchMode, type Knob, type Measure } from '../sim/bench';
import type { Specimen } from '../store/codec';
import { button, dialog, field, select } from '../ui/controls';
import { fill, h, plural } from '../ui/dom';
import { NAMES } from '../ui/overview';
import type { BenchRequest } from './bench.worker';
import type { ModeId } from './mode';

export const hasBench = (id: ModeId): id is BenchMode => id in BENCH;
const POINTS = 20;
interface Result {
  at: number;
  values: Record<string, number>;
}

const svg = (tag: string, attrs: Record<string, string | number>, ...kids: (Node | string)[]) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...kids);
  return el;
};
const niceTop = (v: number): number => {
  const p = 10 ** Math.floor(Math.log10(v || 1));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((m) => m * p).find((x) => x >= v * 0.9999) ?? v;
};

/** Run the dish on screen at twenty settings of one slider, and draw what happened. */
export class ExperimentBench {
  private box = dialog('Experiment', 'wide bench');
  private crew: Worker[] = [];
  private run = 0;

  constructor(private o: { open: (s: Specimen) => void }) {
    this.box.onClose(() => this.stop());
  }
  private stop(): void {
    this.run++;
    for (const w of this.crew) w.terminate();
    this.crew = [];
  }

  open(s: Specimen): void {
    if (!hasBench(s.mode)) return;
    const mode = s.mode;
    const rules = structuredClone(s.rules) as object;
    const spec = benchSpec(mode, rules);
    let knob = spec.knobs[0]!;
    let measure = spec.measures[0]!;
    let xs: number[] = [];
    let results: Result[] = [];
    let total = 0;
    let chosen: number | null = null;

    const showX = (k: Knob, v: number) => (k.share ? `${Math.round(v * 100)}%` : String(+v.toFixed(4)));
    const showY = (m: Measure, v: number) => (m.share ? `${(v * 100).toFixed(m.digits ?? 0)}%` : `${v.toFixed(m.digits ?? 0)}${m.unit ?? ''}`);
    const status = h('p', { class: 'hint', role: 'status' });
    const finding = h('p', { class: 'finding' });
    const plot = h('div', { class: 'bench-plot' });
    const table = h('div', { class: 'table-scroll' });
    const openBtn = button({ icon: 'flask', label: 'Open this setting', onClick: () => {
      if (chosen === null) return;
      this.box.close();
      // Every run scatters its own start, so a pattern drawn by hand does not carry over.
      this.o.open({ ...s, cells: undefined, name: `${knob.label} ${showX(knob, xs[chosen]!)}`.slice(0, 60), rules: writeKnob(mode, rules, knob.key, xs[chosen]!) } as unknown as Specimen);
    } });
    const go = button({ icon: 'play', label: 'Run the experiment', kind: 'primary', onClick: () => start() });
    const pickKnob = select({ label: 'Change', options: spec.knobs.map((k) => ({ value: k.key, label: k.label })), value: knob.key, onChange: (v) => { knob = spec.knobs.find((k) => k.key === v)!; clear(); } });
    const pickMeasure = select({ label: 'Measure', options: spec.measures.map((m) => ({ value: m.key, label: m.label })), value: measure.key, onChange: (v) => { measure = spec.measures.find((m) => m.key === v)!; paint(); } });

    const runsAt = (i: number) => results.filter((r) => r.at === i).map((r) => r.values[measure.key]!);
    const means = () => xs.map((_, i) => { const v = runsAt(i); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; });

    const clear = () => {
      this.stop();
      [xs, results, total, chosen] = [settings(knob, POINTS), [], 0, null];
      paint();
    };
    const start = () => {
      clear();
      const id = this.run;
      const jobs: BenchRequest[] = [];
      // The ends and the middle come first, so the shape shows early.
      const order = xs.map((_, i) => i).sort((a, b) => (a * 7) % xs.length - (b * 7) % xs.length);
      for (let seed = 1; seed <= spec.seeds; seed++) for (const at of order) jobs.push({ id: at, mode, rules, key: knob.key, value: xs[at]!, seed });
      total = jobs.length;
      const fail = () => {
        if (this.run !== id) return;
        this.stop();
        status.textContent = 'The experiment stopped early. Run it again.';
        go.disabled = false;
      };
      this.crew = Array.from({ length: Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) }, () => {
        const w = new Worker(new URL('./bench.worker.ts', import.meta.url), { type: 'module' });
        const next = () => {
          const job = jobs.shift();
          if (job) w.postMessage(job);
          else w.terminate();
        };
        w.onmessage = ({ data }: MessageEvent<{ id: number; result: Record<string, number> }>) => {
          if (this.run !== id) return;
          results.push({ at: data.id, values: data.result });
          next();
          paint();
        };
        w.onerror = fail;
        next();
        return w;
      });
      paint();
    };

    const paint = () => {
      const busy = total > 0 && results.length < total;
      const ys = means();
      const full = total > 0 && !busy;
      go.disabled = busy;
      go.querySelector('span')!.textContent = busy ? 'Running…' : full ? 'Run it again' : 'Run the experiment';
      openBtn.hidden = chosen === null;
      openBtn.querySelector('span')!.textContent = chosen === null ? '' : `Open ${knob.label} ${showX(knob, xs[chosen]!)}`;
      status.textContent = busy ? `${results.length} of ${total} runs done` : full ? `${plural(total, 'run')}. Each dot is one run, and the line joins the averages. Click the chart to choose a setting.` : `Runs this dish at ${plural(xs.length, 'setting')} of ${knob.label}${spec.seeds > 1 ? `, ${spec.seeds} times each with different seeds` : ''}. Everything else stays the same.`;
      const tip = full ? tippingPoint(xs, ys) : null;
      const [lo, hi] = [Math.min(...ys), Math.max(...ys)];
      finding.hidden = !full;
      if (full) finding.textContent = hi - lo < (measure.share ? 0.02 : Math.abs(hi) * 0.03) ? `${measure.label} hardly changes, whatever ${knob.label} is set to.` : tip ? `The big change comes between ${showX(knob, tip.from)} and ${showX(knob, tip.to)}. That one step makes up ${Math.round(tip.share * 100)}% of the whole difference.` : `${measure.label} is highest at ${showX(knob, xs[ys.indexOf(hi)]!)} and lowest at ${showX(knob, xs[ys.indexOf(lo)]!)}, with no sudden jump.`;
      draw(ys);
      fill(table, results.length > 0 && h('table', { class: 'compare-table numbers' }, h('thead', null, h('tr', null, h('th', { scope: 'col' }, knob.label), h('th', { scope: 'col' }, `${measure.label}, average`), h('th', { scope: 'col' }, 'Each run'))), h('tbody', null, xs.map((x, i) => h('tr', null, h('th', { scope: 'row' }, showX(knob, x)), h('td', null, Number.isFinite(ys[i]!) ? showY(measure, ys[i]!) : '–'), h('td', null, runsAt(i).map((v) => showY(measure, v)).join(', ')))))));
    };

    const draw = (ys: number[]) => {
      // Drawn at its real size, so the words stay readable on a phone.
      const W = Math.max(280, plot.clientWidth || 640);
      const [H, L, R, T, B] = [Math.round(Math.min(400, Math.max(230, W * 0.45))), 54, 14, 16, 40];
      const all = results.map((r) => r.values[measure.key]!);
      const top = all.length ? niceTop(Math.max(...all, measure.share ? 0.01 : 0.001)) : 1;
      const px = (v: number) => L + ((v - knob.min) / (knob.max - knob.min)) * (W - L - R);
      const py = (v: number) => H - B - (v / top) * (H - T - B);
      const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${measure.label} at each setting of ${knob.label}. The same numbers are in the table below.` });
      for (const t of [0, 0.5, 1]) chart.append(svg('line', { class: 'grid', x1: L, x2: W - R, y1: py(t * top), y2: py(t * top) }), svg('text', { x: L - 8, y: py(t * top) + 4, 'text-anchor': 'end' }, all.length ? showY(top * 0.5 < 1 && !measure.share ? { ...measure, digits: Math.max(1, measure.digits ?? 0) } : measure, t * top) : ''));
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const v = knob.min + t * (knob.max - knob.min);
        chart.append(svg('text', { x: px(v), y: H - B + 18, 'text-anchor': t === 0 ? 'start' : t === 1 ? 'end' : 'middle' }, showX(knob, +v.toFixed(3))));
      }
      chart.append(svg('text', { class: 'axis', x: (L + W - R) / 2, y: H - 4, 'text-anchor': 'middle' }, knob.label));
      if (!total) chart.append(svg('text', { class: 'blank', x: (L + W - R) / 2, y: (T + H - B) / 2 - 20, 'text-anchor': 'middle' }, 'Press Run the experiment to draw the graph'));
      const now = readKnob(mode, rules, knob.key);
      if (now >= knob.min && now <= knob.max) chart.append(svg('line', { class: 'now', x1: px(now), x2: px(now), y1: T, y2: H - B }), svg('text', { x: Math.min(W - R - 60, Math.max(L + 4, px(now) + 5)), y: T + 8 }, 'Your dish'));
      for (const r of results) chart.append(svg('circle', { class: 'run', cx: px(xs[r.at]!), cy: py(r.values[measure.key]!), r: 3 }));
      const known = ys.flatMap((y, i) => (Number.isFinite(y) ? [`${px(xs[i]!)},${py(y)}`] : []));
      if (known.length > 1) chart.append(svg('polyline', { class: 'mean', points: known.join(' ') }));
      const mark = (i: number, cls: string) => (Number.isFinite(ys[i]!) ? [svg('line', { class: cls, x1: px(xs[i]!), x2: px(xs[i]!), y1: T, y2: H - B }), svg('circle', { class: `${cls} dot`, cx: px(xs[i]!), cy: py(ys[i]!), r: 5 })] : []);
      if (chosen !== null) chart.append(...mark(chosen, 'chosen'));
      const tip = h('div', { class: 'chart-tip', hidden: true });
      const hover = svg('g', {});
      chart.append(hover);
      const nearest = (e: PointerEvent | MouseEvent) => {
        const r = chart.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * W;
        return xs.reduce((best, v, i) => (Math.abs(px(v) - x) < Math.abs(px(xs[best]!) - x) ? i : best), 0);
      };
      chart.addEventListener('pointermove', (e) => {
        const i = nearest(e as PointerEvent);
        hover.replaceChildren(...mark(i, 'hover'));
        tip.hidden = !Number.isFinite(ys[i]!);
        if (tip.hidden) return;
        fill(tip, h('span', { class: 'chart-tip-step' }, `${knob.label} ${showX(knob, xs[i]!)}`), h('span', { class: 'chart-tip-row' }, measure.label, h('b', null, showY(measure, ys[i]!))));
        const at = (px(xs[i]!) / W) * plot.clientWidth;
        tip.style.left = `${at > plot.clientWidth / 2 ? at - tip.offsetWidth - 12 : at + 12}px`;
      });
      chart.addEventListener('pointerleave', () => { hover.replaceChildren(); tip.hidden = true; });
      chart.addEventListener('click', (e) => {
        if (!results.length) return;
        chosen = nearest(e as MouseEvent);
        paint();
      });
      plot.replaceChildren(chart as unknown as Node, tip);
    };

    fill(this.box.body,
      h('p', { class: 'lead' }, `This runs your dish many times, changing one slider and nothing else, so you can see what that slider really does. It starts from the ${NAMES[mode]} rules now on screen, “${s.name}”.`),
      h('div', { class: 'bench-bar' }, field('Change', pickKnob), field('Measure', pickMeasure), go),
      plot, finding, status, h('div', { class: 'row' }, openBtn),
      h('details', { class: 'bench-table' }, h('summary', null, 'See the numbers'), table));
    this.box.open();
    clear();
  }
}
