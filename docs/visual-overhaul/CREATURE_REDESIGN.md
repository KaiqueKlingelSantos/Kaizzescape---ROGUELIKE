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

## 3. Next

| Family | Creatures | Direction |
|---|---|---|
| Forest | Duskstalker, shaman, Gloomwing, Bramblebomb, Lantern Stag | Same wood, spores and antlers; the Stag carries the shrine lamp |
| Citadel | Standard-Bearer, Shieldbearer, Executioner, Gargoyle, Blood Hound; Lady Hemora | Heavy plate, cloth, one red seam per body |
| Ruins | Wandering Glyph, Prism Sentinel, Bibliophage, Paper Bird, Scribe; the Archivist | Paper, brass and crystal, held by magic, not joints |
| Void | Inverse Shard, Light Devourer, Unthreaded Weaver, Broken Hourglass; the Unraveler | Parts that do not touch and move out of step |
| Prison Heart | The Hollow Sovereign, Your Echo | Crown, mantle and thread; no face |

The six heroes keep their approved models. No replacement is proposed.
