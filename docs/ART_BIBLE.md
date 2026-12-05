# KAIZZESCAPE: Art Bible

> The rules every visual in the game follows. The numbers live in code as data, in `src/data/artDirection.ts` (and `src/data/biomes.ts` for base palettes), and `tests/art-direction.test.ts` checks the rules that can be checked automatically.
> The identity is 100% original. Reference games (Hades, Dead Cells, Noita, Wizard of Legend, Magicraft) set a quality bar only: no character, UI, logo, VFX shape, signature palette, typography or screen composition is copied or imitated.

## 1. Visual pillar and readability hierarchy

**Saturated, luminous magic against a dark, misty, tactile world.**

Readability order, enforced by value, saturation and glow:

1. **Player**: mid value, accent rim, ground ring, aim reticle.
2. **Enemy threats**: hostile projectiles (dark core + magenta rim) and ground telegraphs (filled decals).
3. **Player spells**: high value and saturation, HDR emissive that blooms.
4. **Enemies**: mid value, cool rim light, dark outline.
5. **Environment**: mid-low value, low saturation, never glows above decor caps.

When beauty conflicts with readability or performance, **readability and performance win**, and the trade-off is written down here (§12).

## 2. Color script

Each biome has **one dominant color, one supporting color and one accent** (`BIOME_LOOK[biome].scheme`), plus a mood per room state.

| Biome | Dominant | Support | Accent | Status |
|---|---|---|---|---|
| Forgotten Forest | `#2f4f45` deep moss teal | `#5a4330` warm umber (trunks, stumps, earth) | `#9dff5c` spectral weave lime (door runes, secret cracks, motes) | Art-directed |
| Abyssal Catacombs, Crimson Citadel, Arcane Ruins, Void Dimension | – | – | – | Not implemented (base palettes in `biomes.ts` are design targets) |

**Room moods** (`BiomeLook.moods`) shift the grade without changing gameplay colors:

| Mood | Saturation | Exposure | Tint | Vignette | When |
|---|---|---|---|---|---|
| explore | ×1.00 | ×1.00 | none | ×1.0 | corridors, cleared rooms after the relief beat |
| combat | ×1.05 | ×0.97 | warm 4% | ×1.2 | room sealed |
| cleared | ×1.08 | ×1.04 | gold 6% | ×0.8 | relief beat after the last wave |
| boss | ×1.00 | ×0.95 | cool 5% | ×1.35 | boss room sealed |
| bossPhase3 | ×1.10 | ×0.93 | ember 8% | ×1.5 | boss phase 3 |

## 3. Value bands

Albedo bands use WCAG relative luminance of the base color, before lighting (`VALUE_BANDS`). The lit floor is the stage. Wall tops sit one band darker so the arena, not its frame, draws the eye. **Audit C1 cause:** wall tops were 0.160, brighter than the floor.

| Layer | Band | Forest values |
|---|---|---|
| Void / fog | ≤ 0.012 | fog `#0a1618` (0.007) |
| Wall sides | 0.006–0.03 | `#1a2622` (0.017) |
| Wall tops | 0.02–0.07 | `#2c4236` (0.047) |
| Floor | 0.035–0.11 | `#3a5446` / `#435f4c` (0.077 / 0.099) |
| Props | 0.02–0.10 | rock `#4f5753`, stump `#5a4330` |
| Actors | mid value + rim ≥ 0.35 | separated from any floor by a rim light, not by albedo alone |
| Magic | HDR ≥ 1.2 | spells, threats and pickups only |

**Emissive caps:**

| Source | Max HDR | Forest value |
|---|---|---|
| Decor glow | 0.6 | mushrooms 0.45 × (1 ± 0.18) |
| Sealed-door runes | 0.9 | 0.72 × (1 ± 0.2) |
| Hazard edge | 1.1 | – |

Audit R3: doors were 1.65. Audit R4: decor read as pickups.

## 4. Lighting, atmosphere and post-processing

Implemented in Phase 2 (`render/renderer.ts`, `render/heightFog.ts`, `render/finalPass.ts`, `render/level.ts`). All values come from `BIOME_LOOK`, `POST` and `RENDER_PRESETS`.

