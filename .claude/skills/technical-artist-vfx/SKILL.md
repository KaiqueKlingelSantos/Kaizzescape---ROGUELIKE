---
name: technical-artist-vfx
description: Use when creating or changing particle effects, spell VFX, impact/hit effects, telegraph decals, shaders (Shader Graph/HLSL), materials, dissolve/hit-flash/elemental overlays, lighting setup for procedural rooms, post-processing, art direction, color palette, animation pipeline, or when effects are unreadable, look generic, cause overdraw or frame drops, or break the SRP Batcher.
---

# Technical Artist & VFX

## Overview

VFX carry gameplay information first and spectacle second. The pipeline must make **each spell recognizable**, **enemy danger instantly readable**, and stay inside **hard performance budgets** with hundreds of projectiles on screen. Visuals are derived from data (element palette + delivery + modifier overlays) so combinations look distinct without authoring every permutation.

**Core principle:** readability hierarchy before beauty: **player character > enemy threats > player spells > enemies > environment**. If a beautiful effect hides a telegraph, it is a bug.

**REQUIRED BACKGROUND:** senior-game-developer. Spell composition keys: advanced-magic-system. Budgets/profiling: game-performance-engineer.

## Role and Responsibilities

- Own the art direction bible (original identity), palette, lighting rules, post-processing profiles per biome.
- Own the VFX library: delivery effects, element layers, modifier overlays, impacts, telegraphs, status overlays, UI-facing effects (loot beams by rarity).
- Own shaders: character/enemy master shader (hit flash, dissolve, status overlays, rim), environment shaders, VFX shaders (additive/alpha blended, soft particles, flipbook, distortion).
- Define and enforce performance budgets; build the VFX budget/LOD service with engineering.
- Animation pipeline standards (rigs, naming, events, blend trees) with combat-feel-designer.

## Technical Knowledge Requirements

- URP (check version): Forward+ (many lights), SRP Batcher rules (`CBUFFER_START(UnityPerMaterial)`), Renderer Features, Decal Projector, Volume framework, Rendering Debugger (overdraw view).
- Shuriken (CPU, gameplay-coupled, collision, sub-emitters) vs **VFX Graph** (GPU, huge counts, needs compute support; no gameplay collision callbacks). Rule: gameplay-attached effects = Shuriken pooled; massive ambient/boss spectacle = VFX Graph.
- Shader Graph + custom HLSL functions, keywords (`shader_feature_local` vs `multi_compile`), variant stripping.
- HDR + Bloom workflow (emission > 1 to glow), tonemapping (Neutral/ACES), color grading LUTs.
- Flipbooks/texture atlases, BC7/DXT compression, mipmaps for VFX textures.
- Lighting for procedurally assembled rooms (see Lighting).
- `MaterialPropertyBlock` cost model: it makes renderers incompatible with SRP Batcher batching.

## Art Direction Rules (original IP)

- Inspirations are for **quality bar only**. Never copy characters, environments, UI, VFX shapes, color schemes or assets from other games.
- **Style pillars (adjust with the art director):** painterly-stylized 3D, chunky readable silhouettes, saturated magic against desaturated environments, strong rim light for actors, ground plane always readable from the isometric angle.
- **Value structure:** environments mid-low value and low saturation; actors mid value with rim light; magic high value/saturation (emission + bloom).
- **Element palette (single source: `ElementDefinition.Palette`, shared with UI):** each element has primary, secondary, core (near-white) colors + a unique **shape language** (Fire: licking upward tongues; Ice: hard shards; Lightning: jagged branches; Poison: bubbling blobs; Arcane: runes/geometric rings; Shadow: inverted dark core with violet edge; Light: soft rays/halos; Gravity: distortion + inward spiral; Blood: viscous droplets/arcs; Nature: leaves/vines/spores). Shape + motion must identify the element even in grayscale.
- **Enemy threat language:** enemy projectiles use a reserved hue band and a **dark outline/core** so they never read like player spells; telegraphs are ground decals that fill toward activation.

## Development Standards

- **Starting budgets** (calibrate on min-spec hardware and Steam Deck, then lock):

