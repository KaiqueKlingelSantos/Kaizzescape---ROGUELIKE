# Biome exploration: the Forest slice, step by step

> Phase 3 plan. **Steps 1, 2, 4, 5 and 6 are built and wait for the owner to play them; step 3 is built in part; 7 to 17 are not started** (§7). The switch is off. How to open it: `HOW_TO_PLAY.md`. The design is in `ARCHITECTURE.md`, the content and texts in `CONTENT_MATRIX.md`, the facts about today in `AUDIT.md`. Where they disagree with this file, they win.
> Line numbers are of the working tree of 2026-12-24, with the Chronicles prototype and the playtest recorder in it, both uncommitted.

## 1. What the slice is

The Forgotten Forest, complete: forks that rejoin, root gates, four special rooms, three new events and the old shrine, one secret in several steps, map signs. The other biomes get only the map signs.

It is done when all of this is true:

1. Every Forest floor offers at least one fork, and no floor can be blocked by a gate.
2. Every price is on screen before it is paid, and the screen reads it from the rule.
3. Each special room is known by its focal piece, on Low and on High.
4. The other five biomes generate byte for byte the same floors.
5. The economy stays inside `ARCHITECTURE.md` §12, measured and not only computed.
6. Typecheck, full test suite, allocation probe, smoke test and render budget pass.
7. People have played it. **No automated run counts as this.** It needs the owner, and it is not a step below.

## 2. How to work through it

**The slice stays off until step 17.** `src/data/exploration.ts` holds `EXPLORE_DEFAULT = false`. The generator uses it when `opts.explore` is missing. New tests pass `explore: { seenEvents: [] }`; the game turns it on with `?debug=1&explore=1`. So every step can be merged, players see no half-built room, and present tests keep passing.

Two things are visible before step 17: the map signs (step 7) and the clearer secret wall (step 11). Both are improvements for the game as it is.

**Every step:** write the tests, see them fail, build, then run `npm run typecheck` and the test files named. Run the full suite once before closing the step. e2e scripts need `npm run build` first.

**Undo**, in three sizes: one step (revert its commit), the whole slice (`EXPLORE_DEFAULT = false`), one room or event (delete its row or set its weight to 0). No step deletes an old code path.

**Shared files.** Steps marked ⚠ touch files that the Chronicles or playtest work also edits. Agree on a moment with their owner and keep the change small.

| File | Steps | Also edited by |
|---|---|---|
| `src/app/main.ts` | 1 (one line), 5, 16 | Chronicles, playtest recorder (both committed) |
| `src/ui/i18n.ts` | 5, 7, 9, 16 | Chronicles |
| `src/data/surfaces.ts` | 12 | Chronicles |
| `src/audio/audio.ts` | 14 | Chronicles |
| `src/app/runTracker.ts`, `src/save/save.ts`, `src/meta/progression.ts`, `src/narrative/*` | 16 | Chronicles |
| `src/playtest/*` | 16 | Playtest |
| `e2e/smoke.mjs` | 17 | Chronicles |

**Order.** 1 → 2 → 3 → 4 → 5 → 6 is the spine. Step 7 can go at any time after 1. Steps 8, 9, 10 and 11 are independent of each other after 6. Step 12 needs only 3, step 13 needs 6, 8, 9 and 11. Steps 15, 16 and 17 come last.

**First playable moment:** after step 6, forks, gates and events work with plain models. Stop there and play it with `?debug=1&explore=1`. If choosing a way is not interesting then, more rooms will not fix it.

## 3. The steps

### Step 1 — Tables, types and the switch ⚠

