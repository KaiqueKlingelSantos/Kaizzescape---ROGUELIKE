# KAIZZESCAPE — Low-Power and Mobile World Optimization

> World Evolution: performance of the world on modest hardware.
> **Scope (open question for the owner):**
> - The approved low-power target is the **Steam Deck** (decision Q2).
> - The game runs in a browser, but it has **no touch input**, so phones cannot play it today (`QA_WORLD_REPORT.md` W-P0-scope).
> - This plan treats "mobile" as *modest and low-power hardware*: Deck, integrated GPUs, old laptops, and phones' GPUs as a stress reference.
> - Touch controls would be a separate project, with its own approval.

## 1. Baseline (measured, `QA_WORLD_REPORT.md` §3)

| Measure | Value | Note |
|---|---|---|
| Draw calls, quiet room | 35–40 (65 in the shop) | Low ceiling 180, Medium 195 |
| Triangles drawn, quiet room | 181k (Forest) – 236k (Citadel); 39k (Heart) | Constant across rooms: the whole floor is drawn (W-P1-3) |
| Level build, CPU | 71–117 ms average, ≤ 190 ms max | Node on the shared CPU; GPU upload not included |
| Generation | 4–5.5 ms average, p99 ≤ 22 ms | — |
| Run start | 360–477 ms | SwiftShader, hero file loaded |
| Shader programs | 38–39 | Precompiled with the floor |
| Download | 4.9 MB `dist/`; environment textures and audio 0 B | — |
| Frame time, FPS, memory on a device | **not measured** | No device in this environment |

## 2. Profiles

The four presets stay (`src/data/quality.ts`) and the manual choice always wins. "LOW / MEDIUM / HIGH" from the master prompt map to Low / Medium / High; Ultra stays for strong PCs.

| Budget | Low | Medium | High / Ultra |
|---|---|---|---|
| Triangles drawn, level | ≤ 60k | ≤ 90k | ≤ 140k |
| Draw calls (scene ceiling, existing) | 180 | 195 | 280 |
| Pixel ratio cap × resolution | 1.5 × 0.75 (existing) | 1.5 × 1 | 2 × 1 |
| Shadows | off | off | on |
| Ambient particles (`VFX_GUIDELINES.md` §3) | 0 | ≤ 12 | ≤ 24 |
| Instanced ambient life | 0 | ≤ 32 | ≤ 64 |
| Background layer | silhouettes only | full | full |
| Light pools | on (one draw) | on | on |
| Dynamic resolution floor | 0.6 | 0.7 | 0.8 |

The triangle budgets are targets for the level after Phase 3a. They are checked by the world tour, not by a device.

## 3. Plan

| Step | Change | Phase |
|---|---|---|
| 1 | Chunk the level's instanced meshes by grid region, so frustum culling rejects off-screen rooms | 3a |
| 2 | Top-face floor; fewer segments and no hidden faces on pebbles, trees and ring props | 3a |
| 3 | Per-preset switches for every world addition (table above); Low turns ambient life off first | 4–6 |
| 4 | **Startup probe:** pick the first preset on first boot only. The player can change it at any time | 7 |
| 5 | **Frame-time governor:** dynamic resolution within the profile's floor | 7 |
| 6 | Spread the floor build over frames behind the floor transition, if a device shows a hitch | 7 (only if measured) |

**Startup probe (step 4).** It runs once, and its answer is saved in the settings:
- It does not rely on the user agent alone. The user-agent string is at most one weak hint.
- It renders the menu backdrop for about 2 s and measures the frame time.
- It reads WebGL capabilities: `MAX_TEXTURE_SIZE`, `MAX_SAMPLES`, float render targets.
- It reads `navigator.hardwareConcurrency` and, where present, `deviceMemory`.
- It reads the unmasked renderer string as a hint only.

**Frame-time governor (step 5):**
- Lowers the internal resolution in 0.05 steps when the 1-second p90 frame time exceeds the target (16.7 ms, or 25 ms in a 40 Hz mode), and raises it after 5 s under 80 % of the target.
- Changes are rate-limited so the image does not pump.
- It never changes the preset by itself; it can suggest one in the settings.

## 4. Acceptance

- Each step is measured before and after with `npm run world:baseline` and `node e2e/worldtour.mjs`. Draw ceilings are checked with `node e2e/renderstats.mjs --check`, and leaks with the soak.
- Real frame times are reported only when measured on a named device (Deck, a laptop with an integrated GPU, a phone with a gamepad). Until then every device row says "not measured".
- No reduction may hide gameplay information: telegraphs, hazards, pickups and enemies are never culled while on screen.
