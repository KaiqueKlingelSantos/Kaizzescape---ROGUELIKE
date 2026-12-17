# KAIZZESCAPE — Character Roster: audit (Stage 1) and cast proposal (Stage 2)

> Status: **approved by the owner on 2026-12-15** (recommendations Q1–Q6 and the start of Stage 3). Stage 3 (Kaizz) is in production; see §5 for what exists and its evidence.
> Brief: "KAIZZE — Heroes & Character Design Master Prompt" (owner, 2026-12-15), stages 1 and 2. Stage 3 (the first complete reference character) starts only after approval.
> Companion documents: `CHARACTER_DESIGN_GUIDELINES.md` (art direction, budgets, pipeline, originality rules) and `CHARACTER_LORE.md` (story per hero).

## 0. Owner decisions

The brief was written for a different kind of game in places. These points change what gets built, so they were listed before the audit. **The owner approved every recommendation below on 2026-12-15** ("Aprovar e iniciar Kaizz"). For Q6 the recommendation was to leave it to the owner, so pronouns stay as they are in the game texts until the owner says otherwise.

| # | Brief says | KAIZZESCAPE today | Recommendation (approved) |
|---|---|---|---|
| Q1 | "Deduction game", "room", "lobby" | A single-player action roguelike. The closest things to a lobby are the hero select (built in hub step H2) and the Weavers' Hearth hub (H3, not built). | Read "lobby" as the Hearth and its Hall of Weavers. No multiplayer, rooms or deduction mechanics. |
| Q2 | Mobile first | PC and Steam, with the Steam Deck as the low-power target. Keyboard, mouse and gamepad; no touch UI. | Use the Steam Deck (1280×800, about 15 W) as the low-power budget. It covers what "mobile first" protects (triangle, material and memory budgets, lazy loading, a fallback). A phone or tablet port is a separate decision, not in scope. |
| Q3 | Freemium with cosmetics | Premium; CLAUDE.md pillar 5: "Fair and respectful, no abusive monetization." | Stay premium. Build the cosmetic system so skins can be **earned in play** (achievements, seams cleared). No store, no payments, no paid currency. Payments would need your explicit authorization in any case, and none will be implemented. |
| Q4 | "Create the characters" | Six heroes already exist, designed with you in content step C3 (you picked the concepts from image sheets, weakest unlock to best). Their traits, stats, unlocks and lore are in the game and tested. | **Keep the six and raise their production quality.** Do not replace them. Each keeps its name, trait, unlock, silhouette idea and palette; the models, faces, animation and presentation are rebuilt to a higher standard. |
| Q5 | Commercial (AAA/AA) quality | Every model is procedural code (three.js primitives). No sculpt, texture painting or rigging tool is in this container. | See §4. The Blender pipeline lets me build real skinned, animated models from versioned Blender Python scripts. Hand-sculpted faces and painted textures at a commercial bar need a human 3D artist. Hiring one, or using an AI model generator, needs your authorization (and for AI tools, a licence that allows commercial use). |
| Q6 | Pronouns | Brann is "he"; Sefa and Ilunë are "she" in the game texts. Kaizz, Vessa and Orin have none. | Your call. These documents use the names, and neutral "they" where a pronoun cannot be avoided. |

## 1. Stage 1 — Audit of the current heroes

### 1.1 Method

- **Models:** each hero built with `buildHero(id)` (`src/render/heroes.ts`) and measured in the dev gallery (`src/dev/gallery.ts?only=heroes`) on the production build: draw calls, triangles, materials, named parts, height. The rim shell counts as a draw.
- **Looks:** the C3 sheet `docs/visual/c3/heroes.jpg` (in-game lighting), the H2 select captures `docs/visual/h2/select-*.jpg`, and in-run captures from `e2e/capture.mjs`.
- **Data:** `src/data/characters.ts` (stats, traits, unlocks, lore), `docs/specs/CONTENT_EXPANSION.md` §3.1 (design intent), `docs/ASSET_LICENSES.md` (provenance).
- **Not measured:** real GPUs, the Steam Deck and phones. This container renders with SwiftShader (`docs/PERFORMANCE_REPORT.md` §1).

