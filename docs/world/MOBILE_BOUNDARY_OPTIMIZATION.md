# KAIZZESCAPE — World Boundary: Low-Power Optimization

Status: built with the boundary system (WB3–WB4, 2026-12-17). Every number below was measured in this container,
except where a row says **not measured**. Full tables: `WORLD_BOUNDARY_QA.md` §5.
Related: `WORLD_BOUNDARY_SYSTEM.md` (architecture), `MOBILE_WORLD_OPTIMIZATION.md` (the world's budgets and presets).

**What this container can measure and what it cannot.** It runs headless Chromium with software WebGL. Draw calls,
triangles, programs, geometries and textures come from the renderer and are exact. CPU costs come from Node. Frame
time, GPU time, memory and battery on a phone, the Steam Deck or any real GPU are **not measured**: the FPS that
software rendering prints (1–4 FPS) says nothing about a device. No device result is claimed here.

## 1. How the boundary stays cheap

| Choice | Effect |
|---|---|
| One `InstancedMesh` per piece kind (`src/render/boundaryView.ts`) | 3–7 draw calls per floor, whatever the number of pieces (663–9,014 per floor). |
| Each kind's parts merged into one geometry, colors in vertex colors, no UVs | No texture: 0 B of texture memory. All plain kinds share one material; each glow kind adds one material with the same shader. |
| Brightness per instance (`instanceColor`) | Distance shading and biome tone cost no extra material, pass or texture. |
| Flat-shaded primitives (cones, cylinders, boxes, low icospheres) | 8–264 triangles per piece kind at full detail (`§3`). |
| No shadows (`castShadow` and `receiveShadow` off) | The boundary adds nothing to the shadow pass on High and Ultra. |
| No collision, no simulation | Nothing per frame on the CPU except the chunk cull shared with the level. |
| Static, chunk-culled | Kinds with ≥ 48 instances go through the level's chunk culler (`MOBILE_WORLD_OPTIMIZATION.md` §3.1): only the chunks in the camera's view are drawn. Smaller kinds are culled whole by three.js. |
| Planned once per floor load | The planner runs in the `LevelView` constructor, behind the floor transition; nothing is rebuilt while playing. |
| Glows are emissive vertex color, not lights | No dynamic light is added. Each glow stays under the decor emissive cap (0.6) and does not pulse, so "Reduce flashing" has nothing to change. |

## 2. Quality presets

Same layers on every preset; density and the smallest kinds change. Lower presets place a strict subset of the
higher ones' pieces (`tests/boundary.test.ts`, preset subset), so switching presets never moves a piece.

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Density multiplier (`BOUNDARY.density`) | 0.55 | 0.8 | 1 | 1 |
| Kinds drawn | `minPreset: 'low'`: the mass silhouettes and the main transition kind (the Void also keeps its motes) | all | all | all |
| Geometry | light (LOD 1, §3) | full | full | full |
| Ground plane, mist, fog, reach 32 m | yes | yes | yes | yes |

Kinds drawn per floor (measured, `planBoundary` over 8 seeds per run biome and the Hearth's layout):

| Floor | Low | Medium–Ultra | Pieces Low / Medium / High |
|---|---|---|---|
| Forgotten Forest | 4 | 7 | 3,280 / 5,572 / 6,901 |
| Abyssal Catacombs | 3 | 5 | 2,847 / 4,695 / 5,849 |
| Crimson Citadel | 3 | 5 | 2,263 / 3,682 / 4,576 |
| Arcane Ruins | 3 | 6 | 2,214 / 4,213 / 5,228 |
| Void Dimension | 4 | 4 | 4,968 / 7,202 / 9,014 |
| Prison Heart | 3 | 5 | 663 / 1,171 / 1,459 |
| Weavers' Hearth | 3 | 5 | 804 / 1,377 / 1,729 |

**Why Low never shows black.** The black came from the ground, the fog and the grade (`WORLD_BOUNDARY_SYSTEM.md`
§1.3), not from missing pieces. Those fixes are the same on every preset; Low only thins the pieces on top. Measured:
the Low probe meets A1 at 16:9 on every floor (`WORLD_BOUNDARY_QA.md` §4).

## 3. Light geometry on Low (LOD 1)

`buildBoundaryMeshes(plan, kit, lod)`: on Low (`quality === 'low'` in `LevelView`), blobs use a 20-face icosahedron and
cones and cylinders at most 5 sides. Same pieces, same positions and scales, fewer faces. A test checks that every kind
over 100 triangles is at least halved, that no kind gains faces, and that silhouettes keep their size (height
> 85 %, width > 80 % of full detail).

Triangles per piece, full → light (measured from `kindGeometry`):

| Floor | Kinds (full → light) | Light / full, whole kit |
|---|---|---|
| Forest | pine 45 → 35, broadcrown 264 → 80, snag 52, boulder 60, bush 60, log 48 → 40, glowcap 56 | 0.65 |
| Catacombs | rockwall 180 → 60, stalagmite 17 → 15, scree 84, fissure 36, crystal 15 | 0.63 |
| Citadel | rampart 48, tower 72 → 45, rubble 44, stair 48, ember 40 | 0.89 |
| Ruins | column 64 → 44, arch 88 → 64, statue 52 → 49, blocks 36, ivy 60, crystal 8 | 0.85 |
| Void | island 111 → 49, monolith 20, debris 60, mote 20 | 0.71 |
| Prison Heart | loomframe 84, chainpillar 96 → 80, cage 84, tangle 56, wisp 40 | 0.96 |
| Hearth | elm 264 → 80, cypress 28 → 25, stone 24, hedge 100 → 40, firefly 20 | 0.43 |

Kinds built from boxes cannot get lighter without changing their shape, so the Citadel and the Prison Heart save
little. The Low preset's real saving there is density (0.55) and the dropped kinds.

## 4. CPU cost per floor load (Node, measured)

`planBoundary` + `buildBoundaryMeshes`, average over 8 seeds (one for the Hearth), after one warm-up call:

| Floor | Plan, Low / Medium / High (ms) | Build meshes (ms) |
|---|---|---|
| Forest | 15.3 / 10.3 / 10.2 (max 30.3) | 3.1–5.1 |
| Catacombs | 6.1 / 7.2 / 7.8 | 1.6–3.0 |
| Citadel | 5.2 / 5.7 / 6.6 | 1.3–2.2 |
| Ruins | 5.3 / 6.3 / 6.7 | 1.3–2.8 |
| Void | 10.6 / 9.4 / 11.5 | 2.3–3.3 |
| Prison Heart | 1.5 / 2.0 / 2.0 | 1.0–1.3 |
| Hearth | 6.0 / 7.4 / 2.3 (one seed, noisy) | 0.7–2.6 |

Low runs first in each biome, so its figure includes JIT warm-up. This is a one-time cost inside the floor transition.
The whole `LevelView` build grows by 6 to 34 ms per floor (`WORLD_BOUNDARY_QA.md` §5.2). It is not spread over frames:
`MOBILE_WORLD_OPTIMIZATION.md` §3 step 6 says to do that only if a device shows a hitch, and no device has been measured.

## 5. GPU-side cost (renderer counts, measured)

Measured with `node e2e/renderstats.mjs --check` on every floor and preset, before (commit `85d2015`) and after;
tables in `WORLD_BOUNDARY_QA.md` §5. In short:

- **Draw calls:** + 3 to 4 on Low, + 4 to 7 on Medium–Ultra per scene. Every scene stays within `DRAW_BUDGET`
  (Low 180, Medium 195, High/Ultra 280); the busiest scene (Ruins, 10 enemies + twin multishot) is at
  137 of 180 on Low, 153 of 195 on Medium and 211 of 280 on High.
- **Programs:** + 0 or + 1 (the boundary material's shader variant). **Textures:** + 0. **Geometries:** one per kind
  drawn (+ 3 to 7), released with the floor (soak).
- **Triangles drawn:** the boundary is the largest new cost. See `WORLD_BOUNDARY_QA.md` §5 for the per-floor numbers
  and their position against the level triangle budgets of `MOBILE_WORLD_OPTIMIZATION.md` §2.

## 6. Not measured, and what would be done if a device needs it

| Item | Status | If a device shows a problem |
|---|---|---|
| Frame time, GPU time, memory, battery on the Steam Deck, a laptop iGPU or a phone | **not measured** | Measure first; do not tune blind. |
| Vertex cost of the boundary on a weak GPU | **not measured** | Use LOD 1 on Medium for pieces with d ≥ 10 (far band), then lower Medium's density. |
| Planner hitch at floor load | Node only (§4) | Spread the plan over the transition's frames (`MOBILE_WORLD_OPTIMIZATION.md` §3 step 6). |
| Overdraw of the boundary | not measured; the pieces are opaque, so no blending cost | — |
