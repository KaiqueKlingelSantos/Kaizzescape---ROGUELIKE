# Implementation Roadmap

| Step | Content | Status |
|---|---|---|
| 1 | Audit, art direction, before captures | Done |
| 2 | Slice: Forest, Hearth, objects, three enemies, Thornveil, effects, HUD, menu, Loom, hero select | Implemented; the owner asked for step 3 after seeing it |
| 3 | Catacombs: kit, eleven focal pieces, Black Water, three objects, four enemies, Morvane and the Wax Twins | Implemented, awaiting the owner's review |
| 3b | Hearth: seven seam gates, plaza inlay, furniture (`HUB_REDESIGN.md`) | Implemented, awaiting the owner's review |
| 4 | Rest of the Forest roster, second and third variations per room type | Not started |
| 5a | Citadel: kit, nine focal pieces, cut-stone paving, Bloodfont, blood maze, three objects, five enemies, Lady Hemora | Implemented, awaiting the owner's review |
| 5b | Ruins: kit, eleven focal pieces, inlaid marble, Unstable Glyph, walking shelves, three objects, five enemies, the Archivist | Implemented, awaiting the owner's review |
| 5c | Void: kit, eleven focal pieces, shattered floor over a sky, Null Rift and chasm, three objects, four enemies, the Unraveler | Implemented, awaiting the owner's review |
| 5d | Prison Heart: kit, four focal pieces, woven floor, the arena's reel, throne, closing hand, the Hollow Crown and Mantle | Implemented, awaiting the owner's review |
| 5e | Health, mana and boss bars with the hero's medallion | Implemented, awaiting the owner's review |
| 5f | The five other boss arenas: a great figure set into each floor | Implemented, awaiting the owner's review |
| 6 | Remaining screens: shop, map, results, settings | Restyled by shared styles only |
| 7 | Measurement on a real GPU and a Steam Deck | Blocked: needs the hardware |

A step is done when its captures were looked at, its budgets hold (`RENDER_BUDGET.md`) and every check in `VISUAL_QA.md` passes.

## What the boss arenas added

- **Files:** `render/arenaFloors.ts` (six figures as shader code, the Prison Heart's reel moved there unchanged), `SurfaceLook.dais` in `data/surfaces.ts` (figure, radius, two tones, light), `tests/arena-floors.test.ts`, `e2e/arena-capture.mjs` (each boss in its arena, phase by phase).
- **Cost:** no draw call, no triangle, no texture. It is work per pixel inside the ground's own program, one program per biome as before; the Hearth's has none of it.
- **Unchanged:** room layouts, collision, boss rules, hazards, saves.
- **Follow-up:** the arenas' walls and obstacles are still the biome's ordinary ones.

## What the Prison Heart added

- **Files:** `render/kits/prisonKit.ts` (walls, cliffs, spools, gears, obstacles, door, the closing hand, the throne, the machines beyond), `prisonLandmarks.ts`; `render/creatures/prison.ts` (both halves of the Sovereign); the `woven` paving and the reel (`SurfaceLook.dais`) in `render/surfaceShader.ts`; `LandmarkSpec.second` in `render/landmarks.ts`.
- **Reusable:** `dais` is data; the other boss arenas use it now.
- **Removed:** the primitive Crown, Mantle, throne and thread walls.
- **Follow-up:** every biome now has a kit, so the older primitive builders in `render/level.ts` (`buildPillars`, `buildSpires`, `buildShards`, `buildSpools`, `buildShelves` and the box versions of the raised walls) are never used. Remove them in a commit of their own.
- **Unchanged:** room layouts, collision, the throne's height and place, the reel, the closing rings and their timing, boss rules, saves. Your Echo keeps the hero's approved model.

## What the Void added

- **Files:** `render/kits/voidKit.ts`, `voidLandmarks.ts`, `voidRift.ts` (the hole and its rim, from the tiles alone); `render/creatures/void.ts`, `voidBoss.ts`, `drift.ts` (pieces that bob out of step); the `shattered` paving and the abyss in `render/surfaceShader.ts`; the Null Rift's sky in `render/blackWater.ts`.
- **New in play:** the three objects of `docs/world/DESTRUCTIBLE_OBJECTS.md` §1.4. The Collapsing Knot is a new kind of dangerous object (`PropCollapse`): it pulls, then bursts.
- **Removed:** the primitive shards, obstacles and creature models they replace. Per-tile squares for the hazard and the chasm remain only for a biome without a kit of its own.
- **Unchanged:** room layouts, collision of the rooms, hazards' tiles and damage, the chasm's timing, enemy and boss rules, saves.

## What the Ruins added

- **Files:** `render/kits/ruinsKit.ts`, `ruinsLandmarks.ts`, `render/creatures/ruins.ts`, `ruinsBoss.ts`; the `inlaid` paving in `render/surfaceShader.ts`; the Unstable Glyph in `render/blackWater.ts`.
- **New in play:** the three objects of `docs/world/DESTRUCTIBLE_OBJECTS.md` §1.3. The prism is a new kind of dangerous object (`PropSplit`), with safe gaps between its rays.
- **Removed:** the primitive shelves, columns, crystals and creature models they replace.
- **Unchanged:** room layouts, collision of the rooms, hazards' damage, what reflects a beam, enemy and boss rules, saves.

## What the Citadel added

- **Files:** `render/kits/citadelKit.ts`, `render/creatures/citadel.ts`, `citadelBoss.ts`; the `laid` option of `data/surfaces.ts`; the Bloodfont in `render/blackWater.ts`.
- **New in play:** the three objects of `docs/world/DESTRUCTIBLE_OBJECTS.md` §1.2, with their rewards and break sounds.
- **Removed:** the primitive towers, braziers, maze pillars and creature models they replace.
- **Unchanged:** room layouts, collision of the rooms, hazards' damage, enemy and boss rules, saves.

## What the Catacombs added

- **Files:** `render/kits/catacombKit.ts`, `render/blackWater.ts`, `render/creatures/catacombs.ts`, `catacombBosses.ts`, `anatomy.ts` (helpers shared with the Forest's creatures). `LevelKit.square` keeps tombs on the grid.
- **Removed:** the primitive crypt columns, tomb walls and object models they replace.
- **Unchanged:** room shapes, collision, hazards' damage, rewards, enemy and boss rules, saves.

## What the slice added

- **Systems:** `render/sculpt.ts` (forms and paint), `surfaceShader.ts` and `groundMap.ts` (ground, grain, light pools, shade), `landmarks.ts`, `lightShafts.ts`, `kits/`, `creatures/`, `interactables.ts`, `bramble.ts`, `fxMaterials.ts`, `programPins.ts`, `ui/weave.ts`.
- **Tools:** `tools/gallery.mjs` (one model alone), `tools/scene.mjs` (rooms without the simulation).
- **Behavior the player will notice:** gold, minimap, relics and key hints fade while a room is locked; bag filters moved under the bag; the rarity letter left the HUD slots.
- **Saves and settings:** no format change.
