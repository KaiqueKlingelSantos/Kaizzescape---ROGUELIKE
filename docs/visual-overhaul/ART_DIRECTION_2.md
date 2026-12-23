# Art Direction 2: Premium Stylized Dark Fantasy

> The standard for the visual overhaul. It extends `docs/ART_BIBLE.md`; where they differ, this document wins.
> First slice: the Forgotten Forest. Order of work: `IMPLEMENTATION_ROADMAP.md`.

## 1. The look in one paragraph

A hand-carved world in the dark: heavy, worn, asymmetric forms with a few large shapes and a little fine detail, lit by a warm key light and small pools of colored light. Stone is chipped, wood is twisted, nothing is new. Magic is the only clean and saturated thing on screen.

## 2. What makes something look like a prototype, and the rule against it

| Never | Instead |
|---|---|
| A recognizable primitive (box, cone, sphere, dodecahedron) as a main form | A form from the sculpting kit: chamfered, bent, tapered or swollen |
| One flat color per piece | Two or three tones: mottle, dark foot, worn edge, growth on top |
| Perfect symmetry | Break it once in the silhouette (a broken horn, a heavier arm, a lean) |
| Pieces that touch without a joint | Overlap, sink or wrap: roots grip stone, plates overlap flesh |
| Even detail everywhere | 70 % calm surface, 25 % medium shapes, 5 % fine detail at the focal point |
| Glow as decoration | Glow marks life or danger: eyes, a core, a weak point, a lamp |

## 3. The sculpting kit (`src/render/sculpt.ts`)

`block`, `rock`, `blob`, `limb`, `turned`, `plate` and `leaves` make forms. `paint(form, surface({...}))` gives them normals and vertex colors in their own space, `put` places them, `join` makes one geometry. One material draws it: `vertexColors: true, flatShading: false`. No textures, no asset files. Everything is seeded and built at load.

Check a model alone, under the biome's light:

```bash
node tools/gallery.mjs out.png "show=enemy.thornling,prop.forest.cocoon&cell=2.4&view=low"
```

`view=iso` (default) is the game's camera and the one that counts.

## 4. Values and color

From brightest to darkest: magic and telegraphs, hero, enemies, interactables and objects, floor, architecture, scenery beyond the walls. Scenery stays under 45 % saturation. Each biome has a dominant, a support and one accent; the accent appears on under 5 % of the screen. Telegraph orange-red and the hostile magenta rim stay reserved.

## 5. The Forest

| | |
|---|---|
| Story | A shrine-city that the forest swallowed. The trees grew around the stone and never let go |
| Forms | Twisted trunks, gripping roots, broken masonry, antlers |
| Materials | Dark bark, grey-green stone with warm chips, deep moss, bone-pale fungus |
| Light | Warm shafts through mist; small pools of teal fungus light |
| Accent | Sap green `0x9dff5c` for life, amber for shrine lamps |

## 6. Creatures

One idea per creature, readable as a black shape at 60 pixels. Head and hands carry the detail. Eyes or a core glow; nothing else does unless it warns of an attack. Collision radius, height, part names and rig pivots do not change.

## 7. Rooms

Each room has one focal piece on its far walls, behind the fight and never on a walkable tile. The focal piece tells what the room is for before the player reads any icon. Light leads to it.

## 8. Interface

The interface is the Weaver's own tool: dark cloth, thread, bone needles and pale metal. No rounded glass panels, no dashboard grid. Text stays at WCAG AA. In a fight only health, mana, spells and danger are visible.

## 9. Never

Copied designs, assets without a commercial license, generated images or models, giant textures, effects that hide a telegraph, or flashing above 3 Hz.

## 10. Magic and effects

Everything the Weavers do is made of thread: strands, knots and frayed ends, in the element's color, over a dark core (`src/render/fxMaterials.ts`). A hit lights a creature through its own paint, so its form survives. A hazard shows danger in its tips and edges, never as a flat red carpet: see the thornbramble (`src/render/bramble.ts`). Flash caps, "Reduce flashing" and the telegraph colors do not change.

## 11. Shade

Shaded sides never fall to black. `SurfaceLook.air` is the light of the misty air: it fills only what lighting left darker than about itself, so lit surfaces keep their value and the floor keeps its contrast with the scenery (limits A1 and A8 in `docs/world/WORLD_BOUNDARY_SYSTEM.md`).