| | |
|---|---|
| Files | New `src/data/exploration.ts`, `events.ts`, `eventText.ts`. `src/world/dungeon.ts` (optional fields, `explore` option), `src/sim/floorFlow.ts`, `src/sim/run.ts` (`eventsSeen`, `explore`), `src/app/main.ts` (one line beside `rift`, 340) |
| Tests first | New `tests/explore-data.test.ts`: ids are unique and start with their biome; weights are positive; every event has texts in both languages with the same keys; every option has a cost or a stated consequence, or is a gift on purpose; every element named exists |
| Accept | No floor changes, with the switch on or off. The game plays as before |
| Verify | `explore-data`, `room-shapes` (golden numbers untouched), `floor-flow` |
| Risk | Low. An option that leaks into another biome: the golden test covers it |
| Undo | Revert. Nothing else reads the tables yet |

### Step 2 — Forks that rejoin

| | |
|---|---|
| Files | New `src/world/explore.ts` (`weaveForks`). `src/world/dungeon.ts`: call between `buildGraph` (520) and `carveRooms`, the extra corridor, the rules of `ARCHITECTURE.md` §4.4 in `validateFloor` |
| Tests first | New `tests/explore-floors.test.ts`, 500 Forest seeds: at least 1 fork, 2 at most; each skips exactly one fight; never the start or the boss; at least 3 fights on the shortest way; shop and secret never moved; same seed, same floor. With `explore: false`, the present digest. Other biomes: the present digests with the option on |
| Accept | All of the above. Attempts at most 24. Generation p99 under 50 ms on 1,000 seeds |
| Verify | `explore-floors`, `dungeon`, `room-shapes`, `catacomb-shapes`, `npm run bench` |
| Risk | Medium. A corridor that opens a room beside its door, as KZS-065 did. The door test of `dungeon.test.ts` runs on the new floors too |
| Undo | Remove the call. The function stays unused, or goes with the commit |

### Step 3 — Dressing: slots and layouts

| | |
|---|---|
| Files | `src/world/explore.ts` (`dressRooms`, four layouts), `src/world/dungeon.ts` (call before `shapeRooms`, 530; `shapeRooms` skips special rooms) |
| Tests first | In `explore-floors`: slot shares within 3 points of `CONTENT_MATRIX.md` §2.1 on 2,000 seeds; never two Registers; no equal specials side by side; free center of the stated radius; every door reaches every tile; 6 spawn points; a room too small falls back to ordinary; no event drawn that is in `seenEvents` |
| Accept | At least 100 room slates on 1,000 seeds (12 today, 154 in the prototype) |
| Verify | `explore-floors`, `props` (gold and heals from objects stay in range) |
| Risk | Medium. A layout that fits few rooms makes its special rare. The share test shows it |
| Undo | Empty the slot table: rooms stay ordinary, forks remain |

### Step 4 — The event engine

| | |
|---|---|
| Files | New `src/sim/explore.ts` (`ExploreDirector.quote`, `resolve`). `src/sim/types.ts` (kind `feature`, four events), `src/sim/rooms.ts` (`placeStaticContent` 256, `interact` 368, `seal`) |
| Tests first | New `tests/explore-events.test.ts`, one case per cost and per effect: a cost that cannot be paid changes nothing; costs are paid once; `quote` equals what `resolve` takes and gives; health never reaches 0; a used event cannot be used again; `nextFight` adds to the next sealed room, never the boss; the same seed and choices give the same result |
| Accept | The Forest shrine runs as `event.shrine` with today's price and prize, and closes when health is not above the price (defect D1). Other biomes keep the old code |
| Verify | `explore-events`, `rooms`, `simulation`, `meta` (shrine achievement) |
| Risk | Medium. The shrine lives in two code paths until the other biomes follow. Both are tested |
| Undo | Revert. With the switch off, no floor holds an event of the new kind |

### Step 5 — The event screen ⚠

