import type { ElementId } from '../data/elements';
import { getSigil, type SigilDef } from '../data/sigils';

/**
 * Original procedural icon set (24×24 stroke icons, authored here; no third-party art). One icon per
 * delivery kind, modifier tag, element and multicast size, so every sigil reads by shape as well as
 * color (rarity is shown by frame + label elsewhere, never by color alone).
 */
const P: Record<string, string> = {
  // deliveries
  projectile: 'M4 20 L14 10 M10 8 L16 8 L16 14 M14 10 L20 4',
  heavyOrb: 'M12 5 A7 7 0 1 1 11.99 5 Z M9 12 A3 3 0 0 1 12 9',
  beam: 'M3 12 H21 M3 9 H6 M3 15 H6 M18 7 L21 12 L18 17',
  explosion: 'M12 2 L14 9 L21 7 L16 12 L21 17 L14 15 L12 22 L10 15 L3 17 L8 12 L3 7 L10 9 Z',
  area: 'M12 4 A8 8 0 1 1 11.99 4 Z M12 8.5 A3.5 3.5 0 1 1 11.99 8.5 Z',
  summon: 'M12 3 C16 3 18 7 18 10 C18 14 15 15 15 18 L9 18 C9 15 6 14 6 10 C6 7 8 3 12 3 Z M10 10 h.01 M14 10 h.01 M9 21 H15',
  trap: 'M12 3 L21 12 L12 21 L3 12 Z M12 8 L16 12 L12 16 L8 12 Z',
  orbital: 'M12 9 A3 3 0 1 1 11.99 9 Z M4 12 A8 4 0 1 0 20 12 A8 4 0 1 0 4 12 M19 7 h.01',
  chain: 'M3 6 L9 10 L7 14 L13 18 L11 21 M13 3 L17 7 L15 10 L21 14',
  // modifiers
  multishot: 'M12 20 L12 6 M12 20 L5 8 M12 20 L19 8 M10 8 L12 4 L14 8 M3 9 L4 5 L7 7 M17 7 L20 5 L21 9',
  ricochet: 'M3 20 L9 6 L15 18 L21 4 M18 4 H21 V7',
  pierce: 'M3 12 H21 M17 8 L21 12 L17 16 M9 6 V18 M13 6 V18',
  homing: 'M4 19 C6 8 14 4 20 6 M16 3 L20 6 L17 10 M20 18 A2 2 0 1 1 19.99 18',
  split: 'M12 21 V12 M12 12 L5 5 M12 12 L19 5 M5 9 V5 H9 M15 5 H19 V9',
  detonate: 'M12 7 A7 7 0 1 1 11.99 7 Z M12 10 V14 L14.5 15.5 M10 3 H14 M12 3 V7',
  velocity: 'M4 6 L10 12 L4 18 M11 6 L17 12 L11 18 M18 6 L22 12 L18 18',
  expansion: 'M4 9 V4 H9 M15 4 H20 V9 M20 15 V20 H15 M9 20 H4 V15 M9 9 L15 15 M15 9 L9 15',
  echo: 'M12 9 A3 3 0 1 1 11.99 9 Z M12 5.5 A6.5 6.5 0 0 1 18.5 12 M12 18.5 A6.5 6.5 0 0 1 5.5 12 M12 2 A10 10 0 0 1 22 12 M12 22 A10 10 0 0 1 2 12',
  conversion: 'M4 8 H17 L13 4 M20 16 H7 L11 20',
  damage: 'M12 3 L12 21 M6 9 L12 3 L18 9 M7 15 L12 10 L17 15',
  // multicast
  twin: 'M8 4 V20 M16 4 V20 M5 7 L8 4 L11 7 M13 7 L16 4 L19 7',
  triple: 'M6 4 V20 M12 4 V20 M18 4 V20 M4 7 L6 4 L8 7 M10 7 L12 4 L14 7 M16 7 L18 4 L20 7',
  // elements
  fire: 'M12 21 C7 21 5 17 6 13 C7 10 10 9 10 5 C13 7 14 9 13 12 C15 11 16 9 16 8 C19 11 19 15 17 18 C16 20 14 21 12 21 Z',
  ice: 'M12 2 V22 M3.5 7 L20.5 17 M3.5 17 L20.5 7 M9 3.5 L12 6 L15 3.5 M9 20.5 L12 18 L15 20.5',
  lightning: 'M13 2 L5 13 H11 L10 22 L19 10 H13 Z',
  poison: 'M12 3 C15 8 18 11 18 15 A6 6 0 0 1 6 15 C6 11 9 8 12 3 Z M10 15 A1.5 1.5 0 1 0 10.01 15 M14 12 h.01',
  arcane: 'M12 2 L20 12 L12 22 L4 12 Z M12 7 L16 12 L12 17 L8 12 Z M2 12 H4 M20 12 H22',
  shadow: 'M15 3 A9 9 0 1 0 21 15 A7 7 0 1 1 15 3 Z',
  light: 'M12 8 A4 4 0 1 1 11.99 8 Z M12 1 V4 M12 20 V23 M1 12 H4 M20 12 H23 M4.2 4.2 L6.3 6.3 M17.7 17.7 L19.8 19.8 M4.2 19.8 L6.3 17.7 M17.7 6.3 L19.8 4.2',
  nature: 'M5 19 C5 9 11 4 20 4 C20 13 15 19 5 19 Z M5 19 L14 10',
  blood: 'M12 2 C12 2 5 10 5 15 A7 7 0 0 0 19 15 C19 10 12 2 12 2 Z M9 15 A3 3 0 0 0 12 18',
  gravity: 'M12 12 m-1 0 a1 1 0 1 0 2 0 a1 1 0 1 0 -2 0 M12 12 C12 8 16 7 18 9 C20 12 18 17 13 18 C7 19 3 15 4 10 C5 5 10 2 15 3',
  // ui
  gold: 'M12 4 A8 8 0 1 1 11.99 4 Z M12 7 V17 M9 9.5 C9 8 15 8 15 10 C15 12 9 12 9 14 C9 16 15 16 15 14.5',
  echoes: 'M12 3 L14 10 L21 12 L14 14 L12 21 L10 14 L3 12 L10 10 Z',
  heart: 'M12 20 C5 15 3 12 3 8.5 A4.5 4.5 0 0 1 12 6 A4.5 4.5 0 0 1 21 8.5 C21 12 19 15 12 20 Z',
  mana: 'M12 3 L18 12 L12 21 L6 12 Z',
  lock: 'M6 11 H18 V21 H6 Z M8.5 11 V7.5 A3.5 3.5 0 0 1 15.5 7.5 V11',
  check: 'M4 12 L10 18 L20 6',
  warning: 'M12 3 L22 20 H2 Z M12 10 V14 M12 17 h.01',
  info: 'M12 3 A9 9 0 1 1 11.99 3 Z M12 11 V17 M12 7.5 h.01',
  chest: 'M3 10 H21 V20 H3 Z M3 10 C3 5 21 5 21 10 M12 13 V16',
  shop: 'M4 9 L6 4 H18 L20 9 Z M5 9 V20 H19 V9 M10 20 V14 H14 V20',
  shrine: 'M12 3 L15 8 H9 Z M7 8 H17 M8 8 V20 M16 8 V20 M5 20 H19',
  crown: 'M3 18 L5 7 L10 12 L12 5 L14 12 L19 7 L21 18 Z',
  door: 'M6 21 V4 H18 V21 M3 21 H21 M14 12 h.01',
  star: 'M12 3 L14.6 9 L21 9.6 L16 13.8 L17.6 20 L12 16.6 L6.4 20 L8 13.8 L3 9.6 L9.4 9 Z',
  skull: 'M12 3 C17 3 20 6.5 20 11 C20 14 18 15 18 17 H6 C6 15 4 14 4 11 C4 6.5 7 3 12 3 Z M9 11 h.01 M15 11 h.01 M9 20 H15 M10 17 V20 M14 17 V20',
};

