# Visual Audit

> Read from the code and from captures of every screen, room type and biome, before any change.
> Evidence: `captures/` (interface, combat and boss, before and after) and `docs/world/captures/vo-before/sheet-tour.jpg` (all biomes).

## 1. The ten problems with the highest impact

| # | Problem | Evidence | Forest slice |
|---|---|---|---|
| 1 | Everything is assembled from about 700 raw primitives: 199 cylinders, 173 boxes, 101 cones, 93 spheres, 46 tori, 35 octahedra | `src/render/*.ts` | Solved: sculpting kit |
| 2 | One flat color per surface, no grain, wear or contact shadow; the floor is a checkerboard of 1×1 slabs | Tour, every room | Solved: ground map and surface shader |
| 3 | Camera-facing walls and cliffs are near-black bands without masonry | Tour | Solved: masonry and shade light |
| 4 | Rooms are empty diamonds without a focal point; their type is told only by an icon | Tour | Solved: eleven focal pieces |
| 5 | Biomes are one tint each; Catacombs, Ruins and Void are easy to confuse | Tour | Forest only |
| 6 | Rings of cloned cones, brighter than the play space | Tour | Solved |
| 7 | No localized light, little depth | Tour | Solved: baked light pools and shafts |
| 8 | Enemies and bosses read as assembled shapes | `captures/combat.jpg`, `captures/boss.jpg` | Three enemies and Thornveil |
| 9 | Obstacles, chests and altars are boxes; sealed doors are green wire cages | `captures/combat.jpg` | Solved |
| 10 | The interface is generic: menu over a dim floor, plain bars, template panels | `captures/interface.jpg` | Menu, HUD, Loom, hero select |

Since then the Catacombs, the Citadel and the Ruins got the same treatment (`BIOME_REDESIGN.md` §2). The Void and the Prison Heart still have problems 1 to 9, except the interactables and the interface, which are shared. Next to the new Forest they look older than before. That is the reason to expand soon.

## 2. What was already good and stays

Six authored heroes, telegraph language, element colors, the painted sigils and relics, room shapes, and the scenery beyond the map edge.

## 3. Why the Forest first

It is the first thing a player sees, it holds the first boss, and all three systems it needs (ground, masonry, creatures) are reused by every other biome.
