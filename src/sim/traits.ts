import { ELEMENTS, type ElementId } from '../data/elements';
import type { HeroTrait } from '../data/characters';
import { LOOM_LIMITS, manaCostOf, weaveSynergies, type CompiledCast } from '../magic/compiler';
import { applyDamage, makePacket } from '../combat/damage';
import { length } from '../core/math';
import {
  DMG_DOT, DMG_LINKED, DMG_NO_CRIT, DMG_NO_REACT, DMG_NO_STATUS, DMG_REACTION, DMG_SHOCK_ARC, TEAM_ENEMY, TEAM_PLAYER,
  type Actor, type DamagePacket,
} from './types';
import type { World } from './world';

/**
 * Hero traits (docs/specs/CONTENT_EXPANSION.md §3.1). One module, one state object per floor, driven by the
 * numbers in `CharacterDef.trait`. The player, damage and reaction code call the hooks below; every hook
 * returns immediately for heroes whose trait is of another kind, so the cost for them is one comparison.
 */
export interface FloorThread {
  id: number;
  x: number;
  y: number;
  life: number;
  /** Visual orientation of the thread on the floor (radians). */
  angle: number;
}

export interface TraitState {
  /** Kaizz: threads lying on the floor (oldest first). */
  readonly threads: FloorThread[];
  /** Kaizz: fraction cut from the next Loom recharge by the threads pulled since the last one. */
  rechargeCut: number;
  /** Kaizz: length of the recharge under way before any cut, and the fraction cut from it so far. */
  rechargeBase: number;
  rechargeLost: number;
  /** Brann: ids of bound foes (oldest first) and the time left on the binding. */
  readonly bound: number[];
  boundTimer: number;
  /** Orin: aligned stars and the time since the last cast. */
  stars: number;
  idle: number;
  /** Ilunë: room index where the hybrid weave was last spent (`NEVER_FUSED` = ready). */
  hybridRoom: number;
  /** Orin: critical chance added to the packets of the cast being spawned (0 outside a cast). */
  castCritBonus: number;
}

const NEVER_FUSED = -2;

export function createTraitState(): TraitState {
  return { threads: [], rechargeCut: 0, rechargeBase: 0, rechargeLost: 0, bound: [], boundTimer: 0, stars: 0, idle: 0, hybridRoom: NEVER_FUSED, castCritBonus: 0 };
}

function trait(world: World): HeroTrait {
  return world.run.character.trait;
}

// ------------------------------------------------------------------ per tick
export function updateTraits(world: World, dt: number): void {
  const t = trait(world);
  const s = world.traits;
  switch (t.kind) {
    case 'threads':
      for (let i = s.threads.length - 1; i >= 0; i--) {
        s.threads[i].life -= dt;
        if (s.threads[i].life <= 0) s.threads.splice(i, 1);
      }
      break;
    case 'chainLinks':
      if (s.boundTimer > 0) {
        s.boundTimer -= dt;
        if (s.boundTimer <= 0) s.bound.length = 0;
      }
      // Dead foes drop out of the chain.
      for (let i = s.bound.length - 1; i >= 0; i--) if (!world.actorById(s.bound[i])) s.bound.splice(i, 1);
      break;
    case 'constellation':
      if (!world.player.alive) break;
      s.idle += dt;
      while (s.idle >= t.alignTime && s.stars < t.maxStars) {
        s.idle -= t.alignTime;
        s.stars++;
        world.events.emit('trait', { kind: 'starAligned', x: world.player.x, y: world.player.y, value: s.stars });
      }
      if (s.stars >= t.maxStars) s.idle = Math.min(s.idle, t.alignTime);
      break;
    default:
      break;
  }
}

