import { DUST, type BlastVfx, type Debris } from './blastVfx';

/**
 * What enemies strike with (docs/combat-overhaul/COMBAT_ART_DIRECTION.md, "O golpe inimigo é matéria"): the hero's magic is
 * thread and light, an enemy's blow is dark matter with one hot wire. Looks and sounds only; reach, arc and damage come from
 * the simulation, and the warning on the floor (render/telegraphs.ts) stays the same for all.
 */
export type Matter = 'root' | 'gloom' | 'bone' | 'bronze' | 'wax' | 'steel' | 'blood' | 'ink' | 'rift' | 'cable';
export const MATTERS: readonly Matter[] = ['root', 'gloom', 'bone', 'bronze', 'wax', 'steel', 'blood', 'ink', 'rift', 'cable'];

export type ThreatShot = 'orb' | 'crescent' | 'spore' | 'splinter' | 'thorn' | 'bell' | 'gob' | 'bolt' | 'drop' | 'letter' | 'quill' | 'page' | 'glass' | 'needle' | 'crown';

export const ENEMY_MATTER: Readonly<Record<string, Matter>> = {
  'enemy.thornling': 'root', 'enemy.sporecaster': 'root', 'enemy.barkhide': 'root', 'enemy.shaman': 'root', 'enemy.bramblebomb': 'root',
  'enemy.lantern_stag': 'root', 'enemy.warden': 'root',
  'enemy.duskstalker': 'gloom', 'enemy.gloomwing': 'gloom', 'enemy.echo_thief': 'gloom',
  'enemy.carillon': 'bone', 'enemy.crawler': 'bone', 'enemy.crawler_half': 'bone',
  'enemy.lamplighter': 'bronze', 'enemy.morvane': 'bronze',
  'enemy.wax_ember': 'wax', 'enemy.wax_tallow': 'wax',
  'enemy.standard_bearer': 'steel', 'enemy.shieldbearer': 'steel', 'enemy.executioner': 'steel',
  'enemy.gargoyle': 'blood', 'enemy.blood_hound': 'blood', 'enemy.hemora': 'blood',
  'enemy.wandering_glyph': 'ink', 'enemy.prism_sentinel': 'ink', 'enemy.bibliophage': 'ink', 'enemy.paper_bird': 'ink', 'enemy.scribe': 'ink', 'enemy.archivist': 'ink',
  'enemy.inverse_shard': 'rift', 'enemy.light_devourer': 'rift', 'enemy.unthreaded_weaver': 'rift', 'enemy.broken_hourglass': 'rift', 'enemy.unraveler': 'rift', 'enemy.echo': 'rift',
  'enemy.sovereign': 'cable', 'enemy.sovereign_mantle': 'cable',
};
export const matterOf = (enemyId: string): Matter => ENEMY_MATTER[enemyId] ?? 'root';

/** The outline of what each shooter throws. Your Echo throws the player's own magic back, so it keeps the plain shape. */
export const SHOT_OF: Readonly<Record<string, ThreatShot>> = {
  'enemy.sporecaster': 'spore', 'enemy.shaman': 'splinter', 'enemy.warden': 'thorn', 'enemy.morvane': 'bell', 'enemy.wax_ember': 'gob',
  'enemy.shieldbearer': 'bolt', 'enemy.hemora': 'crescent', 'enemy.wandering_glyph': 'letter', 'enemy.scribe': 'quill', 'enemy.archivist': 'page',
  'enemy.light_devourer': 'glass', 'enemy.unthreaded_weaver': 'needle', 'enemy.unraveler': 'needle', 'enemy.sovereign': 'crown', 'enemy.echo': 'orb',
};
export const shotOf = (enemyId: string): ThreatShot => SHOT_OF[enemyId] ?? 'orb';

/** Enemy bursts from this radius (m) up are blows on the floor; below it, a shot that broke. */
export const THREAT_BURST_FROM = 1.2;

/** The strokes of a swipe: how many side by side, and how thick each is, as a share of the reach. */
export interface Stroke { count: number; width: number }

export interface ThreatVfx { burst: BlastVfx<Matter>; stroke: Stroke }

/** The one color of danger (artDirection ROLE_COLORS.hostileRim), here as the hottest tone of every matter. */
const WIRE = 0xff3f8e;
const HDR = [1.5, 0.95] as const;
/** The matter's own pieces; `heavy` ones fall hard. Dark and matte: a splinter on the floor is not a light. */
const pieces = (shape: Debris['shape'], color: number, count: number, size: Debris['size'], over: Partial<Debris> = {}): Debris =>
  ({ shape, color, count, speed: [2, 6], up: [2, 4.8], life: [0.35, 0.75], size, grow: 0.8, gravity: 14, drag: 1, hdr: 0.9, from: [0.15, 0.7], ...over });

