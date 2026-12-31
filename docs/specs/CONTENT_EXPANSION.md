# Feature spec: Content expansion (heroes, enemies, bosses, loot)

Pillars: 1 Spellcraft freedom (loot and fusions) · 3 Every run different (5 biomes, 24 enemies, 8 bosses) · 2 Readable combat (every new threat telegraphed).
Milestone: moves the project from the M2 vertical slice toward M4 content alpha.
Source: the owner approved the concept canvas "KAIZZESCAPE — Conceitos de heróis, mobs e chefes" ("ficou bom os artefatos, pode acrescentar tudo") and the Kaizz H1 redesign sheet, asked for "até 6 heróis", and asked for loot variety "como combinação de skills".

> **2026-12-31:** thirteen common enemies follow new rules (`docs/enemy-boss-overhaul/INIMIGOS_COMUNS.md`, which wins over this text): the Standard-Bearer rallies from a planted banner, the Bibliophage calls only with a full belly, and so on.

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
- **Changed by The Loom 2.0** (`LOOM_2.md` §4): Kaizz's dash also winds in threads and shortens a recharge under way; Orin's strike that lands aligns a star; Ilunë's fusion is ready again with every wave and boss phase.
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

**Design for C6 (Arcane Ruins; written before the code, with its acceptance criteria):**
- **Look.** Blue-violet slate floor under a pale lilac moon key, ink-dark walls, tall bookshelves on the wall ring, scattered pages, cold cyan glyph light and crystal pylons as obstacles. Cyan stays on glyphs and crystals, so telegraphs (orange-red) and hostile projectiles (dark core, magenta rim) keep their own hues.
- **Hazard.** "Unstable Glyph": cracked rune tiles with the coral hazard edge, 10 dps, no slow.
- **Run plan.** A normal run becomes Forest → Catacombs → Citadel → Ruins (4 floors). The e2e autopilot keeps `floors=2`; a unit test runs the full four-floor plan in god mode.
- **Wandering Glyph** (caster): a floating rune that fires small bolts. It takes the element of the last direct player hit that carried one: from then on it resists that element (80%) and its bolts take that element's color. A different element swaps it, and the swapping hit lands at the old resistance. DoT ticks, reactions and physical hits never change it. Its bolts deal damage only (no status on the player). It starts as Arcane.
  - *Accept:* a Fire hit makes it adopt Fire and the next Fire hit deals about a fifth; an Ice hit then swaps it to Ice and Fire lands at full; DoT and physical hits leave the element unchanged; the change emits `glyphAdopt`.
