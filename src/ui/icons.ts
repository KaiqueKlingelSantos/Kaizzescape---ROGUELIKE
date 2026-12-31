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
  turn: 'M4 9 C6 5 18 5 20 9 M20 9 V4 M20 9 H15 M20 15 C18 19 6 19 4 15 M4 15 V20 M4 15 H9',
  conversion: 'M4 8 H17 L13 4 M20 16 H7 L11 20',
  damage: 'M12 3 L12 21 M6 9 L12 3 L18 9 M7 15 L12 10 L17 15',
  // content expansion C2: deliveries
  boomerang: 'M5 19 C5 10 10 5 19 5 L17 9 C12 9 9 12 9 17 Z',
  coil: 'M3 14 C6 6 9 6 12 12 C15 18 18 18 21 10 M18 9 L21 10 L21 13',
  meteor: 'M15 10 A5 5 0 1 1 14.99 10 Z M3 3 L11 11 M7 3 L12 8 M3 7 L8 12',
  well: 'M12 4 A8 8 0 1 1 11.99 4 Z M12 12 C12 9 15 9 15 12 C15 16 9 16 9 12 C9 7 16 6 17 11',
  snare: 'M12 3 L21 12 L12 21 L3 12 Z M8 8 L16 16 M16 8 L8 16',
  totem: 'M9 21 V8 H15 V21 M7 8 H17 M10 4 H14 V8 M10.5 12 h.01 M13.5 12 h.01 M9 16 H15',
  sparkCrown: 'M12 9 A3 3 0 1 1 11.99 9 Z M12 3 h.01 M18.5 8 h.01 M16 17 h.01 M8 17 h.01 M5.5 8 h.01',
  lash: 'M3 20 C8 18 8 12 12 12 C16 12 16 6 21 4 M18 3 L21 4 L20 7',
  // content expansion C2: modifiers
  tithe: 'M12 3 C12 3 6 10 6 14 A6 6 0 0 0 18 14 C18 10 12 3 12 3 Z M9 14 H15',
  overcharge: 'M3 7 H19 V17 H3 Z M19 10 H21 V14 H19 M11 8 L8 12 H12 L10 16',
  duration: 'M4 20 C8 20 8 14 12 14 C16 14 16 8 18 6 M18 2.5 V4.5 M21.5 6 H19.5 M20.5 3.5 L19.5 4.5',
  quickHands: 'M13 4 A8 8 0 1 1 12.99 4 Z M13 8 V12 L16 14 M1 8 H5 M1 12 H4 M1 16 H5',
  mirror: 'M12 3 V21 M4 12 L9 7 V17 Z M20 12 L15 7 V17 Z',
  wave: 'M3 9 C6 5 9 5 12 9 C15 13 18 13 21 9 M3 15 C6 11 9 11 12 15 C15 19 18 19 21 15',
  crit: 'M12 5 A7 7 0 1 1 11.99 5 Z M12 1 V7 M12 17 V23 M1 12 H7 M17 12 H23',
  pull: 'M3 3 L9 9 M9 5 V9 H5 M21 3 L15 9 M15 5 V9 H19 M3 21 L9 15 M5 15 H9 V19 M21 21 L15 15 M19 15 H15 V19',
  fusion: 'M4 4 C10 4 10 12 12 12 C14 12 14 20 20 20 M20 4 C14 4 14 12 12 12 C10 12 10 20 4 20 M12 9 A3 3 0 1 1 11.99 9 Z',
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
  // statuses without an element of their own shape: a block of ice, a cracked shield
  frozen: 'M5 8 L12 4 L19 8 V16 L12 20 L5 16 Z M5 8 L12 12 L19 8 M12 12 V20',
  vulnerable: 'M12 3 L19 6 V12 C19 17 15 20 12 21 C9 20 5 17 5 12 V6 Z M13 5 L10 11 L14 13 L11 19',
  // ui
  gold: 'M12 4 A8 8 0 1 1 11.99 4 Z M12 7 V17 M9 9.5 C9 8 15 8 15 10 C15 12 9 12 9 14 C9 16 15 16 15 14.5',
  echoes: 'M12 3 L14 10 L21 12 L14 14 L12 21 L10 14 L3 12 L10 10 Z',
  heart: 'M12 20 C5 15 3 12 3 8.5 A4.5 4.5 0 0 1 12 6 A4.5 4.5 0 0 1 21 8.5 C21 12 19 15 12 20 Z',
  mana: 'M12 3 L18 12 L12 21 L6 12 Z',
  // Weapons and equipment: the sign under each picture, and on an empty place.
  'gear.axe': 'M5 21 L14 8 L15.5 9 L6.5 22 Z M12 4 C16 2 21 4 22 9 C19 8 17 9 16 12 L11.5 8.5 Z',
  'gear.sword': 'M19 3 L10 12 L8 15 L9 16 L12 14 L21 5 L21 3 Z M6 13 L11 18 M8 16 L4 20',
  'gear.dagger': 'M4 4 L11 11 M4 4 L6 9 L10 13 M8 14 L12 10 M11 13 L14 16 M20 4 L13 11 M20 4 L18 9 L14 13 M16 14 L12 10 M13 13 L10 16',
  'gear.staff': 'M12 9 V21 M8 5 A4 4 0 1 0 16 5 M12 3 A2 2 0 1 0 12 7 A2 2 0 1 0 12 3',
  'gear.grimoire': 'M5 4 H17 A2 2 0 0 1 19 6 V20 H7 A2 2 0 0 1 5 18 Z M5 18 A2 2 0 0 1 7 16 H19 M12 7 L14 10 L12 13 L10 10 Z',
  'gear.spear': 'M20 4 L18 10 L14 6 Z M16 8 L4 20 M10 11 L13 14',
  'gear.head': 'M5 14 A7 8 0 0 1 19 14 V19 H15 V14 H9 V19 H5 Z M12 6 V14',
  'gear.body': 'M8 4 L12 7 L16 4 L20 7 L18 11 V20 H6 V11 L4 7 Z M12 7 V20',
  'gear.hands': 'M8 21 V15 L5 11 L7 9 L9 11 V4 H11 V10 H13 V4 H15 V10 L17 6 L18 7 L17 14 L16 16 V21 Z',
  'gear.feet': 'M8 3 H14 V13 L20 16 V20 H7 V13 Z M7 17 H20',
  'gear.neck': 'M5 4 C5 12 9 14 12 15 C15 14 19 12 19 4 M12 15 L9 18 L12 22 L15 18 Z',
  'gear.ring': 'M12 9 A6 6 0 1 0 12 21 A6 6 0 1 0 12 9 M9 4 H15 L17 6 L12 10 L7 6 Z',
  // What the Hearth sells: each thing its own sign.
  'forge.thread_mail': 'M8 3 L4 6 L6 11 L7 10 V20 H17 V10 L18 11 L20 6 L16 3 C15 6 9 6 8 3 Z M7 13 L10 10 L14 14 L17 11 M7 18 L11 14 L15 18 L17 16',
  'forge.honed_needle': 'M20 4 L6 18 L3 21 M20 4 C18 3 16 5 17 7 M20 4 C21 6 19 8 17 7 M6 18 L8 20 M12 5 L13 8 L16 9 M5 9 L6 11 L8 12',
  'forge.tempered_reservoir': 'M9 3 H15 M10 3 V8 C6 10 5 13 5 15 A7 6 0 0 0 19 15 C19 13 18 10 14 8 V3 M6 14 C9 12 11 16 14 14 C16 13 17 13 18 14',
  'forge.loom_brace': 'M4 3 V21 M20 3 V21 M4 6 H20 M4 18 H20 M8 6 V18 M12 6 V10 M12 14 V18 M16 6 V18 M10 12 H14 M12 10 V14',
  'shop.purse': 'M9 7 L7 3 L10 4 L12 3 L14 4 L17 3 L15 7 M8 7 H16 C20 11 21 15 19 18 C17 21 7 21 5 18 C3 15 4 11 8 7 Z M12 11 V17 M10 12.5 H14 M10 15.5 H14',
  'shop.catalyst': 'M12 2 L16 7 V17 L12 22 L8 17 V7 Z M8 7 L12 10 L16 7 M12 10 V22 M4 9 L5.5 12 L4 15 M20 9 L18.5 12 L20 15',
  'shop.pathfinder': 'M12 3 A9 9 0 1 1 11.99 3 Z M15.5 8.5 L13.5 13.5 L8.5 15.5 L10.5 10.5 Z M12 3 V5 M21 12 H19 M12 21 V19 M3 12 H5',
  'shop.heirloom': 'M12 3 C9 3 8 5 8 7 M12 3 C15 3 16 5 16 7 M12 7 A7 7 0 1 1 11.99 7 Z M12 10 L14 14 L12 18 L10 14 Z',
  // What the Constellation gives, when it is not a sigil.
  flow: 'M4 8 C8 4 11 12 15 8 C17 6 19 6 21 8 M4 13 C8 9 11 17 15 13 C17 11 19 11 21 13 M4 18 C8 14 11 22 15 18 C17 16 19 16 21 18',
  stride: 'M6 4 H11 V12 L18 15 C20 16 20 19 18 19 H6 Z M6 15.5 H13 M2 7 H4 M1 11 H4 M2 15 H4',
  purse: 'M9 7 L7 3 L12 4 L17 3 L15 7 M8 7 H16 C20 11 21 15 19 18 C17 21 7 21 5 18 C3 15 4 11 8 7 Z',
  kindled: 'M12 21 V13 M12 13 C8 12 8 8 12 3 C16 8 16 12 12 13 Z M8 21 H16',
  again: 'M12 4 A8 8 0 1 1 5 8 M5 3 V8 H10 M12 9 V13 L15 15',
  hammer: 'M4 5 H15 L19 8 L15 11 H4 Z M9 11 V21 H12 V11',
  lock: 'M6 11 H18 V21 H6 Z M8.5 11 V7.5 A3.5 3.5 0 0 1 15.5 7.5 V11',
  check: 'M4 12 L10 18 L20 6',
  warning: 'M12 3 L22 20 H2 Z M12 10 V14 M12 17 h.01',
  info: 'M12 3 A9 9 0 1 1 11.99 3 Z M12 11 V17 M12 7.5 h.01',
  chest: 'M3 10 H21 V20 H3 Z M3 10 C3 5 21 5 21 10 M12 13 V16',
  shop: 'M4 9 L6 4 H18 L20 9 Z M5 9 V20 H19 V9 M10 20 V14 H14 V20',
  /** An open book: something went into the Chronicles. */
  book: 'M3 5 C7 3 10 4 12 6 C14 4 17 3 21 5 V19 C17 17 14 18 12 20 C10 18 7 17 3 19 Z M12 6 V20',
  shrine: 'M12 3 L15 8 H9 Z M7 8 H17 M8 8 V20 M16 8 V20 M5 20 H19',
  // The Unraveler's sever mark on a Loom slot.
  scissors: 'M6 3.5 A2.5 2.5 0 1 1 5.99 3.5 Z M6 15.5 A2.5 2.5 0 1 1 5.99 15.5 Z M8 7.5 L20 18 M8 16.5 L20 6',
  crown: 'M3 18 L5 7 L10 12 L12 5 L14 12 L19 7 L21 18 Z',
  door: 'M6 21 V4 H18 V21 M3 21 H21 M14 12 h.01',
  plus: 'M12 5 V19 M5 12 H19',
  minus: 'M5 12 H19',
  star: 'M12 3 L14.6 9 L21 9.6 L16 13.8 L17.6 20 L12 16.6 L6.4 20 L8 13.8 L3 9.6 L9.4 9 Z',
  /** Two needles crossed: a room to fight in. */
  strike: 'M5 4 L19 18 M19 4 L5 18 M3.5 16.5 L6.5 19.5 M17.5 19.5 L20.5 16.5',
  skull: 'M12 3 C17 3 20 6.5 20 11 C20 14 18 15 18 17 H6 C6 15 4 14 4 11 C4 6.5 7 3 12 3 Z M9 11 h.01 M15 11 h.01 M9 20 H15 M10 17 V20 M14 17 V20',
};

