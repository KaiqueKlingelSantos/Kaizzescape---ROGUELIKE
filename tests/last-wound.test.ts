import { describe, expect, it } from 'vitest';
import { applyDamage, makePacket } from '../src/combat/damage';
import { ENEMIES } from '../src/data/enemies';
import { TEAM_ENEMY, type Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { Tile } from '../src/world/tilemap';
import { bossArena } from './bossArena';
import { LEFT_BLOWS, makeWorld, readyEnemy, step } from './helpers';

/** What hurt the hero last (docs/quality-audit/AUDITORIA.md, O3): every defeat can name its cause. */

function arena(): World {
  const w = makeWorld(4242);
  const room = w.floor.rooms[w.floor.bossRoom];
  w.rooms.state[room.index].phase = 'cleared';
  for (let y = room.cy - 9; y <= room.cy + 9; y++) for (let x = room.cx - 9; x <= room.cx + 9; x++) w.map.set(x, y, Tile.Floor);
  w.stats.maxHp = w.player.maxHp = w.player.hp = 1e6;
  w.player.x = room.cx + 0.5;
  w.player.y = room.cy + 0.5;
  w.flow.invalidate();
  return w;
}

/** Steps the fight, and calls `seen` for each blow the hero takes from something other than a lingering status. */
function watch(w: World, ticks: number, seen: () => void): void {
  w.events.on('hit', (e) => { if (e.toPlayer && !e.dot) seen(); });
  for (let i = 0; i < ticks; i++) { step(w, 1); w.player.hp = w.player.maxHp; }
}

const DAMAGING = ENEMIES.filter((d) => d.attacks.some((a) => a.damage > 0));

describe('The last wound', () => {
  it('starts empty', () => {
    expect(makeWorld().wound.cause).toBeNull();
  });

  it.each(DAMAGING.filter((d) => d.archetype !== 'boss').map((d) => d.id))('%s: every blow names the creature and one of its attacks', (id) => {
    const w = arena();
    const backs = ['enemy.bibliophage', 'enemy.broken_hourglass', 'enemy.lantern_stag', 'enemy.standard_bearer'].includes(id);
    const a: Actor = readyEnemy(w, id, backs ? 1.4 : 3);
    if (backs) a.speedMul = 0; // it would walk away from its close blow
    a.maxHp = a.hp = 1e6;
    const own = new Set([...a.def!.attacks.map((x) => x.id), ...Object.keys(LEFT_BLOWS).filter((x) => LEFT_BLOWS[x] === id)]);
    let blows = 0;
    watch(w, 60 * 25, () => {
      blows++;
      expect(w.wound.cause).toBe('enemy');
      // Something it called may be the one that lands.
      if (w.wound.by === id) expect(own.has(w.wound.attack!), `${w.wound.attack}`).toBe(true);
      else expect(ENEMIES.some((d) => d.id === w.wound.by && d.attacks.some((x) => x.id === w.wound.attack))).toBe(true);
    });
    expect(blows).toBeGreaterThan(0);
  });

  it.each(DAMAGING.filter((d) => d.archetype === 'boss').flatMap((d) => [1, 2, 3].map((p) => [d.id, p] as const)))('%s, phase %i: every blow names its attack', (id, phase) => {
    const { w, boss } = bossArena(id, 4242, phase);
    boss.speedMul = 1;
    boss.maxHp = boss.hp = 1e6;
    let blows = 0;
    watch(w, 60 * 40, () => {
      blows++;
      expect(w.wound.cause).toBe('enemy');
      expect(ENEMIES.some((d) => d.id === w.wound.by && d.attacks.some((x) => x.id === w.wound.attack)), `${w.wound.by} ${w.wound.attack}`).toBe(true);
    });
    expect(blows).toBeGreaterThan(0);
  });

  it('a burn that finishes the hero names the burn and who lit it', () => {
    const w = arena();
    w.player.hp = 30;
    applyDamage(w, w.player, makePacket({ amount: 20, sourceTeam: TEAM_ENEMY, elements: ['fire'], by: 'enemy.sporecaster', attack: 'atk.spore_volley' }));
    w.wound.cause = null;
    for (let i = 0; i < 600 && w.wound.cause === null; i++) step(w, 1);
    expect(w.wound).toMatchObject({ cause: 'status', by: 'enemy.sporecaster', element: 'fire' });
  });

  it('the ground of the world names the world', () => {
    const w = arena();
    w.map.set(Math.floor(w.player.x), Math.floor(w.player.y), Tile.Hazard);
    step(w, 90);
    expect(w.wound).toMatchObject({ cause: 'hazard', by: w.biome.id });
  });

  it('a blow that deals nothing changes nothing', () => {
    const w = arena();
    w.player.invuln = 5;
    applyDamage(w, w.player, makePacket({ amount: 20, sourceTeam: TEAM_ENEMY, by: 'enemy.thornling', attack: 'atk.thorn_swipe' }));
    expect(w.wound.cause).toBeNull();
  });
});
