# KAIZZESCAPE — Development Log

> Chronological record of what was built and **how it was verified**. Newest entry first.

## 2026-12-05 — Visual mastering, Phase 0: audit and capture baseline

**Built**
- Debug-only capture stage `src/dev/stage.ts` (`window.__kzs.stage`): freeze, fixed-step stepping, room teleport (optionally quiet), enemy spawn, Loom override, scripted input, boss phases through the real transition, run finish through the real kill and portal path. Staged sessions are tainted and never report to the platform layer.
- `e2e/capture.mjs` (`npm run capture`): 31 fixed scenes from the production bundle, plus contact sheets in `docs/visual/baseline/`: color, grayscale, and CVD simulation (Machado 2009).
- `docs/VISUAL_AUDIT.md`: 10 readability, 4 coherence, 5 beauty and 2 detail issues, prioritized with evidence and the code cause of each. P0 items: a reaction blob hides the boss, enemies have no value separation from the floor, sealed doors are the brightest thing on screen. A safety item lists every fast luminance pulse.

**Fixed (found by the capture work)**
- KZS-022: crash on the boss intro or the first cleared room when audio was never unlocked (gamepad-only players). Regression test `tests/audio.test.ts`.
- KZS-023: Esc closed the map and opened pause in the same press, and play stayed disabled. New E2E check.

**Verified**
- `npm run typecheck`: clean.
- `npm test`: 70 passed, 1 opt-in probe skipped.
- `npm run bench`: stress avg 0.19 ms, p99 0.40 ms, 5 GCs in 30 s; 1,500 projectiles avg 0.35 ms.
- `npm run build && npm run e2e`: 29/29.
- Capture: 31/31 scenes in 310 s; all three staged reactions fired.

## 2026-12-04 — UI, E2E, performance pass, production docs

**Built**
- Complete DOM UI on a shared toolkit (`ScreenStack`, spatial focus navigation, focus-driven tooltips, rarity frames, SVG icon set).
- Screens:
  - main menu with live 3D backdrop, character select;
  - HUD: HP trail, mana, dash, statuses, Loom bar with cast groups and recharge, boss bar with phase notches, minimap, toasts, world-anchored prompts, low-HP vignette;
  - Loom crafting: mouse drag-and-drop plus keyboard/gamepad select-and-place, cast brackets, mana/delay/recharge, diagnostics, synergies;
  - relics, map, pause, settings (5 tabs, keyboard and gamepad rebinding), sigil/relic choices, shrine, victory/defeat, Sanctum (Constellation, collection, achievements, history).
- Typed EN/PT-BR string table for all UI chrome; language switch rebuilds screens in place.
- App composition root (`src/app/main.ts`): state flow, fixed-step loop, auto-pause on focus loss, `RunTracker` for achievement facts, `audioBinder`, `NullPlatform`.
- Readability pass, driven by screenshot review:
  - lighting and palette;
  - enemy outlines and player rim;
  - mushroom, trap and wing fixes.
- `e2e/smoke.mjs`: Playwright on the production bundle. Covers the keyboard/mouse flow, a virtual-gamepad flow and a full autopilot run (boss, exit portal, Echoes, persistence after reload, Sanctum purchase), and fails on console errors.
- Simulation allocation pass: combat GCs reduced 6× (35–36 → 5–6 per 30 s stress). New benchmark `npm run bench` and an opt-in allocation profiler.
- Cheated-run guard: autopilot/god-mode runs never report achievements to the platform layer.
- Third-party license texts shipped in builds (`public/licenses/`).
- Production docs: README, TECHNICAL_ARCHITECTURE, ROADMAP, BUG_TRACKER, PERFORMANCE_REPORT, ASSET_LICENSES, BUILD_INSTRUCTIONS, STEAM_PREP, this log.

**Verified**
- `npm run typecheck`: clean.
- `npm test`: 69 passed, plus 1 opt-in probe skipped.
- `npm run bench`:
  - stress 0.15 ms/tick average with up to 106 enemies;
  - 1,500 projectiles at 0.28–0.31 ms/tick;
  - Loom compile 7–9 µs;
  - floor generation 3.6–4.9 ms average.
- `bun scripts/soak.ts 10`: 10 full floors, 73,281 ticks/s; mortal bot won 4 of 10.
- `npm run build && npm run e2e`: all checks passed (see the latest run in ROADMAP). Screenshots are in `e2e/artifacts/`.

**Bugs found and fixed:** KZS-001 to KZS-015 (see BUG_TRACKER). The most important: screens that were fading out still took clicks (KZS-001), found by the E2E rebind check.

**Not verified / limits of this environment**
- The container renders WebGL with SwiftShader, so real FPS is unknown.
- There is no audio output, so SFX and music were not reviewed by ear.
- No physical gamepad was available.

## 2026-12-04 — Presentation layer, audio, input, save, meta (commit 71a2524)

- three.js renderer with bloom, isometric camera, procedural models, VFX, particles, telegraph decals.
- Procedural WebAudio SFX and adaptive generative music; input with rebinding and device glyphs.
- Versioned save with checksum, backup and migrations; meta progression (Echoes, Constellation, achievements).
- Verified by unit tests (meta and save) and manual browser runs in the container.

## 2026-12-04 — Combat simulation, AI, boss, rooms, autopilot (commit 720ffa2)

- Deterministic fixed-step `World`; player kit; 8 delivery kinds; damage pipeline, statuses and reactions; 7 enemy archetypes with telegraphs and attack tokens; Thornveil (3 phases); RoomDirector (waves, doors, rewards, shop, shrine, secrets).
- `Autopilot`: a bot that plays through the real `SimInput`.
- Verified:
  - god-mode autopilot clears all critical rooms and all 3 boss phases on 3 seeds;
  - mortal runs always end in a victory or a proper defeat;
  - determinism digest matches.

## 2026-12-04 — Foundation (commit a25e20e)

- Engine decision: web stack (ADR-001 in TECHNICAL_ARCHITECTURE), because no game engine was available in the environment.
- Seeded RNG, typed event bus, data catalogs (sigils, elements, reactions, synergies, enemies, relics, characters, biomes, balance), Loom compiler with diagnostics, graph-first dungeon generator.
- GDD written before code.
- Verified by compiler tests and dungeon validation on 500 seeds.

## Earlier — Skills library

The 15 project skills in `.claude/skills/` (engineering, design, art, audio, QA, product and Steam guidance) define the workflow and quality gates used above.
