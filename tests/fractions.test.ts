import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../src/data/enemies';
import { ACTOR_FRACTIONS, AI_FRACTIONS, EMPTY_INPUT, PROJECTILE_FRACTIONS } from '../src/sim/world';
import { RULE_FRACTIONS } from '../src/sim/enemyRules';
import { DT, makeWorld } from './helpers';

/**
 * A number born 0 is stored as an integer, and its first fraction makes V8 throw away every optimized function that reads the object
 * (docs/quality-audit/TECNICA.md). The fields that take fractions are told to it before the first fight, so the list must be whole.
 */
describe('fields that take fractions are born for them (PRF-4)', () => {
  it('no field of a fight takes a fraction without being on the list', () => {
    const lists: Record<string, readonly string[]> = { actor: ACTOR_FRACTIONS, ai: AI_FRACTIONS, rule: RULE_FRACTIONS, projectile: PROJECTILE_FRACTIONS };
    const missing = new Set<string>();
    const look = (kind: string, o: object | null): void => {
      if (o) for (const [k, v] of Object.entries(o)) if (typeof v === 'number' && !Number.isInteger(v) && Number.isFinite(v) && !lists[kind].includes(k)) missing.add(`${kind}.${k}`);
    };
    const ids = ENEMIES.map((e) => e.id);
    for (let g = 0; g < ids.length; g += 6) {
      const w = makeWorld(8919 + g), room = w.floor.rooms.find((r) => r.type === 'combat' && r.spawnPoints.length > 0)!;
      w.player.x = room.cx;
      w.player.y = room.cy;
      for (let i = 0; i < 12; i++) {
        const sp = room.spawnPoints[i % room.spawnPoints.length], a = w.spawnEnemy(ids[(g + (i % 6)) % ids.length], sp.x, sp.y, { room: room.index, elite: i % 5 === 0 });
        a.hp = a.maxHp = 1e6;
      }
      for (let t = 0; t < 600; t++) {
        const turn = t * 0.05;
        w.update(DT, { ...EMPTY_INPUT, castHeld: true, moveX: Math.cos(turn * 0.3) * 0.5, moveY: Math.sin(turn * 0.3) * 0.5, aimX: w.player.x + Math.cos(turn) * 6, aimY: w.player.y + Math.sin(turn) * 6, dashPressed: t % 90 === 0 });
        w.player.invuln = 10;
        w.player.hp = w.player.maxHp;
        if (t % 4) continue;
        for (const a of w.actors) { look('actor', a); look('ai', a.ai); look('rule', a.rule); }
        for (const p of w.projectiles) if (p.active) look('projectile', p);
      }
    }
    expect([...missing].sort()).toEqual([]);
  }, 60_000);
});
