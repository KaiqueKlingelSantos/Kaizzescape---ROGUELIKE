# KAIZZESCAPE — Quality Gates

## 1. Status words

| Status | Meaning |
|---|---|
| CONCLUÍDA | Integrated, tested, gates green, documented, reviewed by the Director. No known regression. |
| IMPLEMENTADA, AGUARDANDO VALIDAÇÃO | Built and tested, but it needs something not available here: the owner's review, a player or a real device. |
| PARCIAL | Some acceptance criteria are met; the missing ones are listed. |
| BLOQUEADA | Cannot go on without a named decision, asset or account. |
| NÃO INICIADA | No working code. A document alone counts as this. |

## 2. Commands

| Gate | Command | When |
|---|---|---|
| Types | `npm run typecheck` | every change |
| Unit and property tests | `npm test` | every change |
| CPU benchmarks | `npm run bench` | anything in the simulation or a per-frame path |
| Production build | `npm run build` | every integration |
| Browser flow | `npm run e2e` | UI, flow, input, or anything that runs in `World.update` |
| Draw budgets | `node e2e/renderstats.mjs --check [--hearth] [--biome <id>]` | anything drawn |
| Leaks | `node e2e/soak.mjs [--hearth]` | anything created per floor or per run |
| Map edges | `node e2e/boundary-probe.mjs --check` | ground, fog, grade, boundary |

## 3. Limits

| Budget | Low | Medium | High / Ultra |
|---|---|---|---|
| Draw calls per frame | 180 | 195 | 280 |
| Level triangles in view | 60k | 90k | 140k |

Simulation: stress scenes keep p99 under 2 ms in Node; no per-frame allocation that grows with entity count.
Floor generation: p99 under 50 ms.

## 4. Rules

1. New rule, new test, seen failing first. Every bug fix gets a regression test.
2. A failing test is reported, never hidden. Its expectation changes only when the design changed, and the commit says so.
3. The same seed gives the same floor. A generation change updates its golden digests on purpose, with the reason written down.
4. Quality presets change looks only. Rewards, damage and object placement are identical on all of them.
5. Balance changes carry a simulation before and after.
6. Saves only move forward through a migration, with a fixture of the previous version.
7. No FPS claim without a real GPU. This development container renders in software.
8. No asset without a commercial license recorded in `docs/ASSET_LICENSES.md`.
9. Deploy, Steam publishing, purchases and paid services need the owner's explicit approval.