| | |
|---|---|
| Files | New `src/ui/events.ts` (`EventScreen`). `src/app/main.ts` `onInteract` (539, one branch for `feature`), `src/ui/hud.ts` (prompt), `src/ui/i18n.ts` |
| Tests first | In `ui-data`: every cost, effect and closed reason has a line in both languages. In `ui-system`: *Walk away* is focused first; a closed option cannot be confirmed; the numbers come from `quote` |
| Accept | Works with keyboard, mouse and gamepad. Nothing cut in Portuguese at 150 % scale. The world is paused behind it, as `main.ts` 917 does for every screen |
| Verify | Those tests, then `node e2e/uimatrix.mjs` with the event screen added, and one look at a capture |
| Risk | Merge conflict in `main.ts`: keep it to one branch that calls the new file |
| Undo | Revert the branch. The feature then does nothing when used |

### Step 6 — The root gate

| | |
|---|---|
| Files | `src/world/tilemap.ts` (`Tile.Gate = 9`), `src/world/explore.ts`, `src/sim/explore.ts`, `src/render/level.ts` (`refreshDynamic`, 1134) |
| Tests first | In `explore-floors`: a gate stands exactly where the side room does not seal; with every gate shut the boss is reachable, 500 seeds. In `explore-events`: blood costs 10 % and closes when health is not above it; fire needs the Loom and adds one wave; a spell never opens it; closed during a sealed fight; blocks walking, flying, shots and sight until open |
| Accept | The default bot finishes every floor it finishes today, on 100 seeds, without opening a gate |
| Verify | `explore-floors`, `explore-events`, `level-view`, `simulation` |
| Risk | High. A new tile must be known to collision, sight, flow field and map. Search every use of `Tile.` before starting and list them in the commit |
| Undo | Set `gated: false` in one place: forks stay, open and free |

**Stop and play here** (§2).

### Step 7 — Map signs, all biomes

| | |
|---|---|
| Files | `src/ui/map.ts`, `src/ui/i18n.ts` ⚠ |
| Tests first | In `ui-data`, a pure function `signOf(room)`: danger, trade, find, unknown, none. A secret has no sign, ever. A gated link shows its root after one end was visited |
| Accept | Signs differ by shape and not only by color. The legend lists only what the map can show (defect D2) |
| Verify | `ui-data`, `uimatrix` on the map, a gray capture |
| Risk | Low. It changes how all biomes are played, so the owner should know (§6) |
| Undo | Revert. No save and no floor depends on it |

### Step 8 — The Kept

| | |
|---|---|
| Files | `src/sim/explore.ts`, `src/data/exploration.ts` (`KeptRules`), `src/sim/rooms.ts` (`updateRoom` 95, `clear` 177) |
| Tests first | New `tests/explore-rooms.test.ts`: nothing starts on entry; each cut seals and pays only once cleared; the hero can leave after any cut; a spell on a shape does nothing; the room counts as one cleared room, once; dying mid-cut pays nothing |
| Accept | Waves at 35, 50 and 70 % of the budget; prizes 70 gold, sigils, relics |
| Verify | `explore-rooms`, `rooms`, `loot` |
| Risk | Medium. Leaving after one cut and coming back must not repeat a prize. A test for it |
| Undo | Weight 0 |

### Step 9 — The Long Watch

| | |
|---|---|
| Files | `src/sim/explore.ts`, `src/data/exploration.ts` (`VigilRules`), `src/ui/hud.ts` (three lamps and the time), `src/ui/i18n.ts` ⚠ |
| Tests first | In `explore-rooms`: 35 s end it; a lamp loses and gains light at the stated rates; a dark lamp stays dark; three dark lamps end it at once; 8 enemies at most; those left at the end pay nothing; 3, 2, 1, 0 lamps give the four results; same result on every quality preset |
| Accept | `probe:alloc` clean during the watch. A bot that walks between the lamps keeps at least one on most of 50 seeds with a starting build: a check that it is possible, not that it is fun |
| Verify | `explore-rooms`, `npm run probe:alloc`, one capture of the HUD on Low |
| Risk | High for feel. No probe can tell if it is fair on a gamepad. The numbers stay in one table for tuning after people play |
| Undo | Weight 0 |

### Step 10 — The Unfinished Wall

