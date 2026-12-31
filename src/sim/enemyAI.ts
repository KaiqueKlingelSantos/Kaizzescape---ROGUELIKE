import { QueryBuffer } from '../core/spatialHash';
import { BOSS_RULES, COMBAT, ENEMY_RULES } from '../data/balance';
import { SHELTERED_KINDS, type AttackDef, type EnemyDef } from '../data/enemies';
import { applyDamage, canAct, hasStatus, inFront, inflictStatus, makePacket, speedFactor } from '../combat/damage';
import { ELEMENTS } from '../data/elements';
import { addBubble, drawGlyphs, segmentDistance, startRingWaves, tracePrism } from './arena';
import { footnote, raisePage, rulePage, schoolDue, strikeOut, warnCorrection } from './library';
import { beginGrasp, beginOrder, courtMay, courtReady, landGrasp, landOrder, runFitting } from './decrees';
import { beginPassage, beginPatch, beginStitch, cutPatch, pullStitch, seamReady } from './seams';
import { beginSteps, beginWeapon, foresee, habitReady, handsTime, keptRange, landWeapon, raiseHands, runSteps, stepsTime } from './habits';
import { landCut, landSever, onArchivistRead, onEchoCast, planRootwall, raiseRootwall, recordMark, severAvailable, startEchoReplay, startReel, startSever } from './bossRules';
import { explode } from './deliveries';
import { damageMulOf, imposedElement, isFleeing, playerHeld, ruleState, spendCharges, startLatch, stealEchoes } from './enemyRules';
import { cued, isTwin, landSurge, lightWax, mayAct, raiseChannel, raiseScreens, raiseWall, togetherReady, warnChannel, warnSurge, warnVigil } from './twins';
import { driftActor, canReach, hasLineOfSight, moveActor, slideAlongWalls, touchesStrip } from './motion';
import { hitPropsArc, hitPropsCircle, hitPropsSegment, shatterPropsAround } from './props';
import { DMG_NO_STATUS, TEAM_ENEMY, type Actor, type AIState } from './types';
import { onTraitBlow } from './eliteTraits';
import type { World } from './world';
import { breakHush, dragBell, phraseTime, planHush, planPhrase, startPhrase, startResonance } from './bellAttacks';
import { answer, nextWatch, packHeld, partMaze, startRain, surround, throwCrescents, warnRain } from './duel';
import { startLanterns, startRootHunt } from './rootAttacks';
import { bannerWanted, plantBanner, plantSpore, rootRow, wetFloor } from './leavings';
import { liftVeil, onPackBlow, onTacticWindup, standStep, tacticMay } from './tactics';
import { length } from '../core/math';

/**
 * Enemy brains: a finite state machine (spawning → chase → windup → active → recover, with stagger
 * and boss transitions) driven by data-defined attack timelines. Fairness rules: every damaging
 * attack is telegraphed, attack tokens cap simultaneous attackers, and spawns have a grace period.
 */
const tmp = { x: 0, y: 0 };
/** Covers tick rounding so a cast's cage stays open until beginRecover shuts it (two ticks at 60 Hz, plus margin). */
const CAGE_SLACK = 0.05;

export function releaseToken(world: World, a: Actor): void {
  const ai = a.ai;
  if (!ai || !ai.tokenHeld || !ai.attack) return;
  if (ai.attack.token === 'melee') world.tokens.melee = Math.max(0, world.tokens.melee - 1);
  else if (ai.attack.token === 'ranged') world.tokens.ranged = Math.max(0, world.tokens.ranged - 1);
  ai.tokenHeld = false;
}

function tryAcquireToken(world: World, atk: AttackDef): boolean {
  if (atk.token === 'melee') {
    if (world.tokens.melee >= COMBAT.enemyMeleeTokens) return false;
    world.tokens.melee++;
  } else if (atk.token === 'ranged') {
    if (world.tokens.ranged >= COMBAT.enemyRangedTokens) return false;
    world.tokens.ranged++;
  }
  return true;
}

export function updateEnemies(world: World, dt: number): void {
  const p = world.player;
  world.flow.update(p.x, p.y);
  for (let i = 0; i < world.actors.length; i++) {
    const a = world.actors[i];
    if (!a.alive || a.team !== TEAM_ENEMY || !a.ai) continue;
    updateEnemy(world, a, a.ai, dt);
  }
}

// Scratch buffers reused every tick (the simulation must not allocate per tick in combat).
const OPTIONS: AttackDef[] = [];
const WEIGHTS: number[] = [];
const NEIGHBOURS = new QueryBuffer<Actor>();

/** Attack cooldowns are stored as the world time at which the attack is ready again. */
export function setCooldown(world: World, ai: AIState, attackId: string, seconds: number): void {
  ai.cooldowns.set(attackId, world.time + seconds);
}

function cooldownReady(world: World, ai: AIState, attackId: string): boolean {
  return (ai.cooldowns.get(attackId) ?? 0) <= world.time;
}

function meleeOnly(def: EnemyDef): boolean {
  for (let i = 0; i < def.attacks.length; i++) if (def.attacks[i].token !== 'melee') return false;
  return true;
}

/** Longest range of an attack that walls stop (0 without one). */
function closeRange(def: EnemyDef): number {
  let r = 0;
  for (let i = 0; i < def.attacks.length; i++) if (SHELTERED_KINDS.has(def.attacks[i].kind)) r = Math.max(r, def.attacks[i].maxRange);
  return r;
}

function isBoss(a: Actor): boolean {
  return a.def?.archetype === 'boss';
}

function updateEnemy(world: World, a: Actor, ai: AIState, dt: number): void {
  if (a.flash > 0) a.flash -= dt;
  if (a.coreExposed > 0) {
    a.coreExposed -= dt;
    if (a.coreExposed <= 0) world.events.emit('bossCore', { exposed: false });
  }

  if (a.rally > 0) a.rally -= dt;
  if (ai.veil > dt) ai.veil -= dt;
  else liftVeil(world, a, ai);
  if (ai.state === 'dormant') return; // snuffed Wax Twin: bossRules owns its timer
  if (ai.state === 'latched') return; // gargoyle riding the player: enemyRules owns it
  if (ai.state === 'dash' || ai.state === 'hesitate') return; // Your Echo's dash and hesitation: bossRules owns them

  if (ai.state === 'spawning' || ai.state === 'transition') {
    ai.timer -= dt;
    if (ai.timer <= 0) {
      if (ai.state === 'spawning') for (const atk of a.def!.attacks) setCooldown(world, ai, atk.id, 0.5 + world.rngAi.next() * 0.9);
      ai.state = 'chase';
    }
    return;
  }

  if (!canAct(a)) {
    if (ai.state === 'windup' || ai.state === 'active') cancelAttack(world, a, ai);
    applyExternalMotion(world, a, dt);
    return;
  }

  switch (ai.state) {
    case 'stagger':
      ai.timer -= dt;
      if (ai.timer <= 0) ai.state = 'chase';
      a.vx *= 0.8;
      a.vy *= 0.8;
      break;
    case 'chase':
      think(world, a, ai, dt);
      if (ai.state === 'chase') locomotion(world, a, ai, dt);
      break;
    case 'windup':
      ai.timer -= dt;
      a.vx *= 0.7;
      a.vy *= 0.7;
      if (ai.attack?.kind === 'implode') implodePull(world, a, dt);
      if (ai.timer <= 0) beginActive(world, a, ai);
      break;
    case 'active':
      updateActive(world, a, ai, dt);
      break;
    case 'recover':
      ai.timer -= dt;
      a.vx *= 0.75;
      a.vy *= 0.75;
      if (ai.timer > 0) break;
      // A chained attack (Hemora's lunges) goes straight into its next link.
      if (ai.chainLeft > 0 && ai.attack && a.alive && !lost(world, a, ai)) {
        ai.chainLeft--;
        startWindup(world, a, ai, ai.attack, true);
      } else if (a.rule && a.rule.watch > 0 && !lost(world, a, ai)) {
        startWindup(world, a, ai, nextWatch(world, a), true);
      } else {
        ai.state = 'chase';
        // Thornveil uprooted strides before its next attack (the brain only picks attacks; locomotion keeps running).
        const up = a.def?.boss?.uproot;
        if (up && a.phase >= up.phase) ai.brainTimer = Math.max(ai.brainTimer, up.stride);
      }
      break;
    default:
      break;
  }
  applyExternalMotion(world, a, dt);
}

