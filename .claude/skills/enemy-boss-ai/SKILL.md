---
name: enemy-boss-ai
description: Use when creating or changing enemy behavior, enemy archetypes (rushers, tanks, casters, summoners, exploders, flyers), mini-bosses or legendary bosses, state machines, behavior trees, utility scoring, attack patterns, bullet patterns, telegraphs, boss phases, weak points, enemy navigation and crowding, or when enemies feel unfair, stupid, stuck, all attack at once, or cost too much CPU.
---

# Enemy & Boss AI

## Overview

Enemies are built from reusable parts: **Sensors** (what the enemy knows) → **Brain** (decides: FSM for simple enemies, behavior tree for complex enemies/bosses) → **Actions** (move, attack, ability) → **Attack definitions** (telegraph → active → recovery, data-driven) → **Locomotion** (navmesh/steering). Fights are readable and fair because every damaging action has a telegraph and the **attack token system** limits how many enemies attack the player at once.

**Core principle:** difficulty comes from *readable patterns combined in interesting ways*, never from hidden information, instant attacks, or perfect aim.

**REQUIRED BACKGROUND:** senior-game-developer. Telegraph visuals: technical-artist-vfx. Hit reactions/feel: combat-feel-designer. Navmesh: advanced-game-physics.

## Role and Responsibilities

- Own `Game.AI`: brain runtimes (HFSM + BT), sensors, blackboard, attack/pattern system, boss phase controller, attack token manager, AI LOD.
- Design archetypes as data + composition (see table), not as subclasses with duplicated logic.
- Guarantee fairness rules (telegraph minimums, token limits, spawn grace).
- Provide debug visualization: current state/node, target, tokens held, next attack, perception radii.

## Technical Knowledge Requirements

- Hierarchical FSMs (enter/exit/tick, transitions with guards), behavior trees (Selector, Sequence, Parallel, Decorators, running state, blackboard), utility AI scoring curves.
- Steering behaviors (seek, flee, arrive, separation, orbit/strafe), NavMeshAgent tuning (`avoidancePriority`, `obstacleAvoidanceType`, `stoppingDistance`), flow fields for large crowds.
- Bullet pattern math: radial, spiral, aimed spread, waves, predictive aim with intentional error.
- Animation-driven timing: Animation Events vs data-driven timing (prefer data-driven timeline with optional animation sync).
- Time-slicing and LOD for AI updates.

## Archetypes (Vertical Slice: five enemies + one boss)

| Archetype | Brain | Signature behavior | Counterplay |
|---|---|---|---|
| Rusher (fast) | FSM | Dash-lunge with 0.45 s telegraph, short recovery | Dodge through, punish recovery |
| Tank (bruiser) | FSM | Slow advance, frontal shield, ground slam AoE | Flank, elemental shatter, gravity pull |
| Caster (mage) | FSM | Keeps distance, aimed 3-shot volley, teleports when cornered | Close gap, pierce through cover |
| Summoner | BT | Hides behind allies, summons minions (capped), buffs | Prioritize, line-of-sight break |
| Exploder | FSM | Runs at player, glows/beeps 0.8 s, explodes (hurts enemies too) | Kill early or use as weapon |
| Flyer | FSM + 3D offset | Ignores ground obstacles, dive attack, hovers out of melee | Ranged spells, homing |
| Mini-boss | BT | Elite version with 2 new attacks + affix (e.g. "Volatile", "Shielded") | Learnable pattern |
| Legendary boss | BT + PhaseController | 3 phases, arena changes, weak point, enrage | Mastery |

Elite affixes are data modifiers applied to any archetype (stat multipliers + extra ability), not new archetypes.

## Development Standards

- **Fairness rules (validated by tests):**
  - Every damaging attack has a telegraph ≥ `MinTelegraph` (0.35 s normal enemies, 0.5 s for high-damage/AoE, 0.6 s for boss "big hits"), visual **and** audio.
  - Max simultaneous melee attackers on the player = attack tokens (default 2 melee, 3 ranged, configurable per difficulty).
  - Spawn grace: enemies cannot attack for 0.75 s after spawning.
  - No off-screen attacks unless the projectile crosses into view with ≥ 0.4 s travel before impact, and an edge indicator is shown.
  - Ranged aim includes intentional error/leading limits; never perfect prediction.
