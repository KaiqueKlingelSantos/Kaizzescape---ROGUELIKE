# Creature Redesign

> Standard: `ART_DIRECTION_2.md` §6. Behavior, collision radius, height, attack timing, telegraphs and rig pivots do not change.

## 1. Built (Forest)

| Creature | Idea | Meshes | Triangles | Budget |
|---|---|---|---|---|
| Thornling | A knot of roots that learned to run | 5 → 3 | 660 → 1,756 | 2,500 |
| Sporecaster | A robed fungus with a lantern of spores | 6 → 5 | 1,304 → 2,980 | 3,000 |
| Barkhide | A walking stump carrying its own boulder | 11 → 7 | 1,164 → 4,490 | 4,500 |
| Thornveil (boss) | A rib cage of roots around the heart it guards | 16 → 15 | 3,040 → 13,942 | 14,000 |

Code: `src/render/creatures/forest.ts`. Tests: `tests/forest-creatures.test.ts` (part names, size, budgets, outlines).

**Known flaws.** Thornveil's elbow thorns are pale specks from behind. Barkhide's boulder reaches 1.52 m on its left, past its collision radius, which did not change. Both creatures still turn pale during a hit, though their forms now survive it.

## 2. The Catacombs

One rule joins them: **the Choir's dead have no faces.** A veil, a mask, wax or a bell stands where the face should be.

| Creature | Idea | Dominant form | Glow |
|---|---|---|---|
| Drowned Lamplighter | A drowned acolyte still lighting candles nobody sees | A tall bent crook over a soaked, hanging shroud | Lantern, and a faint light behind the veil |
| Bone Carillon | A bell tower that grew a rib cage | Three long shin bones under a cluster of bells | Clappers and eye sockets |
| Vertebra Crawler | A spine that kept walking | A low, arched ridge of vertebrae with a horned skull | Marrow between the vertebrae |
| Crawler Half | The same spine, torn | Three vertebrae and a raw, lit end | The torn end |
| Echo Thief | A runner wearing someone else's face | A thin body under a huge swollen sack | Mask slit and the voices in the sack |
| Morvane (boss) | The bellringer who became the bell's frame | A stooped giant whose back carries a cracked bell as wide as its shoulders | Clapper (weak point), crack, veil |
| Ember and Tallow (boss) | Two candles poured in the shape of penitents | Ember is thin, burned and leaning; Tallow is wide, melted and heavy | Wick flame (weak point), mouth |

Triangles: Lamplighter 2,776; Carillon 3,398; Crawler 2,484; Half 1,296; Echo Thief 2,410; Morvane 12,048; Ember 6,654; Tallow under 7,000. Tests check that Morvane's clapper shows from the front, 60° to each side and from behind, and that nothing covers the Twins' flames.

## 3. The Crimson Citadel

The Regents bargained their veins for an eternal watch. One rule joins the garrison: **nobody is left inside the armor.** Blood moves it, and it shows in one lit seam per body. Only Lady Hemora still has a face.

| Creature | Idea | Dominant form | The seam |
|---|---|---|---|
| Bolt Shieldbearer | A section of the fortress gate that learned to march | A tower shield of iron-bound oak and grille, wider than its bearer; merlon shoulders | Visor slit |
| Bloodletter Gargoyle | A stone rain spout that now carries blood | Wide cracked wings around a long open spout | Throat and spout |
| Standard-Bearer | A herald nailed to the banner it carries | A heavy banner on a pole more than one and a half times its height | The sigil and the visor |
| Gear Executioner | A siege engine wearing a headsman's hood | A barrel of plates under a turning gear; one arm ends in a guillotine blade | The gear's hub, and slits in the hood |
| Blood Hound | A strip of Hemora's cape that ran away as a dog | A long, low arch of folded cloth with trailing tatters | Jaws and eyes |
| Lady Hemora (boss) | The castellan who gave the first blood | A tall narrow duelist between a high spiked collar and a vast cape | The blood gem in her open breastplate (weak point) |

Materials: near-black iron with worn, pale edges; dark oak; granite; crimson cloth in heavy folds; tarnished gold only on rank. The floor is ash-grey, so a body must read as one dark mass with a bright edge, and the shield, banner, wings, gear and cape carry the silhouette.