- **Prismatic Sentinel** (ranged): a crystal sentinel that fires a prism beam at the player. The beam reflects off crystals (the room's obstacle tiles) up to 2 times and stops at the first wall; total length is capped at 16 m. The whole bounced path is telegraphed segment by segment. A beam hits the player at most once.
  - *Accept:* with a crystal in the way the path has a mirrored second segment; a player on that segment is hit; a wall ends the path; every segment is telegraphed; one hit per beam.
- **Bibliophage** (summoner): a devouring book that releases paper birds (fast flyers, 10 HP, a weak telegraphed dive, double damage from Fire), 4 per call and never more than 6 alive. When the Bibliophage dies, its whole swarm falls with it. Attack tokens keep the swarm from diving all at once.
  - *Accept:* a call forms 4 birds; never more than 6 alive from one Bibliophage; its birds die on the tick it dies; Fire deals double to a bird.
- **Faceless Scribe** (caster): draws 3 lightning glyph traps across the player's position (one on it, two to the sides). A glyph is drawn after the windup and arms 0.6 s later. An armed glyph lies visible on the floor (steady, no flashing) for 8 s. When the player steps within 1 m of an armed glyph it fuses for 0.45 s, with a filling telegraph of its 1.6 m blast, then strikes with Lightning. A scribe keeps at most 6 glyphs, and its glyphs fade when it dies.
  - *Accept:* an unarmed glyph never strikes; an armed glyph fuses when the player enters it and strikes after the fuse; a player who leaves the blast during the fuse takes nothing; glyphs fade with the scribe and after their life; at most 6 per scribe.
- **The Archivist of a Thousand Hands** (3400 HP):
  - Phase 1: reads three grimoires in a fixed rotation, each a different school: Fire (a fan of 7 bolts), Ice (a ring of 14 slow shards) and Storm (3 telegraphed lightning strikes on the player). A read has a long windup with a glowing grimoire. A paper-hand sweep answers players who stand close.
  - Phase 2: copies the player's most-used delivery on this floor (counted per cast node): projectile → a bolt fan, beam → a beam sweep, explosion → bursts on the player, area → a wide slow strike, summon → paper birds, trap → glyph traps, orbital → a rotating shard spiral, chain → fast lightning bolts. The copy uses fixed, data-defined damage and rate: it copies the shape, never the player's numbers. A toast names the copied delivery.
  - Phase 3: three bookshelves rise and walk. Each shelf is a line of 3 wall tiles that steps 2 tiles sideways every 4 s, bouncing between the arena center and its edge, with a 0.8 s line telegraph before each step. Shelves block movement, projectiles and line of sight for both sides. A shelf never rises on an actor or near a door. They fall when the Archivist dies.
  - Weak point: the glowing grimoire. Damage dealt to the Archivist during a read's windup fills the grimoire. At 4% of its max HP the read is interrupted: the attack is cancelled, it staggers for 1.5 s and its core is exposed for 3 s. Reads are never interrupted by DoT alone (DoT counts at half).
  - *Accept:* three phases are always seen (clamps); reads rotate Fire → Ice → Storm; enough damage during a read interrupts it and exposes the core, too little does not; phase 2 picks the most-used delivery and only that copy is used; the shelves step on time, never rise on an actor or near a door, keep the center reachable, and fall on death.
  - **Changed in the combat identity overhaul (2026-12-26; `docs/enemy-boss-overhaul/ARQUIVISTA.md`, which wins where the two differ):** Storm is now two crossing sets of ruled lines instead of three circles on the player. An interrupted read tears its page out until the next phase; with all three torn the book is blank and the Archivist rests longer. Phase 2 follows each read with a short footnote of the next school. A correction is struck across the way the player runs. Phase 3 turns a page as wide as the room, with one gap plus one per torn page.
- **Presentation.** Procedural models for the four enemies, the paper birds and the Archivist, distinct in grayscale: the glyph shows its adopted element as a colored core; the prism beam as a cyan line with a dark core; drawn glyphs as steady floor runes; the Archivist's grimoire glows as the interrupt meter fills. Procedural audio for adoption, the prism beam, the swarm, glyph drawing and discharge, reads, the interrupt, the copy and the shelves. EN and PT-BR names and toasts; capture sheets in `docs/visual/c6/`.

**As built in C6 (Arcane Ruins; differences from the design above, decided during implementation):**
- **Run plan.** A normal run is now Forest → Catacombs → Citadel → Ruins. The e2e autopilot still stops at `floors=2`. `tests/ruins.test.ts` runs the full four-floor plan in god mode (seed 8919) and checks the four bosses in order.
- **Look.** The accent is periwinkle (`#8fa8ff`), not cyan. The art-direction tests keep decor at least 25° of hue away from the hero's cyan, and cyan glyph light failed them. The Unstable Glyph tiles are dark violet (`#2a1236`), so they stay 35° of hue away from the floor decals. They use the shared flat hazard-tile renderer with the coral edge strips; there is no engraved rune geometry. The shelf ring draws its books as one strip per shelf row and face, with the hidden back and bottom faces removed. Per-book boxes cost 366k triangles over the ring (§7.9 of the performance report).
- **Wandering Glyph.** `resistOf` returns 0.8 for the adopted element and the data resistance for every other one. The swapping hit is resolved before the swap, so it lands at the old resistance. Only player hits that carry an element and are neither DoT nor reaction change the element. Its bolts use `DMG_NO_STATUS`.
- **Prismatic Sentinel.** The path is traced in 0.1 m steps from the sentinel's center. Only `Tile.Obstacle` reflects (in the Ruins every obstacle is drawn as a crystal). Walls, closed doors, wax and the Archivist's shelves end the path. A bounce flips the axis whose tile boundary was crossed. The beam is 0.6 m wide. Its telegraph and beam use the reserved hostile look (dark core, magenta rim), not cyan, so it never reads as a player spell. The extra segment telegraphs take the ids right after the attack's telegraph id, so a stagger or death cancels all of them.
- **Bibliophage.** `swarmBound` is a generic flag: when its owner dies, every living summon of that owner dies on the same tick. A new presentation event, `summon`, fires on every summon attack and drives the swarm audio and the page flutter.
- **Faceless Scribe.** A glyph's blast resolves where the player is when the fuse ends: stepping out in time avoids it. A glyph that is already fusing still strikes after its scribe dies, because its telegraph is already filling; unfused glyphs fade on the next tick. At the cap of 6, the oldest unfused glyph fades to make room. Phase changes and boss death clear every glyph.
- **The Archivist.** 3400 HP before floor scaling (the boss bar shows the scaled value; the interrupt threshold is 4% of the scaled HP).
  - The rotation advances when a read starts, so an interrupted read still moves the rotation on.
  - The Storm read calls its 3 strikes when the read ends, each with a 0.9 s warning. An interrupted read calls none.
  - DoT fills the grimoire at half weight but never triggers the interrupt. Once the threshold is reached, the next direct hit interrupts, however small.
  - The copy is chosen once, at the start of phase 2, from the delivery nodes cast on this floor. Ties keep the catalog order, and a floor with no cast yet gives `projectile`. Copies: projectile → a fan of 5 bolts; beam → a 100° beam sweep (11 m); explosion → 3 bursts on the player (2.4 m); area → one wide strike (3.4 m); summon → 4 paper birds (cap 6); trap → 4 glyph traps; orbital → a spiral of 3 shard streams; chain → 3 fast lightning bolts.
  - The three shelves stand north, east and south of the center; the west side stays open. They rise at the start of phase 3 at offset 3 and walk 3 → 5 → 7 → 5 → 3. A tile is skipped if it is not floor, is under an actor or is within 2.5 tiles of a door, so a shelf can be shorter than 3 tiles. They are wax tiles that last until the Archivist dies.
  - The paper-hand sweep opens the core for its recovery.

**Design for C7a (Void Dimension; written before the code, with its acceptance criteria):**
- **Scope split.** C7 ships in three commits: C7a the Void floor and the Unraveler, C7b the Prison Heart and the Hollow Sovereign, C7c the Void rift and Your Echo. Until C7b lands, the Unraveler's defeat ends the run in victory.
- **Look.** A near-black obsidian floor with a faint silver-violet grain, under a cold white key light. Broken stone shards float on the wall ring, loose pale threads lie on the floor, and dim violet motes drift. Obstacles are floating monoliths and void crystals. The accent is a pale violet, at least 25° of hue from the hero's cyan and more than 40° from gold. Telegraphs (orange-red) and hostile projectiles (dark core, magenta rim) keep their own hues.
- **Hazard.** "Null Rift": dark void tears with the coral hazard edge, 15 dps, 10% slow.
- **Unraveled floor (a new tile, the chasm).**
  - Ground actors cannot walk onto it. Flyers hover over it. Projectiles and line of sight pass over it.
  - The player's dash crosses it. If a dash would end over the chasm, it carries on in the same direction until the player is over ground, for at most 3 m. If there is no ground within that reach, the player lands back where the dash started. The player is never left standing over the chasm.
  - Chasm tiles open only where no actor stands. A tile with an actor on it opens as soon as it is clear.
- **Inverse Shard** (melee): a floating crystal with its spikes turned inward. It closes to 1.5–3 m and implodes.
  - Implode: a 1.0 s windup with two telegraphs, a 5 m ring (the pull) and a filling 2.4 m circle (the burst). During the windup it pulls a player inside 5 m toward itself at 2.6 m/s, never during a dash. The pull is slower than every hero's walk, so walking out always works. Then it bursts for 16 damage inside 2.4 m.
  - *Accept:* a player inside 5 m is drawn toward it during the windup, and a dashing player or one outside 5 m is not; the burst hits inside 2.4 m and misses outside; the pull speed is below every hero's move speed.
- **Light Devourer** (tank): a void maw.
  - Player projectiles carrying Light or Arcane that come within its swallow radius (body + 0.9 m) are swallowed. They are removed, deal nothing and add a charge, up to 5.
  - Beams, explosions, areas, traps, orbitals, strikes and every other element hurt it normally.
  - Its volley spits 3 dark orbs plus 1 per charge, then the charges reset.
  - *Accept:* an Arcane bolt is swallowed without damage and adds a charge; a Fire bolt damages it; an Arcane explosion damages it; the next volley has 3 + charges orbs and resets the charges; charges stop at 5.
- **Unthreaded Weaver** (summoner): a thin spinner that keeps its distance and threads its allies together.
  - Every 5 s (a link pulse, no damage) it threads up to 3 allies within 7 m for 6 s. It never threads itself, another weaver or a boss.
  - Player damage to a linked ally is shared. The target takes 50%, and the rest is split evenly among the other living allies on the same weaver's thread. Shared damage keeps the DoT flag, never crits, reacts or applies statuses, and is never shared again (the same flag as Brann's chain-links).
  - With no other living ally on the thread, the target takes everything.
  - A link breaks when the ally is more than 10 m from the weaver, when the link times out, or on the tick the weaver dies. Its own attack is a weak needle volley.
  - *Accept:* 100 damage to one of three linked allies deals 50 to it and 25 to each of the others; an unlinked enemy takes the full hit; the links vanish on the tick the weaver dies; shared damage is not shared again; bosses are never linked.