### 1.2 Measured data (production build, 2026-12-15)

| Hero | Draw calls | Triangles | Materials | Named parts besides the hands | Height (m) | Skeleton | Textures | Faces |
|---|---|---|---|---|---|---|---|---|
| Kaizz | 23 | 2,114 | 16 | loom, staff, cape | 2.00 | none | none | glowing eyes in a dark cowl |
| Brann | 13 | 1,348 | 8 | lantern, staff (the key), cape (tabard) | 1.93 | none | none | gold slit in an iron visor |
| Vessa | 13 | 1,738 | 9 | staff (the needle), cape (ribbon) | 2.10 | none | none | dark face, two red dots |
| Orin | 14 | 1,510 | 9 | halo (armillary rings), cape | 2.05 | none | none | dark face, lens rings |
| Sefa | 11 | 1,872 | 8 | halo (anchor orbit) | 2.22 | none | none | dark face, two white dots |
| Ilunë | 13 | 1,744 | 8 | halo (loom wheel), cape (train) | 2.35 | none | none | faceless veil (by design) |

Every hero also has `handL` and `handR` (the cast origins, `render/heroes.ts` `hand()`). All six:
- use the actor master shader (hit flash, dissolve, status overlays, rim) and one inverted-hull accent rim shell;
- are animated procedurally only: breath, lean, squash on landing, cast lift and reach, hand bob, halo spin, cape sway (`render/procAnim.ts`, `render/entities.ts`);
- are loaded with the game code (no lazy loading; each is a few kilobytes of code, not an asset file);
- are original: designed for this project and built from primitives in code (`docs/ASSET_LICENSES.md`).

In the H2 select (six heroes on stage, statues included) the scene costs 67 to 164 draw calls by preset, under every ceiling (`docs/PERFORMANCE_REPORT.md` §7.17).

### 1.3 Findings across the roster

| # | Finding | Severity for a commercial bar |
|---|---|---|
| F1 | **Faceted primitive bodies.** Cones, boxes and spheres with flat colors read as clean toys at gameplay distance, but look unfinished at the select's close-up (zoom 2.8) and would in a portrait. | High |
| F2 | **No faces or expressions.** Four of six have a black face with two glowing dots. Ilunë is faceless and Brann visored by design, which is fine for two, not for four. Nobody can smile, wince or look determined. | High |
| F3 | **Floating sphere hands.** Every hero ends in glowing orbs instead of hands. It reads "generic mage". | Medium |
| F4 | **No skeleton, so no authored animation.** No entrance, victory, defeat, hit, death or selection clip. The procedural layer is good for readability, but it cannot act. | High |
| F5 | **Similar body masses.** Kaizz, Vessa, Orin and Ilunë are all robed cones; the accessories (loom forearm, needle, armillary sphere, loom halo) carry the identity. Brann (block) and Sefa (inverted wedge) are distinct. | Medium |
| F6 | **No portraits or icons.** Cards, the HUD and the results screen show a color swatch, never the character. | Medium |
| F7 | **Draw calls per hero vary 11–23,** because each material is a separate draw after merging. Fine today, but a textured, skinned hero should be 2–3 draws. | Low |
| F8 | **No cosmetic or variant system.** Colors are constants per hero. | Low (needed only if skins are approved) |
| F9 | **No fallback path,** because there is no asset to fail. Once heroes become files, a fallback is required. The procedural models are that fallback for free. | Low |
| F10 | **No physical device test** (Deck, iGPU, dedicated GPU). | Medium (KZS-019, KZS-020) |

### 1.4 Per hero