function applyExternalMotion(world: World, a: Actor, dt: number): void {
  const flying = !!a.def?.flying;
  driftActor(world.map, a, dt, flying);
  const decay = Math.exp(-9 * dt);
  a.kx *= decay;
  a.ky *= decay;
}

/** Cancels the telegraphs of the current attack: its main one and any extra segments (a prism beam's). */
export function cancelTelegraphs(world: World, ai: AIState): void {
  world.events.emit('telegraphCancel', { id: ai.telegraphId });
  for (let k = 1; k <= ai.extraTelegraphs; k++) world.events.emit('telegraphCancel', { id: ai.telegraphId + k });
  ai.extraTelegraphs = 0;
}

/** True when `atk` is the grimoire whose turn it is (the Archivist reads the pages still in the book in data order). */
function grimoireTurn(a: Actor, atk: AttackDef): boolean {
  const turn = schoolDue(a);
  let k = 0;
  for (const x of a.def!.attacks) {
    if (!x.grimoire) continue;
    if (k === turn) return x === atk;
    k++;
  }
  return false;
}

function cancelAttack(world: World, a: Actor, ai: AIState): void {
  // A stun or freeze during a Mend's windup interrupts it like a stagger (full cooldown, then a short stagger).
  if (ai.state === 'windup' && ai.attack?.kind === 'mend') {
    interruptMend(world, a);
    return;
  }
  cancelTelegraphs(world, ai);
  releaseToken(world, a);
  if (ai.attack) setCooldown(world, ai, ai.attack.id, ai.attack.cooldown * 0.5);
  ai.state = 'chase';
  ai.attack = null;
  ai.chainLeft = 0;
}

/** Lady Hemora has had no way straight to the player for a while: she goes looking instead of fighting the wall between them. */
function lost(world: World, a: Actor, ai: AIState): boolean {
  if (a.def!.boss?.rules !== 'hemora') return false;
  if (canReach(world.map, a.x, a.y, world.player)) ai.hiddenSince = -1;
  else if (ai.hiddenSince < 0) ai.hiddenSince = world.time;
  return ai.hiddenSince >= 0 && world.time - ai.hiddenSince > BOSS_RULES.hemora.seek;
}

function think(world: World, a: Actor, ai: AIState, dt: number): void {
  ai.brainTimer -= dt;
  if (ai.brainTimer > 0) return;
  ai.brainTimer = 0.1 + world.rngAi.next() * 0.06;
  const p = world.player;
  if (!p.alive || isFleeing(a) || packHeld(world, a)) return;
  if (a.rule) { a.rule.watch = 0; a.rule.counter = false; }
  const d = length(p.x - a.x, p.y - a.y);
  const def = a.def!;
  const reached = canReach(world.map, a.x, a.y, p);
  if (reached) ai.hiddenSince = -1;
  else if (ai.hiddenSince < 0) ai.hiddenSince = world.time;
  const waited = !reached && def.archetype !== 'boss' && def.archetype !== 'support' && world.time - ai.hiddenSince > ENEMY_RULES.patience;
  const seeking = lost(world, a, ai);
  ai.walled = waited || seeking || (!reached && d <= closeRange(def) + 1);
  if (!courtMay(world, a)) return;
  if (def.tactic && !tacticMay(world, a, ai, reached)) return;
  const twin = isTwin(a);
  if (twin) {
    if (!mayAct(world, a)) return;
    const jet = cued(world, a, d, hasLineOfSight(world.map, a.x, a.y, p.x, p.y));
    if (jet) {
      a.rule!.cueUntil = -1;
      startWindup(world, a, ai, jet);
      return;
    }
  }
  // A shield-bearer turns slowly and only attacks what stands in front of its shield.
  if (def.guard && !inFront(a, p.x, p.y, def.guard.arcDeg)) return;
  // Fixed scratch arrays indexed by an explicit count (no `length = 0`, which drops V8's backing store).
  let n = 0;
  for (const atk of def.attacks) {
    if (!cooldownReady(world, ai, atk.id)) continue;
    if (d < atk.minRange || d > atk.maxRange) continue;
    if (atk.phases && !atk.phases.includes(a.phase)) continue;
    if (atk.kind === 'summon' && a.summonCount >= (atk.summonCap ?? (isBoss(a) ? 6 : 4))) continue;
    if (seeking && atk.kind !== 'summon') continue;
    if (atk.kind === 'summon' && def.swarmBound && ruleState(a).belly < 1) continue;
    if (atk.kind === 'plant' && !bannerWanted(world, a)) continue;
    if (atk.grimoire && !grimoireTurn(a, atk)) continue;
    if (atk.mimic && (a.rule?.mimic ?? null) !== atk.mimic) continue;
    if (atk.kind === 'sever' && !severAvailable(world)) continue;
    if (a.rule?.echo && !habitReady(world, a, atk, d)) continue;
    if (!seamReady(world, a, atk) || !courtReady(world, a, atk)) continue;
    if (twin && (atk.kind === 'channel' || atk.kind === 'vigil') && !togetherReady(world, a)) continue;
    if (atk.kind === 'mend' && !mendWanted(world, a, atk.radius)) continue;
    if (!reached && SHELTERED_KINDS.has(atk.kind)) continue;
    if ((atk.kind === 'volley' || atk.kind === 'lunge' || atk.kind === 'dive' || atk.kind === 'beamSweep' || atk.kind === 'charge' || atk.kind === 'prism' || atk.kind === 'bubble' || atk.kind === 'fitting') && !hasLineOfSight(world.map, a.x, a.y, p.x, p.y)) continue;
    OPTIONS[n] = atk;
    WEIGHTS[n] = atk.weight * (d > COMBAT.bossFar ? atk.far ?? 1 : d < COMBAT.bossNear ? atk.near ?? 1 : 1);
    n++;
  }
  if (n === 0) return;
  // A boss with another blow ready seldom repeats its last one (the Wax Twins' fire and the Echo's copies included).
  if (n > 1 && isBoss(a)) for (let i = 0; i < n; i++) if (OPTIONS[i].id === ai.last) WEIGHTS[i] *= COMBAT.bossRepeat;
  const atk = OPTIONS[world.rngAi.weightedIndex(WEIGHTS, n)];
  if (!tryAcquireToken(world, atk)) return;
  ai.tokenHeld = atk.token !== 'none';
  startWindup(world, a, ai, atk);
}

