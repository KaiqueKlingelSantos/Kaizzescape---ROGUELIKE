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

## 2. Next

| Family | Creatures | Direction |
|---|---|---|
| Forest | Duskstalker, shaman, Gloomwing, Bramblebomb, Lantern Stag | Same wood, spores and antlers; the Stag carries the shrine lamp |
| Catacombs | Lamplighter, Carillon, Crawler, Echo Thief; Morvane, the Wax Twins | Bone, dripping wax, armor fragments, a veil instead of a face |
| Citadel | Standard-Bearer, Shieldbearer, Executioner, Gargoyle, Blood Hound; Lady Hemora | Heavy plate, cloth, one red seam per body |
| Ruins | Wandering Glyph, Prism Sentinel, Bibliophage, Paper Bird, Scribe; the Archivist | Paper, brass and crystal, held by magic, not joints |
| Void | Inverse Shard, Light Devourer, Unthreaded Weaver, Broken Hourglass; the Unraveler | Parts that do not touch and move out of step |
| Prison Heart | The Hollow Sovereign, Your Echo | Crown, mantle and thread; no face |

The six heroes keep their approved models. No replacement is proposed.