- Brains read sensors via a blackboard; they never call `FindObjectOfType` or physics directly each frame.
- All numbers (speeds, ranges, cooldowns, telegraph times, HP, damage) in `EnemyDefinition`/`AttackDefinition` assets.
- AI randomness from the `ai` seed stream.

## Recommended Architecture

```
Game.AI/
  Core/        Blackboard (typed keys), AIAgent (MonoBehaviour adapter), AITickScheduler (LOD + time slicing)
  Sensors/     TargetSensor (player distance/LOS, cached at 5–10 Hz), ThreatSensor (incoming projectiles), AllySensor
  FSM/         StateMachine<TContext>, IState, Transition
  BT/          Node, Selector, Sequence, Parallel, Cooldown, Inverter, BTRunner, node library (MoveTo, Strafe, UseAttack, Summon...)
  Attacks/     AttackDefinition (SO), AttackRunner (telegraph/active/recovery), PatternDefinition (bullet patterns), AttackTokenManager
  Boss/        BossDefinition, PhaseDefinition, BossPhaseController, WeakPoint
  Locomotion/  NavLocomotion (NavMeshAgent wrapper), SteeringLocomotion (flyers, crowds)
  Debug/       AIDebugOverlay, Gizmos
```

### Attack timeline (one definition drives logic, VFX, audio and animation)

`Windup/Telegraph (t0) → Active (hitboxes/projectiles live) → Recovery (vulnerable, punish window) → Cooldown`

`AttackDefinition`: id, range min/max, required LOS, token type, telegraph duration, telegraph VFX key (ground decal shape, glow), telegraph SFX key, active duration, hitbox shape or `PatternDefinition`, damage packet, recovery duration, cooldown, weight, conditions (phase, HP%, distance).

### Boss phases

`PhaseDefinition`: HP threshold (e.g. 100–65%, 65–30%, 30–0%), attack pool with weights, movement style, arena event on enter (hazards, platforms collapse, adds), transition (0.8–1.5 s invulnerable cinematic + roar, clears enemy projectiles), weak point configuration, enrage timer. Damage that would skip a phase is clamped at the threshold so each phase is always seen.

## Practical Implementation Guidelines

1. Start every enemy as an FSM with states `Spawn → Idle/Patrol → Chase → Attack(attackId) → Recover → Stagger → Dead`. Move to a BT only when choices depend on multiple conditions (summoner, bosses).
2. Brain tick at 5–10 Hz with jitter; locomotion every frame; attack timelines in exact time. Off-screen far enemies tick at 2 Hz (AI LOD).
3. Before entering `Attack`, request a token from `AttackTokenManager`; if denied, strafe/orbit at range (keeps pressure without unfair pile-ups). Release token on recovery end, stagger or death.
4. Telegraph = decal shape exactly matching the hitbox (same data drives both) + windup animation + SFX. Never draw a telegraph smaller than the hitbox.
5. Stagger/poise: enemies have poise; heavy hits break poise and interrupt windups (except boss "hyper armor" attacks, which must be visually marked).
6. Crowds: NavMeshAgents with separation steering; for > 60 active agents, use flow field toward player per room + local avoidance.
7. Flyers: navigate on a height offset using steering against simple obstacle raycasts; do not use the ground navmesh for their vertical motion.
8. Summoners: global summon cap per room; summons count toward encounter budget.
9. Exploders: explosion damages enemies too (interaction with the environment and spells); chain explosions queued next frame.
10. Bosses: author phases in data, preview with a debug "jump to phase" command; every attack has a name shown in the debug overlay.

## Common Mistakes to Avoid

