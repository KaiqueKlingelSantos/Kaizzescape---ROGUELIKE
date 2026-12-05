import type { ElementId } from './elements';

export type Archetype = 'melee' | 'ranged' | 'assassin' | 'tank' | 'summoner' | 'flyer' | 'exploder' | 'boss';
export type AttackKind = 'swipe' | 'lunge' | 'volley' | 'slam' | 'summon' | 'dive' | 'explode' | 'radial' | 'spiral' | 'rootSlam' | 'vineSweep';
export type TokenType = 'melee' | 'ranged' | 'none';
export type EnemyShape = 'thornling' | 'sporecaster' | 'duskstalker' | 'barkhide' | 'shaman' | 'gloomwing' | 'bramblebomb' | 'warden';

export interface ProjectileSpec {
  speed: number;
  radius: number;
  count: number;
  spreadDeg: number;
  life: number;
  color: number;
  element?: ElementId;
}

/** One attack timeline: telegraph → active → recovery → cooldown. Drives logic, telegraph VFX and audio. */
export interface AttackDef {
  id: string;
  kind: AttackKind;
  minRange: number;
  maxRange: number;
  telegraph: number;
  active: number;
  recovery: number;
  cooldown: number;
  damage: number;
  /** Swipe reach, slam/explosion radius, lunge distance. */
  radius: number;
  arcDeg: number;
  token: TokenType;
  weight: number;
  projectile?: ProjectileSpec;
  summonId?: string;
  summonCount?: number;
  /** Boss phases (1-based) in which the attack is available. */
  phases?: number[];
  /** Number of repeated strikes (root slams). */
  repeats?: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  archetype: Archetype;
  shape: EnemyShape;
  hp: number;
  speed: number;
  radius: number;
  height: number;
  poise: number;
  /** Flat damage reduction fraction for all damage (armor). */
  armor: number;
  resist: Partial<Record<ElementId, number>>;
  attacks: AttackDef[];
  /** Encounter budget cost. */
  cost: number;
  gold: number;
  color: number;
  accent: number;
  flying: boolean;
  /** Distance band the AI tries to keep from the player. */
  preferredRange: [number, number];
  knockbackResist: number;
}

