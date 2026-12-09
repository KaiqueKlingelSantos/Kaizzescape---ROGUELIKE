# Feature spec: Content expansion (heroes, enemies, bosses, loot)

Pillars: 1 Spellcraft freedom (loot and fusions) · 3 Every run different (5 biomes, 24 enemies, 8 bosses) · 2 Readable combat (every new threat telegraphed).
Milestone: moves the project from the M2 vertical slice toward M4 content alpha.
Source: the owner approved the concept canvas "KAIZZESCAPE — Conceitos de heróis, mobs e chefes" ("ficou bom os artefatos, pode acrescentar tudo") and the Kaizz H1 redesign sheet, asked for "até 6 heróis", and asked for loot variety "como combinação de skills".

## 1. Problem

- The three heroes share one recolored model and differ only in stats and starting Loom.
- A run is one floor (Forgotten Forest) with 7 enemies and one boss. Biomes 2–5 exist only as palettes in `data/biomes.ts`.
- Loot is 32 sigils and 16 relics with no way to combine items into something new.

## 2. Decisions taken for the owner (can be changed)

| Decision | Choice | Why |
|---|---|---|
| Number of heroes | 6 (owner: "até 6") | The canvas had 7. **Lume & Cinza (H5) is cut**: protecting a second body is the costliest and riskiest mechanic, and the duo can come back later as content. Ilunë stays as the final unlock so the ladder still ends on the strongest hero. |
| Run structure | 5 floors + a final arena | One biome per floor in canvas order, then the Prison Heart with the Hollow Sovereign. |
| Content names | English in data, plus PT-BR names in a content text table | The canvas names were written in Portuguese. Today only UI chrome is translated. |

## 3. Scope

### 3.1 Heroes (6)

Unlock ladder, weakest and simplest first:

| # | Hero | Unlock | Model | Signature trait (data-driven `trait`) |
|---|---|---|---|---|
| 1 | Kaizz, the Last Weaver | default | redesign H1 (approved sheet) | **Threads**: each enemy hit has a chance to leave a glowing thread on the floor. The next cast pulls threads within 4 m, and each one cuts the current Loom recharge by 6%. |
| 2 | Brann, the Repentant Jailer | 30 Echoes | new: lantern on the back, chain links | **Chain-links**: a dash through enemies binds up to 3 of them for 4 s. Damage to one bound enemy is shared at 50% with the others. High HP, slow, low damage. |
| 3 | Vessa, the Bloodbinder | 60 Echoes | redesign: giant needle, red thread | **Blood price**: when mana runs short, a cast is paid in HP (1 HP per 2 mana, never below 1 HP). Blood reactions heal. |
| 4 | Orin, the Starwright | defeat Thornveil | redesign: armillary sphere on the back | **Constellation**: not casting for 0.8 s aligns one star (max 3). The next cast consumes the stars for +25% damage and +5% crit each. |
| 5 | Sefa, the Inverted Anchor | defeat the Archivist | new: upside-down monk, orbiting anchor | **Inverted gravity**: a dash pulls enemy projectiles within 2.5 m and turns them into player projectiles of her element. |
| 6 | Ilunë, the First Weaver | defeat the Hollow Sovereign | new: four arms, faceless veil, loom halo | **Hybrid weave**: once per room, the first two cast groups fuse. They fire together, each projectile carries both groups' elements, and they cost 80% of the sum. |

Every hero gets their own procedural model, idle and cast poses, a rim accent, the ground ring and the aim reticle (the gameplay-scale readability rules from the Kaizz sheet).

**As built in C3 (differences from the table above, decided during implementation):**
- **Vessa's trait name.** Vessa's trait is called "Paid in Blood" ("Pago em Sangue"), because the achievement "Blood Price" already exists. "Blood reactions" means a reaction set off by Blood, or one that consumed Bleeding.
- **Kaizz's recharge cut.** It applies to the next Loom recharge. A recharge cannot be running while you cast, so the "current" recharge in the table becomes the next one. The cut is capped at 60%, and threads are capped at 10 on the floor, each lasting 8 s.
- **Ilunë's elements.** "Both groups' elements" means one element of each group first, then the rest, capped at 2. The 2-element cap of the compiler stays.
- **Sefa's projectiles.** Turned projectiles deal 120% of the enemy projectile's damage, scaled by the player's damage. They fly at 15 m/s or faster, along the aim, fanned 9° apart.
- **Brann's shared damage.** Shared damage keeps the DoT flag of the hit that caused it. It never crits, reacts or applies statuses, and is never shared again.
- **Sefa and Ilunë unlocks.** These are achievements on the Archivist and Hollow Sovereign boss ids, so they become reachable when C6 and C7 add those bosses.
- **The old Kaizz model** (`buildWeaver`, hooded robe) is replaced by the approved H1 redesign.

