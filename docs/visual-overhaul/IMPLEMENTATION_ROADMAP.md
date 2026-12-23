# Implementation Roadmap

| Step | Content | Status |
|---|---|---|
| 1 | Audit, art direction, before captures | Done |
| 2 | Slice: Forest, Hearth, objects, three enemies, Thornveil, effects, HUD, menu, Loom, hero select | Implemented, awaiting the owner's review |
| 3 | Catacombs: kit, focal pieces, four enemies, Morvane and the Wax Twins | Not started; needs approval of step 2 |
| 4 | Rest of the Forest roster, second and third variations per room type | Not started |
| 5 | Citadel, Ruins, Void, Prison Heart, in that order | Not started |
| 6 | Remaining screens: shop, map, results, settings | Restyled by shared styles only |
| 7 | Measurement on a real GPU and a Steam Deck | Blocked: needs the hardware |

A step is done when its captures were looked at, its budgets hold (`RENDER_BUDGET.md`) and every check in `VISUAL_QA.md` passes.

## What the slice added

- **Systems:** `render/sculpt.ts` (forms and paint), `surfaceShader.ts` and `groundMap.ts` (ground, grain, light pools, shade), `landmarks.ts`, `lightShafts.ts`, `kits/`, `creatures/`, `interactables.ts`, `bramble.ts`, `fxMaterials.ts`, `programPins.ts`, `ui/weave.ts`.
- **Tools:** `tools/gallery.mjs` (one model alone), `tools/scene.mjs` (rooms without the simulation).
- **Behavior the player will notice:** gold, minimap, relics and key hints fade while a room is locked; bag filters moved under the bag; the rarity letter left the HUD slots.
- **Saves and settings:** no format change.
