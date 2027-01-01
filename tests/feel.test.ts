import { describe, expect, it } from 'vitest';
import { BIOME_LOOK, FEEDBACK, VFX } from '../src/data/artDirection';
import { FEEL } from '../src/data/balance';
import { RELICS } from '../src/data/relics';
import { SIGILS } from '../src/data/sigils';
import { deathLurch, deathSwell, playerFlashLevel, rewardTier } from '../src/render/entities';
import { ISO, IsoCamera } from '../src/render/isoCamera';
import type { Interactable, InteractableKind } from '../src/sim/types';
import { BossCardState, phaseNumeral } from '../src/ui/bossCard';
import { EMPTY_INPUT } from '../src/sim/world';
import { DT, makeWorld, readyEnemy } from './helpers';

/** Phase 6 game feel (art bible §8.2). */

function prop(kind: InteractableKind, choices: string[] = [], itemId: string | null = null): Interactable {
  return { id: 1, kind, x: 0, y: 0, room: 0, used: false, price: 0, itemId, choices, paid: false };
}

describe('feedback tiers', () => {
  it('scale with importance: trauma and kick never decrease from kill to elite kill to boss kill', () => {
    const { kill, eliteKill, bossKill } = FEEDBACK.tiers;
    expect(eliteKill.trauma).toBeGreaterThanOrEqual(kill.trauma);
    expect(bossKill.trauma).toBeGreaterThanOrEqual(eliteKill.trauma);
    expect(eliteKill.kick).toBeGreaterThanOrEqual(kill.kick);
    expect(bossKill.kick).toBeGreaterThanOrEqual(eliteKill.kick);
    for (const t of Object.values(FEEDBACK.tiers)) {
      expect(t.trauma).toBeLessThanOrEqual(1);
      expect(t.kick).toBeLessThanOrEqual(FEEDBACK.kick.max);
      expect(t.aberration).toBeLessThanOrEqual(1);
    }
    // Hit stop tiers (sim side) follow the same order, and a boss falling stops at least as long as a phase change.
    expect(FEEL.hitStopKillElite).toBeGreaterThan(FEEL.hitStopCrit);
    expect(FEEL.hitStopBossKill).toBeGreaterThanOrEqual(FEEL.hitStopBossPhase);
  });

  it('death bursts fit their particle budgets at density 1', () => {
    const d = FEEDBACK.death;
    expect(d.kill.sparks + d.kill.motes).toBeLessThanOrEqual(VFX.kill.count);
    expect(d.eliteKill.sparks + d.eliteKill.motes).toBeLessThanOrEqual(36);
    expect(d.bossKill.sparks + d.bossKill.motes).toBeLessThanOrEqual(VFX.budget.reaction.count);
    expect(d.bossKill.bursts).toBe(3);
    expect(d.bossBurstSpan).toBeLessThanOrEqual(1);
  });

  it('the death pop lurches out within 0.15 s and holds, and the swell is over after its time', () => {
    expect(deathLurch(0)).toBe(0);
    expect(deathLurch(0.075)).toBeGreaterThan(0.5);
    expect(deathLurch(0.15)).toBe(1);
    expect(deathLurch(0.4)).toBe(1);
    expect(deathSwell(0)).toBe(0);
    expect(deathSwell(FEEDBACK.death.swellTime / 2)).toBeCloseTo(1, 5);
    expect(deathSwell(FEEDBACK.death.swellTime)).toBe(0);
  });
});

