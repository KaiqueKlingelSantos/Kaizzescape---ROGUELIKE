import { describe, expect, it } from 'vitest';
import { BOSS_RULES } from '../src/data/balance';
import { getEnemy } from '../src/data/enemies';
import { ruleState } from '../src/sim/enemyRules';
import { openRift } from '../src/sim/arena';
import type { Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { Tile } from '../src/world/tilemap';
import { begin, bossArena, hits, record, seconds } from './bossArena';
import { step } from './helpers';

/** docs/enemy-boss-overhaul/DESFIADOR.md §5. */
const ID = 'enemy.unraveler', U = BOSS_RULES.unraveler;
const attack = (id: string) => getEnemy(ID).attacks.find((x) => x.id === id)!;
const at = (w: World, x: number, y: number): number => Math.floor(y) * w.map.width + Math.floor(x);
const tile = (w: World, x: number, y: number): number => w.map.tiles[at(w, x, y)];
const over = (boss: Actor): boolean => boss.ai!.state === 'chase';
/** Steps until the attack in hand is over; `each` runs before every tick. */
const play = (w: World, boss: Actor, each?: (i: number) => void): void => { for (let i = 0; i < seconds(8) && !over(boss); i++) { each?.(i); step(w, 1); } };
/** A cut across the room, `y` tiles below the boss, as the boss itself would leave it. */
const seam = (w: World, boss: Actor, y: number): void => {
  const { x } = boss, own = boss.y, p = w.player, px = p.x, py = p.y;
  boss.y += y;
  p.x = boss.x + 8;
  p.y = boss.y;
  begin(w, boss, 'atk.unravel_cut');
  p.x = boss.x;
  p.y = own + (y > 0 ? -9 : 9);
  play(w, boss);
  boss.x = x;
  boss.y = own;
  p.x = px;
  p.y = py;
};

describe('the single cut', () => {
  /** Runs south from before the warning to the blow. */
  const run = (phase: number): number => {
    const { w, boss, room } = bossArena(ID, 4242, phase), ev = record(w, ['hit']);
    w.player.y = room.y + 2;
    for (const atk of boss.def!.attacks) boss.ai!.cooldowns.set(atk.id, 1e9);
    step(w, seconds(0.4), { moveX: 0, moveY: 1 });
    boss.ai!.cooldowns.set('atk.unravel_cut', 0);
    let began = false;
    for (let i = 0; i < seconds(4) && !(began && over(boss)); i++) {
      if (!began && boss.ai!.state === 'windup') { began = true; boss.ai!.cooldowns.set('atk.unravel_cut', 1e9); }
      step(w, 1, { moveX: 0, moveY: 1 });
    }
    return hits(ev, w);
  };
  it('goes straight at the player in the first phase, and measures their run from the second on', () => {
    expect(run(1)).toBe(0);
    expect(run(2)).toBe(1);
  });
});

describe('the measured second cut', () => {
  const run = (turn: boolean): number => {
    const { w, boss } = bossArena(ID, 4242, 2), ev = record(w, ['hit']);
    w.player.y -= 5;
    begin(w, boss, 'atk.twin_cut');
    // Runs south the whole time; `turn` doubles back once the second line is on the floor.
    let second = -1;
    for (let i = 0; i < seconds(4) && !over(boss); i++) {
      if (boss.ai!.chainLeft === 0 && second < 0) second = i;
      const back = turn && second >= 0 && i > second + 12;
      step(w, 1, { moveX: 0, moveY: back ? -1 : 1 });
    }
    expect(second).toBeGreaterThan(0);
    return hits(ev, w);
  };
  it('goes where the player is running: straight on is hit once, turning back is not', () => {
    expect(run(false)).toBe(1);
    expect(run(true)).toBe(0);
  });
  it('goes at a player who stands still', () => {
    const { w, boss } = bossArena(ID, 4242, 2), ev = record(w, ['hit']);
    begin(w, boss, 'atk.twin_cut');
    play(w, boss);
    expect(hits(ev, w)).toBe(2);
  });
});

describe('the passage', () => {
  it('is never chosen without an open seam near the player', () => {
    const { w, boss } = bossArena(ID, 4242, 2);
    for (const atk of boss.def!.attacks) boss.ai!.cooldowns.set(atk.id, atk.id === 'atk.passage' ? 0 : 1e9);
    step(w, seconds(3));
    expect(boss.ai!.attack?.id).not.toBe('atk.passage');
  });
  it('comes out of a seam 2.2 to 6 m from the player, warns its cone 0.8 s, and leaves the pin open', () => {
    const { w, boss } = bossArena(ID, 4242, 2);
    openRift(w, [at(w, w.player.x, w.player.y - 3), at(w, w.player.x - 1, w.player.y - 3), at(w, w.player.x + 1, w.player.y - 8)], 30);
    const ev = record(w, ['telegraph', 'seam', 'hit']), p = w.player;
    begin(w, boss, 'atk.passage');
    play(w, boss, () => { if (boss.ai!.state === 'recover') expect(boss.coreExposed).toBeGreaterThan(0); });
    const rise = ev.find((e) => e.type === 'seam' && e.e.state === 'rise')!, cone = ev.find((e) => e.type === 'telegraph' && e.e.kind === 'cone')!;
    const d = Math.hypot((rise.e.x as number) - p.x, (rise.e.y as number) - p.y);
    expect(tile(w, rise.e.x as number, rise.e.y as number)).toBe(Tile.Rift);
    expect(d).toBeGreaterThanOrEqual(U.passage.near[0]);
    expect(d).toBeLessThanOrEqual(U.passage.near[1]);
    expect(cone.e.duration as number).toBeGreaterThanOrEqual(0.79);
    expect([cone.e.x, cone.e.y]).toEqual([rise.e.x, rise.e.y]);
    expect(ev.find((e) => e.type === 'hit')!.at - cone.at).toBeGreaterThanOrEqual(0.79);
    expect(hits(ev, w)).toBe(1);
  });
  it('misses whoever walks out of the cone', () => {
    const { w, boss } = bossArena(ID, 4242, 2);
    openRift(w, [at(w, w.player.x - 3, w.player.y)], 30);
    const ev = record(w, ['hit']);
    begin(w, boss, 'atk.passage');
    for (let i = 0; i < seconds(4) && !over(boss); i++) step(w, 1, { moveX: 1, moveY: 0 });
    expect(hits(ev, w)).toBe(0);
  });
});

describe('the patch', () => {
  it('leaves one side or corner sewn on, with ground outside, and whoever walks out by it is not hurt', () => {
    for (const facing of [0, 0.8, 2.4, 4]) {
      const { w, boss } = bossArena(ID, 4242, 2), ev = record(w, ['hit']), p = w.player;
      p.facing = facing;
      begin(w, boss, 'atk.patch');
      const patch = boss.rule!.patch!, cx = patch.x + 0.5, cy = patch.y + 0.5;
      expect(Math.max(Math.abs(p.x - cx), Math.abs(p.y - cy))).toBeLessThanOrEqual(0.5);
      play(w, boss);
      expect(hits(ev, w)).toBe(1);
      // The same again, walking.
      const b = bossArena(ID, 4242, 2), ev2 = record(b.w, ['hit']);
      b.w.player.facing = facing;
      begin(b.w, b.boss, 'atk.patch');
      const { gateX, gateY } = b.boss.rule!.patch!;
      for (let i = 0; i < seconds(6) && !over(b.boss); i++) step(b.w, 1, i > 20 && i < 95 ? { moveX: gateX, moveY: gateY } : {});
      expect(hits(ev2, b.w)).toBe(0);
    }
  });
  it('cuts the outline first, drops the ground inside later, and gives it all back', () => {
    const { w, boss } = bossArena(ID, 4242, 2), p = w.player;
    begin(w, boss, 'atk.patch');
    const { x, y, gateX, gateY } = boss.rule!.patch!, r = U.patch.half + 1;
    while (boss.ai!.state === 'windup') step(w, 1);
    step(w, 1);
    expect(tile(w, x - gateX * r + 0.5, y - gateY * r + 0.5)).toBe(Tile.Rift);
    expect(tile(w, x + gateX * r + 0.5, y + gateY * r + 0.5)).toBe(Tile.Floor);
    expect(tile(w, x + 1.5, y + 1.5)).toBe(Tile.Floor);
    p.x = x + gateX * (r + 3);
    p.y = y + gateY * (r + 3);
    play(w, boss);
    expect(tile(w, x + 1.5, y + 1.5)).toBe(Tile.Rift);
    step(w, seconds(U.patch.life + 0.2));
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) expect(tile(w, x + dx + 0.5, y + dy + 0.5)).toBe(Tile.Floor);
  });
  it('is not chosen when nothing leads to ground', () => {
    const { w, boss } = bossArena(ID, 4242, 2), p = w.player, r = U.patch.half + 2;
    const ring: number[] = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) ring.push(at(w, p.x + dx, p.y + dy));
    openRift(w, ring, 60);
    for (const atk of boss.def!.attacks) boss.ai!.cooldowns.set(atk.id, atk.id === 'atk.patch' ? 0 : 1e9);
    step(w, seconds(3));
    expect(boss.ai!.attack?.id).not.toBe('atk.patch');
  });
});