- **Broken Hourglass** (tank): a cracked hourglass on stone legs.
  - Time bubble: a 0.9 s telegraph (a circle at the player's position), then a 3 m bubble forms there for 5 s. Inside it the player moves at 55% speed and the player's projectiles fly at half speed. It deals no damage.
  - An hourglass keeps at most 2 bubbles (the oldest pops), and its bubbles pop when it dies.
  - Its other attack is a sand slam (2.4 m, 16 damage).
  - *Accept:* inside a bubble the player moves at 55%, outside at full; a player projectile inside flies at half speed; bubbles pop on the hourglass's death; at most 2 per hourglass.
- **The Unraveler** (3600 HP, hovers): two crossed blades on a central pin, trailing unthreaded cloth. It flies, so the chasm never strands it.
  - Phase 1:
    - *Cut:* a straight line from the Unraveler through the player's position, 16 m long and 1 m wide, with a 0.9 s telegraph and 18 damage. The cut leaves a 1-tile chasm along its line for 6 s, skipping tiles within 2.5 tiles of the door.
    - *Shear:* the blades open in a 3.8 m, 130° cone (0.8 s telegraph, 20 damage). The pin is exposed for the recovery.
    - *Needle ring:* 12 slow needles.
  - Phase 2: the arena splits into islands. A 2-tile-wide cross of chasm opens through the center, warned 1.5 s, and stays until the Unraveler dies. It keeps 3 tiles of clearance from the door. A twin cut adds two re-aimed cuts in a row.
  - Phase 3 (*Sever*):
    - A 2.5 s telegraph: a ring on the Unraveler, and the HUD marks one Loom slot with scissors.
    - During the telegraph the player picks the slot to lose with the Interact action, which moves the mark to the next filled slot. By default the mark is on the last filled slot.
    - When it lands, that slot is cut for 10 s and the Loom compiles without it. The HUD shows the slot severed.
    - A sever never starts while a slot is already cut, and it is skipped when the Loom has fewer than 2 filled slots, so the player always keeps a spell.
  - Since the combat identity work: *passage* and *patch* (phases 2–3) and *stitch* (phase 3) use the seams its cuts leave open; rules in `docs/enemy-boss-overhaul/DESFIADOR.md`.
  - Weak point: the central pin, exposed while the blades are open (the recovery of the Shear, the passage and the stitch).
  - On death, every chasm closes, and a cut slot is restored.
  - *Accept:* three phases are always seen (clamps); a cut damages a player on its line, misses one off it, and leaves a chasm that closes after 6 s; phase 2 opens the cross and keeps the door clear; a dash crosses the chasm and never ends over it; walking cannot enter it; the sever cuts the marked slot for 10 s, Interact moves the mark, the default is the last filled slot, a 1-slot Loom is never cut; the death restores everything.
- **Run plan.** A normal run becomes Forest → Catacombs → Citadel → Ruins → Void (5 floors). The e2e autopilot keeps `floors=2`. A unit test runs the full five-floor plan in god mode.
- **Presentation.**
  - Procedural models for the four enemies and the Unraveler, distinct in grayscale.
  - The chasm as a dark pit with pale thread edges, the time bubble as a slow translucent dome (under 1 Hz), threads between linked allies, and the swallow as a projectile drawn into the maw.
  - The sever as a scissors mark on the HUD slot, then a severed slot.
  - Procedural audio for the implode, swallow, link, bubble, cut, chasm and sever.
  - EN and PT-BR names and toasts; capture sheets in `docs/visual/c7/`.

**As built in C7a (Void Dimension; differences from the design above, decided during implementation):**
- **Run plan.** A normal run is now Forest → Catacombs → Citadel → Ruins → Void. Until C7b lands, the Unraveler's defeat ends the run in victory. The e2e autopilot still stops at `floors=2`. `tests/void.test.ts` runs the full five-floor plan in god mode (seed 8919) and checks the five bosses in order.
- **Look.**
  - The floor is a dusky violet slate (`#3e3c4c` / `#454354`), not near-black obsidian. The floor luminance band (0.035–0.11) rejects a near-black floor, and the chasm must stay the darkest thing on screen. The walls were raised from `#121018` to `#16141e` to enter the wall-side band.
  - The wall ring is floating shard clusters (three octahedrons per cell; a third carry a seam box). The scatter is rubble. Obstacles are void crystals. There are no floating monoliths and no loose threads on the floor.
  - Violet motes drift as in other biomes. When a chasm is open, some motes sink into a random chasm tile.
  - The accent is `#c8b0ff`. The Null Rift tiles are dark plum (`#2a0e30`) with the coral edge, on the shared flat hazard-tile renderer.
- **The chasm** is `Tile.Rift`.
  - It is drawn as an unlit near-black cover plane just above the floor, with thin emissive pale-violet edge strips where it borders walkable ground. It is a flat pit: there is no depth geometry.
  - `dashablePredicate` lets a dash path pass over it; the flyer predicate includes it.
  - `settleAfterDash` steps 0.1 m along the dash direction, up to 3 m, and stops at anything a dash cannot cross. With no ground in reach, the player lands at the dash start with zero velocity. The first version kept the dash velocity there, and the player slid back 0.07 m toward the chasm (caught by a test).
  - The implode pull moves the player with the walking predicate, so it can never drag them into the chasm.
- **Light Devourer.** The swallow check runs in the projectile tick without allocation (`eatsAny`). Its maw glows brighter with each charge.
- **Unthreaded Weaver.** The link pulse is a no-damage attack. Shared damage uses the `DMG_LINKED` flag, so it is never shared again.
- **Broken Hourglass.** The bubble attack's cooldown restarts when its recovery ends.
- **The Unraveler.** 3600 HP before floor scaling (5328 on the boss bar on floor 5).
  - Cut: 0.9 s, 18 damage, 16 m. Twin cut (phases 2–3): two cuts of 16 damage, 0.75 s each. Shear: 0.8 s, 20 damage, 3.8 m and 130°, opens the core. Needle ring: 12 needles at 5 m/s for 10 damage. Sever: phase 3, 2.5 s, 16 s cooldown.
  - While the sever mark is up, Interact moves the mark and reaches nothing else that tick (doors, pickups, shrines).
  - **The cut slot is locked.** The first build cut a slot index, so a player could open the Loom and move the sigil to another slot to dodge the sever. `RunState.slotLocked` now refuses any move into or out of the cut slot until it is restored. The Loom screen shows that slot severed, with a scissors badge and a tooltip.
- **Presentation.**
  - The swallow is an inward particle spiral into the maw: the bolt itself is removed on the swallow tick.
  - The time bubble is a translucent sand dome with a hostile-rim ring that breathes at about 0.5 Hz, plus sand motes.
  - Weaver threads are sagging lines in the weaver's accent.
  - The HUD marks the slot with a danger outline that breathes every 1.4 s (static under Reduce flashing) and a scissors badge. A cut slot is dimmed and struck through.
  - The implode has its own cue: an inward rush over the windup, ended by the burst.

**Design for C7b (the Prison Heart and the Hollow Sovereign; written before the code, with its acceptance criteria):**
- **Run plan.** A normal run becomes six floors: the five biomes, then the Prison Heart. The Unraveler now ends floor 5 with an exit portal, and the Hollow Sovereign's defeat ends the run in victory. The e2e autopilot keeps `floors=2`. A unit test runs the full six-floor plan in god mode.
- **Floor.** The Prison Heart (`kind: 'heart'`) has two rooms only: an antechamber (the start room) and the throne arena (the boss room, 22 × 22), joined by one corridor. There are no encounters, no shop and no secret room. It has its own generator and validator: same seed, same floor; the arena has one entrance.
  - The antechamber holds a free healing thread (a heal pickup of 35% max HP), so the last fight starts fair.
  - *Accept:* every seed gives exactly a start room and a boss room, reachable, with one boss entrance; the same seed gives the same floor; the antechamber has the heal.
- **Look.** A chamber of wound thread: a warm, dark mauve floor of woven thread, dark walls, giant spools on the wall ring, loose thread coils, rose-thread lanterns. The accent is a pale rose thread, at least 25° of hue from the hero's cyan and more than 40° from gold. Hazard data: "Fraying Threads" (12 dps, 15% slow). The arena itself holds no hazard tiles.
- **The Hollow Sovereign** is two actors that share their phases (the pair system of the Wax Twins):
  - **The Crown** (`enemy.sovereign`, 3400 HP before floor scaling since 2026-12-30, flies) is the boss. The fight ends when it falls. The boss bar shows the Crown's HP only. It keeps 6–10 m from the player.
  - **The Mantle** (`enemy.sovereign_mantle`, 800 HP of guard, walks) is a hollow robe of threads that chases the player. It never dies from damage. At 0 HP it falls open for 5 s (inert, immune), then re-knits with full guard. Damage to it never moves the phases.
  - **Weak point:** the Crown takes damage only while the Mantle is open. Hits on a closed Crown show the immune ripple and deal nothing. The Mantle is open when it has fallen open, and during the recovery of its Mantle Sweep. While the Mantle has fallen open, the Crown's core is exposed (+60%).
  - **Phase 1 (crown and mantle split):** the Crown fires Decree (an aimed fan of 5 bolts, 12 damage) and Halo (a ring of 16 slow bolts, 10 damage). The Mantle uses Mantle Sweep (a 4 m, 140° cone, 0.8 s telegraph, 20 damage, opens it for its recovery) and Threadfall (a 3 m slam, 0.9 s, 18 damage).
  - **Phase 2 (throne of threads):** a throne of threads lowers over the arena center (it hangs above the floor and blocks nothing). The Crown gains Reel: a 1.0 s telegraph (a 7 m ring around the throne), then for 2.5 s the player's projectiles inside 7 m of the throne are pulled toward it, and any that reach it (within 1 m) are absorbed. Beams, explosions, areas, strikes and the player's own movement are not affected.
  - **Phase 3 (the hand closes):** a hand of threads closes the arena. One second after the phase starts, and then every 6 s, the outermost open ring of the arena is warned for 1.5 s, then thread walls rise on it. Before they rise, every walking actor on the ring or outside it is moved to the nearest open floor inside, so nobody is ever trapped outside or inside a wall. At most 5 rings close, leaving a 12 × 12 center. The Crown gains Grasp: a 3.2 m ground strike on the player (1.0 s telegraph, 26 damage).
  - **Death:** when the Crown falls, the Mantle collapses with it, every thread wall falls, the throne rises away, hostile threats clear, and the exit portal (victory) appears with the boss rewards.
  - Since the combat identity work: the Crown gives *orders* the floor carries out, the Mantle's *fitting*, a hand-shaped *grasp*, a reel that returns what it swallowed, and 1.5 s of knitting; rules in `docs/enemy-boss-overhaul/SOBERANO.md`.
  - *Accept:* three phases are always seen (clamps on the Crown); damage to the Mantle never changes a phase; a closed Crown takes nothing and emits `immune`; a Mantle at 0 HP opens for 5 s, the Crown then takes damage with its core exposed, and the Mantle re-knits at full guard; the sweep's recovery also opens it; the reel pulls a player projectile inside 7 m toward the throne and absorbs it, leaves one outside 7 m alone, and never touches a beam or explosion; each close warns, then raises a full ring, moves a player standing on or outside it inside first, stops after 5 rings, and the center stays reachable; the Crown's death kills the Mantle and lowers every wall; defeating the Sovereign records `enemy.sovereign`, which unlocks Ilunë (`ach.sovereign_slain`).
- **Presentation.**
  - Procedural models: the Crown (a hollow crown of thread spikes around an empty center, with a halo that turns) and the Mantle (a tall faceless robe of threads with long sleeves; it splits open and shows its empty inside when it falls open). Distinct in grayscale.
  - The throne as a hanging seat of threads with strands to the floor; the reel as a ring and threads drawn toward the throne; thread walls as wound thread pillars; the immune ripple on the closed Crown.
  - HUD toasts: the Crown is shielded while the Mantle is closed (first immune hit), the Mantle is open, the reel, the hand closing. The boss bar shows a shield state while the Crown is guarded.
  - Procedural audio for the Mantle opening and re-knitting, the reel and absorption, the hand closing and the throne.
  - EN and PT-BR names and toasts; capture sheets in `docs/visual/c7b/`.

**As built in C7b (the Prison Heart and the Hollow Sovereign; differences from the design above, decided during implementation):**
- **Run plan.** A normal run is now six floors: Forest → Catacombs → Citadel → Ruins → Void → Prison Heart. The Unraveler's exit portal leads to the Heart; the Sovereign's portal wins the run. `generateFloor` takes the layout kind from the run plan by default (`floorKindOf`), so the Heart always gets its boss-only layout, also in tools that generate it directly. `tests/heart.test.ts` runs the full six-floor plan in god mode (seed 8919) and checks the six bosses in order; the e2e autopilot still stops at `floors=2`.
- **Look.**
  - **The accent is weave green `#b8ffc8`, not pale rose.** The rose (`#ffa8c8`, hue about 340°) sat on the hostile rim's magenta (`HOSTILE_RIM`, about 340°), so player-side decor would have read as a threat. The green is about 133°: more than 25° from the hero's cyan and more than 40° from gold, as the rules ask. The lanterns are green thread, not rose.
  - The floor is a warm plum weave (`#4a3a46` / `#52414e`), the walls `#1c141c` with `#3a2a38` tops, all inside the luminance bands.
  - The wall ring is giant upright spools: two flanges on a spindle, tinted from a violet-plum band (hue 0.76–0.84, at least 38° from the hostile magenta), wound with dull thread in a second instanced mesh; one in three trails a loose glowing strand. About 74 triangles per cell. The first capture used a pinker band (0.86–0.94) and was moved away from the hostile hue.
  - Scatter is rubble, glow is crystals, obstacles are blocks (shared kits). There are no loose thread coils on the floor.
- **The Mantle and the Crown.**
  - The guard works as designed: the Crown is immune (`crownGuarded`) while its Mantle is alive and neither fallen open nor in a recovery that opens its core. Hits show the immune ripple and the HUD boss bar takes the shield state. A once-per-floor toast explains it on the first immune hit.
  - A Mantle at 0 HP does not die (`rulePreventsDeath`): it falls open (`dormant`, 1 HP, immune) for 5 s and the Crown's core is exposed for the same 5 s, then it re-knits at full guard. Its damage is skipped by the phase clamp.
  - The autopilot treats a guarded Crown like a dormant enemy (+1000 target penalty), so it breaks the Mantle first and then strikes the Crown.
- **The throne and the reel.**
  - The throne is a point at the arena center (`world.heart`), with no collision. It is drawn as a dark seat on four dim strands with a bright crest. The first capture had full-glow strands 9 m tall that cut bright lines across the arena; they are now 6 m and dim.
  - **The reel steers instead of pulling.** The design said "pulled toward it". The first build added a central acceleration, and the reel benchmark showed bolts passing to the side orbiting the throne until they expired (1 bolt absorbed in 900 ticks with 1,500 live). A central force keeps a bolt's angular momentum. The reel now turns each player projectile's velocity toward the throne at 5 per second, keeping its speed (capped at 16 m/s), and absorbs it within 1 m (21,169 absorbed in the same benchmark).
  - The reel telegraph is the shared ring decal (7 m) around the throne, followed by a green ring and threads of light drawn inward for the 2.5 s window.
- **The hand.**
  - Each close warns the ring with the shared arena warning, then shoves every actor on or outside it inside (nearest free spot, flyers included) and raises it as wall tiles (`raiseWax` with no expiry). The walls fall on the Crown's death.
  - **The flying Crown is kept inside the open arena** (`heart.inset`). Flyers cross wall tiles, but walls block projectiles, so a Crown hovering over the closed rings could not be hit. This case was not in the design.
  - Thread walls are woven blocks 1.9 m tall, dark like the room walls. At 1.3 m (first capture) a closed ring read as darker floor, not as wall.
- **Presentation.**
  - The Mantle's open state swings its two robe halves out sideways like wings and shows a hollow glow inside (the lining renders back faces only, so the glow reads through it). The first capture swung them about the vertical axis only, and the glow was hidden.
  - Toasts: the Crown guarded (once per floor), the Mantle open with its seconds and re-knit (each time), the reel and the hand (once per floor), EN and PT-BR.
  - Procedural cues: Mantle open (a tear and a rising chord) and re-knit (a dry stitch run), throne lowered (creak and thud) and falling (strands snapping), reel (a low whir for its window), absorb (short, quiet), hand warning (a rising creak) and landing (a muffled thud).
  - Dev: `stage.sovereign('open' | 'reel' | 'warn' | 'close', n)` for captures and render-cost scenes; `stage.boss` now picks the floor boss (the Crown), not the first boss actor.

**Design for C7c (the Void rift and Your Echo; written before the code, with its acceptance criteria):**
- **Unlock.** The rift opens for every run once the profile holds `ach.sovereign_slain`, the achievement for defeating the Hollow Sovereign at least once. The run carries the flag (`RunState.riftOpen`), set from the profile when the run starts. A profile without that achievement gets exactly the floors it got before C7c.
- **The rift (floor 5, the Void).**
  - With the rift open, every Void floor has exactly one secret room. It is a 16 × 16 arena behind a breakable wall, like the Catacombs' secret room, and it holds Your Echo.
  - The rift's secret wall shows a thin pale-violet tear on its faces, so a player who has earned the rift can find it. It still opens only to a spell or strike, as every secret wall does.
  - The rift room's reward is the secret room's usual chest plus two cursed relics, granted when the room clears. Your Echo is a secret boss: it never ends the floor or opens an exit.
  - Other biomes ignore the flag.
  - *Accept:* with the rift closed, a Void floor is identical to its floor without the option (same seed); with it open, 50 seeds each give exactly one secret room, 16 × 16, hidden behind a secret wall (`validateFloor` passes), holding `enemy.echo`; a Forest floor is the same with or without the flag; the unlock follows the achievement.
- **Your Echo** (`enemy.echo`, 3000 HP, walks, a secret boss with three phases on the shared phase machine):
  - **Model:** the player's own hero, as a dark void silhouette with a pale-violet rim and the hostile rim every enemy wears, plus a small core at the chest (its weak point).
  - **Repertoire.** A Loom gives a repertoire: one entry per compiled cast node, in cast order, with the node's delivery kind and its element (the last element on the node, as the player's spell color uses), at most 6 entries. An empty Loom gives one raw projectile.
  - **Copies.** Each delivery kind has one copy attack, with the shape copied and the numbers fixed by data (the Archivist's rule; the risk table's cap): projectile → a fan of 5 bolts; beam → a 100° beam sweep (10 m); explosion → 3 bursts on the player (2.2 m); area → one wide strike (3.2 m); summon → 3 slow homing wisps; trap → 3 glyph traps; orbital → a spiral of 3 shard streams; chain → 3 fast bolts. No copy deals more than 16 per hit, and every copy has a telegraph of at least 0.7 s.
  - The Echo casts its repertoire in order and starts over at the end. A copy carries the entry's element for its damage type and color only: it never puts a status on the player (as the Wandering Glyph's adopted element).
  - **Phase 1 (your current Loom):** the repertoire of the player's Loom when the fight starts.
  - **Phase 2 (the Loom of the previous run):** the repertoire of the Loom the player held at the end of their previous run, saved with that run's record. With no such record (a first run, or a record saved before C7c), it uses the hero's starting Loom.
  - **Phase 3 (alternates both and copies the dash):** the two repertoires interleaved (current, previous, current, previous…). The Echo also copies the player's dash: 0.25 s after the player starts a dash, the Echo dashes the same way (at most once per second, never during its own windup or active time).
  - **The dash** (all phases): after each copy's recovery, if its dash is ready (every 3 s), the Echo dashes 4.5 m in 0.2 s, sideways to the player, on walkable ground only (never over a chasm, wall or hazard edge it could not walk). It is immune while dashing, as the player is.
  - **Weak point (hesitation):** after every dash the Echo stands still for 0.8 s. It cannot attack, and its core is exposed (+60% damage taken). Phase 3 lets the player trigger it by dashing.
  - *Accept:* the repertoire of a known Loom lists its kinds and elements in cast order (at most 6; an empty Loom gives one raw projectile); phase 2 reads the previous run's Loom and falls back to the hero's starting Loom; phase 3 interleaves both; consecutive copies follow the repertoire in order; a Fire copy's bolts deal fire damage in the fire color and put no status on the player; every copy has a telegraph of at least 0.7 s and at most 16 damage per hit; after a copy's recovery the Echo dashes at least 4 m, ends on walkable ground and takes no damage during the dash; for 0.8 s after a dash it starts no attack and takes 1.6× damage; in phase 3 a player dash makes the Echo dash the same way within 0.3 s, and in phases 1–2 it does not; three phases are always seen; its death clears the room with the secret reward and does not end the floor.
