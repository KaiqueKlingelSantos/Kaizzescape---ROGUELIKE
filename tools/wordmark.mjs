// Draws the letters of the name (docs/opening/PROPOSTA.md) and writes them to src/ui/letters.ts.
// A letter is a set of outlines in a box 100 units high (0 = cap line, 100 = base line); strokes are cut like needles:
// stems narrow at the waist, serifs end in a point, the I is the needle itself, and both Z are sewn by one bar.
// It also puts the name in index.html, so the first screen shows it before anything has loaded.
// Usage: node tools/wordmark.mjs [--sheet out.html]
import { readFileSync, writeFileSync } from 'node:fs';

const n = (v) => String(Math.round(v * 10) / 10);
const P = (...pts) => pts.map(([x, y]) => `${n(x)} ${n(y)}`).join(' ');
/** Always clockwise, like the curved outlines: where two parts of a letter overlap they add up instead of cutting a hole. */
function poly(...pts) {
  let area = 0;
  pts.forEach(([x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; area += x * v - u * y; });
  return `M${(area < 0 ? pts.reverse() : pts).map((p) => P(p)).join('L')}Z`;
}

/** A vertical stem around `x`, narrow at the waist, with a cut serif at each end that has one. */
function stem(x, w, { top = 8, bottom = 8, y0 = 0, y1 = 100 } = {}) {
  const h = w / 2, waist = h - 1.6, mid = (y0 + y1) / 2;
  const a = top, b = bottom;
  return `M${P([x - h - a, y0 - 1.5])}L${P([x + h + a, y0 - 1.5])}Q${P([x + h + 0.6, y0 + 4], [x + h, y0 + 14])}Q${P([x + waist, mid], [x + h, y1 - 14])}Q${P([x + h + 0.6, y1 - 4], [x + h + b, y1 + 1.5])}`
    + `L${P([x - h - b, y1 + 1.5])}Q${P([x - h - 0.6, y1 - 4], [x - h, y1 - 14])}Q${P([x - waist, mid], [x - h, y0 + 14])}Q${P([x - h - 0.6, y0 + 4], [x - h - a, y0 - 1.5])}Z`;
}

/** A stroke along a curve (`at(t)` → [x, y]) as wide as `width(t)`. */
function brush(at, width, steps = 26) {
  const left = [], right = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, [x, y] = at(t), [x0, y0] = at(Math.max(0, t - 0.004)), [x1, y1] = at(Math.min(1, t + 0.004));
    const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l, w = width(t) / 2;
    left.push([x + nx * w, y + ny * w]);
    right.unshift([x - nx * w, y - ny * w]);
  }
  return poly(...left, ...right);
}
const bezier = (...p) => (t) => {
  const segs = (p.length - 1) / 3, s = Math.min(segs - 1, Math.floor(t * segs)), u = t * segs - s, v = 1 - u, q = p.slice(s * 3, s * 3 + 4);
  return [0, 1].map((k) => v ** 3 * q[0][k] + 3 * v * v * u * q[1][k] + 3 * v * u * u * q[2][k] + u ** 3 * q[3][k]);
};
/** Thin at both ends, `max` wide in the middle. */
const swell = (min, max, sharp = 1.2) => (t) => min + (max - min) * Math.sin(Math.PI * t) ** sharp;

