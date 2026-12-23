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

### 1.1 Catacomb odds

| Reward | Votive Jar | Candle Shrine | Cracked Bell |
|---|---|---|---|
| Nothing | 34 % | — | 60 % |
| Gold, 3–6 | 38 % | — | 40 % |
| Mana, 30 | 17 % | — | — |
| Heal | 4 % (6 % of max HP) | 100 % (12 %) | — |
| Temporary boon | 6 % | — | — |
| Rare sigil, choice of 2 | 1 % | — | — |

### 1.2 Citadel odds

| Reward | War Trunk | Surgeon's Basin | Blood Cask |
|---|---|---|---|
| Nothing | 34 % | — | 60 % |
| Gold, 3–6 | 40 % | — | 40 % |
| Mana, 30 | 15 % | — | — |
| Heal | 4 % (6 % of max HP) | 100 % (12 %) | — |
| Temporary boon | 6 % | — | — |
| Rare sigil, choice of 2 | 1 % | — | — |

### 1.3 Ruins odds

| Reward | Reading Desk | Ink Well of Light | Unstable Prism |
|---|---|---|---|
| Nothing | 33 % | — | 60 % |
| Gold, 3–6 | 38 % | — | 40 % |
| Mana, 30 | 18 % | — | — |
| Heal | 4 % (6 % of max HP) | 100 % (12 %) | — |
| Temporary boon | 6 % | — | — |
| Rare sigil, choice of 2 | 1 % | — | — |

### 1.4 Void odds

| Reward | Thread Spool | Star Seed | Collapsing Knot |
|---|---|---|---|
| Nothing | 33 % | — | 60 % |
| Gold, 3–6 | 38 % | — | 40 % |
| Mana, 30 | 15 % | — | — |
| Heal | 4 % (6 % of max HP) | 100 % (12 %) | — |
| Temporary boon | 9 % | — | — |
| Rare sigil, choice of 2 | 1 % | — | — |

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

### 2.1 Budget per Catacomb floor

Average of 1,000 generated floors, breaking everything: 21.5 objects (17.2 jars, 1.5 shrines, 2.8 bells), 34.5 gold before the floor multiplier (test limit 38), healing 21.8 % of max HP, 1.01 boons and 0.174 rare sigil choices (limit 0.2).

### 2.2 Budget per Citadel floor

Average of 1,000 generated floors, breaking everything: 21.4 objects (17.2 trunks, 1.5 basins, 2.8 casks), 35.8 gold before the floor multiplier (test limit 38), healing 22.0 % of max HP, 1.01 boons and 0.167 rare sigil choices (limit 0.2).

### 2.3 Budget per Ruins floor

Average of 1,000 generated floors, breaking everything: 21.4 objects (17.2 desks, 1.5 ink wells, 2.8 prisms), 34.0 gold before the floor multiplier (test limit 38), healing 22.0 % of max HP, 1.01 boons and 0.176 rare sigil choices (limit 0.2).

### 2.4 Budget per Void floor

Average of 1,000 generated floors, breaking everything: 21.4 objects (17.2 spools, 1.5 star seeds, 2.7 knots), 34.2 gold before the floor multiplier (test limit 38), healing 22.4 % of max HP, 1.63 boons and 0.175 rare sigil choices (limit 0.2).

Gold and healing here are the run's own currencies. Objects never pay Echoes.
