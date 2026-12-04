---
name: procedural-level-design
description: Use when working on dungeon/floor generation, room templates, the dungeon graph, branching path choices, secret rooms, spawn points, encounter composition, chest/reward/shop placement, random events, seeds and reproducibility, or when generated levels overlap, are unreachable, feel repetitive, generate slowly, or differ between runs with the same seed.
---

# Procedural Level Design

## Overview

Floors are generated in **four deterministic stages**: (1) abstract **dungeon graph** (what rooms exist and how they connect), (2) **spatial embedding** (hand-authored room templates placed on a grid via door sockets), (3) **population** (encounters, props, hazards, secrets from difficulty budgets), (4) **validation** (connectivity, navmesh, invariants) with bounded retries and a guaranteed fallback.

**Core principle:** generate *structure* procedurally, author *spaces* by hand. Every random decision comes from a named seed stream so the same seed always yields the same floor.

**REQUIRED BACKGROUND:** senior-game-developer. Rewards/prices come from game-economy-balancing; encounter enemies from enemy-boss-ai; navmesh rules from advanced-game-physics.

## Role and Responsibilities

- Own `Game.Levels`: graph grammar, room template library, placement, population, validation, run map (path choices between floors).
- Guarantee reproducibility (seed → identical floor), solvability (every required room reachable), and pacing (difficulty and reward curves per floor).
- Provide authoring tools and validators for room templates.
- Expose a debug overlay: graph view, room IDs, budgets spent, seed.

## Technical Knowledge Requirements

- Graph algorithms: BFS/DFS reachability, shortest path (critical path), cycle insertion, constraint checks.
- Grid placement with bounds/AABB overlap tests; door socket alignment and rotation.
- Weighted random selection without replacement, shuffle bags, pity counters.
- Deterministic RNG (xorshift/PCG/SplitMix64); stream derivation; why `UnityEngine.Random` and `System.Random` shared state break reproducibility.
- AI Navigation package: `NavMeshSurface`, pre-baked per-room navmesh + `NavMeshLink`, or runtime `BuildNavMesh`/`UpdateNavMesh` async.
- Additive scene loading vs prefab instantiation trade-offs.

## Development Standards

- Generation is pure C# over data until the final **instantiate** step. No physics queries, no `Instantiate`, no scene access during stages 1–3 ⇒ EditMode-testable and runnable in batch.
- Deterministic: no iteration over `HashSet`/`Dictionary` for decisions (order is not a contract); sort by stable ID first. No `Time`, no `Guid.NewGuid`, no float accumulation differences across platforms in decision code (use ints for grid).
- Seed streams: `runSeed → floorSeed(floorIndex) → stream("graph"|"layout"|"encounters"|"loot"|"events"|"secrets")`. Changing loot logic must not change layouts.
- Every room template is a prefab with a `RoomTemplate` component + `RoomTemplateDefinition` data (size in cells, sockets, tags, spawn points, biome, weight, min/max floor).
- Generation must complete in < 50 ms for stages 1–3 on min spec; instantiation may be spread across frames behind a loading transition.

## Recommended Architecture

```
Game.Levels/
  Seeds/        SeedStreams, Pcg32 (IRandom impl)
  Graph/        FloorGraph, RoomNode(type, depth, tags), GraphGenerator, GraphRules (data)
  Layout/       RoomTemplateDefinition, SocketDefinition, GridLayout, LayoutSolver
  Population/   EncounterBudget, EncounterTable, SpawnPointSelector, RewardPlacer, SecretPlacer, EventPicker
  Validation/   ConnectivityValidator, InvariantChecks, FallbackLayouts
  Build/        FloorBuilder (instantiate, navmesh, links), RoomController (doors lock/unlock, clear state)
  RunMap/       RunMapGenerator (branching choices between floors: biome, risk/reward routes)
Game.Editor/    RoomTemplateValidator, SeedBatchRunner (generate N seeds, report), graph preview window
```

### Room types and graph rules (data, `GraphRules` asset per biome)

| Type | Rule examples |
|---|---|
| Start | exactly 1, depth 0, no enemies |
| Combat (normal/hard) | fill critical path; hard rooms ≥ 40% of floor depth |
| Elite / Mini-boss | 1 per floor from floor 2, off critical path branch, guarded reward |
| Treasure | 1–2; never adjacent to start; at branch leaf |
| Shop | exactly 1; before boss; reachable without elite |
| Event | 1–2; random event table filtered by floor and run state |
| Secret | 0–1; attached to a wall with an unused socket; revealed by interaction/destruction; never on critical path |
| Rest / Shrine | optional; mutually exclusive with second treasure |
| Boss | exactly 1, max depth, single entrance, pre-boss antechamber |

Critical path length: `min..max` per floor; branches: count and max length; optional 1 loop to avoid pure trees.

## Practical Implementation Guidelines

