import { describe, expect, it } from 'vitest';
import { BOSS_RULES } from '../src/data/balance';
import type { WeaponClass } from '../src/data/gear';
import { MOVESETS } from '../src/data/movesets';
import { echoState } from '../src/sim/bossRules';
import { echoWeapon } from '../src/sim/habits';
import type { Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { Tile } from '../src/world/tilemap';
import { begin, bossArena, hits, only, record, seconds } from './bossArena';
import { DT, step } from './helpers';

/** docs/enemy-boss-overhaul/SEU_ECO.md §5. */
const E = BOSS_RULES.echo;
const WEAPON = 'atk.echo_weapon', STEPS = 'atk.echo_steps', HANDS = 'atk.echo_hands';

function duel(phase = 1, seed = 4242) {
  const s = bossArena('enemy.echo', seed, phase);
  const st = echoState(s.w, s.boss);
  hold(s.boss);
  return { ...s, st, mid: { x: s.room.cx, y: s.room.cy } };
}
const hold = (a: Actor): void => { for (const atk of a.def!.attacks) a.ai!.cooldowns.set(atk.id, 1e9); };
/** The player goes in a straight line, by hand, at walking pace. */
function walk(w: World, x: number, y: number, speed = 6): void {
  const p = w.player, d = Math.hypot(x - p.x, y - p.y), n = Math.max(1, Math.round(d / speed / DT)), sx = (x - p.x) / n, sy = (y - p.y) / n;
  for (let i = 0; i < n; i++) { p.x += sx; p.y += sy; step(w, 1); }
}
const put = (w: World, x: number, y: number): void => { w.player.x = x; w.player.y = y; };
/** The player casts from here (what the Echo watches: a counter and an element). */
function castAt(w: World, x: number, y: number, wait = 0.3): void {
  put(w, x, y);
  w.ps.actSerial++;
  w.ps.actElement = 'fire';
  step(w, seconds(wait));
}
const finish = (w: World, a: Actor): void => { for (let i = 0; i < 900 && (a.ai!.state === 'windup' || a.ai!.state === 'active'); i++) step(w, 1); };

describe('Your Echo: what you carry', () => {
  const wants: Record<WeaponClass, object> = {
    sword: { shape: 'arc', reach: 2.5, arcDeg: 130 }, dagger: { shape: 'arc', reach: 1.9, arcDeg: 100 }, axe: { shape: 'arc', reach: 2.7, arcDeg: 150 },
    spear: { shape: 'line', reach: 3.8, width: 0.55 }, staff: { shape: 'ring', reach: 2.5 }, grimoire: { shape: 'circle', reach: 2.3 },
  };

  it('strikes over the ground the weapon of the player covers, whichever it is', () => {
    const { w } = duel();
    for (const k of Object.keys(wants) as WeaponClass[]) {
      w.run.moves = MOVESETS[k];
      expect(echoWeapon(w), k).toMatchObject(wants[k]);
    }
    w.run.moves = null;
    expect(echoWeapon(w)).toMatchObject({ shape: 'arc', reach: w.run.strike.reach, arcDeg: w.run.strike.arcDeg });
  });

  it('hurts inside that ground and nowhere else', () => {
    // [weapon, metres ahead, metres to the side, is it hit?]
    const cases: Array<[WeaponClass | null, number, number, boolean]> = [
      ['sword', 2.4, 0, true], ['sword', 3.4, 0, false], ['sword', -1.6, 0, false], ['spear', 3.6, 0, true], ['spear', 2, 1.4, false],
      ['staff', -2, 0, true], ['staff', 3.4, 0, false], ['grimoire', 5, 0, true], [null, 2, 0, true],
    ];
    for (const [k, ahead, side, hit] of cases) {
      const { w, boss, mid } = duel();
      w.run.moves = k ? MOVESETS[k] : null;
      put(w, mid.x + (k === 'grimoire' ? 5 : 2), mid.y);
      const ev = record(w, ['hit']);
      begin(w, boss, WEAPON);
      const c = Math.cos(boss.facing), s = Math.sin(boss.facing);
      put(w, mid.x + c * ahead - s * side, mid.y + s * ahead + c * side);
      finish(w, boss);
      expect(hits(ev, w), `${k} ${ahead},${side}`).toBe(hit ? 1 : 0);
    }
  });

  it('takes the shape, never the strength', () => {
    const { w, boss, mid } = duel();
    w.stats.strikeDamage = 9999;
    w.run.moves = MOVESETS.axe;
    put(w, mid.x + 2, mid.y);
    const ev = record(w, ['hit']);
    begin(w, boss, WEAPON);
    finish(w, boss);
    expect(ev).toHaveLength(1);
    expect(ev[0].e.amount as number).toBeLessThanOrEqual(16);
  });

  it('comes in for a player out of its reach, and says from the first moment where it will strike', () => {
    const { w, boss, mid } = duel(), ev = record(w, ['telegraph', 'echoBlow', 'hit']);
    w.run.moves = MOVESETS.sword;
    put(w, mid.x + 6.5, mid.y);
    begin(w, boss, WEAPON);
    const cone = ev.find((e) => e.e.kind === 'cone')!;
    expect(cone.e.duration as number).toBeGreaterThan(0.85);
    expect((cone.e.x as number) - mid.x).toBeCloseTo(6.5 - 2.5 * E.weapon.near, 0);
    finish(w, boss);
    const blow = ev.find((e) => e.type === 'echoBlow')!;
    for (const k of ['x', 'y', 'angle'] as const) expect(blow.e[k] as number).toBeCloseTo(cone.e[k] as number, 2);
    expect(hits(ev, w)).toBe(1);
  });

  it('strikes twice, as you do: the second blow has its own warning and goes where the player went', () => {
    const { w, boss, mid } = duel(), ev = record(w, ['telegraph', 'echoBlow', 'hit']);
    w.run.moves = MOVESETS.sword;
    put(w, mid.x + 2, mid.y);
    begin(w, boss, WEAPON);
    put(w, mid.x + 1, mid.y + 5.5);
    for (let i = 0; i < seconds(4) && boss.ai!.state !== 'chase'; i++) step(w, 1);
    const cones = ev.filter((e) => e.e.kind === 'cone'), blows = ev.filter((e) => e.type === 'echoBlow');
    expect(blows).toHaveLength(2);
    expect(cones).toHaveLength(2);
    expect(blows[1].at - cones[1].at).toBeGreaterThanOrEqual(0.65);
    expect(hits(ev, w)).toBe(1);
  });

  it('stays where it is when there is no ground to come in over, or the player is too far', () => {
    for (const cut of [true, false]) {
      const { w, room, boss, mid } = duel();
      w.run.moves = MOVESETS.sword;
      if (cut) for (let y = room.y; y < room.y + room.h; y++) w.map.set(Math.floor(mid.x + 3), y, Tile.Rift);
      put(w, mid.x + (cut ? 6.5 : 8.2), mid.y);
      only(boss, WEAPON);
      step(w, seconds(2));
      expect(boss.ai!.state).toBe('chase');
    }
  });
});

describe('Your Echo: your steps', () => {
  /** The player walks an L: 5 m south, 4 m west. */
  function walked(seed = 4242, phase = 1) {
    const s = duel(phase, seed);
    put(s.w, s.mid.x + 5, s.mid.y - 4);
    step(s.w, seconds(3));
    walk(s.w, s.mid.x + 5, s.mid.y + 1);
    walk(s.w, s.mid.x + 1, s.mid.y + 1);
    return s;
  }

  it('runs the way the player came, to where they stood, and stops there with its core open', () => {
    const { w, boss, mid } = walked(), tele = record(w, ['telegraph']), end = { x: w.player.x, y: w.player.y };
    begin(w, boss, STEPS);
    const strips = tele.filter((t) => t.e.kind === 'line');
    expect(strips.length).toBeGreaterThanOrEqual(2);
    for (const t of strips) expect(t.e.width).toBeCloseTo(boss.radius * 2);
    put(w, mid.x - 6, mid.y - 5);
    let off = 0;
    while (boss.ai!.state === 'windup') step(w, 1);
    expect(Math.hypot(boss.x - mid.x - 5, boss.y - mid.y + 4)).toBeLessThan(1);
    while (boss.ai!.state === 'active') {
      // On the L, never across it.
      off = Math.max(off, Math.min(Math.abs(boss.x - mid.x - 5), Math.abs(boss.y - mid.y - 1)));
      step(w, 1);
    }
    expect(off).toBeLessThan(0.5);
    expect(Math.hypot(boss.x - end.x, boss.y - end.y)).toBeLessThan(0.4);
    step(w, 1);
    expect(boss.ai!.state).toBe('hesitate');
    expect(boss.coreExposed).toBeGreaterThan(0.6);
    step(w, seconds(E.hesitate + 0.1));
    expect(boss.ai!.state).toBe('chase');
  });

  it('strikes once whoever goes back, never whoever goes on', () => {
    const back = walked(), b = record(back.w, ['hit']);
    begin(back.w, back.boss, STEPS);
    put(back.w, back.mid.x + 5, back.mid.y);
    finish(back.w, back.boss);
    expect(hits(b, back.w)).toBe(1);

    const on = walked(), o = record(on.w, ['hit']);
    begin(on.w, on.boss, STEPS);
    walk(on.w, on.mid.x - 6, on.mid.y + 1);
    finish(on.w, on.boss);
    expect(hits(o, on.w)).toBe(0);
  });

  it('has nothing to repeat for a player who has hardly moved', () => {
    const { w, boss, mid } = duel();
    put(w, mid.x + 5, mid.y);
    step(w, seconds(3));
    walk(w, mid.x + 5, mid.y + 2);
    only(boss, STEPS);
    step(w, seconds(1));
    expect(boss.ai!.state).toBe('chase');
  });

  it('thrown off balance on the way, it lets the path go and stands on firm ground', () => {
    const { w, boss, mid } = walked(), ev = record(w, ['telegraphCancel']);
    begin(w, boss, STEPS);
    put(w, mid.x - 6, mid.y - 5);
    while (boss.ai!.state === 'windup') step(w, 1);
    step(w, seconds(0.15));
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) w.map.set(Math.floor(boss.x) + x, Math.floor(boss.y) + y, Tile.Rift);
    w.staggerActor(boss);
    step(w, 2);
    expect(boss.ai!.state).toBe('stagger');
    expect(ev.length).toBeGreaterThan(0);
    expect(w.map.circleFree(boss.x, boss.y, boss.radius, w.map.walkablePredicate)).toBe(true);
    expect(echoState(w, boss).steps).toBeNull();
  });
});

