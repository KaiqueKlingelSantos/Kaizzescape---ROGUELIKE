# Fair combat: walls shelter, and nothing strikes unannounced

Status: implemented, awaiting the owner's review. Two gaps left by the combat audit (`docs/studio/MASTER_DEVELOPMENT_PLAN.md` §2).

## 1. Size of the problem

Measured 2026-12-24 on 40 floors (five biomes, eight seeds), with a player who wanders for the first 25 s of each fight without attacking, then the autopilot. Same script on the old and the new code; every floor was won on both:

| | Before | After |
|---|---|---|
| Swipes, slams and implosions that reached the player's place | 323 | 312 |
| ... that **hurt the player through a wall** | 3 | 0 |
| Attacks that travel (shots, charges, beams, waves) | 3,336 | 3,330 |
| ... begun outside a 16:9 screen | 26, unmarked | 24, marked |

The measurement also found an old bug: cover froze fights. Foes put at random around a standing hero, 75 places each (five biomes), that began no attack in the last seconds of 24:

| | Before | After |
|---|---|---|
| Nine ground foes | 60 of 675 | 1 of 675 |

The one left is a passage narrower than the foe's body (1.41 m against 1.6 m).

Rare for a player who wanders, and exactly what happens to one who takes cover behind a pillar on purpose. So: small changes, no new system.

## 2. Walls shelter

**Rule.** What leaves a body or bursts from a point stops at a wall. What comes up from the ground under a mark, or crosses the whole arena by design, does not.

| Stops at walls | Does not, on purpose |
|---|---|
| Swipe, slam, implosion (its burst and its pull), a glyph's blast. Already did: bombs, shots, charges, beams, prisms, the Unraveler's cut | Ground strikes (they rise inside the drawn circle), Thornveil's vines (they sweep over obstacles), bell waves (they have gaps and can be dashed), time bubbles |

- A foe does not begin a swipe, slam, implosion or fuse at a player it cannot reach. While it stands within its range with a wall in between, it walks around the wall instead of pacing there: cover must never freeze a fight.
- Any other foe (never a boss or a healer) that a wall keeps from seeing the hero for 3 s (`ENEMY_RULES.patience`) comes around too.
- Foes wider than a tile slide along the walls they touch (`slideAlongWalls`). They used to push against a corner for good, because their route runs through tile centers.
- A flyer over an obstacle still reaches and is reached (`canReach`, the rule spells already follow).
- **The ground tells the truth:** the red shape of these attacks is cut where the wall shelters. Same map and same test as the hit.

**Acceptance.** For swipe, slam and implosion: a hit in the open, no hit behind a wall, at the same distance; no windup is begun through a wall; the foe comes around and attacks; the implosion does not pull through a wall; the drawn reach agrees with the hit in every direction, at walls and in the open. Every floor and boss test still passes.

## 3. A mark for what comes from outside the screen

- A foe outside the screen that winds up an attack that travels gets a **mark at the edge of the screen**, on the line from the hero to it. It fills with the windup, stays while the attack is live and goes.
- Four marks at most, the most urgent ones first. Nothing is shown for foes that only stand or walk there: the minimap does that.
- Threat red, or the yellow of the colorblind mode, always the same arrowhead. It does not blink. It keeps clear of the bars, the boss's bar and the Loom.
- No text and no setting. Finding the threats allocates nothing; a frame with none writes nothing to the page.

**Acceptance.** Marks only for attacks that travel, only outside the screen, gone when the attack ends or is cancelled; the position is on the edge box and on the right side; no more than four; every damaging attack in the game is marked, near its owner, or drawn where it lands.

Pictures: `docs/visual/fair-combat/` (`node e2e/loom-ux.mjs --only threat,pillar`).
