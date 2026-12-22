import { describe, expect, it } from 'vitest';
import { COMBAT } from '../src/data/balance';
import { getSigil } from '../src/data/sigils';
import { compileLoom } from '../src/magic/compiler';
import { TEAM_ENEMY } from '../src/sim/types';
import { spawnCast } from '../src/sim/spells';
import type { World } from '../src/sim/world';
import { makeWorld, step } from './helpers';

const ORBIT = compileLoom([getSigil('sigil.multishot'), getSigil('sigil.orbit_shards')]).casts[0];
const castOrbit = (w: World): void => spawnCast(w, ORBIT, w.player.x, w.player.y, 1, 0, 1);

function hostile(w: World, x: number, y: number): void {
  w.spawnProjectile({ team: TEAM_ENEMY, x, y, vx: 0, vy: 0, radius: 0.2, life: 5, packet: { ...w.orbitals[0].packet, sourceTeam: TEAM_ENEMY } });
}

describe('Orbiting shards', () => {
  it('never exceed the cap: a new ring replaces the oldest shards', () => {
    const w = makeWorld();
    castOrbit(w);
    const oldest = w.orbitals[0].id;
    for (let i = 0; i < 40; i++) castOrbit(w);
    expect(w.orbitals.length).toBe(COMBAT.orbitalCap);
    expect(w.orbitals.some((o) => o.id === oldest)).toBe(false);
    const newest = Math.max(...w.orbitals.map((o) => o.id));
    castOrbit(w);
    expect(Math.max(...w.orbitals.map((o) => o.id))).toBeGreaterThan(newest);
    expect(w.orbitals.length).toBe(COMBAT.orbitalCap);
  });

  it('one cast stays far below the cap', () => {
    const w = makeWorld();
    castOrbit(w);
    expect(w.orbitals.length).toBeGreaterThan(0);
    expect(w.orbitals.length).toBeLessThanOrEqual(12);
  });

  it('block an enemy projectile that touches a shard and let a distant one pass', () => {
    const w = makeWorld();
    castOrbit(w);
    step(w, 1);
    const o = w.orbitals[0];
    hostile(w, o.x, o.y);
    hostile(w, w.player.x, w.player.y + 5);
    step(w, 1);
    expect(w.projectiles.filter((p) => p.active && p.team === TEAM_ENEMY).length).toBe(1);
  });
});