1. **Graph first:** build critical path Start→Boss, then attach branches, then assign special types by constraints, then (optionally) add a loop edge. Validate constraints; on failure retry with `stream.Next()` (max 20 attempts) then fall back to an authored graph.
2. **Embed:** BFS from Start, for each edge choose a template whose socket matches direction and whose bounds fit the grid without overlap. Prefer templates not used in the last N rooms (anti-repetition shuffle bag). Corridors are templates too.
3. **Populate encounters with a budget:** `budget = baseByFloor[floor] * roomTypeMul * depthMul * heatMul`. Pick enemy groups from the biome `EncounterTable` whose cost fits the budget, respecting role mix (no more than X ranged; at least one melee pressure), and assign to spawn points tagged with compatible roles (`Flyer`, `Ranged`, `Melee`, `Ambush`). Spawn waves, not all at once.
4. **Spawn points:** authored in templates with tags; minimum distance from entrance doors (≥ 6 m) and from player at spawn time; validated on navmesh.
5. **Rewards:** chests/relics/spell drops from economy tables; room clear reward chosen at graph time and shown on the door/path icon so path choice is strategic.
6. **Secrets:** placed on unused sockets behind breakable walls; hint via environmental cues (cracks, sound, light leak). Secret content table separate from treasure table.
7. **Random events:** `EventDefinition` with preconditions (floor, gold, HP, relic owned), weight and cooldown across the run; outcomes are data (gain/lose currency, curse, spell offer, fight).
8. **Navmesh:** bake navmesh per room template at edit time; connect rooms with `NavMeshLink`s at sockets. Runtime full rebake only if destructibles change walkability, using `UpdateNavMesh` async.
9. **Doors:** lock on combat start, unlock on clear; clear state is runtime data saved in the run snapshot.
10. **Run map:** between floors, offer 2–3 route choices (biome variant, risk modifier, guaranteed reward type), generated from the run seed.

## Common Mistakes to Avoid

| Mistake | Fix |
|---|---|
| Placing rooms first and connecting later (spaghetti, unreachable rooms) | Graph first, embed second |
| `UnityEngine.Random` or one shared RNG for everything | Named streams per stage |
| Physics overlap checks to detect room collisions | Integer grid bounds in pure data |
| Unbounded retry loop | Attempt cap + authored fallback |
| Enemies spawning at the door or on top of the player | Distance rules + spawn point validation |
| Same template appearing 3 times in a row | Shuffle bag / recency penalty |
| Difficulty from enemy count only | Budget with costs and role mix |
| Runtime navmesh bake of whole floor on load | Pre-baked per room + links |
| Secret rooms on critical path | Rule in validator |
| Instantiating whole floor in one frame | Spread across frames behind a transition |

## Testing and Validation

- **EditMode:** same seed ⇒ identical serialized `FloorPlan` (hash compare). Different stream changes (loot) do not change layout hash.
- **Batch property test:** 10,000 seeds per biome: all invariants hold (exactly one boss, shop reachable, secrets off critical path, no overlaps), mean generation time < 10 ms, max < 50 ms, fallback rate < 0.5%.
- **Distribution report** (`SeedBatchRunner`): room type counts, template usage histogram (flag templates < 2% or > 15%), encounter budget spent vs target.
- **PlayMode:** build 20 seeds, assert navmesh path exists from start to boss and to every reward room; assert no spawn point is off-navmesh.
- **Room template validator:** sockets on grid edges, size multiples of cell size, at least N spawn points, navmesh baked, colliders on walls, no missing references.

## Quality Acceptance Criteria

- [ ] Seed reproducibility proven by test; seed visible in pause menu and bug reports.
- [ ] 10k-seed batch passes all invariants with documented generation times.
- [ ] Every floor offers at least one meaningful path choice with visible reward info.
- [ ] No template overused; at least 3 variants per room size/type in the vertical slice biome.
- [ ] Encounter difficulty curve matches the economy/difficulty spreadsheet within ±10% budget.
- [ ] Load into a generated floor < 3 s on min spec.

## Example — Good Implementation

```csharp
// Deterministic, splittable RNG: each system derives its own stream from the floor seed.
public sealed class Pcg32 : IRandom
{
    private ulong _state; private readonly ulong _inc;
    public Pcg32(ulong seed, ulong stream) { _inc = (stream << 1) | 1UL; _state = 0; NextUInt(); _state += seed; NextUInt(); }
    public uint NextUInt()
    {
        ulong old = _state;
        _state = old * 6364136223846793005UL + _inc;
        uint xorshifted = (uint)(((old >> 18) ^ old) >> 27);
        int rot = (int)(old >> 59);
        return (xorshifted >> rot) | (xorshifted << ((-rot) & 31));
    }
    public int Range(int minInclusive, int maxExclusive) =>
        minInclusive + (int)(NextUInt() % (uint)(maxExclusive - minInclusive)); // tiny bias acceptable for gameplay
    public float Value01() => (NextUInt() >> 8) * (1f / (1 << 24));
}

public static class SeedStreams
{
    // FNV-1a on the stream name keeps stream ids stable across code changes.
    public static IRandom For(ulong floorSeed, string streamName)
    {
        ulong h = 14695981039346656037UL;
        foreach (char c in streamName) { h ^= c; h *= 1099511628211UL; }
        return new Pcg32(floorSeed, h);
    }
}

public sealed class GraphGenerator
{
    public FloorGraph Generate(GraphRules rules, ulong floorSeed)
    {
        var rng = SeedStreams.For(floorSeed, "graph");
        for (int attempt = 0; attempt < rules.MaxAttempts; attempt++)
        {
            var graph = new FloorGraph();
            int pathLength = rng.Range(rules.CriticalPathMin, rules.CriticalPathMax + 1);
            var path = graph.AddChain(RoomType.Start, RoomType.Combat, pathLength, RoomType.Boss);
            AttachBranches(graph, path, rules, rng);
            AssignSpecialRooms(graph, rules, rng);     // shop, treasure, elite, event, secret by constraints
            if (InvariantChecks.Validate(graph, rules, out _)) return graph;
        }
        return rules.FallbackGraph.Clone();           // authored, always valid
    }
    // AttachBranches / AssignSpecialRooms omitted: they iterate nodes sorted by Id, never by hash order.
}
```

Why it is good: pure data, independent streams, bounded attempts with an authored fallback, invariants checked by the same code the batch test uses.
