# KAIZZESCAPE — Low-Power and Mobile World Optimization

> World Evolution: performance of the world on modest hardware.
> **Scope (open question for the owner):**
> - The approved low-power target is the **Steam Deck** (decision Q2).
> - The game runs in a browser, but it has **no touch input**, so phones cannot play it today (`QA_WORLD_REPORT.md` W-P0-scope).
> - This plan treats "mobile" as *modest and low-power hardware*: Deck, integrated GPUs, old laptops, and phones' GPUs as a stress reference.
> - Touch controls would be a separate project, with its own approval.

## 1. Baseline (measured, `QA_WORLD_REPORT.md` §3)

| Measure | Value | Note |
|---|---|---|
| Draw calls, quiet room | 35–40 (65 in the shop) | Low ceiling 180, Medium 195 |
| Triangles drawn, quiet room | 181k (Forest) – 236k (Citadel); 39k (Heart) | Constant across rooms: the whole floor is drawn (W-P1-3) |
| Level build, CPU | 71–117 ms average, ≤ 190 ms max | Node on the shared CPU; GPU upload not included |
| Generation | 4–5.5 ms average, p99 ≤ 22 ms | — |
| Run start | 360–477 ms | SwiftShader, hero file loaded |
| Shader programs | 38–39 | Precompiled with the floor |
| Download | 4.9 MB `dist/`; environment textures and audio 0 B | — |
| Frame time, FPS, memory on a device | **not measured** | No device in this environment |

### 1.1 After Phase 3a (measured, `QA_WORLD_REPORT.md` §7.1)

| Measure | W1 | W3a |
|---|---|---|
| Draw calls, quiet room | 35–40 (65 in the shop) | unchanged |
| Triangles drawn, quiet room (whole frame, Medium) | 181k–236k (Heart 39k) | 12k–42k; Forest combat room 27,881 |
| Static level triangles in the camera's view (Node, combat room avg) | the whole level: 160k–213k | 19,945 (Forest) – 33,856 (Citadel) |
| Level build, CPU (A/B median, Forest) | 79.8 ms | 77.0 ms (within noise) |
| Per-frame cull, CPU | — | 0.046–0.053 ms avg, p99 ≤ 0.18 ms, no measurable allocation |
| Frame time, FPS, memory on a device | not measured | **not measured** |

Every biome's level now fits the Low budget below (≤ 60k level triangles) in every room of the tour.

## 2. Profiles

The four presets stay (`src/data/quality.ts`) and the manual choice always wins. "LOW / MEDIUM / HIGH" from the master prompt map to Low / Medium / High; Ultra stays for strong PCs.

| Budget | Low | Medium | High / Ultra |
|---|---|---|---|
| Triangles drawn, level | ≤ 60k | ≤ 90k | ≤ 140k |
| Draw calls (scene ceiling, existing) | 180 | 195 | 280 |
| Pixel ratio cap × resolution | 1.5 × 0.75 (existing) | 1.5 × 1 | 2 × 1 |
| Shadows | off | off | on |
| Ambient particles (`VFX_GUIDELINES.md` §3) | 0 | ≤ 12 | ≤ 24 |
| Instanced ambient life | 0 | ≤ 32 | ≤ 64 |
| Background layer | silhouettes only | full | full |
| Light pools | on (one draw) | on | on |
| Dynamic resolution floor | 0.6 | 0.7 | 0.8 |

The triangle budgets are targets for the level after Phase 3a. They are checked by the world tour, not by a device.

## 3. Plan

| Step | Change | Phase |
|---|---|---|
| 1 | Chunk the level's instanced meshes by grid region, so frustum culling rejects off-screen rooms | 3a — **Done** (packed chunks, §3.1) |
| 2 | Top-face floor; fewer segments and no hidden faces on pebbles, trees and ring props | 3a — **Partial**: hidden faces removed from floor, cliffs, trunks, canopies, grass; pebbles and other ring props only culled |
| 3 | Per-preset switches for every world addition (table above); Low turns ambient life off first | 4–6 |
| 4 | **Startup probe:** pick the first preset on first boot only. The player can change it at any time | 7 |
| 5 | **Frame-time governor:** dynamic resolution within the profile's floor | 7 |
| 6 | Spread the floor build over frames behind the floor transition, if a device shows a hitch | 7 (only if measured) |

### 3.1 Step 1 as built: packed chunks (justification and risks)

**Why not split meshes per region.** Splitting lets three.js cull, but each visible region of each prop kind becomes its own draw call. The camera sees about 40×40 tiles, so with 10–13 kinds that is about +30 draw calls per view. The 10-enemy scene on Low (96 draws) would then come close to the 135 limit (75% of 180).

**What was built (`src/render/chunkCuller.ts`).**
- Every static mesh of at least 48 instances, plus the ground plane, keeps one draw call.
- At build time its instances (or the plane's triangles) are sorted by 8×8-tile ground chunk. A copy of the sorted data is kept on the CPU, with each chunk's bounds widened by 2 tiles for shadows.
- Each frame, after the camera moves, every chunk is tested against the frustum (about 1,600 box tests in the Forest). Only when a mesh's set of visible chunks changes are those chunks copied to the front of its buffers. Then `count` (instanced) or the draw range (ground plane) is set, and only that range is uploaded.

**Risks and how they are handled.**
- *A visible piece is dropped.* Bounds are the union of each instance's transformed bounding box. A test compares the drawn set with the exact per-instance frustum test from four camera positions, and the pixel diff of 32 tour views shows no geometry change.
- *A shadow from off screen goes missing.* Bounds are widened by 2 tiles. The longest static shadow is about 1 m: a 1.9 m block under the steepest key light.
- *Hazard tint lost.* The floor's colors are written through the culler (`setInstanceColor`), and a test recolors a tile out of view, then moves the camera onto it.
- *Per-frame cost or garbage.* About 0.05 ms per frame, with no measurable allocation (`npm run bench`). The upload range object is reused.
- *Upload bursts on weak devices.* Each repack uploads only the drawn range, which is at most the size of the old full buffer. This is not measured on a device.

**Startup probe (step 4).** It runs once, and its answer is saved in the settings:
- It does not rely on the user agent alone. The user-agent string is at most one weak hint.
- It renders the menu backdrop for about 2 s and measures the frame time.
- It reads WebGL capabilities: `MAX_TEXTURE_SIZE`, `MAX_SAMPLES`, float render targets.
- It reads `navigator.hardwareConcurrency` and, where present, `deviceMemory`.
- It reads the unmasked renderer string as a hint only.

**Frame-time governor (step 5):**
- Lowers the internal resolution in 0.05 steps when the 1-second p90 frame time exceeds the target (16.7 ms, or 25 ms in a 40 Hz mode), and raises it after 5 s under 80 % of the target.
- Changes are rate-limited so the image does not pump.
- It never changes the preset by itself; it can suggest one in the settings.

## 4. Acceptance

- Each step is measured before and after with `npm run world:baseline` and `node e2e/worldtour.mjs`. Draw ceilings are checked with `node e2e/renderstats.mjs --check`, and leaks with the soak.
- Real frame times are reported only when measured on a named device (Deck, a laptop with an integrated GPU, a phone with a gamepad). Until then every device row says "not measured".
- No reduction may hide gameplay information: telegraphs, hazards, pickups and enemies are never culled while on screen.
