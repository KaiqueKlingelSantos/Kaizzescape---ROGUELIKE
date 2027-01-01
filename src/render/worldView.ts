import { GUST_RULES, wallSpots } from './gusts';
import { Air } from './air';
import { SHAPE } from './particles';
import { doorLook } from '../data/doors';
import { chestLook } from '../data/chests';
import { LootView } from './lootView';
import { BossFraming } from './bossFraming';
import { GATHERING, SYNERGY_VFX } from '../data/spellVfx';
import { getRelic } from '../data/relics';
import { DEED_VFX, relicOf } from '../data/relicVfx';
import { getSynergy } from '../data/synergies';
import type * as THREE from 'three';
import { type CameraDistance, biomeLook, FEEDBACK, hdrFor, POST, VFX, type BiomeLook, type RoomMood, UI_TOKENS, ROLE_COLORS } from '../data/artDirection';
import { ELITE_TRAITS } from '../data/eliteTraits';
import { ELEMENTS, STATUS_INDEX, type ElementId } from '../data/elements';
import { BOSS_RULES } from '../data/balance';
import type { Unsubscribe } from '../core/events';
import { leadOf, secondOf } from '../sim/deliveries';
import { inkOf } from '../data/harmony';
import { placementPoint, RAW_WEAVE_COLOR } from '../sim/spells';
import { castAffordability } from '../sim/traits';
import { TEAM_ENEMY, type SimEvents } from '../sim/types';
import type { World } from '../sim/world';
import { Tile } from '../world/tilemap';
import { secretDoor } from '../world/hidden';
import { SECRETS, SECRET_RULES } from '../data/secrets';
import { MECHANISM_RULES } from '../data/mechanisms';
import { MechanismView } from './mechanismView';
import { SEAL_LOW } from './secretSeal';
import { GROUND_ANSWERS } from '../data/ground';
import type { DamageNumbers } from '../ui/damageNumbers';
import { contentName } from '../ui/i18n';
import { RARITIES, type Rarity } from '../data/sigils';
import { EntityView, hexToCss, RARITY_HEX, SCHOOL_GLOW, type DeathTier } from './entities';
import type { HeroTemplate } from './heroAssets';
import type { WornModels } from './wornGear';
import type { ModelRig } from './models';
import { BOLT } from '../data/boltVfx';
import { BlastView, blowColor } from './blastView';
import { BoltView } from './boltView';
import { StrandView } from './strandView';
import { getGear } from '../data/gear';
import { GEAR_MOMENTS, IMPACT_MORE, RUNE_COLOR, STRIKE_IMPACTS } from '../data/gearVfx';
import type { GearEventKind } from '../sim/gear';
import { StrikeView } from './strikeView';
import { FieldView } from './fieldView';
import { ThreatView } from './threatView';
import { bossStageFor, type BossStage } from './bosses/bossStage';
import { matterOf, THREAT_BURST_FROM } from '../data/threatVfx';
import { ISO, calmShake } from './isoCamera';
import { ViewDistance } from './viewDistance';
import { FxView } from './fx';
import { HearthView } from './hearthView';
import { LevelView } from './level';
import { roomMood } from './mood';
import { PropView } from './propView';
import { RootPatchView } from './rootPatches';
import { LeavingsView } from './leavingsView';
import { ParticleSystem } from './particles';
import { emitGathering, nextCast } from './gathering';
import { SpellVfx } from './spellVfx';
import type { GameRenderer } from './renderer';
import { TelegraphView } from './telegraphs';
import { TraitView } from './traitView';
import { WaveView } from './waves';

/**
 * Presentation of one floor: subscribes to simulation events and drives level, entities, VFX,
 * telegraphs, damage numbers and camera feedback. Disposed when the floor ends. Reads sim state only.
 */
/** Echo (meta currency) motes: the catacomb accent violet, shared with the HUD echo counter. */
const ECHO_COLOR = 0xb7a8ff;

export interface FeelSettings {
  shake: number;
  damageNumbers: boolean;
  colorblindTelegraphs: boolean;
  reduceFlashing: boolean;
  cameraDistance: CameraDistance;
}

/** Seconds between two showings of the same synergy's name. */
const SYNERGY_NAME_EVERY = 4;
/** Seconds before a relic says its name again: enough to learn it, too seldom to become noise. */
const DEED_NAME_EVERY = 12;
/** Seconds between two names of the same reaction: closer than this they would be written over each other. */
const REACTION_NAME_EVERY = 0.7;
const STORM_THREAD: readonly ElementId[] = ['gravity', 'lightning'];
/** Metres it stands above the damage numbers. */
const SYNERGY_NAME_LIFT = 1.1;

/** From a wall into the room it belongs to, by the wall's side. */
const OUT_OF = { n: [0, 1], s: [0, -1], e: [-1, 0], w: [1, 0] } as const;

/** Seconds the hero's blood takes to reach a shrine: it lands as the drop falls (render/shrines.ts). */
const GIVE = 0.3;

/** What the Prism Core hands from one foe to the next goes along a thread of light. */
const HANDED_THREAD: readonly ElementId[] = ['light', 'nature'];
/** The arc that comes back to its caster (Debt Current) is blood with the charge in it. */
const RETURN_THREAD: readonly ElementId[] = ['lightning', 'blood'];

export class WorldView {
  /** The floor's breakable wall, if it has one, and seconds until its next breath. */
  private readonly secret: ReturnType<typeof secretDoor>;
  private draftWait = 0;
  /** The second key to that wall, and what is left (s) of the light that runs from it to the wall. */
  private readonly mechanism: MechanismView | null = null;
  private threadLeft = 0;
  /** The shrine the hero's blood runs to, and for how much longer (s). */
  private readonly given = { x: 0, y: 0, left: 0 };
  private glowWait = 0;
  private beckonWait = 0;
  readonly level: LevelView;
  readonly entities: EntityView;
  readonly fx: FxView;
  readonly telegraphs = new TelegraphView();
  readonly waves = new WaveView();
  readonly particles: ParticleSystem;
  readonly vfx: SpellVfx;
  readonly traits: TraitView;
  /** Thornveil's phase-3 trail of thorn patches (empty and hidden on every other floor). */
  readonly rootPatches: RootPatchView;
  readonly leavings: LeavingsView;
  /** Destructible objects of the floor (empty in biomes without them). */
  readonly props: PropView;
  /** The Weavers' Hearth set pieces and NPCs (hub floors only, step H3b); null on every other floor. */
  readonly hearth: HearthView | null;
  /** The player's explosions and the sign of the next one. */
  readonly blasts: BlastView;
  /** The player's shots, and the areas and traps on the floor. */
  readonly bolts: BoltView;
  readonly strands = new StrandView();
  readonly strikes = new StrikeView();
  readonly fields: FieldView;
  readonly threats: ThreatView;
  /** What the player earns: things on the floor and prizes coming out of chests. */
  readonly loot: LootView;
  private manaGain = 0;
  private manaWait = 0;
  /** What the floor's boss brings to its arena. */
  private readonly stage: BossStage | null;
  private readonly subs: Unsubscribe[] = [];
  private readonly air: Air;
  private readonly overFloor = (x: number, y: number) => this.world.map.walkableAt(x, y);
  private readonly look: BiomeLook;
  /** Seconds left of the "cleared" relief mood after a room is won. */
  private clearedTimer = 0;
  /** Extra camera focus offset in sim space (menu backdrop framing). */
  readonly cameraOffset = { x: 0, y: 0 };
  /** Menu backdrop framing (UI_TOKENS.framing): the hero's place across the visible width, 0.5 = centered. */
  framing = 0.5;
  private framingNow = Number.NaN;
  /** A camera that is told where to look (the opening's shots) instead of following the player. */
  directed: { x: number; y: number } | null = null;
  /** Pending boss-death bursts (fixed slots: no allocation per kill). */
  private readonly bossBursts = [0, 1].map(() => ({ active: false, wait: 0, x: 0, y: 0, color: 0 }));
  /** Boss intro camera pull (art bible §8.2): target, seconds elapsed (negative = off). */
  private readonly pull = { x: 0, y: 0, t: -1 };
  private readonly bossFrame = new BossFraming();
  private readonly view = new ViewDistance();
  /** The zoom is someone else's: the menu's picture, the opening's shots, a capture. */
  zoomHeld = false;
  private lockedRoom = -1;

  /** `heroTemplate`: the run hero's authored file once loaded (render/heroAssetLoader.ts), else the procedural hero. `clothes`: that hero's worn pieces, once loaded. */
  constructor(private readonly r: GameRenderer, readonly world: World, private readonly numbers: DamageNumbers, feel: FeelSettings,
    heroTemplate: HeroTemplate | null = null, clothes: () => WornModels | null = () => null) {
    const q = r.currentSettings.quality;
    this.particles = new ParticleSystem(VFX.particleCap[q]);
    this.particles.density = VFX.density[q];
    this.look = biomeLook(world.biome.id);
    this.air = new Air(world.biome.id);
    this.secret = secretDoor(world.floor);
    this.level = new LevelView(world.floor, world.biome, q);
    this.fx = new FxView(this.particles);
    this.loot = new LootView(this.particles, (x, y, color, radius) => this.fx.flashLight(x, y, color, radius), world.biome.id);
    this.blasts = new BlastView(this.particles);
    this.threats = new ThreatView(this.particles);
    this.bolts = new BoltView(this.particles);
    this.stage = bossStageFor({ world, particles: this.particles, threats: this.threats, trauma: (n) => r.iso.addTrauma(n), shade: () => this.entities.shade() });
    this.fields = new FieldView(this.particles);
    this.vfx = new SpellVfx(this.particles, this.fx);
    this.traits = new TraitView(world, this.particles, this.fx);
    this.rootPatches = new RootPatchView(this.look);
    this.leavings = new LeavingsView();
    this.props = new PropView(world, this.particles);
    this.hearth = world.hub ? new HearthView(world.floor, { surface: this.level.surface, fine: q !== 'low' }) : null;
    const ch = world.run.character;
    this.entities = new EntityView(this.particles, r.iso.camera, ch.id, ch.accent, heroTemplate, (x, y) => this.level.shown(x, y), clothes);
    r.setBiomeLook(this.look);
    r.scene.add(this.level.group, this.entities.group, this.fx.group, this.loot.group, this.blasts.group, this.threats.group, ...(this.stage ? [this.stage.group] : []), this.bolts.group, this.strands.group, this.strikes.mesh, this.fields.group, this.telegraphs.group, this.waves.group, this.particles.points, this.traits.group, this.rootPatches.group, this.leavings.group, this.props.group);
    if (this.hearth) r.scene.add(this.hearth.group);
    const mechanism = world.rooms.mechanism.state;
    if (mechanism && this.level.surface) {
      this.mechanism = new MechanismView(mechanism, world.map, this.level.surface);
      r.scene.add(this.mechanism.group);
    }
    this.applyFeel(feel);
    r.iso.snap(world.player.x, world.player.y);
    this.bind();
    // Shader prewarm during the floor transition: no program compiles mid-combat.
    this.shaderSamples = this.entities.shaderSamples();
    this.fxSamples = [...this.fx.shaderSamples(), ...this.fields.samples()];
    this.telegraphs.beginPrewarm();
    this.bolts.beginPrewarm();
    this.strands.beginPrewarm();
    this.strikes.beginPrewarm();
    this.blasts.beginPrewarm();
    this.threats.beginPrewarm();
    this.stage?.prewarm(true);
    this.loot.prewarm(true);
    const wave = this.waves.shaderSample();
    wave.visible = true;
    r.precompile([...this.shaderSamples.map((s) => s.root), ...this.fxSamples, wave]);
    wave.visible = false;
    this.telegraphs.endPrewarm();
    this.bolts.endPrewarm();
    this.strands.endPrewarm();
    this.strikes.endPrewarm();
    this.blasts.endPrewarm();
    this.threats.endPrewarm();
    this.stage?.prewarm(false);
    this.loot.prewarm(false);
  }

