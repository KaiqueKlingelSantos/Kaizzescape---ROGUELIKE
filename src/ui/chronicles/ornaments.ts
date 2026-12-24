import type { OrnamentId } from '../../narrative/types';

/**
 * The ink ornaments of the codex, drawn in code: one hand per chapter (spec docs/chronicles/CHRONICLES_SPEC.md §6).
 * the Forest's grows out of the corners, Orin's charts a sky, Brann's is forged link by link. Everything uses `currentColor`.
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

/** A line and what sits on it: the frame most hands share, in their own weight. */
const inked = (body: string, w = 1.3) => `<g fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
const solid = (body: string) => `<g fill="currentColor">${body}</g>`;
const rows = (count: number, each: (i: number) => string) => Array.from({ length: count }, (_, i) => each(i)).join('');
/** The same drawing along the top edge and, mirrored on the diagonal, down the side. */
const bothWays = (body: string) => `${body}<g transform="matrix(0 1 1 0 0 0)">${body}</g>`;

/** A bell hanging at x, y, its mouth `r` wide. */
const bellAt = (x: number, y: number, r: number) => `<path d="M${n(x - r)} ${n(y + r * 1.7)}C${n(x - r * 0.6)} ${n(y + r * 1.3)} ${n(x - r * 0.8)} ${n(y)} ${n(x)} ${n(y)}C${n(x + r * 0.8)} ${n(y)} ${n(x + r * 0.6)} ${n(y + r * 1.3)} ${n(x + r)} ${n(y + r * 1.7)}Z"/><circle cx="${n(x)}" cy="${n(y + r * 2)}" r="${n(r * 0.24)}"/>`;
/** Three lines of still water. */
const water = (x: number, y: number, w: number) => rows(3, (i) => `<path d="M${n(x + i * 6)} ${n(y + i * 5)}q${n(w / 8)} -3 ${n(w / 4)} 0t${n(w / 4)} 0t${n(w / 4)} 0"/>`);
const BELL_CORNER = inked(`${bothWays(`<path d="M6 6C40 14 64 4 100 12S150 8 172 10"/>${rows(3, (i) => `<path d="M${46 + i * 42} ${i === 1 ? 10 : 9}v${8 + i * 2}"/>`)}`)}${water(34, 62, 60)}`) + solid(bothWays(`${bellAt(46, 17, 9)}${bellAt(88, 20, 7)}${bellAt(130, 21, 5)}`));

/** A wall-walk with its merlons, nails at the joints. */
const MERLONS = `<path d="M6 6H176M14 20${rows(6, (i) => `V12H${26 + i * 26}V20H${40 + i * 26}`)}"/>`;
const RAMPART_CORNER = inked(`${bothWays(MERLONS)}<path d="M30 58C30 42 44 32 58 30C58 44 46 56 30 58ZM30 58L58 30"/><path d="M58 30L74 22M30 58L22 74"/>`, 1.4) + solid(`${bothWays(rows(6, (i) => `<path d="M${33 + i * 26} 23l3 3-3 3-3-3z"/>`))}<circle cx="64" cy="64" r="3"/>`);

/** Ruled lines with writing on them, and a flourish where the pen lifted. */
const SCRIPT_CORNER = inked(`${bothWays('<path d="M6 6H176M24 14H150" stroke-width=".9"/>')}${rows(4, (i) => { const y = 30 + i * 12, w = 92 - i * 22; return `<path d="M26 ${y}${rows(Math.floor(w / 8), (k) => `q2 -${3 + ((k * 7 + i * 3) % 4)} 4 0t${(k + i) % 4 === 3 ? 7 : 4} 0`)}"/>`; })}<path d="M26 82C22 104 34 118 26 138S14 160 24 170M26 82C38 90 34 104 24 104"/>`) + solid('<path d="M150 14c10-8 20-8 26-6c-6 6-16 8-26 6zM14 150c-8 10-8 20-6 26c6-6 8-16 6-26z"/>');

/** A border that broke and whose pieces stayed where they were. */
const SHARD_CORNER = solid(bothWays('<path d="M6 6L58 9L52 13L6 11ZM66 5L104 12L97 17L64 11ZM112 9L138 6L134 13L114 15ZM146 11L160 8L156 15Z"/><path d="M70 24L84 22L78 34ZM112 26L118 24L116 32Z"/>')) + inked('<path d="M26 26L54 34L44 52L62 66L50 78L30 60L34 42Z"/><path d="M54 34L66 26M62 66L78 70M30 60L22 72M44 52L30 60M44 52L54 34"/>', 1.1);

/** A narrow band, woven over and under. */
const weave = (x0: number, y: number, count: number) => rows(count, (i) => i % 2 ? `<path d="M${x0 + i * 9} ${y}v10M${x0 + i * 9 + 4} ${y}v10"/>` : `<path d="M${x0 + i * 9} ${y + 3}h7M${x0 + i * 9} ${y + 7}h7"/>`);
const WARP_CORNER = inked(`${bothWays(`<path d="M6 6H176M6 22H168"/>${weave(24, 9, 15)}`)}<rect x="6" y="6" width="16" height="16"/><path d="M22 22L70 70M30 22L78 58M22 30L58 78M38 22L82 48M22 38L48 82" stroke-width=".9"/>`, 1.1) + solid('<circle cx="70" cy="70" r="3.4"/><circle cx="78" cy="58" r="2.4"/><circle cx="58" cy="78" r="2.4"/>');

/** One thread, never cut, with a loop wherever it was in no hurry. */
const THREAD_CORNER = inked('<path d="M172 10C148 2 138 20 124 12S104 -2 100 12S122 24 116 10S78 4 66 14S44 24 40 34S24 62 14 66S2 78 10 116S-2 104 12 100S24 122 10 124S2 148 10 172"/><path d="M40 34C54 32 64 44 58 56S38 64 36 52S50 38 62 48" /><path d="M172 10c5 2 5 8 1 9M10 172c2 5 8 5 9 1"/>', 1.6) + solid('<path d="M52 66h22v4h-3v16h3v4H52v-4h3V70h-3z"/>') + '<g fill="none" stroke="var(--parch, #e6cf9e)" stroke-width="1"><path d="M55 74h16M55 78h16M55 82h16"/></g>';

/** Links on edge and links face on, by turns. */
const links = (x0: number, y: number, count: number) => rows(count, (i) => i % 2 ? `<path d="M${n(x0 + i * 13 + 2)} ${y}h9" stroke-width="3.6"/>` : `<rect x="${n(x0 + i * 13 - 2)}" y="${y - 5}" width="17" height="10" rx="5"/>`);
const CHAIN_CORNER = inked(bothWays(links(28, 12, 11)), 1.9) + inked('<circle cx="12" cy="12" r="8"/><path d="M34 34L66 66M58 74L66 66L74 58M52 68L58 62M28 28a9 9 0 1 0 .1 0z"/>', 2.2);

/** A hem: running stitches, and what a needle costs. */
const drop = (x: number, y: number, r: number) => `<path d="M${n(x)} ${n(y - r * 1.9)}C${n(x + r * 0.5)} ${n(y - r * 0.9)} ${n(x + r)} ${n(y - r * 0.4)} ${n(x + r)} ${n(y + r * 0.2)}A${n(r)} ${n(r)} 0 0 1 ${n(x - r)} ${n(y + r * 0.2)}C${n(x - r)} ${n(y - r * 0.4)} ${n(x - r * 0.5)} ${n(y - r * 0.9)} ${n(x)} ${n(y - r * 1.9)}Z"/>`;
const STITCH_CORNER = inked(`${bothWays('<path d="M6 6H176" /><path d="M20 15H168" stroke-dasharray="9 6" stroke-width="2"/>')}<path d="M22 88C30 46 46 30 88 22M88 22l12-4M22 88l-4 12" /><path d="M36 60l10 8M44 48l10 8M54 40l8 10M64 32l6 12" stroke-width="1.1"/>`, 1.3) + solid(`${drop(62, 70, 6)}${drop(80, 56, 4)}${drop(50, 88, 3.4)}`);

/** Things going round her, each at its own height. */
const ORBIT_CORNER = inked('<path d="M6 6H176M6 6V176" stroke-width=".9"/><ellipse cx="44" cy="44" rx="58" ry="17" transform="rotate(-45 44 44)"/><ellipse cx="44" cy="44" rx="40" ry="11" transform="rotate(-45 44 44)" stroke-dasharray="3 5"/><path d="M108 22q12-10 26 0q12 9 26 0M22 108q-10 12 0 26q9 12 0 26"/>') + solid('<path d="M36 36l12-5 7 8-3 12-13 3-7-9z"/><path d="M80 6l7 2 1 7-7 3-5-6zM4 84l4-6 7 1 1 8-7 3zM94 34l5-1 2 5-5 2zM34 96l1-5 5 1 0 5z"/>');

/** One cord, over itself and under itself, with no end that shows. */
const KNOT = 'M14 14C44 4 70 20 52 40S14 62 24 34S62 8 74 28S52 70 34 74S4 44 14 14Z';
const KNOT_CORNER = `<g fill="none" stroke-linejoin="round"><path d="${KNOT}" stroke="currentColor" stroke-width="5.4"/><path d="${KNOT}" stroke="var(--parch, #e6cf9e)" stroke-width="2.6"/></g>` + inked(bothWays('<path d="M76 12C96 2 106 22 126 12S156 4 172 12"/><path d="M76 16C96 26 106 6 126 16S156 24 172 14"/>'), 1.3);

const CORNERS: Record<OrnamentId, string> = {
  roots: ROOT_CORNER, bells: BELL_CORNER, ramparts: RAMPART_CORNER, script: SCRIPT_CORNER, shards: SHARD_CORNER, warp: WARP_CORNER,
  thread: THREAD_CORNER, chain: CHAIN_CORNER, stitches: STITCH_CORNER, stars: STAR_CORNER, orbits: ORBIT_CORNER, knots: KNOT_CORNER,
};

export function corner(o: OrnamentId, at: 'tl' | 'tr' | 'bl' | 'br'): SVGSVGElement {
  return svg(`orn-corner ${at}`, '0 0 180 180', CORNERS[o]);
}

const DIVIDERS: Record<OrnamentId, string> = {
  roots: `<g fill="currentColor">${root([[104, 14], [70, 2], [46, 24], [4, 13]], 2.2)}${root([[136, 14], [170, 2], [194, 24], [236, 13]], 2.2)}<path d="M120 3c7 5 8 13 0 22c-8-9-7-17 0-22z"/></g>`,
  stars: `<g fill="none" stroke="currentColor" stroke-width="1.1"><path d="M6 14H100M140 14H234"/>${DOTS([[6, 14], [234, 14], [62, 14], [178, 14]])}${STAR(120, 14, 12)}<path d="M104 14A16 16 0 0 1 136 14" stroke-dasharray="2 3"/></g>`,
  bells: inked('<path d="M6 8C40 14 70 4 104 9M136 9C170 4 200 14 234 8M120 1v5"/><path d="M40 22q8 -3 16 0t16 0M168 22q8 -3 16 0t16 0" stroke-width="1"/>') + solid(`${bellAt(120, 6, 9)}${bellAt(62, 10, 4)}${bellAt(178, 10, 4)}`),
  ramparts: inked('<path d="M6 18H40V10H50V18H60V10H70V18H80V10H90V18H104M136 18H150V10H160V18H170V10H180V18H190V10H200V18H234"/><path d="M120 3L132 14L120 25L108 14Z"/>', 1.5) + solid('<path d="M120 8L126 14L120 20L114 14Z"/>'),
  script: inked(`<path d="M6 18${rows(11, (k) => `q2 -${4 + (k * 5) % 5} 4 0t4 0`)}M146 18${rows(11, (k) => `q2 -${4 + (k * 7) % 5} 4 0t4 0`)}"/><path d="M104 20C116 -4 128 34 138 8"/>`) + solid('<path d="M138 8c4-6 8-7 11-6c-1 4-5 7-11 6z"/>'),
  shards: solid('<path d="M6 13L58 10L52 16ZM66 14L92 9L88 17ZM98 11L106 9L104 16ZM234 13L182 10L188 16ZM174 14L148 9L152 17ZM142 11L134 9L136 16Z"/><path d="M120 2L127 13L120 26L113 13Z"/>'),
  warp: inked(`<path d="M6 8H234M6 20H234"/>${rows(25, (i) => i % 2 ? `<path d="M${10 + i * 9} 9v10M${14 + i * 9} 9v10"/>` : `<path d="M${10 + i * 9} 12h7M${10 + i * 9} 16h7"/>`)}`, 1),
  thread: inked('<path d="M6 16C34 6 52 24 78 14S96 2 100 12S88 24 92 12S118 6 126 14S150 24 146 12S134 4 144 12S190 22 234 12"/>', 1.6),
  chain: inked(`${links(10, 14, 7)}${links(142, 14, 7)}<circle cx="114" cy="14" r="6"/><path d="M120 14h16M129 14v5M134 14v4"/>`, 1.9),
  stitches: inked('<path d="M8 14H102M138 14H232" stroke-dasharray="9 6" stroke-width="2"/>') + solid(`${drop(120, 17, 7)}`),
  orbits: inked('<path d="M6 14H88M152 14H234" stroke-width=".9"/><ellipse cx="120" cy="14" rx="28" ry="7"/>') + solid('<path d="M114 10l7-3 5 5-2 7-8 1-4-5zM146 7l4 1 0 4-4 0zM90 17l4-1 1 4-4 1z"/>'),
  knots: `<g fill="none"><path d="M96 14C104 0 116 0 120 14S136 28 144 14S124 0 120 14S104 28 96 14Z" stroke="currentColor" stroke-width="4.6"/><path d="M96 14C104 0 116 0 120 14S136 28 144 14S124 0 120 14S104 28 96 14Z" stroke="var(--parch, #e6cf9e)" stroke-width="2"/></g>` + inked('<path d="M6 12C30 4 50 22 88 14M6 16C30 24 50 6 88 14M234 12C210 4 190 22 152 14M234 16C210 24 190 6 152 14"/>'),
};

export function divider(o: OrnamentId): SVGSVGElement {
  return svg('orn-divider', '0 0 240 28', DIVIDERS[o]);
}

/** Each chapter's emblem: the mark on its cover, its boss page and its place in the index. */
const EMBLEMS: Record<string, string> = {
  // A lamp held in a cage of ribs, roots for a handle.
  'biome.forgotten_forest': '<g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M50 8C34 18 30 28 22 26M50 8C66 18 70 28 78 26M50 8V26"/><path d="M36 30H64L70 40H30Z" fill="currentColor"/><path d="M32 42C26 56 28 70 40 80M68 42C74 56 72 70 60 80M41 42C38 56 39 70 45 80M59 42C62 56 61 70 55 80"/><path d="M38 82H62"/><path d="M50 82C48 90 40 88 34 95M50 82C52 90 60 88 66 95M50 82V96"/></g><path fill="currentColor" d="M50 46c6 7 8 13 5 19c-1 4-9 4-10 0c-3-6-1-12 5-19z"/>',
  // A cracked bell with the water at its mouth.
  'biome.abyssal_catacombs': `${solid(bellAt(50, 14, 26))}${inked('<path d="M50 4v10M40 6h20"/><path d="M14 78q9 -6 18 0t18 0t18 0t18 0M22 88q7 -5 14 0t14 0t14 0t14 0"/>', 3)}<path d="M58 20l-6 12 7 6-6 14" fill="none" stroke="var(--parch, #e6cf9e)" stroke-width="2.4"/>`,
  // A visor with nobody behind it, under nine merlons.
  'biome.crimson_citadel': inked(`<path d="M14 24${rows(4, (i) => `V14H${24 + i * 20}V24H${34 + i * 20}`)}M14 24H86M22 30V56C22 76 36 86 50 94C64 86 78 76 78 56V30"/><path d="M50 34V88M30 50H70"/>`, 3.2) + solid('<path d="M30 46L46 50V56L30 54ZM70 46L54 50V56L70 54Z"/>'),
  // An open book held up by one line of its own writing.
  'biome.arcane_ruins': inked('<path d="M50 30C40 20 24 20 12 24V74C24 70 40 70 50 80C60 70 76 70 88 74V24C76 20 60 20 50 30ZM50 30V80"/><path d="M20 36q9-2 22 4M20 46q9-2 22 4M20 56q9-2 22 4M58 40q12-6 22-4M58 50q12-6 22-4" stroke-width="2.2"/><path d="M50 80V96M42 96H58"/>', 3) + STAR(50, 12, 8),
  // The mender's shears, open, with the thread still between them.
  'biome.void_dimension': inked('<path d="M30 10L60 66M70 10L40 66" stroke-width="5"/><circle cx="32" cy="80" r="12"/><circle cx="68" cy="80" r="12"/><path d="M6 26C24 18 36 34 50 26S78 18 94 28" stroke-width="2.2" stroke-dasharray="5 4"/>', 3.4) + solid('<circle cx="50" cy="47" r="4.6"/>'),
  // A crown over a collar, and the space between them.
  'biome.prison_heart': inked('<path d="M22 38L18 12L34 26L42 6L50 24L58 6L66 26L82 12L78 38Z"/><path d="M12 94C16 74 26 66 34 60L50 82L66 60C74 66 84 74 88 94"/><path d="M34 60C32 52 36 48 42 46M66 60C68 52 64 48 58 46" stroke-dasharray="3 4"/>', 3.2) + solid('<path d="M22 38H78V44H22Z"/>'),
  // A spool, and the thread that goes on.
  'char.kaizz': solid('<path d="M28 14H72V24H66V66H72V76H28V66H34V24H28Z"/>') + '<g fill="none" stroke="var(--parch, #e6cf9e)" stroke-width="2.6"><path d="M34 32h32M34 40h32M34 48h32M34 56h32"/></g>' + inked('<path d="M66 60C84 62 92 76 78 84S52 78 60 90S30 98 12 88"/>', 3),
  // A ring of keys, one of them whole.
  'char.brann': inked('<circle cx="50" cy="28" r="20"/><path d="M50 48V92M50 78H62M50 88H66"/><path d="M34 42L20 66M66 42L80 66" stroke-width="3"/>', 4) + solid('<path d="M16 64l10 4-3 6-10-4zM84 64l-10 4 3 6 10-4z"/>'),
  // A bowl, and one drop on its way.
  'char.vessa': solid(`${drop(50, 34, 13)}<path d="M12 54H88C86 76 70 86 58 88V92H68V96H32V92H42V88C30 86 14 76 12 54Z"/>`) + '<path d="M22 62C28 72 36 78 44 80" fill="none" stroke="var(--parch, #e6cf9e)" stroke-width="2.4"/>',
  // An anchor, the other way up.
  'char.sefa': inked('<g transform="rotate(180 50 50)"><circle cx="50" cy="16" r="8"/><path d="M50 24V86M34 36H66M16 60C18 78 34 88 50 88S82 78 84 60M10 66L16 58L24 66M76 66L84 58L90 66"/></g><ellipse cx="50" cy="44" rx="40" ry="10" stroke-width="2" stroke-dasharray="4 5"/>', 4),
  // A veil with four hands' worth of thread under it.
  'char.ilune': inked('<path d="M50 8C28 10 24 34 26 56C27 68 22 76 16 82H84C78 76 73 68 74 56C76 34 72 10 50 8Z"/><path d="M50 8V82M38 14C34 34 36 60 32 82M62 14C66 34 64 60 68 82" stroke-width="1.8"/><path d="M24 82V94M41 82V96M59 82V96M76 82V94"/>', 3) + solid('<circle cx="50" cy="8" r="5"/>'),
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