export const ENEMIES: EnemyDef[] = [
  {
    id: 'enemy.thornling', name: 'Thornling', archetype: 'melee', shape: 'thornling',
    hp: 34, speed: 3.4, radius: 0.45, height: 1.0, poise: 20, armor: 0, resist: { nature: 0.5, fire: -0.25 },
    cost: 2, gold: 3, color: 0x4f7d3a, accent: 0xb7ff5c, flying: false, preferredRange: [0, 1.3], knockbackResist: 0,
    attacks: [{ id: 'atk.thorn_swipe', kind: 'swipe', minRange: 0, maxRange: 1.9, telegraph: 0.45, active: 0.12, recovery: 0.55, cooldown: 1.1, damage: 10, radius: 1.9, arcDeg: 110, token: 'melee', weight: 1 }],
  },
  {
    id: 'enemy.sporecaster', name: 'Sporecaster', archetype: 'ranged', shape: 'sporecaster',
    hp: 26, speed: 2.6, radius: 0.5, height: 1.1, poise: 14, armor: 0, resist: { poison: 0.6, fire: -0.3 },
    cost: 3, gold: 4, color: 0x7a3f8f, accent: 0xff7af0, flying: false, preferredRange: [6, 9], knockbackResist: 0,
    attacks: [{ id: 'atk.spore_volley', kind: 'volley', minRange: 2, maxRange: 11, telegraph: 0.6, active: 0.1, recovery: 0.6, cooldown: 2.4, damage: 8, radius: 0, arcDeg: 0, token: 'ranged', weight: 1,
      projectile: { speed: 7.5, radius: 0.32, count: 3, spreadDeg: 16, life: 2.2, color: 0xff5fd8, element: 'poison' } }],
  },
  {
    id: 'enemy.duskstalker', name: 'Duskstalker', archetype: 'assassin', shape: 'duskstalker',
    hp: 24, speed: 5.2, radius: 0.4, height: 0.9, poise: 12, armor: 0, resist: { shadow: 0.5, light: -0.4 },
    cost: 3, gold: 4, color: 0x3a2a5c, accent: 0x9b6bff, flying: false, preferredRange: [3, 6], knockbackResist: 0,
    attacks: [{ id: 'atk.shadow_lunge', kind: 'lunge', minRange: 2.2, maxRange: 7, telegraph: 0.5, active: 0.32, recovery: 0.9, cooldown: 2.2, damage: 14, radius: 6.5, arcDeg: 0, token: 'melee', weight: 1 }],
  },
  {
    id: 'enemy.barkhide', name: 'Barkhide Brute', archetype: 'tank', shape: 'barkhide',
    hp: 125, speed: 1.9, radius: 0.85, height: 1.8, poise: 85, armor: 0.25, resist: { nature: 0.4, fire: -0.35, poison: 0.3 },
    cost: 6, gold: 9, color: 0x5a3d26, accent: 0xffb347, flying: false, preferredRange: [0, 1.8], knockbackResist: 0.8,
    attacks: [{ id: 'atk.ground_slam', kind: 'slam', minRange: 0, maxRange: 2.6, telegraph: 0.85, active: 0.1, recovery: 1.0, cooldown: 2.8, damage: 18, radius: 2.8, arcDeg: 0, token: 'melee', weight: 1 }],
  },
  {
    id: 'enemy.shaman', name: 'Hollow Shaman', archetype: 'summoner', shape: 'shaman',
    hp: 44, speed: 2.4, radius: 0.5, height: 1.4, poise: 18, armor: 0, resist: { arcane: 0.5, light: -0.3 },
    cost: 5, gold: 7, color: 0x3e536b, accent: 0x7cf3ff, flying: false, preferredRange: [7, 11], knockbackResist: 0,
    attacks: [
      { id: 'atk.call_thornlings', kind: 'summon', minRange: 0, maxRange: 16, telegraph: 1.0, active: 0.1, recovery: 0.8, cooldown: 7, damage: 0, radius: 0, arcDeg: 0, token: 'none', weight: 2, summonId: 'enemy.thornling', summonCount: 2 },
      { id: 'atk.hollow_bolt', kind: 'volley', minRange: 2, maxRange: 12, telegraph: 0.55, active: 0.1, recovery: 0.5, cooldown: 2.6, damage: 7, radius: 0, arcDeg: 0, token: 'ranged', weight: 1,
        projectile: { speed: 9, radius: 0.28, count: 1, spreadDeg: 0, life: 2, color: 0x7cf3ff, element: 'arcane' } },
    ],
  },
  {
    id: 'enemy.gloomwing', name: 'Gloomwing', archetype: 'flyer', shape: 'gloomwing',
    hp: 20, speed: 4.4, radius: 0.45, height: 2.2, poise: 10, armor: 0, resist: { gravity: -0.5, lightning: -0.2 },
    cost: 2, gold: 3, color: 0x2e4258, accent: 0x5cf2c8, flying: true, preferredRange: [3, 5], knockbackResist: 0,
    attacks: [{ id: 'atk.gloom_dive', kind: 'dive', minRange: 1.5, maxRange: 6, telegraph: 0.5, active: 0.35, recovery: 0.7, cooldown: 2, damage: 9, radius: 5.5, arcDeg: 0, token: 'melee', weight: 1 }],
  },
  {
    id: 'enemy.bramblebomb', name: 'Bramblebomb', archetype: 'exploder', shape: 'bramblebomb',
    hp: 16, speed: 3.9, radius: 0.42, height: 0.8, poise: 999, armor: 0, resist: {},
    cost: 2, gold: 2, color: 0x6b2f1a, accent: 0xff4d1f, flying: false, preferredRange: [0, 1], knockbackResist: 0,
    attacks: [{ id: 'atk.burst', kind: 'explode', minRange: 0, maxRange: 1.7, telegraph: 0.8, active: 0.05, recovery: 0, cooldown: 99, damage: 20, radius: 2.5, arcDeg: 0, token: 'none', weight: 1 }],
  },
  {
    id: 'enemy.warden', name: 'Thornveil, the Rootbound Warden', archetype: 'boss', shape: 'warden',
    hp: 2400, speed: 1.7, radius: 1.7, height: 4.2, poise: 420, armor: 0.1, resist: { nature: 0.6, poison: 0.4, fire: -0.4 },
    cost: 0, gold: 120, color: 0x3b2a1c, accent: 0x9dff5c, flying: false, preferredRange: [3, 8], knockbackResist: 1,
    attacks: [
      { id: 'atk.root_slam', kind: 'rootSlam', minRange: 0, maxRange: 22, telegraph: 0.9, active: 0.12, recovery: 0.9, cooldown: 4.5, damage: 20, radius: 2.2, arcDeg: 0, token: 'none', weight: 3, repeats: 3, phases: [1, 2, 3] },
      { id: 'atk.thorn_ring', kind: 'radial', minRange: 0, maxRange: 22, telegraph: 0.8, active: 0.1, recovery: 1.0, cooldown: 5, damage: 10, radius: 0, arcDeg: 0, token: 'none', weight: 2, phases: [1, 2, 3],
        projectile: { speed: 6.5, radius: 0.38, count: 18, spreadDeg: 360, life: 4, color: 0xb6ff4a, element: 'nature' } },
      { id: 'atk.warden_swipe', kind: 'swipe', minRange: 0, maxRange: 4.2, telegraph: 0.7, active: 0.15, recovery: 0.8, cooldown: 2.5, damage: 22, radius: 4.4, arcDeg: 140, token: 'none', weight: 3, phases: [1, 2, 3] },
      { id: 'atk.call_brood', kind: 'summon', minRange: 0, maxRange: 22, telegraph: 1.1, active: 0.1, recovery: 1.0, cooldown: 11, damage: 0, radius: 0, arcDeg: 0, token: 'none', weight: 2, summonId: 'enemy.bramblebomb', summonCount: 3, phases: [2, 3] },
      { id: 'atk.vine_sweep', kind: 'vineSweep', minRange: 0, maxRange: 22, telegraph: 1.0, active: 1.6, recovery: 1.0, cooldown: 8, damage: 16, radius: 13, arcDeg: 180, token: 'none', weight: 2, phases: [2, 3] },
      { id: 'atk.bloom_spiral', kind: 'spiral', minRange: 0, maxRange: 22, telegraph: 0.9, active: 2.6, recovery: 1.0, cooldown: 9, damage: 9, radius: 0, arcDeg: 0, token: 'none', weight: 3, phases: [3],
        projectile: { speed: 6, radius: 0.34, count: 3, spreadDeg: 120, life: 4.5, color: 0xff9d3a, element: 'fire' } },
    ],
  },
];

export const ENEMY_BY_ID: ReadonlyMap<string, EnemyDef> = new Map(ENEMIES.map((e) => [e.id, e]));
export function getEnemy(id: string): EnemyDef {
  const e = ENEMY_BY_ID.get(id);
  if (!e) throw new Error(`Unknown enemy id: ${id}`);
  return e;
}

/** Elite affix: applied by data to any archetype in elite rooms. */
export const ELITE_AFFIX = { hpMul: 2.6, damageMul: 1.3, sizeMul: 1.25, goldMul: 3, poiseMul: 2 } as const;
