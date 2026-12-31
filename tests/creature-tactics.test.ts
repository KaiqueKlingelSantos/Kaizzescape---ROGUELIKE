import { describe, expect, it } from 'vitest';
import { applyDamage, makePacket } from '../src/combat/damage';
import { ENEMY_RULES } from '../src/data/balance';
import { ATTACK_TEXT } from '../src/data/attackText';
import { TEAM_PLAYER, type Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { Tile } from '../src/world/tilemap';
import { bossArena, hits, only, record, seconds } from './bossArena';
import { step } from './helpers';

/** What each common enemy does that no other does (docs/enemy-boss-overhaul/INIMIGOS_COMUNS.md §3, criteria 3–10). */
const TAU = Math.PI * 2;
const gapOf = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** One more of them beside the first, ready to act. */
function add(w: World, id: string, x: number, y: number, room: number): Actor {
  const a = w.spawnEnemy(id, x, y, { room });
  a.ai!.state = 'chase';
  a.ai!.timer = 0;
  return a;
}
const starts = (ev: ReturnType<typeof record>) => ev.filter((x) => x.type === 'enemyAttack');
const strike = (w: World, a: Actor, amount: number): void => { applyDamage(w, a, makePacket({ amount, sourceTeam: TEAM_PLAYER, sourceX: w.player.x, sourceY: w.player.y })); };

describe('Thornling: one, then the other', () => {
  const pack = (seed: number) => {
    const { w, room, boss } = bossArena('enemy.thornling', seed);
    w.player.x = room.cx; w.player.y = room.cy;
    boss.x = room.cx + 1.2;
    const mates = [boss, add(w, 'enemy.thornling', room.cx - 1.2, room.cy, room.index), add(w, 'enemy.thornling', room.cx, room.cy + 1.2, room.index)];
    return { w, mates };
  };
  it('never winds up two at once, and each blow is answered once, soon', () => {
    for (const seed of [3, 11, 29]) {
      const { w, mates } = pack(seed);
      const ev = record(w, ['enemyAttack', 'enemyStrike']);
      for (let t = 0; t < seconds(14); t++) {
        step(w, 1);
        expect(mates.filter((m) => m.ai!.state === 'windup').length).toBeLessThanOrEqual(1);
      }
      ev.sort((a, b) => a.at - b.at);
      // A lead, its answer, and then the pack draws breath: never a third on the heels of the second.
      const blows = ev.filter((x) => x.type === 'enemyStrike'), winds = starts(ev);
      let answered = 0, chained = 0, prev = false;
      for (const b of blows) {
        const next = winds.find((s) => s.at > b.at - 1e-6 && s.at <= b.at + 0.3 && s.e.actorId !== b.e.actorId);
        if (next) { answered++; if (prev) chained++; }
        prev = !!next;
      }
      expect(answered, `seed ${seed}`).toBeGreaterThan(2);
      expect(chained, `seed ${seed}`).toBeLessThanOrEqual(answered * 0.34);
    }
  });
  it('a lone one attacks as before', () => {
    const { w, room, boss } = bossArena('enemy.thornling', 5);
    w.player.x = room.cx + 1.2; w.player.y = room.cy;
    const ev = record(w, ['enemyAttack']);
    step(w, seconds(8));
    expect(ev.length).toBeGreaterThan(2);
    expect(boss.alive).toBe(true);
  });
});

describe('Duskstalker: never from the front', () => {
  const scene = (seed: number) => {
    const s = bossArena('enemy.duskstalker', seed);
    s.w.player.x = s.room.cx; s.w.player.y = s.room.cy;
    s.boss.x = s.room.cx + 4.5; s.boss.y = s.room.cy;
    s.boss.speedMul = 1;
    return s;
  };
  it('goes around to the back before it lunges', () => {
    for (const seed of [2, 7, 13]) {
      const { w, boss } = scene(seed);
      const ev = record(w, ['enemyAttack']);
      // The hero looks east the whole time, at where the stalker began.
      for (let t = 0; t < seconds(5) && !ev.length; t++) step(w, 1, { aimX: w.player.x + 5, aimY: w.player.y });
      expect(ev.length, `seed ${seed}`).toBe(1);
      expect(gapOf(0, Math.atan2((ev[0].e.y as number) - w.player.y, (ev[0].e.x as number) - w.player.x))).toBeGreaterThan((70 * Math.PI) / 180);
      expect(boss.alive).toBe(true);
    }
  });
  it('watched all the time, it fades into shadow, and attacks at last all the same', () => {
    const { w, boss } = scene(4);
    const ev = record(w, ['enemyAttack', 'veil']);
    for (let t = 0; t < seconds(9) && !starts(ev).length; t++) step(w, 1, { aimX: boss.x, aimY: boss.y });
    const veil = ev.find((x) => x.type === 'veil' && x.e.on);
    expect(veil).toBeTruthy();
    expect(veil!.at).toBeGreaterThan(2);
    expect(starts(ev).length).toBe(1);
  });
  it('a hit in the shadow brings it out, dazed', () => {
    const { w, boss } = scene(4);
    for (let t = 0; t < seconds(6) && boss.ai!.veil <= 0; t++) step(w, 1, { aimX: boss.x, aimY: boss.y });
    expect(boss.ai!.veil).toBeGreaterThan(0);
    const ev = record(w, ['veil']);
    strike(w, boss, 1);
    expect(boss.ai!.veil).toBe(0);
    expect(boss.ai!.state).toBe('stagger');
    expect(ev.at(-1)!.e.on).toBe(false);
  });
});

describe('Barkhide: the ground goes before it', () => {
  it('raises a row of roots where it looked, which hurts once', () => {
    const { w, room, boss } = bossArena('enemy.barkhide', 8);
    w.player.x = room.cx + 5; w.player.y = room.cy;
    const ev = record(w, ['telegraph', 'hit', 'enemyStrike']);
    only(boss, 'atk.ground_slam');
    for (let t = 0; t < seconds(4) && !ev.some((x) => x.type === 'enemyStrike'); t++) step(w, 1);
    boss.ai!.cooldowns.set('atk.ground_slam', 1e9);
    step(w, seconds(2));
    const row = ev.filter((x) => x.type === 'telegraph' && x.e.radius === ENEMY_RULES.rootRow.radius);
    expect(row.length).toBe(ENEMY_RULES.rootRow.count);
    for (const r of row) { expect(r.e.duration as number).toBeGreaterThanOrEqual(0.55); expect(Math.abs((r.e.y as number) - boss.y)).toBeLessThan(0.4); expect(r.e.x as number).toBeGreaterThan(boss.x); }
    expect(hits(ev, w)).toBe(1);
  });
  it('stops at a wall, and falls with it', () => {
    const { w, room, boss } = bossArena('enemy.barkhide', 8);
    w.player.x = room.cx + 3.4; w.player.y = room.cy;
    const wall = Math.floor(room.cx + 5);
    for (let y = room.y; y < room.y + room.h; y++) w.map.set(wall, y, Tile.Wall);
    const ev = record(w, ['telegraph', 'enemyStrike']);
    only(boss, 'atk.ground_slam');
    for (let t = 0; t < seconds(4) && !ev.some((x) => x.type === 'enemyStrike'); t++) step(w, 1);
    step(w, seconds(1));
    const row = ev.filter((x) => x.type === 'telegraph' && x.e.radius === ENEMY_RULES.rootRow.radius);
    expect(row.length).toBeLessThan(ENEMY_RULES.rootRow.count);
    for (const r of row) expect(r.e.x as number).toBeLessThan(wall);

    const b = bossArena('enemy.barkhide', 8), ev2 = record(b.w, ['telegraph', 'enemyStrike']);
    b.w.player.x = b.room.cx + 5;
    only(b.boss, 'atk.ground_slam');
    for (let t = 0; t < seconds(4) && !ev2.some((x) => x.type === 'enemyStrike'); t++) step(b.w, 1);
    b.w.killActor(b.boss);
    step(b.w, seconds(1.5));
    expect(ev2.filter((x) => x.type === 'telegraph' && x.e.radius === ENEMY_RULES.rootRow.radius).length).toBeLessThanOrEqual(1);
  });
});

describe('Drowned Lamplighter: the floor stays wet', () => {
  it('leaves puddles under its beam that slow the hero alone and dry', () => {
    const { w, room, boss } = bossArena('enemy.lamplighter', 6);
    w.player.x = room.cx + 5; w.player.y = room.cy;
    const ev = record(w, ['enemyStrike']);
    for (let t = 0; t < seconds(5) && !ev.length; t++) step(w, 1);
    boss.ai!.cooldowns.set('atk.lantern_sweep', 1e9);
    step(w, seconds(1.15));
    const wet = w.leavings.filter((l) => l.life > 0 && l.kind === 'wet');
    expect(wet.length).toBeGreaterThan(3);
    expect(wet.length).toBeLessThanOrEqual(ENEMY_RULES.wet.max);
    const run = (x: number, y: number): number => { w.player.x = x; w.player.y = y; w.player.vx = w.player.vy = w.player.kx = w.player.ky = 0; w.player.status.clear(); step(w, 12, { moveX: 0, moveY: 0 }); w.player.x = x; w.player.y = y; step(w, 6, { moveX: 1 }); return w.player.vx; };
    const inside = run(wet[0].x, wet[0].y), outside = run(room.cx - 5, room.cy - 5);
    expect(inside / outside).toBeCloseTo(ENEMY_RULES.wet.moveMul, 1);
    step(w, seconds(3));
    expect(w.leavings.filter((l) => l.life > 0 && l.kind === 'wet').length).toBe(0);
  });
});

describe('Blood Hound: they surround', () => {
  it('three of them hold three sides, and the one behind bites first', () => {
    for (const seed of [1, 9, 21]) {
      const { w, room, boss } = bossArena('enemy.blood_hound', seed);
      w.player.x = room.cx; w.player.y = room.cy;
      const pack = [boss, add(w, 'enemy.blood_hound', room.cx + 5, room.cy + 1, room.index), add(w, 'enemy.blood_hound', room.cx + 5, room.cy - 1, room.index)];
      boss.x = room.cx + 5; boss.speedMul = 1;
      for (const h of pack) h.ai!.cooldowns.set('atk.hound_bite', 1e9);
      step(w, seconds(3), { aimX: w.player.x + 5, aimY: w.player.y });
      const angles = pack.map((h) => Math.atan2(h.y - w.player.y, h.x - w.player.x)).sort((a, b) => a - b);
      let widest = 0;
      for (let i = 0; i < 3; i++) widest = Math.max(widest, (angles[(i + 1) % 3] - angles[i] + TAU) % TAU);
      expect((widest * 180) / Math.PI, `seed ${seed}`).toBeLessThan(200);
      const ev = record(w, ['enemyAttack']);
      for (const h of pack) h.ai!.cooldowns.set('atk.hound_bite', 0);
      const behind = pack.reduce((best, h) => (gapOf(0, Math.atan2(h.y - w.player.y, h.x - w.player.x)) > gapOf(0, Math.atan2(best.y - w.player.y, best.x - w.player.x)) ? h : best));
      for (let t = 0; t < seconds(2) && !ev.length; t++) step(w, 1, { aimX: w.player.x + 5, aimY: w.player.y });
      expect(ev[0]?.e.actorId, `seed ${seed}`).toBe(behind.id);
    }
  });
});

describe('Sporecaster: what it plants stays', () => {
  it('a spore falls where the hero stood, warns and pulses twice', () => {
    const { w, room, boss } = bossArena('enemy.sporecaster', 12);
    const x = w.player.x, y = w.player.y, S = ENEMY_RULES.spore;
    const ev = record(w, ['telegraph', 'enemyStrike', 'hit']);
    for (let t = 0; t < seconds(5) && !ev.some((e) => e.type === 'enemyStrike'); t++) step(w, 1);
    w.player.x = room.cx - 6; w.player.y = room.cy + 5;
    // One volley only: the end of a blow writes its cooldown, so it is held back every tick.
    for (let t = 0; t < seconds(3.4); t++) { step(w, 1); boss.ai!.cooldowns.set('atk.spore_volley', 1e9); }
    const pulses = ev.filter((e) => e.type === 'telegraph' && e.e.radius === S.radius);
    expect(pulses.length).toBe(2);
    for (const p of pulses) { expect(p.e.x).toBeCloseTo(x, 1); expect(p.e.y).toBeCloseTo(y, 1); expect(p.e.duration as number).toBeGreaterThanOrEqual(0.9); }
    expect(hits(ev, w)).toBe(0);
    expect(w.leavings.filter((l) => l.life > 0).length).toBe(0);
  });
  it('hurts whoever stays, never keeps more than two, and stops with its owner', () => {
    const { w, boss } = bossArena('enemy.sporecaster', 12);
    let most = 0;
    for (let t = 0; t < seconds(14); t++) { step(w, 1); most = Math.max(most, w.leavings.filter((l) => l.life > 0 && l.kind === 'spore').length); }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(ENEMY_RULES.spore.maxPerOwner);
    w.killActor(boss);
    const ev = record(w, ['telegraph']);
    step(w, seconds(3));
    expect(ev.filter((e) => e.e.radius === ENEMY_RULES.spore.radius).length).toBe(0);
  });
});

describe('Hollow Shaman: shows who comes, and where', () => {
  it('two circles during the call, and the called come up in them', () => {
    const { w, boss } = bossArena('enemy.shaman', 9);
    const ev = record(w, ['telegraph', 'enemyStrike']);
    only(boss, 'atk.call_thornlings');
    for (let t = 0; t < seconds(4) && !ev.some((e) => e.type === 'telegraph'); t++) step(w, 1);
    const marks = ev.filter((e) => e.type === 'telegraph' && e.e.kind === 'circle');
    expect(marks.length).toBe(2);
    for (const m of marks) expect(m.e.support).toBe(true);
    for (let t = 0; t < seconds(2) && !ev.some((e) => e.type === 'enemyStrike'); t++) step(w, 1);
    const called = w.actors.filter((a) => a.alive && a.summonerId === boss.id);
    expect(called.length).toBe(2);
    for (const c of called) expect(Math.min(...marks.map((m) => Math.hypot((m.e.x as number) - c.x, (m.e.y as number) - c.y)))).toBeLessThan(0.3);
  });
  it('interrupted, nobody comes', () => {
    const { w, boss } = bossArena('enemy.shaman', 9);
    const ev = record(w, ['telegraph', 'telegraphCancel']);
    only(boss, 'atk.call_thornlings');
    for (let t = 0; t < seconds(4) && boss.ai!.state !== 'windup'; t++) step(w, 1);
    w.staggerActor(boss);
    boss.ai!.cooldowns.set('atk.call_thornlings', 1e9);
    step(w, seconds(2));
    expect(w.actors.filter((a) => a.alive && a.summonerId === boss.id).length).toBe(0);
    const ids = ev.filter((e) => e.type === 'telegraph').map((e) => e.e.id), gone = ev.filter((e) => e.type === 'telegraphCancel').map((e) => e.e.id);
    for (const id of ids) expect(gone).toContain(id);
  });
});

describe('Vertebra Crawler: lashes from side to side', () => {
  const lash = (seed: number, place: (w: World, a: Actor, dir: number, sweep: number) => void) => {
    const { w, room, boss } = bossArena('enemy.crawler', seed);
    w.player.x = room.cx + 1.2; w.player.y = room.cy;
    const ev = record(w, ['telegraph', 'hit', 'enemyStrike']);
    for (let t = 0; t < seconds(4) && !ev.some((e) => e.type === 'telegraph'); t++) step(w, 1);
    const tel = ev.find((e) => e.type === 'telegraph')!;
    boss.ai!.cooldowns.set('atk.vertebra_lash', 1e9);
    while (boss.ai!.state === 'windup') step(w, 1);
    place(w, boss, tel.e.angle as number, tel.e.sweep as number);
    const from = w.time;
    let at = -1;
    for (let t = 0; t < seconds(0.6); t++) { step(w, 1); if (at < 0 && hits(ev, w)) at = w.time - from; }
    return { tel, at };
  };
  it('shows half a turn and its direction, both ways over the seeds', () => {
    const ways = new Set<number>();
    for (let s = 1; s < 9; s++) { const { tel } = lash(s, () => {}); expect(tel.e.kind).toBe('cone'); expect(tel.e.arcDeg).toBe(180); ways.add(tel.e.sweep as number); }
    expect([...ways].sort()).toEqual([-1, 1]);
  });
  it('reaches the side it starts from first and the far side last', () => {
    const at = (side: number) => lash(4, (w, a, dir, sweep) => { const g = dir + side * sweep * 1.35; w.player.x = a.x + Math.cos(g) * 1.2; w.player.y = a.y + Math.sin(g) * 1.2; }).at;
    const first = at(-1), last = at(1);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(last).toBeGreaterThan(first + 0.12);
  });
});

describe('Standard-Bearer: plants the banner', () => {
  const scene = () => {
    const s = bossArena('enemy.standard_bearer', 14);
    const near = add(s.w, 'enemy.shieldbearer', s.room.cx + 1.5, s.room.cy + 1, s.room.index), far = add(s.w, 'enemy.shieldbearer', s.room.cx - 8, s.room.cy, s.room.index);
    for (const a of [near, far]) { a.speedMul = 0; for (const k of a.def!.attacks) a.ai!.cooldowns.set(k.id, 1e9); }
    return { ...s, near, far };
  };
  it('only the planted banner rallies, inside its circle, for nine seconds', () => {
    const { w, boss, near, far } = scene();
    step(w, 2);
    expect(near.rally).toBe(0);
    for (let t = 0; t < seconds(5) && !w.leavings.some((l) => l.life > 0 && l.kind === 'banner'); t++) step(w, 1);
    step(w, 3);
    expect(near.rally).toBeGreaterThan(0);
    expect(far.rally).toBeLessThanOrEqual(0);
    // The bearer walks off; the flag does not.
    boss.x -= 7;
    step(w, seconds(1));
    expect(near.rally).toBeGreaterThan(0);
    expect(far.rally).toBeLessThanOrEqual(0);
    boss.ai!.cooldowns.set('atk.plant_banner', 1e9);
    step(w, seconds(ENEMY_RULES.rally.bannerLife));
    expect(near.rally).toBeLessThanOrEqual(0);
  });
  it('falls with whoever planted it', () => {
    const { w, boss, near } = scene();
    for (let t = 0; t < seconds(5) && near.rally <= 0; t++) step(w, 1);
    w.killActor(boss);
    step(w, seconds(0.5));
    expect(near.rally).toBeLessThanOrEqual(0);
    expect(w.leavings.some((l) => l.life > 0)).toBe(false);
  });
});

describe('Bibliophage: has to fill its belly', () => {
  it('lets the swarm go only when full, and fills only once the birds are few', () => {
    const { w, boss } = bossArena('enemy.bibliophage', 17);
    const ev = record(w, ['summon']);
    let most = 0;
    for (let t = 0; t < seconds(60); t++) { step(w, 1); most = Math.max(most, w.actors.filter((a) => a.alive && a.summonerId === boss.id).length); }
    // Nobody kills a bird: it cannot fill again.
    expect(ev.length).toBe(1);
    expect(most).toBeLessThanOrEqual(6);
    for (const a of [...w.actors]) if (a.alive && a.summonerId === boss.id) w.killActor(a);
    const from = w.time;
    for (let t = 0; t < seconds(12) && ev.length < 2; t++) step(w, 1);
    expect(ev.length).toBe(2);
    expect(ev[1].at - from).toBeGreaterThan(ENEMY_RULES.belly.fill);
  });
});

describe('Unthreaded Weaver: pulls by the thread', () => {
  it('draws one badly hurt ally to its side, and lets the healthy be', () => {
    const { w, room, boss } = bossArena('enemy.unthreaded_weaver', 19);
    const hurt = add(w, 'enemy.light_devourer', room.cx + 5.5, room.cy, room.index), well = add(w, 'enemy.light_devourer', room.cx, room.cy + 5.5, room.index);
    for (const a of [hurt, well]) { a.speedMul = 0; for (const k of a.def!.attacks) a.ai!.cooldowns.set(k.id, 1e9); }
    for (let t = 0; t < seconds(7) && !(hurt.rule?.linkOwner && well.rule?.linkOwner); t++) step(w, 1);
    const ev = record(w, ['tug']);
    hurt.hp = hurt.maxHp * 0.3;
    step(w, seconds(1.5));
    const d = (a: Actor) => Math.hypot(a.x - boss.x, a.y - boss.y);
    expect(ev.length).toBe(1);
    expect(d(hurt)).toBeLessThan(3);
    expect(d(well)).toBeGreaterThan(5);
  });
});

describe('Broken Hourglass: the sand falls at the end', () => {
  const run = (kill: boolean) => {
    const { w, boss } = bossArena('enemy.broken_hourglass', 23);
    const ev = record(w, ['telegraph', 'hit', 'bubble', 'enemyStrike']);
    only(boss, 'atk.time_bubble');
    for (let t = 0; t < seconds(4) && !w.bubbles.length; t++) step(w, 1);
    boss.ai!.cooldowns.set('atk.time_bubble', 1e9);
    if (kill) w.killActor(boss);
    const n = ev.length;
    step(w, seconds(ENEMY_RULES.bubble.life + 0.2));
    return { w, after: ev.slice(0).filter((e, i) => i >= n || e.type === 'hit') };
  };
  it('warns the whole circle long enough to leave, then hits it once', () => {
    const { w, after } = run(false);
    const warn = after.find((e) => e.type === 'telegraph' && e.e.radius === ENEMY_RULES.bubble.radius)!;
    expect(warn.e.duration as number).toBeGreaterThanOrEqual(1.2 - 1e-6);
    expect(hits(after, w)).toBe(1);
    // From the middle, slowed, a hero still walks out in that time.
    expect(ENEMY_RULES.bubble.sandWarn * w.stats.moveSpeed * ENEMY_RULES.bubble.moveMul).toBeGreaterThan(ENEMY_RULES.bubble.radius);
  });
  it('does not fall once the hourglass is broken for good', () => {
    const { w, after } = run(true);
    expect(hits(after, w)).toBe(0);
  });
});

describe('Lantern Stag: behind the others', () => {
  it('keeps an ally between itself and the hero', () => {
    const { w, room, boss } = bossArena('enemy.lantern_stag', 31);
    boss.speedMul = 1;
    w.player.x = room.cx - 5; w.player.y = room.cy;
    boss.x = room.cx; boss.y = room.cy - 5;
    const shield = add(w, 'enemy.barkhide', room.cx, room.cy + 2, room.index);
    shield.speedMul = 0;
    for (const k of shield.def!.attacks) shield.ai!.cooldowns.set(k.id, 1e9);
    step(w, seconds(4));
    const p = w.player, to = (a: Actor) => Math.atan2(a.y - p.y, a.x - p.x);
    expect((gapOf(to(boss), to(shield)) * 180) / Math.PI).toBeLessThan(18);
    expect(Math.hypot(boss.x - p.x, boss.y - p.y)).toBeGreaterThan(Math.hypot(shield.x - p.x, shield.y - p.y));
  });
});

describe('the same seed gives the same fight', () => {
  it('for a room of every creature that has a rule', () => {
    const run = (): string => {
      const { w, room } = bossArena('enemy.thornling', 77);
      const ids = ['thornling', 'duskstalker', 'barkhide', 'lamplighter', 'blood_hound', 'blood_hound', 'sporecaster', 'shaman', 'crawler', 'standard_bearer', 'bibliophage', 'unthreaded_weaver', 'broken_hourglass', 'lantern_stag'];
      ids.forEach((id, i) => add(w, `enemy.${id}`, room.cx + Math.cos(i) * 5, room.cy + Math.sin(i) * 5, room.index));
      for (let t = 0; t < seconds(12); t++) step(w, 1, { moveX: Math.sin(t / 40), moveY: Math.cos(t / 33) });
      return w.actors.map((a) => `${a.def?.id ?? 'hero'}:${a.x.toFixed(4)},${a.y.toFixed(4)},${a.hp.toFixed(2)}`).join('|');
    };
    expect(run()).toBe(run());
  });
  it('and every blow the rules added has a name', () => {
    for (const id of ['atk.root_row', 'atk.spore_pulse', 'atk.sand_fall']) expect(ATTACK_TEXT[id], id).toBeTruthy();
  });
});