describe('the drawn stitch', () => {
  it('needs two open cuts, hurts beside them once, misses far from them and closes them; the cross stays', () => {
    const run = (off: number) => {
      const { w, boss, room } = bossArena(ID, 4242, 3);
      openRift(w, [at(w, room.cx + 1, room.cy + 8)], 9999);
      seam(w, boss, 3);
      seam(w, boss, 5);
      w.player.x = boss.x + 4;
      w.player.y = boss.y + 5 + off;
      const ev = record(w, ['hit', 'telegraph']);
      begin(w, boss, 'atk.stitch');
      expect(ev.filter((e) => e.type === 'telegraph' && e.e.kind === 'line')).toHaveLength(2);
      play(w, boss);
      expect(tile(w, boss.x + 4, boss.y + 5)).toBe(Tile.Floor);
      expect(tile(w, room.cx + 1, room.cy + 8)).toBe(Tile.Rift);
      return hits(ev, w);
    };
    expect(run(1.2)).toBe(1);
    expect(run(3.4)).toBe(0);
  });
  it('is not chosen with one', () => {
    const { w, boss } = bossArena(ID, 4242, 3);
    seam(w, boss, 4);
    for (const atk of boss.def!.attacks) boss.ai!.cooldowns.set(atk.id, atk.id === 'atk.stitch' ? 0 : 1e9);
    step(w, seconds(2));
    expect(boss.ai!.attack?.id).not.toBe('atk.stitch');
  });
});