### 3.2 Biomes and enemies (24)

| Floor | Biome | Enemies (new in bold) | Boss |
|---|---|---|---|
| 1 | Forgotten Forest | Thornling, Sporecaster, Duskstalker, Barkhide Brute, Hollow Shaman, Gloomwing, Bramblebomb, **Lantern Stag** (healer) | Thornveil (redesign: exposed cage-heart weak point) |
| 2 | Abyssal Catacombs | **Drowned Lamplighter** (slowing beam sweep), **Bone Carillon** (stun ring), **Vertebra Crawler** (splits in two), **Echo Thief** (steals Echoes, returns double) | **Morvane, the Drowned Bellringer** |
| 3 | Crimson Citadel | **Standard-Bearer** (aura buff), **Bolt Shieldbearer** (front-immune), **Gear Executioner** (wall-stopped charge), **Bloodletter Gargoyle** (latches and drains) | **Lady Hemora, the Crimson Castellan** |
| 4 | Arcane Ruins | **Wandering Glyph** (takes the last element that hit it), **Prismatic Sentinel** (beam bounces off crystals), **Bibliophage** (paper-bird swarm), **Faceless Scribe** (draws lightning traps) | **The Archivist of a Thousand Hands** |
| 5 | Void Dimension | **Inverse Shard** (pull, then burst), **Light Devourer** (swallows Light and Arcane), **Unthreaded Weaver** (links enemies to share damage), **Broken Hourglass** (slow bubble) | **The Unraveler** |
| Final | Prison Heart | none (boss arena only) | **The Hollow Sovereign** |
| Secret | Catacombs secret room | none | **The Wax Twins** (put out both within 5 s) |
| Secret | Void rift (appears on floor 5 once the Hollow Sovereign has been defeated at least once) | none | **Your Echo** (your hero and current Loom) |

Rules shared by every new enemy:
- Every attack has a telegraph. Pulses stay under 3 Hz, and "Reduce flashing" is honored.
- Enemy projectiles use the reserved enemy hue band with a dark core.
- Each has a unique procedural model whose silhouette stays distinct in grayscale.
- Each has a data-driven definition, its AI in `sim/enemyAI.ts` or a behavior module, and unit tests for its rule.

Each new biome needs an art-directed `BIOME_LOOK` (lights, fog, grade, bloom), a floor and wall palette, a hazard, music key and tempo, and an encounter table.

### 3.3 Bosses (8)

All bosses have three phases with a new rule per phase and a weak point readable on screen, as on the canvas. They run on the existing boss phase machine (HP thresholds, transition invulnerability, phase notches on the boss bar).

| Boss | Phase 1 | Phase 2 | Phase 3 | Weak point |
|---|---|---|---|---|
| Thornveil | root walls split the arena | thorn spiral with safe lanes | uproots and chases, trailing roots | the cage opens while he casts |
| Morvane | bell rings in expanding rings with gaps | floods half the arena and calls Drowned Lamplighters | the cracked bell replays earlier strikes as echoes | the clapper, while the bell is lowered |
| Lady Hemora | lunge duel with short, clear telegraphs | cape becomes three blood hounds | cape raises a shrinking maze | ice coagulates the cape and breaks her guard |
| The Archivist | reads three grimoires: volleys of different schools | copies the player's most-used delivery | shelves walk and block line of sight | a glowing grimoire can be interrupted with damage |
| The Unraveler | straight cuts that become floor rifts | the arena splits into islands; the dash crosses rifts | cuts one Loom slot for 10 s (the player picks which) | the central pin when the blades open |
| The Hollow Sovereign | crown and mantle split: two targets | throne of threads pulls the player's projectiles back | a colossal hand of threads closes the arena | the crown takes damage only while the mantle is open |
| The Wax Twins | alternate fire jets and wax walls | melt the floor into slowing puddles | fuse into one giant candle | both must be put out within 5 s of each other |
| Your Echo | uses the player's current Loom | uses the Loom of the previous run | alternates both and copies the dash | hesitates briefly after each dash |

