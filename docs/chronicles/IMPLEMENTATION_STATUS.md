# The Chronicles — Implementation Status

As of 2026-12-24. All six worlds and six heroes. Test evidence is in `QA_REPORT.md`; rules are in `CHRONICLES_SPEC.md`.

| Item | State | Where |
|---|---|---|
| Narrative audit and lore bible | Done | `NARRATIVE_AUDIT.md`, `LORE_BIBLE.md` |
| Forest chapter: 6 pages, 2 extra pages, 8 creature records, English and Portuguese | Implemented, tested, seen on screen | `src/narrative/chapters/forgotten_forest/` |
| Five more worlds: 30 story pages, 11 extra pages, 16 creature records, English and Portuguese | Implemented, tested, seen on screen | `abyssal_catacombs/`, `crimson_citadel/`, `arcane_ruins/`, `void_dimension/`, `prison_heart/` |
| Five more heroes: 20 story pages, 20 extra pages, English and Portuguese | Implemented, tested, seen on screen | `kaizz/`, `brann/`, `vessa/`, `sefa/`, `ilune/` |
| Orin's chapter: 4 pages, 4 extra pages, trait and numbers read from the game's data | Implemented, tested, seen on screen | `src/narrative/chapters/orin/` |
| The book: opening, page turn, boss page, skip, close, last page | Implemented, tested, seen on screen | `src/ui/chronicles/book.ts`, `pages.ts`, `ornaments.ts`, `plates.ts` |
| Portal opens the book on the first visit; panel with a button back to it afterwards | Implemented, tested | `src/app/main.ts`, `src/ui/hearthScreens.ts` |
| Passage from the last picture to the real floor | Implemented, tested, seen on screen | `src/ui/chronicles/passage.ts` |
| Hero reveal after an unlock; Kaizz, who is there from the start, has a chapter and no reveal | Implemented, tested, seen on screen | `src/ui/chronicles/reveal.ts` |
| Lectern in the Hearth and the codex index (Worlds, Weavers) | Implemented, tested, seen on screen | `src/ui/chronicles/codex.ts`, `src/data/hearth.ts`, `src/render/kits/hearthStations.ts` |
| Discoveries kept in the save (version 5, migration from 4) | Implemented, tested | `src/save/save.ts`, `src/narrative/progress.ts`, `src/app/runTracker.ts` |
| Sounds of the book and reading music per chapter | Implemented; **nobody has listened to it** | `src/audio/audio.ts` |
| Pictures | Implemented, seen on screen | `public/chronicles/`, made by `e2e/chronicle-art.mjs` |

## Adding a chapter

1. Create `src/narrative/chapters/<id>/` with `chapter.ts` (pages, conditions, colours, music), `text.en.ts` and `text.pt.ts`.
2. Add one line to `src/narrative/chapters/index.ts`.
3. Compose its pictures in `src/dev/plates/` (shared props and people in `stage.ts`), list them in `src/dev/chronicleScenes.ts`, look at a proof (`--scale 0.5 --sheet out.jpg`), and render them with `e2e/chronicle-art.mjs`.
4. Run `tests/chronicles.test.ts` (ids, length, repeated openings, missing pictures, ink contrast) and `node e2e/chronicles.mjs --shots`.

## Facts the owner should confirm

`LORE_BIBLE.md` marks each fact as *adopted* (already in the game) or *new*. The new ones, such as the city of Osmery, become canon only with the owner's approval. The new facts now cover every world and hero (§5 and §6).