**Kaizz — The Last Weaver** (default)
- *Appearance:* a young figure in an indigo patched coat with a rounded cowl and a long tail down the back. The left forearm is a loom frame with glowing cyan warp threads; the right hand holds a staff topped with a thread spool.
- *Model quality:* the most detailed of the six (16 materials, 2.1k triangles), and the most draw calls (23).
- *Personality as shown:* only through the cowl and the cyan eyes; nothing in the model shows humor or fear.
- *Differentiators:* the loom forearm, which is unique in the cast, and the thread spool.
- *Problems:* the face is a shadow with eyes (F2); sphere hands (F3); the coat is a cone like three others (F5).
- *Improvements:* show the face (lower cowl, visible eyes and mouth); a real hand plucking a warp thread; asymmetric coat with patches; the loom forearm as the hero prop with animated threads.

**Brann — The Repentant Jailer** (30 Echoes)
- *Appearance:* a broad square leather coat with a belt and buckle, a chain across the chest, a hood and iron visor with a lantern-colored slit, a lantern on a back yoke, gauntlets and an old warden key in the right fist.
- *Model quality:* strong, readable block silhouette at 1.3k triangles and 13 draws.
- *Personality:* heavy and guarded; the visor hides everything else.
- *Differentiators:* the lantern above the shoulder and the square mass. He is the clearest "tank" read in the cast.
- *Problems:* no face, so no repentance can be read (F2); gauntlets end in orbs (F3).
- *Improvements:* a half visor that shows a weathered jaw and beard; chain links that swing; lantern light that gutters on low health.

**Vessa — The Bloodbinder** (60 Echoes)
- *Appearance:* a narrow-waisted wine gown flaring to the floor, split at the front; a high standing collar; long narrow sleeves; a steel needle taller than the body, with a red thread spiralling down around the figure.
- *Model quality:* good accessories; the gown is a cone (F5).
- *Personality:* elegant and severe through the collar and needle; the face is two red dots.
- *Differentiators:* the needle and the red thread spiral.
- *Problems:* F2, F3, F5. The thread spiral reads as rings from the iso camera rather than as thread.
- *Improvements:* a face with sharp features and a thin red thread-stitch motif (embroidery, not wounds; see the guidelines §8); a tapered gown with a long split and a train; a thread that visibly runs from the needle's eye.

**Orin — The Starwright** (defeat Thornveil)
- *Appearance:* a deep violet robe with a star-chart mantle dotted with stars, a tall cap with a brass band, two glowing lens rings over the eyes, an armillary sphere rotating behind the head, and an open star book.
- *Model quality:* good identity props; robe cone (F5).
- *Personality:* scholarly, but only through props.
- *Differentiators:* the armillary sphere and the lenses.
- *Problems:* F2, F3, F5. The book is small and reads as a light square.
- *Improvements:* a slight, stooped build with long fingers; a face with round lenses pushed up on the forehead; a bigger book with glowing star diagrams; the sphere linked to the trait (rings light up as stars align).

**Sefa — The Inverted Anchor** (defeat the Archivist)
- *Appearance:* hovering 15 cm above the floor; a robe narrow at the knees and flaring wide toward the chest, as if falling upward; a shaved head under a floating ring; a scarf streaming upward; prayer beads; an upside-down anchor and two pebbles orbiting.
- *Model quality:* the most original silhouette (inverted wedge) at 11 draws.
- *Personality:* calm, through the hover and the beads; the face is two dots.
- *Differentiators:* the hover, the inverted cloth and the orbiting anchor.
- *Problems:* F2, F3. The anchor is small at gameplay distance.
- *Improvements:* a serene, expressive face; cloth and scarf simulated as if gravity points up; a larger anchor on a chain that swings around her.

**Ilunë — The First Weaver** (defeat the Hollow Sovereign)
- *Appearance:* the tallest (2.35 m), a pearl gown with a gold hem and a train, a smooth faceless veil with one gold thread down its front, a loom-wheel halo with warp spokes spinning behind the head, four arms (the upper pair casts, the lower pair holds a glowing weft).
- *Model quality:* striking halo; the lower arms are hard to see from the iso angle.
- *Personality:* aloof and ancient; faceless by design, so the body must act.
- *Differentiators:* the halo, the four arms and the veil.
- *Problems:* F3, F5. The four arms read only from some angles. A cultural-sensitivity review is needed (guidelines §8).
- *Improvements:* arms that work like loom shuttles, passing the weft between them; the veil's thread brightening and patterning as her "expression"; a heavier, layered train.

