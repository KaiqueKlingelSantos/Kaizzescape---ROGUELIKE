# KAIZZESCAPE — Master Development Plan

Written 2026-12-22 from six audits of the real code (world, combat and heroes, the Loom, the Hearth, QA, product). Current status per area: `IMPLEMENTATION_STATUS.md`. Owners: `AGENT_RESPONSIBILITIES.md`. Limits: `QUALITY_GATES.md`.

## 1. What works and stays

Deterministic simulation, spell compiler, six heroes, six floors, eight boss fights, 64 sigils, 42 relics, permanent progression, English and PT-BR. The plan evolves these; it replaces none of them.

## 2. What the audits found

| Area | Main finding | Phase |
|---|---|---|
| World | For the same seed, the Citadel, Ruins and Void have identical tile maps. Only the Forest has its own room shapes. | 3 |
| World | Nothing in the environment can be destroyed or searched. | 3 |
| Loom | Area reactions grow with the square of the number of foes. The best Looms reach 109 times the median against a pack; 6 % of random Looms exceed 3 times. | 4 |
| Loom | Only 18 of 45 element pairs react or combine, nine of them through Arcane alone. Resonance, Cluster Storm and Thermal Flux only multiply numbers. | 4 |
| Heroes | Kaizz's trait is nearly invisible; Ilunë's fused casts are 1–3 % of casts; Orin loses damage by waiting; Brann is weak against single bosses; Vessa's blood heal never fires with the starting kit. | 4 |
| Combat | Some enemy attacks ignored walls and nothing marked a threat off screen (done, `docs/specs/FAIR_COMBAT.md`). | 4 |
| Hub | Complete loop, but silent and without its final effects. | 2 |
| Onboarding | The first run explains no control and no rule. | 5 |
| Accessibility | No text size, high contrast, cast toggle or mono audio. Colorblind modes cover telegraphs only. | 5 |
| Reliability | No CI, no handler for a lost WebGL context, no content security policy. | 7 |
| Commercial | No desktop wrapper, no Steam build, no credits or privacy text. | 8 |

## 3. Phases

| Phase | Content | Exit condition |
|---|---|---|
| 0 Audit | Six audits, this plan | Documents in `docs/studio/` |
| 1 Stabilization | KZS-051 to KZS-074 | Regression tests, gates green |
| 2 Hub | H4–H5 loop, then H6–H7 audio, VFX, polish | Owner's review |
| 3 World | See §4 | Each floor recognizable by structure, not only color |
| 4 Gameplay | See §5 | The gate of `docs/specs/LOOM_2.md` §1 (AD-09) |
| 5 Presentation | Painted art (done, in review), relic paintings, onboarding hints, accessibility, missing sounds | UI matrix and contrast tests pass |
| 6 Performance | Allocation hot spots, a heavy-Loom benchmark, measurements on real devices | Numbers from a real GPU and a Steam Deck |
| 7 Final QA | CI, error handling, long soak | All gates green in one run |
| 8 Commercial | Wrapper, credits, demo scope, store text | Owner's authorization |

## 4. Phase 3 in order

1. `docs/world/BIOME_IDENTITY.md`: concept, structure, materials, objects and sounds of each biome.
2. Destructibles pilot in the Forest with three objects: one plain, one that heals, one explosive.
   - Placed at generation from a new seed stream, by walls, never near doors, the room center or spawn points.
   - The reward is fixed at generation and paid once. Total gold budget 225 per run (6.5 % of a full clear), shared with the "Thread cache" of `LEVEL_DESIGN.md`.
   - The Hearth and boss rooms have none.
3. Statistical test of rewards over many seeds; capture and measure; owner's review.
4. Room shapes for the Catacombs, Citadel, Ruins and Void, one biome at a time.
5. Objects for the other biomes, then rare events and secrets.

**Risks.** Floor digests change with every new shape: update them per biome, on purpose. Objects must not consume pierce or bounce, or existing builds lose power. Draw calls: the Ruins already reach 243 of 280 on High.

## 5. Phase 4 in order

Steps 1 to 5 are implemented (`docs/specs/LOOM_2.md`) and await the owner's review; step 4 became seven synergies with Silent Command. Attacks that ignored walls and a mark for threats off screen are implemented too (`docs/specs/FAIR_COMBAT.md`).

1. One shared burst per reaction and tick, then rerun the Loom simulator.
2. Remaining compiler and interface errors: synergies not recomputed by Hybrid Weave, mana shown without relic multipliers, missing warnings.
3. Hero changes: Ilunë rearms per wave, Orin's strikes align stars, Kaizz's dash gathers threads.
4. Six synergies that change behavior: Briar Conduit, Gilded Blight, Nightfall Anchor, Winter Briar, Debt Current, Ashen Mirror.
5. Sigil paths during a run, for six deliveries. Only after step 1 holds.

## 6. Decisions that belong to the owner

- Steam account and App ID; scope of the demo.
- Project license, and the legal question about files exported from Blender (`docs/ASSET_LICENSES.md` §3).
- Review of the hero models, the Hearth, the map edges and the new painted art.