describe('it lets go', () => {
  it('a stagger, a new phase and its death withdraw every warning and the patch', () => {
    const ends: Array<(w: World, b: Actor) => void> = [(w, b) => w.staggerActor(b), (w, b) => { b.hp = b.maxHp * 0.3; w.rooms.beginBossPhase(b); }, (w, b) => w.killActor(b)];
    for (const end of ends) for (const wait of [0.4, 1.6]) {
      const { w, boss } = bossArena(ID, 4242, 2), ev = record(w, ['telegraph', 'telegraphCancel', 'hit']);
      begin(w, boss, 'atk.patch');
      step(w, seconds(wait));
      end(w, boss);
      step(w, 1);
      expect(ruleState(boss).patch).toBeNull();
      const gone = new Set(ev.filter((e) => e.type === 'telegraphCancel').map((e) => e.e.id));
      for (const t of ev.filter((e) => e.type === 'telegraph' && e.at + (e.e.duration as number) > w.time)) expect(gone.has(t.e.id)).toBe(true);
      for (const atk of boss.def!.attacks) boss.ai!.cooldowns.set(atk.id, 1e9);
      step(w, seconds(3));
      expect(hits(ev, w)).toBe(0);
    }
  });
  it('the same seed gives the same fight, and its health is what it was', () => {
    const run = (): string => {
      const { w, boss } = bossArena(ID, 31, 3), ev = record(w, ['telegraph', 'seam', 'hit', 'rift']);
      for (let i = 0; i < seconds(25); i++) step(w, 1, { moveX: Math.sin(i / 50), moveY: Math.cos(i / 50) });
      return JSON.stringify([boss.x, boss.y, ev.map((e) => [e.type, e.at, e.e.x, e.e.y])]);
    };
    expect(run()).toBe(run());
    expect(getEnemy(ID).hp).toBe(3600);
    for (const id of ['atk.passage', 'atk.patch', 'atk.stitch']) expect(attack(id).telegraph).toBeGreaterThanOrEqual(1);
  });
});
