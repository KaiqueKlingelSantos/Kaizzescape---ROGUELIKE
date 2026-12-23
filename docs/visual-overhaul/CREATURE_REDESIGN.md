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

## 4. Next

| Family | Creatures | Direction |
|---|---|---|
| Forest | Duskstalker, shaman, Gloomwing, Bramblebomb, Lantern Stag | Same wood, spores and antlers; the Stag carries the shrine lamp |
| Ruins | Wandering Glyph, Prism Sentinel, Bibliophage, Paper Bird, Scribe; the Archivist | Paper, brass and crystal, held by magic, not joints |
| Void | Inverse Shard, Light Devourer, Unthreaded Weaver, Broken Hourglass; the Unraveler | Parts that do not touch and move out of step |
| Prison Heart | The Hollow Sovereign, Your Echo | Crown, mantle and thread; no face |

The six heroes keep their approved models. No replacement is proposed.
