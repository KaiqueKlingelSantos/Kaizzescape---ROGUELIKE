import { describe, expect, it } from 'vitest';
import { VIRTUE_RULES } from '../src/data/gear';
import { RELIC_SETS, RELICS } from '../src/data/relics';
import { ECONOMY, FLOORS } from '../src/data/balance';
import { ELITE_AFFIX } from '../src/data/enemies';
import { SEAMS } from '../src/data/hearth';
import { RunState } from '../src/sim/run';
import { World } from '../src/sim/world';
import { BIOME_BY_ID } from '../src/data/biomes';
import { ENEMIES, getEnemy } from '../src/data/enemies';
import { generateFloor } from '../src/world/dungeon';
import { attributeSheet, finalStats, type Build } from '../src/sim/attributes';
import { CHARACTERS } from '../src/data/characters';
import { loomOf, simulateLoom } from './loomSim';

/** Rules of the whole game's balance (docs/balance). Each was broken once; see docs/balance/MUDANCAS.md. */
const build = (relics: string[]): Build => ({ character: CHARACTERS[0], permanent: [], worn: {}, relics: relics.map((r) => `relic.${r}`), boons: [] });
const bonus = (relics: string[], stat: 'damageMul' | 'potencyMul' | 'goldMul') => finalStats(build(relics))[stat] / CHARACTERS[0].stats[stat];

describe('percentages', () => {
  it('bonuses to damage from relics and sets add up instead of multiplying each other', () => {
    expect(bonus(['hungering_crown', 'star_anvil', 'glass_focus'], 'damageMul')).toBeCloseTo(2.05);
    expect(bonus(['star_anvil'], 'damageMul')).toBeCloseTo(1.35);
  });

  it('so do potency and gold', () => {
    expect(bonus(['prism_shard', 'prism_core'], 'potencyMul')).toBeCloseTo(1.85);
    expect(bonus(['hoarders_purse', 'debtors_chain'], 'goldMul')).toBeCloseTo(1.9);
  });

  it('the parts on the character screen still add up to the number the game plays with', () => {
    for (const row of attributeSheet(build(RELICS.map((r) => r.id.slice(6))))) {
      if (!row.limited) expect(row.parts.reduce((s, p) => s + p.delta, row.base), row.stat).toBeCloseTo(row.value);
    }
  });
});

describe('healing from damage', () => {
  it('has one ceiling a second, whatever it comes from: spells, blood, relics and blows together', () => {
    const relics = ['relic.crimson_grail', 'relic.leech_fang', 'relic.hungering_crown', 'relic.star_anvil'];
    for (const play of ['cast', 'both'] as const) {
      const r = simulateLoom(loomOf('blood orbit_shards blood weave_lash'), { hero: 'char.vessa', relics, play, pack: true, health: 0.3, distance: 1.7, warm: 3, duration: 8, noTrait: true });
      expect(r.healPerSecond).toBeGreaterThan(VIRTUE_RULES.stealPerSecond * 0.8);
      expect(r.healPerSecond).toBeLessThan(VIRTUE_RULES.stealPerSecond * 1.05);
    }
  });
});

const runAt = (tier: number): RunState => {
  return new RunState(7, 'char.kaizz', [], [], 0, [{ biomeId: 'biome.forgotten_forest', kind: 'floor', tier }]);
};

describe('what the floor asks', () => {
  it('bosses grow with the floor, in health less than their servants', () => {
    for (const { tier } of SEAMS) {
      expect(runAt(tier).floorHpMul(true)).toBeCloseTo(1 + FLOORS.bossHpPerFloor * tier);
      if (tier > 0) expect(runAt(tier).floorHpMul(true)).toBeLessThan(runAt(tier).floorHpMul());
    }
    for (const seam of SEAMS) {
      const w = new World(generateFloor(7, BIOME_BY_ID.get(seam.biomeId)!), runAt(seam.tier)), def = getEnemy(BIOME_BY_ID.get(seam.biomeId)!.bossId);
      const boss = w.spawnEnemy(def.id, w.player.x + 3, w.player.y);
      expect(boss.maxHp, def.id).toBeCloseTo(def.hp * (1 + FLOORS.bossHpPerFloor * seam.tier));
      expect(boss.damageMul, def.id).toBeCloseTo(1 + FLOORS.damagePerFloor * seam.tier);
    }
  });

  it('the Traversal, for heroes who have won everywhere, starts as hard as a later portal', () => {
    const run = new RunState(7, 'char.kaizz', [], []);
    expect(run.difficultyIndex).toBe(FLOORS.traversalTier);
  });
});

describe('a single blow', () => {
  it('never takes more than two thirds of the frailest hero, however far the floor and whoever deals it', () => {
    const frailest = Math.min(...CHARACTERS.map((c) => c.stats.maxHp));
    const over: string[] = [];
    for (const seam of SEAMS) {
      // The hardest this world gets: its floor in the Traversal. Bosses without a world of their own come as deep as the last.
      const harm = 1 + FLOORS.damagePerFloor * (seam.tier + FLOORS.traversalTier);
      const here = new Set(BIOME_BY_ID.get(seam.biomeId)!.encounters.map((x) => x.enemyId));
      for (const e of ENEMIES) {
        const boss = e.archetype === 'boss';
        if (!boss && !here.has(e.id)) continue;
        for (const a of e.attacks) {
          const worst = a.damage * harm * (boss ? 1 : ELITE_AFFIX.damageMul);
          if (worst > (frailest * 2) / 3) over.push(`${a.id} ${worst.toFixed(0)}`);
        }
      }
    }
    expect(over).toEqual([]);
  });
});

describe('prices', () => {
  it('rise with the floor, slower than the gold does, and a rarer relic costs more', () => {
    expect(runAt(0).price(ECONOMY.healPrice)).toBe(ECONOMY.healPrice);
    expect(runAt(4).price(100)).toBe(100 * (1 + 4 * FLOORS.pricePerFloor));
    expect(FLOORS.pricePerFloor).toBeLessThanOrEqual(FLOORS.goldPerFloor);
    const of = (id: string) => runAt(0).relicPrice(`relic.${id}`);
    expect(of('titan_heart')).toBeLessThan(of('prism_shard'));
    expect(of('prism_shard')).toBeLessThan(of('glass_focus'));
  });
});

describe('relics', () => {
  it('one that casts faster also feeds the casts: mana, not the hand, is what holds them back', () => {
    const lists = [...RELICS.map((r) => ({ id: r.id, modifiers: r.modifiers })), ...RELIC_SETS.map((s) => ({ id: s.id, modifiers: [...s.bonus2.modifiers, ...s.bonus3.modifiers] }))];
    for (const { id, modifiers } of lists) {
      const faster = modifiers.some((m) => m.op === 'mul' && m.value < 1 && (m.stat === 'castDelayMul' || m.stat === 'rechargeMul'));
      if (faster) expect(modifiers.some((m) => (m.stat === 'manaCostMul' && m.value < 1) || ((m.stat === 'manaRegen' || m.stat === 'damageMul') && m.value > 1)), id).toBe(true);
    }
  });
});
