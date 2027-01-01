# KAIZZESCAPE: Art Bible

> For environments, creatures and interface, `docs/visual-overhaul/ART_DIRECTION_2.md` extends this document and wins where they differ.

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
| Forgotten Forest | `#2f4f45` deep moss teal | `#5a4330` warm umber (trunks, stumps, earth) | `#9dff5c` spectral weave lime (door runes, secret cracks, motes) | Art-directed. C8: Thornveil's root walls use the `roots` raised kit (gnarled bark columns `#3b2c20`, about 1.5 m, dark like the room walls, so a wall reads as wall); its phase-3 root patches use the hazard dressing (thorn clusters in the spike material over a dark disc of the patch radius), because they hurt like a Thornbramble tile |
| Abyssal Catacombs | `#3d4152` cold slate | `#5a5546` bone and wax | `#b7a8ff` echo violet | Art-directed (C4) |
| Crimson Citadel | `#544648` dusk masonry | `#7a1e2c` oxblood | `#ff3a55` crimson | Art-directed (C5) |
| Arcane Ruins | `#434860` blue-violet slate | `#6a5a3a` old walnut (shelves) | `#8fa8ff` periwinkle glyph light | Art-directed (C6). The accent is periwinkle, not cyan: decor stays ≥ 25° of hue from the hero's cyan (`tests/art-direction.test.ts`) |
| Void Dimension | `#3e3c4c` dusky violet slate | `#020104` chasm black (open rifts) and `#3a3650` shard stone | `#c8b0ff` pale violet | Art-directed (C7a). The floor is not near-black: the chasm owns the darkest value, so the floor stays in its band and the pit reads at a glance. C7c: on a rift floor, the rift's secret wall carries one jagged `#c8b0ff` seam on its middle block (`ENVIRONMENT.riftSeam`, steady) |
| Prison Heart | `#4a3a46` warm plum weave | `#1c141c` walls with `#3a2a38` tops; iron, timber and undyed thread since the visual overhaul (`BIOME_REDESIGN.md` §10); violet-plum pieces beyond (hue 0.76–0.84) | `#b8ffc8` weave green | Art-directed (C7b). The accent was planned as pale rose and moved to green: rose sat on the hostile magenta. Thread walls are dark like the room walls and 1.9 m tall, so a closed ring reads as wall |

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
| Beyond the rooms (ground, mist, fog) — `VALUE_BANDS.environment.boundary` | ground ≥ 0.012 and ≤ 0.67 × the darker floor tile; mist < 0.95 × floor; fog ≥ 0.01 (WB, 2026-12-17: replaces the old void band ≤ 0.012, which rendered as black screen areas) | ground `#2a4433` (0.049), mist `#2a473f` (0.054), fog `#14282a` (0.018) |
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

- **Key:** warm (`#ffd6a0`, 2.9) from the upper left of the screen. It gives readable top faces and soft shadows toward the lower right. Real-time shadows depend on the quality preset (`RENDER_PRESETS`: High with a 2048 map, Ultra with 4096 since Phase 8). Lower presets keep blob shadows under actors plus the occlusion described below.
- **Rim / back light:** cool (`#8fb0d8`, 1.0) from the side opposite the key, so silhouettes separate from the floor and tree crowns get a warm/cool split. It is weaker than the key, which a test enforces.
- **Hemisphere (fill):** cool sky `#9ab8c8`, dark green ground bounce `#233128`.
- **Terrain:** rooms are plateaus. A dark forest floor (`terrain.ground`, boundary value band: darker than the play floor, never near black) lies 1.6 units below the play floor, dressed by the biome's boundary kit (`docs/world/WORLD_BOUNDARY_SYSTEM.md`). Cliff skirts run under every edge wall (`cliffShade`), and trees grow from the forest floor, scaled so their crowns still frame the walls.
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
- **Bloom:** threshold 1.0, so only HDR emissive blooms; environment albedo never does. Strength 0.7, or 0.45 with "Reduce flashing". Runs at half resolution (three quarters on Ultra, Phase 8: softer halos and steadier thin glowing lines) and is off on Low.
- **Grade:** per biome, applied in display space after tonemapping:
  - lift (0.012 / 0.016 / 0.026, cool shadows) / gamma / gain (warm highlights);
  - contrast 1.08, saturation 0.92;
  - the mood shifts saturation, exposure, a gain tint and the vignette strength;
  - analytic curves in the final pass, equivalent to a LUT generated in code, with no external LUT file.
- **Vignette:** 0.32 at the corners with soft falloff. Mood multiplies it, capped at 0.5 by test.
- **Room moods:** explore, combat, cleared (5 s relief beat after a clear), boss, boss phase 3. They ease in over `POST.moodBlendTime` (1.2 s).
- **Reactive chromatic aberration:**
  - **Trigger:** reactions (`POST.aberration.reaction`), and the feedback tiers in §8.2 (`FEEDBACK.tiers`: boss phase changes, direct hits on the player, elite and boss kills).
  - **Shape:** radial, zero at the screen center (max 0.0045 UV at the corners); it decays in under a second.
  - **Limits:** rate-limited by `FLASH_LIMITS.globalFlashCooldown`, and fully disabled with "Reduce flashing".

## 5. Reserved roles (threat language)

