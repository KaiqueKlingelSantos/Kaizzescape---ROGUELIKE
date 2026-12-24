# KAIZZESCAPE — Roadmap and Feature Status

> **Done** = implemented and verified (test, E2E check, recorded run or reviewed screenshot; evidence listed). **Partial** = works, with known gaps listed. **Not started** = no code yet.
> Last verification: `npm test` 1,253 passed, 8 opt-in measurements skipped, `npm run bench` 12/12, browser flows 78/78 (run one flow at a time with `--only`). The current plan and per-area status are in `docs/studio/`.

## M1 — Vertical slice (current milestone)

### Foundation
| Feature | Status | Evidence / gaps |
|---|---|---|
| Architecture (module boundaries, sim/presentation split, composition root) | Done | `TECHNICAL_ARCHITECTURE.md`; the sim runs headless in 60+ tests |
| Deterministic fixed-step simulation, seeded RNG streams | Done | `simulation.test.ts` determinism digest |
| Isometric camera, camera-relative movement, mouse + gamepad aim, aim assist | Done | E2E "WASD moves the player", "left stick moves the player" |
| Dash with i-frames, weave strike, input buffer | Done | `combat.test.ts` |
| Environment: Forgotten Forest biome (tiles, props, hazards, secret walls, doors) | Done | E2E screenshots 03, 09, 10 |

### Magic
| Feature | Status | Evidence / gaps |
|---|---|---|
| 8 delivery kinds, 17 delivery sigils and 16 fusions | Done | `compiler.test.ts`, `combat.test.ts` |
| Modifiers (19; required: 10) | Done | Compiler tests per modifier |
| Multicast (twin, triple) | Done | Compiler tests |
| 10 elements, 13 statuses, 10 reactions (ICD, no chaining) | Done | `combat.test.ts` reaction tests. The autopilot doesn't trigger reactions (KZS-021). |
| 12 data-driven synergies | Done | Compiler tests |
| Visual spell builder (Loom): drag-and-drop, select-and-place, cast groups, mana/delay/recharge, diagnostics, synergies | Done | E2E Loom checks (mouse and gamepad), screenshot 04 |

### Enemies and combat
| Feature | Status | Evidence / gaps |
|---|---|---|
| 24 regular enemies over six floors (7 base archetypes) + elites | Done | `combat.test.ts`, autopilot floors |
| Telegraphs for every enemy attack; attack tokens | Done | `combat.test.ts` |
| Boss: Thornveil, 3 phases, core exposure, arena hazards, no phase skipping | Done | `simulation.test.ts` (phases 2 and 3 on 3 seeds), E2E full run |
| Hit feedback: flash, hit stop, shake, damage numbers, SFX | Partial | Visible in screenshots. SFX play without errors but have **not been reviewed by ear** (the dev environment has no audio output). |

### World and progression
| Feature | Status | Evidence / gaps |
|---|---|---|
| Procedural floors (graph-first, validated, retries, secrets, shop, shrine, treasure, elite) | Done | `dungeon.test.ts` (500 seeds) |
| Relics (42), gold, shop, shrine, chests, sigil choices biased by build | Done | `rooms.test.ts`, `meta.test.ts` |
| Meta: Echoes, Constellation skill tree (19 nodes), sigil unlocks | Done | `meta.test.ts`, E2E Sanctum purchase |
| Characters (6; 5 unlockable) | Done | Character select screenshot 02; unlock on Warden kill shown on victory screen 11 |
| Achievements (17, local; cheated runs never reach the platform layer) | Done | `meta.test.ts`, `ui-data.test.ts`, E2E checks |
| Save: versioned, checksummed, backup, migrations | Done | `meta.test.ts`, E2E persistence after reload |
| World Evolution W1: world audit and measured baseline | Done | `docs/world/QA_WORLD_REPORT.md` (P0–P3, baseline tools `npm run world:baseline`, `e2e/worldtour.mjs`) |
| World Evolution W2: art direction, pilot map (Forest), phased plan | Done | `docs/world/*.md`; the owner started the Forest pilot on 2026-12-16 |
| World Evolution W3a: pay first (chunk culling, hidden faces) | Done | `QA_WORLD_REPORT.md` §7.1: −82% to −93% triangles per view, draw calls unchanged, image unchanged within capture noise |
| World Evolution W3b: Forest room shapes (glade, grove, ridge, hollow) | Done (owner review of the capture sheet pending) | `QA_WORLD_REPORT.md` §7.2: 99 % of Forest fight rooms shaped, mean open share 82.8–89.0 %, generation p99 17.5 ms over 10,000 seeds, other biomes byte-identical, stress scenes within 10 % |
| Catacomb room shapes (nave, apse, flooded crypt) | Done (owner review pending) | `docs/world/PROCEDURAL_GENERATION.md` §4.1; `tests/catacomb-shapes.test.ts` |
| Destructible objects, Forest pilot (three objects, reward tables) | Done (owner review pending) | `docs/world/DESTRUCTIBLE_OBJECTS.md`; `tests/props.test.ts`, `tests/prop-view.test.ts` |
| World boundary (black map edges) | Partial | `docs/world/WORLD_BOUNDARY_QA.md`: every floor measured; two Low boss corners miss the contrast target; owner review pending |
| World Evolution W3c–W9: depth, living ambience, points of interest, light pools, low-power profile, other biomes, QA | Not started | Plan and acceptance criteria in `docs/world/WORLD_ART_DIRECTION.md` §6.2 |