export const THREAT_VFX: Readonly<Record<Matter, ThreatVfx>> = {
  root: {
    stroke: { count: 3, width: 0.12 },
    burst: { weave: 'root', hot: WIRE, body: 0x6b5236, edge: 0x24170d, front: 0.12, crown: 0.5, mark: 1.1, height: 0.95, lean: 0.2, hdr: HDR,
      debris: [{ ...DUST, count: 12 }, pieces('shard', 0x6e4c2a, 12, [0.09, 0.2]), pieces('needle', 0x7d8a3c, 6, [0.2, 0.4], { up: [1, 3] })] },
  },
  gloom: {
    stroke: { count: 2, width: 0.095 },
    burst: { weave: 'gloom', hot: WIRE, body: 0x4a3370, edge: 0x0c0814, front: 0.16, crown: 0.42, mark: 0.7, height: 0.85, lean: -0.3, hdr: HDR,
      debris: [pieces('smoke', 0x2a2040, 10, [0.5, 0.9], { speed: [0.6, 2], up: [0.3, 1], gravity: -0.4, drag: 2.5, grow: 1.6, hdr: 1 }), pieces('needle', 0x5c4488, 8, [0.3, 0.6], { gravity: 4 })] },
  },
  bone: {
    stroke: { count: 1, width: 0.18 },
    burst: { weave: 'bone', hot: WIRE, body: 0xb0a487, edge: 0x3a3226, front: 0.1, crown: 0.46, mark: 1.2, height: 0.75, lean: 0.3, hdr: HDR,
      debris: [DUST, pieces('shard', 0xb5aa90, 14, [0.08, 0.2]), pieces('needle', 0xa89a7c, 6, [0.25, 0.45])] },
  },
  bronze: {
    stroke: { count: 1, width: 0.3 },
    burst: { weave: 'bronze', hot: WIRE, body: 0x4f8f8a, edge: 0x0e2226, front: 0.2, crown: 0.48, mark: 1.0, height: 0.8, lean: 0.16, hdr: HDR,
      debris: [pieces('dot', 0x5fa8a0, 16, [0.07, 0.15], { gravity: 12, hdr: 1 }), pieces('smoke', 0x39585a, 7, [0.4, 0.8], { speed: [1.4, 3], up: [0.2, 0.7], gravity: 0, drag: 3.5, grow: 1.7 })] },
  },
  wax: {
    stroke: { count: 1, width: 0.24 },
    burst: { weave: 'wax', hot: WIRE, body: 0xa86a3a, edge: 0x3a1810, front: 0.17, crown: 0.5, mark: 1.0, height: 0.8, lean: 0.24, hdr: HDR,
      debris: [pieces('dot', 0xc98a4c, 12, [0.1, 0.2], { gravity: 13, hdr: 1.1 }), pieces('smoke', 0x3b2d27, 6, [0.5, 0.9], { speed: [0.4, 1.4], up: [1, 2], gravity: -0.5, drag: 1.8, grow: 1.7 })] },
  },
  steel: {
    stroke: { count: 1, width: 0.12 },
    burst: { weave: 'steel', hot: WIRE, body: 0x8d929c, edge: 0x24262c, front: 0.09, crown: 0.34, mark: 1.2, height: 0.7, lean: 0.36, hdr: HDR,
      debris: [{ ...DUST, count: 11 }, pieces('needle', 0xffb469, 14, [0.16, 0.34], { speed: [4, 10], up: [1.5, 4], life: [0.15, 0.4], gravity: 12, hdr: 2, from: [0, 0.3] }), pieces('shard', 0x6c7078, 6, [0.08, 0.16])] },
  },
  blood: {
    stroke: { count: 3, width: 0.1 },
    burst: { weave: 'blood', hot: WIRE, body: 0xa01c30, edge: 0x2e060f, front: 0.13, crown: 0.44, mark: 1.4, height: 0.9, lean: 0.34, hdr: HDR,
      debris: [pieces('dot', 0x9c1a2c, 20, [0.06, 0.15], { speed: [2.5, 7], gravity: 13 }), pieces('needle', 0x7a1222, 6, [0.25, 0.5])] },
  },
  ink: {
    stroke: { count: 1, width: 0.22 },
    burst: { weave: 'ink', hot: WIRE, body: 0xbfae8a, edge: 0x15121f, front: 0.15, crown: 0.5, mark: 1.2, height: 1.0, lean: 0.22, hdr: HDR,
      debris: [pieces('dot', 0x1b1628, 14, [0.07, 0.17], { gravity: 11, hdr: 1 }), pieces('shard', 0xcbbb98, 8, [0.12, 0.22], { speed: [0.8, 2.4], up: [1.5, 3], life: [0.6, 1.1], gravity: 3, drag: 2.2 })] },
  },
  rift: {
    stroke: { count: 1, width: 0.16 },
    burst: { weave: 'rift', hot: WIRE, body: 0x9a8ec4, edge: 0x07050f, front: 0.08, crown: 0.42, mark: 0.8, height: 0.95, lean: 0.12, hdr: HDR,
      debris: [pieces('shard', 0x8c82b0, 14, [0.09, 0.22], { gravity: 2, drag: 2.6, up: [1, 3.4], life: [0.45, 0.85] }), pieces('needle', 0x4a4070, 6, [0.3, 0.6], { gravity: 0, drag: 3 })] },
  },
  cable: {
    stroke: { count: 2, width: 0.13 },
    burst: { weave: 'cable', hot: WIRE, body: 0x7d9a80, edge: 0x141a18, front: 0.1, crown: 0.46, mark: 1.1, height: 0.85, lean: 0.2, hdr: HDR,
      debris: [{ ...DUST, count: 11 }, pieces('needle', 0x8fae92, 14, [0.25, 0.55], { up: [1, 3.6], gravity: 8, drag: 2 })] },
  },
};
