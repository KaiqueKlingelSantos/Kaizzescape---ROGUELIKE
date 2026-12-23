import * as THREE from 'three';
import { ACTOR_LOOK, HERO_LINEUP, SELECT_STAGE_LOOK, type BiomeLook } from '../data/artDirection';
import { CHARACTERS, CHARACTER_BY_ID } from '../data/characters';
import { applyActorShader, createActorUniforms } from './actorShader';
import { disposeRig, disposeTree } from './dispose';
import { HeroAnimator } from './heroAnimator';
import { instantiateHero, type HeroTemplate } from './heroAssets';
import { buildHero } from './heroes';
import type { IsoCamera } from './isoCamera';
import { ENEMY_OUTLINE, type ModelRig } from './models';
import { breath, volumeScale, type SquashScale } from './procAnim';
import { paint, surface, turned } from './sculpt';

/**
 * What the lineup needs from the renderer (GameRenderer satisfies it structurally): the scene it stands in,
 * the iso camera it frames, the stage lighting and the shader prewarm.
 */
export interface LineupHost {
  readonly scene: THREE.Scene;
  readonly iso: IsoCamera;
  setBiomeLook(look: BiomeLook): void;
  followLight(x: number, y: number): void;
  precompile(samples: THREE.Object3D[]): void;
}

interface Slot {
  id: string;
  x: number;
  y: number;
  rig: ModelRig;
  statue: boolean;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  phase: number;
  /** The authored hero's clip player (LOD0, with its face), or null for the procedural model and statues. */
  animator: HeroAnimator | null;
}

const L = HERO_LINEUP;

/**
 * The hero select's 3D stage (spec HUB_AND_PROGRESSION §8, decision D12): the six heroes on hexagonal
 * pedestals in roster order, left to right on screen along a shallow arc that bows away from the camera,
 * every one facing the camera. Unlocked heroes wear the actor shader with their accent rim, breathe and greet
 * when focused (a turn and a raised hand); locked heroes are stone statues with a pale outline, their pedestal
 * ring dimmed. The camera eases to the focused hero, framed off-center so the detail panel has room (or cuts
 * with reduced motion), and the key light follows it. The stage adds no light (the light count is part of the
 * program cache key, KZS-044). Everything it builds is released by `dispose`, which also restores the zoom.
 */
export class HeroLineupView {
  readonly root = new THREE.Group();
  readonly heroIds: readonly string[] = CHARACTERS.map((c) => c.id);
  private readonly stage = new THREE.Group();
  private readonly slots = new Map<string, Slot>();
  private readonly stone = new THREE.MeshStandardMaterial({ color: L.statue.stone, roughness: 0.95, flatShading: true });
  private readonly stoneCloth = new THREE.MeshStandardMaterial({ color: L.statue.stone, roughness: 0.95, flatShading: true, side: THREE.DoubleSide });
  private readonly statueOutline = new THREE.MeshBasicMaterial({ color: L.statue.outline, side: THREE.BackSide });
  /** Materials statues share (disposed once, by the lineup) plus the module-level outline every model shares. */
  private readonly statueKeep: ReadonlySet<THREE.Material> = new Set<THREE.Material>([this.stone, this.stoneCloth, this.statueOutline, ENEMY_OUTLINE]);
  private readonly beam: THREE.Mesh;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly squash: SquashScale = { xz: 1, y: 1 };
  private focused = '';
  private beamFade = 0;
  private gestureT = Number.POSITIVE_INFINITY;
  private time = 0;
  private disposed = false;
  /** False until the first focus: the first hero seen plays its entrance, later focuses the select clip. */
  private entered = false;