| | |
|---|---|
| Files | `src/data/enemies.ts`, `src/data/contentText.ts`, `src/data/exploration.ts` |
| Tests first | In `explore-rooms`: it spawns in its room only; its walls never rise under an actor and always sink; elite reward plus 25 gold, once; no ordinary encounter ever draws it |
| Accept | Only attack kinds that exist. Every attack has its warning. No part of the enemy AI changes |
| Verify | `explore-rooms`, `forest-creatures`, `fair-combat`, `threats` |
| Risk | Medium. Only the Wax Twins use `wall` today, never an ordinary enemy. Here a raised wall may close a door for 6 s: allowed, it sinks |
| Undo | Weight 0. **Keep the enemy row** once a release has shipped: a codex may hold its id |

### Step 11 — The Register and the Lamp That Never Dimmed

| | |
|---|---|
| Files | `src/world/explore.ts` (places the two cold lamps), `src/sim/explore.ts`, `src/data/eventText.ts`, `src/render/level.ts` 291 (secret wall hint, defect D3) |
| Tests first | In `explore-rooms`: two lamps on each floor with a Register and none elsewhere; never in the start, boss or secret room; any order works; no lighting in a sealed fight; one prize. **It must not emit `secretRevealed`**: that event means a broken wall and feeds `ach.secret` and the codex |
| Accept | A player who finds a cold lamp first loses nothing. The wall hint is visible in a still capture on Low |
| Verify | `explore-rooms`, `meta`, a capture of the wall |
| Risk | Low. A clearer hint also raises how many secrets people find in all biomes, so gold and cursed relics per run rise a little. Watch it in the playtest |
| Undo | Register weight 0 removes room and lamps. The hint reverts alone |

### Step 12 — Four focal pieces ⚠

Two halves of a day: (a) `forest.keptBough` and `forest.wardensPost`, (b) `forest.courses` and `forest.lampRow`.

| | |
|---|---|
| Files | New `src/render/kits/forestSpecials.ts`. `src/data/surfaces.ts` (`LandmarkSpec.special`, four specs, `event` for the waystone), `src/render/landmarks.ts` (filter, 65) |
| Tests first | In `landmarks`: each special room gets its own piece in at least 95 % of 200 floors, and any piece in 100 %; ordinary rooms never get one of the four |
| Accept | Built from the Forest kit, as `CONTENT_MATRIX.md` describes. At most +12 draws and 15k triangles on Low, +20 and 40k on High. Someone shown the four captures without labels can tell them apart |
| Verify | `landmarks`, `composition`, `render-dispose`, `node e2e/worldtour.mjs`, `renderstats.mjs --check --biome biome.forgotten_forest` |
| Risk | Medium. A piece that is only an ordinary room with a prop. The capture decides, not the code |
| Undo | Remove the four specs: the pieces of the room type return |

### Step 13 — Models of what the hero uses

| | |
|---|---|
| Files | New `src/render/features.ts`; `src/render/interactables.ts` (one case) |
| Tests first | In `interactables`: every `itemId` has a model; states change on `featureChanged`; everything is disposed with the floor |
| Accept | Lit and dark lamps differ in shape and light, not only color. Lamps, shapes and gate tiles are instanced |
| Verify | `interactables`, `render-dispose`, `node e2e/soak.mjs` |
| Risk | Low |
| Undo | Revert: the plain model of step 6 returns |

### Step 14 — Sound and feedback ⚠

| | |
|---|---|
| Files | `src/audio/audio.ts`, the event listeners of `src/render/features.ts` |
| Tests first | In `audio`: each new simulation event has a sound; a repeated one is limited; nothing plays with the volume at 0 |
| Accept | Roots creak near a gate, burn or sink. The watch marks 10 s left and each lamp going dark, by sound **and** on the HUD. No flash above 3 Hz |
| Verify | `audio`. Then a person has to listen: until then the state is "nobody has heard it" |
| Risk | Low. Too many sounds in the watch |
| Undo | Revert. No rule depends on sound |

