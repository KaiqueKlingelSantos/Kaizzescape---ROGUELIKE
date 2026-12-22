# KAIZZESCAPE — World Art Direction

> World Evolution master prompt, Phase 2. Evolves the existing world; nothing here replaces a working system.
> - **Parents:** `docs/ART_BIBLE.md` (value bands, reserved roles and photosensitivity win over anything here) and `QA_WORLD_REPORT.md` (the audit and its IDs).
> - **Status:** proposal, waiting for the owner's go-ahead. Nothing in §5–§7 is implemented yet.

## 1. Identity: the Unwoven

The Unwoven is a prison folded out of discarded spells (`docs/GDD.md` §2). Each biome is **a memory the prison has stitched shut**: a forest, an ossuary, a fortress, an academy, a void. Each one is still recognizable, but frayed at the edges, where the prison's weave shows through. The look grows from three motifs that belong to this IP alone:

| Motif | What it looks like | What it does in play |
|---|---|---|
| **Threads** | Loose glowing strands in the biome accent: along seams, through cracks, trailing from props | Guide (the Guiding Thread, §6.2) and mark magic that can be used |
| **Seams** | Stitch lines where two pieces of the memory were sewn together: floor seams, wall seams, the rift seam that already exists | Show structure: region borders, secret walls, breakable things |
| **Knots** | Tight bundles of thread around something the prison holds on to | Mark points of interest: caches, shrines, challenges, the Warden's door |

The memory itself (moss, bone, masonry, shelves, shards) stays muted, in the art bible's low-value bands. The weave is what glows, inside the existing emissive caps. This keeps the art bible's hierarchy: **player > threats > player magic > enemies > environment**.

## 2. Pillars of the world

1. **Readable first.** Fights read in grayscale (art bible §1). No ambient effect may use a reserved role look (hostile rim, telegraph fill, arena warning, spawn portal, elite gold, pickups). Ambient effects stay below the magic band.
2. **Every room is a place.** A player who has seen the room before should know it again: shape, dressing and one landmark per room type or sub-zone.
3. **The weave guides; it does not shout.** Exits, secrets and rewards are shown by light and thread, never by arrows or UI clutter. Hints get stronger only when the player lingers.
4. **Alive, not busy.** Every living element is slow, low-contrast and away from the fight center. Movement in the combat area belongs to actors and spells.
5. **Paid for in advance.** Each phase that adds detail first removes at least as much cost as it adds (§7.1), and is measured with the same tour (`QA_WORLD_REPORT.md` §1).

## 3. Composition rules (isometric camera)

