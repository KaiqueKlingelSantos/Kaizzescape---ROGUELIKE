# KAIZZESCAPE — Performance Report

> Target: 60 FPS (16.6 ms per frame) on mid-range PCs and Steam Deck. This report separates what was **measured** from what **still needs measuring on real hardware**.

## 1. Environment caveat (read first)

All numbers below were measured in a headless Linux cloud container (Node v22.23.5, shared vCPU). The browser in this container renders WebGL with **SwiftShader, a CPU software rasterizer**. In-browser frame rates here (about 10 FPS during E2E) measure SwiftShader, not the game, and **must not be read as the game's FPS**. GPU frame time, real-hardware FPS and Steam Deck performance are **Not measured yet** (§5).

## 2. Simulation CPU cost (measured, `npm run bench`)

`tests/perf.bench.test.ts` runs the real simulation headless (no rendering) and fails if it exceeds its budget: average sim tick < 4 ms, so at least 12 ms per frame is left for rendering.

| Scenario | avg | p50 | p99 | max | Notes |
|---|---|---|---|---|---|
| Stress: 60 immortal enemies of 6 archetypes + room waves (peak 106 enemies), player casting continuously | 0.15 ms | 0.11 ms | 0.5–1.1 ms | 4.6–7.8 ms | 1,800 ticks (30 s); max = one-off JIT/GC outlier |
| Projectile saturation: 1,500 live projectiles (both teams, bouncing) | 0.28–0.31 ms | 0.21–0.29 ms | 0.6–1.5 ms | 3.8–4.3 ms | 600 ticks |
| `compileLoom`, 10 random slots | 7–9 µs | – | – | – | 2,000 compiles |
| `generateFloor` | 3.6–4.9 ms | – | 13–27 ms | 13–27 ms | 40 seeds, includes validation retries |

Headless soak (`bun scripts/soak.ts 10`): the autopilot plays 10 full floors (mortal mode; 4 victories, 6 defeats). Throughput was **73,281 ticks/s, about 0.014 ms per 16.7 ms tick**, with peak projectiles 18–38 in normal play.

Ranges show variation over several runs on the shared container.

## 3. Garbage collection in combat (measured; gate not fully met)

Quality gate: *zero GC allocations per frame in combat*. Measured by counting V8 GC events during the 30 s stress scenario, and profiled with V8's sampling heap profiler (`npm run probe:alloc`).

| Build | Minor GCs in 30 s of stress | GC time | Sampled allocation |
|---|---|---|---|
| Before the allocation pass | 35–36 | 7.8–9.5 ms | ~260 MB |
| After (current) | 5–6 | 2.0–5.8 ms | ~26–31 MB |

Fixes applied, each verified by the profiler:
- **Spatial hash key** was outside V8's small-integer range, so every insert or query boxed a HeapNumber. It now stays below 2^30.
- **Bucket and query arrays** were cleared with `length = 0`, which drops V8's backing store, so the next `push` reallocated it. Replaced with count-based `QueryBuffer`.
- **Movement:** one closure per `moveActor` call was replaced with predicates bound once on `TileMap`.
- **Enemy AI:**
  - per-tick Map iteration with destructuring removed: cooldowns are now ready-at times;
  - attack-choice arrays replaced with count-indexed scratch buffers;
  - separation query no longer allocates;
  - array destructuring and an `every` closure removed from locomotion.
- **Flow field:** neighbour destructuring replaced with indexed access.
- **Math:** `Math.hypot` was replaced with `Math.sqrt(x*x+y*y)` in sim hot paths, because the builtin wasn't inlined and boxed its result.
- **Projectiles:** spawn reuses the pooled `hitIds` array and a constant defaults template. Homing no longer builds a `Set` per retarget.

**2026-12-31 (PRF-4).** The same fight had crept back to 50 MB; it is 27 MB now and 17 MB once warm. Enemies' movement hands over bodies instead of loose fractions (V8 boxes a fraction passed to a function it does not inline), and array iterators left the per-tick loops: two of them made V8 compile and discard the root-patch checks over and over. Details and how to measure: `docs/quality-audit/TECNICA.md`.

**2027-01-01 (KZS-106).** The common enemies' rules had brought it back to 48 MB; 32 MB now. Numbers that take fractions are declared per shape before the first fight (`src/core/fractions.ts`), the probe waits for V8's compiler as the game does, and `npm run bench` fails above 40 MB.

**Status: Partial.** About 1 minor GC every 5 s in a 106-enemy worst case, each well under 1–2 ms. That doesn't threaten the 16.6 ms frame, but it is not zero. The remaining allocations are in enemy locomotion and update (likely HeapNumber boxing on generalized fields) and event payload objects (hits, kills). Next step: the presentation layer (three.js, DOM HUD) has not been allocation-profiled; profile it with Chrome DevTools on real hardware.

## 4. Built-in safety limits (data-driven, `src/data/balance.ts`)

- Global projectile cap: 1,800, from a pre-allocated pool.
- Damage numbers: capped on screen and merged, and can be disabled in settings.
- Particle systems: fixed-size pools per emitter type.
- Audio: voice limits and per-sound cooldowns.
- Bloom is optional; there are four quality presets (Low, Medium, High, Ultra, since Phase 8) and a resolution scale.
- Draw calls per frame have a ceiling per preset (`DRAW_BUDGET` in `src/data/quality.ts`), enforced by `node e2e/renderstats.mjs --check` (Phase 8, §7.16).

## 5. Not measured yet (requires real hardware)

| Item | How to measure | Status |
|---|---|---|
| GPU frame time and FPS at 1080p / 1440p / 4K, per preset | Chrome DevTools Performance + the `?debug=1&perf=1` overlay (FPS, p99, max, draw calls vs ceiling; §7.16) on a discrete GPU and on an integrated GPU | Not started (the overlay exists and is verified in the container; only the hardware run is missing) |
| Steam Deck (1280×800, ~15 W) | Desktop wrapper on device; target 60 FPS on the Low/Medium preset | Not started |
| Draw calls and overdraw in boss phase 3 | Spector.js capture | Not started |
| HUD/DOM layout cost during combat | DevTools rendering panel (layout/paint flashing) | Not started |
| Memory over a 30-minute session | DevTools memory timeline (heap must stay flat) | Partial: `node e2e/soak.mjs` (10 runs, 60 floors) shows no GPU resource growth and a heap plateau at about 21 MB in the container (§7.16); a real-hardware session is still not started |
| Load time from launch to menu | Production build on HDD/SSD | Not started |

## 6. Bundle