| Effect class | Max particles alive | Max lifetime | Overdraw target | Notes |
|---|---|---|---|---|
| Projectile body + trail | 30 | while alive | ≤ 2 layers | no realtime light |
| Impact | 60 | 0.6 s | ≤ 3 layers | sub-emitters capped |
| Explosion/reaction | 200 | 1.2 s | ≤ 4 layers short | 1 realtime light max, 0.2 s |
| Area/zone (per instance) | 150 | duration | ≤ 2 layers | GPU instancing/VFX Graph if large |
| Boss spectacle | 800 | – | brief peaks | VFX Graph allowed |
| Screen total (CPU particles) | ~6,000 | – | – | enforced by VfxBudget |

- **No realtime light per projectile.** Fake glow with emission + bloom; at most N (e.g. 8) dynamic short-lived lights from explosions, pooled and prioritized.
- Textures: VFX flipbooks in atlases ≤ 1024²; grayscale + gradient-map tinting so one texture serves all elements.
- Shaders: SRP Batcher compatible; ≤ 4 texture samples for common VFX shaders; local keywords only; strip unused variants.
- All effects pooled; spawned via `VfxService` with priority; never `Instantiate` during combat.
- Timing comes from gameplay data (telegraph duration drives decal fill), not hardcoded into the effect.

## Recommended Architecture

```
Game.Presentation/VFX/
  VfxService        — pooled spawn/despawn by key, priority, budget accounting, distance/visibility LOD
  VfxBudget         — counters per effect class; degrade policy (skip low priority, reduce emission, swap to cheap variant)
  SpellVisualResolver (from Magic) — composition key → layered VfxProfile (delivery + element + overlays)
  StatusOverlayController — drives actor shader params for Burning/Frozen/Cursed/etc.
  HitFlash, Dissolve — actor shader drivers
  TelegraphDecalPool — URP Decal Projectors, shape + fill driven by AttackDefinition timing
  LightPool         — short-lived explosion lights with priority
Data/VFX/  VfxProfile assets, ElementDefinition palettes, PostProcess profiles per biome
```

## Lighting for Procedural Rooms

Lightmaps and probes baked in a scene do not travel with instantiated prefabs. Choose explicitly:

1. **Realtime-first (recommended for the vertical slice):** URP Forward+, realtime point/spot lights authored in room prefabs (capped per room), SSAO, emissive props, stylized ambient gradient per biome. Simple, works with any layout.
2. **Additive room scenes:** bake each room template in its own scene and load additively (multi-scene lightmaps supported); higher fidelity, more memory and loading complexity.
3. **Adaptive Probe Volumes (Unity 6 URP):** verify support and workflow in the project's version before committing.

Post-processing (URP Volume): Bloom (HDR, threshold ~1), Neutral or ACES tonemapping (pick one project-wide), biome LUT, subtle vignette, **hit-reactive** short chromatic aberration/lens distortion on big impacts (respect "reduce flashing" setting), no motion blur, no gameplay DoF.

## Practical Implementation Guidelines

1. **Layered spell visuals:** delivery prefab (shape, trail) + element material/gradient + optional overlays (bounce ring, pierce streak, split spark, homing wisps) + size tier scale. New element = palette + shape layer, automatically applied to every delivery.
2. **Impacts communicate result:** normal hit, crit (bigger, white core), resisted (dull puff), reaction (unique burst + screen shake event), immune (shield ripple).
3. **Telegraphs:** decal outline appears instantly at full size; inner fill grows to the edge exactly at activation; color by severity; plus anticipation on the enemy (glow/pose).
4. **Actor master shader:** `_HitFlash` (0–1, white), `_DissolveAmount` with edge glow for deaths/spawns, `_StatusColor` + `_StatusMask` overlays (frozen shell via fresnel + noise; burning emissive cracks), rim light. Status overlay is data from `ElementDefinition`.
5. **Hit flash on many enemies:** SkinnedMeshRenderers don't batch anyway, so `MaterialPropertyBlock` is acceptable for hit flash; for large static/instanced props prefer per-instance properties via instancing or material variants.
6. **Loot/rarity:** beam color/height and sound escalate with rarity; legendary has a unique spawn sequence (anticipation, burst, lingering particles).
7. **Animation:** player locomotion with 8-way blend tree (isometric strafe while aiming), upper-body cast layer with avatar mask, no root motion for player control; enemy attack animations aligned to `AttackDefinition` timings (scale playback speed to match data).
8. **Distance/visibility LOD:** effects off-screen skip spawning cosmetic layers; far effects use cheap variant.