- **Save.** A run record gains `loom`: the sigil ids in the Loom at the end of the run (empty slots dropped). It is optional, so older saves load unchanged. Loading drops a malformed `loom`, and an unknown sigil id is ignored when the Echo reads it.
  - *Accept:* a finished run's record holds its Loom; a record without `loom` or with a non-array `loom` loads, and its Loom reads as absent; unknown ids are skipped.
- **Presentation.**
  - The Echo's dash leaves a short afterimage in its rim color. While it hesitates, its core glows (steady under Reduce flashing) and its silhouette slumps slightly.
  - Copies reuse the existing enemy attack views, recolored by the copied element.
  - HUD toasts (EN and PT-BR): the Echo casts your Loom (fight start), it remembers your last run (phase 2), it copies your dash (phase 3), and the first hesitation ("it hesitates after a dash: strike").
  - Procedural cues for the rift opening, the Echo's dash and its hesitation.
  - Since the combat identity work: the Echo also strikes with the equipped weapon's area, runs the player's last steps, throws from where the player threw (phases 2 and 3) and wears what the player wears; rules in `docs/enemy-boss-overhaul/SEU_ECO.md`.
  - Capture sheets in `docs/visual/c7c/`.

**As built in C7c (the Void rift and Your Echo; differences from the design above, decided during implementation):**
- **Unlock and floor.**
  - `riftOpenFor(profile)` reads `ach.sovereign_slain` (`BOSS_RULES.echo.unlockAchievement`); the run carries it as `RunState.riftOpen`. Debug builds also open it with `&rift=1`, for captures and render-cost scenes.
  - `generateFloor(seed, biome, kind, { rift })` uses the biome's new `riftBoss` list (`['enemy.echo']` on the Void) instead of its `secretBoss`. `buildGraph(rng, forceSecret)` makes the secret branch required: the 85% roll is still drawn, so a closed rift draws the same numbers. A one-off comparison against the pre-C7c generator (every implemented biome × 40 seeds, rift closed) found identical tiles and rooms; that check was a temporary file and is not kept as a test, while `tests/echo.test.ts` keeps the closed-rift and other-biome equalities.
  - `validateFloor` also checks that a rift floor has exactly one secret room with waves.
