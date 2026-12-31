import { inkOf } from '../data/harmony';
import type { SigilDef } from '../data/sigils';
import type { CompiledCast, CompileResult, Diagnostic } from '../magic/compiler';
import { h } from './dom';
import { LETTER_GAP, LETTER_KERN, LETTER_SHAPES } from './letters';

/**
 * The Weaver's tool, drawn in code: torn cloth, the woven wordmark, the cord of the main menu and the threads of the
 * Loom. Everything here is inline SVG or a clip path, built once when a screen opens; nothing is redrawn per frame.
 */
const NS = 'http://www.w3.org/2000/svg';

function svg(cls: string, viewBox: string, stretch = false): SVGSVGElement {
  const el = document.createElementNS(NS, 'svg');
  el.setAttribute('class', cls);
  el.setAttribute('viewBox', viewBox);
  el.setAttribute('aria-hidden', 'true');
  if (stretch) el.setAttribute('preserveAspectRatio', 'none');
  return el;
}

function strand(d: string, cls = '', color = ''): SVGPathElement {
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  p.setAttribute('vector-effect', 'non-scaling-stroke');
  if (cls) p.setAttribute('class', cls);
  if (color) p.style.stroke = color;
  return p;
}

/** Small seeded generator: the same tear every time a screen opens. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ------------------------------------------------------------------ torn cloth
/** Where the tear runs (% of the cloth's width) at a few heights (% of its height), from top to bottom. */
const TEAR: Record<'menu' | 'hero', ReadonlyArray<readonly [number, number]>> = {
  menu: [[0, 97], [16, 90], [34, 94], [52, 74], [68, 66], [84, 76], [100, 71]],
  hero: [[0, 93], [22, 96], [48, 91], [76, 96], [100, 92]],
};

function tearAt(line: ReadonlyArray<readonly [number, number]>, y: number): number {
  for (let i = 1; i < line.length; i++) {
    const [y1, x1] = line[i];
    const [y0, x0] = line[i - 1];
    if (y > y1) continue;
    const k = (y - y0) / (y1 - y0);
    return x0 + (x1 - x0) * k * k * (3 - 2 * k);
  }
  return line[line.length - 1][1];
}