- **Key:** warm (`#ffd6a0`, 2.9) from the upper left of the screen. It gives readable top faces and soft shadows toward the lower right. Real-time shadows depend on the quality preset (`RENDER_PRESETS`: High only, 2048 map). Lower presets keep blob shadows under actors plus the occlusion described below.
- **Rim / back light:** cool (`#8fb0d8`, 1.0) from the side opposite the key, so silhouettes separate from the floor and tree crowns get a warm/cool split. It is weaker than the key, which a test enforces.
- **Hemisphere (fill):** cool sky `#9ab8c8`, dark green ground bounce `#233128`.
- **Terrain:** rooms are plateaus. A dark forest floor (`terrain.ground`, void value band) lies 1.6 units below the play floor. Cliff skirts run under every edge wall (`cliffShade`), and trees grow from the forest floor, scaled so their crowns still frame the walls.
- **Fog:**
  - Distance fog in the fog color.
  - **Height fog:** below `heightTop` (y = 0, the play floor, so gameplay is never fogged), fragments blend toward the mist color `#1b3a3a` by `density × (1 − e^(−depth × falloff))`. Rooms read as islands of light over a misty forest.
  - The height fog is a three.js shader-chunk patch with shared uniforms, so there is no per-material work or recompile on change. Custom VFX shaders never use fog, so magic is never fogged.
- **Contact occlusion (cheap):**
  - floor tiles darken by `wallOcclusion` per neighboring wall;
  - wall sides darken toward their base;
  - cliffs darken toward the mist;
  - actors keep their blob shadow (`ACTOR_LOOK.contactShadow`, Phase 3).
- **Tonemapping:** ACES, project-wide, in the final pass. Exposure comes from the biome look × the mood.
- **Bloom:** threshold 1.0, so only HDR emissive blooms; environment albedo never does. Strength 0.7, or 0.45 with "Reduce flashing". Runs at half resolution and is off on Low.
- **Grade:** per biome, applied in display space after tonemapping:
  - lift (0.012 / 0.016 / 0.026, cool shadows) / gamma / gain (warm highlights);
  - contrast 1.08, saturation 0.92;
  - the mood shifts saturation, exposure, a gain tint and the vignette strength;
  - analytic curves in the final pass, equivalent to a LUT generated in code, with no external LUT file.
- **Vignette:** 0.32 at the corners with soft falloff. Mood multiplies it, capped at 0.5 by test.
- **Room moods:** explore, combat, cleared (5 s relief beat after a clear), boss, boss phase 3. They ease in over `POST.moodBlendTime` (1.2 s).
- **Reactive chromatic aberration:**
  - **Trigger:** reactions, boss phase changes, player hurt, elite or boss kills.
  - **Shape:** radial, zero at the screen center (max 0.0045 UV at the corners); it decays in under a second.
  - **Limits:** rate-limited by `FLASH_LIMITS.globalFlashCooldown`, and fully disabled with "Reduce flashing".

## 5. Reserved roles (threat language)

Hostile threats are carried by **structure**, not hue alone, so any element the player casts (Blood included) never reads as hostile.

| Role | Look | Token |
|---|---|---|
| Hostile projectile | dark core `#12030a` + magenta HDR rim | `ROLE_COLORS.hostileRim / hostileCore` |
| Ground telegraph | outline at full size immediately, inner fill grows to the edge exactly at activation, same shape as the hitbox | `telegraph` (colorblind mode: `telegraphColorblind`, plus stripes) |
| Arena warning | slow, shallow red pulse (≤ 1.2 Hz, ±22%) | `arenaWarning`, `PULSES.arenaWarning` |
| Spawn portal | indigo `#8a7dff`, outside the element hues (Arcane `#c77dff`, Shadow `#7b4dff` are close; separation by motion: portals rise, Arcane rings spin) | `spawnPortal` |
| Elite | gold ground aura | `eliteAura` |
| Pickups | gold coins, green heal orbs | `pickupGold / pickupHeal` |

## 6. Materials (implemented in Phase 3)

### 6.1 Actor master shader (`render/actorShader.ts`, tokens `ACTOR_LOOK`, `STATUS_OVERLAY`)

One `onBeforeCompile` extension of `MeshStandardMaterial`, shared by every actor material (one program, cache key `kzs-actor-1`). Each rig owns one uniform set shared by all its materials, so one write updates the whole model.

- **Light ramp:** the direct diffuse term goes through a soft two-band ramp blended 55% with the physical term (`ramp.mix`). The shadow band is lifted to 0.32, so dark-albedo enemies keep readable form.
- **Rim:** a smoothstep fresnel from `rim.start = 0.5`, added as emission.
  - The view direction is ortho-aware: the camera is orthographic, so a per-pixel view vector would light flat box sides.
  - Colors: player accent at 0.9, enemies cool `#a9c4ff` at 0.55, elites gold `#ffd27a`.
