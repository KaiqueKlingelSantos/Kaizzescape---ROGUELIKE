# Visual QA

> A change is approved after its captures were looked at and the checks below pass.

## 1. Results on the final build (2026-12-23)

| Check | Command | Result |
|---|---|---|
| Types, build | `npm run typecheck`, `npm run build` | Clean |
| Unit tests | `npm test` | 806 passed, 2 opt-in skipped |
| Benchmark | `npm run bench` | 12/12 |
| Browser flows | `node e2e/smoke.mjs --only <flow>` | 78/78 |
| Render budget | `node e2e/renderstats.mjs --check --hearth` | OK, 28 scenes |
| Stability | `node e2e/soak.mjs --hearth` | OK, 21 floor visits |
| Map edges | `node e2e/boundary-probe.mjs --check` | OK. Forest near-black 8.5 % (limit 15 %), floor contrast at least 1.57 (limit 1.5). The six other floors were probed just before the shade light was added; it does not touch them |
| Screens | `node e2e/uimatrix.mjs` | 160 screens in 10 configurations, 0 failing |
| Captures | `node e2e/capture.mjs`, `node e2e/worldtour.mjs` | 42 scenes and all biomes, 0 page errors |

Before and after: `captures/interface.jpg`, `captures/combat.jpg`, `captures/boss.jpg`; all biomes in `docs/world/captures/vo-before/` and `vo-after/`.

## 2. Found by QA and fixed

- Forest floor drawn in Hearth colors: two biomes shared one shader program (KZS-075).
- Programs recompiled on every visit to the Hearth (KZS-076).
- Shaded leaves and walls were near black, 20 % of the screen (KZS-077).
- The new thorns passed the Medium triangle limit.

## 3. Still open

- Thornveil's heart glows strongly in phases 1 and 3 and hides part of the body.
- Barkhide and Thornveil turn pale while hit.
- The treasure chest is the plainest of the new objects.
- A sigil's tooltip in the Loom covers part of the bag. Reaction names can cover the hero.
- "Reduce flashing" was checked by tests, not by watching the running game.
- The other five biomes keep the old look.
- No person has played it, no sound was heard, no real device was used.

## 4. Test expectations that changed, and why

- `level-trims.test.ts`: the Forest no longer has cone trees, so the checks on its trunks and canopies went. A new check demands that sculpted cliffs have no hidden faces; the older checks now run on the Catacombs.
- `render-dispose.test.ts`: sculpted models keep one shared template per session, built before tracking starts. Everything a floor creates must still be released.
- `quality-presets.test.ts`: triangle limits added.

## 5. Script options added

`capture.mjs`: `--port`, `--dpr`, `--no-sheets`, prefixes in `--only`. `renderstats.mjs`: `--dist`, `--port`. `uimatrix.mjs`: `--port`. They let parts run side by side.
