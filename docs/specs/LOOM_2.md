# The Loom 2.0

> Owner's request: make magic one of the game's greatest differentials. Simple to understand, deep to master, interesting to experiment with. The existing system is kept; nothing is added only to raise a number.

Status: §2 balance and rules, §3 synergies, §4 heroes, §5 interface and §6 sigil paths **implemented**, awaiting the owner's review. Nobody has played them yet and no sound was judged by ear.

## 1. How it is measured

`npm run probe:loom` (about 75 s, `tests/loom.probe.test.ts`, `tests/loomSim.ts`) plays Looms with the real compiler and the real `World` against dummies that cannot die. Every draw is seeded: same code, same numbers. Six reports: 800 random Looms, a hill climb for the strongest, each modifier and element on each delivery, the 45 pairs of elements, the six heroes, and random Looms with their sigils on a path.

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

## 5. The interface answers six questions

Added only where a question had no answer; nothing new is on screen when it has nothing to say.

| Question | Where it is answered |
|---|---|
| What does this sigil do? | Its tooltip, as before; with a path, the tooltip shows the path and the changed numbers |
| In what order is it compiled? | The numbered pegs, the threads between them and the notes under them, as before |
| Which combinations are possible? | **"Within reach"**, in the Loom: at most two moves with a sigil from the bag that weave a synergy, as "*Frost Nova*: put *Ice* in slot 2", or "before *Rune Burst*" when it has to come first. Each is a button that makes the move. The reward cards say the same and show the place in the player's own Loom. Each move is tried in the real compiler; it is shown only if it loses no delivery and no synergy. **"Reactions"**: the reactions the elements in the Loom can set off between them; the recipe and its effect are in the tooltip |
| Why did a synergy wake up? | Each active synergy names the cast and the slots that wove it. In the fight its name appears over the foe, as before |
| What is active on the enemy? | Small icons over the foe's health bar, one per status, four at most, shape and color. Under a boss's bar: the names, with stacks |
| What does a cast cost? | Mana and delay, as before, plus **health** (Blood Tithe). In the fight, a cast that cannot be paid turns grey; one that Vessa would pay with health gets a red line instead; with Ilunë's fusion ready, the two casts that fuse are judged by their joint price |

**Limits.** Two moves and no more, only from what the player carries: the rest is left to be found. The icons over all foes are one draw. No text is written while nothing changes.

**Acceptance.** `tests/loom-insight.test.ts`: every hint, applied, gives the synergy it promised and loses none; no hint for a fuller element limit; reactions match the reaction table; sources name the right pegs; the affordability of each cast equals what the simulation then does, for all six heroes. Screens pass the matrix of sizes in both languages.

## 6. Sigil paths: one delivery, three futures

A run often keeps the same delivery from the first room to the last. A path changes what that delivery **is**, once, by the player's choice.

**Rules.**
- Six deliveries have three paths each. They were chosen so that every hero's starting Loom holds at least one: Spark Bolt, Heavy Orb, Prism Lance, Arc Chain, Orbit Shards, Boomerang Blade.
- A **knot in the Weave** stands in the room after the second fight won on each floor (`ROOMS.pathKnotAfter`). It costs nothing, uses no loot draw and waits if left.
- At the knot the player picks one held sigil and one of its three paths. It holds for every copy of that sigil until the run ends. It cannot be changed or taken twice.
- Fusing the last copy ends the path; fusions have no paths.
- No tree, no levels, no currency. A sigil on a path wears a small mark, and its tooltip says which.

**Measured** (damage per second alone in the Loom, Kaizz; `KZS_PATH_TABLE=1 npx vitest run tests/sigil-paths.test.ts`):

| Sigil and path | One foe | Pack of 6 | Pack walking | Pack close | Surrounded | Pack far |
|---|---|---|---|---|---|---|
| **Spark Bolt** | 21 | 21 | 21 | 20 | 21 | 21 |
| Overcharge | 23 | 48 | 45 | 45 | 23 | 44 |
| Chain Reaction | 23 | 32 | 32 | 30 | 38 | 32 |
| Arcane Precision | 29 | 29 | 29 | 28 | 28 | 29 |
| **Heavy Orb** | 56 | 56 | 56 | 54 | 56 | 52 |
| Undertow | 45 | 90 | 90 | 87 | 47 | 87 |
| Cannonade | 53 | 101 | 83 | 99 | 88 | 87 |
| Millstone | 51 | 88 | 86 | 85 | 83 | 85 |
| **Prism Lance** | 29 | 74 | 69 | 74 | 29 | 74 |
| Spectrum | 19 | 97 | 104 | 102 | 53 | 40 |
| Hall of Mirrors | 29 | 74 | 69 | 74 | 29 | 74 |
| Broadside | 29 | 84 | 81 | 81 | 29 | 0 |
| **Arc Chain** | 25 | 80 | 78 | 80 | 80 | 0 |
| Far Thread | 25 | 62 | 62 | 62 | 62 | 62 |
| Lightning Rod | 34 | 54 | 60 | 81 | 34 | 0 |
| Swarm | 22 | 85 | 90 | 97 | 22 | 0 |
| **Orbit Shards** | 81 | 217 | 150 | 217 | 0 | 0 |
| Wide Ring | 0 | 182 | 344 | 182 | 362 | 0 |
| Parting Volley | 112 | 256 | 135 | 256 | 53 | 53 |
| Bulwark | 71 | 141 | 80 | 141 | 0 | 0 |
| **Boomerang Blade** | 54 | 124 | 109 | 106 | 56 | 78 |
| Twin Edge | 47 | 108 | 95 | 93 | 92 | 68 |
| Great Wheel | 47 | 129 | 130 | 129 | 45 | 88 |
| Quick Wrist | 58 | 104 | 107 | 112 | 58 | 0 |