**2027-01-01** (`npx vite build`, then `du -sm dist/*`): 53 MB in all. Models 25 MB (each hero's file is fetched when that hero is needed), chapter pictures 19 MB (fetched as the book opens), code and styles 6 MB with fonts (the main chunk is 3,076 kB, 982 kB gzip), icons, portraits and the rest 3 MB. The lines below are the history.

`vite build` (Phase 8): JS 1,195 kB (330 kB gzip), CSS 44 kB, plus fonts (woff/woff2 subsets); total `dist/` about 2.1 MB. No external model, texture or audio files. (At the first milestone build: JS 857 kB, 235 kB gzip, `dist/` 1.7 MB; the growth is the content expansion C1–C8.)

Character step K5 (authored Kaizz): the main chunk is 1,275.72 kB (357.91 kB gzip). The glTF parser is a separate lazy chunk, `heroAssetParse`, 45.32 kB (13.28 kB gzip), fetched only when a hero file is first parsed; before that split the main chunk measured 1,317.95 kB. The model file `models/heroes/kaizz.glb` (1,205,696 bytes) and the portrait `portraits/kaizz.png` (157,061 bytes) are the first model and image files in `dist/`, now about 3.5 MB in total.

## 7. Visual mastering pass: measurements per phase

Every phase of the visual pass (`docs/prompts/VISUAL_MASTERING_PROMPT.md`) re-runs `npm run bench` on the same container. The simulation budget must hold: average under 4 ms per tick, and GC pauses no worse than before. Render-side cost can only be judged on real hardware (§5); SwiftShader numbers are not reported as FPS.

| Phase | Stress avg / p99 | GCs in 30 s stress | 1,500 projectiles avg / p99 | Render-side change | Notes |
|---|---|---|---|---|---|
| 0: audit and capture | 0.19 / 0.40 ms | 5 (2.4 ms total) | 0.35 / 0.95 ms | none | Capture stage is debug-only; in normal builds it adds one null check per fixed step |
| 1: art bible and tokens | 0.17 / 0.44 ms | 5 (2.1 ms total) | 0.28 / 1.08 ms | none (token lookups replace constants; `pulse()` is one `Math.sin` per pulse per frame, as before) | Simulation untouched; run-to-run variance in this container is about ±20% |
| 2: lighting, fog, post | 0.18 / 0.47 ms | 5 (2.1 ms total) | 0.25 / 0.84 ms | +1 directional light (rim) in the lit pass; +2 draw calls (terrain plane, cliff skirts); final pass replaces OutputPass (same pass count) and adds a few ALU ops per pixel; on Medium the particle cap fell from 6,000 to 4,500 | Simulation untouched |
| 3: materials and shaders | 0.17 / 0.41 ms | 5 (2.3 ms total) | 0.27 / 0.63 ms | Actor pixels run a ramp, rim, status band and dissolve test (a few ALU ops; one shared program). Environment adds 1 instanced decal draw and per-vertex wind on grass and canopies. Doors gained a frame mesh (+1 call per room with doors) and hazards an edge mesh (+1 call). The prewarm now builds the right variants: programs stay constant during play (KZS-031) | Simulation untouched. Floor change frees materials and the decal atlas (KZS-032) |

### 7.1 Render workload per preset (Phase 2, `node e2e/renderstats.mjs`)

These are counts of submitted GPU work for one frame, over every pass (shadow, scene, bloom, final), at 1280×720 CSS pixels and DPR 2. They do not depend on the GPU, so they are valid under SwiftShader. They are not frame times. Real-hardware FPS remains **not measured** (§5).

| Preset | Scene | Draw calls | Triangles | Particle vertices | Shader programs | Pixel ratio |
|---|---|---|---|---|---|---|
| Low | empty combat room | 28 | 151,547 | 2,500 | 23 | 1.125 |
| Low | 10 enemies + twin multishot | 182 | 157,719 | 2,500 | 25 | 1.125 |
| Low | boss phase 3 | 68 | 163,131 | 2,500 | 26 | 1.125 |
| Medium | empty combat room | 41 | 151,560 | 4,500 | 23 | 1.5 |
| Medium | 10 enemies + twin multishot | 195 | 157,732 | 4,500 | 25 | 1.5 |
| Medium | boss phase 3 | 81 | 163,144 | 4,500 | 26 | 1.5 |
| High | empty combat room | 58 | 167,702 | 6,000 | 42 | 2 |
| High | 10 enemies + twin multishot | 283 | 175,768 | 6,000 | 44 | 2 |
| High | boss phase 3 | 112 | 179,666 | 6,000 | 45 | 2 |

Findings that feed Phase 8:
- **Actors and projectiles are not instanced.** The 10-enemy scene adds about 150 draw calls. Instancing projectiles and enemy parts is the largest available win.
  - *Correction (Phase 3):* projectiles are already instanced (`InstancedPool`, one call per visual pool). The growth comes from the enemy models: 5–15 meshes each, most with an outline shell, so 10–30 calls per enemy (KZS-027).
- **The particle buffer is always drawn whole.** The vertex count equals the preset cap even when few particles are alive. A draw range over the live particles would cut vertex work.
- **Shadows (High) roughly double the shader programs** because of the depth materials. Draw calls grow by about 45%.

### 7.2 Render workload per preset (Phase 3, `node e2e/renderstats.mjs`)

Same scenes and conditions as §7.1.

| Preset | Scene | Draw calls | Triangles | Particle vertices | Shader programs | Pixel ratio |
|---|---|---|---|---|---|---|
| Low | empty combat room | 29 | 152,729 | 2,500 | 33 | 1.125 |
| Low | 10 enemies + twin multishot | 173 | 158,793 | 2,500 | 33 | 1.125 |
| Low | boss phase 3 | 71 | 165,957 | 2,500 | 33 | 1.125 |
| Medium | empty combat room | 42 | 152,742 | 4,500 | 33 | 1.5 |
| Medium | 10 enemies + twin multishot | 186 | 158,806 | 4,500 | 33 | 1.5 |
| Medium | boss phase 3 | 84 | 165,970 | 4,500 | 33 | 1.5 |
| High | empty combat room | 59 | 168,884 | 6,000 | 57 | 2 |
| High | 10 enemies + twin multishot | 274 | 176,842 | 6,000 | 57 | 2 |
| High | boss phase 3 | 115 | 182,492 | 6,000 | 57 | 2 |

Reading:
- **Programs are now constant during play.** In Phase 2 the count grew by 2 when the fight started and by 3 at the boss, which meant a compile on first use in combat. Now every program is built during the floor transition. More programs exist up front (33 against 23–26), because enemy and FX variants are compiled before they appear. They are not extra per-frame work.
- **Draw calls rose by 1 in the empty room** (the decal batch), against Phase 2. The busy scenes moved by −9 and +3. That is inside this script's noise: transient FX meshes (rings, flashes, beams) cost one call each, and their lifetime runs on wall-clock render time, so their count at the sample frame varies between runs. The actor shader itself adds no calls.
- **Triangles rose by about 1,200** (decals, door frames, hazard edges).
- **Frame time is not measured** (SwiftShader; see §5).
- *Correction (Phase 4):* re-measuring the Phase 3 commit (74b3538) with the same script gives **48** programs on High, not 57. Draw calls and triangles match this table exactly, and Low and Medium still give 33. The 57 above came from a run that this commit does not reproduce. Use 48 as the Phase 3 baseline for High.
- **Verify with `node e2e/renderstats.mjs`:** the program count must be the same in the empty room, the 10-enemy fight and boss phase 3. Use `__kzs.renderStats().programKeys` with `__kzs.programOwners(hash)` to find which object brings a new program.

### 7.3 Render workload per preset (Phase 4, `node e2e/renderstats.mjs`)

Same scenes and conditions as §7.1.

| Preset | Scene | Draw calls | Triangles | Particle vertices | Shader programs | Pixel ratio |
|---|---|---|---|---|---|---|
| Low | empty combat room | 31 | 178,545 | 2,500 | 34 | 1.125 |
| Low | 10 enemies + twin multishot | 183 | 185,093 | 2,500 | 34 | 1.125 |
| Low | boss phase 3 | 73 | 191,773 | 2,500 | 34 | 1.125 |
| Medium | empty combat room | 44 | 178,558 | 4,500 | 34 | 1.5 |
| Medium | 10 enemies + twin multishot | 196 | 185,106 | 4,500 | 34 | 1.5 |
| Medium | boss phase 3 | 86 | 191,786 | 4,500 | 34 | 1.5 |
| High | empty combat room | 61 | 194,700 | 6,000 | 49 | 2 |
| High | 10 enemies + twin multishot | 291 | 203,596 | 6,000 | 49 | 2 |
| High | boss phase 3 | 117 | 208,308 | 6,000 | 49 | 2 |

Reading (against the Phase 3 commit re-measured in the same session: Low 29/173/71 and High 59/274/115 draw calls; 33 and 48 programs):
- **The composition layer costs +2 draw calls** on every preset: one instanced batch for the flagstones and one for the pebbles. A floor averages about 415 stones and 563 pebbles over 40 seeds. The boss room has neither.
- **Triangles rose by about 26,000.** The pebbles are dodecahedra and the stones are boxes, all instanced. On Low the empty room went from 152,729 to 178,545.
- **Busy scenes: +10 draw calls on Low and Medium, +17 on High.** The new silhouette parts (mask, blade edges, scarf, antlers, collar, wing edges, tail) add meshes, and some carry outline shells; parts thinner than 0.05 m skip the shell. This is KZS-027 (per-enemy draw calls), planned for Phase 8.
- **+1 shader program on every preset**, constant across all scenes. A key diff against the Phase 3 commit shows it is one more variant of the actor shader (`kzs-actor-1`), brought by the new silhouette materials. The floor prewarm compiles it; it is not compiled on first use.
- **Load-time cost:** `planComposition` runs once per floor load: avg 1.04 ms, max 1.84 ms over 40 seeds (Node 22, this container). Per frame, the procedural animation writes into module-level scratch objects and allocates nothing per actor.
- **Frame time is not measured** (SwiftShader; see §5).

### 7.4 Render workload per preset (Phase 5, `node e2e/renderstats.mjs`)

Same scenes and conditions as §7.1. The numbers are identical to §7.3 on every preset and scene: draw calls, triangles, particle vertices and shader programs.

Reading:
- **Spell VFX cost nothing in draw calls or programs.** Cast flares, trails, impacts, residue and the ten reaction shapes all write into the existing particle ring buffers (one draw per buffer). The per-element motion modes run in the CPU particle update, not in new shaders.
- **Particle budgets are capped by data** (token `VFX`, art bible §8.1): cast ≤ 8, impact ≤ 24, crit star ≤ 12 extra, residue ≤ 4, reaction ≤ 60 per event at density 1. Residue is rate-limited by a token bucket, so a bullet storm can't evict reaction particles from the ring. `tests/spell-vfx.test.ts` checks all of these.
- **Simulation:** the `hit` event carries three more fields (second element, resist multiplier, source position). `npm run bench` is within budget (stress p99 0.28–0.90 ms, 1,500 projectiles p99 0.59–0.68 ms).
- **Frame time is not measured** (SwiftShader; see §5).

### 7.5 Content expansion C2 (loot) — re-measured

`node e2e/renderstats.mjs` on the C2 build: identical to §7.4 on every preset and scene (draw calls 31/44/61 in the empty room, 183/196/291 with 10 enemies and multishot, 73/86/117 at boss phase 3; programs 34/34/49, constant across scenes). The Fusion Loom prop is part of the shader prewarm samples, so it adds no program on first sight. `npm run bench`: stress 60 enemies p99 0.54 ms, 1,500 projectiles p99 0.76 ms.

### 7.6 Content expansion C3 (heroes) — re-measured

`node e2e/renderstats.mjs` on the C3 build (Kaizz, seed 8919):

| Preset | Empty room | 10 enemies + multishot | Boss phase 3 | Programs |
|---|---|---|---|---|
| Low | 42 | 196 | 84 | 35 |
| Medium | 55 | 209 | 97 | 35 |
| High | 83 | 315 | 139 | 50 |

- **Draw calls: +11 against §7.5 in every scene and preset (+22 on High, where the shadow pass draws the hero again).** The cause is the redesigned Kaizz: 23 meshes, against 13 for the old hooded robe. The first build had 45 meshes (+26 draws). `mergeStatic` in `render/heroes.ts` merges static pieces per material and shadow flag, inside the body and inside every group, which brings the six heroes to 11–23 meshes. A unit test holds every hero at 26 meshes or fewer.
- **Programs: 35/35/50, +1, constant across scenes.** The new program is the instanced basic material of the trait view (threads, links, stars). Those meshes start visible so the floor's shader prewarm compiles them, and are hidden while empty.
- Triangles changed by under 1%.
- `npm run bench`: stress 60 enemies p99 0.35 ms, 1,500 projectiles p99 1.17 ms. The trait hooks cost one comparison for heroes they do not apply to. The dash contact test reuses a query buffer, so there is no per-tick allocation.

### 7.7 Content expansion C4 (Abyssal Catacombs) — re-measured

`node e2e/renderstats.mjs` on the C4 build (Kaizz, seed 8919). The Forest scenes are the same as in §7.1. The Catacombs run uses `--biome biome.abyssal_catacombs`: its busy scene holds ten catacomb enemies (crawlers, halves, lamplighters, carillons, thieves) and its boss scene is Morvane in phase 3.

| Preset | Forest: empty / 10 enemies / boss p3 | Catacombs: empty / 10 enemies / boss p3 | Programs (Forest / Catacombs) |
|---|---|---|---|
| Low | 42 / 110 / 62 | 43 / 141 / 81 | 36 / 35 |
| Medium | 55 / 123 / 75 | 56 / 154 / 94 | 36 / 35 |
| High | 83 / 178 / 108 | 84 / 227 / 144 | 51 / 50 |

- **Enemy models are now merged (KZS-027, first part).** `render/meshMerge.ts` holds `mergeStatic` (moved out of `render/heroes.ts`, unchanged) and a new `mergeStaticOutlined` for enemies. Static pieces merge per material inside the body and every group. Their inverted-hull shells are baked, piece by piece, into one outline mesh per group, so the outline looks the same as before. Animated parts keep their own child shell.
  - The Vertebra Crawler went from 52 meshes to 4, Morvane from 36 to 15, Thornveil from 34 to 12.
  - A unit test holds every enemy at 12 meshes or fewer and every boss at 16 or fewer.
  - Building one merged enemy model takes 0.2–0.9 ms in Node (50 builds per model). The build cost before the merge was not measured, so the spawn-time cost of the merge itself is not known yet.
- **Effect on the busy scenes.** Before the merge, the same build gave 196/209/315 draw calls in the Forest and 329/342/536 in the Catacombs. The merge brings the Forest 10-enemy scene 86 draws below the C3 baseline (§7.6) on Low and 137 below on High.
- **The Catacombs cost more than the Forest:** +31 draws on Low and +49 on High with ten enemies. The lamplighter and the bosses keep more animated parts (lantern, bell, clapper, candle flames), and each animated part is a mesh with its own shell.
- **Programs.** The Forest has 36/36/51 (+1 against §7.6) because of the hostile beam core material, which the prewarm now compiles. The Catacombs have 35/35/50: their kit has no instanced grass and no wind, which saves one program and adds none.
- **Triangles.** The Catacombs empty room has 230,685 triangles against 179,813 in the Forest. The pillar ring and the bone and candle scatter account for the difference. The merge does not change triangle counts.
- `npm run bench`:
  - stress 60 enemies: avg 0.14 ms, p99 0.40 ms;
  - new "stress catacombs 60" case (beams, ring waves, thieves, splits): avg 0.073 ms, p99 0.20 ms, peak 3 live ring waves;
  - 1,500 projectiles: p99 0.72 ms.

### 7.8 Content expansion C5 (Crimson Citadel) — measured

`node e2e/renderstats.mjs --biome biome.crimson_citadel` on the C5 build (Kaizz, seed 8919). The busy scene holds ten citadel enemies: shieldbearers, gargoyles, a standard-bearer, executioners and blood hounds. The boss scene is Lady Hemora in phase 3, with the blood maze up.

| Preset | Citadel: empty / 10 enemies / boss p3 | Programs | Triangles (empty / 10 enemies / boss p3) |
|---|---|---|---|
| Low | 43 / 139 / 81 | 36 | 233,807 / 239,875 / 240,235 |
| Medium | 56 / 152 / 94 | 36 | 233,820 / 239,888 / 240,248 |
| High | 84 / 225 / 138 | 51 | 249,682 / 258,122 / 261,048 |

- **The Citadel costs about the same as the Catacombs** (§7.7: 43/141/81 on Low, 84/227/144 on High), with the same program count.
  - The new kit pieces are instanced: the spire ring (one mesh plus one for banners), the brazier bases and their glow, and the blood walls (one mesh, rebuilt on arena changes).
  - The Standard-Bearer's rally ring is one extra mesh per bearer.
  - Every new enemy passes the mesh budget test (≤ 12 meshes, ≤ 16 for bosses).
- **The Forest and Catacombs scenes were not re-measured in C5.** No code on their render path changed, except that a bearer adds its rally ring and the HUD has new toasts.
- `npm run bench`:
  - new "stress citadel 60" case: avg 0.113 ms, p50 0.106 ms, p99 0.224 ms, max 0.786 ms. Its load is rally auras (one neighbour query per bearer per tick), guards, wall charges, latches and hounds; 58 enemies were rallied at mid-run;
  - stress 60 enemies: p99 0.364 ms;
  - stress catacombs 60: p99 0.144 ms;
  - 1,500 projectiles: p99 0.514 ms.

### 7.9 Content expansion C6 (Arcane Ruins) — measured

`node e2e/renderstats.mjs --biome biome.arcane_ruins` on the C6 build (Kaizz, seed 8919). The busy scene holds ten ruins enemies: wandering glyphs, prism sentinels, a bibliophage (which calls its paper birds during the scene), scribes and paper birds. The boss scene is the Archivist in phase 3, with the shelves up.

| Preset | Ruins: empty / 10 enemies / boss p3 | Programs | Triangles (empty / 10 enemies / boss p3) |
|---|---|---|---|
| Low | 42 / 154 / 65 | 35 | 232,139 / 238,235 / 234,873 |
| Medium | 55 / 167 / 78 | 35 | 232,152 / 238,248 / 234,886 |
| High | 83 / 243 / 114 | 50 | 249,250 / 257,350 / 253,588 |

- **A triangle regression was found and fixed before commit.** The first measurement gave 533k triangles in the empty room, against 234k in the Citadel. A per-mesh count of the level group showed the cause: the shelf ring drew 30 book boxes per cell (360 triangles × 1,017 ring cells = 366k). The books are now one strip per shelf row and face (4 rows), without the back and bottom faces that are never seen (`trimmedBox` in `render/level.ts`): 64 triangles per cell, 65k for the ring. The level is now 230k triangles, the same as the Citadel.
- **Draw calls.** The empty room and the boss scene cost the same or less than the Citadel (§7.8: 43/139/81 on Low). The busy scene costs 15 more on Low and 18 more on High (154 against 139, 243 against 225). That scene holds more actors: the bibliophage calls 4 paper birds while it is measured, and each bird is a model. Each glyph trap adds two meshes (dark core and rim), and each prism segment one beam mesh. Every new enemy model passes the mesh budget test (≤ 12 meshes, ≤ 16 for bosses). The Archivist first had 25 meshes, because each of its 10 paper hands was its own group. The hands now sit directly in the fan group and merge into one mesh.
- **The Forest, Catacombs and Citadel scenes were not re-measured in C6.** Their render path changed only through code that is idle outside the Ruins: glyph traps, the summon page flutter, new HUD toasts.
- `npm run bench`, two runs on the final C6 code:
  - new "stress ruins 60" case: avg 0.128–0.131 ms, p50 0.110–0.113 ms, p99 0.318–0.469 ms, max 2.0–3.2 ms (the max ticks hold a GC). Its load is prism traces (one 0.1 m step trace per beam windup), element adoption, paper swarms (58 birds alive at peak, on top of the 60) and glyph traps (19 at peak);
  - stress 60 enemies: p99 0.415–0.590 ms;
  - stress catacombs 60: p99 0.172–0.213 ms;
  - stress citadel 60: p99 0.216–0.271 ms;
  - 1,500 projectiles: p99 0.587–0.596 ms.
  - Every case stays far inside the 4 ms average and 10 ms p99 budgets. The run-to-run spread comes from the container's shared CPU.

### 7.10 Content expansion C7a (Void Dimension) — measured

`node e2e/renderstats.mjs --biome biome.void_dimension` on the C7a build (Kaizz, seed 8919). The busy scene holds ten void enemies (inverse shards, light devourers, unthreaded weavers, broken hourglasses), with their threads and bubbles when they appear. The boss scene is the Unraveler in phase 3, with the phase-2 chasm cross open.

| Preset | Void: empty / 10 enemies / boss p3 | Programs | Triangles (empty / 10 enemies / boss p3) |
|---|---|---|---|
| Low | 42 / 150 / 68 | 35–36 | 180,635 / 189,611 / 183,285 |
| Medium | 55 / 163 / 81 | 35–36 | 180,648 / 189,624 / 183,298 |
| High | 83 / 235 / 116 | 50–51 | 197,746 / 209,288 / 200,941 |

- The Void costs the same draw calls as the Ruins (§7.9: 42/154/65 on Low, 83/243/114 on High) and about 50k fewer triangles: the shard ring is lighter than the shelf ring.
- The chasm adds one cover mesh and one edge mesh per open chasm tile. Each is merged per refresh, through `level.refreshDynamic()` on `arenaChanged`. The phase-3 boss scene, with the cross open, costs 3 more draw calls than the Ruins boss scene on Low.
- The Forest render scene was re-measured on the same build: 42/110/62 on Low, 83/178/108 on High.
- `npm run bench`, three runs during C7a (one of them inside the full `npm test`; the last one on the final code):
  - new "stress void 60" case: avg 0.087–0.134 ms, p99 0.364–1.412 ms, max 1.4–7.2 ms. Its load is implode pulls, swallows (27 bolts swallowed in 1,800 ticks: the player casts Arcane and Light), weaver links (20 enemies linked at peak, with shared hits) and time bubbles (10 at peak);
  - stress 60 enemies: p99 0.320–0.956 ms;
  - stress ruins 60: p99 0.248–0.460 ms;
  - 1,500 projectiles: p99 0.456–4.456 ms. The 4.456 ms run was inside the full `npm test`, with 26 test workers sharing the CPU.
  - Every case stays inside the 4 ms average and 10 ms p99 budgets.

### 7.11 Content expansion C7b (Prison Heart, the Hollow Sovereign) — measured

`node e2e/renderstats.mjs --biome biome.prison_heart` on the C7b build (Kaizz, seed 8919). The Heart has no combat room, so its scenes differ from the other biomes: the empty antechamber, the Sovereign in phase 1 under a held twin multishot, and phase 3 with all five rings of the hand closed and a reel running (`stage.sovereign`).

| Preset | Heart: antechamber / boss p1 + multishot / boss p3 (5 rings, reel) | Programs | Triangles (same scenes) |
|---|---|---|---|
| Low | 44 / 79 / 83 | 36 | 37,465 / 42,959 / 67,837 |
| Medium | 57 / 92 / 96 | 36 | 37,478 / 42,972 / 67,850 |
| High | 82 / 131 / 143 | 51 | 40,900 / 47,348 / 99,858 |

- The Heart is the lightest floor in triangles: two rooms, so its spool ring has far fewer cells than a full floor's ring (37k against 180k–200k for the five-room biomes). The closed rings add about 25k triangles on Low (the woven wall blocks, instanced) and 52k on High, where they also cast shadows.
- The phase-3 boss scene costs 83 draw calls on Low and 143 on High: the two boss actors, the throne (7 meshes), the two reel rings, the wall mesh and the particles. That stays below the busy scene of every other biome on High (178–243).
- The Forest render scene was re-measured on the same build: 42/110/62 draw calls on Low, 83/178/108 on High, the same as at C7a.
- `npm run bench`, three runs with the final reel (steering) code:
  - new "reel 1500 (heart)" case: the throne arena in phase 3 with the hand closing, a reel kept running, and 1,500 player bolts kept alive inside the reel ring (each respawned when absorbed or expired). avg 0.265–0.273 ms, p99 0.862–1.194 ms, max 1.7–3.5 ms; 21,169 bolts absorbed in 900 ticks; 3 rings closed. Its 8–9 GCs (5.7–8.3 ms in total) come from the benchmark's own respawns, which build a new packet object per bolt (inferred from the code: `reelProjectile` is arithmetic on the pooled projectile and allocates nothing);
  - the first reel build (a central pull) ran at avg 0.409 ms but absorbed 1 bolt: the bolts orbited the throne. That result led to the steering change (spec, "As built in C7b");
  - the other cases, from the two of those runs whose full output was kept: stress 60 enemies p99 0.537–0.571 ms; stress void 60 p99 0.403–0.454 ms; 1,500 projectiles p99 0.497–0.738 ms.
  - Every case stays inside the 4 ms average and 10 ms p99 budgets (the reel case is held to 6 ms and 12 ms, like the projectile case).

### 7.12 Content expansion C7c (the Void rift, Your Echo) — measured

`node e2e/renderstats.mjs --biome biome.void_dimension --rift` on the C7c build (Kaizz, seed 8919). `--rift` opens the rift (debug `rift=1`), which forces a secret room and so changes the floor layout: its first three scenes are on a different floor from §7.10. The fourth scene, on its own page, is Your Echo in phase 3 under the twin multishot Loom, 6 ticks into a dash.

| Preset | Rift floor: empty / 10 enemies / boss p3 / Echo p3 + multishot (dash) | Programs | Triangles (same scenes) |
|---|---|---|---|
| Low | 46 / 148 / 70 / 72 | 36–37 | 150,095 / 159,403 / 152,755 / 155,057 |
| Medium | 59 / 161 / 83 / 85 | 36–37 | 150,108 / 159,416 / 152,768 / 155,070 |
| High | 84 / 230 / 118 / 121 | 51–52 | 164,558 / 176,432 / 167,819 / 170,742 |

- The Echo fight costs about as much as the Unraveler in phase 3 (72 against 70 draw calls on Low, 121 against 118 on High): one boss model (the hero body with swapped materials, merged with its outline), the copies in the shared hostile pools, and the afterimage in the shared particle pool. The rift seam is one instanced draw.
- The rift floor has about 30k fewer triangles than the closed-rift floor (150k against 180k on Low): its forced secret room changes the layout, so the shard ring has fewer cells. Different floors, not a saving.
- Re-measured on the same build: the Void without the rift is unchanged from §7.10 (42/150/68 on Low, 83/235/116 on High, same triangles), and the Forest is unchanged (42/110/62 and 83/178/108).
- `npm run bench`, two runs on the final code (one inside the full `npm test`):
  - new "echo phase 3" case: the rift room, the Echo kept in phase 3 (both Looms interleaved), the player holding a twin multishot Loom and dashing every 1.5 s. avg 0.097–0.117 ms, p50 0.090–0.092 ms, p99 0.180–0.319 ms, max 2.4–4.6 ms over 1,800 measured ticks; 11 copies, 3 own dashes and 7 mirrored dashes in 2,040 ticks; 2 GCs (0.8–1.3 ms). The higher numbers are the run inside the full `npm test`, with 27 test workers sharing the CPU;
  - the other cases: stress void 60 p99 0.342–0.658 ms; reel 1500 p99 1.085–2.433 ms (2.433 inside the full `npm test`);
  - every case stays inside the 4 ms average and 10 ms p99 budgets.
- Per tick the Echo rule is arithmetic on its state (no allocation, inferred from the code); its repertoire arrays are built on its first tick and at each phase change, and its dash probe walks at most 45 circle tests, only when a dash starts.

### 7.13 Content expansion C8 (the Forgotten Forest pass) — measured

`node e2e/renderstats.mjs` (the Forest) on the C8 build (Kaizz, seed 8919). The busy scene holds ten Forest enemies, now including Lantern Stags, under the twin multishot Loom; the boss scene is Thornveil in phase 3 (uprooted, with its root trail when patches are alive).

| Preset | Forest: empty / 10 enemies / boss p3 | Programs | Triangles (empty / 10 enemies / boss p3) |
|---|---|---|---|
| Low | 42 / 116 / 67 | 37 | 179,813 / 189,493 / 190,363 |
| Medium | 55 / 129 / 80 | 37 | 179,826 / 189,506 / 190,376 |
| High | 83 / 192 / 114 | 52 | 196,368 / 210,444 / 208,382 |

- Before C8 (§7.12, the same scenes): 42/110/62 on Low and 83/178/108 on High. The empty room is unchanged. The busy scene costs 6 more draw calls on Low and 14 more on High; the boss scene 5 and 6 more. Inferred from what changed, not broken down per draw: the model pass replaced box models with several animated parts per enemy (mesh counts in the spec's "As built in C8"; each part is also drawn into the shadow map on High), and the root patch pool adds two instanced draws while patches are alive. Root walls are one instanced mesh, as the wax kit was.
- Programs are unchanged (37 on Low, 52 on High): the new models, patches and root columns reuse existing materials, and the support band is a uniform on the existing telegraph shader.
- Triangles: the busy scene has about 3k more on Low and 5k more on High. The boss scene has about 2.7k fewer on Low and 1.6k fewer on High; the cause was not isolated (both the boss model and its phase-3 arena changed in C8).
- The Forest stays the cheapest five-room biome in draw calls (the Void's busy scene is 150 on Low and 235 on High).
- The Void was re-measured on the same build: unchanged from §7.10 (42/150/68 on Low, 83/235/116 on High, same triangles).
- `npm run bench`, three runs on the C8 simulation code (two inside the full `npm test`, the last one on the final code):
  - new "stress forest 60" case: twenty Lantern Stags among forty allies held at half health (re-wounded every 2 s), the player casting into them. avg 0.063–0.089 ms, p99 0.137–0.525 ms over 1,800 measured ticks; in each `npm test` run, 96 Mends and 592 allies healed. The higher numbers are the runs inside the full `npm test`, with the other test files sharing the CPU;
  - new "thornveil phase 3" case: Thornveil uprooted (held above 30% HP so it stays in phase 3), chasing a circling player who casts at it, striding after each attack and laying its trail. avg 0.018–0.026 ms, p99 0.103–0.124 ms; 35 patches laid, at most 8 alive at once;
  - the other cases, from the two runs inside the full `npm test` (p99): stress 60 enemies 0.830–1.890 ms; stress catacombs 0.218–1.023; stress citadel 0.271–0.289; stress ruins 0.275–0.338; stress void 0.705–0.905; 1,500 projectiles 0.616–1.729; reel 1500 3.660–4.341; echo phase 3 0.223–0.388;
  - every case stays inside its budget (4 ms average and 10 ms p99; the projectile case is held to a 6 ms average, the reel case to 6 ms and 12 ms).
- The first phase-3 build left 2 patches in 30 s because the boss attacked almost back to back and chased 5% of the time. That bench result led to the 1.6 s stride (spec, "As built in C8").
- Per tick the Mend and root patch checks are arithmetic on pooled state (inferred from the code: the 24 patches are a fixed array on the world, the Mend scans the actor list), and the root columns write their instance matrices only while a column is rising or sinking.

### 7.14 Visual mastering Phase 6 (game feel) — measured

`node e2e/renderstats.mjs --feel` on the Phase 6 build (Forest, Kaizz, seed 8919). The new `--feel` page adds an empty combat room and then the five reward props of `stage.feel('rewards')`, one per rarity, each with its light pillar.

| Preset | Empty / 10 enemies / boss p3 | Five reward props with pillars (empty room on the same page) | Programs | Triangles, pillar scene (vs empty) |
|---|---|---|---|---|
| Low | 42 / 116 / 67 | 79 (42) | 37 | 182,333 (179,813) |
| Medium | 55 / 129 / 80 | 92 (55) | 37 | 182,346 (179,826) |
| High | 83 / 192 / 114 | 135 (83) | 52 | 199,248 (196,368) |

- The three standard scenes are identical to §7.13: the feedback tiers, kick, death pop and boss card add nothing at rest.
- No new shader program: 37 on Low and Medium, 52 on High, before and after the pillars appear. The pillar material is an additive `MeshBasicMaterial`; since the program count does not move, its program is evidently one the prewarm already compiles for the additive FX materials (KZS-031), inferred from the count, not from a program-key diff.
- The five props with their pillars cost 37 draw calls on Low and Medium and 52 on High, and about 2.5k triangles (2.9k on High). From the code, the pillars themselves are 11 meshes (5 cylinders and 6 rings: rare 1, epic 2, legendary 3); the rest is the five prop models with their outlines, and on High their shadow pass. The split between props and pillars was not measured separately. Five reward props side by side is a capture layout, not a measured worst case from a real room.
- Death pops, soul motes, relief motes and the legendary gather are pooled particles: they draw inside the existing `Points` call and are capped by the preset's particle budget (§8). The elite and boss rings use the pooled shock rings.
- `npm run bench` on the final Phase 6 simulation code (the boss-kill hit stop and the two removed shake events are the only simulation changes): stress 60 enemies avg 0.190 ms, p99 0.490 ms; catacombs 0.079 / 0.250; citadel 0.129 / 0.342; ruins 0.128 / 0.364; void 0.078 / 0.338; 1,500 projectiles 0.183 / 0.615; reel 0.296 / 0.928; forest 0.096 / 0.268; Thornveil phase 3 0.026 / 0.165; Echo phase 3 0.153 / 0.268. All inside their budgets. The run inside the full `npm test` (30 workers in parallel, so noisier) had p99 up to 2.311 ms (reel), also inside budget.
- Not measured: frame time on real hardware, and the cost of the boss card (a DOM layer whose opacity changes for at most 2.2 s; its text and display change only when it shows).

### 7.15 Visual mastering Phase 7 (premium UI) — measured

`node e2e/renderstats.mjs` on the Phase 7 build (Forest, Kaizz, seed 8919):

| Preset | Empty / 10 enemies / boss p3 | Programs |
|---|---|---|
| Low | 42 / 116 / 67 | 37 |
| Medium | 55 / 129 / 80 | 37 |
| High | 83 / 192 / 114 | 52 |

- Identical to §7.14 (draw calls, programs, and triangles to the unit): Phase 7 changes the DOM and CSS, and the 3D scene only through the menu backdrop's camera framing, which these game scenes do not use.
- The UI work runs on layout and style, not per frame: the HUD top column, the results layout and the focus ring are static CSS; the loading thread is one CSS transform animation, gone once the game starts.
- The resolution matrix itself is a functional check, not a timing one: it measures layout in headless Chromium at each viewport size (`node e2e/uimatrix.mjs`, about 9 minutes for 100 screens in this container).
- Not measured: layout and style recalculation cost on real hardware, and how the UI reads on a physical Steam Deck screen or a real 4K monitor.

### 7.16 Visual mastering Phase 8 (performance and presets) — measured

**What changed.**
- **Four data-driven presets** (`RENDER_PRESETS` in `src/data/quality.ts`): Low, Medium, High and the new **Ultra**. Ultra keeps High's pixel ratio cap (2) and full resolution, raises bloom to three quarters resolution and the shadow map to 4096², and uses the largest VFX budget (`VFX.particleCap` 8,000, density 1.2).
- **Draw-call ceilings** per preset (`DRAW_BUDGET`: Low 180, Medium 195, High 280, Ultra 280), enforced by `node e2e/renderstats.mjs --check`, which exits 1 when any scene goes over. They are regression ceilings set above the worst scene measured here, not limits derived from hardware.
- **Particles draw only the live range** (KZS-026).
- **No GPU leak across floors** (KZS-043, with the new soak test `node e2e/soak.mjs`).
- **No shader recompiles across floors** (KZS-044).
- **Debug performance overlay** (`src/dev/perfOverlay.ts`), shown with `?debug=1&perf=1` and toggled with F3:
  - FPS, average, p99 and max frame time over the last 240 frames (unclamped wall time);
  - draw calls against the preset ceiling (the line turns to the warning color when over);
  - triangles, live particles against the cap, and live geometries, textures and programs.
  - It refreshes four times a second, does not exist in normal builds and allocates nothing per frame except the text refresh.

**Draw calls per preset, all biomes** (`node e2e/renderstats.mjs --check`, Kaizz, seed 8919; Forest on the final build, the other biomes on the build just before the detach change, which does not touch rendering). Each cell reads empty room / 10 enemies + twin multishot / boss phase 3.

| Biome | Low (≤ 180) | Medium (≤ 195) | High (≤ 280) | Ultra (≤ 280) | Programs Low/Med · High/Ultra |
|---|---|---|---|---|---|
| Forgotten Forest | 42 / 116 / 67 | 55 / 129 / 80 | 83 / 192 / 114 | 83 / 192 / 114 | 37 · 44 |
| Abyssal Catacombs | 43 / 141 / 81 | 56 / 154 / 94 | 84 / 227 / 144 | 84 / 227 / 144 | 36 · 43 |
| Crimson Citadel | 43 / 139 / 81 | 56 / 152 / 94 | 84 / 225 / 138 | 84 / 225 / 138 | 37 · 44 |
| Arcane Ruins | 42 / 154 / 65 | 55 / 167 / 78 | 83 / 243 / 114 | 83 / 243 / 114 | 36 · 43 |
| Void Dimension | 46 / 148 / 70 | 59 / 161 / 83 | 84 / 230 / 118 | 84 / 230 / 118 | 36–37 · 43–44 |
| Prison Heart (antechamber / phase 1 / phase 3) | 44 / 79 / 83 | 57 / 92 / 96 | 82 / 131 / 143 | 82 / 131 / 143 | 36 · 43 |

- Extra scenes: Forest reward pillars cost 79 / 92 / 135 / 135 calls; the Void rift (Your Echo phase 3 with twin multishot) costs 72 / 85 / 121 / 121.
- Every scene is within its ceiling. The worst is Arcane Ruins on High and Ultra, at 243 of 280.
- Ultra draws the same calls as High: it changes resolution of effects, not scene content.
- **Programs dropped** from 52 to 44 on High in the Forest (§7.15): the menu demo's materials are now released when a run starts.
- **Particles are live counts now:** for example 92 to 433 in the Forest, and up to 534 in Ruins on Ultra, against caps of 2,500 to 8,000. Before Phase 8 this column always showed the cap, because the draw submitted the whole buffer.
- The overlay's draw count matched the renderer's in every page (the check fails otherwise).

**Particle CPU cost** (old full-buffer system vs packed live range, cap 8,000, idle container, two runs each, a temporary comparison test that is not committed):

| Live particles | Old (µs per frame) | Packed (µs per frame) |
|---|---|---|
| 300 | 27.5–34.3 | 7.3 |
| 1,500 | 51.0–55.3 | 35.4–42.4 |
| 6,000 | 145.0–145.1 | 143.4–153.5 |

The gain is largest in normal play, where far fewer particles are alive than the cap. On the GPU, the vertex stage now runs over live particles only; that saving was not measurable here.

**Soak** (`node e2e/soak.mjs`, production build; three full six-floor runs back to back, autopilot victory; GPU resources and heap after GC sampled on every floor):

| | Geometries per floor (run 1 → run 3) | Heap after GC, floor 1 (run 1 / 2 / 3) | Programs compiled per 6-floor run |
|---|---|---|---|
| Before Phase 8 | 52 → 466 (about +140 per run) | +4 MB per run | about +26 per floor change |
| After Phase 8 | 45/53/53/52/50/51, identical every run | 17.9 / 19.5 / 20.1 MB | about +4 per run (+0–3 per floor change) |

- A 10-run soak on the leak fix (before the detach change) also passed, with identical geometry counts every run. Heap after GC on floor 1 plateaued from run 5: 17.9, 19.6, 20.2, 20.7, 20.8, 21.0, 21.1, 20.9, 21.0, 21.1 MB.
- **The soak gate now fails on:**
  - any growth in geometries or textures between runs;
  - heap growth over 8 MB;
  - more than one newly compiled program per floor change.

**Not measured, and why.** This container renders with SwiftShader on a shared CPU. The overlay works there but reads 1–3 FPS, which measures the software rasterizer, not the game (§1). The following need real hardware:

| Target | What to measure | How |
|---|---|---|
| Dedicated GPU (for example GTX 1060 class and up), 1080p and 1440p | FPS and p99 frame time per preset in the worst scenes (Ruins 10 enemies, Heart phase 3); confirm High holds 60 FPS and see whether Ultra's 4096² shadows and bloom cost more than 2 ms | Production build, `?debug=1&perf=1` overlay, Chrome DevTools Performance |
| Integrated GPU (recent laptop iGPU) | Which preset holds 60 FPS; whether draw calls or fill rate limit (try the resolution scale) | Same, plus Spector.js capture of one frame |
| Steam Deck (1280×800, about 15 W) | FPS on Low and Medium, battery draw and thermals over 30 minutes; whether Medium needs a dedicated Deck preset | Desktop wrapper on the device (not built yet), overlay plus SteamOS performance overlay |

These are recorded as **Not started** in §5.

`npm run bench` on the final Phase 8 build (simulation unchanged this phase): stress 60 enemies avg 0.162 ms, p99 0.425 ms; 1500 projectiles avg 0.266 ms, p99 1.044 ms; every biome stress under 0.16 ms average.

### 7.17 Hub H2 (3D hero select) — measured

**What it draws.** The select (`HeroLineupView`, spec `HUB_AND_PROGRESSION.md` D12) replaces the menu's demo floor while it is open: a stage floor with two thread rings, six pedestals (shared geometry, one ring material each), six hero rigs (locked heroes as stone statues), one spotlight beam and blob shadows. It uses the scene's existing key, rim and hemisphere lights, so no new light enters the program cache key (KZS-044). Everything is precompiled into the composer's HDR target when the select opens.

**Draw calls in the select** (production build, 1920×1080, Kaizz focused, fresh profile: five statues; measured with a scratch script that opens the select on each preset and reads `__kzs.renderStats()`; not committed):

| Preset | Draw calls / ceiling | Triangles | Programs | Geometries | Textures |
|---|---|---|---|---|---|
| Low | 67 / 180 | 6,720 | 19 | 59 | 3 |
| Medium | 80 / 195 | 6,733 | 19 | 59 | 14 |
| High | 164 / 280 | 14,709 | 25 | 92 | 16 |
| Ultra | 164 / 280 | 14,709 | 26 | 92 | 16 |

- High and Ultra roughly double Low because shadows are on: every hero, statue and pedestal is drawn again into the shadow map.
- The worst case, High and Ultra at 164, is well under the 280 ceiling, so statue meshes were not re-merged after petrification. That optimization stays available if the Hall of Weavers (H3) needs the headroom.

**Open and close soak** (High, 12 cycles of menu → select → move focus → back to the menu, then the counters on the menu):

| | Geometries | Textures | Programs |
|---|---|---|---|
| Menu backdrop alone, idle, 14 samples | 46–48 | — | — |
| After each of 12 select cycles | 43–46 (44, 44, 44, 43, 43, 43, 43, 43, 44, 44, 44, 46) | 17 every cycle | 44 every cycle |

- The demo floor behind the menu changes its own geometry count as its fight plays (46–48 with no select at all). The cycle counts stay inside that band and do not climb, so the select releases what it builds.
- Textures and the live program count are flat. **Correction (character step K5, KZS-048):** "reopening the select compiles nothing new" was wrong. The live count hides that programs are deleted and compiled again: the compiled-since-boot counter rises by about 38 per cycle (Low, procedural Kaizz), and by 42 with the authored Kaizz (§7.18). This is a cost at the screen change, not a leak.
- Starting a run from the select leaves no lineup behind (`__kzs.state().lineup` is `null` in the run).

**Gates on the H2 build:** `node e2e/renderstats.mjs --check` passed (12 combat scenes within their ceilings, unchanged from §7.16, as the run renderer did not change). `npm run bench` on the final build: stress 60 avg 0.244 ms, p99 0.534 ms; 1500 projectiles avg 0.324 ms, p99 0.891 ms. An earlier run the same day read 0.161 ms for the Citadel stress and 0.247 / 0.846 ms for the projectiles. The simulation did not change in H2, so the spread is load on the shared container.

**Not measured:** frame time of the select on real hardware (the container reads 1–10 FPS under SwiftShader, §1).

### 7.18 Character step K5 (authored Kaizz) — measured

**What changed in the renderer.** In a run the player is the skinned LOD1 Kaizz (3 skinned meshes, one skeleton of 42 joints, 3,942 triangles) instead of the procedural rig with its outline shells; the hero select shows LOD0 (11,908 triangles, 7 morph targets). Everything below is from the production build under SwiftShader (§1): counters describe what is submitted, not how fast it runs.

**Run draw calls** (`node e2e/renderstats.mjs --check`, and the same with `--query heroAsset=off`; every row names the model it measured since KZS-049):

| Preset | Scene | Procedural → authored calls | Triangles (authored) | Programs (procedural → authored) |
|---|---|---|---|---|
| Low | empty combat room / 10 enemies + multishot / boss phase 3 | 42 → 22 / 116 → 96 / 67 → 47 | 181,641 / 191,321 / 192,191 (+1,828 each) | 37 → 39 |
| Medium | same | 55 → 35 / 129 → 109 / 80 → 60 | 181,654 / 191,334 / 192,204 (+1,828) | 37 → 39 |
| High, Ultra | same | 83 → 45 / 192 → 154 / 114 → 76 | 200,924 / 215,000 / 212,938 (+4,556) | 44 → 47 |

- The authored hero saves 20 calls per scene, 38 with shadows on (the procedural rig drew every part and outline again into the shadow map). It costs about 1.8 k triangles more per pass and 2–3 more shader programs (skinned variants).
- Both modes pass the per-preset ceilings.

**Hero select** (1920×1080, Kaizz focused, fresh profile; scratch script that opens the select on each preset):

| Preset | Calls procedural → authored | Triangles authored | Programs | Geometries | Textures |
|---|---|---|---|---|---|
| Low | 67 → 47 | 16,514 | 19 | 39 | 8 |
| Medium | 80 → 60 | 16,527 | 19 | 39 | 19 |
| High, Ultra | 164 → 126 | 35,197 | 27 | 72 | 21 |

The procedural numbers repeat §7.17 exactly. The authored LOD0 adds about 9.8 k triangles per pass and 5 textures (palette and the morph-target texture).

**Shader prewarm** (A9): a fight on the first combat room with the authored hero (6 enemies around the player, a twin multishot Loom, 8 s: 73 hits, 10 kills, 9 casts by the stage counters; hits taken by the player are not counted separately) compiled no program after the floor's prewarm: programs compiled since boot stayed at 39 on Low and 74 on High from the run start to the end of the fight.

**Select open and close** (Low, 13 cycles of menu → select → back): with the authored Kaizz, the select holds 42 geometries, 8 textures and 19 programs from the second cycle on (39 geometries the first time), and the menu 27–29 geometries, 9 textures and 39 programs, with no growth. The procedural hero gives 59/3/19 and 44–46/4/37. Each cycle still compiles programs again: about 38 with the procedural hero and 42 with the authored one (KZS-048, which also corrects §7.17).

**Floor soak** (`node e2e/soak.mjs`, Low, 3 runs × 6 floors, authored Kaizz checked on every floor since KZS-050): SOAK OK. Per floor, the same counts every run: geometries 25 / 33 / 33 / 32 / 30 / 31, textures 6, live programs 38–39; heap after GC 20.5–23.0 MB; the third run compiled 1–2 programs over its floor changes.

**Load** (Chromium + SwiftShader, dev server, median of 5 loads): fetch 9.3 ms, validation 1.4 ms, parse 15 ms (57 ms on the first, cold load), LOD1 instance 0.9 ms, LOD0 instance 0.7 ms. A run start waits at most 4 s (`HERO_ASSETS.loadTimeout`) and then keeps the procedural model for that run. Under SwiftShader at Medium and above, the menu's own frames (0.4–0.8 s each) can push the load past that limit, which is why the measurement scripts call `stage.heroReady` first (KZS-049).

**GPU memory (estimate from buffer sizes, not measured on a GPU):** about 2.4 MB for the hero: LOD0 geometry 0.43 MB, LOD1 0.14 MB, palette 0.26 MB, LOD0 morph-target texture 1.55 MB.

**Not measured:** frame time, load time and memory on the Steam Deck or any real GPU.

### 7.19 Character Stage 5 — Brann (authored) — measured

**What changed.** Brann is the second hero with an authored file (`public/models/heroes/brann.glb`): in a run the player is his skinned LOD1 (3 meshes, 44 joints, 3,940 triangles), in the select his LOD0 (11,828 triangles, 7 morph targets). `e2e/renderstats.mjs` gained `--hero <id>` so the run scenes can be measured with any hero; production build under SwiftShader (§1).

**Run draw calls** (`node e2e/renderstats.mjs --check --hero char.brann`, and the same with `--query heroAsset=off`):

| Preset | Scene | Procedural → authored calls | Triangles (authored) | Programs (procedural → authored) |
|---|---|---|---|---|
| Low | empty combat room / 10 enemies + multishot / boss phase 3 | 32 → 22 / 102 → 92 / 58 → 48 | 181,639 / 190,047 / 198,571 | 37 → 39 |
| Medium | same | 45 → 35 / 115 → 105 / 71 → 61 | 181,652 / 190,060 / 198,584 | 37 → 39 |
| High, Ultra | same | 64 → 45 / 169 → 150 / 96 → 77 | 200,920 / 213,724 / 219,316 | 44 → 47 |

- RENDER CHECK OK on the authored run: 12 scenes within budget, every row measured the authored Brann, the perf overlay matching the renderer. The authored Brann draws the same 22 / 35 / 45 calls as the authored Kaizz in the empty room; it saves 10 calls a scene (19 with shadows) over his procedural model.

**Hero select with every hero unlocked** (1920×1080, Kaizz focused; a profile with all six heroes unlocked written in the save's own envelope before boot; scratch script):

| Preset | Default profile (Kaizz + 5 statues) | Every hero unlocked (Kaizz and Brann authored, 4 procedural heroes) | Ceiling |
|---|---|---|---|
| Low | 47 calls · 16,514 tris | 37 calls · 26,994 tris | 180 |
| Medium | 60 · 16,527 | 50 · 27,007 | 195 |
| High, Ultra | 126 · 35,197 | 107 · 56,261 | 280 |

Statues cost more calls than heroes (each statue part is drawn with its own material); the authored LOD0 adds triangles, not calls. Geometries 62 and textures 26 on High with everyone unlocked (72 and 21 by default).

**Load** (Chromium + SwiftShader, dev server, median of 5): fetch 9.9 ms, validation 1.2 ms, parse 20 ms (49 ms cold), LOD1 instance 0.8 ms, LOD0 instance 1.0 ms.

**GPU memory (estimate from buffer sizes):** about 2.3 MB: LOD0 geometry 0.41 MB, LOD1 0.14 MB, palette 0.26 MB, LOD0 morph-target texture 1.49 MB.

**Not measured:** frame time, load time and memory on the Steam Deck or any real GPU.

### 7.20 World Evolution W3a (chunk culling and hidden faces) — measured

**What changed in the renderer.** The static meshes of the level keep one draw call each. Only their chunks inside the camera's view, plus a 2-tile margin, are drawn. Faces the fixed camera never sees are no longer built. Details, the pixel check and the per-biome tables are in `docs/world/QA_WORLD_REPORT.md` §7.1; the justification and risks are in `docs/world/MOBILE_WORLD_OPTIMIZATION.md` §3.1. Production build under SwiftShader (§1).

**Run scenes** (`node e2e/renderstats.mjs --check`, authored Kaizz, Forest; before = §7.18):

| Preset | Scene | Draw calls before → after | Triangles before → after |
|---|---|---|---|
| Low | empty combat room / 10 enemies + multishot / boss phase 3 | 22 → 22 / 96 → 96 / 47 → 47 | 181,641 → 27,162 (−85%) / 191,321 → 36,547 (−81%) / 192,191 → 34,062 (−82%) |
| Medium | same | 35 → 35 / 109 → 109 / 60 → 60 | 181,654 → 27,175 / 191,334 → 36,560 / 192,204 → 34,075 |
| High, Ultra | same | 45 → 45 / 154 → 154 / 76 → 76 | 200,924 → 35,801 (−82%) / 215,000 → 49,582 (−77%) / 212,938 → 43,853 (−79%) |

- RENDER CHECK OK: 12 scenes within budget, the overlay matches the renderer. Programs are unchanged (39 Low/Medium, 47 High/Ultra).
- With shadows on, the shadow pass draws the same packed range, so it also gets the cut.

**CPU.**
- Per-frame cull (`npm run bench`, Node, 6,000 frames walking room to room): avg 0.046–0.053 ms, p99 0.157–0.178 ms, no measurable allocation (GC counts equal with and without the cull over 20,000 frames).
- Level build: within noise (A/B median of 48 builds, Forest 79.8 → 77.0 ms, all biomes 406.8 → 398.7 ms).

**Floor soak** (`node e2e/soak.mjs`): SOAK OK (Low, 3 runs × 6 floors, authored Kaizz on every floor). Per floor, the same counts every run, and the same as §7.18: geometries 25 / 33 / 33 / 32 / 30 / 31, textures 6, live programs 38–39. Heap after GC: 20.7–24.3 MB, about 1 MB above §7.18 (20.5–23.0 MB). The culler's sorted CPU copy of each static mesh is the likely share, but it was not measured separately. Programs compiled since boot rise by 4 at each new run (39 → 43 → 47 on the first floor) and by up to 2 within a run; §7.18 did not record that figure, so it is not compared.

**Not measured:** frame time, GPU time and memory on the Steam Deck or any real GPU. Under SwiftShader the overlay's frame times (0.3–1 s) measure the software rasterizer, not the game.

### 7.21 World Evolution W3b (Forest room shapes) — measured

**What changed.** Forest combat and elite rooms take a shape (glade, grove, ridge, hollow) in a fifth generation stage. Grove pillars and ridge roots are two new instanced meshes, one draw call each. Details and every table: `docs/world/QA_WORLD_REPORT.md` §7.2 and `docs/world/PROCEDURAL_GENERATION.md` §4. Production build under SwiftShader (§1).

**Run scenes** (`node e2e/renderstats.mjs --check`, authored Kaizz, Forest seed 8919; before = §7.20):

| Preset | Scene | Draw calls before → after | Triangles before → after |
|---|---|---|---|
| Low | empty combat room / 10 enemies + multishot / boss phase 3 | 22 → 23 / 96 → 88 / 47 → 55 | 27,162 → 27,153 / 36,547 → 36,645 / 34,062 → 39,345 |
| Medium | same | 35 → 36 / 109 → 101 / 60 → 68 | 27,175 → 27,166 / 36,560 → 36,658 / 34,075 → 39,358 |
| High, Ultra | same | 45 → 48 / 154 → 148 / 76 → 85 | 35,801 → 37,852 / 49,582 → 50,886 / 43,853 → 49,432 |

- RENDER CHECK OK: 12 scenes within budget (highest 148 of 280), the overlay matches the renderer. Programs 40 at Low/Medium (39 before), 47 at High/Ultra.
- Per-object A/B at Low, same build with the stage turned off: the empty room adds the ridge roots (+1); the multishot scene draws fewer effects (−8) because the ridge changes where enemies and projectiles go; the boss scene adds the grove pillars (+1) and more Thornveil telegraph meshes, since the run reaches phase 3 along a different path. The shape meshes themselves cost one draw call each when in view (two with shadows at High).

**CPU.**
- `npm run bench`: `stress forest 60` 0.135 → 0.124 ms avg (p99 0.305 → 0.298); `thornveil phase 3` 0.032 → 0.031 ms (p99 0.191 → 0.188). `generateFloor` (40 Forest seeds) 5.150 → 8.264 ms avg, p99 16.8 → 29.5 ms, inside the 50 ms budget; the 10,000-seed batch gives avg 6.48 ms and p99 17.53 ms with shapes, against 3.78 / 14.19 ms without, in the same run.
- `stress 60 enemies` (Forest seed 8919, whose first fight room is now a ridge) read 0.167 → 0.232 ms avg in the bench, but untouched biomes moved as much in the same run (Ruins 0.144 → 0.225 ms). In-process A/B, 12 alternating runs each with and without shapes: +1.8 % (mean) and +5.4 % (median).

**Floor soak** (`node e2e/soak.mjs`): SOAK OK (Low, 3 runs × 6 floors). Forest floor: geometries 26 (25 before), programs 40 (39). Other floors unchanged. Heap after GC 20.8–24.3 MB. Programs compiled since boot rise by 5 per run (4 before): the shape props' material is compiled again in each Forest floor's prewarm, never mid-combat.

**Not measured:** frame time, GPU time and memory on the Steam Deck or any real GPU.

### 7.22 Character Stage 5 — Vessa (authored) — measured

**What changed.** Vessa is the third hero with an authored file (`public/models/heroes/vessa.glb`). In a run the player is the skinned LOD1 (3 meshes, 54 joints, 2,938 triangles). In the select the hero is the LOD0 (11,384 triangles, 7 morph targets). Production build under SwiftShader (§1); the Forest rooms are shaped (W3b), so the run figures compare with §7.21, not §7.19.

**Run draw calls** (`node e2e/renderstats.mjs --check --hero char.vessa`, and the same with `--query heroAsset=off`):

| Preset | Scene | Procedural → authored calls | Triangles (authored) | Programs (procedural → authored) |
|---|---|---|---|---|
| Low | empty combat room / 10 enemies + multishot / boss phase 3 | 33 → 23 / 97 → 87 / 64 → 54 | 26,149 / 35,473 / 38,173 | 38 → 40 |
| Medium | same | 46 → 36 / 110 → 100 / 77 → 67 | 26,162 / 35,486 / 38,186 | 38 → 40 |
| High, Ultra | same | 66 → 48 / 165 → 147 / 102 → 84 | 35,844 / 48,710 / 47,256 | 44 → 47 |

- RENDER CHECK OK on both runs: 12 scenes within budget, every row measured the expected model, the perf overlay matching the renderer.
- In the empty room the authored Vessa draws the same 23 / 36 / 48 calls as the authored Kaizz (§7.21) and the authored Brann (measured again on this build: 23 at Low, 48 at High). It saves 10 calls a scene (18 with shadows) over the procedural model.

**Hero select with every hero unlocked** (1920×1080, Kaizz focused; a profile with all six heroes unlocked written in the save's own envelope before boot; scratch script, as in §7.19):

| Preset | Default profile (Kaizz + 5 statues) | Every hero unlocked (Kaizz, Brann, Vessa authored; 3 procedural heroes) | Ceiling |
|---|---|---|---|
| Low | 47 calls · 16,514 tris | 27 calls · 36,640 tris | 180 |
| Medium | 60 · 16,527 | 40 · 36,653 | 195 |
| High, Ultra | 126 · 35,197 | 89 · 76,473 | 280 |

The authored Vessa replaces a procedural model of many parts: with everyone unlocked the select draws 10 fewer calls at Low and Medium and 18 fewer at High than with Brann as the last authored hero (§7.19: 37 / 50 / 107), and adds about 10,000 triangles (20,000 with shadows). Geometries 52 and textures 31 on High with everyone unlocked (72 and 21 by default).

**Load** (Chromium + SwiftShader, dev server, median of 5): fetch 10.0 ms, validation 1.2 ms, parse 15.8 ms (40.7 ms cold), LOD1 instance 0.6 ms, LOD0 instance 0.5 ms.

**File and GPU memory.** The file is 1,333,532 B (budget 1,500,000), 112 KB more than Brann's: animation is 228 KB of it, because the post pass keys 15 extra bones (skirt panels, train, thread) on every frame. GPU memory, estimated from buffer sizes: about 2.3 MB (LOD0 geometry 0.42 MB, LOD1 0.10 MB, palette 0.26 MB, LOD0 morph-target texture 1.49 MB).

**Not measured:** frame time, load time and memory on the Steam Deck or any real GPU.

### 7.23 Character Stage 5 — Orin (authored) — measured

**What changed.** Orin is the fourth hero with an authored file (`public/models/heroes/orin.glb`). In a run the player is the skinned LOD1 (3 meshes, 47 joints, 4,260 triangles). In the select the hero is the LOD0 (11,934 triangles, 7 morph targets). Production build under SwiftShader (§1); the run figures compare with §7.21 and §7.22.

**Run draw calls** (`node e2e/renderstats.mjs --check --hero char.orin`, and the same with `--query heroAsset=off`):

| Preset | Scene | Procedural → authored calls | Triangles (authored) | Programs (procedural → authored) |
|---|---|---|---|---|
| Low | empty combat room / 10 enemies + multishot / boss phase 3 | 34 → 23 / 101 → 90 / 60 → 49 | 27,471 / 36,967 / 34,745 | 38 → 40 |
| Medium | same | 47 → 36 / 114 → 103 / 73 → 62 | 27,484 / 36,980 / 34,758 | 38 → 40 |
| High, Ultra | same | 69 → 48 / 171 → 150 / 100 → 79 | 38,488 / 51,526 / 45,150 | 44 → 47 |

- RENDER CHECK OK on both runs: 12 scenes within budget, every row measured the expected model, the perf overlay matching the renderer.
- In the empty room the authored Orin draws the same 23 / 36 / 48 calls as the other authored heroes (§7.21, §7.22). It saves 11 calls a scene (21 with shadows) over the procedural model.
- The authored LOD1 has 1,322 more triangles than Vessa's: the sphere (632 triangles), the cap's bands (192) and the lenses (304) are kept in LOD1, because they are what makes Orin recognizable at game distance. The empty room has 27,471 triangles at Low against 26,149 with Vessa.

**Hero select with every hero unlocked** (1920×1080, Kaizz focused; a profile with all six heroes unlocked written in the save's own envelope before boot; scratch script, as in §7.19):

| Preset | Default profile (Kaizz + 5 statues) | Every hero unlocked (Kaizz, Brann, Vessa, Orin authored; 2 procedural heroes) | Ceiling |
|---|---|---|---|
| Low | 47 calls · 16,514 tris | 28 calls · 48,459 tris | 180 |
| Medium | 60 · 16,527 | 41 · 48,472 | 195 |
| High, Ultra | 126 · 35,197 | 80 · 98,766 | 280 |

With everyone unlocked, the authored Orin adds one call at Low and Medium (the accent material: the sphere's core and the stars) and saves 9 at High against Vessa as the last authored hero (§7.22: 27 / 40 / 89), and adds about 11,800 triangles (22,300 with shadows). Geometries 41 and textures 36 on High with everyone unlocked (72 and 21 by default).

**Load** (Chromium + SwiftShader, dev server, median of 5): fetch 5.8 ms, validation 0.8 ms, parse 10.5 ms (28.7 ms cold), LOD1 instance 0.4 ms, LOD0 instance 0.4 ms.

**File and GPU memory.** The file is 1,288,556 B (budget 1,500,000), 45 KB less than Vessa's: animation is 170 KB of it (the post pass keys the three sphere bones on every frame of the base clips, against Vessa's 15 bones). GPU memory, estimated from buffer sizes: about 2.4 MB (LOD0 geometry 0.43 MB, LOD1 0.15 MB, palette 0.26 MB, LOD0 morph-target texture 1.54 MB).

**Soak** (`node e2e/soak.mjs`, 3 runs × 6 floors with the authored Kaizz as before): SOAK OK, no growth in geometries or textures, heap within 8 MB.

**Not measured:** frame time, load time and memory on the Steam Deck or any real GPU.

### 7.24 Character Stage 5 — Sefa (authored) — measured

**What changed.** Sefa is the fifth hero with an authored file (`public/models/heroes/sefa.glb`). In a run the player is the skinned LOD1 (3 meshes, 49 joints, 3,924 triangles). In the select the hero is the LOD0 (11,522 triangles, 7 morph targets). Production build under SwiftShader (§1); the run figures compare with §7.23.

**Run draw calls** (`node e2e/renderstats.mjs --check --hero char.sefa`, and the same with `--query heroAsset=off`):

| Preset | Scene | Procedural → authored calls | Triangles (procedural → authored) | Programs (procedural → authored) |
|---|---|---|---|---|
| Low | empty combat room / 10 enemies + multishot / boss phase 3 | 31 → 23 / 96 → 88 / 63 → 55 | 25,083 → 27,135 / 34,575 → 36,627 / 37,275 → 39,327 | 38 → 40 |
| Medium | same | 44 → 36 / 109 → 101 / 76 → 68 | 25,096 → 27,148 / 34,588 → 36,640 / 37,288 → 39,340 | 38 → 40 |
| High, Ultra | same | 62 → 48 / 162 → 148 / 99 → 85 | 33,356 → 37,816 / 46,390 → 50,850 / 44,936 → 49,396 | 44 → 47 |

- RENDER CHECK OK on both runs: 12 scenes within budget (highest 148 of 280), every row measured the expected model, the perf overlay matching the renderer.
- In the empty room the authored Sefa draws the same 23 / 36 / 48 calls as the other authored heroes. It saves 8 calls a scene (14 with shadows) over the procedural model and adds 2,052 triangles (4,460 with shadows).
- The authored LOD1 has 336 fewer triangles than Orin's: the empty room has 27,135 triangles at Low against 27,471 with Orin.
- The boss scene draws 55 calls at Low with Sefa and with the default Kaizz on this build (Kaizz: 55 calls, 39,345 triangles), against 49 in Orin's runs: the Thornveil telegraph meshes in that scene depend on the path the run takes to phase 3 (§7.21), not on the hero model.

**Hero select with every hero unlocked** (1920×1080, Kaizz focused; a profile with all six heroes unlocked written in the save's own envelope before boot; scratch script, as in §7.19):

| Preset | Default profile (Kaizz + 5 statues) | Every hero unlocked (Kaizz, Brann, Vessa, Orin, Sefa authored; Ilunë procedural) | Ceiling |
|---|---|---|---|
| Low | 47 calls · 16,514 tris | 31 calls · 59,981 tris | 180 |
| Medium | 60 · 16,527 | 44 · 59,994 | 195 |
| High, Ultra | 126 · 35,197 | 77 · 120,294 | 280 |

With everyone unlocked, the authored Sefa adds 3 calls at Low and Medium and saves 3 at High against Orin as the last authored hero (§7.23: 28 / 41 / 80), and adds about 11,500 triangles (21,500 with shadows). Geometries 35 and textures 41 on High with everyone unlocked (72 and 21 by default).

**Load** (Chromium + SwiftShader, dev server; three runs, each the median of 5): fetch 7.6–9.5 ms, validation 1.1–1.2 ms, parse 13.4–16.5 ms (45 ms cold in the first run), LOD1 instance 0.5–0.6 ms, LOD0 instance 0.5–0.6 ms. The same script gave Orin 5.8 / 0.8 / 10.5 ms in §7.23 on another day; the spread between runs here (fetch 7.6–9.5 ms) shows how much the shared container varies, so the two heroes' load times cannot be ranked from these numbers.

**File and GPU memory.** The file is 1,297,220 B (budget 1,500,000): animation is 225 KB of it (the post pass keys the orbit arm, the anchor, three chain links, two pebbles and three scarf bones on every frame of the base clips). GPU memory, estimated from buffer sizes: about 2.2 MB (LOD0 geometry 0.39 MB, LOD1 0.14 MB, palette 0.26 MB, LOD0 morph-target texture 1.39 MB).

**Soak** (`node e2e/soak.mjs`, 3 runs × 6 floors with the authored Kaizz as before): SOAK OK, 18 floor visits, no growth in geometries or textures, heap within 8 MB, shader programs kept across floor changes.

**Not measured:** frame time, load time and memory on the Steam Deck or any real GPU.

### 7.25 Character Stage 5 — Ilunë (authored) — measured

**What changed.** Ilunë is the sixth and last hero with an authored file (`public/models/heroes/ilune.glb`), and the first faceless one (`face: 'veil'`: no morph targets; the clip's expression sets the veil's glow). In a run the player is the skinned LOD1 (3 meshes, 55 joints, 3,744 triangles). In the select the hero is the LOD0 (11,954 triangles, no morph targets). Production build under SwiftShader (§1); the run figures compare with §7.24.

**Run draw calls** (`node e2e/renderstats.mjs --check --hero char.ilune`, and the same with `--query heroAsset=off`):

| Preset | Scene | Procedural → authored calls | Triangles (procedural → authored) | Programs (procedural → authored) |
|---|---|---|---|---|
| Low | empty combat room / 10 enemies + multishot / boss phase 3 | 33 → 23 / 98 → 88 / 65 → 55 | 24,955 → 26,955 / 34,447 → 36,447 / 37,147 → 39,147 | 38 → 40 |
| Medium | same | 46 → 36 / 111 → 101 / 78 → 68 | 24,968 → 26,968 / 34,460 → 36,460 / 37,160 → 39,160 | 38 → 40 |
| High, Ultra | same | 67 → 48 / 167 → 148 / 104 → 85 | 33,292 → 37,456 / 46,326 → 50,490 / 44,872 → 49,036 | 44 → 47 |

- RENDER CHECK OK on both runs: 12 scenes within budget (highest 167 of 280, procedural), every row measured the expected model, the perf overlay matching the renderer. The default run (authored Kaizz) on this build: RENDER CHECK OK, 23 / 88 / 55 calls at Low.
- In the empty room the authored Ilunë draws the same 23 / 36 / 48 calls as the other authored heroes. It saves 10 calls a scene (19 with shadows) over the procedural model and adds 2,000 triangles (4,164 with shadows).
- The authored LOD1 has 180 fewer triangles than Sefa's: the empty room has 26,955 triangles at Low against 27,135 with Sefa.

**Hero select with every hero unlocked** (1920×1080, Kaizz focused; a profile with all six heroes unlocked written in the save's own envelope before boot; scratch script, as in §7.19):

| Preset | Default profile (Kaizz + 5 statues) | Every hero unlocked (all six authored) | Ceiling |
|---|---|---|---|
| Low | 47 calls · 16,514 tris | 34 calls · 71,935 tris | 180 |
| Medium | 60 · 16,527 | 47 · 71,948 | 195 |
| High, Ultra | 126 · 35,197 | 71 · 142,622 | 280 |

With everyone unlocked, the authored Ilunë adds 3 calls at Low and Medium and saves 6 at High against Sefa as the last authored hero (§7.24: 31 / 44 / 77), and adds 11,954 triangles (22,328 with shadows). Geometries 26 and textures 43 on High with everyone unlocked (72 and 21 by default); 27 programs at High.

**Load** (Chromium + SwiftShader, dev server; three runs, each the median of 5): fetch 7.5–9.5 ms, validation 1.2–1.4 ms, parse 12.6–15.3 ms (32–42 ms on the first, cold parse of each run), LOD1 instance 0.6–0.7 ms, LOD0 instance 0.6–0.8 ms. Within the spread measured for Sefa (§7.24); the container's variance does not allow ranking the two.

**File and GPU memory.** The file is 1,207,432 B (budget 1,500,000): animation is 266 KB of it (12 clips, 1,980 channels; the post pass keys the skirt panels, the train, the weft, the wheel and the veil on every frame of the base clips). GPU memory, estimated from buffer sizes: about 0.86 MB (LOD0 geometry 0.45 MB, LOD1 0.15 MB, palette 0.26 MB), the smallest of the six heroes because a faceless LOD0 has no morph-target texture (Sefa's is 1.39 MB).

**Soak** (`node e2e/soak.mjs`, 3 runs × 6 floors with the authored Kaizz as before): SOAK OK, 18 floor visits, no growth in geometries or textures, heap 20.8–24.4 MB (within 8 MB), shader programs kept across floor changes.

**Not measured:** frame time, load time and memory on the Steam Deck or any real GPU.

### 7.26 Hub H3a — the Weavers' Hearth floor in the simulation — measured

**What changed.** A new floor kind `'hub'`: the Hearth is read from an authored 37×35 layout (614 walkable tiles, one room, 11 station interactables, no enemies, doors or hazards). In the Hearth, `World.update` copies the input into one reused object with cast and strike cleared, so the hub path allocates nothing per tick for its input. Nothing changes on other floors (the `'hub'` branches are skipped there; `npm run bench` below). Node, the container's CPU; a scratch Vitest file, three runs.

| Measurement | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| Hearth floor generation, 200 seeds (avg / p50 / p99 / max) | 0.113 / 0.066 / 0.907 / 0.981 ms | 0.116 / 0.066 / 0.950 / 1.118 ms | 0.113 / 0.064 / 0.856 / 0.993 ms |
| Hearth tick, 3,600 ticks with cast held, strike, dash and Interact pressed (avg / p50 / p99 / max) | 0.009 / 0.006 / 0.038 / 2.388 ms | 0.009 / 0.006 / 0.036 / 1.980 ms | 0.009 / 0.006 / 0.041 / 1.606 ms |

- Generation is the same work for every seed (the layout is authored), well inside the 50 ms floor budget. The isolated 1.6–2.4 ms tick maxima are single ticks in 3,600; their cause was not profiled.
- `npm run bench` after the change: 12/12 passed (for example stress forest 60 avg 0.077 ms, p99 0.358 ms; 1500 projectiles avg 0.188 ms, p99 0.602 ms), within the spread of §7.25's runs.

**Not measured:** rendering. The Hearth has no look, props or NPC rigs yet (step H3b), so there are no draw calls, captures or soak figures for it.

### 7.27 Hub H3b — the Weavers' Hearth look, set pieces and NPCs — measured

**What changed.** The Hearth gets its look (`biome.hearth`), a `HearthView` with the set pieces and two NPC rigs, prompts, a hub HUD and the menu backdrop. The set pieces are batched: every static prop is one mesh with one material (colors in vertex colors), the fire, veils and small glows are three unlit meshes, and each NPC is a few meshes. `HearthView.update` writes transforms and three material colors and allocates nothing; the backdrop's camera loop writes into the view's existing offset object.

**HearthView alone** (node, a scratch Vitest file, the authored layout): 13 draws (cap `HEARTH_LOOK.maxDraws` 16), 8,260 triangles, built in 36.6 ms once per Hearth entry, `update` 0.0011 ms per call.

**Draw calls** (`node e2e/renderstats.mjs --check --hearth`, authored Kaizz, headless Chromium with software WebGL in the container): RENDER CHECK OK, 28 scenes within budget, the perf overlay matches the renderer.

| Preset | Hearth scenes: arrival / forge / stall / seam arc (draws, budget) | Triangles | Programs | Combat scenes: empty / 10 enemies + multishot / boss phase 3 |
|---|---|---|---|---|
| Low | 33 / 27 / 31 / 24 (180) | 25k–29k | 43 | 23 / 88 / 55 |
| Medium | 46 / 40 / 44 / 37 (195) | 25k–29k | 43 | 36 / 101 / 68 |
| High | 57 / 51 / 55 / 48 (280) | 37k–41k | 49 | 48 / 148 / 85 |
| Ultra | 57 / 51 / 55 / 48 (280) | 37k–41k | 49 | 48 / 148 / 85 |

- The Hearth is the lightest floor in the game: no enemies, one particle (idle), at most 57 draws on High against 148 for the busiest combat scene. The combat scenes did not change.
- Thinning the ring of pillars (`kit.ringDensity` 0.2) changed triangles, not draws (the pillars are one instanced mesh): the run before it measured the same draw ranges with 26k–33k triangles on Low and 38k–44k on High.
- The FPS and frame times the overlay prints in this container (1–4 FPS) come from software rendering and say nothing about a GPU.

**Soak** (`node e2e/soak.mjs --hearth`: the Hearth before each of 3 runs × 6 floors): SOAK OK, 21 floor visits plus 3 Hearth visits. Each Hearth visit: 36 geometries, 6 textures, 43 programs (Low); no growth in geometries or textures; heap 19.7–24.8 MB over the whole soak (within 8 MB). Entering the Hearth compiles 6 programs that only the Hearth uses (its prop and NPC materials), and they are released when a run floor replaces it; the soak caps this at 8 per entry (`HEARTH_ENTRY_PROGRAMS_MAX`) and counts the run's floors separately (3 programs over run 3's 6 floor changes). All compiles fall inside the transition's precompile.

**Menu backdrop.** The menu now shows the Hearth from boot, so the Hearth's programs are compiled at boot (43 programs before the first run, against 40 with the Forest backdrop) and starting a run from the menu compiles the run floor's programs during the transition, as entering the Hearth does.

**CPU** (`npm run bench`, node): 12/12 passed, for example stress forest 60 avg 0.066 ms, p99 0.154 ms; 1500 projectiles avg 0.211 ms, p99 0.983 ms; stress 60 enemies avg 0.126 ms, p99 0.260 ms; level chunk cull avg 0.031 ms, p99 0.074 ms; generateFloor avg 7.7 ms, p99 27.4 ms over 40 seeds (within the 50 ms floor budget; this figure moves between runs, 6.4 ms avg in the previous run of this step).

**Not measured:** frame time, GPU time, load time and memory on the Steam Deck or any real GPU; the NPC idles' cost on a real device.

### 7.28 World boundary — measured

Per-biome instanced scenery past the map edges. Full tables, method and limits: `docs/world/WORLD_BOUNDARY_QA.md` §5.

- **Draws:** +3 to +4 on Low, +4 to +7 on Medium–Ultra. `renderstats --check` OK on all floors; the busiest scene (Ruins, 10 enemies) is at 137/180, 153/195 and 211/280.
- **Triangles, whole frame, 10 enemies on Medium:** 37–46k → 53–62k.
- **Floor build (Node):** +6 to +34 ms once per floor (Forest 91.8 → 125.4 ms), after a planner speed-up with byte-identical plans.
- **Chunk cull:** about 0.03 → 0.06 ms per frame. No new allocation.
- **Soak:** OK, 21 floor visits, no growth in geometries or textures.
- **Not measured:** frame time, GPU time and memory on the Steam Deck or any real GPU.

### 7.29 Visual overhaul, first slice — measured

Draw calls stayed level; triangles rose 2.5 to 5.6 times in the Forest. New triangle limits per preset are checked by `renderstats --check`. Tables and limits: `docs/visual-overhaul/RENDER_BUDGET.md`. **Not measured:** frame time and memory on any real GPU.
