---
name: advanced-game-physics
description: Use when working on character controllers, collision layers and the layer matrix, hitboxes/hurtboxes, physics queries for projectiles and beams, ricochet/bounce reflection, knockback, pull/push forces (gravity spells), navmesh and enemy navigation on generated levels, destructible props, environmental surfaces (fire spreading, ice, poison puddles), ragdolls, or when objects tunnel through walls, jitter, get stuck, or physics costs too much.
---

# Advanced Game Physics

## Overview

In a bullet-heavy isometric roguelike, **gameplay physics is mostly queries, not simulation**. Characters use kinematic controllers; projectiles and beams use sweeps/raycasts; forces (knockback, gravity pulls) are explicit displacements; the Rigidbody simulation is reserved for cosmetic debris and ragdolls. This keeps behavior predictable, cheap and controllable.

**Core principle:** gameplay outcomes must never depend on unpredictable rigidbody simulation. Use deterministic, query-based movement for anything that deals or receives damage.

**REQUIRED BACKGROUND:** senior-game-developer. Projectile simulation: advanced-magic-system. Performance: game-performance-engineer.

## Role and Responsibilities

- Own layers, collision matrix, physics settings, hitbox/hurtbox conventions, the collider→entity registry.
- Own movement controllers (player, ground enemies, flyers), knockback/force receivers, navmesh setup for generated rooms.
- Own environmental physics: destructibles, explosive props, surface grid (elemental ground states), ragdoll budget.

## Technical Knowledge Requirements

- `CharacterController` (capsule, `Move`, slopes/step offset, `skinWidth`) vs custom kinematic capsule (`CapsuleCast` + depenetration via `Physics.ComputePenetration`).
- Queries: `Raycast/SphereCast/CapsuleCast` + `NonAlloc` variants (results **unsorted** — sort by distance when order matters), `OverlapSphereNonAlloc`, batched `RaycastCommand`/`SpherecastCommand`, `QueryTriggerInteraction`.
- Physics settings: fixed timestep, `Physics.autoSyncTransforms` (keep off), `reuseCollisionCallbacks`, `queriesHitTriggers`, layer collision matrix, contact pairs.
- Rigidbody interpolation and CCD modes for cosmetic bodies; version naming (`linearVelocity` in Unity 6).
- AI Navigation package: `NavMeshSurface`, `NavMeshLink`, `NavMeshObstacle` carving cost, `NavMesh.SamplePosition`, `NavMesh.Raycast`, agent types (small/large/flying offsets).
- Vector math: reflection, projection onto planes, slerp/damped springs.

## Layers & Matrix (starting set)

| Layer | Collides with (physics) | Queried by |
|---|---|---|
| Environment (walls, floor) | Player, Enemy, Debris | projectiles, beams, LOS, controllers |
| EnvironmentDestructible | Player, Enemy, Debris | projectiles (damageable) |
| Player (controller capsule) | Environment, Destructible | enemy attacks via Hurtbox, not capsule |
| PlayerHurtbox (trigger-free collider) | — | enemy projectiles/attacks |
| Enemy (controller/agent) | Environment, Destructible | separation |
| EnemyHurtbox | — | player projectiles/beams/explosions |
| Flyer | Environment (high walls only) | — |
| Pickup (trigger) | Player only | — |
| RoomTrigger (trigger) | Player only | — |
| Debris / Ragdoll | Environment, Debris | nothing gameplay |

Projectiles are **not** colliders: they query `EnvironmentMask | OpponentHurtboxMask` per faction. Disable every unused pair in the matrix.

## Development Standards

- **Physics settings:** fixed timestep 0.02 s (raise to 60 Hz only if needed), `autoSyncTransforms = false`, `reuseCollisionCallbacks = true`, `queriesHitTriggers = false` (pass `QueryTriggerInteraction` explicitly when needed).
- **Every query has an explicit layer mask** and a reusable result buffer.
- **Collider → entity registry:** hurtboxes register `colliderInstanceId → IDamageable` on spawn/unregister on despawn; hit resolution never calls `GetComponent`.
- **Isometric plane:** gameplay happens on XZ; reflections and knockback vectors are flattened (`y = 0`) unless the effect is explicitly vertical (flyers, launchers).
- **Forces as velocities:** a `ForceReceiver` accumulates external velocities (knockback, pull, push) that decay over time and are added to controller movement; weight class scales them; bosses can be immune.
- **Cosmetic physics budget:** max active debris bodies (e.g. 60) and ragdolls (e.g. 6); oldest get frozen/despawned; debris never affects gameplay.

## Recommended Architecture

```
Game.Combat/Hit/      HurtboxRegistry, HitQuery (sweeps/overlaps with buffers), Faction masks
Game.Actors/Motion/   PlayerMotor (CharacterController), EnemyNavMotor (NavMeshAgent wrapper), FlyerMotor (steering + height), ForceReceiver
Game.Levels/Physics/  RoomNavmesh (pre-baked surfaces + links), Destructible, ExplosiveProp, SurfaceGrid (coarse cell states)
Game.Presentation/    DebrisPool, RagdollPool (cosmetic, budgeted)
```

## Practical Implementation Guidelines

