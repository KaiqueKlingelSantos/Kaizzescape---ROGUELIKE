# KAIZZESCAPE — Character Design Guidelines

> Status: **approved by the owner on 2026-12-15** (Stage 2 of the Heroes & Character Design brief). Budgets marked *target* are starting values to be confirmed with measurements in Stage 3 and on real hardware. Stage 3 corrections are marked *(Stage 3)*; the full pipeline is in `CHARACTER_ASSET_PIPELINE.md` and the animation rules in `CHARACTER_ANIMATION_GUIDELINES.md`.
> Applies to the six playable heroes. Enemies and bosses follow `docs/ART_BIBLE.md` §5 and §9 and may adopt this pipeline later.
> Read with `CHARACTER_ROSTER.md` (audit and per-hero sheets) and `docs/ART_BIBLE.md` (the game's look, value bands, flash limits).

## 1. Pillars

1. **Readable first.** At gameplay distance the hero is the most readable thing on screen after enemy threats (ART_BIBLE §1). A hero must read as a black silhouette at 64 px tall and in grayscale.
2. **One prop, one mechanic.** Each hero's signature prop shows their trait: Kaizz's loom forearm (threads), Brann's chain and lantern (binding), Vessa's needle and thread (paying in blood), Orin's armillary sphere (aligned stars), Sefa's anchor (inverted gravity), Ilunë's loom halo and four hands (fused weaves).
3. **Faces that act.** Every hero with a face can show at least six expressions. Faceless or masked heroes act through a designed substitute (veil light, visor glow, posture).
4. **Original and lore-bound.** Every shape comes from the world of the Weave (thread, loom, needle, key, star chart, anchor). No shape, costume or color scheme is taken from another game, film or comic. No living artist's style is imitated (§8).
5. **Fair.** Cosmetics never change stats. Nothing a player pays for exists (§9).

## 2. Readability rules

- **Silhouette:** each hero passes a black-silhouette test at 64 px against the other five. Today Brann (block) and Sefa (inverted wedge) pass on mass alone; the other four pass only through props, so their redesign breaks the shared "robed cone" mass (asymmetric coat, tapered gown with split, stooped scholar, layered train).
- **Value bands:** body in the actor band (mid value, ART_BIBLE §3); the accent color is **emissive only** (threads, lantern, needle thread, stars, anchor glow, halo). The accent never fills a large area, so it stays a signal.
- **Rim light:** heroes keep the actor rim (ART_BIBLE §6.1) in their accent color. Proposed change: move the rim from the inverted-hull shell to the shader for skinned heroes, saving one draw per hero.
- **Gameplay scale vs close-up:** props are oversized by about 1.3× against a realistic human so they read from the iso camera. Hands are about 1.2× realistic. Heads stay around 1/6 of height (stylized, not chibi).
- **Threat language:** heroes never use the enemy hue band or the dark-outlined projectile language (ART_BIBLE §5).
- **Motion:** idle motion stays small at gameplay scale (no idle that reads as an attack). Flashing effects respect the 3 Hz limit and "Reduce flashing" (ART_BIBLE §11).

## 3. Faces and expressions

- **Rig:** shape keys (glTF morph targets) for brows, eyelids and mouth, plus an emissive eye channel. Six required expressions: neutral, determined, hurt, joy, defeat, surprise. Each expression is one morph target weight set, so blending costs no extra draw.
- **When they play:** select and Hearth (idle variations, selection), results screen (victory or defeat), portrait capture. In combat the face is too small to matter; the body acts instead.
- **Masked and faceless heroes:**
  - Brann: half visor; the jaw and beard carry expression; the visor slit brightens when he braces.
  - Ilunë: faceless; the veil's gold thread brightens, dims and forms simple patterns; hand posture and halo speed carry mood.
- **Eyes glow only when the hero casts** (Kaizz cyan, Orin through the lenses). At rest, eyes are readable, not glowing dots.

## 4. Materials and textures (*targets*)

| Item | Target |
|---|---|
| Materials per hero | ≤ 3: body (palette and detail atlas), emissive accents, optional double-sided cloth |
| Draw calls per hero | ≤ 3 (today 11–23) |
| Base color | one 1024² palette and detail atlas (sRGB); a gradient strip per material zone, so recolors are a texture or uniform swap |
| Emissive | one 512² mask, tinted by the hero's accent uniform |
| Normal map | none by default (stylized flat shading with the ramp of ART_BIBLE §6.1); considered only if the close-up needs it |
| GPU format | KTX2 (Basis Universal) to keep GPU memory low; PNG source kept in the Blender project |
| Shader | the existing actor master shader (`render/actorShader.ts`) extended to skinned meshes: hit flash, dissolve, status overlays, rim |

## 5. Geometry, rig and animation budgets (*targets*)

| Item | Close-up LOD0 (select, Hearth, portraits) | Gameplay LOD1 |
|---|---|---|
| Triangles | ≤ 12,000 | ≤ 5,000 |
| Bones | ≤ 48 shared humanoid, + ≤ 16 hero extras (cape chain, scarf, Ilunë's lower arms, anchor chain) | same skeleton |
| Morph targets | 6 expressions + blink | none (faces off at gameplay scale) |
| File size (`.glb`, meshopt-compressed, both LODs and clips) | ≤ 1.5 MB per hero | |
| GPU memory per hero (geometry + KTX2 textures) | ≤ 4 MB | |

**Skeleton:** one shared humanoid skeleton with fixed bone names, so clips are shared (`root`, `hips`, `spine`, `chest`, `neck`, `head`, `clavicle_L/R`, `upperarm_L/R`, `forearm_L/R`, `hand_L/R`, finger chains, `thigh_L/R`, `shin_L/R`, `foot_L/R`, `toe_L/R`). Hero extras hang off named sockets. *(Stage 3: names use `_L`/`_R`, not `.L`/`.R`. three.js removes dots from node names when it loads a glTF file, because a dot is a separator in its animation track paths, so `hand.L` would arrive as `handL`. Blender mirrors `_L`/`_R` names the same way.)*

**Sockets** (empty bones the game attaches to): `socket_hand_L`, `socket_hand_R` (cast origin, today's `handL`/`handR`), `socket_back` (lantern, armillary sphere), `socket_head` (halo, ring), `socket_hip` (key, book). The game reads cast origins from these, as it reads `parts` today.

**Clips** (`CHARACTER_ANIMATION_GUIDELINES.md` will hold the full timing rules at Stage 3):
- Shared: `idle`, `run`, `dash`, `cast`, `strike`, `hit`, `death`.
- Per hero: `idle_flourish`, `entrance`, `victory`, `defeat`, `select`.
- **Gameplay timing stays in data.** The projectile still spawns on the press frame; `cast` and `strike` are cosmetic and are scaled to the data timings (combat-feel rule "act on press"). The procedural layer (lean, squash, hit flash) stays on top of clips.

## 6. Pipeline: Blender → glTF → game (proposal)

```
art/blender/<hero>.blend (+ art/blender/scripts/<hero>.py)      Git LFS; the script regenerates the .blend
   └─ export: glTF binary, +Y up, applied transforms, skins, morph targets, clips; no cameras or lights
public/models/heroes/<hero>.glb                                  meshopt geometry, KTX2 textures
   └─ src/render/heroAssets.ts (Stage 3)                         lazy load + validation + fallback
        ├─ validate: bone names, sockets, clip names, triangle/texture budgets
        ├─ on success: skinned hero with the actor shader
        └─ on any failure or the Low preset if needed: today's procedural model (buildHero)
```

- **Conventions:** 1 Blender unit = 1 m; the hero faces +Z (front) in the exported file; feet at y = 0; part and bone names as in §5; one collection per LOD.
- **Lazy loading:** a hero's file loads when it is first needed (select focus, Hearth, run start), not at boot. The select can show the procedural statue while the file streams.
- **Fallback:** the procedural models in `render/heroes.ts` stay in the code as the fallback, so the game never shows a missing hero. A test makes the loader fail on purpose and checks the fallback.
- **Validation tests:** the loader's checks run in Vitest against each committed `.glb` (budgets, names, clips), so a bad export fails `npm test`.
- **Tools and licences to confirm when adopted** (recorded in `docs/ASSET_LICENSES.md`, the project's provenance register):
  - Blender (GPL-2.0-or-later). The licence covers the program, not the files you make with it.
  - three.js `GLTFLoader`, `MeshoptDecoder`, `KTX2Loader` (MIT, part of the three.js already listed).
  - Basis Universal transcoder for KTX2 (Apache-2.0).
  - gltfpack or gltf-transform for compression (MIT), used offline.
- **Who edits:** an artist can replace a `.blend` and re-export with no code change, as long as names and budgets hold; the validator tells them what broke.

## 7. Portraits and icons

- **Portrait:** 512² PNG/KTX2, three-quarter bust, rendered from LOD0 with the hero's key light and accent rim, transparent background. Used by the select card, results screen and the Hearth.
- **Icons:** 128² (menus, cards) and 64² (HUD, history), a simplified symbol per hero (listed in `CHARACTER_ROSTER.md` §2). Drawn as original SVG paths in `src/ui/icons.ts`, like the game's other icons, so they stay sharp at any UI scale.
- **Rendered, not painted:** portraits come from the model, so they always match it.

## 8. Originality, similarity review and points for human legal review

**Rules (from the brief and CLAUDE.md):**
- No character, costume, prop design, color scheme or name copied or closely imitated from other games (including League of Legends, Valorant, Overwatch, Fortnite, Dota 2 and Mobile Legends), films, comics or books.
- No living artist's style imitated; style references describe properties (stylized, chunky silhouettes, emissive accents), never a named artist.
- No model, texture, font, sound or animation without a licence that allows commercial use; every external file is recorded with its source and licence.
- No AI-generated asset without your approval and a licence that allows commercial use.

**Similarity review of the current concepts** (done by reading the designs against well-known characters; not a legal opinion):

| Hero | Possible resemblance | Risk | Mitigation proposed |
|---|---|---|---|
| Kaizz | A hooded weaver with a staff in a world of "Weavers" and a "Loom" recalls *Loom* (Lucasfilm Games, 1990), whose hero is a hooded weaver with a distaff. "The Weave" as the fabric of magic also exists as a term in *Dungeons & Dragons* (Forgotten Realms). | Medium (concept level; single words are not protected, but the combination is close) | Keep the loom **forearm** as Kaizz's one prop and replace the spool-topped staff with something that is not a distaff (for example a shuttle-shaped baton or no staff); show the face; keep our own terms (sigils, Seams, the Unwoven). Ask a lawyer whether the "Weave"/"Loom"/"Weaver" vocabulary needs changing before a public launch. |
| Vessa | A needle-and-thread fighter recalls Hornet (*Hollow Knight*, Team Cherry), who fights with a needle on a thread. | Medium | Keep Vessa tall and human with a gown and collar, the needle used as a lance and sewing tool, the thread bound to blood; never a small red-cloaked, horned silhouette or a thrown needle on a line. |
| Brann | Lantern-carrying jailer: a common fantasy trope. | Low | Keep the repentance story and the ring of broken keys as his own. |
| Orin | Armillary sphere and star book: common astronomer imagery. | Low | — |
| Sefa | A gravity-defying monk: a common trope. A floating ring above the head can read as a halo, and a raised open palm facing forward is the abhaya gesture of Buddhist and Hindu iconography. | Low (cultural review below) | Plain beads with no real religion's symbols. As built (Stage 5): the raised palm faces up, never forward; the ring is a chunky, tilted, nine-sided slate stone with three small runes, not a thin glowing circle. Whether any ring above the head is acceptable is for the owner's cultural review. |
| Ilunë | Four arms with a halo can read as religious iconography (for example of South Asian traditions). | Medium (cultural sensitivity) | Make the arms read as loom machinery (shuttles passing a weft), avoid lotus, specific hand gestures (mudras) or deity attributes; review with people from the cultures concerned. As built (Stage 5): the lower pair holds two wooden shuttles and passes the weft in every clip; the hands keep working shapes (relaxed, cradling, open palms up) and no raised palm faces the viewer; no crown, jewels, weapons or third eye. The halo is built as a loom wheel, not a ring of light: a dark wooden rim with six spokes (not eight, so not a wheel-of-teaching emblem) and twelve warp threads, on a visible wooden mast from the girdle, lit only by six small beads. The veil's crown is round and its drape soft and uneven, so it does not read as a pointed penitent's hood. The profile icon is a spinning wheel on its stand (a first draft read as a ship's helm and was redrawn). The review with people from the cultures concerned has not happened; it is for the owner to arrange. |

**Sensitive themes:**
- Vessa's blood magic is a fantasy cost. Never show realistic cutting or self-harm imagery; the thread-stitch motif is embroidery on cloth.
- Sefa's monk identity uses no real monastic order's robes, colors or symbols.

**For human legal review (not something I can guarantee):**
- Trademark searches for the hero names and the game name (Brazil: INPI; also USPTO and EUIPO if selling abroad) before public use.
- Whether the Weave, Loom and Weaver vocabulary needs to change (table above).
- Authorship and rights in any outsourced art (work-for-hire or assignment contract; Brazilian copyright law 9.610/1998 treats author's moral rights as inalienable, so the contract has to be drafted for that).
- Consumer-law duties (CDC 8.078/1990) only if anything is ever sold inside the game; nothing is planned.
- Personal data: no character feature collects any (LGPD 13.709/2018); the game sends no telemetry.
- Blender: that the generated hero files are the project's own work outside the GPL, and whether the `art/blender/` scripts, which call Blender's Python API, need a GPL-compatible licence if the repository is ever distributed (`docs/ASSET_LICENSES.md` §3).

This review lowers risk; it does not replace a lawyer.

## 9. Cosmetics architecture (only if approved; premium, earned in play)

- **Data:** `HeroSkinDef { id, heroId, name, palette (atlas strip or uniform overrides), accessory attachments per socket, unlock (achievement, seam cleared, Echo milestone) }` in `src/data/`. Never stats, never a price in money.
- **Runtime:** a skin swaps the atlas strip or accent uniform and attaches accessories to sockets. It does not add draw calls beyond its accessories.
- **Save:** owned and equipped skin ids in the profile, migrated like every other field, unknown ids dropped.
- **Shown:** in the Hall of Weavers; equipped skins appear in runs, the results screen and portraits.

## 10. Low-power target and fallback

- **Steam Deck** is the low-power reference (brief's "mobile first" mapped to it, pending your decision): LOD1 in combat, LOD0 only in the select and Hearth, KTX2 textures, one hero file loaded per hero actually used.
- **Fallback:** if a file fails to load or validate, or memory is short, the procedural model is used and a warning is logged in debug builds.
- **Measured before shipping:** load time per hero, memory, draw calls and frame time on the Deck and on an integrated GPU (`docs/PERFORMANCE_REPORT.md` §5 lists the hardware not yet available here).