describe('Your Echo: your hands', () => {
  function threw(phase = 2) {
    const s = duel(phase);
    castAt(s.w, s.mid.x + 5, s.mid.y - 4, 0.25);
    castAt(s.w, s.mid.x + 5, s.mid.y - 3.6, 0.25); // too near the last to be another place
    castAt(s.w, s.mid.x + 5, s.mid.y + 1, 0.4);
    castAt(s.w, s.mid.x - 1, s.mid.y + 4, 0.2);
    put(s.w, s.mid.x - 6, s.mid.y - 4);
    return s;
  }

  it('a shade of the player throws from each place, in the order and rhythm of the casts', () => {
    const { w, boss, mid } = threw(), ev = record(w, ['hands']);
    begin(w, boss, HANDS);
    finish(w, boss);
    const up = ev.filter((e) => e.e.state === 'raised'), shots = ev.filter((e) => e.e.state === 'shot');
    expect(up).toHaveLength(3);
    expect(shots.map((s) => [Math.round((s.e.x as number) - mid.x), Math.round((s.e.y as number) - mid.y)])).toEqual([[5, -4], [5, 1], [-1, 4]]);
    // Of two casts from one place the last counts: 0.25 s, then 0.4 s between them.
    expect(shots[1].at - shots[0].at).toBeCloseTo(0.25, 1);
    expect(shots[2].at - shots[1].at).toBeCloseTo(0.4, 1);
    for (const s of shots) expect(s.e.element).toBe('fire');
  });

  it('each says where it will throw 0.45 s before it does', () => {
    const { w, boss } = threw(), ev = record(w, ['hands', 'telegraph']);
    begin(w, boss, HANDS);
    finish(w, boss);
    for (const s of ev.filter((e) => e.e.state === 'shot')) {
      const line = ev.find((e) => e.type === 'telegraph' && e.e.kind === 'line' && e.e.x === s.e.x && e.e.y === s.e.y)!;
      expect(s.at - line.at).toBeGreaterThanOrEqual(0.43);
      expect(line.e.angle).toBeCloseTo(s.e.angle as number);
    }
  });

  it('one the player walks into comes apart and throws nothing', () => {
    const { w, boss, mid } = threw(), ev = record(w, ['hands']);
    begin(w, boss, HANDS);
    put(w, mid.x + 5, mid.y + 1.5);
    finish(w, boss);
    expect(ev.filter((e) => e.e.state === 'broken')).toHaveLength(1);
    expect(ev.filter((e) => e.e.state === 'shot')).toHaveLength(2);
  });

  it('needs two places, and is not learnt before phase 2', () => {
    for (const s of [threw(1), duel(2)]) {
      castAt(s.w, s.mid.x + 5, s.mid.y - 4);
      if (s.boss.phase === 2) put(s.w, s.mid.x - 5, s.mid.y);
      only(s.boss, HANDS);
      step(s.w, seconds(1));
      expect(s.boss.ai!.state).toBe('chase');
    }
  });

  it('goes with the Echo\'s balance', () => {
    const { w, boss } = threw(), ev = record(w, ['hands']);
    begin(w, boss, HANDS);
    step(w, seconds(0.3));
    w.staggerActor(boss);
    step(w, seconds(3));
    expect(ev.filter((e) => e.e.state === 'shot')).toHaveLength(0);
    expect(ev.filter((e) => e.e.state === 'gone')).toHaveLength(3);
  });
});