/** A sheet of dark cloth with one torn edge and its loose weft threads. CSS mirrors it for a tear on the left. */
export function tornCloth(kind: 'menu' | 'hero'): HTMLElement {
  const rnd = seeded(kind === 'menu' ? 11 : 29);
  const line = TEAR[kind];
  const edge: Array<[number, number]> = [];
  // Cloth rips along its threads: runs of nearly straight edge, then a sudden step to another thread.
  let rip = 0;
  for (let y = 0; y <= 100; y += 0.8) {
    if (rnd() < 0.3) rip = (rnd() - 0.5) * 4.4;
    edge.push([tearAt(line, y) + rip + (rnd() - 0.5) * 0.7, y]);
  }
  const body = h('div', { class: 'cloth-body', style: { clipPath: `polygon(0 0, ${edge.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(1)}%`).join(', ')}, 0 100%)` } });
  const fringe = svg('cloth-fringe', '0 0 100 100', true);
  const strands = ['', '', ''];
  for (const [x, y] of edge) {
    for (let i = 0; i < 3; i++) {
      const yy = y + rnd() * 0.8;
      const len = 0.4 + rnd() ** 3 * 9;
      const sag = rnd() * len * 0.12;
      const k = len > 5 ? 2 : i % 2;
      strands[k] += `M${(x - 1).toFixed(2)} ${yy.toFixed(2)}C${(x + len * 0.4).toFixed(2)} ${yy.toFixed(2)} ${(x + len * 0.7).toFixed(2)} ${(yy + sag * 0.3).toFixed(2)} ${(x + len).toFixed(2)} ${(yy + sag).toFixed(2)}`;
    }
  }
  fringe.append(strand(strands[0]), strand(strands[1], 'mid'), strand(strands[2], 'pale'));
  return h('div', { class: `cloth cloth-${kind}`, 'aria-hidden': 'true' }, body, fringe);
}

// ------------------------------------------------------------------ main menu
/** Where the thread runs through a letter, in its box of 100 units: under the first, over the next. */
const THREAD_LOW = 78, THREAD_HIGH = 26, THREAD_MID = 52;

function part(tag: 'g' | 'path', cls: string, attrs: Record<string, string> = {}): SVGElement {
  const el = document.createElementNS(NS, tag);
  el.setAttribute('class', cls);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

/**
 * The wordmark, in the game's own letters (ui/letters.ts): one thread weaves over a letter and under the next, and a needle
 * leads it into the scene. `sewn` adds the outline of each letter as a stitch, for the opening.
 */
export function wordmark(text: string, sewn = false): HTMLElement {
  const letters = [...text];
  const under = part('g', 'under'), over = part('g', 'over');
  let x = 0;
  let d = `M0 ${THREAD_MID}`;
  letters.forEach((c, i) => {
    const { width, path } = LETTER_SHAPES[c];
    const next = x + width + (i === letters.length - 1 ? 0 : LETTER_KERN[c + letters[i + 1]] ?? LETTER_GAP);
    const g = part('g', 'letter', { transform: `translate(${x} 0)`, style: `--i: ${i}` });
    g.append(part('path', 'ink', { d: path }));
    if (sewn) g.append(part('path', 'sew', { d: path, pathLength: '1' }));
    (i % 2 ? over : under).append(g);
    d += `Q${x + width / 2} ${i % 2 ? THREAD_HIGH : THREAD_LOW} ${next} ${THREAD_MID}`;
    x = next;
  });
  // The thread comes in taut from the edge of the screen and leaves taut to the needle.
  const mark = svg('logo-mark', `0 -14 ${x} 138`);
  mark.append(under, part('path', 'thread-gap', { d }), part('path', 'thread', { d: `M-900 ${THREAD_MID}H-60C-24 ${THREAD_MID} -16 ${THREAD_MID - 9}${d.replace('M', ' ')}H${x + 60}`, pathLength: '1' }), over);
  return h('div', { class: `wordmark${sewn ? ' sewn' : ''}` },
    h('h1', { class: 'logo', 'aria-label': text }, mark),
    h('div', { class: 'logo-needle', 'aria-hidden': 'true' }),
  );
}

/** The two halves of the cloth that close over a world and open on the next one; they meet along one torn seam. */
export function foldedCloth(): HTMLElement[] {
  const rnd = seeded(71);
  const seam: Array<[number, number]> = [];
  let rip = 0;
  for (let x = 0; x <= 100; x += 0.7) {
    if (rnd() < 0.28) rip = (rnd() - 0.5) * 2.6;
    seam.push([x, rip + (rnd() - 0.5) * 0.7]);
  }
  seam.push([100, rip]);
  // Each half is 60 % of the window; the seam lies 10 % from its inner edge, and the lower half goes on under the upper one.
  const half = (side: 'top' | 'bottom') => {
    const y = (v: number) => (side === 'top' ? 83.4 + v : 14 + v);
    const line = seam.map(([x, v]) => `${x.toFixed(1)}% ${y(v).toFixed(2)}%`);
    const body = h('div', { class: 'cloth-body', style: { clipPath: `polygon(${side === 'top' ? `0 0, 100% 0, ${[...line].reverse().join(', ')}, 0 83.4%` : `${line.join(', ')}, 100% 14%, 100% 100%, 0 100%`})` } });
    const fringe = svg('cloth-fringe', '0 0 100 100', true);
    const strands = ['', '', ''];
    for (const [x, v] of seam) for (let i = 0; i < 2; i++) {
      const at = x + rnd() * 0.7, len = (0.5 + rnd() ** 3 * 9) * (side === 'top' ? 1 : -1), sway = (rnd() - 0.5) * 1.2, k = Math.abs(len) > 5 ? 2 : i;
      strands[k] += `M${at.toFixed(2)} ${(y(v) - Math.sign(len)).toFixed(2)}C${at.toFixed(2)} ${(y(v) + len * 0.4).toFixed(2)} ${(at + sway * 0.4).toFixed(2)} ${(y(v) + len * 0.7).toFixed(2)} ${(at + sway).toFixed(2)} ${(y(v) + len).toFixed(2)}`;
    }
    fringe.append(strand(strands[0]), strand(strands[1], 'mid'), strand(strands[2], 'pale'));
    return h('div', { class: `cloth fold fold-${side}` }, body, fringe);
  };
  return [half('bottom'), half('top')];
}

/** One menu item's stretch of the hanging cord. It hangs straight, and focus pulls it aside to the item (CSS transform). */
export function cordSegment(): SVGSVGElement {
  const el = svg('cord', '0 0 40 40', true);
  el.append(strand('M0 0C0 13 30 20 36 20C30 20 0 27 0 40'));
  return el;
}

/** The drop spindle that keeps the menu's cord taut. */
export function dropSpindle(): SVGSVGElement {
  const el = svg('spindle', '0 0 32 72');
  el.append(
    strand('M16 0V20', 'cord-end'),
    strand('M16 16V68', 'shaft'),
    strand('M10 24C10 22 22 22 22 24L20.5 44H11.5Z', 'wound'),
    strand('M10.4 28L21.6 26M10.6 32L21.4 30M10.9 36L21.1 34M11.2 40L20.8 38', 'turns'),
    strand('M5 46C5 44.4 27 44.4 27 46V48.4C27 50 5 50 5 48.4Z', 'whorl'),
  );
  return el;
}

// ------------------------------------------------------------------ the Loom
/** The cast each slot is drawn with. An empty slot between two sigils of one cast stays inside that cast. */
export function castSpans(compiled: CompileResult): Map<number, number> {
  const out = new Map<number, number>();
  compiled.casts.forEach((c, i) => {
    for (let s = Math.min(...c.slots); s <= Math.max(...c.slots); s++) out.set(s, i);
  });
  return out;
}

export interface LoomThread {
  /** Slot the thread starts from, and the slots of the payloads it runs into (none: it hangs loose). */
  from: number;
  to: number[];
  /** Color of an element's thread; other sigils keep the color of their kind. */
  color: string | null;
  kind: 'modifier' | 'element' | 'multicast';
}

/**
 * Which sigil of a cast feeds which payload, read from the compiled cast and its diagnostics: a modifier or element
 * reaches every payload of its cast that it affects (also one to its left), a multicast reaches the payloads it draws.
 */
export function castThreads(cast: CompiledCast, sigilAt: (slot: number) => SigilDef | null, diagnostics: readonly Diagnostic[]): LoomThread[] {
  const dead = new Set(diagnostics.filter((d) => d.code === 'wastedSigil' || d.code === 'noEffect' || d.code === 'conversionWithoutElement').map((d) => d.slot));
  const payloads = new Set(cast.nodes.map((n) => n.slot));
  const seen = new Set<string>();
  const out: LoomThread[] = [];
  for (const slot of cast.slots) {
    const s = sigilAt(slot);
    if (!s || payloads.has(slot) || s.kind === 'delivery') continue;
    let to: number[] = [];
    let color: string | null = null;
    if (s.kind === 'element' && s.element) {
      const e = s.element;
      color = `#${inkOf(e).toString(16).padStart(6, '0')}`;
      if (!seen.has(e)) to = cast.nodes.filter((n) => n.elements.includes(e)).map((n) => n.slot);
      seen.add(e);
    } else if (s.kind === 'multicast') to = cast.nodes.filter((n) => n.slot > slot).map((n) => n.slot);
    else to = cast.nodes.filter((n) => !s.affects || s.affects.includes(n.kind)).map((n) => n.slot);
    out.push({ from: slot, to: dead.has(slot) ? [] : to, color, kind: s.kind as LoomThread['kind'] });
  }
  return out;
}

