# Feature spec: the Weavers' Hearth (hub), 3D hero select and biome seams

**Pillars**
- 3 · Every run different, every run meaningful: a home that grows, biomes unlocked in order, permanent purchases.
- 5 · Fair and respectful: one earned currency, exact prices, no randomness or timers.
- 4 · Premium spectacle: heroes on stage in 3D, a living hub.

**Milestone:** M3 content expansion. It changes the run structure, so it lands before the M2 demo build is cut.

**Source**
- The owner asked for:
  - a start screen to pick a hero, with the others locked;
  - heroes in 3D with their stats;
  - a place with a shop and a blacksmith in his cabin;
  - a return to that place after each map, with portals to the next biomes;
  - only the first biome open at the start, each clear opening the next, harder one.
- The brief is `docs/prompts/HUB_AND_CHARACTER_SELECT_PROMPT.md`. This spec closes its decisions D1–D10 with the recommended defaults, plus D11–D14 found in the audit.

## 1. Problem (audit of commit 0dfce9a + Phase 8 working tree)

- **Fixed run.** A run is the fixed six-floor `RUN_PLAN` (`data/runPlan.ts`), started from the main menu. There is no place between runs: Echoes are spent in menus (`SanctumScreen`).
- **All biomes reachable at once.** Nothing marks progress through the world: a first run already reaches every biome.
- **Flat character select.** `CharacterSelect` (`ui/menus.ts`) is a column of DOM cards over one backdrop hero:
  - locked heroes differ only by a lock line;
  - the stats are plain numbers with no comparison.
- **Facts the design relies on:**
  - **Enemy scaling.** It lives in `RunState.floorHpMul / floorDamageMul / floorGoldMul` and the loot depth (`run.ts`), plus the chest weights (`rooms.ts`). All of it reads `floorIndex`.
  - **Interactables.** Interactables with prompts (`RoomDirector.updateInteraction`, `Hud.promptText`) and the `interact` event already drive modal screens (Fusion Loom, shrine).
  - **Session lifecycle.** The menu backdrop is a demo `World` session. `beginSession / detachSession` give a leak-free view lifecycle (KZS-043, KZS-044).
  - **Run start options.** `RunState` takes `startGold` and a `plan`; `fusionCatalysts` and choice interactables exist.
  - **E2E dependencies.** The flow is clicked through `#btn-new-run` and `#btn-start-run` by `e2e/smoke.mjs`, `e2e/capture.mjs` and `e2e/uimatrix.mjs`. `__kzs.startRun(id)` starts a run directly for the capture tools.

## 2. Decisions

