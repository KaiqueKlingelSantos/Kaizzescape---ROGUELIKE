import { describe, expect, it } from 'vitest';
import { applyDamage, makePacket } from '../src/combat/damage';
import { ATTACK_TEXT } from '../src/data/attackText';
import { BIOMES } from '../src/data/biomes';
import { ELITE_TRAIT_IDS, ELITE_TRAITS as T, traitFits, type EliteTraitId } from '../src/data/eliteTraits';
import { ELITE_AFFIX, getEnemy } from '../src/data/enemies';
import { traitOf } from '../src/sim/eliteTraits';
import { DMG_DOT, DMG_NO_CRIT, TEAM_PLAYER, type Actor } from '../src/sim/types';
import { EMPTY_INPUT, type World } from '../src/sim/world';
import { DT, makeWorld, step as ticks } from './helpers';

/** The hero alone in a fight room with an elite of `trait`, out of its portal, that never thinks of attacking. */
function meet(trait: EliteTraitId, enemy = 'enemy.barkhide', dx = 4): { w: World; e: Actor } {
  const w = makeWorld(11);
  const room = w.floor.rooms.find((r) => r.type === 'combat')!;
  w.player.x = room.cx + 0.5; w.player.y = room.cy + 0.5;
  w.rooms.state[room.index].phase = 'cleared';
  const e = w.spawnEnemy(enemy, w.player.x + dx, w.player.y, { elite: true, room: room.index, trait });
  e.ai!.state = 'chase';
  calm(w, e);
  return { w, e };
}
const step = (w: World, seconds: number) => ticks(w, Math.round(seconds / DT));
const idle = () => ({ ...EMPTY_INPUT });
const calm = (w: World, e: Actor) => { for (const a of e.def!.attacks) e.ai!.cooldowns.set(a.id, w.time + 999); };
const blow = (w: World, amount: number, flags = 0) => makePacket({ amount, sourceTeam: TEAM_PLAYER, elements: [], sourceX: w.player.x, sourceY: w.player.y, knockback: 0, flags: flags | DMG_NO_CRIT });
/** Raw blow that takes `n` health through its armor. */
const through = (e: Actor, n: number) => n / (1 - e.armor);