  /**
   * `templateOf`: a hero's authored file once it has loaded (render/heroAssetLoader.ts), else null. An unlocked
   * hero with a file stands as its skinned LOD0 with an animator; `refreshModels` swaps one in when it arrives.
   */
  constructor(readonly host: LineupHost, private readonly unlocked: (id: string) => boolean,
    private readonly opts: { reduceMotion: boolean; reduceFlashing?: boolean },
    private readonly templateOf: (id: string) => HeroTemplate | null = () => null) {
    host.setBiomeLook(SELECT_STAGE_LOOK);
    host.iso.setZoom(L.zoom);
    this.root.add(this.stage);
    this.buildFloor();
    const p = L.pedestal;
    // A worn drum of the Hearth's stone, centered like the plain cylinder it replaces.
    const pedestalGeo = paint(turned([
      [0, 0], [p.radiusBottom, 0], [p.radiusBottom * 1.02, p.height * 0.3], [p.radiusTop * 1.0, p.height * 0.42],
      [p.radiusTop * 0.97, p.height * 0.8], [p.radiusTop * 1.05, p.height * 0.9], [p.radiusTop * 1.02, p.height], [0, p.height],
    ], 16, { wobble: 0.035, seed: 4 }), surface({ base: p.color, mottle: p.mottle, moss: p.dust, mossCover: 0.35, edge: 0.6, foot: 0x0d1017, footHeight: p.height * 0.5, seed: 4 })).translate(0, -p.height / 2, 0);
    const pedestalMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const ringGeo = new THREE.TorusGeometry(p.radiusTop * 0.86, p.ringWidth, 4, 48);
    const blobGeo = new THREE.CircleGeometry(1, 20);
    const blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: L.contactShadowOpacity, depthWrite: false });
    const n = this.heroIds.length;
    const iso = host.iso;
    this.heroIds.forEach((id, i) => {
      const k = i - (n - 1) / 2;
      const along = k * L.spacing;
      const back = L.arc * k * k;
      const x = iso.right.x * along + iso.forward.x * back;
      const y = iso.right.y * along + iso.forward.y * back;
      const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
      pedestal.position.set(x, p.height / 2, y);
      pedestal.rotation.y = Math.PI / p.sides;
      pedestal.castShadow = true;
      pedestal.receiveShadow = true;
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, p.height + 0.005, y);
      const blob = new THREE.Mesh(blobGeo, blobMat);
      blob.rotation.x = -Math.PI / 2;
      blob.position.set(x, p.height + 0.01, y);
      blob.scale.setScalar(0.55);
      this.stage.add(pedestal, ring, blob);
      const statue = !unlocked(id);
      const phase = i * 0.17;
      const slot: Slot = { id, x, y, statue, ring, ringMat, phase, ...this.buildRig(id, statue, phase) };
      this.placeRig(slot);
      this.paintRing(slot);
      this.slots.set(id, slot);
    });
    const b = L.beam;
    // One sheet facing the camera, behind the hero: a cylinder's outline would draw a hard-edged cone.
    const beamGeo = new THREE.PlaneGeometry(2, b.height, 12, 16);
    // Vertex alpha: brightest along the middle just above the pedestal, nothing at every edge.
    const pos = beamGeo.attributes.position;
    const fade = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const k = 0.5 - pos.getY(i) / b.height;
      const u = pos.getX(i);
      pos.setX(i, u * (b.radiusTop + (b.radiusBottom - b.radiusTop) * k));
      fade.set([1, 1, 1, 6.75 * k * k * (1 - k) * (1 - u * u) ** 2], i * 4);
    }
    beamGeo.setAttribute('color', new THREE.BufferAttribute(fade, 4));
    this.beamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.beam = new THREE.Mesh(beamGeo, this.beamMat);
    this.beam.rotation.y = L.facingYaw;
    this.beam.visible = false;
    this.stage.add(this.beam);
    host.scene.add(this.root);
    host.precompile([]);
  }

  heroPosition(id: string): { x: number; y: number } {
    const s = this.slot(id);
    return { x: s.x, y: s.y };
  }

  rigOf(id: string): ModelRig {
    return this.slot(id).rig;
  }

  /** The hero's clip player, or null when it stands as a procedural model or a statue. */
  animatorOf(id: string): HeroAnimator | null {
    return this.slot(id).animator;
  }

  /** The focused hero ('' before the first focus). */
  get focusedId(): string {
    return this.focused;
  }

  isStatue(id: string): boolean {
    return this.slot(id).statue;
  }

  /** Where the camera rests for a hero: the hero placed at `framing` of the screen width, `drop` below center. */
  cameraTarget(id: string): { x: number; y: number } {
    const s = this.slot(id);
    const iso = this.host.iso;
    const shift = (0.5 - L.framing) * iso.viewWidth;
    return { x: s.x + iso.right.x * shift + iso.forward.x * L.drop, y: s.y + iso.right.y * shift + iso.forward.y * L.drop };
  }

  /** Focuses a hero: the camera eases there (cuts with `snap` or reduced motion), the beam moves, the hero greets. */
  focus(id: string, snap = false): void {
    const s = this.slot(id);
    if (id === this.focused && !snap) return;
    this.focused = id;
    const cut = snap || this.opts.reduceMotion;
    if (cut) {
      const t = this.cameraTarget(id);
      this.host.iso.snap(t.x, t.y);
    }
    this.host.followLight(s.x, s.y);
    const { forward } = this.host.iso;
    this.beam.position.set(s.x + forward.x * L.beam.behind, L.pedestal.height + L.beam.height / 2, s.y + forward.y * L.beam.behind);
    this.beamMat.color.setHex(CHARACTER_BY_ID.get(id)!.accent);
    this.beam.visible = true;
    this.beamFade = cut ? 1 : 0;
    this.beamMat.opacity = L.beam.opacity * this.beamFade;
    this.gestureT = s.statue || this.opts.reduceMotion ? Number.POSITIVE_INFINITY : 0;
    // An authored hero greets with its own clips: the entrance on the first view, then the select clip.
    if (s.animator && !this.opts.reduceMotion) s.animator.play(this.entered ? 'select' : 'entrance');
    this.entered = true;
  }

  /** Per render frame (unscaled presentation time). */
  update(dt: number): void {
    this.time += dt;
    if (this.focused) {
      const iso = this.host.iso;
      const t = this.cameraTarget(this.focused);
      if (this.opts.reduceMotion) iso.snap(t.x, t.y);
      else {
        const k = 1 - Math.exp(-L.sharpness * dt);
        iso.snap(iso.focusX + (t.x - iso.focusX) * k, iso.focusY + (t.y - iso.focusY) * k);
      }
      this.beamFade = Math.min(1, this.beamFade + dt * L.beam.fadePerSecond);
      this.beamMat.opacity = L.beam.opacity * this.beamFade;
    }
    this.gestureT += dt;
    for (const s of this.slots.values()) if (!s.statue) this.animate(s, dt);
  }

  /** Rebuilds the heroes whose lock state changed (a hero bought on the select steps out of its statue). */
  refreshUnlocks(): void {
    this.refresh();
  }

  /** Swaps in the authored models that have loaded since the heroes were built (in place, same pedestal). */
  refreshModels(): void {
    this.refresh();
  }

  private refresh(): void {
    let changed = false;
    for (const s of this.slots.values()) {
      const statue = !this.unlocked(s.id);
      const upgrade = !statue && !s.animator && !!this.templateOf(s.id);
      if (statue === s.statue && !upgrade) continue;
      this.releaseRig(s);
      s.statue = statue;
      Object.assign(s, this.buildRig(s.id, statue, s.phase));
      this.placeRig(s);
      this.paintRing(s);
      changed = true;
      if (s.id === this.focused && !statue && !this.opts.reduceMotion) this.gestureT = 0;
    }
    if (changed) this.host.precompile([]);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.host.scene.remove(this.root);
    for (const s of this.slots.values()) this.releaseRig(s);
    this.slots.clear();
    disposeTree(this.stage);
    for (const m of [this.stone, this.stoneCloth, this.statueOutline]) m.dispose();
    this.host.iso.setZoom(1);
  }

  private slot(id: string): Slot {
    const s = this.slots.get(id);
    if (!s) throw new Error(`HeroLineupView: unknown hero ${id}`);
    return s;
  }

  private buildFloor(): void {
    const f = L.floor;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(f.radius, 48), new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    const threadMat = new THREE.MeshBasicMaterial({ color: f.thread, transparent: true, opacity: f.threadOpacity, depthWrite: false });
    this.stage.add(floor);
    for (const r of f.threadRadii) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.03, r + 0.03, 96), threadMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.01;
      this.stage.add(ring);
    }
  }

  /**
   * Builds the slot's model: a statue from the procedural hero when locked, else the authored LOD0 with an animator
   * when its file has loaded, else the procedural hero.
   */
  private buildRig(id: string, statue: boolean, phase: number): { rig: ModelRig; animator: HeroAnimator | null } {
    const accent = CHARACTER_BY_ID.get(id)!.accent;
    const template = statue ? null : this.templateOf(id);
    const authored = template ? instantiateHero(template, 0, accent) : null;
    const rig = authored ?? buildHero(id);
    if (statue) this.petrify(rig);
    else {
      const u = createActorUniforms(accent, ACTOR_LOOK.rim.playerStrength);
      for (const m of rig.materials) applyActorShader(m, u);
    }
    // Each pedestal blinks and flourishes on its own sequence.
    return { rig, animator: authored ? new HeroAnimator(authored, Math.round(phase * 1000) + 1, { flourish: true }) : null };
  }

  /** Turns a hero into a stone statue: one stone for every surface and glow, a pale shell for every outline. */
  private petrify(rig: ModelRig): void {
    const old = new Set<THREE.Material>();
    rig.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.Material;
      old.add(mat);
      m.material = mat.side === THREE.BackSide ? this.statueOutline : mat.side === THREE.DoubleSide ? this.stoneCloth : this.stone;
    });
    for (const m of rig.materials) old.add(m);
    for (const m of old) if (!this.statueKeep.has(m)) m.dispose();
    rig.materials.length = 0;
    rig.glow.length = 0;
  }

  private placeRig(s: Slot): void {
    const r = s.rig.root;
    r.position.set(s.x, L.pedestal.height, s.y);
    r.rotation.y = L.facingYaw;
    r.scale.setScalar(ACTOR_LOOK.playerScale);
    this.root.add(r);
  }

  private releaseRig(s: Slot): void {
    this.root.remove(s.rig.root);
    s.animator?.dispose();
    s.animator = null;
    if (s.statue) disposeTree(s.rig.root, this.statueKeep);
    else disposeRig(s.rig);
  }

  private paintRing(s: Slot): void {
    if (s.statue) s.ringMat.color.setHex(L.pedestal.lockedRing);
    else s.ringMat.color.setHex(CHARACTER_BY_ID.get(s.id)!.accent).multiplyScalar(L.pedestal.ringIntensity);
  }

  /** Idle (breathing, hand bob, halo) plus the greeting of the focused hero; clips for an authored hero. */
  private animate(s: Slot, dt: number): void {
    const rig = s.rig;
    if (s.animator) {
      s.animator.update(dt, { speed: 0, alive: true, dashing: false, frozen: false, reduceFlashing: this.opts.reduceFlashing ?? false });
      return;
    }
    volumeScale(-breath(this.time, s.phase), this.squash);
    rig.body.scale.set(this.squash.xz, this.squash.y, this.squash.xz);
    const g = s.id === this.focused ? gesture(this.gestureT) : 0;
    rig.body.rotation.y = g * L.gesture.turn;
    if (rig.parts.halo) rig.parts.halo.rotation.z = this.time * 1.6;
    if (rig.parts.handL) {
      rig.parts.handL.position.y = 1.0 + Math.sin(this.time * 3 + s.phase) * 0.05;
      rig.parts.handR.position.y = 1.0 + Math.cos(this.time * 3 + s.phase) * 0.05 + g * L.gesture.handLift;
    }
  }
}

/** The greeting curve: 0 → 1 → 0 over `HERO_LINEUP.gesture.duration` (smooth both ways), 0 outside it. */
function gesture(t: number): number {
  const d = L.gesture.duration;
  if (t < 0 || t >= d) return 0;
  return Math.sin((t / d) * Math.PI);
}