describe('camera kick and shake', () => {
  const settle = (cam: IsoCamera, seconds: number, peak = { v: 0 }) => {
    const o = { x: 0, y: 0 };
    for (let t = 0; t < seconds; t += DT) {
      cam.update(DT, 0, 0, 0, 0);
      cam.kickOffset(o);
      peak.v = Math.max(peak.v, Math.hypot(o.x, o.y));
    }
    return o;
  };

  it('a kick peaks near its size along its direction, then returns to rest within 0.6 s', () => {
    const cam = new IsoCamera();
    cam.snap(0, 0);
    cam.kick(1, 0, 0.2);
    const o = { x: 0, y: 0 };
    let peak = 0;
    let peakT = 0;
    for (let t = DT; t < 0.6; t += DT) {
      cam.update(DT, 0, 0, 0, 0);
      cam.kickOffset(o);
      if (o.x > peak) { peak = o.x; peakT = t; }
      expect(Math.abs(o.y)).toBeLessThan(1e-9);
    }
    expect(peak).toBeGreaterThan(0.15);
    expect(peak).toBeLessThanOrEqual(0.21);
    expect(peakT).toBeLessThan(0.12);
    expect(Math.hypot(o.x, o.y)).toBeLessThan(0.005);
  });

  it('kicks add up to at most the clamp', () => {
    const cam = new IsoCamera();
    cam.snap(0, 0);
    for (let i = 0; i < 6; i++) cam.kick(0, 1, FEEDBACK.tiers.bossKill.kick);
    const peak = { v: 0 };
    settle(cam, 0.5, peak);
    expect(peak.v).toBeLessThanOrEqual(FEEDBACK.kick.max + 1e-9);
  });

  it('many blows together shake no more than the ceiling, and one blow shakes as it always did', () => {
    const reach = (blows: number, each: number): number => {
      const cam = new IsoCamera(), still = new IsoCamera();
      cam.snap(3, 4);
      still.snap(3, 4);
      for (let i = 0; i < blows; i++) cam.addTrauma(each);
      cam.update(DT, 3, 4, 3, 4);
      still.update(DT, 3, 4, 3, 4);
      return cam.camera.position.distanceTo(still.camera.position);
    };
    expect(reach(8, 0.5)).toBeCloseTo(reach(1, ISO.shakeCeiling), 9);
    expect(ISO.shakeCeiling).toBeGreaterThanOrEqual(Math.max(FEEDBACK.tiers.bossKill.trauma, FEEDBACK.tiers.bossPhase.trauma));
    expect(reach(1, 0.4) / reach(1, 0.8)).toBeCloseTo(0.25, 2);
  });

  it('with shake at 0% neither trauma nor kicks move the camera', () => {
    const still = new IsoCamera();
    const shaken = new IsoCamera();
    still.snap(3, 4);
    shaken.snap(3, 4);
    shaken.shakeScale = 0;
    still.shakeScale = 0;
    shaken.addTrauma(1);
    shaken.kick(1, 1, 0.3);
    for (let i = 0; i < 10; i++) {
      still.update(DT, 3, 4, 3, 4);
      shaken.update(DT, 3, 4, 3, 4);
      expect(shaken.camera.position.distanceTo(still.camera.position)).toBeLessThan(1e-9);
    }
  });
});

describe("the player's hit flash (KZS-034)", () => {
  it('peaks under half the lowest bloom threshold, lasts the configured time, and is off under Reduce flashing', () => {
    const lowest = Math.min(...Object.values(BIOME_LOOK).map((l) => l.bloom.threshold));
    const peak = playerFlashLevel(0.1, false);
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThanOrEqual(lowest * 0.5);
    expect(playerFlashLevel(0.1 - FEEDBACK.playerFlash.duration / 2, false)).toBeCloseTo(peak / 2, 5);
    expect(playerFlashLevel(0.1 - FEEDBACK.playerFlash.duration, false)).toBe(0);
    expect(playerFlashLevel(0.1, true)).toBe(0);
  });
});

