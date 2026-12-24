# QA report: playtest recorder and dashboard

2026-12-24. Only what was run is listed. **No person has played with the recorder. Everything below is automated testing and says nothing about how people play.**

## 1. Results

| Check | Command | Result |
|---|---|---|
| Playtest tests | `npx vitest run tests/playtest*.test.ts --maxWorkers=1` | 7 files, **74 passed**, 0 failed |
| Types, whole project | `npx tsc --noEmit` | no error (17:08 UTC) |
| Dashboard in Chromium | `node e2e/playtest-dashboard.mjs` | **32 passed**, 0 failed |
| Palette | dataviz validator, dark, all pairs, on `#13121b` | passed |
| Contrast | computed for the page's color pairs | text 7.6 to 16.3; labels on bars 5.8 to 6.6; control borders 4.1; bars 5.4 |

**What the tests cover.** Time buckets, idle, hidden, checkpoints; the kinds of result; consent; corrupted, full and newer storage; CSV escaping; merging; median, Wilson and Kaplan–Meier; insufficient samples; automated sessions; texts. `playtest-world.test.ts` listens to the real simulation played by the autopilot: rooms, boss, offers, damage and floors agree with the run.

## 2. In the real game

`node e2e/playtest-game.mjs` drives the playtest build in Chromium with software graphics, without any debug hook: the hero walks from the arrival to the Forest's portal. The test browser passes as a normal one; its data is thrown away. Result: **23 passed**, 0 failed (7 refusing, 16 playing). Rows marked † were checked before integration, by hand in a trial build, and are not in the script.

| Checked | Result |
|---|---|
| Asked at first boot; nothing stored before the answer; Back is not an answer | pass |
| Declining stores only the answer; not asked again | pass |
| Badge in the menu and in pause, hidden in the fight | pass |
| Leaving from pause → `abandoned`, `menu`; reloading → `abandoned`, `closed` | pass |
| Page killed without warning → run recovered at the next boot | pass |
| Export: both runs, the group, no user agent, address or organizer | pass |
| † The exported file opened in the dashboard | pass |
| New participant: asked again, nothing recorded before the answer, then a new code; old sessions kept | pass |
| Turning off keeps the data | pass |
| † Turning on asks again | pass |
| Erase removes sessions and code, keeps the save | pass |
| `?debug` never asks | pass |
| Normal build contains no recorder code or keys | pass (0 files) |

## 3. Cost

| Measure | Value |
|---|---|
| Reporting input (once per frame) | about 17 ns |
| Checkpoint (every 5 s), session with 23 runs | 0.3 ms with in-memory storage; the browser's own write is not included |
| Size of one expedition / one Traversal (autopilot) | about 2,000 / 7,300 characters |

## 4. Problems found and fixed here

- The tooltip closed as soon as a mark got keyboard focus off screen, because focusing scrolls the page.
- "Mean attempts" drew the hardest biome as the easiest when one winner stood against nine people still losing. Such biomes now leave the chart.
- Grid lines crossed the row names.
- A profile reset would have been recorded as the previous person's session.
- The next person at a shared computer was recorded on the previous person's consent. They are now asked first.
- In a low window the two answers of the consent screen were below the edge. The text now scrolls and the answers stay in sight.

## 5. Not tested

- Real people, a real gamepad, touch, Safari, Firefox, Steam Deck, screen readers.
- Real playing sessions of hours in the browser; frame time with the recorder on.
- The browser returning a page from its back/forward cache.

## 6. Limits

- The author of a projectile is unknown to the simulation, so many ranged deaths will read "autor desconhecido".
- Someone reading a screen for over a minute without input counts as idle.
- A person who uses two browsers counts as two people.
- Clearing the browser's data, or a private window, loses what was not exported.
- The minimum samples and the thresholds of the balance plan are judgments, not statistics.

## 7. Pictures

`painel-vazio-*.png`: empty state. `painel-SINTETICO-*.png`: **synthetic data**, invented by the check script and captioned in the picture.
