import type { OrnamentId } from '../../narrative/types';

/**
 * The ink ornaments of the codex, drawn in code: one hand per chapter (spec docs/chronicles/CHRONICLES_SPEC.md §6).
 * `roots` grows thorned roots out of the corners, `stars` charts a sky. Everything uses `currentColor`.
 */
const NS = 'http://www.w3.org/2000/svg';

function svg(cls: string, viewBox: string, body: string): SVGSVGElement {
  const el = document.createElementNS(NS, 'svg');
  el.setAttribute('class', cls);
  el.setAttribute('viewBox', viewBox);
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = body;
  return el;
}

const n = (v: number) => v.toFixed(1);

/** One root: a tapering curve with thorns on alternating sides and a curl at its end. */
function root(points: ReadonlyArray<readonly [number, number]>, width: number): string {
  const [a, b, c, d] = points;
  const at = (t: number) => {
    const u = 1 - t;
    return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]);
  };
  const left: string[] = [], right: string[] = [];
  let thorns = '';
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, [x, y] = at(t), [x2, y2] = at(Math.min(1, t + 0.02)), [x1, y1] = at(Math.max(0, t - 0.02));
    const l = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / l, ny = (x2 - x1) / l;
    const w = width * (1 - t * 0.86) * (0.85 + 0.15 * Math.sin(i * 2.3));
    left.push(`${n(x + nx * w)} ${n(y + ny * w)}`);
    right.unshift(`${n(x - nx * w)} ${n(y - ny * w)}`);
    if (i % 3 === 1 && i < 13) {
      const s = i % 2 ? 1 : -1, h = 5.5 + width * 1.4;
      thorns += `<path d="M${n(x + nx * w * s)} ${n(y + ny * w * s)}q${n(nx * h * s * 0.3 + ny * 2)} ${n(ny * h * s * 0.3 - nx * 2)} ${n(nx * h * s + ny * 5)} ${n(ny * h * s - nx * 5)}q${n(-ny * 4 - nx * h * s * 0.5)} ${n(nx * 4 - ny * h * s * 0.5)} ${n(-ny * 9 - nx * h * s)} ${n(nx * 9 - ny * h * s)}z"/>`;
    }
  }
  return `<path d="M${left.join('L')}L${right.join('L')}Z"/>${thorns}`;
}

const ROOT_CORNER = `<g fill="currentColor">${root([[4, 4], [60, 0], [96, 22], [168, 10]], 3.4)}${root([[4, 4], [0, 60], [22, 96], [10, 168]], 3.4)}${root([[8, 8], [40, 34], [30, 62], [62, 58]], 2.3)}</g>`
  + '<g fill="none" stroke="currentColor" stroke-width="1.1"><path d="M62 58c10-1 13 9 6 13s-14-3-10-8"/><path d="M168 10c9-1 12 7 6 10s-11-3-7-7"/><path d="M10 168c-1 9 7 12 10 6s-3-11-7-7"/></g>';

