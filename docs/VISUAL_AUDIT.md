# KAIZZESCAPE: Visual Audit (Phase 0 baseline)

> Build 0.1.0, captured on 2026-12-05 from the production bundle at the default settings: quality Medium, bloom on, resolution scale 1, 1280×720 viewport at device pixel ratio 2. The renderer caps the canvas at 1.5× on Medium, so it renders at 1920×1080.
> All GL captures in this container use SwiftShader, a software rasterizer. They show the image correctly, but they say nothing about frame rate.

## 1. How the captures are made

- **Stage API** (`src/dev/stage.ts`). This hook exists only in debug builds (`?debug=1` or the dev server) and is exposed as `window.__kzs.stage`.
  - It drives the real simulation and the real presentation through the same fixed 1/60 s step as the game loop.
  - It can freeze, step N ticks, teleport into a room (optionally `quiet`, so no wave spawns), spawn enemies, set the Loom, hold a scripted input, advance the boss to a phase through the regular phase transition, finish a run through the regular kill and portal path, and open the Loom, map or pause screen.
  - Any staged session is marked as tainted and never reports achievements to the platform layer. The E2E check behind this is the "debug autopilot never reports" rule, and a manual check gave `platformAchievements: 0` after a staged victory.
- **Capture script** (`e2e/capture.mjs`). It uses the same seed (8919), the same steps and the same scripted input every run, so each scene's composition is reproducible. Cosmetic particle jitter is not seeded and can differ slightly between runs.
  - Output: 31 PNGs in `e2e/artifacts/capture/<label>/` (git-ignored).
  - Contact sheets go to `docs/visual/<label>/`:
    - `sheet-color.jpg`: all captures;
    - `sheet-grayscale.jpg`: value structure, gameplay scenes only;
    - `sheet-cvd.jpg`: six key scenes × {normal, deuteranopia, protanopia, tritanopia}. The simulation uses the Machado, Oliveira & Fernandes (2009) severity-1.0 matrices applied in linear RGB.
- Command: `npm run build && node e2e/capture.mjs --label baseline`. It takes about 5 minutes under SwiftShader.

| Group | Captures |
|---|---|
| UI | 01 menu · 02 character select · 03 Sanctum · 04 settings · 70 Loom · 71 map · 72 pause · 73 victory · 74 defeat |
| Combat | 10 first room with HUD · 11 low HP · 12 same fight without HUD · 50 worst case (10 enemies + twin multishot) |
| Enemies | 20 lineup of all 7 · 21 elites vs regular |
| Elements | 3x-fire … 3x-gravity (spark bolt + rune burst on a barkhide) |
| Reactions | 40 Steam Burst · 41 Toxic Blaze · 42 Arcane Detonation (all three fired, verified through `stage.counters()`) |
| Boss | 61 / 62 / 63, phases 1–3 |

## 2. What already works (keep)

- **The player reads first.** The cyan body glow plus the ground ring keep the hero findable in every combat capture, including the worst case (50).
- **Hostile projectiles use a reserved hue.** Pink/magenta spores (50) never look like player spells.
- **Telegraphs** (orange ground discs that fill toward activation, 61 / 63) stay readable under all three CVD simulations, because they differ in value as well as hue.
- **UI is coherent:**
  - one display face (Cinzel) and one text face (Inter);
  - consistent panels;
  - boss bar with phase notches;
  - Loom diagnostics and synergies in plain language;
  - rarity shown with a letter as well as color.
- **The low-HP state** (11) pairs the red vignette with the numeric bar, so it never relies on color alone.

## 3. Issues, prioritized (readability > coherence > beauty > detail)

Severity: **P0** hides gameplay information · **P1** clearly hurts readability or identity · **P2** polish.

### Readability