describe('Your Echo: how you fight', () => {
  /** A player who only ever stands so far off, walking round it. */
  function kept(dist: number, phase: number): number {
    const { w, boss } = duel(phase);
    boss.speedMul = 1;
    let sum = 0, n = 0;
    for (let t = 0; t < seconds(10); t++) {
      const a = Math.atan2(w.player.y - boss.y, w.player.x - boss.x) + 0.004, x = boss.x + Math.cos(a) * dist, y = boss.y + Math.sin(a) * dist;
      if (t < seconds(5)) { if (w.map.circleFree(x, y, 0.5, w.map.walkablePredicate)) put(w, x, y); }
      step(w, 1);
      if (t > seconds(8)) { sum += Math.hypot(w.player.x - boss.x, w.player.y - boss.y); n++; }
    }
    return sum / n;
  }

  it('in phase 3 it stands as far as the player likes to; before, it does not know', () => {
    expect(kept(3, 3)).toBeLessThan(3 + 2 * E.keep.slack);
    expect(kept(3, 1)).toBeGreaterThan(4.6);
  });

  it('a Loom with one spell still meets four different blows', () => {
    const { w, boss, mid } = duel(1), used = new Set<string>();
    w.run.loom = ['sigil.spark_bolt', null, null, null, null, null];
    w.run.recompile();
    boss.rule!.echo = null;
    echoState(w, boss);
    boss.speedMul = 1;
    boss.ai!.cooldowns.clear();
    for (let t = 0; t < seconds(60); t++) {
      if (t === seconds(20)) boss.phase = 2;
      // Round the room, coming in close now and then, casting as it goes.
      const a = t * 0.012, r = 5 + 3 * Math.sin(t * 0.004);
      put(w, mid.x + Math.cos(a) * r, mid.y + Math.sin(a) * r);
      if (t % 35 === 0) w.ps.actSerial++;
      step(w, 1);
      if (boss.ai!.state === 'windup') used.add(boss.ai!.attack!.id);
    }
    expect(used.size, [...used].join(' ')).toBeGreaterThanOrEqual(4);
  });

  it('the same seed gives the same fight', () => {
    const run = (): string => {
      const { w, boss, mid } = duel(3), log: string[] = [];
      boss.speedMul = 1;
      boss.ai!.cooldowns.clear();
      for (let t = 0; t < seconds(20); t++) {
        put(w, mid.x + Math.cos(t * 0.02) * 5, mid.y + Math.sin(t * 0.02) * 5);
        if (t % 40 === 0) w.ps.actSerial++;
        step(w, 1);
        if (t % 30 === 0) log.push(`${boss.x.toFixed(4)} ${boss.y.toFixed(4)} ${boss.ai!.attack?.id}`);
      }
      return log.join('\n');
    };
    expect(run()).toBe(run());
  });
});

