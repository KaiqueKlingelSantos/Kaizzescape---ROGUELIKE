# KAIZZESCAPE — Game Design Document

> Living document. Status markers: **Done** (implemented + verified by tests or a recorded run), **Partial**, **Not started**.
> Implementation status per feature lives in `ROADMAP.md`; this document defines intent and acceptance criteria.

## 1. Vision

**Genre:** 3D isometric action roguelike with real-time spell weaving.
**Platform:** PC / Steam (keyboard + mouse and gamepad; Steam Deck as a verified-target goal). Premium, single purchase, no microtransactions.
**One-line pitch:** *You are the last Weaver trapped in a prison-dimension made of forgotten spells. Weave sigils into your Loom, invent forbidden magic, and tear your way out — one floor at a time.*

### Pillars
1. **Spellcraft freedom.** A Loom of slots and interchangeable sigils (deliveries, modifiers, elements, multicasts). Combinations produce new behaviors, reactions and synergies, not just bigger numbers.
2. **Responsive, readable combat.** Input is instant. Every enemy threat is telegraphed. Feedback is layered (flash, hit stop, shake, sound, numbers).
3. **Every run is different and meaningful.** Procedural floors, path choices, relics, shops, shrines, secrets and permanent Sanctum progression.
4. **Spectacle with clarity.** Magic is the brightest thing on screen. It never hides a telegraph.
5. **Fair and respectful.** No grind walls, no paid power, accessibility options from day one.

## 2. World & Lore (original IP)

- **The Weave** is the living fabric of reality; magic is the act of pulling threads from it.
- **The Loomkeepers** were an order of mages who wove spells as physical artifacts called **sigils**. Fearing the Weavers' power, the **Hollow Sovereign** folded reality and sealed every Weaver inside **the Unwoven**, a prison-dimension built out of discarded spells.
- **Kaizz, the Last Weaver**, wakes in the Unwoven with a cracked Loom and a stolen name. Each floor is a layer of the prison; each boss is a **Warden** bound to keep the Weavers in.
- Biomes (layers of the prison): **The Forgotten Forest**, **The Abyssal Catacombs**, **The Crimson Citadel**, **The Arcane Ruins** and **The Void Dimension**, then **The Prison Heart**, where the Hollow Sovereign waits (all implemented, in that run order; the Heart is a boss-only sixth floor, content step C7b, see `docs/specs/CONTENT_EXPANSION.md`). Once the Sovereign has fallen, the Void hides a rift where **Your Echo** waits: a shadow of the Weaver that fights with the Weaver's own Loom and remembers the last one (implemented, C7c).
- **Echoes** are fragments of escaped memories. Weavers carry them back to **the Sanctum**, a pocket of the Weave between runs, to rebuild the **Weaver's Constellation** (meta progression).
- Characters (six, `src/data/characters.ts`, content step C3): **Kaizz** (The Last Weaver, balanced), **Brann** (The Repentant Jailer, durable, binds groups), **Vessa** (The Bloodbinder, pays casts in health, lifesteal), **Orin** (The Starwright, glass cannon, extra Loom slot), **Sefa** (The Inverted Anchor, turns enemy projectiles around), **Ilunë** (The First Weaver, fuses casts, eight Loom slots). Expanded lore and the character art direction proposal: `docs/characters/`.

All names, characters, creatures, art, UI and audio are original. Reference games are quality bars only.

## 3. Core Loop

```
Sanctum (spend Echoes, pick Weaver) → Floor (procedural rooms) → fight / loot / weave → Warden (3 phases)
      ↑                                                                                 │
      └──────────── Run summary: Echoes earned, unlocks, achievements ◄─────────────────┘
```
**Planned loop (spec `docs/specs/HUB_AND_PROGRESSION.md`, not implemented yet):**
- Menu → Play → **the Weavers' Hearth** (no title screen, by the owner's decision of 2026-12-15), a walkable hub, the "pocket of the Weave between runs" of §2 made into a place. It has the Threadsmith's forge, the Echo Peddler, the Star Table (Constellation), the Hall of Weavers (the 3D hero select, built in H2) and one **seam** per biome.
- An **expedition** is one biome floor:
  - its clear opens the next seam;
  - the tier, and so the enemy scaling, equals that biome's old floor depth;
  - a catch-up kit stands in for the loot of the skipped floors.