| ID | Sev | Evidence | Cause (code) | Fix direction | Phase |
|---|---|---|---|---|---|
| R1 | P0 | 62-boss-phase2: a Steam Burst turns into a white blob that completely hides the boss. 41: Toxic Blaze has the same problem. | The reaction VFX (`worldView.ts`, `reaction` handler) is 50 additive particles of size 0.32 at HDR intensity 2.8, in reaction colors that are near white (steam `0xdff6ff`, shatter `0xbff4ff`, eclipse `0xfff6d8`). This goes through bloom with threshold 0.9 and strength 0.85. | Per-tier VFX intensity budget. Reaction signature built from shape (ring, shards, glyph), not a filled disc. HDR cap on near-white colors. Rule: the target's silhouette must stay visible. | 5 |
| R2 | P0 | 20-enemy-lineup in grayscale: duskstalker, shaman, gloomwing and bramblebomb almost vanish into the floor. | Enemy albedos are dark, the floor is a dark mid-tone, and the outlines are dark, so there is no value separation. | Value band for enemies above the floor, plus a cool rim (fresnel) on all actors. Outline stays as a secondary cue. | 3–4 |
| R3 | P0 | Every combat and boss capture: sealed-door barriers are the brightest objects on screen and spill a lime bloom halo. | `level.ts` `doorMat`: biome accent `0x9dff5c` as emissive at intensity 1.3–1.65, opacity 0.78, on 1×1.7×1 boxes. | Doors must sit below the player in value: dark translucent body, glow only on the rune edge, much lower intensity. | 2–3 |
| R4 | P1 | Every scene: teal wall mushrooms read like pickups or projectiles, in the same hue family as the player accent (`0x7cf3ff`). | `level.ts` `mushroomMat`: emissive `0x5cf2c8` at intensity 1.0. | Move decor glow away from the player and pickup hues, make it smaller and dimmer, and keep it off walkable edges. | 2 / 4 |
| R5 | P1 | Grayscale sheet 3x-*: the 10 element casts can't be told apart (a white ring plus sparks). The target gets a flat full-body tint. | Element identity is carried only by color. Status tint replaces the albedo (`entities.ts` `STATUS_TINT`). | Shape language per element: projectile silhouette, trail and impact pattern. Status overlays as rim plus pattern instead of a body fill. | 3 / 5 |
| R6 | P1 | sheet-cvd 62 / 63: under protanopia and deuteranopia the phase 2/3 bramble ring collapses toward the floor value. | Hazard tiles are red on dark red; only the spikes carry shape. | A value step and edge line at the hazard border, with the hostile hue kept. | 3–4 |
| R7 | P1 | 10-combat-hud: the impact flash covers the thornling being hit. | Same additive impact stack as R1, at lower intensity. | Smaller hot core, shorter life, and the impact sits on the near side of the target. | 5 |
| R8 | P1 | 62 / 63: two "STEAM BURST" labels drawn on top of each other and over the damage numbers. | Each reaction spawns its own big label (`numbers.spawn`). | Merge identical reaction labels within a short window and radius; offset the stack. | 6–7 |
| R10 | P1 (safety) | Code audit of every light or emissive oscillation in `src/render`. **Arena warning** (`level.ts`): saturated red HDR plane over a whole ring of tiles, opacity 0.3↔0.7 at 2.2 Hz. **Burning/shocked status:** body emissive ±0.2 at 4 Hz. **Player i-frame blink:** white emissive at 6.4 Hz. None of these are attenuated by "Reduce flashing". | Hardcoded `Math.sin(time * k)` per effect, with no shared limit. | Every pulse comes from data tokens with a frequency cap (≤ 3 Hz for any luminance change, ≤ 1.5 Hz and a small amplitude for large or red areas). "Reduce flashing" switches pulses to steady states. A test asserts the caps. | 1 / 2 / 9 |
| R9 | P2 | 70-loom: the auto-focused sigil's tooltip opens over the screen title and section header and leaves the panel. | Tooltip placement anchors above the focused slot, without clamping. | Clamp to the panel and prefer below or right; let the panel own the tooltip area. | 7 |

### Coherence

