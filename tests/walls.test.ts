import { describe, expect, it } from 'vitest';
import { makePacket } from '../src/combat/damage';
import { castChain, explode } from '../src/sim/deliveries';
import type { Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { Tile } from '../src/world/tilemap';
import { makeWorld, readyEnemy, step } from './helpers';

/** How spells and enemies behave against walls, obstacles and chasms (studio audit, phase 1). */

const start = (w: World) => w.floor.rooms[w.floor.startRoom];

/** Stands the player against the start room's west wall and returns that room. */
function atWestWall(w: World): void {
  const r = start(w);
  let y = r.y + 2;
  while (w.map.get(r.x - 1, y) !== Tile.Wall || w.map.get(r.x - 1, y + 1) !== Tile.Wall) y++;
  w.player.x = r.x + 0.401;
  w.player.y = y + 0.5;
}

function weave(w: World, id: string): void {
  w.run.loom.fill(null);
  w.run.loom[0] = id;
  w.run.recompile();
}

const fits = (w: World, a: Actor): boolean => w.map.circleFree(a.x, a.y, a.radius, a.def?.flying ? w.map.flyablePredicate : w.map.walkablePredicate);

describe('Placed spells against a wall', () => {
  it.each(['sigil.rune_burst', 'sigil.mire_field', 'sigil.glyph_mine'])('%s still appears when cast straight into the wall one is touching', (id) => {
    const w = makeWorld();
    atWestWall(w);
    weave(w, id);
    let blasts = 0;
    w.events.on('explosion', () => blasts++);
    const mana = w.ps.mana;
    step(w, 2, { castHeld: true, aimX: w.player.x - 3, aimY: w.player.y });
    expect(w.ps.mana).toBeLessThan(mana);
    expect(blasts + w.areas.length + w.traps.length).toBeGreaterThan(0);
    for (const o of [...w.areas, ...w.traps]) expect(w.map.solidAt(o.x, o.y)).toBe(false);
  });
});

describe('Pulls', () => {
  it.each([['an obstacle', Tile.Obstacle], ['a chasm', Tile.Rift]])('Gravity Well never drags a ground enemy into %s', (_name, tile) => {
    for (const id of ['enemy.thornling', 'enemy.barkhide', 'enemy.sporecaster']) {
      for (let dy = -4; dy <= 4; dy++) {
        const w = makeWorld();
        const r = start(w);
        weave(w, 'sigil.gravity_well');
        w.player.maxHp = w.player.hp = 99999;
        const ox = r.x + 5, oy = r.y + 5;
        w.map.set(ox, oy, tile);
        w.map.set(ox, oy + 1, tile);
        w.flow.invalidate();
        w.player.x = r.x + 9.5;
        w.player.y = r.y + 5.5;
        const e = readyEnemy(w, id, 0, 0);
        e.maxHp = e.hp = 1e6;
        e.x = ox - 1.3;
        e.y = oy + 1 + dy * 0.3;
        if (!fits(w, e)) continue;
        const aim = { aimX: ox + 1.6, aimY: oy + 1 };
        step(w, 1, { castHeld: true, ...aim });
        for (let i = 0; i < 200; i++) {
          step(w, 1, aim);
          expect(fits(w, e), `${id} dy ${dy} tick ${i}`).toBe(true);
        }
      }
    }
  });

  it('still pulls an enemy in the open', () => {
    const w = makeWorld();
    const r = start(w);
    weave(w, 'sigil.gravity_well');
    w.player.x = r.x + 2.5;
    w.player.y = r.cy + 0.5;
    const e = readyEnemy(w, 'enemy.sporecaster', 0, 0);
    e.maxHp = e.hp = 1e6;
    e.ai!.state = 'stagger';
    e.ai!.timer = 99;
    e.x = w.player.x + 7;
    e.y = w.player.y;
    const well = w.player.x + 5;
    step(w, 1, { castHeld: true, aimX: well, aimY: w.player.y });
    step(w, 60, { aimX: well, aimY: w.player.y });
    expect(Math.abs(e.x - well)).toBeLessThan(1);
  });
});

describe('A latched gargoyle', () => {
  it('never lets go inside a wall', () => {
    const w = makeWorld();
    atWestWall(w);
    const p = w.player;
    p.maxHp = p.hp = 9999;
    const x = p.x, y = p.y;
    const e = readyEnemy(w, 'enemy.gargoyle', 1, 0);
    let state = '';
    w.events.on('latch', (l) => { state = l.attached ? 'on' : 'off'; });
    for (let i = 0; i < 1800 && state !== 'off'; i++) { p.x = x; p.y = y; step(w, 1, { aimX: x + 3, aimY: y }); }
    expect(state).toBe('off');
    expect(fits(w, e)).toBe(true);
  });
});

describe('Flyers hovering over an obstacle', () => {
  const hover = (w: World): Actor => {
    const r = start(w);
    const ox = r.x + 5, oy = r.y + 5;
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) w.map.set(ox + x, oy + y, Tile.Obstacle);
    const e = readyEnemy(w, 'enemy.gloomwing', 0, 0);
    e.x = ox + 1;
    e.y = oy + 1;
    e.maxHp = e.hp = 1000;
    // One tick puts it in the spatial index at its new place.
    const x = e.x, y = e.y;
    step(w, 1);
    e.x = x;
    e.y = y;
    return e;
  };

  it('are hit by explosions around them', () => {
    const w = makeWorld();
    const e = hover(w);
    for (let k = 0; k < 16; k++) {
      const hp = e.hp;
      const a = (k / 16) * Math.PI * 2;
      explode(w, e.x + Math.cos(a) * 1.8, e.y + Math.sin(a) * 1.8, 2.4, makePacket({ amount: 10, sourceTeam: 0 }), 0);
      expect(e.hp, `from ${k}`).toBeLessThan(hp);
    }
  });

  it('are reached by chains', () => {
    const w = makeWorld();
    const e = hover(w);
    weave(w, 'sigil.arc_chain');
    const node = w.run.compiled.casts[0].nodes[0];
    castChain(w, e.x - 4, e.y, 1, 0, node, makePacket({ amount: 10, sourceTeam: 0 }), 0, 1);
    expect(e.hp).toBeLessThan(1000);
  });

  it('but a real wall in between still protects them', () => {
    const w = makeWorld();
    const r = start(w);
    const e = hover(w);
    for (let y = r.y; y < r.y + r.h; y++) w.map.set(r.x + 3, y, Tile.Wall);
    explode(w, r.x + 2.5, e.y, 6, makePacket({ amount: 10, sourceTeam: 0 }), 0);
    expect(e.hp).toBe(1000);
  });
});