- Clear or defeat, the Weaver returns to the Hearth.
- The six-floor run above stays as **the Traversal**, opened after the Prison Heart.

- **Moment to moment (seconds):** move, aim, cast the Loom, dash through danger, strike up close for mana.
- **First minutes:** one hint at a time, with the player's own keys, gone once done (`docs/specs/ONBOARDING.md`).
- **Room to room (minutes):** doors seal → waves → doors open → reward (sigil choice, gold, healing, relic) → choose the next door.
- **Run (20–30 min target):** build a Loom that breaks the game in a new way each time.
- **Meta (hours):** Constellation nodes, characters, new sigils in the loot pool, achievements.

## 4. Controls (defaults, all rebindable)

| Action | Keyboard / Mouse | Gamepad |
|---|---|---|
| Move | WASD (camera-relative) | Left stick |
| Aim | Mouse cursor on the ground plane | Right stick (with light aim assist) |
| Cast Loom | Left mouse (hold) | Right trigger (hold) |
| Weave strike (melee, restores mana) | Right mouse | Right bumper |
| Dash (i-frames) | Space | Left trigger / A |
| Interact | E | X |
| Loom & inventory | Tab | Back/View |
| Map | M | Y |
| Pause | Esc | Start/Menu |

## 5. Magic System — the Loom

### 5.1 Sigils (48 base sigils and 16 fusions implemented)
- **Deliveries (17, of 8 kinds):** projectile, beam, explosion, area, summon, trap, orbital, chain. The full list with numbers is `src/data/sigils.ts`.
- **Modifiers (19)**, among them Multishot, Ricochet, Piercing, Homing, Splitting, Delayed Detonation, Quickening (velocity), Expansion (area), Echo (repeated casting), Elemental Conversion, Empower.
- **Multicasts (2):** Twin Cast, Triple Cast. A multicast draws the next N deliveries into one cast.
- **Elements (10):** Fire, Ice, Lightning, Poison, Arcane, Shadow, Light, Nature, Blood, Gravity.
- **Fusions (16):** two base sigils become one delivery at the Fusion Loom (`docs/specs/CONTENT_EXPANSION.md`).

### 5.2 Compilation rules (implemented in `src/magic/compiler.ts`, tested)
- The Loom is read left to right. Modifiers and elements accumulate onto the **next delivery**; a multicast groups the following deliveries into one simultaneous cast.
- At most **2 elements** per delivery (3rd is reported as a diagnostic). "+X% damage" bonuses of a cast add up; prices such as "copies deal 85%" multiply the result. Extra copies, echoes and nodes are capped.
- Diagnostics are shown in the crafting UI: wasted modifiers (no delivery after them), element overflow, empty Loom, multicast without enough deliveries or with none, a repeated element, a modifier the delivery cannot use.
- **Synergies (19, data-driven):** detected from element/modifier/delivery tags on a node, e.g. *Cinder Volley* (fire + multishot projectile), *Frost Nova* (ice explosion), *Storm Lattice* (lightning chain + split), *Singularity Bolt* (gravity heavy orb), *Miasma* (poison area), *Radiant Lance* (light beam), *Crimson Halo* (blood orbitals), *Bramble Snare* (nature trap), *Resonance* (arcane echo), *Shade Pact* (shadow summon), *Thermal Flux* (fire + ice), *Cluster Storm* (multicast + detonation). Seven change what the spell does instead of its numbers: *Briar Conduit* (nature + lightning), *Gilded Blight* (poison + light), *Nightfall Anchor* (shadow + gravity blast), *Winter Briar* (ice + nature), *Debt Current* (blood + lightning chain), *Ashen Mirror* (fire + light lance), *Silent Command* (arcane familiar). Rules, limits and measurements: `docs/specs/LOOM_2.md` §3.
- **Sigil paths (18):** once per floor, a knot in the Weave lets the player set one held delivery on one of three paths for the rest of the run. Six deliveries have paths; every hero starts with at least one of them. A path changes what the delivery does (Spark Bolt: *Overcharge* blasts late, *Chain Reaction* splits, *Arcane Precision* is a fast, thin needle). `docs/specs/LOOM_2.md` §6.

### 5.3 Elements, statuses and reactions
Each element applies one status. A second element hitting a target that carries a status may trigger **one reaction per hit** (internal cooldown 0.35 s per target; reaction damage can never trigger another reaction). Foes that set off the same reaction in the same tick share one burst: each foe takes the strongest part that reaches it, once. The foe that set it off takes all of it, the others 60%. A reaction is measured from the hit without its critical bonus (`docs/specs/LOOM_2.md`):

