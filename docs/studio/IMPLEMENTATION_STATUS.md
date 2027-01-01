# KAIZZESCAPE — Implementation Status

As of 2026-12-31. Status words are defined in `QUALITY_GATES.md` §1.

| Phase | Item | Status | Evidence or what is missing |
|---|---|---|---|
| 0 | Six audits, plan, ownership map | CONCLUÍDA | `docs/studio/` |
| 1 | Stabilization, KZS-051 to KZS-064 | CONCLUÍDA | `docs/BUG_TRACKER.md` |
| 1 | Sealed rooms and combat fixes, KZS-065 to KZS-074 | CONCLUÍDA | `tests/dungeon.test.ts`, `tests/combat-fixes.test.ts`; KZS-066 by code review only |
| 2 | Hearth look, Forge, Peddler, seams, full loop (H3–H5) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | E2E flows `hearth` and `expedition`; owner's review |
| 2 | Hearth audio, VFX, polish (H6–H7) | NÃO INICIADA | |
| 3 | Map edges on every floor | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | Two boss corners miss the contrast target on Low |
| 3 | Forest room shapes | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | Owner's review |
| 3 | Destructibles, Forest pilot (three objects) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/world/DESTRUCTIBLE_OBJECTS.md`, `REWARD_TABLES.md`; 25 new tests |
| 3 | Room shapes, Catacombs | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/world/PROCEDURAL_GENERATION.md` §4.1; 8 new shape tests |
| 3 | Destructible objects, Catacombs | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/world/DESTRUCTIBLE_OBJECTS.md` §1.1; `tests/catacomb-props.test.ts` |
| 3 | Destructible objects, Citadel | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/world/DESTRUCTIBLE_OBJECTS.md` §1.2; `tests/citadel-props.test.ts` |
| 3 | Destructible objects, Ruins | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/world/DESTRUCTIBLE_OBJECTS.md` §1.3; `tests/ruins-props.test.ts` |
| 3 | Destructible objects, Void | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/world/DESTRUCTIBLE_OBJECTS.md` §1.4; `tests/void-props.test.ts` |
| 3 | Citadel, Ruins and Void room shapes; events | NÃO INICIADA | Proposal in `docs/world/BIOME_IDENTITY.md`; order in `MASTER_DEVELOPMENT_PLAN.md` §4 |
| 4 | Loom audit | CONCLUÍDA | Summary in `MASTER_DEVELOPMENT_PLAN.md` §2 |
| 4 | Loom 2.0: reaction scaling and compiler errors | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/specs/LOOM_2.md` §2; `tests/loom-balance.test.ts` |
| 4 | Loom 2.0: seven synergies | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/specs/LOOM_2.md` §3; `e2e/synergies.mjs` |
| 4 | Loom 2.0: Kaizz, Orin and Ilunë answer the player's actions | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/specs/LOOM_2.md` §4; `tests/traits.test.ts` |
| 4 | Loom 2.0: interface answers and 18 sigil paths | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/specs/LOOM_2.md` §5–6; `tests/loom-insight.test.ts`, `tests/sigil-paths.test.ts`, `e2e/loom-ux.mjs` |
| 4 | Enemy attacks that ignore walls; threats off screen | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/specs/FAIR_COMBAT.md`; `tests/fair-combat.test.ts`, `tests/threats.test.ts` |
| 5 | Painted sigils, seams and results | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/visual/art80/`; owner's review |
| 5 | Painted relics (42) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/visual/relics/`; owner's review |
| 5 | Visual overhaul, first slice (Forest, Hearth, four creatures, interface) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/visual-overhaul/`; owner's review |
| 5 | Visual overhaul, Catacombs (rooms, objects, four enemies, two bosses) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/visual-overhaul/`; owner's review |
| 5 | Visual overhaul, Citadel (rooms, objects, five enemies, Lady Hemora) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/visual-overhaul/`; owner's review |
| 5 | Visual overhaul, Ruins (rooms, objects, five enemies, the Archivist) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/visual-overhaul/`; owner's review |
| 5 | Visual overhaul, Void (rooms, hazard, objects, four enemies, the Unraveler) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/visual-overhaul/`; owner's review |
| 5 | Visual overhaul, boss arenas (a figure in the floor of each) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/visual-overhaul/`; owner's review |
| 5 | Visual overhaul, Prison Heart (rooms, arena, throne, the Hollow Sovereign) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/visual-overhaul/`; owner's review |
| 5 | Health, mana and boss bars | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/visual-overhaul/UI_UX_AUDIT.md`, "Bars" |
| 5 | The Chronicles: codex, six worlds, six heroes, reveals | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/chronicles/`; `tests/chronicles.test.ts`, `e2e/chronicles.mjs` |
| 5 | 10/10 transformation, phase 2: hints, Continue, shop cards, map signs, boss framing, fault screens | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/quality-transformation/PHASE_2_REPORT.md`; no beginner has tried the hints |
| 5 | Group fights in worlds 2 to 5 | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/specs/GROUP_FIGHTS.md`; `tests/encounters.test.ts`; owner's play |
| 7 | Playtest recorder and dashboard | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/playtest/`; no real person has used it |
| 8 | Windows version: shell, saves in files, package, Steam script | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/desktop/TEST_REPORT.md`; tested on Linux, never opened on Windows |
| 8 | Steamworks features | BLOQUEADA | Needs the owner's App ID |
| 8 | Photosensitivity warning; credits and licenses | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/specs/SAFETY_AND_CREDITS.md`; `e2e/notices.mjs`; the warning's text needs professional review |
| 8 | Legal and store compliance: audit | PARCIAL | `docs/compliance/`; no professional review |
| 3 | Biome exploration: Forest forks, root gates, events | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/biome-exploration/VERTICAL_SLICE_PLAN.md` §7; off by default, waits for the owner to play it |
| 3 | Biome exploration: special rooms, secret, map signs, other biomes | NÃO INICIADA | The same plan, steps 7 to 17 |
| 5 | Onboarding, accessibility gaps | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `e2e/lessons.mjs`; `docs/specs/ACCESSIBILITY_OPTIONS.md`, `tests/accessibility.test.ts`, `e2e/access.mjs`; no person with a disability has tried it; difficulty options are the owner's decision |
| 6 | Measurements on a real GPU and a Steam Deck | BLOQUEADA | Needs the hardware |
| 7 | CI, error handling, final QA | NÃO INICIADA | |
| 8 | Commercial preparation | NÃO INICIADA | `RELEASE_READINESS.md` |
| 7 | The 10/10 transformation, phase 1: whole-game audit, scores, roadmap | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/quality-transformation/`; 62 problems, 1 critical (onboarding); owner's review |
| 3 | Combat visual overhaul: audit, art direction, pilot (Rune Burst, raw and fire) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/combat-overhaul/`; waits for the owner's approval before the other spells; no real GPU, nobody has heard the sounds |
| 5 | Whole-game balance pass | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/balance/`; `tests/balance.test.ts`; simulation only, needs people playing |
| 5 | Six sculpted heroes | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/hero-overhaul/EXPANSAO.md`; `tests/hero-asset-spec.test.ts`; Kaizz and Vessa approved by the owner |
| 5 | Worn equipment seen on the hero | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/equipment/VISUAL_RELATORIO.md`; `tests/worn-gear.test.ts`, `tests/worn-play.test.ts`, `e2e/worn.mjs` |
| 5 | Every map rebuilt: rooms, arenas and ways per world, true-plan map, air of each world | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/world-map-overhaul/RELATORIO.md`; `tests/world-shapes.test.ts`, `tests/world-ways.test.ts`, `tests/map-plan.test.ts`, `tests/air.test.ts` |
| 5 | Cinematic opening, own lettering, arrival at the menu, ambience of each place | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/opening/RELATORIO.md`; `tests/opening.test.ts`, `e2e/opening.mjs`; studio name pending, nobody has heard it |
| 5 | A theme for each world, sides, soft ceiling, mono, sounds for the silent moments | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/specs/SOUNDTRACK.md`; `tests/soundtrack.test.ts`, `tests/audio.test.ts`, `npm run listen`; nobody has heard it |
| 5 | Closer camera; defeat, pause and Hearth screens; lines of bosses and keepers; elite rules | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/quality-audit/`; `tests/defeat.test.ts`, `tests/voices.test.ts`, `e2e/elites.mjs`; nobody has played or reviewed the texts |
| 6 | Shorter floor changes, automatic quality, notice of a wait | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/quality-audit/TECNICA.md`; no real graphics card |
| 6 | Garbage in combat under 10 MB per 30 s | PARCIAL | 27 MB, 17 MB once warm; `npm run probe:alloc` |
| 7 | Whole-game audit and polish (request O) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/quality-audit/RELATORIO.md`, with scores and open points |
| J | Common enemies: body and voice for 27, new rules for 13 | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/enemy-boss-overhaul/INIMIGOS_COMUNS.md`; `tests/creature-poses.test.ts`, `tests/creature-tactics.test.ts`; nobody played or heard it |
| J | Final check of the ten encounters, with scores | PARCIAL | `docs/enemy-boss-overhaul/PLAYTEST_REPORT.md`; the machine's part is done, the playing and listening part needs a person |
| H | The sign of a blow on a boss; the glyph's fuse | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/combat-overhaul/COMBAT_ART_DIRECTION.md`; `tests/struck.test.ts`; six bosses filmed, nobody played it |
| I | Final check of the movement, 16 cases | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/character-movement/QA.md`; KZS-108 fixed; nobody played it |
| H | Deaths by element | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/combat-overhaul/COMBAT_ART_DIRECTION.md`; `tests/undoing.test.ts`; filmed, nobody played it |
| E3 | Twelve relics that change play (BLD-1) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/balance/RELIQUIAS_QUE_AGEM.md`; `tests/relic-deeds.test.ts`; filmed in three worlds, nobody played or heard it |
| E3 | Reward cards that answer to the Loom (UX-5) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/quality-transformation/FULL_GAME_AUDIT.md` UX-5; `tests/loom-insight.test.ts`; nobody played it |
| E4 | A figure at the heart of each fight room (ART-2) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/visual-overhaul/BIOME_REDESIGN.md` §12; `tests/room-hearts.test.ts`; no real GPU, nobody played it |
| E4 | Three sigils with a rule of their own (BLD-2) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/specs/LOOM_2.md` §7; `tests/own-rules.test.ts`; filmed in the Forest, nobody played or heard it |
| E4 | Floor, walls and backdrop in three values (ART-3) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/quality-transformation/FULL_GAME_AUDIT.md` ART-3; `e2e/values.mjs --check`; the owner has not seen it |
| E4 | More kinds of wave in worlds 2 to 5 (ENM-4) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/specs/GROUP_FIGHTS.md`; `tests/encounters.test.ts`; robot only, no person has played it |
| E4 | Typed seeds (PRG-2, first half) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/specs/HUB_AND_PROGRESSION.md` §6b; `tests/seeds.test.ts`, `e2e/seeds.mjs`; levels wait for the owner |
| E4 | Permanent purchases that are felt (PRG-4) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/specs/HUB_AND_PROGRESSION.md` §4.2; `tests/hearth.test.ts`, `tests/run-setup.test.ts`, `tests/meta.test.ts` (save v7), `e2e/purchases.mjs`; needs players |
| E4 | The next spell gathers in the hand (CA-3) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `src/render/gathering.ts`, `tests/gathering.test.ts`, `docs/combat-overhaul/COMBAT_ART_DIRECTION.md`; stills of the 10 elements seen, nobody played it |
| E4 | Finishing list (ART-5) | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `src/ui/damageNumbers.ts`, `tests/damage-numbers.test.ts`, `docs/quality-transformation/img/art5-antes-depois.jpg`; the owner has not seen it |
| E4 | Less garbage at the start of a fight (PRF-4) | PARCIAL | `tests/fractions.test.ts`, `npm run bench` (limit 40 MB); 32 MB in 30 s, goal 10 |
| E4 | Polish list closed item by item (CMB-3, CMB-6, AUD-5, UX-7, UX-8, UX-9, STB-5, PRF-5, ENG-2) | PARCIAL | the situation of each in `docs/quality-transformation/FULL_GAME_AUDIT.md`; left: a blind test and human ears |
| F | A copy of the progress, page policy, public build, small names in Portuguese | IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | `docs/specs/PROGRESS_COPY_AND_PAGE_SAFETY.md`; `tests/progress-copy.test.ts`, `tests/page-policy.test.ts`, `tests/key-names.test.ts`, `e2e/copy.mjs` 13/13 |