- **Hit flash:** white, 0.1 s, intensity 1.6.
  - Bosses use 12% (`hitFlash.bossScale`). A held cast hits the boss continuously; at full strength the boss stayed white and blinked at the cast rate, and at 30% its dark bark still read as pale cream (captures `63-boss-phase3`, wip → phase3).
- **Dissolve:** a noise discard with an HDR edge (2.4).
  - Spawn: timed by the simulation's portal time (`COMBAT.spawnPortalTime`), edge in the portal color (violet, gold for elites). The outline shells hide while dissolving.
  - Death: 0.45 s, edge in the killing hit's color, with a 0.35 sink. This replaces the old frame-rate-dependent shrink.
- **Status overlays:** `STATUS_OVERLAY` gives every status a color, a band speed and a priority. The highest-priority active status drives the overlay, which fades in and out in 0.12 s. The overlay adds three terms:
  - a rim tint (0.9);
  - a 6% body tint;
  - a moving diagonal band pattern (0.22).
  
  The albedo stays visible, so an enemy is still recognizable while burning or frozen (audit C4).
  - Statuses that share a hue differ in band motion: stunned is static, shocked fast; frozen is static, chilled slow.
  - Fast-band statuses (burning, shocked) add the `statusFlicker` pulse at 2 Hz, which "Reduce flashing" turns off.

### 6.2 Environment (`render/envShaders.ts`, `render/level.ts`, token `ENVIRONMENT`)

- **Floor color variation:** vertex-color noise on the forest floor plane (Phase 2), plus procedural decals.
- **Decals:** a 2×2 atlas generated in code at load (moss, dirt, leaf litter, cracks; 256², deterministic).
  - Instanced at `decals.density = 0.14` per walkable cell, with more moss near walls.
  - Tints are kept at least 35° of hue away from the hazard reds (tested), so no decal reads as blood or as a hazard.
- **Wind:** canopies (amplitude 0.12) and grass (0.05) sway in the vertex shader.
  - Displacement grows with height², phased by the instance's world position, so the forest moves as a wave.
  - One shared time uniform; no per-instance CPU work.
- **Doors:** a dark translucent body (emissive 0.08) inside a rune frame (posts, ring, mid band; one merged mesh).
  - The frame carries the door glow and pulses with `doorRune` (0.45 Hz).
  - Before, the whole door glowed, which flooded the bloom (audit R3).
- **Hazard edges:** a thin emissive line (0.6) around every hazard tile cluster. Hazards read by outline as well as fill (audit R6).
- **Decor glow** pulses slowly (`decorGlow`, 0.2 Hz).

### 6.3 Shader precompile

When a floor's view is built, `GameRenderer.precompile()` compiles the live scene, then a sample set against the floor's lights and fog. The samples are:
- every enemy model and the player;
- chest, shrine, portal and sigil choice;
- an enemy health bar;
- one FX transient per material variant (front- and double-sided additive meshes, additive lines);
- one telegraph (every telegraph shape shares one program, selected by a uniform).

Rules:
- **Compile against the target the scene is drawn into.** That is the composer's linear HDR buffer, not the canvas. three.js picks the program variant (output color space, tonemapping) from the bound target (KZS-031).
- **Objects created hidden or on demand need a sample,** because three.js compiles only visible objects.
- **Samples stay alive while the floor is played,** because three.js reference-counts programs.
- **FX point lights come from a fixed pool of 4,** so their count never changes the light hash and never triggers a recompile.
- **Verify with `node e2e/renderstats.mjs`:** the program count must be the same in the empty room, the 10-enemy fight and boss phase 3. Use `__kzs.renderStats().programKeys` with `__kzs.programOwners(hash)` to find which object brings a new program.

## 7. Shape language per element (identifiable in grayscale)

| Element | Silhouette and motion | Impact | Residue | Status overlay |
|---|---|---|---|---|
| Fire | rising tongues, flicker upward | upward flame lick + embers | drifting embers | ember cracks rising |
| Ice | hard faceted shards, straight lines | radial shard burst | frost ring on the ground | crystalline shell (sharp fresnel) |
| Lightning | jagged branching arcs, instant | forked spark star | brief afterimage | crackling arcs |
| Poison | bubbling blobs, wobble | splat of droplets | bubbling puddle | slow bubbles |
| Arcane | geometric rings and runes, spin | expanding rune ring | fading glyph | orbiting rune mark |
| Shadow | dark core with violet edge, inverted glow | inward collapse | smoky wisps sinking | dark veil at the rim |
| Light | soft rays and halos, steady | radial rays | lingering halo | radiant outline |
| Gravity | inward spiral, distortion | implosion then pop | slow inward swirl | heavy downward streaks |
| Blood | viscous droplets on arcs, gravity-bound | droplet spray falling | drips | dripping rim |
| Nature | leaves, vines and spores, curling | leaf burst | spores drifting up | vine wrap |

