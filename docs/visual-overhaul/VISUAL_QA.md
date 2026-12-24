# Visual QA

> A change is approved after its captures were looked at and the checks below pass.

## 000000. Boss arenas (2026-12-24)

| Check | Result |
|---|---|
| Types, build | Clean |
| Unit tests | 1,117 passed, 2 opt-in skipped, in two halves |
| Benchmark | 12/12 |
| Browser flows | 78/78, the expedition flow alone on the machine |
| Render budget | OK, 60 scenes of the five biomes on four presets; the empty arenas have the same draws and triangles as before |
| Stability | `soak --hearth` OK, 21 floor visits. Map edges and HUD layout were not run again: nothing in them changed |
| Frame cost, old build against new | Software renderer, boss room, median of 11 frames, old build then new, High: Forest 241 → 250 ms, Catacombs 244 → 270, Citadel 287 → 299, Ruins 253 → 246, Void 236 → 214; Forest on Low 123 → 131. That is 9 % less to 11 % more, and says nothing about a real GPU |
| Captures | Each arena empty, before and after (`captures/arenas.jpg`), and in a fight in phases 1 to 3 on High and 1 and 2 on Low (`captures/arenas-fight.jpg`); one fight of each also in gray |

**Found in captures and fixed.** The Catacombs' first carving, a circle and a stem, read as a pin; the second as a road sign. It is now a figure wound in cloth, worn away in places. The Forest's stump was the brightest thing in the biome. The light under the Void's slab was stronger than the cracks around it. The Ruins' pointer was near white and could pass for a beam.

**Test that changed subject.** `prison-kit.test.ts` demanded that no other biome have a figure. That was true only while the others were plain. `arena-floors.test.ts` now demands one per boss and none in the Hearth.

Still open: in the Void, dark shards are hard to tell from the chasm's rim at a glance in gray, though the chasm itself is black and unmistakable; the Black Water hides half of the Catacombs' wheel from phase 2, by the rules of that fight.

## 00000. Prison Heart and the HUD bars (2026-12-23)

| Check | Result |
|---|---|
| Types, build | Clean |
| Unit tests | 1,111 passed, 2 opt-in skipped, in two halves |
| Benchmark | 12/12 |
| Browser flows | 78/78. The expedition flow failed one timing check in each of two runs that shared the machine with other browsers (a different check each time); alone it passed 12/12 |
| Bars' cost | None measurable with the software renderer: 297 to 306 ms a frame with the new bars, 318 to 326 ms with the old ones |
| Render budget | OK, 12 Prison Heart scenes; Forest and Hearth scenes on Low and Medium |
| Map edges, 16:9, 21:9 and Low | OK: near-black mean at most 3.5 % (limit 15 %), largest region 6.2 % (limit 10 %), contrast at least 2.31 (limit 1.5) |
| HUD layout | OK in six setups: 1280×800, the same at 80 % scale, Portuguese at 150 %, 1920×1080 at 150 % and in Portuguese, 21:9. Nothing cut or overlapping, smallest text 9.0 px |
| Stability | `soak --hearth` OK |
| Captures | Both rooms, throne, hand and boss in the viewers and in the real build, before and after (`captures/prison.jpg`, `captures/bars.jpg`, `docs/visual/vo-prison/`, `docs/visual/vo-bars/`) |

**Found in captures and fixed.** The stolen thread was too saturated and the cloth garish. A light shaft covered the thread wall. The Mantle's shoulders came out black. The white text did not reach 4.5:1 on the brightest red.

**Tests that changed subject.** The check on box skirts of cliffs went: no biome has them any more. The Prison Heart joined the list of sculpted biomes, and its rooms the landmark tests.

Still open: at 150 % scale in Portuguese the boss's numbers touch a phase stud; the Mantle's light looks dull while it lies open, and its shoulders cover part of it; the Reduce flashing behavior of the medallion was checked in the style rules, not watched in play; creature flaws are in `CREATURE_REDESIGN.md` §6.

## 0000. Void Dimension (2026-12-23)