function startWindup(world: World, a: Actor, ai: AIState, atk: AttackDef, continuing = false): void {
  const p = world.player;
  if (!continuing) ai.chainLeft = (atk.chain ?? 1) - 1;
  ai.attack = atk;
  ai.last = atk.id;
  if (a.def!.tactic) onTacticWindup(world, a, ai);
  // Your Echo sets the copied element before any strike or packet of this cast is made.
  if (atk.mimic && a.def?.boss?.rules === 'echo') onEchoCast(world, a);
  else if (a.rule?.echo) a.rule.echo.element = null;
  ai.state = 'windup';
  ai.hitDone = false;
  ai.extraTelegraphs = 0;
  const phaseSpeed = isBoss(a) && a.phase >= 3 ? 0.85 : 1;
  const telegraph = Math.max(atk.telegraph * phaseSpeed, Math.min(atk.telegraph, isBoss(a) ? COMBAT.bossMinTelegraph : 0));
  ai.timer = telegraph * (hasStatus(a, 'exposed') ? 1.25 : 1);
  // Thornveil's cage opens for the whole cast: windup and active time (beginRecover shuts it).
  if (atk.cageOpen && isBoss(a)) {
    a.coreExposed = Math.max(a.coreExposed, ai.timer + atk.active + CAGE_SLACK);
    world.events.emit('bossCore', { exposed: true });
  }
  // Intentional aim error for ranged attacks: never perfect.
  const err = atk.kind === 'volley' ? (world.rngAi.next() - 0.5) * 0.12 : 0;
  tmp.x = p.x;
  tmp.y = p.y;
  if (a.rule?.echo && (atk.kind === 'volley' || atk.kind === 'weapon' || atk.kind === 'glyph')) {
    foresee(world, a, ai.timer + (atk.kind === 'volley' ? length(p.x - a.x, p.y - a.y) / atk.projectile!.speed : 0), tmp);
  }
  ai.aimX = tmp.x;
  ai.aimY = tmp.y;
  const ang = Math.atan2(ai.aimY - a.y, ai.aimX - a.x) + err;
  ai.dirX = Math.cos(ang);
  ai.dirY = Math.sin(ang);
  a.facing = ang;
  ai.telegraphId = world.nextId();
  const base = { id: ai.telegraphId, x: a.x, y: a.y, angle: ang, duration: ai.timer, actorId: a.id, width: 0, arcDeg: 0, radius: 0, sheltered: SHELTERED_KINDS.has(atk.kind) };
  switch (atk.kind) {
    case 'swipe':
      if (atk.sweeps) ai.sweep = world.rngAi.next() < 0.5 ? -1 : 1;
      world.events.emit('telegraph', { ...base, kind: 'cone', radius: atk.radius, arcDeg: atk.arcDeg, sweep: atk.sweeps ? ai.sweep : undefined });
      break;
    case 'summon':
      world.events.emit('telegraph', { ...base, kind: 'ring', radius: a.radius + 0.7 });
      if (atk.shown) ai.extraTelegraphs = showPlaces(world, a, atk, ai.timer);
      break;
    case 'lunge':
    case 'dive': world.events.emit('telegraph', { ...base, kind: 'line', radius: atk.radius, width: a.radius * 2.2 }); break;
    case 'fitting':
    case 'charge': {
      // The whole path is shown: the charge runs to the first wall (or its max length) and stops there.
      ai.reach = Math.max(0.5, rayReach(world, a.x, a.y, ang, atk.radius + a.radius) - a.radius - 0.1);
      world.events.emit('telegraph', { ...base, kind: 'line', radius: ai.reach + a.radius, width: a.radius * 2.2 });
      break;
    }
    case 'slam':
    case 'explode': world.events.emit('telegraph', { ...base, kind: 'circle', radius: atk.radius }); break;
    case 'vineSweep':
    case 'beamSweep':
      ai.sweep = atk.kind === 'vineSweep' && world.rngAi.next() < 0.5 ? -1 : 1;
      world.events.emit('telegraph', { ...base, kind: 'cone', radius: atk.radius, arcDeg: atk.arcDeg, actorId: 0, sweep: ai.sweep });
      break;
    case 'bellThrow':
    case 'bough':
      // It falls from him through where the player stood, up to its length or the first wall.
      ai.reach = rayReach(world, a.x, a.y, ang, atk.radius);
      world.events.emit('telegraph', { ...base, actorId: 0, kind: 'line', radius: ai.reach, width: atk.width! });
      break;
    case 'lanterns':
      world.events.emit('telegraph', { ...base, kind: 'ring', radius: a.radius + 0.8 });
      startLanterns(world, a, atk, ai.timer);
      break;
    case 'rootSlam':
      scheduleRootSlams(world, a, atk, ai.timer);
      world.events.emit('telegraph', { ...base, kind: 'ring', radius: a.radius + 0.8 });
      break;
    case 'prism': {
      // Every segment of the reflected path is telegraphed; the ids follow `telegraphId` so a cancel finds them.
      const st = ruleState(a);
      const n = tracePrism(world, a.x, a.y, ang, atk.radius, atk.bounces ?? 0, st.path);
      st.pathCount = n;
      for (let k = 0; k < n; k++) {
        const x0 = st.path[k * 4];
        const y0 = st.path[k * 4 + 1];
        const x1 = st.path[k * 4 + 2];
        const y1 = st.path[k * 4 + 3];
        world.events.emit('telegraph', {
          ...base, id: k === 0 ? ai.telegraphId : world.nextId(), actorId: 0, kind: 'line', x: x0, y: y0,
          angle: Math.atan2(y1 - y0, x1 - x0), radius: length(x1 - x0, y1 - y0), width: ENEMY_RULES.prism.width,
        });
      }
      ai.extraTelegraphs = n - 1;
      break;
    }
    case 'ringWave': {
      const toll = a.def?.boss?.rules === 'morvane' ? { gaps: planPhrase(world, a, atk), gapHalf: (atk.wave!.gapDeg * Math.PI) / 360 } : null;
      world.events.emit('telegraph', { ...base, kind: 'ring', radius: a.radius + (toll ? 1.6 : 1.1), ...toll });
      break;
    }
    case 'guard': {
      // Two signs: the guard going up, then the time it is held (its end is her opening).
      world.nextId();
      ai.extraTelegraphs = 1;
      world.events.emit('telegraph', { ...base, kind: 'ring', radius: a.radius + 0.9, hold: true });
      break;
    }
    case 'bloodRain': warnRain(world, a, ai.telegraphId, ai.timer); break;
    case 'crescents':
    case 'watches': world.events.emit('telegraph', { ...base, kind: 'ring', radius: a.radius + 0.7 }); break;
    case 'resonance':
      startResonance(world, a, atk, ai.timer);
      world.events.emit('telegraph', { ...base, kind: 'ring', radius: a.radius + 0.8 });
      break;
    case 'hush': {
      // Everything the wave will reach but the opening.
      const gap = planHush(world, a), open = atk.wave!.gapDeg;
      world.events.emit('telegraph', { ...base, actorId: 0, kind: 'cone', radius: atk.wave!.maxRadius, angle: gap + Math.PI, arcDeg: 360 - open, wide: true });
      break;
    }
    case 'implode':
      // The filling circle is the burst; the ring right after it marks the pull.
      world.events.emit('telegraph', { ...base, kind: 'circle', radius: atk.radius });
      world.events.emit('telegraph', { ...base, id: world.nextId(), kind: 'ring', radius: ENEMY_RULES.implode.pullRadius });
      ai.extraTelegraphs = 1;
      break;
    case 'bubble': world.events.emit('telegraph', { ...base, actorId: 0, kind: 'circle', x: p.x, y: p.y, radius: atk.radius }); break;
    // The Sovereign's reel: a ring around the throne (fixed, not on the Crown) for the pull radius.
    case 'reel': world.events.emit('telegraph', { ...base, actorId: 0, kind: 'ring', x: world.heart.x, y: world.heart.y, radius: atk.radius }); break;
    case 'cut': {
      // The cut runs from the Unraveler through the player's position up to its length or the first wall; the second of two,
      // and from phase 2 on the single one, is measured: it goes where the player will be if they keep running.
      if (continuing || (!atk.chain && a.phase >= BOSS_RULES.unraveler.measures)) {
        a.facing = base.angle = Math.atan2(p.y + p.vy * ai.timer - a.y, p.x + p.vx * ai.timer - a.x);
        ai.dirX = Math.cos(a.facing);
        ai.dirY = Math.sin(a.facing);
      }
      ai.reach = rayReach(world, a.x, a.y, base.angle, atk.radius);
      world.events.emit('telegraph', { ...base, actorId: 0, kind: 'line', radius: ai.reach, width: BOSS_RULES.unraveler.cutWidth });
      break;
    }
    case 'weapon': beginWeapon(world, a, ai); break;
    case 'steps': ai.extraTelegraphs = beginSteps(world, a, ai); break;
    case 'hands': raiseHands(world, a, ai); break;
    case 'order': beginOrder(world, a, ai); break;
    case 'grasp': ai.extraTelegraphs = beginGrasp(world, a, ai); break;
    case 'seam': beginPassage(world, a, ai); break;
    case 'patch': ai.extraTelegraphs = beginPatch(world, a, ai); break;
    case 'stitch': ai.extraTelegraphs = beginStitch(world, a, ai); break;
    case 'sever':
      world.events.emit('telegraph', { ...base, kind: 'ring', radius: a.radius + 1.2 });
      startSever(world, a);
      break;
    case 'mend': {
      // A support telegraph: the heal ring, drawn in the stag's lantern green (never a threat color).
      const st = ruleState(a);
      st.mendDamage = 0;
      st.mendId = ai.telegraphId;
      world.events.emit('telegraph', { ...base, kind: 'ring', radius: atk.radius, support: true });
      world.events.emit('mend', { actorId: a.id, x: a.x, y: a.y, state: 'start', count: 0, radius: atk.radius });
      break;
    }
    case 'rootwall': {
      // One line telegraph per run of wall tiles, so the gap shows; ids follow `telegraphId` for cancels.
      const n = planRootwall(world, a, ai.telegraphId, ai.timer);
      if (n === 0) world.events.emit('telegraph', { ...base, kind: 'ring', radius: a.radius + 0.7 });
      ai.extraTelegraphs = Math.max(0, n - 1);
      break;
    }
    case 'wall': {
      // The wall rises across the player's position, perpendicular to the twin's line of sight.
      const len = BOSS_RULES.waxTwins.wallLength;
      const perp = ang + Math.PI / 2;
      world.events.emit('telegraph', { ...base, actorId: 0, kind: 'line', x: p.x - Math.cos(perp) * len / 2, y: p.y - Math.sin(perp) * len / 2, angle: perp, radius: len, width: 1 });
      break;
    }
    case 'correction': warnCorrection(world, a, ai, atk, base); break;
    case 'pageTurn': raisePage(world, a, ai, base); break;
    case 'channel': warnChannel(world, a, ai, base); break;
    case 'surge': warnSurge(world, a, ai, atk, base); break;
    case 'vigil':
      ai.sweep = world.rngAi.next() < 0.5 ? -1 : 1;
      warnVigil(world, a, ai, atk, base);
      break;
    default: world.events.emit('telegraph', { ...base, kind: 'ring', radius: a.radius + 0.7 }); break;
  }
  if (atk.grimoire) onArchivistRead(world, a, atk);
  world.events.emit('enemyAttack', { actorId: a.id, kind: atk.kind, x: a.x, y: a.y });
}

