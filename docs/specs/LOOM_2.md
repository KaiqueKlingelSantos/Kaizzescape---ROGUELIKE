# The Loom 2.0

> Owner's request: make magic one of the game's greatest differentials. Simple to understand, deep to master, interesting to experiment with. The existing system is kept; nothing is added only to raise a number.

Status per stage: §2 balance and rules, §3 synergies **implemented**; §4 heroes, §5 interface: see each section; §6 sigil paths **not started**.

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

## 3. Seven synergies that change what a spell does

Six sit on pairs of elements that gave nothing when woven together (0.75 to 1.1 times the better element, §1); the seventh gives Arcane a use that is not a number. None of them is a damage multiplier. The numbers live in `src/data/synergies.ts` and `SYNERGY` in `src/data/balance.ts`; the rules in `src/sim/synergies.ts`.

| Synergy | Woven from | What happens | Price and limits |
|---|---|---|---|
| **Briar Conduit** | Nature + Lightning, any delivery | When a Shocked foe discharges, the arc runs through the roots: it reaches every Rooted foe within 6 m, not the two nearest | The arc tears the roots out: those foes can move again. A foe is rooted at most every 4 s, so it takes one such arc per root |
| **Gilded Blight** | Poison + Light; projectile, lance or chain | A hit on a foe with 5 stacks of venom harvests them as 6 mana | The venom is spent (its damage is lost). Once every 0.5 s |
| **Nightfall Anchor** | Shadow + Gravity; blast or trap | The blast swallows enemy shots inside it | Once every 1.5 s; never the shots of a boss |
| **Winter Briar** | Ice + Nature, any delivery | The fifth chill roots the foe for 2 s instead of freezing it, and gives back half a dash | A rooted foe can still attack, and cannot be shattered. Same pause per foe as freezing; the dash once a second |
| **Debt Current** | Blood + Lightning; chain | The arc comes back to the weaver with 2 mana for every foe after the first, up to 8 | 2 health each time it returns with mana; never lethal |
| **Ashen Mirror** | Fire + Light; lance | The lance leaves a burning line on the ground for 2 s | Three lines at most. A foe in several lines takes one: 20 % of the lance every half second |
| **Silent Command** | Arcane; familiar or totem | Familiars shoot at the foe nearest to the weaver's aim (within 4 m of it), not at the one nearest to themselves | With no foe near the aim they choose for themselves, as before |

Interactions with the other elements follow from the statuses: a root from Winter Briar feeds Briar Conduit's arc and Wildfire; the burning line sets off Wildfire, Toxic Blaze and Thermal Shock; the anchor's blast still curses for Eclipse and weighs down for Storm Core; the harvest gives up a Toxic Blaze.

**Feedback.** Each one has its own shape, color and sound, played only when something happened (a harvest, a swallowed shot), and the synergy's name appears over the place, at most once every 4 s per synergy. With *Reduce flashing* the shapes stay and no screen effect is added.

| Synergy | Seen | Heard |
|---|---|---|
| Briar Conduit | Green-gold arcs, splinters where the roots were | Wooden crack over a spark |
| Gilded Blight | Gold spores fly from the foe to the weaver | Two small bells |
| Nightfall Anchor | A dark violet ring falls inward; each swallowed shot goes out as a wisp | A muffled drop |
| Winter Briar | Frosted thorns stand up around the foe | Creaking glass |
| Debt Current | A red arc back to the weaver | One heartbeat |
| Ashen Mirror | A line of embers on the ground | A long hiss |
| Silent Command | A small rune closes on the foe when the order changes | One soft bell |

**Acceptance.** (a) One test per rule and per limit of the table, in `tests/synergies.test.ts`; (b) none of them can feed itself: arcs, burning lines and reactions carry no synergy; (c) same seed, same result; (d) the gate of §1 holds with all seven; (e) no pair among the six gives more than 2 times its better element; (f) worst-case Looms stay inside the benchmark's budget; (g) names and texts in English and Portuguese.

**Measured** (pack of six walking, `simulateLoom`): against the better element alone, Briar Conduit 0.8 to 1.0 times, Gilded Blight 0.7 to 1.1, Winter Briar 0.9 to 1.0, Ashen Mirror 1.1 to 1.2, Debt Current 1.2 on one arc and 1.4 with Multishot (a third more casts, for 3.7 health per second). None is a damage build in disguise. The random Looms did not move (99th percentile 587, strongest 916).

**Checked in pictures** (`node e2e/synergies.mjs`): all seven shapes are distinct. Fixed on the way: a Light lance whited out the foes it struck, so a wide lance now spreads the light of a narrow one instead of multiplying it. Sound was not judged by ear (no audio output here).

## 4. Heroes: the same Loom, played another way

Three traits worked by themselves: nothing the player did with the body changed them. Each now answers an action the hero already has; no trait number was raised.

| Hero | Before | Now | Limits |
|---|---|---|---|
| **Kaizz**, threads and recharge | The next cast pulls in the threads within 4 m. While the Loom recharges there is no cast, so threads just lie there | A dash winds in every thread within 1.2 m of its path. While the Loom recharges, each one shortens **that** recharge by 6 % | One recharge never loses more than 60 % in all, however the threads were taken |
| **Orin**, constellations | A star only for each 0.8 s without casting: the best play was to wait | A Weave Strike that lands aligns a star at once | One star per swing, three in all, none against an immune foe or an object |
| **Ilunë**, spell fusion | One fusion per room, even in a room of three waves or a boss of three phases | The fusion is ready again with every wave and every boss phase | Not for summoned foes; unused fusions do not add up |

Brann, Vessa and Sefa already act through the body (dash through foes, pay with health, dash through shots) and stay as they are. The new synergies fall differently on them because of it:

- *Winter Briar* gives back half a dash: a new chain for Brann, another turned volley for Sefa, more threads for Kaizz; Orin gets only distance.
- *Debt Current* returns mana for health: for Vessa, who pays the shortfall in health, it is the cheaper of two prices; for Orin, with 140 mana, it is a cost with little return.
- *Nightfall Anchor* removes shots that Sefa would rather catch: with her it is a choice, with the others a shelter.
- *Briar Conduit* and Brann's chain: the arc strikes one bound foe, the chain hands half of it to the others.

**Acceptance.** (a) A test per row and per limit, in `tests/traits.test.ts`; (b) the gate of §1 still holds for Orin and Ilunë; (c) the trait text on the hero screen says it, in both languages; (d) each new moment can be seen and heard.