describe('elite traits', () => {
  it('belong to elites, come from the seed and fit whoever carries them', () => {
    const { w } = meet('wick');
    expect(w.spawnEnemy('enemy.thornling', w.player.x, w.player.y).trait).toBeNull();
    const seen = new Set<string>();
    for (const b of BIOMES) for (const { enemyId } of b.encounters) {
      const def = getEnemy(enemyId);
      for (let s = 0; s < 40; s++) {
        const t = traitOf(def, s, 3);
        expect(t).toBe(traitOf(def, s, 3));
        expect(traitFits(def, t), `${enemyId} ${t}`).toBe(true);
        seen.add(t);
      }
    }
    expect([...seen].sort()).toEqual([...ELITE_TRAIT_IDS].sort());
    expect(traitFits(getEnemy('enemy.shieldbearer'), 'knot')).toBe(false);
    expect(traitFits(getEnemy('enemy.unthreaded_weaver'), 'bond')).toBe(false);
  });

  it('change neither health nor harm nor what else the seed decides', () => {
    const { e } = meet('wick');
    expect(ELITE_AFFIX).toEqual({ hpMul: 2.6, damageMul: 1.3, sizeMul: 1.25, goldMul: 3, poiseMul: 2 });
    expect(e.maxHp).toBeGreaterThanOrEqual(e.def!.hp * 2.6);
    const a = meet('wick').w, b = meet('knot').w;
    expect(a.rngCombat.next()).toBe(b.rngCombat.next());
    expect(a.rngAi.next()).toBe(b.rngAi.next());
  });

  it('every new harm is warned on the ground, for long enough, and has a name', () => {
    for (const t of ['wick', 'trail', 'echo'] as const) {
      expect(T[t].delay).toBeGreaterThanOrEqual(0.9);
      expect(ATTACK_TEXT[`trait.${t}`], t).toBeTruthy();
    }
  });

  it('Last Wick: the ground bursts after it falls, on the hero alone', () => {
    const { w, e } = meet('wick', 'enemy.barkhide', 1.5);
    const near = w.spawnEnemy('enemy.barkhide', e.x + 1, e.y, { room: e.roomIndex });
    near.ai!.state = 'chase';
    calm(w, near);
    const warned: { duration: number; radius: number }[] = [];
    w.events.on('telegraph', (s) => warned.push(s));
    w.killActor(e);
    expect(warned).toMatchObject([{ duration: T.wick.delay, radius: T.wick.radius }]);
    const hp = w.player.hp, theirs = near.hp;
    step(w, T.wick.delay - 0.1);
    expect(w.player.hp).toBe(hp);
    step(w, 0.2);
    expect(w.player.hp).toBeLessThan(hp);
    expect(near.hp).toBe(theirs);
    expect(w.wound).toMatchObject({ by: 'enemy.barkhide', attack: 'trait.wick' });
  });

  it('Last Wick: stepping away is enough', () => {
    const { w, e } = meet('wick', 'enemy.barkhide', 1.5);
    w.killActor(e);
    w.player.x = e.x - T.wick.radius - w.player.radius - 0.1;
    const hp = w.player.hp;
    step(w, 1.5);
    expect(w.player.hp).toBe(hp);
  });

  it('Double Knot: holds most of a blow, three undo it and it staggers, then it ties itself again', () => {
    const { w, e } = meet('knot');
    const left: number[] = [];
    w.events.on('eliteKnot', (k) => left.push(k.left));
    for (let i = 0; i < 3; i++) expect(applyDamage(w, e, blow(w, through(e, 10)))).toBeCloseTo(3, 4);
    expect(left).toEqual([2, 1, 0]);
    expect(e.ai!.state).toBe('stagger');
    expect(applyDamage(w, e, blow(w, through(e, 10)))).toBeCloseTo(10, 4);
    w.player.invuln = 99;
    step(w, T.knot.mend + 0.1);
    expect(left).toEqual([2, 1, 0, 3]);
    expect(applyDamage(w, e, blow(w, through(e, 10)))).toBeCloseTo(3, 4);
  });

  it('Double Knot: what burns inside it counts for nothing', () => {
    const { w, e } = meet('knot');
    for (let i = 0; i < 9; i++) expect(applyDamage(w, e, blow(w, through(e, 10), DMG_DOT))).toBeCloseTo(3, 4);
    expect(e.traitN).toBe(3);
  });

  it('Bond: allies near it take half until it falls; it takes everything', () => {
    const { w, e } = meet('bond');
    const ally = w.spawnEnemy('enemy.barkhide', e.x, e.y + 3, { room: e.roomIndex }), far = w.spawnEnemy('enemy.barkhide', e.x, e.y + 3, { room: e.roomIndex });
    for (const a of [ally, far]) { a.ai!.state = 'chase'; calm(w, a); }
    step(w, DT);
    far.x = e.x + T.bond.radius + 1;
    expect(applyDamage(w, ally, blow(w, through(ally, 10)))).toBeCloseTo(5, 4);
    expect(applyDamage(w, far, blow(w, through(far, 10)))).toBeCloseTo(10, 4);
    expect(applyDamage(w, e, blow(w, through(e, 10)))).toBeCloseTo(10, 4);
    w.killActor(e);
    step(w, DT);
    expect(applyDamage(w, ally, blow(w, through(ally, 10)))).toBeCloseTo(10, 4);
  });

  it('Seamstep: marks a free place in the room, and is there after the mark', () => {
    const { w, e } = meet('step');
    const marks: { x: number; y: number; duration: number }[] = [];
    w.events.on('spawnPortal', (m) => marks.push(m));
    w.player.invuln = 99;
    applyDamage(w, e, blow(w, through(e, e.maxHp * T.step.share * 0.9)));
    step(w, DT * 2);
    expect(marks).toHaveLength(0);
    applyDamage(w, e, blow(w, through(e, e.maxHp * T.step.share * 0.2)));
    step(w, DT * 2);
    expect(marks).toHaveLength(1);
    const m = marks[0], d = Math.hypot(m.x - w.player.x, m.y - w.player.y);
    expect(d).toBeGreaterThanOrEqual(T.step.near - 0.01);
    expect(d).toBeLessThanOrEqual(T.step.far + 0.01);
    expect(w.map.circleFree(m.x, m.y, e.radius, w.map.walkablePredicate)).toBe(true);
    expect(w.map.roomAt(m.x, m.y)).toBe(e.roomIndex);
    step(w, T.step.delay);
    expect(Math.hypot(e.x - m.x, e.y - m.y)).toBeLessThan(0.6);
    expect(marks).toHaveLength(1);
  });

  it('Seamstep: thrown off balance on the mark, it stays', () => {
    const { w, e } = meet('step');
    w.player.invuln = 99;
    applyDamage(w, e, blow(w, through(e, e.maxHp * 0.25)));
    step(w, DT * 2);
    expect(e.traitT).toBeGreaterThan(0);
    w.staggerActor(e);
    const { x } = e;
    step(w, T.step.delay + 0.2);
    expect(Math.abs(e.x - x)).toBeLessThan(1);
    expect(e.traitT).toBe(0);
  });

  it('Live Trail: a warned burst for every stretch it walks, none while it stands', () => {
    const { w, e } = meet('trail', 'enemy.barkhide', 6);
    const warned: { x: number; duration: number; radius: number }[] = [];
    w.events.on('telegraph', (s) => warned.push(s));
    e.def = { ...e.def!, speed: 0 };
    step(w, 1);
    expect(warned).toHaveLength(0);
    for (let i = 0; i < 40; i++) { e.x -= 0.1; w.update(DT, idle()); }
    expect(warned.length).toBeGreaterThanOrEqual(2);
    expect(warned[0]).toMatchObject({ duration: T.trail.delay, radius: T.trail.radius });
  });

  it('Echoing Blow: its blow lands again where the hero stood', () => {
    const { w, e } = meet('echo', 'enemy.barkhide', 2);
    const warned: { x: number; y: number; duration: number; actorId: number }[] = [];
    e.ai!.cooldowns.clear();
    w.events.on('telegraph', (s) => warned.push(s));
    const x = w.player.x, y = w.player.y;
    for (let i = 0; i < 600 && !warned.some((s) => s.duration === T.echo.delay); i++) { w.player.x = x; w.player.y = y; w.player.hp = w.player.maxHp; w.update(DT, idle()); }
    expect(warned.find((s) => s.duration === T.echo.delay)).toMatchObject({ x, y, actorId: 0 });
  });

  it('nothing it started outlives a floor that is over', () => {
    const { w, e } = meet('step');
    applyDamage(w, e, blow(w, through(e, e.maxHp * 0.3)));
    step(w, DT * 2);
    w.killActor(e);
    const x = e.x;
    step(w, 1);
    expect(e.x).toBe(x);
  });
});
