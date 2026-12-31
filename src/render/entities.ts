import { closeStruck, strikeAt, unstruck, type Struck } from './struck';
import { passageDepth } from './bosses/unravelerStage';
import * as THREE from 'three';
import { CREATURE_POSES } from '../data/creaturePoses';
import { CREATURE_FALLS } from '../data/creatureFall';
import { poseDrift } from './creatures/drift';
import { StatusPips } from './statusPips';
import { ACTOR_LOOK, ANIMATION, FEEDBACK, hdrFor, pulse, ROLE_COLORS, STATUS_OVERLAY, VFX, type StatusOverlay } from '../data/artDirection';
import { COMBAT, BOSS_RULES, ROOMS } from '../data/balance';
import { guardUp } from '../combat/damage';
import { adoptedElement } from '../sim/enemyRules';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ELEMENTS, STATUS_IDS, STATUS_INDEX, type ElementId } from '../data/elements';
import { undoingOf, type Undoing } from '../data/undoing';
import { undoBody, type Undone } from './undoing';
import { ENEMIES, type EnemyDef } from '../data/enemies';
import { getEvent } from '../data/events';
import { chestLook, type ChestForm } from '../data/chests';
import { chestPose, type ChestPose } from './chest';
import { buildChest, moveChest } from './chestForms';
import { buildShrine, poseShrine } from './shrines';
import { buildTrace, nearness, poseTrace, traceLight } from './traces';
import { getTrace } from '../data/traces';
import { shrineLook } from '../data/shrines';
import { magicMat } from './interactables';
import { rays, shardRing, soft } from './softLight';
import { getRelic } from '../data/relics';
import { getSigil, RARITIES, type Rarity } from '../data/sigils';
import { type WaveVoice, TEAM_ENEMY, type Actor, type Interactable } from '../sim/types';
import type { World } from '../sim/world';
import { applyActorShader, createActorUniforms, setActorShaderTime, type ActorUniforms } from './actorShader';
import { buildEventPlace, settleAnswer, type EventPlace } from './eventPlaces';
import { buildProp, type ModelRig } from './models';
import { GAITS, HOVERS } from '../data/gait';
import { approach, follow60 } from './gait';
import { HeroAnimator } from './heroAnimator';
import { buildGearDrop, carried, sculptGear } from './gearModels';
import { ELITE_TRAITS } from '../data/eliteTraits';
import { DUSK as ECHO_DUSK, heroRim, instantiateEcho, instantiateHero, type HeroRig, type HeroTemplate } from './heroAssets';
import { buildHero } from './heroes';
import { buildActorModel } from './actorModels';
import { SHAPE, type ParticleSystem } from './particles';
import { FLINCH } from '../data/blastVfx';
import { attackSquash, breath, castPose, chargedGlow, flashLeft, flinchCurve, flinchStrength, impactSquash, leanAngle, leanAxes, volumeScale, type LeanAxes, type SquashScale } from './procAnim';
import { ECHO_POSES, gaitOf, type BossPresence } from '../data/bossPresence';
import { BossPoser, deathFade, type ActInput } from './bossPoser';
import { CreatureMotion, type MotionInput } from './creatureMotion';
import { poseMorvane } from './bosses/morvaneStage';
import { poseThornveil } from './bosses/thornveilPose';
import { disposeRig, disposeTree } from './dispose';
import { HeroWeapon } from './heroWeapon';
import { Clothes } from './clothes';
import { throwingShade } from './shade';
import { echoAway, EchoSwing } from './echoSwing';
import { dress, type WornModels } from './wornGear';
import { programsOf } from './samplePrograms';

/** Thornveil's cage halves swing this far open (rad); the stag's lantern stays dim this long after an interrupt (s). */
const CAGE_OPEN = 1.05;
const LANTERN_SPUTTER = 0.6;
const FROST = new THREE.Color(0xcfe8ff);
/** Grimoire glow per school of the Archivist's reads (Fire, Ice, Storm), in data order. */
export const SCHOOL_GLOW = [0xff8a3a, 0x8fdcff, 0xd8f0ff];

/** A Duskstalker in the shadow: how much of it is torn away, and the color of what is left's edge. */
const VEIL_DEPTH = 0.44, VEIL_EDGE = 0x7a4ac8;

const DASH_INDICES = 36;
/** Flat ring of `dashes` arcs at `radius` (width `w`), lying on the ground plane. */
export function dashedRing(radius: number, w: number, dashes: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const step = (Math.PI * 2) / dashes;
  for (let k = 0; k < dashes; k++) parts.push(new THREE.RingGeometry(radius - w, radius, 6, 1, k * step, step * 0.55));
  const g = mergeGeometries(parts)!;
  g.rotateX(-Math.PI / 2);
  return g;
}

function flatRing(inner: number, outer: number): THREE.BufferGeometry {
  return new THREE.RingGeometry(inner, outer, 32).rotateX(-Math.PI / 2);
}

/**
 * Binds simulation actors and interactables to procedural models. Reads sim state (never writes):
 * locomotion bob and lean, facing, attack anticipation glow, hit flash, status overlays (actor shader),
 * spawn and death dissolves, elite aura, boss weak-point glow, floating health bars.
 */
/** Statuses ordered by overlay priority (highest first), built once from the data table. */
const STATUS_BY_PRIORITY = [...STATUS_IDS].sort((a, b) => STATUS_OVERLAY[b].priority - STATUS_OVERLAY[a].priority);
/** Seconds for a status overlay to fade in or out. */
const STATUS_FADE = 0.12;
/** Reused out-parameter for the body squash (no per-frame allocation). */
const tmpSquash: SquashScale = { y: 1, xz: 1 };
const tmpLean: LeanAxes = { x: 0, z: 0 };

export const RARITY_HEX: Record<Rarity, number> = { common: 0xc9d1d9, uncommon: 0x5cff8a, rare: 0x4aa8ff, epic: 0xc77dff, legendary: 0xffb347 };

interface ActorView {
  actor: Actor;
  rig: ModelRig;
  shadow: THREE.Mesh;
  bar: THREE.Group | null;
  barFill: THREE.Mesh | null;
  aura: THREE.Mesh | null;
  /** Duskstalker: how far into the shadow it is (0 to 1, eased). */
  veil: number;
  /** Shield lowering (0 raised, 1 lowered) and the gear's turn (eased so they never snap). */
  guardDown: number;
  /** Thornveil: how far his thorns are out, his lamps still burning and each lamp's light. */
  grown: number;
  lamps: number;
  lampLight: Float32Array;
  /** Morvane: the side its next toll throws the bell to. */
  tollSide: number;
  gearSpeed: number;
  /**
   * C8: Thornveil's cage opening (0–1, eased), the Lantern Stag's lantern sputter (s left
   * after an interrupted Mend) and whether a Mend was winding up on the last frame.
   */
  cage: number;
  sputter: number;
  mending: boolean;
  dying: number;
  /** Edge color of the death dissolve (the killing element or the enemy accent). */
  deathColor: number;
  /** Death pop (art bible §8.2): dissolve length, the killing blow's direction (unit, or 0) and the scale at death. */
  deathTime: number;
  /** Share of it the body stays whole (a boss's own ending). */
  deathHold: number;
  /** Element of the last hit; the way the body comes undone (null: a boss, which ends its own way) and the turn that has given it. */
  lastElement: ElementId | null;
  undoing: Undoing | null;
  turned: number;
  /** Where the last blow opened a boss's weave; null for everybody else. */
  struck: Struck | null;
  /** The tier of a death whose dust has not flown yet: it does as the body starts to go. */
  dust: DeathTier | null;
  lurchX: number;
  lurchY: number;
  deathScale: number;
  uniforms: ActorUniforms;
  statusAmount: number;
  phase: number;
  lastX: number;
  lastY: number;
  speed: number;
  /** Smoothed forward acceleration (m/s²) and the eased lean angle (procedural animation, §9). */
  accel: number;
  lean: number;
  /** Smoothed world velocity (sim units/s): the lean tilts toward it, not toward the facing. */
  velX: number;
  velY: number;
  /** Seconds since the last hit (impact squash) and since the last cast (player cast pose). */
  hitT: number;
  castT: number;
  /** The last blow: which way it threw the body, how hard (radians), seconds since, and the color it left. */
  blowX: number;
  blowY: number;
  blow: number;
  blowT: number;
  blowColor: number;
  /** How deep in a stagger the body hangs (0–1, eased). */
  dazed: number;
  /** Last sim hit-flash value: a rise means a new hit. */
  prevFlash: number;
  /** Breathing phase, so a crowd never breathes in sync. */
  breathPhase: number;
  /** Authored body height (flyers hover: the bob is added on top, never replacing it). */
  bodyY: number;
  /**
   * The authored hero's clip player (render/heroAnimator.ts), or null for procedural models. A rig with an animator
   * takes its idle, run, breath, hand and cast motion from clips: the procedural bob, breath, hand bob and cast
   * recoil skip it (animation guidelines §5).
   */
  animator: HeroAnimator | null;
  /** Your Echo with the player's weapon. */
  swing: EchoSwing | null;
  /** What the hero wears, on the hero who fights. */
  clothes: Clothes | null;
  /** Your Echo's body in its blows, and the state it was in on the last frame. */
  poser: BossPoser | null;
  lastAct: string;
  /** A creature with its own gait (data/creatureGait.ts); null keeps the plain bob. */
  motion: CreatureMotion | null;
}

/** `turn`: which way it goes round. */
interface Offer { root: THREE.Group; fan: THREE.Mesh; shards: THREE.Group; light: THREE.MeshBasicMaterial; stone: THREE.Material | null; turn: 1 | -1 }

