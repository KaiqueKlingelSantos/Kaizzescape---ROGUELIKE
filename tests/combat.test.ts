import { describe, expect, it } from 'vitest';
import { STATUS_INDEX } from '../src/data/elements';
import { FEEL, ROOMS } from '../src/data/balance';
import { applyDamage, applyStatus, hasStatus, makePacket, tickStatuses } from '../src/combat/damage';
import { processReactions } from '../src/combat/reactions';
import { DMG_NO_STATUS, TEAM_ENEMY, TEAM_PLAYER } from '../src/sim/types';
import { DT, makeWorld, readyEnemy, record, step } from './helpers';

const S = STATUS_INDEX;
const hit = (amount: number, elements: Array<'fire' | 'ice' | 'lightning' | 'arcane' | 'shadow'> = [], flags = 0) =>
  makePacket({ amount, sourceTeam: TEAM_PLAYER, elements, flags, critChance: 0 });

describe('Damage pipeline', () => {
  it('applies elemental resistance and armor multiplicatively', () => {
    const w = makeWorld();
    const brute = readyEnemy(w, 'enemy.barkhide'); // armor 0.25, fire resist -0.35
    expect(applyDamage(w, brute, hit(100, ['fire'], DMG_NO_STATUS))).toBeCloseTo(100 * 1.35 * 0.75, 5);
    expect(applyDamage(w, brute, hit(10, [], DMG_NO_STATUS))).toBeCloseTo(7.5, 5);
  });

  it('cursed targets take 25% more damage', () => {
    const w = makeWorld();
    const a = readyEnemy(w, 'enemy.barkhide');
    a.armor = 0;
    a.status.time[S.cursed] = 4;
    expect(applyDamage(w, a, hit(10))).toBeCloseTo(12.5, 5);
  });

  it('enemies are immune while their spawn portal is open', () => {
    const w = makeWorld();
    const p = w.player;
    const a = w.spawnEnemy('enemy.thornling', p.x + 3, p.y, { room: w.floor.startRoom });
    const ev = record(w, ['immune']);
    expect(applyDamage(w, a, hit(50))).toBe(0);
    expect(ev.immune.length).toBe(1);
  });

  it('five ice applications freeze; fire on frozen triggers Thermal Shock exactly once', () => {
    const w = makeWorld();
    const ev = record(w, ['reaction']);
    const brute = readyEnemy(w, 'enemy.barkhide');
    for (let i = 0; i < 4; i++) applyDamage(w, brute, hit(1, ['ice']));
    expect(hasStatus(brute, 'frozen')).toBe(false);
    applyDamage(w, brute, hit(1, ['ice']));
    expect(hasStatus(brute, 'frozen')).toBe(true);
    const before = brute.hp;
    const direct = applyDamage(w, brute, hit(10, ['fire']));
    expect(w.reactionQueue.length).toBe(1);
    expect(hasStatus(brute, 'frozen')).toBe(false); // consumed
    processReactions(w);
    expect(ev.reaction).toHaveLength(1);
    expect((ev.reaction[0] as { id: string }).id).toBe('thermalShock');
    const bonus = direct * 2.5 * 1.35 * 0.75; // reaction damage is fire again → mitigated again
    expect(before - brute.hp).toBeCloseTo(direct + bonus, 4);
  });

  it('reactions never chain: reaction damage cannot trigger a second reaction', () => {
    const w = makeWorld();
    const a = readyEnemy(w, 'enemy.barkhide');
    a.status.time[S.frozen] = 2;
    a.status.time[S.marked] = 5; // a later fire hit could detonate this mark…
    applyDamage(w, a, hit(5, ['fire']));
    processReactions(w);
    expect(w.reactionQueue.length).toBe(0); // …but the thermal-shock damage is flagged DMG_NO_REACT
    expect(hasStatus(a, 'marked')).toBe(true);
    expect(w.run.reactions).toBe(1);
  });

  it('reaction internal cooldown allows one reaction per target per 0.35 s', () => {
    const w = makeWorld();
    const a = readyEnemy(w, 'enemy.barkhide');
    a.status.time[S.burning] = 3;
    applyDamage(w, a, hit(2, ['ice']));
    a.status.time[S.burning] = 3;
    applyDamage(w, a, hit(2, ['ice']));
    expect(w.reactionQueue.length).toBe(1);
    for (let i = 0; i < 24; i++) tickStatuses(w, a, DT); // 0.4 s
    a.status.time[S.burning] = 3;
    applyDamage(w, a, hit(2, ['ice']));
    expect(w.reactionQueue.length).toBe(2);
  });

  it('shocked is consumed by the arc it produces (no arc spam)', () => {
    const w = makeWorld();
    const ev = record(w, ['chainArc']);
    const a = readyEnemy(w, 'enemy.barkhide', 3, 0);
    const b = readyEnemy(w, 'enemy.barkhide', 3, 1.5);
    a.status.time[S.shocked] = 3;
    applyDamage(w, a, hit(10));
    applyDamage(w, a, hit(10));
    expect(w.reactionQueue.filter((q) => q.kind === 'shockArc')).toHaveLength(1);
    const bHp = b.hp;
    w.player.invuln = 1e9;
    step(w, 1); // reactions resolve inside the tick, after the spatial hash is rebuilt
    expect(ev.chainArc).toHaveLength(1);
    expect(b.hp).toBeLessThan(bHp);
  });

  it('burning deals damage over time every 0.5 s and DoT never staggers', () => {
    const w = makeWorld();
    const ev = record(w, ['hit']);
    const a = readyEnemy(w, 'enemy.barkhide');
    applyStatus(w, a, 'fire', hit(20, ['fire']), 20);
    const hp = a.hp;
    const poise = a.poise;
    for (let i = 0; i < 61; i++) tickStatuses(w, a, DT);
    const dots = ev.hit.filter((h) => (h as { dot: boolean }).dot);
    expect(dots.length).toBe(2);
    expect(a.hp).toBeLessThan(hp);
    expect(a.poise).toBe(poise);
  });

  it('player dash grants invulnerability frames', () => {
    const w = makeWorld();
    const ev = record(w, ['playerDash', 'immune']);
    step(w, 1, { dashPressed: true, moveX: 1 });
    expect(ev.playerDash).toHaveLength(1);
    expect(w.player.invuln).toBeGreaterThan(0);
    expect(applyDamage(w, w.player, makePacket({ amount: 30, sourceTeam: TEAM_ENEMY }))).toBe(0);
    expect(ev.immune).toHaveLength(1);
  });

  it('revive relic restores the player once, then death ends the run', () => {
    const w = makeWorld(4242, { meta: [{ stat: 'revives', op: 'add', value: 1 }] });
    const ev = record(w, ['playerDeath']);
    w.killActor(w.player);
    expect(w.player.alive).toBe(true);
    expect(w.player.hp).toBeCloseTo(w.player.maxHp * 0.5);
    w.killActor(w.player);
    expect(w.player.alive).toBe(false);
    expect(w.gameOver).toBe(true);
    expect(ev.playerDeath).toEqual([{ revived: true }, { revived: false }]);
  });

  it('the flash of the blow that fells the hero goes out during the fall (KZS-108)', () => {
    const w = makeWorld();
    applyDamage(w, w.player, makePacket({ amount: 1e6, sourceTeam: TEAM_ENEMY, sourceX: w.player.x + 1, sourceY: w.player.y }));
    expect(w.gameOver).toBe(true);
    expect(w.player.flash).toBeGreaterThan(0);
    step(w, 120);
    expect(w.player.flash).toBeLessThanOrEqual(0);
    expect(w.player.invuln).toBeLessThanOrEqual(0);
  });
});

