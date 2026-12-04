---
name: combat-feel-designer
description: Use when tuning or implementing how combat feels - player movement, acceleration, dodge/dash and invulnerability frames, aiming (mouse and gamepad), aim assist, cast responsiveness, input buffering, hit stop, screen shake, hit flash, knockback, recoil, camera behavior, damage feedback - or when combat feels floaty, laggy, mushy, unresponsive, unfair or visually noisy.
---

# Combat Feel Designer

## Overview

"Game feel" is the sum of **responsiveness** (input → visible reaction within one frame), **clarity** (the player always knows what happened and why), and **impact** (layered feedback scaled to importance). All feel parameters live in data (`FeelProfile`) and are tunable live in Play Mode.

**Core principle:** input is sacred — act on the press frame, buffer what can't execute yet, and never let feedback (hit stop, shake, animation) delay or hide control.

**REQUIRED BACKGROUND:** senior-game-developer. Visual layers: technical-artist-vfx. Audio layers: audio-systems-designer. Controller physics: advanced-game-physics.

## Role and Responsibilities

- Own `FeelProfile` data and the feedback services: hit stop, camera shake/impulses, hit flash triggers, knockback, damage number styling rules, controller rumble.
- Own player locomotion, dodge, aim and cast responsiveness parameters (with physics and magic owners).
- Define feedback tiers (minor hit → crit → kill → elite kill → reaction → boss phase) and their layered responses.
- Provide accessibility controls (shake intensity, hit stop toggle, flash reduction, aim assist strength).

## Technical Knowledge Requirements

- Input System: actions, interactions, `performed` vs `started`, polling vs callbacks, device latency, `InputSystem.settings.updateMode` (dynamic vs fixed update) consequences.
- Frame timing: `Update` vs `FixedUpdate`, interpolation, why movement in `FixedUpdate` without interpolation feels jittery at high refresh rates.
- Cinemachine (check version: 2.x vs 3.x APIs differ): isometric follow camera, impulse sources/listeners, look-ahead.
- Easing/curves, critically damped springs for camera and UI.
- Animation cancel windows, root motion vs code-driven motion.
- Rumble: `Gamepad.SetMotorSpeeds` (stop on pause/focus loss).

## Reference Values (starting points, tune in playtests)

| Parameter | Value |
|---|---|
| Move speed | 6.5 m/s; accel to full in 0.06 s; decel in 0.05 s (snappy, not icy) |
| Turn | instant facing toward aim; legs blend to movement (8-way) |
| Dodge | 0.30 s, 5 m distance, i-frames 0.05–0.25 s, cooldown 0.7 s, 2 charges optional |
| Perfect dodge | dodge within 0.12 s before a hit lands ⇒ brief slow-mo 0.15 s + mana refund (rate-limited) |
| Input buffer | 0.15 s for dodge/cast pressed during lockouts |
| Cast | projectile spawns on the press frame (no windup for basic casts); heavy spells max 0.1 s windup with clear animation |
| Hit stop | minor hits: none globally (per-target 0.03 s freeze); crit 0.04 s; kill elite 0.06 s; reaction 0.05 s; boss phase 0.15 s; global hit stop rate-limited to once per 0.25 s |
| Screen shake | trauma model, trauma² → offset; max 0.35 m / 2°; decay 1.5/s; setting 0–100% |
| Knockback | impulse by weight class, ease-out over 0.15 s; bosses immune (show "unstoppable" feedback) |
| Damage flash | 0.06 s white on hit; 0.12 s red vignette pulse on player damage |

## Development Standards

- **Act on press:** casting and dodging trigger in the same frame as input (`started`/`performed` per action design) — never wait for animation events.
- **Buffer, don't drop:** inputs during lockouts are buffered (configurable window) and executed when allowed.
- **Aim on the gameplay plane:** mouse ray intersects a horizontal plane at the **projectile spawn height**, not the ground mesh or colliders (prevents parallax error in isometric view).
- **Gamepad aim:** right stick direction with radial deadzone (0.15) + response curve; aim assist = mild magnetism toward targets in a cone (≤ 8°), strength setting, never full lock; disabled for mouse.
- **Feedback scales with importance** (tiers above). Small hits must not spam global effects.
- **Feedback never hides threats:** shake/flash capped; enemy telegraphs remain readable during hit stop (telegraph timers pause consistently with the hit stop or run on unscaled time — choose one rule and apply it everywhere).
- **Hit stop never eats input:** inputs pressed during hit stop are buffered and execute right after.
- **Everything in `FeelProfile`** assets; live-tunable in Play Mode; changes recorded as asset diffs.

## Recommended Architecture

```
Game.Presentation/Feel/
  FeelProfile (SO)       — all parameters above, per character
  FeedbackRouter         — subscribes to combat events (Hit, Crit, Kill, Reaction, PlayerDamaged, PhaseChange) and dispatches by tier
  HitStopService         — global (rate-limited) and per-target freezes via an injectable clock
  CameraShakeService     — trauma model or Cinemachine Impulse wrapper; respects accessibility scale
  RumbleService          — gamepad motors, auto-stop on pause/focus loss
  DamageNumberStyler     — tier → style
Game.Actors/
  PlayerMotor            — accel/decel, dodge state, i-frames, input buffer
  AimService             — mouse plane projection, gamepad stick + aim assist, cursor/reticle
```