| Check | Result |
|---|---|
| Types, build | Clean |
| Unit tests | 1,084 passed, 2 opt-in skipped, in two halves |
| Benchmark | 12/12 |
| Browser flows | 78/78 |
| Render budget | OK, 16 Void scenes with Your Echo; 6 Forest scenes (Low, Medium) |
| Map edges, 16:9, 21:9 and Low | OK: near-black mean 0.1 % (limit 15 %), largest region 0.0 % (limit 10 %), contrast at least 4.34 (limit 1.5) |
| Stability | `soak --hearth` OK, 21 floor visits |
| Captures | Focal pieces, rooms, objects, enemies and the boss looked at in the viewers; objects, fights and the three boss phases in the real build (`captures/void.jpg`, `captures/void-rooms.jpg`, `captures/null-rift.jpg`, `docs/visual/vo-void/`) |

**Found in captures and fixed.** The Null Rift was a set of squares with a flat border (the owner's remark). Next to its new shape the Unraveler's chasm looked like black tape, so it is now cut the same way. The boss's weak point hid behind its blades during a strike. The floor's ground color was too bright for the lighting rule.

**Tests that changed subject.** The check on box skirts and the "floor without objects" check now run on the Prison Heart. The chasm check read one square per tile and six straight strips; it now demands one opening over both tiles, near-black, with pale light on all four sides, gone when the chasm closes. The hazard check reads the new hole in the same way. New checks compare the drawn edge of five hole shapes with the real tiles.

Still open: the boss floor is plain; corridors have no focal piece; the pictures on the tapestry read only loosely; creature flaws are in `CREATURE_REDESIGN.md` §5.

## 000. Arcane Ruins (2026-12-23)

| Check | Result |
|---|---|
| Types, build | Clean |
| Unit tests | 1,008 passed, 2 opt-in skipped, in two halves |
| Benchmark | 12/12 |
| Browser flows | 78/78 |
| Render budget | OK, 12 Ruins scenes; 6 Forest and 6 Citadel scenes (Low, Medium) |
| Map edges, 16:9, 21:9 and Low | OK: near-black mean 0.0 % (limit 15 %), largest region 0.1 % (limit 10 %), contrast at least 3.49 (limit 1.5) |
| Stability | `soak --hearth` OK, 21 floor visits |
| Captures | Focal pieces (the secret room's on seed 2), rooms, objects, enemies and the boss looked at in the viewers; objects, fights and the three boss phases in the real build (`captures/ruins.jpg`, `captures/ruins-rooms.jpg`, `docs/visual/vo-ruins/`) |

**Found in captures and fixed.** The Wandering Glyph was a thin line when seen from the side. The walking shelves of phase 3 were almost black. The prism's burst filled the screen with white. The Paper Bird had no outline.

**Tests that changed subject.** The check on box skirts now runs on the Void, because the Ruins no longer use them. Two checks of this work were rewritten: the Glyph's length is measured along its new lean, and the Paper Bird must have one outline instead of none.

Still open: the boss floor is plain; corridors have no focal piece; creature flaws are in `CREATURE_REDESIGN.md` §4.

## 00. Crimson Citadel (2026-12-23)

| Check | Result |
|---|---|
| Types, build | Clean |
| Unit tests | 942 passed, 2 opt-in skipped, in two halves (see below) |
| Benchmark | 12/12 |
| Browser flows | 78/78 |
| Render budget | OK, 12 Citadel scenes; 6 Forest and 6 Catacomb scenes (Low, Medium) |
| Map edges, 16:9, 21:9 and Low | OK: near-black mean at most 2.8 % (limit 15 %), largest region 0.6 % (limit 10 %), contrast at least 3.18 (limit 1.5) |
| Stability | `soak --hearth` OK, 21 floor visits |
| Captures | Focal pieces, rooms, objects, enemies and the boss looked at in the viewers; fights and the three boss phases in the real build (`captures/citadel.jpg`, `captures/citadel-rooms.jpg`, `docs/visual/vo-citadel/`) |

**A slow test.** The 500-floor check in `tests/dungeon.test.ts` stopped at its 5 s time limit in two of three full runs, both with other heavy jobs on the same machine. Alone it takes 3.3 to 3.8 s, and the code from before this work takes 3.3 to 4.6 s, so this work did not slow it. The final run passed. Its margin is small and the test was not changed.

**Tests that changed subject.** The Citadel's own checks now read the new models. The checks on dark blood walls skip lit veins, because light is not paint; the limit is the same.

Still open: the boss floor is plain, corridors have no focal piece, and the creature flaws are listed in `CREATURE_REDESIGN.md` §3.

## 0. The Hearth's gates and plaza (2026-12-23)

| Check | Result |
|---|---|
| Types, build | Clean |
| Unit tests | 882 passed, 2 opt-in skipped |
| Benchmark | 12/12 |
| Browser flows | 78/78 |
| Render budget | OK, 40 scenes on four presets (`--presets` now splits the run) |
| Map edges, 16:9 | OK: near-black 9.4 % (limit 15 %), largest region 4.1 % (limit 10 %) |
| Stability | `soak --hearth` OK, 21 floor visits |
| Captures | Plaza, gates and stations looked at in the viewer and in the real build with a new save (`captures/hub.jpg`) |

Keyboard, Hearth and autopilot flows and the unit tests ran on the final build; the other flows, the budgets, the edges and the soak ran just before the seam prompt moved below the hero.

Not checked: other aspect ratios for the edges, the gates in motion on a real GPU, "Reduce flashing" watched by eye.

## 0b. Catacombs (2026-12-23)

| Check | Result |
|---|---|
| Types, build | Clean |
| Unit tests | 861 passed, 2 opt-in skipped |
| Benchmark | 12/12 |
| Browser flows | All seven passed |
| Render budget | OK, 12 Catacomb scenes and 12 Forest scenes |
| Map edges, 16:9, 16:10, 21:9 and Low | OK |
| Stability | `soak --hearth` OK |
| Captures | Focal pieces, rooms, objects, enemies and bosses looked at in the viewers; every room type in the real build (`captures/catacombs-rooms.jpg`) |

Found and fixed: the cave outside the rooms was nearly black over 15 % of the screen on Low (limit 10 %). The seven browser flows, the budgets and the captures ran before this last color change (two color values); types, unit tests, build and map edges ran after it.

Tests that changed subject: the check on box skirts now runs on the Citadel, because the Catacombs no longer use them. Landmark rules now also cover the Catacombs.

Still open: the boss room's floor is plain, and corridors have no focal piece.

## 1. Results of the first slice (2026-12-23)

| Check | Command | Result |
|---|---|---|
| Types, build | `npm run typecheck`, `npm run build` | Clean |
| Unit tests | `npm test` | 806 passed, 2 opt-in skipped |
| Benchmark | `npm run bench` | 12/12 |
| Browser flows | `node e2e/smoke.mjs --only <flow>` | 78/78 |
| Render budget | `node e2e/renderstats.mjs --check --hearth` | OK, 28 scenes |
| Stability | `node e2e/soak.mjs --hearth` | OK, 21 floor visits |
| Map edges | `node e2e/boundary-probe.mjs --check` | OK. Forest near-black 8.5 % (limit 15 %), floor contrast at least 1.57 (limit 1.5). The six other floors were probed just before the shade light was added; it does not touch them |
| Screens | `node e2e/uimatrix.mjs` | 160 screens in 10 configurations, 0 failing |
| Captures | `node e2e/capture.mjs`, `node e2e/worldtour.mjs` | 42 scenes and all biomes, 0 page errors |

Before and after: `captures/interface.jpg`, `captures/combat.jpg`, `captures/boss.jpg`; all biomes in `docs/world/captures/vo-before/` and `vo-after/`.

## 2. Found by QA and fixed

- Forest floor drawn in Hearth colors: two biomes shared one shader program (KZS-075).
- Programs recompiled on every visit to the Hearth (KZS-076).
- Shaded leaves and walls were near black, 20 % of the screen (KZS-077).
- The new thorns passed the Medium triangle limit.

## 3. Still open

- Thornveil's heart glows strongly in phases 1 and 3 and hides part of the body.
- Barkhide and Thornveil turn pale while hit.
- The treasure chest is the plainest of the new objects.
- A sigil's tooltip in the Loom covers part of the bag. Reaction names can cover the hero.
- "Reduce flashing" was checked by tests, not by watching the running game.
- No person has played it, no sound was heard, no real device was used.

## 4. Test expectations that changed, and why

- `level-trims.test.ts`: the Forest no longer has cone trees, so the checks on its trunks and canopies went. A new check demands that sculpted cliffs have no hidden faces; the older checks now run on the Catacombs.
- `render-dispose.test.ts`: sculpted models keep one shared template per session, built before tracking starts. Everything a floor creates must still be released.
- `quality-presets.test.ts`: triangle limits added.

## 5. Script options added

`capture.mjs`: `--port`, `--dpr`, `--no-sheets`, prefixes in `--only`. `renderstats.mjs`: `--dist`, `--port`. `uimatrix.mjs`: `--port`. They let parts run side by side.
