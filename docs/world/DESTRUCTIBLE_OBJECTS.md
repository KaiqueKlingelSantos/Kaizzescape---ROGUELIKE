# KAIZZESCAPE — Destructible Objects

> **Status:** Forest, Catacombs, Citadel, Ruins and Void implemented, awaiting the owner's review. Other biomes: not started.
> Rewards and odds: `REWARD_TABLES.md`. Captures: `captures/destructibles/forest-objects.jpg`, `abyssal_catacombs-objects.jpg`, `crimson_citadel-objects.jpg`, `arcane_ruins-objects.jpg` and `void_dimension-objects.jpg` (`node e2e/objects.mjs`).

## 1. The three Forest objects

| Object | HP | Role | Reads as |
|---|---|---|---|
| **Traveler's Cocoon** (Casulo do Viajante) | 18 | Plain: any reward, or nothing. Fire deals 50 % more, nature half | Pale thread bundle held by roots, a buckle showing |
| **Sap Bloom** (Flor de Seiva) | 12 | Always heals 12 % of max HP | Dark petals around a glowing green bulb |
| **Sporeswell** (Fungo Inchado) | 1 | Explosive: 0.8 s fuse, radius 2.6 | Dark red cap with glowing orange spots |

The Sporeswell deals 40 poison damage to enemies and 14 to the hero, before floor scaling. Damage falls to 60 % at the edge. It uses the game's normal danger marking on the floor, and it can set off others.

### 1.1 The three Catacomb objects

| Object | HP | Role | Reads as |
|---|---|---|---|
| **Votive Jar** (Jarro Votivo) | 16 | Plain: any reward, or nothing. Gravity deals 50 % more, poison half | Clay jar with two handles and faintly lit blue bands |
| **Candle Shrine** (Altar de Velas) | 12 | Always heals 12 % of max HP. Fire deals 50 % more, ice half | Stone altar buried in wax under lit candles |
| **Cracked Bell** (Sino Rachado) | 1 | Dangerous: 0.65 s warning, radius 3.4 | Verdigris bell in a timber frame, light leaking from its crack |

The bell **shoves everyone outward and hurts nobody**: about 2.6 tiles at the center and 1.6 at the edge, less for heavy enemies. It uses the same external velocity as any knockback, so walls stop it. A dashing hero is not moved. The ring also shatters the objects it reaches.

### 1.2 The three Citadel objects

| Object | HP | Role | Reads as |
|---|---|---|---|
| **War Trunk** (Baú de Campanha) | 20 | Plain: any reward, or nothing. Fire deals 50 % more, blood half | Iron-bound oak trunk with a faintly lit lock |
| **Surgeon's Basin** (Bacia do Cirurgião) | 12 | Always heals 12 % of max HP. Lightning deals 50 % more, light half | Silver basin of clean water, the only pale light in the fortress |
| **Blood Cask** (Barril de Sangue) | 1 | Explosive: 0.75 s fuse, radius 2.8 | Swollen barrel leaking red light between its staves |

The cask deals 42 blood damage to enemies, which leaves them bleeding, and 15 to the hero, before floor scaling. It uses the game's normal danger marking and can set off others.

### 1.3 The three Ruins objects

| Object | HP | Role | Reads as |
|---|---|---|---|
| **Reading Desk** (Mesa de Leitura) | 18 | Plain: any reward, or nothing. Fire deals 50 % more, arcane half | Walnut desk with an open book and a lit lamp |
| **Ink Well of Light** (Tinteiro de Luz) | 12 | Always heals 12 % of max HP. Shadow deals 50 % more, light half | Marble inkwell full of golden light, with a tall quill |
| **Unstable Prism** (Prisma Instável) | 1 | Dangerous: 0.7 s warning, five rays | Cracked rose crystal in a snapped brass ring, five bands of color at its foot |

The prism **splits the spell that hits it into five evenly spaced rays**. The first carries on in the direction of the blow, so whoever struck it stands between two rays. Each ray is 5.5 tiles long, 0.8 wide, and stops at walls. A ray deals 48 damage to enemies and 15 to the hero, before floor scaling, and nobody is hurt by two. It has the element of the spell, or arcane when a dash or a plain hit lit it, and it leaves that element's status on enemies. The floor marks every ray for the whole warning. A ray lights the next prism in its own direction and breaks the objects in its way.

### 1.4 The three Void objects

| Object | HP | Role | Reads as |
|---|---|---|---|
| **Thread Spool** (Carretel de Fio) | 18 | Plain: any reward, or nothing. Fire deals 50 % more, gravity half | Giant wooden spool split down the middle, wound in stolen colors, a needle through it |
| **Star Seed** (Semente de Estrela) | 12 | Always heals 12 % of max HP. Shadow deals 50 % more, light half | Pale gold star hovering in an open pod of dark glass |
| **Collapsing Knot** (Nó em Colapso) | 1 | Dangerous: 0.9 s warning, pulls, then lets go | Tangle of black cord around a rose-hot heart, floor tiles leaning toward it |

The knot **pulls first and hurts after**. While its warning runs, everyone within 3.2 tiles is drawn toward it at 3 tiles per second. The slowest hero walks at 5.7, so walking out always works, and a dash ignores the pull. Heavy enemies resist it as they resist knockback. Then it lets go: 40 gravity damage to enemies and 14 to the hero, before floor scaling, and a hard push outward for the enemies (hits never push the hero in this game). Walls block both the pull and the burst. It can set off other knots.

## 2. Rules

- **No second combat system.** Objects take hits from the existing spells, Weave Strike, dash and enemy attacks. They are not actors: never targeted by homing or summons, and they do not use up pierce or bounces.
- **One reward, once.** The reward is fixed when the floor is generated and paid on break. A broken object stays broken and leaves a dark husk.
- **Nothing is wasted.** Heals and mana wait on the ground until the hero needs them.
- **No farming.** Objects never respawn. The Hearth, boss rooms, shops and secret rooms have none.
- **Same game on every quality setting.** Only the particle count changes.

## 3. Placement

Seed streams `props` and `props.rewards`, after room shapes, so layouts and other loot do not change. Objects stay at room edges: 3.5 tiles from doors, 2.5 from the fight center, 1.2 from spawn points, 1.3 apart, never in narrow passages. Measured average: 20.1 objects per Forest floor (2,000 floors), 21.5 per Catacomb floor and 21.4 per Citadel, Ruins and Void floor (1,000 floors each), at most five in a room. Catacomb objects always stand on dry floor.

## 4. Code

| Part | File |
|---|---|
| Data (objects, tables, boons, placement) | `src/data/props.ts` |
| Placement and reward rolls | `src/world/props.ts` |
| Hits, fuse, break, reward | `src/sim/props.ts` |
| Models, husks, chips | `src/render/propView.ts` |
| Sound | `AudioEngine.prop` |
| Tests | `tests/props.test.ts`, `tests/catacomb-props.test.ts`, `tests/citadel-props.test.ts`, `tests/ruins-props.test.ts`, `tests/void-props.test.ts`, `tests/prop-view.test.ts` |

To add an object: a row in `PROPS`, a model in `MODELS`, the biome's row in `PROP_TABLES`, and the Portuguese name in `src/data/contentText.ts`. The models are built in code by this project; no external asset is used.

## 5. Known limits

- Enemies walk through objects. The hero is pushed around them.
- Lingering area reactions and boss-only attacks do not hit objects.
- Weave Strike on an object gives no mana.
- Sounds were not checked by ear, and no real GPU or device was measured.