**As built in C4 (Abyssal Catacombs; differences from the tables above, decided during implementation):**
- **Hazard.** The catacomb hazard is "Black Water" (5 dps, 35% slow) instead of a mist. It reads as a flat dark pool with a cold edge, and the same tiles serve Morvane's flood and the twins' puddles.
- **Drowned Lamplighter.** Its beam sweep inflicts Chilled (2 stacks, 2.5 s). Status inflicted by enemies is capped at 4 Chilled stacks, so a sweep slows but never freezes the player. The sweep is cut short by walls.
- **Bone Carillon.** Each toll is one ring wave (2 gaps of 50°, 0.6 s stun). A ring resolves once when its band reaches the player: in a gap it misses, on a dash it is dodged. Morvane's toll is three rings 0.75 s apart with 3 gaps of 36°.
- **Vertebra Crawler.** It splits into two halves on death, with 0.75 s of spawn grace. Halves never split again.
- **Echo Thief.** A connecting lunge steals 5 Echoes from the run payout and makes it flee for 9 s. Killing it returns twice what it took, as a bonus. If it escapes, the Echoes are lost and it gives no kill credit. The run payout never goes below 0.
- **Morvane.** Phase 1: toll rings, clapper swing, bell drop (ground strikes, repeated twice). Phase 2 adds the flood of the west or east half (never within 3 tiles of a door), Drowned Lamplighters and a 16-shot tide ring. Phase 3 adds the echo knell, which replays her last 6 recorded impacts, 0.3 s apart. Each replay has a 1 s telegraph. A replayed ring has one more gap than the original. The weak point is her exposed core (+60% damage taken) in the recovery after the toll and the clapper swing.
- **Wax Twins.** Ember (fire jet sweep, ember volley) and Tallow (wax wall, slam) are two actors with 900 HP each. The fire jet and the slam expose the core. They share one boss bar, where a snuffed twin counts as 0, and they change phase together.
  - Phase 2: Ember melts a 3×3 Black Water puddle near the player every 4.5 s, with a 1.1 s warning. Puddles stop at 30% of the room.
  - Phase 3: "fuse into one giant candle" is built as the two twins anchored back to back at the room center.
  - The phase clamps keep HP above 0 until phase 3, so the snuff rule only matters there. A twin at 0 HP goes out (dormant and immune) for 5 s, then relights at 35% HP. If the other twin goes out within that window, both are extinguished.
  - The wax wall telegraph is a line across the player. Wax never forms on a tile under an actor, and it melts back after 6 s.
- **Secret room.** In the Catacombs the secret room is a 16×16 arena that holds the twins. Its reward is the usual chest plus two cursed relics, granted when the room clears. A secret boss never ends the floor or opens an exit.
- **Thornveil side effect.** Thornveil's vine sweep now draws the same hostile beam as the lantern sweep.

**Design for C5 (Crimson Citadel; written before the code, with its acceptance criteria):**
- **Look.** Rose-grey granite floor, black-iron and oxblood walls, crimson banners on the wall ring, cold blue ward-fire braziers along the walls and a warm torch key light. Crimson stays on banners and the boss, so telegraphs (orange-red) and hostile projectiles (dark core, magenta rim) keep the strongest reds on screen.
- **Hazard.** "Bloodfont": glossy blood pools with the coral hazard edge, 10 dps and 15% slow (the placeholder said 12 dps and no slow).
- **Standard-Bearer** (support): keeps its distance and plants its banner. Allies within 5 m are rallied: +25% damage and +15% speed. The bearer never rallies itself, and the aura ends on its death. It has a short banner thrust when cornered.
  - *Accept:* a rallied ally's hit deals 1.25× the base damage; an ally at 6 m is not rallied; the rally ends within 0.3 s of the bearer's death.
- **Bolt Shieldbearer** (tank): its tower shield blocks every non-DoT hit whose source lies in its front 120°. The block shows a spark and a clang, and the hit deals 0. It turns at 1.6 rad/s, attacks only once the player is in its front arc, and lowers the shield while it reloads (the recovery of its crossbow bolt) or is staggered.
  - *Accept:* a hit from the front deals 0 and emits `guarded`; the same hit from behind deals damage; DoT ticks always land; a hit during recovery lands.