- **Your Echo.**
  - 3000 HP base, scaled by its room's depth like every enemy (3240 on the capture seed), speed 3.6, poise 380, armor 0.05; dark body `#16141e`, pale-violet rim `#c8b0ff`. Its numbers live in `BOSS_RULES.echo` (`maxEntries` 6, dash 4.5 m in 0.2 s every 3 s with at least 2 m of ground, hesitation 0.8 s, mirror 0.25 s delay and at most once per 1 s).
  - Eight copy attacks, one per delivery kind (`mimic`), all in phases 1–3 and token-free: bolts (5-fan), beam sweep (100°, 10 m), burst (3 × 2.2 m strikes), field (one 3.2 m strike), wisps (3 slow homing bolts: new optional `ProjectileSpec.homing`), glyphs (3 traps), orbit (a 3-stream spiral) and chain (3 fast bolts). Telegraphs 0.7–1.1 s, 9–16 damage.
  - The copied element is imposed through `imposedElement(a)`, shared with the Wandering Glyph: it sets the damage type and the color, and every hit carries `DMG_NO_STATUS` (ground strikes now forward their flags).
  - **The dash has fallbacks.** It goes sideways to the player (a random side first), then the other side, then straight away from the player; if all three are blocked it retries 0.5 s later. Immunity while dashing is a new `'dash'` AI state in the damage gate; the hesitation is a `'hesitate'` state that skips the attack FSM.
  - Phase 3 detects the player's dash through a new `PlayerState.dashSerial` counter (no event subscription inside the rule).
  - The repertoire is built lazily on the Echo's first tick (`echoState`) and rebuilt at each phase change; it allocates nothing per tick.
