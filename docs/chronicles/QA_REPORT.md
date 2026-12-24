# The Chronicles — QA Report (prototype)

2026-12-24. Everything here ran on the production build in headless Chromium with a software renderer. **These are automated checks and screenshots reviewed by the developer; no player has read the book, and nobody has listened to its sound.** Frame rate was not measured, because this machine has no GPU.

## How to repeat

```bash
npx vite build
node e2e/chronicles.mjs --flow book
node e2e/chronicles.mjs --flow journey
node e2e/chronicles.mjs --shots
```

## Acceptance criteria (spec §7)

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | Every portal: chapter or today's flow | Pass | `tests/chronicles.test.ts` (R2, R3), flow `expedition` |
| 2 | Forest: six spreads, own pictures, ≤ 80 words | Pass | `tests/chronicles.test.ts` |
| 3 | Boss spread without invented attacks or weaknesses | Pass | `tests/chronicles.test.ts` and reading |
| 4 | Keyboard, mouse, gamepad, touch | Pass, in emulation | flows `book`, `gamepad`. No physical controller or phone was used |
| 5 | The portal's own biome, hero and kit | Pass | flows `journey`, `expedition` |
| 6 | Closing from the portal changes nothing | Pass | flow `book` |
| 7 | Saves: v4 migrates, v5 round-trips, unknown ids dropped | Pass | `tests/chronicles.test.ts` |
| 8 | Hero reveal once, can be skipped | Pass for a boss unlock; the Hall purchase uses the same screen and was not driven end to end | flow `journey` |
| 9 | Orin's page reads the game's own numbers | Pass | `src/ui/chronicles/pages.ts`, `tests/chronicles.test.ts` |
| 10 | Nothing cut or covered | Pass in six windows | `--shots`: 1920×1080, 1280×720 PT, 1280×800 PT at 150 %, 2560×1080, phone upright and sideways PT |
| 11 | Contrast ≥ 4.5:1, no flash above 3 Hz | Contrast: pass, against the darkest 1 % of the parchment. Flash: by design only (nothing in the book blinks), not measured | `tests/chronicles.test.ts` |
| 12 | No blank wait | Pass | picture of the passage held at both ends in flow `journey` |
| 13 | Twenty openings leave nothing behind | Pass | flow `book`: same number of elements and no running animation |

## Found and fixed

- The world kept rendering behind the open book. It now holds still, which also saves battery.
- Captions and creature notes were 9 to 11 px on phones; now at least 11.5 px.
- The Forest's ink had 4.3:1 on the darkest parchment; darkened.
- The lectern was built between the camera and the gates, hidden from the arrival; moved beside the fire.
- In the passage the hearts and lamps lost their light, and the floor's name showed twice for a moment.

## Gates of the whole game

Typecheck clean; 1,271 unit tests passed (8 opt-in probes skipped); bench 12/12; build OK; the seven browser flows of the game 78/78; the Chronicles flows and page audits with no failure (journey 15/15, book 8/8, six windows); 28 scenes within the render budgets; Hearth soak stable over 3 runs.

## Limits

- One world and one hero. Longer names or texts in other chapters may need new layout checks.
- Three pages of notes on eight creatures scroll inside the page on small windows.
- Pictures come from the game's own models in a drawn style; whether they move a player is for the owner and playtesters to say.
