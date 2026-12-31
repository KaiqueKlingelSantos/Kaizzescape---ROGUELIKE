# KAIZZESCAPE — Biome Identity

> What makes each biome different in structure and play, not only in color, and the objects it will own.
> **Status:** the Forest objects are implemented and await the owner's review. Everything else marked *proposal* is not built.
> Full sheets (palette, lighting, sound, obstacles) stay in `BIOME_DESIGN.md`; palettes in `docs/ART_BIBLE.md`.
> The reference images named in the owner's prompt did not reach the project, so these proposals come from the prompt text and the shipped game.

## 1. Audit: how different are the biomes today?

| Aspect | Finding |
|---|---|
| Color, light, props, enemies, boss, music | Different in every biome |
| Room layout | At the time of the audit only the Forest had room shapes. Since 2026-12-31 every world has its own rooms, arena and ways between rooms (`docs/world-map-overhaul/`) |
| Things to interact with inside a room | None anywhere before this pilot |
| Ambient sound | None in any biome |

The largest gap is therefore **structure**, then **interaction**, then **ambience**. Recoloring would fix none of them.

## 2. Identity per biome

| Biome | Verb | Structure (proposal, except where built) | Plain object | Healing object | Dangerous object | Rare element (proposal) |
|---|---|---|---|---|---|---|
| **Forgotten Forest** | *Grows over* | Glades, groves, ridges, hollows (built) | Traveler's Cocoon (built) | Sap Bloom (built) | Sporeswell, explodes (built) | A cocoon that still breathes |
| **Abyssal Catacombs** | *Answers* | Pillared naves, apses, flooded crypts (built) | Votive Jar (built) | Candle Shrine (built) | Cracked Bell: a ring that shoves everything back (built) | A bell that opens a niche |
| **Crimson Citadel** | *Bargains* | Cross halls, cloisters, siege lines (built) | War Trunk (built) | Surgeon's Basin (built) | Blood Cask: explodes, leaves enemies bleeding (built) | A coffer that asks for health |
| **Arcane Ruins** | *Records* | Shelf aisles, rotundas, study cells (built) | Reading Desk (built) | Ink Well of Light (built) | Unstable Prism: splits the spell that hits it into five rays (built) | A page that names a synergy |
| **Void Dimension** | *Unravels* | Islands, broken rings, torn edges (built) | Thread Spool (built) | Star Seed (built) | Collapsing Knot: pulls, then releases (built) | An echo of a past run |
| **Prison Heart** | *Holds* | Authored; unchanged | None: boss floor | None | None | None |
| **Hearth** | *Rests* | Authored; unchanged | None, ever: no farming in the hub | None | None | None |

Each dangerous object does something different on purpose. It should change how a fight is played, not only deal damage.

## 3. Order and risks

1. Owner's review of the Forest pilot.
2. Room shapes for the other biomes, one at a time.
3. Objects for each biome, right after its shapes.
4. Rare elements and events.

| Risk | Strategy |
|---|---|
| Generation changes break seeds or reachability | New stages use their own random streams; the golden digests stay; reachability is tested on hundreds of floors |
| A new biome's shapes would be drawn with another biome's props | Solved: columns and runs are told apart by data, and each kit has its own models |
| Rewards inflate the economy | A simulated budget per floor, with a test that fails when it is exceeded |
| Clutter hides threats | At most five objects in a room (measured on 400 floors), kept to room edges and 1.3 tiles apart, one accent color each |
