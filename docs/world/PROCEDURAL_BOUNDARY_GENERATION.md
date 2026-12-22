# KAIZZESCAPE — Procedural Boundary Generation

Status: implemented, 2026-12-17. Code: `src/render/boundary.ts` (pure planner, no three.js),
`src/render/boundaryView.ts` (meshes), `src/data/boundary.ts` (kits and constants). Tests: `tests/boundary.test.ts`.

## 1. Inputs and outputs

`planBoundary(floor, kit, { preset, pitchDeg, groundY })` reads the generated `Floor` (tile map and seed) and the
biome's kit, and returns a `BoundaryPlan`: the distance field over the map plus a 32 m margin, and for each kind
of piece a list of `{ x, y, base, s, rot, tiltX, tiltZ, shade }`. The level view builds one `InstancedMesh` per
kind from it.

The planner runs after generation and only reads its result. Generation, the tile map, collision, navigation,
encounters, rewards and the simulation are untouched (no file under `src/sim` or `src/world` changed), so floor
digests and every generation test are unchanged.

## 2. Steps

1. **Distance field.** Multi-source BFS (Chebyshev) from every tile that is not `Wall` over the map plus
   `BOUNDARY.margin` (32) tiles on each side. Walkable, door, secret-wall, hazard and rift tiles are sources (d = 0).
2. **Lattice per layer.** For each layer (mass, transition, detail) a square lattice with the kit's spacing covers
   the extended map; each cell holds one candidate, jittered inside its cell by a hash of (cell, layer salt, floor
   seed). No candidate where d < `BOUNDARY.minDistance` (2).
3. **Kind.** Among the layer's kinds whose distance band contains d, one is picked by weight with a hash. The pick
   does not depend on the preset, so a cell holds the same kind on every preset.
4. **Presence.** The candidate survives if `hash < density × cluster × far × preset`:
   - `cluster`: value noise at the kit's scale (9–12 m), smoothstepped, so pieces gather into groves with clearings
     between them;
   - `far`: `far.mul` beyond d = `far.from` (14);
   - `preset`: `BOUNDARY.density` (Low 0.55, Medium 0.8, High and Ultra 1), and kinds below their `minPreset` are
     skipped.
   Because the hash is the same on every preset and only the threshold moves, **Low ⊆ Medium ⊆ High ⊆ Ultra**
   (tested).
5. **Scale, lift, rotation, tilt** from further hashes, within the kind's ranges.
6. **Occlusion rule.** Close to walkable space, the planner measures the clearance along the camera's view direction
   (−1, −1)/√2 in 0.1 m steps, the piece's width wide. The piece's view strip (`top / tan 52° + radius`) plus a
   0.4 m margin must fit; otherwise the scale is reduced, and if even the kind's smallest scale does not fit the piece
   is dropped. The extent of a kind is conservative: rotated parts use their bounding sphere, tilt widens the radius.
7. **Shade.** 0.85–1.12 per piece (hash), times the near-room factor `nearShade + (1 − nearShade) ×
   smoothstep(2, 7, d)`.

## 3. Determinism

Every random value is `hash(cell i, cell j, salt, floor.seed)`: no `Math.random`, no iteration over hash maps, no
time. The same floor always gives the same plan, two seeds give different plans, and the plan does not depend on
the order in which biomes or presets are built (tested).

## 4. Gameplay guarantees and their tests

| Guarantee | Test (`tests/boundary.test.ts`) |
|---|---|
| No piece on or next to the play area (no source tile in the 1-tile ring around a piece). | per biome, two seeds |
| No piece hides a walkable tile from the camera (view strip, piece width, 0.2 m samples). | per biome; a mutation check (disabling the rule) makes all 7 fail |
| The boundary reaches past the widest camera footprint (21:9 + look-ahead + shake + ground depth). | margin test |
| Space around rooms is filled: ≥ 70 % of wall cells 3–10 tiles out have a mass piece within 2.5 m. | coverage test |
| Pieces near the rooms are darker than far pieces (near/far mean shade ≤ nearShade + 0.15). | shading test |
| Same plan for the same floor; different for another seed. | determinism test |
| Lower presets are subsets of higher ones; Low keeps over 30 % of High. | preset test |

Pieces have no collision and no shadows, so projectiles, enemies and the hero are never blocked or hidden by them;
enemies and pickups only exist on walkable tiles, which the occlusion rule keeps visible.

## 5. Cost

Planning is linear in the extended map area (about 190 × 215 cells for a run floor) per layer, plus the clearance
walk for candidates near walkable space. Measured build cost is in `WORLD_BOUNDARY_QA.md` §5.
