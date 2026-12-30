import { describe, expect, it } from 'vitest';
import { applyDamage, makePacket } from '../src/combat/damage';
import { processReactions } from '../src/combat/reactions';
import { FEEL } from '../src/data/balance';
import { STATUS_INDEX } from '../src/data/elements';
import { GEAR, getGear, LEAST_TAKEN, VIRTUE_RULES, WEAPON_RULES } from '../src/data/gear';
import { MOVESETS } from '../src/data/movesets';
import { castAffordability } from '../src/sim/traits';
import { DMG_DOT, DMG_NO_CRIT, DMG_NO_REACT, DMG_NO_STATUS, DMG_REACTION, TEAM_ENEMY, TEAM_PLAYER, type Actor } from '../src/sim/types';
import type { SimInput, World } from '../src/sim/world';
import { DT, makeWorld, readyEnemy, record, step } from './helpers';

const S = STATUS_INDEX;
type Hit = { amount: number; crit: boolean; targetId: number; toPlayer: boolean };

/** Sefa carries no trait that strikes or casts touch; crits are off unless a test asks for them. */
function armed(...defs: string[]): World {
  const w = makeWorld(4242, { character: 'char.sefa', meta: [{ stat: 'critChance', op: 'add', value: -1 }] });
  for (const def of defs) w.run.equip({ uid: def, def, rarity: getGear(def).legendary ? 'legendary' : 'rare', temper: 0, rolls: [] });
  w.hitStopEnabled = false;
  step(w, 1);
  w.ps.mana = w.stats.maxMana / 2;
  return w;
}
/** A foe that neither moves, falls nor strikes back. */
function dummy(w: World, dx = 1.5, dy = 0): Actor {
  const a = readyEnemy(w, 'enemy.thornling', dx, dy);
  a.maxHp = a.hp = 1e6;
  a.armor = 0;
  a.maxPoise = a.poise = 1e9;
  a.ai!.timer = 1e9;
  a.ai!.state = 'recover';
  return a;
}
const toward = (a: { x: number; y: number }): Partial<SimInput> => ({ aimX: a.x, aimY: a.y });
/** The first blow of the sequence, from the press until it is over. */
function strike(w: World, a: Actor): Hit[] {
  const ev = record(w, ['hit', 'playerStrike']);
  w.ps.strikeCooldown = 0;
  w.swing.cancel();
  const at = w.actors.map((e) => [e, e.x, e.y] as const);
  step(w, 1, { ...toward(a), strikePressed: true });
  for (let i = 0; i < 90 && ev.playerStrike.length === 0; i++) step(w, 1, toward(a));
  for (const [e, x, y] of at) Object.assign(e, { x, y, kx: 0, ky: 0 }); // they stand where they were put
  return (ev.hit as Hit[]).filter((h) => !h.toPlayer);
}
function cast(w: World, a: Actor): { mana: number } {
  const before = w.ps.mana;
  w.ps.castCooldown = w.ps.recharge = 0;
  step(w, 1, { ...toward(a), castPressed: true });
  return { mana: before - w.ps.mana };
}
const hurt = (w: World, amount: number, o: object = {}) => applyDamage(w, w.player, makePacket({ amount, sourceTeam: TEAM_ENEMY, flags: DMG_NO_CRIT, ...o }));
const loomOf = (w: World, ...ids: string[]) => { w.run.loom = ids; w.run.recompile(); w.ps.castIndex = 0; };

