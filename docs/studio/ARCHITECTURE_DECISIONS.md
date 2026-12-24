# KAIZZESCAPE — Architecture Decisions

| ID | Decision | Reason | Consequence |
|---|---|---|---|
| AD-01 | Keep TypeScript, three.js and Vite; no engine change | The game works and is tested on it | Desktop release needs a wrapper (Phase 8) |
| AD-02 | The simulation never imports rendering, audio or UI | Determinism and fast tests | Presentation listens to `SimEvents` |
| AD-03 | Every random system draws from its own named seed stream | A change in loot must not change layouts | New systems add a stream, never reuse one |
| AD-04 | Rooms are sealed after corridors are carved (KZS-065) | Locked fights leaked | Floor digests changed once, on purpose |
| AD-05 | Save v4: seams, first clears and Hearth upgrades in one profile | Expeditions need records per biome | Migrations v1 to v4 stay; older saves open what they had reached |
| AD-06 | A thawed foe cannot freeze again for 3 s | Constant ice removed all danger | Ice still slows; the Loom simulator must be rerun |
| AD-07 | Sigil and biome art is painted offline by the project's own shaders | No external asset or image model, one consistent style | Paintings are regenerated with `e2e/key-art.mjs`; the game only loads images |
| AD-08 | Destructible objects are not actors | They must not affect targeting, tokens or enemy counts | A new `src/sim/props.ts` with its own hit tests (Forest pilot, 2026-12-23) |
| AD-09 | Reactions share one burst per tick, damage bonuses add up, and Loom balance is judged by `npm run probe:loom` with the gate of `docs/specs/LOOM_2.md` §1 | Reactions grew with the square of the pack; "3 times the median" alone would forbid every good build | Replaces the Phase 4 gate; any new sigil, reaction or synergy is measured before it is committed (2026-12-24) |
