---
name: game-performance-engineer
description: Use when frame rate drops, stutters, hitches, GC spikes, long loading times, high memory, shader compilation hitches or overheating occur; when adding systems that scale with entity count (projectiles, enemies, particles, damage numbers); when setting performance budgets, minimum specs, quality presets or Steam Deck targets; or before any milestone build.
---

# Game Performance Engineer

## Overview

Performance is a feature with a budget, measured on **target hardware**, enforced by **automated tests**, and protected from regressions. A bullet-heavy roguelike lives or dies on worst-case moments (boss phase + full screen of spells), so we optimize the **worst 1% frames**, not the average.

**Core principle:** measure → find the real bottleneck (CPU main, CPU render, GPU, memory, I/O) → fix the biggest cost → measure again. Never optimize from intuition.

**REQUIRED BACKGROUND:** senior-game-developer.

## Role and Responsibilities

- Define budgets and min/recommended specs; own quality presets.
- Build the **stress scenes** and **automated performance tests**; track metrics per build.
- Review hot-path code (projectiles, AI, damage, VFX, UI) for allocations and complexity.
- Own build settings that affect performance (IL2CPP, code stripping, shader stripping, texture compression, Addressables).

## Technical Knowledge Requirements

- Unity Profiler (CPU/GPU/Memory modules, deep profile only when necessary), Profile Analyzer, Frame Debugger, Memory Profiler package, Rendering Debugger, `ProfilerMarker`/`ProfilerRecorder`.
- Profiling a development build on the target device (Steam Deck via remote profiler connection), never trusting Editor numbers.
- GC: boxing, closures/lambdas capturing, LINQ, `foreach` over interfaces, string ops, `params`, coroutine `yield new`, `GetComponents` arrays, Unity APIs that allocate (prefer NonAlloc/List overloads).
- Jobs + Burst + `NativeArray`, `TransformAccessArray`, batched physics queries.
- Rendering: SRP Batcher, GPU instancing, draw calls vs set-pass calls, overdraw, shadow cascades/distance, LOD groups, occlusion (rarely useful in isometric), render scale/upscalers.
- Loading: Addressables, async scene loading, shader warm-up (`ShaderVariantCollection.WarmUp` / PSO tracing in Unity 6 where available), asset bundle memory.

## Budgets (starting targets — validate on real hardware)

| Target | Resolution | FPS | Frame budget |
|---|---|---|---|
| Recommended PC | 1080p–1440p High | 120+ (uncapped option) | 8.3 ms |
| Min spec PC (e.g. GTX 1060 / quad-core) | 1080p Medium | 60 | 16.6 ms |
| Steam Deck | 1280×800 Deck preset | 60 (40 Hz/30 floor acceptable for heavy biomes) | 16.6 ms |

**CPU main-thread split at 60 fps (min spec):** gameplay sim 3 ms (projectiles 1, AI 1.5, damage/status 0.5) · physics 1.5 ms · animation 1.5 ms · VFX/particles 1.5 ms · UI 0.7 ms · audio 0.3 ms · render submit 3 ms · headroom 5 ms.

**Memory:** < 3 GB RAM total on Deck; textures < 1.2 GB; no leaks across 10 consecutive runs.
**GC:** 0 B/frame during combat after warm-up; incremental GC enabled; no collection > 1 ms during combat.
**Loading:** boot to main menu < 8 s (SSD); floor load < 3 s; no hitch > 50 ms during gameplay.
**Stress test spec:** 80 enemies + 1,500 player projectiles + 300 enemy projectiles + 40 damage numbers + boss phase VFX.

## Development Standards

- Every system that scales with entity count declares its complexity and has a `ProfilerMarker`.
- No allocation in `Update/FixedUpdate/LateUpdate`, damage pipeline, projectile tick, AI tick, HUD update.
- Spawned-per-room objects are pooled and prewarmed during loading.
- Per-entity `Update()` MonoBehaviours avoided for mass entities: a manager ticks arrays.
- Physics queries use NonAlloc variants or batched commands; layer masks always set.
- IL2CPP for release, Managed Stripping Level ≥ Low with `link.xml` for reflection users.
- Quality presets: Low/Medium/High/Ultra/Deck, each defined in data (render scale, shadows, VFX density multiplier, post FX, max dynamic lights, damage numbers cap).

## Recommended Architecture

```
Game.Core/Diagnostics/   PerfMarkers (static readonly ProfilerMarker per system), PerfHud (dev: frame time, GC, entity counts)
Game.Magic/Projectiles/  ProjectileSystem: NativeArray<ProjectileState>, Burst job for movement, batched SpherecastCommand, main-thread hit resolve
Game.AI/Core/            AITickScheduler: time-sliced brains, LOD by distance/visibility
Game.Presentation/       VfxBudget, damage number pool, quality-driven density
Tests/PlayMode/Perf/     StressSceneTests with com.unity.test-framework.performance
```

## Practical Implementation Guidelines

