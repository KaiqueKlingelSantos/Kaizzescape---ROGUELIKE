import { describe, expect, it } from 'vitest';
import { applyDamage, hasStatus, inflictStatus, makePacket } from '../src/combat/damage';
import { FEEL } from '../src/data/balance';
import { CONTENT_PT } from '../src/data/contentText';
import { STATUS_INDEX as S } from '../src/data/elements';
import { DEED_RULES, RELICS, type DeedId } from '../src/data/relics';
import { DEED_VFX } from '../src/data/relicVfx';
import { DMG_DOT, DMG_GUARANTEED_CRIT, DMG_NO_CRIT, DMG_NO_STATUS, TEAM_ENEMY, TEAM_PLAYER, type Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { DT, makeWorld, readyEnemy, record, step } from './helpers';

/** Sefa's trait touches neither dashes nor casts; crits are off unless a test asks for one. */
const holding = (...relics: string[]): World => heldBy('char.sefa', ...relics);
function heldBy(character: string, ...relics: string[]): World {
  const w = makeWorld(4242, { character, meta: [{ stat: 'critChance', op: 'add', value: -5 }], shapes: false });
  for (const r of relics) w.run.addRelic(`relic.${r}`);
  w.hitStopEnabled = false;
  step(w, 1);
  w.ps.mana = w.stats.maxMana / 2;
  return w;
}
function dummy(w: World, dx: number, dy = 0, hp = 1e6): Actor {
  const a = readyEnemy(w, 'enemy.thornling', dx, dy);
  a.def = { ...a.def!, resist: {}, knockbackResist: 0, attacks: [], gold: 0 };
  a.maxHp = a.hp = hp;
  a.armor = 0;
  a.maxPoise = a.poise = 1e9;
  a.ai!.state = 'recover';
  a.ai!.timer = 1e9;
  return a;
}
const deeds = (w: World) => record(w, ['deed']).deed as Array<{ kind: string; x: number; y: number; value: number }>;
const hit = (w: World, a: Actor, amount: number, flags = DMG_NO_CRIT) => applyDamage(w, a, makePacket({ amount, sourceTeam: TEAM_PLAYER, flags }));
const slay = (w: World, a: Actor, flags = DMG_NO_CRIT) => hit(w, a, a.hp + 1, flags);
const dash = (w: World, x = 1, y = 0) => { step(w, 1, { moveX: x, moveY: y, dashPressed: true }); step(w, Math.ceil(FEEL.dashDuration / DT) + 1); };
const cast = (w: World, a: Actor) => { w.ps.castCooldown = w.ps.recharge = 0; w.ps.mana = w.stats.maxMana; step(w, 1, { aimX: a.x, aimY: a.y, castPressed: true }); };
const loom = (w: World, ...ids: string[]) => { w.run.loom = ids; w.run.recompile(); w.ps.castIndex = 0; };

describe('relic deeds: the catalog', () => {
  const acting = RELICS.filter((r) => r.deed);

  it('at least a quarter of the relics change what the player does, and every boss relic is one of them', () => {
    expect(acting.length / RELICS.length).toBeGreaterThanOrEqual(0.25);
    expect(RELICS.filter((r) => r.category === 'boss' && !r.deed)).toEqual([]);
  });

  it('no two relics share a deed, every deed has an owner, a look, and keeps the numbers its relic had', () => {
    expect(new Set(acting.map((r) => r.deed)).size).toBe(acting.length);
    expect(acting.map((r) => r.deed).sort()).toEqual(Object.keys(DEED_RULES).sort());
    for (const r of acting) expect(DEED_VFX[r.deed as DeedId], r.id).toBeDefined();
    for (const r of acting) expect(r.modifiers.length, r.id).toBeGreaterThan(0);
  });

  it('the card says the true numbers, in both languages', () => {
    const R = DEED_RULES;
    const said: Array<[string, number[]]> = [
      ['thornheart', [R.dashRoot.time]], ['loomkeeper_seal', [R.bell.damage, R.bell.radius]], ['star_anvil', [R.star.damage, R.star.radius]],
      ['wraith_mantle', [R.unmake.mana]], ['crimson_grail', [R.grail.full, R.grail.damage, R.grail.radius]], ['prism_core', [R.contagion.radius]],
      ['void_compass', [R.undertow.radius]], ['echo_choir', [R.dashEcho.force * 100]], ['ember_heart', [R.emberTrail.life]],
      ['frost_lattice', [R.shatter.damage, R.shatter.radius]],
    ];
    for (const [id, numbers] of said) {
      const en = RELICS.find((r) => r.id === `relic.${id}`)!.description;
      const pt = CONTENT_PT[`relic.${id}`].description!;
      for (const n of numbers) {
        expect(en, id).toContain(String(n));
        expect(pt, id).toContain(String(n).replace('.', ','));
      }
    }
  });
});

describe('relic deeds: the rules', () => {
  it('without one, nothing is remembered and nothing is said', () => {
    const w = holding('leech_fang');
    const said = deeds(w);
    slay(w, dummy(w, 2));
    dash(w);
    expect(said).toEqual([]);
    expect(w.run.deeds.size).toBe(0);
  });

  it('Thornheart: a dash through a foe roots it, and only the foe it went through', () => {
    const w = holding('thornheart');
    const through = dummy(w, 2), aside = dummy(w, 2, 3);
    dash(w);
    expect(hasStatus(through, 'rooted')).toBe(true);
    expect(hasStatus(aside, 'rooted')).toBe(false);
    // Its own pause: a second dash at once does not hold it for good.
    through.status.time[S.rooted] = 0;
    w.ps.dashCharges = 2;
    dash(w, -1);
    expect(hasStatus(through, 'rooted')).toBe(false);
  });

  it("Loomkeeper's Seal: the end of a recharge tolls, hurting and pushing whoever is near", () => {
    const w = holding('loomkeeper_seal');
    const near = dummy(w, 2), far = dummy(w, 5);
    w.ps.recharge = 3 * DT;
    step(w, 2);
    expect(near.hp).toBe(near.maxHp);
    step(w, 4);
    expect(near.maxHp - near.hp).toBeCloseTo(DEED_RULES.bell.damage * w.stats.damageMul);
    expect(near.x - w.player.x).toBeGreaterThan(2.05);
    expect(far.hp).toBe(far.maxHp);
    // Short Looms do not turn it into a drum.
    const left = near.hp;
    near.x = w.player.x + 2;
    w.ps.recharge = 2 * DT;
    step(w, 6);
    expect(near.hp).toBe(left);
  });

  it('Star Anvil: a star falls on the foe thrown off balance, and never throws anyone off balance itself', () => {
    const w = holding('star_anvil');
    const a = dummy(w, 3), beside = dummy(w, 4), far = dummy(w, 7);
    beside.poise = beside.maxPoise = 1;
    w.staggerActor(a);
    expect(a.hp).toBe(a.maxHp);
    step(w, Math.ceil(DEED_RULES.star.delay / DT) + 1);
    expect(a.maxHp - a.hp).toBeCloseTo(DEED_RULES.star.damage * w.stats.damageMul);
    expect(beside.hp).toBeLessThan(beside.maxHp);
    expect(beside.ai!.state).not.toBe('stagger');
    expect(far.hp).toBe(far.maxHp);
  });

  it('Wraith Mantle: the dash unmakes the shots it touches for mana, never a boss shot', () => {
    const w = heldBy('char.orin', 'wraith_mantle'); // Sefa would bend the shots away
    const p = w.player;
    const shot = (dx: number, dy: number, boss: boolean) => w.spawnProjectile({ team: TEAM_ENEMY, x: p.x + dx, y: p.y + dy, vx: 0.01, vy: 0, life: 9, boss, packet: makePacket({ amount: 5, sourceTeam: TEAM_ENEMY }) })!;
    const met = shot(2, 0, false), boss = shot(2.5, 0, true), wide = shot(2, 3, false);
    const before = w.ps.mana;
    w.ps.mana = before;
    const said = deeds(w);
    dash(w);
    expect([met.active, boss.active, wide.active]).toEqual([false, true, true]);
    expect(said).toHaveLength(1);
    expect(w.ps.mana - before).toBeGreaterThanOrEqual(DEED_RULES.unmake.mana);
  });

  it('Crimson Grail: healing past full health fills it, and the next cast spills it once', () => {
    const w = holding('crimson_grail');
    loom(w, 'sigil.spark_bolt');
    const a = dummy(w, 2, 1.5);
    w.player.hp = w.player.maxHp;
    w.healPlayer(DEED_RULES.grail.full - 1);
    cast(w, { x: a.x, y: a.y - 6 } as Actor);
    expect(a.hp).toBe(a.maxHp);
    w.healPlayer(5);
    cast(w, { x: a.x, y: a.y - 6 } as Actor);
    const spilled = a.maxHp - a.hp;
    expect(spilled).toBeCloseTo(DEED_RULES.grail.damage * w.stats.damageMul, 0);
    a.hp = a.maxHp;
    cast(w, { x: a.x, y: a.y - 6 } as Actor);
    expect(a.maxHp - a.hp).toBeLessThan(spilled / 2);
  });

  it('Crimson Grail: health stolen at full health counts, under the same ceiling a second', () => {
    const w = holding('crimson_grail');
    const a = dummy(w, 2);
    w.player.hp = w.player.maxHp;
    hit(w, a, 1e5);
    expect(w.deeds.grail).toBeGreaterThan(0);
    const once = w.deeds.grail;
    hit(w, a, 1e5);
    expect(w.deeds.grail).toBe(once);
  });

  it('Prism Core: a critical hit hands the statuses of its target to the nearest foe, but never what holds it still', () => {
    const w = holding('prism_core');
    const a = dummy(w, 2), next = dummy(w, 4), far = dummy(w, 9);
    inflictStatus(w, a, 'poisoned', 3, 4);
    inflictStatus(w, a, 'cursed', 3);
    a.status.time[S.frozen] = 1;
    a.status.time[S.rooted] = 1;
    step(w, 1);
    hit(w, a, 5);
    expect(hasStatus(next, 'poisoned')).toBe(false);
    hit(w, a, 5, DMG_GUARANTEED_CRIT);
    expect(hasStatus(next, 'poisoned') && hasStatus(next, 'cursed')).toBe(true);
    expect(next.status.stacks[S.poisoned]).toBe(4);
    expect(hasStatus(next, 'frozen') || hasStatus(next, 'rooted')).toBe(false);
    expect(hasStatus(far, 'poisoned')).toBe(false);
  });

  it('Void Compass: whoever falls draws the others in', () => {
    const w = holding('void_compass');
    const falls = dummy(w, 5, 0, 10), near = dummy(w, 5, 3), far = dummy(w, 5, -6);
    step(w, 1);
    const y = near.y, fy = far.y;
    slay(w, falls);
    step(w, 30);
    expect(y - near.y).toBeGreaterThan(0.3);
    expect(Math.abs(far.y - fy)).toBeLessThan(0.01);
  });

  it('Echo Choir: the dash repeats the last cast from where it began, weaker, and then rests', () => {
    const w = holding('echo_choir');
    loom(w, 'sigil.rune_burst');
    const a = dummy(w, 5);
    const said = deeds(w);
    dash(w, 0, 1);
    expect(said).toEqual([]); // nothing cast yet
    w.player.y = a.y;
    w.ps.dashCharges = 2;
    w.deeds.reset();
    w.run.relics.length = 0; // no echo by chance: only the deed
    w.run.addRelic('relic.echo_choir');
    w.rngCombat.next = () => 0.99;
    cast(w, a);
    const whole = a.maxHp - a.hp;
    expect(whole).toBeGreaterThan(0);
    a.hp = a.maxHp;
    const from = { x: w.player.x, y: w.player.y };
    step(w, 1, { moveY: 1, dashPressed: true, aimX: a.x, aimY: a.y });
    step(w, 60, { aimX: a.x, aimY: a.y });
    expect(said).toHaveLength(1);
    expect(said[0].x).toBeCloseTo(from.x, 0);
    expect(said[0].y).toBeCloseTo(from.y, 0);
    const echoed = a.maxHp - a.hp;
    expect(echoed / whole).toBeGreaterThan(DEED_RULES.dashEcho.force * 0.9);
    expect(echoed / whole).toBeLessThan(DEED_RULES.dashEcho.force * 1.1);
    w.ps.dashCharges = 2;
    dash(w, 0, -1);
    expect(said).toHaveLength(1);
  });

  it('Ember Heart: the dash leaves a burning trail', () => {
    const w = holding('ember_heart');
    const y = w.player.y;
    dash(w);
    expect(w.weave.lines).toHaveLength(1);
    const on = dummy(w, -2);
    on.y = y;
    step(w, 40);
    expect(on.hp).toBeLessThan(on.maxHp);
    expect(hasStatus(on, 'burning')).toBe(true);
    step(w, 90);
    expect(w.weave.lines).toHaveLength(0);
  });

  it('Frost Lattice: a chilled foe shatters as it falls, and a chain of them ends', () => {
    const w = holding('frost_lattice');
    const line = [2, 4, 6, 8].map((dx) => dummy(w, dx, 0, 10));
    const warm = dummy(w, 2, 2);
    for (const a of line) inflictStatus(w, a, 'chilled', 9, 1);
    slay(w, line[0]);
    expect(line[1].alive).toBe(true); // in a wave, not in one tick
    step(w, 60);
    expect(line.map((a) => a.alive)).toEqual([false, false, false, false]);
    expect(warm.hp).toBeLessThan(warm.maxHp);
    const left = warm.hp;
    const plain = dummy(w, 2, 1, 10);
    slay(w, plain);
    step(w, 20);
    expect(warm.maxHp - warm.hp - (warm.maxHp - left)).toBeLessThan(DEED_RULES.shatter.damage);
  });

  it('Titan Heart: a blow taken throws the foes near back, once in a while; damage over time does not', () => {
    const w = holding('titan_heart');
    const a = dummy(w, 1.2);
    const x = a.x;
    applyDamage(w, w.player, makePacket({ amount: 2, sourceTeam: TEAM_ENEMY, flags: DMG_NO_CRIT | DMG_DOT | DMG_NO_STATUS }));
    step(w, 5);
    expect(a.x).toBeCloseTo(x, 5);
    applyDamage(w, w.player, makePacket({ amount: 5, sourceTeam: TEAM_ENEMY, flags: DMG_NO_CRIT }));
    step(w, 20);
    expect(a.x - x).toBeGreaterThan(0.5);
    const said = deeds(w);
    w.player.invuln = 0;
    applyDamage(w, w.player, makePacket({ amount: 5, sourceTeam: TEAM_ENEMY, flags: DMG_NO_CRIT }));
    expect(said).toEqual([]);
  });

  it('Ashen Vow: a kill by a critical hit gives a dash back, up to what the hero has', () => {
    const w = holding('ashen_vow', 'phase_anklet');
    w.ps.dashCharges = 0;
    slay(w, dummy(w, 2));
    expect(w.ps.dashCharges).toBe(0);
    slay(w, dummy(w, 2), DMG_GUARANTEED_CRIT);
    expect(w.ps.dashCharges).toBe(1);
    w.ps.dashCharges = w.stats.dashCharges;
    slay(w, dummy(w, 2), DMG_GUARANTEED_CRIT);
    expect(w.ps.dashCharges).toBe(w.stats.dashCharges);
  });

  it('all twelve together: a long fight ends the same way twice and never runs away', () => {
    const play = () => {
      const w = holding(...RELICS.filter((r) => r.deed).map((r) => r.id.slice(6)));
      loom(w, 'sigil.element.ice', 'sigil.rune_burst', 'sigil.spark_bolt');
      let said = 0;
      w.events.on('deed', () => { said++; });
      for (let t = 0; t < 60 * 20; t++) {
        if (t % 40 === 0) dummy(w, 1 + (t % 5), (t % 7) - 3, 60);
        const a = w.actors.find((e) => e.alive && e.team === TEAM_ENEMY);
        w.player.invuln = 1;
        step(w, 1, { aimX: a?.x ?? 0, aimY: a?.y ?? 0, castHeld: true, dashPressed: t % 70 === 0, moveX: Math.sin(t / 50), moveY: Math.cos(t / 50) });
      }
      return { said, x: w.player.x, y: w.player.y, dealt: w.run.damageDealt, kills: w.run.kills };
    };
    const one = play();
    expect(one.kills).toBeGreaterThan(10);
    expect(one.said).toBeGreaterThan(20);
    expect(one.said).toBeLessThan(600);
    expect(play()).toEqual(one);
  });
});
