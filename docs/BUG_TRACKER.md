# KAIZZESCAPE — Bug Tracker

> Severity: **S1** crash, data loss or blocker · **S2** major feature broken · **S3** minor or visual · **S4** polish or tech debt.
> Every fix lists its evidence (test, E2E check or screenshot). Bugs are fixed with a regression check where one is practical.

## Open

| ID | Sev | Area | Description | Notes / next step |
|---|---|---|---|---|
| KZS-016 | S3 | Localization | Content texts are English-only in both languages: sigil, relic, enemy and boss names and descriptions, achievements, Constellation nodes, room objective lines. UI chrome is fully EN/PT-BR. | Move content strings to localization keys (`sigil.<id>.name` …) and add a parity test like the one for the UI table |
| KZS-017 | S4 | Platform | Rich presence strings are hardcoded English (`main.ts`: "Thornveil defeated", character name + room text). | Use Steam rich-presence localization tokens once `SteamPlatform` exists |
| KZS-018 | S4 | Performance | The sim still allocates in combat: about 1 minor GC every 5 s in the 106-enemy stress (each < 1–2 ms). Gate "zero GC in combat" is not fully met. | Remaining hot spots: `locomotion`, `updateEnemy` (likely HeapNumber boxing on generalized fields) and event payload objects. See PERFORMANCE_REPORT §3. |
| KZS-019 | S4 | Performance | The presentation layer (three.js scene updates, DOM HUD, damage numbers) has not been allocation- or GPU-profiled. | Needs real hardware + Chrome DevTools |
| KZS-020 | S3 | Input | Gamepad is verified only with a virtual standard-mapping pad (E2E). No physical controller or Steam Deck pass yet. | Test Xbox, DualSense (browser mapping) and Deck |
| KZS-021 | S4 | QA coverage | The autopilot never triggers elemental reactions with the starting Looms (soak and E2E report 0 reactions). Reactions are covered by unit tests (`combat.test.ts`) and, since Phase 0 of the visual pass, by the browser capture (`e2e/capture.mjs` fires Steam Burst, Toxic Blaze and Arcane Detonation and checks the counter). | Give the bot a scripted reaction Loom in one soak seed |
| KZS-026 | S3 | Performance (render) | The particle `Points` draw always submits the whole buffer (2,500 / 4,500 / 6,000 vertices by preset), even when only a few particles are alive. Found with `e2e/renderstats.mjs` in Phase 2. | Draw range over the live particles (Phase 8) |
| KZS-027 | S3 | Performance (render) | Actors and projectiles are separate meshes, so draw calls scale with entity count: about 150 extra calls with 10 enemies plus multishot. Found with `e2e/renderstats.mjs` in Phase 2. | Instance projectiles and repeated enemy parts (Phase 8) |

## Fixed (this milestone)

| ID | Sev | Area | Description | Fix | Evidence |
|---|---|---|---|---|---|
| KZS-022 | S1 | Audio | Crash (uncaught TypeError) on the boss intro, and on the first cleared room, when audio had never been unlocked, e.g. a gamepad-only player who never clicked or pressed a key. Found by the Phase 0 capture script. | `tone()` / `hiss()` return early while no `AudioContext` exists (event sounds that skip voice limiting called them directly) | `tests/audio.test.ts` (red before the fix) |
| KZS-023 | S2 | UI | Pressing Esc to close the map also opened the pause menu, and gameplay input stayed disabled behind it. Found by the Phase 0 capture script. | `MapScreen.onBack` closes through `closeModal`; a UI "back" press also consumes the pause action (Esc is bound to both) | E2E "Esc closes the map without opening pause, and play resumes" (red before the fix) |
| KZS-024 | S2 | Accessibility / safety | Several light pulses ran above the photosensitivity guidance and ignored "Reduce flashing". The worst was a 2.2 Hz saturated red pulse over the arena edge; there was also a 4 Hz status flicker and a 6.4 Hz white i-frame blink. Found by the Phase 0 code audit (VISUAL_AUDIT R10). | Every pulse now comes from `PULSES` through `pulse()` (≤ 3 Hz; ≤ 1.5 Hz and ±25% for large areas). "Reduce flashing" makes them steady, in WebGL and CSS. | `tests/art-direction.test.ts` (caps, steady under reduce flashing, frequency) |
| KZS-025 | S3 | Accessibility | The `--faint` UI text color had 4.29:1 contrast on the lightest panel, below WCAG AA (4.5:1). | `--faint` is now `#858ea9` | `tests/art-direction.test.ts` (AA contrast for every text token on every surface, plus CSS parity) |
| KZS-001 | S2 | UI | A screen fading out stayed clickable for 220 ms. After a language switch, a fast click hit the old Settings screen's Controls tab, which was then removed. | Covered and leaving screens are `inert` (`ScreenStack`) | E2E "rebinding a key updates the binding" |
| KZS-002 | S3 | UI | Language switch rebuilt Settings on the Audio tab and lost focus | `SettingsScreen(tab, focusId)`; `rebuildForLanguage` keeps both | E2E "language switch to Português applies immediately" |
| KZS-003 | S3 | Tooling | E2E left an orphan `vite preview` (killing `npx` doesn't kill its child), which blocked later previews through Vite 8's lock | Spawn `node vite.js` directly | No orphan process after runs (`ps` check) |
| KZS-004 | S2 | Platform | Debug autopilot/god-mode runs would report achievements to the platform layer (cheated store achievements) | `finishRun` reports only non-pilot runs | E2E "debug autopilot run never reports achievements to the platform layer" |
| KZS-005 | S3 | Performance | Combat allocations: spatial-hash keys boxed as HeapNumbers, `length = 0` dropping backing stores, per-call closures, Map iteration, `Math.hypot` | See PERFORMANCE_REPORT §3 | `npm run bench`: 35–36 → 5–6 minor GCs / 30 s |
| KZS-006 | S3 | Visual | Scene too dark; the player was hard to read on the forest floor | Brighter hemisphere and key lights, lifted palette, accent rim on the Weaver | E2E screenshots 03/09 |
| KZS-007 | S3 | Visual | Glowing mushrooms read as hostile orbs | Lower emissive intensity and animation range | Screenshot review |
| KZS-008 | S3 | Visual | Enemies blended into the floor | Inverted-hull dark outlines on enemies | Screenshot review |
| KZS-009 | S3 | Visual | Outline shells turned flat Gloomwing wings solid black | Outline skips planes, shapes and double-sided meshes; wings redesigned | Model gallery |
| KZS-010 | S3 | Visual | Neutral traps rendered as blinding white | Weave color for raw casts; lower HDR on traps | Screenshot review |
| KZS-011 | S3 | UI | Empty Loom slot index labels were misplaced | `.slot{position:relative}` | Screenshot 04 |
| KZS-012 | S3 | UI | Opening the Loom focused the Close button instead of slot 1 | `data-autofocus` on slot 0 | E2E gamepad Loom flow |
| KZS-013 | S3 | UI | Main menu showed through behind Character Select | `under-full` class for screens under a full-screen screen, plus its own background | Screenshot 02 |
| KZS-014 | S4 | UI | Loom "all" filter showed a bare `∗` | Localized "All" / "Todos" | Screenshot 04 |
| KZS-015 | S3 | Tests | The benchmark's own per-tick allocations polluted the GC count | Mutable input object, no `filter` in the measurement loop | `tests/perf.bench.test.ts` |
