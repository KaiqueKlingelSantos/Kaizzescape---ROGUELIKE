import * as THREE from 'three';
import type { World } from '../../sim/world';
import type { ParticleSystem } from '../particles';
import type { ThreatView } from '../threatView';
import { ArchivistStage } from './archivistStage';
import { EchoStage } from './echoStage';
import { HemoraStage } from './hemoraStage';
import { MorvaneStage } from './morvaneStage';
import { SovereignStage } from './sovereignStage';
import { ThornveilStage } from './thornveilStage';
import { TwinsStage } from './twinsStage';
import { UnravelerStage } from './unravelerStage';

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
  /** The hero being played, still, with an arm thrown out (render/shade.ts). A new shape each time: whoever asks frees it. */
  shade(): THREE.BufferGeometry;
}

/** Two fights on one floor: its boss and the ones behind the secret wall. */
class Both implements BossStage {
  readonly group = new THREE.Group();
  constructor(private readonly stages: readonly BossStage[]) { for (const s of stages) this.group.add(s.group); }
  update(dt: number, world: World): void { for (const s of this.stages) s.update(dt, world); }
  prewarm(on: boolean): void { for (const s of this.stages) s.prewarm(on); }
  dispose(): void { for (const s of this.stages) s.dispose(); }
}

/** The stage of the floor's boss, if it has one of its own. */
export function bossStageFor(t: StageTools): BossStage | null {
  switch (t.world.biome.bossId) {
    case 'enemy.warden': return new ThornveilStage(t);
    case 'enemy.morvane': return new Both([new MorvaneStage(t), new TwinsStage(t)]);
    case 'enemy.hemora': return new HemoraStage(t);
    case 'enemy.archivist': return new ArchivistStage(t);
    case 'enemy.unraveler': return t.world.floor.rift ? new Both([new UnravelerStage(t), new EchoStage(t)]) : new UnravelerStage(t);
    case 'enemy.sovereign': return new SovereignStage(t);
    default: return null;
  }
}
