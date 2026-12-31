import type * as THREE from 'three';
import { GEAR_SLOTS } from '../data/gear';
import { WORN_LOOK } from '../data/gearVfx';
import type { WornGear } from '../sim/gearItems';
import type { ActorUniforms } from './actorShader';
import type { HeroRig } from './heroAssets';
import { dress, sweepOf, undress, type WornModels, type WornPiece } from './wornGear';

/** Everything that shows on the body: the weapon has a hand of its own (`heroWeapon.ts`). */
const SHOWN = GEAR_SLOTS.filter((s) => s !== 'weapon');

/**
 * Keeps one hero dressed in what is worn. Called every frame with the very object the run holds: it only looks closer when that object
 * is another one, and only makes clothes when a piece that shows changed. The first set goes on in silence; after that a light climbs
 * what is put on.
 */
export class Clothes {
  private worn: WornGear | null = null;
  private file: WornModels | null = null;
  private t: number = WORN_LOOK.sweep.time;

  constructor(private readonly rig: HeroRig, private readonly uniforms: ActorUniforms, /** Everything it wears sinks into this color (Your Echo). */ private readonly sunk?: number) {}

  /** `file`: null until the hero's clothes have loaded, and forever if they never do. */
  update(dt: number, worn: WornGear, file: WornModels | null): void {
    if (worn !== this.worn || file !== this.file) this.change(worn, file);
    const S = WORN_LOOK.sweep;
    if (this.t >= S.time) return;
    this.t = Math.min(S.time, this.t + dt);
    const light = sweepOf(this.rig);
    if (light) light.value = this.t >= S.time ? 2 : this.t / S.time;
  }

  private change(worn: WornGear, file: WornModels | null): void {
    const before = this.worn, first = !before || file !== this.file;
    this.worn = worn;
    this.file = file;
    if (!file) { undress(this.rig); return; }
    if (!first && SHOWN.every((s) => worn[s]?.def === before[s]?.def && worn[s]?.rarity === before[s]?.rarity)) return;
    dress(this.rig, file, SHOWN.flatMap((s): WornPiece[] => (worn[s] ? [{ def: worn[s].def, rarity: worn[s].rarity }] : [])), this.uniforms);
    if (this.sunk !== undefined) (this.rig.materials[this.rig.materials.length - 1] as THREE.MeshStandardMaterial).color.setHex(this.sunk);
    if (!first) this.t = 0;
  }
}
