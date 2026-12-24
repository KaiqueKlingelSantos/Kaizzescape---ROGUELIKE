# Playtest recorder and dashboard: specification

Version 1 · 2026-12-24 · Status: **in the game, in the playtest build only** (see [INTEGRATION.md](INTEGRATION.md)). No person has been recorded yet.

**Goal.** Know how real people play: how long things take, where they die, which heroes and biomes they use. Automated runs are never counted as people.

## 1. Parts

| File in `src/playtest/` | Job |
|---|---|
| `schema.ts` | Versioned record types; strict reader of untrusted files |
| `recorder.ts` | Time buckets, runs, bosses, milestones |
| `worldProbe.ts` | Listens to the simulation: rooms, damage by source, offers |
| `progress.ts` | What the profile has unlocked, against the catalogs |
| `playtest.ts` | The API the game calls: consent, session, storage, export |
| `store.ts`, `consent.ts` | Own storage keys, cap, consent record |
| `exporter.ts` | JSON and three CSV tables |
| `metrics.ts`, `targets.ts` | Aggregation, minimum samples, the owner's hypotheses |
| `browser.ts` | The only file that touches the page |
| `ui.ts`, `text.ts` | Consent screen, badge, settings rows; EN and PT-BR texts |
| `dashboard/`, `/playtest.html` | Organizer's page |

It reads the game's own `RunTracker.facts()`, `RunState` and `Profile`; it does not repeat them, does not write to the save and does not depend on the save version.

## 2. Rules

**Time.** Each second belongs to one bucket: play, menu, Hearth, loading, paused, idle or hidden. In-run decisions (Loom, map, choices) are play; only the pause menu is paused. After 60 s without input, the time since the last input moves to idle, also out of the run, room and boss. *Active time* = play + Hearth.

**Results.** `victory`, `defeat` or `abandoned`. An abandon has a reason: `menu`, `closed` (page closed, or a run found open at the next boot) or `stopped` (recording turned off). A checkpoint is written every 5 s, so a page that dies loses about that much.

**People and automation.** `build` is `automated` on the dev server, with `?debug`, or in a browser driven by a tool. A damaged `build` field reads as automated.

**Clean participants.** Attempts and times to a milestone count only people whose profile was recorded from its first run. Others are listed as unknown.

**Cause of defeat.** `certain`, `inferred` or `unknown`. The simulation does not report who fired a projectile ([PLAYTEST_AUDIT.md](PLAYTEST_AUDIT.md) §4).

**Storage.** Keys `kaizzescape.playtest.*`, at most 1,000,000 characters. The oldest sessions go first. On a quota error the playtest data gives way, never the save.

**Privacy.** Off until the person agrees. No name, email, user agent or free text; no network call. The data is **pseudonymous, not anonymous**: whoever receives a file knows who sent it. Turning recording off stops it and erases nothing; erasing is a separate button. The build stops without an organizer (`.env.playtest.local`), and each person at a shared computer is asked again.

**Statistics.** Every rate shows its sample and Wilson 95 % interval. Below the minimums the dashboard says "Dados insuficientes" with the sample and the minimum:

| Result | Observations | People |
|---|---|---|
| Rates and lengths over all runs | 20 | 5 |
| One biome | 12 | 5 |
| One boss (encounters) | 10 | 5 |
| One hero | 10 | 4 |
| Times, attempts, progress | 5 | 5 |
| Places and causes of defeat | 10 | 5 |
| One sigil or relic | 12 | 5 |

These are floors against noise, chosen by judgment. At 20 runs a rate is still uncertain by about 20 points either way.

**Survivorship.** "Mean attempts" counts winners only, so people who have not won are always shown beside it, and the chart omits a biome where fewer than half have won. The median of everyone is Kaplan–Meier.

**Milestones, kept separate:** first victory, first Traversal, all heroes, all biomes, 90 % of unlocks, 100 %.

## 3. The owner's hypotheses (`targets.ts`)

Guesses to test, not measurements.

| Hypothesis | Range | Measured as |
|---|---|---|
| First expedition | 10–20 min | median length of each person's first run ending in victory or defeat |
| Main campaign | 4–8 h | active time until all six biomes are won |
| Relevant unlocks | 15–25 h | active time until 90 % of all unlocks (**our reading of "relevant"; the owner should confirm**) |
| Completionist | 25–40 h | active time until 100 % |

## 4. Acceptance criteria

| # | Criterion | Evidence |
|---|---|---|
| 1 | Nothing is stored before consent; refusing stores only the answer | tests, `e2e/playtest-game.mjs` |
| 2 | Time buckets, idle and hidden follow §2 | tests |
| 3 | Victory, defeat and both kinds of abandon are told apart | tests, `e2e/playtest-game.mjs` |
| 4 | A closed or killed page keeps its run as abandoned | tests, `e2e/playtest-game.mjs` |
| 5 | Corrupted storage, full storage and newer versions never break the game or the save | tests |
| 6 | An error in the recorder ends the recording, not the run | tests |
| 7 | Automated sessions stay out unless asked for, and then a warning shows | tests, dashboard check |
| 8 | Repeated files count once | tests, dashboard check |
| 9 | JSON and CSV export; formulas in cells are neutralized | tests, dashboard check |
| 10 | The dashboard shows no invented data and says when data is insufficient | dashboard check |
| 11 | A normal build holds no trace of the recorder | `e2e/playtest-game.mjs` |
| 12 | Works in the real game with real people | automated: `e2e/playtest-game.mjs`. **Real people: open** |

Results are in [QA_REPORT.md](QA_REPORT.md).