- **Gear Executioner** (heavy melee): its charge runs in a straight line to the first wall, with the whole path telegraphed. If it reaches a wall it is stunned for 2 s and Vulnerable (+40% damage taken). A charge hits the player at most once.
  - *Accept:* the telegraph length equals the reach to the wall; hitting a wall stuns it and makes it Vulnerable; a charge that ends in open space does not.
- **Bloodletter Gargoyle** (flyer): its dive latches onto the player. While latched it rides the player and drains 4 HP/s (no element, no status), healing itself by the same amount, for at most 4 s. A dash shakes it off at once, and so do 12 damage taken while latched. After a latch it flies off and cannot dive again for 3 s.
  - *Accept:* a latch drains and heals; a dash detaches it on the same tick; 12 damage detaches it; the latch ends by itself at 4 s.
- **Lady Hemora, the Crimson Castellan** (3200 HP):
  - Phase 1: a duel of rapier lunges with short, clear telegraphs (0.6 s), chained three times; the last lunge's recovery exposes her core. She also throws a fan of blood blades.
  - Phase 2: her cape becomes three Blood Hounds (fast melee, 70 HP). She can call them back to three every 14 s.
  - Phase 3: her cape raises a shrinking maze. Two square rings of coagulated blood walls rise around the arena center, each with two 2-tile openings on opposite sides (the inner openings turned 90° from the outer ones). Walls never rise on an actor. After 8 s the floor outside the outer ring turns to Bloodfont, after a 2.5 s warning. After 16 s the inner ring falls, and the floor beyond 5 tiles from the center turns to Bloodfont, after the same warning. Doors keep their clearance. She adds a sanguine rain (three telegraphed blood strikes on the player) that needs no line of sight.
  - Weak point: ice coagulates her cape. Every hit carrying Ice adds a charge; 5 charges within 4 s of each other break her guard: she staggers for 1.4 s and her core is exposed for 3.5 s. Breaks are at least 8 s apart. The cape shows the charges as frost. Builds without Ice still open her core after the lunge chain.
  - *Accept:* three phases are always seen (clamps); 3 hounds spawn on phase 2; the maze leaves both openings of each ring walkable and no wall on an actor; the two shrink steps happen in order and never cover a door's clearance; 5 Ice hits break her guard and expose her core, 4 do not.
- **Run plan.** A normal run becomes Forest → Catacombs → Citadel (3 floors). The e2e autopilot keeps its `floors=2` limit (SwiftShader time), and a unit test runs the full three-floor plan in god mode.
- **Presentation.** Procedural models for the four enemies, the hounds and Hemora, distinct in grayscale; banner aura ring, shield spark, charge path, latch tether, cape frost, raised blood walls; procedural audio for the clang, wall slam, latch, rally, guard break, hounds and the maze; EN and PT-BR names; capture sheets in `docs/visual/c5/`.

**As built in C5 (Crimson Citadel; differences from the design above, decided during implementation):**
- **Run plan.** A normal run is now Forest → Catacombs → Citadel. The e2e autopilot still stops at `floors=2`; `tests/citadel.test.ts` runs the full three-floor plan in god mode (seed 8919) and checks the three bosses in order.
- **Standard-Bearer.** The rally is refreshed every tick on allies whose center is within 5 m and lingers 0.3 s, so it ends 0.3 s after the bearer dies or the ally walks out. It never touches a boss. Rally scales every enemy damage path (`damageMulOf`): melee, projectiles, ground strikes and arena packets. Its ground marker is a dashed ring in the bearer's brass accent (an aura, never a filled telegraph shape).
- **Bolt Shieldbearer.** The guard is down while it spawns, staggers, is stunned or frozen, and during the recovery of its crossbow bolt. A hit whose source is within 0.3 m of its center (reaction bursts, point-blank explosions) is never blocked. The shield hint toast shows once per floor.
- **Gear Executioner.** The charge telegraph is a line of length *reach to the wall + body radius*, capped at 14 m. The charge runs at 11 m/s and passes through the player (hit at most once, knockback 10). Obstacles and Hemora's blood walls count as walls. In open space it stops at the end of its reach and recovers normally.
- **Bloodletter Gargoyle.** The drain is 2 HP every 0.5 s (4 HP/s, no element, no status, no hurt i-frames). The 12-damage threshold counts HP actually lost (after its 10% armor), not counting its own healing. A stagger also knocks it off. **Only one gargoyle can hold the player at a time.** A second dive that connects deals its hit without latching. Without this rule several gargoyles could stack their drains, because the latch releases the attack token.
- **Hemora.** 3200 HP before floor scaling (the boss bar shows the scaled value).
  - The lunge telegraph is 0.72 s, so it is still ≥ 0.6 s in phase 3 (×0.85). Links of the chain have 0.3 s of recovery and re-aim at the player. The last link has 1.3 s and exposes the core for its recovery + 0.4 s.
  - Phase 2 forms 3 hounds at once. "Call the hounds" tops the pack back up to 3; it never adds more than the cap.
  - Maze openings are **3 tiles wide** (|offset| ≤ 1), not 2, so Hemora (radius 1.1 m) can path through them. Walls stay 2.5 tiles from the door.
  - Each shrink step's 2.5 s warning starts so that the Bloodfont lands exactly at 8 s and 16 s. The second step covers everything beyond 5 tiles (Chebyshev) from the center. The inner ring melts at 16 s, and the outer ring melts when she dies.
  - Ice charges count only player hits that carry Ice (not DoT ticks, not reactions). Breaking the guard cancels her current attack.