// ------------------------------------------------------------------ hits
/** Called by the damage pipeline after a player-team packet hurt an enemy for `amount`. */
export function onPlayerHitEnemy(world: World, target: Actor, amount: number, p: DamagePacket): void {
  const t = trait(world);
  if (t.kind === 'threads') {
    if (p.flags & (DMG_DOT | DMG_REACTION | DMG_LINKED | DMG_SHOCK_ARC)) return;
    if (world.rngTrait.next() >= t.dropChance) return;
    const s = world.traits;
    if (s.threads.length >= t.maxThreads) s.threads.shift();
    const a = world.rngTrait.next() * Math.PI * 2;
    const r = 0.3 + world.rngTrait.next() * 0.5;
    const x = target.x + Math.cos(a) * r;
    const y = target.y + Math.sin(a) * r;
    if (world.map.solidAt(x, y)) return;
    s.threads.push({ id: world.nextId(), x, y, life: t.life, angle: world.rngTrait.next() * Math.PI });
    world.events.emit('trait', { kind: 'threadDrop', x, y, value: s.threads.length });
    return;
  }
  if (t.kind === 'chainLinks') {
    if (p.flags & DMG_LINKED || amount <= 0) return;
    const s = world.traits;
    if (s.bound.length < 2 || !s.bound.includes(target.id)) return;
    const flags = DMG_LINKED | DMG_NO_REACT | DMG_NO_STATUS | DMG_NO_CRIT | (p.flags & DMG_DOT);
    let shared = 0;
    // Copy: a shared hit can kill a bound foe, and kills never edit the list mid-loop (updateTraits prunes).
    for (const id of s.bound) {
      if (id === target.id) continue;
      const other = world.actorById(id);
      if (!other) continue;
      applyDamage(world, other, makePacket({ amount: amount * t.share, sourceTeam: TEAM_PLAYER, flags, sourceX: target.x, sourceY: target.y }));
      shared++;
    }
    if (shared > 0 && !(p.flags & DMG_DOT)) world.events.emit('trait', { kind: 'chainShare', x: target.x, y: target.y, value: shared });
  }
}

// ------------------------------------------------------------------ dash
export function onDashStart(world: World): void {
  const t = trait(world);
  if (t.kind !== 'invertedGravity') return;
  const p = world.player;
  const ps = world.ps;
  const color = ELEMENTS[t.element].color;
  const r2 = t.radius * t.radius;
  const aim = Math.atan2(ps.aimDirY, ps.aimDirX);
  const spread = (t.spreadDeg * Math.PI) / 180;
  let turned = 0;
  for (const pr of world.projectiles) {
    if (!pr.active || pr.team !== TEAM_ENEMY) continue;
    const dx = pr.x - p.x;
    const dy = pr.y - p.y;
    if (dx * dx + dy * dy > r2) continue;
    // Pulled into orbit at 0.8 m on its own bearing, then flung along the aim, fanned out.
    const d = length(dx, dy) || 1;
    pr.x = p.x + (dx / d) * 0.8;
    pr.y = p.y + (dy / d) * 0.8;
    if (world.map.solidAt(pr.x, pr.y)) { pr.x = p.x; pr.y = p.y; }
    const a = aim + (turned % 2 === 0 ? 1 : -1) * Math.ceil(turned / 2) * spread;
    const speed = Math.max(pr.speed, t.speed);
    pr.vx = Math.cos(a) * speed;
    pr.vy = Math.sin(a) * speed;
    pr.speed = speed;
    pr.team = TEAM_PLAYER;
    pr.color = color;
    pr.life = pr.maxLife = t.life;
    pr.homing = 0;
    pr.homingTarget = 0;
    pr.pierce = 0;
    pr.bounces = 0;
    pr.splits = 0;
    pr.detonate = false;
    pr.boomerang = false;
    pr.returning = false;
    pr.wave = 0;
    pr.pullRadius = 0;
    pr.hitIds.length = 0;
    // A fresh packet: enemy volleys may share one packet object between projectiles.
    pr.packet = makePacket({
      amount: pr.packet.amount * t.damageMul * world.stats.damageMul, sourceTeam: TEAM_PLAYER, elements: [t.element],
      critChance: world.stats.critChance, critMul: world.stats.critMul, sourceX: p.x, sourceY: p.y, knockback: 2,
    });
    turned++;
  }
  if (turned > 0) world.events.emit('trait', { kind: 'gravityTurn', x: p.x, y: p.y, value: turned });
}

/** Kaizz: called every dash tick; winds in the threads beside the path. While the Loom recharges they shorten that recharge. */
export function onDashTick(world: World): void {
  const t = trait(world);
  if (t.kind !== 'threads' || world.traits.threads.length === 0) return;
  const s = world.traits;
  const ps = world.ps;
  const wound = takeThreads(world, t.windRadius);
  if (wound === 0) return;
  const cut = wound * t.rechargeCutPerThread;
  if (ps.recharge <= 0) {
    s.rechargeCut = Math.min(t.maxRechargeCut, s.rechargeCut + cut);
    return;
  }
  if (s.rechargeBase <= 0) s.rechargeBase = ps.rechargeTotal;
  const spent = Math.min(cut, t.maxRechargeCut - s.rechargeLost);
  if (spent <= 0) return;
  s.rechargeLost += spent;
  ps.recharge = Math.max(0, ps.recharge - s.rechargeBase * spent);
  world.events.emit('trait', { kind: 'threadRecharge', x: world.player.x, y: world.player.y, value: Math.round(spent * 100) });
}

