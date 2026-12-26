import { describe, expect, it } from 'vitest';
import { BOSS_RULES } from '../src/data/balance';
import { lightWax, raiseWall } from '../src/sim/twins';
import type { Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { Tile } from '../src/world/tilemap';
import { begin, bossArena, hits, only, record, seconds } from './bossArena';
import { DT, step } from './helpers';

const T = BOSS_RULES.waxTwins;
const EMBER = 'enemy.wax_ember', TALLOW = 'enemy.wax_tallow';

/** Ember at the center, Tallow 4 m north of her, the player 6 m east; both stand still and hold their blows. */
function pair(phase = 1) {
  const { w, room, boss: ember } = bossArena(EMBER, 4242, phase);
  const tallow = w.spawnEnemy(TALLOW, room.cx, room.cy - 4, { room: room.index });
  tallow.ai!.state = 'chase';
  tallow.phase = phase;
  tallow.speedMul = 0;
  ember.maxHp = tallow.maxHp = ember.hp = tallow.hp = 1e6;
  for (const a of [ember, tallow]) only(a, '');
  return { w, room, ember, tallow };
}
const waxAt = (w: World): number => w.waxTiles.length;
const until = (w: World, ok: () => boolean, max = 600): void => { for (let i = 0; i < max && !ok(); i++) step(w, 1); expect(ok()).toBe(true); };
const busy = (a: Actor): boolean => a.ai!.state === 'windup' || a.ai!.state === 'active';

describe('The Wax Twins take turns', () => {
  it('never prepare or strike at the same time', () => {
    for (const phase of [1, 2, 3]) {
      const { w, ember, tallow } = pair(phase);
      for (const a of [ember, tallow]) a.ai!.cooldowns.clear();
      let both = 0, each = 0;
      for (let i = 0; i < seconds(40); i++) {
        step(w, 1);
        if (busy(ember) && busy(tallow)) both++;
        if (busy(ember) || busy(tallow)) each++;
      }
      expect(both).toBe(0);
      expect(each).toBeGreaterThan(seconds(10));
    }
  });
});

describe('Lit wax', () => {
  function wall() {
    const s = pair();
    begin(s.w, s.tallow, 'atk.wax_wall');
    until(s.w, () => waxAt(s.w) > 0);
    const wax = s.tallow.rule!.walls[0];
    return { ...s, wax };
  }

  it('stands for a moment after fire touches it, then bursts and is gone', () => {
    const { w, wax } = wall();
    const ev = record(w, ['waxLit', 'lineStrike']);
    const at = wax.tiles[2];
    const x = (at % w.map.width) + 0.5, y = Math.floor(at / w.map.width) + 0.5;
    lightWax(w, x, y);
    lightWax(w, x, y);
    expect(ev.filter((e) => e.type === 'waxLit')).toHaveLength(1);
    step(w, seconds(T.burn.time) - 3);
    expect(w.map.tiles[at]).toBe(Tile.Wax);
    expect(ev.filter((e) => e.type === 'lineStrike')).toHaveLength(0);
    step(w, 6);
    expect(w.map.tiles[at]).toBe(Tile.Floor);
    expect(ev.filter((e) => e.type === 'lineStrike')).toHaveLength(1);
  });

  it('hurts whoever is within a meter of it and nobody two meters off', () => {
    for (const [off, n] of [[0.95, 1], [T.burn.width / 2 + 0.6, 0], [2, 0]] as const) {
      const { w, wax } = wall();
      const mid = wax.length / 2, nx = -Math.sin(wax.angle), ny = Math.cos(wax.angle);
      w.player.x = wax.x + Math.cos(wax.angle) * mid + nx * off;
      w.player.y = wax.y + Math.sin(wax.angle) * mid + ny * off;
      const ev = record(w, ['hit']);
      const i = wax.tiles[0];
      lightWax(w, (i % w.map.width) + 0.5, Math.floor(i / w.map.width) + 0.5);
      step(w, seconds(T.burn.time + 0.2));
      expect(hits(ev, w), `${off} m`).toBe(n);
    }
  });

  it('is lit by her jet and by what she spits, and by nothing else', () => {
    for (const id of ['atk.fire_jet', 'atk.ember_spit']) {
      const { w, ember, tallow } = pair();
      w.player.x = ember.x + 5;
      const ev = record(w, ['waxLit']);
      lightWax(w, ember.x + 1, ember.y);
      expect(ev).toHaveLength(0);
      begin(w, ember, id);
      raiseWall(w, tallow, ember.x + 3, ember.y - 3.5, Math.PI / 2, 7, 9);
      until(w, () => ev.length > 0, seconds(4));
      expect(tallow.rule!.walls[0].lit).toBe(true);
    }
  });
});

describe('Tallow pours herself out', () => {
  it('lands where the circle was, not where the player went, and opens', () => {
    const { w, tallow } = pair();
    const ev = record(w, ['telegraph', 'hit']);
    begin(w, tallow, 'atk.tallow_surge');
    const t = ev.filter((e) => e.type === 'telegraph').at(-1)!.e as { x: number; y: number; radius: number };
    expect(Math.hypot(t.x - w.player.x, t.y - w.player.y)).toBeLessThan(0.2);
    w.player.y += t.radius + 0.6;
    until(w, () => tallow.ai!.state === 'recover');
    expect(Math.hypot(tallow.x - t.x, tallow.y - t.y)).toBeLessThan(0.4);
    expect(hits(ev, w)).toBe(0);
    expect(tallow.coreExposed).toBeGreaterThan(0.8);
  });

  it('crushes whoever stays', () => {
    const { w, tallow } = pair();
    const ev = record(w, ['hit']);
    begin(w, tallow, 'atk.tallow_surge');
    until(w, () => tallow.ai!.state === 'recover');
    expect(hits(ev, w)).toBe(1);
  });
});

describe('The corridor (both of them)', () => {
  it('raises two walls beside the player, open at both ends, and only then does she breathe', () => {
    const { w, ember, tallow } = pair(2);
    w.player.x = ember.x + 5;
    const ev = record(w, ['telegraph']);
    begin(w, tallow, 'atk.wax_channel');
    expect(ev.filter((e) => e.e.kind === 'line')).toHaveLength(2);
    until(w, () => waxAt(w) > 0);
    expect(ember.ai!.state).toBe('chase');
    const { map } = w, py = Math.floor(w.player.y);
    for (let x = Math.floor(ember.x) + 1; x < Math.floor(w.player.x) + 6; x++) expect(map.get(x, py)).not.toBe(Tile.Wax);
    const rows = new Set(tallow.rule!.walls.flatMap((q) => q.tiles.map((i) => Math.floor(i / map.width))));
    expect(rows.size).toBe(2);
    until(w, () => ember.ai!.state === 'windup', seconds(1));
    expect(ember.ai!.attack!.id).toBe('atk.fire_jet');
  });
});

describe("The candle's turn (both of them)", () => {
  function vigil() {
    const s = pair(3);
    s.tallow.x = s.ember.x + 0.5; s.tallow.y = s.ember.y - 1.5;
    const ev = record(s.w, ['telegraph', 'enemyBeam', 'hit', 'waxLit']);
    begin(s.w, s.ember, 'atk.candle_turn');
    return { ...s, ev };
  }

  it('begins behind her, marks where, and comes round once', () => {
    const { w, ember, ev } = vigil();
    const dir = Math.atan2(w.player.y - ember.y, w.player.x - ember.x);
    const start = ev.filter((e) => e.type === 'telegraph' && e.e.kind === 'line' && (e.e.radius as number) > 8);
    expect(start).toHaveLength(1);
    expect(Math.cos((start[0].e.angle as number) - dir)).toBeCloseTo(-1, 2);
    until(w, () => ember.ai!.state === 'recover', seconds(9));
    const angles = ev.filter((e) => e.type === 'enemyBeam').map((e) => Math.atan2((e.e.y1 as number) - (e.e.y0 as number), (e.e.x1 as number) - (e.e.x0 as number)));
    let turned = 0;
    for (let i = 1; i < angles.length; i++) turned += Math.atan2(Math.sin(angles[i] - angles[i - 1]), Math.cos(angles[i] - angles[i - 1]));
    expect(Math.abs(turned)).toBeGreaterThan(Math.PI * 1.95);
    expect(Math.abs(turned)).toBeLessThan(Math.PI * 2.05);
  });

  it('hits once in the open, and never behind the wax Tallow raises', () => {
    const open = vigil();
    // Between two of the screens.
    const base = Math.atan2(open.w.player.y - open.ember.y, open.w.player.x - open.ember.x);
    open.w.player.x = open.ember.x + Math.cos(base + Math.PI / 3) * 6.4;
    open.w.player.y = open.ember.y + Math.sin(base + Math.PI / 3) * 6.4;
    until(open.w, () => open.ember.ai!.state === 'recover', seconds(9));
    expect(hits(open.ev, open.w)).toBe(1);
    for (let k = 0; k < 3; k++) {
      const { w, ember, tallow, ev } = vigil();
      const a = base + (k * Math.PI * 2) / 3;
      w.player.x = ember.x + Math.cos(a) * 6.4;
      w.player.y = ember.y + Math.sin(a) * 6.4;
      until(w, () => ember.ai!.state === 'recover', seconds(9));
      expect(tallow.rule!.walls.length).toBeGreaterThanOrEqual(3);
      expect(hits(ev, w), `screen ${k}`).toBe(0);
      expect(ev.filter((e) => e.type === 'waxLit').length).toBe(3);
    }
  });

  it('the screens close over the black water: a pool leaves no hole to be hit through', () => {
    for (let k = 0; k < 3; k++) {
      const s = pair(3);
      s.tallow.x = s.ember.x + 0.5; s.tallow.y = s.ember.y - 1.5;
      for (let y = s.room.y; y < s.room.y + s.room.h; y++) for (let x = s.room.x; x < s.room.x + s.room.w; x++) if (s.w.map.get(x, y) === Tile.Floor) s.w.map.set(x, y, Tile.Hazard);
      const ev = record(s.w, ['hit']);
      begin(s.w, s.ember, 'atk.candle_turn');
      const a = Math.atan2(s.w.player.y - s.ember.y, s.w.player.x - s.ember.x) + (k * Math.PI * 2) / 3;
      s.w.player.x = s.ember.x + Math.cos(a) * 6.4;
      s.w.player.y = s.ember.y + Math.sin(a) * 6.4;
      until(s.w, () => s.ember.ai!.state === 'recover', seconds(9));
      expect(ev.filter((e) => e.e.targetId === s.w.player.id && (e.e.amount as number) >= 10), `screen ${k}`).toHaveLength(0);
    }
  });

  it('needs both of them lit', () => {
    const { w, ember, tallow } = pair(3);
    w.killActor(tallow);
    expect(tallow.ai!.state).toBe('dormant');
    only(ember, 'atk.candle_turn');
    let used = false;
    for (let i = 0; i < seconds(T.snuffWindow - 0.5); i++) { step(w, 1); used ||= busy(ember); }
    expect(used).toBe(false);
  });

  it('stops at once when she is put out', () => {
    const { w, ember, ev } = vigil();
    until(w, () => ember.ai!.state === 'active');
    step(w, 20);
    w.killActor(ember);
    const n = ev.filter((e) => e.type === 'enemyBeam').length;
    step(w, seconds(1));
    expect(ev.filter((e) => e.type === 'enemyBeam')).toHaveLength(n);
  });
});

it('no puddle forms once they have both fallen', () => {
  const { w, ember, tallow } = pair(2);
  const ev = record(w, ['arenaWarning', 'arenaChanged']);
  until(w, () => ev.length > 0);
  w.killActor(tallow);
  w.killActor(ember);
  expect(ember.alive || tallow.alive).toBe(false);
  step(w, seconds(T.puddleWarn + 0.2));
  expect(ev.filter((e) => e.type === 'arenaChanged')).toHaveLength(0);
});

it('the same seed gives the same fight', () => {
  const play = (): number[] => {
    const { w, ember, tallow } = pair(3);
    for (const a of [ember, tallow]) { a.ai!.cooldowns.clear(); a.speedMul = 1; }
    step(w, Math.ceil(20 / DT));
    return [ember.x, ember.y, tallow.x, tallow.y, w.waxTiles.length, w.player.hp];
  };
  expect(play()).toEqual(play());
});
