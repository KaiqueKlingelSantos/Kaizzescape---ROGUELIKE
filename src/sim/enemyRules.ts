import { ENEMY_RULES } from '../data/balance';
import { TEAM_ENEMY, type Actor, type RuleState } from './types';
import type { World } from './world';

/**
 * Rules of regular enemies that go beyond an attack timeline:
 * - death splits (`onDeath`: the Vertebra Crawler falls apart into two halves that never split again);
 * - the Echo Thief, which steals Echoes on contact, flees, and escapes with them unless killed in time
 *   (killing it returns `thiefRefundMul` × what it took).
 */
export function ruleState(a: Actor): RuleState {
  return (a.rule ??= { marks: [], held: 0, escapeTimer: 0, snuffedAt: -1, puddleTimer: 0, extinguished: false });
}

/** The thief's lunge connected: it takes Echoes from the run and starts to flee. */
export function stealEchoes(world: World, a: Actor, amount: number): void {
  const st = ruleState(a);
  st.held += amount;
  st.escapeTimer = ENEMY_RULES.thiefEscapeTime;
  world.run.echoesLost += amount;
  world.events.emit('echoStolen', { x: a.x, y: a.y, amount });
}

/** True while an enemy carries stolen Echoes (it flees instead of attacking). */
export function isFleeing(a: Actor): boolean {
  return (a.rule?.held ?? 0) > 0;
}

export function onEnemyKilled(world: World, a: Actor): void {
  const def = a.def;
  if (!def) return;
  if (a.rule && a.rule.held > 0) {
    const held = a.rule.held;
    a.rule.held = 0;
    world.run.echoesLost = Math.max(0, world.run.echoesLost - held);
    world.run.bonusEchoes += held * ENEMY_RULES.thiefRefundMul;
    world.events.emit('echoReturned', { x: a.x, y: a.y, amount: held * ENEMY_RULES.thiefRefundMul });
  }
  if (def.onDeath && !a.splitChild) {
    const n = def.onDeath.count;
    for (let i = 0; i < n; i++) {
      const ang = a.facing + Math.PI / 2 + (i / n) * Math.PI * 2;
      let x = a.x + Math.cos(ang) * ENEMY_RULES.splitSpread;
      let y = a.y + Math.sin(ang) * ENEMY_RULES.splitSpread;
      if (!world.map.circleFree(x, y, 0.3, world.map.walkablePredicate)) { x = a.x; y = a.y; }
      const child = world.spawnEnemy(def.onDeath.spawnId, x, y, { room: a.roomIndex, grace: ENEMY_RULES.splitGrace });
      child.splitChild = true;
      child.kx = Math.cos(ang) * 4;
      child.ky = Math.sin(ang) * 4;
    }
  }
}

export function updateEnemyRules(world: World, dt: number): void {
  for (const a of world.actors) {
    if (!a.alive || a.team !== TEAM_ENEMY || !a.rule || a.rule.held <= 0) continue;
    a.rule.escapeTimer -= dt;
    if (a.rule.escapeTimer > 0) continue;
    // Escaped: the Echoes it carried are gone for this run.
    world.events.emit('thiefEscaped', { x: a.x, y: a.y, amount: a.rule.held });
    a.rule.held = 0;
    world.despawnActor(a);
  }
}