| Reaction | Requires | Incoming | Effect |
|---|---|---|---|
| Steam Burst | Burning | Ice | AoE + stun (not again for 1.6 s after it ends) |
| Thermal Shock | Frozen | Fire | 250% bonus damage |
| Shatter | Frozen | Gravity/Blood | Guaranteed crit + shards |
| Superconduct | Shocked | Ice | Vulnerable (+40% damage taken) |
| Toxic Blaze | Poisoned | Fire | AoE scaling with poison stacks |
| Wildfire | Rooted | Fire | Burning spreads to all nearby |
| Eclipse | Cursed | Light | Radiant burst |
| Hemorrhage | Bleeding | Shadow | Consumes bleed for instant damage |
| Storm Core | Heavy | Lightning | Lightning chains through all heavy foes |
| Arcane Detonation | Marked | any non-arcane | AoE scaling with distinct statuses |

Lightning's *shocked* status arcs to 2 nearby enemies on the next hit and is consumed (no arc spam).

## 6. Combat

- **Player:** 100 HP, 110 mana regenerating 32/s, 2 dash charges (0.9 s recharge, 0.24 s i-frames), weave strike (120° arc, restores 5 mana per enemy hit), revive only through relics.
- **Damage pipeline:** crit → elemental resistance → armor → taken multipliers (cursed, vulnerable, chilled bonus, exposed boss core) → reactions → statuses → HP / poise → feedback.
- **Poise & stagger:** non-DoT damage depletes poise; at 0 the enemy is staggered (attack cancelled, telegraph removed). Bosses expose their core while staggered.
- **Feel:** input buffer 0.15 s, acceleration 0.07 s, hit stop on crits/reactions/elite kills/boss phases (rate-limited), trauma-based screen shake (scalable / off in settings), hit flash.
- **Reactive rooms** (`docs/world-interaction/REACTIVE_ENVIRONMENT.md`): fight doors shut and open in each world's own way; what lies loose on the floor and the walls answer blasts. Drawing and sound only: collision, damage and routes do not change.
- **Left along the way** (`docs/world-interaction/NARRATIVE_DISCOVERIES.md`): up to two optional finds per floor, twenty-five in all: hidden writing, records, heroes' things, echoes that ask for an answer, a sign before the boss. Each is written once into its world's chapter of the Chronicles. They pay nothing, cost nothing and wait while a fight is on.
- **The key always answers:** pressed on a mechanism or a find that cannot be used during a fight, it says why.
- **Corners do not catch:** a hero who grazes the corner of a stone or wall goes round it (`roundCorners` in `src/sim/motion.ts`); flat walls and speed are as before.
- **Environment:** hazard tiles (DoT + slow, the hero only) that one element calms for 6 to 8 s, always an advantage and never needed: fire burns the thornbramble, ice bears over the Black Water, blood clots the fountain's spill, arcane fixes the unstable glyph, gravity closes the null rift (not in boss rooms); light passing near a hidden wall makes its seams shine; walls that hide secret rooms, one form per world, told by odd stonework, cold dust and a faint whistle (any spell, explosion, beam or strike opens them; what lies behind is not shown before); in half of the floors with such a wall, a mechanism in the same room as its second key, one rule per world: three lamps alight at once, bells rung back in the order heard, a winch that slips, plates stepped on by their marks, a broken ring that closes round a hero who stands still (optional, no element needed, asleep during fights, no reward of its own), doors that seal during fights, arena hazards during the boss fight.
- **Fairness (`docs/specs/FAIR_COMBAT.md`):** walls stop every blow and burst, and the red shape on the ground is cut where they shelter. Foes come around a wall instead of waiting behind it. An attack that travels and begins outside the screen has a mark on the screen's edge.

### Acceptance criteria (combat)
- [x] Every enemy attack emits a telegraph from the attacker before damage (test: `combat.test.ts › every enemy attack is telegraphed`).
- [x] At most 2 melee and 3 ranged attackers act simultaneously (attack tokens; test).
- [x] No swipe, slam, implosion or glyph hurts through a wall, and cover never freezes a fight (`tests/fair-combat.test.ts`).
- [x] Dash i-frames make the player immune (test).
- [x] Reactions never chain; ICD respected; shock arcs consume shocked (tests).
- [ ] Hit feedback (flash, numbers, sound, shake) visible and audible for every hit type — verified in the browser build (see DEVELOPMENT_LOG for the latest E2E evidence).

