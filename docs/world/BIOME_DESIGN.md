# KAIZZESCAPE — Biome Design

> World Evolution, Phase 2. Where each biome stands today and the identity it should reach.
> - **Today** columns describe the shipped build (`QA_WORLD_REPORT.md`).
> - **Target** columns are proposals: only the Forest (the pilot) is scheduled. The other biomes wait for Phase 8, one at a time, after the owner approves the pilot.
> - Palettes and value bands come from `docs/ART_BIBLE.md` §2–§3 and are not changed here.

## 1. Identity sheet per biome

Every biome needs eight distinct features (master prompt): palette, unique props, lighting, interactive elements, sound, obstacles, points of interest and an exploration reward.

### 1.1 The Forgotten Forest — pilot

*A forest that remembers every traveler it swallowed; its trees grow from the bones of the first wardens.*

| Aspect | Today | Target (pilot, `WORLD_ART_DIRECTION.md` §6.2) |
|---|---|---|
| Palette | Moss teal, umber, spectral lime accent | Unchanged; sub-zone floor patches stay inside the floor band |
| Unique props | Cone trees (one kind), grass, glowing mushrooms, stumps and rocks | Four ring silhouettes (conifer, broad oak, dead snag, root arch); band props: fallen logs, stone circles, lantern posts, warden bones half-swallowed by roots |
| Lighting | Warm key, cool rim, lime motes | Canopy-shadow drift, lantern and mushroom light pools, lit exits |
| Interactive | Secret wall; Thornbramble hazard | Bramble that spells burn or cut to open thread caches; the Lantern Circle challenge |
| Sound | Generative score (root D, 92 BPM) | Plus an ambience bed: wind in leaves, creaks, distant calls |
| Obstacles | Stump and rock clusters (four shapes) | Shape masks (glade, grove, ridge, hollow) with trunk pillars and root ridges as cover |
| Points of interest | Chest, shrine, shop | Plus caches, the Lantern Circle and one sub-zone landmark per room |
| Exploration reward | Treasure room, secret room | Plus caches (small, measured) and the Lantern Circle's reward |

### 1.2 The Abyssal Catacombs (Phase 8, proposed second)

*Ossuaries of the Sundered Choir; echoes of dead spells still walk and the bells still answer.*

| Aspect | Today | Target (proposal) |
|---|---|---|
| Props | Pillars, bones, ghost candles, coffins | Bell frames and hanging chains over the abyss (background), bone niches in the decor band, choir stalls |
| Lighting | Cold violet, candles | Candle pools, a slow light from bells that ring when the player passes (≤ 1 Hz swing) |
| Interactive | Black Water hazard | Bells that a spell rings to reveal a hidden niche (sound hint first) |
| Sound | Score (root A, 84 BPM) | Dripping water, distant bell overtones, wind through ossuaries |
| Shapes | Rectangles | Crypt rooms: aisles of pillars, apse ends, flooded halves (hazard as shape) |

### 1.3 The Crimson Citadel (Phase 8)

*The fortress of the Blood Regents, who bargained their veins for eternal watch.*

| Aspect | Today | Target (proposal) |
|---|---|---|
| Props | Spires, banners, braziers, blocks | Broken battlements in the background, weapon racks and vein-glass windows in the band |
| Lighting | Ember key, braziers | Brazier pools; slow ember drift |
| Interactive | Bloodfont hazard | Portcullis seams that open side caches when a lever is struck |
| Sound | Score (root C, 104 BPM) | Wind on stone, distant drums, brazier crackle |
| Shapes | Rectangles | Courtyards, cross halls, raised daises (walkable stepped floor read by value only) |

### 1.4 The Arcane Ruins (Phase 8)

*The academies where the first Weavers learned to write reality, and where they were caged.*

| Aspect | Today | Target (proposal) |
|---|---|---|
| Props | Shelves, pages, crystals | Floating book stacks in the background, reading desks and orreries in the band |
| Lighting | Periwinkle glyph light | Glyph pools; pages that drift up near crystals |
| Interactive | Unstable Glyph hazard | Glyph locks: three glyphs lit by spells open a sealed study (optional challenge) |
| Sound | Score (root E, 96 BPM) | Page rustle, low hum of crystals, distant chimes |
| Shapes | Rectangles | Libraries (shelf aisles), lecture rings, split-level studies |

### 1.5 The Void Dimension (Phase 8)

*The space between spells, where the Hollow Sovereign waits for the Loom to be rewoven.*

| Aspect | Today | Target (proposal) |
|---|---|---|
| Props | Shards, rubble, crystals; chasm tiles | Slow-drifting shard islands in the background; thread anchors in the band |
| Lighting | Pale violet | Very low light; motes falling into chasms (already there) carry the life |
| Interactive | Null Rift; the rift and Your Echo | Thread anchors a spell can pull to bridge a chasm shortcut (needs a design pass: it changes paths) |
| Sound | Score (root G, 76 BPM) | Near silence, soft tearing, sub drones |
| Shapes | Rectangles | Islands and broken rings |

### 1.6 The Prison Heart (boss-only, unchanged)

The Prison Heart is an antechamber and the throne arena. It keeps its authored layout. Only depth layers (spools in the fog) and an ambience bed are proposed, in Phase 8.

## 2. New biomes — proposals only, not to be implemented without approval

The master prompt's example biomes (ancestral forest, volcanic, arcane ruins, deep caves) are **not** implemented. These three proposals fit the Unwoven's lore and differ from the existing five in palette and play.

| Proposal | Memory stitched shut | Palette (dominant / support / accent) | Signature play | Risks |
|---|---|---|---|---|
| **The Drowned Loomworks** | Flooded weaving halls where the Loomkeepers made sigils | Deep teal-grey / brass / pale aqua | Shallow water slows ground enemies (not the hero's dash); looms are cover that spells can unravel | Water rendering cost; slow must not stack with existing slows |
| **The Ember Kilns** | Kilns where discarded spells were fired into prison bricks | Soot brown / clay red / ember amber | Cooling bricks form temporary cover; heat vents telegraph in rhythm | Fire hues near the telegraph orange: needs a value and shape separation pass |
| **The Hushed Orchard** | A grove where the prison grows its keys | Ash green / bark grey / pale gold | Hanging key-fruit as optional caches guarded by sleeping enemies | Pale gold near the pickup and elite gold roles: needs separation |

Each proposal would need a content spec (`docs/specs/`), enemies, a Warden, music and a place in the run plan. That is a separate approval.
