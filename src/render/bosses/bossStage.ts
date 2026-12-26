import type * as THREE from 'three';
import type { World } from '../../sim/world';
import type { ParticleSystem } from '../particles';
import type { ThreatView } from '../threatView';
import { HemoraStage } from './hemoraStage';
import { MorvaneStage } from './morvaneStage';
import { ThornveilStage } from './thornveilStage';

/** What a boss brings to its arena besides its own body (docs/enemy-boss-overhaul/): drawn from the simulation, never read by it. */
export interface BossStage {
  readonly group: THREE.Group;
  update(dt: number, world: World): void;
  /** Shows one of everything while the floor's shaders compile, then hides it again. */
  prewarm(on: boolean): void;
  /** Unsubscribes and frees everything it owns. */
  dispose(): void;
}

export interface StageTools {
  world: World;
  particles: ParticleSystem;
  threats: ThreatView;
  trauma(amount: number): void;
}

/** The stage of the floor's boss, if it has one of its own. */
export function bossStageFor(t: StageTools): BossStage | null {
  switch (t.world.biome.bossId) {
    case 'enemy.warden': return new ThornveilStage(t);
    case 'enemy.morvane': return new MorvaneStage(t);
    case 'enemy.hemora': return new HemoraStage(t);
    default: return null;
  }
}