**Reactions** each have a unique signature built from **shape** (ring, shards, glyph, column), never a filled bright disc (audit R1). The target's silhouette must stay visible through every reaction.

## 8. VFX rules and budgets

- **Layers:** cast → trajectory/trail → impact → residue. Crit (bigger, sharper star), resisted (dull puff) and immune (shield ripple) read differently.
- **Telegraphs are never covered:** they render after player VFX and keep their opacity; player VFX near a telegraph are drawn with lower opacity.
- **HDR caps** (`cappedHdr`): near-white colors max ×1.4, saturated colors max ×2.6. Near-white blooms the most and caused the reaction blob.

| Event tier | Particles | Size | Life | HDR |
|---|---|---|---|---|
| Impact | 10 | 0.20 | 0.28 s | 1.8 |
| Reaction | 26 + ring + label | 0.22 | 0.55 s | 1.9 (ring 1.5) |
| Kill | 22 | 0.24 | 0.55 s | 2.0 |
| Spawn portal | 20 | 0.24 | portal time | 1.8 |

- **Reaction labels** merge when they are identical and within 0.4 s and 3 m (audit R8).
- **Per-preset caps:**

| Preset | Live particles | Density |
|---|---|---|
| Low | 2,500 | ×0.5 |
| Medium | 4,500 | ×0.8 |
| High | 6,000 | ×1.0 |
| Ultra | 8,000 | ×1.2 |

- No real-time light per projectile. At most 8 short-lived pooled lights for explosions.

## 9. Animation (procedural)

- **Idle:** breathing scale ±2% at 0.3 Hz. Locomotion: bob and forward lean proportional to speed.
- **Attacks:** anticipation follows the attack's own telegraph timing (data), then a strike pose and follow-through over the recovery time.
- **Impacts:** squash and stretch (squash 12% for 0.08 s, recover over 0.12 s). Bosses squash at half amplitude.
- **Cast pose:** the hand or staff rises on cast, and the cast flash sits at the spawn point.
- **Hero proportions:** the player renders 8% larger than a same-radius enemy (`ACTOR_LOOK.playerScale`). This doesn't change the hitbox.

## 10. UI

- **Type:** Cinzel (display) and Inter (text), both OFL and shipped locally. 1 rem = 18 px at 1080p and 100% UI scale.
- **Type scale target:**

| Role | Size |
|---|---|
| caption | 0.72 rem |
| small | 0.85 rem |
| body | 1 rem |
| h3 | 1.3 rem |
| h2 | 1.6 rem |
| title | 2.4 rem |

  Nothing smaller than 0.72 rem (≥ 9.6 px at 1280×800, above the Steam Deck 9 px minimum). Phase 7 removes the current 0.62 rem slot index.
- **Spacing grid:** 0.3 / 0.6 / 1 / 1.6 / 2.4 rem.
- **Motion:** fast 120 ms, normal 220 ms, slow 400 ms. Easing `cubic-bezier(0.2, 0.8, 0.2, 1)`. Screens fade and slide 12 px. `prefers-reduced-motion` disables the slides.
- **Contrast:** every text color meets AA (4.5:1) on every panel surface (tested). `--faint` was raised from `#6b7392` (4.0:1) to `#858ea9` (≥ 4.75:1).
- **No information by color alone:** rarity has frame, letter and label; elements have icons; HP and mana have numbers.

## 11. Photosensitivity

- **Limits** (`FLASH_LIMITS`, tested):
  - no luminance oscillation above 3 Hz;
  - large or red areas at most 1.5 Hz with at most ±25% amplitude;
  - global flashes at most once per 0.4 s.
- **"Reduce flashing"** makes every pulse steady (`pulse()` returns 0). It also lowers bloom, removes chromatic aberration and scales down shake and hit-flash intensity.
- **Every pulse is a token in `PULSES`:**