/** Peg width and gap in drawing units: the CSS keeps the same 5:1 ratio (`--peg` and its gap). */
const PEG = 50;
const STEP = 60;
const RISE = 40;

/** The threads above one cast's pegs: each rises from its sigil, runs along its own level and drops into its payloads. */
export function threadPlan(slots: readonly number[], threads: readonly LoomThread[]): SVGSVGElement {
  const el = svg('peg-threads', `0 0 ${Math.max(1, slots.length) * STEP - (STEP - PEG)} ${RISE}`, true);
  const x = (slot: number) => slots.indexOf(slot) * STEP + PEG / 2;
  const n = threads.length;
  const pitch = Math.min(5, 28 / Math.max(1, n));
  threads.forEach((th, i) => {
    const a = x(th.from);
    const level = 5 + i * pitch;
    if (!th.to.length) {
      el.append(strand(`M${a} ${RISE}V${RISE - 14}q0 -6 4 -7M${a} ${RISE - 14}q0 -6 -4 -8`, `loose ${th.kind}`));
      return;
    }
    let d = '';
    for (const slot of th.to) {
      const b = x(slot) + (i - (n - 1) / 2) * 4;
      const r = Math.sign(b - a) * 5;
      d += `M${a} ${RISE}V${level + 5}Q${a} ${level} ${a + r} ${level}H${b - r}Q${b} ${level} ${b} ${level + 5}V${RISE}`;
    }
    el.append(strand(d, 'halo'), strand(d, th.kind, th.color ?? ''));
  });
  return el;
}