const DELIVERY_ICON: Record<string, string> = {
  'sigil.spark_bolt': 'projectile', 'sigil.heavy_orb': 'heavyOrb', 'sigil.prism_lance': 'beam', 'sigil.rune_burst': 'explosion',
  'sigil.mire_field': 'area', 'sigil.wisp_familiar': 'summon', 'sigil.glyph_mine': 'trap', 'sigil.orbit_shards': 'orbital', 'sigil.arc_chain': 'chain',
};

const TAG_ICON: Record<string, string> = {
  multishot: 'multishot', ricochet: 'ricochet', pierce: 'pierce', homing: 'homing', split: 'split', detonate: 'detonate',
  velocity: 'velocity', area: 'expansion', echo: 'echo', conversion: 'conversion', damage: 'damage',
};

export function iconKeyForSigil(s: SigilDef): string {
  if (s.kind === 'element' && s.element) return s.element;
  if (s.kind === 'multicast') return (s.draws ?? 2) >= 3 ? 'triple' : 'twin';
  if (s.kind === 'delivery') return DELIVERY_ICON[s.id] ?? s.delivery ?? 'projectile';
  for (const t of s.tags) if (TAG_ICON[t]) return TAG_ICON[t];
  return 'info';
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Creates an inline SVG icon (stroke uses currentColor so CSS controls the tint). */
export function icon(key: string, cls = 'icon'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', P[key] ?? P.info);
  svg.appendChild(path);
  return svg;
}

export function sigilIcon(id: string, cls = 'icon'): SVGSVGElement {
  return icon(iconKeyForSigil(getSigil(id)), cls);
}

export function elementIcon(e: ElementId, cls = 'icon'): SVGSVGElement {
  return icon(e, cls);
}

/** Raw path data (also used with Path2D on the map canvas). */
export function iconPath(key: string): string {
  return P[key] ?? P.info;
}

/** Exposed for tests: every key resolves to a path. */
export const ICON_KEYS = Object.keys(P);
