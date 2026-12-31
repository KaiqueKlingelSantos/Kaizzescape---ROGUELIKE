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
| Void Dimension | Implemented, awaiting the owner's review; design in §9 |
| Prison Heart | Implemented, awaiting the owner's review; design in §10 |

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

## 9. The Void Dimension: where every other place went when it came apart

| | |
|---|---|
| Story | The space between spells. When the Weave tears, what it held together drifts here: half a stair, a door without a house, a bedroom with the lamp still on. The Unraveler takes them apart to see how they were made |
| Forms | Shards that do not touch: every built thing is split into pieces that hang a hand's width apart and still agree on its shape. Up is a matter of opinion |
| Materials | Obsidian with lavender edges, pale ash-violet stone, and the scraps of other places in their own faded colors |
| Light | Violet, and from below: through the cracks in the floor, on the undersides of the islands, inside whatever is split. The only warm light comes from lamps that arrived with their rooms |
| Accent | Violet `0xb28cff`, more than 25° of hue from the hero's cyan. The danger border keeps its orange-red |

**Why light from below.** Before, floor, walls, obstacles and sky were one indigo, and shape came only from height. Light under the floor separates the three: a pale broken floor, dark walls standing on it, and a lit nothing beneath. No other biome is lit from there.

| Room | Focal piece |
|---|---|
| Start | The torn doorway: a door frame split down the middle, with someone else's night behind it |
| Combat | The inverted stair (one flight climbs, its twin hangs), the split arch, the room seen from outside (a bedroom adrift, lamp lit), or a small split sphere on a plinth |
| Elite | The broken hour: a clock face in wedges, stopped at different times, or the split sphere |
| Treasure | The parted vault: an obsidian shell opened around a golden kernel |
| Shop | The raft: a deck of salvaged planks, a sail, lanterns |
| Event | The shattered mirror, whose pieces show different skies; or the room seen from outside |
| Secret | Two chairs: one on the floor, its echo above it, upside down |
| Boss | The world's tapestry, on a loom the height of the hall, coming apart from the hem up |

**Floor.** One great slab, shattered: large angular shards with light in some of the cracks (`laid: 'shattered'`, `seam`). The light comes in patches, so it never draws a grid under the fight.

**Walls.** Courses of obsidian that do not touch, dark violet in the gaps; on broken ones the top stone has floated off. The gaps are paint, not light: the lit tear on the secret wall that hides Your Echo must stay the only one of its kind. The cliffs taper to points and stop short of the ground, so the rooms are islands.

**Around the rooms.** Standing shards in three pieces, and spirals of steps that climb to nothing. Beyond them, islands with a dead tree or a tower hanging from the underside, split monoliths, rubble and motes.

**Obstacles.** A fan of obsidian blades, or a cube in eight pieces around a small light.

**Under everything.** The ground beyond the rooms is not ground: a violet sky, clouds and stars that slide slowly, seen between the islands.

**Null Rift (hazard).** A hole broken through the floor, and the same sky under it. It was a set of squares with a flat orange-red border, and the owner asked for one that belongs to the biome. Now:

- **Outline.** One torn edge over all the hazard tiles, in uneven shards about half a tile long. The drawn edge never strays more than 0.3 m from the real one, so what looks safe is safe. Where the hole meets a wall it follows the wall.
- **Depth.** On the two far sides the broken thickness of the floor shows, lit by the edge at the top and black at the bottom.
- **Danger.** The edge burns ember rose (`0xff4f8e`), the color of the Collapsing Knot, with a few cracks running out. It is far lighter than floor and hole, so it also reads without color.
- **Motion.** Shards of floor hang over the hole and rise and sink slowly. Fewer on Low.

**The Unraveler's chasm** is cut the same way but cleaner, and keeps what told it apart: lightless inside, pale edges, no rose, no stars. It is rebuilt only when its tiles change.

**Not changed.** Room layouts, hazard tiles, the chasm and its timing, the secret seam, and every collision.

**Acceptance.** As §7.

## 10. The Prison Heart: the loom that was never finished

| | |
|---|---|
| Story | The knot at the center of the Unwoven. Someone built looms the size of houses to weave a king, stole a thread from every world for it, and wound them all around an empty throne. The machines still run |
| Forms | Tall frames, wheels and spools; nothing is solid that could be a frame with threads drawn through it. Straight verticals under tension, and slack ends where one was cut |
| Materials | Blue-black iron with worn edges, undyed thread, and bands of stolen thread in the faded colors of the five worlds |
| Light | Weave green, only where a thread is live: a few strands of a warp, the core of a spindle, the inlay of the arena |
| Accent | Weave green `0xb8ffc8`. The earlier proposal said magenta. Magenta is the rim of every hostile projectile (ART_BIBLE §2), so a room lit that way would look full of attacks in the one fight that throws the most of them |

| Room | Focal piece |
|---|---|
| Antechamber | The spindle core: a spindle three men tall between iron jaws, its wound thread parted on the light inside |
| Throne arena, one far wall | The great wheel: half of it above the wall, threads leaving its rim |
| Throne arena, the other far wall | The thread wall: a warp nine meters wide, woven up to the point where it shows a throne with nobody in it |
| Either, when a large piece does not fit | The bobbin stand |

The arena is the only room of the game with two focal pieces (`LandmarkSpec.second`): it is 22 tiles wide, and the camera never shows both far walls at once.

**Floor.** Woven, not laid: iron and dark timber strips over and under in a basket pattern (`laid: 'woven'`). It has no light of its own; light from below belongs to the Void.