Acceptance: same rig parts, pivots and tops as before; feet at y = 0 (the Gargoyle floats as before); budgets of 3,000 triangles for the Gargoyle and the Hound, 3,600 for the Shieldbearer and the Standard-Bearer, 4,500 for the Executioner, 14,000 for Hemora; at most 7 meshes each (10 for the Executioner, whose old model had 12; 15 for Hemora); the cape still frosts; the gem shows from the front and from 60° to each side.

Triangles and meshes: Standard-Bearer 2,986 / 6; Shieldbearer 3,454 / 5; Executioner 4,218 / 10; Gargoyle 2,928 / 7; Hound 2,494 / 3; Hemora 13,340 / 13.

Known flaws: the banner looks grey-blue from behind; the Gargoyle's cornice is mostly hidden; the Hound shows one front leg from the front; Hemora's gem turns pinkish on screen, and her cape lifts high at a full run.

## 4. The Arcane Ruins

The academy's tools kept working after the last reader left. One rule joins them: **nothing here has joints.** Paper, brass and crystal keep their places because a sentence says so, and there is a visible gap where a joint should be. Light sits in the writing.

| Creature | Idea | Dominant form | The light |
|---|---|---|---|
| Wandering Glyph | A word that left its page | A broken brass ring, tilted, around a rune of thick strokes; ink drips below it | The rune and its core, which takes the adopted element |
| Prismatic Sentinel | A lighthouse lens standing guard | A tall cut prism in brass claws over a marble plinth; four facets in orbit | The lens eye |
| Bibliophage | A grimoire that learned to eat other books | A heavy open book on stubby clasp feet; its cover is the upper jaw, its pages a throat, brass teeth | Two eyes on the cover, the throat |
| Paper Bird | A torn page, folded once in anger | A sharp folded dart with two broad creased wings, lines of writing on them | One bead of an eye |
| Faceless Scribe | A robe that takes dictation | A tall narrow robe of overlapping pages, hollow under a wide collar; a blank porcelain oval floats in the hood; long quill | The nib, and one line on the mask |
| The Archivist of a Thousand Hands (boss) | The librarian who rewrote himself as the library | A hunched mountain of robe, books and scrolls; behind it a great broken wheel of paper hands; an open grimoire held before it | The grimoire (weak point during a read), the ink core in the chest |

Materials: walnut and ink-blue cloth, parchment, tarnished brass with worn edges, pale crystal. The floor is pale marble, so bodies are dark and their edges are brass or paper.

Acceptance: same rig parts, pivots, heights and material marks (`adopt`, `grimoire`) as before; feet at y = 0 for those that stand; budgets of 1,000 triangles for the Paper Bird (it comes in swarms), 2,600 for the Glyph, 3,000 for the Sentinel, 3,400 for the Bibliophage, 3,600 for the Scribe, 14,000 for the Archivist; no more meshes than the model it replaces, or at most 7 (13 for the Archivist); the grimoire and the core show from the front and from 60° to each side.

**Result.** Triangles / meshes: Glyph 1,494 / 7, Sentinel 1,564 / 6, Bibliophage 2,802 / 6, Paper Bird 166 / 5, Scribe 3,178 / 8, Archivist 13,898 / 13.

Changed after the first fight captures:

- The Glyph was a thin line whenever it walked sideways. It now leans back 57°, so its rune shows from every side; its height mark went from 2.0 to 1.7 m.
- The Paper Bird got an outline on its body, like every other enemy.

Known flaws: the Scribe's mask line is thin; the Bird's eye is tiny; the Archivist's book hides the lower tip of its core, one skirt book cuts a pleat, and its back is plainer than its front.

## 5. The Void Dimension

What lives here was taken apart and went on. One rule joins them: **the parts do not touch, and they do not keep time with each other.** Two or three pieces of every body drift on their own beat, and close on the body while it winds up an attack, so the gathering is part of the warning.