### 1.5 Audit verdict

The cast's ideas are strong and distinct: six props and six mechanics that match. The production is prototype grade: primitives, no faces, no skeleton, no portraits. The right move is a **fidelity upgrade of the same six heroes**, not a new cast.

## 2. Stage 2 — Cast proposal

Archetypes are starting points only. Each hero is defined by a mechanic, a prop and a wound in their story, not by a class label.

| # | Hero | Role in play (from the tested traits) | Complexity | Unlock |
|---|---|---|---|---|
| 1 | Kaizz, the Last Weaver | balanced; rewards hitting often (threads cut the recharge) | Simple | default |
| 2 | Brann, the Repentant Jailer | durable melee-range anchor; binds groups and shares damage | Simple | 30 Echoes |
| 3 | Vessa, the Bloodbinder | risk and sustain; spends HP as mana, heals on Blood reactions | Intermediate | 60 Echoes |
| 4 | Orin, the Starwright | burst; rewards pauses between casts | Intermediate | defeat Thornveil |
| 5 | Sefa, the Inverted Anchor | counterplay; turns enemy projectiles around with the dash | Advanced | defeat the Archivist |
| 6 | Ilunë, the First Weaver | expert; fuses the first two casts each room, eight Loom slots | Advanced | defeat the Hollow Sovereign |

The sheets below fill every field the brief asks for. Names, titles, traits, unlocks and stats are unchanged (they are in the game and tested). Lore is expanded in `CHARACTER_LORE.md`.

### 2.1 Kaizz — The Last Weaver

| Field | Proposal |
|---|---|
| Personality | Wry, stubborn and curious; covers fear with jokes; protective of anyone else trapped in the prison. |
| Origin | The final apprentice of the Loomkeepers. Woke inside the Unwoven with a cracked Loom and a stolen name. |
| Psychology | Want: to get out. Need: to recover who they were. Fear: being made into one of the prison's tools. Flaw: does everything alone. |
| Appearance | Young adult, slight build. Face visible under a rounded cowl: tired eyes that glow cyan only while casting, a determined mouth. |
| Silhouette | Asymmetric: the cowl's long tail behind, the loom-frame forearm on the left, a weaving shuttle held like a short baton in the right hand. Readable as a black shape at 64 px. (Stage 3 change: the spool-topped staff was a distaff, the prop the similarity review in `CHARACTER_DESIGN_GUIDELINES.md` §8 flagged; the shuttle is what passes the weft through the forearm's warp, so it also shows the trait.) |
| Palette | Indigo coat `#2b3f6b`, cyan thread `#7cf3ff` (accent, emissive only), undyed linen `#d8ccb4` for patches and wraps (value contrast against the dark coat). |
| Costume | A traveling coat of patched woven cloth, wrapped shins, a satchel of sigil cards. |
| Accessories | The loom forearm with taut warp threads; the shuttle baton with a glowing bobbin of thread; a broken Loom ring on the belt. |
| Expressions | Wary neutral, determined (casting), wince (hit), grin (victory), exhausted (defeat), surprised (pickup). |
| Signature pose | Left forearm raised, warp threads taut and glowing, right hand plucking one thread. |
| Entrance | Steps out of a seam of light; the threads stitch closed behind. |
| Idle | Breath; plucks a warp thread now and then with the shuttle's tip. |
| Victory | Snaps a thread taut; it rings and light motes rise (≤ 3 Hz, honoring Reduce flashing); a small grin. |
| Defeat | Kneels; threads unravel from the forearm; the cowl falls back. |
| Selection | Turns to the camera, raises the loom forearm, threads light up one after another. |
| Profile icon | The cowl's silhouette crossed by one cyan thread. |
| Portrait | Three-quarter bust, cowl pushed back, face lit from below by the forearm threads. |
| In-game description | "Kaizz woke inside the prison with a cracked Loom and someone else's name. Every thread they pull is a step back toward who they were." |

