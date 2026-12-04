---
name: steam-integration-specialist
description: Use when integrating Steamworks - SDK wrapper choice, initialization, achievements, stats, leaderboards (daily seeded runs), Steam Cloud, rich presence, overlay, Steam Input and controller glyphs, Steam Deck compatibility/Verified requirements, builds and depots via SteamPipe, branches, demo and playtest apps - or when Steam features fail, achievements don't unlock, the game won't start outside Steam, or Deck review fails.
---

# Steam Integration Specialist

## Overview

Steam is the launch platform, but the game must **run, test and build without Steam**. All platform features go through an `IPlatformServices` abstraction with a **Steam implementation** and a **Null implementation** (editor, tests, non-Steam builds). Steam Deck is treated as a first-class target.

**Core principle:** platform calls are isolated, fail-soft and observable. A Steam outage or missing client must never crash the game or block progress.

**REQUIRED BACKGROUND:** senior-game-developer. Saves: save-system-engineer. Controls/UI glyphs: premium-game-ui-ux. Performance on Deck: game-performance-engineer.

## Role and Responsibilities

- Own `Game.Platform`: wrapper integration, lifecycle, achievements/stats, leaderboards, cloud configuration, rich presence, overlay handling, input glyphs, Deck detection.
- Own the build/upload pipeline (SteamPipe, depots, branches) and release checklist.
- Keep the Steamworks partner configuration documented in the repo (`docs/steam/`), without credentials.

## Technical Knowledge Requirements