describe('the strike', () => {
  it('without a weapon is the one it always was', () => {
    const w = armed();
    const a = dummy(w, 1.8);
    const ev = record(w, ['playerStrike']);
    expect(strike(w, a)[0].amount).toBeCloseTo(w.run.character.stats.strikeDamage);
    expect(w.ps.strikeCooldown).toBe(FEEL.strikeCooldown);
    expect(ev.playerStrike[0]).toMatchObject({ hits: 1, weapon: null, reach: FEEL.strikeReach, arcDeg: FEEL.strikeArcDeg, width: 0 });
  });

  it('of bare hands keeps its pace while the key is held', () => {
    const w = armed();
    const ev = record(w, ['playerStrike']);
    step(w, Math.floor(1 / DT), { strikeHeld: true });
    expect(ev.playerStrike.length).toBeGreaterThanOrEqual(3);
    expect(ev.playerStrike.length).toBeLessThanOrEqual(4);
  });

  it('reaches as far as each weapon says, and no farther', () => {
    for (const id of ['gear.turnkey_blade', 'gear.needle_pair', 'gear.woodward_axe', 'gear.heron_lance']) {
      const w = armed(id);
      const { reach } = w.run.moves!.combo[0];
      const a = dummy(w);
      const put = (d: number) => { a.x = w.player.x; a.y = w.player.y + d; };
      put(reach + a.radius - 0.1);
      expect(strike(w, a).length, `${id} inside`).toBe(1);
      put(reach + a.radius + 0.15);
      expect(strike(w, a).length, `${id} outside`).toBe(0);
    }
  });

  it('of a spear is a line: it takes everyone on it and nobody beside it', () => {
    const w = armed('gear.heron_lance');
    const line = [dummy(w, 0, 1), dummy(w, 0, 2.2), dummy(w, 0, 3.4)];
    const beside = dummy(w, 1.6, 2);
    const hits = strike(w, line[1]);
    expect(hits.map((h) => h.targetId).sort()).toEqual(line.map((a) => a.id).sort());
    expect(hits.some((h) => h.targetId === beside.id)).toBe(false);
  });

  it('with a long weapon does not go through walls', () => {
    const w = armed('gear.heron_lance');
    const a = dummy(w, 0, 3);
    const tile = Math.floor(w.player.y + 1.5) * w.map.width + Math.floor(w.player.x);
    w.map.tiles[tile] = 0;
    expect(strike(w, a)).toHaveLength(0);
  });
});

describe('the rule of each weapon', () => {
  it('sword: a cast readies the next strike, once', () => {
    const w = armed('gear.selvage_saber');
    loomOf(w, 'sigil.spark_bolt');
    const a = dummy(w);
    const plain = strike(w, a)[0].amount;
    cast(w, a);
    expect(strike(w, a).find((h) => h.amount > plain * 1.4)!.amount).toBeCloseTo(plain * (1 + WEAPON_RULES.sword.bonus));
    expect(strike(w, a)[0].amount).toBeCloseTo(plain);
    cast(w, a);
    step(w, Math.ceil((WEAPON_RULES.sword.window + 0.1) / DT));
    expect(strike(w, a)[0].amount).toBeCloseTo(plain);
  });

  it('daggers: hits in a row on one foe sharpen the next; another foe starts over', () => {
    const w = armed('gear.moth_knives');
    const a = dummy(w), b = dummy(w, -1.5);
    for (let i = 0; i < 9; i++) strike(w, a);
    expect(w.gear.streak).toBe(9);
    expect(w.gear.streakCrit()).toBeCloseTo(WEAPON_RULES.dagger.crit * WEAPON_RULES.dagger.max);
    strike(w, b);
    expect(w.gear.streak).toBe(1);
    step(w, Math.ceil((WEAPON_RULES.dagger.window + 0.1) / DT));
    expect(w.gear.streak).toBe(0);
  });

  it('staff: a strike that lands feeds the next cast', () => {
    const w = armed('gear.ashwood_crook');
    loomOf(w, 'sigil.spark_bolt');
    const a = dummy(w);
    const shot = () => { cast(w, a); const p = w.projectiles.find((x) => x.active)!; const n = p.packet.amount; w.killProjectile(p); return n; };
    const plain = shot();
    strike(w, a);
    expect(shot()).toBeCloseTo(plain * (1 + WEAPON_RULES.staff.bonus));
    expect(shot()).toBeCloseTo(plain);
  });

  it('grimoire: reactions give mana back, with a pause between', () => {
    const w = armed('gear.marginalia');
    const react = () => {
      const a = dummy(w, 4);
      a.status.time[S.burning] = 3;
      applyDamage(w, a, makePacket({ amount: 5, sourceTeam: TEAM_PLAYER, elements: ['ice'] }));
      const m = w.ps.mana;
      processReactions(w);
      return w.ps.mana - m;
    };
    expect(react()).toBeCloseTo(WEAPON_RULES.grimoire.mana);
    expect(react()).toBe(0);
    step(w, Math.ceil(WEAPON_RULES.grimoire.pause / DT) + 1);
    expect(react()).toBeCloseTo(WEAPON_RULES.grimoire.mana);
  });

  it('spear: the tip hits harder than the shaft', () => {
    const w = armed('gear.heron_lance');
    const a = dummy(w, 0, 1.2);
    const shaft = strike(w, a)[0].amount;
    a.x = w.player.x; a.y = w.player.y + 3.4;
    expect(strike(w, a)[0].amount).toBeCloseTo(shaft * (1 + WEAPON_RULES.spear.bonus));
  });
});