| Layer | Where | Content | Rules |
|---|---|---|---|
| **Background** | Below and beyond the plateau, in the fog | Large, simple silhouettes rising from the mist: trunks and roots (Forest), chains and bells (Catacombs), broken towers (Citadel), floating stacks (Ruins), drifting shards (Void) | Fog-blended, no collision, no shadows, one instanced draw per kind, inside the level triangle budget of `MOBILE_WORLD_OPTIMIZATION.md` §2 (this replaced an earlier "≤ 2 % of the visible triangles each" guideline, which the boundary's mass kinds exceed; measured in `WORLD_BOUNDARY_QA.md` §5). Darker than the play floor (boundary band, `VALUE_BANDS.environment.boundary`; the old void band ≤ 0.012 is retired by `WORLD_BOUNDARY_SYSTEM.md`). |
| **Midground — the frame** | The wall ring and a **decor band** 1–2 tiles inside the walls | Ring props (kept), plus band props: logs, root arches, stone circles, lantern posts, bone niches… | Outside door approaches (existing keepout), never on the fight center. Non-colliding unless they are obstacle tiles. Value band "props". |
| **Midground — the stage** | The room floor | Floor value patches, the flagstone path and plaza (kept), seams, sub-zone ground cover | Ground cover never taller than 0.35 m in the fight area, so actors' feet and telegraphs stay visible. |
| **Foreground** | Camera side | Nothing tall: camera-side walls stay low (kept). Depth comes from light: canopy-shadow drift, darker room edges, light pools. | Never covers an actor, a telegraph or a pickup. |

**Negative space:** at least 60 % of a fight room's floor stays free of props (ground cover excepted). Today it is 97 %, all of it plain floor. The goal is fewer flat tiles, not more objects.

**Silhouette rule:** each biome gets 3–4 ring silhouettes instead of one (for example, in the Forest: conifer, broad oak, dead snag, root arch). Placement is clustered with gaps, not one per wall tile.

## 4. Light and atmosphere

- **The key light stays global** (shadows on High and Ultra only, as now). Local light is **faked**:
  - additive ground "light pools" (a radial quad, one instanced draw per floor) under braziers, lanterns, mushroom clusters, open exits and points of interest;
  - emissive tops on the props that cast them.
- **Real point lights:** none are added. The pool of 4 stays reserved for combat FX.
- **What light marks, in order:**
  1. hazards (existing edges);
  2. open exits: a pool of light plus the door frame in the accent at the decor cap;
  3. the unexplored critical-path exit: the Guiding Thread;
  4. rewards and points of interest: knot glow;
  5. secrets: a cold draft of motes and a hairline thread in the crack. The hint grows only when the player stands within 4 m for 2 s.
- **Bloom:** no new emitter above the decor cap of 0.6 HDR. The magic band (≥ 1.2) stays reserved.
- **Fog:** the existing height fog carries the depth layers; per-biome values are unchanged unless a measured capture shows a problem.

## 5. Living world (ambient, presentation only)

| Element | Cost model | Rule |
|---|---|---|
| Canopy and cloud shadow drifting over the floor | A term in the floor shader, with no extra pass | Amplitude ≤ 12 % of floor luminance, period ≥ 6 s. Off when Reduce motion is on. |
| Vegetation bending away from the player | One player-position uniform in the existing wind shader | Grass and band props only; never changes collision. |
| Falling leaves, ash, dust or pages (per biome) | The existing particle system, near the camera | ≤ 24 live particles at High, scaled by `particles.density`. Never inside a telegraph. |
| Fireflies, motes, moths (per biome) | One instanced mesh animated in the vertex shader, with no CPU per frame | Up to 64 instances per floor. Clusters near walls and points of interest. They scatter when the player comes near (shader distance test). |
| Mist wisps in the void | A few large additive quads below the plateau, fogged | Below floor level only, so they can never cover the stage. |
| Small creatures (birds lifting off, rats, crows) | Instanced, presentation only, take-off animation | Flee on approach; never targetable, never block, never in a sealed fight. |
| Water, flame flicker | Shader (normal-free ripple, flicker in emissive) | Flicker ≤ 3 Hz and ≤ ± 15 % (art bible §11 photosensitivity). |

Everything in this table follows `Reduce flashing` and `Reduce motion`, and is cut first on Low (`MOBILE_WORLD_OPTIMIZATION.md` §3).

## 6. Pilot map: the Forgotten Forest

### 6.1 Why the Forest

- Every run starts there, so it makes the first impression, the store screenshots and the trailer's opening.
- It has the richest kit today: wind, grass, mushrooms, roots, Thornveil's arena changes and the Lantern Stag.
- Its lore asks for life ("a forest that remembers every traveler it swallowed").
- It is the vertical-slice arena biome. Its combat is the most tested: `stress forest 60` and `thornveil phase 3` in the bench.

The other biomes stay exactly as they are until the pilot is measured and approved (Phase 8 expands one biome at a time).

### 6.2 Pilot plan, by phase, with acceptance criteria

Every item is measured with `npm run world:baseline` and `node e2e/worldtour.mjs` against `QA_WORLD_REPORT.md` §3, plus the standard gates (`typecheck`, `test`, `bench`, `build` + `e2e`, `renderstats --check`).

**Phase 3a — Pay first (performance groundwork; P1-3, P1-4)**
- The level's instanced meshes are split into per-region chunks, so frustum culling works.
- The floor draws its top faces only.
- Pebbles and ring props lose hidden faces and segments.
- *Accept:*
  - triangles drawn in a Forest combat room ≤ 50 % of the baseline (181,654 at Medium, seed 8919);
  - draw calls stay ≤ 75 % of each preset's ceiling;
  - the per-floor soak shows no growth;
  - the image is unchanged in side-by-side captures, except for culled off-screen geometry;
  - `LevelView` CPU build time is no worse than the baseline + 10 %.
- *As built (2026-12-16, Done; measurements in `QA_WORLD_REPORT.md` §7.1):*
  - The meshes are **not split**: splitting adds one draw call per visible chunk and kind (about +30 per view). Each static mesh keeps one draw call, and a chunk culler packs the visible chunks to the front of its buffers (`MOBILE_WORLD_OPTIMIZATION.md` §3.1).
  - The floor keeps its top **and its two camera-side edges**: the slabs have a 0–4 cm height jitter, and with the top alone those small ledges would show slivers of the dark ground below.
  - Pebbles and the other biomes' ring props keep their shapes. They are culled; reshaping them would change the image. Trunks, canopies and grass lost only faces that are never visible.

**Phase 3b — Shape the rooms (P1-1, P1-2; procedural change, see `PROCEDURAL_GENERATION.md` §4)**
- Forest fight rooms draw a shape mask from a Forest table: glade (notched corners), grove (lines of trunk pillars), ridge (a root ridge with two gaps), hollow (alcoves).
- The shape comes from a new seed stream, so every other stream is unchanged. The other biomes keep rectangles, so their layouts stay identical.
- *Accept:*
  - a 10,000-seed batch passes every invariant;
  - generation p99 < 50 ms;
  - fight rooms keep ≥ 6 spawn points and door clearance;
  - open share in fight rooms is 80–92 %;
  - `stress forest 60` and `thornveil phase 3` stay within 10 % of the baseline;
  - the owner reviews a capture sheet of every shape.
- *As built (2026-12-16; measurements in `QA_WORLD_REPORT.md` §7.2, generation details in `PROCEDURAL_GENERATION.md` §4):*
  - The stage runs **after** validation, with one seed stream per room, so the Forest's graph, rooms, rewards and wave enemies are those of the unshaped floor and the other biomes are byte-identical (golden digests).
  - The ridge is 2 tiles thick and may run along either axis; the door rule is a 5-tile approach strip, not a disc.
  - Dressing: grove pillars are old trunk stubs with a flared foot and a moss crown (`level.shapePillars`); ridge tiles are roots laid along the ridge, some mossy (`level.shapeRoots`). One draw call each; tokens in `ENVIRONMENT.shapeProps`.
  - Criteria: batch, p99, spawn points, door clearance and open share **met**; `stress forest 60` and `thornveil phase 3` **met** (within noise; in-process A/B of the shaped stress room +2 % to +5 %). The owner's review of the capture sheet (`docs/world/captures/w3b-shapes/sheet-shapes.jpg`) is **pending**.

**Phase 3c — Depth and sub-zones (P2-1, P2-2, P2-4)**
- Background trunks and roots rising from the mist.
- Ring silhouettes go from one kind to four, clustered with gaps.
- The decor band gets logs, root arches over doorways, stone circles and lantern posts.
- Each non-boss room draws one of four sub-zones: Mossy Glade, Root Hollow, Lantern Grove, Bramble Edge. A sub-zone sets ground cover, a floor tint patch and one landmark.
- Treasure, event and shop rooms get their own dressing.
- *Accept:*
  - each of the 4 sub-zones and 3 special rooms is recognizable on a capture sheet, judged by the owner;
  - ≥ 60 % of fight-room floor free of props;
  - the grayscale sheet still separates player, threats and pickups;
  - triangles drawn stay ≤ the baseline (paid by 3a).

**Phase 4 — Living ambience (P2-6, P2-7)**
- Canopy shadow, grass that yields to the player, falling leaves, firefly clusters that scatter on approach, mist wisps, birds lifting off at the room edge (§5).
- A synthesized Forest ambience bed: wind through leaves, creaks, distant calls (`audio-systems-designer`, original synthesis, no samples).
- *Accept:*
  - zero CPU per frame for instanced ambient life (shader-driven);
  - particles within the §5 caps;
  - Reduce motion and Reduce flashing turn each element off or make it steady;
  - an ambience voice budget of 4;
  - music and SFX mix unchanged in a loudness check.

**Phase 5 — Points of interest (P1-5, P1-6; see `LEVEL_DESIGN.md`)**
- Lit exits and the Guiding Thread.
- Secret-wall hints (draft, thread, a faint whistle).
- Thread caches behind bramble that spells can burn or cut.
- One new optional challenge: the Lantern Circle.
- *Accept:*
  - every point of interest has a function and a risk-to-reward row in `LEVEL_DESIGN.md`;
  - economy deltas measured (gold and items per floor ± 10 % of the baseline unless approved);
  - caches never on the critical path in a sealed fight;
  - E2E: a cache opens and pays out; the thread points to an unvisited exit.

**Phase 6 — Light pools and environment VFX (P2-5)**
- Instanced light pools; knot glow; door-frame states (sealed, open, unexplored).
- *Accept:*
  - one extra draw call per floor for pools;
  - no new emitter above 0.6 HDR;
  - grayscale and color-vision-deficiency sheets pass (art bible §1).

**Phase 7 — Low-power profile (P1-7; see `MOBILE_WORLD_OPTIMIZATION.md`)**
- A startup probe and a frame-time governor; a Low profile that turns off ambient life first.
- *Accept:* the governor holds its target in a SwiftShader test harness. Real-device numbers are reported only when measured on a device.

### 6.3 What does not change

- Enemy stats, encounter budgets, waves, boss rules, the damage pipeline, input and camera.
- The other biomes' layouts.
- The generator's existing streams, invariants and tests.

## 7. Production rules for every phase

1. **Measure before and after** with the same seed, tour and tools. Any target not measured is reported as "not measured", never as met.
2. **Procedural changes** add a stream or a stage, keep every existing invariant, and land with batch tests before any visual work that depends on them.
3. **No assets without a recorded origin.** Environment geometry, textures and sound stay generated in code unless the owner approves an asset. Its license goes in `docs/ASSET_LICENSES.md` and `ENVIRONMENTAL_ASSETS.md`.
4. **No copying.** No layout, prop, palette or effect from another game; the references in the master prompt are a quality bar only.
5. **One biome at a time.** Phase 8 repeats §6.2 for the next biome after the owner approves the pilot.