## 7. Enemies & Boss (Forgotten Forest)

| Enemy | Archetype | Behavior | Counterplay |
|---|---|---|---|
| Thornling | Rusher (melee) | Swarms, quick cone swipe | Kite, AoE |
| Sporecaster | Ranged caster | Keeps distance, spore volleys | Close in, pierce |
| Duskstalker | Assassin | Telegraphed long lunge | Dash sideways |
| Barkhide Brute | Tank | Slow, armored, ground slam | Fire (weak), keep distance |
| Hollow Shaman | Summoner | Summons Thornlings, hollow bolts | Prioritize |
| Gloomwing | Flyer | Flies over obstacles, dive attack | Gravity, lightning |
| Bramblebomb | Exploder | Rushes and detonates (hurts enemies too) | Kill early or bait into groups |
| Lantern Stag (C8) | Support (healer) | Hangs back 7–10 m; its Mend (1.2 s windup, 6 m ring) heals wounded allies 30%; tosses its antlers at a player within 2 m | Burst it during the windup (20% of its HP), stun, freeze or stagger it to snuff the Mend |

Elite variants (bigger, +HP/poise/damage, more gold) appear in elite rooms.

**Boss — Thornveil, the Rootbound Warden (3 phases; redesigned in content step C8):**
- **Weak point, the cage:** its heart hangs in a cage of root ribs. Every cast (thorn ring, rootwall, brood, thorn spiral) opens the cage from windup to the end of its active time (core exposed, +60% damage taken); melee attacks keep it shut.
1. Root slams (3 telegraphed strikes at the player's position), thorn ring, heavy swipe, and the **Rootwall**: roots burst up across the room through its center, with one 3-tile gap, alternating orientation, standing 7 s.
2. (≤ 66% HP) adds Bramblebomb brood, a 180° vine sweep and a four-arm nature **thorn spiral** with safe lanes; the arena edge grows thornbramble (warned 1.5 s before it lands).
3. (≤ 33% HP) it **uproots**: it chases at 3.2 m/s, strides 1.6 s after each attack and trails root patches that hurt and slow like thornbramble (4 s each, at most 24); the hazard ring widens.
- Phases are never skipped (damage clamps at thresholds); transitions are immune and clear hostile projectiles.

## 8. Dungeon Generation (implemented, validated on 500 seeds)

Graph-first: critical path start → 4–6 combat rooms → boss; branches: shop, treasure, elite (required), event shrine, extra combat, extra treasure, secret (probabilistic). Grid embedding guarantees no overlaps; obstacles never disconnect a room; spawn points keep 5 m from doors; encounter budgets scale with depth; from the Catacombs on, a wave is one of the biome's hand-written squads of three to six foes (`docs/specs/GROUP_FIGHTS.md`); validation retries up to 40 attempts. The seed reproduces the floor; there is no screen to enter one yet.

**Destructible objects (Forest pilot):** a plain, a healing and an explosive object stand at room edges and react to every spell, strike and dash. Each pays its fixed reward once. Rules in `docs/world/DESTRUCTIBLE_OBJECTS.md`, odds in `REWARD_TABLES.md`.

## 9. Progression

- **In-run:** sigils (choices biased toward your build tags), relics (42; twelve also carry a deed, a short rule tied to an action such as dashing through a foe or healing at full health: `docs/balance/RELIQUIAS_QUE_AGEM.md`), gold, shop (sigils, relic, healing), shrine (trade 15% max HP for a relic choice; one place per world: root bowl, font of the dead, blood scale, unsigned page, parted stone, each answering in its own way before the relics show), chests, secrets. Gold always adds up to what was owed, comes in three sizes, and what is left on the floor follows the hero through the portal.
- **Meta (Sanctum):** Echoes earned from rooms, elites, boss and achievements. The **Weaver's Constellation** skill tree grants permanent stat nodes, and unlocks sigils in the loot pool. Heroes unlock on their own conditions (`src/data/characters.ts`), not through the tree.
- **Achievements:** local achievement set designed to map 1:1 to Steam achievements later (no Steam calls without owner credentials).

## 10. UI / UX — screens and acceptance criteria

| Screen | Must show / allow |
|---|---|
| Main menu | Live 3D scene, title, Play (lands in the Hearth), Sanctum, Collection, Settings, Quit (desktop build only) |
| Character select | Weaver portrait/model, stats, starting Loom, lock state + unlock condition |
| Hero select, 3D (built, H2) | All six heroes on pedestals, the focused one animated; locked heroes as statues with the condition and progress; stat bars with numbers; Echo unlocks |
| Weavers' Hearth (H3a–H3b: floor, stations, look, keepers, prompts and menu backdrop built; H4–H5: station screens and the full loop built; owner review pending) | Walkable hub; seams with Sealed / Open / New / Cleared states (icon + text); Forge and Peddler screens with exact before → after values |
| HUD | HP with delayed damage trail, mana, dash charges, Loom slots with active cast highlight + recharge, gold, relic row, boss bar with phase notches and the statuses on the boss, status icons over foes' health bars, casts marked when they cannot be paid or would be paid in health, room objective toasts, interact prompt, damage numbers (capped, toggleable), low-HP vignette, edge marks for travelling attacks begun off screen |
| Loom (crafting) | Slots in cast order with group brackets; bag of sigils; drag & drop (mouse) and select-and-place (keyboard/gamepad); per-cast mana, cast delay, recharge; compiler diagnostics; active synergies with the pegs that wove them; at most two synergies within reach of the bag; reactions the Loom can set off; health cost; tooltips with stats and path |
| Inventory | Sigils by kind/element/rarity, relics with descriptions |
| Relic & sigil collection | All relics/sigils, undiscovered as silhouettes |
| Skill tree (Constellation) | Nodes with state, cost and effect, buy with Echoes |
| Map | Visited rooms, room types, current position, uncleared/cleared state |
| Pause | Resume, Settings, Abandon run |
| Settings | Audio buses, screen shake, hit stop, damage numbers, UI scale, reduce flashing, colorblind-safe telegraphs, quality/bloom/resolution scale, control rebinding (keyboard + gamepad), language (English / Português) |
| Victory / Defeat | Run summary (time, rooms, kills, damage, reactions), Echoes earned, unlocks, achievements over the biome's key art; Return to the Hearth focused |
| Choices / dialogs | Sigil or relic choice cards with rarity frame + label (not color only), shrine offering confirm |

Common criteria: every screen operable by mouse, keyboard and gamepad; no hover-only info; text ≥ 18 px at 1080p and UI scale 80–150%; all strings from the localization table (EN + PT-BR); rarity shown by color **and** frame/label.

### The Chronicles

The first visit to a portal opens an illustrated codex that tells the world's story and presents its guardian; a hero's unlock opens theirs. It is short, skippable at any moment, and changes no stat, reward or run. The lectern in the Hearth keeps every chapter found. Every world and hero has a chapter (`docs/chronicles/CHRONICLES_SPEC.md`).

## 11. Art Direction

- **Look:** stylized low-poly 3D built procedurally in code (no third-party art assets), saturated magic against a desaturated, foggy forest; strong rim/emissive accents on actors; HDR bloom only on magic and threats.
- **Readability hierarchy:** player > enemy threats (telegraphs, hostile projectiles: dark core + hot magenta-red rim) > player spells (element colors) > enemies > environment.
- **Element shape language:** fire rising embers, ice falling shards, lightning jagged sparks, poison bubbles, arcane rings, shadow dark-cored violet, light soft halos, nature leaves, blood droplets, gravity inward spiral.

## 12. Audio Direction

- Procedural WebAudio synthesis (no third-party samples): per-delivery cast sounds tinted by element, impact layers (hit, crit, kill), reaction stingers, UI sounds, door and boss cues.
- **Adaptive music:** one written theme per world (`docs/specs/SOUNDTRACK.md`), whose layers follow the state (explore → combat → boss phases).
- Voice limiting and per-sound cooldowns so 30 hits sound like one impact, not noise.

## 13. Vertical Slice Scope

Original scope: 1 biome (Forgotten Forest) · playable character Kaizz (+2 unlockable) · 7 enemy archetypes (≥ 5 required) · 1 three-phase boss · 32 sigils (≥ 15 required) · Loom crafting UI · inventory · HUD · procedural VFX and audio · meta progression and save. All of it was built; the game has since grown to six floors, six heroes and 64 sigils (README).
Out of scope for the slice: co-op, Steamworks calls (needs owner credentials), localization beyond EN/PT-BR.
