import { applyDamage } from '../combat/damage';
import { length } from '../core/math';
import { BOSS_RULES } from '../data/balance';
import type { AttackDef } from '../data/enemies';
import { hostilePacket, raiseWax, tilesAlong } from './arena';
import { rayReach } from './enemyAI';
import { pairPartner } from './bossRules';
import { damageMulOf, ruleState } from './enemyRules';
import { canReach } from './motion';
import { hitPropsCircle } from './props';
import { TEAM_ENEMY, type Actor, type AIState, type WaxWall } from './types';
import { Tile } from '../world/tilemap';
import type { World } from './world';

/**
 * The Wax Twins as a pair (docs/enemy-boss-overhaul/GEMEAS_DE_CERA.md): one acts while the other waits, Ember's fire
 * lights the wax Tallow raised, and two blows need them both.
 */
const T = BOSS_RULES.waxTwins;
const EMBER = 'enemy.wax_ember', JET = 'atk.fire_jet';

export const isTwin = (a: Actor): boolean => a.def?.boss?.rules === 'waxTwins';
const striking = (a: Actor): boolean => a.ai?.state === 'windup' || a.ai?.state === 'active';

/** Back to back (phase 3) they strike only from their own place: this near to it (m). */
const HOME = 1;

/** One twin prepares or strikes at a time. After Tallow raises the corridor Ember is the only one who may begin. */
export function mayAct(world: World, a: Actor): boolean {
  if (a.ai!.anchored && length(a.ai!.anchorX - a.x, a.ai!.anchorY - a.y) > HOME) return false;
  const other = pairPartner(world, a);
  return !other || (!striking(other) && !(other.rule && other.rule.cueUntil > world.time));
}

/** The blows of both need the other one lit and able to answer. */
export function togetherReady(world: World, a: Actor): boolean {
  const s = pairPartner(world, a)?.ai?.state;
  return s === 'chase' || s === 'recover';
}

/** Her jet, when the corridor asks for it and she can reach the player. */
export function cued(world: World, a: Actor, distance: number, sees: boolean): AttackDef | null {
  if (!a.rule || a.rule.cueUntil <= world.time) return null;
  const jet = a.def!.attacks.find((x) => x.id === JET)!;
  return sees && distance <= jet.maxRange ? jet : null;
}

/** Raises a wall of wax and remembers it as one thing, so that fire lights all of it. */
export function raiseWall(world: World, tallow: Actor, x: number, y: number, angle: number, len: number, life: number): WaxWall {
  const st = ruleState(tallow);
  for (let i = st.walls.length - 1; i >= 0; i--) if (st.walls[i].until <= world.time) st.walls.splice(i, 1);
  const line = tilesAlong(world, x, y, x + Math.cos(angle) * len, y + Math.sin(angle) * len), { map } = world;
  // It seals the black water it crosses: a pool must not leave a hole in what hides the player.
  for (const i of line) if (map.tiles[i] === Tile.Hazard) map.tiles[i] = Tile.Floor;
  const wall: WaxWall = { x, y, angle, length: len, tiles: raiseWax(world, line, life), until: world.time + life, lit: false };
  st.walls.push(wall);
  return wall;
}

/** Her fire reaches (x, y): the wall standing there is lit, once, and warns along its whole length before it bursts. */
export function lightWax(world: World, x: number, y: number): void {
  if (world.waxTiles.length === 0) return;
  const idx = Math.floor(y) * world.map.width + Math.floor(x);
  for (const a of world.actors) {
    if (!a.rule || a.rule.walls.length === 0) continue;
    for (const wall of a.rule.walls) {
      if (wall.lit || wall.until <= world.time || !wall.tiles.includes(idx)) continue;
      wall.lit = true;
      const { time, width, damage } = T.burn;
      wall.until = world.time + time;
      for (const t of world.waxTiles) if (wall.tiles.includes(t.idx)) t.timer = Math.min(t.timer, time);
      const id = world.nextId();
      world.strikes.push({ id, x: wall.x, y: wall.y, radius: wall.length, angle: wall.angle, width, timer: time, damage: damage * damageMulOf(a), team: TEAM_ENEMY, element: 'fire', telegraphId: id, by: EMBER, owner: a.def!.id, attack: 'atk.wax_wall' });
      world.events.emit('telegraph', { id, kind: 'line', x: wall.x, y: wall.y, radius: wall.length, angle: wall.angle, arcDeg: 0, width, duration: time, actorId: 0 });
      world.events.emit('waxLit', { tiles: wall.tiles, seconds: time });
      return;
    }
  }
}

type Base = { id: number; duration: number };
const lineAt = (world: World, base: Base, id: number, x: number, y: number, angle: number, radius: number, width: number): void =>
  world.events.emit('telegraph', { id, kind: 'line', x, y, radius, angle, arcDeg: 0, width, duration: base.duration, actorId: 0 });