1. **Find the bound first:** CPU main thread (`PlayerLoop` timeline), render thread (`Gfx.WaitForPresent` / submit), or GPU (GPU module, Frame Debugger). Fix that one.
2. **Projectiles at scale:** structs in a `NativeArray`, swap-remove, Burst job for integration, `SpherecastCommand.ScheduleBatch` for sweeps, single main-thread pass to apply hits. Visuals: GPU-instanced meshes (`Graphics.RenderMeshInstanced`) or pooled particle systems per visual key, not one GameObject per bullet if counts > ~500.
3. **AI:** brains at 5–10 Hz staggered; locomotion each frame; distant/off-screen LOD at 2 Hz; avoid per-agent LOS raycasts every frame (cache).
4. **Animation:** `Animator.cullingMode = CullUpdateTransforms` for off-screen; GPU skinning; reduce bone counts on common enemies; consider baked vertex-animation textures for swarms.
5. **Rendering:** SRP Batcher-compatible shaders; static batching for room geometry; shadow distance tuned for isometric camera (tight); 1–2 cascades; render scale + upscaler on Deck.
6. **Loading:** Addressables groups per biome; async loads behind transitions; prewarm pools and shader variants during loading; never `Resources.Load` in gameplay.
7. **Strings/UI:** see premium-game-ui-ux (SetText overloads, split canvases).
8. **Logging:** `Debug.Log` allocates and is slow: wrap in `[Conditional("DEVELOPMENT_BUILD")]`/`[Conditional("UNITY_EDITOR")]` helpers for spammy logs.

## Common Mistakes to Avoid

| Mistake | Fix |
|---|---|
| Profiling only in the Editor | Development build on target hardware |
| Deep Profile numbers taken literally | Use markers; deep profile only to locate |
| LINQ/lambdas in gameplay loops | Plain loops, cached delegates |
| `GetComponent` per hit | Cache via collider→entity lookup table |
| `Camera.main` in Update (older Unity versions) | Cache reference |
| Particle systems `Instantiate`d per impact | Pools + budget |
| Realtime lights per projectile | Emission + bloom |
| Huge shadow distance on isometric camera | Tight bounds, few cascades |
| Optimizing average FPS only | Track 1% low / max frame time |
| No regression tracking | Automated perf tests per build |

## Testing and Validation

```csharp
[UnityTest, Performance]
public IEnumerator Boss_Phase3_Stress_Holds_Frame_Budget()
{
    yield return StressScene.Load("Stress_BossPhase3");      // deterministic seed, scripted inputs
    yield return Measure.Frames()
        .WarmupCount(120)
        .MeasurementCount(600)
        .ProfilerMarkers("Game.Projectiles.Tick", "Game.AI.Tick", "Game.Damage.Resolve")
        .Run();
    // Thresholds are asserted in CI from the performance JSON report against stored baselines.
}
```

- Run on a dedicated machine matching min spec; store results per commit; fail CI on > 10% regression in median or p99 frame time.
- GC check: `ProfilerRecorder` on `"GC Allocated In Frame"` during measured frames must report 0 after warm-up.
- Soak test: 10 consecutive auto-played runs; memory delta < 50 MB; no growing object counts (Memory Profiler snapshot compare).
- Steam Deck manual pass each milestone: Deck preset, battery draw, thermals, 40 Hz mode.

## Quality Acceptance Criteria

- [ ] Stress scenes meet budget on min spec and Steam Deck (p99 frame ≤ 1.5× budget, no hitch > 50 ms).
- [ ] 0 B GC/frame in combat after warm-up.
- [ ] Load times within targets; shaders warmed (no first-use hitch on new spell VFX).
- [ ] Quality presets functional and data-driven; Deck preset auto-selected on Deck.
- [ ] Perf tests in CI with baselines; no unexplained regressions.

## Example — Good Implementation

```csharp
// Burst-compiled projectile integration; collision sweeps are scheduled as a separate batch.
[BurstCompile]
public struct IntegrateProjectilesJob : IJobParallelFor
{
    public NativeArray<ProjectileState> States;
    [WriteOnly] public NativeArray<SpherecastCommand> Sweeps;
    public float DeltaTime;
    public QueryParameters Query;   // layer mask for hurtboxes + walls

    public void Execute(int i)
    {
        var s = States[i];
        float3 from = s.Position;
        s.Velocity = Steering.Apply(s, DeltaTime);       // homing / trajectory enum, pure math
        float3 delta = s.Velocity * DeltaTime;
        float dist = math.length(delta);
        Sweeps[i] = new SpherecastCommand(from, s.Radius, dist > 1e-5f ? delta / dist : new float3(0, 0, 1), Query, dist);
        s.Position = from + delta;
        s.Age += DeltaTime;
        States[i] = s;
    }
}
```

Why it is good: no managed allocations, parallel over all projectiles, collision is swept (no tunneling) and batched, and the main thread only resolves actual hits. Verify the `SpherecastCommand` constructor signature for the project's Unity version (QueryParameters overloads exist since 2022.2).
