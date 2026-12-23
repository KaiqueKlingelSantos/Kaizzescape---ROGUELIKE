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
| Citadel, Ruins, Void, Prison Heart | Not started; proposals in §7 |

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

## 7. Proposals for the other biomes

| Biome | Dominant form | Material | Light | Focal pieces |
|---|---|---|---|---|
| Citadel | Buttresses, military arches | Black iron, red-brown brick, cloth | Red, only from braziers and blood channels | Portcullis, blood altar, banner wall, siege rack |
| Ruins | Broken circles, shelves | Blue-grey marble, brass, paper | Cool, from crystals and runes | Orrery, collapsed library, floating lectern |
| Void | Shards that do not touch | Obsidian, glass | Violet, from below | Inverted stair, split arch, a room seen from outside |
| Prison Heart | Looms at the scale of a building | Dark metal, taut thread | Magenta along the threads | Great wheel, spindle core, thread wall |

Order: Citadel, Ruins, Void, Prison Heart.
