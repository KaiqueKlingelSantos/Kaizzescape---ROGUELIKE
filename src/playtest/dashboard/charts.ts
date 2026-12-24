import { h } from '../../ui/dom';

/**
 * Inline SVG charts, drawn at the card's real pixel width so text never scales. Bars grow from one baseline, wear one
 * hue, and carry one number at the tip; the rest is in the tooltip (hover and keyboard) and in the card's table.
 */
const NS = 'http://www.w3.org/2000/svg';
type Attrs = Record<string, string | number>;

function svg(tag: string, attrs: Attrs, ...children: Array<Node | string>): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...children);
  return el;
}

export interface Bar {
  label: string;
  value: number;
  /** The one number at the tip. */
  text: string;
  /** Tooltip: what it is made of. */
  detail: string;
  /** Uncertainty interval, on the same scale. */
  low?: number;
  high?: number;
}

export interface BarOptions {
  /** End of the scale. Omit it to fit the largest value. */
  max?: number;
  ticks: (max: number) => number[];
  tickText: (v: number) => string;
  /** What the chart shows, for screen readers. */
  title: string;
}

const BAR = 14;
const ROW = 46;
const LABEL_Y = 15;
const AXIS = 24;

/** Rounded at the tip, square at the baseline. */
function barPath(x: number, y: number, w: number, hgt: number): string {
  const r = Math.min(4, w);
  return `M${x} ${y}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${y + hgt - r}a${r} ${r} 0 0 1 ${-r} ${r}H${x}Z`;
}

export function barChart(bars: readonly Bar[], width: number, o: BarOptions): SVGElement {
  const max = o.max ?? Math.max(1e-9, ...bars.map((b) => b.value));
  const ticks = o.ticks(max);
  const top = Math.max(max, ...ticks);
  const right = 58; // room for the number at the tip of a full bar
  const plot = Math.max(40, width - right);
  const x = (v: number) => (Math.min(v, top) / top) * plot;
  const height = bars.length * ROW + AXIS;
  const root = svg('svg', { width, height, viewBox: `0 0 ${width} ${height}`, role: 'group', 'aria-label': o.title, class: 'chart' });
  for (const t of ticks) {
    // Only behind the bars: a line through the names would make them harder to read.
    const lines = bars.map((_, i) => `M${x(t) + 0.5} ${i * ROW + 20}v${BAR + 5}`).join('');
    root.append(svg('path', { d: lines, class: t === 0 ? 'axis' : 'grid' }));
    root.append(svg('text', { x: x(t), y: height - 7, class: 'tick', 'text-anchor': t === 0 ? 'start' : 'middle' }, o.tickText(t)));
  }
  bars.forEach((b, i) => {
    const y = i * ROW;
    const by = y + 22;
    const w = Math.max(b.value > 0 ? 2 : 0, x(b.value));
    const g = svg('g', { class: 'bar', tabindex: 0, role: 'img', 'aria-label': `${b.label}: ${b.text}. ${b.detail}` });
    g.append(svg('rect', { x: 0, y: y + 2, width, height: ROW - 4, class: 'hit' }));
    g.append(svg('text', { x: 0, y: y + LABEL_Y, class: 'name' }, fit(b.label, width)));
    if (w > 0) g.append(svg('path', { d: barPath(0, by, w, BAR), class: 'fill' }));
    let tip = w;
    if (b.low !== undefined && b.high !== undefined) {
      const mid = by + BAR / 2 + 0.5;
      g.append(svg('path', { d: `M${x(b.low)} ${mid}H${x(b.high)}M${x(b.low)} ${mid - 4}v8M${x(b.high)} ${mid - 4}v8`, class: 'range-halo' }));
      g.append(svg('path', { d: `M${x(b.low)} ${mid}H${x(b.high)}M${x(b.low)} ${mid - 4}v8M${x(b.high)} ${mid - 4}v8`, class: 'range' }));
      tip = Math.max(tip, x(b.high));
    }
    g.append(svg('text', { x: tip + 8, y: by + BAR - 2, class: 'value' }, b.text));
    withTip(g, b.text, b.label, b.detail);
    root.append(g);
  });
  return root;
}

/** Cuts a label that would run out of the card; the whole name stays in the tooltip and the table. */
function fit(s: string, width: number): string {
  const most = Math.floor(width / 7.4);
  return s.length > most ? `${s.slice(0, Math.max(1, most - 1))}…` : s;
}

export interface Part { label: string; value: number; text: string; cls: string }

/** One whole split into parts, with its shares printed where they fit and a legend of names. */
export function segmentedBar(parts: readonly Part[], width: number, title: string): HTMLElement {
  const total = parts.reduce((n, p) => n + p.value, 0);
  const shown = parts.filter((p) => p.value > 0);
  const room = width - 2 * (shown.length - 1);
  const root = svg('svg', { width, height: 28, viewBox: `0 0 ${width} 28`, role: 'group', 'aria-label': title, class: 'chart' });
  let x = 0;
  for (const p of shown) {
    const w = (p.value / total) * room;
    const share = `${Math.round((p.value / total) * 100)} %`;
    const g = svg('g', { class: 'bar', tabindex: 0, role: 'img', 'aria-label': `${p.label}: ${share}, ${p.text}` });
    g.append(svg('rect', { x, y: 0, width: w, height: 28, rx: Math.min(4, w / 2), class: p.cls }));
    if (w > share.length * 8 + 16) g.append(svg('text', { x: x + 8, y: 19, class: 'on-fill' }, share));
    withTip(g, share, p.label, p.text);
    root.append(g);
    x += w + 2;
  }
  return h('div', null, root as unknown as Node, h('ul', { class: 'legend' }, ...parts.map((p) => h('li', null, h('i', { class: `swatch ${p.cls}` }), p.label))));
}

// ------------------------------------------------------------------ tooltip
const tipBox = h('div', { class: 'tip', role: 'presentation', hidden: true });
/** Puts the tooltip back beside the mark that has keyboard focus: focusing one off screen scrolls the page. */
let follow: (() => void) | null = null;

export function mountTooltip(): void {
  document.body.append(tipBox);
  window.addEventListener('scroll', () => { if (follow) follow(); else hideTip(); }, { passive: true });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });
}

function hideTip(): void {
  follow = null;
  tipBox.hidden = true;
}

/** Enhances only: everything in it is also in the table. Text goes in as text, never as HTML. */
function withTip(el: SVGElement, value: string, label: string, detail: string): void {
  const show = (cx: number, cy: number) => {
    tipBox.replaceChildren(h('b', { text: value }), h('span', { text: label }), h('small', { text: detail }));
    tipBox.hidden = false;
    const r = tipBox.getBoundingClientRect();
    tipBox.style.left = `${Math.max(8, Math.min(window.innerWidth - r.width - 8, cx + 12))}px`;
    tipBox.style.top = `${cy + r.height + 24 > window.innerHeight ? cy - r.height - 12 : cy + 16}px`;
  };
  el.addEventListener('pointermove', (e) => show(e.clientX, e.clientY));
  el.addEventListener('pointerleave', hideTip);
  el.addEventListener('focus', () => {
    follow = () => { const r = el.getBoundingClientRect(); show(r.left, r.bottom - 12); };
    follow();
  });
  el.addEventListener('blur', hideTip);
}

/** Round steps (1, 2 or 5 × 10ⁿ) from 0 to at least `max`. */
export function niceTicks(max: number, steps = 4): number[] {
  const raw = max / steps;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = 0; v < max + step * 0.999; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}