| Creature | Idea | Dominant form | The light |
|---|---|---|---|
| Inverse Shard | An explosion running backwards | A burst of obsidian blades, all pointing in at a small dark star | The star's rim, one slit |
| Light Devourer | A lamp-eater: the dark inside a lantern | A humped shell of broken plates around a round, toothed mouth as wide as the body | The rim of the mouth, which brightens with every light it swallows; three eyes |
| Unthreaded Weaver | A Weaver whose thread was pulled | A robe with nobody in it, in three pieces, unravelling from the hem; blank mask, crown of needles | The threads, the spindle |
| Broken Hourglass | The hour that would not end | Two glass bulbs that no longer meet, in a snapped stone frame; the sand falls up | The sand |
| The Unraveler (boss) | The seamstress who takes the world apart to see how it was sewn | A tall figure of ribbons, hollow hood, great shears for arms, a wheel of needles behind it | The slit in the hood, the seam down its front, the pin of the shears (weak point) |

Materials: obsidian with lavender edges, ash-violet cloth, bone-pale needles and masks, clouded glass. The floor is pale here, so bodies are near-black violet and their edges are light.

Motion: a new optional rig part, `drift`, whose pieces bob and turn out of step. It is drawn only; no collider moves.

Acceptance: same rig parts, pivots, heights and material marks (`maw`) as before; feet at y = 0 for those that stand; at most 3,000 triangles for a regular creature and 14,000 for the Unraveler; at most 9 meshes, or as many as the model it replaces; the core shows from the front and from 60° to each side.

**Result.** Triangles / meshes: Inverse Shard 1,300 / 9 (was 140 / 5), Light Devourer 2,704 / 9 (1,154 / 7), Unthreaded Weaver 2,608 / 12 (472 / 12), Broken Hourglass 2,420 / 9 (482 / 6), Unraveler 10,390 / 15 (1,022 / 15).

Changed after the first captures: the pin of the Unraveler's shears hid behind the blades during a strike. It is now larger and sits forward.

Known flaws: bodies are dark, and at play distance the Weaver reads mostly by its thread and its crown of needles.

## 6. The Prison Heart

One king in two halves, and nobody in either. Put together, the Crown would sit exactly where the Mantle's head is missing. No face, no eyes, no hands of flesh: the outline of a person drawn in thread and iron.

| Creature | Form | Material and light | Movement |
|---|---|---|---|
| The Hollow Crown (3.4 m, flies) | A broad crown of loom iron with tall uneven tines, open at the front; threads hang from it and draw the head, neck and shoulders of someone who is not there. Two empty gauntlets of needles float at its sides | Iron, bone needles, thread of the five worlds. The knot of light in the empty middle is its weak point | The ring of bobbins above it turns; the gauntlets drift, and close on the knot before an attack |
| The Hollow Mantle (3.8 m, walks) | A state robe that stands by itself: a high fan collar with nothing in it, wide shoulders, a heavy hem of cable, sleeves that end in loose thread | Plum brocade over iron ribs, a green lacing down the front | The sleeves throw the sweep. When it falls open the halves swing out like doors and show the loom frame inside, with the light in it |
| Your Echo | Drawn from the hero, whose model is approved | Unchanged: its difference is the treatment (dark body, violet rim) | Unchanged |

**Contract kept.** Parts and pivots the view turns: Crown `core`, `halo`; Mantle `robeL`, `robeR`, `armL`, `armR`, `hollow` (seen only while open). Heights 3.4 and 3.8 m. `drift` is new on the Crown (the gauntlets): drawn only, no collider and no rule reads it.

**Budget.** At most 14,000 triangles with outlines each, and no more draws than the models they replace.

**As built.** `render/creatures/prison.ts`; checked by `tests/prison-boss.test.ts`. The Crown is 9,000 to 10,000 triangles in 9 meshes (as many as before), the Mantle about 12,600 in 13 (14 before). The Mantle keeps a train behind it when the halves swing out, so it does not lose its shape while open.

**Open flaws.** While it lies open, the Mantle's light is partly covered by its shoulders when it faces away from the camera. The threads that draw the absent head read as a cage from far away. The knot's glow hides the thread wound around it.

## 7. Next

| Family | Creatures | Direction |
|---|---|---|
| Forest | Duskstalker, shaman, Gloomwing, Bramblebomb, Lantern Stag | Same wood, spores and antlers; the Stag carries the shrine lamp |

The six heroes keep their approved models. No replacement is proposed.