### 2.2 Brann — The Repentant Jailer

| Field | Proposal |
|---|---|
| Personality | Gruff, quiet, deliberate; dry humor; protective to a fault. |
| Origin | Once the key-warden of the Unwoven, he locked Weavers away. Now he walks its halls in chains he forged himself, carrying the lantern of his old rounds. |
| Psychology | Want: to free those he locked up. Need: to forgive himself. Fear: that he deserves the chains. Flaw: punishes himself. |
| Appearance | Big and older (his fifties), broad shoulders, weathered jaw with a cropped grey beard under a half visor. |
| Silhouette | A square block with a lantern rising above the left shoulder and a long key at his side. |
| Palette | Worn leather `#3b3226`, lantern gold `#ffc65c` (accent), cold iron `#6b6f78`. |
| Costume | Heavy jailer's coat, belt and buckle, a chain crossing the chest, gauntlets. |
| Accessories | The lantern on a yoke, the old warden key, a ring of broken keys on the belt (one per freed prisoner). |
| Expressions | Stoic, strained (blocking a hit), a rare grim smile (victory), shame (defeat). |
| Signature pose | The key planted like a cane, lantern raised to look ahead. |
| Entrance | The lantern's light arrives first; then he steps in, chain rattling. |
| Idle | Shifts the chain on his chest; the lantern sways. |
| Victory | Lifts the lantern high; the chain slackens. |
| Defeat | Drops to one knee; the lantern gutters but stays lit. |
| Selection | Unhooks the key, turns it in the air with an audible click. |
| Profile icon | A lantern inside a key's bow. |
| Portrait | Three-quarter bust, half visor up, lantern light from the side. |
| In-game description | "Brann kept the keys of this prison. Now he carries its chains, and he means to open every door he ever locked." |

### 2.3 Vessa — The Bloodbinder

| Field | Proposal |
|---|---|
| Personality | Elegant, sardonic, fiercely principled; pays every debt, owes nobody. |
| Origin | A heretic of the Crimson Citadel who learned that the Weave answers faster when paid in blood. |
| Psychology | Want: to tear down the Citadel's creed. Need: to accept help. Fear: being in anyone's debt. Flaw: pride; will pay any price personally. |
| Appearance | Tall and narrow, sharp features, a thin red thread-stitch pattern embroidered on gloves and collar (embroidery, not wounds). |
| Silhouette | A tall vertical line (the needle) beside a tapered gown with a long front split and a high flared collar. |
| Palette | Wine `#5a1222`, crimson thread `#ff4d6d` (accent), bone white `#e9e2d6`. |
| Costume | A tapered gown with a train, a high standing collar, long gloves. |
| Accessories | The steel needle taller than its bearer; the red thread running from its eye around the body. |
| Expressions | Composed smirk, focused, pain held back, victorious disdain, shock (defeat). |
| Signature pose | Needle planted like a lance, thread drawn taut in the other hand. |
| Entrance | The red thread stitches the outline into the room, then fills it. |
| Idle | Rethreads the needle; the thread drifts. |
| Victory | Draws the thread taut; a bead of light runs along it. |
| Defeat | The thread snaps; Vessa kneels against the needle. |
| Selection | Spins the needle once; the collar flares. |
| Profile icon | A needle's eye with a red thread through it. |
| Portrait | Profile view, collar framing the face, red light along the thread. |
| In-game description | "Vessa learned the Citadel's oldest secret: the Weave answers faster when you pay in blood. Vessa has never minded paying." |

### 2.4 Orin — The Starwright