describe('offers on a pedestal', () => {
  it('never burst past the budget of a reaction', () => {
    expect(FEEDBACK.offer.burst.legendary).toBeLessThanOrEqual(VFX.budget.reaction.count);
  });

  it('take the tier of the best choice; boss relics are legendary, cursed relics epic; non-rewards get none', () => {
    const of = (r: string) => (SIGILS.find((s) => s.rarity === r && !s.fusion) ?? SIGILS.find((s) => s.rarity === r))!.id;
    expect(rewardTier(prop('sigilChoice', [of('common'), of('epic'), of('uncommon')]))).toBe('epic');
    expect(rewardTier(prop('shopSigil', [], of('legendary')))).toBe('legendary');
    const boss = RELICS.find((r) => r.category === 'boss')!;
    const cursed = RELICS.find((r) => r.category === 'cursed')!;
    const plain = RELICS.find((r) => !r.category)!;
    expect(rewardTier(prop('relicChoice', [boss.id]))).toBe('legendary');
    expect(rewardTier(prop('relicChoice', [cursed.id]))).toBe('epic');
    expect(rewardTier(prop('relicChoice', [plain.id]))).toBe(plain.rarity);
    expect(rewardTier(prop('shopRelic', [], plain.id))).toBe(plain.rarity);
    // A chest shows no rays: what it holds is unknown until it opens (docs/loot-overhaul, LT-06).
    for (const k of ['chest', 'shopHeal', 'shrine', 'exitPortal', 'fusionLoom', 'pathKnot'] as const) expect(rewardTier(prop(k))).toBeNull();
  });
});

describe('boss kill hit stop', () => {
  it('a boss falling requests the boss hit stop even inside the rate limit, never when hit stop is off', () => {
    const w = makeWorld();
    const boss = readyEnemy(w, 'enemy.warden', 4, 0);
    w.requestHitStop(FEEL.hitStopCrit); // a crit just landed: the rate limit is running
    w.killActor(boss);
    expect(w.hitStop).toBeCloseTo(FEEL.hitStopBossKill, 5);

    const off = makeWorld();
    off.hitStopEnabled = false;
    off.killActor(readyEnemy(off, 'enemy.warden', 4, 0));
    expect(off.hitStop).toBe(0);
  });
});

describe('boss title card', () => {
  it('fades in, holds and ends on its own within the intro limit; a phase card is shorter', () => {
    const s = new BossCardState();
    s.show('intro');
    expect(s.total()).toBeLessThanOrEqual(FEEDBACK.bossCard.maxIntro + 1e-9);
    expect(s.update(0.05)).toBeGreaterThan(0);
    expect(s.update(0.5)).toBe(1);
    let t = 0.55;
    while (s.kind && t < 5) { s.update(DT); t += DT; }
    expect(s.kind).toBeNull();
    expect(t).toBeLessThanOrEqual(FEEDBACK.bossCard.maxIntro + DT);
    s.show('phase');
    expect(s.total()).toBeLessThan(FEEDBACK.bossCard.maxIntro);
  });

  it('ends at once on skip (any action press), and the numeral reads I–III', () => {
    const s = new BossCardState();
    s.show('intro');
    s.update(0.4);
    s.skip();
    expect(s.kind).toBeNull();
    expect(s.update(DT)).toBe(0);
    expect([1, 2, 3, 4].map(phaseNumeral)).toEqual(['I', 'II', 'III', '4']);
  });
});

describe('hit stop never eats input', () => {
  it('a press made while the simulation is frozen acts on the first tick after it', () => {
    for (const [press, count] of [['dashPressed', 'playerDash'], ['strikePressed', 'playerStrike']] as const) {
      const w = makeWorld(1);
      for (let i = 0; i < 5; i++) w.update(DT, EMPTY_INPUT);
      let n = 0;
      w.events.on(count, () => n++);
      w.requestHitStop(0.045, true);
      w.update(DT, { ...EMPTY_INPUT, [press]: true });
      expect(n, press).toBe(0);
      for (let i = 0; i < 10; i++) w.update(DT, EMPTY_INPUT);
      expect(n, press).toBe(1);
    }
  });

  it('the latch keeps the direction of the live input and does not repeat the press', () => {
    const w = makeWorld(1);
    for (let i = 0; i < 5; i++) w.update(DT, EMPTY_INPUT);
    let dir = { x: 0, y: 0 };
    let n = 0;
    w.events.on('playerDash', (e) => { n++; dir = { x: e.dirX, y: e.dirY }; });
    w.requestHitStop(0.045, true);
    w.update(DT, { ...EMPTY_INPUT, moveY: 1, dashPressed: true });
    for (let i = 0; i < 120; i++) w.update(DT, { ...EMPTY_INPUT, moveX: 1 });
    expect(n).toBe(1);
    expect(dir).toEqual({ x: 1, y: 0 });
  });
});