function scheduleRootSlams(world: World, a: Actor, atk: AttackDef, telegraph: number): void {
  const repeats = atk.repeats ?? 1;
  const phase = a.phase;
  const strike = () => {
    if (!a.alive || a.phase !== phase) return; // a phase change cancels the rest of the attack
    const p = world.player;
    const id = world.nextId();
    const imposed = imposedElement(a);
    const element = imposed !== undefined ? imposed : atk.strikeElement === undefined ? 'nature' : atk.strikeElement;
    world.strikes.push({
      id, x: p.x, y: p.y, radius: atk.radius, timer: telegraph, damage: atk.damage * damageMulOf(a), team: TEAM_ENEMY, element, telegraphId: id, by: a.def!.id, attack: atk.id,
      flags: imposed !== undefined ? DMG_NO_STATUS : 0,
    });
    world.events.emit('telegraph', { id, kind: 'circle', x: p.x, y: p.y, radius: atk.radius, angle: 0, arcDeg: 360, width: 0, duration: telegraph, actorId: 0 });
    if (atk.echo) recordMark(a, 'strike', p.x, p.y, atk.radius);
  };
  strike();
  for (let k = 1; k < repeats; k++) world.addTimer(k * 0.5, strike);
}

function enemyPacket(a: Actor, atk: AttackDef, x = a.x, y = a.y) {
  // A Wandering Glyph's adopted element and Your Echo's copied one: damage type and color only, no status on the player.
  const imposed = imposedElement(a);
  const element = imposed !== undefined ? imposed : atk.projectile?.element ?? (atk.kind === 'rootSlam' ? null : atk.strikeElement) ?? null;
  return makePacket({
    by: a.def!.id, attack: atk.id, amount: atk.damage * damageMulOf(a), sourceTeam: TEAM_ENEMY, elements: element ? [element] : [], sourceX: x, sourceY: y,
    knockback: atk.knockback ?? (atk.kind === 'charge' ? 10 : 5), flags: imposed !== undefined ? DMG_NO_STATUS : 0,
  });
}

function hitPlayerIfInCone(world: World, a: Actor, atk: AttackDef): void {
  const p = world.player;
  const d = length(p.x - a.x, p.y - a.y);
  if (d > atk.radius + p.radius || !canReach(world.map, a.x, a.y, p)) return;
  const ang = Math.atan2(p.y - a.y, p.x - a.x);
  let diff = Math.abs(ang - Math.atan2(a.ai!.dirY, a.ai!.dirX)) % (Math.PI * 2);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  if (diff <= (atk.arcDeg * Math.PI) / 360 + 0.15) applyDamage(world, p, enemyPacket(a, atk));
}

/** A burst around the attacker's body hits the player inside its radius, unless a wall stands between them. */
function burstHit(world: World, a: Actor, atk: AttackDef): void {
  const p = world.player;
  if (p.alive && length(p.x - a.x, p.y - a.y) <= atk.radius + p.radius && canReach(world.map, a.x, a.y, p)) applyDamage(world, p, enemyPacket(a, atk));
}

export function spawnEnemyProjectiles(world: World, a: Actor, atk: AttackDef, baseAngle: number, spreadTotalDeg: number, count = atk.projectile!.count, x = a.x, y = a.y): void {
  const spec = atk.projectile!;
  const n = count;
  const full = spreadTotalDeg >= 360;
  const imposed = imposedElement(a);
  const color = imposed ? ELEMENTS[imposed].color : spec.color;
  // Your Echo's copies show the copied element on their rim (spec C7c); other enemies keep the hostile magenta.
  const tint = !!imposed && !!a.rule?.echo;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : full ? i / n : i / (n - 1) - 0.5;
    const ang = baseAngle + (full ? t * Math.PI * 2 : t * (spreadTotalDeg * Math.PI) / 180);
    world.spawnProjectile({
      team: TEAM_ENEMY, x: x + Math.cos(ang) * (a.radius + 0.2), y: y + Math.sin(ang) * (a.radius + 0.2),
      vx: Math.cos(ang) * spec.speed, vy: Math.sin(ang) * spec.speed, radius: spec.radius, life: spec.life,
      homing: spec.homing ?? 0, shape: 'orb', color, tint, by: a.def!.id, boss: a.def!.archetype === 'boss', packet: enemyPacket(a, atk, x, y),
    });
  }
}