- **Save.** `RunRecord.loom` is optional and `SAVE_VERSION` stays 2, following the precedent of the optional `floor` field: an older save simply has no `loom`. `sanitizeRecord` drops a non-array `loom` and keeps only string ids; `previousLoomOf` skips unknown sigils.
- **Model.**
  - **The core floats just above the head (`top + 0.3`), not at the chest.** The six hero bodies differ (staff, hood, robes, arms), and from the isometric camera a chest point is covered on several of them; a point above the head reads on all six.
  - `buildEcho(characterId)` builds the hero's own body and swaps its materials: rim shells take the Echo's rim, glows its rim color, the body the dark void color; then it is merged with the hostile outline like every enemy. `render/actorModels.ts` picks the hero-derived model for shape `'echo'`; `buildEnemyBody('echo')` throws, so a wrong call fails loudly. The draw-call budget test builds the Echo for all six heroes (at most 16 meshes each).
- **Presentation** (changes from the first capture review, `docs/visual/c7c/`):
  - **Copies show the copied element on their rim.** The hostile projectile and beam views drew every enemy projectile in the hostile magenta, whatever its color, so the first capture showed Fire copies in magenta. Your Echo's projectile copies and copied beam now draw their rim in the element's color over the unchanged dark core (`Projectile.tint`, `enemyBeam.tint`), so they still read as threats. Other enemies, the Wandering Glyph included, keep the magenta rim. Telegraph decals and glyph traps keep the threat colors.
  - **The rift seam is one tear on the middle block of the rift wall** (`ENVIRONMENT.riftSeam`, steady, intensity 1.1 at the hazard-edge cap). The first capture put a seam on every block of the wall and let it cross the top face, which read as a fence; a lower intensity was too faint on the lighter secret-wall material.
  - **The afterimage is a column of five soft motes per tick** in the rim color (0.26 s). The first capture used four small bright motes, which read as a ladder of dots.
  - The rift reveal bursts in violet instead of the usual cyan, with stronger trauma; the hesitation drops a slow ring of motes from the core and the silhouette slumps (body tilt and drop eased in and out).
  - HUD: the rift toast when its wall opens; the phase toasts (your Loom, your last run, it copies your dash); the first hesitation once per floor. Audio: `echoCue('rift' | 'dash' | 'hesitate')`, procedural; a mirrored dash uses the dash cue.
  - Dev: `stage.echo('wall' | 'open' | 'enter' | 'dash' | 'hesitate', phase)`; `e2e/biome-capture.mjs --rift` and `e2e/renderstats.mjs --rift` scenes; an "echo phase 3" bench case.

