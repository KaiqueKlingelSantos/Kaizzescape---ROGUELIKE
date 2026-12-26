# KAIZZESCAPE — World Level Design

> World Evolution, Phases 2 and 5: points of interest, exploration, secrets and wayfinding.
> **Status:** proposal; nothing in §3 is implemented. The pilot is the Forest (`WORLD_ART_DIRECTION.md` §6).
> Economy numbers are starting points for `game-economy-balancing` and are measured before they ship.

## 1. Today (audit)

| Element | Per floor (300-seed average) | Function |
|---|---|---|
| Treasure room (chest) | 1.42 | Item reward, off the critical path |
| Secret room behind an odd wall | 0.81 | Chest and cursed relics in one of seven staged rooms; secret boss in the Catacombs; the rift in the Void |
| Event room | 1.00, always the shrine | Trade max HP for a sigil choice |
| Shop | 1.00 | Spend gold |
| Elite room | 1.00 | Relic |
| Combat room reward | 6.0 rooms: sigil, gold or heal | Pace |

Since W3b (2026-12-16), Forest combat and elite rooms also take a shape (glade, grove, ridge, hollow; `PROCEDURAL_GENERATION.md` §4). Shapes change cover and movement, not the points of interest below.

**Gaps** (audit W-P1-5, W-P1-6):
- nothing optional inside rooms;
- one event kind;
- no hints beyond a faint crack;
- exits and the critical path are not lit.

## 2. Rules for every point of interest

1. **It has a function:** a reward, a shortcut, a choice, or information. Decoration that looks interactive but is not is forbidden.
2. **Risk matches reward.** A free cache pays little. A challenge with a fight or a cost pays more. Every row in §3 states both.
3. **It never interrupts a sealed fight.** No point of interest is usable while a room's waves are active. It is placed outside the door approaches (5-tile clearance) and outside the fight center.
4. **It is seeded.** Placement comes from a dedicated seed stream (`PROCEDURAL_GENERATION.md` §4), so layouts, encounters and loot rolls do not shift.
5. **It reads before it is reached:** knot glow, a sound, or a light pool, at the decor emissive cap.

## 3. Catalog (pilot set marked ★)

| Point of interest | What the player does | Risk | Reward (starting values) | Placement |
|---|---|---|---|---|
| ★ **Thread cache** | Burns or cuts a bramble knot with any spell or strike | None; it takes a moment out of the way | 6–10 gold, or a heal orb (40 % / 60 %) | 0–2 per floor; decor band of non-boss rooms; never in the start room |
| ★ **Lantern Circle** (optional challenge) | Lights three lanterns in a clearing with spells within 6 s; a small wave of Thornlings answers | A fight with no door lock (the player can leave) | A sigil choice of one rarity above the floor's base | ≤ 1 per floor; replaces one optional combat branch room |
| ★ **Secret-wall hint** | Lingers near the odd wall | None | Information only | Every secret wall |
| ★ **Guiding Thread** | Follows a faint accent strand on the floor toward the next unexplored exit of the critical path | None | Information only | Seams of explored rooms; fades once the boss door is found |
| Fallen warden (lore) | Reads a short line | None | Lore entry, which the codex could later collect | 0–1 per floor; decor band |
| Bell niche (Catacombs, Phase 8) | Rings a bell with a spell; a niche opens | A crawler swarm may answer | Cache-sized reward | Phase 8 |
| Glyph lock (Ruins, Phase 8) | Lights three glyphs in order | A timed puzzle near hazards | Sealed study (a treasure-sized reward) | Phase 8 |

**Shared budget:** the Forest's destructible objects (`DESTRUCTIBLE_OBJECTS.md`, implemented 2026-12-23) already add 7.6 % gold per floor. Thread caches must fit in what is left.

**Economy check before shipping the pilot:**
- simulate 1,000 seeded floors and compare gold and items per floor with the baseline;
- the default tolerance is ± 10 % gold, + 0 relics. A larger change needs the owner's approval;
- caches add gold, so shop prices may need a matching pass. That is recorded, not assumed.

## 4. Wayfinding

| Situation | Signal | Today | Target |
|---|---|---|---|
| Sealed door | Rune frame, dark body (kept) | ✓ | Unchanged |
| Open, explored exit | Nothing | — | A soft light pool at the threshold |
| Unexplored critical-path exit | Nothing | — | The Guiding Thread; the frame brightens one step |
| Boss door | Single entrance (kept) | ✓ | A knot over the frame, visible from the antechamber |
| Secret wall | Each world's own odd stonework, a cold draft of motes and a faint whistle within 4 m (`docs/world-interaction/SECRET_DISCOVERY_DESIGN.md`) | ✓ | – |

## 5. Room-type dressing (Forest pilot)

Today every room type is dressed like a combat room. Proposed:

| Room | Dressing | Landmark |
|---|---|---|
| Start | Mossy Glade cover, lantern post, calm | The Weaver's arrival ring (no telegraph look: a broken circle of stones, not a glowing ring) |
| Combat | One of four sub-zones | One per sub-zone: a hollow trunk, a stone circle, a lantern grove, a bramble wall |
| Treasure | Roots gathered around the chest, light pool | The chest's knot |
| Event (shrine) | Bones and old offerings | The shrine stone, distinct from the shop |
| Shop | The Peddler's lanterns and a cloth awning | The pedestals |
| Elite | Darker floor, trampled grass | Broken trunks |
| Boss antechamber | Thornveil's roots already creeping in | The knotted boss door |