### Step 15 — Explorer bot, economy and balance

| | |
|---|---|
| Files | `src/dev/autopilot.ts` (`explore` option, whitelist 197), `tests/economy.probe.test.ts` |
| Tests first | The default bot is unchanged on 100 seeds. The explorer finishes 100 floors without getting stuck |
| Accept | Offers per floor measured by the explorer: gold within ±10 % of the same bot on the old floors, relic choices not above 2.26, sigil choices not above 3.12 (2.69, and 0.43 for the lamp secret). If not, lower in this order: the purse of The Kept, the prize of the Voice, the prize of the lamp secret |
| Verify | `npm run probe:economy` before and after, both tables kept in the results document |
| Risk | Medium. The bot takes everything, people do not. It gives the ceiling, not the average |
| Undo | Restore the weights and prizes. All are in two data files |

### Step 16 — Chronicles and the playtest recorder ⚠

Section 4 says what is sent. Two halves of a day: (a) Chronicles, (b) recorder.

| | |
|---|---|
| Files (a) | `src/app/runTracker.ts`, `src/meta/progression.ts` (`RunFacts` 88), `src/save/save.ts` (`ChroniclesSave`, `sanitizeChronicles`), `src/narrative/types.ts`, `progress.ts`, the Forest and Orin chapters, `src/ui/chronicles/pages.ts` (`conditionText`), `src/ui/i18n.ts` |
| Files (b) | `src/playtest/schema.ts`, `recorder.ts`, `worldProbe.ts`, `exporter.ts`, `metrics.ts`. No new call in `main.ts` |
| Tests first (a) | In `chronicles`: a discovery opens its own page and nothing else (R7); it changes no stat, price or reward (R10); unknown ids are dropped on load; a save without the field loads with an empty list; the lamp secret does not open the Springhead |
| Tests first (b) | In `playtest-world`: one entry per choice; a fork records what was entered first; a Forest shrine is recorded as an offer, as today's shrine is. In `playtest-export`: an old file still opens, and "not recorded" is not shown as "none chosen" |
| Accept | One save migration, not two (§4). The game plays the same with the recorder on and off |
| Verify | `chronicles`, `meta`, `run-setup`, all `playtest-*`, `node e2e/chronicles.mjs --flow journey` |
| Risk | High for conflicts, low for the game. Start only when both pieces of work are committed |
| Undo | Revert each half alone. **After a release, keep the save field** and stop filling it |

### Step 17 — Switch on, prove, document ⚠

| | |
|---|---|
| Files | `src/data/exploration.ts` (`EXPLORE_DEFAULT = true`), `tests/room-shapes.test.ts` and `tests/catacomb-shapes.test.ts` (`explore: false` where they compare with the old Forest; a new digest with date and reason), `e2e/smoke.mjs` (one fork, one gate, one event), `e2e/renderstats.mjs` (a scene per special room), `docs/GDD.md`, results in this folder |
| Tests first | The new digest, and the list of tests that build Forest floors with defaults (`props`, `echo`, `forest`, `composition`, `landmarks`, `perf.bench`, `chunk-culler`, `helpers`). Each one that fails is explained before it is changed |
| Accept | §1, points 1 to 6. The old Forest digest still passes with `explore: false` |
| Verify | `npm run typecheck`, `npm test`, `npm run bench`, `npm run probe:alloc`, `npm run e2e`, `node e2e/soak.mjs`, `renderstats.mjs --check` for all biomes, `biome-capture.mjs` and `arena-capture.mjs` (the boss arena must not change), captures of every new room on Low and High |
| Risk | Medium. Tests that depend on the exact Forest of one seed, such as 8919. Move those to `explore: false`, do not loosen them |
| Undo | `EXPLORE_DEFAULT = false` returns the shipped Forest the same day |

## 4. What the slice feeds

### 4.1 The Chronicles

