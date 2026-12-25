# KAIZZESCAPE — Technical Architecture

> Applies to version 0.1.0 (vertical slice). Every claim here is backed by code in `src/` and tests in `tests/` or `e2e/`.

## 1. Engine decision (ADR-001)

**Context.** The workflow skills default to Unity 6 + URP. Step 0 (engine detection) found no Unity, Godot or Unreal project and no editor binaries in the development environment, which is a headless Linux container. A Unity project cannot be opened, built, tested or played here, and we refuse to ship code that was never run.

**Decision.** Build the game on a web-standard stack that can be built, run, played and tested end to end in this environment:

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript 7 (strict, `noUnusedLocals`) | Type safety; same code runs in the browser, in Node tests and in a desktop wrapper |
| Rendering | three.js 0.187 (WebGL 2) | Mature, MIT licensed, enough for stylized low-poly isometric 3D with HDR bloom |
| Build | Vite 8 (`base: './'`) | Fast builds; relative paths so the same `dist/` works from a file server or a desktop wrapper |
| Tests | Vitest 5 (Node) + Playwright (real Chromium) | Unit and simulation tests headless; E2E on the production bundle |
| Audio | WebAudio, synthesized at runtime | No third-party samples (license-free) |

**Path to Steam (not done yet, see `STEAM_PREP.md`).** Wrap `dist/` in Electron or Tauri and use `steamworks.js` / Steamworks SDK for achievements, cloud saves and rich presence. The `PlatformServices` interface (`src/platform/platform.ts`) is the seam: today only `NullPlatform` exists, and it makes no network calls.

**Consequences.**
- No Unity-specific skill guidance (asmdefs, ScriptableObjects, URP) applies literally. The equivalent principles are applied instead: module boundaries, data-driven catalogs, a sim/presentation split and allocation discipline.
- GPU performance can only be measured on real hardware. This container renders with SwiftShader (a software rasterizer), so in-browser FPS here is not representative (see `PERFORMANCE_REPORT.md`).

## 2. Module map

```
src/
  core/      events (typed EventBus), rng (seeded xorshift streams), math, spatialHash (+ QueryBuffer)
  data/      balance (all tunables), biomes, characters, elements (+ reactions), enemies, relics, sigils, synergies
  magic/     compiler — Loom slots → CompiledCast[] + diagnostics (pure function)
  world/     tilemap, dungeon (graph-first floor generator with validation + retries)
  combat/    damage pipeline, statuses, reactions
  sim/       world (fixed-step simulation root), player, enemyAI, deliveries, projectiles, spells,
             rooms (RoomDirector: waves, doors, rewards, shop, shrine, boss phases), flowField, motion, run (RunState)
  meta/      progression (Constellation nodes, achievements, Echo rewards, applyRun)
  save/      versioned profile store (checksum, backup, migrations)
  input/     keyboard/mouse/gamepad, rebinding, device glyph switching, UI navigation events
  render/    renderer (WebGL + bloom), isoCamera, level, models (procedural meshes), entities, fx, particles, telegraphs, worldView
  audio/     AudioEngine (procedural SFX + adaptive generative music, voice limiting)
  ui/        dom toolkit + ScreenStack, i18n (EN/PT-BR), icons, widgets, hud, loom, map, menus, sanctum, damageNumbers, styles.css
  platform/  PlatformServices + NullPlatform
  app/       main.ts (composition root, state flow, frame loop), audioBinder, runTracker
  dev/       autopilot (bot that plays through real SimInput), stage (debug capture stage), gallery (model viewer, dev only)
```

**Dependency direction:** `core ← data ← magic/world ← combat/sim ← meta/save ← render/audio/ui/input ← app`. The simulation (`sim`, `combat`, `magic`, `world`) never imports `render`, `audio`, `ui`, `input` or the DOM; this is how 60+ tests run headless in Node. `app/main.ts` is the only place where everything is wired together.

## 3. Simulation

- **Fixed step:** `World.update(1/60, SimInput)`. The app runs a fixed-step accumulator (`maxSteps` guard against spiral of death; debug `?speed=` time scale).
- **Determinism:** all randomness comes from seeded `Rng` streams (`rngCombat`, `rngAi`, loot, generation) derived from the run seed. Time comes only from `dt`. A test runs the same seed twice and compares a digest of positions, HP, RNG states and counters bit for bit.
- **Events:** the sim publishes typed events (`EventBus<SimEvents>`: hit, kill, reaction, telegraph, roomLocked, bossPhase, …). Presentation (VFX, audio, HUD, achievements tracker) only subscribes; it never mutates sim state.
- **Input contract:** `SimInput { moveX, moveY, aimX, aimY, castHeld, strikePressed, dashPressed, interactPressed }`. The autopilot produces the same struct as a human, so bot runs exercise the real code path.
- **Spatial queries:** uniform grid hash rebuilt per tick. Per-tick callers use `queryTeamInto(..., QueryBuffer)`, which does not allocate. `queryTeam` (allocating) is reserved for event-driven code (explosions, reactions).
- **Pools:** projectiles (cap `COMBAT.globalProjectileCap` = 1800) are pre-allocated and reused. Projectile spawn reuses each slot's `hitIds` array.
- **AI:** per-enemy FSM (spawning → chase → windup → active → recover; transition for the boss). Utility-like attack choice weighted by data. Global attack tokens (≤ 2 melee, ≤ 3 ranged). A BFS flow field toward the player is recomputed only when the player changes tile. Attack cooldowns are stored as world "ready-at" times (no per-tick decrement).