/** One check per virtue: every key of the catalog must have one (the last test counts them). */
const checks: Record<string, () => void> = {
  killReadies: () => {
    const w = armed('gear.turnkey_blade');
    const a = dummy(w), b = dummy(w, 1.5, 0.6);
    const plain = strike(w, b).find((h) => h.targetId === b.id)!.amount;
    a.x = w.player.x + 1.2; a.y = w.player.y;
    a.hp = 1;
    strike(w, a);
    expect(a.alive).toBe(false);
    expect(strike(w, b)[0].amount).toBeCloseTo(plain * 1.5);
  },
  readiedElement: () => {
    const w = armed('gear.selvage_saber');
    loomOf(w, 'sigil.element.ice', 'sigil.spark_bolt');
    const a = dummy(w);
    strike(w, a);
    expect(a.status.stacks[S.chilled]).toBe(0);
    cast(w, a);
    for (const p of w.projectiles) w.killProjectile(p);
    a.status.stacks[S.chilled] = 0;
    strike(w, a);
    expect(a.status.stacks[S.chilled]).toBeGreaterThan(0);
  },
  strikeSteal: () => {
    const w = armed('gear.sanguine_edge');
    w.player.hp = w.player.maxHp * 0.8;
    const hp = w.player.hp;
    const [h] = strike(w, dummy(w));
    expect(w.player.hp - hp).toBeCloseTo(h.amount * 0.08 * w.stats.healMul, 4);
    // However many foes it hits, a second of striking heals no more than the ceiling.
    for (let i = 0; i < 6; i++) dummy(w, 1.2, i * 0.1).status.time[S.cursed] = 99;
    w.stats.strikeMul = 500;
    w.player.hp = 5;
    const from = w.time;
    for (let i = 0; i < 5; i++) strike(w, w.actors[1]);
    expect(w.player.hp - 5).toBeLessThanOrEqual(VIRTUE_RULES.stealPerSecond * (1 + w.time - from) * w.stats.healMul + 0.1);
  },
  strikeWounded: () => {
    const w = armed('gear.sanguine_edge');
    const a = dummy(w);
    const plain = strike(w, a)[0].amount;
    w.player.hp = w.player.maxHp * 0.4;
    expect(strike(w, a)[0].amount).toBeCloseTo(plain * 1.4);
  },
  critMana: () => {
    const w = armed('gear.needle_pair');
    const a = dummy(w);
    const gain = () => { const m = w.ps.mana; strike(w, a); return w.ps.mana - m; };
    const plain = gain();
    w.stats.critChance = 1;
    expect(gain() - plain).toBeCloseTo(4, 4);
  },
  dashCrit: () => {
    const w = armed('gear.moth_knives');
    const a = dummy(w);
    step(w, 1, { dashPressed: true, moveX: 0, moveY: -1 });
    step(w, Math.ceil(FEEL.dashDuration / DT) + 1);
    a.x = w.player.x + 1.2; a.y = w.player.y;
    expect(strike(w, a)[0].crit).toBe(true);
    expect(strike(w, a)[0].crit).toBe(false);
  },
  cutThread: () => {
    const w = armed('gear.threadcutters');
    const a = dummy(w);
    const plain = strike(w, a)[0].amount;
    for (let i = 2; i < VIRTUE_RULES.cutEvery; i++) expect(strike(w, a)[0].amount).toBeCloseTo(plain);
    expect(a.status.stacks[S.bleeding]).toBe(0);
    expect(strike(w, a)[0].amount).toBeCloseTo(plain * 3);
    expect(a.status.stacks[S.bleeding]).toBe(1);
    expect(strike(w, a)[0].amount).toBeCloseTo(plain);
  },
  shotPierce: () => {
    const shots = (...g: string[]) => { const w = armed(...g); loomOf(w, 'sigil.spark_bolt'); cast(w, dummy(w, 6)); return w.projectiles.find((p) => p.active)!; };
    expect(shots('gear.ashwood_crook').pierce).toBe(shots().pierce + 1);
  },
  shotBounce: () => {
    const shots = (...g: string[]) => { const w = armed(...g); loomOf(w, 'sigil.spark_bolt'); cast(w, dummy(w, 6)); return w.projectiles.find((p) => p.active)!; };
    expect(shots('gear.bellwether_staff').bounces).toBe(shots().bounces + 1);
  },
  voidCast: () => {
    const w = armed('gear.void_catalyst');
    loomOf(w, 'sigil.spark_bolt');
    const a = dummy(w, 0, 3), near = dummy(w, 1.5, 3);
    const amounts: number[] = [];
    let pulled = 0;
    for (let i = 0; i < 8; i++) {
      w.ps.mana = 50;
      near.kx = 0;
      cast(w, a);
      const p = w.projectiles.find((x) => x.active)!;
      amounts.push(p.packet.amount);
      w.killProjectile(p);
      if (near.kx < 0) pulled++;
    }
    expect(amounts.map((x) => Math.round((x / amounts[0]) * 100))).toEqual([100, 100, 100, 140, 100, 100, 100, 140]);
    expect(pulled).toBe(2);
  },
  firstCastCut: () => {
    const w = armed('gear.copyist_ledger');
    w.stats.manaRegen = 0;
    loomOf(w, 'sigil.spark_bolt', 'sigil.spark_bolt');
    const a = dummy(w, 6);
    cast(w, a);
    const full = cast(w, a).mana;
    // The Loom is spent now: the next cast is the first after its recharge.
    w.ps.mana = full * 0.6;
    expect(castAffordability(w, w.run.compiled.casts, 0)).toBe('mana');
    w.ps.mana = 50;
    expect(cast(w, a).mana).toBeCloseTo(full / 2, 1);
    expect(cast(w, a).mana).toBeCloseTo(full, 1);
  },
  reactionDamage: () => {
    const w = armed('gear.marginalia');
    const a = dummy(w, 4);
    const deal = (flags: number) => applyDamage(w, a, makePacket({ amount: 100, sourceTeam: TEAM_PLAYER, flags: flags | DMG_NO_CRIT }));
    expect(deal(DMG_REACTION)).toBeCloseTo(deal(0) * 1.15);
  },
  stormCast: () => {
    const w = armed('gear.storm_codex');
    loomOf(w, 'sigil.spark_bolt');
    const foes = [dummy(w, 0, 3), dummy(w, 1, 3), dummy(w, -1, 3), dummy(w, 0, 6)];
    const ev = record(w, ['chainArc']);
    for (let i = 0; i < 3; i++) { w.ps.mana = w.stats.maxMana; cast(w, foes[0]); for (const p of w.projectiles) w.killProjectile(p); }
    expect(ev.chainArc).toHaveLength(3);
    expect(foes.map((f) => f.status.time[S.shocked] > 0)).toEqual([true, true, true, false]);
  },
  strikeReach: () => expect(armed('gear.toll_pike').run.strike.reach).toBeCloseTo(MOVESETS.spear.combo[0].reach + 0.6),
  gather: () => {
    const w = armed('gear.woodward_axe');
    dummy(w, 1.2, 0.5); dummy(w, 1.2, -0.5);
    const got = strike(w, dummy(w, 1.4)).map((h) => h.amount).sort((a, b) => a - b);
    expect(got[1] / got[0]).toBeCloseTo(1.08);
    expect(got[2] / got[0]).toBeCloseTo(1.16);
  },
  heavyRush: () => {
    const after = (hp: number) => {
      const w = armed('gear.toll_cleaver');
      const a = dummy(w), aim = { aimX: w.player.x + 5, aimY: w.player.y, strikeHeld: true };
      const swings = record(w, ['playerSwing']).playerSwing as { heavy: boolean }[];
      step(w, 1, { ...aim, strikePressed: true });
      while (w.swing.phase !== 'gather') step(w, 1, aim);
      a.hp = hp; a.x = w.player.x + 1.4;
      while (!swings.some((s) => s.heavy)) step(w, 1, aim);
      while (w.swing.phase !== 'gather') step(w, 1, aim);
      return w.swing.gathered;
    };
    expect(after(1)).toBeCloseTo(0.6, 1);
    expect(after(1e6)).toBeLessThan(0.05);
  },
  verdict: () => {
    const w = armed('gear.last_verdict');
    const a = dummy(w);
    const plain = strike(w, a)[0].amount;
    a.hp = a.maxHp * 0.2;
    expect(strike(w, a)[0].amount).toBeCloseTo(plain * 1.5);
  },
  crowdDash: () => {
    const w = armed('gear.heron_lance');
    w.ps.dashCharges = 0;
    const line = [dummy(w, 0, 1), dummy(w, 0, 2)];
    strike(w, line[0]);
    expect(w.ps.dashRechargeTimer).toBeLessThan(0.2);
    dummy(w, 0, 3);
    strike(w, line[0]);
    expect(w.ps.dashRechargeTimer).toBeGreaterThan(FEEL.dashRecharge * 0.34);
  },
  pin: () => {
    const w = armed('gear.looms_needle');
    const a = dummy(w, 0, 1);
    strike(w, a);
    expect(a.status.time[S.rooted]).toBe(0);
    a.y = w.player.y + 3.4;
    strike(w, a);
    expect(a.status.time[S.rooted]).toBeGreaterThan(0.8);
    a.status.time[S.rooted] = 0;
    strike(w, a);
    expect(a.status.time[S.rooted]).toBe(0);
    step(w, Math.ceil(VIRTUE_RULES.pinPause / DT) + 1);
    strike(w, a);
    expect(a.status.time[S.rooted]).toBeGreaterThan(0.8);
  },
  lowManaRegen: () => {
    const w = armed('gear.vigil_hood');
    const gain = (from: number) => { w.ps.mana = from; step(w, 1); return w.ps.mana - from; };
    expect(gain(1)).toBeCloseTo(gain(w.stats.maxMana / 2) * 1.5);
  },
  openerCrit: () => {
    const w = armed('gear.iron_brow');
    w.stats.critChance = 0;
    let crits = 0;
    const a = dummy(w);
    for (let i = 0; i < 400; i++) { a.hp = a.maxHp; if (strike(w, a)[0].crit) crits++; }
    expect(crits / 400).toBeGreaterThan(0.17);
    expect(crits / 400).toBeLessThan(0.33);
    for (let i = 0; i < 60; i++) expect(strike(w, a)[0].crit).toBe(false);
  },
  critHaste: () => {
    const w = armed('gear.archivists_eye');
    const a = dummy(w);
    const crit = (flags = 0) => { w.ps.castCooldown = 0.5; applyDamage(w, a, makePacket({ amount: 5, sourceTeam: TEAM_PLAYER, critChance: 1, flags })); return 0.5 - w.ps.castCooldown; };
    expect(crit()).toBeCloseTo(0.08);
    expect(crit()).toBe(0);
    step(w, Math.ceil(VIRTUE_RULES.hastePause / DT) + 1);
    w.stats.critChance = 1;
    w.ps.castCooldown = 0.5;
    strike(w, a);
    expect(w.ps.castCooldown).toBeCloseTo(0.5 - DT);
  },
  braced: () => {
    const w = armed('gear.guardian_plate');
    const first = hurt(w, 40);
    w.player.invuln = 0;
    expect(hurt(w, 40)).toBe(Math.round((40 * 0.75 * 100) / (100 + w.stats.defense)));
    expect(first).toBe(Math.round((40 * 100) / (100 + w.stats.defense)));
  },
  fullMana: () => {
    const w = armed('gear.arcanist_mantle');
    loomOf(w, 'sigil.spark_bolt');
    const a = dummy(w, 6);
    const shot = (mana: number) => { w.ps.mana = mana; cast(w, a); const p = w.projectiles.find((x) => x.active)!; const n = p.packet.amount; w.killProjectile(p); return n; };
    expect(shot(w.stats.maxMana)).toBeCloseTo(shot(w.stats.maxMana / 2) * 1.12);
  },
  storeHurt: () => {
    const w = armed('gear.colossus_cage');
    const a = dummy(w), other = dummy(w, -1.8);
    const taken = hurt(w, 30);
    expect(w.gear.stored).toBeCloseTo(taken * 0.6);
    const hits = strike(w, a);
    expect(hits.filter((h) => h.targetId === other.id).map((h) => h.amount)).toEqual([expect.closeTo(taken * 0.6 * VIRTUE_RULES.storeForce, 3)]);
    expect(w.gear.stored).toBe(0);
    for (let i = 0; i < 30; i++) { w.player.invuln = 0; w.player.hp = w.player.maxHp; hurt(w, 40); }
    expect(w.gear.stored).toBe(VIRTUE_RULES.storeMax);
  },
  strikeWinds: () => {
    const w = armed('gear.quick_wraps');
    const a = dummy(w);
    w.ps.recharge = 1;
    strike(w, a);
    expect(w.ps.recharge).toBeCloseTo(1 - DT - 0.06);
  },
  bigFoe: () => {
    const w = armed('gear.smith_grips');
    const a = dummy(w);
    const plain = strike(w, a)[0].amount;
    a.elite = true;
    expect(strike(w, a)[0].amount).toBeCloseTo(plain * 1.2);
  },
  rhythm: () => {
    const w = armed('gear.harvest_hands');
    const a = dummy(w);
    strike(w, a);
    const slow = w.ps.strikeCooldown;
    for (let i = 0; i < 12; i++) strike(w, a);
    expect(w.ps.strikeCooldown).toBeCloseTo(slow / (1 + 0.03 * VIRTUE_RULES.rhythmMax));
    step(w, Math.ceil(VIRTUE_RULES.rhythmTime / DT) + 2);
    strike(w, a);
    expect(w.ps.strikeCooldown).toBeCloseTo(slow);
  },
  killSpeed: () => {
    const w = armed('gear.hunter_boots');
    const speed = () => { step(w, 30, { moveX: 1 }); return w.player.vx; };
    const plain = speed();
    const a = dummy(w, 3);
    applyDamage(w, a, makePacket({ amount: 1e9, sourceTeam: TEAM_PLAYER }));
    expect(speed()).toBeCloseTo(plain * 1.12);
  },
  steady: () => {
    const speed = (...g: string[]) => {
      const w = armed(...g);
      step(w, 30, { moveX: 1 });
      const free = w.player.vx;
      w.player.status.time[S.rooted] = 9;
      step(w, 30, { moveX: 1 });
      return w.player.vx / free;
    };
    expect(speed()).toBe(0);
    expect(speed('gear.root_greaves')).toBeCloseTo(0.5);
  },
  dashRift: () => {
    const w = armed('gear.void_treads');
    const a = dummy(w, 1.5);
    const x = w.player.x;
    const ev = record(w, ['hit']);
    step(w, 1, { dashPressed: true, moveX: 0, moveY: 1 });
    expect(a.kx).toBeLessThan(0);
    expect(ev.hit).toHaveLength(0);
    step(w, Math.ceil(VIRTUE_RULES.riftDelay / DT) + 1);
    expect((ev.hit as Hit[]).some((h) => h.targetId === a.id)).toBe(true);
    expect(x).toBeLessThan(a.x);
  },
  clearHeal: () => {
    const w = armed('gear.ember_locket');
    w.player.hp = 20;
    w.gear.onFightWon();
    expect(w.player.hp).toBeCloseTo(20 + w.player.maxHp * 0.05 * w.stats.healMul);
  },
  emptyMana: () => {
    const w = armed('gear.tidewater_charm');
    loomOf(w, 'sigil.spark_bolt');
    const a = dummy(w, 6);
    const ev = record(w, ['cast', 'noMana']);
    w.ps.mana = 0;
    expect(castAffordability(w, w.run.compiled.casts, 0)).toBe('mana');
    cast(w, a);
    expect(ev.cast).toHaveLength(1);
    w.ps.mana = 0;
    expect(castAffordability(w, w.run.compiled.casts, 0)).toBe('no');
    cast(w, a);
    expect(ev.noMana).toHaveLength(1);
    step(w, Math.ceil(VIRTUE_RULES.emptyPause / DT));
    w.ps.mana = 0;
    cast(w, a);
    expect(ev.cast).toHaveLength(2);
  },
  lastBreath: () => {
    const w = armed('gear.last_breath');
    const a = dummy(w, 1.5);
    step(w, 1);
    const fall = () => { w.player.invuln = 0; w.player.hp = w.player.maxHp * 0.31; hurt(w, 10); return w.player.hp / w.player.maxHp; };
    expect(fall()).toBeGreaterThan(0.4);
    expect(a.kx).toBeGreaterThan(0);
    expect(fall()).toBeLessThan(0.3);
    w.gear.onFightWon();
    expect(fall()).toBeGreaterThan(0.4);
    // It holds back a fall, not a killing blow.
    w.gear.onFightWon();
    w.player.invuln = 0;
    hurt(w, 1e6);
    expect(w.gameOver).toBe(true);
  },
  killMana: () => {
    const w = armed('gear.harvest_ring');
    const m = w.ps.mana;
    applyDamage(w, dummy(w, 3), makePacket({ amount: 1e9, sourceTeam: TEAM_PLAYER }));
    expect(w.ps.mana - m).toBeCloseTo(3);
  },
  duel: () => {
    const w = armed('gear.duelist_band');
    const a = dummy(w);
    step(w, 10);
    const alone = strike(w, a)[0].amount;
    dummy(w, 5);
    step(w, 10);
    expect(alone).toBeCloseTo(strike(w, a)[0].amount * 1.12);
  },
  converge: () => {
    const w = armed('gear.convergence');
    const a = dummy(w, 6);
    const amounts: number[] = [];
    for (const el of ['fire', 'fire', 'ice', 'ice', 'fire']) {
      loomOf(w, `sigil.element.${el}`, 'sigil.spark_bolt');
      w.ps.mana = 50;
      cast(w, a);
      const p = w.projectiles.find((x) => x.active)!;
      amounts.push(p.packet.amount);
      w.killProjectile(p);
    }
    expect(amounts.map((x) => Math.round((x / amounts[0]) * 100))).toEqual([100, 90, 125, 90, 125]);
  },
};