- **Look.** Spire ring (square towers with merlons; 35% carry a crimson banner), rubble scatter, iron braziers with cold blue ward-fire, masonry blocks, Bloodfont pools. The blood maze walls were first rendered saturated crimson. The C5 capture review showed that they competed with the telegraphs and had almost the floor's value in grayscale. They are now dark glossy oxblood, a clear value step below the floor, like the room walls.

### 3.4 Loot variety

- **New sigils (+16, 32 → 48):** cover every component kind on the pillar list at least twice. Proposed: boomerang (trajectory), spiral (trajectory), chain lightning carrier, frost wall (area), meteor (explosion), thread snare (trap), mirror shard (split), bramble totem (summon), gravity well (area), blood tithe (modifier: HP for damage), overcharge (modifier: last slot doubles), long fuse (modifier), quick hands (cast delay), magnet (pull pickups and threads), lingering (area duration), crown of sparks (orbit).
- **Fusions ("combinação de skills"):** 16 recipes. Each fuses two specific sigils into one stronger hybrid sigil with its own name, effect and visuals (example: Spark Bolt + Arc Chain → Thunderthread). Fusions happen at a new **Fusion Loom** room (one per floor from floor 2) or through Ilunë's trait. Undiscovered recipes show as "???" in the Sanctum collection until found. A recipe hint can be bought in the shop.
- **Relics (+24, 16 → 40):**
  - 4 **sets** of 3 relics: owning 2 or 3 of a set adds a bonus, shown on the relic screen;
  - 6 **cursed** relics with power plus a drawback, from secret rooms;
  - 8 **boss relics**: each boss offers a choice of 1 from 2 unique legendary relics.
- **Reward variety per room:** chest rewards may roll a sigil, relic, gold, a fusion catalyst (makes the next fusion free) or an Echo cache, with weights per floor in `data/balance.ts`.
- **Content text table:** EN and PT-BR names and descriptions for every hero, enemy, boss, sigil, fusion and relic.

**As built in C2 (differences from the proposal above, decided during implementation):**
- **Sigil list.** Spiral became Coil Bolt (a weaving bolt) plus the Wave Path modifier. The chain carrier is Weave Lash. Lingering is Long Fuse. Magnet became Inward Pull (projectiles drag foes; pickups already have a magnet). Frost wall was dropped for Keen Weave (crit) and Mirror Shard (backward copies), which need no new collision system. The 16 additions are: Boomerang Blade, Coil Bolt, Meteor Rune, Gravity Well, Thread Snare, Bramble Totem, Crown of Sparks, Weave Lash, Blood Tithe, Overcharge, Long Fuse, Quick Hands, Mirror Shard, Wave Path, Keen Weave and Inward Pull.
- **Fusion Loom placement.** A Loom stands in every shop room and beside the exit portal after each boss, not "one room per floor from floor 2". Until biomes 2–5 exist a run has one floor, so the original rule would have hidden fusions from every normal run. One fusion per Loom; it costs `ECONOMY.fusionPrice` gold or one fusion catalyst.
- **Recipe hints.** Instead of a hint bought in the shop, the Loom screen lists "threads you could follow": every recipe that uses a sigil you hold, with the missing partner and the result shown as "???" until discovered. The Sanctum collection shows undiscovered fusions as "???".
- **Boss relics.** The 8 boss relics form one pool. A defeated boss offers two of them that the player does not own; the player keeps one.
- **Cursed relics.** A secret room offers two cursed relics next to its chest; the player may take one or neither.
- **New stats for drawbacks.** `damageTakenMul`, `healMul` and `manaCostMul` were added to `PlayerStats` so curses and boss relics change real rules. Drawbacks are clamped: at least 1 dash charge, 10 max HP and 1 m/s of speed.