/** The corridor runs from her toward the player and on past them; both ends stay open. */
function channelWalls(ai: AIState, side: number): [x: number, y: number] {
  const { aside, length: len } = T.channel, c = ai.dirX, s = ai.dirY;
  return [ai.aimX - c * len / 2 - s * aside * side, ai.aimY - s * len / 2 + c * aside * side];
}

export function warnChannel(world: World, a: Actor, ai: AIState, base: Base): void {
  const ember = pairPartner(world, a);
  if (ember) {
    const d = length(ai.aimX - ember.x, ai.aimY - ember.y) || 1;
    ai.dirX = (ai.aimX - ember.x) / d;
    ai.dirY = (ai.aimY - ember.y) / d;
  }
  const angle = Math.atan2(ai.dirY, ai.dirX);
  for (const side of [-1, 1]) {
    const [x, y] = channelWalls(ai, side);
    lineAt(world, base, side < 0 ? base.id : world.nextId(), x, y, angle, T.channel.length, 1);
  }
  ai.extraTelegraphs = 1;
}

export function raiseChannel(world: World, a: Actor, ai: AIState): void {
  const angle = Math.atan2(ai.dirY, ai.dirX), ember = pairPartner(world, a);
  for (const side of [-1, 1]) {
    const [x, y] = channelWalls(ai, side);
    raiseWall(world, a, x, y, angle, T.channel.length, T.channel.life);
  }
  if (ember) ruleState(ember).cueUntil = world.time + T.channel.cue;
}

/** Screen `k` of the candle's turn: where its line begins and which way it runs. */
function screenAt(a: Actor, ai: AIState, k: number): [x: number, y: number, angle: number] {
  const { count, radius, length: len } = T.screens, out = Math.atan2(ai.dirY, ai.dirX) + (k / count) * Math.PI * 2, along = out + Math.PI / 2;
  return [a.x + Math.cos(out) * radius - Math.cos(along) * len / 2, a.y + Math.sin(out) * radius - Math.sin(along) * len / 2, along];
}

/** Marks where the jet begins (straight behind her from the player), how far it reaches, and where the screens will rise. */
export function warnVigil(world: World, a: Actor, ai: AIState, atk: AttackDef, base: Base): void {
  const back = Math.atan2(ai.dirY, ai.dirX) + Math.PI;
  // She turns her back on the player: that is where it begins.
  a.facing = back;
  lineAt(world, base, base.id, a.x, a.y, back, rayReach(world, a.x, a.y, back, atk.radius), 1);
  for (let k = 0; k < T.screens.count; k++) {
    const [x, y, angle] = screenAt(a, ai, k);
    lineAt(world, base, world.nextId(), x, y, angle, T.screens.length, 1);
  }
  ai.extraTelegraphs = T.screens.count;
}

export function raiseScreens(world: World, a: Actor, ai: AIState): void {
  const tallow = pairPartner(world, a);
  if (!tallow) return;
  for (let k = 0; k < T.screens.count; k++) {
    const [x, y, angle] = screenAt(a, ai, k);
    raiseWall(world, tallow, x, y, angle, T.screens.length, T.screens.life);
  }
}

/** Where Tallow will rise: on the player, or as near as the walls let her. */
export function warnSurge(world: World, a: Actor, ai: AIState, atk: AttackDef, base: Base): void {
  const far = length(ai.aimX - a.x, ai.aimY - a.y);
  ai.reach = Math.min(far, Math.max(0, rayReach(world, a.x, a.y, Math.atan2(ai.dirY, ai.dirX), far + a.radius) - a.radius));
  ai.aimX = a.x + ai.dirX * ai.reach;
  ai.aimY = a.y + ai.dirY * ai.reach;
  world.events.emit('telegraph', { id: base.id, kind: 'circle', x: ai.aimX, y: ai.aimY, radius: atk.radius, angle: 0, arcDeg: 360, width: 0, duration: base.duration + atk.active, actorId: 0 });
}

export function landSurge(world: World, a: Actor, ai: AIState, atk: AttackDef): void {
  a.vx = a.vy = 0;
  const p = world.player, x = ai.aimX, y = ai.aimY;
  world.events.emit('telegraphCancel', { id: ai.telegraphId });
  world.events.emit('explosion', { x, y, radius: atk.radius, color: a.def!.accent, element: null, enemy: true, by: a.def!.id });
  world.events.emit('shake', { trauma: 0.3 });
  if (p.alive && length(p.x - x, p.y - y) <= atk.radius + p.radius && canReach(world.map, x, y, p)) applyDamage(world, p, hostilePacket(a, atk));
  hitPropsCircle(world, x, y, atk.radius, atk.damage, [], x, y);
}