1. **Player:** `CharacterController.Move(velocity * dt)` in `Update` with acceleration/deceleration from `FeelProfile`; dodge = scripted velocity curve with collision; external `ForceReceiver` velocity added.
2. **Enemies on navmesh:** `NavMeshAgent` with `updatePosition` managed when knockback applies: compute knockback displacement, clamp with `NavMesh.Raycast` so enemies never leave the mesh, then `agent.Warp`/`agent.Move`. Resume pathing after the knockback window.
3. **Projectile sweep:** cast from previous to next position with the projectile radius; on wall hit: bounce (`Vector3.Reflect` with flattened normal, consume bounce), else despawn with impact; on hurtbox hit: apply damage, handle pierce (track already-hit IDs per projectile in a small fixed buffer).
4. **Beams:** per damage tick (e.g. 10 Hz) `SphereCastNonAlloc` along the beam; sort hits by distance; stop at first wall; pierce count limits targets.
5. **Explosions:** `OverlapSphereNonAlloc` on hurtbox mask; optional LOS check to center for walls; falloff by distance; knockback outward (flattened).
6. **Gravity spells:** pull = velocity toward center scaled by `(1 - d/r)` and weight; clamp max speed; release with small outward pop.
7. **Surface grid:** each room holds a coarse grid (e.g. 1 m cells) of surface states (None, Burning, Frozen, PoisonPool, Overgrown, Blood). Spells write states; actors standing on cells receive status ticks; Fire spreads into Overgrown cells over time; Ice + Burning ⇒ steam (clears both). Rendered via decals/shader mask texture; simulated at 5 Hz.
8. **Destructibles:** HP via the damage pipeline; on break: pooled fractured mesh/debris, optional loot drop, notify navmesh (only if walkability changes; prefer non-blocking props).
9. **Generated rooms:** navmesh pre-baked per room prefab; `NavMeshLink` at doors; flyers ignore navmesh and avoid walls with low-frequency raycasts.

## Common Mistakes to Avoid

| Mistake | Fix |
|---|---|
| Rigidbody projectiles with `OnCollisionEnter` | Sweeps + registry |
| Fast projectiles tunneling | Sweep prev→next every tick |
| Assuming NonAlloc results are sorted | Sort by `distance` |
| `GetComponent` on every hit | Hurtbox registry |
| Bounces sending projectiles into the floor/sky | Flatten normal to XZ |
| Knockback pushing enemies through walls/off navmesh | `NavMesh.Raycast` clamp + agent.Warp/Move |
| `autoSyncTransforms` on with many moved colliders | Off; sync explicitly if required |
| Carving NavMeshObstacles everywhere | Pre-bake; carve only rare blockers |
| Unlimited debris/ragdolls | Budgets with pooling |
| Gameplay depending on rigidbody outcomes | Kinematic, query-based gameplay |

## Testing and Validation

- **EditMode:** reflection math (flattened), knockback clamp logic (pure functions), force receiver decay, surface grid rules (spread, steam interaction).
- **PlayMode:** projectile at max speed (e.g. 80 m/s) vs 0.2 m thin wall ⇒ never passes (1,000 shots, random angles); bounce count consumed exactly; pierce hits each target once; knockback near walls keeps enemies on navmesh (sample position check); player controller can't clip into walls when dodging into corners.
- **Perf:** physics queries per frame counted in dev overlay; stress scene physics < 1.5 ms.
- **Matrix audit:** editor script prints enabled layer pairs; CI compares against approved snapshot.

## Quality Acceptance Criteria

- [ ] No tunneling, stuck or off-navmesh actors in automated tests.
- [ ] Layer matrix matches approved snapshot; every query masked.
- [ ] Knockback, pull and push feel consistent by weight class; bosses handled.
- [ ] Surface grid elemental interactions working and readable.
- [ ] Physics + queries within budget in stress scenes.

## Example — Good Implementation

```csharp
public sealed class HitQuery
{
    private readonly RaycastHit[] _buffer = new RaycastHit[16];
    private readonly HurtboxRegistry _registry;
    public HitQuery(HurtboxRegistry registry) => _registry = registry;

    /// Sweeps a projectile; returns the closest valid hit (wall or opponent hurtbox) ignoring already-pierced targets.
    public bool SweepClosest(Vector3 from, Vector3 to, float radius, int mask,
                             ReadOnlySpan<int> alreadyHit, out RaycastHit closest, out IDamageable target)
    {
        Vector3 delta = to - from; float dist = delta.magnitude;
        closest = default; target = null;
        if (dist < 1e-5f) return false;

        int count = Physics.SphereCastNonAlloc(from, radius, delta / dist, _buffer, dist, mask, QueryTriggerInteraction.Ignore);
        float best = float.MaxValue; bool found = false;
        for (int i = 0; i < count; i++)                         // results are unsorted: pick the closest valid one
        {
            var h = _buffer[i];
            if (h.distance >= best) continue;
            int id = h.colliderInstanceID;
            if (alreadyHit.IndexOf(id) >= 0) continue;           // pierce: skip targets hit before
            best = h.distance; closest = h; found = true;
            target = _registry.TryGet(id, out var dmg) ? dmg : null;   // null ⇒ environment
        }
        return found;
    }

    public static Vector3 FlatReflect(Vector3 dir, Vector3 normal)
    {
        normal.y = 0f;
        if (normal.sqrMagnitude < 1e-6f) return -dir;           // hit floor/ceiling seam: reverse
        var r = Vector3.Reflect(dir, normal.normalized); r.y = 0f;
        return r.normalized;
    }
}
```

Why it is good: no allocation, explicit masks, correct handling of unsorted results, pierce support, registry lookup instead of `GetComponent`, and isometric-safe reflection. Check `RaycastHit.colliderInstanceID` exists in the project's Unity version (otherwise use `h.collider.GetInstanceID()`).