const DELIVERY_ICON: Record<string, string> = {
  'sigil.spark_bolt': 'projectile', 'sigil.heavy_orb': 'heavyOrb', 'sigil.prism_lance': 'beam', 'sigil.rune_burst': 'explosion',
  'sigil.mire_field': 'area', 'sigil.wisp_familiar': 'summon', 'sigil.glyph_mine': 'trap', 'sigil.orbit_shards': 'orbital', 'sigil.arc_chain': 'chain',
  'sigil.boomerang_blade': 'boomerang', 'sigil.coil_bolt': 'coil', 'sigil.meteor_rune': 'meteor', 'sigil.gravity_well': 'well',
  'sigil.thread_snare': 'snare', 'sigil.bramble_totem': 'totem', 'sigil.crown_of_sparks': 'sparkCrown', 'sigil.weave_lash': 'lash',
};

/** Modifiers whose tags are shared with an older modifier get their own icon by id. */
const MODIFIER_ICON: Record<string, string> = {
  'sigil.blood_tithe': 'tithe', 'sigil.overcharge': 'overcharge', 'sigil.long_fuse': 'duration', 'sigil.quick_hands': 'quickHands',
  'sigil.mirror_shard': 'mirror', 'sigil.wave_path': 'wave', 'sigil.keen_weave': 'crit', 'sigil.inward_pull': 'pull',
};

