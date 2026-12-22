# KAIZZESCAPE — Agent Responsibilities

Who owns what, so parallel work never edits the same file twice. The Game Director (agent 00) assigns tasks, reviews
every diff, integrates, and is the only one who commits to `main`.

## 1. Roles

| # | Agent | Owns (may edit) | Must not edit without an agreed interface |
|---|---|---|---|
| 00 | Game Director / CTO | integration files (§2), `docs/studio/`, release decisions | — |
| 01 | World and generation | `src/world/`, `src/data/{biomes,roomShapes,boundary}.ts`, `src/render/{level,composition,boundary*}.ts` | `src/sim/` |
| 02 | Environment and destructibles | `src/sim/props.ts`, `src/data/props.ts`, `src/render/propView.ts` and their tests | generation stages, damage formula |
| 03 | Heroes, combat, The Loom | `src/magic/`, `src/combat/`, `src/data/{sigils,synergies,elements,fusions,relics,characters}.ts`, `src/sim/{spells,deliveries,projectiles,traits}.ts`, `src/ui/loom.ts` | `src/world/`, `src/meta/` |
| 04 | Hub and progression | `src/meta/`, `src/save/`, `src/data/hearth.ts`, `src/ui/{sanctum,hearthText,…Hearth screens}.ts`, `src/world/hub.ts` | `src/sim/` rules |
| 05 | Art, animation, VFX | `src/render/{fx,particles,spellVfx,models,heroes,hearthView}.ts`, `src/data/{artDirection,spellVfx}.ts`, `src/audio/` | gameplay timings |
| 06 | Performance | benches, `e2e/{renderstats,soak}.mjs`, `docs/PERFORMANCE_REPORT.md` | changes behavior only through the owner |
| 07 | QA and reliability | `tests/`, `e2e/`, `docs/BUG_TRACKER.md` | never changes an expectation just to pass |
| 08 | Product and release | `README.md`, `docs/{GDD,ROADMAP,STEAM_PREP}.md`, onboarding texts | publishes nothing |

## 2. Integration files

`src/app/main.ts`, `src/ui/i18n.ts`, `src/ui/hud.ts`, `src/sim/{world,rooms,types}.ts`, `src/data/balance.ts`,
`docs/DEVELOPMENT_LOG.md`. Several roles need them. Rules: add a small, self-contained block (one new function, one
new key group); do not reorder or reformat; put the logic in your own module and only call it from here.

## 3. Working method

1. An agent that edits works in its own git worktree, from the current `main`. Read-only agents may share the checkout.
2. It gets a written brief: goal, owned files, interfaces, limits, acceptance criteria, tests to write first.
3. It runs `npm run typecheck` and `npm test` before it reports, and reports real output, including failures.
4. The Director reads the whole diff, merges one agent at a time and runs the full gates (`QUALITY_GATES.md`) after each merge.
5. Two agents run at the same time only when their owned files do not overlap.

## 4. Report format

Diagnosis · problems · what was implemented · files changed · dependencies · tests run and results · open problems ·
risks · next recommendation.
