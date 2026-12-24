# The Chronicles — Narrative Audit

> Phase 1. Read from the repository at `44aaee0` plus the fair-combat change. It lists what the game says and does today, so that the Chronicles add to it and never contradict it.

## 1. Where the story lives today

| Source | What it holds | Shown to the player |
|---|---|---|
| `src/data/biomes.ts` `lore` | One line per biome | No. No screen reads it |
| `src/data/characters.ts` `lore`, `title`, `traitText` | One line, a title and one trait per hero | Hero select |
| `src/data/enemies.ts` | Names only, no descriptions | Boss bar, boss card, results |
| `src/data/contentText.ts` | Portuguese names, hero lines, trait texts | Yes |
| `src/ui/i18n.ts` | Two lines for the Hearth's people, one for the Traversal, the tagline | Yes |
| `docs/GDD.md` §2 | The premise | Document |
| `docs/characters/CHARACTER_LORE.md` | Hero backstories, a proposal with lines marked "new canon" and "open" | Document |
| `docs/visual-overhaul/BIOME_REDESIGN.md`, `CREATURE_REDESIGN.md`, `docs/world/BIOME_IDENTITY.md` | What each place and creature is, as built in the models | Document |

**Finding.** The world is much richer in its models and documents than in anything a player can read.

## 2. Biomes

Six floors in the run plan, each with a portal in the Hearth, plus the Traversal portal (all six in one run). The Hearth is the hub.

| # | Biome | What the game says or builds | Hazard | Boss (name on the bar) |
|---|---|---|---|---|
| 1 | The Forgotten Forest | Remembers every traveler it swallowed; its trees grow from the bones of the first prison wardens. A shrine-city stood around a first tree, now a stump turned to stone | Thornbramble | Thornveil, the Rootbound Warden |
| 2 | The Abyssal Catacombs | Ossuaries of the Sundered Choir, buried standing and facing the altar; then the water rose. The bells still answer | Black Water | Morvane, the Drowned Bellringer. Secret room: the Wax Twins, Ember and Tallow |
| 3 | The Crimson Citadel | The Blood Regents bargained their veins for an eternal watch. Nobody is left inside the armor | Bloodfont | Lady Hemora, the Crimson Castellan |
| 4 | The Arcane Ruins | Academies where the first Weavers learned to write reality, and where they were caged. What broke never finished falling | Unstable Glyph | The Archivist of a Thousand Hands |
| 5 | The Void Dimension | The space between spells, where torn things drift | Null Rift | The Unraveler. Rift, after one victory over the Sovereign: Your Echo |
| 6 | The Prison Heart | A loom that was never finished, wound around an empty throne. Boss only | Fraying Threads | The Hollow Sovereign (a Crown and a Mantle, nobody between them) |

## 3. Bosses: what the fights really do

Chapters may only refer to these.

| Boss | Attacks and phases | Weak point |
|---|---|---|
| Thornveil | Root walls, thorn spiral, vine sweep, claws; phase 3 tears its roots free and leaves thorns | The heart in the rib cage, open only while it casts |
| Morvane | Bell tolls in rings with gaps, clapper swing, flood of half the arena; phase 3 echoes earlier strikes | The clapper |
| Wax Twins | Fire jets, wax walls, puddles | The wicks; both must be put out within 5 s |
| Hemora | Duel lunges, the cape becomes three hounds, blood maze | The gem in her breastplate; ice stiffens the cape |
| The Archivist | Reads three grimoires, copies the player's most used delivery, shelves that walk | The glowing grimoire: enough damage interrupts the read |
| The Unraveler | Cuts that open the floor, splits the arena, cuts one Loom slot for a time | The pin of the shears |
| Hollow Sovereign | Crown and Mantle, reels projectiles to the throne, a hand of threads | The Crown, only while the Mantle is open |
| Your Echo | The player's own Loom, the previous Loom, the player's dash | Its hesitation |

## 4. Heroes

| Hero | Unlock | Trait (real rule) | Existing line |
|---|---|---|---|
| Kaizz, the Last Weaver | From the start | Threads left by hits shorten the next recharge | Last apprentice of the Loomkeepers; cracked Loom, stolen name |
| Brann, the Repentant Jailer | 30 Echoes | A dash binds up to 3 foes, who share damage | Kept the prison's keys; chains he forged himself; the lantern of his rounds |
| Vessa, the Bloodbinder | 60 Echoes | Pays missing mana with health; Blood reactions heal | Heretic of the Citadel |
| Orin, the Starwright | Defeat Thornveil | Waiting aligns up to 3 stars; the next cast spends them | Archivist of the Ruins who reads spells as constellations |
| Sefa, the Inverted Anchor | Defeat the Archivist | A dash turns nearby enemy projectiles into her own | Monk of the Ruins who fell upward |
| Ilunë, the First Weaver | Defeat the Hollow Sovereign | The first two casts of a room fuse | Wove the prison; faceless, four hands |

Pronouns already decided: Brann "he", Sefa and Ilunë "she"; Kaizz, Vessa and Orin are written without pronouns.

## 5. Systems the Chronicles plug into

| Need | What exists | Decision |
|---|---|---|
| Portal | `HEARTH_STATIONS` (kind `seam`) → `App.onStation` → `SeamScreen` → `App.enterSeam` → `startExpedition` | Keep. The chronicle opens between the portal and `enterSeam`, with the same target |
| Which biome is entered | The station's `target`, a biome id | The chapter id is that id, so a chapter cannot lead elsewhere |
| Sealed portals | `seamState` | Unchanged: a sealed portal never opens a chapter |
| Screens | `ScreenStack`: one focus model for keyboard, gamepad and mouse | The book is a screen |
| Save | `src/save/save.ts` v4 with migrations, checksum, backup | One new field and migration v4 → v5 |
| Run facts | `RunTracker` → `settleRun` | Add creatures met and secret rooms by biome |
| Hero unlocks | `applyRun` (achievements) and the Hall (Echoes) | Unchanged. The presentation reads the profile afterwards |
| Pictures | In-project painting tools, `public/keyart` | New plates, made in the project from the game's own models |
| Sound | Procedural `AudioEngine` with music, effects and interface volumes | New cues and one quiet music state |
| Reduced motion and flashing | `prefers-reduced-motion`, the "Reduce flashing" setting | Both honored |

There is no loading screen today: a floor is built in one step, during which the last frame stays on screen.

## 6. Contradictions and gaps

| # | Finding | Resolution |
|---|---|---|
| 1 | `biomes.ts` says the Sovereign waits in the Void; the game puts him in the Prison Heart | The Heart hangs inside the Void. Both stay true |
| 2 | The GDD says the Sovereign folded reality; Ilunë "wove the prison" | She wove a shelter, he folded it inside out (already proposed in `CHARACTER_LORE.md`) |
| 3 | Trees "grow from the bones of the first wardens", yet Thornveil, a Warden, is alive | The first wardens were many. Thornveil is the one who did not finish dying |
| 4 | Design documents call Morvane "she"; the Portuguese name is masculine | Chronicles write Morvane without pronouns. The owner may decide |
| 5 | Portuguese gives Orin and Kaizz masculine titles; English uses no pronouns | Titles stay. New text avoids pronouns in both languages |
| 6 | Nothing says why a Warden is there again on the next expedition | Answered in the bible (§3, rule 4) |
| 7 | The profile does not store which bosses or creatures were met, nor expeditions per hero | Stored from save v5 on. Old saves infer what they can prove |

## 7. What will not be touched

Balance, unlock conditions, portal order, difficulty, generation, existing names and lines.
