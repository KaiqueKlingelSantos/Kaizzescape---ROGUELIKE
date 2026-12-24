# The Chronicles — QA Report

2026-12-24. Everything here ran on the production build in headless Chromium with a software renderer. **These are automated checks and screenshots reviewed by the developer; no player has read the book, and nobody has listened to its sound.** Frame rate was not measured, because this machine has no GPU.

## How to repeat

```bash
npx vite build
node e2e/chronicles.mjs --flow book
node e2e/chronicles.mjs --flow journey
node e2e/chronicles.mjs --flow worlds
node e2e/chronicles.mjs --shots --only 1280x720-pt --chapters vessa,sefa   # one window, some chapters
```

## Acceptance criteria (spec §7)

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | Every portal: chapter or today's flow | Pass | `tests/chronicles.test.ts` (R2, R3), flows `worlds`, `expedition` |
| 2 | Every world: six spreads, own pictures, ≤ 80 words | Pass | `tests/chronicles.test.ts` |
| 3 | Boss spread without invented attacks or weaknesses | Pass | `tests/chronicles.test.ts` and reading |
| 4 | Keyboard, mouse, gamepad, touch | Pass, in emulation | flows `book`, `gamepad`. No physical controller or phone was used |
| 5 | The portal's own biome, hero and kit | Pass for all six portals | flows `worlds`, `journey`, `expedition` |
| 6 | Closing from the portal changes nothing | Pass | flow `book` |
| 7 | Saves: v4 migrates, v5 round-trips, unknown ids dropped | Pass | `tests/chronicles.test.ts` |
| 8 | Hero reveal once, can be skipped | Pass: a boss unlock end to end, and five heroes in a row, read or skipped. The Hall purchase uses the same screen and was not driven end to end | flows `journey`, `worlds` |
| 9 | A hero's page reads the game's own numbers | Pass | `src/ui/chronicles/pages.ts`, `tests/chronicles.test.ts` |
| 10 | Nothing cut or covered | Pass for all twelve chapters in six windows | `--shots`: 1920×1080, 1280×720 PT, 1280×800 PT at 150 %, 2560×1080, phone upright and sideways PT |
| 11 | Contrast ≥ 4.5:1, no flash above 3 Hz | Contrast: pass, against the darkest 1 % of the parchment. Flash: by design only (nothing in the book blinks), not measured | `tests/chronicles.test.ts` |
| 12 | No blank wait | Pass | picture of the passage held at both ends in flow `journey` |
| 13 | Twenty openings leave nothing behind | Pass | flow `book`: same number of elements and no running animation |

## Found and fixed

- The world kept rendering behind the open book. It now holds still, which also saves battery.
- Captions and creature notes were 9 to 11 px on phones; now at least 11.5 px.
- The Forest's ink had 4.3:1 on the darkest parchment; darkened.
- The lectern was built between the camera and the gates, hidden from the arrival; moved beside the fire.
- With twelve chapters: Lady Hemora and the Unraveler stood behind their own slip of text; both pictures were composed again.
- Chapters that open across two pages (Citadel, Void) lost their last line. Their picture is a little lower and both sides of every spread now use one text size.
- Creature pages with four entries were half empty; the pictures are larger.
- On a phone held sideways, two pages passed their edge by 10 to 13 px.
- The index did not fit six cards at 1920×1080. On smaller windows and at 150 % it scrolls, as a list does.
- In the passage the hearts and lamps lost their light, and the floor's name showed twice for a moment.

## Gates of the whole game

Type check clean; 1,363 unit tests (8 opt-in skipped); benchmark 12/12; the seven browser flows of the game 78/78; Chronicles flows `journey` 15/15, `book` 8/8 and `worlds` 9/9; all twelve chapters read page by page in six windows with nothing cut; playtest dashboard 32/32 and playtest build 23/23. Render budgets and the soak test were not repeated: nothing drawn in the 3D world changed.

## Limits

- The Forest's page of eight creatures scrolls on small windows. A capital Q touches the first letters of the line under it.
- Reading music and the book's sounds were never listened to.
- The Portuguese and English texts were written and read by the developer. No native reviewer has seen them.
- Pictures come from the game's own models in a drawn style; whether they move a player is for the owner and playtesters to say.
