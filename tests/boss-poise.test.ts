import { describe, expect, it } from 'vitest';
import { FLOORS } from '../src/data/balance';
import { BIOMES } from '../src/data/biomes';
import { getEnemy } from '../src/data/enemies';
import { RUN_PLAN } from '../src/data/runPlan';

/** docs/enemy-boss-overhaul/POLIMENTO.md §3. */
describe('the balance of a boss', () => {
  // Hemora's guard and the closed Mantle already keep blows off the two left out.
  it('takes at least a tenth of the health it has where it is met to break', () => {
    let seen = 0;
    for (const [tier, plan] of RUN_PLAN.entries()) {
      const biome = BIOMES.find((b) => b.id === plan.biomeId)!;
      for (const id of [biome.bossId, biome.riftBoss?.[0]]) {
        if (!id || id === 'enemy.hemora' || id === 'enemy.sovereign') continue;
        const def = getEnemy(id);
        seen++;
        expect(def.poise / (def.hp * (1 + FLOORS.bossHpPerFloor * tier)), id).toBeGreaterThan(0.11);
      }
    }
    expect(seen).toBe(5);
  });
});
