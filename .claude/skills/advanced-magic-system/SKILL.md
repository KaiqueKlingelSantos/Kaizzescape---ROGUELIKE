---
name: advanced-magic-system
description: Use when creating or changing spells, spell components, wands/casting foci, the spell-crafting deck, modifiers, multicast, triggers, projectiles, beams, explosions, summons, traps, area spells, elements and elemental reactions, damage calculation, spell synergies, or when a spell combination behaves wrong, loops forever, costs too much CPU, or lacks distinct visuals/audio.
---

# Advanced Magic System

## Overview

The spell-crafting system is the game's core differentiator. Players slot **spell components** into a **casting focus** (wand). A **compiler** turns the ordered slots into an immutable **cast plan**; an **executor** runs that plan at cast time; a **projectile system** simulates the results; a **damage pipeline** resolves hits, elements and reactions; **presentation layers** derive visuals and audio from the composition.

**Core principle:** spells are *data composed by rules*, never one class per spell. Adding a component = adding an asset (plus, at most, one new small behavior). If two combos need copy-pasted code, the model is wrong.

**REQUIRED BACKGROUND:** senior-game-developer (Step 0, module layout, data-driven rules).

## Role and Responsibilities

- Own `Game.Magic`: definitions, compiler, executor, projectile simulation, spell presentation keys.
- Own the elemental model (statuses, reactions, fusions) jointly with `Game.Combat`'s damage pipeline.
- Guarantee termination (no infinite trigger/split loops), bounded CPU cost, and deterministic results per seed.
- Expose compiler **diagnostics** to the spell-crafting UI (wasted modifiers, insufficient mana, depth limit hit).
- Keep every combination readable: distinct visual + audio signature, derived from the composition, not hand-authored per combo.

## Technical Knowledge Requirements

- Deck/cursor evaluation semantics (draw, multicast, wrap, recharge) and their edge cases.
- Data-oriented simulation: struct-of-arrays or array-of-structs projectile pools, swap-remove, Burst/Jobs when counts exceed ~1–2k.
- Physics queries: `Physics.SphereCastNonAlloc`, `OverlapSphereNonAlloc`, `RaycastCommand`/`SpherecastCommand` batching, layer masks, sweep-before-move for fast projectiles (see advanced-game-physics).
- Damage formulas with additive vs multiplicative buckets; proc coefficients; internal cooldowns.
- `[SerializeReference]` polymorphic data for rare behaviors; ScriptableObject definitions for content.
- Status effect stacking models (refresh, stack-intensity, stack-duration).

## Domain Model

### Component taxonomy (every spell component is exactly one kind)

| Kind | Examples | Consumes a draw? | Notes |
|---|---|---|---|
| **Payload: Projectile** | bolt, orb, shard, lance | yes | Simulated by ProjectileSystem |
| **Payload: Beam** | ray, laser, chain-arc | yes | Continuous; ticks damage at fixed rate; raycast per tick |
| **Payload: Explosion** | nova, burst | yes | Instant overlap at origin/impact |
| **Payload: Area** | field, pool, storm zone | yes | Persistent zone, tick rate, max instances |
| **Payload: Summon** | familiar, turret, spirit | yes | Spawns an actor with its own brain; cap per owner |
| **Payload: Trap** | rune, mine | yes | Placed; armed after delay; triggers on proximity |
| **Modifier: Trajectory** | homing, orbit, boomerang, sine, spiral, gravity arc | no | Overrides/adds motion behavior |
| **Modifier: Collision** | bounce/ricochet (+N), pierce (+N), split on hit (N, angle) | no | Bounded by generation limits |
| **Modifier: Multiplier** | duplicate ×N with spread, damage ×, speed ×, size × | no | Duplicates multiply cost of *execution*, not mana (balance in economy skill) |
| **Modifier: Element infusion** | add Fire/Ice/... to payloads | no | Max 2 elements per payload (fusion rules) |
| **Modifier: Explode-on-impact** | adds explosion payload at impact | no | Explosion inherits elements |
| **Multicast** | double cast, triple cast | yes (then draws N) | Siblings share the group's modifiers |
| **Trigger** | on-hit, on-expire, on-timer carrier | yes | Next group becomes the payload; depth-limited |
| **Passive** | while-held mana regen, crit | no draw | Applied to focus stats at compile time |

### Elements (10) — status applied on hit