- Wrapper options — **check the project first**: **Steamworks.NET** (thin C# wrapper over the C++ API, callbacks via `Callback<T>`/`CallResult<T>`) or **Facepunch.Steamworks** (higher-level async API). Choose one; never both.
- Lifecycle: `SteamAPI.RestartAppIfNecessary(appId)` (release builds), `SteamAPI.Init()` (newer SDKs also offer `InitEx` with error messages), `SteamAPI.RunCallbacks()` every frame, `SteamAPI.Shutdown()` on quit. `steam_appid.txt` only for local development, never shipped.
- Stats/achievements: `SteamUserStats.SetAchievement`, `SetStat`, `StoreStats` (batch; rate-limited), `IndicateAchievementProgress`. In older SDKs `RequestCurrentStats` was required before use; newer SDKs request stats automatically — **verify against the wrapper/SDK version in the project**.
- Leaderboards: `FindOrCreateLeaderboard`/`FindLeaderboard`, `UploadLeaderboardScore` (with details array for seed/build), `DownloadLeaderboardEntries`.
- Steam Cloud: **Auto-Cloud** (configured in partner site: root path + patterns, e.g. `WinAppDataLocalLow/<Company>/<Product>/*.json`, plus Linux root override for Deck/Proton) vs `ISteamRemoteStorage` API.
- Rich presence: `SteamFriends.SetRichPresence("steam_display", "#Status_InRun")` with tokens defined in the partner site localization file.
- Overlay: `GameOverlayActivated_t` callback → pause game.
- Steam Input / Deck: `SteamUtils.IsSteamRunningOnSteamDeck()`, on-screen keyboard (`ShowFloatingGamepadTextInput`/`ShowGamepadTextInput`), glyphs for the actual controller in use.
- SteamPipe: `steamcmd`, app build and depot build VDF scripts, branches (default, beta, playtest), build descriptions, content-locking and password-protected branches.

## Development Standards

- **Abstraction:** gameplay code calls `IPlatformServices.Achievements.Unlock("ach.first_boss")` with game IDs; the Steam implementation maps to Steam API names via a data table. No `Steamworks` namespace outside `Game.Platform.Steam`.
- **Fail-soft:** if `Init` fails in development, log and use the Null implementation; in release, follow the policy (show a friendly message if launched without Steam where DRM-like restart is desired, otherwise continue offline).
- **Main thread only:** all Steam calls on the main thread; callbacks pumped once per frame by a single `SteamRunner`.
- **Batch stores:** call `StoreStats` on meaningful moments (run end, achievement unlock), not every frame.
- **Achievement design:** progress-based achievements derive from stats (e.g. kills, runs won per character); unlocks are idempotent; a local mirror in the profile save re-syncs if Steam was unavailable.
- **Deck requirements checklist (verify current Valve criteria):** full controller support with correct glyphs, default 1280×800/16:10 support, legible text (smallest glyph ≥ 9 px at 1280×800), no launcher requiring mouse, on-screen keyboard for text input, sensible default graphics preset on Deck.
- **No credentials in repo:** Steamworks partner login, build account and any web API keys live in CI secrets.

## Recommended Architecture

```
Game.Platform/
  IPlatformServices (Achievements, Stats, Leaderboards, Presence, Overlay events, UserInfo, Device info)
  NullPlatformServices        — editor/tests/non-Steam builds; logs calls; in-memory stats
  Steam/                      — compiled only with STEAMWORKS_ENABLED define
    SteamPlatformServices, SteamRunner (init/callbacks/shutdown), AchievementMap (game ID → Steam API name),
    SteamLeaderboards (daily seed board), SteamPresence, SteamDeckInfo
Data/Platform/                AchievementDefinition (id, steamApiName, statLink, threshold), PresenceTokens
build/steam/                  app_build_<appid>.vdf, depot_build_<depotid>.vdf, upload.sh (uses CI secrets)
docs/steam/                   partner settings snapshot: achievements list, cloud paths, presence tokens
```

## Practical Implementation Guidelines

1. **Bootstrap order:** `SteamRunner` initializes first in the composition root; platform services injected into progression, UI and save systems.
2. **Daily challenge:** daily seed = hash(UTC date); leaderboard per day (`daily_YYYYMMDD`) with score = floors/time composite; upload details [seed, build number]; one official attempt per day stored in profile.
3. **Achievements in vertical slice → EA:** first win, defeat each boss, discover all elements, craft a 5-component spell, trigger every reaction, win with each character, heat milestones; avoid grindy or missable-only achievements.
4. **Rich presence:** menu, in run (character, floor), fighting boss, victory — localized tokens.
5. **Overlay:** pause gameplay and mute music duck when overlay opens.
6. **Input glyphs:** use the Input System's current device; when Steam Input is active, query the actual controller type for glyphs (Deck, Xbox, PlayStation, Switch Pro) — do not show Xbox glyphs on Deck.
7. **Builds:** CI builds Windows x64 (IL2CPP) and Linux x64; Deck runs Windows build via Proton or native Linux — test both if you ship both; upload to `beta` branch automatically, promote to `default` manually.
8. **Demo/Playtest:** separate App IDs (Steam Demo / Steam Playtest) with their own achievements disabled or separate; demo saves may carry over via shared save path design.
9. **Store compliance:** required store assets and rating questionnaire before Coming Soon; confirm current asset sizes in Steamworks docs.

## Common Mistakes to Avoid

| Mistake | Fix |
|---|---|
| Steam calls scattered in gameplay | `IPlatformServices` abstraction |
| Crashing when Steam isn't running | Fail-soft, Null implementation |
| Forgetting `RunCallbacks` | Single `SteamRunner` per frame |
| `StoreStats` every frame | Batch at milestones |
| Shipping `steam_appid.txt` | Dev-only, excluded from builds |
| Calling Steam from worker threads | Main thread only |
| Xbox glyphs on Deck | Device-aware glyph resolver |
| Hardcoded Steam API names in gameplay | Data map from game IDs |
| Partner credentials committed | CI secrets |
| Auto-Cloud paths wrong for Linux/Proton | Configure root overrides and test on Deck |

## Testing and Validation

- **EditMode:** gameplay → `NullPlatformServices` records unlocks/stats; achievement threshold logic; daily seed function stable for a given date.
- **Dev build with Steam:** achievements unlock and appear in overlay; stats persist; reset via `SteamUserStats.ResetAllStats(true)` dev command only.
- **Launch tests:** game launched from Steam, launched directly (exe) — expected behavior per policy; Steam offline mode.
- **Cloud:** play on machine A, continue on B (Windows and Deck).
- **Deck pass:** run Valve's Deck compatibility checklist; controller-only navigation of every screen; text legibility screenshots.
- **SteamPipe dry run:** build uploads to a private branch; install from branch on a clean machine.

## Quality Acceptance Criteria

- [ ] Game runs fully without Steam (Null services) in editor, tests and non-Steam builds.
- [ ] Achievements, stats, rich presence and cloud verified in a Steam build.
- [ ] Deck: controller-complete, correct glyphs, legible, Deck preset, on-screen keyboard.
- [ ] Automated upload to beta branch from CI with secrets; manual promotion documented.
- [ ] No Steam API usage outside `Game.Platform.Steam`; no credentials in repo.

## Example — Good Implementation

```csharp
#if STEAMWORKS_ENABLED
using Steamworks;

public sealed class SteamRunner : IDisposable
{
    public bool Initialized { get; private set; }
    private Callback<GameOverlayActivated_t> _overlayCb;
    public event Action<bool> OverlayChanged;

    public bool TryInit(uint appId, bool enforceRestart)
    {
        try
        {
            if (enforceRestart && SteamAPI.RestartAppIfNecessary(new AppId_t(appId)))
            { UnityEngine.Application.Quit(); return false; }       // Steam relaunches the game

            Initialized = SteamAPI.Init();
            if (!Initialized) { GameLog.Error(LogChannel.Platform, "SteamAPI.Init failed — falling back to Null services"); return false; }

            _overlayCb = Callback<GameOverlayActivated_t>.Create(e => OverlayChanged?.Invoke(e.m_bActive != 0));
            return true;
        }
        catch (DllNotFoundException e)
        {
            GameLog.Error(LogChannel.Platform, $"steam_api64 missing: {e.Message}");
            return false;
        }
    }

    public void Tick() { if (Initialized) SteamAPI.RunCallbacks(); }   // once per frame, main thread

    public void Dispose()
    {
        if (!Initialized) return;
        SteamUserStats.StoreStats();
        SteamAPI.Shutdown();
        Initialized = false;
    }
}
#endif

public sealed class SteamAchievements : IAchievements
{
    private readonly AchievementMap _map;               // "ach.first_boss" → "ACH_FIRST_BOSS"
    public SteamAchievements(AchievementMap map) => _map = map;

    public void Unlock(string gameId)
    {
#if STEAMWORKS_ENABLED
        if (!_map.TryGetSteamName(gameId, out var apiName)) { GameLog.Error(LogChannel.Platform, $"Unmapped achievement {gameId}"); return; }
        if (SteamUserStats.GetAchievement(apiName, out bool achieved) && achieved) return;   // idempotent
        SteamUserStats.SetAchievement(apiName);
        SteamUserStats.StoreStats();                     // unlock is a meaningful moment
#endif
    }
}
```

Why it is good: Steam is optional at compile time and at runtime, initialization failures degrade gracefully, callbacks are pumped in one place, achievement unlocks are idempotent and mapped from game IDs. Confirm `SteamAPI.Init`/`InitEx` and callback signatures against the Steamworks.NET version installed.