**Design for C8 (the Forgotten Forest pass: the Lantern Stag, Thornveil redesigned, the model pass; written before the code, with its acceptance criteria):**
- **Scope.** The first floor every run crosses gets the eighth enemy, a boss whose three phases each add a rule (the table above), and models at the level of the later biomes. The other Forest enemies keep their numbers and AI: the model pass changes how they look, not how they play.
- **Lantern Stag** (`enemy.lantern_stag`, healer, walks; 46 HP, speed 3.0, keeps 7–10 m from the player; encounter weight 1.4 from depth 2, cost 4):
  - **Mend** (new attack kind `mend`): a 1.2 s windup (its lantern brightens and a ring of 6 m shows on the ground around it), then every living ally within 6 m, never itself and never a boss, heals 30% of its max HP. Cooldown 6 s. It only starts a Mend when an ally in range is below 90% HP.
  - **Interrupt:** damage dealt to it during the windup that adds up to 20% of its max HP (DoT counts half), or any stagger, stun or freeze, cancels the Mend: it staggers for 1 s and the Mend goes on cooldown.
  - **Antler toss:** a 140° swipe for 8 damage with a 0.5 s telegraph and strong knockback, used only when the player is within 2 m (cooldown 3 s).
  - The heal ring is a support telegraph, drawn in the lantern's pale green, never in the threat colors.
  - *Accept:* a Mend heals each wounded ally within 6 m by 30% of its max HP (capped at full), and leaves the stag, bosses and allies beyond 6 m untouched; with no ally below 90% it never starts one; 20% of its max HP dealt during the windup (DoT at half weight) cancels it, staggers it 1 s and heals no one; the antler toss has a telegraph of at least 0.5 s; the Forest encounter table can roll it from depth 2.
- **Thornveil** (same id `enemy.warden`, 2400 HP, the shared phase machine and phase-change thornbramble ring unchanged):
  - **Weak point: the cage.** Its heart hangs in a cage of root ribs in its chest. The cage opens while it casts: from the start of the windup to the end of the active time of each cast (Thorn Ring, Rootwall, Call Brood, Thorn Spiral), its core is exposed (+60% damage taken, the shared `coreExposed`). Its melee attacks (Warden Swipe, Root Slam, Vine Sweep) no longer expose it.
  - **Phase 1, root walls split the arena:** Rootwall (new attack kind `rootwall`, 1.2 s telegraph): roots burst up along a straight line through the arena center, across the whole room, alternating north–south and east–west. One 3-tile gap is left at a random place along it, never within 3 tiles of a door line. The wall stands 7 s, blocking movement and projectiles (the shared raised-tile mechanism), then withers. A player on the line when it rises takes 12 nature damage and is shoved off it; walls never rise on an actor.
  - **Phase 2, a thorn spiral with safe lanes:** Thorn Spiral (`spiral`, nature): four arms of thorn bolts turning slowly for 3 s, so the gaps between arms are lanes at least 2.5 m wide at 5 m from it. It replaces the fire Bloom Spiral (a fire spiral on a nature boss), which is removed. Rootwall stays available in phase 2.
  - **Phase 3, it uproots and chases, trailing roots:** at the start of phase 3 it tears its roots free: it moves at 3.2 m/s (from 1.7), keeps 0–3 m from the player, and while it moves it leaves a trail of roots behind it, one patch every 0.9 m. A patch is a 0.7 m circle that lasts 4 s and acts as Thornbramble on the player (the biome hazard: 9 damage per second, 35% slow). At most 24 patches exist; the oldest withers first. Patches never form within 3 tiles of a door.
  - **Attack pool:** Warden Swipe (1–3), Root Slam (1–3), Thorn Ring (1–3), Rootwall (1–2), Call Brood (2–3), Vine Sweep (2), Thorn Spiral (2–3).
  - *Accept:* the core is exposed through the windup and active time of every cast and never during a melee attack's recovery; a Rootwall spans the room through its center with exactly one 3-tile gap away from doors, alternates orientation, stands 7 s and then leaves floor; a player on its line takes 12 and ends off it; no wall tile under an actor; the Thorn Spiral has four arms and lanes at least 2.5 m wide at 5 m; the Bloom Spiral is gone; in phase 3 Thornveil moves at 3.2 m/s and leaves patches about 0.9 m apart, each hurting and slowing the player like the hazard, gone after 4 s, never more than 24, never near a door; three phases are always seen.
