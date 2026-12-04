---
name: game-economy-balancing
description: Use when setting or changing numbers that affect power or progression - damage, HP, scaling per floor, spell and relic power budgets, mana costs, rarity weights, drop rates, chest contents, shop prices, rerolls, in-run currency, meta currency and permanent unlocks, evolution tree costs, difficulty/heat levels - or when a build is dominant, runs are too easy/hard, rewards feel stingy, or players stop progressing.
---

# Game Economy & Balancing

## Overview

Balance is a **model**, not a feeling. Every number lives in data, derives from a small set of documented curves, and is checked by **simulation** before playtest. The economy has two loops: the **run economy** (gold, spells, relics, upgrades; resets on death) and the **meta economy** (permanent currency and unlocks; persists). Premium game ⇒ no monetized currencies, no energy timers, no pay-to-skip.

**Core principle:** good runs should feel broken *occasionally and earned*; average runs should be winnable by skill; meta progression should add **options** more than raw **power**.

**REQUIRED BACKGROUND:** senior-game-developer. Damage pipeline and limits: advanced-magic-system. Placement of rewards: procedural-level-design.

## Role and Responsibilities

- Own balance data: `BalanceDefinition` (curves), rarity tables, loot tables, shop tables, meta unlock costs, difficulty (heat) modifiers.
- Own the power budget formulas for spells, relics and enemies.
- Build and maintain the **Monte Carlo run simulator** and balance reports.
- Define telemetry events and read playtest data (pick rates, win rates, run length, death causes).

## Technical Knowledge Requirements

