# Project: Magic Roguelike (working title — original IP)

3D isometric action roguelike with real-time magic combat and modular spell crafting. Platform: PC/Steam (Steam Deck target). Premium, no abusive monetization. Mechanics inspired by the spell-crafting roguelike genre; universe, characters, art, UI, audio and content are 100% original — never copy assets, names or designs from reference games (Magicraft, Hades, Noita, Wizard of Legend, Dead Cells are quality references only).

## Product pillars
1. Spellcraft freedom — 12 component kinds (projectile, beam, explosion, summon, area, trap, ricochet, multiplier, elemental, trajectory, pierce, split) × 10 elements (Fire, Ice, Lightning, Poison, Arcane, Shadow, Light, Gravity, Blood, Nature) with reactions and synergies.
2. Responsive, readable combat — instant input, telegraphed threats, layered feedback.
3. Every run different, every run meaningful — procedural floors, path choices, relics, permanent unlocks.
4. Premium spectacle with clarity — gorgeous magic that never hides gameplay.
5. Fair and respectful — premium product.

## Mandatory workflow
1. **Before any change, load `senior-game-developer` and run its Step 0** (detect engine/version/packages). Never assume Unity or a version.
2. Load the specialist skill(s) for the area you touch (routing table in `senior-game-developer`).
3. Documents before code for new systems: GDD section/feature spec with acceptance criteria (`indie-game-product-manager`).
4. Data-driven content, tests for every rule, zero GC in combat, quality gates from each skill.
5. **Never simulate features or ship placeholders as final.** Report status as Done (with evidence) / Partial / Not started. If the editor or tests cannot run in the current environment, say so explicitly.

## Detected stack (Step 0 result, see docs/TECHNICAL_ARCHITECTURE.md ADR-001)
No game engine is installed in the development environment, so the game is built on TypeScript 7 + three.js 0.187 (WebGL 2) + Vite 8, with Vitest 5 tests and a Playwright E2E smoke test. Apply the skills' Unity guidance through its principles (module boundaries, data catalogs in `src/data`, sim/presentation split, pooling, zero-GC hot paths), not its Unity APIs. Still re-run Step 0 every session: if a Unity/Godot/Unreal project appears, stop and reassess.
Gates before any commit: `npm run typecheck`, `npm test`, `npm run bench`; for UI/flow changes also `npm run build && npm run e2e`.

## Current milestone target: Vertical slice
1 character · 1 arena biome · 5 enemies (rusher, tank, caster, summoner, exploder/flyer) · 1 three-phase boss · ≥ 15 combinable spell components · functional spell-crafting UI · inventory · HUD · final-quality VFX/SFX.

## Skills (`.claude/skills/`)
senior-game-developer · advanced-magic-system · procedural-level-design · enemy-boss-ai · premium-game-ui-ux · technical-artist-vfx · game-economy-balancing · game-performance-engineer · game-qa-debugging · indie-game-product-manager · combat-feel-designer · advanced-game-physics · audio-systems-designer · save-system-engineer · steam-integration-specialist