/** Radians to each side of a sweeping beam or vine that it hits, on top of the hero's own body. */
const SWEEP_SPREAD = 0.12;

function beginActive(world: World, a: Actor, ai: AIState): void {
  const atk = ai.attack!;
  ai.state = 'active';
  // A charge ends when its path does.
  ai.timer = atk.kind === 'fitting' ? ai.reach / BOSS_RULES.sovereign.fitting.speed : atk.kind === 'charge' ? Math.min(atk.active, ai.reach / ENEMY_RULES.chargeSpeed + 0.15)
    : atk.kind === 'steps' ? stepsTime(a) : atk.kind === 'hands' ? handsTime(world, a) : atk.kind === 'ringWave' && ruleState(a).phrase.length ? phraseTime(a.phase) : atk.active;
  ai.emitTimer = 0;
  ai.emitAngle = Math.atan2(ai.dirY, ai.dirX);
  const baseAngle = ai.emitAngle;
  world.events.emit('enemyStrike', {
    actorId: a.id, by: a.def!.id, kind: atk.kind === 'seam' ? 'swipe' : atk.kind, x: a.x, y: a.y, angle: baseAngle, radius: atk.radius, arcDeg: atk.arcDeg,
    length: atk.kind === 'charge' || atk.kind === 'fitting' ? ai.reach : atk.kind === 'lunge' || atk.kind === 'dive' ? rayReach(world, a.x, a.y, baseAngle, atk.radius) : atk.radius, duration: ai.timer,
  });
  if (a.def!.tactic === 'pack') onPackBlow(world, a, ai, atk);
  if (a.trait) onTraitBlow(world, a, atk.damage || (atk.projectile ? 1 : 0));
  switch (atk.kind) {
    case 'seam':
    case 'swipe':
      if (!atk.sweeps) hitPlayerIfInCone(world, a, atk);
      hitPropsArc(world, a.x, a.y, atk.radius, baseAngle, (atk.arcDeg * Math.PI) / 360, atk.damage);
      break;
    case 'slam':
      world.events.emit('explosion', { x: a.x, y: a.y, radius: atk.radius, color: a.def!.accent, element: null, enemy: true, by: a.def!.id });
      world.events.emit('shake', { trauma: 0.25 });
      burstHit(world, a, atk);
      hitPropsCircle(world, a.x, a.y, atk.radius, atk.damage, [], a.x, a.y);
      if (atk.row) rootRow(world, a, atk);
      break;
    case 'plant': ruleState(a); plantBanner(world, a); break;
    case 'explode':
      explode(world, a.x, a.y, atk.radius, enemyPacket(a, atk), a.def!.accent, { hitsAll: true, by: a.def!.id });
      world.killActor(a);
      break;
    case 'volley': {
      // A Light Devourer spits one more orb per swallowed projectile (and spends its charges).
      const count = spendCharges(world, a, atk.projectile!.count);
      spawnEnemyProjectiles(world, a, atk, baseAngle, atk.projectile!.spreadDeg * (count - 1), count);
      if (atk.spore) plantSpore(world, a);
      break;
    }
    case 'radial': spawnEnemyProjectiles(world, a, atk, baseAngle, 360); break;
    case 'summon': summonMinions(world, a, atk); break;
    case 'ringWave':
      if (ruleState(a).phrase.length) startPhrase(world, a, atk);
      else startRingWaves(world, a, atk, enemyPacket(a, atk));
      if (atk.echo) recordMark(a, 'ring', a.x, a.y, 1.4);
      break;
    case 'wall': {
      const len = BOSS_RULES.waxTwins.wallLength;
      const perp = Math.atan2(ai.dirY, ai.dirX) + Math.PI / 2;
      const hx = Math.cos(perp) * len / 2;
      const hy = Math.sin(perp) * len / 2;
      raiseWall(world, a, ai.aimX - hx, ai.aimY - hy, perp, len, BOSS_RULES.waxTwins.wallLife);
      break;
    }
    case 'channel': raiseChannel(world, a, ai); break;
    case 'vigil': raiseScreens(world, a, ai); break;
    case 'echoReplay': startEchoReplay(world, a, atk); break;
    // A read calls its strikes when it ends (an interrupted one calls none).
    case 'ruled': rulePage(world, a, atk); break;
    case 'correction': strikeOut(world, a, atk); break;
    case 'prism': {
      const st = ruleState(a);
      world.events.emit('prismBeam', { actorId: a.id, path: st.path, count: st.pathCount, color: a.def!.accent });
      prismHit(world, a, ai);
      for (let k = 0; k < st.pathCount; k++) {
        hitPropsSegment(world, st.path[k * 4], st.path[k * 4 + 1], st.path[k * 4 + 2], st.path[k * 4 + 3], ENEMY_RULES.prism.width / 2, atk.damage, []);
      }
      break;
    }
    case 'glyph': drawGlyphs(world, a, atk, ai.aimX, ai.aimY, Math.atan2(ai.dirY, ai.dirX), enemyPacket(a, atk, ai.aimX, ai.aimY)); break;
    case 'implode': {
      world.events.emit('explosion', { x: a.x, y: a.y, radius: atk.radius, color: a.def!.accent, element: null, enemy: true, by: a.def!.id });
      world.events.emit('shake', { trauma: 0.2 });
      burstHit(world, a, atk);
      hitPropsCircle(world, a.x, a.y, atk.radius, atk.damage, [], a.x, a.y);
      break;
    }
    case 'bubble': addBubble(world, a, ai.aimX, ai.aimY, atk.radius); break;
    case 'reel': startReel(world, atk.active); break;
    case 'cut': {
      const x1 = a.x + ai.dirX * ai.reach;
      const y1 = a.y + ai.dirY * ai.reach;
      const p = world.player;
      if (p.alive && segmentDistance(p.x, p.y, a.x, a.y, x1, y1) <= BOSS_RULES.unraveler.cutWidth / 2 + p.radius) applyDamage(world, p, enemyPacket(a, atk));
      landCut(world, a, atk, x1, y1);
      break;
    }
    case 'hush': breakHush(world, a, atk); break;
    case 'guard':
      ruleState(a).parried = false;
      world.events.emit('telegraph', { id: ai.telegraphId + 1, kind: 'ring', x: a.x, y: a.y, radius: a.radius + 0.9, angle: baseAngle, arcDeg: 0, width: 0, duration: ai.timer, actorId: a.id, hold: true });
      break;
    case 'crescents': throwCrescents(world, a, atk); break;
    case 'bloodRain': startRain(world, a, atk); break;
    case 'watches': ruleState(a).watch = BOSS_RULES.hemora.watches.score.length; break;
    case 'bellThrow':
    case 'bough': {
      const x1 = a.x + ai.dirX * ai.reach;
      const y1 = a.y + ai.dirY * ai.reach;
      const p = world.player;
      if (p.alive && touchesStrip(p.x, p.y, p.radius, a.x, a.y, baseAngle, ai.reach, atk.width!)) applyDamage(world, p, enemyPacket(a, atk));
      hitPropsSegment(world, a.x, a.y, x1, y1, atk.width! / 2, atk.damage, []);
      world.events.emit('lineStrike', { x: a.x, y: a.y, angle: baseAngle, length: ai.reach, width: atk.width!, by: a.def!.id });
      world.events.emit('shake', { trauma: 0.35 });
      if (atk.kind === 'bellThrow') dragBell(world, a, atk);
      break;
    }
    case 'rootHunt': startRootHunt(world, a, atk); break;
    case 'weapon': landWeapon(world, a, ai, atk); break;
    case 'order': landOrder(world, a, atk); break;
    case 'grasp': landGrasp(world, a, atk); break;
    case 'patch': cutPatch(world, a, ai); break;
    case 'stitch': pullStitch(world, a, atk); break;
    case 'sever': landSever(world, a); break;
    case 'mend': mend(world, a, atk); break;
    case 'rootwall': raiseRootwall(world, a, atk); break;
    default: break;
  }
  if (atk.grimoire) {
    const { school } = ruleState(a);
    world.events.emit('grimoire', { actorId: a.id, x: a.x, y: a.y, state: 'cast', school, fill: 0 });
    footnote(world, a, school);
  }
}