| # | Decision | Choice | Why |
|---|---|---|---|
| D1 | What an expedition is | **One biome floor.** The existing per-biome generation: rooms, elites, shop, secret, boss. Taking the exit portal after the boss is a **clear**; death or abandoning is a **defeat**. Both end on the results screen and then the Hearth. | It matches "quando acabasse o mapa" and reuses the tested floor generation unchanged. |
| D2 | What persists | Echoes, heroes, Constellation, Hearth upgrades, cleared biomes, best times, collection and achievements. The build (Loom, bag, relics, gold) is per expedition. | Roguelike contract; the meta adds options more than power (economy skill). |
| D3 | Today's continuous run | **Kept** as **the Traversal**: a seventh seam in the plaza, open once the Prison Heart is cleared, playing `RUN_PLAN` exactly as today. | Nothing is removed. It becomes the endgame mode. |
| D4 | Difficulty | Each biome has a **tier**: its index in `RUN_PLAN` (Forest 0 … Heart 5). `RunState` scales by `difficultyIndex = floorPlan.tier ?? floorIndex`, so tier *k* has exactly the numbers of floor *k + 1* today. The Traversal has no tier: **revised 2026-12-30** (docs/balance/MUDANCAS.md §3), it scales by `floorIndex + FLOORS.traversalTier` (2), because it only opens to heroes who have won everywhere. Bosses scale with the tier too since then. | Today's tuning stays valid; one rule, tested. |
| D4b | Catch-up kit | An expedition at tier *k* starts with the loot a run would have found on its first *k* floors. The start room holds `min(k, 3)` sigil choices and `⌊k / 2⌋` relic choices, and the run starts with `k × 40` gold. The Prison Heart, which has no rooms, adds one of each (`kit.noRooms`, 2026-12-30). Starting values are in `EXPEDITION` data and are tuned in H5 with autopilot sweeps (§6). | Without it, tier 1+ enemies meet a starter Loom: a difficulty spike, not a challenge. |
| D5 | The Prison Heart | Its seam opens when the Void is cleared. The expedition is the Heart floor (antechamber and throne) with the tier 5 kit. | The final boss stays final. |
| D6 | The Void rift (Your Echo) | Unchanged: `riftOpen` comes from the profile on every Void expedition and in the Traversal. | No feature removed. |
| D7 | Replays | Cleared seams stay open, marked **Cleared** with the best time. The **first clear** pays a bonus of `25 + 15 × tier` Echoes once; later clears pay the normal run Echoes plus `8 × tier` (`EXPEDITION.clearPerTier`), so the Forest is not the best farm. | Replays are worth playing without farming the bonus. |
| D8 | Constellation | **The Star Table**, a Hearth station, opens the existing `SanctumScreen` (Constellation tab). The main menu "Sanctum" and "Collection" items keep working. | No duplicated logic, nothing removed. |
| D9 | Changing hero | The 3D select lives in **the Hall of Weavers** station in the Hearth and returns to the Hearth. Echo unlocks are bought there. | No trip back to the menu. Revised 2026-12-15 by the owner (D14). |
| D10 | Currency | Echoes only. Boss materials are on the cut list. | One readable economy. |
| D11 | How the Hearth is built | A `World` on a new floor kind `'hub'`: biome `biome.hearth` (not in `RUN_PLAN`), an authored layout, no enemies, hazards, traps or doors. Movement, dash, camera, prompts and the view lifecycle are reused. Casting and strikes are off in the Hearth. | It reuses the controller, camera and interaction code players already know. Disabling casting keeps the hub calm and cheap. |
| D12 | How the 3D select is built | A presentation-only `HeroLineupView` (`render/heroLineup.ts`): six pedestals with hero rigs (`buildHero`), stage lights and the iso camera eased to the focused hero. It is shown when no session is active and disposed with `disposeRig` / `disposeTree` on leave. | No `World` is needed; the lifecycle follows KZS-043. |
| D13 | Names (original, lore-bound) | **The Weavers' Hearth** (PT *O Lar dos Tecelões*): a pocket of the Weave that Kaizz anchors between the prison's layers. Stations and characters: **Garrow Vane, the Threadsmith** (PT *o Ferreiro de Fios*), who hammers prison thread into gear; **Sel Marrow, the Echo Peddler** (PT *a Mercadora de Ecos*); **the Star Table**; **the Hall of Weavers**; **the Seams** (PT *Costuras*), cuts into each prison layer. | Coherent with GDD §2. No name, layout or character copies any other game's hub. |
| D14 | Start screen | **Revised 2026-12-15 by the owner:** no title gate. The menu options show at boot: **Play** (`#btn-new-run`), Sanctum, Collection, Settings, Quit. From H5, Play lands **in the Hearth** with the last hero played (`profile.lastCharacter`, else Kaizz); since H3b the menu backdrop is the Hearth itself, so the player sees its stations and seams at once. (Play's landing moved from H3 to H5 on 2026-12-17: until the seams start expeditions, a Play that lands in the Hearth would leave no way to start a run.) The 3D select moves to the Hall of Weavers (D9). In H2, before the Hearth exists, Play still opens the 3D select and `#btn-start-run` starts a Traversal run. **2026-12-31, owner's request S:** a profile's first launch shows the opening before the menu (`docs/opening/`); every later launch is as above. | Owner's request: "options at boot, Play drops into the hub". Keeps the E2E ids; the tests walk the new flow in the same commits. |

## 3. Flow

```
Boot → Menu (backdrop: the Hearth) ─Play→ Weavers' Hearth (last hero played)
                                            ▲         │  Hall of Weavers ⇄ 3D select
                                            │         │  Star Table → Constellation
                                            │         │  Threadsmith → Forge
                                            │         │  Peddler → Shop
                                            │         ▼  Seam (confirm)
          Results ──"Return to the Hearth"──┘    Expedition (one biome floor)
          (first clear: next seam opens) ◄────── clear / death / abandon
```

## 4. Content and rules (data, `src/data/hearth.ts`)

### 4.1 Seams

| Seam | Biome | Tier | Opens when | First-clear bonus |
|---|---|---|---|---|
| 1 | Forgotten Forest | 0 | always | 25 |
| 2 | Abyssal Catacombs | 1 | Forest cleared | 40 |
| 3 | Crimson Citadel | 2 | Catacombs cleared | 55 |
| 4 | Arcane Ruins | 3 | Citadel cleared | 70 |
| 5 | Void Dimension | 4 | Ruins cleared | 85 |
| 6 | Prison Heart | 5 | Void cleared | 100 |
| Traversal | full `RUN_PLAN` | per floor | Heart cleared | — |

**Seam states**, each with an icon, a text label and a color, never color alone:
- **Sealed:** shows the condition, for example "Clear the Forgotten Forest".
- **Open.**
- **New:** open and never entered; it has a stronger glow and a "New" label.
- **Cleared:** shows the best time.

### 4.2 The Forge (Garrow Vane): gear, capped vertical power

| Id | Name | Effect per level | Levels | Cost per level |
|---|---|---|---|---|
| `forge.thread_mail` | Thread Mail | damage taken ×0.91 | 1 | 190 |
| `forge.honed_needle` | Honed Needle | strike damage +6 | 2 | 35 / 120 |
| `forge.tempered_reservoir` | Tempered Reservoir | max mana +20 | 1 | 120 |
| `forge.loom_brace` | Loom Brace | Loom slots +1, up to 8 in total (no effect on Ilunë, and the screen says so) | 1 | 180 |

- **Total:** 645 Echoes.
- **Maxed vertical power:** damage taken ×0.91, strike +12, mana +20, one slot.
- **Few levels, each one felt (PRG-4, 2026-12-31):** the three stat upgrades had eight levels of 3 % to 9 %; they have four, none under 9 %. Same total price and same full power (damage taken 0.913 → 0.91). Save v7 converts: what was paid buys the joined levels it covers, every other Echo comes back, and the Hearth says so once.
- **The first visit can buy:** the first Needle level costs less than the smallest first victory pays (37 Echoes).
- **A purchase is told where it counts:** the first journey after it opens with one line per purchase, with this hero's value before and after (`takeNews`, `boughtText`), stars of the Constellation included. Told once.

### 4.3 The Peddler (Sel Marrow): expedition supplies, options over power

| Id | Name | Effect | Levels | Cost per level |
|---|---|---|---|---|
| `shop.purse` | Traveler's Purse | +25 starting gold | 3 | 20 / 40 / 60 |
| `shop.catalyst` | Spare Catalyst | start with 1 fusion catalyst | 1 | 90 |
| `shop.pathfinder` | Pathfinder's Choice | the start room offers one extra sigil choice | 1 | 70 |
| `shop.heirloom` | Heirloom Choice | the start room offers one extra relic choice | 1 | 150 |

**Total:** 430 Echoes.

### 4.4 Rules
- **Fairness and display:**
  - each purchase is deterministic and shows the exact before → after values;
  - nothing is random, timed or paid with money;
  - Kaizz with no purchase can still clear every tier.
- **Pacing:**
  - everything Echoes can buy costs **1,960**: Constellation 795, Forge 645, Peddler 430, heroes 90. The target is 25–40 expeditions;
  - **measured** (`npm run probe:economy`, 2026-12-22; the real rules, Kaizz, a bot that cannot die and walks the critical path): the six first clears pay 987 in 14 minutes, and 17 clears (43 minutes) pay for everything. A replay pays 87 in the Ruins and 91 in the Void;
  - **estimated** for a player who does not always clear: a lost expedition paid about 11 Echoes with a mortal bot, so clearing 50 % of attempts takes about 31 expeditions, 60 % about 27 and 35 % about 42. Real clear rates need a playtest.
- **When Echoes are paid:** a floor counts as cleared when its exit portal is taken. Leaving after that, or closing the game, keeps what was earned.
- **Expedition start:** each expedition's starting stats are base stats + Constellation + Forge modifiers + relics. The Peddler's supplies apply at expedition start, not to the Traversal.
  - **Exception:** the Purse and the Catalyst also apply to the Traversal, because they add options, not power.

## 5. Save (schema v2 → v3 → v4, `src/save/save.ts`)

**New profile fields:**
- `biomesCleared: string[]`;
- `biomeBest: Record<string, number>` (seconds);
- `seamsEntered: string[]`;
- `hearth: Record<string, number>` (upgrade id → level);
- `lastCharacter: string | null`.

**Migration from v2** (append-only, with a fixture test). Infer `biomesCleared` from what the player has already done, so **no one loses access to content they reached**:
1. Each boss achievement marks its biome cleared: `ach.warden_slain` → Forest, `ach.archivist_slain` → Ruins, `ach.sovereign_slain` → Heart.
2. Each `history` record with `floor = n` marks the first `n − 1` biomes of `RUN_PLAN` cleared, and all six when `victory` is true. The plan prefix has been stable since C1: biomes were only ever appended.
3. `wins > 0` marks every biome cleared.
4. Clearing is monotonic: if biome *k* is cleared, every biome before it is too.
5. Unknown ids are dropped; unknown upgrade ids and levels outside `[0, max]` are clamped or dropped on load, never thrown.

`biomeBest`, `seamsEntered` and `hearth` start empty. `seamsEntered` gets every cleared biome, so old saves do not show a wall of "New" seams.

**Migration v3 → v4.** Between H1 and H5 the game still played only Traversals, so a v3 save could earn progress without marking a biome cleared. v4 repeats the inference above and adds it to the clears already stored. History rows gain an optional `biome` (expeditions). A save that cannot be read is copied to `kaizzescape.profile.damaged` before a new profile starts, and a toast says so.

## 6. Delivery (one commit per step, gates green each time)

| Step | Content | Acceptance |
|---|---|---|
| **H0** | This spec; GDD §3, §10 and ROADMAP updated; "before" captures of the menu and select | Reviewed against the code. Before: `docs/visual/phase7/uimatrix-menu.jpg` and `uimatrix-chars.jpg` (Phase 7 build, 10 configurations each: one hero over a demo floor, DOM cards, a lock line on locked heroes). |
| **H1** | `data/hearth.ts`. `meta/hearth.ts` rules: `seamState`, `seamOpen`, `completeExpedition`, `buyUpgrade`, `hearthModifiers`, `expeditionPlan`, `expeditionKit`. `RunState.difficultyIndex`. Save v3 + migration. Tests. | Unit tests for: unlock order; nothing out of order; first-clear paid once; purchases with and without funds; caps; modifiers stacking; tier scaling equal to floor scaling; migration fixtures (fresh, mid-progress, finished); expedition determinism; rift condition unchanged. **Done:** `tests/hearth.test.ts` (18) and the save tests in `tests/meta.test.ts` (7, with v2 fixtures in `tests/fixtures/save/`); all gates green (see DEVELOPMENT_LOG). |
| **H2** | ~~Title state~~ (dropped by D14 revision); `HeroLineupView`; new select screen (pedestals, locked statues, stat bars, unlock progress, Echo purchase); i18n EN/PT; `#btn-new-run` / `#btn-start-run` kept | Gamepad/keyboard/mouse; reduced motion; uimatrix 0 failing; draw calls measured and within the preset ceiling; no leak over repeated open/close (soak). **Done:** `tests/hero-select.test.ts` (9) and `tests/input-nav.test.ts` (KZS-046); select draws low 67/180, medium 80/195, high 164/280, ultra 164/280; 12 open/close cycles: geometries 43–46 against a 46–48 idle backdrop, textures 17 and programs 44 flat; E2E 42/42 (keyboard, mouse, gamepad); `uimatrix --label h2` 100 screens, 0 failing; captures `docs/visual/h2/`. |
| **H3** | Menu backdrop becomes the Hearth (D14; Play's landing in the Hearth and the Hall's 3D select moved to H5). Floor kind `'hub'`; biome look `biome.hearth`; authored layout; props (cabin, forge, anvil, stall, Star Table, Hall, seams); Threadsmith and Peddler rigs with idle loops; hub interactables and prompts; casting off | Walkable, every station reachable, prompts readable; renderstats hub scene within ceilings on all presets; soak hub ↔ expedition without growth. **H3a done (simulation only):** floor kind `'hub'` from the authored `HEARTH_LAYOUT` (37×35 tiles, `src/data/hearth.ts`, read by `src/world/hub.ts`); 11 stations (`HEARTH_STATIONS`: forge, Peddler, Star Table, Hall, six seams and the Traversal) as reusable `'station'` interactables; no doors, waves, hazards or boss room (`bossRoom` −1); casting and strikes off in `World.update`, dash and Interact on; `tests/hub.test.ts` (10): authored and seed-independent, validates, every station reached on foot by the real controller with its prompt, stations ≥ 4 m apart (prompt radius 1.7 m), 60 s of input with each of the six heroes without a cast, strike, damage or victory. **H3b built, Partial until the owner's capture review:** `biome.hearth` look (`BIOME_LOOK`, `HEARTH_LOOK`, ring density 0.35 since the visual overhaul); `HearthView` (`src/render/hearthView.ts`): cabin, forge with hearth fire, anvil, stall, crates, Star Table, Hall arch and one seam veil per biome in the biome's accent, Garrow Vane (hammer cycle) and Sel Marrow (sway, swinging jars, offering gesture) with a warm actor rim, 13 draws in all; composition paths from the arrival to each station; prompts EN/PT naming each station and NPC; no Loom, map or combat HUD in the Hearth; pause offers "Return to the menu", and leaving counts no run; the menu backdrop is the Hearth, its camera looping around the plaza (`HEARTH_LOOK.backdrop`, still with reduced motion); debug entry `__kzs.startHearth` / `stage.hearth`. Evidence: `tests/hub.test.ts` (20) and `tests/hearth-view.test.ts` (14); E2E 65/65 with a Hearth flow (10 checks: menu backdrop, HUD, no cast, no Loom or map, forge prompt, return to the menu); renderstats Hearth scenes Low 24–33/180, Medium 37–46/195, High and Ultra 48–57/280 draws; soak with the Hearth before each of 3 runs: geometries and textures flat, 6 programs compiled per Hearth entry (cap 8); captures `docs/visual/h3/`. Numbers: PERFORMANCE_REPORT §7.27. **Since the visual overhaul** the seams are gates with their own lights and the furniture is resculpted: `docs/visual-overhaul/HUB_REDESIGN.md`. **Open:** the owner's review of the NPCs and props (risk below). |
| **H4** | Forge and Peddler screens (shared widgets and tokens); economy simulation script with its output in this spec | Exact before → after values; caps; saved immediately; pacing reported. **Done:** `src/ui/hearthScreens.ts` (one card grid for both keepers, values for the current hero), `upgradePreview` in `src/meta/hearth.ts`; `tests/run-setup.test.ts`; pacing in §4.4. |
| **H5** | Play lands in the Hearth and the Hall of Weavers opens the 3D select (D9, D14; moved from H3); seam confirm → expedition; results → Hearth; first-clear unlock moment; Traversal seam; pause "Abandon"; autopilot tier sweep to tune D4b; new E2E path | E2E: menu → Play → Hearth → Forest seam → clear (debug) → Hearth with the Catacombs seam open → reload → kept. **Done, except the tier sweep:** `src/meta/runSetup.ts` starts and settles every run; `src/app/main.ts` wires the stations; `e2e/smoke.mjs --only expedition` (12 checks) walks that path plus the Forge, the Star Table and closing the page mid-run; `uimatrix --label h45`: 42 screens at the three tightest settings (1280×800, PT-BR, PT-BR at 150 %), 0 failing. **Open:** D4b tuning. The autopilot does not change its Loom or spend gold, so its win rates (mortal bot, 72 runs per tier: Forest 18, Catacombs 0, Citadel 10, Ruins 67, Void 65, Heart 59) say more about the bot than about the kit. Tuning waits for a playtest. |
| **H6** | Audio (menu, Hearth ambience, forge, seam hums, purchase and unlock stingers); VFX (forge sparks, seam veils); grayscale and CVD review | All within 3 Hz, honoring "Reduce flashing" and "Reduce motion". |
| **H7** | Full gates; preset sheets; docs (ART_BIBLE, DEVELOPMENT_LOG, BUG_TRACKER, PERFORMANCE_REPORT, ASSET_LICENSES) | §8 all checked. |

## 6b. Seeds (PRG-2, first half)

**Goal.** A player who liked a floor, or heard about one, plays that floor again. Pillar: every run different, every run
meaningful. The other half of PRG-2 (levels, "Votos") waits for the owner.

1. A **cleared** seam (and the Traversal once won) offers **Use a seed**. An open one does not, so nobody beats a guardian
   for the first time in a run that does not count.
2. A seed is the number on the results screen, 0 to 4294967295. It is typed, pasted, or pressed on ten buttons that a pad
   and a mouse reach; the last seeds played there are one press away.
3. The same seed rebuilds the same floor: rooms, walls, foes and where they stand. Offers also follow the seed, but choose
   from what the profile has unlocked, so two players may see different cards.
4. **A seeded run pays nothing**: no Echoes, gear, achievements, records, codex pages, unlocks or history. Repeating one
   known floor would otherwise be an endless purse. The screen says so before it starts and again on the results.
5. It can be left and continued like any journey, and still pays nothing. "Go again" repeats the seed.
6. The playtest recorder does not count it: it is not a sample of the game's difficulty.

Acceptance: `tests/seeds.test.ts`; keyboard and gamepad reach every control; EN and PT.

## 7. Out of scope (this spec)
- Boss materials as a second currency.
- Heat or ascension levels.
- NPC dialogue trees.
- Cosmetics.
- Daily seeds.
- Steam achievements for seams: the local achievement set may get them later. No Steam calls are made without the owner's credentials.

**Cut list if late, in this order:**
1. Seam "New" glow animation (keep the label).
2. Peddler idle animation (keep the pose).
3. Traversal seam visuals (keep the seam with a plain veil).

## 8. Acceptance criteria (whole feature)
- [ ] Fresh save: menu → Play → Hearth with Kaizz and only the Forest seam open; the Hall of Weavers shows only Kaizz open, Brann and Vessa with Echo costs, Orin, Sefa and Ilunë with their boss conditions.
- [ ] Stats on the select come from `CharacterDef` and match the stats in game (test), with numbers next to the bars.
- [x] Each first clear opens the next seam, in order, up to the Heart and then the Traversal. Progress survives a reload.
- [x] A portal of tier *k* plays like the Traversal's floor of the same tier (test). The catch-up kit is in data and measured (docs/balance).
- [x] A v2 save migrates without losing reached content (fixture tests).
- [x] Forge and Peddler: exact values, caps, no randomness, no paid currency, saved on purchase.
- [ ] Nothing removed: Traversal = today's run; rift, Fusion Loom, Constellation, Collection and QA hooks all work.
- [ ] Mouse, keyboard and gamepad complete; WCAG AA; nothing by color alone; ≤ 3 Hz; legible at 1280×800.
- [ ] Draw-call ceilings met for the select and the Hearth on every preset; soak clean; FPS on real hardware marked "not measured".
- [ ] No external asset; no recognizable element of another game.

## 9. Risks
| Risk | Mitigation |
|---|---|
| Sim code assumes a boss room (`bossRoom` index, victory paths) | `'hub'` branches in `validateFloor` and `RoomDirector`, plus a test that ticks a hub `World` for 60 s with input and asserts no throw, no damage, no victory. **Done in H3a** (`tests/hub.test.ts`, every hero). |
| Catch-up kit too strong or too weak | Autopilot sweep per tier (clear rate, time, damage taken) against today's floor *k + 1*; numbers live in data. |
| NPC and prop art below final quality | The ART_BIBLE silhouette rules and a capture review before H3 is committed; the step stays **Partial** until it passes. **H3b:** the internal review fixed two faults (a ring of pillars that hid the arrival, and Garrow's shirt sinking into the floor in grayscale) and added the NPC value rule with a test (ART_BIBLE §6.5); the owner's review of `docs/visual/h3/` is pending, so H3 stays Partial. |
| The E2E flow changes | Ids kept; tests updated in the same commit; `__kzs.startRun` keeps starting a Traversal directly for the capture tools. |
| A ninth Loom slot overflows the Loom UI | Slots capped at 8 in data, with a test. |
