# Playtest audit: what the game already knows about a player

Date: 2026-12-24, working tree on top of commit `44aaee0`. Read-only audit, written before any playtest code. Line numbers of files another engineer is editing (`src/app/main.ts`) are those of that day; the function name is the stable reference.

## 1. Findings in short

1. **There is no analytics and no session history.** Nothing records when a session starts or ends, menu time, pauses, idle time, rooms, or damage sources.
2. **There is a run history, but it cannot answer the owner's questions.** `Profile.history` (`src/save/save.ts`) keeps the **last 20** runs with hero, victory, simulated time, kills, rooms, Echoes, seed, floor, Loom and biome. It has no date, no cause of defeat, no relics, no rooms detail, and older runs are dropped.
3. **The save counts abandoned runs as defeats.** Leaving from the pause menu and closing the tab both call `finishRun(world.victory)`, so a run left halfway is stored with `victory: false`. The save cannot tell a death from a departure.
4. **The save mixes bots and people.** Autopilot, god-mode and `?debug` runs update the local profile on purpose (QA relies on it); only the platform achievements are guarded. The profile must never be read as human data.
5. **The exact attacker of a killing blow is not known.** `DamagePacket` has no attacker id. Section 4 says what can be told and what cannot.
6. **Everything else is reachable through events that already exist.** No change to the simulation is needed.

## 2. Systems found

| System | Where | What it gives |
|---|---|---|
| Run state | `src/sim/run.ts` `RunState` | hero, plan, floor index, simulated `time`, kills, elites, rooms cleared, bosses defeated, gold, relics, Loom, bag, fusions made, sigil paths, `expeditionBiome` |
| Run tracker | `src/app/runTracker.ts` `RunTracker.facts()` | secrets, flawless rooms, shrine offerings, peak gold, full Loom. Reused as is |
| End of a run | `src/meta/runSetup.ts` `settleRun`, `src/meta/progression.ts` `applyRun` | Echoes, achievements, new heroes, first clears, seams opened |
| Profile | `src/save/save.ts`, version 4, keys `kaizzescape.profile`, `.bak`, `.newer`, `.damaged` | wins, runs, best times per biome, unlocks, collection, last 20 runs |
| Event bus | `src/core/events.ts`, `src/sim/types.ts` `SimEvents` | room, damage, loot, boss, fusion and path events, synchronous and typed |
| App flow | `src/app/main.ts` | `goToMenu` → `startHearth` → `enterSeam` → `launch` → `finishRun` → results → Hearth. `openPause` runs on Escape, on a hidden page and on a lost gamepad |
| Closing the page | `main.ts` constructor, `pagehide` listener | ends the run like "Abandon" and saves it |
| Bot guard | `finishRun`: `!DEBUG && !s.pilot && !stage.tainted` | the same rule tells an automated session from a human one |

**The Traversal** (spec `HUB_AND_PROGRESSION.md` D3) is the continuous six-floor run through every biome. It opens when the Prison Heart is cleared. In code, a run is a Traversal when `run.expeditionBiome === null` and the world is not the hub. An **expedition** is one biome floor. The profile's `wins` counts won Traversals only; a won expedition shows in `biomesCleared` and `biomeBest`.

**Content sizes** (read from the catalogs): 6 heroes, 6 playable biomes plus the Hearth, 37 enemy entries, 8 boss fights (six floor bosses, the Wax Twins and Your Echo as secret ones), 64 sigils of which 16 are fusions, 42 relics, 19 Constellation nodes, 15 Hearth upgrade levels, 17 achievements.

## 3. Metric by metric

"Source" is the existing event or field the playtest module listens to.

