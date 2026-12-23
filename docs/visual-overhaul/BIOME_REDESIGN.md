# Biome Redesign

> How a biome is rebuilt, what the Forest and the Hearth are made of, and what the other five need. Standard: `ART_DIRECTION_2.md`.

## 1. What a biome is made of

| Part | Where | Note |
|---|---|---|
| Look: ground, light, focal pieces | `src/data/surfaces.ts` | Data. A biome without a row keeps the older look |
| Building pieces | `src/render/kits/<biome>Kit.ts` | Wall, cliff, pillar, door, obstacle, hazard, ring, boundary |
| Ground map | `src/render/groundMap.ts` | Per floor: paving, light pools, contact shadow. Built once at load |
| Placement of focal pieces | `src/render/landmarks.ts` | On wall cells of the two far walls, never on a walkable tile |

Collision, generation, seeds, doors and room shapes do not change: the kit only draws what the simulation already decided.

## 2. Status

| Biome | Status |
|---|---|
| Forgotten Forest | Implemented, awaiting the owner's review |
| Weavers' Hearth | Implemented, awaiting the owner's review |
| Abyssal Catacombs | Implemented, awaiting the owner's review; design in §6 |
| Crimson Citadel | Implemented, awaiting the owner's review; design in §7 |
| Arcane Ruins | Implemented, awaiting the owner's review; design in §8 |
| Void, Prison Heart | Not started; proposals in §9 |

## 3. Masonry and focal pieces

Walls are courses of worn blocks (`src/render/kits/masonry.ts`), merged per run and culled by chunk. Each room gets one focal piece when it fits, with its own light. Over 150 seeds, start, shop, treasure, event and secret rooms always got one; boss and elite rooms about 99 %; combat rooms at least 75 %, counting the small waystone.

## 4. The Forest: a shrine-city the trees grew around

| Room | Focal piece |
|---|---|
| Start | Broken gate with two lamps |
| Combat | Fallen watcher, arcade, elder tree, or waystone |
| Elite | Antler stele, or waystone |
| Treasure | Reliquary |
| Shop | Hollow tree |
| Event | Menhirs, or elder tree |
| Secret | Springhead |
| Boss | Heart tree |

**Thornbramble (hazard).** Two canes cross every tile from border to border, so tiles knit into one thicket. Thorns redden to a lit tip; dark earth with faint red cracks lies below. The red border line did not change. The thorns stay over the tile that hurts and under 0.7 m, so they never hide a fighter. Thornveil's trail uses the same plant. Low and Medium use a lighter version.

**Gaps.** Three variations per room type exist only for combat rooms. Corridors have masonry but no focal piece.

## 5. The Hearth: the last standing court

Warm stone, one fire, lilac light where the Weave is thin. Seams are lit lenses with hanging threads. The ring of pillars is thinner (`ringDensity` 0.35). The menu shows the hero beside the fire.

## 6. The Catacombs: a city of the dead, built by a choir

| | |
|---|---|
| Story | The Sundered Choir buried its singers standing, in walls, facing the altar. Then the water rose |
| Forms | Vault ribs that hold nothing, stacked niches, bells, veiled figures |
| Materials | Pale limestone, bone, poured wax, tarnished bronze |
| Light | Violet candle flames, low and close to the ground. No lamp hangs high |
| Accent | Violet `0xb7a8ff`. Sea green `0x6bffb0` belongs to Black Water, the biome's danger |

**Why pale stone.** Before, floor, walls, scenery and creatures were all the same blue, close to the Ruins and the Void. Warm limestone against violet shade makes the floor recognizable from its color alone. The Ruins keep blue-grey marble and the Void keeps black glass.

| Room | Focal piece |
|---|---|
| Start | Drowned stair: the way down, sealed by a fallen slab |
| Combat | Ossuary wall, veiled mourner, chained bell, or a small candle niche |
| Elite | Choir stalls: skeletons seated in a half circle, or the candle niche |
| Treasure | Reliquary tomb |
| Shop | Candle-maker's alcove |
| Event | Wax altar, or veiled mourner |
| Secret | Bone well |
| Boss | The great bell frame between two choir walls |

**Around the rooms.** Columns that end in broken vault ribs, and towers of burial niches. Beyond them, cavern walls cut with niches, stalagmites with wax running down, heaps of bones.

**Black Water (hazard).** Dark, glassy water with slow ripples and drowned slabs under the surface. The green border does not change, and it stays the brightest line on the floor.

**Not changed.** Room shapes, columns, tomb walls, the water's tiles and every collision.

## 7. The Crimson Citadel: a fortress that watches itself

| | |
|---|---|
| Story | The Blood Regents paid for an eternal watch with their own veins. The garrison died at its posts; the blood still walks its rounds |
| Forms | Battlements, buttresses, military arches, great iron machines, empty armor |
| Materials | Rose-grey granite, black iron with worn bright edges, dark oak, heavy crimson cloth |
| Light | Blue ward-fire along the walls, ember torches at the focal pieces. **Red light belongs to blood**: altars, channels and the Regents' window, one per room at most |
| Accent | Crimson `0xff3a55`. The danger border keeps its own orange-red and stays the brightest line on the floor |