interface PropView {
  it: Interactable;
  rig: ModelRig;
  opened: number;
  /** What tells how rare an offer is (art bible §8.2): rays and splinters by tier; null for props that are not rewards. */
  offer: Offer | null;
  tier: Rarity | null;
  /** Seconds since the prop appeared (legendary entrance). */
  age: number;
  /** Event: the model shows what the answer changed. */
  settled: boolean;
}

/** Hearth stations, mechanisms and root gates are drawn with their level (render/hearthView.ts, LevelView.buildGates). */
function standsAlone(it: Interactable): boolean {
  return it.kind !== 'station' && it.kind !== 'mechanism' && !(it.kind === 'feature' && getEvent(it.itemId!).presentation === 'gate');
}

/** The light of each event place: its glow and motes. */
/** Both the shrine of a plain floor and the one among a biome's events. */
const isShrine = (it: Interactable): boolean => it.kind === 'shrine' || (it.kind === 'feature' && getEvent(it.itemId!).presentation === 'shrine');
const EVENT_LIGHT = { shrine: 0xff2a55, lampPost: 0xffb45a, callingStone: 0x7ff0d0, openWall: 0xffe0a0 } as const;

const white = new THREE.Color(1, 1, 1);
const tmpBlow = new THREE.Color();
const tmpFlinch: LeanAxes = { x: 0, z: 0 };

/** Feedback tier of a death (art bible §8.2). */
export type DeathTier = 'kill' | 'eliteKill' | 'bossKill';

/** Death lurch progress (0 → 1, ease-out over 0.15 s), then held. */
export function deathLurch(since: number): number {
  const t = Math.min(1, Math.max(0, since / 0.15));
  return 1 - (1 - t) * (1 - t);
}

/** Death swell (0 → 1 → 0 over `FEEDBACK.death.swellTime`). */
export function deathSwell(since: number): number {
  const t = since / FEEDBACK.death.swellTime;
  return t > 0 && t < 1 ? Math.sin(Math.PI * t) : 0;
}
const tmp = new THREE.Color();
const tmpUndone: Undone = { wide: 1, tall: 1, lift: 0, turn: 0, gone: 0, shake: 0 };
const tmpMotion: MotionInput = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, scale: 1, frozen: false, leap: false };
const tmpAct: ActInput = { state: 'chase', kind: null, wind: 0, back: 0, phase: 1 };
/** Share of the common sink left to a body that lies down, and how late it comes apart (1 evenly). */
const OWN_SINK = 0.4;
const OWN_FADE = 2.3;
/** Share of a body already gone when its dust flies. */
const DUST_AT = 0.12;
/** Your Echo's hand is out at this share of its warning. */
const RAISED = 0.6;
/** What a boss is doing, for its body (the same object every time). */
function actOf(a: Actor): ActInput {
  const ai = a.ai, left = Math.max(0, ai?.timer ?? 0), o = tmpAct;
  o.state = a.alive ? ai?.state ?? 'chase' : 'dead';
  o.kind = ai?.attack?.kind ?? null;
  o.wind = o.state === 'windup' && ai?.attack ? 1 - left / Math.max(0.01, ai.attack.telegraph) : 0;
  o.back = o.state === 'recover' && ai?.attack ? 1 - left / Math.max(0.01, ai.attack.recovery) : 0;
  o.phase = a.phase;
  return o;
}

/** How fast a model turns to where its actor faces (1/s): the same lag at any frame rate. */
const FACING_RATE = 18.6;

/** Creatures that between them need every program of all creatures: known once the first floor sampled them all. */
let sampled: EnemyDef[] | null = null;