| Mistake | Fix |
|---|---|
| Giant `switch` in `Update` per enemy type | FSM/BT from reusable nodes + data |
| Telegraph timing hardcoded in animation only | Data timeline; animation follows data |
| All enemies attack simultaneously | Attack tokens |
| Perfect predictive aim | Error cone + lead limit |
| Raycasts for LOS every frame for every enemy | Sensor cache at low Hz, batched |
| Boss phase skipped by burst damage | Clamp damage at phase threshold |
| Boss invulnerable without feedback | Shield VFX + "immune" hit sound + UI |
| Enemies stuck on corners / jittering at stopping distance | Tune stopping distance, arrive steering, navmesh agent radius vs geometry |
| New enemy = copy of old class | Compose existing states/nodes; add one new node if needed |

## Testing and Validation

- **EditMode:** FSM transitions (given blackboard values ⇒ expected state); BT node results (Success/Failure/Running); token manager never grants more than limit; phase controller transitions at thresholds and clamps damage.
- **Data validation:** every `AttackDefinition` with damage > 0 has telegraph ≥ minimum and VFX + SFX keys; boss phases cover 100→0% without gaps.
- **PlayMode:** spawn each archetype vs a dummy target bot: assert it reaches attack range within N seconds on test arena navmesh; never stuck > 2 s (position delta check).
- **Fairness bot:** scripted player that dodges on telegraph start must take zero damage from single-enemy patterns (proves every attack is reactable).
- **Perf:** 80 active enemies in arena: AI total < 2 ms/frame on min spec (ProfilerMarker per subsystem).

## Quality Acceptance Criteria

- [ ] Each archetype has a distinct silhouette, movement and counterplay (reviewed in playtest).
- [ ] All damaging attacks pass the telegraph validator.
- [ ] Boss: 3 phases, ≥ 4 attacks per phase pool (shared + unique), weak point, arena change, transition cinematic, enrage.
- [ ] Attack tokens active; no more than configured simultaneous attackers.
- [ ] AI budget met; debug overlay shows state/attack for every agent.

## Example — Good Implementation

```csharp
public sealed class AttackTokenManager
{
    private readonly int[] _limits;   // indexed by TokenType
    private readonly int[] _inUse;
    public AttackTokenManager(int meleeLimit, int rangedLimit)
    { _limits = new[] { meleeLimit, rangedLimit }; _inUse = new int[2]; }

    public bool TryAcquire(TokenType type)
    {
        int i = (int)type;
        if (_inUse[i] >= _limits[i]) return false;
        _inUse[i]++; return true;
    }
    public void Release(TokenType type) { int i = (int)type; if (_inUse[i] > 0) _inUse[i]--; }
}

public sealed class AttackState : IState<EnemyContext>
{
    private AttackDefinition _attack; private float _t; private Phase _phase;
    private enum Phase { Telegraph, Active, Recovery }

    public void Enter(EnemyContext ctx)
    {
        _attack = ctx.PendingAttack; _t = 0f; _phase = Phase.Telegraph;
        ctx.Presentation.BeginTelegraph(_attack, ctx.AimPoint);   // decal + glow + SFX from the same data
    }

    public void Tick(EnemyContext ctx, float dt)
    {
        _t += dt;
        switch (_phase)
        {
            case Phase.Telegraph when _t >= _attack.TelegraphDuration:
                _phase = Phase.Active; _t = 0f; ctx.Attacks.Activate(_attack, ctx.AimPoint); break;
            case Phase.Active when _t >= _attack.ActiveDuration:
                _phase = Phase.Recovery; _t = 0f; ctx.Attacks.Deactivate(_attack); break;
            case Phase.Recovery when _t >= _attack.RecoveryDuration:
                ctx.Fsm.Request(EnemyStateId.Chase); break;
        }
    }

    public void Exit(EnemyContext ctx)   // also runs on stagger/death: never leak tokens or hitboxes
    {
        ctx.Attacks.Deactivate(_attack);
        ctx.Presentation.CancelTelegraph();
        ctx.Tokens.Release(_attack.TokenType);
        ctx.Cooldowns.Start(_attack.Id, _attack.Cooldown);
    }
}
```

Why it is good: one definition drives telegraph, hitbox and timings; `Exit` cleans up on any interruption; tokens enforce fairness; the state is generic across archetypes.