| Field | Proposal |
|---|---|
| Personality | Precise, gentle, absent-minded; talks to the stars; fragile but brave. |
| Origin | An archivist of the Arcane Ruins who reads spells like constellations. |
| Psychology | Want: to chart the prison's whole sky and find its edge. Need: to act without perfect information. Fear: chaos. Flaw: hesitates. |
| Appearance | Slight and stooped, long fingers ink-stained, round lenses pushed up on the forehead that drop over the eyes when aiming. |
| Silhouette | The armillary sphere above and behind the head, a tall brass-banded cap, an open book held out. |
| Palette | Deep violet `#2a2150`, lavender starlight `#c77dff` (accent), brass `#b08d57`. |
| Costume | A robe with a star-chart mantle, sleeves rolled back. |
| Accessories | Armillary sphere, star book, lenses. |
| Expressions | Thoughtful, delighted (critical hit), flinch, quiet pride, dismay. |
| Signature pose | Book open on one arm, the other hand tracing a constellation in the air. |
| Entrance | Stars connect into the outline, then the figure steps out of it. |
| Idle | Adjusts the lenses; the sphere turns; pages flutter. |
| Victory | Closes the book; three stars align overhead (the trait's stars). |
| Defeat | The book falls; the stars scatter. |
| Selection | The sphere spins up, the lenses drop and flash once. |
| Profile icon | Three aligned stars inside a ring. |
| Portrait | Three-quarter bust, lenses down, the sphere's rings behind the head. |
| In-game description | "Orin reads spells like constellations: slowly, carefully, and then all at once." |

### 2.5 Sefa — The Inverted Anchor

| Field | Proposal |
|---|---|
| Personality | Serene, playful, contrarian ("down is only a suggestion"); meditative. |
| Origin | A monk of the Arcane Ruins who fell upward when the prison closed. She walks on the ceiling of the world and drags everything thrown at her into her own orbit. |
| Psychology | Want: to find where she fell from. Need: to let others in. Fear: being pinned down. Flaw: detachment. |
| Appearance | Shaved head, a calm, open face, bare feet pointing down, a floating ring above the head. |
| Silhouette | An inverted wedge (narrow at the knees, wide at the chest), a scarf streaming upward, the anchor circling on a chain. |
| Palette | Slate `#2c2f4a`, periwinkle `#8fa8ff` (accent), sand `#cbb994`. |
| Costume | A robe whose cloth falls upward, wide sleeves, a sash. |
| Accessories | The upside-down anchor on a chain, two orbiting pebbles, a string of plain beads (no symbol of a real religion). |
| Expressions | Calm smile, focus, surprise, open laughter (victory), quiet sorrow (defeat). |
| Signature pose | Hovering, one palm raised, the anchor sweeping around her. |
| Entrance | Falls in from above and flips upright at the last moment. |
| Idle | Turns slowly in the air; the beads click; the scarf ripples up. |
| Victory | Flips upside down and laughs. |
| Defeat | Gravity returns; she drops to the floor and the anchor thuds beside her. |
| Selection | The anchor's orbit speeds up; the scarf whips. |
| Profile icon | An upside-down anchor inside an orbit ring. |
| Portrait | Three-quarter bust, shaved head under the floating ring, the scarf rising behind. |
| In-game description | "Sefa fell upward when the prison closed. Now everything thrown at her falls her way." |

### 2.6 Ilunë — The First Weaver

| Field | Proposal |
|---|---|
| Personality | Ancient, gentle and cold at once; speaks rarely; carries guilt behind calm. |
| Origin | The Weaver who wove the prison, faceless now behind her veil. She remembers every pattern, and she has four hands to weave them with. |
| Psychology | Want: to unmake what she made. Need: to tell the others the truth. Fear: that her pattern repeats. Flaw: secrecy. |
| Appearance | The tallest; a smooth veil with one gold thread down its front; four arms that move like the shuttles of a loom. |
| Silhouette | The loom-wheel halo, the long train, the tall veil. |
| Palette | Pearl `#d9d0e6`, gold `#ffd27a` (accent), deep loom-wood brown `#4a3426` for the halo's frame. |
| Costume | A long gown with a gold hem and a layered train. |
| Accessories | The loom-wheel halo; the glowing weft passed between the lower hands. |
| Expressions | Faceless by design: the veil thread brightens, dims and patterns; hand posture and halo speed carry mood. |
| Signature pose | All four hands weaving one glowing weft in front of her. |
| Entrance | The halo spins up and threads weave her from the hem upward. |
| Idle | The lower hands pass the weft; the halo turns slowly. |
| Victory | All four hands open; the halo brightens (≤ 3 Hz, honoring Reduce flashing). |
| Defeat | The halo stops; the arms fold. |
| Selection | The veil's thread lights; the halo turns once. |
| Profile icon | The loom-wheel halo. |
| Portrait | Front view, veil and halo centered, gold light on the thread. |
| In-game description | "Ilunë wove the prison. She remembers every pattern in it, and she has four hands to unpick them." |

## 3. What Stage 3 will deliver (after approval)

The first complete reference character is **Kaizz**, the default hero and the one most players will see first. Deliverables, each with evidence:

1. A versioned Blender source and an exported `public/models/heroes/kaizz.glb`. *(Stage 3: the Blender scripts in `art/blender/` are the source; the `.blend` is rebuilt from them on demand and not committed. See `CHARACTER_ASSET_PIPELINE.md` §3.)*
2. A shared humanoid skeleton (also used by the other five), skinned body, face rig with the six expressions, and the clips: idle, run, dash, cast, strike, hit, death, entrance, victory, defeat, selection.
3. Two LODs (close-up and gameplay), a 1024² palette and detail atlas, at most 3 draw calls.
4. A tested glTF loader: validates bone names, part names, clip names, triangle and texture budgets; falls back to the procedural model on any failure.
5. Portrait (512²) and icons (128², 64²) rendered from the model.
6. Captures: side by side with today's model in the select, the Hearth (when built) and a fight, on every preset, plus the draw-call, memory and load-time numbers.

You approve Kaizz before the other five are produced (Stage 5).

## 4. What I can and cannot produce here (honest scope)

| Can do in this container | Needs a human artist or your authorization |
|---|---|
| Blender Python scripts that model, rig, weight, animate and export glTF reproducibly (if the Blender module installs here; it is on PyPI and checked at Stage 3) | Hand-sculpted faces and painted textures at a AAA/AA bar |
| A shared skeleton, keyframed clips, shape-key expressions | Motion capture |
| Palette atlases and procedural texture detail | Concept paintings |
| The loader, LODs, budgets, tests, captures and docs | Hiring a freelancer (needs your authorization) |
| | Any AI model or texture generator (needs your authorization and a licence that allows commercial use; CLAUDE.md also forbids generative-AI assets without approval) |

The honest expectation: scripted models will be clearly better than today's (real hands, faces, skinned animation, acting), but a commercial hero line usually passes through a sculpting artist. The pipeline in `CHARACTER_DESIGN_GUIDELINES.md` §6 is built so an artist can replace any piece later without code changes.

## 5. Stage status

| Stage | Status | Evidence |
|---|---|---|
| 1 Audit | **Done** | §1 of this document; measurements from the production build |
| 2 Art direction and cast proposal | **Done, awaiting approval** | §0 decisions, §2 sheets, `CHARACTER_DESIGN_GUIDELINES.md`, `CHARACTER_LORE.md` |
| 3 Reference character (Kaizz) | **Done** | `public/models/heroes/kaizz.glb` built by `art/blender/build.py` (deterministic), loaded lazily with a procedural fallback; 12 clips, 7 face shapes, portrait and icon. Acceptance: A1–A5 and A8–A12 Done, A6 and A7 Partial (`CHARACTER_ASSET_PIPELINE.md` §12); N1–N6 Done (`CHARACTER_ANIMATION_GUIDELINES.md` §7). Measurements: `PERFORMANCE_REPORT.md` §7.18. Captures: `docs/visual/k3/` |
| 4 Validation | **Done** | The owner approved Kaizz as built on 2026-12-16 ("Aprovar Kaizz"), after seeing the before/after captures, the portrait and the icon, and the review notes in the Stage 3 report (thin, tall silhouette; thick cyan rim; low eyelids) |
| 5 Remaining characters | **Built (5 of 5), awaiting the owner's review** | Order: Brann, Vessa, Orin, Sefa, Ilunë (unlock order). Deltas from the Kaizz pipeline in `CHARACTER_ASSET_PIPELINE.md` §13. **Brann built:** `public/models/heroes/brann.glb`, portrait and icon; S1–S5 and S8–S10 Done, S6 Partial (the chain and key sounds and the guttering lantern are not made), S7 not applicable (§13.5). Measurements: `PERFORMANCE_REPORT.md` §7.19. Captures: `docs/visual/s5/brann/`. Not yet reviewed by the owner. **Vessa built:** `public/models/heroes/vessa.glb`, portrait and icon; S1–S5 and S7–S10 Done, S6 Partial (the entrance's stitched outline, victory's bead of light and the sounds are not made; the idle flourish does not pass the thread through the eye). Measurements: `PERFORMANCE_REPORT.md` §7.22. Captures: `docs/visual/s5/vessa/`. Not yet reviewed by the owner. **Orin built:** `public/models/heroes/orin.glb`, portrait and icon; S1–S5 and S8–S10 Done, S6 Partial (the entrance's star outline, victory's three aligned stars, defeat's scattering stars, the lens flash in select and the sounds are not made; the page flutter moves the cover, with no separate page bone), S7 not applicable (§13.5). Measurements: `PERFORMANCE_REPORT.md` §7.23. Captures: `docs/visual/s5/orin/`. Not yet reviewed by the owner. **Sefa built:** `public/models/heroes/sefa.glb`, portrait and icon; S1–S5 and S7–S10 Done, S6 Partial (the beads' click and the anchor's thud are not made; the laugh is the joy expression only). S7 adds two mitigations to §8: the raised palm faces up, never forward (not the abhaya gesture), and the floating ring is a chunky, tilted, nine-sided slate stone with three small runes rather than a thin glowing circle, so it does not read as a halo; whether any ring above the head is acceptable is left to the owner's cultural review. Measurements: `PERFORMANCE_REPORT.md` §7.24. Captures: `docs/visual/s5/sefa/`. Not yet reviewed by the owner. **Ilunë built:** `public/models/heroes/ilune.glb`, portrait and icon; the first faceless hero (`face: 'veil'`: no face shapes; the clip's expression sets the glow of the veil's thread, ramped so it never turns faster than 3 Hz and constant under Reduce flashing). S1–S5 and S7–S10 Done, S6 Partial (the entrance's threads weaving her from the hem upward and the sounds are not made; the veil thread brightens and dims but forms no patterns). S7 adds to §8: the sheet's loom-wheel halo is built as a loom wheel (dark wooden rim, six spokes, a visible mast, light only from six small beads), the hands keep working shapes with no raised palm facing the viewer, and the veil's crown is round; the review with people from the cultures concerned (risk Medium) has not happened. The gown needed a leg push in the post pass so the knees and shins stay inside it (`CHARACTER_ASSET_PIPELINE.md` §13.1). Measurements: `PERFORMANCE_REPORT.md` §7.25. Captures: `docs/visual/s5/ilune/`. Not yet reviewed by the owner. |
| 6 Integration | Not started | |
| 7 Resolution and device tests | Not started | Physical devices needed for the Deck and GPUs |
| 8 Docs and report | Partial | This document, the design guidelines, the lore, the asset pipeline and the animation guidelines. The asset provenance register is `docs/ASSET_LICENSES.md` (Kaizz and Brann models, portraits, icons and the Blender toolchain added). The mobile/low-power performance document is not written yet |
