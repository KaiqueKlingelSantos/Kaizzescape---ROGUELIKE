---
name: game-qa-debugging
description: Use when investigating any bug, crash, exception, desync between seed and result, softlock, visual or audio glitch; when adding logging, debug consoles, cheats or dev tools; when setting up automated tests, CI builds, smoke tests, soak tests or crash reporting; when writing bug reports or test plans; or before declaring a feature or milestone done.
---

# Game QA & Debugging

## Overview

Quality is engineered: **reproduce deterministically** (seed + inputs), **find root cause before fixing**, **lock the fix with a regression test**, and **automate the checks** so bugs stay dead. Developer tools (console, cheats, overlays, replay of seeds) are first-class features in development builds and stripped from release.

**Core principle:** no fix without a reproduction; no "done" without evidence (test output, log, video/screenshot).

**REQUIRED BACKGROUND:** senior-game-developer. **REQUIRED SUB-SKILL for bugs:** superpowers:systematic-debugging (if available) — root cause first.

## Role and Responsibilities

- Own test strategy (pyramid), CI pipeline, smoke/soak tests, bug triage process, severity definitions.
- Own debug infrastructure: logging channels, dev console + commands, debug overlays, crash/exception reporting, bug-report capture (seed, build, log, screenshot, save).
- Gatekeep milestones with test plans and exit criteria.

## Technical Knowledge Requirements

- Unity Test Framework: EditMode vs PlayMode, `[UnityTest]`, `LogAssert`, `InputTestFixture`, test assemblies with `UNITY_INCLUDE_TESTS`.
- Command-line test runs and builds; GameCI (GitHub Actions) for Unity license activation, test runner and builder.
- Player logs: Windows `%USERPROFILE%\AppData\LocalLow\<Company>\<Product>\Player.log`; Editor log `%LOCALAPPDATA%\Unity\Editor\Editor.log`; Deck/Linux `~/.config/unity3d/<Company>/<Product>/Player.log`.
- Crash reporting: Unity Cloud Diagnostics or a third-party SDK (Sentry/Backtrace) — check what the project uses; symbol upload for IL2CPP.
- Determinism debugging: seed logging, input recording, state hashing per frame/room.

## Severity & Triage

| Severity | Definition | Target |
|---|---|---|
| S1 Blocker | Crash, data loss/corrupt save, softlock, progression blocker, cannot launch | Fix before any new work |
| S2 Critical | Major feature broken, exploit trivializing runs, severe perf drop | Fix this sprint |
| S3 Major | Feature partially broken, wrong numbers, visual/audio bug visible often | Scheduled |
| S4 Minor | Cosmetic, rare, workaround exists | Backlog |

**Bug report template:** title (symptom + location), build/commit, seed, character/focus/spells, steps, expected, actual, frequency (x/10), attachments (Player.log, save file, screenshot/video), severity.

## Development Standards

- **Logging:** `GameLog.Info/Warn/Error(LogChannel.Magic, ...)` with channels (Core, Magic, AI, Levels, Save, Platform, UI, Audio); verbose channels compiled out of release via `[Conditional]`. Errors include IDs (entity, definition, seed), never just "failed".
- **Exceptions are bugs:** CI fails on any unexpected `LogType.Exception/Error` in tests (`LogAssert`).
- **Assertions:** `Debug.Assert`/custom `Guard` for invariants in development builds (e.g. projectile count ≤ cap, HP not NaN).
- **Dev console (development builds only, `DEVELOPMENT_BUILD || UNITY_EDITOR`):** `seed <n>`, `floor <n>`, `room <type>`, `spawn <enemyId> [count]`, `give spell <id>`, `give relic <id>`, `gold <n>`, `god`, `kill_all`, `boss_phase <n>`, `timescale <x>`, `fps`, `ai_debug`, `vfx_budget`, `save_dump`.
- **Determinism hooks:** `RunStateHasher` hashes RNG stream states + key gameplay state at room entry; logged to compare runs with the same seed.
- **Regression test per bug:** test named after behavior, issue ID in a comment.

## Test Pyramid

| Layer | Scope | Count | Runs |
|---|---|---|---|
| EditMode unit | compiler, damage, loot, generation, save migration, AI transitions, VMs | many (hundreds) | every commit (< 2 min) |
| EditMode property/batch | 10k seeds/decks invariants | dozens | every commit / nightly for large N |
| PlayMode integration | spawn/cast/kill flows, room clear, boss phases, UI navigation | tens | every PR |
| Smoke (built player) | boot → menu → start run → clear room → die → summary → quit | 1–3 | every build |
| Perf | stress scenes | few | nightly |
| Soak | auto-play bot 10 runs | 1 | nightly |
| Manual | exploratory, feel, new content | charters | each milestone |