## 4. Out of scope (this spec)

- Lume & Cinza (cut, see §2).
- New audio assets: the procedural audio gets new presets per biome and boss, but there is no recorded or licensed sound.
- Steam achievements for the new bosses: they need owner credentials (STEAM_PREP.md).
- Co-op, daily runs, new difficulty levels.

## 5. Delivery order (each step is a commit with tests and evidence)

| Step | Content | Why this order |
|---|---|---|
| C1 | Multi-floor run: floor index, biome per floor, transitions, final arena, saves and meta updated, content text table | Every other step depends on it, and it carries the most risk for save and flow |
| C2 | Loot: 16 sigils, fusions and the Fusion Loom room, 24 relics (sets, cursed, boss), reward table | Sim and data heavy, testable in isolation, and it serves every floor |
| C3 | Six heroes: models (Kaizz redesign wired in), traits, unlocks, character select | Done once the loot exists, so starting kits can use it |
| C4 | Catacombs: look, hazard, 4 enemies, Morvane, Wax Twins (secret) | First new biome |
| C5 | Crimson Citadel: look, hazard, 4 enemies, Lady Hemora | |
| C6 | Arcane Ruins: look, hazard, 4 enemies, the Archivist | |
| C7 | Void and Prison Heart: look, hazard, 4 enemies, the Unraveler, the Hollow Sovereign, Your Echo | Hardest boss rules last, on proven systems |
| C8 | Forest: Lantern Stag, Thornveil redesign (weak point, root walls), model pass on the 7 existing enemies | Polishes the first floor every run passes through |

Visual mastering phases 6–9 continue after C8, so their polish and validation cover the whole roster.

## 6. Acceptance criteria

- **Heroes:** 6 selectable heroes, each with a unique model and a trait that has a unit test. Unlocks persist in the profile, and older saves migrate without loss.
- **Run:** an autopilot run in god mode clears 5 floors plus the final arena on 3 seeds. A mortal run always ends in victory or proper defeat. The determinism digest still matches.
- **Enemies:** 24 enemy definitions. Every new rule has a unit test (split, steal and refund, front immunity, element adoption, projectile swallowing, damage link, slow bubble, and so on). Every attack has a telegraph.
- **Bosses:** 8 bosses with 3 phases each, all reachable. A god-mode autopilot reaches every phase of every boss, with the secret bosses forced by a debug flag.
- **Loot:** at least 48 sigils, 16 fusions and 40 relics. Compiler tests cover every new sigil kind. Fusion recipe tests check symmetry and that there are no duplicates. Set bonus tests apply at 2 and 3 pieces.
- **Readability:** a capture of each biome and boss, in color and grayscale, shows the player, telegraphs and enemy projectiles stay distinct.
- **Performance:** the stress benchmark stays within budget with the new enemy behaviors. Render stats per preset are recorded.
- **Gates:** `npm run typecheck`, `npm test`, `npm run bench`, `npm run build && npm run e2e` all green at every commit.

## 7. Risks

| Risk | Mitigation |
|---|---|
| Run length: 5 floors at the current room count could reach about 60 minutes | Measure autopilot and soak time per floor; cut rooms per floor on deeper floors if the median human estimate passes 45 min |
| Arena-changing boss rules (flood, islands, maze, walls) break navigation | Add these as dynamic blocker layers in the flow field with tests, not as one-off code |
| Your Echo and the Archivist copy player builds, which could produce unfair spikes | Cap copied damage and fire rate by data, and test with the strongest Loom found by the bench |
| Save compatibility | Bump the save version with a migration and its test |
| Draw calls grow with 17 new enemy models | Merge geometry per enemy model where possible, and watch renderstats (KZS-027) |