const W = 14.5;
const LETTERS = {
  K: { w: 84, d: [
    stem(17, W),
    // The arm: a thin cut that ends in a serif.
    poly([24.5, 57], [24.5, 51], [61, 3.5], [54, -1.5], [80, -1.5], [68, 5], [32, 53.5]),
    // The leg goes under the base line and ends as the tail of a thread.
    `M${P([33.5, 43])}L${P([47, 38.5])}Q${P([64, 72], [78, 92])}Q${P([88, 105], [104, 112])}Q${P([84, 113], [70, 101])}Q${P([56, 87], [33.5, 43])}Z`,
  ] },
  A: { w: 92, d: [
    // Thin side, thick side, and a crossbar shaped like a needle that leaves the letter.
    poly([39.5, 8], [45, 20], [16.5, 96], [26, 101.5], [0, 101.5], [10, 96]),
    `M${P([36, -9])}L${P([50.5, 1])}L${P([84, 90])}Q${P([87, 98], [94, 101.5])}L${P([60, 101.5])}Q${P([69, 98], [66.5, 90])}Z`,
    `M${P([15, 69.5])}Q${P([44, 61], [73, 66.2])}Q${P([44, 67.5], [15, 69.5])}Z`,
  ] },
  I: { w: 36, d: [
    // The needle: an eye near the top, a point below the line.
    `M${P([3, -1.5])}L${P([33, -1.5])}Q${P([25.5, 4], [25.2, 16])}Q${P([24, 60], [25, 82])}Q${P([24, 104], [18, 122])}Q${P([12, 104], [11, 82])}Q${P([12, 60], [10.8, 16])}Q${P([10.5, 4], [3, -1.5])}Z`
    + `M${P([18, 10])}Q${P([14.6, 22], [18, 38])}Q${P([21.4, 22], [18, 10])}Z`,
  ] },
  Z: { w: 74, d: [
    `M${P([5, -1.5])}L${P([72, -1.5])}L${P([69, 5])}L${P([23, 5.4])}Q${P([12, 7], [6, 24])}Z`,
    poly([53.5, 3], [71, 1], [21.5, 97], [3.5, 99]),
    `M${P([3.5, 101.5])}L${P([6, 94.8])}L${P([52, 94.4])}Q${P([64, 92], [70, 75])}L${P([72, 101.5])}Z`,
  ] },
  E: { w: 68, d: [
    stem(17, W),
    `M${P([22, -1.5])}L${P([61, -1.5])}L${P([63, 22])}Q${P([57, 6], [44, 4.8])}L${P([22, 4.8])}Z`,
    // The middle arm is a thorn.
    `M${P([23, 45.5])}Q${P([40, 47], [58, 41.5])}Q${P([48, 50], [58, 58.5])}Q${P([40, 52], [23, 51.8])}Z`,
    `M${P([22, 95.2])}L${P([45, 95.2])}Q${P([59, 94], [67, 75])}L${P([62, 101.5])}L${P([22, 101.5])}Z`,
  ] },
  S: { w: 64, d: [
    brush(bezier([55, 17], [46, -6], [8, -4], [9, 25], [10, 50], [56, 46], [55, 74], [54, 106], [13, 106], [6, 79]), (t) => 3.4 + 13 * Math.sin(Math.PI * t) ** 2.4, 48),
    poly([52.5, -3.5], [58.5, 28], [49, 15], [47, 8]),
    poly([9, 103.5], [2.5, 71], [12.5, 85], [15, 93]),
  ] },
  C: { w: 90, d: [
    brush(bezier([82, 21], [64, -10], [9, -6], [9, 50], [9, 106], [64, 110], [84, 78]), (t) => 3.6 + 13.4 * Math.sin(Math.PI * t) ** 1.7, 48),
    poly([80, -3.5], [86, 30], [75, 16], [73, 8]),
  ] },
  P: { w: 70, d: [
    stem(17, W),
    // The bowl does not close: the thread goes through the gap.
    brush(bezier([20, 1.6], [78, -5], [80, 56], [31, 54.5]), (t) => 5.2 + 10.4 * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 1.6 - 2.4 * t, 34),
  ] },
};

/** Room between two letters; both Z share their bars, as if one stitch held them. */
const GAP = 9, KERN = { ZZ: -4, KA: 6, AI: 5, PE: 6, CA: 3, AP: 4 };

const file = `/** The letters of the name, drawn by tools/wordmark.mjs: outlines in a box 100 units high (do not edit by hand). */
export const LETTER_SHAPES: Readonly<Record<string, { width: number; path: string }>> = {
${Object.entries(LETTERS).map(([k, l]) => `  ${k}: { width: ${l.w}, path: '${l.d.join('')}' },`).join('\n')}
};
/** Room after a letter, by default and before certain letters. */
export const LETTER_GAP = ${GAP};
export const LETTER_KERN: Readonly<Record<string, number>> = ${JSON.stringify(KERN).replace(/"/g, '').replace(/:/g, ': ').replace(/,/g, ', ').replace('{', '{ ').replace('}', ' }')};
`;
writeFileSync(new URL('../src/ui/letters.ts', import.meta.url), file);

/** The whole name as one picture, for places without the game's code. */
function mark(word, attrs) {
  let x = 0, g = '';
  for (const [i, c] of [...word].entries()) { g += `<path transform="translate(${n(x)})" d="${LETTERS[c].d.join('')}"/>`; x += LETTERS[c].w + (KERN[c + word[i + 1]] ?? GAP); }
  return `<svg ${attrs} viewBox="0 -14 ${n(x - GAP)} 138" fill="currentColor">${g}</svg>`;
}
const index = new URL('../index.html', import.meta.url);
writeFileSync(index, readFileSync(index, 'utf8').replace(/<div class="loading-mark"[^]*?<\/div>/, `<div class="loading-mark">${mark('KAIZZESCAPE', 'role="img" aria-label="KAIZZESCAPE"')}</div>`));

const sheet = process.argv.indexOf('--sheet');
if (sheet > 0) {
  const big = mark('KAIZZESCAPE', 'width="1440"'), small = mark('KAIZZESCAPE', 'width="300"');
  writeFileSync(process.argv[sheet + 1], `<body style="margin:20px;background:#12101a;color:#efe8da">${big}<br>${small}</body>`);
}
