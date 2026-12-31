# KAIZZESCAPE — Steam Preparation

> **Status: Not started on Steam.** No Steamworks account, App ID, depot or store page has been created by this project. Nothing has been published or submitted. Everything below is preparation that needs the **project owner's credentials and approval**: purchases (the Steam Direct fee), store submission and any public release are consequential actions that only the owner can authorize.

## 1. What is already in place

| Item | Where | State |
|---|---|---|
| Platform abstraction | `src/platform/platform.ts` (`PlatformServices`) | Done. Gameplay and UI call only this interface. |
| Local implementation | `NullPlatform` | Done. Makes no network calls. |
| Achievement set with stable IDs (29) | `src/meta/progression.ts` (`ach.*`) | Done locally; designed to map 1:1 to Steam achievement API names |
| Cheated-run guard | `App.finishRun` | Done. Autopilot, god-mode and `?debug` runs never call `unlockAchievement`; verified by E2E. |
| Versioned, checksummed save with backup + migrations | `src/save/save.ts` | Done. A single small profile is a good fit for Steam Cloud (Auto-Cloud). |
| Full gamepad support with device glyphs | `src/input/input.ts` | Done, verified with a virtual standard-mapping pad in E2E. Not yet verified on a physical pad or Steam Deck. |
| Text legibility and UI scale | `styles.css`, settings | UI scales with window height (minimum 0.74×) plus a user UI-scale setting |
| Third-party license notices | `public/licenses/` | Done |

## 2. Steps that need the owner

1. **Steamworks partner account and Steam Direct fee** (a purchase, so owner approval is required). Receive the App ID.
2. **Desktop wrapper:** Electron (simplest, ships Chromium) or Tauri (smaller, uses the system WebView; on Linux/SteamOS WebKitGTK's WebGL needs verification). Recommendation: Electron, for consistent WebGL across Windows and SteamOS.
3. **Steamworks binding:** steamworks.js (Electron) or the native SDK through a Rust/Tauri plugin. Implement `SteamPlatform implements PlatformServices` with:
   - `unlockAchievement(id)`: set the achievement by API name, then store stats;
   - `setStat`;
   - `setPresence`: rich presence with localization tokens;
   - Steam Cloud: profile file under the user data directory, then Auto-Cloud config in Steamworks.
   - If the Steam client is not running, fall back to `NullPlatform` behavior. Never crash.
4. **Achievements in Steamworks:** create the 29 `ach.*` entries (names and descriptions in EN and PT-BR, icons 64×64 locked and unlocked). Icons must be original art.
5. **Steam Input:** publish a default controller configuration (gamepad template). The game reads the standard Gamepad API; check Steam Deck glyph mapping.
6. **Steam Deck compatibility review:**
   - default to 1280×800 with legible text;
   - full controller support, no launcher;
   - test the on-screen keyboard (not needed: there is no text entry);
   - target 60 FPS on the Low/Medium preset (not measured yet, see `PERFORMANCE_REPORT.md`).
7. **Depots and builds via SteamPipe:** Windows and Linux depots, `steam_appid.txt` only for local testing (never committed in build output), plus beta and playtest branches.
8. **Store page:**
   - capsules (header 920×430, small 462×174, main 1232×706, vertical 748×896, library 600×900 + hero 3840×1240 + logo);
   - at least 5 screenshots;
   - a trailer;
   - description in EN and PT-BR;
   - tags: Action Roguelike, Isometric, Magic, Spellcraft, Procedural Generation;
   - mature content survey (fantasy violence only).
   - All art must be original or properly licensed (see `ASSET_LICENSES.md`).
9. **Release plan** (owner decision): Coming Soon page, then a Steam Next Fest demo (Forgotten Forest only), then Early Access or 1.0.

## 3. Draft store copy (EN, not published)

**Short description:** *You are the last Weaver, sealed in a prison built from forgotten spells. Weave sigils into a living Loom, invent forbidden magic, and tear your way out, one procedural floor at a time.*

**Feature bullets:**
- 48 combinable sigils and 16 fusions: 8 delivery types, 19 modifiers, multicasts and 10 elements.
- Elemental reactions and data-driven synergies that change how spells behave, not just their numbers.
- Telegraphed, fair real-time combat with dashes, weave strikes and readable threats.
- Six procedural floors with secrets, shops, shrines and a boss at the end of each.
- Permanent progression in the Sanctum: the Weaver's Constellation, new Weavers, achievements.
- Full controller support, rebinding, accessibility options, EN and PT-BR.

## 4. Blocking items before any public build

See `ROADMAP.md` (Milestone M2) and `BUG_TRACKER.md`. At minimum:
- performance verified on real GPUs and on a Steam Deck;
- a physical-gamepad pass;
- synergy, reaction and Constellation texts localized in PT-BR (English only today);
- the remaining open bugs.