  /** World time each synergy's name was last shown. */
  private readonly synergyNamed = new Map<string, number>();
  private readonly reactionNamed = new Map<string, number>();
  /** Where the Storm Core's thread is. */
  private readonly stormFrom = { x: 0, y: 0 };
  private readonly shaderSamples: ModelRig[];
  private readonly fxSamples: THREE.Object3D[];

  applyFeel(feel: FeelSettings): void {
    this.view.distance = feel.cameraDistance;
    this.r.iso.shakeScale = calmShake(feel.shake, feel.reduceFlashing);
    this.numbers.enabled = feel.damageNumbers;
    this.telegraphs.colorblind = feel.colorblindTelegraphs;
    this.fx.lightScale = feel.reduceFlashing ? 0.4 : 1;
    this.level.reduceFlashing = feel.reduceFlashing;
    this.blasts.reduceFlashing = this.bolts.reduceFlashing = this.strands.reduceFlashing = this.strikes.reduceFlashing = this.fields.reduceFlashing = feel.reduceFlashing;
    this.threats.reduceFlashing = this.threats.bursts.reduceFlashing = feel.reduceFlashing;
    this.entities.reduceFlashing = this.loot.reduceFlashing = feel.reduceFlashing;
    if (this.hearth) this.hearth.reduceFlashing = feel.reduceFlashing;
  }

  /** Body radius of an actor for impact placement (fallback for actors already removed). */
  private radiusOf(id: number): number {
    return this.world.actorById(id)?.radius ?? 0.5;
  }

  private readonly next = { x: 0, y: 0, radius: 0, element: null as ElementId | null, second: null as ElementId | null, ready: 0 };

  /** The explosion the hero is about to cast and where it would land, while the button is held; null otherwise. */
  private nextBlast(): typeof this.next | null {
    const w = this.world;
    const ps = w.ps;
    const p = w.player;
    const wait = Math.max(ps.recharge, ps.castCooldown);
    if (!w.castHeld || w.hub || !p.alive || wait <= 0) return null;
    const { casts } = w.run.compiled;
    const cast = casts[ps.castIndex < casts.length ? ps.castIndex : 0];
    if (!cast || castAffordability(w, casts, ps.castIndex < casts.length ? ps.castIndex : 0) === 'no') return null;
    for (const node of cast.nodes) {
      if (node.kind !== 'explosion') continue;
      const stats = node.delivery.stats!;
      const n = this.next;
      placementPoint(w, p.x + ps.aimDirX * 0.6, p.y + ps.aimDirY * 0.6, ps.aimDirX, ps.aimDirY, stats.range, n);
      n.radius = stats.radius * node.mods.areaMul;
      n.element = leadOf(node.elements);
      n.second = secondOf(node.elements);
      n.ready = 1 - Math.min(1, wait / Math.max(0.3, ps.recharge > 0 ? ps.rechargeTotal : 0.3));
      return n;
    }
    return null;
  }

  /** Threads not yet drawn, in fractions (render/gathering.ts). */
  private threadsOwed = 0;
  private readonly hand = { x: 0, y: 0, element: null as ElementId | null, ready: 0, left: 0 };

  /** The next spell gathers where it will leave from, while the held button waits for the Loom. */
  private gather(dt: number): void {
    const next = nextCast(this.world);
    if (!next || dt <= 0) { this.threadsOwed = 0; return; }
    const { player: p, ps } = this.world, at = this.hand;
    at.x = p.x + ps.aimDirX * GATHERING.reach;
    at.y = p.y + ps.aimDirY * GATHERING.reach;
    at.element = next.element;
    at.ready = next.ready;
    at.left = next.left;
    this.threadsOwed = emitGathering(this.particles, at, dt, this.threadsOwed);
  }