**Why granite and iron.** Before, floor, walls and towers were one dark red-brown, and the scenery was a field of identical boxes. Ash-grey stone lets the red of cloth and blood be seen, and it leaves the strongest reds to telegraphs and enemy projectiles.

| Room | Focal piece |
|---|---|
| Start | Gatehouse: the portcullis that closed behind the hero |
| Combat | Banner wall, siege ballista, the kneeling colossus, or a small watch post |
| Elite | The gate winch: two great gears and their chains, or the watch post |
| Treasure | The Regents' armory |
| Shop | Quartermaster's store |
| Event | Blood altar, or the kneeling colossus |
| Secret | Oubliette |
| Boss | The Regents' seat under a round window of red glass, between two sworn giants |

**Floor.** The only biome paved in cut stone: rows of rectangular slabs along the walls (`laid: 'dressed'` in `src/data/surfaces.ts`), where the Forest and the Catacombs use rough field stones.

**Around the rooms.** Square keeps with merlons and banners, and round watchtowers, open at the top, each with a pennant on its deck. Beyond them, ramparts, towers, tumbled blocks and stairs that end in the air.

**Walls.** Battlements: every tile of high wall ends in a merlon. About a third carry a buttress and an arrow slit. Drains in the cliffs run with blood.

**Bloodfont (hazard).** Thick, glossy, dark blood that turns slowly, with paler threads drawn through it and a wet shine. The border does not change.

**Blood maze (Lady Hemora, phase 3).** Clotted blood that joins into walls, dark, with a hooked crest and lit veins, as tall as before.

**Not changed.** Room shapes, hazard tiles, the maze's tiles and timing, and every collision.

**Acceptance.** Recognizable without the name on screen; the limits of `RENDER_BUDGET.md`, never raised; a focal piece in at least 75 % of combat rooms and 95 % of the others; telegraphs clearly readable over the new floor in captures; boundary limits of `WORLD_BOUNDARY_SYSTEM.md` still met.

## 8. The Arcane Ruins: an academy where the writing still holds the stone up

| | |
|---|---|
| Story | Here the first Weavers learned to write reality, and here they were caged. The spells that carried the building outlived the building: what broke never finished falling |
| Forms | Circles (domes, rings, dials, lenses), always broken; walls that are bookcases; pieces hanging a hand's width above the place they broke from |
| Materials | Pale blue-grey marble, tarnished brass, walnut, paper, books in faded oxblood, olive and ochre |
| Light | Cold periwinkle crystals along the walls, warm reading lamps at the focal pieces. Warm light means somebody read here |
| Accent | Periwinkle `0x8fa8ff`, at least 25° of hue from the hero's cyan. The danger border keeps its orange-red |

**Why marble and paper.** Before, floor, walls, columns and sky were one navy blue, and only the pages stood out. Pale stone gives the floor a value of its own; walnut and paper bring the second, warm color the biome never had.

| Room | Focal piece |
|---|---|
| Start | The academy's round gate: a broken marble ring around a brass dial |
| Combat | The orrery, the fallen library (a bookcase stopped in mid-fall), the scholar in stone, whose head and arch still hover, or a small lectern |
| Elite | The great telescope, or the lectern |
| Treasure | The collector's cabinet: a glass dome on a marble drum |
| Shop | The bookbinder's bench |
| Event | The standing circle: a ring of rune stones that float in place |
| Secret | A Weaver's cage: a brass cell, a cot, a thread still glowing inside |
| Boss | The Great Index: a curved wall of a thousand drawers under a broken star ring |

**Floor.** Inlaid marble: large octagons with a small dark stone at each corner, along the walls (`laid: 'inlaid'`).

**Walls.** Every tile of high wall is a bookcase in a marble frame, with its books toward the camera; some shelves have spilled. The low walls are balustrades. Crystals grow out of the cliffs.

**Around the rooms.** Bookcases taller than the walls and columns whose upper drums float above the break. Beyond them, columns, arches, statues and blocks; ivy at their feet.

**Obstacles.** Every obstacle stays a crystal, because the Sentinel's beam bounces off them: a cluster on broken marble, or one cut hexagonal prism in a brass foot.

**Unstable Glyph (hazard).** Ink that ate through the marble: near-black violet, with one slowly turning rune per tile. The border does not change.

**Walking shelves (the Archivist, phase 3).** Walnut bookcases of the room's own kind, a clear step darker than the floor, as tall as before.

**Not changed.** Room layouts, hazard tiles, the shelves' steps and timing, what reflects a beam, and every collision.

**Acceptance.** As §7.

## 9. Proposals for the other biomes

| Biome | Dominant form | Material | Light | Focal pieces |
|---|---|---|---|---|
| Void | Shards that do not touch | Obsidian, glass | Violet, from below | Inverted stair, split arch, a room seen from outside |
| Prison Heart | Looms at the scale of a building | Dark metal, taut thread | Magenta along the threads | Great wheel, spindle core, thread wall |

Order: Void, Prison Heart.
