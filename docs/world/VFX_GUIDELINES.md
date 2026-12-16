# KAIZZESCAPE — Environment VFX Guidelines

> World Evolution: rules for **ambient and environmental** effects. Combat VFX rules and budgets stay in `docs/ART_BIBLE.md` §8 (spell layers, feedback tiers) and are not changed here.
> **Status:** rules in force for the world work; the effects listed in §4 are not implemented yet.

## 1. Hierarchy

Effects are ranked by priority. Under load, the lowest level is cut first.

1. Threat telegraphs and hostile projectiles: never cut.
2. Player feedback: casts, hits, pickups, rewards.
3. Player spells.
4. Enemy effects.
5. **Environment: wayfinding light, then secret hints, then ambient life.** Always cut first.

An environment effect never covers an actor, a telegraph, a pickup or a reward pillar.
- No environment emitter is placed within 1.5 m of a door's center line or inside a telegraph.
- Effects in the room interior stay below 0.35 m, or above 2.5 m with ≤ 25 % opacity.

## 2. Look rules

- **Reserved looks:** no ambient effect uses any of them. That means:
  - the hostile dark core with a magenta rim;
  - telegraph fill or outline shapes (no glowing floor rings: rings read as telegraphs, art bible §6.4);
  - the arena-warning red pulse;
  - spawn-portal indigo rising columns;
  - elite gold auras;
  - gold coin or green heal-orb shapes.
- **Brightness:** ambient emitters stay ≤ 0.6 HDR, the decor cap. Wayfinding light pools stay ≤ 0.45 opacity.
- **Motion:** slow drift (≤ 0.6 m/s), with lifetimes of 2–6 s and fade in and out ≥ 0.4 s, so nothing pops. Flicker and pulses stay ≤ 3 Hz and ≤ ± 15 % (art bible §11).
  - *Reduce flashing:* steady.
  - *Reduce motion:* drift and canopy shadow off; instanced creatures still, or hidden.
- **Color:** each biome's ambient life uses its accent or support color (BIOME_LOOK `ambient`, `scheme`). It is never the hero's cyan, and stays ≥ 25° of hue from it (`tests/art-direction.test.ts` already guards decor).

## 3. Cost rules

| Kind | Implementation | Budget |
|---|---|---|
| Drifting bits (leaves, ash, pages, dust) | The pooled `ParticleSystem`, scaled by the preset's density | ≤ 24 alive at High, ≤ 12 at Medium, 0 at Low |
| Swarms (fireflies, moths, motes) | One instanced mesh per floor, animated in the vertex shader; no CPU per frame | ≤ 64 instances per floor at High, 32 at Medium, 0 at Low |
| Creatures (birds, rats, crows) | Instanced, presentation only; start a take-off clip on approach | ≤ 8 per floor; Medium and up |
| Light pools | One instanced additive quad mesh per floor | 1 draw call; ≤ 48 pools; all presets |
| Canopy or cloud shadow | A term in the existing floor material | 0 draws; Medium and up |
| Mist wisps | ≤ 6 large quads below floor level | Medium and up |

Further rules:
- Every environment effect is created at floor load and pooled. Nothing is allocated per frame (the zero-GC rule).
- Environment effects never get a real-time light. The pool of 4 point lights stays with combat FX.
- Every addition is checked with `node e2e/renderstats.mjs --check` (draw ceilings) and `node e2e/worldtour.mjs` (triangles and draws per room). Live particle counts come from the debug overlay.

## 4. Planned environment effects (pilot: Forest)

| Effect | Layer | Phase |
|---|---|---|
| Light pools at lanterns, mushroom clusters, open exits and points of interest | Wayfinding | 6 |
| Guiding Thread strand | Wayfinding | 5 |
| Secret-wall draft and hairline thread | Secret hint | 5 |
| Canopy-shadow drift | Ambient | 4 |
| Falling leaves near the camera | Ambient | 4 |
| Firefly clusters that scatter on approach | Ambient | 4 |
| Mist wisps in the void | Ambient | 4 |
| Birds lifting off at room edges | Ambient | 4 |
