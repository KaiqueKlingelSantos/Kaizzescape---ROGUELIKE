---
name: senior-game-developer
description: Use when starting any task in the magic roguelike project, before touching code, assets, project settings or packages; when choosing or verifying the engine/version; when creating new modules, assembly definitions, folders or cross-system dependencies; when reviewing architecture, code quality or Git workflow; or when unsure which specialist skill applies.
---

# Senior Game Developer (Hub Skill)

## Overview

Technical-director-level entry point for the project: an original 3D isometric action roguelike with modular spell crafting, targeting PC/Steam (Steam Deck as a stretch target). This skill owns the **shared architecture, conventions and Git workflow** that every other skill assumes. Specialist skills add domain rules on top; they never contradict this one.

**Core principle:** verify the real project first, then change the smallest thing that fully solves the problem, inside the module that owns it, with a test that proves it.

## Role and Responsibilities

- Verify the engine, version, render pipeline and packages before any change (Step 0).
- Own module boundaries, assembly definitions, dependency direction and the composition root.
- Enforce data-driven design: content is data (ScriptableObjects/config), code is systems.
- Route work to specialist skills (table below) and integrate their outputs.
- Gatekeep quality: no merge without passing tests, zero new warnings, profiler sanity check for hot paths.
- Keep the project expandable (new characters, biomes, enemies, spells, DLC) without editing core systems.

## Step 0 — Verify the Project (MANDATORY, every session)

Never assume engine or version. Run from the repository root:

```bash
cat ProjectSettings/ProjectVersion.txt 2>/dev/null        # Unity: m_EditorVersion
cat Packages/manifest.json 2>/dev/null                    # URP/HDRP, Input System, Addressables, Netcode...
ls project.godot *.uproject 2>/dev/null                   # Godot / Unreal instead?
find Assets -name "*.asmdef" -not -path "*/Plugins/*" 2>/dev/null | head -50
grep -E "scriptingBackend|apiCompatibilityLevel|activeInputHandler" ProjectSettings/ProjectSettings.asset 2>/dev/null
git status && git log --oneline -15
```

| Finding | Action |
|---|---|
| Unity project exists | Use its exact version; check the API table below before writing version-sensitive code |
| Godot/Unreal project | Translate the architecture (modules, data-driven content, tests); do NOT add Unity code |
| No project (greenfield) | Propose **Unity 6 LTS (latest patch) + URP + Input System + IL2CPP**, explain the trade-offs, get user confirmation, then scaffold |
| `activeInputHandler` = old Input Manager | Do not mix in new Input System calls without migrating deliberately |

**Version-sensitive Unity APIs** (confirm against `m_EditorVersion`):

| API | Older | Unity 6+ |
|---|---|---|
| Rigidbody velocity / drag | `velocity`, `drag` | `linearVelocity`, `linearDamping` |
| Finding objects | `FindObjectOfType` | `FindFirstObjectByType` / `FindAnyObjectByType` (2023.1+) |
| Async | coroutines / UniTask | `Awaitable` (2023.1+) |
| Pooling | custom | `UnityEngine.Pool.ObjectPool<T>` (2021.1+) |
| Raycast batching | `RaycastCommand(from, dir, dist, mask)` | `RaycastCommand` + `QueryParameters` (2022.2+) |

## Engine Evaluation (greenfield only)

| Criterion | Unity 6 + URP (recommended) | Godot 4 | Unreal 5 |
|---|---|---|---|
| Bullet-heavy CPU sim (thousands of projectiles) | Burst/Jobs, data-oriented C# | GDScript slow; C#/C++ GDExtension needed | C++ fast but heavy iteration |
| Stylized VFX pipeline | Shader Graph, VFX Graph, Shuriken | Good, smaller ecosystem | Niagara excellent, overkill for isometric |
| Steam integration | Steamworks.NET / Facepunch mature | GodotSteam mature | Online Subsystem Steam |
| Small-team iteration speed | High | High | Lower |
| Steam Deck perf headroom | Good with URP Forward+ | Good | Harder |

Recommendation: Unity 6 LTS, URP (Forward+), C#, new Input System, Cinemachine, AI Navigation package, Addressables (once content grows), Unity Test Framework, IL2CPP for release builds.

## Technical Knowledge Requirements

- C# 9 language features available in Unity (records, pattern matching); avoid LINQ/closures in hot paths.
- Unity lifecycle (Awake/OnEnable/Start/Update/FixedUpdate/LateUpdate/OnDisable/OnDestroy), script execution order, domain reload and **Enter Play Mode Options with domain reload disabled**.
- ScriptableObjects as immutable definitions; runtime state lives in plain C# objects.
- Assembly definitions, `InternalsVisibleTo`, editor-only assemblies.
- Unity Test Framework (EditMode/PlayMode, NUnit), Profiler, Memory Profiler, Frame Debugger.
- Serialization rules (`[SerializeField]`, `[SerializeReference]`, what survives domain reload).
- Git LFS and Unity YAML Smart Merge.

## Development Standards

