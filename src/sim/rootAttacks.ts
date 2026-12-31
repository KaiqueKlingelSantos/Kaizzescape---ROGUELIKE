import { BOSS_RULES } from '../data/balance';
import type { AttackDef } from '../data/enemies';
import { rayReach } from './enemyAI';
import { damageMulOf } from './enemyRules';
import { TEAM_ENEMY, type Actor } from './types';
import type { World } from './world';

/**
 * Thornveil's roots under the floor (docs/enemy-boss-overhaul/THORNVEIL.md): the hunting furrow and the last lantern's
 * waves. Both only queue ground strikes, each with its own warning; a phase change or his death ends them.
 */

/** Starts a hunt: one furrow toward the player, or two that leave to either side of the way there and close on them. */
export function startRootHunt(world: World, a: Actor, atk: AttackDef): void {
  const H = BOSS_RULES.warden.hunt;
  const spread = (H.spreadDeg * Math.PI) / 180;
  if (a.phase < H.twinPhase) furrow(world, a, atk, 0);
  else for (const side of [-spread, spread]) furrow(world, a, atk, side);
}

function furrow(world: World, a: Actor, atk: AttackDef, off: number): void {
  const H = BOSS_RULES.warden.hunt;
  const phase = a.phase;
  const p = world.player;
  const group = world.nextId();
  const turn = (H.turnDeg * Math.PI) / 180;
  let angle = Math.atan2(p.y - a.y, p.x - a.x) + off;
  let x = a.x + Math.cos(angle) * a.radius;
  let y = a.y + Math.sin(angle) * a.radius;
  let left = H.count;
  const next = (): void => {
    if (!a.alive || a.phase !== phase) return;
    const want = Math.atan2(p.y - y, p.x - x);
    const d = Math.atan2(Math.sin(want - angle), Math.cos(want - angle));
    angle += Math.max(-turn, Math.min(turn, d));
    x += Math.cos(angle) * H.step;
    y += Math.sin(angle) * H.step;
    // Roots do not come up through stone: the furrow ends at a wall.
    if (world.map.solidAt(x, y)) return;
    const id = world.nextId();
    world.strikes.push({ id, x, y, radius: atk.radius, timer: H.warn, damage: atk.damage * damageMulOf(a), team: TEAM_ENEMY, element: 'nature', telegraphId: id, by: a.def!.id, attack: atk.id, group });
    world.events.emit('telegraph', { id, kind: 'circle', x, y, radius: atk.radius, angle: 0, arcDeg: 360, width: 0, duration: H.warn, actorId: 0 });
    if (--left > 0) world.addTimer(H.every, next);
  };
  next();
}

/** The last lantern: he plants himself for `warning` s; each wave puts out one of his three lights. */
export function startLanterns(world: World, a: Actor, atk: AttackDef, warning: number): void {
  const L = BOSS_RULES.warden.lanterns;
  const gap = (Math.PI * 2) / L.spokes;
  const start = world.rngAi.next() * gap;
  const phase = a.phase;
  const live = (): boolean => a.alive && a.phase === phase && a.ai?.attack === atk;
  world.events.emit('lantern', { actorId: a.id, left: L.waves });
  for (let k = 0; k < L.waves; k++) {
    const warn = k === 0 ? Math.min(L.first, warning) : L.every;
    const lands = warning + k * L.every;
    world.addTimer(lands - warn, () => {
      if (!live()) return;
      const group = world.nextId();
      for (let s = 0; s < L.spokes; s++) {
        const angle = start + (s + k * 0.5) * gap;
        const length = rayReach(world, a.x, a.y, angle, atk.radius);
        const id = world.nextId();
        world.strikes.push({ id, x: a.x, y: a.y, radius: length, angle, width: atk.width!, timer: warn, damage: atk.damage * damageMulOf(a), team: TEAM_ENEMY, element: 'nature', telegraphId: id, by: a.def!.id, attack: atk.id, group });
        world.events.emit('telegraph', { id, kind: 'line', x: a.x, y: a.y, radius: length, angle, arcDeg: 0, width: atk.width!, duration: warn, actorId: 0 });
      }
    });
    world.addTimer(lands, () => { if (live()) world.events.emit('lantern', { actorId: a.id, left: L.waves - 1 - k }); });
  }
}