describe('Your Echo: where you are going', () => {
  /** The player runs south at a distance; at `turn` they double back a moment after the warning. Hits taken from one attack. */
  function run(id: string, phase: number, turn: boolean, seed = 4242): number {
    const { w, boss, room, mid } = duel(phase, seed);
    w.run.moves = MOVESETS.sword;
    put(w, mid.x + 5, room.y + 2);
    for (let i = 0; i < seconds(0.7); i++) step(w, 1, { moveX: 0, moveY: 1 });
    only(boss, id);
    const ev = record(w, ['hit']);
    let warned = -1;
    for (let i = 0; i < seconds(3); i++) {
      if (id === WEAPON && warned >= 0 && boss.ai!.state === 'recover') break; // the first blow of the two
      if (warned < 0 && boss.ai!.state === 'windup') { warned = i; boss.ai!.cooldowns.set(id, 1e9); }
      step(w, 1, { moveX: 0, moveY: turn && warned >= 0 && i > warned + 15 ? -1 : warned >= 0 && w.player.y > room.y + room.h - 2 ? 0 : 1 });
    }
    expect(warned).toBeGreaterThanOrEqual(0);
    return hits(ev, w);
  }
  it('by the last phase it strikes where the player is heading; who turns back is not there', () => {
    for (const id of ['atk.echo_bolts', WEAPON]) {
      expect(run(id, 3, false), `${id}, straight on`).toBeGreaterThan(0);
      expect(run(id, 3, true), `${id}, turned`).toBe(0);
    }
  });
  it('knows the curve of a player who keeps circling it', () => {
    for (const id of ['atk.echo_bolts', WEAPON]) for (const way of [1, -1]) {
      const { w, boss, mid } = duel(3);
      w.run.moves = MOVESETS.sword;
      put(w, mid.x + 5.5, mid.y);
      const ev = record(w, ['hit']);
      const round = (n: number): void => {
        for (let i = 0; i < n; i++) {
          const dx = w.player.x - mid.x, dy = w.player.y - mid.y, d = Math.hypot(dx, dy), pull = (d - 5.5) * 0.5;
          step(w, 1, { moveX: (-dy * way - dx * pull) / d, moveY: (dx * way - dy * pull) / d });
        }
      };
      round(seconds(1));
      only(boss, id);
      round(seconds(0.3));
      hold(boss);
      round(seconds(1.8));
      expect(hits(ev, w), `${id} ${way}`).toBeGreaterThan(0);
    }
  });
  it('knows it better with every phase', () => {
    expect(E.foresee.share).toHaveLength(3);
    expect(E.foresee.share[0]).toBeLessThan(E.foresee.share[1]);
    expect(E.foresee.share[1]).toBeLessThan(E.foresee.share[2]);
    expect(E.foresee.share[2]).toBeLessThanOrEqual(1);
  });
  it('strikes a player who stands still where they stand, and never beyond a wall', () => {
    const { w, boss, mid, room } = duel(3);
    w.run.moves = MOVESETS.sword;
    put(w, mid.x + 4, room.y + room.h - 1.2);
    for (let i = 0; i < seconds(1); i++) step(w, 1, { moveX: 0, moveY: 1 });
    begin(w, boss, 'atk.echo_bolts');
    expect(boss.ai!.aimY).toBeLessThan(room.y + room.h);
  });
});