**The arena's floor (`dais`).** One great reel set into the weave, centered under the throne: rings of curved plates, two of them wound with cable, and twelve thin threads of dim green drawn to the middle in long spirals. It is what the last fight stands on, and it says where the center is while the hand closes. No ring lies at the reel's 7 m, so the inlay is never mistaken for that telegraph, and the inlay stays under half the brightness of a telegraph's edge. Color comes from the ground shader: no draw call, no triangle.

**Walls.** A plinth, a beam, and a taut warp between them over a dark recess; on broken ones the threads are cut and hang. The cliffs are the machine's underside: iron ribs and slack thread.

**Around the rooms.** Spools as tall as houses and meshing toothed wheels. Beyond them, looms, wound pillars, cages, and coils of cut thread.

**Obstacles.** A reel standing on its flange, or a capstan with a cable drawn round it.

**The hand (closing walls).** Four bundles of thread rise from each tile, lean together and are tied by a knot: fingers closing. As tall as before (1.9 m), as dark as the walls, on the grid.

**The throne.** A high-backed seat woven of cable with nobody in it, hung on four strands, a green crest. Two draws instead of seven, same height, same sway, no collision.

**Not changed.** Room layouts, the throne's height and position, the reel, the closing rings and their timing, and every collision.

**Acceptance.** As §7, and: both far walls of the arena carry their piece on all 40 test seeds, two different ones (the entrance sits on a far wall in some seeds; the bobbin stand then takes the smaller space); the pattern of the arena is centered on `world.heart`; no wall holds a light.

## 11. The boss arenas: a floor for every warden

Until now five of the six boss rooms had the paving of any other room, so the last fight of a biome read as a larger one. Each gets one great figure set into its floor, centered on the room (`SurfaceLook.dais`). It is a different form each time, not the Prison Heart's reel in other colors.

| Arena | Figure | What it says |
|---|---|---|
| Forest, Thornveil | `heartwood`: the stump of the first tree, turned to stone and cut flat. Uneven growth rings, five cracks that widen outward, a rim of bark; old sap glows in the cracks | The shrine-city was built around a tree, and this is what it guards |
| Catacombs, Morvane | `graves`: a wheel of tombs, heads outward, around the ring of a bell's mouth; two bands of inscription between them | The choir is buried in a circle around the bell it sang to |
| Citadel, Lady Hemora | `rose`: the court's eight-pointed rose, every point split into a light and a dark half, edged in brass, in a border of cut stone | A throne room's floor, made to be looked down on from the seat |
| Ruins, the Archivist | `astrolabe`: a graduated rim, twelve signs, an off-center ecliptic with its own scale, and a pointer across it all | An instrument for reading the world, the size of a hall |
| Void, the Unraveler | `whirl`: the slab broken in long curved shards that turn around one point and part more the farther out they lie, with the light under the floor between them | The place where it started to come apart |
| Prison Heart, the Hollow Sovereign | `reel` (§10), unchanged | |

**Rules for all.**
- The figure ends before the walls (outer radius 8.5 to 10 m in a 22 m room), so it frames the fight and never meets a door.
- It is paint: no height, no collider, no draw call, no triangle. The seed, the layout and the rules do not change.
- Its light stays under half of a telegraph's, and its color is at least 25° of hue from the reds and oranges of danger, or nearly gray (brass). No figure has a lit full circle more than 1.5 m in radius, so nothing on the floor looks like a ring wave.
- Its two tones stay close enough to the biome's paving that a fighter, a telegraph and a hazard read on both.
- Nothing in it looks like a hole. The Unraveler's chasm must stay the only one.

**Acceptance.** Every biome with a boss has a figure, no two the same; a floor without one pays nothing for it; the center is the one the simulation uses; the rules above hold in tests; each arena is looked at empty and in a fight, in color and in gray.

## 12. The heart of a fight room (ART-2)

A fight room's focal piece leans on a wall and its middle was plain paving, so it read as a place to pass through. Each fight and elite room now has a figure set into its floor, smaller than the warden's and in the same stone.

| World | Figure (`SurfaceLook.heart`) | What it says |
|---|---|---|
| Forest | `wreath`: seven stone leaves around a hub, earth and moss between them | The shrine-city's sign, half taken back |
| Catacombs | `knell`: a bell in pale stone inside a band of writing | Every chamber answers to the bell |
| Citadel | `muster`: a quartered shield in a ring of cut stone | Where the watch falls in |
| Ruins | `moons`: a sun of sixteen rays, the eight phases of the moon around it | A lesson, drawn on the floor of its classroom |
| Void | `shards`: three rings of a plate, broken and slid apart, pieces missing | Something whole was here |

**Rules.** Those of §11 hold: paint only (no collider, draw call or triangle), the seed and the layout do not change, its light stays under half of a telegraph's, no lit full circle over 1.5 m in radius, nothing looks like a hole. Besides:
- It lies wholly on ground that can be walked or built on, never over a wall, chasm, water or hazard, within 3 m of the room's middle; furniture may stand on it. Outer radius 2.3 to 4.2 m, always less than half of the warden's plus a meter, so the last floor stays the largest.
- An elite's figure is lit; an ordinary fight's has a third of that light.
- A bell or a shield stands upright on the screen.

**Acceptance.** At least 95 % of fight rooms have one; the five are different; collision and layout are identical; each is looked at in play and can be told apart in a thumbnail.

## 13. Three values: floor, wall, beyond (ART-3)

In grey, the floor, the top of a wall and what lies past it must be at least 5 L* apart from one another in every world. `node e2e/values.mjs --check` reads them from real rooms. Each world also keeps one color against its own: bronze wall caps in the blue Ruins, a cold blue night around the warm Citadel. New wall or boundary pieces follow the world's `masonry` or cap colors, not the floor's.