/** A prism beam hits the player once if they touch any segment of its traced path while it is live. */
function prismHit(world: World, a: Actor, ai: AIState): void {
  if (ai.hitDone) return;
  const p = world.player;
  const st = ruleState(a);
  const reach = ENEMY_RULES.prism.width / 2 + p.radius;
  for (let k = 0; k < st.pathCount; k++) {
    if (segmentDistance(p.x, p.y, st.path[k * 4], st.path[k * 4 + 1], st.path[k * 4 + 2], st.path[k * 4 + 3]) > reach) continue;
    ai.hitDone = true;
    applyDamage(world, p, enemyPacket(a, ai.attack!, st.path[k * 4], st.path[k * 4 + 1]));
    return;
  }
}

/**
 * Inverse Shard: during the implode windup a player inside the pull radius is drawn toward the shard (never while
 * dashing). The pull speed is below every hero's walk, so walking out always works.
 */
function implodePull(world: World, a: Actor, dt: number): void {
  const p = world.player;
  if (!p.alive || world.ps.dashTime > 0) return;
  const I = ENEMY_RULES.implode;
  const dx = a.x - p.x;
  const dy = a.y - p.y;
  const d = length(dx, dy);
  if (d > I.pullRadius || d < a.radius + p.radius + 0.1 || !canReach(world.map, a.x, a.y, p)) return;
  moveActor(world.map, p, (dx / d) * I.pullSpeed * dt, (dy / d) * I.pullSpeed * dt);
}

/** Distance along a ray from the actor before a solid tile (beams stop at walls). */
export function rayReach(world: World, x: number, y: number, ang: number, max: number): number {
  const cx = Math.cos(ang);
  const cy = Math.sin(ang);
  for (let d = 0.3; d < max; d += 0.3) if (world.map.solidAt(x + cx * d, y + cy * d)) return d;
  return max;
}

function summonMinions(world: World, a: Actor, atk: AttackDef): void {
  // A capped summon tops its pack back up to the cap (Hemora's hounds); others always call their full count.
  const count = atk.summonCap !== undefined ? Math.min(atk.summonCount ?? 1, atk.summonCap - a.summonCount) : (atk.summonCount ?? 1);
  if (count <= 0) return;
  if (a.def!.swarmBound) ruleState(a).belly = 0;
  if (atk.shown) comeUp(world, a, atk.summonId!, count);
  else if (atk.surrounds) surround(world, a, atk.summonId!, count, atk.surrounds);
  else summonAround(world, a, atk.summonId!, count);
  world.events.emit('summon', { actorId: a.id, enemyId: atk.summonId!, count, x: a.x, y: a.y });
}

/** Chooses where the called will come up and marks it (a support warning: it hurts nobody). Returns the marks drawn; their ids follow `telegraphId`. */
function showPlaces(world: World, a: Actor, atk: AttackDef, seconds: number): number {
  const { places } = ruleState(a), count = atk.summonCount ?? 1;
  let n = 0;
  for (let i = 0; i < count; i++) {
    const ang = world.rngAi.next() * Math.PI * 2;
    for (let tries = 0; tries < 8; tries++) {
      const r = a.radius + 1.4 + (tries % 4) * 0.4, x = a.x + Math.cos(ang + tries) * r, y = a.y + Math.sin(ang + tries) * r;
      if (!standsFree(world, a, x, y) || (n > 0 && length(places[0] - x, places[1] - y) < 1.4)) continue;
      places[n * 2] = x;
      places[n * 2 + 1] = y;
      n++;
      world.events.emit('telegraph', { id: world.nextId(), kind: 'circle', x, y, radius: ENEMY_RULES.shownRadius, angle: 0, arcDeg: 360, width: 0, duration: seconds, actorId: 0, support: true });
      break;
    }
  }
  places.length = n * 2;
  return n;
}

/** Inside the summoner's room: past a closed door the player could not reach it and the room would never clear. */
const standsFree = (world: World, a: Actor, x: number, y: number): boolean =>
  world.map.roomAt(x, y) === a.roomIndex && world.map.circleFree(x, y, 0.5, (t) => world.map.isWalkableTile(t));

/** The called come up where the marks said, as long as the ground there is still free. */
function comeUp(world: World, a: Actor, enemyId: string, count: number): void {
  const { places } = ruleState(a);
  for (let i = 0; i < Math.min(count, places.length / 2); i++) {
    if (!standsFree(world, a, places[i * 2], places[i * 2 + 1])) continue;
    world.spawnEnemy(enemyId, places[i * 2], places[i * 2 + 1], { room: a.roomIndex, summonerId: a.id });
    a.summonCount++;
  }
}

/** Spawns `count` enemies on free tiles around `a`, counted as its summons (boss rules call this too). */
export function summonAround(world: World, a: Actor, enemyId: string, count: number): void {
  for (let i = 0; i < count; i++) {
    const ang = world.rngAi.next() * Math.PI * 2;
    for (let tries = 0; tries < 6; tries++) {
      const r = a.radius + 1.2 + tries * 0.4;
      const x = a.x + Math.cos(ang + tries) * r;
      const y = a.y + Math.sin(ang + tries) * r;
      if (!standsFree(world, a, x, y)) continue;
      world.spawnEnemy(enemyId, x, y, { room: a.roomIndex, summonerId: a.id });
      a.summonCount++;
      break;
    }
  }
}

// ------------------------------------------------------------------ Lantern Stag's Mend
/** A Mend reaches living allies within `radius` m: never the caster, never a boss. */
function mendTarget(a: Actor, o: Actor, radius: number): boolean {
  return o !== a && o.alive && o.def?.archetype !== 'boss' && length(o.x - a.x, o.y - a.y) <= radius;
}

/** A Mend starts only while an ally it would reach is below `woundedBelow` of its max HP. */
function mendWanted(world: World, a: Actor, radius: number): boolean {
  const near = world.queryTeamInto(TEAM_ENEMY, a.x, a.y, radius, NEIGHBOURS);
  for (let i = 0; i < near.count; i++) {
    const o = near.items[i];
    if (mendTarget(a, o, radius) && o.hp < o.maxHp * ENEMY_RULES.mend.woundedBelow) return true;
  }
  return false;
}

/** The Mend lands: each wounded ally in reach heals `healFraction` of its max HP (capped at full). */
function mend(world: World, a: Actor, atk: AttackDef): void {
  const near = world.queryTeamInto(TEAM_ENEMY, a.x, a.y, atk.radius, NEIGHBOURS);
  let count = 0;
  for (let i = 0; i < near.count; i++) {
    const o = near.items[i];
    if (!mendTarget(a, o, atk.radius) || o.hp >= o.maxHp) continue;
    const before = o.hp;
    o.hp = Math.min(o.maxHp, o.hp + o.maxHp * ENEMY_RULES.mend.healFraction);
    world.events.emit('enemyHealed', { actorId: o.id, x: o.x, y: o.y, amount: o.hp - before });
    count++;
  }
  ruleState(a).mendId = 0;
  world.events.emit('mend', { actorId: a.id, x: a.x, y: a.y, state: 'heal', count, radius: atk.radius });
}