### UI, audio, platform
| Feature | Status | Evidence / gaps |
|---|---|---|
| Screens: main menu (live 3D), character select, HUD, Loom/inventory, relics, Sanctum (skill tree, collection, achievements, history), map, settings, pause, choices, shrine, victory/defeat | Done | E2E screenshots 01–12 |
| Full keyboard/mouse and gamepad navigation, rebinding, device glyphs | Partial | Verified with a virtual pad only (KZS-020) |
| Accessibility: UI scale, shake scale, hit stop toggle, damage numbers toggle, reduce flashing, colorblind-safe telegraphs, aim assist | Done | Settings screenshots 07/08 |
| Localization EN / PT-BR | Partial | UI and most content texts are translated, with parity tests. Synergies, reactions and Constellation nodes are English only (KZS-016). |
| Adaptive procedural music + SFX | Partial | State machine verified in code and tests. Not reviewed by ear. |
| Performance: sim budget and allocations | Partial | Sim 0.15 ms/tick in the stress test; GC reduced 6× but not zero (KZS-018) |
| 60 FPS on real GPUs and Steam Deck | Not started | Needs hardware (PERFORMANCE_REPORT §5) |
| Steam integration | Not started | Platform seam and docs ready (`STEAM_PREP.md`); needs the owner's credentials |

## M2 — Steam-ready demo (next)

1. Desktop wrapper (Electron): built, with full screen and window sizes (`docs/desktop/`). Left: play it on Windows. No V-sync option: the engine always syncs.
2. `SteamPlatform`: achievements, Steam Cloud, rich presence, Steam Input config. Needs the owner's App ID.
3. Hardware performance pass: discrete GPU, integrated GPU and Steam Deck. Then lock the quality presets.
4. Physical gamepad pass (Xbox, DualSense, Deck).
5. Content localization (KZS-016), plus a pseudo-localization overflow check.
6. Audio review by ear and a mix pass.
7. Tutorial and onboarding room (first run teaches Loom basics), plus seed-sharing UI.
8. Playtest build (Steam Playtest app), then telemetry-free feedback form.

## M3 — Content expansion

- Biomes 2–5 (Abyssal Catacombs, Crimson Citadel, Arcane Ruins, Void Dimension), each with 4+ enemies and a 3-phase Warden. **Partial:** the Catacombs (C4), Citadel (C5), Ruins (C6) and Void Dimension with the Unraveler (C7a) are implemented and tested (`docs/specs/CONTENT_EXPANSION.md`); the Prison Heart floor with the Hollow Sovereign (C7b) is implemented and tested, so a normal run has six floors; the Void rift with the secret boss Your Echo (C7c) is implemented and tested. The Forest pass (C8: Lantern Stag, Thornveil redesign with the cage, root walls and phase-3 uproot, model pass on every Forest enemy) is implemented and tested (`tests/forest.test.ts`, captures in `docs/visual/c8/`).
- **The Weavers' Hearth (hub), 3D hero select and biome seams** (`docs/specs/HUB_AND_PROGRESSION.md`, brief `docs/prompts/HUB_AND_CHARACTER_SELECT_PROMPT.md`). The owner asked for it on 2026-12-10. **Partial:** spec (H0), the rules underneath (H1: seams, Forge and Peddler catalog, tier scaling, save v3) and the 3D hero select (H2: six pedestals, locked statues, stat bars, unlock progress, Echo purchase) are done and tested. The Hearth itself (H3a–H3b: authored floor, stations, look, set pieces, Garrow Vane and Sel Marrow with idle loops, prompts EN/PT) is built and tested and is the menu's live backdrop; the owner's review of its NPC and prop captures is pending, and its station screens and the full loop (H4–H5: Forge, Peddler, seams, expeditions, results, save v4) are built and tested; audio, VFX and polish remain (H6–H7). On 2026-12-15 the owner dropped the title screen: the menu options show at boot and Play lands in the Hearth. Scope:
  - the 3D lineup moves into the Hearth's Hall of Weavers, and the menu's backdrop becomes the Hearth;
  - a walkable hub with the Threadsmith's forge, the Echo Peddler, the Star Table (Constellation) and the Hall of Weavers;
  - one seam per biome, opened in order by first clears, with tiered difficulty and a catch-up kit;
  - today's six-floor run kept as the Traversal;
  - save schema v3 with a migration that keeps reached content.
- **The Chronicles** (`docs/chronicles/`): an illustrated codex per world and hero. **Partial:** prototype with the Forest and Orin; five worlds and five heroes wait for the owner's approval.
- Relic synergies, events, curses and a heat/difficulty ladder.
- Daily seeded run and leaderboards (Steam).

## M4 — Early Access / 1.0

Owner decision on Early Access vs 1.0, pricing (premium, no microtransactions), Next Fest timing, trailer and press kit.
