# The Chronicles of KAIZZESCAPE — Feature Spec

> **All twelve chapters are built** (six worlds, six heroes); the owner approved the prototype on 2026-12-24.
> Written before the code. Pillars: *every run different, every run meaningful* and *premium spectacle with clarity*. Scope of the prototype: the codex itself, **the Forgotten Forest** and **Orin**. The other five worlds and five heroes followed under the same rules.
> Why Orin: defeating Thornveil unlocks Orin, so the two chapters meet and the hero reveal is exercised by a real unlock.

## 1. Problem

The portals open onto places the player knows nothing about, and a new hero arrives as a line in the results screen.

## 2. Player experience

**A world, the first time.** Walk to an open portal and press Interact. The portal flares (0.42 s), the Hearth dims, the codex rises and opens. The world behind the open book holds still. Six spreads: discovery, past, corruption, inhabitants, guardian, omen. The last one belongs to the boss. *Begin the expedition* closes the book, its last picture fills the screen, and the picture gives way to the real floor.

**Later visits.** The portal shows today's panel (state, best time, starting kit) with a button to read the chronicle again. Reading is never required twice.

**A hero, on unlock.** On the next return to the Hearth (or at once, when bought in the Hall) the codex interrupts with the hero's figure, name and title, then opens the chapter. Skipping keeps everything.

**The lectern.** A new station in the Hearth opens the codex: *Worlds* and *Weavers*, each chapter with its pages found, new pages marked, and sealed pages that say what opens them.

## 3. Rules

| # | Rule |
|---|---|
| R1 | A chapter's id is the biome or hero id. The expedition started from a chapter uses that same id |
| R2 | A biome without a chapter keeps today's flow. The codex lists only chapters that exist. Every world and hero has one today; the Traversal has none |
| R3 | An open portal whose chapter was never finished, skipped or started from opens the book. After that it opens the panel. A newcomer's very first portal (no journey yet, nothing read) shows only the story's first page and does not count as read, so the whole chapter opens on the next visit (NAR-3) |
| R4 | Closing the book from a portal returns to the Hearth and starts nothing |
| R5 | *Skip* starts the expedition at once |
| R6 | Any input during a page turn, the opening or the reveal finishes it at once. No animation blocks an action |
| R7 | Extra pages open from facts in the profile, never from a separate counter that can drift. The rule is pure: profile in, pages out |
| R8 | Every sealed page names its condition. A locked hero shows a silhouette and the unlock condition, never the name's story, title or picture |
| R9 | The hero reveal reads `unlockedCharacters`. It never grants or withholds a hero |
| R10 | Nothing in the codex changes a stat, a reward, a cost or a run |
| R11 | Pictures load only for the page on screen and the next one, and leave the page with it |
| R12 | "Reduce flashing" and the system's reduced motion replace turns and flares by short fades. Low quality drops the dust |

## 4. Extra pages

Each world: one page for a secret room found and one for its boss defeated (the Prison Heart has no secret rooms, so a relic opens its second page), then its creature records and, in the five worlds with rooms, *Left Along the Way*: the five traces of that world (`docs/world-interaction/NARRATIVE_DISCOVERIES.md`), each in full once found and as a hint before. Each hero: four pages. Conditions use only facts the save already keeps.

