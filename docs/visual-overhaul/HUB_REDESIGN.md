# The Hearth: gates and plaza

> Owner's request: more beautiful portals, and a hub that draws the eye.

## 1. Problem

The seams were thin dark ovals between two posts, about 1.5 m tall, and three of the seven were nearly the same violet. Nothing on the floor led to them.

## 2. Gates (`render/kits/hearthGates.ts`, `render/seamWindow.ts`, data `SEAM_GATES`)

| Seam | Gate | Light |
|---|---|---|
| Forest | Two living trunks joined overhead, leaves, lanterns | Leaf green |
| Catacombs | Bone-pale masonry, skulls, wax, bells | Cyan |
| Citadel | Two dark towers, raised portcullis, banners | Red |
| Ruins | Broken observatory ring, blue crystals, floating stones | Gold |
| Void | Split crystal, shards in the air | Violet |
| Prison Heart | Black ribs and live threads around a red core | Emerald |
| Traversal | Loom wheel with one bead for each world | Pale lilac |

- **Window:** the painted scene of that world (`public/keyart`, already in the game), bent at the rim and crossed by slow threads. The Traversal shows the six worlds in turn. If a picture cannot load, the woven light stays.
- **Sealed:** cloth over the opening, laced shut in the gate's color; its thread on the floor is nearly dark. **Open:** full window, bright thread with light running to the gate.
- The interact prompt of a seam sits below the hero, so it does not cover the gate.

## 3. Plaza and furniture (`render/hubInlay.ts`, `render/kits/hearthStations.ts`)

A brass loom wheel around the fire, one braided thread to each gate, a pool of light at each gate's foot, lantern lines from gate to gate. Forge, cabin, stall, crates, Star Table with turning rings, Hall and hearth fire are resculpted. Grass stays off the inlay.

## 4. Rules, and where they are checked

| Rule | Check |
|---|---|
| Seven gates, seven lights that differ clearly (Lab distance over 30) | `tests/hub.test.ts` |
| Gates 3.5–7 m tall; windows at least 1.5 × 2 m | `tests/hearth-gates.test.ts` |
| Openings and feet block; every station still reachable | `tests/hearth-gates.test.ts`, `tests/hub.test.ts` |
| Set under 60,000 triangles, 40,000 on Low, 18 draws | `tests/hearth-gates.test.ts`, `tests/hearth-view.test.ts` |
| Nothing pulses with "Reduce flashing" | `tests/hearth-view.test.ts`, `tests/hearth-gates.test.ts` |

## 5. Tests that changed subject

The old rule "each veil takes its biome's accent" is gone on purpose: it is what made three seams look alike. The rule on distinct lights replaces it. The glow limit now reads the new window's rim.

## 6. Open

Garrow Vane and Sel Marrow keep their simpler models. The gates have no sound of their own (hub step H6).
