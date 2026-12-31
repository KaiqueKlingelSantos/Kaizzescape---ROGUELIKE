import { describe, expect, it } from 'vitest';
import { CHEST_REWARDS, FLOORS, ROOMS } from '../src/data/balance';
import { applyModifiers, type PlayerStats } from '../src/data/relics';
import { CHARACTER_BY_ID } from '../src/data/characters';
import { EXPEDITION, expeditionPlan, HEARTH_UPGRADE_BY_ID, HEARTH_UPGRADES, SEAMS, TRAVERSAL } from '../src/data/hearth';
import { activeRunPlan, RUN_PLAN } from '../src/data/runPlan';
import {
  buyUpgrade, catchUpKit, completeExpedition, enterSeam, expeditionKit, hearthModifiers, seamOpen, seamState, traversalKit,
  traversalOpen, upgradeCost, upgradeLevel, upgradePreview,
} from '../src/meta/hearth';
import { riftOpenFor } from '../src/meta/progression';
import { defaultProfile, type Profile } from '../src/save/save';
import { makeExpeditionRun } from '../src/meta/runSetup';
import { generateRunFloor, worldForRun } from '../src/sim/floorFlow';
import { RunState } from '../src/sim/run';

const FOREST = 'biome.forgotten_forest';
const CATACOMBS = 'biome.abyssal_catacombs';
const CITADEL = 'biome.crimson_citadel';
const HEART = 'biome.prison_heart';
const ORDER = RUN_PLAN.map((f) => f.biomeId);

function clearUpTo(profile: Profile, count: number): void {
  for (const id of ORDER.slice(0, count)) {
    enterSeam(profile, id);
    completeExpedition(profile, id, { victory: true, time: 300 });
  }
}

/** A Traversal run moved to floor `k` the way the old run reached it. */
function traversalAt(seed: number, k: number): RunState {
  const run = new RunState(seed, 'char.kaizz', [], [], 0, activeRunPlan());
  for (let i = 0; i < k; i++) run.advanceFloor(100);
  return run;
}