## Common Mistakes to Avoid

| Mistake | Fix |
|---|---|
| Point light on every projectile | Emission + bloom, pooled light budget |
| Huge additive quads stacking (overdraw) | Smaller, fewer particles; check overdraw view |
| Enemy and player projectiles same hue | Reserved enemy hue band + dark outline |
| Authoring one prefab per spell combination | Layered resolver |
| `Instantiate`/`Destroy` effects per hit | VfxService pooling |
| Effects with hardcoded durations ≠ gameplay | Drive by data timing |
| `multi_compile` everywhere | `shader_feature_local`, strip variants |
| Bloom threshold too low (everything glows) | Threshold ~1, emission only where meaningful |
| Telegraph smaller than hitbox | Same shape data for both |
| Copying a reference game's look | Original pillars, shape language per element |

## Testing and Validation

- **VFX test range scene:** buttons to fire every delivery × element combination and every reaction; screenshot review sheet generated in batch.
- **Budget test (PlayMode):** stress scene ⇒ `VfxBudget` counters never exceed limits; GPU frame time within budget (see game-performance-engineer); overdraw view check on worst-case.
- **Readability test:** grayscale screenshot of combat: player, telegraphs, enemy projectiles must remain distinguishable; colorblind simulation (deuteranopia/protanopia/tritanopia) on telegraphs and elements.
- **Shader checks:** Frame Debugger confirms SRP Batcher batches for environment; variant count report after build.
- **Validator:** every `VfxProfile` key resolves; every element has palette, shape layer, status overlay, impact.

## Quality Acceptance Criteria

- [ ] Each of the 10 elements identifiable by shape/motion in grayscale.
- [ ] Every spell combination in the vertical slice visually distinct from its components.
- [ ] Every action has feedback: cast, hit, crit, kill, reaction, block/immune, pickup, rarity reveal.
- [ ] Worst-case combat within budgets on min spec; no effect instantiated at runtime outside pools.
- [ ] Telegraphs readable for colorblind modes; reduce-flashing setting respected.
- [ ] No asset or design copied from reference games.

## Example — Good Implementation

```csharp
public sealed class VfxService
{
    private readonly Dictionary<int, ObjectPool<PooledVfx>> _pools = new();
    private readonly VfxBudget _budget;
    public VfxService(VfxBudget budget) => _budget = budget;

    /// Spawns a pooled effect if the budget allows; low-priority effects are dropped first.
    public PooledVfx Spawn(VfxProfile profile, Vector3 position, Quaternion rotation, VfxPriority priority)
    {
        if (!_budget.TryReserve(profile.EffectClass, profile.EstimatedParticles, priority))
            return profile.CheapFallback != null ? Spawn(profile.CheapFallback, position, rotation, VfxPriority.Critical) : null;

        var pool = GetPool(profile);
        var vfx = pool.Get();
        vfx.transform.SetPositionAndRotation(position, rotation);
        vfx.Play(onFinished: v => { _budget.Release(profile.EffectClass, profile.EstimatedParticles); pool.Release(v); });
        return vfx;
    }

    private ObjectPool<PooledVfx> GetPool(VfxProfile p)
    {
        int key = p.GetInstanceID();                     // runtime-only key; never persisted
        if (_pools.TryGetValue(key, out var pool)) return pool;
        pool = new ObjectPool<PooledVfx>(
            createFunc: () => Object.Instantiate(p.Prefab),
            actionOnGet: v => v.gameObject.SetActive(true),
            actionOnRelease: v => v.gameObject.SetActive(false),
            defaultCapacity: p.PrewarmCount, maxSize: p.MaxInstances);
        _pools.Add(key, pool);
        return pool;
    }
}
```

Why it is good: budgets are enforced centrally with a cheap fallback (gameplay-critical feedback is never lost), pooling avoids GC, and effect classes map directly to the budget table. Prewarm pools during the room loading transition.