/** Takes the threads within `radius` of the player off the floor and returns how many. */
function takeThreads(world: World, radius: number): number {
  const s = world.traits;
  const p = world.player;
  let taken = 0;
  for (let i = s.threads.length - 1; i >= 0; i--) {
    const th = s.threads[i];
    if ((th.x - p.x) ** 2 + (th.y - p.y) ** 2 > radius * radius) continue;
    world.events.emit('trait', { kind: 'threadPull', x: th.x, y: th.y, value: 1 });
    s.threads.splice(i, 1);
    taken++;
  }
  return taken;
}

/** Orin: a Weave Strike that lands aligns a star at once (one per swing). */
export function onStrike(world: World, hits: number): void {
  const t = trait(world);
  const s = world.traits;
  if (t.kind !== 'constellation' || hits <= 0 || s.stars >= t.maxStars) return;
  s.stars++;
  world.events.emit('trait', { kind: 'starAligned', x: world.player.x, y: world.player.y, value: s.stars });
}

/** Ilunë: a wave arrived or a boss changed phase; the fusion is ready again. Unused ones do not add up. */
export function rearmFusion(world: World): void {
  const s = world.traits;
  if (trait(world).kind !== 'hybridWeave' || s.hybridRoom === NEVER_FUSED) return;
  s.hybridRoom = NEVER_FUSED;
  world.events.emit('trait', { kind: 'fusionReady', x: world.player.x, y: world.player.y, value: 1 });
}

/** Called every dash tick with the foes the player is passing through. */
export function onDashContact(world: World, e: Actor): void {
  const t = trait(world);
  if (t.kind !== 'chainLinks') return;
  const s = world.traits;
  if (!s.bound.includes(e.id)) {
    if (s.bound.length >= t.maxBound) s.bound.shift();
    s.bound.push(e.id);
    world.events.emit('trait', { kind: 'chainBind', x: e.x, y: e.y, value: s.bound.length });
  }
  s.boundTimer = t.duration;
}

/** Extra reach of the dash's contact test for this hero (0 when the trait does not bind). */
export function dashContactReach(world: World): number {
  const t = trait(world);
  return t.kind === 'chainLinks' ? t.reach : 0;
}

// ------------------------------------------------------------------ casting
export interface CastPlan {
  cast: CompiledCast;
  /** How many compiled casts this firing consumes (2 for a hybrid weave). */
  consumed: number;
  manaCost: number;
  /** Damage scale passed to spawnCast. */
  scale: number;
}

/** Picks what the next cast fires (the hybrid weave fuses two casts) and its mana cost. */
export function planCast(world: World, casts: readonly CompiledCast[], index: number, stats: { manaCostMul: number }): CastPlan {
  const t = trait(world);
  const cast = casts[index];
  if (t.kind === 'hybridWeave' && casts.length >= 2 && world.traits.hybridRoom !== currentRoom(world)) {
    const fused = fuseCasts(cast, casts[(index + 1) % casts.length], t.costMul);
    return { cast: fused, consumed: 2, manaCost: manaCostOf(fused, stats), scale: 1 };
  }
  return { cast, consumed: 1, manaCost: manaCostOf(cast, stats), scale: 1 };
}

/** Whether the hero can pay for a cast now: with mana, with health (Vessa), or not. Allocates nothing: the HUD asks every frame. */
export function castAffordability(world: World, casts: readonly CompiledCast[], index: number): 'mana' | 'blood' | 'no' {
  const t = trait(world);
  const ps = world.ps;
  let mana = casts[index].mana;
  if (t.kind === 'hybridWeave' && casts.length >= 2 && world.traits.hybridRoom !== currentRoom(world)) {
    // The next two casts leave as one, at their joint price.
    const first = ps.castIndex % casts.length;
    const second = (first + 1) % casts.length;
    if (index === first || index === second) mana = (casts[first].mana + casts[second].mana) * t.costMul;
  }
  const cost = mana * world.stats.manaCostMul * (index === ps.castIndex % casts.length ? world.gear.costMul() : 1);
  if (ps.mana >= cost || world.gear.tideCovers(cost - ps.mana)) return 'mana';
  return t.kind === 'bloodPrice' && world.player.hp - bloodFor(world, cost, t.hpPerMana) >= 1 ? 'blood' : 'no';
}

/** Health that covers what is missing of `cost`. */
function bloodFor(world: World, cost: number, hpPerMana: number): number {
  return Math.ceil((cost - world.ps.mana) * hpPerMana);
}

/** The room the player stands in (the last room entered while in a corridor). */
function currentRoom(world: World): number {
  const r = world.map.roomAt(world.player.x, world.player.y);
  return r >= 0 ? r : world.rooms.current;
}

