# KAIZZESCAPE — Character Animation Guidelines

> Status: **spec for Stage 3** (owner approval 2026-12-15), written before the clips. Applies to the six heroes; Kaizz is the reference.
> Read with `CHARACTER_ASSET_PIPELINE.md` (skeleton, files, runtime) and the combat-feel rules in `docs/ART_BIBLE.md` §9 ("act on press": gameplay never waits for an animation).

## 1. Principles

1. **Gameplay timing is data, animation follows it.** The projectile spawns on the press frame, the dash moves the hero for `FEEL.dashDuration`, the strike hits on the press frame (`src/data/balance.ts`). Clips are cosmetic and are scaled or cut to fit those timings, never the reverse.
2. **Readable at gameplay distance.** Poses are pushed (bigger arcs, clear silhouettes): from the iso camera a hero is 80–200 px tall. Small acting (fingers, face) is for the select, the Hearth and portraits.
3. **The procedural layer stays on top.** Lean from speed and acceleration, impact squash and the hit flash (`render/procAnim.ts`, `render/entities.ts`) keep working on skinned heroes, applied to the model's body group above the skeleton. What clips now do instead of code: breathing, hand bob and cast lift, cape and tail sway.
4. **No flashing from animation.** Nothing an animation drives may change brightness faster than 3 Hz, and everything honors "Reduce flashing" (`docs/ART_BIBLE.md` §11). See §6.
5. **Original.** Poses come from the heroes' own props and stories (`CHARACTER_ROSTER.md` §2); no pose or move is copied from another game's character.

## 2. Skeleton axes (for authoring)

The skeleton and names are in `CHARACTER_ASSET_PIPELINE.md` §5. Bone rolls are fixed by the skeleton script so poses mean the same thing on every bone:

- **Local X bends the joint forward:** a positive rotation about a bone's local X moves its tip toward the hero's front. Spine forward, hip forward (leg swings ahead), shoulder forward (arm swings ahead), elbow bends the forearm forward. The **knee bends with a negative** X (the shin folds back).
- **Arms:** a positive local Z on `upperarm_L` and on `upperarm_R` raises the arm sideways (the pose library mirrors left to right, so authors write one value for both).
- **Hands and fingers:** local Z points out of the palm, so a positive X curls the fingers into a fist.
- **Feet:** a positive X lifts the toes.
- The rest pose is the A-pose of the pipeline document; every clip is authored as rotations from it.

## 3. Clips

Frame rate 30 fps. "Base" clips replace each other on the base layer; "overlay" clips are additive and play on top of whatever the base layer shows (the delta from their first frame is added), so a cast does not stop the run.

| Clip | Layer | Loop | Length | Plays when | Content (Kaizz) |
|---|---|---|---|---|---|
| `idle` | base | yes | 3.2 s | standing still | breath in the chest, small weight shift, loom forearm held across the body, shuttle loose in the right hand, cowl tail settling |
| `idle_flourish` | base | no | 2.4 s | select and Hearth only, every 9–14 s of idle | lifts the loom forearm and plucks a warp thread with the shuttle's tip, a small wry smile |
| `run` | base | yes | 0.6 s | moving; playback rate scaled by ground speed (§4) | two mirrored 9-frame steps (3-frame stance: heel contact, the knee taking the weight, heel rising, toe-off; then flight); leaning run, loom forearm kept up as a guard, shuttle arm pumping against the right leg, cowl tail streaming back |
| `dash` | base | no | 0.32 s | dash starts | push off the right ball, a 0.2 s low glide matching `FEEL.dashDuration` (lead foot skimming the floor, trail leg stretched back), the left foot plants and the body rises; cowl tail whips |
| `death` | base | no | 1.2 s | the player dies | a jolt back, the knees buckle with the feet planted, falls onto the right side (lower arm along the floor past the head, upper arm draped forward); holds the last frame |
| `entrance` | base | no | 1.4 s | the select opens (first view) and the Hearth | steps in from 0.32 m behind the spot (left foot planted, right steps through and plants, left joins), straightens, loom forearm settles |
| `select` | base | no | 1.2 s | the hero is focused in the select | turns to the camera, raises the loom forearm, threads lit; back to `idle` |
| `victory` | base | no | 2.2 s | authored at Stage 3, wired to the results and Hearth scenes in Stage 6 | snaps a thread taut between the two hands, grin |
| `defeat` | base | no | 2.0 s | authored at Stage 3, wired in Stage 6 | kneels, the threads go slack, head down |
| `cast` | overlay | no | 0.3 s | every player cast event | the shuttle arm thrusts toward the aim, the loom forearm lifts; raise 0.05 s, hold 0.06 s, release ≈ 0.19 s (`ANIMATION.cast`) |
| `strike` | overlay | no | 0.34 s | every player strike event (cooldown 0.36 s) | a flat sweep of the loom forearm across the front, the 120° strike arc |
| `hit` | overlay | no | 0.3 s | the player takes damage | flinch back, head turns away |