  private bind(): void {
    const ev = this.world.events;
    const w = this.world;
    const s = this.subs;
    s.push(ev.on('hit', (h) => {
      const color = h.toPlayer ? '#ff5c6c' : h.element ? hexToCss(inkOf(h.element)) : undefined;
      this.numbers.spawn(h.x, h.y, h.amount, { crit: h.crit, color, targetId: h.targetId, toPlayer: h.toPlayer, dot: h.dot });
      if (!h.toPlayer) this.entities.struckBy(h.targetId, h.element);
      if (!h.dot) {
        this.vfx.impact(h, this.radiusOf(h.targetId));
        if (!h.toPlayer) this.entities.onBlow(h.targetId, h.x - h.srcX, h.y - h.srcY, h.amount, h.crit, blowColor(h.element));
      }
      // The player's hurt: the camera kicks away from the attacker (art bible §8.2).
      if (h.toPlayer && !h.dot) this.feedback('playerHurt', h.x - h.srcX, h.y - h.srcY);
    }));
    s.push(ev.on('immune', (e) => this.vfx.immune(e.x, e.y, this.radiusOf(e.targetId))));
    s.push(ev.on('explosion', (e) => {
      this.blow(e.x, e.y, e.radius);
      // An enemy's blow is matter, not light: no flash, except the hot wire it draws itself.
      if (e.by) {
        const matter = matterOf(e.by);
        if (e.radius < THREAT_BURST_FROM) this.threats.scatter(matter, e.x, e.y, 0.3);
        else if (!this.threats.burst(w, e.x, e.y, e.radius, matter)) this.fx.shockwave(e.x, e.y, e.radius, e.color, true, false);
        return;
      }
      // The player's magic, and objects of the room that blow up in their own element.
      if (this.blasts.burst(w, e.x, e.y, e.radius, e.element, e.element2)) {
        this.fx.flashLight(e.x, e.y, e.color, e.radius);
        return;
      }
      // The end of a shot: boltView.ts saw it, with its direction and its matter.
      if (!e.enemy && e.radius < BOLT.end.small) return;
      this.fx.shockwave(e.x, e.y, e.radius, e.color, e.enemy, e.radius >= 1.6);
      if (!e.enemy) this.vfx.explosion(e.x, e.y, e.radius, e.color, e.element, e.element2 ?? null);
    }));
    s.push(ev.on('enemyStrike', (e) => {
      const matter = matterOf(e.by);
      if (e.kind === 'swipe') this.threats.slash(w, e.x, e.y, e.angle, e.radius, e.arcDeg, matter);
      else if (e.kind === 'lunge' || e.kind === 'dive' || e.kind === 'charge') this.threats.dash(e.x, e.y, e.angle, e.length, (w.actorById(e.actorId)?.radius ?? 0.5) * 2.2, e.duration, matter);
      else if (e.kind === 'volley' || e.kind === 'radial') this.threats.scatter(matter, e.x + Math.cos(e.angle) * 0.6, e.y + Math.sin(e.angle) * 0.6, 0.25);
    }));
    // Your Echo with the player's weapon: over the ground it was warned of.
    s.push(ev.on('echoBlow', (e) => {
      const matter = matterOf('enemy.echo');
      if (e.shape === 'arc') this.threats.slash(w, e.x, e.y, e.angle, e.reach, e.arcDeg, matter);
      else if (e.shape === 'line') this.threats.dash(e.x, e.y, e.angle, e.reach, e.width * 2, 0.12, matter);
      else this.threats.burst(w, e.x, e.y, e.reach, matter);
      this.blow(e.x, e.y, e.reach);
    }));
    s.push(ev.on('reaction', (e) => {
      this.vfx.reaction(e.id, e.x, e.y, e.radius, e.color);
      if (e.id === 'stormCore') {
        if (!e.lead) this.strands.chain([this.stormFrom, e], STORM_THREAD);
        this.stormFrom.x = e.x;
        this.stormFrom.y = e.y;
      }
      // A shared burst says its name once, and so do two bursts of the same kind that come together.
      if (!e.lead || w.time - (this.reactionNamed.get(e.id) ?? -REACTION_NAME_EVERY) < REACTION_NAME_EVERY) return;
      this.reactionNamed.set(e.id, w.time);
      this.numbers.spawn(e.x, e.y, 0, { text: contentName(`react.${e.id}`, e.name), color: hexToCss(e.color), big: true });
      this.r.kickAberration(POST.aberration.reaction);
    }));
    s.push(ev.on('synergy', (e) => {
      this.vfx.synergy(e);
      if (SYNERGY_VFX[e.id]?.motion === 'return') this.strands.chain([e, { x: e.toX, y: e.toY }], RETURN_THREAD);
      // Its name, so the player learns what did that; seldom enough not to cover the fight.
      const v = SYNERGY_VFX[e.id];
      if (!v || w.time - (this.synergyNamed.get(e.id) ?? -SYNERGY_NAME_EVERY) < SYNERGY_NAME_EVERY) return;
      this.synergyNamed.set(e.id, w.time);
      this.numbers.spawn(e.x, e.y, 0, { text: contentName(e.id, getSynergy(e.id).name), color: hexToCss(v.color), lift: SYNERGY_NAME_LIFT });
    }));
    s.push(ev.on('deed', (e) => {
      this.vfx.deed(e);
      if (e.kind === 'contagion') this.strands.chain([e, { x: e.toX, y: e.toY }], HANDED_THREAD);
      const id = relicOf(e.kind);
      if (w.time - (this.synergyNamed.get(id) ?? -DEED_NAME_EVERY) < DEED_NAME_EVERY) return;
      this.synergyNamed.set(id, w.time);
      this.numbers.spawn(e.x, e.y, 0, { text: contentName(id, getRelic(id).name), color: hexToCss(DEED_VFX[e.kind].color), lift: SYNERGY_NAME_LIFT });
    }));
    s.push(ev.on('beam', (e) => {
      this.strands.lance(e.segments, e.width, e.elements, e.gain);
      for (const g of e.segments) this.vfx.touch(g.x1, g.y1, e.elements);
    }));
    s.push(ev.on('chainArc', (e) => {
      this.strands.chain(e.points, e.elements);
      for (let i = 1; i < e.points.length; i++) this.vfx.touch(e.points[i].x, e.points[i].y, e.elements);
    }));
    // Where a rune will land: its heart, where it strikes hardest, for as long as it falls.
    s.push(ev.on('blastFalls', (e) => this.fx.hexMark(e.x, e.y, e.heart, e.color, 1, e.time, 'glyph')));
    // A lash draws its foes together: one thread from each to the middle.
    s.push(ev.on('gathered', (e) => {
      for (const p of e.from) this.strands.chain([p, e], e.elements);
      this.vfx.drawnTogether(e.x, e.y, leadOf(e.elements));
    }));
    s.push(ev.on('sparkLeap', (e) => this.vfx.touch(e.x, e.y, e.element ? [e.element] : [])));
    s.push(ev.on('telegraph', (t) => this.telegraphs.add(t)));
    s.push(ev.on('telegraphCancel', (t) => this.telegraphs.cancel(t.id)));
    s.push(ev.on('kill', (k) => {
      // Death pop along the killing blow (from the player toward the enemy), scaled by tier (art bible §8.2).
      const tier: DeathTier = k.boss ? 'bossKill' : k.elite ? 'eliteKill' : 'kill';
      let dx = k.x - w.player.x;
      let dy = k.y - w.player.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01) { dx /= d; dy /= d; } else { dx = 0; dy = 0; }
      this.entities.onKill(k.actorId, k.color, dx, dy, tier);
      const ring = FEEDBACK.death[tier].ring;
      // An expanding ring only, no filled floor disc: a bright filled disc read as an area telegraph (Phase 6 review).
      if (ring > 0) this.fx.shockwave(k.x, k.y, ring, k.color, false, tier === 'bossKill', false);
      if (tier === 'bossKill') {
        // The first burst plays in onKill; the others follow, evenly spread over the burst span.
        const span = FEEDBACK.death.bossBurstSpan;
        const later = Math.min(this.bossBursts.length, FEEDBACK.death.bossKill.bursts - 1);
        for (let i = 0; i < later; i++) {
          const b = this.bossBursts[i];
          b.active = true;
          b.wait = ((i + 1) * span) / later;
          b.x = k.x + (Math.random() - 0.5) * 1.2;
          b.y = k.y + (Math.random() - 0.5) * 1.2;
          b.color = k.color;
        }
      }
      this.feedback(tier, dx, dy);
    }));
    s.push(ev.on('roomLocked', (e) => { this.lockedRoom = e.room; }));
    s.push(ev.on('bossIntro', () => {
      if (this.lockedRoom < 0) return;
      const room = w.floor.rooms[this.lockedRoom];
      this.pull.x = room.cx;
      this.pull.y = room.cy;
      this.pull.t = 0;
    }));
    s.push(ev.on('roomCleared', (e) => {
      this.clearedTimer = POST.clearedMoodTime;
      this.relief(e.room);
    }));
    s.push(ev.on('spawnPortal', (p) => {
      this.particles.burst(p.x, p.y, 0.1, p.elite ? 0xffc94a : 0xb36bff, { count: p.elite ? 40 : 24, speed: 2.2, life: p.duration, size: 0.28, flat: 1, drag: 1, gravity: -2.5 }, 2.2);
      this.fx.shockwave(p.x, p.y, 1.1, p.elite ? 0xffc94a : 0xb36bff, false, false);
    }));
    // Thrown off balance: a pale ring breaks from under the foe, apart from the flash of a hit.
    s.push(ev.on('stagger', (e) => {
      const r = this.radiusOf(e.actorId);
      this.particles.ring(e.x, e.y, 0.5, r + 0.2, 0xfff0c8, 14, { out: 4, up: 1.6, life: 0.32, size: 0.15, drag: 4 }, 2);
      this.fx.shockwave(e.x, e.y, r + 0.7, 0xfff0c8, false, false);
    }));
    s.push(ev.on('eliteKnot', (e) => {
      const tied = e.left === ELITE_TRAITS.knot.hits, r = this.radiusOf(e.actorId) + 0.4;
      this.particles.ring(e.x, e.y, 0.9, r, ROLE_COLORS.spawnPortalElite, e.left ? 10 : 26, { out: tied ? -1.5 : e.left ? 2 : 5, up: 0.8, life: 0.4, size: 0.16, drag: 3 }, 1.8);
      if (!e.left) this.fx.shockwave(e.x, e.y, r + 1, ROLE_COLORS.spawnPortalElite, false, false);
    }));
    s.push(ev.on('eliteStep', (e) => {
      for (const [x, y] of [[e.x, e.y], [e.toX, e.toY]]) this.particles.ring(x, y, 0.8, 0.5, ROLE_COLORS.spawnPortalElite, 18, { out: 3, up: 1.5, life: 0.4, size: 0.2, drag: 3 }, 1.8);
    }));
    s.push(ev.on('playerDash', (d) => {
      this.blow(d.x, d.y, 1.2);
      this.particles.burst(d.x, d.y, 0.8, w.run.character.accent, { count: 18, speed: 2, life: 0.35, size: 0.3, drag: 3 }, 2);
    }));
    s.push(ev.on('playerSwing', (e) => {
      this.entities.onStrike();
      const it = w.run.worn.weapon;
      this.strikes.swing(e, e.element ? inkOf(e.element) : it ? getGear(it.def).color : w.run.character.accent);
      if (e.weapon === 'axe' && e.shape === 'ring') this.slam(e.x + Math.cos(e.angle) * e.ahead, e.y + Math.sin(e.angle) * e.ahead, e.reach, e.heavy);
    }));
    s.push(ev.on('strikeHit', (e) => this.strikeMet(e)));
    s.push(ev.on('blowBurst', (e) => this.blowBurst(e)));
    s.push(ev.on('swingBroken', (e) => this.particles.ring(e.x, e.y, 0.9, 0.3, 0xc9c2d6, 8, { out: 2.6, up: 0.6, life: 0.3, size: 0.12, drag: 3 }, 1)));
    s.push(ev.on('gear', (e) => this.gearMoment(e.kind, e.x, e.y, e.value)));
    s.push(ev.on('gearTaken', (e) => { if (!e.worn) this.gearOn(e.x, e.y, e.item.rarity); }));
    s.push(ev.on('gearChanged', (e) => { const it = w.run.worn[e.slot]; if (it) this.gearOn(w.player.x, w.player.y, it.rarity); }));
    s.push(ev.on('hpPaid', (e) => this.numbers.spawn(e.x, e.y, e.amount, { color: '#ff4d6d', text: `−${Math.round(e.amount)}`, toPlayer: true })));
    s.push(ev.on('playerHurt', () => this.particles.burst(w.player.x, w.player.y, 1, 0xff3d5a, { count: 12, speed: 4, life: 0.35, size: 0.22, drag: 3 }, 2)));
    s.push(ev.on('heal', (h) => {
      this.particles.burst(h.x, h.y, 0.5, 0x5cff8a, { count: 14, speed: 1.2, life: 0.9, size: 0.22, gravity: -3, drag: 1.5, spread: 0.8 }, 2);
      this.numbers.spawn(h.x, h.y, h.amount, { color: '#5cff8a', text: `+${Math.round(h.amount)}` });
    }));
    s.push(ev.on('pickup', (p) => {
      this.loot.absorb(p.kind, p.x, p.y, p.amount);
      if (p.kind === 'mana') { this.manaGain += p.amount; this.manaWait = 0.16; }
    }));
    s.push(ev.on('goldSpill', (e) => this.loot.spill(e.x, e.y, e.tier)));
    s.push(ev.on('spoils', (e) => this.loot.spoil(e.x, e.y, e.tier, e.color)));
    s.push(ev.on('pickupLand', (p) => this.loot.land(p.kind, p.x, p.y)));
    s.push(ev.on('chestOpen', (e) => this.loot.open(e.x, e.y, e.tier, chestLook(w.biome.id), e.secret)));
    s.push(ev.on('loot', (e) => { if (e.kind !== 'gold' && e.kind !== 'heal') this.loot.reveal(e.kind, e.id, e.x, e.y, e.from === 'chest'); }));
    s.push(ev.on('propHit', (e) => this.props.onHit(e.index, e.felt)));
    s.push(ev.on('groundCalmed', (e) => this.calmBurst(e.x, e.y)));
    s.push(ev.on('groundReturns', (e) => this.particles.burst(e.x, e.y, 0.1, this.look.materials.hazardEdge, { count: 3, speed: 0.8, life: 0.4, size: 0.12, up: 0.8, spread: 0.5 }, 1)));
    s.push(ev.on('secretGlimpsed', () => this.glimpse()));
    s.push(ev.on('propFuse', (e) => this.props.onFuse(e.index)));
    s.push(ev.on('propBreak', (e) => { this.props.onBreak(e.index); this.blow(e.x, e.y, 1.2); }));
    s.push(ev.on('propToll', (e) => this.fx.shockwave(e.x, e.y, e.radius, w.props[e.index].def.accent, false, true, false)));
    s.push(ev.on('shake', (e) => this.r.iso.addTrauma(e.trauma)));
    s.push(ev.on('doorsChanged', () => this.level.refreshDynamic()));
    s.push(ev.on('roomLocked', (e) => this.doorDust(e.room, true)));
    s.push(ev.on('roomCleared', (e) => this.doorDust(e.room, false)));
    s.push(ev.on('gateOpened', (e) => {
      const burnt = e.by === 'fire';
      this.level.openGate(burnt);
      for (const door of w.floor.rooms[e.room].doors) {
        const mid = door.tiles[1];
        if (!mid || w.map.get(mid.x, mid.y) !== Tile.DoorOpen || Math.hypot(mid.x + 0.5 - w.player.x, mid.y + 0.5 - w.player.y) > 4) continue;
        this.particles.burst(mid.x + 0.5, mid.y + 0.5, 0.7, burnt ? 0xff8a3a : 0x59ffc0, burnt ? { count: 60, speed: 2.4, life: 1.1, size: 0.24, up: 3, gravity: -1, drag: 1.6, spread: 1.4 } : { count: 26, speed: 1.4, life: 0.9, size: 0.18, gravity: 2, drag: 2, spread: 1.4 }, 2.2);
      }
      this.r.iso.addTrauma(0.15);
    }));
    s.push(ev.on('secretRevealed', (e) => {
      this.level.refreshDynamic();
      this.level.openSecret();
      // Dust is what is seen first; the draft that leaked through the joints comes out with it.
      const rift = w.floor.rift, look = SECRETS[w.biome.id];
      if (look) {
        this.particles.burst(e.x, e.y, 0.5, look.dust, { count: 34, speed: 2.6, life: 0.9, size: 0.34, endSize: 0.7, drag: 2.6, gravity: 1.2, up: 1.2, spread: 2.4, jitter: 1 }, 0.2);
        this.particles.burst(e.x, e.y, 0.7, look.draft, { count: rift ? 40 : 18, speed: 3.4, life: 0.8, size: 0.14, drag: 2, gravity: 2, up: 1.6, spread: 2.2 }, look.draftHdr * 1.6);
      }
      this.r.iso.addTrauma(rift ? 0.45 : 0.3);
    }));
    s.push(ev.on('mechanism', (e) => this.onMechanism(e)));
    s.push(ev.on('offering', (e) => { this.given.x = e.x; this.given.y = e.y; this.given.left = GIVE; }));
    s.push(ev.on('secretStruck', (e) => {
      this.level.knockSecret();
      const look = SECRETS[w.biome.id];
      if (look) this.particles.burst(e.x, e.y, 0.6, look.dust, { count: 10, speed: 1.4, life: 0.6, size: 0.24, endSize: 0.4, drag: 2.4, gravity: 3, spread: 1.6 }, 0.25);
    }));
    s.push(ev.on('arenaWarning', (e) => this.level.addWarning(e.tiles, w.time + e.duration)));
    s.push(ev.on('arenaChanged', () => this.level.refreshDynamic()));
    s.push(ev.on('status', (st) => {
      const a = w.actorById(st.targetId);
      if (a && st.status === 'frozen') this.particles.burst(a.x, a.y, 1, 0x8fe8ff, { count: 20, speed: 3, life: 0.5, size: 0.22, gravity: 8, up: 2 }, 2.2);
    }));
    s.push(ev.on('cast', (c) => {
      this.entities.onCast();
      this.vfx.cast(c.x, c.y, c.dirX, c.dirY, c.elements, RAW_WEAVE_COLOR);
    }));
    s.push(ev.on('trait', (e) => this.traits.onTrait(e)));
    // ---- C4: catacomb threats and rules
    s.push(ev.on('enemyBeam', (b) => this.threats.beam(b, w.time)));
    s.push(ev.on('ringWave', (e) => {
      this.fx.shockwave(e.x, e.y, 1.4, e.color, true, false, false);
      if (e.voice) this.entities.toll(e.voice);
      this.r.iso.addTrauma(e.voice === 'high' ? 0.05 : e.voice === 'hush' ? 0.3 : 0.12);
    }));
    s.push(ev.on('echoStolen', (e) => {
      // Motes leave the player and stream to the thief (where the echoes now are).
      const p = w.player;
      for (let i = 0; i < 10; i++) {
        const k = i / 10;
        this.particles.emit(p.x + (e.x - p.x) * k, p.y + (e.y - p.y) * k, 0.9, (e.x - p.x) * 1.5, (e.y - p.y) * 1.5, 0.4, ECHO_COLOR, 0.45, 0.16, 0.05, 0, 0.2, 2);
      }
    }));
    s.push(ev.on('echoReturned', (e) => {
      this.particles.burst(e.x, e.y, 0.9, ECHO_COLOR, { count: 22, speed: 3.5, life: 0.6, size: 0.2, drag: 2.5 }, 2.2);
      this.numbers.spawn(e.x, e.y, e.amount, { color: '#c9bfff', text: `+${e.amount}` });
    }));
    s.push(ev.on('thiefEscaped', (e) => this.particles.burst(e.x, e.y, 0.6, 0x2a2633, { count: 16, speed: 1.6, life: 0.8, size: 0.4, drag: 2 }, 0.8)));
    s.push(ev.on('twinFlame', (e) => {
      if (e.relit) {
        this.particles.burst(e.x, e.y, 2.1, 0xff8a3a, { count: 26, speed: 3, life: 0.5, size: 0.24, drag: 2.5 }, 2.4);
        this.r.iso.addTrauma(0.25);
      } else {
        for (let i = 0; i < 12; i++) this.particles.emit(e.x + (Math.random() - 0.5) * 0.4, e.y + (Math.random() - 0.5) * 0.4, 2, 0, 0, 0.9 + Math.random() * 0.6, 0x4a4652, 1.4, 0.32, 0.6, -0.3, 0.4, 0.6);
      }
    }));
    s.push(ev.on('waxChanged', (e) => {
      const width = w.map.width;
      const roots = this.look.kit.raised === 'roots';
      if (!e.raised) {
        // Rootwall withering: a few dark crumbs as the roots sink (other kits melt away without dressing).
        if (!roots) return;
        for (let i = 0; i < e.tiles.length; i += 2) {
          const idx = e.tiles[i];
          this.particles.burst((idx % width) + 0.5, ((idx / width) | 0) + 0.5, 0.5, 0x3b2c20, { count: 3, speed: 0.8, life: 0.45, size: 0.16, gravity: 3, drag: 2 }, 0.8);
        }
        return;
      }
      const dust = this.look.kit.raised === 'blood' ? 0x7a1a28 : roots ? 0x6a5638 : 0xb8a882;
      for (let i = 0; i < e.tiles.length; i += 2) {
        const idx = e.tiles[i];
        this.particles.burst((idx % width) + 0.5, ((idx / width) | 0) + 0.5, 0.3, dust, { count: 4, speed: 1.4, life: 0.4, size: 0.2, drag: 3 }, 0.9);
      }
    }));
    // ---- C5: citadel threats and rules
    s.push(ev.on('guarded', (e) => {
      // Shield block: a short fan of brass sparks off the shield face (no shake: blocks are frequent).
      const fx = Math.cos(e.angle);
      const fy = Math.sin(e.angle);
      for (let i = 0; i < 9; i++) {
        const spread = (Math.random() - 0.5) * 1.6;
        const sx = fx * Math.cos(spread) - fy * Math.sin(spread);
        const sy = fx * Math.sin(spread) + fy * Math.cos(spread);
        this.particles.emit(e.x, e.y, 0.9, sx * 4.5, sy * 4.5, 1 + Math.random() * 1.5, 0xffd9a0, 0.22, 0.1, 0, 6, 3, 1.8);
      }
    }));
    s.push(ev.on('chargeImpact', (e) => {
      this.blow(e.x, e.y, 1.6);
      this.particles.burst(e.x, e.y, 0.5, 0x6a5c5c, { count: 22, speed: 3, life: 0.6, size: 0.32, drag: 2.5, up: 1.5, gravity: 3 }, 0.8);
      this.fx.shockwave(e.x, e.y, 1.6, 0xffa040, true, false, false);
    }));
    s.push(ev.on('latch', (e) => {
      const p = w.player;
      if (e.drain > 0) {
        // The tether: blood motes stream from the hero into the gargoyle on every drain tick.
        for (let i = 0; i < 6; i++) {
          const k = i / 6;
          this.particles.emit(p.x + (e.x - p.x) * k, p.y + (e.y - p.y) * k, 1.0 + k * 0.4, (e.x - p.x) * 2, (e.y - p.y) * 2, 0.6, 0xff4a6a, 0.35, 0.13, 0.04, 0, 0.5, 1.6);
        }
      } else if (e.attached) {
        this.particles.burst(e.x, e.y, 1.2, 0xff3a5a, { count: 14, speed: 2.5, life: 0.4, size: 0.18, drag: 3 }, 1.6);
      } else {
        this.particles.burst(e.x, e.y, 1.2, 0x4a4448, { count: 12, speed: 3, life: 0.45, size: 0.22, drag: 2.5 }, 0.8);
      }
    }));
    s.push(ev.on('coagulate', (e) => {
      if (e.charges <= 0) return;
      const a = w.actorById(e.actorId);
      if (a) this.particles.burst(a.x, a.y, 2.2, 0xcfe8ff, { count: 4 + e.charges * 2, speed: 2, life: 0.4, size: 0.14, drag: 3 }, 1.4);
    }));
    s.push(ev.on('guardBreak', (e) => {
      this.particles.burst(e.x, e.y, 2.0, 0xcfe8ff, { count: 44, speed: 6, life: 0.7, size: 0.26, drag: 2, up: 2, gravity: 5 }, 2.2);
      this.fx.shockwave(e.x, e.y, 3, 0xcfe8ff, false, true, false);
      this.r.iso.addTrauma(0.35);
    }));
    s.push(ev.on('maze', (e) => { if (e.step > 0) this.r.iso.addTrauma(0.15); }));
    s.push(ev.on('rally', (e) => {
      for (let i = 0; i < 5; i++) this.particles.emit(e.x + (Math.random() - 0.5) * 0.6, e.y + (Math.random() - 0.5) * 0.6, 0.4, 0, 0, 1.6 + Math.random(), 0xffb86b, 0.6, 0.12, 0, 0, 1, 1.3);
    }));
    s.push(ev.on('leaving', (e) => {
      if (e.kind === 'banner') {
        this.particles.ring(e.x, e.y, 0.15, 0.4, 0x6a5a5c, 14, { out: 2.6, up: 1.6, life: 0.5, size: 0.2, drag: 3, gravity: 6 }, 1);
        if (e.laid) this.fx.shockwave(e.x, e.y, e.radius, 0xffb86b, false, false, false);
      } else if (e.kind === 'spore') this.particles.burst(e.x, e.y, 0.3, 0xc78ac0, { count: e.laid ? 8 : 5, speed: 1.2, life: 0.6, size: 0.14, drag: 3, up: 1 }, 1);
      else if (e.laid) this.particles.burst(e.x, e.y, 0.1, 0x3d8a90, { count: 3, speed: 1.4, life: 0.35, size: 0.1, drag: 2, up: 2, gravity: 8 }, 1);
    }));
    s.push(ev.on('veil', (e) => this.particles.burst(e.x, e.y, 0.7, e.on ? 0x2a1a48 : 0x7a4ac8, { count: e.on ? 16 : 10, speed: e.on ? 1.2 : 2.6, life: 0.55, size: 0.3, drag: 3, up: 0.6 }, 1)));
    s.push(ev.on('tug', (e) => this.particles.burst(e.x, e.y, 1.1, 0xe8dcff, { count: 9, speed: 2.4, life: 0.3, size: 0.13, drag: 4 }, 1.8)));
    // ---- C6: arcane ruins threats and rules
    s.push(ev.on('glyph', (e) => {
      if (e.state === 'drawn') {
        // Ink lifting off the quill stroke; the rune itself is drawn by FxView from sim state.
        this.particles.burst(e.x, e.y, 0.15, 0x3a2448, { count: 8, speed: 1, life: 0.5, size: 0.2, drag: 3, up: 1 }, 0.8);
      } else if (e.state === 'struck') {
        if (!this.threats.burst(w, e.x, e.y, e.radius, 'ink')) this.fx.shockwave(e.x, e.y, e.radius, 0xd8f0ff, true, false);
        this.r.iso.addTrauma(0.18);
      } else if (e.state === 'faded') {
        this.particles.burst(e.x, e.y, 0.1, 0x6a5a8a, { count: 5, speed: 0.6, life: 0.6, size: 0.18, drag: 2, gravity: -1 }, 0.7);
      }
    }));
    s.push(ev.on('glyphAdopt', (e) => {
      this.particles.burst(e.x, e.y, 1.2, ELEMENTS[e.element].color, { count: 14, speed: 2.4, life: 0.45, size: 0.2, drag: 3 }, 2);
      this.fx.hexMark(e.x, e.y, 0.9, ELEMENTS[e.element].color, 1.6, 0.5, 'glyph');
    }));
    s.push(ev.on('prismBeam', (e) => {
      // Glints where the beam bends off a crystal (segment k starts at the k-th bounce).
      for (let k = 1; k < e.count; k++) this.particles.burst(e.path[k * 4], e.path[k * 4 + 1], 0.8, 0xe8fbff, { count: 10, speed: 3, life: 0.3, size: 0.16, drag: 3 }, 2.4);
      this.r.iso.addTrauma(0.1);
    }));
    s.push(ev.on('summon', (e) => {
      // Loose pages flutter up from the caster as its paper birds take wing.
      if (e.enemyId === 'enemy.paper_bird') this.particles.burst(e.x, e.y, 1.0, 0xe8dcc0, { count: 12, speed: 2.2, life: 0.7, size: 0.2, drag: 2, up: 1.5, gravity: 1.5 }, 1);
    }));
    s.push(ev.on('grimoire', (e) => {
      if (e.state === 'interrupted') {
        // The read is torn: a burst of pages and a white ring (the boss is staggered, core open).
        this.particles.burst(e.x, e.y, 2.2, 0xe8dcc0, { count: 40, speed: 4.5, life: 0.9, size: 0.26, drag: 2, up: 2, gravity: 2.5 }, 1.2);
        this.fx.shockwave(e.x, e.y, 2.6, 0xe8fbff, false, true, false);
        this.r.iso.addTrauma(0.4);
        this.r.kickAberration(POST.aberration.reaction);
      } else if (e.state === 'cast') {
        this.particles.burst(e.x, e.y, 2.4, SCHOOL_GLOW[e.school % SCHOOL_GLOW.length], { count: 18, speed: 2.6, life: 0.5, size: 0.22, drag: 2.5 }, 2.2);
      }
    }));
    s.push(ev.on('mimic', (e) => {
      const a = w.actorById(e.actorId);
      if (!a) return;
      this.fx.hexMark(a.x, a.y, 2.4, 0x7fe8ff, 2, 0.9, 'glyph');
      this.particles.burst(a.x, a.y, 2.2, 0x7fe8ff, { count: 26, speed: 3, life: 0.7, size: 0.2, drag: 2, up: 1 }, 2);
      this.r.iso.addTrauma(0.2);
    }));
    s.push(ev.on('shelves', (e) => {
      if (e.step < 0) this.r.iso.addTrauma(0.3);
      else if (e.step > 0) this.r.iso.addTrauma(0.12);
    }));
    // ---- C7a: void threats and rules
    s.push(ev.on('swallow', (e) => {
      if (e.released) {
        this.particles.burst(e.x, e.y, 0.8, e.color, { count: 10 + e.charges * 3, speed: 3, life: 0.4, size: 0.2, drag: 3 }, 2);
        return;
      }
      // The projectile's light is pulled into the maw: a short inward spiral of its own color.
      const a = w.actorById(e.actorId);
      if (!a) return;
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const r = 0.6 + Math.random() * 0.4;
        this.particles.emit(a.x + Math.cos(ang) * r, a.y + Math.sin(ang) * r, 0.8, -Math.cos(ang) * r * 3, -Math.sin(ang) * r * 3, 0, e.color, 0.3, 0.16, 0.05, 0, 3, 2);
      }
    }));
    s.push(ev.on('link', (e) => {
      const t = w.actorById(e.targetId);
      if (t && e.linked) this.particles.burst(t.x, t.y, 1.2, 0xe8dcff, { count: 8, speed: 1.4, life: 0.4, size: 0.14, drag: 3 }, 1.6);
    }));
    s.push(ev.on('linkShare', (e) => {
      // Shared damage runs down the threads: a few pale sparks on the struck enemy.
      this.particles.burst(e.x, e.y, 1.1, 0xe8dcff, { count: 3 + e.count * 2, speed: 2.2, life: 0.25, size: 0.12, drag: 4 }, 1.8);
    }));
    s.push(ev.on('bubble', (e) => {
      this.fx.shockwave(e.x, e.y, e.radius, 0xd8c4a0, e.formed, false, false);
      if (!e.formed) this.particles.burst(e.x, e.y, 0.8, 0xd8c4a0, { count: 18, speed: 2.5, life: 0.5, size: 0.16, drag: 3, gravity: 4 }, 1.2);
    }));
    s.push(ev.on('cut', (e) => {
      // The cut itself: a hostile slash along the line, threads snapping off it, and a hard shake.
      this.threats.dash(e.x0, e.y0, Math.atan2(e.y1 - e.y0, e.x1 - e.x0), Math.hypot(e.x1 - e.x0, e.y1 - e.y0), 0.9, 0.05, 'rift');
      const len = Math.hypot(e.x1 - e.x0, e.y1 - e.y0);
      const steps = Math.min(16, Math.ceil(len));
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        this.particles.emit(e.x0 + (e.x1 - e.x0) * k, e.y0 + (e.y1 - e.y0) * k, 0.4, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, 1.5 + Math.random(), 0xe8dcff, 0.5, 0.14, 0.04, 4, 2, 1.8);
      }
    }));
    s.push(ev.on('rift', (e) => {
      const width = w.map.width;
      const color = e.opened ? 0x0a0814 : 0xd8c8ff;
      for (let i = 0; i < e.tiles.length; i += 2) {
        const idx = e.tiles[i];
        this.particles.burst((idx % width) + 0.5, ((idx / width) | 0) + 0.5, 0.2, color, { count: 3, speed: 1.2, life: 0.45, size: 0.22, drag: 3, gravity: e.opened ? 3 : -2 }, e.opened ? 0.6 : 1.4);
      }
    }));
    s.push(ev.on('sever', (e) => {
      if (e.state === 'cut') {
        this.r.iso.addTrauma(0.35);
        this.r.kickAberration(POST.aberration.reaction);
      }
    }));
    // ---- C7b: the Prison's Heart
    s.push(ev.on('mantle', (e) => {
      const a = w.actorById(e.actorId);
      const color = a?.def?.accent ?? 0xb8ffc8;
      if (e.open) {
        // The robe tears open: loose threads spill outward and drift down.
        this.particles.burst(e.x, e.y, 1.8, color, { count: 36, speed: 4, life: 0.8, size: 0.16, drag: 2.5, gravity: 3, up: 1.5 }, 1.8);
        this.r.iso.addTrauma(0.3);
      } else {
        // Re-knit: threads are drawn back into the robe.
        for (let i = 0; i < 14; i++) {
          const ang = (i / 14) * Math.PI * 2;
          this.particles.emit(e.x + Math.cos(ang) * 2.2, e.y + Math.sin(ang) * 2.2, 1.6, -Math.cos(ang) * 4.5, -Math.sin(ang) * 4.5, 0, color, 0.45, 0.14, 0.04, 0, 0, 1.6);
        }
      }
    }));
    s.push(ev.on('throne', (e) => {
      if (e.lowered) {
        this.particles.burst(e.x, e.y, 0.3, 0x5a4a58, { count: 40, speed: 5, life: 0.9, size: 0.3, drag: 2.5, up: 1 }, 1);
        this.r.iso.addTrauma(0.45);
      } else {
        // The strands snap: glowing threads fall from where the seat hung.
        this.particles.burst(e.x, e.y, BOSS_RULES.sovereign.throne.height, 0xb8ffc8, { count: 30, speed: 2, life: 1.1, size: 0.14, drag: 1.5, gravity: 6 }, 1.8);
      }
    }));
    s.push(ev.on('reelAbsorb', (e) => {
      this.particles.burst(e.x, e.y, BOSS_RULES.sovereign.throne.height * 0.5, 0xb8ffc8, { count: 8, speed: 1.6, life: 0.35, size: 0.14, drag: 3, up: 1 }, 1.8);
    }));
    s.push(ev.on('handClose', (e) => {
      if (!e.landed) return;
      this.r.iso.addTrauma(0.35);
      this.r.kickAberration(POST.aberration.reaction);
    }));
    s.push(ev.on('shoved', (e) => {
      this.particles.burst(e.x, e.y, 0.5, 0xd8d0c4, { count: 10, speed: 2.2, life: 0.4, size: 0.18, drag: 3 }, 1.2);
    }));
    s.push(ev.on('echo', (e) => {
      const color = w.actorById(e.actorId)?.def?.accent ?? 0xc8b0ff;
      if (e.kind === 'dash' || e.kind === 'mirror') {
        // Push-off: a puff of its rim color behind it (the afterimage follows in update()).
        this.particles.burst(e.x, e.y, 0.3, color, { count: 12, speed: 2.4, life: 0.35, size: 0.18, drag: 4 }, 1.6);
      } else if (e.kind === 'hesitate') {
        // A slow ring of motes falls from the open core.
        const a = w.actorById(e.actorId);
        if (a) this.particles.ring(a.x, a.y, 2.3, 0.45, color, 10, { out: 0.6, up: -0.4, life: 0.7, size: 0.12, drag: 1.5 }, 1.6);
      }
    }));
    // ---- C8: the Forest (Lantern Stag's Mend, Thornveil's Rootwall, uproot and thorn trail)
    s.push(ev.on('mend', (e) => {
      if (e.state === 'start') {
        // The lantern gathers light: a few pale-green motes drift up into it (soft, no flash).
        this.particles.burst(e.x, e.y, 1.9, 0xc8ffb0, { count: 6, speed: 0.4, life: 0.9, size: 0.12, gravity: -1.2, drag: 1.5, spread: 0.6 }, 1.6);
      } else if (e.state === 'heal') {
        // The pulse: a soft green ring at the Mend radius (no floor flash; it is not a threat).
        this.fx.shockwave(e.x, e.y, e.radius, 0x9dff7a, false, false, false, 1.1);
      } else {
        // Interrupted: the flame sputters, dim sparks fall from the lantern.
        this.particles.burst(e.x, e.y, 1.9, 0xb8a060, { count: 10, speed: 1.6, life: 0.45, size: 0.12, gravity: 5, drag: 2 }, 1.3);
      }
    }));
    s.push(ev.on('enemyHealed', (e) => {
      // Mended ally: green motes rise around it (bosses are never mended).
      this.particles.burst(e.x, e.y, 0.6, 0x9dff7a, { count: 8, speed: 0.6, life: 0.8, size: 0.14, gravity: -2.2, drag: 1.5, spread: 0.7 }, 1.5);
    }));
    s.push(ev.on('lantern', (e) => this.entities.lanterns(e.actorId, e.left)));
    s.push(ev.on('rootwall', (e) => {
      if (e.raised) this.r.iso.addTrauma(0.2);
    }));
    s.push(ev.on('uproot', (e) => {
      // Thornveil tears its roots out of the floor: an earth ring and a heavy shake (phase 3 begins on top of it).
      this.particles.ring(e.x, e.y, 0.2, 1.1, 0x5b4630, 22, { out: 3.2, up: 2.2, life: 0.7, size: 0.22, drag: 2, gravity: 6 }, 1.1);
      this.fx.shockwave(e.x, e.y, 3, 0x6a5638, false, true, false, 1.0);
      this.r.iso.addTrauma(0.45);
    }));
    s.push(ev.on('rootPatch', (e) => {
      if (e.raised) this.particles.burst(e.x, e.y, 0.15, 0x5b4630, { count: 3, speed: 1, life: 0.35, size: 0.14, drag: 3, up: 1 }, 0.9);
      else this.particles.burst(e.x, e.y, 0.2, 0x3b2c20, { count: 2, speed: 0.5, life: 0.4, size: 0.12, gravity: 3, drag: 2 }, 0.8);
    }));
    s.push(ev.on('bossPhase', () => this.feedback('bossPhase', 0, 0)));
    this.entities.onLegendary = (x, y) => {
      this.r.iso.addTrauma(FEEDBACK.offer.legendaryTrauma);
      this.fx.shockwave(x, y, FEEDBACK.offer.legendaryRing, 0xffb347, false, false, false);
    };
  }

  /**
   * One router for the feedback tiers (art bible §8.2, `FEEDBACK.tiers`): camera trauma, a directional camera
   * kick along (dirX, dirY) and chromatic aberration. Hit stop is requested by the simulation (`FEEL`).
   */
  feedback(tier: keyof typeof FEEDBACK.tiers, dirX: number, dirY: number): void {
    const f = FEEDBACK.tiers[tier];
    if (f.trauma > 0) this.r.iso.addTrauma(f.trauma);
    if (f.kick > 0) this.r.iso.kick(dirX, dirY, f.kick);
    if (f.aberration > 0) this.r.kickAberration(f.aberration);
  }

  /** Room cleared relief beat: pale gold motes drifting up over the room and a dust puff at each door (no floor ring). */
  private relief(roomIndex: number): void {
    const room = this.world.floor.rooms[roomIndex];
    if (!room) return;
    const C = FEEDBACK.cleared;
    const n = Math.max(1, Math.round(C.motes * this.particles.density));
    const hdr = hdrFor(C.moteColor, 1.3);
    for (let i = 0; i < n; i++) {
      const x = room.x + 1 + Math.random() * (room.w - 2);
      const y = room.y + 1 + Math.random() * (room.h - 2);
      if (!this.world.map.walkableAt(x, y)) continue;
      this.particles.emit(x, y, 0.2 + Math.random() * 0.6, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, 0.6 + Math.random() * 0.6,
        C.moteColor, 1.6 + Math.random() * 0.8, 0.18, 0.04, -0.3, 0.4, hdr);
    }
    for (const door of room.doors) {
      const t = door.tiles[(door.tiles.length / 2) | 0];
      if (t) this.particles.burst(t.x + 0.5, t.y + 0.5, 0.3, C.doorColor, { count: C.doorPuff, speed: 1.4, life: 0.7, size: 0.26, up: 1, gravity: -0.5, drag: 2.5, spread: 1 }, 1);
    }
  }

  /** Skips the boss intro's camera pull at once (the HUD skips its card on the same press). */
  skipCinematic(): void {
    this.pull.t = -1;
  }

  /** Per render frame (variable rate); the simulation advances separately at a fixed 60 Hz. */
  update(dt: number, aimX: number, aimY: number): void {
    const w = this.world;
    const p = w.player;
    if (!this.zoomHeld) this.r.iso.setZoom(this.view.update(dt, w));
    // The first frame takes the framing as is; a later change (menu ↔ character select) eases over.
    if (Number.isNaN(this.framingNow)) this.framingNow = this.framing;
    else this.framingNow += (this.framing - this.framingNow) * (1 - Math.exp(-UI_TOKENS.framing.sharpness * dt));
    const shift = -(this.framingNow - 0.5) * this.r.iso.viewWidth;
    let ox = this.cameraOffset.x + this.r.iso.right.x * shift;
    let oy = this.cameraOffset.y + this.r.iso.right.y * shift;
    this.bossFrame.update(dt, w);
    ox += this.bossFrame.x + this.view.x;
    oy += this.bossFrame.y + this.view.y;
    if (this.pull.t >= 0) {
      // Boss intro: ease part of the way toward the boss room center and back (never takes control).
      const total = FEEDBACK.bossCard.maxIntro;
      this.pull.t += dt;
      if (this.pull.t >= total) this.pull.t = -1;
      else {
        const wgt = Math.min(1, this.pull.t / 0.4, (total - this.pull.t) / 0.5);
        // The fight's own framing takes over from the pull as it fades in.
        const e = wgt * wgt * (3 - 2 * wgt) * (1 - this.bossFrame.weight);
        let px = (this.pull.x - p.x) * FEEDBACK.bossPull.fraction;
        let py = (this.pull.y - p.y) * FEEDBACK.bossPull.fraction;
        const m = Math.hypot(px, py);
        if (m > FEEDBACK.bossPull.max) { px *= FEEDBACK.bossPull.max / m; py *= FEEDBACK.bossPull.max / m; }
        ox += px * e;
        oy += py * e;
      }
    }
    // Pending boss-death bursts.
    for (const b of this.bossBursts) {
      if (!b.active) continue;
      b.wait -= dt;
      if (b.wait <= 0) {
        this.entities.deathBurst(b.x, b.y, b.color, 0, 0, 'bossKill');
        this.r.iso.addTrauma(FEEDBACK.death.bossBurstTrauma);
        b.active = false;
      }
    }
    const { directed } = this;
    if (directed) {
      this.r.iso.focusX = directed.x;
      this.r.iso.focusY = directed.y;
      this.r.iso.update(dt, directed.x, directed.y, directed.x, directed.y, 0);
    } else this.r.iso.update(dt, p.x + ox, p.y + oy, aimX + this.bossFrame.x + this.view.x, aimY + this.bossFrame.y + this.view.y, this.bossFrame.lookAhead);
    this.r.followLight(this.r.iso.focusX, this.r.iso.focusY);
    this.level.expireWarnings(this.world.time);
    this.level.standAt(p.x, p.y);
    this.level.gusts.update(dt, p.x, p.y);
    this.level.update(dt);
    this.breatheSecret(dt);
    if (this.given.left > 0) this.give(dt);
    if (this.mechanism) { this.mechanism.update(dt, w.time); this.lampGlow(dt); this.beckon(dt); this.thread(dt); }
    this.level.updateCalm(w.ground, w.time, dt);
    this.entities.update(dt, w);
    this.fx.update(dt, w);
    this.loot.update(dt, w, this.r.iso.camera);
    // Several splinters taken together are one number.
    if (this.manaGain > 0 && (this.manaWait -= dt) <= 0) {
      const n = Math.round(this.manaGain);
      if (n) this.numbers.spawn(w.player.x, w.player.y, n, { color: '#7fb4ff', text: `+${n}` });
      this.manaGain = 0;
    }
    this.blasts.update(dt);
    this.threats.update(dt);
    this.stage?.update(dt, w);
    this.bolts.update(dt, w);
    this.strands.update(dt);
    this.strikes.update(dt, w.player.x, w.player.y);
    this.fields.update(dt, w);
    this.blasts.prepare(this.nextBlast(), dt);
    this.gather(dt);
    this.vfx.update(dt, w);
    this.telegraphs.update(dt, w);
    this.waves.update(w);
    this.traits.update(dt);
    this.rootPatches.update(w);
    this.leavings.update(w, dt);
    this.props.update(dt);
    this.hearth?.update(dt);
    this.clearedTimer = Math.max(0, this.clearedTimer - dt);
    this.r.setMood(this.currentMood());
    this.r.update(dt);
    // Last camera change of the frame is done: draw only the static level chunks this view can see (W3a).
    this.level.cull(this.r.iso.camera);
    this.air.update(dt, this.particles, this.r.iso.focusX, this.r.iso.focusY, this.look.terrain.groundY, this.overFloor, w.rooms.fighting);
    // Motes sink into open chasms (cheap: at most one per frame, from a random open tile).
    if (w.riftTiles.length > 0 && Math.random() < dt * 12) {
      const idx = w.riftTiles[(Math.random() * w.riftTiles.length) | 0].idx;
      const width = w.map.width;
      this.particles.emit((idx % width) + Math.random(), ((idx / width) | 0) + Math.random(), 0.25, 0, 0, -0.6, 0xc8b0ff, 0.9, 0.1, 0, 0.6, 0.5, 1.3);
    }
    for (const a of w.actors) {
      if (!a.alive || a.team !== TEAM_ENEMY) continue;
      if (a.status.time[STATUS_INDEX.burning] > 0 && Math.random() < dt * 8) this.particles.emit(a.x, a.y, 0.8, 0, 0, 1.6, 0xff6a1f, 0.4, 0.22, 0, -2, 2, 2.4);
    }
    const ppm = this.r.height / (ISO.viewHeight / this.r.iso.zoom) * this.r.renderer.getPixelRatio();
    this.particles.setScale(ppm);
    this.particles.update(dt);
  }

  /** The hero's magic taking hold of one tile of the ground, in its world's way. Small: a whole patch can go at once. */
  private calmBurst(x: number, y: number): void {
    const p = this.particles;
    switch (GROUND_ANSWERS[this.world.biome.id]?.look) {
      case 'ash':
        p.burst(x, y, 0.15, 0xff7a2a, { count: 7, speed: 0.7, life: 0.55, size: 0.3, endSize: 0.05, up: 2, gravity: -1.5, drag: 1.6, spread: 0.7 }, 1.8);
        p.burst(x, y, 0.3, 0x6a5a50, { count: 2, speed: 0.4, life: 1.1, size: 0.4, endSize: 0.8, up: 0.9, drag: 1, spread: 0.5 }, 0.12);
        break;
      case 'ice': p.burst(x, y, 0.08, 0xbfeaff, { count: 6, speed: 1.4, life: 0.5, size: 0.12, endSize: 0.02, up: 0.7, gravity: 3, drag: 2, spread: 0.7 }, 1.5); break;
      case 'clot': p.burst(x, y, 0.1, 0xc02a30, { count: 5, speed: 0.6, life: 0.45, size: 0.17, endSize: 0.04, up: 1.2, gravity: 6, drag: 1, spread: 0.7 }, 0.9); break;
      case 'script': p.ring(x, y, 0.08, 0.42, 0xffcf8a, 7, { out: -0.5, up: 0.5, life: 0.5, size: 0.1, endSize: 0.02, drag: 1 }, 1.6); break;
      case 'stones': p.ring(x, y, 0.05, 0.75, 0xb28cff, 7, { out: -1.6, up: 0.1, life: 0.35, size: 0.12, endSize: 0.03, drag: 0 }, 1.4); break;
    }
  }

  /** Light caught in the joints of a wall that hides something: four thin lines standing in it for a breath, then gone. */
  private glimpse(): void {
    const door = this.secret, look = SECRETS[this.world.biome.id];
    if (!door || !look) return;
    const [ox, oy] = OUT_OF[door.dir], high = door.dir === 'n' || door.dir === 'w';
    for (let seam = 0; seam < 4; seam++) for (let k = 0; k < 30; k++) {
      // Up the face of a high wall; of a low one the camera sees the top, so across it.
      const along = seam - 1.5 + (Math.random() - 0.5) * 0.03, t = k / 29, out = high ? 0.56 : 0.5 - t;
      this.particles.emit(door.x + 0.5 + ox * out + Math.abs(oy) * along, door.y + 0.5 + oy * out + Math.abs(ox) * along, high ? 0.06 + 1.3 * t : SEAL_LOW + 0.05, 0, 0, 0, 0xffe9b0, 1.2 + Math.random() * 0.8, 0.09, 0.02, 0, 0, 0.9);
    }
  }

  /** The price leaves the hero and goes over in an arc: seen to be theirs before the shrine does anything with it. */
  private give(dt: number): void {
    const g = this.given, p = this.world.player, from = 1 - g.left / GIVE;
    g.left = Math.max(0, g.left - dt);
    const to = 1 - g.left / GIVE;
    for (let i = 0; i < 7; i++) {
      const k = from + ((to - from) * i) / 7, r = 0.1 * (1 - k);
      this.particles.emit(p.x + (g.x - p.x) * k + (Math.random() - 0.5) * r, p.y + (g.y - p.y) * k + (Math.random() - 0.5) * r, 1 + Math.sin(k * Math.PI) * 0.7 + k * 0.2, 0, 0, 0, 0xff2a55, 0.32 + Math.random() * 0.2, 0.17 - k * 0.05, 0.02, 0.6, 1, 1.8);
    }
  }

  /** What the mechanism lets go of when it answers: motes in the color of the draft behind the wall it opens. */
  private onMechanism(e: SimEvents['mechanism']): void {
    this.mechanism?.on(e);
    const look = SECRETS[this.world.biome.id];
    if (!look || e.act === 'rest') return;
    const post = this.mechanism?.state.def.part === 'post', h = post ? 1.1 : 0.2;
    if (e.act === 'tune' || e.act === 'part') this.particles.burst(e.x, e.y, h, look.draft, { count: e.act === 'part' ? 14 : 8, speed: 1.6, life: 0.7, size: 0.12, drag: 2, up: 1, spread: 1.4 }, look.draftHdr);
    else if (e.act === 'wrong' || e.act === 'fade') this.particles.burst(e.x, e.y, h, look.dust, { count: 10, speed: 1, life: 0.7, size: 0.22, endSize: 0.4, drag: 2.4, gravity: 2, spread: 1.4 }, 0.25);
    else if (e.act === 'solved') { this.threadLeft = MECHANISM_RULES.payoff; this.r.iso.addTrauma(0.1); }
  }

  /** Ready to be used: what leaks from the wall's joints rises from its key as well, which ties the two together. */
  private beckon(dt: number): void {
    const s = this.mechanism!.state, look = SECRETS[this.world.biome.id];
    if (!look || !s.awake || s.done || this.world.rooms.current !== s.room || (this.beckonWait -= dt) > 0) return;
    this.beckonWait = 0.5 / s.parts.length;
    const p = s.parts[Math.floor(Math.random() * s.parts.length)], a = Math.random() * Math.PI * 2, r = s.def.voice === 'glass' ? MECHANISM_RULES.ring : 0.4;
    if (p.on) return;
    this.particles.emit(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, s.def.part === 'post' ? 0.7 : 0.1, 0, 0, 0.45, look.draft, 1.6, 0.11, 0.02, -0.05, 0.3, look.draftHdr * 1.3);
  }

  /** A lit lamp warms the ground round it: one wide, faint mote at a time instead of a light source. */
  private lampGlow(dt: number): void {
    const s = this.mechanism!.state;
    if (s.def.voice !== 'flame' || !s.progress || (this.glowWait -= dt) > 0) return;
    this.glowWait = 0.16;
    for (const p of s.parts) if (p.on) this.particles.emit(p.x, p.y, 1.1, 0, 0, 0, 0xff9a40, 0.6, 2.6, 2.9, 0, 0, 0.16);
  }

  /** The light that runs from the mechanism to the wall it opens, so that nobody has to look for what changed. */
  private thread(dt: number): void {
    const door = this.secret, look = SECRETS[this.world.biome.id];
    if (this.threadLeft <= 0 || !door || !look) return;
    const from = 1 - this.threadLeft / MECHANISM_RULES.payoff;
    this.threadLeft = Math.max(0, this.threadLeft - dt);
    const to = 1 - this.threadLeft / MECHANISM_RULES.payoff;
    for (const p of this.mechanism!.state.parts) {
      const dx = door.x + 0.5 - p.x, dy = door.y + 0.5 - p.y, steps = Math.max(1, Math.ceil((to - from) * Math.hypot(dx, dy) * 13));
      for (let i = 0; i < steps; i++) {
        const k = from + ((to - from) * i) / steps;
        // Drawn like a pulled strand: thick at its head, frayed where it has passed.
        const off = (Math.random() - 0.5) * 0.22, l = Math.hypot(dx, dy);
        this.particles.emit(p.x + dx * k - (dy / l) * off, p.y + dy * k + (dx / l) * off, 0.25 + Math.sin(k * Math.PI) * 0.5 + Math.random() * 0.15, (dx / l) * 0.6, (dy / l) * 0.6, 0.2, look.draft, 0.35 + Math.random() * 0.8, 0.1 + Math.random() * 0.22, 0.02, 0, 1, look.draftHdr * 1.5);
      }
    }
  }

  private readonly wallHits = Array.from({ length: GUST_RULES.wallSpots }, () => ({ x: 0, y: 0 }));

  /** A blast, as the room feels it: what lies loose moves, and the walls it reaches shed dust. */
  /** A moment of the weapon in hand or of a piece worn (data/gearVfx.ts): small, on the ground, never over a warning. */
  /** Bits thrown where a weapon met a foe: each kind in its own way (data/gearVfx.ts). */
  private strikeMet(e: SimEvents['strikeHit']): void {
    if (!e.weapon) return;
    const I = STRIKE_IMPACTS[e.weapon], P = this.particles, it = this.world.run.worn.weapon;
    const color = e.element ? inkOf(e.element) : it ? getGear(it.def).color : 0xffffff, hdr = I.hdr > 1 ? hdrFor(color, I.hdr) : I.hdr;
    const n = Math.max(1, Math.round(I.count * (e.heavy ? IMPACT_MORE.heavy : e.ender ? IMPACT_MORE.ender : 1) * P.density));
    for (let i = 0; i < n; i++) {
      const way = e.angle + (I.across ? (i & 1 ? 1 : -1) * Math.PI / 2 : 0) + (Math.random() - 0.5) * 2 * I.spread, v = I.speed * (0.5 + Math.random() * 0.7);
      P.emit(e.x - Math.cos(e.angle) * e.body * 0.6, e.y - Math.sin(e.angle) * e.body * 0.6, 0.7 + Math.random() * 0.4, Math.cos(way) * v, Math.sin(way) * v, I.fall > 6 ? 2 + Math.random() * 2.5 : Math.random() * 0.8,
        color, I.life * (0.7 + Math.random() * 0.6), I.size, 0.02, I.fall, 2.5, hdr, I.hdr > 1 ? undefined : SHAPE.shard);
    }
  }

  /** The axe comes down on the ground: the floor's own dust and stone jump. */
  private slam(x: number, y: number, reach: number, heavy: boolean): void {
    const { dust } = doorLook(this.world.biome.id), n = heavy ? 9 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, d = reach * (0.25 + 0.5 * Math.random());
      this.crumble(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.25, dust, 2);
    }
    this.blow(x, y, reach);
    this.feedback(heavy ? 'axeHeavy' : 'axeSlam', 0, 0);
  }

  /** What a weapon let go bursts, or a circle is written that will. */
  private blowBurst(e: SimEvents['blowBurst']): void {
    const w = this.world, it = w.run.worn.weapon, color = e.element ? inkOf(e.element) : it ? getGear(it.def).color : RUNE_COLOR, hdr = hdrFor(color, 1.5);
    if (e.kind === 'written') {
      this.fx.hexMark(e.x, e.y, e.radius, color, hdr, w.run.moves?.heavy.delay ?? 0.45, 'glyph');
      this.particles.ring(e.x, e.y, 0.1, e.radius, color, 14, { out: -2, up: 0.5, life: 0.4, size: 0.12, drag: 0.4, tangent: 1.6 }, hdr);
      return;
    }
    if (e.kind === 'wave') {
      this.fx.shockwave(e.x, e.y, e.radius, color, false, false, false, 1.2);
      this.slam(e.x, e.y, e.radius, true);
      return;
    }
    if (!this.blasts.burst(w, e.x, e.y, e.radius, e.element)) this.fx.shockwave(e.x, e.y, e.radius, color, false, false, false, hdr);
    if (e.kind === 'read') this.particles.ring(e.x, e.y, 0.9, 0.3, color, 7, { out: 1.6, up: 2.2, life: 0.45, size: 0.15, drag: 1.6, tangent: 1.4 }, hdr);
  }

  private gearMoment(kind: GearEventKind, x: number, y: number, value: number): void {
    const look = GEAR_MOMENTS[kind], P = this.particles;
    if (look.ring) this.fx.shockwave(x, y, kind === 'released' || kind === 'riftClose' || kind === 'lastBreath' ? value : look.ring, look.color, false, false, false, look.hdr);
    if (look.sign) this.fx.hexMark(x, y, look.sign === 'area' ? value : 0.9, look.color, look.hdr, look.life, 'glyph');
    if (look.inward) P.ring(x, y, 0.25, look.sign === 'area' ? value : 1.3, look.color, look.motes, { out: -look.inward, up: 0.4, life: look.life, size: 0.14, drag: 0.4, tangent: 1.2 }, look.hdr);
    else if (look.motes) P.ring(x, y, 0.4, 0.45, look.color, look.motes, { out: 1.1, up: 1.7, life: look.life, size: 0.14, drag: 1.4, tangent: 0.8 }, look.hdr);
  }

  /** A piece is put on or put in the pack: threads of its rarity close around the hero, more of them the rarer it is. */
  private gearOn(x: number, y: number, rarity: Rarity): void {
    const tier = RARITIES.indexOf(rarity), c = RARITY_HEX[rarity], P = this.particles;
    P.ring(x, y, 0.15, 1.2, c, 10 + tier * 5, { out: -1.9, up: 1.6, life: 0.55, size: 0.13, drag: 0.6, tangent: 2.2 }, hdrFor(c, 1.6));
    if (tier >= 2) this.fx.hexMark(x, y, 0.8 + tier * 0.12, c, 1.3, 0.5, 'glyph');
    if (tier >= 4) this.fx.flashLight(x, y, c, 0.8);
  }

  private blow(x: number, y: number, radius: number): void {
    if (!this.level.gusts.blow(x, y, radius)) return;
    const { dust } = doorLook(this.world.biome.id), n = wallSpots(this.world.map, x, y, radius, this.wallHits);
    for (let i = 0; i < n; i++) this.crumble(this.wallHits[i].x, this.wallHits[i].y, 1.2, dust, 3);
  }

  /** Bits of a world's stone (or bark, or paper) and the dust they come in: matter, so it never glows. */
  private crumble(x: number, y: number, h: number, color: number, bits: number): void {
    const P = this.particles, off = () => Math.random() - 0.5;
    P.emit(x + off() * 0.4, y + off() * 0.4, h * 0.7, off() * 0.8, off() * 0.8, h > 1 ? -0.5 : 0.4, color, 0.55 + Math.random() * 0.3, 0.4, 0.85, 0, 2.5, 0.55, SHAPE.smoke);
    for (let i = 0; i < Math.round(bits * P.density); i++) P.emit(x + off() * 0.7, y + off() * 0.7, h + off() * 0.3, off() * 2, off() * 2, Math.random() * 1.6, color, 0.5 + Math.random() * 0.25, 0.13, 0.1, 9, 0.6, 0.8, SHAPE.shard);
  }

  /** What a fight door knocks loose at its foot, only where someone can see it. */
  private doorDust(room: number, closing: boolean): void {
    const w = this.world, { dust } = doorLook(w.biome.id);
    for (const door of w.floor.rooms[room].doors) {
      if (door.secret) continue;
      for (const t of door.tiles) {
        if (Math.hypot(t.x + 0.5 - w.player.x, t.y + 0.5 - w.player.y) > 14) continue;
        this.crumble(t.x + 0.5, t.y + 0.5, 0.15, dust, closing ? 3 : 1);
      }
    }
  }

  /** Cold dust from the joints of a standing secret wall when it is quiet, and dust on the edge of the wave behind a broken one. */
  private breatheSecret(dt: number): void {
    const w = this.world, look = SECRETS[w.biome.id], door = this.secret, R = SECRET_RULES;
    if (!look || !door) return;
    const edge = this.level.waveEdge();
    if (edge >= 0) {
      const x = (edge % w.map.width) + Math.random(), y = ((edge / w.map.width) | 0) + Math.random();
      this.particles.emit(x, y, 0.15, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, 0.7, look.dust, 0.9, 0.35, 0.9, 0.4, 1.6, 0.16);
      return;
    }
    if (w.map.get(door.x, door.y) !== Tile.SecretWall) return;
    const cur = w.rooms.current;
    if (cur >= 0 && w.rooms.state[cur].phase === 'active') return;
    if (Math.hypot(door.x + 0.5 - w.player.x, door.y + 0.5 - w.player.y) > R.draftReach) return;
    this.draftWait -= dt;
    if (this.draftWait > 0) return;
    this.draftWait = R.draftEvery * (0.7 + Math.random() * 0.6);
    // Out of the wall, into the room, low and slow.
    const [ox, oy] = OUT_OF[door.dir], along = (Math.random() - 0.5) * 2.4;
    this.particles.emit(door.x + 0.5 + ox * 0.62 + Math.abs(oy) * along, door.y + 0.5 + oy * 0.62 + Math.abs(ox) * along, 0.15 + Math.random() * 0.5, ox * 0.7, oy * 0.7, 0.12, look.draft, 2.2, 0.1, 0.03, -0.03, 0.5, look.draftHdr);
  }

  private currentMood(): RoomMood {
    const w = this.world;
    const idx = w.rooms.current;
    let bossPhase = 0;
    for (const a of w.actors) if (a.alive && a.def?.archetype === 'boss') bossPhase = a.phase;
    return roomMood({
      roomType: idx >= 0 ? w.floor.rooms[idx].type : null,
      roomPhase: idx >= 0 ? w.rooms.state[idx].phase : null,
      bossPhase,
      clearedTimer: this.clearedTimer,
    });
  }

  /**
   * Takes the view's objects out of the scene without releasing anything. The next floor's view is built after
   * this and before `dispose`: its shader prewarm then sees only its own lights (the light count is part of a
   * program's key), and the programs both views share are still held, so three.js keeps them (KZS-032).
   */
  detach(): void {
    for (const u of this.subs) u();
    this.subs.length = 0;
    this.r.scene.remove(this.level.group, this.entities.group, this.fx.group, this.loot.group, this.blasts.group, this.threats.group, ...(this.stage ? [this.stage.group] : []), this.bolts.group, this.strands.group, this.strikes.mesh, this.fields.group, this.telegraphs.group, this.waves.group, this.particles.points, this.traits.group, this.rootPatches.group, this.leavings.group, this.props.group);
    if (this.hearth) this.r.scene.remove(this.hearth.group);
    if (this.mechanism) this.r.scene.remove(this.mechanism.group);
  }

  dispose(): void {
    this.detach();
    EntityView.disposeSamples(this.shaderSamples);
    for (const o of this.fxSamples) {
      const m = o as THREE.Mesh;
      if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose();
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.waves.dispose();
    this.traits.dispose();
    this.rootPatches.dispose();
    this.leavings.dispose();
    this.props.dispose();
    this.hearth?.dispose();
    this.mechanism?.dispose();
    this.level.dispose();
    this.entities.dispose();
    this.fx.dispose();
    this.loot.dispose();
    this.blasts.dispose();
    this.threats.dispose();
    this.stage?.dispose();
    this.bolts.dispose();
    this.strands.dispose();
    this.strikes.dispose();
    this.fields.dispose();
    this.telegraphs.dispose();
    this.particles.dispose();
    this.numbers.clear();
  }
}