## 4. Magic compiler

`compileLoom(slots)` is a pure function: it reads slots left to right and produces `CompiledCast[]` (nodes with delivery, accumulated modifier stack, elements, synergies, mana and cast delay) plus `Diagnostic[]` (wasted modifier, element overflow, empty Loom, missing multicast targets). The HUD, the Loom screen and the simulation all consume the same compiled output, so the crafting UI cannot disagree with gameplay. Measured cost: ~7 µs per 10-slot Loom (`npm run bench`).

## 5. Presentation

- **Renderer:** WebGL 2, ACES tonemapping, an UnrealBloom pass (toggleable), a resolution scale and three quality presets. Inverted-hull dark outlines on enemies and an accent rim on the player keep the readability hierarchy. All meshes are procedural (`render/models.ts`); there are no external model or texture files.
- **Isometric camera:** orthographic, fixed yaw and pitch, damped follow, trauma-based shake (scaled or disabled in settings). Movement and aim are camera-relative (`iso.right` / `iso.forward`).
- **Telegraphs:** ground decals that fill toward activation using the attack's own timing data. They have a reserved hostile hue and a colorblind-safe variant.
- **UI:** DOM overlay. `ScreenStack` (push / pop / replace with fade-and-slide transitions). Only the top screen is interactive: covered and leaving screens are `inert`. Spatial focus navigation over `[data-nav]` is shared by keyboard arrows, the d-pad and the stick. Tooltips are driven by focus (hover focuses), so no information is hover-only. Rarity is shown by color, frame shape, pip letter and label. All UI chrome strings come from the typed EN/PT-BR table, and a missing PT key is a compile error.
- **Audio:** `AudioEngine` synthesizes SFX per delivery and element, impacts, reactions and UI sounds, with voice limits and per-sound cooldowns. Music has generative layers that crossfade by state (menu, explore, combat, boss, victory, defeat). `audioBinder` maps sim events to sounds.

## 6. Persistence

`ProfileStore` writes `{ format: 'kzs', version, savedAt, checksum, data }`. Each write first copies the previous good save to a backup key. Loading verifies the checksum, runs migrations in order (`MIGRATIONS[n]` upgrades v n → n+1) and falls back to backup, then to a fresh profile; corrupt data never crashes the game. Newer-version saves are refused, not clobbered. Schema v3 (Hub H1) adds the Hearth progress (`biomesCleared`, `biomeBest`, `seamsEntered`, `hearth`, `lastCharacter`); its v2 → v3 migration infers cleared biomes from the old profile with a frozen copy of the plan order, and load drops unknown ids and clamps upgrade levels. Two optional fields joined schema v5 without a migration, because a save without them loads as before: `openRun` (the journey in progress: the state its floor began with, the state at the last cleared room, and what was counted so far; Continue restarts that floor) and `lessons` (hints already learned; a profile with runs counts as having learned them all). One window owns the save at a time, and a store never writes over a save it has not read (`checkSuperseded`). The key-value store is localStorage in the browser and memory in tests. A Steam Cloud file store is planned for the desktop wrapper.

## 7. Debug and test hooks

- `?debug=1` (or any dev build) exposes `window.__kzs.state()`: screen stack, FPS, HP, position, mana, room, Loom, casts, victory and game-over flags, Echoes, enemies, projectiles.
- `?autopilot=1&god=1&speed=4&seed=N`: the bot plays the real build (used by E2E).
- `window.__kzs.stage` (same condition): deterministic capture stage that freezes, steps, teleports, spawns, sets the Loom, scripts input and advances boss phases through the real fixed step (`src/dev/stage.ts`). Used by `e2e/capture.mjs`. A staged session is tainted and never reports to the platform layer.
- `/gallery.html` (dev server only): every model under in-game lighting.
- `scripts/soak.ts` (headless throughput over many seeds), `scripts/print-floor.ts` (ASCII floor dump).

## 8. Quality gates in this repository

| Gate | Command | Current result |
|---|---|---|
| Type check | `npm run typecheck` | clean |
| Unit + simulation tests | `npm test` | 70 passed, 1 opt-in probe skipped |
| Sim benchmark | `npm run bench` | within budgets (see PERFORMANCE_REPORT) |
| E2E on production bundle | `npm run build && npm run e2e` | 29/29 checks (keyboard/mouse, virtual gamepad, full autopilot run) |
| Visual capture | `npm run build && npm run capture` | 31 fixed scenes + color / grayscale / CVD sheets (`docs/visual/`) |
| Allocation profile | `npm run probe:alloc` | opt-in diagnostic |
