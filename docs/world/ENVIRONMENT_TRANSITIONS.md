# KAIZZESCAPE — Environment Transitions

Status: implemented on every floor, 2026-12-17. System: `WORLD_BOUNDARY_SYSTEM.md`; kits: `BIOME_BOUNDARY_DESIGN.md`.

How the eye moves from the play floor to the far edge of the screen without meeting a hard line, a flat color or a
black pit. Every transition is a function of `d`, the Chebyshev distance in tiles from the nearest walkable tile,
so it follows rooms, corridors and room shapes exactly.

## 1. The cross-section

```
 play floor │ wall │ cliff ── transition ── mass ─────────── background ──────────── margin edge (32 m)
   d = 0    │  1   │  1–2   │     2–9      │ 3–12 (groves) │ 10+ (sparser, lifted)  │
 brightest  │ mid  │  dark  │ darkest band │  darker → full value with distance      │ never black
```

| Band | What changes with distance | Where it is set |
|---|---|---|
| d = 0 (floor, corridors) | Unchanged: the play floor keeps its band (0.035–0.11) and stays the brightest environment value. | `VALUE_BANDS.environment.floor` |
| d = 1 (walls, cliff skirts) | Unchanged. | `buildWalls`, `buildCliffs` |
| d = 2–3 (foreground) | Ring props as before, plus low transition pieces at the cliff foot. Pieces here are shaded at `nearShade` (0.6) because they sit in the plateau's shadow. | kit `transition` layer; `planBoundary` shade |
| d = 3–12 (midground) | Mass pieces in groves and clearings (cluster value noise, scale 9–12 m). Piece shade rises from 0.6× at d = 2 to full value at d = 7 (smoothstep). | kit `mass` layer, `cluster`; `planBoundary` |
| d ≥ 14 (background) | Mass density × `far.mul` (0.75–0.8): the masses thin out, so far silhouettes read against the lifted ground and mist instead of merging into a wall. | kit `far` |
| Ground, all d ≥ 1 | Color × `nearShade` (0.6) at d = 1 rising to 1 at d = 5, then lifted × `farLift` (1.5–1.7) by d = `liftAt` (9–10). Height jitter up to `relief` (0.2–0.4 m) from d = 2 to 5, so the ground is uneven but flat under the cliff. | `LevelView.buildTerrain`, kit `ground` |
| Atmosphere | Distance fog, background and height mist use the lifted, biome-colored tokens (`BIOME_LOOK[*].fog`), not near black. | `src/data/artDirection.ts` |

## 2. Why the brightness goes dark → light with distance

Next to the rooms the contrast has a job: the edge of the walkable area must be unmistakable. Far from the rooms the
job is the opposite: the screen corners must not be a black hole. So both the ground and the pieces start dark at the
plateau's foot and recover with distance, and the far atmosphere is lifted. Measured on all floors
(`WORLD_BOUNDARY_QA.md` §4): the room floor's median luminance is at least 1.5× the boundary's in every capture, and
no near-black region larger than 10 % of the screen remains.

## 3. Value rules (tested)

`VALUE_BANDS.environment.boundary` (`src/data/artDirection.ts`), checked by `tests/lighting.test.ts` and
`tests/art-direction.test.ts` for every biome:

| Token | Rule |
|---|---|
| `terrain.ground` | Relative luminance ≥ 0.012 (above near black) and ≤ 0.67 × the biome's darker floor tile. |
| `fog.height` (mist below the floor) | < 0.95 × the darker floor tile. In practice 0.6× (Forest, Ruins, Void), 0.75× (Hearth) or 0.9× (others), set from the measured floor-to-boundary ratio. |
| `fog.color` (distance fog and background) | ≥ 0.01. |
| Detail glows | ≤ 0.55 emissive, under the decor cap (0.6); static, so they never flash. |

The old "void" band (ground ≤ 0.012) is retired: it was the main cause of the black areas
(`WORLD_BOUNDARY_SYSTEM.md` §1.3, cause 1).

## 4. Transitions between biomes

Each floor is one biome, and floors change behind a loading transition, so there is no on-screen seam between two
biomes. The menu backdrop and the Hearth use the Hearth kit. If a future floor mixes biomes, the kit choice becomes
per room (nearest room's biome by `d`), with the same layer rules; not needed today.

## 5. What does not change

Combat lighting, room moods (combat, cleared, boss), the play floor, walls, doors, hazards, telegraphs and actors.
The final grade change (lift after contrast) does not change values above the crushed range except by a constant
`0.5 × lift × (contrast − 1)`, at most 0.0015 of the display range with the current tokens (lift ≤ 0.03,
contrast ≤ 1.10): under 0.5 % of a typical floor value (`WORLD_BOUNDARY_SYSTEM.md` §2.4; computed, not measured).