### 3.1 Authoring tools (`art/blender/kzs/anim.py`, `art/blender/build.py`)

- **Planted feet are solved, not eyeballed.** `leg_ik` returns the thigh, shin and foot rotations that put an ankle at a floor position for given hips offsets (two-bone solve in the leg's plane, knee bending back, foot angle to the floor as a parameter). `ankle_on_ball` gives the ankle for a heel-up foot whose ball is on the floor (the toe bone counter-rotates to keep the toes flat). `idle` shifts its weight with the thighs counter-rotated so the feet do not slide.
- **The rest sole is flat.** The heel, ball and toe hull nodes are placed so the rest mesh's sole is within a few millimetres of z = 0 on both LODs (the two Skin subdivision levels round the hull differently, so the heel drop is per LOD, `HEEL_DROP`).
- **Base clips key the whole skeleton** at every key (`build_action(full=True)`), so a clip never inherits a bone that the previous clip left posed, in Blender or in the game. Overlays key only the bones they move.
- **Floor pass.** After the clips are built, every frame of every base clip (`GROUNDED`) is sampled on the gameplay mesh (LOD1); where it dips below the floor, the hips are lifted by exactly that much on that frame. Authored keys already meet the floor, so the pass only catches frames between keys (a knee meeting the floor while kneeling, the fall in `death`). A new key reshapes the hips curve between keys and can dip a neighbouring frame, so the pass runs again, at most `FLOOR_PASSES` (4) times, until no frame dips (added with Ilunë; a clip whose first pass leaves no dip is keyed exactly as by one pass, and the files of the five earlier heroes rebuild byte for byte). The build log prints the largest total lift per clip, then the sole check (criterion N5).
- **Run speed.** The planted foot travels about 0.2 m a frame during the stance, so the clip's ground speed at playback rate 1 is 6.0 m/s (measured from the stance keys). §4 scales the rate from it.

`victory` and `defeat` exist in the file from Stage 3 and can be previewed in the dev gallery; no screen plays them until the results and Hearth scenes show the 3D hero (Stage 6). This is stated in the report; it is not hidden.

## 4. Runtime rules (`HeroAnimator`, `src/render/heroAnimator.ts`)

All numbers below are data in `src/data/heroAssets.ts` (`HERO_ANIMATION`).

- **Base state** from the game state, in this priority: death > dash > a playing one-shot (`entrance`, `select`, `idle_flourish`, `victory`, `defeat`) > run > idle. A one-shot that ends returns to `idle` or `run`; `victory` and `defeat` hold their last frame instead. A one-shot that loses the base layer to a dash or a death is dropped, not resumed mid-clip afterwards.
- **Idle and run:** run starts above 0.6 m/s of ground speed and stops below 0.3 m/s (hysteresis, so the hero never flickers between the two). Run playback rate = speed ÷ 6.0 m/s (the clip's ground speed at rate 1, §3.1; Kaizz's `moveSpeed` 6.4 m/s plays it at 1.07), clamped to 0.6–1.5.
- **Legs that follow the floor (all six heroes; `data/gait.ts`, `render/gait.ts`, `render/heroLegs.ts`):** a hero with a gait does not take the legs from the clips while it stands or goes. A foot that carries weight is held by the floor; the next step goes where the body is heading; hips, knees and heels are solved from there. `idle` and `run` give the arms and torso as one mix by speed, `run` in step with the feet. `dash`, `death` and scenes keep their clips whole. Rules and reasons: `docs/character-movement/PROTOTYPE_SPEC.md`. Each hero has its own numbers (`docs/character-movement/HERO_GAITS.md`). Sefa does not step: her legs hang and swing (`HOVERS`, `render/heroHover.ts`). What hangs from the hips follows the new legs (`render/heroCloth.ts`): a gown opens for whatever part of a leg is farthest out, a train lies behind the way the hero goes, a thread stays tied at both ends. A model without a gait follows the two rules around this one.
- **Crossfades:** 0.15 s between base clips, 0.06 s into `dash` (it must read on the press frame), 0.1 s into `death`.
- **Overlays:** `cast`, `strike` and `hit` restart on every event, at full weight, and fade out over their last 0.08 s. Several can overlap (a cast during a hit).
- **Frozen:** while the hero is frozen the animator stops advancing time, like the procedural layer does.
- **Pause and hit stop:** the animator advances with the same delta time as the world view, so it stops when the world stops.
- **Expressions** (LOD0 only, the face is not modeled on LOD1): each clip names a target expression, blended over 0.12 s. A base clip with its own face wins: `select` → determined; `death` and `defeat` → defeat; `victory` → joy; `entrance` → surprise for its first half, then free; `idle_flourish` → joy at 40%. Otherwise the highest-priority active overlay sets the face: `hit` → hurt, then `cast` → determined, then `strike` → determined. With none of these the face is neutral.
- **Where each clip plays:** in runs, the base clips follow the game state and the three overlays follow the sim events (`cast`, `playerStrike`, a hit flash). `idle_flourish` plays only where the hero stands idle for long (the hero select, later the Hearth), every 9–14 s; never in a run. In the select, the first focus on a hero plays `entrance`, every later focus plays `select`; neither plays under Reduce motion. Locked heroes are stone statues and stay procedural (no skinned model, no animator).
- **Run start:** a run waits for the hero's file at most `HERO_ASSETS.loadTimeout` s (pipeline §10), so the run's first frame already has the right model and no swap happens mid-fight.
- **Blink** (LOD0): every 2.6–5.4 s, 0.14 s long, from a per-instance sequence (no randomness from the run's seed streams, which belong to the simulation). A blink goes rest → `blink_half` → `blink` (two shape keys of 34° each): a single linear morph of the 68° lid rotation would cut through the eyeball at mid-blink.

## 5. Sockets and props

- `parts.handL` and `parts.handR` of the skinned rig are the `socket_hand_L/R` bones, so any code that reads a cast origin keeps working. Code that **moves** those parts (the procedural hand bob and cast lift) skips rigs that have an animator.
- Props are rigid parts of the mesh, weighted to one bone (Kaizz: the loom frame to `forearm_L`, the shuttle to `hand_R`). No prop is a separate object, so props cost no extra draw call.

## 6. Light from animation (flashing)

- **Eyes:** Kaizz's eyes glow only while casting (`CHARACTER_DESIGN_GUIDELINES.md` §3). The glow follows the cast events through a smoothed envelope that rises in 0.05 s, holds 0.35 s after the last cast and falls over 0.6 s, so rapid casting holds a steady glow instead of blinking with each cast (the fire rate can exceed 3 casts a second). Intensity goes from `eyesRest` 0.3 to `eyesCast` 1.1. Peak intensity stays under the bloom threshold: 1.1 × the brightest hero accent's linear luminance (Kaizz, 0.756) = 0.83, below 0.85 × the lowest bloom threshold in the game (1.0), so the eyes never bloom on their own. Under "Reduce flashing" the eyes stay at the constant rest level.
- **Evidence** (`tests/hero-animator.test.ts`): for cast intervals from 0.05 s to 1.5 s, the envelope never has more than 6 turning points (3 full swings) in any 1 s window, counting only swings above 10% of its range; a steady stream of casts holds it flat; under Reduce flashing it never changes; the bloom bound above is computed from the data. A mutation of the envelope (fall 0.1 s, hold 0.05 s) makes the swing test fail.
- **Threads:** the loom's warp threads keep a constant glow.
- **Victory light motes** (Stage 6): at most 3 Hz, none under Reduce flashing.

## 7. Acceptance criteria (animation part of Stage 3)

| # | Criterion | Evidence | Status (character step K5) |
|---|---|---|---|
| N1 | All 12 clips exist in `kaizz.glb` with the lengths of §3 (±1 frame) | validator output in `npm test` | **Done.** The validator checks all 12 clips and their lengths in `npm test` (`tests/hero-asset-spec.test.ts`) |
| N2 | The base-state choice and the idle/run hysteresis are pure functions with unit tests (written first) | Vitest | **Done.** `tests/hero-animator.test.ts`, written first |
| N3 | A cast and a strike start their overlay on the event's frame; the projectile and the hit do not wait for them (sim unchanged) | unit test on the animator; E2E run | **Done.** `tests/hero-animator.test.ts` and `tests/entity-hero.test.ts` (overlay weight 1 on the event's frame); the sim is untouched; E2E run |
| N4 | The eye glow cannot modulate faster than 3 Hz, and is constant under Reduce flashing | unit test on the envelope | **Done.** `tests/hero-animator.test.ts`: at most 6 turning points per 1 s window, with a mutation check; constant under Reduce flashing |
| N5 | No foot or prop pops through the floor in any base clip (`idle`, `idle_flourish`, `run`, `dash`, `death`, `entrance`, `select`, `victory`, `defeat`): the gameplay mesh stays at or above z = 0 at every sampled frame | build-time floor pass and sole check in the Blender script, printed in the build log | **Done.** Build report: `sole_check_min_z` is 0.0001–0.0005 m on every base clip; `floor_lift_max` lifts `death` 0.29 m, `defeat` 0.17 m and `entrance` 0.03 m, the others 0 |
| N6 | Captures show `idle`, `run`, `cast` and `select` in the game | `docs/visual/k3/` | **Done.** `docs/visual/k3/run-idle-run-cast-strike-hit.jpg` (idle, run, cast), `select-1920.jpg` (select) |