1. **Clean Code:** intention-revealing names, methods < ~40 lines, no magic numbers (they belong in data), no commented-out code.
2. **SOLID where it pays:** single responsibility per class; open for extension via data and interfaces (new spell = new asset, not a new `switch` case); depend on interfaces at module boundaries only, not everywhere.
3. **Separation of concerns:** *Simulation* (plain C#, testable) / *Presentation* (MonoBehaviours, VFX, audio, UI) / *Data* (ScriptableObjects). Simulation never references presentation.
4. **Data-driven:** every tunable number lives in a definition asset or config. Designers balance without code changes.
5. **Performance-first:** zero GC allocations per frame in combat; pool everything spawned more than once per room.
6. **Automated tests:** every system with rules (spell compiler, damage, generation, economy, save migration) has EditMode tests. Bug fix ⇒ regression test first.
7. **No static mutable state** unless reset in `[RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]` (required when domain reload is disabled).
8. **No runtime `Find*`, `GetComponent` in Update, `SendMessage`, or string-based `Invoke`.**
9. **Documentation:** XML docs on public APIs of core modules; one `README.md` per module stating its responsibility, its dependencies and how to extend it.

## Recommended Architecture

```
Assets/_Project/
  Code/
    Runtime/
      Core/         Game.Core        — events, IRandom streams, IClock, service registry, stable IDs, math utils
      Combat/       Game.Combat      — health, damage pipeline, status effects, factions, hit detection
      Magic/        Game.Magic       — spell definitions, wand compiler, cast executor, projectile system
      Actors/       Game.Actors      — player controller, movement, dodge, aiming
      AI/           Game.AI          — FSM/BT runtime, enemy brains, boss phases, attack patterns
      Levels/       Game.Levels      — dungeon graph, room placement, encounters, rewards
      Progression/  Game.Progression — relics, run upgrades, meta unlocks, economy
      Presentation/ Game.Presentation— VFX/feel adapters, camera, hit feedback
      UI/           Game.UI
      Audio/        Game.Audio
      Persistence/  Game.Persistence — save/load, migrations
      Platform/     Game.Platform    — IPlatformServices, Steam implementation, Null implementation
      App/          Game.App         — composition root, bootstrap, scene/flow state machine
    Editor/         Game.Editor      — validators, tools, importers
    Tests/
      EditMode/     Game.Tests.EditMode
      PlayMode/     Game.Tests.PlayMode
  Data/          ScriptableObject assets (Spells/, Enemies/, Relics/, Rooms/, Balance/)
  Art/ Audio/ Prefabs/ Scenes/ Settings/
```

**Dependency rule:** `Core` ← (`Combat`, `Magic`, `AI`, `Levels`, ...) ← `Presentation`/`UI`/`Audio` ← `App`. Feature modules never reference each other sideways except through `Core` contracts (interfaces + event structs) or an explicit, documented edge (e.g. `Magic → Combat` for the damage pipeline). Cycles are forbidden; asmdefs enforce it.

**Composition root:** one `GameBootstrap` in `App` constructs services and injects them. No service locator lookups inside simulation code.

**Events:** typed struct events on an `IEventBus` for cross-module signals (`EnemyKilled`, `SpellCast`, `RoomCleared`). Direct method calls inside a module. Events are for decoupling, not for control flow you need to debug step by step.

## Practical Implementation Guidelines

- Before adding a class, search for an existing one: `grep -rn "class .*Pool\|interface I" Assets/_Project/Code`.
- New content type ⇒ `XDefinition : ScriptableObject` + validator in `Game.Editor` + EditMode test loading all assets of that type.
- Every definition has a stable `string Id` (lowercase, dot-separated, e.g. `spell.fire.bolt`) used for saves, telemetry and localization keys. Never use asset names or instance IDs as identifiers.
- Randomness only through `IRandom` streams derived from the run seed (see procedural-level-design).
- Time only through an `IClock` abstraction in simulation code so tests and hit stop can control it.
- Prefabs: one responsibility per component; variants for enemy families; no scene-only logic.
- Project settings: Asset Serialization = Force Text, Version Control = Visible Meta Files, Enter Play Mode Options enabled.

## Git Workflow

- `main` is always releasable; branches: `feature/<module>-<short>`, `fix/<issue>-<short>`, `content/<short>`, `perf/<short>`.
- Conventional commits: `feat(magic): add trigger-on-expire spell`, `fix(levels): door sockets misaligned on 2x2 rooms`.
- Small PRs (< ~400 changed lines of code, excluding generated YAML). One concern per PR.
- `.gitattributes`: LFS for `*.psd *.png *.tga *.fbx *.wav *.ogg *.mp4 *.exr *.ttf`; `*.unity *.prefab *.asset merge=unityyamlmerge eol=lf`.
- `.gitignore` must exclude `Library/ Temp/ Obj/ Logs/ UserSettings/ Build*/ *.csproj *.sln`.
- Never commit `steam_appid.txt` into build output folders, API keys or partner credentials.
- Scene conflicts: one owner per scene; prefer prefabs and additive scenes to reduce merge collisions.

## Specialist Routing

| Task touches | Load skill |
|---|---|
| Spells, wands, modifiers, projectiles, elements, synergies | advanced-magic-system |
| Room/dungeon generation, spawns, rewards placement | procedural-level-design |
| Enemy behavior, bosses, telegraphs, attack patterns | enemy-boss-ai |
| Menus, HUD, spell-crafting UI, settings, accessibility | premium-game-ui-ux |
| Particles, shaders, lighting, post-processing | technical-artist-vfx |
| Prices, drop rates, scaling curves, rarity, meta currency | game-economy-balancing |
| Frame time, GC, memory, loading, Steam Deck | game-performance-engineer |
| Bugs, logging, debug tools, CI, test strategy | game-qa-debugging |
| Scope, milestones, roadmap, launch, community, store page | indie-game-product-manager |
| Hit stop, shake, input buffering, aiming feel | combat-feel-designer |
| Character controller, collisions, knockback, navmesh | advanced-game-physics |
| Music, SFX, mixing, voice limits | audio-systems-designer |
| Save/load, versioning, cloud save | save-system-engineer |
| Achievements, stats, cloud, leaderboards, Deck, depots | steam-integration-specialist |

## Common Mistakes to Avoid

| Mistake | Fix |
|---|---|
| Writing code for an assumed Unity version | Step 0; use the version table |
| God `GameManager` singleton holding everything | Composition root + focused services |
| Gameplay logic inside MonoBehaviour `Update` | Plain C# system ticked by a runner; MonoBehaviour is an adapter |
| Per-spell or per-enemy subclasses with copy-pasted logic | Composable data + behavior components |
| `UnityEngine.Random` in gameplay | Seeded `IRandom` streams |
| Static events never unsubscribed | Unsubscribe in `OnDisable`; reset statics on SubsystemRegistration |
| Claiming a feature works without running it | Run tests and Play Mode; report exact results |
| "Temporary" placeholder shipped as final | Track placeholders in an issue label `placeholder`; milestone exit requires zero |

## Testing and Validation

```bash
# Headless test run (adjust the Unity path; use the version from ProjectVersion.txt)
"$UNITY" -batchmode -nographics -projectPath . -runTests -testPlatform EditMode \
  -testResults Logs/editmode.xml -logFile Logs/editmode.log
"$UNITY" -batchmode -projectPath . -runTests -testPlatform PlayMode \
  -testResults Logs/playmode.xml -logFile Logs/playmode.log
```

- Editor validators run on all `Data/` assets in CI (missing references, duplicate IDs, out-of-range values).
- A Play Mode smoke test boots the game scene, spawns the player, casts every spell once and asserts no exceptions logged (`LogAssert.NoUnexpectedReceived()`).
- If the editor is unavailable in the current environment, say so explicitly and list what remains unverified. Never report untested code as working.

## Quality Acceptance Criteria

- [ ] Step 0 performed and engine/version stated in the PR description.
- [ ] Code lives in the owning module; no new asmdef cycle; no sideways feature references.
- [ ] All tunables in data assets; no magic numbers in gameplay code.
- [ ] EditMode tests for new rules; all tests green; zero new console warnings.
- [ ] Zero GC alloc/frame in the combat stress scene (Profiler, after warm-up).
- [ ] Module README updated if the public surface changed.
- [ ] No placeholder content in a milestone deliverable.

## Example — Good Implementation

```csharp
// Game.Core — typed, allocation-free event bus used across modules.
public interface IEventBus
{
    void Publish<T>(in T evt) where T : struct;
    void Subscribe<T>(System.Action<T> handler) where T : struct;
    void Unsubscribe<T>(System.Action<T> handler) where T : struct;
}

public sealed class EventBus : IEventBus
{
    private static class Channel<T> where T : struct
    {
        // One list per event type per bus instance would need a dictionary; for a single
        // game-wide bus a static generic cache is fastest. Reset on SubsystemRegistration.
        public static readonly System.Collections.Generic.List<System.Action<T>> Handlers = new(16);
    }

    public void Publish<T>(in T evt) where T : struct
    {
        var handlers = Channel<T>.Handlers;
        for (int i = handlers.Count - 1; i >= 0; i--) handlers[i](evt); // reverse: safe unsubscribe during publish
    }
    public void Subscribe<T>(System.Action<T> h) where T : struct => Channel<T>.Handlers.Add(h);
    public void Unsubscribe<T>(System.Action<T> h) where T : struct => Channel<T>.Handlers.Remove(h);
}

public readonly struct EnemyKilled
{
    public readonly int EnemyEntityId; public readonly string EnemyDefinitionId; public readonly UnityEngine.Vector3 Position;
    public EnemyKilled(int id, string defId, UnityEngine.Vector3 pos) { EnemyEntityId = id; EnemyDefinitionId = defId; Position = pos; }
}
```

Why it is good: struct events (no boxing/GC), reverse iteration tolerates unsubscribing mid-publish, the interface lets tests inject a recording bus. Pair it with a `SubsystemRegistration` reset that clears the static channels (register each event type's clear action when it is first subscribed).
