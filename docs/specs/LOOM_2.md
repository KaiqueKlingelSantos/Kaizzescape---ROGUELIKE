# The Loom 2.0

> Owner's request: make magic one of the game's greatest differentials. Simple to understand, deep to master, interesting to experiment with. The existing system is kept; nothing is added only to raise a number.

Status per stage: §2 balance and rules **implemented**; §3 synergies, §4 heroes, §5 interface: see each section; §6 sigil paths **not started**.

## 1. How it is measured

`npm run probe:loom` (about 75 s, `tests/loom.probe.test.ts`, `tests/loomSim.ts`) plays Looms with the real compiler and the real `World` against dummies that cannot die. Every draw is seeded: same code, same numbers. Five reports: 800 random Looms, a hill climb for the strongest, each modifier and element on each delivery, the 45 pairs of elements, and the six heroes.

Three targets: one foe; a pack of six that holds its post; the same pack walking up to the player and back. What it cannot tell: how a Loom feels, how safe it keeps the player, or how much damage is lost on foes that do die (immortal packs flatter area effects and damage over time).

**Gate (decision AD-09).** Random Looms: the 99th percentile stays within 5 times the median of all, and no more than 1 % exceed 3 times the median against one foe. No pair of elements gives more than 3 times its better element. A Loom found by the hill climb may go beyond: a build someone optimised should feel broken, as long as it pays for it (mana, health or slots). `tests/loom-balance.test.ts` holds the known extremes.

## 2. Balance and rules

### 2.1 What was wrong, and what changed

| Finding (measured on `da0225f`) | Change | Why this and not a nerf |
|---|---|---|
| **The game could hang.** Three foes bound by Brann and Shocked: the arc was shared along the chains, each share discharged another arc, without end. One lightning hit froze the simulation. | Damage passed along his chains never discharges Shocked | It was a fault, not a build |
| Reactions grew with the square of the pack: each of N foes burst over all N. A mine with Arcane and Light dealt 5,169 per second to six foes, 31 times the median. | Foes that set off the same reaction in the same tick share one burst: a foe takes the strongest part that reaches it, once | An area spell still reacts on every foe; it no longer reacts N times on each |
| The critical hit and the curse that set a reaction off were multiplied in again by the reaction's own hit | A reaction starts from the hit without them | Its own damage still meets the target's weaknesses once |
| A single-target bolt turned into a full-strength area blast (Shadow + Light Heavy Orb: 10.5 times) | Foes around the one that reacted take 60 % (`COMBAT.reactionSplash`) | The reaction still spreads |
| Damage bonuses multiplied each other: three Overcharges gave 6.3 times | "+X % damage" bonuses add up: three give 3.55 times. Prices ("copies deal 85 %") still multiply | One Overcharge is as strong as before; the tooltips already said "+85 %" |
| Fire + Ice held a foe 83 % of the time (Steam Burst stun, 0.35 s apart) | After a steam stun, 1.6 s before the next one: now 35 % | Control stays, the lock goes |
| Arcane Detonation, which any element sets off, beat every specific reaction but one | 1.1 to 0.8 | The wildcard should not beat a planned pair |
| Eclipse stood alone at the top | 1.5 to 1.2 | Still the strongest pair (2.6 times) |
| Wildfire gave 1.10 times although it can happen only once per root (4 s) | 0.6 to 1.5 | A rare reaction has to be worth waiting for |
| Mire Field had the best damage and the best damage per mana of all single deliveries, against one foe and against six | 5 to 4 per tick | It is still first against packs |
| Weave Lash was the weakest delivery per mana in every test | 7 to 9 | |
| Vessa was healed once per foe in a Blood reaction | Once per shared burst | Follows the shared burst |

| Random Looms | Before | After |
|---|---|---|
| Median, one foe / walking pack | 48 / 133 | 47 / 132 |
| 99th percentile, one foe / walking pack | 137 / 1,000 | 129 / 587 |
| Strongest, one foe / pack / walking pack | 274 / 5,169 / 2,999 | 202 / 1,160 / 916 |
| Strongest found by climbing, pack | 4,914 | 2,556 (pays 4.8 health per second) |
| Strongest pair of elements, one foe / walking pack | 3.1 / 10.7 times | 2.1 / 2.6 times |

The medians did not move: ordinary Looms play as they did.

**Looked at and left alone.** Blood Tithe helps every delivery (1.56 times for no mana), but costs 3 health per cast, which the dummies do not charge for: a Loom that casts once a second pays the whole health bar in 33 s. Poison alone gives 1.5 times; damage over time is what immortal dummies flatter most. Vessa with Meteor Rune against six foes that never die reaches 2.7 times (she pays with the health she steals); to be watched in play.

### 2.2 Rules that were wrong

| Rule | Before | Now |
|---|---|---|
| Ilunë's fused cast | Kept the synergies of the two casts apart | Finds the synergies of what was fused, and ends those of an element it had no room for |
| The same element twice in a cast | Nothing said | Warning |
| A multicast with nothing after it | Nothing said | "Wasted" warning |
| Piercing, Homing, Ricochet, Splitting, Delayed Detonation on a Boomerang Blade | Nothing happened, nothing said | "No effect" warning |
| Mana and cast delay on the Loom screen and "cannot afford" on the HUD | Ignored relics | Same function as the player (`manaCostOf`, `castDelayOf`) |
| Potency (Elemental Conversion, Thermal Flux) with Lightning, Arcane, Shadow, Light | Did nothing | Their status lasts longer |
| Expansion on lances, shards and familiars | Did not widen their delayed blast; did nothing for familiars | Widens both the blast and the shots |
| Inward Pull with Gravity | Hidden behind the larger pull | Adds to it |
| An Echo of Orin's cast | Lost the stars' critical chance | Keeps it |
