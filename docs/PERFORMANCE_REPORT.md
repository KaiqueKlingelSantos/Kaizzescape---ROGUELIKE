# KAIZZESCAPE — Performance Report

> Target: 60 FPS (16.6 ms per frame) on mid-range PCs and Steam Deck. This report separates what was **measured** from what **still needs measuring on real hardware**.

## 1. Environment caveat (read first)

All numbers below were measured in a headless Linux cloud container (Node v22.23.5, shared vCPU). The browser in this container renders WebGL with **SwiftShader, a CPU software rasterizer**. In-browser frame rates here (about 10 FPS during E2E) measure SwiftShader, not the game, and **must not be read as the game's FPS**. GPU frame time, real-hardware FPS and Steam Deck performance are **Not measured yet** (§5).

## 2. Simulation CPU cost (measured, `npm run bench`)

`tests/perf.bench.test.ts` runs the real simulation headless (no rendering) and fails if it exceeds its budget: average sim tick < 4 ms, so at least 12 ms per frame is left for rendering.

| Scenario | avg | p50 | p99 | max | Notes |
|---|---|---|---|---|---|
| Stress: 60 immortal enemies of 6 archetypes + room waves (peak 106 enemies), player casting continuously | 0.15 ms | 0.11 ms | 0.5–1.1 ms | 4.6–7.8 ms | 1,800 ticks (30 s); max = one-off JIT/GC outlier |
| Projectile saturation: 1,500 live projectiles (both teams, bouncing) | 0.28–0.31 ms | 0.21–0.29 ms | 0.6–1.5 ms | 3.8–4.3 ms | 600 ticks |
| `compileLoom`, 10 random slots | 7–9 µs | – | – | – | 2,000 compiles |
| `generateFloor` | 3.6–4.9 ms | – | 13–27 ms | 13–27 ms | 40 seeds, includes validation retries |

Headless soak (`bun scripts/soak.ts 10`): the autopilot plays 10 full floors (mortal mode; 4 victories, 6 defeats). Throughput was **73,281 ticks/s, about 0.014 ms per 16.7 ms tick**, with peak projectiles 18–38 in normal play.

Ranges show variation over several runs on the shared container.

## 3. Garbage collection in combat (measured; gate not fully met)

Quality gate: *zero GC allocations per frame in combat*. Measured by counting V8 GC events during the 30 s stress scenario, and profiled with V8's sampling heap profiler (`npm run probe:alloc`).

| Build | Minor GCs in 30 s of stress | GC time | Sampled allocation |
|---|---|---|---|
| Before the allocation pass | 35–36 | 7.8–9.5 ms | ~260 MB |
| After (current) | 5–6 | 2.0–5.8 ms | ~26–31 MB |

Fixes applied, each verified by the profiler:
- **Spatial hash key** was outside V8's small-integer range, so every insert or query boxed a HeapNumber. It now stays below 2^30.
- **Bucket and query arrays** were cleared with `length = 0`, which drops V8's backing store, so the next `push` reallocated it. Replaced with count-based `QueryBuffer`.
- **Movement:** one closure per `moveActor` call was replaced with predicates bound once on `TileMap`.
- **Enemy AI:**
  - per-tick Map iteration with destructuring removed: cooldowns are now ready-at times;
  - attack-choice arrays replaced with count-indexed scratch buffers;
  - separation query no longer allocates;
  - array destructuring and an `every` closure removed from locomotion.
- **Flow field:** neighbour destructuring replaced with indexed access.
- **Math:** `Math.hypot` was replaced with `Math.sqrt(x*x+y*y)` in sim hot paths, because the builtin wasn't inlined and boxed its result.
- **Projectiles:** spawn reuses the pooled `hitIds` array and a constant defaults template. Homing no longer builds a `Set` per retarget.

**Status: Partial.** About 1 minor GC every 5 s in a 106-enemy worst case, each well under 1–2 ms. That doesn't threaten the 16.6 ms frame, but it is not zero. The remaining allocations are in enemy locomotion and update (likely HeapNumber boxing on generalized fields) and event payload objects (hits, kills). Next step: the presentation layer (three.js, DOM HUD) has not been allocation-profiled; profile it with Chrome DevTools on real hardware.

## 4. Built-in safety limits (data-driven, `src/data/balance.ts`)

- Global projectile cap: 1,800, from a pre-allocated pool.
- Damage numbers: capped on screen and merged, and can be disabled in settings.
- Particle systems: fixed-size pools per emitter type.
- Audio: voice limits and per-sound cooldowns.
- Bloom is optional; there are three quality presets and a resolution scale.

## 5. Not measured yet (requires real hardware)

| Item | How to measure | Status |
|---|---|---|
| GPU frame time and FPS at 1080p / 1440p / 4K | Chrome DevTools Performance + `?debug=1` FPS readout on a discrete GPU | Not started |
| Steam Deck (1280×800, ~15 W) | Desktop wrapper on device; target 60 FPS on the Low/Medium preset | Not started |
| Draw calls and overdraw in boss phase 3 | Spector.js capture | Not started |
| HUD/DOM layout cost during combat | DevTools rendering panel (layout/paint flashing) | Not started |
| Memory over a 30-minute session | DevTools memory timeline (heap must stay flat) | Not started |
| Load time from launch to menu | Production build on HDD/SSD | Not started |

## 6. Bundle

`vite build`: JS 857 kB (235 kB gzip), CSS plus fonts (woff/woff2 subsets), total `dist/` about 1.7 MB. No external model, texture or audio files.

## 7. Visual mastering pass: measurements per phase

Every phase of the visual pass (`docs/prompts/VISUAL_MASTERING_PROMPT.md`) re-runs `npm run bench` on the same container. The simulation budget must hold: average under 4 ms per tick, and GC pauses no worse than before. Render-side cost can only be judged on real hardware (§5); SwiftShader numbers are not reported as FPS.

| Phase | Stress avg / p99 | GCs in 30 s stress | 1,500 projectiles avg / p99 | Render-side change | Notes |
|---|---|---|---|---|---|
| 0: audit and capture | 0.19 / 0.40 ms | 5 (2.4 ms total) | 0.35 / 0.95 ms | none | Capture stage is debug-only; in normal builds it adds one null check per fixed step |
| 1: art bible and tokens | 0.17 / 0.44 ms | 5 (2.1 ms total) | 0.28 / 1.08 ms | none (token lookups replace constants; `pulse()` is one `Math.sin` per pulse per frame, as before) | Simulation untouched; run-to-run variance in this container is about ±20% |