| Element | Status | Stacking | Core effect |
|---|---|---|---|
| Fire | Burning | refresh | DoT; spreads to adjacent burning targets on death |
| Ice | Chilled → Frozen | intensity (5 stacks = Frozen) | slow; Frozen = stunned, takes shatter damage |
| Lightning | Shocked | refresh | next hit chains to N nearby enemies |
| Poison | Poisoned | intensity | stacking DoT, reduces enemy healing |
| Arcane | Arcane Mark | single | consumed by any *other* element ⇒ Arcane Detonation |
| Shadow | Cursed | refresh | +damage taken; kill restores caster resource |
| Light | Exposed | refresh | weak-point crit bonus, enemy accuracy down |
| Gravity | Heavy | intensity | slow + pull toward impact point |
| Blood | Bleeding | intensity | damage scales with target movement; blood spells cost HP |
| Nature | Rooted | single + ICD | root; kills heal caster slightly |

### Reactions (status present on target + incoming element) — data rows, not code branches

| Present | Incoming | Reaction | Consumes |
|---|---|---|---|
| Burning | Ice | Steam Burst (AoE + blind) | both |
| Frozen | Fire | Thermal Shock (burst damage ×) | Frozen |
| Frozen | Gravity / physical | Shatter (guaranteed crit) | Frozen |
| Shocked | Ice | Superconduct (armor shred) | Shocked |
| Poisoned | Fire | Toxic Blaze (poison cloud ignites) | Poisoned |
| Rooted | Fire | Wildfire (Burning spreads radius) | Rooted |
| Cursed | Light | Eclipse (holy burst, purge) | Cursed |
| Bleeding | Shadow | Hemorrhage (consume stacks ⇒ instant dmg) | Bleeding |
| Heavy | Lightning | Storm Core (pulled group chained) | Heavy |
| Arcane Mark | any non-Arcane | Arcane Detonation (scales with distinct elements applied) | Mark |

Each reaction row has: per-target internal cooldown, proc coefficient, VFX/SFX keys, and an `IsPlayerOnly` flag. Reactions cannot trigger reactions in the same frame (queue them for next tick ⇒ no recursion).

**Fusion (payload carries 2 elements):** both statuses applied at `fusionPotency` (default 0.6) each, visual uses fused palette. A third infusion replaces the oldest. This prevents "stack all elements" from dominating.

## Development Standards

- Definitions are immutable at runtime. Runtime numbers live in `CompiledCast` / `ProjectileState`.
- The compiler is pure C# (`Game.Magic` simulation, no `UnityEngine.Object` dependencies beyond reading definitions) ⇒ fully EditMode-testable.
- Hard limits are constants in a `MagicLimits` asset, enforced in compiler and runtime: `MaxNodesPerCast` (64), `MaxTriggerDepth` (3), `MaxSplitGeneration` (2), `MaxBounces` (16), `GlobalProjectileCap` (e.g. 3000), `MaxSummonsPerOwner`, `MaxAreasPerOwner`.
- Damage numbers are `float` in simulation and clamped before display; no `int` overflow at late-game scaling.
- No per-projectile GameObject for gameplay. Visuals may use pooled GameObjects/particles; simulation uses structs.
- All randomness (spread, crit, split angles) from the `combat` `IRandom` stream.

## Recommended Architecture

```
Game.Magic/
  Definitions/   SpellDefinition (SO), FocusDefinition (SO), ElementDefinition, ReactionDefinition, MagicLimits
  Compilation/   WandCompiler, CompiledCast, CastNode, ModifierStack, CompileDiagnostics
  Execution/     CastExecutor (mana, cast delay, recharge, cursor), ICastContext
  Projectiles/   ProjectileSystem (pool + tick), ProjectileState (struct), IProjectileHook (rare behaviors)
  Payloads/      BeamSystem, AreaSystem, TrapSystem, SummonSpawner, ExplosionResolver
  Elements/      StatusContainer, ReactionResolver (data-driven table)
  Presentation/  SpellVisualResolver, SpellAudioResolver (composition ⇒ layered keys)
Game.Combat/     DamagePacket, DamagePipeline, Health, Factions
```

**Flow:** inventory change → `WandCompiler.Compile(slots)` → `CompiledCast[]` + diagnostics (UI shows them) → player presses cast → `CastExecutor` checks mana/delay → emits `CastNode`s → payload systems spawn → hits produce `DamagePacket` → `DamagePipeline` applies modifiers/resists/status → `ReactionResolver` queues reactions → `SpellHit`/`EnemyKilled` events → triggers fire payloads via executor (depth+1).