describe('Seams (spec §4.1)', () => {
  it('follow the run plan: tier = plan index, each needs the previous biome, bonus 25 + 15 × tier', () => {
    expect(SEAMS.map((s) => s.biomeId)).toEqual(ORDER);
    expect(SEAMS.map((s) => s.tier)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(SEAMS.map((s) => s.requires)).toEqual([null, ...ORDER.slice(0, -1)]);
    expect(SEAMS.map((s) => s.firstClearEchoes)).toEqual([25, 40, 55, 70, 85, 100]);
    expect(TRAVERSAL.requires).toBe(HEART);
  });

  it('a fresh profile has only the Forest seam open (and new); the Traversal is closed', () => {
    const p = defaultProfile();
    expect(ORDER.map((id) => seamState(p, id))).toEqual(['new', 'sealed', 'sealed', 'sealed', 'sealed', 'sealed']);
    expect(seamOpen(p, FOREST)).toBe(true);
    expect(seamOpen(p, CATACOMBS)).toBe(false);
    expect(traversalOpen(p)).toBe(false);
  });

  it('entering a seam marks it seen; a sealed seam cannot be entered', () => {
    const p = defaultProfile();
    expect(enterSeam(p, CATACOMBS)).toBe(false);
    expect(p.seamsEntered).toEqual([]);
    expect(enterSeam(p, FOREST)).toBe(true);
    expect(seamState(p, FOREST)).toBe('open');
    expect(enterSeam(p, FOREST)).toBe(true);
    expect(p.seamsEntered).toEqual([FOREST]);
  });

  it('each first clear opens the next seam, in order, up to the Heart and then the Traversal', () => {
    const p = defaultProfile();
    for (let i = 0; i < ORDER.length; i++) {
      expect(seamOpen(p, ORDER[i]), ORDER[i]).toBe(true);
      if (i + 1 < ORDER.length) expect(seamOpen(p, ORDER[i + 1]), ORDER[i + 1]).toBe(false);
      expect(traversalOpen(p)).toBe(false);
      enterSeam(p, ORDER[i]);
      const result = completeExpedition(p, ORDER[i], { victory: true, time: 200 + i });
      expect(result.firstClear).toBe(true);
      expect(result.opened).toEqual(i + 1 < ORDER.length ? [ORDER[i + 1]] : [TRAVERSAL.id]);
      expect(seamState(p, ORDER[i])).toBe('cleared');
    }
    expect(traversalOpen(p)).toBe(true);
    expect(p.biomesCleared).toEqual(ORDER);
  });

  it('nothing clears out of order: a sealed biome, a defeat or an unknown biome changes nothing', () => {
    const p = defaultProfile();
    const before = JSON.stringify(p);
    expect(completeExpedition(p, CITADEL, { victory: true, time: 100 })).toEqual({ firstClear: false, echoes: 0, opened: [], newBest: false });
    expect(completeExpedition(p, FOREST, { victory: false, time: 100 })).toEqual({ firstClear: false, echoes: 0, opened: [], newBest: false });
    expect(completeExpedition(p, 'biome.nowhere', { victory: true, time: 100 })).toEqual({ firstClear: false, echoes: 0, opened: [], newBest: false });
    expect(JSON.stringify(p)).toBe(before);
  });

  it('the first-clear bonus is paid once; replays only improve the best time', () => {
    const p = defaultProfile();
    const first = completeExpedition(p, FOREST, { victory: true, time: 400 });
    expect(first).toEqual({ firstClear: true, echoes: 25, opened: [CATACOMBS], newBest: true });
    expect(p.echoes).toBe(25);
    expect(p.totalEchoes).toBe(25);
    const slower = completeExpedition(p, FOREST, { victory: true, time: 500 });
    expect(slower).toEqual({ firstClear: false, echoes: 0, opened: [], newBest: false });
    const faster = completeExpedition(p, FOREST, { victory: true, time: 350 });
    expect(faster).toEqual({ firstClear: false, echoes: 0, opened: [], newBest: true });
    expect(p.echoes).toBe(25);
    expect(p.biomeBest[FOREST]).toBe(350);
    expect(p.biomesCleared).toEqual([FOREST]);
  });

  it('the Void rift still opens only with the Hollow Sovereign achievement, not with seam clears', () => {
    const p = defaultProfile();
    clearUpTo(p, ORDER.length);
    expect(riftOpenFor(p)).toBe(false);
    p.achievements.push('ach.sovereign_slain');
    expect(riftOpenFor(p)).toBe(true);
    const run = new RunState(77, 'char.kaizz', [], [], 0, expeditionPlan('biome.void_dimension'));
    run.riftOpen = true;
    expect(generateRunFloor(run).rift).toBe(true);
  });
});

describe('Hearth upgrades (spec §4.2–§4.3)', () => {
  it('catalog: Forge 645 Echoes, Peddler 430; levels and costs as specified', () => {
    const total = (vendor: string) => HEARTH_UPGRADES.filter((u) => u.vendor === vendor).reduce((s, u) => s + u.costs.reduce((a, b) => a + b, 0), 0);
    expect(total('forge')).toBe(645);
    expect(total('peddler')).toBe(430);
    expect(HEARTH_UPGRADE_BY_ID.get('forge.thread_mail')!.costs).toEqual([190]);
    expect(HEARTH_UPGRADE_BY_ID.get('forge.loom_brace')!.costs).toEqual([180]);
    expect(new Set(HEARTH_UPGRADES.map((u) => u.id)).size).toBe(HEARTH_UPGRADES.length);
  });

  it('no Forge step is a small one: every level moves its value by 9 % or more (PRG-4)', () => {
    for (const up of HEARTH_UPGRADES.filter((u) => u.effect.kind === 'stats')) {
      const p = defaultProfile();
      for (let l = 0; l < up.costs.length; l++) {
        p.hearth[up.id] = l;
        const { before, after } = upgradePreview(p, up.id, 'char.kaizz');
        expect(Math.abs(after! - before) / before, `${up.id} ${l + 1}`).toBeGreaterThanOrEqual(0.0899);
      }
    }
  });

  it('a purchase needs the Echoes, pays the next level price and stops at the cap', () => {
    const p = defaultProfile();
    p.echoes = 34;
    expect(buyUpgrade(p, 'forge.honed_needle')).toBe(false);
    expect(upgradeLevel(p, 'forge.honed_needle')).toBe(0);
    expect(p.echoes).toBe(34);
    p.echoes = 1000;
    expect(upgradeCost(p, 'forge.honed_needle')).toBe(35);
    expect(buyUpgrade(p, 'forge.honed_needle')).toBe(true);
    expect(upgradeCost(p, 'forge.honed_needle')).toBe(120);
    expect(buyUpgrade(p, 'forge.honed_needle')).toBe(true);
    expect(upgradeLevel(p, 'forge.honed_needle')).toBe(2);
    expect(p.echoes).toBe(1000 - 155);
    expect(upgradeCost(p, 'forge.honed_needle')).toBeNull();
    expect(buyUpgrade(p, 'forge.honed_needle')).toBe(false);
    expect(p.echoes).toBe(845);
    expect(buyUpgrade(p, 'shop.unknown')).toBe(false);
    expect(p.echoes).toBe(845);
  });

  it('Forge modifiers stack per level into the run stats (×0.91 damage taken, +12 strike, +20 mana)', () => {
    const p = defaultProfile();
    p.echoes = 10_000;
    for (let i = 0; i < 3; i++) { buyUpgrade(p, 'forge.thread_mail'); buyUpgrade(p, 'forge.honed_needle'); buyUpgrade(p, 'forge.tempered_reservoir'); }
    expect(upgradeLevel(p, 'forge.tempered_reservoir')).toBe(1);
    const base = CHARACTER_BY_ID.get('char.kaizz')!.stats;
    const s: PlayerStats = applyModifiers(base, hearthModifiers(p));
    expect(s.damageTakenMul).toBeCloseTo(base.damageTakenMul * 0.91, 9);
    expect(s.strikeDamage).toBe(base.strikeDamage + 12);
    expect(s.maxMana).toBe(base.maxMana + 20);
    const run = new RunState(1, 'char.kaizz', hearthModifiers(p), [], 0, expeditionPlan(FOREST));
    expect(run.getStats().strikeDamage).toBe(base.strikeDamage + 12);
    expect(hearthModifiers(defaultProfile())).toEqual([]);
  });
});

describe('Expedition plan and catch-up kit (spec D1, D4, D4b)', () => {
  it('an expedition is one floor of its biome at the seam tier', () => {
    expect(expeditionPlan(CITADEL)).toEqual([{ biomeId: CITADEL, kind: 'floor', tier: 2 }]);
    expect(expeditionPlan(HEART)).toEqual([{ biomeId: HEART, kind: 'heart', tier: 5 }]);
    expect(() => expeditionPlan('biome.nowhere')).toThrow();
  });

  it('a portal of tier k plays like a Traversal floor of the same tier (enemy HP, damage, gold, loot rarity, chests)', () => {
    for (const seam of SEAMS) {
      const exp = new RunState(4040, 'char.kaizz', [], [], 0, expeditionPlan(seam.biomeId));
      // The Traversal starts some tiers up, so the first portals have no floor to be compared with.
      expect(exp.difficultyIndex).toBe(seam.tier);
      expect(exp.floorHpMul()).toBe(1 + FLOORS.hpPerFloor * seam.tier);
      if (seam.tier < FLOORS.traversalTier) continue;
      const old = traversalAt(4040, seam.tier - FLOORS.traversalTier);
      expect(exp.floorIndex).toBe(0);
      expect(old.difficultyIndex).toBe(seam.tier);
      expect(exp.floorHpMul()).toBe(old.floorHpMul());
      expect(exp.floorDamageMul()).toBe(old.floorDamageMul());
      expect(exp.floorGoldMul()).toBe(old.floorGoldMul());
      // Same seed, same loot stream: identical rolls prove the rarity depth uses the tier.
      expect(exp.rollSigilChoices(0, 3)).toEqual(old.rollSigilChoices(0, 3));
      expect(exp.rollChestReward(false)).toBe(old.rollChestReward(false));
      expect(exp.echoCacheAmount()).toBe(CHEST_REWARDS.echoCacheBase + CHEST_REWARDS.echoCachePerFloor * seam.tier);
    }
  });

  it('the Traversal keeps scaling by floor, from its own first tier', () => {
    const run = traversalAt(9, 3);
    expect(run.floorPlan.tier).toBeUndefined();
    expect(run.difficultyIndex).toBe(3 + FLOORS.traversalTier);
  });

  it('catch-up kit: min(k, 3) sigil choices, ⌊k/2⌋ relic choices and 40·k gold, from data', () => {
    expect([0, 1, 2, 3, 4, 5].map((k) => catchUpKit(k))).toEqual([0, 1, 2, 3, 4, 5].map((k) => ({
      gold: EXPEDITION.kit.goldPerTier * k, catalysts: 0, extraLoomSlots: 0,
      sigilChoices: Math.min(k * EXPEDITION.kit.sigilChoicesPerTier, EXPEDITION.kit.maxSigilChoices),
      relicChoices: Math.floor(k / EXPEDITION.kit.tiersPerRelicChoice),
    })));
    expect(catchUpKit(5)).toEqual({ gold: 200, catalysts: 0, extraLoomSlots: 0, sigilChoices: 3, relicChoices: 2 });
  });

  it('the Prison Heart, which is only its boss, gives on arrival what its rooms would have', () => {
    const p = defaultProfile(), plain = catchUpKit(5), heart = expeditionKit(p, HEART);
    expect(heart.sigilChoices).toBe(plain.sigilChoices + EXPEDITION.kit.noRooms.sigilChoices);
    expect(heart.relicChoices).toBe(plain.relicChoices + EXPEDITION.kit.noRooms.relicChoices);
    const w = worldForRun(makeExpeditionRun(p, 'char.kaizz', 5, HEART));
    const waiting = w.interactables.filter((i) => i.room === w.floor.startRoom && (i.kind === 'sigilChoice' || i.kind === 'relicChoice'));
    expect(waiting).toHaveLength(heart.sigilChoices + heart.relicChoices);
    for (const a of waiting) for (const b of waiting) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.9);
  });

  it('Peddler supplies add to the expedition kit; only the Purse, Catalyst and Loom Brace reach the Traversal', () => {
    const p = defaultProfile();
    expect(expeditionKit(p, FOREST)).toEqual({ gold: 0, catalysts: 0, extraLoomSlots: 0, sigilChoices: 0, relicChoices: 0 });
    p.echoes = 10_000;
    for (const id of ['shop.purse', 'shop.purse', 'shop.catalyst', 'shop.pathfinder', 'shop.heirloom', 'forge.loom_brace']) expect(buyUpgrade(p, id), id).toBe(true);
    expect(expeditionKit(p, FOREST)).toEqual({ gold: 50, catalysts: 1, extraLoomSlots: 1, sigilChoices: 1, relicChoices: 1 });
    expect(expeditionKit(p, 'biome.arcane_ruins')).toEqual({ gold: 50 + 120, catalysts: 1, extraLoomSlots: 1, sigilChoices: 4, relicChoices: 2 });
    expect(traversalKit(p)).toEqual({ gold: 50, catalysts: 1, extraLoomSlots: 1, sigilChoices: 0, relicChoices: 0 });
  });

  it('the kit lands in the run: gold, catalysts and Loom slots up to 8 (Ilunë already has 8)', () => {
    const kit = { gold: 70, catalysts: 1, extraLoomSlots: 1, sigilChoices: 0, relicChoices: 0 };
    const kaizz = new RunState(3, 'char.kaizz', [], [], 10, expeditionPlan(FOREST));
    kaizz.applyKit(kit);
    expect(kaizz.gold).toBe(80);
    expect(kaizz.fusionCatalysts).toBe(1);
    expect(kaizz.loom).toHaveLength(7);
    const ilune = new RunState(3, 'char.ilune', [], [], 0, expeditionPlan(FOREST));
    ilune.applyKit(kit);
    expect(ilune.loom).toHaveLength(EXPEDITION.maxLoomSlots);
    expect(CHARACTER_BY_ID.get('char.ilune')!.loomSlots).toBe(8);
  });

  it('kit choices wait in the start room, away from the spawn, only on the first floor', () => {
    const run = new RunState(5150, 'char.kaizz', [], [], 0, expeditionPlan(CITADEL));
    run.applyKit({ gold: 0, catalysts: 0, extraLoomSlots: 0, sigilChoices: 2, relicChoices: 1 });
    const w = worldForRun(run);
    const inStart = w.interactables.filter((i) => i.room === w.floor.startRoom);
    expect(inStart.filter((i) => i.kind === 'sigilChoice')).toHaveLength(2);
    expect(inStart.filter((i) => i.kind === 'relicChoice')).toHaveLength(1);
    for (const it of inStart) {
      expect(it.choices.length).toBeGreaterThan(0);
      expect(Math.hypot(it.x - w.player.x, it.y - w.player.y)).toBeGreaterThan(ROOMS.interactRadius);
    }
    const plain = worldForRun(new RunState(5150, 'char.kaizz', [], [], 0, expeditionPlan(CITADEL)));
    expect(plain.interactables.filter((i) => i.room === plain.floor.startRoom && (i.kind === 'sigilChoice' || i.kind === 'relicChoice'))).toHaveLength(0);
  });

  it('expeditions are deterministic: same seed and seam, same floor; the floor keeps the run seed', () => {
    const a = generateRunFloor(new RunState(31337, 'char.kaizz', [], [], 0, expeditionPlan(CATACOMBS)));
    const b = generateRunFloor(new RunState(31337, 'char.kaizz', [], [], 0, expeditionPlan(CATACOMBS)));
    expect(a.seed).toBe(31337);
    expect(a.biomeId).toBe(CATACOMBS);
    expect(JSON.stringify(a.rooms)).toBe(JSON.stringify(b.rooms));
  });
});
