/**
 * One small diagram per sigil path: the weaver on the left, the foes, and what the spell now does between them. Drawn
 * in code (no image files); the same three strokes everywhere, so the eighteen can be compared at a glance.
 */
interface Diagram {
  /** Foes: x, y in a 120 × 80 box. The weaver stands at (14, 40) unless `center`. */
  foes: ReadonlyArray<readonly [number, number]>;
  /** The spell's strokes. */
  cast: string;
  /** Faint strokes: blasts, pulls, walls. */
  soft?: string;
  /** Width of the cast stroke (default 2.5). */
  weight?: number;
  center?: boolean;
}

const ring = (x: number, y: number, r: number): string => `M${x - r} ${y} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;

const DIAGRAMS: Record<string, Diagram> = {
  'path.spark_bolt.overcharge': { foes: [[74, 26], [88, 40], [74, 54]], cast: 'M22 40 H62', soft: `${ring(78, 40, 24)} ${ring(78, 40, 13)}`, weight: 5 },
  'path.spark_bolt.chain_reaction': { foes: [[56, 40], [96, 14], [104, 40], [96, 66]], cast: 'M22 40 H49 M63 36 L89 18 M64 40 H97 M63 44 L89 62' },
  'path.spark_bolt.arcane_precision': { foes: [[104, 40]], cast: 'M22 40 H98', soft: 'M22 35 H48 M22 45 H48', weight: 1.5 },
  'path.heavy_orb.undertow': { foes: [[60, 40], [82, 18], [82, 62]], cast: 'M22 40 H84', soft: 'M84 24 C92 30 92 34 88 38 M84 56 C92 50 92 46 88 42', weight: 7 },
  'path.heavy_orb.cannonade': { foes: [[58, 40], [92, 18], [98, 58]], cast: 'M22 40 H48 M64 32 L86 12 M67 38 L108 28 M67 42 L108 52 M64 48 L86 68 M58 52 V72', weight: 3 },
  'path.heavy_orb.millstone': { foes: [[44, 32], [70, 32], [96, 34]], cast: 'M20 44 L48 14 L80 66 L110 16', soft: 'M30 8 H118 M30 72 H118', weight: 4 },
  'path.prism_lance.spectrum': { foes: [[90, 14], [100, 40], [90, 66]], cast: 'M22 38 L112 6 M22 40 H116 M22 42 L112 74', weight: 2 },
  'path.prism_lance.hall_of_mirrors': { foes: [[46, 30], [78, 34], [102, 40]], cast: 'M20 44 L56 12 L92 66 L114 34', soft: 'M30 8 H118 M30 71 H118', weight: 2 },
  'path.prism_lance.broadside': { foes: [[44, 28], [56, 42], [42, 54]], cast: 'M24 40 H66', soft: 'M24 22 H66 V58 H24 Z', weight: 11 },
  'path.arc_chain.far_thread': { foes: [[66, 16], [108, 60]], cast: 'M22 38 L38 26 L46 30 L60 18 M71 21 L84 36 L90 34 L104 55', weight: 2 },
  'path.arc_chain.lightning_rod': { foes: [[80, 40]], cast: 'M22 40 L40 32 L48 46 L72 40', soft: `${ring(80, 40, 26)} ${ring(80, 40, 15)}`, weight: 3 },
  'path.arc_chain.swarm': { foes: [[44, 30], [58, 48], [72, 28], [84, 48], [98, 26], [108, 48], [76, 66]], cast: 'M22 40 L39 32 M48 34 L54 43 M62 43 L69 33 M76 33 L81 43 M88 43 L95 31 M101 31 L105 42 M81 53 L78 60', weight: 2 },
  'path.orbit_shards.wide_ring': { center: true, foes: [[26, 40], [94, 40]], cast: `${ring(60, 40, 34)}`, soft: 'M60 2 V10 M91 56 L98 60 M29 56 L22 60', weight: 4 },
  'path.orbit_shards.parting_volley': { center: true, foes: [[14, 14], [106, 18], [98, 68]], cast: 'M50 32 L22 18 M71 35 L98 21 M68 48 L91 64', soft: ring(60, 40, 14) },
  'path.orbit_shards.bulwark': { center: true, foes: [[108, 40]], cast: ring(60, 40, 16), soft: 'M100 40 H82 M100 28 L84 33 M100 52 L84 47', weight: 7 },
  'path.boomerang_blade.twin_edge': { center: true, foes: [[104, 40], [16, 40]], cast: 'M68 36 C84 22 108 28 104 40 M52 44 C36 58 12 52 16 40', soft: 'M104 44 C98 56 78 54 68 44 M16 36 C22 24 42 26 52 36' },
  'path.boomerang_blade.great_wheel': { foes: [[60, 26], [70, 54], [92, 38]], cast: 'M24 32 C54 4 112 14 112 40', soft: 'M112 40 C112 66 54 76 24 48', weight: 8 },
  'path.boomerang_blade.quick_wrist': { foes: [[60, 40]], cast: 'M22 35 C36 24 62 28 62 40', soft: 'M62 40 C62 52 36 56 22 45 M22 28 C32 20 44 18 52 20 M22 52 C32 60 44 62 52 60' },
};

export function pathDiagram(id: string): SVGSVGElement {
  const d = DIAGRAMS[id];
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 120 80');
  el.setAttribute('class', 'path-art');
  el.setAttribute('aria-hidden', 'true');
  const add = (tag: string, cls: string, attrs: Record<string, string | number>): void => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    n.setAttribute('class', cls);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    el.append(n);
  };
  if (d.soft) add('path', 'soft', { d: d.soft });
  add('path', 'halo', { d: d.cast, 'stroke-width': (d.weight ?? 2.5) + 5 });
  add('path', 'cast', { d: d.cast, 'stroke-width': d.weight ?? 2.5 });
  for (const [cx, cy] of d.foes) add('path', 'foe', { d: `M${cx} ${cy - 5} l5 5 l-5 5 l-5 -5 Z` });
  add('circle', 'weaver', { cx: d.center ? 60 : 14, cy: 40, r: 5 });
  return el;
}

export const hasDiagram = (id: string): boolean => id in DIAGRAMS;