/**
 * Interrupts a Mend in its windup (damage threshold in enemyRules.onMendHit, a stagger, a stun or a freeze): nobody is
 * healed, the stag staggers `interruptStagger` s and the Mend goes on its full cooldown.
 */
export function interruptMend(world: World, a: Actor): void {
  const ai = a.ai;
  if (!ai) return;
  const atk = ai.attack;
  cancelTelegraphs(world, ai);
  releaseToken(world, a);
  if (atk) setCooldown(world, ai, atk.id, atk.cooldown);
  ai.state = 'stagger';
  ai.timer = ENEMY_RULES.mend.interruptStagger;
  ai.attack = null;
  ai.chainLeft = 0;
  if (a.rule) a.rule.mendId = 0;
  world.events.emit('mend', { actorId: a.id, x: a.x, y: a.y, state: 'interrupted', count: 0, radius: atk?.radius ?? 0 });
  world.events.emit('stagger', { actorId: a.id, x: a.x, y: a.y });
}

function updateActive(world: World, a: Actor, ai: AIState, dt: number): void {
  const atk = ai.attack!;
  const p = world.player;
  ai.timer -= dt;
  switch (atk.kind) {
    case 'guard':
      a.vx *= 0.7;
      a.vy *= 0.7;
      a.facing = Math.atan2(p.y - a.y, p.x - a.x);
      if (ruleState(a).parried) {
        cancelTelegraphs(world, ai);
        setCooldown(world, ai, atk.id, atk.cooldown);
        startWindup(world, a, ai, answer(world, a), true);
        return;
      }
      break;
    case 'lunge':
    case 'dive': {
      const speed = atk.radius / atk.active;
      a.vx = ai.dirX * speed;
      a.vy = ai.dirY * speed;
      shatterPropsAround(world, a);
      if (!ai.hitDone && length(p.x - a.x, p.y - a.y) <= a.radius + p.radius + 0.25) {
        ai.hitDone = true;
        const dealt = applyDamage(world, p, enemyPacket(a, atk));
        if (dealt > 0 && atk.steal) stealEchoes(world, a, atk.steal);
        if (dealt > 0 && atk.latch && p.alive && !playerHeld(world)) {
          releaseToken(world, a);
          startLatch(world, a);
          return;
        }
      }
      break;
    }
    case 'swipe':
      a.vx *= 0.8;
      a.vy *= 0.8;
      if (atk.sweeps) lash(world, a, ai, atk);
      break;
    case 'steps': runSteps(world, a, ai, atk, dt); break;
    case 'charge': {
      a.vx = ai.dirX * ENEMY_RULES.chargeSpeed;
      a.vy = ai.dirY * ENEMY_RULES.chargeSpeed;
      shatterPropsAround(world, a);
      if (!ai.hitDone && length(p.x - a.x, p.y - a.y) <= a.radius + p.radius + 0.25) {
        ai.hitDone = true;
        applyDamage(world, p, enemyPacket(a, atk));
      }
      // It runs on through the player and stops only at a wall, where it is stunned and Vulnerable.
      const ahead = a.radius + 0.25;
      if (world.map.solidAt(a.x + ai.dirX * ahead, a.y + ai.dirY * ahead)) {
        a.vx = 0;
        a.vy = 0;
        const stun = atk.wallStun ?? 0;
        if (stun > 0) {
          inflictStatus(world, a, 'stunned', stun);
          inflictStatus(world, a, 'vulnerable', stun + 0.2);
        }
        world.events.emit('chargeImpact', { actorId: a.id, x: a.x + ai.dirX * a.radius, y: a.y + ai.dirY * a.radius });
        world.events.emit('shake', { trauma: 0.3 });
        beginRecover(world, a, ai);
        return;
      }
      break;
    }
    case 'fitting':
      ai.timer = runFitting(world, a, ai, dt) ? 0 : Math.max(ai.timer, 1e-3);
      if (ai.timer <= 0) a.vx = a.vy = 0;
      break;
    case 'surge':
      a.vx = (ai.dirX * ai.reach) / atk.active;
      a.vy = (ai.dirY * ai.reach) / atk.active;
      if (ai.timer <= 0) landSurge(world, a, ai, atk);
      break;
    case 'prism': {
      a.vx = 0;
      a.vy = 0;
      prismHit(world, a, ai);
      const st = ruleState(a);
      if ((world.tick & 1) === 0) {
        for (let k = 0; k < st.pathCount; k++) {
          world.events.emit('enemyBeam', { x0: st.path[k * 4], y0: st.path[k * 4 + 1], x1: st.path[k * 4 + 2], y1: st.path[k * 4 + 3], color: a.def!.accent, width: 0.3, by: a.def!.id });
        }
      }
      break;
    }
    case 'spiral':
      ai.emitTimer -= dt;
      if (ai.emitTimer <= 0) {
        ai.emitTimer = 0.13;
        ai.emitAngle += atk.projectile?.spin ?? 0.37;
        spawnEnemyProjectiles(world, a, atk, ai.emitAngle, 360);
      }
      break;
    case 'vineSweep':
    case 'vigil':
    case 'beamSweep': {
      const progress = 1 - Math.max(0, ai.timer) / atk.active;
      ai.emitAngle = Math.atan2(ai.dirY, ai.dirX) + ai.sweep * (progress - 0.5) * ((atk.arcDeg * Math.PI) / 180);
      // Beams stop at walls and obstacles; vines sweep over them (unchanged Thornveil rule).
      const reach = atk.kind !== 'vineSweep' ? rayReach(world, a.x, a.y, ai.emitAngle, atk.radius) : atk.radius;
      if (atk.wets && (ai.emitTimer -= dt) <= 0) {
        const W = ENEMY_RULES.wet, far = W.at[Math.floor((atk.active - ai.timer) / W.every) % W.at.length];
        ai.emitTimer += W.every;
        if (far < reach) wetFloor(world, a, a.x + Math.cos(ai.emitAngle) * far, a.y + Math.sin(ai.emitAngle) * far);
      }
      if (atk.kind === 'vigil') a.facing = ai.emitAngle;
      if (isTwin(a)) lightWax(world, a.x + Math.cos(ai.emitAngle) * reach, a.y + Math.sin(ai.emitAngle) * reach);
      if ((world.tick & 1) === 0) {
        const imposed = imposedElement(a);
        const color = imposed ? ELEMENTS[imposed].color : a.def!.accent;
        world.events.emit('enemyBeam', { x0: a.x, y0: a.y, x1: a.x + Math.cos(ai.emitAngle) * reach, y1: a.y + Math.sin(ai.emitAngle) * reach, color, width: atk.kind === 'beamSweep' ? 0.32 : 0.5, by: a.def!.id, tint: !!imposed && !!a.rule?.echo, spread: SWEEP_SPREAD });
      }
      hitPropsSegment(world, a.x, a.y, a.x + Math.cos(ai.emitAngle) * reach, a.y + Math.sin(ai.emitAngle) * reach, 0.16, atk.damage, []);
      const d = length(p.x - a.x, p.y - a.y);
      if (!ai.hitDone && d <= reach) {
        let diff = Math.abs(Math.atan2(p.y - a.y, p.x - a.x) - ai.emitAngle) % (Math.PI * 2);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff < SWEEP_SPREAD + p.radius / Math.max(1, d)) {
          ai.hitDone = true;
          const dealt = applyDamage(world, p, enemyPacket(a, atk));
          if (dealt > 0 && atk.inflict) inflictStatus(world, p, atk.inflict.status, atk.inflict.duration, atk.inflict.stacks ?? 0);
        }
      }
      break;
    }
    default:
      a.vx *= 0.8;
      a.vy *= 0.8;
  }
  if (ai.timer <= 0) beginRecover(world, a, ai);
}