| Token | Hz | Amplitude | Large area |
|---|---|---|---|
| doorRune | 0.45 | 0.20 | no |
| arenaWarning | 1.2 | 0.22 | yes (was 2.2 Hz, ±40%) |
| decorGlow | 0.2 | 0.18 | no |
| pickupGlow | 0.5 | 0.20 | no |
| statusFlicker | 2 | 0.15 | no (was 4 Hz) |
| playerIframes | 2.5 | 0.50 | no (was 6.4 Hz) |
| bossCoreExposed | 2.5 | 0.10 | no |
| fuseIdle | 1 | 0.10 | no (Phase 3; was an untokenized 1 Hz wobble) |
| fuseWindup | 3 | 0.35 | no (Phase 3; was an untokenized 6.4 Hz flicker, KZS-028) |
| lowHpVignette | 1 | 0.20 | yes |

## 12. Trade-offs recorded

| Decision | Why |
|---|---|
| Wall tops darker than the floor | Arena-first composition; walls read by shape and side shading, not brightness. |
| Hostile identity by structure, not hue | Vessa's accent and the Blood element are red; hue alone can't be reserved for threats. |
| Status as a rim tint, not a body fill | Keeps enemy identity readable; the status is still visible through the HUD row and the overlay pattern. |
| Reactions as shape, not a bright blob | The prettier blob hid the boss (P0); readability wins. |
- **Medium has no real-time shadows (Phase 2).** Medium is the default preset, and its GPU cost can't be measured in this environment. Shadows stay on High; Medium relies on blob shadows, floor occlusion near walls and wall-base darkening. Revisit once frame times are measured on a GTX 1060-class GPU and on a Steam Deck.
- **The height fog patches three.js shader chunks (Phase 2).** It is cheap and global (no extra pass, no depth texture), but it relies on three.js keeping plain objects shared when it clones ShaderLib uniforms. `tests/lighting.test.ts` fails loudly if a three.js upgrade changes that.
- **Actors share one shader program (Phase 3).** The ramp, rim, status and dissolve terms are always compiled in and gated by uniforms, not by defines. This costs a few ALU ops per actor pixel on enemies with no status, but there is one program instead of up to 16 variants, and no compile when a status first appears in combat.
- **Ramp mixed, not full toon (Phase 3).** The ramp is blended at 55% so the low-poly facets keep their physical shading while the dark side is lifted. A full two-tone ramp was not tried in captures; it would flatten the facets that carry the enemy shapes.
- **Decal tints moved off the red-brown range (Phase 3).** The first dirt tint read as dried blood next to the hazard tiles: a gore risk and hazard confusion. The decals are now khaki and olive, and a test keeps them at least 35° of hue from the hazard colors.
- **Rooms became plateaus (Phase 2).** Trees now grow from a lower forest floor, so the forest frames each room and the void has depth. This adds one draw call for the cliffs and one for the ground plane.

## 13. Token map and migration status

| Area | Token | Read by | Since |
|---|---|---|---|
| Base palette | `biomes.ts` `palette` | `render/level.ts` | Phase 1 (values re-banded) |
| Flash limits, pulses | `FLASH_LIMITS`, `PULSES`, `pulse()` | every pulsing material and CSS pulse | Phase 1 (done) |
| Lighting, fog, height fog, terrain, grade, bloom, moods | `BIOME_LOOK`, `POST` | `render/renderer.ts`, `render/heightFog.ts`, `render/finalPass.ts`, `render/worldView.ts`, `render/level.ts` | Phase 2 (done) |
| Quality presets | `RENDER_PRESETS` (`data/quality.ts`), `VFX.particleCap` / `density` | `render/renderer.ts`, `render/worldView.ts` | Phase 2 (low/medium/high); Ultra in Phase 8 |
| Materials, decor, doors, hazards | `BIOME_LOOK.materials` | `render/level.ts` | Phases 2–3 |
| Actor ramp, rim, hit flash, dissolve, status | `ACTOR_LOOK`, `STATUS_OVERLAY` | `render/actorShader.ts`, `render/entities.ts` | Phase 3 (done) |
| Wind, decals, door frame, hazard edges | `ENVIRONMENT`, `BIOME_LOOK.materials` (`dirt`, `leafLitter`) | `render/envShaders.ts`, `render/level.ts` | Phase 3 (done) |
| VFX budgets, HDR caps | `VFX`, `cappedHdr()` | `render/worldView.ts`, `render/particles.ts`, `render/fx.ts` | Phase 5 |
| UI colors and motion | `UI_TOKENS` ↔ CSS custom properties | `ui/styles.css` (parity test) | Phase 1 |