/** Ilunë: two casts as one; every delivery carries the elements of both groups (one of each first, cap 2). */
export function fuseCasts(a: CompiledCast, b: CompiledCast, costMul: number): CompiledCast {
  const ea = groupElements(a);
  const eb = groupElements(b);
  const elements: ElementId[] = [];
  const add = (e: ElementId | undefined) => { if (e && !elements.includes(e) && elements.length < LOOM_LIMITS.maxElements) elements.push(e); };
  add(ea[0]);
  add(eb[0]);
  for (const e of ea) add(e);
  for (const e of eb) add(e);
  return {
    nodes: [...a.nodes, ...b.nodes].map((n) => {
      const node = { ...n, elements: [...elements] };
      weaveSynergies(node); // the fused elements make new synergies and end others
      return node;
    }),
    mana: (a.mana + b.mana) * costMul,
    hpCost: a.hpCost + b.hpCost,
    castDelay: Math.max(a.castDelay, b.castDelay),
    slots: [...a.slots, ...b.slots],
  };
}

function groupElements(c: CompiledCast): ElementId[] {
  const out: ElementId[] = [];
  for (const n of c.nodes) for (const e of n.elements) if (!out.includes(e)) out.push(e);
  return out;
}

/**
 * Vessa: covers a mana shortfall with health. Returns true when the cast may go ahead (mana and HP already
 * paid); false when this hero cannot pay (other traits, or the price would leave her below 1 HP).
 */
export function payShortfall(world: World, manaCost: number): boolean {
  const t = trait(world);
  if (t.kind !== 'bloodPrice') return false;
  const p = world.player;
  const ps = world.ps;
  const hp = bloodFor(world, manaCost, t.hpPerMana);
  if (hp <= 0 || p.hp - hp < 1) return false;
  ps.mana = 0;
  p.hp -= hp;
  world.events.emit('hpPaid', { x: p.x, y: p.y, amount: hp });
  world.events.emit('trait', { kind: 'bloodPrice', x: p.x, y: p.y, value: hp });
  return true;
}

/**
 * Called right before a cast spawns: Kaizz pulls threads, Orin spends stars, Ilunë spends the hybrid weave.
 * Returns the damage scale for the cast; `world.traits.castCritBonus` holds its extra critical chance
 * until `endCast` clears it.
 */
export function beginCast(world: World, plan: CastPlan): number {
  const t = trait(world);
  const s = world.traits;
  const p = world.player;
  let scale = plan.scale;
  switch (t.kind) {
    case 'threads': {
      const pulled = takeThreads(world, t.pullRadius);
      if (pulled > 0) s.rechargeCut = Math.min(t.maxRechargeCut, s.rechargeCut + pulled * t.rechargeCutPerThread);
      break;
    }
    case 'constellation':
      s.idle = 0;
      if (s.stars > 0) {
        scale *= 1 + t.damagePerStar * s.stars;
        s.castCritBonus = t.critPerStar * s.stars;
        world.events.emit('trait', { kind: 'starsSpent', x: p.x, y: p.y, value: s.stars });
        s.stars = 0;
      }
      break;
    case 'hybridWeave':
      if (plan.consumed === 2) {
        s.hybridRoom = currentRoom(world);
        world.events.emit('trait', { kind: 'hybridWeave', x: p.x, y: p.y, value: plan.cast.nodes.length });
      }
      break;
    default:
      break;
  }
  return scale;
}

export function endCast(world: World): void {
  world.traits.castCritBonus = 0;
}

/** Kaizz: shortens a Loom recharge that is starting by the threads pulled since the last one. */
export function adjustRecharge(world: World, duration: number): number {
  const s = world.traits;
  const cut = s.rechargeCut;
  s.rechargeBase = duration;
  s.rechargeLost = cut;
  if (cut <= 0) return duration;
  s.rechargeCut = 0;
  world.events.emit('trait', { kind: 'threadRecharge', x: world.player.x, y: world.player.y, value: Math.round(cut * 100) });
  return duration * (1 - cut);
}

// ------------------------------------------------------------------ reactions
/**
 * Vessa: a Blood reaction she caused heals her, once however many foes set it off together. A reaction is a Blood
 * reaction when it consumed Bleeding or when Blood triggered it (`element` of any of its `causes`).
 */
export function onReaction(world: World, requires: string, causes: ReadonlyArray<{ element: ElementId | null }>, team: number): void {
  const t = trait(world);
  if (t.kind !== 'bloodPrice' || team !== TEAM_PLAYER) return;
  if (requires !== 'bleeding' && !causes.some((c) => c.element === 'blood')) return;
  world.healPlayer(t.reactionHeal);
  world.events.emit('trait', { kind: 'bloodHeal', x: world.player.x, y: world.player.y, value: t.reactionHeal });
}