## Recommended Architecture

```
Game.Core/Diagnostics/  GameLog, LogChannel, Guard, RunStateHasher, BugReportCollector
Game.App/DevTools/      DevConsole (command registry via attribute or explicit registration), DebugOverlay, AutoPlayBot
Tests/EditMode/ Tests/PlayMode/ Tests/Smoke/
.github/workflows/      ci.yml (EditMode+PlayMode on PR), nightly.yml (perf, soak, batch seeds), build.yml (Windows/Linux players)
```

## Practical Implementation Guidelines

1. **Reproduce:** get seed + build + steps; replay with `seed <n>`; if intermittent, add logging/hashes around the suspected area and run the batch/soak to catch it.
2. **Isolate:** binary search (git bisect for regressions; disable systems via dev toggles); write a failing test at the lowest possible layer.
3. **Root cause:** explain *why*, not just *where*. Check: lifecycle order, pooled object not reset, event not unsubscribed, static state with domain reload disabled, frame-rate dependence (`deltaTime` misuse), float precision, dictionary order, async completion after object destroyed.
4. **Fix + test + verify:** test fails before, passes after; run the full suite; check for similar patterns elsewhere (`grep`).
5. **Pooled object hygiene:** every pooled type implements `IPoolable.OnRelease()` resetting all runtime fields; add a test that spawns, mutates, releases, re-gets and asserts defaults.
6. **Bug report capture:** F8 (dev) / in-game "Report bug" (beta) collects seed, build, last 2,000 log lines, screenshot, run save, settings into a zip in `persistentDataPath/BugReports`.
7. **AutoPlayBot:** random-but-sane inputs (move toward enemies, cast, dodge on telegraph) to soak-test runs and find softlocks (no room cleared within N minutes ⇒ dump state).

## Common Mistakes to Avoid

| Mistake | Fix |
|---|---|
| Fixing symptoms ("add null check") without cause | Root cause; null check only if null is a valid state |
| "Works on my machine" | Built player + seed + CI |
| Tests depending on frame rate or real time | Injected clock, fixed steps |
| Flaky PlayMode tests ignored | Quarantine with issue, fix within sprint |
| Dev cheats shipped in release | Conditional compilation + build check |
| No seed in bug reports | Seed shown in pause menu and logs |
| Swallowing exceptions (`catch {}`) | Log with context, rethrow or handle meaningfully |
| Closing bugs without verification on a build | Verify in player build |

## Testing and Validation (of the QA system itself)

- CI must fail on: compile error, test failure, unexpected error log, validator failure, missing scene in build settings.
- Release build check: dev console types absent (IL2CPP stripped) and `DEVELOPMENT_BUILD` undefined.
- Smoke test runs headless on the built player via a `-autotest smoke` command-line flag, exits with code 0/1.

## Quality Acceptance Criteria

- [ ] Every fixed bug has a regression test or a documented reason it cannot be automated.
- [ ] CI green on main; nightly perf/soak/batch reports available.
- [ ] Zero S1/S2 open at milestone exit; S3 count agreed.
- [ ] Dev console and overlays available in dev builds, absent in release.
- [ ] Bug-report capture includes seed, build, log, save, screenshot.

## Example — Good Implementation

```csharp
// Regression test pinned to the root cause: pooled projectiles kept pierce counts from previous use.
[Test] // Issue #142: pooled projectile retained ExtraPierce after release
public void Released_Projectile_Is_Reset_To_Defaults()
{
    var pool = new ProjectilePool(capacity: 4);
    var used = ProjectileState.Default;
    used.ExtraPierce = 3; used.Generation = 2;
    int id = pool.Spawn(used);
    pool.Release(id);

    int reused = pool.Spawn(ProjectileState.Default);
    Assert.That(pool.Get(reused).ExtraPierce, Is.Zero);
    Assert.That(pool.Get(reused).Generation, Is.Zero);
}

public static class GameLog
{
    [System.Diagnostics.Conditional("UNITY_EDITOR"), System.Diagnostics.Conditional("DEVELOPMENT_BUILD")]
    public static void Verbose(LogChannel ch, string msg) => UnityEngine.Debug.Log($"[{ch}] {msg}");

    public static void Error(LogChannel ch, string msg, UnityEngine.Object ctx = null) =>
        UnityEngine.Debug.LogError($"[{ch}] {msg}", ctx);   // always compiled: errors matter in release logs
}
```

Why it is good: the test names the behavior and references the issue, it fails on the original bug and protects against regressions; verbose logs vanish from release builds (no string formatting cost) while errors remain. (Avoid `with` on structs: it needs C# 10, and Unity compiles C# 9.)
