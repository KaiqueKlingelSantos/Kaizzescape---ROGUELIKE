# KAIZZESCAPE — Biome Boundary Design

Status: implemented for every floor in the game (6 run biomes and the Weavers' Hearth), 2026-12-17. Owner review
of the look is pending (`WORLD_BOUNDARY_SYSTEM.md` A9).
System: `WORLD_BOUNDARY_SYSTEM.md`. Data: `src/data/boundary.ts` (`BIOME_BOUNDARY`). Measurements:
`WORLD_BOUNDARY_QA.md`.

Every piece below is built from four procedural primitives (cone, cylinder, faceted blob, box) with flat vertex
colors, in code. No external model, texture or scan is used, and no shape copies another game
(`docs/ASSET_LICENSES.md`, "World boundary kits").

## 1. Shared structure

Each biome kit has the same three layers, so the same rules (`PROCEDURAL_BOUNDARY_GENERATION.md`) apply everywhere:

| Layer | Role | Distance from walkable space (tiles) | Lattice spacing |
|---|---|---|---|
| Mass | The silhouettes that fill the space between and around rooms: they decide the biome's identity at a glance. | 3 and beyond (some kinds 4+) | 1.9–2.6 m |
| Transition | Low pieces at the foot of the plateau that hide the cliff line and soften the edge: never taller than the floor's view strip allows. | 2–10 | 1.5–1.8 m |
| Detail | Small accents, some with a dim emissive glow (≤ 0.55, under the decor cap of 0.6 in `VALUE_BANDS.emissiveMax`). | 2–12 (motes: all) | 1.6–3.2 m |

Shared value rules (all measured, `WORLD_BOUNDARY_QA.md` §4):

- The play floor stays the brightest environment value: the boundary median is at most 1 / 1.5 of the room floor.
- Nothing reads as black: the ground under the boundary, the mist and the far fog are lifted above near black.
- Pieces next to the rooms are shaded like the ground under the plateau (`ground.nearShade`, 0.6), far pieces keep
  full value, so the edge of the play area has the strongest contrast.
- Saturation stays low on mass pieces; only detail glows carry the biome's accent color, dimly.

## 2. Kits

### Forgotten Forest — a dark pine wood

| Layer | Kinds | Presets |
|---|---|---|
| Mass | `forest.pine` (three stacked cones on a trunk), `forest.broadcrown` (faceted crowns on a trunk), `forest.snag` (dead leaning trunk) | pine, broadcrown: all; snag: Medium+ |
| Transition | `forest.boulder`, `forest.bush`, `forest.log` (lying) | boulder, bush: all; log: Medium+ |
| Detail | `forest.glowcap` (mushroom cluster, green glow 0x9dff5c at 0.45) | Medium+ |

Reads as: a continuous canopy past the rooms, groves and clearings (cluster noise), roots and rocks at the cliff.

### Abyssal Catacombs — a drowned cavern

| Layer | Kinds | Presets |
|---|---|---|
| Mass | `cata.rockwall` (faceted rock walls), `cata.stalagmite` (cone clusters) | all |
| Transition | `cata.scree` (stone and bone scree), `cata.fissure` (split ground slabs) | scree: all; fissure: Medium+ |
| Detail | `cata.crystal` (pale blue crystal shards, 0x7fa8ff at 0.45) | Medium+ |

Reads as: the halls are cut into living rock; stalagmites rise from the dark between them.

### Crimson Citadel — the fortress around the keep

| Layer | Kinds | Presets |
|---|---|---|
| Mass | `cit.rampart` (broken ramparts), `cit.tower` (tower stumps under oxblood roofs) | all |
| Transition | `cit.rubble` (tumbled blocks), `cit.stair` (broken stairs) | rubble: all; stair: Medium+ |
| Detail | `cit.ember` (dying embers, 0xff6a3a at 0.5) | Medium+ |

Reads as: the fortress continues past the playable halls, in ruins. Crimson stays on banners and the boss; the
boundary is dark stone with few warm embers, so telegraphs keep their hue band.

### Arcane Ruins — the drowned academies

| Layer | Kinds | Presets |
|---|---|---|
| Mass | `arc.column` (standing columns), `arc.arch` (standing arches), `arc.statue` (a robed scholar, primitive shapes only) | column, arch: all; statue: Medium+ |
| Transition | `arc.blocks` (stacked blocks), `arc.ivy` (ivy climbing the stone) | blocks: all; ivy: Medium+ |
| Detail | `arc.crystal` (pale cyan crystals, 0x9ad8ff at 0.45) | Medium+ |

Tone is 0.95 (the lowest): the cool stone reads bright under the key light, and the boss-room corner needed the
lower value to keep the floor 1.5× brighter.

### Void Dimension — where the world came apart

| Layer | Kinds | Presets |
|---|---|---|
| Mass | `void.island` (broken islands of floor, lifted 0.6–1.8 m), `void.monolith` (tall crystal monoliths) | all |
| Transition | `void.debris` (floating debris, lifted 0.3–1.3 m) | all |
| Detail | `void.mote` (floating light motes, 0xc8b0ff at 0.55, lifted up to 2.4 m) | all (Low included) |

The Void keeps its abyss, but as a deep violet mist with floating stone, not as black. Motes stay on Low because
they are what reads as "depth" in an otherwise empty biome.

### Prison Heart — the loom-prison

| Layer | Kinds | Presets |
|---|---|---|
| Mass | `heart.loomframe` (frames strung with thread), `heart.chainpillar` (chained pillars), `heart.cage` (empty cages) | frame, pillar: all; cage: Medium+ |
| Transition | `heart.tangle` (tangles of cut thread) | all |
| Detail | `heart.wisp` (drifting mint wisps, static, 0xb8ffc8 at 0.45) | Medium+ |

### Weavers' Hearth (hub) — a sheltered dell

| Layer | Kinds | Presets |
|---|---|---|
| Mass | `hearth.elm` (broad crowns), `hearth.cypress` (tall dark cones), `hearth.stone` (standing stones) | elm, cypress: all; stone: Medium+ |
| Transition | `hearth.hedge` | all |
| Detail | `hearth.firefly` (warm specks, 0xffc070 at 0.5) | Medium+ |

The hub floor is lit mostly by the fire on its west side, so its east and south edges are the dimmest floor in the
game (median luminance about 0.02). The elm crowns were darkened and the cypress cones lifted so those edges keep the
1.5× ratio without the trees turning black.

## 3. Biomes the request named that the game does not have

The request lists volcanic biomes (basalt, ash, fissures, few emissives). The game has no volcanic biome
(`BIOME_DESIGN.md` §2 lists proposals that need the owner's approval). When one is approved it gets its own kit in the
same three layers: basalt columns and cooled flows (mass), ash drifts and cracked slabs (transition), and rare dim
magma seams as the only emissive (detail, ≤ 0.6, never pulsing faster than 3 Hz). No code changes are needed: a new
biome id with a kit is enough, and `tests/boundary.test.ts` refuses a biome without one.

## 4. How to add or change a kit

1. Add or edit the entry in `BIOME_BOUNDARY` (`src/data/boundary.ts`): kinds with `layer`, `bands`, `weight`,
   `density`, `scale`, `minPreset`, and `parts` built from `cone`, `cyl`, `blob`, `box`.
2. Run `npx vitest run tests/boundary.test.ts`: kit shape, occlusion rule, coverage, determinism, preset subsets and
   near-room shading are checked for every biome.
3. `npm run build && node e2e/boundary-probe.mjs --biomes <id> --check` for the value rules (A1, A8), then
   `node e2e/renderstats.mjs --check` for the draw budget.