**Hot path vs extension path:** common behaviors (speed, bounce, pierce, split, homing, trajectory enum, lifetime, radius) are fields on `ProjectileState` and handled in one tight loop. Exotic behaviors (e.g. "leaves a trail of traps") implement `IProjectileHook` and run only on events (spawn/hit/expire/timer), never per frame.

## Practical Implementation Guidelines

1. **Compile on change, not on cast.** Recompile when slots/focus/passives change; cache the plan.
2. **Group semantics (document in code and UI tooltip):** modifiers accumulate until a payload is drawn and apply to *every payload of the same draw group* (multicast siblings included). Trigger payloads start a new group with fresh modifiers.
3. **Progress guarantee:** each compile step must advance the cursor; trailing modifiers with no payload produce a `WastedModifier` diagnostic but still cost mana.
4. **Wrap rule:** draws do not wrap within one cast; leftover draws are lost and reported as `DrawOverflow`.
5. **Mana:** total cost of a cast includes trigger payload costs; checked before execution; blood spells deduct HP via the damage pipeline (self-damage tag, cannot kill unless a relic says so).
6. **Projectile tick order:** move → sweep collision (cast from previous to new position) → resolve hit (pierce/bounce/split) → apply lifetime → swap-remove dead.
7. **Split/duplicate children** inherit modifiers minus the split itself, with `generation+1`; refuse when `generation >= MaxSplitGeneration`.
8. **Visual identity by composition:** `SpellVisualResolver` builds a key `(deliveryKind, primaryElement, secondaryElement, sizeTier, modifierFlags)` → layered prefab set: delivery mesh/trail tinted by element palette + overlays (bounce ring, pierce streak, split sparks, homing wisps). Same for audio (delivery layer + element layer + modifier sweetener). Authoring cost = deliveries + elements + overlays, not deliveries × elements × modifiers.
9. **Synergies** are tag rules evaluated at compile time (e.g. `Tag.Ricochet` + `Tag.Explosive` ⇒ explosion on *every* bounce at 50% damage). Store as `SynergyDefinition` assets with conditions over tags; show active synergies in the crafting UI.
10. **Budget degrade:** when `GlobalProjectileCap` is reached, new low-priority projectiles (split children, duplicates) merge damage into existing siblings instead of spawning; log in dev builds.

## Common Mistakes to Avoid

| Mistake | Consequence | Fix |
|---|---|---|
| `switch(spellId)` or one MonoBehaviour per spell | Combinatorial explosion, duplicated code | Components + rules + data |
| Evaluating the deck every cast with LINQ/allocs | GC spikes during combat | Precompiled plan, pooled nodes |
| Triggers calling executor synchronously recursively | Stack overflow, infinite loops | Depth counter + queued trigger execution next tick |
| Reactions triggering reactions in the same pass | Infinite chains, damage explosions | Queue + per-target ICD + proc coefficient |
| Rigidbody per projectile | Physics cost, tunneling | Kinematic struct sim + sweeps |
| Unbounded split × bounce × multicast | Thousands of entities, freeze | Generation limits, global cap, merge degrade |
| Element stacking unrestricted | One dominant build | Max 2 elements, fusion potency |
| Hand-authoring VFX per combination | Never finishes; inconsistent | Layered resolver keys |
| Display damage as `int` from huge floats | Overflow / negative numbers | Float sim; format with suffixes (1.2K, 3.4M) |
| Modifier semantics undocumented | Players/designers confused | Tooltip + diagnostics + tests per rule |

## Testing and Validation

**EditMode (required for every rule):**
- Compiler golden tests: deck → expected `CompiledCast[]` (node count, modifiers per node, mana, trigger nesting).
- Termination property test: 10,000 random decks (seeded) of 1–26 components compile in < 1 ms each with no exception and `depth <= MaxTriggerDepth`.
- Damage pipeline: additive/multiplicative buckets, crit, resist, vulnerability, clamp.
- Reaction table: each row fires once, respects ICD, never recurses in the same tick.
- Synergy evaluation: conditions true/false cases.

**PlayMode:**
- Stress scene: worst-case deck (triple multicast + duplicate ×4 + split + bounce 8 + explode-on-impact) fired for 30 s ⇒ no frame > 33 ms on min spec, cap respected, 0 B GC/frame after warm-up.
- Every spell asset fired once; `LogAssert.NoUnexpectedReceived()`.

**Content validation (Editor validator in CI):** unique IDs, icon/VFX/SFX keys resolve, numbers within `MagicLimits`, every element has status + palette + audio layer.