/** A swipe that turns across its cone the way the warning showed: it hits as it passes the hero, once. */
function lash(world: World, a: Actor, ai: AIState, atk: AttackDef): void {
  const p = world.player, arc = (atk.arcDeg * Math.PI) / 180, line = (0.5 - Math.max(0, ai.timer) / atk.active) * arc;
  a.facing = Math.atan2(ai.dirY, ai.dirX) + ai.sweep * line * 0.6;
  if (ai.hitDone || length(p.x - a.x, p.y - a.y) > atk.radius + p.radius) return;
  const off = Math.atan2(p.y - a.y, p.x - a.x) - Math.atan2(ai.dirY, ai.dirX), side = Math.atan2(Math.sin(off), Math.cos(off)) * ai.sweep;
  const L = ENEMY_RULES.lash;
  if (Math.abs(side) > arc / 2 + 0.15 || side > line + L.ahead || side < line - L.behind || !canReach(world.map, a.x, a.y, p)) return;
  ai.hitDone = true;
  applyDamage(world, p, enemyPacket(a, atk));
}

function beginRecover(world: World, a: Actor, ai: AIState): void {
  const atk = ai.attack!;
  releaseToken(world, a);
  ai.state = 'recover';
  if (atk.cageOpen && isBoss(a) && a.coreExposed > 0) {
    a.coreExposed = 0;
    world.events.emit('bossCore', { exposed: false });
  }
  // Between the links of a chain the recovery is short and nothing opens; the last link pays it all.
  const rule = a.rule, last = ai.chainLeft <= 0;
  if (rule && (rule.watch > 0 || rule.counter)) {
    // Between two of the nine watches, and after an answer to a parried hit, nothing opens.
    ai.timer = rule.watch > 0 ? BOSS_RULES.hemora.watches.rest : BOSS_RULES.hemora.counterRest;
    if (atk.kind === 'watches') setCooldown(world, ai, atk.id, atk.cooldown);
    rule.counter = false;
    return;
  }
  ai.timer = last ? (atk.finalRecovery ?? atk.recovery) : atk.recovery;
  if (!last) return;
  setCooldown(world, ai, atk.id, atk.cooldown * (isBoss(a) && a.phase >= 3 ? 0.75 : 1));
  if (isBoss(a) && atk.exposesCore) {
    a.coreExposed = ai.timer + 0.4;
    world.events.emit('bossCore', { exposed: true });
  }
}

// Every enemy, every tick: lengths are written out and actors handed over whole, because a fraction passed to a function
// that V8 does not inline becomes an object (docs/quality-audit/TECNICA.md).
function locomotion(world: World, a: Actor, ai: AIState, dt: number): void {
  const p = world.player;
  const def = a.def!;
  const dx = p.x - a.x;
  const dy = p.y - a.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  if (ai.anchored) {
    holdAnchor(world, a, ai, dt);
    return;
  }
  // Thornveil uprooted (phase 3): its own speed and range band from data (BossConfig.uproot).
  const up = def.boss?.uproot;
  const uprooted = up !== undefined && a.phase >= up.phase;
  const band = uprooted ? up.preferredRange : a.rule?.echo ? keptRange(a, def.preferredRange) : def.rallies && a.rule && a.rule.bannerUntil > world.time ? ENEMY_RULES.rally.fightRange : def.preferredRange;
  let minR = band[0];
  let maxR = band[1];
  const fleeing = isFleeing(a);
  const meleeNoToken = !fleeing && meleeOnly(def) && world.tokens.melee >= COMBAT.enemyMeleeTokens;
  if (meleeNoToken) { minR = 2.4; maxR = 3.4; }
  if (fleeing) { minR = ENEMY_RULES.thiefFleeRange[0]; maxR = ENEMY_RULES.thiefFleeRange[1]; }
  let mx = 0;
  let my = 0;
  if (ai.orbit && !ai.walled && !fleeing && standStep(ai, dx, dy, d, tmp)) {
    mx = tmp.x;
    my = tmp.y;
  } else if (d > maxR || (ai.walled && !fleeing)) {
    const seeking = def.boss?.rules === 'hemora' && ai.walled;
    if (seeking) partMaze(world, a);
    if (def.flying || !(seeking ? world.flow.broadWay(world.player.x, world.player.y) : world.flow).directionOf(a, tmp)) { tmp.x = dx / d; tmp.y = dy / d; }
    mx = tmp.x;
    my = tmp.y;
  } else if (d < minR) {
    mx = -dx / d;
    my = -dy / d;
  } else {
    ai.strafeTimer -= dt;
    if (ai.strafeTimer <= 0) {
      ai.strafeTimer = 1.4 + world.rngAi.next() * 1.4;
      ai.strafeSign = -ai.strafeSign;
    }
    mx = (-dy / d) * ai.strafeSign * 0.7;
    my = (dx / d) * ai.strafeSign * 0.7;
  }
  // Separation keeps crowds readable.
  const near = world.neighboursOf(a, 0.9, NEIGHBOURS);
  for (let i = 0; i < near.count; i++) {
    const o = near.items[i];
    if (o === a) continue;
    const ox = a.x - o.x;
    const oy = a.y - o.y;
    const od = Math.sqrt(ox * ox + oy * oy) || 0.01;
    mx += (ox / od) * 0.8;
    my += (oy / od) * 0.8;
  }
  const len = Math.sqrt(mx * mx + my * my);
  if (len > 1) { mx /= len; my /= len; }
  if (!def.flying && a.radius > 0.5) {
    tmp.x = mx;
    tmp.y = my;
    slideAlongWalls(world.map, a, tmp);
    mx = tmp.x;
    my = tmp.y;
  }
  const base = uprooted ? up.speed : def.speed * (isBoss(a) && a.phase >= 3 ? 1.25 : 1);
  const speed = base * a.speedMul * speedFactor(a) * (fleeing ? ENEMY_RULES.thiefFleeSpeedMul : 1)
    * (a.rally > 0 ? ENEMY_RULES.rally.speedMul : 1) * (ai.veil > 0 ? ENEMY_RULES.tactics.flank.veilSpeed : 1);
  const k = Math.min(1, dt * 8);
  a.vx += (mx * speed - a.vx) * k;
  a.vy += (my * speed - a.vy) * k;
  const want = fleeing ? Math.atan2(-dy, -dx) : Math.atan2(dy, dx);
  a.facing = def.guard ? turnToward(a.facing, want, def.guard.turnRate * dt) : want;
}

/** Turns `from` toward `to` by at most `step` radians (shortest way round). */
function turnToward(from: number, to: number, step: number): number {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return Math.abs(d) <= step ? to : from + Math.sign(d) * step;
}

/** Anchored actors walk to their anchor point and hold there, still facing the player. */
function holdAnchor(world: World, a: Actor, ai: AIState, dt: number): void {
  const p = world.player;
  const ax = ai.anchorX - a.x;
  const ay = ai.anchorY - a.y;
  const d = length(ax, ay);
  const k = Math.min(1, dt * 8);
  const speed = d < 0.2 ? 0 : a.def!.speed * a.speedMul * speedFactor(a) * Math.min(1, d);
  a.vx += ((d > 0 ? ax / d : 0) * speed - a.vx) * k;
  a.vy += ((d > 0 ? ay / d : 0) * speed - a.vy) * k;
  a.facing = Math.atan2(p.y - a.y, p.x - a.x);
}