| Chapter | Page | Opens when | Reason in the story |
|---|---|---|---|
| Forest | The springhead | A secret room of the Forest was found | You stood where Osmery drew its water |
| Forest | What the heart kept | Thornveil was defeated | The cage was opened |
| Forest | Creature records (8) | Each creature was met | You can only write down what you have seen |
| Orin | In the margins | 3 expeditions as Orin | Habits show after a few days on the road |
| Orin | Two hands | The Archivist was defeated | The Archivist's desk was finally unlocked |
| Orin | A needle with no north | The Void Compass was found | It points where Orin's star points |
| Orin | The star that was not there | The Void was cleared | From there it can be seen from behind |
| Catacombs | vigil, last_line | Secret room; Morvane | The Twins' vigil; the line the song lacked |
| Citadel | outside, relieved | Secret room; Lady Hemora | What the wall faces; the watch changes |
| Ruins | footprints, open_hands | Secret room; the Archivist | Filed under Weather; hands with nothing in them |
| Void | two_chairs, cuff, echo | Secret room; the Unraveler; your Echo | The chairs of its story; the one finished piece; who turned back |
| Prison Heart | lining, first_crown | The Sovereign; Hungering Crown found | What the empty mantle kept; the crown is not the first |
| Kaizz | habits, reflection, thimble, name | 3 expeditions; your Echo; Weaver's Thimble; the Heart cleared | The name comes back when the Heart opens |
| Brann | habits, tally, first_link, last_key | 3 expeditions; Morvane; Debtor's Chain; the Heart cleared | The cell marked empty is in Morvane's Catacombs |
| Vessa | ledger, returned, bowl, sixty | 3 expeditions; Lady Hemora; Crimson Grail; 8 expeditions | The coat goes back to who lent it |
| Sefa | habits, goat, level, tower | 3 expeditions; Phase Anklet; the Void cleared; the Ruins cleared | In the Void everybody floats |
| Ilunë | knots, exercise, likeness, voice | 3 expeditions; the Archivist; Loomkeeper's Seal; 8 expeditions | The loose page was a class exercise |

Names in this table are page ids; the titles are in each chapter's text files.

## 5. Data and code

| Part | Where |
|---|---|
| Types, page and unlock rules | `src/narrative/types.ts`, `src/narrative/progress.ts` (pure, no DOM) |
| Chapters | `src/narrative/chapters/<id>/chapter.ts` (structure) with `text.en.ts` and `text.pt.ts`; `src/narrative/chapters/index.ts` is the registry |
| Book, page turn, codex index, hero reveal | `src/ui/chronicles/*.ts`, one component for every chapter |
| Portal ceremony and transition | `src/app/main.ts` and `src/ui/chronicles/passage.ts` |
| Pictures | `public/chronicles/<chapter>/*.webp`, made by `e2e/chronicle-art.mjs` from the game's own models |
| Save | `profile.chronicles`, version 5 |

A new chapter is a folder and one line in the registry.

**Save v5.** `chronicles: { read, seen, heroesRevealed, bosses, creatures, traces, secrets, heroRuns }`: ids and counts only (a trace also keeps the answer given to an echo, or that its own hero found it; saves without the list read as none found). Migration from v4: heroes already unlocked count as revealed (no backlog of reveals); bosses come from cleared biomes and boss achievements; expeditions per hero from the kept history; creatures and secrets start empty, because an old save cannot prove them.

## 6. Pictures

Made from the game's own creatures, heroes and scenery, lit and framed for each page, then drawn as ink and wash on parchment by a shader in the project. No outside image, no generated art. Each page has its own composition. Two files: the plate, and a small layer with only its lights, so lamps and hearts can breathe on the page.

## 7. Acceptance criteria

1. Every biome with a portal is covered by a test: chapter or today's flow, never a dead button.
2. Every world: six spreads, each with its own picture, at most 80 words in either language.
3. The boss spread shows name, title, picture and biome emblem, and mentions no attack or weakness that is not in §3 of the audit.
4. Next, previous, skip, close and begin work with keyboard, mouse, gamepad and touch.
5. The expedition that starts is the portal's biome, with the same hero and kit as without the book.
6. Closing the book from a portal leaves the profile and the Hearth as they were.
7. A v4 save loads with everything kept; a v5 save round-trips; unknown ids are dropped.
8. The reveal shows for a hero unlocked by a boss and by Echoes, once, and can be skipped.
9. A hero's chapter shows the trait text and numbers from the game's data, not a copy.
10. No text is cut or covered at 1280×720, 1920×1080, 21:9, a phone in both orientations, 150 % interface scale, in both languages.
11. Text contrast at least 4.5:1. No flash above 3 Hz.
12. No screen without a picture of what is happening for longer than the floor takes to build.
13. Opening and closing the book 20 times leaves no element, listener or animation behind.

## 8. Risks

| Risk | Answer |
|---|---|
| The book delays players who want to fight | First visit only, skip on every page, instant inputs |
| Pictures look like screenshots | Ink shader, own light and framing per page; reviewed on a sheet before use |
| New canon the owner dislikes | One world and one hero first; new facts are marked [new] in the lore bible and each lives in one text file per language |
| The download grows | 19 MB of pictures, loaded one page at a time (R11). Each is held under 260 KB by a test |
