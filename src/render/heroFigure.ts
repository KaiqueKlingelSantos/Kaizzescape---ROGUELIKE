import * as THREE from 'three';
import { HERO_FIGURE as F, SELECT_STAGE_LOOK } from '../data/artDirection';
import { GAITS, HOVERS } from '../data/gait';
import type { WornGear } from '../sim/gearItems';
import { applyActorShader, createActorUniforms } from './actorShader';
import { Clothes } from './clothes';
import { disposeRig } from './dispose';
import { approach } from './gait';
import { HeroAnimator } from './heroAnimator';
import { heroRim, instantiateHero, type HeroTemplate } from './heroAssets';
import { HeroWeapon } from './heroWeapon';
import type { WornModels } from './wornGear';

/** What the figure needs from the renderer (`GameRenderer`). */
export interface FigureHost {
  still(scene: THREE.Scene, camera: THREE.Camera, out: HTMLCanvasElement, exposure: number): void;
}

/**
 * The hero on the equipment screens (docs/equipment/VISUAL_PROJETO.md §6): the very body, clothes and weapon of play, standing and
 * breathing in a small scene of their own, drawn by the game's renderer into the screen's canvas. No second graphics context.
 */
export class HeroFigure {
  readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
  private readonly rig;
  private readonly animator: HeroAnimator;
  private readonly weapon: HeroWeapon | null;
  private readonly clothes: Clothes;
  private worn: WornGear = {};
  private yaw = F.yaw;
  private gone = false;

  constructor(private readonly host: FigureHost, template: HeroTemplate, accent: number, readonly canvas: HTMLCanvasElement,
    private readonly file: () => WornModels | null, private readonly opts: { still: boolean; reduceFlashing: boolean }) {
    this.rig = instantiateHero(template, 1, accent);
    const u = createActorUniforms(accent, heroRim(this.rig));
    for (const m of this.rig.materials) applyActorShader(m, u);
    this.clothes = new Clothes(this.rig, u);
    this.animator = new HeroAnimator(this.rig, 1, { gait: GAITS[template.entry.hero], hover: HOVERS[template.entry.hero] });
    this.weapon = this.animator.weapon = HeroWeapon.of(this.rig.root, this.rig.body);
    const L = SELECT_STAGE_LOOK.light;
    const key = new THREE.DirectionalLight(L.key, L.keyIntensity), rim = new THREE.DirectionalLight(L.rim, L.rimIntensity * F.rim);
    key.position.set(...F.key);
    rim.position.set(...F.back);
    this.scene.background = new THREE.Color(F.ground);
    this.scene.add(new THREE.HemisphereLight(L.sky, L.ground, L.hemiIntensity), key, rim, this.rig.root);
    if (this.weapon) this.scene.add(this.weapon.group);
    const h = template.entry.top * F.tall, mid = template.entry.top * F.middle;
    this.camera.top = h / 2;
    this.camera.bottom = -h / 2;
    this.camera.position.set(0, mid + Math.sin(F.pitch) * 12, Math.cos(F.pitch) * 12);
    this.camera.lookAt(0, mid, 0);
    this.rig.root.rotation.y = this.yaw;
  }

  wear(worn: WornGear): void {
    this.worn = worn;
  }

  /** Turns the hero by `by` radians: at once under the hand, or on their own feet. */
  turn(by: number, now = false): void {
    this.yaw += by;
    if (now || this.opts.still) this.rig.root.rotation.y = this.yaw;
  }

  draw(dt: number): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (this.gone || !w || !h) return;
    const root = this.rig.root;
    root.rotation.y += (this.yaw - root.rotation.y) * approach(F.turnRate, dt);
    this.clothes.update(dt, this.worn, this.file());
    this.weapon?.wield(this.worn.weapon?.def ?? null, false);
    this.weapon?.step(dt, null);
    this.animator.update(dt, { speed: 0, alive: true, dashing: false, frozen: this.opts.still, reduceFlashing: this.opts.reduceFlashing });
    const half = (this.camera.top * w) / h;
    if (half !== this.camera.right) {
      this.camera.right = half;
      this.camera.left = -half;
      this.camera.updateProjectionMatrix();
    }
    this.host.still(this.scene, this.camera, this.canvas, SELECT_STAGE_LOOK.light.exposure);
    this.canvas.classList.add('drawn');
  }

  dispose(): void {
    if (this.gone) return;
    this.gone = true;
    this.animator.dispose();
    disposeRig(this.rig);
  }
}
