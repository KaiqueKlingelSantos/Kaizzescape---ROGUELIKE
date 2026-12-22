import type { ElementId } from './elements';
import type { DeliveryKind } from './sigils';

/**
 * Generic effect parameters a synergy can grant. Systems read these fields; no system
 * knows which synergy produced them, so new synergies are pure data.
 */
export interface SynergyEffects {
  /** Explosion radius spawned on every wall bounce (m). */
  bounceBurst?: number;
  /** Extra chill stacks applied on hit. */
  chillOnHit?: number;
  /** Extra chain jumps. */
  extraJumps?: number;
  /** Projectiles drag enemies within this radius toward their path (m). */
  pullRadius?: number;
  /** Area radius growth per second (m/s). */
  areaGrowth?: number;
  /** Multiplier on status potency. */
  potencyMul?: number;
  /** Fraction of damage healed. */
  lifesteal?: number;
  /** Beam width multiplier. */
  widthMul?: number;
  /** Traps/explosions root enemies in their radius. */
  rootOnBlast?: boolean;
  /** Damage multiplier applied to echo recasts. */
  echoDamageMul?: number;
  /** Plain damage multiplier. */
  damageMul?: number;
  /** Chance to crit bonus. */
  critBonus?: number;
}

export interface SynergyDef {
  id: string;
  name: string;
  description: string;
  requires: {
    /** All of these elements must be woven into the cast. */
    elements?: ElementId[];
    /** The delivery must be one of these. */
    deliveries?: DeliveryKind[];
    /** All of these modifier tags must be present in the cast group. */
    modifierTags?: string[];
  };
  effects: SynergyEffects;
}

export const SYNERGIES: SynergyDef[] = [
  { id: 'syn.cinder_volley', name: 'Cinder Volley', description: 'Bouncing fire projectiles burst into flame on every bounce.',
    requires: { elements: ['fire'], deliveries: ['projectile'], modifierTags: ['multishot', 'ricochet'] }, effects: { bounceBurst: 1.6 } },
  { id: 'syn.frost_nova', name: 'Frost Nova', description: 'Ice explosions apply 3 extra chill stacks.',
    requires: { elements: ['ice'], deliveries: ['explosion', 'trap'] }, effects: { chillOnHit: 3 } },
  { id: 'syn.storm_lattice', name: 'Storm Lattice', description: 'Lightning chains jump 2 more times and hit harder.',
    requires: { elements: ['lightning'], deliveries: ['chain'] }, effects: { extraJumps: 2, damageMul: 1.2 } },
  { id: 'syn.singularity', name: 'Singularity Bolt', description: 'Gravity projectiles pull enemies toward their trajectory.',
    requires: { elements: ['gravity'], deliveries: ['projectile'] }, effects: { pullRadius: 2.8 } },
  { id: 'syn.miasma', name: 'Miasma', description: 'Poison fields spread outward and double venom potency.',
    requires: { elements: ['poison'], deliveries: ['area'] }, effects: { areaGrowth: 0.45, potencyMul: 2 } },
  { id: 'syn.radiant_lance', name: 'Radiant Lance', description: 'Light lances are wider and crit far more often.',
    requires: { elements: ['light'], deliveries: ['beam'] }, effects: { widthMul: 2, critBonus: 0.3 } },
  { id: 'syn.crimson_halo', name: 'Crimson Halo', description: 'Blood shards steal more life.',
    requires: { elements: ['blood'], deliveries: ['orbital'] }, effects: { lifesteal: 0.08 } },
  { id: 'syn.bramble_snare', name: 'Bramble Snare', description: 'Nature blasts root everything they touch.',
    requires: { elements: ['nature'], deliveries: ['trap', 'explosion'] }, effects: { rootOnBlast: true } },
  { id: 'syn.resonance', name: 'Resonance', description: 'Arcane echoes grow stronger (+40% damage).',
    requires: { elements: ['arcane'], modifierTags: ['echo'] }, effects: { echoDamageMul: 1.4 } },
  { id: 'syn.shade_pact', name: 'Shade Pact', description: 'Shadow familiars drain life from their targets.',
    requires: { elements: ['shadow'], deliveries: ['summon'] }, effects: { lifesteal: 0.05, damageMul: 1.15 } },
  { id: 'syn.thermal_flux', name: 'Thermal Flux', description: 'Fire and Ice woven together: statuses are 50% more potent, +10% damage.',
    requires: { elements: ['fire', 'ice'] }, effects: { potencyMul: 1.5, damageMul: 1.1 } },
  { id: 'syn.cluster_storm', name: 'Cluster Storm', description: 'Split explosions deal 20% more damage.',
    requires: { deliveries: ['explosion', 'trap'], modifierTags: ['split', 'area'] }, effects: { damageMul: 1.2 } },
];