## Practical Implementation Guidelines

1. **Measure latency:** record input timestamp vs first frame where the projectile/dodge is visible (dev overlay); target ≤ 1 frame of game logic.
2. **Movement in Update with interpolated physics**, or a kinematic controller moved in `Update`; never visibly stutter at 144 Hz.
3. **Dodge:** commits direction from movement input (fallback: aim direction); i-frames shown subtly (afterimage/transparency); dodging through enemy projectiles feels good (whoosh + afterimage).
4. **Cast cadence:** cast delay and recharge from the compiled wand; show recharge on the reticle; auto-fire on hold with the same cadence.
5. **Impact layering:** for each tier define VFX key, SFX key, hit stop, shake, rumble, damage number style; route all through `FeedbackRouter` — no ad-hoc shakes scattered in code.
6. **Enemy hit reactions:** flinch animation additive layer, knockback by weight, per-target freeze; staggered enemies glow.
7. **Camera:** fixed isometric angle (e.g. 45° yaw, 50–55° pitch, orthographic or narrow FOV perspective — decide once), look-ahead toward aim 15–25% of screen, smooth damping; never rotate unexpectedly.
8. **Low-health:** heartbeat audio + vignette, not screen-filling red.

## Common Mistakes to Avoid

| Mistake | Fix |
|---|---|
| Waiting for animation event to spawn projectile | Spawn on press; animation is cosmetic |
| Mouse aim against ground colliders | Plane at spawn height |
| Global hit stop on every hit | Tiers + rate limit + per-target freeze |
| Shake on everything | Trauma tiers, cap, accessibility slider |
| Dodge i-frames for the whole dodge | Partial window; perfect dodge reward |
| Input dropped during hit stop/lockout | Input buffer |
| Physics-driven player with drift/ice | Kinematic controller with explicit accel/decel |
| Rumble left running after pause | Stop on pause/focus loss |

## Testing and Validation

- **EditMode:** `PlayerMotor` accel/decel curves reach target speed in configured time (simulated steps); input buffer executes within window and expires after; aim plane projection math; hit stop rate limiter.
- **PlayMode:** input via `InputTestFixture`: press cast ⇒ projectile exists same frame; press dodge during hit stop ⇒ dodge executes right after; dodge i-frames prevent damage only within window.
- **Feel review sessions:** side-by-side recordings at 60 and 144 Hz; checklist: responsiveness, clarity, impact, noise.
- **Accessibility:** shake 0% produces zero camera offset; hit stop toggle off produces no time freeze.

## Quality Acceptance Criteria

- [ ] Cast and dodge visible within one rendered frame of input.
- [ ] No input lost during hit stop or lockouts (tests).
- [ ] Mouse aim error < 0.1 m at any screen position (plane projection).
- [ ] Feedback tiers implemented via `FeedbackRouter`; no scattered ad-hoc effects.
- [ ] Accessibility sliders fully effective.
- [ ] Playtesters rate combat responsiveness ≥ 4/5.

## Example — Good Implementation

```csharp
// Isometric mouse aim: intersect a horizontal plane at projectile spawn height (not the ground).
public sealed class AimService
{
    private readonly Camera _cam;
    public AimService(Camera cam) => _cam = cam;

    public bool TryGetAimPoint(Vector2 screenPos, float spawnHeight, out Vector3 point)
    {
        var ray = _cam.ScreenPointToRay(screenPos);
        var plane = new Plane(Vector3.up, new Vector3(0f, spawnHeight, 0f));
        if (plane.Raycast(ray, out float enter)) { point = ray.GetPoint(enter); return true; }
        point = default; return false;
    }
}

// Global hit stop with rate limiting; inputs keep being read on unscaled time and are buffered by PlayerMotor.
public sealed class HitStopService
{
    private readonly IGameClock _clock;
    private float _until, _cooldownUntil;
    public HitStopService(IGameClock clock) => _clock = clock;

    public void Request(float duration, float rateLimit = 0.25f)
    {
        float now = _clock.UnscaledTime;
        if (duration <= 0f || now < _cooldownUntil) return;
        _until = Mathf.Max(_until, now + duration);
        _cooldownUntil = now + rateLimit;
        _clock.SimulationScale = 0f;      // gameplay clock only; UI/audio use unscaled time
    }

    public void Tick()                  // called from an unscaled Update
    {
        if (_clock.SimulationScale == 0f && _clock.UnscaledTime >= _until) _clock.SimulationScale = 1f;
    }
}
```

Why it is good: aim is correct anywhere on screen, and hit stop uses a gameplay clock (not `Time.timeScale` for everything), so UI, audio and input stay alive; rate limiting stops stutter from frequent hits.