- **Model pass** (every Forest enemy, Thornveil and the stag; within the mesh budgets of 12 per enemy and 16 per boss, outlined like every enemy):
  - Thornling: a seed pod on root legs, with a crown of thorns, two leaf ears and a lit eye slit.
  - Sporecaster: a spotted cap with gills underneath and glowing spots, a stalk veil and root feet.
  - Duskstalker: digitigrade legs, a spine ridge and two scarf strips added to its mask and blades.
  - Barkhide Brute: from boxes to a stump golem: tapered trunk, bark plates, mossy shoulders, shelf fungus, stone fists and lit cracks.
  - Hollow Shaman: hanging charms, a ragged hem and a carved mask added.
  - Gloomwing: a fur ruff, feathered antennae and a segmented abdomen added.
  - Bramblebomb: a bramble ball under seed-pod plates with a glowing sprout fuse.
  - Thornveil: a trunk of twisted root ribs around the glowing heart (the cage; its two rib halves swing open while it casts), an antler-branch crown, long root arms ending in claws, and root tendrils spreading from its base that pull up in phase 3.
  - Lantern Stag: a tall stag of bark and moss, with a lantern hanging between its antlers.
  - *Accept:* every model within its mesh budget with outlines (`tests/level-view.test.ts`); in the grayscale capture each Forest enemy reads apart from the others and from the hero.
- **Presentation.**
  - The Mend: the lantern brightens through the windup, then green motes rise from each healed ally; an interrupted Mend sputters (the lantern dims, a few sparks).
  - Root walls rise as gnarled roots (a new `roots` raised kit) and sink when they wither; trail patches burst up as thorn clusters and sink after 4 s.
  - The cage's rib halves swing open while it casts, and the heart glows brighter (steady under Reduce flashing).
  - HUD toasts (EN and PT-BR), once per floor: the stag's Mend can be interrupted; Thornveil's cage opens while it casts; it tears free and trails roots (phase 3). PT-BR name: Cervo-Lanterna.
  - Procedural cues: the Mend chime, its interrupt, the root wall rising, the uproot.
  - Capture sheets in `docs/visual/c8/`, next to the `docs/visual/c8-before/` baseline.

**As built in C8 (the Forgotten Forest pass; differences from the design above, decided during implementation):**
- **Lantern Stag.**
  - New archetype `support`. Encounter rolls count it on the back line with ranged enemies and summoners (`isBackLine`), and a support enemy never leads a wave: a wave of only stags would have no one to mend. Elite rooms follow the shared rule (an entry is eligible from `minDepth − 1`), so an elite room can hold a stag from depth 1.
  - Its numbers live in data: `ENEMY_RULES.mend` (heal 30%, wounded below 90%, interrupt at 20% of its max HP, DoT weight 0.5, stagger 1 s) and the two attacks on the enemy (Mend 1.2 s / 6 m / cooldown 6 s; Antler Toss 140°, 8 damage, 0.5 s, knockback 12 through the new optional `AttackDef.knockback`).
  - The interrupt has three entry points: damage during the windup (`onMendHit`, from the damage pipeline), a stagger (`staggerActor`), and a stun or freeze (`cancelAttack`). All three go through `interruptMend`: the telegraph is cancelled, the full cooldown starts, it staggers for 1 s, and a `mend` event with state `interrupted` is emitted.
- **Thornveil.**
  - The cage is the new `AttackDef.cageOpen` flag on Thorn Ring, Rootwall, Call Brood and Thorn Spiral. The windup sets `coreExposed` to the windup plus the active time (plus 0.05 s of slack); recovery closes it.
  - **Rootwall tiles are the plain floor tiles on the center line.** Solid tiles already block. Thornbramble tiles stay as they are: from phase 2 the phase-change ring crosses the line near the walls, so the two ends of a phase-2 wall are passable hazard rather than wall. The gap start is drawn (`rngAi`) among the starts whose three tiles are all at least 3 tiles from a door line. If no line tile exists, the telegraph falls back to a ring around the boss and nothing rises. One line telegraph is emitted per run of wall tiles, so the gap is visible in the telegraph.
  - A player on the line takes the hit and is shoved perpendicular to the line, to the other side when the near side is blocked. A thornling or any other actor on a wall tile keeps that tile pending; the tile rises once the actor has left. A kill clears the wall, the pending tiles and every root patch.
  - **The uprooted boss strides 1.6 s after each attack** (`BossConfig.uproot.stride`: no new attack is chosen; locomotion runs). Without the stride, the phase-3 pool attacked almost back to back: in the bench scenario it chased 5% of the time and left 2 patches in 30 s. With the stride it chases about 35% of the time and leaves 35. Phases 1–2 keep the shared rhythm.
  - Root patches are a fixed pool of 24 on the world (`World.rootPatches`), allocation-free checks (`inRootPatch`); the player's hazard check treats a patch like a Thornbramble tile.
- **Model pass.** Mesh counts after merging: thornling 5, sporecaster 6, duskstalker 6, barkhide 11, shaman 9, gloomwing 8, bramblebomb 6, stag 10 (budget 12), Thornveil 16 (budget 16). Animated parts stay separate: the cage halves, arms, tendrils, lantern, scarf, fuse and wings.
- **Presentation** (changes from the capture review, `docs/visual/c8/`):
  - **The support ring is a thin translucent band** (new `uSoft` telegraph uniform) in a pale green kept below the threat red's luminance. The first capture drew it at the threat ring's width and HDR level, and since green weighs about 3.4× red in luminance, its bloom covered the whole room. Colorblind mode draws it in a cool blue without stripes (every threat there is striped).
  - **The stag's lantern hangs from a forward tine past its muzzle**, with a small cap and foot. Between the antlers, the head hid it from the camera when the stag faced away, and a wide hood covered the flame from above. Its brighten through the Mend windup was lowered from ×3.2 to ×2.2 to stay under the bloom ceiling.
  - Root walls use the new `roots` raised kit: gnarled bark columns about 1.5 m tall. They grow in 0.28 s with a small overshoot and sink in 0.45 s, animated per frame only while a column moves. They are dark like the room walls; the dust is earth on rise and crumbs on wither.
  - **Root patches use the biome's hazard dressing**: thorn clusters in the spike material over a dark disc of the patch's exact radius, the same look as a Thornbramble tile because they hurt the same.
  - HUD toasts, once per floor: the Mend; the first snuffed lantern; the cage opening; the uproot. The boss-phase toast now names the boss on screen. It read "Thornveil grows wilder" for every boss since C4.
  - Audio: `forestCue('mendStart' | 'mendHeal' | 'mendSnuff' | 'rootRise' | 'rootWither' | 'cageOpen' | 'uproot')`, procedural. In the Forest, raised tiles use the root cues instead of the wax grind.
  - Dev: `stage.forest('mend' | 'wallWarn' | 'wall' | 'cage' | 'trail')`; forest scenes in `e2e/biome-capture.mjs`; a "stress forest 60" and "thornveil phase 3" bench case.
  - **Regression found by the e2e smoke test:** Brann's back lantern is also a `lantern` part, so the stag's lantern animation threw on his rig. It now drives only rigs that also have a `lanternLight`.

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