const STAR = (x: number, y: number, r: number) => `<path fill="currentColor" stroke="none" d="M${n(x)} ${n(y - r)}L${n(x + r * 0.22)} ${n(y - r * 0.22)}L${n(x + r)} ${n(y)}L${n(x + r * 0.22)} ${n(y + r * 0.22)}L${n(x)} ${n(y + r)}L${n(x - r * 0.22)} ${n(y + r * 0.22)}L${n(x - r)} ${n(y)}L${n(x - r * 0.22)} ${n(y - r * 0.22)}Z"/>`;
const DOTS = (list: ReadonlyArray<readonly [number, number]>) => list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="currentColor" stroke="none"/>`).join('');
const TICKS = Array.from({ length: 19 }, (_, i) => {
  const a = (i / 18) * (Math.PI / 2), r = i % 3 ? 92 : 86;
  return `M${n(6 + Math.cos(a) * r)} ${n(6 + Math.sin(a) * r)}L${n(6 + Math.cos(a) * 98)} ${n(6 + Math.sin(a) * 98)}`;
}).join('');
const STAR_CORNER = `<g fill="none" stroke="currentColor" stroke-width="1.1"><path d="M104 6A98 98 0 0 1 6 104M72 6A66 66 0 0 1 6 72M6 6H176M6 6V176"/><path d="${TICKS}"/><path stroke-dasharray="2 4" d="M20 38L44 26L58 48L36 66M44 26L78 34L132 22M36 66L28 128"/>${DOTS([[20, 38], [58, 48], [36, 66], [132, 22], [28, 128]])}${STAR(44, 26, 9)}${STAR(78, 34, 6)}</g>`;

const CORNERS: Record<OrnamentId, string> = { roots: ROOT_CORNER, stars: STAR_CORNER };

export function corner(o: OrnamentId, at: 'tl' | 'tr' | 'bl' | 'br'): SVGSVGElement {
  return svg(`orn-corner ${at}`, '0 0 180 180', CORNERS[o]);
}

const DIVIDERS: Record<OrnamentId, string> = {
  roots: `<g fill="currentColor">${root([[104, 14], [70, 2], [46, 24], [4, 13]], 2.2)}${root([[136, 14], [170, 2], [194, 24], [236, 13]], 2.2)}<path d="M120 3c7 5 8 13 0 22c-8-9-7-17 0-22z"/></g>`,
  stars: `<g fill="none" stroke="currentColor" stroke-width="1.1"><path d="M6 14H100M140 14H234"/>${DOTS([[6, 14], [234, 14], [62, 14], [178, 14]])}${STAR(120, 14, 12)}<path d="M104 14A16 16 0 0 1 136 14" stroke-dasharray="2 3"/></g>`,
};

export function divider(o: OrnamentId): SVGSVGElement {
  return svg('orn-divider', '0 0 240 28', DIVIDERS[o]);
}

/** Each chapter's emblem: the mark on its cover, its boss page and its place in the index. */
const EMBLEMS: Record<string, string> = {
  // A lamp held in a cage of ribs, roots for a handle.
  'biome.forgotten_forest': '<g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M50 8C34 18 30 28 22 26M50 8C66 18 70 28 78 26M50 8V26"/><path d="M36 30H64L70 40H30Z" fill="currentColor"/><path d="M32 42C26 56 28 70 40 80M68 42C74 56 72 70 60 80M41 42C38 56 39 70 45 80M59 42C62 56 61 70 55 80"/><path d="M38 82H62"/><path d="M50 82C48 90 40 88 34 95M50 82C52 90 60 88 66 95M50 82V96"/></g><path fill="currentColor" d="M50 46c6 7 8 13 5 19c-1 4-9 4-10 0c-3-6-1-12 5-19z"/>',
  // The chart's ring, with one star outside it.
  'char.orin': `<g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="46" cy="56" r="30"/><circle cx="46" cy="56" r="19" stroke-dasharray="2 6"/><path stroke-width="2.4" d="M28 50L42 66L60 46L74 28"/>${STAR(80, 20, 14)}</g><g fill="currentColor"><circle cx="28" cy="50" r="4"/><circle cx="42" cy="66" r="4"/><circle cx="60" cy="46" r="4"/></g>`,
};

export function emblem(chapterId: string): SVGSVGElement {
  return svg('orn-emblem', '0 0 100 100', EMBLEMS[chapterId] ?? '');
}

/** A thread knotted and sealed: stands on pages that are bound but not open yet. */
export function seal(): SVGSVGElement {
  return svg('orn-seal', '0 0 120 120', '<g fill="none" stroke="currentColor" stroke-width="2"><path d="M60 0V26M60 94V120M0 60H26M94 60H120"/><path d="M60 16C70 24 84 22 92 32C100 40 98 52 104 60C98 68 100 80 92 88C84 98 70 96 60 104C50 96 36 98 28 88C20 80 22 68 16 60C22 52 20 40 28 32C36 22 50 24 60 16Z" fill="currentColor" fill-opacity=".9"/></g><path fill="none" stroke="var(--parch, #e6cf9e)" stroke-width="2.4" stroke-linecap="round" d="M44 58C44 40 76 40 76 58M40 58H80V80H40ZM60 66V73"/>');
}

/** The metal corners and clasp of the cover. */
export function coverMetal(): SVGSVGElement {
  const c = '<path d="M6 6H84C70 14 62 20 58 34C44 30 34 44 34 58C20 62 14 70 6 84Z" fill="url(#kzs-metal)" stroke="#2a1c0e" stroke-width="1.5"/><circle cx="20" cy="20" r="4.5" fill="#f3d795" stroke="#4a3216"/><path d="M14 40C26 34 34 26 40 14" fill="none" stroke="#5b3f1c" stroke-width="1.6"/>';
  const at = (t: string) => `<g transform="${t}">${c}</g>`;
  return svg('cover-metal', '0 0 600 800', `<defs><linearGradient id="kzs-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0cf86"/><stop offset=".45" stop-color="#a87a35"/><stop offset="1" stop-color="#5e3f1b"/></linearGradient></defs>`
    + `<g fill="none" stroke="#b98a45" stroke-width="2.4"><rect x="34" y="34" width="532" height="732" rx="6"/><rect x="46" y="46" width="508" height="708" rx="4" stroke-width="1" stroke-dasharray="1 5"/><circle cx="300" cy="360" r="146"/><circle cx="300" cy="360" r="158" stroke-width="1" stroke-dasharray="2 7"/><path d="M300 190V46M300 530V754M142 360H46M458 360H554" stroke-width="1.2"/></g>`
    + at('') + at('translate(600 0) scale(-1 1)') + at('translate(0 800) scale(1 -1)') + at('translate(600 800) scale(-1 -1)'));
}