| What happens in the run | How it reaches the codex | New code |
|---|---|---|
| The breakable wall is found, helped by *A Lamp for the Road* and the clearer hint | `secretRevealed` → `secrets` → the Forest's Springhead page | None: it `exists` |
| The Unfinished Wall is met | `creaturesMet` → `creatures`. Shown once the Forest's `creatures` list names it, with a note in both languages and a picture | A row in the chapter |
| The Register is read, a watch is held, the third traveler is freed, an event is answered, the lamp secret is finished | New: `discoveries`, with the ids of `CONTENT_MATRIX.md` §2.7 | Below |

The new route, one fact at a time:

1. `RunTracker` hears `eventResolved` and `featureChanged` and keeps a set of ids.
2. `RunFacts.discoveries?: readonly string[]`, optional like `creaturesMet`.
3. `noteRun` adds them to `profile.chronicles.discoveries`.
4. `Unlock` gains `{ kind: 'discovery'; id: string }`; `unlockMet` and `conditionText` each gain a case. The condition reads as a hint, never as a solution.
5. `sanitizeChronicles` keeps only ids that the exploration and event tables know.

**The save.** `SAVE_VERSION` is 5 in the working tree (`src/save/save.ts` 14) and not committed. The field needs no migration step if it joins version 5 before release: a missing list already loads as an empty one. If version 5 is released first, this becomes version 6.

**Two pages are enough for the slice**, and only if the owner wants them (§6):

| Page | Opens with | Chapter |
|---|---|---|
| The names on the hooks | `special.forest.register` | Forest |
| The lamp that never dimmed | `secret.forest.lamp` | Orin |

Each needs text in English and Portuguese and its own picture from `e2e/chronicle-art.mjs`: the chapter tests refuse a page without them. All other ids are only saved. A page written later opens at once for players who already earned it.

The codex never pays (R10). It is not a reason to pick a room, only a memory of it.

### 4.2 The playtest recorder

The recorder is built and tested but not wired into the game (`docs/playtest/INTEGRATION.md`). Apply its patch before step 16.

| Recorded | From | Answers |
|---|---|---|
| `rooms[].special` | `room.special` in `syncRoom` | Which special rooms are entered, time and damage in them |
| `choices[]`: event id, option id, floor, room | `eventResolved` | Which options nobody takes |
| the same list: gate, `blood` or `fire` | `gateOpened` | Is one key always better |
| the same list: fork, `path` or `side` first, and whether both were visited | `roomEnter` with `floor.forks` | **Do people choose, or always take one way** |
| the same list: The Kept, cuts made; The Long Watch, lamps left | `featureChanged`, `challenge` | Is the risk read well |

What already works without a change: a choice of sigils or relics from a special room is an ordinary `sigilChoice` or `relicChoice`, so it is recorded as an offer. Health paid to roots or to the Voice is counted under `offering`, if it is sent as `playerHurt` without a `hit`, as the shrine does.

What breaks without a change: `worldProbe.ts` recognises a shrine by `it.kind === 'shrine'`. The Forest shrine becomes a `feature`, so it would drop out of the offers.

- Both fields are optional and `SCHEMA_VERSION` stays 1: files already collected still open. A missing list means "not recorded".
- The consent text already says that "what you choose" is recorded, so `CONSENT_VERSION` stays.
- Nothing runs per tick, and the simulation never knows about the recorder.

**Collect a round before step 17 if possible.** The recorder stores the game version, so the same questions can be compared on the old and the new Forest. After the switch, that comparison needs an old build.

Signals that ask for a change, as starting values for the owner to correct:

| Signal | Meaning |
|---|---|
| One side of the forks is entered first more than 80 % of the time | The fork is not a choice: move the gate's price |
| An option is taken in under 10 % of the visits | Its price or its text is wrong |
| Fewer than one in four enter The Kept's second cut | The risk looks worse than it is |
| Most watches end with 0 lamps | Too hard: slow the loss of light before touching the enemies |

With few players these are hints, not proof. `docs/playtest/PROTOCOLO.md` asks for 10 to 20 people and says what so few can and cannot show.