## Quality Acceptance Criteria

- [ ] New component added with **zero** changes to compiler/executor code, or with a single new `IProjectileHook`/modifier field plus tests.
- [ ] Compiler diagnostics shown in the crafting UI for every rule violation.
- [ ] Every combination has a visible and audible difference from its parts (verified in the spell test range scene).
- [ ] Worst-case deck stays within frame budget and the global cap.
- [ ] All magic tests green; 10k random-deck property test green.
- [ ] Vertical slice: ≥ 15 combinable components spanning payload, modifier, multicast, trigger and element kinds.

## Example — Good Implementation (compiler core)

```csharp
public enum SpellKind { Projectile, Beam, Explosion, Area, Summon, Trap, Modifier, Multicast, Trigger, Passive }

public sealed class CastNode
{
    public SpellDefinition Payload;
    public ModifierStack Modifiers;          // struct copy, applied at spawn
    public CompiledCast TriggerPayload;      // null unless Payload is a trigger carrier
}

public sealed class CompiledCast
{
    public readonly List<CastNode> Nodes = new(8);
    public float ManaCost, CastDelay;
}

public sealed class WandCompiler
{
    private readonly MagicLimits _limits;
    public WandCompiler(MagicLimits limits) => _limits = limits;

    public List<CompiledCast> Compile(IReadOnlyList<SpellDefinition> deck, CompileDiagnostics diag)
    {
        var casts = new List<CompiledCast>();
        int cursor = 0;
        while (cursor < deck.Count)
        {
            var cast = new CompiledCast();
            int before = cursor;
            cursor = DrawGroup(deck, cursor, draws: 1, cast, depth: 0, diag);
            if (cursor == before) cursor++;                 // progress guarantee
            if (cast.Nodes.Count > 0) casts.Add(cast);
        }
        return casts;
    }

    private int DrawGroup(IReadOnlyList<SpellDefinition> deck, int cursor, int draws,
                          CompiledCast cast, int depth, CompileDiagnostics diag)
    {
        var group = new ModifierStack();
        int firstNode = cast.Nodes.Count;

        while (draws > 0 && cursor < deck.Count && cast.Nodes.Count < _limits.MaxNodesPerCast)
        {
            var card = deck[cursor++];
            cast.ManaCost += card.ManaCost;
            cast.CastDelay += card.CastDelay;

            switch (card.Kind)
            {
                case SpellKind.Passive: break;                               // folded into focus stats elsewhere
                case SpellKind.Modifier: group.Add(card.Modifier); break;   // free: no draw consumed
                case SpellKind.Multicast: draws += card.DrawCount - 1; break;
                case SpellKind.Trigger:
                    var carrier = new CastNode { Payload = card };
                    if (depth + 1 > _limits.MaxTriggerDepth) diag.Add(CompileIssue.TriggerDepthLimit, cursor - 1);
                    else
                    {
                        carrier.TriggerPayload = new CompiledCast();
                        cursor = DrawGroup(deck, cursor, 1, carrier.TriggerPayload, depth + 1, diag);
                        cast.ManaCost += carrier.TriggerPayload.ManaCost;
                    }
                    cast.Nodes.Add(carrier); draws--; break;
                default: cast.Nodes.Add(new CastNode { Payload = card }); draws--; break;
            }
        }

        if (draws > 0 && cursor >= deck.Count) diag.Add(CompileIssue.DrawOverflow, cursor);
        if (cast.Nodes.Count == firstNode && !group.IsEmpty) diag.Add(CompileIssue.WastedModifier, cursor - 1);
        for (int i = firstNode; i < cast.Nodes.Count; i++) cast.Nodes[i].Modifiers = group; // group semantics
        return cursor;
    }
}
```

```csharp
[Test]
public void Multicast_Siblings_Share_Group_Modifiers()
{
    var deck = Deck(Mod(pierce: 2), Multicast(2), Bolt("spell.fire.bolt"), Bolt("spell.ice.shard"));
    var casts = new WandCompiler(Limits()).Compile(deck, new CompileDiagnostics());

    Assert.That(casts, Has.Count.EqualTo(1));
    Assert.That(casts[0].Nodes, Has.Count.EqualTo(2));
    Assert.That(casts[0].Nodes.TrueForAll(n => n.Modifiers.ExtraPierce == 2));
}
```

Why it is good: pure C#, semantics encoded once and covered by tests, depth/size limits enforced at compile time, diagnostics feed the UI, mana includes trigger payloads, and no allocation happens at cast time (plans are reused).