| ID | Sev | Evidence | Cause | Fix direction | Phase |
|---|---|---|---|---|---|
| C1 | P1 | Every scene: floor, wall tops and the forest share one green. Trees are near-black cones that read as holes. | `biomes.ts` palette has floor `0x33503d / 0x3c5c46` and wall top `0x4a7a55`, all the same hue. Trees get no key light. | Art bible value bands per plane, a warm key / cool shadow split, and tree crowns that catch the key light. | 1–2 |
| C2 | P1 | 50-chaos: the barkhide (tank) has a wall-top green crown and camouflages against the walls. | The enemy palette overlaps the environment hue band. | Reserve hue bands: environment, actors, player magic, hostile threat and pickups each get their own band. | 1 / 4 |
| C3 | P2 | 20 / 21: spawn portals are violet (`0xb36bff`), close to the arcane and shadow element hues. | No reserved spawn-portal hue. | Token for spawn and summon magic outside the element hues. | 1 / 5 |
| C4 | P2 | 3x-*: a status turns the whole enemy orange, purple, etc., and its identity is lost. | Full-body status tint. | Overlay (rim, pattern, emissive cracks) over the original albedo. | 3 |

### Beauty

| ID | Sev | Evidence | Fix direction | Phase |
|---|---|---|---|---|
| B1 | P1 | Flat lighting: no height fog or atmosphere depth, no darkening at wall bases, no light pools. The void around rooms is flat navy. | Biome lighting rig (key, fill, rim), height fog, ground occlusion at wall bases, light pools from emissive props. | 2 |
| B2 | P2 | The floor is a two-tone checker with faint tile lines. Grass tufts are tiny and uniform; there are no decals. | Ground variation (moss, stones, dirt patches) driven by a seeded noise mask, plus decals. | 3–4 |
| B3 | P2 | 01-menu: the hero is small, with large empty dark areas and no foreground framing or depth. | Composed menu shot: framing foliage, a light shaft, a slow camera. | 6–7 |
| B4 | P2 | Only tonemapping and bloom: no grading per biome, no vignette in normal play. | Per-biome grade (lift, gamma, gain, saturation) and a subtle vignette, data-driven. | 2 |
| B5 | P2 | Stumps and rocks are plain primitives without material variation or rim. | Facet tint variation and a value gradient by height. | 3–4 |

### Detail

| ID | Sev | Evidence | Fix direction | Phase |
|---|---|---|---|---|
| D1 | P2 | Medium, the default preset, has no real-time shadows, only blob shadows. Shadows exist only on High. | Low/Medium/High/Ultra presets defined in data; a cheap shadow option on Medium if the budget allows. | 8 |
| D2 | P2 | 73 / 74: result panels are small on a large screen, with a lot of empty space. | Staged reveal and a larger composition. | 7 |

## 4. Bugs found during the capture work (fixed, with regression tests)

| ID | Bug | Root cause | Fix | Test |
|---|---|---|---|---|
| KZS-022 | Crash on the boss intro (and on the first cleared room) when audio was never unlocked, for example a gamepad-only player. | `roomCleared`, `bossIntro`, `bossPhase`, `secret` and `loot` call `tone()` / `hiss()` without voice limiting, and those dereferenced a null `AudioContext`. | `tone()` and `hiss()` are no-ops while there is no context. | `tests/audio.test.ts` (failed before the fix). |
| KZS-023 | Pressing Esc to close the map also opened the pause menu, and play didn't resume. | Esc is both UI "back" and the pause key. The map had no `onBack`, so the stack popped it without `closeModal()` (no input flush, gameplay left disabled). | `MapScreen.onBack` closes through `closeModal`. A UI "back" press also consumes the pause action. | E2E check "Esc closes the map without opening pause, and play resumes" (failed before the fix). |

Known limitation, not fixed: browsers only allow audio after a pointer or keyboard gesture. A gamepad-only player hears nothing until such a gesture. A desktop wrapper (Electron or Tauri) can relax the autoplay policy; see `STEAM_PREP.md`.

## 5. What cannot be judged here

- Frame rate and GPU cost on real hardware (SwiftShader only).
- Motion quality: the captures are frozen frames. Animation timing is judged from step sequences, not from video.
- Audio by ear.