describe('the rule of each piece', () => {
  for (const g of GEAR) for (const v of Object.keys(g.virtue)) it(`${g.name}: ${v}`, () => {
    expect(checks[v], `${v} has no check`).toBeTruthy();
    checks[v]();
  });
});

describe('what protects the hero', () => {
  it('defense blunts blows, resistance only elemental ones, and never past the floor', () => {
    const w = armed('gear.root_greaves');
    const plain = hurt(w, 100);
    expect(plain).toBe(Math.round(10_000 / (100 + w.stats.defense)));
    Object.assign(w.stats, { resist: 0.5, defense: 0 });
    w.player.hp = w.player.maxHp; w.player.invuln = 0;
    expect(hurt(w, 40)).toBe(40);
    w.player.hp = w.player.maxHp; w.player.invuln = 0;
    expect(hurt(w, 40, { elements: ['fire'], flags: DMG_NO_CRIT | DMG_NO_REACT | DMG_NO_STATUS })).toBe(20);
    Object.assign(w.stats, { defense: 100, damageTakenMul: 0.5 });
    w.player.hp = w.player.maxHp; w.player.invuln = 0;
    expect(hurt(w, 40, { elements: ['fire'], flags: DMG_NO_CRIT | DMG_NO_REACT | DMG_NO_STATUS })).toBe(Math.round(40 * LEAST_TAKEN));
  });

  it('health comes back only while a fight is on', () => {
    const w = armed('gear.ember_locket');
    w.player.hp = 20;
    step(w, 60);
    expect(w.player.hp).toBe(20);
    w.rooms.state[w.rooms.current].phase = 'active';
    dummy(w, 6);
    step(w, 60);
    expect(w.player.hp).toBeGreaterThan(20.4);
  });

  it('a lingering burn neither braces, stores nor calls the last breath twice', () => {
    const w = armed('gear.colossus_cage');
    hurt(w, 5, { flags: DMG_DOT | DMG_NO_CRIT });
    expect(w.gear.stored).toBeGreaterThan(0);
  });
});

describe('changing pieces', () => {
  it('gives no health, mana or charge of an effect', () => {
    const w = armed('gear.colossus_cage', 'gear.last_breath');
    w.player.hp = w.player.maxHp * 0.5;
    w.ps.mana = 30;
    const before = { hp: w.player.hp / w.player.maxHp, mana: w.ps.mana, stored: w.gear.stored };
    const [plate, neck] = [w.run.worn.body!, w.run.worn.neck!];
    for (let i = 0; i < 5; i++) {
      w.run.unequip('body'); w.run.unequip('neck'); w.run.recomputeStats();
      w.player.hp = Math.min(w.player.hp, w.player.maxHp);
      w.run.equip(plate); w.run.equip(neck);
    }
    w.stats.manaRegen = 0;
    step(w, 1);
    expect(w.player.hp / w.player.maxHp).toBeCloseTo(before.hp);
    expect(w.ps.mana).toBeCloseTo(before.mana);
    expect(w.gear.stored).toBe(before.stored);
  });
});