const TAG_ICON: Record<string, string> = {
  multishot: 'multishot', ricochet: 'ricochet', pierce: 'pierce', homing: 'homing', split: 'split', detonate: 'detonate',
  velocity: 'velocity', area: 'expansion', echo: 'echo', conversion: 'conversion', damage: 'damage',
};

export function iconKeyForSigil(s: SigilDef): string {
  if (s.kind === 'element' && s.element) return s.element;
  if (s.kind === 'multicast') return (s.draws ?? 2) >= 3 ? 'triple' : 'twin';
  if (s.kind === 'delivery') return DELIVERY_ICON[s.id] ?? s.delivery ?? 'projectile';
  if (MODIFIER_ICON[s.id]) return MODIFIER_ICON[s.id];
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

/**
 * Hero profile icons (design guidelines §7, the "Profile icon" row of each hero in CHARACTER_ROSTER.md §2): a shape
 * stroked in the text color and one stroke in the hero's accent. Original paths on the same 24×24 grid as the rest
 * of the set, absolute commands only. Heroes without an entry keep their color swatch.
 */
export const HERO_ICON: Readonly<Record<string, { shape: string; thread: string }>> = {
  // Kaizz: the cowl over the shoulders, its tip bent back (the long tail), the face opening; one thread across.
  'char.kaizz': {
    shape: 'M3 22 C4.5 19.5 6 18.5 7 18 C6.5 13 7 8 9.5 5.2 C11 3.6 13.5 3 16.5 2 C15.5 3.5 15.8 4.8 16.3 6 C17.5 9 17.6 13.5 17 18 C18 18.5 19.5 19.5 21 22 M9.8 17 C9.6 12.5 10.5 9.5 12.3 9 C14 8.6 15 11.5 14.8 16.5',
    thread: 'M2 19.5 C8 17.5 15 15.5 22 12',
  },
  // Brann (roster §2.2): a lantern (handle, roof, caged body, base) inside the bow of a long key; the flame is the thread.
  'char.brann': {
    shape: 'M5.4 8.6 A6.6 6.6 0 1 1 18.6 8.6 A6.6 6.6 0 1 1 5.4 8.6 M12 15.2 L12 22.6 M12 18.6 L15.2 18.6 L15.2 20.4 M12 21.6 L14.2 21.6 M10.9 5.2 C10.9 3.4 13.1 3.4 13.1 5.2 M9.4 7 L10.6 5.4 L13.4 5.4 L14.6 7 Z M10.1 7 C9.7 8.6 9.7 10 10.1 11.6 M13.9 7 C14.3 8.6 14.3 10 13.9 11.6 M9.3 12 L14.7 12',
    thread: 'M12 8.1 C11.2 9.1 11.3 10.3 12 10.5 C12.7 10.3 12.8 9.1 12 8.1',
  },
  // Vessa (roster §2.3): the needle's head with its long eye; the thread crosses in front, passes through the eye
  // (hidden behind the needle's right side) and curls away.
  'char.vessa': {
    shape: 'M12 23 L10.5 12.5 C9.9 8.5 10.1 4 12 2 C13.9 4 14.1 8.5 13.5 12.5 Z M12 4.6 C11.35 5.9 11.35 8.7 12 10 C12.65 8.7 12.65 5.9 12 4.6 Z',
    thread: 'M2.5 16.5 C6 15 9.5 10.6 12 7.4 M15 6.1 C17.6 4.8 20.8 5.9 20.7 8.9 C20.6 11.7 17.8 13 15.9 11.7',
  },
  // Orin (roster §2.4): the armillary's ring with its axis ends, three four-point stars inside; the thread is the
  // line they align on.
  'char.orin': {
    shape: 'M3 12 A9 9 0 1 1 21 12 A9 9 0 1 1 3 12 M12 1.4 L12 3 M12 21 L12 22.6 M12 9.6 Q12 12 14.4 12 Q12 12 12 14.4 Q12 12 9.6 12 Q12 12 12 9.6 Z M7.6 13.5 Q7.6 15.2 9.3 15.2 Q7.6 15.2 7.6 16.9 Q7.6 15.2 5.9 15.2 Q7.6 15.2 7.6 13.5 Z M16.4 7.2 Q16.4 8.9 18.1 8.9 Q16.4 8.9 16.4 10.6 Q16.4 8.9 14.7 8.9 Q16.4 8.9 16.4 7.2 Z',
    thread: 'M5.2 16.8 L18.8 7.2',
  },
  // Sefa (roster §2.5): the anchor upside down (its ring at the foot, the stock just above it, the crown at the top
  // with the arms arcing down to their flukes); the thread is the tilted orbit it swings on.
  'char.sefa': {
    shape: 'M12 4.6 L12 18.2 M10.6 19.6 A1.4 1.4 0 1 1 13.4 19.6 A1.4 1.4 0 1 1 10.6 19.6 M9 16.2 L15 16.2 M6.4 10.4 C6.6 6.6 9.2 4.6 12 4.6 C14.8 4.6 17.4 6.6 17.6 10.4 M4.9 9.2 L6.4 11.6 L7.9 9.2 M16.1 9.2 L17.6 11.6 L19.1 9.2',
    thread: 'M2.4 9 A10.2 4 20 1 1 21.6 16 A10.2 4 20 1 1 2.4 9',
  },
  // Ilunë (roster §2.6): the loom wheel as a spinning wheel: a rim on six spokes (never eight) and a hub, on a post
  // over a base that also carries the spindle; the thread is the band round the wheel's foot running off to the spindle.
  'char.ilune': {
    shape: 'M3.4 10 A7.6 7.6 0 1 1 18.6 10 A7.6 7.6 0 1 1 3.4 10 M9.7 10 A1.3 1.3 0 1 1 12.3 10 A1.3 1.3 0 1 1 9.7 10 M11 8.7 L11 2.4 M9.87 9.35 L4.42 6.2 M9.87 10.65 L4.42 13.8 M11 11.3 L11 22.6 M12.13 10.65 L17.58 13.8 M12.13 9.35 L17.58 6.2 M7.4 22.6 L22.4 22.6 M21 22.6 L21 15.8 M19.2 15.8 L22.8 15.8',
    thread: 'M3.4 10 A7.6 7.6 0 0 0 17.58 13.8 L20.2 15.6',
  },
};

/** A hero's profile icon with its thread in the hero's accent, or null when the hero has none yet. */
export function heroIcon(characterId: string, accent: number, cls = 'icon'): SVGSVGElement | null {
  const ic = HERO_ICON[characterId];
  if (!ic) return null;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(SVG_NS, 'path');
  shape.setAttribute('d', ic.shape);
  const thread = document.createElementNS(SVG_NS, 'path');
  thread.setAttribute('d', ic.thread);
  thread.setAttribute('stroke', `#${accent.toString(16).padStart(6, '0')}`);
  svg.append(shape, thread);
  return svg;
}

/** Raw path data (also used with Path2D: the map canvas, render/statusPips.ts). */
export function iconPath(key: string): string {
  return P[key] ?? P.info;
}

/** Exposed for tests: every key resolves to a path. */
export const ICON_KEYS = Object.keys(P);