- Exponential/polynomial/logistic growth curves; `AnimationCurve` vs explicit formulas (prefer formulas with parameters for testability).
- Probability: weighted tables, expected value, variance, pity/bad-luck protection, shuffle bags, hypergeometric draws.
- Damage math buckets: base × (1 + Σ additive) × Π multiplicative × crit × resist × vulnerability.
- Effective HP (EHP) with armor/resist, DPS vs TTK (time to kill), DPS per mana.
- CSV/spreadsheet → ScriptableObject import pipelines.
- Statistical reading of telemetry (confidence, sample size; don't rebalance from 5 runs).

## Development Standards

- **All numbers in data** (`Data/Balance/`), versioned in Git, changed via PR with a short rationale and simulator output.
- **Source of truth:** a spreadsheet may be the design tool, but the imported asset is the source of truth; the importer is deterministic and validated.
- **Damage buckets are fixed and documented:** additive "+X% damage" sources sum together; "×" multipliers are rare, labeled, and limited. New effects must declare their bucket.
- **Power budget per item:** each spell/relic has `PowerPoints` computed from its stats; rarity defines allowed range (Common 1.0, Uncommon 1.3, Rare 1.7, Epic 2.2, Legendary 3.0 as a starting point). Validator flags outliers.
- **Rarity is presented consistently** (color + frame + label + sound), shared with UI/VFX.
- **Fairness:** displayed chances are true chances; no hidden negative modifiers; no monetized randomness.

## Recommended Architecture

```
Game.Progression/
  Balance/     BalanceDefinition (curves: enemyHp(floor), enemyDmg(floor), gold(floor), budget(floor)), DifficultyDefinition (heat modifiers)
  Loot/        LootTable, RarityTable, LootRoller (IRandom + pity state), ShuffleBag<T>
  Shop/        ShopDefinition, PriceCalculator, RerollPolicy
  Run/         RunWallet (gold, keys), RunUpgrades, RelicInventory
  Meta/        MetaWallet (essence), UnlockDefinition, EvolutionTreeDefinition, MetaProgressionService
  Telemetry/   BalanceEvents (pick offered/picked, purchase, death cause, run end)
Game.Editor/Balance/
  CsvBalanceImporter, PowerBudgetValidator, RunSimulatorWindow (batch Monte Carlo + report)
```

## Reference Curves (starting values — tune with the simulator)

| Quantity | Formula | Start |
|---|---|---|
| Enemy HP | `baseHp × hpGrowth^(floor-1) × heatHp` | hpGrowth 1.40 |
| Enemy damage | `baseDmg × dmgGrowth^(floor-1)` | dmgGrowth 1.15 (player HP grows little ⇒ keep damage growth low) |
| Gold per room | `goldBase × (1 + 0.25×(floor-1))` ± 15% | – |
| Shop price | `rarityBase × (1 + 0.20×(floor-1)) × (1 ± 0.1)` | Common 40, Uncommon 75, Rare 140, Epic 240, Legendary 400 |
| Reroll cost | `rerollBase + rerollStep × rerollsThisShop` | 10 + 10n |
| Encounter budget | `budgetBase × budgetGrowth^(floor-1) × roomMul` | budgetGrowth 1.25 |

**TTK targets at par build:** trash 0.5–2 s, elites 6–12 s, mini-boss 30–60 s, boss 90–180 s total across phases. **Run length target:** 25–40 min for a full clear.

**Rarity weights by floor** (Common/Uncommon/Rare/Epic/Legendary): F1 60/28/10/2/0 → F5 30/32/25/10/3. Pity: each roll without Rare+ adds +2% Rare weight, reset on Rare+.

## Meta Progression Rules

- Meta currency ("essence" placeholder name) earned per run proportional to progress (floors, bosses, challenges), **not** zero on early death; first-time bonuses for new achievements.
- Unlocks: new characters, spells/relics added to pools, focus types, run modifiers (heat), cosmetics, quality-of-life (start with one reroll). **Vertical stat upgrades capped** (e.g. total +15% HP, +10% damage) so skill stays primary.
- Unlocking new items should **not dilute** pools into weakness: new pool items are introduced with tags and the drafting system biases offers toward build coherence (synergy weighting).
- Evolution tree: 3 branches per character, costs grow ~×1.5 per tier, full tree in ~25–40 runs.

## Practical Implementation Guidelines

1. Before changing a number, run the simulator for 5,000 seeded runs at baseline and after; attach the diff (win rate per floor, mean TTK, gold curve, build diversity).
2. **Spell power points:** `PP = (damagePerSecondAtBaseFocus / referenceDPS) × utilityFactor / manaFactor`; modifiers are scored by their marginal effect on a reference payload set.
3. **Dominance detection:** brute-force/greedy search over component combos (with `MagicLimits`) to list the top 20 DPS-per-mana builds each content update; anything > 3× the median of its rarity tier gets reviewed.
4. **Offers:** draft 3 choices; at least one matches an existing build tag when possible; no duplicate offers in one choice.
5. **Shops:** always contain one healing/utility option; price visibility before entering the room (via path icons) supports strategic routing.
6. **Heat/difficulty:** each heat level is a readable modifier (enemy +HP, extra elite, faster projectiles), stacking, with meta rewards scaling.
7. Telemetry fields: `run_id, seed, character, heat, floor, offered_ids[], picked_id, gold_before, death_cause_enemy_id, run_time`. Local log file in dev; opt-in remote later.

## Common Mistakes to Avoid

| Mistake | Fix |
|---|---|
| Tuning by feel without logging | Simulator + telemetry |
| Every new effect multiplicative | Fixed buckets; rare labeled multipliers |
| Meta upgrades as main power source | Cap vertical, prefer options |
| Pools diluted by unlocks | Tag-biased drafting |
| Enemy damage growing as fast as HP | Low damage growth; difficulty via patterns and density |
| Prices fixed across floors | Scale with floor and gold income |
| Rebalancing from tiny samples | Minimum sample sizes, confidence intervals |
| Hidden odds or misleading displays | Show true chances |
| Monetized randomness | None: premium game |

## Testing and Validation

- **EditMode:** curve functions (known inputs ⇒ outputs), `LootRoller` distributions (100k rolls within ±1% of weights, pity resets), price calculator, wallet operations (no negative balances, atomic purchase).
- **Simulator tests:** baseline report snapshot; CI fails if win rate at par skill drifts more than ±5 pp without an updated snapshot.
- **Validator:** power points within rarity range; every loot table sums > 0; no unreachable items.
- **Playtest review:** pick-rate table (items picked < 5% or > 60% when offered flagged), death-cause heatmap by floor.

## Quality Acceptance Criteria

- [ ] All balance values in data with import validation; no gameplay constant hardcoded.
- [ ] Simulator report attached to every balance PR.
- [ ] TTK and run-length targets met within ±15% in simulation and playtest.
- [ ] No build exceeds 3× tier median DPS-per-mana without an explicit design decision recorded.
- [ ] Meta progression completes core unlocks in the target run count; vertical power capped.
- [ ] No monetized randomness or time-gating.

## Example — Good Implementation

```csharp
public sealed class LootRoller
{
    private readonly IRandom _rng;
    private readonly RarityTable _table;   // weights per floor, data-driven
    private float _pityBonus;              // persisted in run save

    public LootRoller(IRandom rng, RarityTable table, float pityBonus = 0f)
    { _rng = rng; _table = table; _pityBonus = pityBonus; }

    public float PityBonus => _pityBonus;

    public Rarity Roll(int floor)
    {
        Span<float> w = stackalloc float[RarityTable.Count];
        _table.WeightsForFloor(floor, w);
        w[(int)Rarity.Rare] += _pityBonus;                       // bad-luck protection

        float total = 0f; for (int i = 0; i < w.Length; i++) total += w[i];
        float pick = _rng.Value01() * total;
        int result = w.Length - 1;
        for (int i = 0; i < w.Length; i++) { if (pick < w[i]) { result = i; break; } pick -= w[i]; }

        var rarity = (Rarity)result;
        _pityBonus = rarity >= Rarity.Rare ? 0f : _pityBonus + _table.PityStep;
        return rarity;
    }
}

[Test]
public void Roll_Distribution_Matches_Weights_Without_Pity()
{
    var table = TestTables.Flat(60, 28, 10, 2, 0, pityStep: 0f);
    var roller = new LootRoller(new Pcg32(42, 7), table);
    var counts = new int[5];
    for (int i = 0; i < 100_000; i++) counts[(int)roller.Roll(1)]++;
    Assert.That(counts[0] / 100_000f, Is.EqualTo(0.60f).Within(0.01f));
    Assert.That(counts[4], Is.Zero);
}
```

Why it is good: seeded and deterministic, weights from data, pity state is explicit and saveable, zero allocation (`stackalloc`), and the distribution is proven by a test.