describe('Enemy fairness rules', () => {
  it('attack tokens cap simultaneous melee attackers at 2', () => {
    const w = makeWorld();
    w.player.invuln = 1e9;
    const pack = [0, 1, 2, 3, 4, 5].map((i) => readyEnemy(w, 'enemy.thornling', Math.cos(i) * 1.6, Math.sin(i) * 1.6));
    let attacksSeen = 0;
    for (let t = 0; t < 600; t++) {
      step(w, 1);
      const attacking = pack.filter((a) => a.alive && (a.ai!.state === 'windup' || a.ai!.state === 'active')).length;
      attacksSeen += attacking;
      expect(w.tokens.melee).toBeLessThanOrEqual(2);
      expect(attacking).toBeLessThanOrEqual(2);
    }
    expect(attacksSeen).toBeGreaterThan(0);
  });

  it('every enemy attack is telegraphed from the attacker', () => {
    const w = makeWorld();
    w.player.invuln = 1e9;
    const ev = record(w, ['telegraph', 'enemyAttack']);
    readyEnemy(w, 'enemy.sporecaster', 5, 0);
    readyEnemy(w, 'enemy.thornling', -2, 0);
    readyEnemy(w, 'enemy.duskstalker', 0, 4);
    step(w, 900);
    const attacks = ev.enemyAttack as Array<{ actorId: number }>;
    const tele = ev.telegraph as Array<{ actorId: number }>;
    expect(attacks.length).toBeGreaterThan(3);
    for (const atk of attacks) expect(tele.some((t) => t.actorId === atk.actorId)).toBe(true);
  });
});

describe('Boss', () => {
  it('runs three phases without skipping, is immune during transitions, and opens the exit when slain', () => {
    const w = makeWorld();
    w.player.invuln = 1e9;
    const ev = record(w, ['bossPhase', 'kill', 'arenaWarning', 'arenaChanged']);
    const boss = readyEnemy(w, 'enemy.warden', 0, 4);
    applyDamage(w, boss, hit(1e6));
    expect(boss.hp).toBeCloseTo(boss.maxHp * 0.66, 3);
    step(w, 1);
    expect(boss.phase).toBe(2);
    expect(boss.ai!.state).toBe('transition');
    expect(applyDamage(w, boss, hit(1e6))).toBe(0);
    step(w, Math.ceil(2.2 / DT)); // 1.8 s transition + 0.16 s phase hit stop
    expect(ev.arenaChanged).toHaveLength(1);
    expect(boss.ai!.state).not.toBe('transition');
    applyDamage(w, boss, hit(1e6));
    expect(boss.hp).toBeCloseTo(boss.maxHp * 0.33, 3);
    step(w, Math.ceil(2.2 / DT));
    expect(boss.phase).toBe(3);
    applyDamage(w, boss, hit(1e6));
    expect(boss.alive).toBe(false);
    expect(ev.bossPhase).toEqual([{ phase: 2 }, { phase: 3 }]);
    expect(ev.arenaWarning).toHaveLength(2);
    expect((ev.kill as Array<{ boss: boolean }>).some((k) => k.boss)).toBe(true);
    expect(w.run.bossDefeated).toBe(true);
    step(w, Math.ceil((ROOMS.bossPortalDelay + FEEL.hitStopBossKill + 0.1) / DT)); // portal delay + boss-kill hit stop
    expect(w.interactables.some((i) => i.kind === 'exitPortal')).toBe(true);
  });
});