Hostile threats are carried by **structure**, not hue alone, so any element the player casts (Blood included) never reads as hostile.

| Role | Look | Token |
|---|---|---|
| Hostile projectile | dark core `#12030a` + magenta HDR rim. Exception (C7c): Your Echo's copies draw the rim in the copied element's color; the dark core stays, so they still read as hostile | `ROLE_COLORS.hostileRim / hostileCore`; `Projectile.tint`, `enemyBeam.tint` |
| Ground telegraph | outline at full size immediately, inner fill grows to the edge exactly at activation, same shape as the hitbox | `telegraph` (colorblind mode: `telegraphColorblind`, plus stripes) |
| Support telegraph (C8) | a cast that heals instead of hurting (the Lantern Stag's Mend): a thin translucent band (inner edge at 0.95 of the radius, opacity ×0.55, no stripes) in pale green, linear `(0.3, 0.55, 0.35)`, kept below the threat red's luminance so its bloom never covers the room. Colorblind mode: cool blue `(0.35, 0.6, 0.95)`, still without stripes (every threat there is striped) | `uSoft` uniform on the shared telegraph shader; `SUPPORT / SUPPORT_CB` in `render/telegraphs.ts` |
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
  - Bosses have no flash over the body. A held cast hits them continuously, so any flash blinked at the cast rate and put a glowing core out (KZS-029, KZS-107). Their weave opens in veins where the blow fell, holds and closes (`ACTOR_LOOK.struck`).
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

### 6.4 Level composition (Phase 4, `render/composition.ts`, token `COMPOSITION`)

A pure, seeded planner places the composition layer of every room:
- **Readable paths:** worn flagstone strips run from each room's center to its doors. Stones are a little lighter than the floor (inside the floor value band), so the way through a room reads at a glance.
- **Focal point:** a square flagstone plaza at the center of start, combat, elite, treasure, shop and event rooms. It is square on purpose: a ring on the floor would read as a telegraph outline.
- **Framing edges:** pebble clusters at wall bases, plus the Phase 2 cliffs and forest, frame the arena.
- **Rules:** no decor (grass, mushrooms, pebbles) in door approaches; grass thins toward the room center so the fight area stays clean; no paving in the boss room, whose hazards change at runtime and must never be covered; no path toward a secret door (it would give the secret away).
- **The Hearth (hub, H3b):** the hub has no doors, so the paths run from the arrival to each station (`hubPaths`), and decor keeps `COMPOSITION.hub.keepout` tiles clear around every station and the arrival, so prompts and the hero never stand in grass.

### 6.5 The Weavers' Hearth (hub, H3b, `render/hearthView.ts`, tokens `BIOME_LOOK['biome.hearth']`, `HEARTH_LOOK`)

The Hearth is the one calm place in the game: a night-time clearing inside the Weave, warm at the forge and the stall, cool at the seams. It follows the same value bands as the combat floors, so a hero reads the same way here as in a run.
- **Set pieces:** the cabin, forge with hearth fire, anvil, the Peddler's stall and crates, the Star Table, the arch of the Hall of Weavers and one seam veil per biome. All are procedural low-poly primitives; prop albedos sit in the props band (`HEARTH_LOOK.props`). Every static prop shares one mesh and one material by carrying its color in a vertex color; the fire, the veils and the small glows share three unlit meshes. The whole set adds 13 draws (`HEARTH_LOOK.maxDraws` 16).
- **Glows:** the fire and the veils stay under the door emissive cap, the NPCs' small glows (Garrow's thread coil, Sel's echo jars) under the decor cap, all below the bloom threshold that magic reaches. They breathe through the `hearthFire`, `seamVeil` and `decorGlow` pulses, under 3 Hz, and hold steady with "Reduce flashing".
- **Seams:** a seam is a dark lens edged in the look accent of the biome it opens (`seamVeilColor`); the Traversal's veil is pale lilac. The color is a second cue only: the station prompt names the seam.
- **NPCs:** Garrow Vane, the Threadsmith (heavy forearms, dark apron over light sleeves, a hammer cycle: slow lift, hold, fast strike, rest) and Sel Marrow, the Echo Peddler (layered plum robes, a wide hat hung with swinging jars, an offering gesture). They use the actor shader with a warm rim (`HEARTH_LOOK.npcRim`), apart from the enemies' cool rim and the hostile magenta, and carry no enemy outline.
- **NPC value rule:** each NPC wears at least one garment lighter than the top of the environment floor band (relative luminance > 1.25 × 0.11), so the figure separates from the ground in grayscale; tested in `tests/hub.test.ts`. The first capture failed this rule (Garrow's shirt sank into the floor), which is why the rule exists.
- **Ring density:** the ring of pillars around the clearing is thinner than on combat floors (`kit.ringDensity` 0.2, default 0.5), so the arrival view reads as an open place and the seams are not hidden behind columns.
- **Hero over NPCs:** the hero keeps the brightest rim on screen; the NPCs' rim strength (0.5) is under the player's (0.9).
- **Menu backdrop:** the menu shows the Hearth. Its camera loops around the middle of the stations once a minute (`HEARTH_LOOK.backdrop`), opening on the arc of seams; with reduced motion it holds that first framing.
- **Capture review:** `node e2e/biome-capture.mjs --hearth` writes `docs/visual/h3/sheet-color.jpg` and `sheet-grayscale.jpg`. The owner's review of the NPCs and props is pending, so this look is not final yet (spec risk "NPC and prop art below final quality").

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

| Event tier | Max particles (density 1) | Max life | Notes |
|---|---|---|---|
| Cast flare | 8 | 0.3 s | per element (§8.1) |
| Impact | 24 (crit included) | 0.6 s | per element; fused hits split the budget |
| Crit star | 12 extra | 0.3 s | evenly spaced flat star |
| Residue | 4 | 1.8 s | token bucket, `VFX.residuePerSecond` |
| Player blast (raw and fire, §8.3) | 40 at a radius of 2.2 m | 1.5 s | two meshes, at most 10 alive; no filled disc |
| Reaction | 60 + up to 2 rings + label | 1.2 s | one shape program per reaction, no flash disc |
| Kill | 22 | 0.55 s | Phase 6 (strong death) |
| Spawn portal | 20 | portal time | |

- **Reaction labels** merge when they are identical and within 0.4 s and 3 m (audit R8).
- **Per-preset caps:**

| Preset | Live particles | Density |
|---|---|---|
| Low | 2,500 | ×0.5 |
| Medium | 4,500 | ×0.8 |
| High | 6,000 | ×1.0 |
| Ultra | 8,000 | ×1.2 |

- No real-time light per projectile. At most 8 short-lived pooled lights for explosions.
- **What each preset looks like** (Phase 8, sheets `docs/visual/phase8/presets-*.jpg`: the same frozen frames at DSF 2):
  - Low has no bloom, so emissives read as flat bright color;
  - Medium adds bloom but keeps blob shadows;
  - High adds real-time shadows (2048²);
  - Ultra sharpens them (4096²) and softens bloom (three quarters resolution).
  - Presets change only the look: actor silhouettes, telegraph rings and enemy shots stay readable on all four. Low is the floor for readability checks.

### 8.1 Spell VFX layers (Phase 5, `render/spellVfx.ts`, data `data/spellVfx.ts`)

Spell visuals are composed from data, never authored per combination (advanced-magic-system: layered resolver). Every element has four layers: **cast** (a flare at the caster), **trail** (a motion mode per projectile), **impact** (a burst at the contact point) and **residue** (a short lingering mark on the ground). Each layer has its own spec.

| Element | Trail mode (in flight) | Impact | Residue |
|---|---|---|---|
| Fire | `rise`: embers drift up and shrink | upward lick + embers | embers rising slowly |
| Ice | `streak`: crisp static points in a straight line | radial shards that fall | static frost ring on the ground |
| Lightning | `crackle`: points jump sideways, very short life | forked spark star | brief afterimage |
| Poison | `drip`: droplets fall from the path | slow wobbling splat | bubbles rising from a puddle |
| Arcane | `orbit`: motes on a helix around the path | flat rune ring + hexagonal glyph | fading glyph points |
| Shadow | `sink`: large soft wisps sink below the path | inward collapse | smoke sinking |
| Light | `ribbon`: long-lived soft points, no motion | radial rays | one growing halo |
| Gravity | `spiralIn`: motes spawn off the path and fall into it | implosion then pop | slow inward swirl |
| Blood | `arc`: droplets thrown up that fall on arcs | droplet spray falling | drips |
| Nature | `flutter`: leaves drift side to side and fall | leaf burst | spores drifting up |

**Combinations:**
- A projectile carrying two elements alternates the two trail modes frame by frame.
- Its impact plays both element impacts at 60% count each, so a fused spell looks like neither of its parts.

**Hit reads** (from the damage event, not guessed by the view):
- **Critical:** an evenly spaced flat star of streaks plus a small capped core. It is bigger and sharper than a normal hit.
- **Resisted** (the target resists at least 15% of the element): a dull, desaturated puff at low HDR, and no star.
- **Immune** (spawning, phase transition, i-frames): a hexagonal shield ripple, cool and low HDR, and no particles on the body.
- **Contact point:** impacts sit on the silhouette edge facing the source (0.9 × target radius from the center), never on the body center (audit R7).

**Reactions** have one shape program each. The target's center is kept clear, there is no filled flash disc, and HDR is capped (audit R1):

| Reaction | Shape |
|---|---|
| Steam Burst | rising steam columns on a ring around the target |
| Thermal Shock | flat crack star |
| Shatter | shard spray thrown out and falling |
| Superconduct | two concentric rings with sparks on the rim |
| Toxic Blaze | bubbles rising from an annulus |
| Wildfire | flame tongues along the full radius |
| Eclipse | halo of rays drifting outward |
| Hemorrhage | droplet fountain falling on arcs |
| Storm Core | inward spiral to the center |
| Arcane Detonation | large spinning hexagonal glyph plus a flat rune ring |

**Rules and budgets** (token `VFX`, checked by `tests/spell-vfx.test.ts`):
- Every HDR value goes through `cappedHdr`, including projectile cores, beams and arcs.
- Particles per event at density 1: cast ≤ 8, impact ≤ 24, crit star ≤ 12 extra, residue ≤ 4, reaction ≤ 60.
- Lifetimes: impact ≤ 0.6 s, reaction ≤ 1.2 s, residue ≤ 1.8 s.
- Residue is rate-limited (token bucket, `VFX.residuePerSecond`), so a bullet storm can't evict reaction particles from the ring buffer.
- Telegraphs draw after every player effect (render order above particles and transients).
- Shape and motion: no two elements share a trail mode, and no two reactions share a shape program.

**Acceptance criteria:**
- The 10 element captures (`3x-*`) and the three reaction captures are distinguishable in grayscale; checked on the sheets in `docs/visual/phase5/`.
- The boss stays visible through a Steam Burst (`62-boss-phase2`), and the thornling stays visible through its impact (`10-combat-hud`).
- Spec tests pass (budgets, caps, uniqueness), and every element and reaction has a spec.

### 8.3 Player blasts and struck bodies (pilot: raw Weave and fire)

Direction and reasons: `docs/combat-overhaul/COMBAT_ART_DIRECTION.md` (Portuguese). Data `data/blastVfx.ts`, view `render/blastView.ts`.

- **Parts:** the sign of the next blast while the cast is held; a torn front on the floor; a crown of threads or flames; thrown pieces and floor dust; one short light; a mark that fades. Nothing is added before the spell fires.
- **Honest reach:** the front ends at the radius the simulation used, or at the wall that stopped it (`shelteredReach`, as for telegraphs).
- **Never a filled disc:** that is how danger looks. Blasts are drawn under the telegraphs.
- **Blending is premultiplied:** a shape may darken before it glows. Particles have four shapes (dot, needle, facet, smoke); only smoke covers.
- **Struck foes** lean away from the blow by its strength and their weight, hold for under three frames and swing back. A staggered foe hangs bent and sways for as long as the rule lasts. Bosses barely move. The flash takes the color of the blow.
- **Hit stop:** a blast that connects holds time for 0.011 s per meter of radius, at most 0.04 s, inside the shared limit of one stop every 0.25 s.
- **Reduce flashing:** no brighter first instant, three quarters of the brightness, the shape unchanged.
- All ten elements have their own blast. A burst smaller than `BOLT.end.small` draws no front: the end of its shot is enough.

### 8.4 Enemy and boss blows (`data/threatVfx.ts`, `render/threatView.ts`, `threatShapes.ts`, `threatShots.ts`, `audio/threatSounds.ts`)

The hero's magic is thread and light; an enemy's blow is **dark matter with one hot wire**. Ten matters (root, gloom, bone, bronze, wax, steel, blood, ink, rift, cable), one per enemy family; the table and the rules are in `docs/combat-overhaul/COMBAT_ART_DIRECTION.md`.
- Four forms: swipe, dash, beam and floor burst, each drawn with the numbers of its hit test (reach, arc, walls, spread). Swipe gone by 0.32 s; dash 0.22 s after the body arrives.
- The warning is unchanged while it warns. When the blow lands its inside is dropped at once and the outline lingers 0.1 s.
- Shots keep the threat color; the shooter shows only in the silhouette, never smaller than the collision.
- Bursts and shots share the pools and draw calls of §8.3; strokes are capped at 24.

### 8.5 Player shots, areas and traps (`data/boltVfx.ts`, `render/boltView.ts`, `boltShapes.ts`, `fieldView.ts`, `fieldShapes.ts`)

- **A shot is an object with a silhouette**, not a ball of light: eleven matters (thread, flame, crystal, branch, bubble, rune, hollow, ray, coil, splash, sprout), told apart in grey. The head takes the last element, the tail the first. The head is never smaller than what hits.
- The tail bends with the flight. A ricochet leaves a mark and starts a new tail. Every shot has an end: full on a hit or a wall, smaller when it only runs out. A blade that comes back to the hand has none.
- **An area has ground**: it opens, swells at each tick of damage, and leaves in patches. Its edge is torn (a clean circle is a warning), stops at walls, and covers at most half of the floor; the middle, where the foes stand, about a quarter.
- **A trap** is a knot whose threads reach exactly as far as it triggers: slack while it arms, taut when ready.
- One draw call for all shots, orbiting shards and ends; one per area and per trap. Crumbs are shaped by element (`SPLINTER`); shadow crumbs are dark and do not glow.

### 8.2 Feedback tiers and game feel (Phase 6, token `FEEDBACK`)

Written before the code, with its acceptance criteria. Feedback scales with importance, and it never hides a threat or takes control (combat-feel-designer).

**Tiers.** One table in data (`FEEDBACK` in `data/artDirection.ts`). The view routes the tier events through one method (`WorldView.feedback(tier, …)`), not through ad-hoc calls:

| Tier | Hit stop (sim, `FEEL`) | Trauma | Camera kick | Aberration | Particles |
|---|---|---|---|---|---|
| hit | none | none | none | none | impact (§8.1) |
| crit | 0.035 s | none | none | none | crit star |
| kill | none | 0.08 | 0.06 m along the blow | none | death pop (below) |
| elite kill | 0.07 s | 0.25 | 0.14 m | 0.35 | death pop ×1.6 + an expanding ground ring (no filled disc) |
| boss kill | 0.16 s (new) | 0.8 | 0.3 m | 1 | three bursts over 0.9 s + a large ring |
| player hurt | none | from the sim's shake event (0.15 + damage/60, at most 0.5), not added again | 0.22 m away from the attacker | 0.3 (direct hits only, not damage-over-time ticks) | red sparks, capped body flash (KZS-034) |
| boss phase | 0.16 s | 0.7 | none | 1 | the phase card (below) |
| room cleared | none | none | none | none | relief motes, door puffs |

**Rules:**
- **One source per shake.** The boss-phase and boss-kill shakes come only from this table; the simulation no longer emits its own `shake` for them (it used to add 0.6 and 0.8 on top, which maxed the camera out). The player-hurt shake is the opposite case: it stays in the simulation, and the table adds none.
- **Camera kick** is a directional offset on a critically damped spring: out in about 0.06 s, back in about 0.3 s. It is scaled by the shake setting, so 0% means no kick and no shake. Shakes that pile up stop at 0.85 (`ISO.shakeCeiling`), above every single one in this table. Kicks add up to at most 0.35 m.
- **The player's hit flash** (KZS-034) is capped: 0.06 s, at an intensity low enough to stay under the bloom threshold. It is a short body tint, never a white blob, so an attacker at melee range stays visible. The red edge vignette and the red sparks carry the hurt. Under Reduce flashing, the body flash is off.
- **Death pop.** A killed enemy lurches 0.25 m along the killing blow (from the player toward it) and swells 12% for 0.08 s, then dissolves as before. Its burst is split into sparks thrown along the blow, and two soul motes (pale, slow) rise from it: the Echo it releases. Budgets: kill ≤ 22 particles at density 1 (§8), elite kill ≤ 36, boss kill ≤ 3 × 60.
- **Rewards scale by rarity, in shape as well as color.** Each offer on a pedestal (sigil choice, relic choice, shop sigil or relic) has rays behind it and splinters around it, at the rarity of its best choice: the rays reach 0.34 / 0.48 / 0.62 / 0.78 / 0.98 m and there are 0 / 2 / 4 / 6 / 9 splinters (`FEEDBACK.offer`). A cursed relic's splinters point down and turn the other way. A chest shows none: what it holds is unknown until it opens (docs/loot-overhaul/). A legendary reward also has its own spawn sequence: motes converge for 0.5 s, then a burst and a small shake. The pillar is a vertical, steady additive cylinder (HDR capped, no pulse above `pickupGlow`), so it never reads as a ground telegraph. Relics use their own rarity, except cursed relics (epic, in their own color) and boss relics (legendary).
- **Room cleared** is a relief beat. The existing gold mood, toast and cue stay. Pale gold motes drift up over the room, and a dust puff rises at each door as it opens. There is no ring on the floor: floor rings are the telegraph language.
- **Boss intro and transitions: cinematic, short, skippable.**
  - **Intro:** letterbox bars slide in (7% of the height each), and a title card shows the boss name and its epithet (the part after the comma). The camera eases 35% of the way toward the boss room's center, at most 4 m. All of it ends when the boss appears plus 0.6 s, at most 2.2 s.
  - **Phase change:** a compact card for 1.1 s just under the boss bar, with a "Phase II/III" line under the name. The phase toast text moves into the card. No bars: the fight is live, and bars would cover the edges of the playfield (changed after the capture review).
  - **Toasts:** the "room seals" toast is dropped when the intro card shows (the card says it), and while the boss bar is up the toasts sit under it, clear of its phase label.
  - **Never blocks:** the simulation and the player's control never stop. Any action press (cast, dash, strike, interact, pause) skips the card, the bars and the camera pull at once.

**Acceptance criteria:**
- Tests:
  - the tier table is monotonic (trauma and kick never decrease from kill to elite kill to boss kill);
  - a kick returns to rest and adds up to at most 0.35 m; shake 0% gives no offset from trauma or kicks;
  - the player's flash peak is under the bloom threshold, and zero under Reduce flashing;
  - the rays and splinters of an offer increase with rarity; tier mapping holds for every prop kind;
  - death, elite and boss bursts fit their budgets at density 1;
  - a boss kill requests the boss hit stop;
  - the boss card shows, holds, ends on its own within 2.2 s, and ends at once on skip.
- Captures (`docs/visual/phase6/`, color, grayscale and color-vision deficiency):
  - the thornling strike against the player (`26-pose-strike`): the attacker is visible through the hurt;
  - a kill and an elite kill mid-pop;
  - the five tiers of an offer side by side, readable apart in grayscale;
  - the room-cleared beat;
  - the boss intro card and a phase card.
- No new flash above the §11 limits; `npm test`, `npm run bench`, `npm run build && npm run e2e` green.

## 9. Animation (procedural, Phase 4)

Curves live in `render/procAnim.ts` as pure functions of elapsed time (frame-rate independent, allocation-free, unit-tested); the numbers live in `ANIMATION`. All motion is cosmetic: it never delays input, hitboxes or projectile spawns.

| Motion | Rule | Token |
|---|---|---|
| Idle breathing | Vertical scale ±2% at 0.3 Hz, phase per actor (a crowd never breathes in sync). Off while frozen. | `breath` |
| Lean | Tilt from ground speed plus acceleration, clamped to 0.22 rad, eased, toward the **movement** direction: the angle is split onto the body's local axes (`leanAxes`), so a player strafing while aiming leans sideways, not forward. Starting and stopping read as weight shifts. | `lean` |
| Impact squash | Squash 12% within 0.08 s of a hit, recover over 0.12 s (ease-out). Bosses squash at half amplitude. Volume is preserved (y · xz² = 1). | `squash` |
| Attack anticipation | During the windup the body crouches (up to 10%, ease-in over the telegraph time from data) while it grows 8%. | `attack.crouch` |
| Strike and follow-through | Stretch 8% on the active frames, then a damped overshoot back to rest over the recovery time from data. | `attack.stretch` |
| Cast pose (player) | The casting hand rises and reaches forward within 0.05 s, holds 0.06 s, releases over 0.14 s; the body leans back slightly. The projectile still spawns on the press frame. | `cast` |
| Hero proportions | The player renders 8% larger than a same-radius enemy (`ACTOR_LOOK.playerScale`). The hitbox does not change. | `playerScale` |

**Acceptance criteria:**
- Every curve is tested: volume preservation, peak timing, same peak sampled at 30, 60 and 144 Hz, clamps, return to rest.
- No motion oscillates faster than 3 Hz in luminance. Breathing and locomotion move shapes, not brightness.
- The lean follows the movement direction for any facing, with its full magnitude (test).
- Captures show anticipation (crouch + growth) on a winding-up enemy and the cast pose on the player: `docs/visual/phase4/sheet-poses.jpg` (scenes 22–26 of `e2e/capture.mjs`, cropped around the player at 2.5×).

### 9.1 Silhouettes (Phase 4)

Each archetype reads by outline alone at the gameplay camera distance; the darkest enemies gained a light secondary form, so they never rely on their albedo against the floor (audit R2).

| Enemy | Primary shape | Secondary form (Phase 4) |
|---|---|---|
| Thornling (rusher) | small spiked cone | — |
| Sporecaster (caster) | mushroom cap | — |
| Duskstalker (assassin) | forward-leaning wedge | pale bone mask, glowing blade edges, trailing scarf |
| Barkhide (tank) | wide block | — |
| Hollow Shaman (summoner) | tall cone with staff | antler headdress, collar mantle, rune ring around the staff orb |
| Gloomwing (flyer) | wide wings | lighter membrane with a glowing leading edge, tail |
| Bramblebomb (exploder) | spiked ball with fuse | — |

## 10. UI

- **Type:** Cinzel (display) and Inter (text), both OFL and shipped locally. 1 rem = 18 px at 1080p and 100% UI scale.
- **Contrast:** every text color meets AA (4.5:1) on every panel surface (tested). `--faint` was raised from `#6b7392` (4.0:1) to `#858ea9` (≥ 4.75:1).
- **No information by color alone:** rarity has frame, letter and label; elements have icons; HP and mana have numbers.

### 10.1 The UI system (Phase 7, tokens `UI_TOKENS` ↔ CSS custom properties)

Written before the code from the Phase 7 audit, then corrected to what was built. The audit (`node e2e/uimatrix.mjs --label phase7-before`, 100 screens, 34 failing) found 25 different font sizes, 19 different gap values and 32 different padding values, durations written by hand, a different focus treatment per component (on tabs and some cards only a color change, and none on the history rows), a rarity letter and a slot index at 0.62 rem (8.3 px at 1280×800, 6.6 px at 80%), the version footer and the result labels under 9 px at 80%, the boss bar and the toasts overlapping the HUD column at 150%, the victory title and buttons off screen at 150%, a tooltip that opens by itself over the Loom title, and a bare spinner as the loading screen.

**Type scale** (`--fs-*`, `UI_TOKENS.type`). Every `font-size` in `styles.css` is one of these tokens, or a `clamp()` whose minimum is a token (the logo and the boss card):

| Token | Size | Use |
|---|---|---|
| `caption` | 0.72 rem | rarity letters, slot indexes, key caps, fine print |
| `small` | 0.85 rem | secondary text, stat labels, footers, tags |
| `body` | 1 rem | body text, list items, settings rows |
| `lead` | 1.15 rem | HUD names, emphasized lines, buttons in Cinzel |
| `h3` | 1.3 rem | card and panel subtitles |
| `h2` | 1.6 rem | big numbers (result stats, the Echo total), critical damage numbers |
| `title` | 2 rem | screen titles (The Loom, Choose your Weaver, Settings) |
| `display` | 3.4 rem | the result title, choice glyphs; the logo and the boss card scale fluidly from here |

**Text floor.** No text renders under 9 px (the Steam Deck guideline). The caption is 0.72 rem, so the root size never goes under 12.5 px: on a 1280×800 screen the 80% UI scale stops at about 94%. Tested in code (`uiRootPx`) and measured by the matrix.

**Spacing grid** (`--sp-0` … `--sp-8`, `UI_TOKENS.space`): a 0.125 rem hairline, then steps of 0.25 rem (4.5 px at 1080p): 0.25 / 0.5 / 0.75 / 1 / 1.5 / 2 / 3 / 4 rem. Every `gap` and `padding` uses these tokens, 0, or a viewport inset (the menu's 7 vw column). Margins stay free for optical offsets. The first draft (0.15 / 0.3 / 0.6 / 1 / 1.6 / 2.4 / 3.2) moved too many existing values by 20% or more; the 0.25 rem grid moved each by 0.15 rem at most.

**Motion** (`--fast` 120 ms, `--normal` 220 ms, `--slow` 400 ms, `--reveal` 1200 ms for the logo reveal, `--stagger` 80 ms between cards; `--ease` `cubic-bezier(0.2, 0.8, 0.2, 1)` for entrances, `--ease-loop` `cubic-bezier(0.45, 0, 0.55, 1)` for loops):
- one-shot transitions and animations use the duration tokens;
- looping animations (legendary glow 2.4 s, sever mark 1.4 s, low-HP vignette 1.1 s, held sigil 0.9 s, loading thread 1.8 s) take their period from `UI_TOKENS.loops` (`--loop-*`), and no period is shorter than 1/3 s, the flash limit of §11 (tested);
- screens fade and slide 12 px; `prefers-reduced-motion` and Reduce flashing stop the slides and loops.

**Focus.** One focus ring for every navigable element: `--focus-ring`, a 2 px accent ring outside a 2 px dark gap, so it reads on light and dark surfaces. It sits on top of each component's own hover look (lift, glow, fill, the menu's inset bar), never instead of it. Rare, epic and legendary frames are clipped polygons that would cut an outer ring, so every rarity frame draws the same two rings inside its colored border (`--focus-ring-inset`); the rarity color stays visible as the outer border. Hover and focus stay one state (hovering focuses), so mouse, keyboard and gamepad see the same thing. The matrix checks that the focused control of every screen draws the ring.

**Tooltips** open on navigation (arrow keys, d-pad, stick, hover), not when a screen focuses its first element by itself or gets focus back when a screen above it closes (`focusQuietly`), so a tooltip never covers a screen title on open. The matrix fails a screen whose tooltip is open on arrival.

**Loading screen.** The KAIZZESCAPE wordmark in Cinzel with the logo's gradient, an accent thread under it with a light gliding along it as an indeterminate loop (steady, no blink, 1.8 s), and the tagline. The page is static HTML shown before the game code runs, so the tagline follows the browser language, as `detectLanguage()` does for a new profile; both texts are the game's own `app.tagline` (tested). Under reduced motion the thread is static. It fades out with `--slow`.

**HUD top column.** The boss bar and the toasts share one top-center column, as wide as the space between the 22 rem HUD column and the right-hand widgets (`min(44rem, 50vw, 100vw − 49rem)`). A long boss name or a 150% UI scale stacks them; toasts wrap instead of running under the HUD column.

**Results.** The run summary keeps its title and its actions on screen at any UI scale: the stats sit in one row of six when there is room, and only the middle of the panel scrolls when the summary is long.

**Menu framing.** The live backdrop frames the hero in the free part of each screen, as a fraction of the visible width (`UI_TOKENS.framing`, so 16:10, 16:9 and 21:9 match): 0.70 on the main menu, right of the menu column; 0.36 on character select, above the hero list and clear of the detail panel. The camera eases between the two (exponential, 3.5 per second). Before, the hero stood under the edge of the detail panel on character select.

**Hero select (Hub H2, `render/heroLineup.ts`, tokens `HERO_LINEUP`, `SELECT_STAGE_LOOK`, `UI_TOKENS.statBar`).** The select is a stage of its own, not the demo floor:
- **Stage.** A dark round floor (`0x0d1017`) with two faint cyan thread rings (opacity 0.22), under the Forest light rig warmed for a stage (key `0xffe2bc`, 3.1) and a lower bloom (0.6, threshold 1.0, so only emissive parts bloom). No light is added: the key light follows the focused hero instead.
- **Lineup.** Six hexagonal pedestals on a shallow arc (2.7 m apart, arc 0.32), each with a ring in its hero's accent color. Heroes face the camera (yaw π/4). The camera eases to the focused hero at zoom 2.8 and frames them at 0.36 of the visible width, dropped 0.65 m so the head clears the title; it cuts instead of easing under reduced motion.
- **Locked heroes are stone statues:** one stone material (`0x464a55`), the same stone double-sided for cloth, and a pale outline (`0x9aa4b8`) so the silhouette still reads. They do not breathe or gesture. Their pedestal ring is a cold grey.
- **Focus beam.** One additive open cone over the focused hero, in its accent color, fading upward through vertex alpha (opacity 0.07; 0.14 washed the hero out) and fading in at 3 per second.
- **Focus gesture.** On focus an unlocked hero turns 0.3 rad toward the viewer and lifts the right hand 0.42 m over 0.9 s, then settles into breath and the halo spin. Off under reduced motion.
- **Panel.** Name, epithet, a lock box in the warning color (Echo progress bar or the boss condition), eight stat bars with their numbers (fill = 0.12 + 0.88 × the value's place in the roster, so the weakest still shows a sliver), complexity as three diamonds plus a word, trait, starting Loom and bag, and the hero's lore line in italics. The action row is pinned to the panel's bottom edge so "Begin the Escape" or the Echo purchase is always visible; the details scroll above it (mouse wheel, PageUp/PageDown, right stick; KZS-047).
- **Cards.** Six cards in one row under the stage, each with its accent swatch; a locked card shows "Locked" in the warning color and a muted name rather than lowered opacity, so its text keeps the theme's muted color instead of fading into the backdrop.

**Acceptance criteria:**
- Tests: every font size is a token or a clamp from a token, and none is under the caption; every `gap` and `padding` is a grid token; one-shot durations are tokens and loops have periods ≥ 1/3 s; the root size floor gives ≥ 9 px captions at 1280×800 and 80%; the focus ring rule exists; token parity between `UI_TOKENS` and the CSS.
- `node e2e/uimatrix.mjs --label phase7` passes on all ten configurations (1280×800, 1920×1080, 2560×1440, 3840×2160, 2560×1080 at 21:9, 80% and 150% UI scale, PT-BR at 100% and at 150% on 1280×800), on all ten screens: no clipped or spilled text, nothing off screen, no HUD widget overlap, no text under 9 px, a visible focus ring.
- Before and after sheets in `docs/visual/phase7-before/` and `docs/visual/phase7/`.
- `npm test`, `npm run bench`, `npm run build && npm run e2e` green.

### 10.2 Painted art (sigils, relics and biome key art)

Owner's request of 2026-12-22: the seam and results images and the sigil pictures looked bland; they should impress.

- **Sigils.** Each of the 64 sigils is a real object of a dark workshop (a chain, an hourglass, a bone whistle), lit by one warm or cold lamp in front of dim smoke; the magic in it is a detail, not a glow around it. One subject, one silhouette no other sigil has, no neon outline, no starry sky. It must still read at HUD size. Element colors come from `src/data/harmony.ts` (`docs/spell-art/HARMONY.md`).
- **Relics.** A relic is an object, a sigil is an event: each of the 42 relics is a lit 3D object (gold, steel, iron, bone, leather, wood, crystal) on a dark stage in its own hue, so the two never read alike. Pieces of a set share a palette. The object stays in the middle three quarters of the height, because cards crop the rest.
- **Key art.** Each biome has a 1600×900 painting: its guardian, painted as a rim-lit figure, on the right, its architecture, one light source, and a dark left third for the text. It fills the seam and results screens.
- **Where:** choice cards, the Loom, HUD, tooltips, Fusion Loom, collection, seams, results. Rarity keeps its frame, letter and label.
- **Cost:** images only, made offline (`art/blender/paint_sigils.py` for sigils, `node e2e/key-art.mjs relics|biomes`). Limits, tested in `tests/key-art.test.ts`: 60 KB per sigil or relic, 250 KB per key art. If an image fails to load, the vector icon or plain panel stays.
- **Motion:** slow settling and drifting light only; none under reduced motion.

## 11. Photosensitivity

- **Limits** (`FLASH_LIMITS`, tested):
  - no luminance oscillation above 3 Hz;
  - large or red areas at most 1.5 Hz with at most ±25% amplitude;
  - global flashes at most once per 0.4 s.
- **"Reduce flashing"** makes every pulse steady (`pulse()` returns 0). It also lowers bloom, removes chromatic aberration, lowers the shake to 40% (`ISO.calmShake`) and scales down hit-flash intensity. The red edge of a wounded hero rests 0.4 s between two lights, with the option or without it (`FlashGate`).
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
- **Square plaza, not a ring (Phase 4).** A circular paving pattern around the room center was the more classic focal point, but rings on the floor are the telegraph language (§5). The plaza is grid-aligned squares, so it can never be mistaken for an attack area.
- **Paving stays inside the floor value band (Phase 4).** The stones are lighter than both floor tones (the path must read) but at most the band maximum, so they never compete with telegraphs, pickups or actors in grayscale. `tests/composition.test.ts` checks both bounds.
- **No paving or pebbles in the boss arena (Phase 4).** Its thorn hazards change at runtime; the composition layer must never cover or imitate them.
- **Procedural animation on whole-body transforms, not skeletons (Phase 4).** The low-poly rigs have no bones. Lean, squash, anticipation and the cast pose act on the body group and the hands, which is cheap (a few transforms per actor) and keeps one shader program. Limbs cannot bend, so attacks read through body crouch, stretch and arm swings only.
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
| Procedural animation | `ANIMATION` (`breath`, `lean`, `squash`, `attack`, `cast`) | `render/procAnim.ts`, `render/entities.ts` | Phase 4 (done) |
| Level composition | `COMPOSITION` (paths, plaza, door keepout, edge pebbles, center clearing), `BIOME_LOOK.materials.paving` | `render/composition.ts`, `render/level.ts` | Phase 4 (done) |
| Silhouette secondary forms, enemy body colors | `ENEMIES` colors (`data/enemies.ts`), rig parts in `render/models.ts` | `render/models.ts` | Phase 4 (models are code; colors are data) |
| VFX budgets, HDR caps | `VFX` (`budget`, `residuePerSecond`, `hdr`), `cappedHdr()`, `hdrFor()` | `render/spellVfx.ts`, `render/fx.ts`, `render/worldView.ts` | Phase 5 (done) |
| Spell VFX layers, reaction shapes, hit reads | `ELEMENT_VFX`, `RAW_VFX`, `REACTION_VFX`, `HIT_READS` (`data/spellVfx.ts`) | `render/spellVfx.ts` | Phase 5 (done) |
| UI colors and motion | `UI_TOKENS` ↔ CSS custom properties | `ui/styles.css` (parity test) | Phase 1 |
| Hero select stage, lineup, statues, beam, gesture | `HERO_LINEUP`, `SELECT_STAGE_LOOK`, `UI_TOKENS.statBar` | `render/heroLineup.ts`, `ui/heroStats.ts` | Hub H2 (done) |