export class EntityView {
  readonly group = new THREE.Group();
  private readonly actors = new Map<number, ActorView>();
  private readonly props = new Map<number, PropView>();
  private readonly shadowGeo = new THREE.CircleGeometry(1, 20);
  /** Shared by every offer: a fan of rays, and one ring of splinters for each number of them. */
  private readonly raysGeo = rays();
  private readonly shardGeo = new Map<number, THREE.BufferGeometry>();
  /** Called when a legendary reward's entrance lands (the world view adds a small shake). */
  onLegendary: ((x: number, y: number) => void) | null = null;
  private readonly shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: ACTOR_LOOK.contactShadow.opacity, depthWrite: false });
  private readonly barBg = new THREE.MeshBasicMaterial({ color: 0x120a0a, transparent: true, opacity: 0.8, depthWrite: false });
  private readonly barFg = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.25, 0.25), depthWrite: false });
  private readonly barGeo = new THREE.PlaneGeometry(1, 1);
  private readonly playerRing: THREE.Mesh;
  /** A picture of the world, not a game: no ring at the hero's feet and no aim. */
  picture = false;
  private readonly reticle: THREE.Mesh;
  private readonly playerLight: THREE.PointLight;
  private readonly playerLightY: number;
  private time = 0;
  playerId = 0;
  /** "Reduce flashing": pulses become steady (art bible §11). */
  reduceFlashing = false;
  private readonly hero = { x: 0, y: 0 };
  /** A room is sealed: what was left along the way steps back. */
  private fighting = false;
  private readonly chestNow: ChestPose = chestPose(0);
  private biome = '';
  private rooms: ReadonlyArray<{ type: string }> = [];
  private chestForm: ChestForm = 'coffer';

  /**
   * `heroTemplate`: the player hero's authored file, when it has loaded (render/heroAssetLoader.ts); the player is
   * then a skinned LOD1 instance with an animator, else the procedural hero. `clothes`: that hero's worn pieces, once loaded.
   */
  constructor(private readonly particles: ParticleSystem, private readonly camera: THREE.Camera, private readonly heroId: string, playerAccent: number,
    private readonly heroTemplate: HeroTemplate | null = null, private readonly shown: (x: number, y: number) => boolean = () => true,
    private readonly clothes: () => WornModels | null = () => null) {
    this.shadowGeo.rotateX(-Math.PI / 2);
    const ringGeo = new THREE.RingGeometry(0.5, 0.6, 40);
    ringGeo.rotateX(-Math.PI / 2);
    this.playerRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(playerAccent).multiplyScalar(1.4), transparent: true, opacity: 0.7, depthWrite: false }));
    const retGeo = new THREE.ConeGeometry(0.16, 0.42, 3);
    retGeo.rotateZ(-Math.PI / 2);
    retGeo.rotateX(-Math.PI / 2);
    this.reticle = new THREE.Mesh(retGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(playerAccent).multiplyScalar(2), transparent: true, opacity: 0.85, depthWrite: false }));
    const PL = ACTOR_LOOK.playerLight;
    // Over an authored hero's head when it stands taller than the light (see ACTOR_LOOK.playerLight).
    this.playerLightY = Math.max(PL.height, heroTemplate ? heroTemplate.entry.top * ACTOR_LOOK.playerScale + PL.headClearance : 0);
    this.playerLight = new THREE.PointLight(playerAccent, PL.intensity * (this.playerLightY / PL.height) ** 2, PL.distance, PL.decay);
    this.group.add(this.playerRing, this.reticle, this.playerLight, this.pips.mesh);
    this.playerAccent = playerAccent;
  }

  private readonly playerAccent: number;
  /** Status icons over the health bars. */
  private readonly pips = new StatusPips();

  /** Thornveil's lamps: `left` of the three still burn (the last lantern's countdown). */
  lanterns(actorId: number, left: number): void {
    const v = this.actors.get(actorId);
    if (v) v.lamps = left;
  }

  /** Morvane's back throws the bell, to the other side each time. */
  toll(voice: WaveVoice): void {
    for (const v of this.actors.values()) {
      if (v.actor.def?.boss?.rules !== 'morvane' || !v.motion) continue;
      v.tollSide = -v.tollSide;
      const k = voice === 'high' ? 1.5 : 2.6;
      v.motion.knock(k * 0.55, k * v.tollSide);
    }
  }

  private create(a: Actor, world: World): ActorView {
    const isPlayer = a.id === world.player.id;
    const echo = a.def?.shape === 'echo', authored = isPlayer || echo ? this.heroBody(a) : null;
    const rig = authored ?? (isPlayer ? buildHero(this.heroId) : buildActorModel(a.def!, this.heroId));
    const scale = isPlayer ? 1 : a.radius / a.def!.radius;
    rig.root.scale.setScalar(scale);
    const rim = ACTOR_LOOK.rim;
    const uniforms = isPlayer
      ? createActorUniforms(this.playerAccent, heroRim(rig))
      : createActorUniforms(a.elite ? rim.eliteColor : rim.enemyColor, rim.enemyStrength);
    uniforms.uKzsDissolveColor.value.setHex(a.elite ? ROLE_COLORS.spawnPortalElite : ROLE_COLORS.spawnPortal);
    for (const m of rig.materials) applyActorShader(m, uniforms);
    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.scale.setScalar(a.radius * ACTOR_LOOK.contactShadow.scale);
    this.group.add(rig.root, shadow);
    let bar: THREE.Group | null = null;
    let barFill: THREE.Mesh | null = null;
    let aura: THREE.Mesh | null = null;
    if (!isPlayer && a.def!.archetype !== 'boss') {
      bar = new THREE.Group();
      const bg = new THREE.Mesh(this.barGeo, this.barBg);
      bg.scale.set(0.9, 0.09, 1);
      barFill = new THREE.Mesh(this.barGeo, this.barFg);
      barFill.scale.set(0.86, 0.06, 1);
      barFill.position.z = 0.001;
      bar.add(bg, barFill);
      bar.visible = false;
      this.group.add(bar);
    }
    if (a.elite) {
      // The ring under an elite says its trait: three knots, a bond's reach, a blow that comes twice.
      const g = a.trait === 'knot' ? dashedRing(a.radius * 1.5, a.radius * 0.32, ELITE_TRAITS.knot.hits)
        : a.trait === 'bond' ? mergeGeometries([dashedRing(ELITE_TRAITS.bond.radius, 0.07, 24), dashedRing(a.radius * 1.35, a.radius * 0.25, 1)])!
          : a.trait === 'echo' ? mergeGeometries([flatRing(a.radius * 1.1, a.radius * 1.3), flatRing(a.radius * 1.6, a.radius * 1.7)])!
            : flatRing(a.radius * 1.1, a.radius * 1.35);
      aura = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.16, 0.3), transparent: true, opacity: 0.8, depthWrite: false }));
      this.group.add(aura);
    }
    const gait = isPlayer ? undefined : gaitOf(a.def!);
    const v: ActorView = { actor: a, rig, shadow, bar, barFill, aura, veil: 0, guardDown: 0, grown: 0.3, lamps: 3, lampLight: new Float32Array(3), tollSide: 1, gearSpeed: 0.6, cage: 0, sputter: 0, mending: false, dying: 0, deathColor: a.def?.accent ?? 0xffffff, deathTime: ACTOR_LOOK.dissolve.deathTime, deathHold: 0, lurchX: 0, lurchY: 0, deathScale: 1, uniforms, statusAmount: 0, phase: 1, lastX: a.x, lastY: a.y, speed: 0,
      accel: 0, lean: 0, velX: 0, velY: 0, hitT: 99, castT: 99, prevFlash: 0, blowX: 0, blowY: 0, blow: 0, blowT: 99, blowColor: 0xffffff, lastElement: null, undoing: null, turned: 0, struck: a.def?.archetype === 'boss' ? unstruck() : null, dust: null, dazed: 0, breathPhase: (a.id * 0.618) % 1, bodyY: rig.body.position.y,
      clothes: null, swing: null,
      animator: authored ? new HeroAnimator(authored, a.id, { gait: GAITS[this.heroTemplate!.entry.hero], hover: HOVERS[this.heroTemplate!.entry.hero] }) : null,
      poser: authored && echo ? new BossPoser(ECHO_POSES) : null, lastAct: '',
      motion: gait ? new CreatureMotion(gait, rig, a.def!.speed, a.id, CREATURE_FALLS[a.def!.shape], CREATURE_POSES[a.def!.shape]) : null };
    if (v.animator && authored) {
      v.animator.weapon = HeroWeapon.of(authored.root, authored.body);
      if (v.animator.weapon) this.group.add(v.animator.weapon.group);
      v.clothes = new Clothes(authored, uniforms, echo ? ECHO_DUSK : undefined);
      if (echo) { v.swing = new EchoSwing(); v.animator.weapon?.sink(ECHO_DUSK, a.def!.accent, uniforms); }
    }
    this.actors.set(a.id, v);
    return v;
  }

  /** The authored hero for the player, or in shadow for the Echo of the player; null while the file has not loaded. */
  private heroBody(a: Pick<Actor, 'def'>): HeroRig | null {
    const t = this.heroTemplate;
    if (!t) return null;
    return a.def ? instantiateEcho(t, a.def.color, a.def.accent) : instantiateHero(t, 1, this.playerAccent);
  }

  /** The player as a still shape, an arm thrown out. */
  shade(): THREE.BufferGeometry {
    return throwingShade(this.heroTemplate, this.heroId);
  }

  /** An actor's model while it is shown (tests and dev tools). */
  rigOf(actorId: number): ModelRig | undefined {
    return this.actors.get(actorId)?.rig;
  }

  /** The authored hero's clip player for an actor, or null (procedural models). */
  animatorOf(actorId: number): HeroAnimator | null {
    return this.actors.get(actorId)?.animator ?? null;
  }

  /** Which body an actor wears: the authored file, the procedural model, or null while the view has not drawn it. */
  modelOf(actorId: number): 'authored' | 'procedural' | null {
    const v = this.actors.get(actorId);
    return v ? (v.animator ? 'authored' : 'procedural') : null;
  }

  private remove(v: ActorView): void {
    this.group.remove(v.rig.root, v.shadow);
    if (v.bar) this.group.remove(v.bar);
    if (v.aura) { this.group.remove(v.aura); disposeTree(v.aura); }
    v.animator?.dispose();
    disposeRig(v.rig);
    this.actors.delete(v.actor.id);
  }

  /**
   * One sample of every actor and prop model with its real materials (actor shader included), for
   * the shader prewarm. The caller keeps them alive for the floor and passes them to `disposeSamples`.
   */
  shaderSamples(): ModelRig[] {
    const rim = ACTOR_LOOK.rim;
    // The player's program: the skinned hero when its file has loaded (skinning is part of the program key).
    const hero = this.heroBody({ def: null }), rigs: ModelRig[] = [hero ?? buildHero(this.heroId)];
    // A creature with legs is skinned: a program of its own, so the sample gets its bones too.
    // One of each program is enough; which creatures those are is found out on the first floor (PRF-2).
    const known = sampled;
    const seen = new Set<string>(), first: EnemyDef[] = [];
    for (const e of known ?? ENEMIES) {
      const r = (e.shape === 'echo' ? this.heroBody({ def: e }) : null) ?? buildActorModel(e, this.heroId), g = gaitOf(e);
      if (g) new CreatureMotion(g, r, e.speed, 1);
      rigs.push(r);
      // The Echo wears the hero's own body, so it is always one of them.
      if (!known && (e.shape === 'echo' || programsOf(r).filter((p) => !seen.has(p) && seen.add(p)).length)) first.push(e);
    }
    sampled ??= first;
    for (const r of rigs) {
      const u = createActorUniforms(rim.enemyColor, rim.enemyStrength);
      for (const m of r.materials) applyActorShader(m, u);
    }
    // Clothes have a program of their own.
    const worn = hero && this.clothes();
    if (worn) dress(hero, worn, [{ def: [...worn.models.keys()][0], rarity: 'common' }], createActorUniforms(rim.enemyColor, rim.enemyStrength));
    rigs.push(buildChest('coffer', true));
    rigs.push(buildShrine('roots'));
    // Hidden writing and echoes draw with programs of their own, and only show once someone is near.
    for (const id of ['trace.forest.tally', 'trace.forest.echo']) {
      const r = buildTrace(id);
      poseTrace(r, getTrace(id), 1, false, null, 0, 0);
      rigs.push(r);
    }
    for (const kind of ['exitPortal', 'sigilChoice', 'fusionLoom']) rigs.push(buildProp(kind, 0xffffff));
    sculptGear();
    rigs.push(buildGearDrop([{ def: 'gear.ashwood_crook' }], null));
    // Enemy health bars: created hidden, so the visible-only compile would miss their program. The sample
    // owns its geometry and borrows the shared bar materials. Samples are disposed only when the floor ends,
    // together with the view (`WorldView.dispose`), which releases those bar materials anyway.
    const bars = new THREE.Group();
    bars.add(new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), this.barBg), new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), this.barFg), this.pips.sample());
    rigs.push({ root: bars, body: bars, materials: [], glow: [], parts: {}, outlines: [], top: 0 });
    return rigs;
  }

  static disposeSamples(rigs: ModelRig[]): void {
    for (const r of rigs) disposeRig(r);
  }

  /** Called on the player's cast event: starts the cast pose (cosmetic; the cast already happened). */
  onCast(): void {
    this.castPending = true;
  }
  private castPending = false;
  /** Runes the grimoire has on foes (sim/swing.ts). */
  private runesOn: World['swing']['marks'] = new Map();

  /** Called on the player's strike event: starts the strike overlay of an authored hero (the hit already happened). */
  onStrike(): void {
    this.strikePending = true;
  }
  private strikePending = false;

  /** The weapon as it rests on the hero, on the bone its class rests on: in the Hearth, where nobody has one in hand. */
  private carriedMesh: THREE.Mesh | null = null;
  private carriedDef: string | null = null;
  private carriedBy: ActorView | null = null;
  private carry(worn: string | null, playerId: number, away: boolean): void {
    const v = this.actors.get(playerId) ?? null;
    v?.animator?.weapon?.wield(worn, away);
    const def = away ? worn : null;
    if (def !== this.carriedDef || v !== this.carriedBy) {
      this.dropCarried();
      this.carriedDef = def;
      this.carriedBy = v;
      if (def && v) {
        const c = carried(def);
        // The simple stand-in body (its file has not loaded) has no such bone: it goes without.
        const bone = v.rig.root.getObjectByName(c.socket);
        this.carriedMesh = c.mesh;
        bone?.add(c.mesh);
      }
    }
  }

  private dropCarried(): void {
    if (!this.carriedMesh) return;
    this.carriedMesh.removeFromParent();
    this.carriedMesh.geometry.dispose();
    (this.carriedMesh.material as THREE.Material).dispose();
    this.carriedMesh = null;
  }

  /**
   * A blow lands: the body is thrown the way it came from, by its strength and the body's weight (looks only). A held
   * spell that strikes many times a second does not start it over each time, or the body would hang frozen in the throw.
   */
  onBlow(actorId: number, dirX: number, dirY: number, amount: number, crit: boolean, color: number): void {
    const v = this.actors.get(actorId);
    const def = v?.actor.def;
    if (!v || !def) return;
    const strength = flinchStrength(amount / Math.max(1, v.actor.maxHp), crit, def.knockbackResist, def.archetype === 'boss');
    v.blowColor = color;
    if (v.struck) this.markStruck(v, v.struck, dirX, dirY, crit);
    if (v.blowT < FLINCH.again && strength <= v.blow * 1.2) return;
    const len = Math.hypot(dirX, dirY);
    v.blowX = len > 1e-3 ? dirX / len : 0;
    v.blowY = len > 1e-3 ? dirY / len : 0;
    v.blow = strength;
    v.blowT = 0;
  }

  /** A boss's own sign of a blow: its weave opens on the side struck, at the height of a bolt. */
  private markStruck(v: ActorView, s: Struck, dirX: number, dirY: number, crit: boolean): void {
    const a = v.actor, len = Math.hypot(dirX, dirY) || 1, at = v.rig.root.position;
    strikeAt(s, at.x - (dirX / len) * a.radius * 0.45, at.y + Math.min(1.5, a.height * 0.5), at.z - (dirY / len) * a.radius * 0.45, crit);
  }

  private showStruck(v: ActorView, s: Struck, dt: number): void {
    const u = v.uniforms, L = ACTOR_LOOK.struck;
    closeStruck(s, dt);
    u.uKzsStruck.value.set(s.x, s.y, s.z, s.open > 0 ? 1 / (L.radius * Math.max(1, v.actor.radius)) : 0);
    u.uKzsStruckColor.value.setHex(v.blowColor).multiplyScalar(s.open * L.hdr * (this.reduceFlashing ? L.reduced : 1));
  }

  /** What struck last says how the body will come undone, ticks of a status included. */
  struckBy(actorId: number, element: ElementId | null): void {
    const v = this.actors.get(actorId);
    if (v) v.lastElement = element;
  }

  /**
   * Called on kill events: the view plays its death instead of vanishing (art bible §8.2): a lurch along the
   * killing blow (dirX, dirY: unit, or 0 when unknown), a short swell, then the dissolve; sparks thrown along
   * the blow and soul motes rising. A boss dissolves slower; its extra bursts are scheduled by the world view.
   */
  onKill(actorId: number, color: number, dirX = 0, dirY = 0, tier: DeathTier = 'kill'): void {
    const v = this.actors.get(actorId);
    if (!v) return;
    const end = tier === 'bossKill' ? (v.motion?.gait as Partial<BossPresence> | undefined)?.end : undefined;
    v.deathTime = end?.time ?? (tier === 'bossKill' ? FEEDBACK.death.bossDissolve : ACTOR_LOOK.dissolve.deathTime);
    v.deathHold = end?.hold ?? 0;
    v.dying = v.deathTime;
    v.undoing = tier === 'bossKill' ? null : undoingOf(v.lastElement);
    v.deathColor = v.undoing && v.lastElement ? ELEMENTS[v.lastElement].color : color;
    v.lurchX = dirX;
    v.lurchY = dirY;
    v.deathScale = v.rig.root.scale.x;
    // The blow throws its share of the sparks now, and the body the rest as it comes undone.
    this.deathBurst(v.actor.x, v.actor.y, v.deathColor, dirX, dirY, tier, v.undoing ? 1 - v.undoing.dust.share : 1);
    if (!v.undoing) return;
    v.dust = tier;
    v.uniforms.uKzsUndoing.value.set(v.undoing.way, v.undoing.cells, 0, 1 / Math.max(0.4, v.actor.height));
  }

  /** What a body leaves in the air as it comes undone. */
  private deathDust(v: ActorView, u: Undoing, tier: DeathTier): void {
    const at = v.rig.root.position, a = v.actor, { dust } = u, spec = FEEDBACK.death[tier], big = tier === 'kill' ? 1 : 1.3;
    this.particles.burst(at.x, at.z, a.height * 0.4, v.deathColor, {
      count: Math.max(2, Math.round(spec.sparks * dust.share)), speed: dust.speed * big, life: dust.life, size: dust.size * big, up: dust.up, gravity: dust.gravity, drag: dust.drag,
      inward: dust.inward, spread: dust.spread * Math.max(1, a.radius * 2), jitter: a.height * 0.6, endSize: 0.03, shape: SHAPE[dust.shape],
    }, hdrFor(v.deathColor, dust.shape === 'smoke' ? 0.5 : VFX.kill.hdr * 0.8));
  }

  /** Sparks thrown along the blow (a ±46° cone, or all around when the blow is unknown) and rising soul motes. */
  deathBurst(x: number, y: number, color: number, dirX: number, dirY: number, tier: DeathTier, share = 1): void {
    const spec = FEEDBACK.death[tier];
    const K = VFX.kill;
    const ps = this.particles;
    const n = Math.max(1, Math.round(spec.sparks * share * ps.density));
    const aimed = dirX !== 0 || dirY !== 0;
    const base = Math.atan2(dirY, dirX);
    const big = tier === 'kill' ? 1 : tier === 'eliteKill' ? 1.3 : 1.7;
    const hdr = hdrFor(color, K.hdr);
    for (let k = 0; k < n; k++) {
      const ang = aimed ? base + (Math.random() - 0.5) * 1.6 : Math.random() * Math.PI * 2;
      const sp = K.speed * big * (0.5 + Math.random() * 0.7);
      ps.emit(x, y, 0.7 + Math.random() * 0.5, Math.cos(ang) * sp, Math.sin(ang) * sp, 1.5 + Math.random() * 2.5, color,
        K.life * (0.6 + Math.random() * 0.5), K.size * big * (0.6 + Math.random() * 0.6), 0, 6, 2, hdr);
    }
    const moteHdr = hdrFor(FEEDBACK.death.moteColor, 1.6);
    for (let m = 0; m < spec.motes; m++) {
      ps.emit(x + (Math.random() - 0.5) * 0.5, y + (Math.random() - 0.5) * 0.5, 1 + Math.random() * 0.4, 0, 0, 1 + Math.random() * 0.4,
        FEEDBACK.death.moteColor, 1.4, 0.2, 0.05, -0.4, 0.6, moteHdr);
    }
  }

  /** The body under a blow and in a stagger: added to its lean, on top of whatever it was doing. */
  private poseBlow(v: ActorView, dt: number, frozen: boolean): void {
    const D = FLINCH.dazed;
    v.blowT += dt;
    const staggered = v.actor.ai?.state === 'stagger' && !frozen && v.dying <= 0;
    v.dazed += ((staggered ? 1 : 0) - v.dazed) * follow60(staggered ? 16 : 7, dt);
    // A frozen body is a block of ice: it does not bend.
    const thrown = frozen ? 0 : v.blow * flinchCurve(v.blowT);
    if (thrown !== 0 && (v.blowX !== 0 || v.blowY !== 0)) {
      leanAxes(thrown, v.blowX, v.blowY, v.rig.root.rotation.y, tmpFlinch);
      v.rig.body.rotation.x += tmpFlinch.x;
      v.rig.body.rotation.z += tmpFlinch.z;
    }
    if (v.dazed > 0.01) {
      const k = v.dazed * (v.actor.def?.archetype === 'boss' ? D.bossScale : 1);
      const turn = this.time * D.hz * Math.PI * 2 + v.actor.id;
      v.rig.body.rotation.x += k * (D.bend + Math.cos(turn) * D.sway * 0.5);
      v.rig.body.rotation.z += k * Math.sin(turn) * D.sway;
    }
  }

  /** Highest-priority active status overlay, or null. */
  private statusOverlay(a: Actor): StatusOverlay | null {
    for (const id of STATUS_BY_PRIORITY) if (a.status.time[STATUS_INDEX[id]] > 0) return STATUS_OVERLAY[id];
    return null;
  }

  update(dt: number, world: World): void {
    this.time += dt;
    setActorShaderTime(this.time);
    this.hero.x = world.player.x;
    this.hero.y = world.player.y;
    this.biome = world.biome.id;
    this.rooms = world.floor.rooms;
    this.fighting = world.rooms.fighting;
    this.chestForm = chestLook(this.biome).form;
    for (const a of world.actors) {
      if (!this.actors.has(a.id) && a.alive) this.create(a, world);
    }
    this.carry(world.run.worn.weapon?.def ?? null, world.player.id, world.hub);
    this.actors.get(world.player.id)?.clothes?.update(dt, world.run.worn, this.clothes());
    for (const a of world.actors) {
      const v = a.def?.shape === 'echo' ? this.actors.get(a.id) : undefined;
      if (!v?.clothes) continue;
      // Whatever the player has on, it has on.
      v.clothes.update(dt, world.run.worn, this.clothes());
      v.animator!.weapon?.wield(world.run.worn.weapon?.def ?? null, false);
    }
    if (this.castPending || this.strikePending) {
      const pv = this.actors.get(world.player.id);
      if (pv && this.castPending) {
        pv.castT = 0;
        pv.animator?.trigger('cast');
        pv.animator?.weapon?.onCast();
      }
      if (pv && this.strikePending) pv.animator?.trigger('strike');
      this.castPending = false;
      this.strikePending = false;
    }
    this.pips.begin();
    this.runesOn = world.swing.marks;
    for (const v of this.actors.values()) {
      const a = v.actor;
      const D = ACTOR_LOOK.dissolve;
      if (!a.alive && v.dying <= 0 && a.id !== world.player.id) {
        v.deathTime = D.deathTime;
        v.dying = D.deathTime;
        v.deathScale = v.rig.root.scale.x;
      }
      this.animate(v, dt, world);
      if (v.dying > 0) {
        // Death: noise dissolve with an edge in the killing color and a short sink, after the death pop
        // (a lurch along the killing blow and a short swell, art bible §8.2).
        v.dying -= dt;
        const k = Math.max(0, v.dying / v.deathTime);
        const since = v.deathTime - Math.max(0, v.dying);
        // A common enemy goes down its own way (creatureFall.ts): thrown by its weight, and gone a little later.
        const own = v.motion?.down;
        v.rig.root.position.y = -(1 - k) * D.deathSink * (own ? OWN_SINK : 1);
        const lurch = own ? own.thrown * deathLurch(since * (0.15 / own.time)) : FEEDBACK.death.lurch * deathLurch(since);
        v.rig.root.position.x += v.lurchX * lurch;
        v.rig.root.position.z += v.lurchY * lurch;
        const swell = v.deathScale * (1 + FEEDBACK.death.swell * deathSwell(since));
        if (v.undoing) {
          const u = undoBody(v.undoing, own ? Math.pow(1 - k, OWN_FADE) : 1 - k, tmpUndone);
          v.rig.root.scale.set(swell * u.wide, swell * u.tall, swell * u.wide);
          v.rig.root.position.y += u.lift;
          v.rig.root.position.x += u.shake * Math.sin(since * 110);
          v.rig.root.rotation.y += u.turn - v.turned;
          v.turned = u.turn;
          v.uniforms.uKzsDissolve.value = u.gone;
          if (v.dust && u.gone > DUST_AT) { this.deathDust(v, v.undoing, v.dust); v.dust = null; }
        } else {
          v.rig.root.scale.setScalar(swell);
          v.uniforms.uKzsDissolve.value = own ? Math.pow(1 - k, OWN_FADE) : deathFade(1 - k, v.deathHold);
        }
        v.uniforms.uKzsDissolveColor.value.setHex(v.deathColor);
        if (v.dying <= 0) this.remove(v);
      }
    }
    this.pips.end();
    // Hearth stations are dressed by render/hearthView.ts (forge, stall, veils...): no pedestal or rays for them.
    for (const it of world.interactables) if (standsAlone(it) && !this.props.has(it.id)) this.createProp(it);
    for (const p of this.props.values()) this.animateProp(p, dt);
    // Player readability: ground ring, aim reticle, warm light.
    const p = world.player;
    this.playerRing.position.set(p.x, 0.03, p.y);
    this.playerRing.visible = p.alive && !this.picture;
    const ax = world.ps.aimDirX;
    const ay = world.ps.aimDirY;
    this.reticle.position.set(p.x + ax * 1.15, 0.05, p.y + ay * 1.15);
    this.reticle.rotation.set(0, -Math.atan2(ay, ax), 0);
    // No aim reticle in the Hearth: nothing is cast there (spec H3, World.hub).
    this.reticle.visible = p.alive && !world.hub && !this.picture;
    this.playerLight.position.set(p.x, this.playerLightY, p.y);
  }

  /** World positions of an actor's named bones (dev stage: measurements of foot slide). */
  bones(actorId: number, names: readonly string[]): Record<string, [number, number, number]> {
    const root = this.actors.get(actorId)?.rig.root;
    const out: Record<string, [number, number, number]> = {};
    root?.updateWorldMatrix(true, true);
    for (const n of names) {
      const e = root?.getObjectByName(n)?.matrixWorld.elements;
      if (e) out[n] = [e[12], e[13], e[14]];
    }
    return out;
  }

  private animate(v: ActorView, dt: number, world: World): void {
    const a = v.actor;
    const rig = v.rig;
    const isPlayer = a.id === world.player.id;
    const inv = 1 / Math.max(dt, 1e-4);
    // A step through a seam is no stride: the body arrives still.
    if (Math.abs(a.x - v.lastX) + Math.abs(a.y - v.lastY) > 2.5) { v.lastX = a.x; v.lastY = a.y; }
    const moved = Math.hypot(a.x - v.lastX, a.y - v.lastY) * inv;
    const prevSpeed = v.speed;
    const follow = follow60(12, dt);
    v.speed += (moved - v.speed) * follow;
    v.velX += ((a.x - v.lastX) * inv - v.velX) * follow;
    v.velY += ((a.y - v.lastY) * inv - v.velY) * follow;
    if (dt > 0) v.accel += ((v.speed - prevSpeed) / dt - v.accel) * follow60(8, dt);
    v.lastX = a.x;
    v.lastY = a.y;
    rig.root.position.set(a.x, rig.root.position.y, a.y);
    if (v.dying <= 0) rig.root.position.y = -passageDepth(a);
    // Facing: models are authored facing +z; sim facing is an angle in the x/y plane.
    // An armed hero turns with the blow while it lands, and all the way round in a spinning one.
    const weapon = v.animator?.weapon?.armed ? v.animator.weapon : null, swing = !weapon ? null : isPlayer ? world.swing : v.swing!.read(world, a);
    const landing = swing !== null && (swing.phase === 'active' || (swing.phase === 'recover' && swing.part < 0.4));
    if (weapon) rig.root.rotation.y -= weapon.spin;
    const targetYaw = Math.PI / 2 - (landing ? swing.angle : a.facing);
    let dy = targetYaw - rig.root.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const walk = v.motion, boss = walk && 'acts' in walk.gait ? (walk.gait as BossPresence) : null;
    rig.root.rotation.y += dy * approach(boss && a.ai?.state === 'windup' ? boss.turn * boss.aim : walk ? walk.gait.turn : landing ? FACING_RATE * 2.5 : FACING_RATE, dt);
    const facing = landing ? targetYaw : rig.root.rotation.y;
    if (weapon) {
      weapon.step(dt, a.alive ? swing : null);
      rig.root.rotation.y += weapon.spin;
    }
    const frozen = a.status.time[STATUS_INDEX.frozen] > 0;
    if (walk && v.dying <= 0) {
      const m = tmpMotion;
      m.x = a.x; m.z = a.y; m.vx = v.velX; m.vz = v.velY; m.yaw = rig.root.rotation.y; m.scale = rig.root.scale.x; m.frozen = frozen;
      m.leap = a.ai?.state === 'active' && (a.ai.attack?.kind === 'lunge' || a.ai.attack?.kind === 'dive');
      m.act = walk.poser ? actOf(a) : undefined;
      walk.update(dt, m);
    } else if (boss) walk!.fall(dt, actOf(a));
    else walk?.die(v.deathTime - v.dying + dt, v.lurchX, v.lurchY, rig.root.rotation.y);
    const t = frozen ? 0 : this.time;
    const moving = Math.min(1, v.speed / 4);
    const anim = v.animator;
    // Body bob on top of the authored height (flyers hover at their model height; KZS-033). Clips carry their own.
    rig.body.position.y = v.bodyY + (anim ? 0 : walk ? walk.y : rig.parts.wingL ? Math.sin(t * 3) * 0.12 : Math.abs(Math.sin(t * 10)) * 0.08 * moving);
    const ai = a.ai;
    let anticipation = 0;
    if (ai && ai.state === 'windup' && ai.attack) anticipation = 1 - Math.max(0, ai.timer) / Math.max(0.01, ai.attack.telegraph);
    // Procedural animation (art bible §9): lean from speed and acceleration, cast recoil, and one
    // volume-preserving body scale from impact squash + attack crouch/stretch/follow-through + breathing.
    v.castT += dt;
    v.hitT += dt;
    if (a.flash > v.prevFlash + 1e-4) {
      v.hitT = 0;
      anim?.trigger('hit');
    }
    v.prevFlash = a.flash;
    // An authored hero casts through its additive `cast` clip instead of the procedural recoil and hand lift.
    const cast = isPlayer && !anim ? castPose(v.castT) : 0;
    // Stone on its edge does not lean into its way: the edge would leave the floor.
    const leanTarget = frozen || walk?.gait.edge ? 0 : leanAngle(v.speed, v.accel);
    v.lean += (leanTarget - v.lean) * follow60(ANIMATION.lean.response, dt);
    leanAxes(v.lean, v.velX, v.velY, rig.root.rotation.y, tmpLean);
    rig.body.rotation.x = tmpLean.x - cast * ANIMATION.cast.recoil;
    rig.body.rotation.z = tmpLean.z;
    rig.body.rotation.y = 0;
    if (walk) {
      rig.body.rotation.x += walk.pitch;
      rig.body.rotation.y = walk.yaw;
      rig.body.rotation.z += walk.roll;
    }
    if (v.poser) {
      // Your Echo: the hero's clips, and its whole body behind what it throws.
      const act = actOf(a);
      v.poser.step(frozen ? 0 : dt, act);
      const at = v.poser.at;
      rig.body.rotation.x += at[0];
      rig.body.rotation.z += at[1];
      rig.body.rotation.y = at[2] + v.poser.shake;
      rig.body.position.y += at[3];
      const throws = ai?.attack?.kind !== 'weapon' && ai?.attack?.kind !== 'steps';
      if (throws && act.state === 'active' && v.lastAct === 'windup') anim!.trigger('cast');
      anim!.raise(throws && act.state === 'windup' ? Math.min(1, anticipation / RAISED) : 0);
      v.lastAct = act.state;
    }
    if (!isPlayer) this.poseBlow(v, dt, frozen);
    let squash = walk ? walk.squash : 0;
    if (!frozen && v.dying <= 0) {
      squash += impactSquash(v.hitT, a.def?.archetype === 'boss' ? ANIMATION.squash.bossScale : 1) - (anim ? 0 : breath(this.time, v.breathPhase));
      if (ai?.state === 'windup') squash += attackSquash('windup', anticipation);
      else if (ai?.state === 'active') squash += attackSquash('active', 0);
      else if (ai?.state === 'recover' && ai.attack) squash += attackSquash('recover', 1 - Math.max(0, ai.timer) / Math.max(0.01, ai.attack.recovery));
    }
    volumeScale(squash, tmpSquash);
    // The Bibliophage's belly: flat when its swarm is out, round when the next one is ready.
    const belly = a.def?.swarmBound && a.rule ? 0.86 + 0.34 * a.rule.belly : 1;
    rig.body.scale.set(tmpSquash.xz * belly, tmpSquash.y, tmpSquash.xz * belly);
    // Spawn: dissolve in from the portal color while growing (timed by the sim's portal time).
    const spawnK = ai && ai.state === 'spawning' ? 1 - Math.max(0, ai.timer) / COMBAT.spawnPortalTime : 1;
    // Hero proportions: the player renders a little larger than a same-radius enemy (hitbox unchanged).
    const base = isPlayer || v.poser ? ACTOR_LOOK.playerScale : a.radius / a.def!.radius;
    // In the shadow it is a torn outline with a violet edge: hard to see, never gone.
    v.veil += ((ai && ai.veil > 0 ? 1 : 0) - v.veil) * follow60(9, dt);
    if (v.veil > 0.05) v.uniforms.uKzsDissolveColor.value.setHex(VEIL_EDGE);
    const away = a.rule?.echo?.steps ? echoAway(a) : v.veil * VEIL_DEPTH;
    if (v.dying <= 0) {
      rig.root.scale.setScalar(base * (0.6 + 0.4 * spawnK) * (1 + anticipation * 0.08));
      v.uniforms.uKzsDissolve.value = spawnK < 1 ? 1 - spawnK : away;
    }
    const dissolving = v.uniforms.uKzsDissolve.value > 0.02;
    for (const o of rig.outlines) o.visible = !dissolving;
    if (rig.parts.halo) rig.parts.halo.rotation.z = walk?.gait.wheel ? walk.wheel : this.time * 1.6;
    if (rig.parts.drift) {
      poseDrift(rig.parts.drift, this.time + a.id, anticipation, rig.top / 2);
      if (boss?.hands) for (let i = 0; i < 2; i++) { const c = rig.parts.drift.children[i].position, at = walk!.poser!.at, k = 4 + i * 3; c.set(c.x + at[k], c.y + at[k + 1], c.z + at[k + 2]); }
    }
    if (walk?.gait.loose?.part === 'cap') rig.parts.cap.rotation.set(0, 0, 0);
    if (rig.parts.wingL) {
      const flap = walk ? walk.flap : Math.sin(t * 16) * 0.7;
      rig.parts.wingL.rotation.z = flap;
      rig.parts.wingR.rotation.z = -flap;
    }
    if (rig.parts.armL && walk?.poser) {
      const at = walk.poser.at, swing = walk.swing * (walk.gait.arms ?? 0);
      rig.parts.armL.rotation.set(at[4] + swing, at[5], at[6]);
      rig.parts.armR.rotation.set(at[7] - swing, at[8], at[9]);
    } else if (rig.parts.armL && ai) {
      const swing = ai.state === 'active' ? -1.2 : ai.state === 'windup' ? 0.6 * anticipation : walk ? walk.swing * (walk.gait.arms ?? 0) : Math.sin(t * 5) * 0.15 * moving;
      rig.parts.armL.rotation.x = swing;
      rig.parts.armR.rotation.x = ai.state === 'windup' ? 0.6 * anticipation : walk ? -swing : -swing * 0.5;
    }
    // Fuse: ≤ 3 Hz pulse tokens (was an untokenized 6.4 Hz flicker; photosensitivity, art bible §11). The
    // windup still reads by growth (anticipation) when flashing is reduced.
    if (rig.parts.fuse) rig.parts.fuse.scale.setScalar(1 + anticipation * 0.35 + (anticipation > 0 ? pulse(this.time, 'fuseWindup', this.reduceFlashing) : pulse(this.time, 'fuseIdle', this.reduceFlashing, a.id * 0.13)));
    // Drawn back by the windup, let go with the attack.
    if (rig.parts.staff) rig.parts.staff.rotation.z += (-0.4 * anticipation - rig.parts.staff.rotation.z) * approach(anticipation > 0 ? 40 : 14, dt);
    if (rig.parts.staff && walk?.gait.staff) {
      rig.parts.staff.position.y = walk.staff * walk.gait.staff.lift;
      rig.parts.staff.rotation.x = -walk.swing * walk.gait.staff.swing;
    }
    // Hanging bells sway; before a toll they are drawn back (motion read, no flashing).
    if (rig.parts.swing) rig.parts.swing.rotation.set(0, 0, boss ? 0 : Math.sin(t * 2.2 + a.id) * 0.1 - anticipation * 0.45 - (walk?.jaw ?? 0));
    if (rig.parts.cape) rig.parts.cape.rotation.set(0.18 + moving * 0.5 + Math.sin(boss ? walk!.phase * 12.6 : this.time * 8) * 0.05 * moving, 0, 0);
    // Shieldbearer: the shield drops and swings aside while the guard is down (reload, stagger, stun).
    if (rig.parts.shield) {
      v.guardDown += ((a.alive && !guardUp(a) ? 1 : 0) - v.guardDown) * follow60(10, dt);
      rig.parts.shield.position.y = 0.82 - v.guardDown * 0.45;
      rig.parts.shield.rotation.x = v.guardDown * 0.9;
      rig.parts.shield.rotation.y = v.guardDown * 0.5;
    }
    // Hollow Mantle: the two robe halves swing apart while it lies open (dormant), showing the glow inside. The
    // guard smoothing field doubles as the open amount: an open Mantle is a guard that is down.
    if (a.def?.shape === 'echo') {
      // Your Echo slumps a little while it hesitates (its weak point) and straightens when it moves on.
      v.guardDown += ((a.alive && ai?.state === 'hesitate' ? 1 : 0) - v.guardDown) * follow60(10, dt);
      rig.body.rotation.x += v.guardDown * 0.22;
      rig.body.position.y -= v.guardDown * 0.08;
    }
    if (rig.parts.robeL) {
      // Wide when it has fallen open, half when a blow has thrown it open or it runs to put itself on somebody, shut round whoever it caught.
      const fitting = ai?.attack?.kind === 'fitting' && (ai.state === 'windup' || ai.state === 'active'), open = a.alive && ai?.state === 'dormant' ? 1 : a.alive && a.coreExposed > 0 ? 0.7 : 0;
      v.guardDown += ((fitting ? (world.heart.worn > 0 ? 0 : 0.55) : open) - v.guardDown) * follow60(fitting ? 14 : 6, dt);
      const k = v.guardDown;
      // The halves swing out sideways like wings, so the hollow shows from the front and the back (C7b review).
      rig.parts.robeL.rotation.set(0, -k * 0.45, -k * 0.85);
      rig.parts.robeR.rotation.set(0, k * 0.45, k * 0.85);
      // The light inside says one thing only: the Crown can be hurt now.
      rig.parts.hollow.visible = open > 0 && k > 0.15;
      rig.parts.hollow.scale.setScalar(0.4 + 0.6 * k);
    }
    // Executioner's gear: idles slowly, winds up before a charge and races during it.
    if (rig.parts.spin && ai) {
      const charging = ai.attack?.kind === 'charge' && (ai.state === 'windup' || ai.state === 'active');
      const want = frozen ? 0 : charging ? (ai.state === 'active' ? 14 : 3 + anticipation * 8) : 0.6;
      v.gearSpeed += (want - v.gearSpeed) * follow60(6, dt);
      rig.parts.spin.rotation.z += v.gearSpeed * dt;
    }
    if (anim) {
      // Clip speed is per model meter: the root scale stretches the stride, so the rate reads the unscaled speed.
      anim.update(dt, { speed: v.speed / ACTOR_LOOK.playerScale, alive: a.alive, dashing: isPlayer ? world.ps.dashTime > 0 : ai?.state === 'dash', frozen, reduceFlashing: this.reduceFlashing, facing });
    } else if (rig.parts.handL) {
      // Cast pose: the casting hand rises and reaches toward the aim; the other follows a little.
      const C = ANIMATION.cast;
      rig.parts.handL.position.y = 1.0 + Math.sin(this.time * 3) * 0.05 + cast * C.handLift * 0.35;
      rig.parts.handR.position.y = 1.0 + Math.cos(this.time * 3) * 0.05 + cast * C.handLift;
      rig.parts.handR.position.z = 0.12 + cast * C.handReach;
    }

    // Status overlay (actor shader): rim + band pattern over the original albedo, fading in and out.
    const overlay = this.statusOverlay(a);
    const u = v.uniforms;
    v.statusAmount = Math.min(1, Math.max(0, v.statusAmount + (overlay ? dt : -dt) / STATUS_FADE));
    if (overlay) {
      u.uKzsStatusColor.value.setHex(overlay.color);
      u.uKzsStatusSpeed.value = overlay.bandSpeed;
    }
    u.uKzsStatusAmount.value = v.statusAmount * (1 + (overlay && overlay.bandSpeed > 1 ? pulse(this.time, 'statusFlicker', this.reduceFlashing) : 0));
    if (v.struck) this.showStruck(v, v.struck, dt);
    // Materials: hit flash > i-frame glow > anticipation glow.
    // A boss shows the blow where it fell instead: a flash over its body put its own core out at every hit.
    const flash = v.struck ? 0 : flashLeft(a.flash, v.dying > 0 ? v.deathTime - v.dying : 0) / ACTOR_LOOK.hitFlash.duration;
    // I-frames: a smooth 2.5 Hz glow instead of the old 6.4 Hz white blink (photosensitivity, art bible §11).
    const invulnGlow = isPlayer && a.invuln > 0 && world.ps.dashTime <= 0;
    for (const m of rig.materials) {
      const baseE = m.userData.baseEmissive as THREE.Color;
      const baseI = m.userData.baseIntensity as number;
      if (isPlayer && flash > 0) {
        // KZS-034: a short, capped tint (under the bloom threshold), never the HDR white blob that hid a melee attacker.
        const level = playerFlashLevel(a.flash, this.reduceFlashing);
        if (level > 0) {
          m.emissive.copy(white);
          m.emissiveIntensity = level;
        } else if (invulnGlow) {
          m.emissive.copy(white);
          m.emissiveIntensity = 0.3 * (1 + pulse(this.time, 'playerIframes', this.reduceFlashing));
        } else {
          m.emissive.copy(baseE);
          m.emissiveIntensity = baseI;
        }
      } else if (flash > 0) {
        m.emissive.copy(white).lerp(tmpBlow.setHex(v.blowColor), FLINCH.tint);
        m.emissiveIntensity = ACTOR_LOOK.hitFlash.intensity * flash;
      } else if (invulnGlow) {
        m.emissive.copy(white);
        m.emissiveIntensity = 0.3 * (1 + pulse(this.time, 'playerIframes', this.reduceFlashing));
      } else {
        m.emissive.copy(baseE);
        // A snuffed Wax Twin keeps only a faint ember of its glow.
        m.emissiveIntensity = chargedGlow(baseI, anticipation) * (ai?.state === 'dormant' ? 0.15 : 1);
      }
    }
    // Thornveil (C8): the cage's rib halves swing open while its core is exposed (its casts, a stagger).
    // Eased, never snapped; no flashing.
    if (rig.parts.cageL) {
      v.cage += ((a.alive && a.coreExposed > 0 ? 1 : 0) - v.cage) * follow60(7, dt);
      rig.parts.cageL.rotation.y = -v.cage * CAGE_OPEN;
      rig.parts.cageR.rotation.y = v.cage * CAGE_OPEN;
    }
    if (a.def?.boss?.rules === 'morvane') poseMorvane(rig, walk, a.alive, ai);
    if (rig.parts.growth) poseThornveil(rig, v, a.alive, a.phase, ai, dt, a.flash > 0);
    // Lantern Stag (C8): the lantern sways as it walks, brightens through a Mend's windup and sputters when a Mend is
    // interrupted (dims for a moment; the sparks come from worldView).
    if (rig.parts.lantern && rig.parts.lanternLight) {
      const mendWindup = ai?.state === 'windup' && ai.attack?.kind === 'mend';
      if (v.mending && !mendWindup && ai?.state === 'stagger') v.sputter = LANTERN_SPUTTER;
      v.mending = mendWindup;
      v.sputter = Math.max(0, v.sputter - dt);
      rig.parts.lantern.rotation.z = Math.sin(t * 2.4 + a.id) * 0.08 + Math.sin(t * 7) * 0.14 * moving;
      rig.parts.lantern.rotation.x = -0.12 * moving;
      const light = (rig.parts.lanternLight as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (flash <= 0) {
        const base = light.userData.baseIntensity as number;
        light.emissiveIntensity = v.sputter > 0 ? base * 0.25 : base * (1 + (mendWindup ? 1.2 * anticipation : 0));
      }
    }
    walk?.pose();
    // Boss phase/core.
    if (rig.parts.core) {
      rig.parts.core.visible = ai?.state !== 'dormant';
      const exposed = a.coreExposed > 0;
      const s = exposed ? 1.35 * (1 + pulse(this.time, 'bossCoreExposed', this.reduceFlashing)) : 1;
      rig.parts.core.scale.setScalar(s);
      const coreMat = (rig.parts.core as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (flash <= 0) coreMat.emissiveIntensity = exposed ? 3 : 1.8 + a.phase * 0.3;
    }
    if (a.phase !== v.phase) {
      v.phase = a.phase;
      this.particles.burst(a.x, a.y, 2.5, a.def?.accent ?? 0xffffff, { count: 80, speed: 9, life: 1, size: 0.4, drag: 2, up: 3, gravity: 4 }, 2.5);
    }
    v.shadow.position.set(a.x, 0.02, a.y);
    v.shadow.visible = v.dying <= 0;
    // The banner it planted is on the floor (leavingsView.ts), not on its pole.
    if (rig.parts.standard) rig.parts.standard.visible = !a.rule || a.rule.bannerUntil <= world.time;
    // Hemora's cape frosts over with each Ice charge and thaws when the charges fade.
    if (a.rule && a.def?.boss?.rules === 'hemora') {
      const cfg = BOSS_RULES.hemora;
      const live = world.time - a.rule.coagAt <= cfg.coagulateWindow ? a.rule.coag / cfg.coagulateHits : 0;
      for (const m of rig.materials) {
        if (!m.userData.frost) continue;
        const k = (m.userData.frostK = ((m.userData.frostK as number | undefined) ?? 0) + (live - ((m.userData.frostK as number | undefined) ?? 0)) * follow60(8, dt));
        m.color.lerpColors(m.userData.baseColor as THREE.Color, FROST, k * 0.85);
      }
    }
    // Wandering Glyph: its core takes the color of the element it has adopted (steady, no flashing).
    if (rig.parts.adopt && flash <= 0) {
      const element = adoptedElement(a);
      const coreMat = (rig.parts.adopt as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (element) coreMat.emissive.setHex(ELEMENTS[element].color);
    }
    // The Archivist's grimoire lights up while it reads, brighter as damage fills it toward an interrupt.
    if (rig.parts.grimoire && flash <= 0) {
      const reading = ai?.state === 'windup' && !!ai.attack?.grimoire;
      const fill = reading && a.rule ? Math.min(1, a.rule.readDamage / (a.maxHp * BOSS_RULES.archivist.interruptFraction)) : 0;
      for (const m of rig.materials) {
        if (!m.userData.grimoire) continue;
        m.emissive.setHex(reading ? SCHOOL_GLOW[(a.rule?.school ?? 0) % SCHOOL_GLOW.length] : (m.userData.baseEmissive as THREE.Color).getHex());
        m.emissiveIntensity = reading ? 1.4 + anticipation * 1.2 + fill * 3 : 0.6;
      }
      rig.parts.grimoire.rotation.x = reading ? -0.35 * anticipation : 0;
    }
    // Light Devourer: the rim of its maw brightens steadily with each swallowed charge (no flashing).
    if (rig.parts.maw && flash <= 0) {
      const m = (rig.parts.maw as THREE.Mesh).material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = 1.2 + (a.rule?.charges ?? 0) * 0.7;
    }
    if (v.aura) {
      v.aura.position.set(a.x, 0.04, a.y);
      v.aura.rotation.y = this.time * (a.trait === 'bond' ? 0.2 : 1);
      v.aura.visible = a.alive;
      if (a.trait === 'knot') v.aura.geometry.setDrawRange(0, a.traitN * DASH_INDICES);
    }
    if (v.bar && v.barFill) {
      const show = a.alive && a.hp < a.maxHp && a.team === TEAM_ENEMY;
      v.bar.visible = show;
      if (show) {
        v.bar.position.set(a.x, rig.top * rig.root.scale.y + 0.35, a.y);
        v.bar.quaternion.copy(this.camera.quaternion);
        const k = Math.max(0, a.hp / a.maxHp);
        v.barFill.scale.x = 0.86 * k;
        v.barFill.position.x = -0.43 * (1 - k);
        this.pips.add(a.status, a.x, v.bar.position.y + 0.3, a.y, this.camera.quaternion);
        this.pips.runes(this.runesOn.get(a.id)?.n ?? 0, a.x, v.bar.position.y + 0.68, a.y, this.camera.quaternion);
      }
    }
  }

  private propColor(it: Interactable): number {
    switch (it.kind) {
      case 'gearDrop':
      case 'shopGear': return RARITY_HEX[rewardTier(it)!];
      case 'feature': return EVENT_LIGHT[getEvent(it.itemId!).presentation as EventPlace | 'shrine'];
      case 'sigilChoice': {
        const best = it.choices.reduce((m, id) => Math.max(m, RARITIES.indexOf(getSigil(id).rarity)), 0);
        return RARITY_HEX[RARITIES[best]];
      }
      case 'relicChoice': {
        const cat = it.choices.length ? getRelic(it.choices[0]).category : undefined;
        return cat === 'cursed' ? 0xc0405f : cat === 'boss' ? 0xffe9a8 : 0xffd27a;
      }
      case 'fusionLoom': return 0xd59cff;
      case 'pathKnot': return 0x7cf3ff;
      case 'shopSigil': return it.itemId ? sigilColor(it.itemId) : 0xffffff;
      case 'shopRelic': return it.itemId ? parseInt(getRelic(it.itemId).color.slice(1), 16) : 0xffd27a;
      case 'shopHeal': return 0x5cff8a;
      case 'shrine': return 0xff2a55;
      case 'trace': return traceLight(this.biome);
      case 'exitPortal': return 0x7cf3ff;
      default: return 0xffd27a;
    }
  }

  private createProp(it: Interactable): void {
    const color = this.propColor(it);
    const rig = it.kind === 'trace' ? buildTrace(it.itemId!) : isShrine(it) ? buildShrine(shrineLook(this.biome).form) : it.kind === 'feature' ? buildEventPlace(getEvent(it.itemId!).presentation as EventPlace, color) : it.kind === 'chest' ? buildChest(chestLook(this.biome).form, this.hidden(it)) : it.gear ? buildGearDrop(it.gear, it.kind === 'shopGear' ? buildProp(it.kind, color) : null) : buildProp(it.kind, color);
    rig.root.position.set(it.x, 0, it.y);
    rig.root.rotation.y = Math.PI / 4;
    this.group.add(rig.root);
    const tier = rewardTier(it);
    const offer = tier ? this.buildOffer(it, tier) : null;
    if (offer) this.group.add(offer.root);
    rig.root.visible = this.shown(it.x, it.y);
    this.props.set(it.id, { it, rig, opened: 0, offer, tier, age: 0, settled: false });
    const P = FEEDBACK.offer;
    // Nothing announces what was left along the way: it was there before the hero.
    if (it.kind === 'trace') return;
    if (tier === 'legendary') {
      // Legendary entrance: motes converge first (the burst follows after `legendaryGather`, in animateProp).
      this.particles.burst(it.x, it.y, 1, color, { count: P.burst.legendary, speed: 0, life: P.legendaryGather, size: 0.26, inward: 2.4 }, hdrFor(color, 2));
    } else {
      this.particles.burst(it.x, it.y, 0.8, color, { count: tier ? P.burst[tier] : 30, speed: 4, life: 0.8, size: 0.3, up: 2, gravity: 2, drag: 2 }, hdrFor(color, 2.4));
    }
  }

  /** A chest behind a secret wall: wound shut in thread. */
  private readonly hidden = (it: Interactable): boolean => this.rooms[it.room]?.type === 'secret';

  /** Rays behind what is offered and splinters around it, by rarity. A cursed relic's hang point down and turn the other way. */
  private buildOffer(it: Interactable, tier: Rarity): Offer {
    const O = FEEDBACK.offer, n = O.shards[tier], tint = RARITY_HEX[tier], root = new THREE.Group();
    root.position.set(it.x, 1, it.y);
    const light = soft(tint, true);
    light.color.multiplyScalar(hdrFor(tint, 1.1));
    light.opacity = O.opacity;
    const fan = new THREE.Mesh(this.raysGeo, light);
    fan.renderOrder = 2;
    root.add(fan);
    const stone = n ? magicMat(tint, 1.5) : null, shards = new THREE.Group();
    if (stone) {
      if (!this.shardGeo.has(n)) this.shardGeo.set(n, shardRing(n));
      shards.add(new THREE.Mesh(this.shardGeo.get(n)!, stone));
    }
    root.add(shards);
    const cursed = it.kind === 'relicChoice' && !!it.choices.length && getRelic(it.choices[0]).category === 'cursed';
    shards.children[0]?.rotation.set(cursed ? Math.PI : 0, 0, 0);
    return { root, fan, shards, light, stone, turn: cursed ? -1 : 1 };
  }

  private animateProp(p: PropView, dt: number): void {
    const rig = p.rig;
    if (!rig.root.visible && !(rig.root.visible = this.shown(p.it.x, p.it.y))) return;
    const used = p.it.used;
    if (p.it.kind === 'trace') {
      if (used) p.opened += dt;
      const near = nearness(Math.hypot(this.hero.x - p.it.x, this.hero.y - p.it.y));
      poseTrace(rig, getTrace(p.it.itemId!), near, this.fighting, p.it.answer ?? null, p.opened, this.time);
      if (!used && !this.fighting && Math.random() < dt * 2 * near) this.particles.emit(p.it.x + (Math.random() - 0.5) * 0.6, p.it.y + (Math.random() - 0.5) * 0.6, 0.7, 0, 0, 0.6, this.propColor(p.it), 1.4, 0.09, 0, 0, 1, 1.5);
      return;
    }
    if (rig.parts.float) {
      rig.parts.float.position.y = (p.it.kind === 'exitPortal' ? 1.3 : 1.0) + Math.sin(this.time * 2 + p.it.id) * 0.08;
      // Gear has a front worth seeing: it sways before the camera instead of turning its back.
      rig.parts.float.rotation.y = p.it.gear ? Math.sin(this.time * 1.1 + p.it.id) * 0.5 : this.time * 1.5;
      rig.parts.float.visible = !used || p.it.kind === 'exitPortal';
    }
    if (p.it.answer && !p.settled) {
      p.settled = true;
      settleAnswer(rig, p.it.answer);
    }
    if (rig.parts.spin) rig.parts.spin.rotation.z = this.time * 2;
    if (isShrine(p.it)) {
      if (p.it.paid || p.it.answer) p.opened += dt;
      poseShrine(rig, shrineLook(this.biome).form, Math.min(1, p.opened / ROOMS.shrineAnswer), this.time + p.it.id);
    } else if (p.it.kind === 'chest') {
      if (used) p.opened += dt;
      this.poseChest(p);
    }
    if (!used && Math.random() < dt * 6) {
      const c = this.propColor(p.it);
      this.particles.emit(p.it.x + (Math.random() - 0.5) * 0.6, p.it.y + (Math.random() - 0.5) * 0.6, 0.6, 0, 0, 1.2, c, 0.9, 0.16, 0, -0.5, 1, 1.8);
    }
    for (const m of rig.glow) m.emissiveIntensity = used && p.it.kind !== 'exitPortal' ? 0.2 : 2.2 * (1 + pulse(this.time, 'pickupGlow', this.reduceFlashing, p.it.id));
    const P = FEEDBACK.offer;
    const before = p.age;
    p.age += dt;
    if (p.tier === 'legendary' && before < P.legendaryGather && p.age >= P.legendaryGather) {
      // The legendary entrance lands: a burst and a small shake (routed by the world view).
      const c = this.propColor(p.it);
      this.particles.burst(p.it.x, p.it.y, 1, c, { count: P.burst.legendary, speed: 5, life: 0.9, size: 0.32, up: 2.5, gravity: 2, drag: 2 }, hdrFor(c, 2.4));
      this.onLegendary?.(p.it.x, p.it.y);
    }
    if (p.offer) {
      const o = p.offer;
      o.root.visible = !used;
      if (!used) {
        // Opens in 0.35 s (after the gather for a legendary), then only turns: steady, no pulse.
        const start = p.tier === 'legendary' ? P.legendaryGather : 0, k = Math.min(1, Math.max(0, (p.age - start) / 0.35)), grow = k * (2 - k);
        o.fan.quaternion.copy(this.camera.quaternion);
        o.fan.rotateZ(this.time * 0.25 * o.turn);
        o.fan.scale.setScalar(Math.max(1e-3, P.rays[p.tier!] * grow));
        o.shards.rotation.y = this.time * 0.9 * o.turn;
        o.shards.scale.setScalar(Math.max(1e-3, grow));
        o.shards.position.y = Math.sin(this.time * 2 + p.it.id) * 0.08 - (o.turn < 0 ? 0.06 : 0);
      }
    }
  }

  /** A chest stirs when the hero is near, then opens as `chestPose` says. */
  private poseChest(p: PropView): void {
    const { body } = p.rig, c = chestPose(p.opened, this.chestNow);
    const near = p.it.used ? 0 : Math.max(0, Math.min(1, (3.4 - Math.hypot(this.hero.x - p.it.x, this.hero.y - p.it.y)) / 1.8));
    const breath = near * (0.5 + 0.5 * Math.sin(this.time * 4));
    body.rotation.z = c.jolt + near * Math.sin(this.time * 23) * 0.004 * breath;
    body.position.x = c.jolt * 0.35;
    moveChest(this.chestForm, p.rig, c, breath, this.time);
  }

  clear(): void {
    this.dropCarried();
    this.carriedDef = this.carriedBy = null;
    for (const v of [...this.actors.values()]) this.remove(v);
    for (const p of this.props.values()) {
      this.group.remove(p.rig.root);
      disposeRig(p.rig);
      if (p.offer) {
        // Its forms are shared; its two materials are its own.
        this.group.remove(p.offer.root);
        p.offer.light.dispose();
        p.offer.stone?.dispose();
      }
    }
    this.props.clear();
  }

  /**
   * End of the floor (KZS-032): clears actors and props, then releases what the view itself built — the player
   * ring and aim reticle, and the parts shared by its actors (contact shadow, health bar, an offer's rays and splinters).
   */
  dispose(): void {
    this.clear();
    disposeTree(this.group);
    for (const g of [this.shadowGeo, this.raysGeo, ...this.shardGeo.values(), this.barGeo]) g?.dispose();
    for (const m of [this.shadowMat, this.barBg, this.barFg]) m.dispose();
    this.pips.dispose();
  }
}

/**
 * The player's hit-flash emissive level from the sim flash timer (`a.flash`, set to `ACTOR_LOOK.hitFlash.duration`
 * on a hit, counting down): it lasts the first `FEEDBACK.playerFlash.duration` after the hit, fading from
 * `FEEDBACK.playerFlash.peak`, under the bloom threshold (art bible §8.2, KZS-034). Zero under Reduce flashing.
 */
export function playerFlashLevel(flashTime: number, reduceFlashing: boolean): number {
  if (reduceFlashing || flashTime <= 0) return 0;
  const { duration, peak } = FEEDBACK.playerFlash;
  const k = (flashTime - (ACTOR_LOOK.hitFlash.duration - duration)) / duration;
  return k > 0 ? peak * Math.min(1, k) : 0;
}

/** Tier of an offer (art bible §8.2), or null when it is not a reward. */
export function rewardTier(it: Interactable): Rarity | null {
  switch (it.kind) {
    case 'sigilChoice':
      return it.choices.length ? RARITIES[it.choices.reduce((m, id) => Math.max(m, RARITIES.indexOf(getSigil(id).rarity)), 0)] : null;
    case 'shopSigil':
      return it.itemId ? getSigil(it.itemId).rarity : null;
    case 'relicChoice': {
      if (!it.choices.length) return null;
      const cat = getRelic(it.choices[0]).category;
      if (cat === 'boss') return 'legendary';
      if (cat === 'cursed') return 'epic';
      return RARITIES[it.choices.reduce((m, id) => Math.max(m, RARITIES.indexOf(getRelic(id).rarity)), 0)];
    }
    case 'shopRelic':
      return it.itemId ? getRelic(it.itemId).rarity : null;
    case 'gearDrop':
    case 'shopGear':
      return RARITIES[it.gear!.reduce((m, g) => Math.max(m, RARITIES.indexOf(g.rarity)), 0)];
    // Not the chest: what it holds is unknown until it opens, so no light may promise a rarity.
    default:
      return null;
  }
}

export function sigilColor(id: string): number {
  const s = getSigil(id);
  if (s.kind === 'element' && s.element) return ELEMENTS[s.element].color;
  return RARITY_HEX[s.rarity];
}

/** Color for a tint without allocation (exported for UI parity). */
export function hexToCss(hex: number): string {
  return `#${tmp.setHex(hex).getHexString()}`;
}