In whole Looms (`npm run probe:loom -- paths`, 400 random Looms that hold at least one such sigil, each set on a random path):

| Damage per second | Median | p99 | Highest |
|---|---|---|---|
| One foe, no path | 46 | 125 | 144 |
| One foe, on paths | 44 | 141 | 157 |
| Pack, no path | 148 | 584 | 902 |
| Pack, on paths | 144 | 523 | 679 |

A path moves a Loom sideways, not up: the gate of §1 holds. The largest typical gain is *Overcharge* against packs (median 1.38 times, 12 Looms); *Wide Ring* is the one most easily wasted, because nothing it holds reaches a foe that is close.

What the table cannot show: *Hall of Mirrors* earns its price near walls, which this empty arena does not have; *Undertow* gathers foes for the next cast; *Bulwark* stops shots.

**Acceptance** (`tests/sigil-paths.test.ts`). Every path changes the shape of the delivery and never only its damage; on one foe at most 1.4 times the plain sigil, in no scene more than 2.4 times; for each two paths of a sigil, each is better than the other somewhere; it reaches its own delivery and no sibling in the cast; a modifier of the same kind still adds up; once, held sigils only, ends with fusion; the knot appears once per floor and only opens an offered path.

## 7. Three sigils that were copies of another (BLD-2)

Three pairs shared one mechanic and differed only in numbers. One of each pair now has a rule of its own; Rune Burst, Orbit Shards, Arc Chain, every fusion and every path stay as they were.

| Sigil | Rule | What it asks of the player | Its twin, for contrast |
|---|---|---|---|
| **Meteor Rune** | Falls 0.7 s after the cast on the point aimed at. Within 1.1 m of its heart it deals 1.3 times its damage. | Aim where the foe will be, or hold it there first | Rune Burst: at once, the same damage over half its circle |
| **Crown of Sparks** | Five sparks wait around the hero for up to 6 s. Each leaps once at a foe that comes within 2.6 m of it, a moment apart. | Cast ahead of the fight, and let them come | Orbit Shards: cut whatever they touch while they last |
| **Weave Lash** | Draws together every foe it tied, up to three quarters of the way to the middle between them, and leaves them side by side. Weight resists, a boss does not move, one foe alone stays put. | Tie a crowd up, then strike it where it stands | Arc Chain: reaches farther and leaves them where they are |

**Rules.** Modifiers, elements and synergies apply as to any sigil of the same delivery: a fallen rune scatters and detonates where it lands, a spark that leaps carries homing, splits and the delayed blast; a spark whose time runs out does what an orbital does then. Waiting sparks stop shots, as orbitals do. Nothing is drawn through a wall. No draw from any random stream is added.

**Balance.** The target is the strength each had (its damage per second alone, against one foe and in the six situations of §6), not more: these are three common finds, not three rewards. Damage per second alone, before → after:

| Situation | Meteor Rune | Crown of Sparks | Weave Lash |
|---|---|---|---|
| One foe | 62 → 68 | 49 → 89 | 19 → 19 |
| Six, together | 345 → 303 | 98 → 90 | 91 → 91 |
| Six, walking | 269 → 286 | 50 → 89 | 84 → 90 |
| Surrounded | 137 → 130 | 0 → 88 | 96 → 96 |

The Crown gives the same whatever stands near it, so it gains on one foe and loses where its sparks used to cut a whole crowd over and over: with heavy modifiers it now deals about half of what it did to a pack (1 034 → 498 in the strongest case tried) and serves more kinds of fight. Its cast takes 0.06 s longer. Over 800 random Looms the median moved by +2 %, −5 % and 0 % (one foe, pack, walking pack) and the strongest did not change; the strongest Meteor Rune Looms gained about 14 % on one still foe and lost about 8 % on a pack.

**Acceptance.** `tests/own-rules.test.ts` holds each rule; `npm run probe:loom -- random best` keeps the median within 5 % and adds no Loom above the strongest; each is seen and heard in play; texts in both languages say the rule in one sentence.

