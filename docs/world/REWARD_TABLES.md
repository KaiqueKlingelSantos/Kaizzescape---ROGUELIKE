# KAIZZESCAPE — Object Reward Tables

> Source of truth: `src/data/props.ts`. The tests check the odds by simulation, so a changed table needs its row here changed too.

## 1. Forest odds

| Reward | Traveler's Cocoon | Sap Bloom | Sporeswell |
|---|---|---|---|
| Nothing | 36 % | — | 60 % |
| Gold, 3–5 | 42 % | — | 40 % |
| Mana, 30 | 12 % | — | — |
| Heal | 4 % (6 % of max HP) | 100 % (12 %) | — |
| Temporary boon | 5 % | — | — |
| Rare sigil, choice of 2 | 1 % | — | — |

**Difference from the owner's example** (coins 55, heal 20, resources 15, upgrade 8, rare 2): the example has no empty result and would pay for every object. With about 20 objects per floor that would exceed the gold budget and offer a rare sigil on nearly every second floor. Healing moved to its own object, so the player can see it and plan for it.

**Boons** last 20 s and restart instead of stacking: *Quick Sap* (12 % faster movement) and *Deep Thread* (mana returns 35 % faster).

**Rare sigil:** uses the existing choice screen. A new profile that has unlocked no rare sigil is offered what it has.

## 2. Budget per Forest floor

Average of 2,000 generated floors, breaking everything:

| Quantity | Measured | Test limit |
|---|---|---|
| Objects | 20.1 | 32 at most |
| Gold | 31.1 | under 33 |
| Healing | 21.8 % of max HP | 12–30 % |
| Boons | 0.78 | — |
| Rare sigil choices | 0.161 | under 0.2 |

A full Forest floor paid 407 gold before this (1,000 seeds), so objects add **7.6 %**, inside the ±10 % tolerance of `LEVEL_DESIGN.md` §3. That budget is shared with the proposed Thread caches: when they are built, this table must shrink.

Gold and healing here are the run's own currencies. Objects never pay Echoes.