| Metric asked | Already recorded | Source for the playtest |
|---|---|---|
| Random session id (no name), start time, version | No (the version is a constant in `main.ts`) | new: random id, injected clock |
| Total duration, play, menu, Hearth, loading, paused | No. `RunState.time` is simulated time only | `App` state changes |
| Idle, hidden page | No | `InputManager` activity, `visibilitychange` |
| Platform, resolution, quality, language, UI scale | Settings only, never stored with a run | browser capabilities, `Profile.settings` |
| Hero, biome, seed | Last 20 runs | `RunState` (the seed is not collected: not needed) |
| Floors and rooms visited, with time | Only counts | `roomEnter`, `roomLocked`, `roomCleared`; `floorComplete` |
| Enemies defeated | Count, last 20 runs | `RunState.kills`, `elitesKilled` |
| Bosses faced | **No**: only defeated ones | `bossIntro` |
| Bosses defeated | `RunState.bossesDefeated` for floor bosses. Secret bosses are **not** in it | `bossesDefeated`, `kill` with `boss`, `roomCleared` of a secret room |
| Relics | Collection only (ever found) | `RunState.relics`, `loot` |
| Sigils held, Loom | Loom of the last 20 runs | `RunState.loom`, `ownedSigils()` |
| Sigils and relics offered but not taken | **No** | `interact` carries `choices`; `loot` names the pick |
| Fusions | Ever found | `RunState.fusionsMade` |
| Upgrades bought | Owned set, no date | `buyNode`, `buyUpgrade`, `buyCharacter` results in the Hearth screens |
| Damage taken by source | **No** | `hit` with `toPlayer`, `playerHurt` (section 4) |
| Place of defeat | Floor only | room and floor when `playerDeath { revived: false }` fires |
| Cause of defeat | **No** | last `hit` before `playerDeath` (section 4) |
| Victory, defeat, abandon | Victory only; the rest is one value | caller of `finishRun` plus `world.gameOver` |
| Attempts per biome | Cannot be rebuilt past 20 runs | counted by the playtest module |
| Time to first victory, first Traversal, all heroes, all biomes, 100 % | **No** | profile snapshot after each run, against the accumulated active time |
| Share of content unlocked | Can be computed from the profile | `progress.ts` |

## 4. Cause of a defeat: what can and cannot be known

`hit` carries the element, the source position and whether it was damage over time; it does **not** carry who attacked. From the code that builds each packet:

| Case | How it is recognized | Confidence |
|---|---|---|
| Biome hazard (`player.ts` `updateHazard`) | damage over time, source exactly at the player | certain |
| Burning, poison, bleeding (`damage.ts` `tickStatuses`) | damage over time, source at (0, 0), element known | certain for the status; the enemy that applied it is unknown |
| Melee, cone, charge, latch (`enemyAI.ts` `enemyPacket`) | a living enemy stands on the source point | certain for the enemy type |
| Exploding object (`props.ts`) | a destructible object is on the source point | certain |
| Shrine offering | `playerHurt` with no `hit` before it | certain, never lethal |
| Enemy projectile (`projectiles.ts`) | the source is the projectile's position, its owner is lost | the shooter is **unknown**. If every living enemy is of one type it is inferred, and marked as inferred |
| Ground strike, ring wave, glyph | the source is the strike's own position | same as a projectile |

The record keeps this difference (`certain`, `inferred`, `unknown`) and also the enemy types alive at the moment of death. An exact answer needs one optional field on `DamagePacket` in the simulation; it is proposed in `INTEGRATION.md` §9 and is not required.

**Also not knowable from the game:** whether the player understood why they died, whether they were frustrated, whether the person at the keyboard changed. The first two are asked in the questionnaire (`PROTOCOLO.md`); the third is a rule of the session.

## 5. Risks and how they are handled

| Risk | Handling |
|---|---|
| Playtest data fills `localStorage` and the **save** can no longer be written | hard cap well below the browser's quota, oldest sessions trimmed, and playtest data is what gives way on a quota error |
| An exception in the collection breaks a run | every public method catches, disables the collection for the session and returns |
| Garbage in combat | listeners do fixed-size arithmetic; objects are created per room, per boss and per pick, never per tick or per hit after the first of a kind |
| World listeners are lost on a floor change (`detachSession` clears the bus) | the probe re-attaches to each floor's World, like `RunTracker` |
| A tester's old profile makes "time to first victory" wrong | sessions of a profile that already had runs are marked, and left out of the time and attempt metrics |
| A page restored from the back/forward cache after `pagehide` | the run is already settled by the game; the session goes on |

## 6. Conclusion

Reusable: `RunState`, `RunTracker.facts()`, the event bus, the profile, the bot guard rule, `KeyValueStore`. To build: session clock, room and damage probe, consent, separate storage, export, metrics, dashboard, documents. No simulation, balance or save change is required.