## 5. Risks of the slice as a whole

| Risk | Sign | Answer |
|---|---|---|
| Chronicles and playtest are not committed yet | Conflicts in `main.ts`, `save.ts`, `runTracker.ts` | Steps 2 to 4 and 6 touch none of them. Step 16 waits |
| The rooms are correct and not interesting | The stop after step 6; later, the signals of §4.2 | Change prices and weights before adding rooms |
| More rooms to visit, longer runs | Run length from the recorder | No room is added, but more are worth entering. Decide with data |
| The slice grows | A step takes more than its day | Cut in this order: The Unfinished Wall, the lamp secret, the event of the Stone. Forks, gates and The Kept are the core |
| "It works on mobile" is read as "playable on a phone" | | The game has no touch controls in combat. The slice keeps the draw budget and screen sizes only |

## 6. What the owner must decide

| # | Decision | Recommended | Needed before |
|---|---|---|---|
| 1 | Every Forest seed gives a new floor, and later Traversal floors roll other loot | Yes: unavoidable for forks | Step 2 |
| 2 | A direct route may meet as few as 3 fights before the boss (4 today) | Yes | Step 2 |
| 3 | The shrine closes when health is not above its price | Yes, in the Forest now, in the others with their own phase | Step 4 |
| 4 | Gate price: 10 % of max health, or fire and one more wave | Yes, then tune after people play | Step 6 |
| 5 | Map signs for neighbouring rooms in all six biomes, not only the Forest | Yes | Step 7 |
| 6 | Economy: gold about +4 % (+9 % at most), relic choices equal, sigil choices about +10 %, up to +28 % for who finishes the lamp secret | Yes, as a ceiling | Step 15 |
| 7 | `discoveries` joins save version 5 before that version is released | Yes | The release of the Chronicles |
| 8 | Two new codex pages, and who writes and approves their lore | Yes, both | Step 16 |
| 9 | A round of playtests on the old Forest, to compare | Yes, if people are available | Step 17 |
| 10 | Touch controls | A separate project | Not needed for the slice |

## 7. State on 2026-12-25

The owner accepted decisions 1 to 4 of §6 by starting the slice. The work stops here, at "First playable moment" (§2).

| Step | State | Evidence |
|---|---|---|
| 1 Tables, switch | Built | `tests/explore-data.test.ts` |
| 2 Forks | Built | `tests/explore-floors.test.ts`; with the switch off, 250 floors of each of the six biomes are identical to those of `570945b` |
| 3 Dressing | **Partial**: events are drawn for event rooms. The four layouts and their slots are not built | The same file |
| 4 Event engine | Built | `tests/explore-events.test.ts` |
| 5 Event screen | Built | `tests/explore-ui.test.ts`; `e2e/explore.mjs` with the keyboard, in English and Portuguese. Not run: a gamepad, the event screen at 150 % in `uimatrix.mjs` |
| 6 Root gate | Built | `tests/event-places.test.ts`; the default bot ends 100 of 100 Forest floors with the switch on, as with it off, without opening a gate |
| 7 to 17 | Not started | |

**Different from the plan, with the reason:**

- `dressRooms` waits for steps 8 to 11. A layout with no room to use it would be code without a purpose.
- The events `featureChanged` and `challenge` are not declared yet: nothing would send them.
- Models of the events and the gate, and the gate's sounds, came forward from steps 13 and 14. The owner should judge the idea on a finished look.
- The map shows gates, and every room once the lamp is hung. The signs of step 7 are still to come.
- A path of five fights gets one fork, not two, when two would share a room.
- The rarity an event promises is lowered to what the player has unlocked, and the screen says the lowered one. In a new profile *Leave a sigil* therefore takes only common sigils.
- `VITE_EXPLORE=1` turns the switch on for a whole build.

**Not verified:** whether choosing a way is interesting. No probe can tell. Also sound by ear, a gamepad, real hardware.
