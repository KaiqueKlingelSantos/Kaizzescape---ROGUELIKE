# The playtest recorder inside the game

How the recorder is wired, for whoever maintains `src/app/main.ts`. Integrated on 2026-12-24. Nothing in `src/sim/`, `src/save/` or `src/meta/` depends on it.

## 2. Files and configuration

| File | Change |
|---|---|
| `vite.config.ts` | Becomes a function of `mode`; for `playtest` it adds `rolldownOptions.input: ['index.html', 'playtest.html']` |
| `package.json` | `build:playtest` (`tsc --noEmit && vite build --mode playtest --outDir dist-playtest`), `e2e:playtest` |
| `.gitignore` | `dist-playtest/`, `.env*.local` |
| `src/ui/context.ts` | `UiContext.playtestSettings` |
| `src/ui/menus.ts` | One line in `SettingsScreen.render`, case `'gameplay'` |
| `src/app/main.ts` | §3 |

No save field, no settings field and no i18n key is added (§5).

## 3. Call sites in `src/app/main.ts`

Everything is `playtest?.…`. In a normal build the constant is `null` and the bundler drops the module:

```ts
const playtest = import.meta.env.MODE === 'playtest' ? createBrowserPlaytest(VERSION, DEBUG) : null;
```

| Function (line at commit `48b6e65`) | Call | Why there |
|---|---|---|
| constructor, after `goToMenu()` (212) | `playtest?.open(this.profile)`, then `openConsent(...)` if `playtest?.shouldAsk` | Profile loaded, menu on screen |
| constructor, `onPadPress` (188) | also `playtest?.input('pad')` | Gamepads send no DOM event. Keyboard and pointer are heard by `browser.ts` |
| constructor, `pagehide` (203) | `finishRun(victory, 'closed')`, **then** `playtest?.close()` | The run must end before its session |
| constructor, new `pageshow` | `playtest.open(this.profile)` if `e.persisted` | The browser can bring the same page back |
| `saveProfile` (219) | `playtest?.progress(this.profile)` | One call covers progress, milestones, every purchase and a reset |
| `whenHeroReady` (295), `goToMenu` (375) | `playtestLoading` on and off | Waiting for a hero file is loading time |
| `launch` (318), after `beginSession` | `playtest?.runStart(this.session!.world, this.profile)` | Expedition and Traversal both pass here |
| `continueToNextFloor` (354), after `beginSession` | `playtest?.floor(world)` | `detachSession` clears the old floor's event bus |
| `beginSession` (462), if not `demo` | `setPlaytestPhase('loading')` | Building the scene blocks the page |
| `openPause` (611) | `playtestPaused = true`; `finishRun(victory, 'menu')` on leaving | Tells a menu abandon from a closed page |
| `finishRun` (643), new parameter `how: RunEndHow` | `playtest?.runEnd(facts, how)` **before** `settleRun` | The save made right after carries the new progress |
| `frame` (774): end timer | `finishRun(victory, 'played')` | |
| `frame`, after `handleGlobalInput` | `updatePlaytest()` | Reads the phase from the app's state, so a new screen needs no call of its own |

`markAutomated()` needs no call: `?debug`, the only way to the autopilot and the capture stage, already marks the session. Call it if a tool ever runs without `?debug`.

Reading a chronicle chapter happens in the `menu` state, so it counts as menu time. More than 60 s on one page without touching anything counts as idle.

## 4. What the player sees

All in `src/playtest/ui.ts`, with the game's own widgets:

- **Consent screen**, once, over the main menu. Focus opens on "No", and Back does not answer it.
- **Badge** "● Registrando playtest" at the top of every screen except the fight, or a warning if recording failed.
- **Settings → Gameplay**: on/off, group, *see what was recorded*, *export*, *erase*, *new participant*. Turning it on shows the full consent again. Turning it off says that nothing was erased.

*New participant* must call `playtest.close()`, then `resetProgress()`, then `playtest.newParticipant()` and the consent screen, in that order; otherwise the reset is recorded as the previous person's, or the next person is recorded without being asked.

## 5. Texts

They live in `src/playtest/text.ts` (EN and PT-BR, same keys, tested), **not** in `src/ui/i18n.ts`, so a normal build holds no trace of the recorder (PT9). Nothing has to be added to the i18n tables. If you prefer them there, copy `PLAYTEST_EN` and `PLAYTEST_PT` and replace `tx()` in `ui.ts` with `t()`.

Changing what the consent promises means raising `CONSENT_VERSION` in `consent.ts`: people are then asked again.

**Before any session with people**, write the organizer in `.env.playtest.local` (`VITE_PLAYTEST_NAME`, `VITE_PLAYTEST_CONTACT`, `VITE_PLAYTEST_DAYS`); Git ignores that file and the playtest build stops without it. While name or contact is empty the game does not ask and records nothing.

## 6. The two builds

| | `npm run build` | `npm run build:playtest` |
|---|---|---|
| Recorder, consent, badge | absent | present |
| `playtest.html` | absent | present |
| Output | `dist/` | `dist-playtest/` |

The dev server never records: it runs in mode `development`. To try the recorder, use `npx vite preview --outDir dist-playtest`.

Data belongs to one browser **and address**: changing the port or host starts from zero. The build needs an HTTP server; opening `index.html` from disk does not work. Hosting it anywhere is publishing, which the owner must authorize.

Remove `playtest.html` from the copy given to participants if they should not see the dashboard. It only reads local data.

## 7. Compliance items (`docs/compliance/PRIVACY_AND_LGPD.md` §3)

| Item | State |
|---|---|
| PT1 consent text | Written; needs `ORGANIZER` and a lawyer's review |
| PT2 refusing changes nothing; off is as easy as on | Done |
| PT3 show the content before export | Done: *Ver o que foi registrado* |
| PT4 erase sessions and id | Done and tested. The answer itself (granted or declined, with its date) stays, so the game does not ask again |
| PT5 list of people and codes | Rule in `PROTOCOLO.md` §3 |
| PT6 retention | 90 days proposed; **owner decides** |
| PT7 adults only | In the consent text, the button and the protocol |
| PT8 questionnaire | Written without personal questions |
| PT9 absent from the commercial build | Verified (0 files); add the check in §8 to the release checklist |

`REC-03` (what "reset progress" erases): resetting the game does **not** erase playtest data. Say so in its confirmation text, in playtest builds.

## 8. Checks

```sh
npm run typecheck && npm test && npm run bench
npm run build && ! grep -rqE 'kzs-playtest|kaizzescape\.playtest' dist && echo 'no recorder in the normal build'
npm run build:playtest && node e2e/playtest-dashboard.mjs && node e2e/playtest-game.mjs
```

Then by hand, in `dist-playtest`: agree, play a room, leave from the pause menu, start again, close the tab, reopen, export, open the file in the dashboard.

## 9. Optional: who fired the projectile

`DamagePacket` does not carry its author, so ranged deaths are often "unknown" ([PLAYTEST_AUDIT.md](PLAYTEST_AUDIT.md) §4). A `sourceId: string | null` (enemy definition id) on the packet and on the `hit` event would fix it. It touches `src/combat/damage.ts`, the enemy projectile, strike and ring code and `src/sim/types.ts`, and must pass the allocation probe. It changes no balance number. In `worldProbe.ts`, `onHit` would read it first. Worth doing if the first round shows many unknown causes.
