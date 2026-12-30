# KAIZZESCAPE — Character Asset Pipeline (Blender → glTF → game)

> Status: **spec for Stage 3** (owner approval 2026-12-15). Written before the code. The "Measured" column of §9 and the status of §12 are filled in from real runs, never from targets.
> Read with `CHARACTER_DESIGN_GUIDELINES.md` (art rules and budgets), `CHARACTER_ANIMATION_GUIDELINES.md` (skeleton axes and clips) and `CHARACTER_ROSTER.md` §2 (the hero sheets).

## 1. Goal and scope

Turn each hero from procedural primitives in code into a skinned, animated model with a face, real hands and authored clips, **without** losing what the procedural models give today: instant availability, small size, the actor shader (hit flash, dissolve, status overlays, rim) and a model that can never be missing.

Stage 3 covers the reference hero, **Kaizz**, and the shared parts every later hero reuses: the skeleton, the weight and palette tools, the exporter settings, the validator and the runtime loader. The other five heroes follow in Stage 5, after the owner validates Kaizz (Stage 4).

Out of scope here: enemies and bosses (they stay procedural), Your Echo (it copies the hero's procedural body, see §10), cosmetics (`CHARACTER_DESIGN_GUIDELINES.md` §9), hand-sculpted or painted art (needs a human artist; `CHARACTER_ROSTER.md` §4).

## 2. Tools

| Tool | Version | Licence | Use |
|---|---|---|---|
| Blender, as the Python module `bpy` from PyPI | 5.3.1 (Python 3.13) | GPL-2.0-or-later. The licence covers the program; the models and files it produces belong to the project. | Modeling, rigging, weights, shape keys, clips and glTF export, all from scripts, in the background (no window) |
| three.js `GLTFLoader` and `SkeletonUtils` | 0.187 (already a dependency) | MIT | Loading and cloning in the game |
| Python standard library (`zlib`, `struct`) | 3.13 | PSF | Writing the palette PNG, no extra package |

No asset, model, texture, animation or font from outside the project enters this pipeline. No AI generator is used.

**Setup (once per machine):**

```bash
python3.13 -m venv .venv-blender
.venv-blender/bin/pip install bpy==5.3.1
```

**Build a hero:**

```bash
.venv-blender/bin/python art/blender/build.py kaizz
```

This writes `public/models/heroes/kaizz.glb`. With `--blend out/kaizz.blend` it also saves the Blender scene so an artist can open it.

## 3. Source of truth

- **The scripts are the source:** `art/blender/build.py` (entry point and export), `art/blender/kzs/` (shared modules: skeleton, mesh helpers, weights, palette, clips) and `art/blender/heroes/<hero>.py` (one file per hero: proportions, palette, pieces, clips).
- **The `.blend` file is not committed.** It is a reproducible output of the scripts (`--blend`). Committing it would add a binary that changes on every rebuild. *(Stage 3 change to `CHARACTER_DESIGN_GUIDELINES.md` §6, which planned a `.blend` in Git LFS.)* If a human artist later edits a hero by hand, their `.blend` becomes the source for that hero and is committed with Git LFS; the validator in §8 still applies.
- **The exported `.glb` is committed** in `public/models/heroes/`, because the game and the tests read it and the build must not need Blender.
- **Deterministic:** the scripts use no randomness, clock or machine state, so two builds of the same script give the same model. Checked by building twice and comparing hashes (criterion A1).

## 4. File conventions

| Rule | Value |
|---|---|
| Units | 1 Blender unit = 1 m |
| Up and front | Blender Z up, the hero faces −Y. The glTF exporter's +Y-up conversion turns that into +Y up and +Z front, which is how every model in the game faces (`render/models.ts`). |
| Feet | Soles at height 0 in the rest pose |
| Rest pose | A-pose: arms 40° below horizontal, palms facing the thighs, legs straight, feet slightly apart |
| Height | Kaizz: 1.95–2.02 m to the top of the cowl, the same as the procedural model (2.00 m), so gameplay scale and the hitbox do not change |
| Objects | One armature `<hero>_rig`; two skinned meshes `<hero>_lod0` (close-up) and `<hero>_lod1` (gameplay), both bound to that armature |
| Materials | At most three, named `<hero>_body` (palette texture), `<hero>_accent` (emissive: threads and other trait glows), `<hero>_eyes` (irises: dim at rest, glowing while casting). The game rebuilds them as actor materials (§7.3), so only their names, the palette texture and the accent color matter. |
| Names | Lowercase with `_`, sides as `_L`/`_R` (three.js strips dots from node names) |

## 5. Shared skeleton

One humanoid skeleton for all six heroes, so shared clips (`CHARACTER_ANIMATION_GUIDELINES.md` §3) work on every hero. Heroes may differ in proportions (bone lengths), never in names or hierarchy, plus up to 16 named extras.

| Bone | Parent | Deforms |
|---|---|---|
| `root` | — | no (ground point; the game moves and turns the model's group, never this bone) |
| `hips` | `root` | yes |
| `spine`, `chest`, `neck`, `head` | chain from `hips` | yes |
| `clavicle_L/R` | `chest` | yes |
| `upperarm_L/R` → `forearm_L/R` → `hand_L/R` | chain | yes |
| `thumb_01/02_L/R`, `index_01/02_L/R`, `fingers_01/02_L/R` | `hand_L/R` | yes (`fingers` drives the middle, ring and little fingers together: at gameplay and select distance three finger groups read as a hand, at a third of the bone cost) |
| `thigh_L/R` → `shin_L/R` → `foot_L/R` → `toe_L/R` | from `hips` | yes |
| `socket_hand_L/R` | `hand_L/R` | no (cast origins; read by the game as `parts.handL/handR`) |
| `socket_back` | `chest` | no |
| `socket_head` | `head` | no |
| `socket_hip` | `hips` | no |

34 deforming bones + 5 sockets = 39, under the 48 + 16 budget. **Kaizz extras:** `cowl_tail_01/02/03` (a chain from `head` for the cowl's long tail, animated in the clips as secondary motion). Bone axes (rolls) are fixed so a rotation about a bone's local X always bends the joint forward (`CHARACTER_ANIMATION_GUIDELINES.md` §2).

## 6. Mesh, weights, face and LODs

- **Body:** built with Blender's Skin modifier on a stick figure of the proportions, then subdivided. This gives a closed, smooth body with real fingers and no intersections, from a dozen numbers per hero.
- **Costume and props:** lathed and extruded shapes (coat, cowl, wraps, boots), hard-surface props from boxes and cylinders with bevels (Kaizz: the loom frame and the shuttle baton). Cloth that shows both sides is given thickness (Solidify), so every material stays single-sided.
- **Weights:** computed by the script, not by Blender's automatic weights: each piece lists the bones that may move it; a vertex gets the inverse-distance weights of its nearest bone segments, at most four influences, normalized. Props are rigid (one bone). This is deterministic and cannot fail the way heat weighting fails on overlapping cloth.
- **Face (LOD0 only):** a stylized face read at the select's close-up and in portraits: eyes in shallow sockets with lids, brows, a nose and a mouth line, each a separate piece of the same mesh so shape keys can move it. Shape keys (glTF morph targets): `expr_determined`, `expr_hurt`, `expr_joy`, `expr_defeat`, `expr_surprise`, `blink`. Neutral is all weights at zero. Exported as sparse targets with positions only (normals are recomputed by three.js), which keeps them small.
- **LOD0:** the close-up model (select, Hearth, portraits): full face, two subdivision levels on the body, full fingers.
- **LOD1:** the gameplay model, built by the same script at a lower detail setting (fewer segments, one subdivision level, no shape keys). Not decimated from LOD0, so its UVs and silhouette stay clean.

## 7. Materials, palette and the game's material rebuild

### 7.1 Palette texture

One 256 × 256 sRGB PNG per hero, written by the script: a 16 × 16 grid of color cells. Each material zone (skin, hair, coat, lining, linen wraps, leather, brass, wood, …) owns a cell; its UVs point inside that cell. Inside a cell the color darkens slightly from top to bottom, and the script maps each vertex's height in its piece to that gradient, so tall pieces get a subtle painted gradient for free. *(Stage 3 change to the 1024² atlas of `CHARACTER_DESIGN_GUIDELINES.md` §4: a palette does not need more pixels, and 256² costs 256 KB of GPU memory without compression, so KTX2 is not needed for it.)* The game samples it with linear filtering and no mipmaps, so neighbouring cells never bleed into each other.

### 7.2 Accent and eyes

`<hero>_accent` and `<hero>_eyes` carry no texture: the game builds them from the hero's accent color in `src/data/characters.ts`. Their intensities are data in `src/data/heroAssets.ts` (eyes dim at rest, bright for the cast pose).

### 7.3 Rebuild in the game

The game does not render the glTF materials as loaded. It rebuilds them as the game's own materials (`std` and `glowMat` from `render/models.ts`) and applies the actor master shader (`render/actorShader.ts`), so the skinned hero gets the same hit flash, dissolve, status overlays and rim as every actor. The rim replaces the procedural heroes' inverted-hull shell, which saves one draw call. The actor shader needs no change for skinning: it reads the vertex after the skinning step.

## 8. Validation

`src/render/heroAssetSpec.ts` reads a `.glb` container (JSON and binary chunks) with no three.js and no browser, and checks it against the hero's entry in `src/data/heroAssets.ts`. It runs:

- in `npm test`, on every committed hero file (a bad export fails the test suite), and
- in the game before the model is used (a bad or truncated download falls back, §10).

Checks: glTF 2.0 binary; one skin whose joints include every shared bone and socket by name; both LOD meshes present and skinned; triangle count per LOD within budget; at most three materials with the expected names; the palette image present and at most 256²; every required clip present with a positive duration; the six expressions and `blink` on LOD0, none on LOD1; file size within budget. Each failure is reported by name.

### 8.1 Build determinism

Two builds of the same scripts must give the same bytes (acceptance criterion A1), so a changed `.glb` in a diff always means a changed model. `art/blender/check_determinism.py <hero>` builds the hero twice, in two separate processes, into a temporary folder and compares the SHA-256 of both files (exit code 1 when they differ). Separate processes matter: Blender 5.3's `bmesh.ops.create_uvsphere` returns the same faces in a different order in each process, which a second build inside one process would not show. The mesh scripts therefore sort such faces into a canonical order (`kzs/mesh.py`, `ellipsoid`); any new primitive built by a Blender operator must do the same.

## 9. Budgets (targets from `CHARACTER_DESIGN_GUIDELINES.md` §5)

| Item | Target | Measured (Kaizz) | Measured (Brann) | Measured (Vessa) | Measured (Orin) | Measured (Sefa) | Measured (Ilunë) |
|---|---|---|---|---|---|---|---|
| LOD0 triangles | ≤ 12,000 | 11,908 (3 primitives, 6,907 vertices as exported) | 11,828 (3 primitives, 6,655 vertices) | 11,384 (3 primitives, 6,669 vertices) | 11,934 (3 primitives, 6,869 vertices) | 11,522 (3 primitives, 6,201 vertices) | 11,954 (3 primitives, 7,207 vertices as exported), after trimming the circlet, the veil thread and the wheel beads (12,104 before) |
| LOD1 triangles | ≤ 5,000 | 3,942 (3 primitives, 2,321 vertices) | 3,940 (3 primitives, 2,322 vertices) | 2,938 (3 primitives, 1,539 vertices) | 4,260 (3 primitives, 2,438 vertices) | 3,924 (3 primitives, 2,208 vertices) | 3,744 (3 primitives, 2,424 vertices) |
| Bones | ≤ 48 shared + ≤ 16 extras | 42 joints (36 deforming + 5 sockets + root); the validator's ceiling is 64 | 44 joints (38 deforming: the 33 shared plus lantern ×2, coat tails ×2, key; + 5 sockets + root) | 54 joints (48 deforming: the 33 shared plus train ×3, skirt panels ×4, collar ×2, needle, thread spans ×2, thread tail ×3; + 5 sockets + root): 15 extras, inside the 16 allowed | 47 joints (41 deforming: the 33 shared plus sphere ×3, lenses, robe panels ×2, book, book cover; + 5 sockets + root): 8 extras | 49 joints (43 deforming: the 33 shared plus orbit arm, anchor, chain ×3, pebbles ×2, scarf ×3; + 5 sockets + root): 10 extras | 55 joints (49 deforming: the 33 shared plus lower arms ×6, skirt panels ×4, train ×3, wheel, veil, weft; + 5 sockets + root): 16 extras, the whole allowance |
| Materials / draw calls per LOD | ≤ 3 | 3 (`kaizz_body`, `kaizz_accent`, `kaizz_eyes`): 3 draw calls per instance | 3 (`brann_body`, `brann_accent` = the lantern panes, `brann_eyes`) | 3 (`vessa_body`, `vessa_accent` = the thread and its stitches, `vessa_eyes`) | 3 (`orin_body`, `orin_accent` = the sphere's core, the stars on the mantle and pages, `orin_eyes` = the eyes and the lenses' glint ring) | 3 (`sefa_body`, `sefa_accent` = the three runes on the stone ring, `sefa_eyes`) | 3 (`ilune_body`, `ilune_accent` = the weft, `ilune_eyes` = the veil's gold thread and the wheel's six beads) |
| Morph targets (LOD0) | ≤ 7: the design guidelines' "6 expressions + blink", neutral being the base shape | 7: five expressions, `blink`, `blink_half` (the two-step blink, animation guidelines §4) | 7, same set (the beard's chin follows the jaw in surprise, hurt and joy) | 7, same set | 7, same set | 7, same set | 0: faceless (`face: 'veil'`, §13.2); the validator requires none |
| `.glb` file size | ≤ 1.5 MB | 1,205,696 bytes (1.15 MiB), no compression | 1,221,184 bytes (1.16 MiB), no compression | 1,333,532 bytes (1.27 MiB), no compression; the largest share is animation (228 KB: 15 extras keyed on every frame by the post pass, §13.1) | 1,288,556 bytes (1.23 MiB), no compression; animation 170 KB (the post pass keys the three sphere bones on every frame of the base clips) | 1,297,220 bytes (1.24 MiB), no compression; animation 225 KB (the post pass keys the orbits, the chain and the scarf on every frame of the base clips) | 1,207,432 bytes (1.15 MiB), no compression; animation 266 KB (the post pass keys the skirt panels, the train, the weft, the wheel and the veil on every frame of the base clips) |
| Palette | ≤ 256² | 256² RGB PNG, 2,651 bytes in the file | 256² RGB PNG, 2,610 bytes | 256² RGB PNG, 2,578 bytes | 256² RGB PNG, 2,712 bytes | 256² RGB PNG, 2,550 bytes | 256² RGB PNG, 2,512 bytes |
| GPU memory (geometry + palette + morph texture) | ≤ 4 MB | about 2.4 MB, computed from the file: LOD0 geometry 0.43 MB, LOD1 0.14 MB, palette 0.26 MB (RGBA, no mipmaps), LOD0 morph texture 1.55 MB (position + normal, float RGBA, 7 targets); the morph texture exists only while a LOD0 instance does (select) | about 2.3 MB by the same method: LOD0 geometry 0.41 MB, LOD1 0.14 MB, palette 0.26 MB, morph texture 1.49 MB | about 2.3 MB by the same method: LOD0 geometry 0.42 MB, LOD1 0.10 MB, palette 0.26 MB, morph texture 1.49 MB | about 2.4 MB by the same method: LOD0 geometry 0.43 MB, LOD1 0.15 MB, palette 0.26 MB, morph texture 1.54 MB | about 2.2 MB by the same method: LOD0 geometry 0.39 MB, LOD1 0.14 MB, palette 0.26 MB, morph texture 1.39 MB | about 0.86 MB by the same method: LOD0 geometry 0.45 MB, LOD1 0.15 MB, palette 0.26 MB, no morph texture (no face) |
| Load and parse time | measured in the browser here (SwiftShader) and to be measured on the Deck | Chromium + SwiftShader on the development container, local server, median of 5: fetch 9.3 ms, validate 1.4 ms, parse 15 ms (57 ms the first time, cold), instance 0.9 ms (LOD1) / 0.7 ms (LOD0). GPU upload and shader compile are not in these numbers (the floor's shader prewarm covers the compile). Not measured on the Steam Deck or a real GPU. | Same method, median of 5: fetch 9.9 ms, validate 1.2 ms, parse 20 ms (49 ms cold), instance 0.8 ms (LOD1) / 1.0 ms (LOD0). Not measured on the Deck or a real GPU. | Same method, median of 5: fetch 10.0 ms, validate 1.2 ms, parse 15.8 ms (40.7 ms cold), instance 0.6 ms (LOD1) / 0.5 ms (LOD0). Not measured on the Deck or a real GPU. | Same method, median of 5: fetch 5.8 ms, validate 0.8 ms, parse 10.5 ms (28.7 ms cold), instance 0.4 ms (LOD1) / 0.4 ms (LOD0). Not measured on the Deck or a real GPU. | Same method, three runs of the median of 5: fetch 7.6–9.5 ms, validate 1.1–1.2 ms, parse 13.4–16.5 ms (45 ms cold in the first run), instance 0.5–0.6 ms (LOD1) / 0.5–0.6 ms (LOD0). Not measured on the Deck or a real GPU. | Same method, three runs of the median of 5: fetch 7.5–9.5 ms, validate 1.2–1.4 ms, parse 12.6–15.3 ms (32–42 ms on the first, cold parse of each run), instance 0.6–0.7 ms (LOD1) / 0.6–0.8 ms (LOD0). Not measured on the Deck or a real GPU. |

If the file goes over budget, meshopt compression (gltf-transform, MIT, used offline) is the planned fix; it is not added before it is needed.

## 10. Runtime (`src/render/heroAssets.ts`, `heroAssetLoader.ts`, `heroAssetParse.ts`)

- **Lazy loading:** nothing is fetched at boot. A hero's file is requested when the hero select opens (unlocked heroes with a file) and when a run starts with that hero. The select shows the procedural model until the file arrives, then swaps it in place. A run start waits for the file at most `HERO_ASSETS.loadTimeout` seconds, then uses the procedural model for that run; when the file is already loaded the run starts on the same frame as before.
- **The parser is lazy too:** three.js's `GLTFLoader` lives in its own chunk (`heroAssetParse`, 45.3 kB, 13.3 kB gzip), imported the first time a hero file arrives. The boot bundle went from 1,317.95 kB to 1,275.36 kB (357.77 kB gzip) with it split out.
- **One parse, many instances:** the file is parsed once; each use is a `SkeletonUtils.clone` of the scene with one LOD kept (LOD0 in the select and portraits, LOD1 in runs). Instances share geometry and the palette texture, never materials (each rig owns its actor uniforms).
- **One skeleton per instance:** the glTF loader gives each primitive (one per material) its own `Skeleton`, so a clone would carry three skeletons over the same bones, each with its own bone matrices and bone texture. The instance rebinds every mesh whose bones and inverse bind matrices match to the first mesh's skeleton, so a hero updates and uploads one set of bone matrices per frame.
- **Same contract as the procedural rig:** the instance is a `HeroRig`, which extends the procedural `ModelRig` (`render/models.ts`) with `parts.handL/handR` bound to the socket bones. Code that only knows the procedural rig keeps working. The view that owns the rig (the run's entity view, the hero lineup) creates its `HeroAnimator` (`CHARACTER_ANIMATION_GUIDELINES.md` §4).
- **Fallback, always:** the procedural model (`render/heroes.ts`) is used when the hero has no file, the fetch fails or times out, the validator rejects the file, or the parse throws. In debug mode only (`npm run dev`, or `?debug` on a build), `?heroAsset=off` skips the files and `?heroAsset=fail` makes the loader fail on purpose (the E2E test uses `?debug=1&heroAsset=fail`). Debug mode logs one warning naming the file and the reason; outside debug mode both switches are ignored and nothing is logged, and players never see a missing hero.
- **Debug state:** `window.__kzs.state().heroModel` is `authored`, `procedural`, or `null` outside a run and until the floor's view has drawn the player (`EntityView.modelOf`; KZS-050). The E2E smoke test, `e2e/renderstats.mjs` and `e2e/soak.mjs` read it, and the last two fail when they measured the wrong model.
- **Measurements wait for the file:** a run start waits at most `HERO_ASSETS.loadTimeout` (4 s), which SwiftShader can exceed at Medium and above because the menu's frames are long tasks. Scripts that measure the authored hero call `__kzs.stage.heroReady(id)` first; it waits for the file with no limit (KZS-049).
- **Player light:** the warm point light that follows the player (art bible §6) hangs at `ACTOR_LOOK.playerLight.height` (2.2 m) or `headClearance` (0.35 m) over the hero's head, whichever is higher, with its intensity raised by (height ÷ 2.2)² so the light pool on the floor keeps its brightness. The authored Kaizz is 2.16 m tall at gameplay scale, and a light 4 cm over the hood blew it out to white.
- **Your Echo** keeps copying the hero's procedural body (C7c): it is a dark silhouette at gameplay distance, where the skinned model would add cost and nothing readable. Revisited in Stage 6.
- **Disposal:** `disposeRig` releases an instance's materials and its one shared skeleton (bone texture) with the rig, and never the template's geometry or palette, which other instances still use; those are released when the template is released (never during a run).

## 11. Replacing a hero model (for a human artist)

1. Keep the bone names, socket names, clip names, material names and expression names of §4–§6 and the animation guidelines.
2. Export with the settings in `art/blender/build.py` (`export_gltf()`), or run the script on your `.blend` with `--from-blend`.
3. Run `npm test`. The validator lists anything that does not match; the game falls back to the procedural model until it passes.
4. No code change is needed.

## 12. Acceptance criteria — Kaizz reference (Stage 3)

| # | Criterion | Evidence required | Status (character step K5) |
|---|---|---|---|
| A1 | `art/blender/build.py kaizz` rebuilds `public/models/heroes/kaizz.glb` from the scripts alone; two builds give the same file | command output and matching SHA-256 | **Done.** `check_determinism.py kaizz`: two separate processes give SHA-256 `bc97cb4b…c4962` (after the sphere face-order fix, §8.1) |
| A2 | The file passes the validator of §8 inside `npm test`, and the validator fails broken files (missing bone, missing clip, over budget, truncated) | Vitest output; tests written first | **Done.** `tests/hero-asset-spec.test.ts` (written first; broken files rejected), run in `npm test` |
| A3 | Every budget of §9 is met and the measured values are written in §9 | validator numbers, renderer draw-call counts | **Done.** §9 table; run and select draw calls in `PERFORMANCE_REPORT.md` §7.18 |
| A4 | In runs, the player is the skinned LOD1 Kaizz with clips following the game state (idle, run scaled by speed, dash, cast on the cast event, strike on the strike event, hit, death), and the procedural lean and squash still apply | E2E run and captures | **Done.** E2E "Kaizz runs in the authored model"; `tests/entity-hero.test.ts` (clips from state and events, lean and squash kept); `docs/visual/k3/run-idle-run-cast-strike-hit.jpg` |
| A5 | In the hero select, Kaizz is the skinned LOD0 model with a visible face, playing idle, and `select` with the determined expression when focused | captures at 1920×1080 and 1280×800 | **Done.** `docs/visual/k3/select-1920.jpg`, `select-1280.jpg`, `select-closeup.jpg` |
| A6 | Hit flash, dissolve, status overlays and rim work on the skinned model | capture of each in a run | **Partial.** Rim and hit flash in a run (`run-idle-run-cast-strike-hit.jpg`); dissolve and status overlays on both LODs only in the dev viewer (`shader-checks.jpg`): the player never dissolves in a run by design, and no status on the player was captured in a run |
| A7 | Fallback: with `?heroAsset=fail` the game uses the procedural Kaizz in the select and in a run, with no error | E2E check | **Partial.** The run is checked in the E2E with `?debug=1&heroAsset=fail` (procedural hero, one warning, no error). The select's fallback (no template, so the procedural model stays) is covered only by `tests/hero-select.test.ts`, not by the E2E |
| A8 | Lazy loading: no hero file is requested before the select opens or a run starts | E2E network log | **Done.** E2E: no `models/heroes/` file or parser chunk requested on the menu, one `kaizz.glb` request at the run start (resource timing) |
| A9 | Performance: draw-call ceilings per preset still pass (`e2e/renderstats.mjs --check`); the skinned programs are compiled during the floor's shader prewarm, not mid-fight; no geometry or texture growth across 12 select open/close cycles or across floors | renderstats, prewarm program counts, soak table | **Done.** `renderstats --check` passes with the authored and the procedural hero; a fight compiles no program after the prewarm; 13 select cycles and the 3-run soak show no geometry or texture growth (`PERFORMANCE_REPORT.md` §7.18). Open: each select cycle recompiles programs, as it already did with the procedural hero (KZS-048) |
| A10 | Similarity: no distaff or spindle; the shuttle baton is the right-hand prop | capture and `CHARACTER_ROSTER.md` §2.1 | **Done.** The shuttle baton (`art/blender/heroes/kaizz.py`, `shuttle()`), `CHARACTER_ROSTER.md` §2.1, `docs/visual/k3/select-closeup.jpg` |
| A11 | Portrait (512², transparent) rendered from LOD0, and the profile icon as an original SVG path | files in the repository | **Done.** `public/portraits/kaizz.png` (`tests/hero-portrait.test.ts`), `HERO_ICON` in `src/ui/icons.ts` (`tests/ui-data.test.ts`), `docs/visual/k3/portrait-icon.jpg`. Not shown in the UI yet (Stage 6) |
| A12 | Before/after captures: the procedural and the skinned Kaizz in the select and in a fight | `docs/visual/k3/` | **Done.** `docs/visual/k3/select-before-after-1920.jpg`, `run-before-after.jpg` |

Not measurable here and stated as such in the report: frame time on real GPUs and the Steam Deck, and the quality judgment itself, which is the owner's at Stage 4.

## 13. Stage 5 — the other five heroes

Approved: Kaizz was validated by the owner on 2026-12-16; the other five follow the same pipeline, one hero per commit, in unlock order: **Brann, Vessa, Orin, Sefa, Ilunë**. Each hero's design is its sheet in `CHARACTER_ROSTER.md` §2; this section lists only what differs from Kaizz.

### 13.1 Per-hero build

`art/blender/heroes/<hero>.py` gives the hero's `Proportions`, extras, meshes, palette and 12 clips; `build.py <hero>` writes `public/models/heroes/<hero>.glb`. The shared modules (`kzs/`) are extended only where a second hero needs the same thing (a helper used once stays in the hero's file). Every hero uses `HERO_ASSET_BUDGET` (§9) unchanged.

| Hero | Proportions (head top) | Extras (≤ 16) | Glow material (`<hero>_eyes`) | Notes |
|---|---|---|---|---|
| Brann | about 1.95 m, broad shoulders, heavy legs | lantern pendulum (2), coat tails (2), key (1) | eyes (lantern gold on cast) | The half visor is raised (portrait row: "visor up"), so the face and its six expressions show. The key is the right-hand prop; the lantern hangs on a yoke over the left shoulder. |
| Vessa | about 1.92 m, narrow | planned: gown train (3), thread (3). As built (15): train (3), skirt panels (4), collar wings (2), needle (1), thread spans (2), thread tail (3) | eyes | The needle is a lance-length prop in the right hand, never thrown; the thread runs from its eye around the body (similarity mitigation, design guidelines §8). The skirt panels were added when kneeling and falling pushed the hem through the floor; the collar wings carry the flare in `select`; the needle has its own bone under `hand_R` so each key can plant and aim it apart from the hand's twist. |
| Orin | about 1.70 m without the cap (1.88 m with it), slight, stooped | planned: sphere rings (2), lenses (1), book cover (1). As built (8): sphere (3: the frame, the meridians, the ecliptic), lenses (1), robe panels (2), book (1), book cover (1) | eyes, and the lenses' inner glint ring | The armillary sphere floats behind and above the head; its frame bone hangs from `chest` and the post pass turns it (below). The lenses hinge on the cap's brim and drop over the eyes in `cast` and `select`. The book has its own bone under `hand_L` (the cover is a child that opens and shuts), so it can be held open on the palm, hugged shut while running and laid on the floor in `death` and `defeat`. The two robe panels carry the back of the robe: they hang plumb while standing, lie along the legs when the body lies down and fan out behind when kneeling (each case was added when the hem went through the floor). |
| Sefa | about 1.75 m without the ring (head top; the ring floats to about 1.88 m and the scarf rises to about 2.0 m) | planned: scarf (3), anchor chain (3), anchor (1), pebbles (2). As built (10): orbit arm (1), anchor (1), chain (3), pebbles (2), scarf (3) | eyes | Hovers: the hips ride a fixed hover height (0.30 m) in every base clip except `death` and `defeat`, which drop her to the floor. The rule N5 (nothing below the floor) still holds; nothing requires the soles to touch it. The anchor rides an orbit arm from the hips joint (not from the chest), so the body's turns never swing it; the pebbles ride their own arms from the same joint. Two similarity choices beyond the design guidelines' §8 (`CHARACTER_ROSTER.md` §2.5): the raised palm faces up, not forward, so the signature pose is not the abhaya gesture; the floating ring is a chunky nine-sided slate stone tilted on two axes with three short accent runes, not a thin smooth glowing circle, so it reads as an orbiting stone and not as a halo. |
| Ilunë | about 2.05 m to the veil's crown, the tallest; the loom wheel rises to about 2.25 m | planned (13): lower arms (8: clavicle, upper arm, forearm, hand per side), halo (1), train (3), veil (1). As built (16, the whole allowance): lower arms (6: upper arm, forearm, hand per side; the lower shoulders sit fixed on `spine`, so no clavicle bones), skirt panels (4), train (3), wheel (1), veil (1), weft (1) | the veil's gold thread and the wheel's six beads | **Faceless** (see 13.2): no face mesh and no morph targets. A smooth lilac veil with a round crown, held by a thin gold circlet, hangs longer at the back than at the front, with one gold thread down its front. The lower arms come from `spine` and hold two wooden shuttles with the glowing weft (the accent material) taut between them; they pass it like a loom's shuttle and read as loom machinery. The "loom-wheel halo" of the sheet is built as a loom wheel: a dark wooden rim with six spokes and twelve gold warp threads to an inner ring, on a wooden mast that rises from the back of the girdle; its only light is six small beads. Similarity mitigations (design guidelines §8): no lotus, no mudras, no deity attributes; the hands keep working shapes (relaxed, cradling, open palms up) and no raised palm faces the viewer; six spokes, not eight. The skirt panels (Vessa's method) were added when the legs showed through the gown; the leg push below keeps knees and shins inside it. |

**Post pass (`post_pass`, Vessa first).** A hero script may define `post_pass(rig, clips)`; `build.py` calls it after the clips are baked and before the floor pass, and prints its result in the build report. Vessa uses it for the parts that follow the body rather than being posed by hand, keyed on every frame (this is why Vessa's file carries more animation data than Brann's):

- **Skirt panels** (`skirt_F/L/B/R`, weighted with the hips and spine): each panel follows the average turn of the two thighs, the front panel leans toward the leading thigh and the back panel toward the trailing one, so a stride shows under the gown without splitting it into trouser legs. A panel never opens wider than 55° below the horizontal; past that it is shortened instead (`_gather`), so kneeling and falling fold the gown onto the floor instead of spreading it like a tent.
- **Train** (3 bones): the first bone continues the back panel; the chain then hangs or lies on the floor, a few millimetres above it, and each bone is twisted about its own length so the train's width stays level (no edge digs into the floor).
- **Thread**: the thread runs from the needle's eye to the waist cord, around the waist, and from the cord to the left hand's pinch. Its two free spans (eye to cord, cord to pinch) are re-aimed and stretched on every frame, the tail below the pinch trails and sways, and the span from the eye snaps back into the needle in `death` and `defeat`.

**Orin's post pass** keys the three sphere bones on every frame of the base clips: the frame stays level and turns with the chest's facing; the meridians spin about the axis and the ecliptic tumbles inside them, each loop ending on whole turns so the loops are seamless; `select` spins the sphere up; in `death` and `defeat` it slows and sinks to rest on the floor behind the body. The `hit` overlay jolts the frame.

**Sefa's post pass** keys the orbit arm, the anchor, the three chain links, the two pebbles and the three scarf bones on every frame of the base clips from the evaluated body pose: the anchor sweeps round the hips joint and swings faster in `select`; the chain trails behind the anchor's motion with its free end curling up (it falls upward with her); the pebbles circle at head and knee height; the scarf rises from the back of the neck, leans back into the travel and ripples. When gravity returns (`death`, `defeat`) the anchor, the chain and the pebbles come down and lie on the floor, and the scarf hangs down her back, then lies flat on the floor.

**Ilunë's post pass** keys the four skirt panels, the three train bones, the weft, the wheel and the veil's back drape on every frame of the base clips:

- **Gown, as Vessa's, with a leg push.** Vessa's method alone let the knees and shins show through the long gown: in a scratch probe (every frame of every base clip, a ray from the hips' axis through points along each thigh and shin), a leg passed the gown's inner surface by up to 47 mm in `run`, 107 mm in `dash`, 133 mm in `death`, 108 mm in `defeat` and 106 mm in `entrance`. Two changes fix it. The lead leg hands over smoothly (a smoothstep over the legs' difference in forward swing) instead of on one frame. And eight points along each thigh and shin, each with the leg's radius there, are tested against the gown's rest shape (its lathe profile less 3 cm: the 1 cm cloth plus room for the blend between panels); a point outside it opens the panel whose sector it is in (±60° about the panel's outward direction) about the panel's hinge at the waist, by the smallest angle that brings the point inside (2° steps up to 80°, then bisection), faded in over the sector's last 20° and raised by up to half again toward the sector's edge, where the panel carries less of the cloth. A pushed panel opens at once and settles back by at most 4° a frame. A panel pushed flatter than the 55° floor flare keeps its slope and shortens (`_gather`) instead of being forced steep again into the legs. Loop clips are run through once before keying, so the settle at the start matches the loop's end.
- **Measured after** (same probe): the deepest a leg point passes the inner surface is 1 mm in `run`, 0 in `dash`, 6 mm in `death`, 7.3 mm in `defeat`, 2 mm in `entrance` and 0 in `idle`, `idle_flourish`, `select` and `victory`; the cloth is 1 cm thick, so no point reaches the outer surface. The largest turn of a panel or train bone from one frame to the next is 10° in `run`, 10.7° in `death`, 5.9° in `defeat`, 4.5° in `entrance`, and 35° on the first frame of `dash` (the authored push-off); the loop seams turn 0.04° (`idle`) and 0.07° (`run`). The probes are scratch scripts run in Blender, not part of the build.
- **Train** (3 bones): continues the back panel and lies on the floor, as Vessa's; it lifts and sways a little per clip (most in `run` and `dash`).
- **Weft**: aimed from the left shuttle to the right one and stretched to their distance on every frame; in `death` it runs back into the left shuttle (0.14–0.4 s).
- **Wheel**: the loops turn it 60° (it repeats every 60°: six spokes, six beads, twelve warps), so they wrap without a seam; `entrance` spins it up two turns, `select` turns it once, `victory` once, and `death` and `defeat` wind it down to a stop, each ending on whole turns.
- **Veil**: the back drape hangs from the head and trails back from plumb by a fraction set per clip (most in `run` and `dash`).

The overlays (`cast`, `strike`, `hit`) are additive, so the post pass reads each overlay's per-frame change from the stance and applies it on top of the stance before posing the panels, the train and the thread.

### 13.2 Faceless hero (Ilunë)

- Data: `HeroAssetEntry.face` is `'face'` (default) or `'veil'`.
- Validator: for `'veil'` the LOD0 carries **no** morph targets, and the face shapes are not required; everything else is checked as for any hero.
- Runtime: with no face mesh, blink and expressions write nothing. The glow material (the veil thread) follows the eye-glow envelope of the animation guidelines §6 (same rise, hold and fall, same bloom bound, constant under Reduce flashing). The clip's expression sets the veil's resting level instead of a face: determined 1.0, joy 1.25, surprise 1.1, hurt 0.6, defeat 0.25 (multiples of `eyesRest`), eased so it never changes faster than 3 Hz.
- Portrait: the entry's `expression` sets that veil level.
- **Implemented with Ilunë:** `HERO_ANIMATION.veil` in `src/data/heroAssets.ts` holds the levels and the ramp (`blend` 0.2 s); `src/render/heroAnimator.ts` maps the clip's expression and weight to a level (`veilTarget`), ramps to it linearly and takes a new target only when the ramp ends, so the level turns at most once every 0.2 s (`stepVeil`), and lights the glow material from the level with the cast envelope on top, constant under Reduce flashing (`veilIntensity`); `src/render/heroAssets.ts` marks the instance `veil`; the validator rejects a veiled LOD0 that carries morph targets (`src/render/heroAssetSpec.ts`). The portrait renderer and the dev viewer light the veil the same way. Tests: `tests/hero-animator.test.ts` (five cases, including a target that flips every frame and still never swings faster than 3 Hz), `tests/hero-asset-spec.test.ts` ("Ilunë is the one veiled hero").

### 13.3 Not changed in Stage 5

- Locked heroes stay procedural stone statues in the select: their files are not fetched before they are unlocked (lazy loading, A8). Whether statues should use the authored models is a Stage 6 integration question.
- Portraits and icons are produced for every hero but shown in the UI only from Stage 6.

### 13.4 Acceptance criteria (each hero)

| # | Criterion | Evidence required |
|---|---|---|
| S1 | `build.py <hero>` rebuilds the file from the scripts; two builds in separate processes give the same file | `check_determinism.py <hero>` |
| S2 | The file passes the validator in `npm test` (face shapes, or none for `'veil'`) | Vitest output |
| S3 | Budgets of §9 met; measured values added to §9 | validator and build report |
| S4 | In a run with this hero, the player is the skinned LOD1 model (`heroModel` = `authored`), with no console error | E2E per hero |
| S5 | In the select, the unlocked hero is the skinned LOD0 model, playing `idle` and `select` when focused | capture |
| S6 | Entrance, idle, victory, defeat and select act out the hero's sheet rows | contact sheet of the five clips |
| S7 | Similarity mitigations of design guidelines §8 honored (Vessa, Sefa, Ilunë) | captures |
| S8 | The animation rules hold: clip lengths ±1 frame (N1), nothing below the floor in a base clip (N5), glow ≤ 3 Hz and constant under Reduce flashing (N4, and 13.2 for the veil) | build report, Vitest |
| S9 | Portrait (512², transparent) and an original SVG profile icon from the sheet's "Profile icon" row | files, `tests/hero-portrait.test.ts`, `tests/ui-data.test.ts` |
| S10 | `renderstats --check` passes with the hero in the run; the select with every hero unlocked stays within its draw-call ceiling | renderstats, select measurement |

### 13.5 Status per hero

**Brann** (`art/blender/heroes/brann.py`, `public/models/heroes/brann.glb`, captures in `docs/visual/s5/brann/`):

| # | Status and evidence |
|---|---|
| S1 | **Done.** `check_determinism.py brann`: two builds in separate processes, the same SHA-256 (`dc8b5119…82be34`). |
| S2 | **Done.** `tests/hero-asset-spec.test.ts` runs the validator on every entry of `HERO_ASSETS` and checks the entries follow the unlock order with none skipped (written first; it failed until the entry existed). |
| S3 | **Done.** §9, column "Measured (Brann)". |
| S4 | **Done.** `e2e/smoke.mjs` (`heroFlow`): every hero starts a run, and the heroes listed in `src/data/heroAssets.ts` must run in the authored model, the others in the procedural one; Brann runs as `authored` with no console error. In-run capture: `run-brann-1920.jpg`. |
| S5 | **Done.** `select-brann-focused-1920.jpg`: with every hero unlocked, the focused Brann is the skinned LOD0 with his face, 0.7 s into `select`; `select-all-unlocked-1920.jpg`. |
| S6 | **Partial.** Contact sheets `clip-entrance.jpg`, `clip-idle.jpg`, `clip-victory.jpg`, `clip-defeat.jpg`, `clip-select.jpg` (and `clip-death.jpg`) act out the sheet rows: the lantern swings in ahead of him, the hand tugs the chain while the lantern sways, the lantern is raised high, he goes down on one knee leaning on the key, he lifts the key and turns it. Not done: the sounds the rows name (the chain's rattle on entrance, the key's click on select) are audio work with no hero-specific SFX yet, and the lantern does not gutter in `defeat`: its glow is the constant accent material. |
| S7 | Not applicable (no similarity mitigation listed for Brann). |
| S8 | **Done.** Clip lengths are checked by the validator; build report: `sole_check_min_z` 0.0002–0.0005 m on every base clip, `floor_lift_max` lifts `death` 0.20 m, `defeat` 0.04 m, `entrance` 0.02 m, the others ≤ 0.003 m; the eyes use the shared glow envelope (no hero-specific flashing), the lantern panes are a constant accent. |
| S9 | **Done.** `public/portraits/brann.png` (three-quarter bust, visor up, lit from the side by the lantern: `lightSocket: 'lantern_02'`), `HERO_ICON['char.brann']` (a lantern inside a key's bow, the flame in the accent); `tests/hero-portrait.test.ts`, `tests/ui-data.test.ts`. |
| S10 | **Done.** `node e2e/renderstats.mjs --check --hero char.brann`: 12 scenes within budget, every scene measured the authored Brann (Low 22–92 draws, High 45–150 against 180/195/280/280). Select with every hero unlocked (1920×1080): Low 37, Medium 50, High 107, Ultra 107 draws (default profile: 47, 60, 126, 126). `PERFORMANCE_REPORT.md` §7.19. |

**Vessa** (`art/blender/heroes/vessa.py`, `public/models/heroes/vessa.glb`, captures in `docs/visual/s5/vessa/`):

| # | Status and evidence |
|---|---|
| S1 | **Done.** `check_determinism.py vessa`: two builds in separate processes, the same SHA-256 (`48451620…599410`). |
| S2 | **Done.** `tests/hero-asset-spec.test.ts` with `char.vessa` added to the authored list (it failed until the entry and the file existed). |
| S3 | **Done.** §9, column "Measured (Vessa)": every budget met; 15 of the 16 extra bones used. |
| S4 | **Done.** `e2e/smoke.mjs` (`heroFlow`): Vessa runs as `authored`, the run starts and shows the hero's trait, no console error. In-run capture: `run-vessa-1920.jpg`. |
| S5 | **Done.** `select-vessa-focused-1920.jpg`: with every hero unlocked, the focused Vessa is the skinned LOD0; `select-all-unlocked-1920.jpg`. |
| S6 | **Partial.** Contact sheets `clip-entrance.jpg`, `clip-idle.jpg`, `clip-idle_flourish.jpg`, `clip-victory.jpg`, `clip-defeat.jpg`, `clip-select.jpg` (and `clip-run.jpg`, `clip-dash.jpg`, `clip-death.jpg`, `overlays.jpg`). Acted out: Vessa steps in drawing stitching arcs with the needle; the thread's tail drifts at rest; in victory the thread is drawn out taut from the needle; in defeat the thread snaps and Vessa kneels against the needle; in select the needle is raised and spun once at the side while the collar flares (the flare is small at sheet scale). Not done: the entrance's "stitches the outline into the room, then fills it" and victory's "bead of light runs along it" are effects, not animation, and are not made; the idle flourish sights along the needle and runs the fingers up the shaft to the eye, which suggests rethreading but does not pass the thread through the eye; no hero-specific sounds. |
| S7 | **Done.** Design guidelines §8: tall (about 1.92 m) and human, a gown with a high collar, the needle held and planted as a lance (charged point-first in `dash`, thrust in `strike`) and never thrown or swung on its line; no cloak, hood or horns. The thread-stitch motif is cross-stitch and dashed embroidery on the gown's front, the collar and the gloves; no clip shows cutting or a wound (`head.jpg`, `turnaround-idle.jpg`, the contact sheets). |
| S8 | **Done.** Clip lengths are checked by the validator; build report: `sole_check_min_z` 0.0005–0.0032 m on every base clip, `floor_lift_max` lifts `death` 0.26 m, `defeat` 0.18 m, `entrance` 0.009 m, the others 0 (inside the Kaizz precedent of 0.29 / 0.17 / 0.03). The large lifts are on in-between frames where a toe would dip during the buckle or the sink to the knee; the death rest pose lies on the floor (its lowest point is the collar, at the authored hips height) and the defeat kneel is lifted about 1 cm. The eyes use the shared glow envelope; the thread is a constant accent; the snap is motion only, with no flash. |
| S9 | **Done.** `public/portraits/vessa.png` (near profile, yaw 65°, the collar behind the face, the needle and thread in front lit by the accent light at the needle's eye: `lightSocket: 'thread_a'`), `HERO_ICON['char.vessa']` (the needle's head with its long eye; the accent thread crosses in front, passes through the eye and curls away); `tests/hero-portrait.test.ts`, `tests/ui-data.test.ts`. |
| S10 | **Done.** `node e2e/renderstats.mjs --check --hero char.vessa`: 12 scenes within budget, every scene measured the authored Vessa (Low 23–87 draws, High 48–147 against 180/195/280/280). Select with every hero unlocked (1920×1080): Low 27, Medium 40, High 89, Ultra 89 draws (default profile: 47, 60, 126, 126). `PERFORMANCE_REPORT.md` §7.22. |

**Orin** (`art/blender/heroes/orin.py`, `public/models/heroes/orin.glb`, captures in `docs/visual/s5/orin/`):

| # | Status and evidence |
|---|---|
| S1 | **Done.** `check_determinism.py orin`: two builds in separate processes, the same SHA-256 (`2944ab70…e5bb004`), equal to the committed file. |
| S2 | **Done.** `tests/hero-asset-spec.test.ts` with `char.orin` added to the authored list (it failed until the entry and the file existed; it failed again until `idle` and `select` were retimed to the shared lengths, 3.2 s and 1.2 s). |
| S3 | **Done.** §9, column "Measured (Orin)": every budget met (LOD0 11,934 of 12,000 triangles after trimming ring and band segments); 8 of the 16 extra bones used. |
| S4 | **Done.** `e2e/smoke.mjs` (`heroFlow`, 55 of 55 checks): Orin runs as `authored`, the run starts and shows the hero's trait, no console error. In-run capture: `run-orin-1920.jpg`. |
| S5 | **Done.** `select-orin-focused-1920.jpg`: with every hero unlocked, the focused Orin is the skinned LOD0; `select-all-unlocked-1920.jpg`. |
| S6 | **Partial.** Contact sheets `clip-entrance.jpg`, `clip-idle.jpg`, `clip-idle_flourish.jpg`, `clip-victory.jpg`, `clip-defeat.jpg`, `clip-select.jpg` (and `clip-run.jpg`, `clip-dash.jpg`, `clip-death.jpg`, `overlays.jpg`). Acted out: Orin steps in with the book hugged shut, opens it on the palm and raises the tracing hand; at rest Orin breathes over the book, settles the lenses on the brim and a page lifts (the cover bone flutters; there is no separate page bone) while the sphere turns; the flourish drops the lenses and traces four stars in the air; in victory the book snaps shut against the chest and the right hand points up past the sphere; in defeat the book slips and falls open on the floor, Orin sinks to the knees after it and the sphere sinks to the floor; in select the sphere spins up, the lenses drop and the forefinger points out. Not done: the entrance's star outline, victory's three aligned stars and defeat's scattering stars are effects, not animation, and are not made; the lenses do not flash in select (no lens flash effect); no hero-specific sounds. |
| S7 | Not applicable (design guidelines §8 lists no mitigation for Orin: the armillary sphere and the star book are common astronomer imagery, risk Low). For the record: the cap is tall, round-topped and brimless with two brass bands, and there is no wand or staff; the spells come from the tracing hand (`head.jpg`, `turnaround-idle.jpg`). |
| S8 | **Done.** Clip lengths are checked by the validator; build report: `sole_check_min_z` 0.0003–0.0023 m on every base clip, `floor_lift_max` lifts `death` 0.097 m, `defeat` 0.027 m, `entrance` 0.015 m, the others 0 (inside the Kaizz precedent of 0.29 / 0.17 / 0.03). Before the robe panels were fixed the lifts were 0.42 m (`death`: the panels hung plumb through the floor while lying down) and 0.16 m (`defeat`: the back hem sank into the floor while kneeling); `dash` lifted 0.07 m on one frame until a key put the trailing foot on its ball. The death rest pose lies on the floor; the defeat kneel is lifted about 3 cm, the robe's hem over the knee resting on the floor. The eyes and the lens glint use the shared glow envelope; the sphere's core and the stars are a constant accent; nothing flashes. |
| S9 | **Done.** `public/portraits/orin.png` (three-quarter bust, yaw 30°, lenses down, the sphere's rings behind the head, lit from the sphere's core: `lightSocket: 'sphere_02'`), `HERO_ICON['char.orin']` (the armillary's ring with its axis ends and three four-point stars inside; the accent thread is the line they align on); `tests/hero-portrait.test.ts`, `tests/ui-data.test.ts`. |
| S10 | **Done.** `node e2e/renderstats.mjs --check --hero char.orin`: 12 scenes within budget, every scene measured the authored Orin (Low 23–90 draws, High 48–150 against 180/195/280/280). Select with every hero unlocked (1920×1080): Low 28, Medium 41, High 80, Ultra 80 draws (default profile: 47, 60, 126, 126). `PERFORMANCE_REPORT.md` §7.23. |

**Sefa** (`art/blender/heroes/sefa.py`, `public/models/heroes/sefa.glb`, captures in `docs/visual/s5/sefa/`):

| # | Status and evidence |
|---|---|
| S1 | **Done.** `check_determinism.py sefa`: two builds in separate processes, the same SHA-256 (`e42f46e2…2633c0`), equal to the committed file. |
| S2 | **Done.** `tests/hero-asset-spec.test.ts` with `char.sefa` added to the authored list (it failed until the entry and the file existed). |
| S3 | **Done.** §9, column "Measured (Sefa)": every budget met; 10 of the 16 extra bones used. |
| S4 | **Done.** `e2e/smoke.mjs` (`heroFlow`, 55 of 55 checks): Sefa runs as `authored`, the run starts and shows the hero's trait, no console error. In-run capture: `run-sefa-1920.jpg`. |
| S5 | **Done.** `select-sefa-focused-1920.jpg`: with every hero unlocked, the focused Sefa is the skinned LOD0 0.7 s into `select`, palm up, the anchor sweeping; `select-all-unlocked-1920.jpg`. |
| S6 | **Partial.** Contact sheets `clip-entrance.jpg`, `clip-idle.jpg`, `clip-idle_flourish.jpg`, `clip-victory.jpg`, `clip-defeat.jpg`, `clip-select.jpg` (and `clip-run.jpg`, `clip-dash.jpg`, `clip-death.jpg`, `overlays.jpg`). Acted out: Sefa falls in head first with the arms spread and flips upright at the last moment; at rest she hovers, turns slowly side to side, rises and sinks, and the left thumb clicks two beads along while the scarf ripples up and the anchor circles; the flourish is a slow backward somersault in the air; in victory she flips upside down with the arms spread and the joy face; in defeat gravity returns, she drops to her knees with the head bowed, and the anchor, the chain and the pebbles fall to the floor beside her; in select the anchor's orbit speeds up to three turns and the scarf whips while the right palm is raised. `run` is a glide with the legs trailing; `dash` is a twirl. Not done: the sounds the rows name (the beads' click, the anchor's thud) are audio work with no hero-specific SFX yet, and "laughs" is the joy expression only (there is no voice). |
| S7 | **Done**, with one point for the owner's review. Design guidelines §8: the beads are plain wooden beads on a wrist loop, with no symbol, tassel or counting bead; the robe is slate with sand leg wraps and a periwinkle scarf, cut as a robe that falls upward, and copies no real monastic order's robes, colors or symbols. Added here: the raised palm faces up (open to the sky), never forward, so the signature pose is not the abhaya gesture; the floating ring (an approved sheet item) is built as a chunky nine-sided slate stone, tilted on two axes like an orbit, whose only light is three short runes. A first build had a thin, smooth ring with a continuous glowing inlay, and the captures read as a halo; it was replaced before this commit (`head.jpg`, `lod0-lod1-procedural.jpg`, `turnaround-idle.jpg`). Whether any floating ring above the head is acceptable is a cultural review question for the owner. |
| S8 | **Done.** Clip lengths are checked by the validator; build report: `sole_check_min_z` 0.0005 m in `death` and `defeat` (the two clips that touch the floor) and 0.16–0.34 m in the hovering clips; `floor_lift_max` lifts `death` 0.021 m, `defeat` 0.011 m, the others 0 (well inside the Kaizz precedent of 0.29 / 0.17 / 0.03). The low lifts come from in-between keys ("touch", "give", "sink") that keep the feet from dipping as she lands and kneels on tucked toes; without them the floor pass's own keys bent the neighbouring frames below the floor. The eyes use the shared glow envelope; the runes are a constant accent; nothing flashes. |
| S9 | **Done.** `public/portraits/sefa.png` (three-quarter bust, yaw 30°, 0.7 s into `select` with a light smile, the shaved head under the stone ring, the scarf rising behind, lit from above the head: `lightSocket: 'socket_head'`; the frame centre is higher than the others' because she hovers), `HERO_ICON['char.sefa']` (the anchor upside down; the accent thread is the tilted orbit it swings on); `tests/hero-portrait.test.ts`, `tests/ui-data.test.ts`. |
| S10 | **Done.** `node e2e/renderstats.mjs --check --hero char.sefa`: 12 scenes within budget, every scene measured the authored Sefa (Low 23–88 draws, High 48–148 against 180/195/280/280). Select with every hero unlocked (1920×1080): Low 31, Medium 44, High 77, Ultra 77 draws (default profile: 47, 60, 126, 126). `PERFORMANCE_REPORT.md` §7.24. |

**Ilunë** (`art/blender/heroes/ilune.py`, `public/models/heroes/ilune.glb`, captures in `docs/visual/s5/ilune/`):

| # | Status and evidence |
|---|---|
| S1 | **Done.** `check_determinism.py ilune`: two builds in separate processes, the same SHA-256 (`1076aa16…a9195f`), equal to the committed file. The floor pass now repeats until no frame dips (`build.py`, `FLOOR_PASSES`; animation guidelines §3); rebuilt with it, the files of Kaizz, Brann, Vessa, Orin and Sefa are byte for byte the committed ones. |
| S2 | **Done.** `tests/hero-asset-spec.test.ts` with `char.ilune` added to the authored list, and a new case "Ilunë is the one veiled hero" (only `char.ilune` has `face: 'veil'`, its LOD0 carries no face shapes, its materials are `ilune_body`, `ilune_accent`, `ilune_eyes`); three failures until the entry and the file existed. The veil runtime has its own tests (§13.2). |
| S3 | **Done.** §9, column "Measured (Ilunë)": every budget met (LOD0 11,954 of 12,000 triangles after trimming the circlet, the veil thread and the wheel beads from 12,104); 16 of the 16 extra bones used. |
| S4 | **Done.** `e2e/smoke.mjs` (`heroFlow`, 55 of 55 checks): Ilunë runs as `authored`, the run starts and shows the hero's trait (Hybrid Weave), no console error. In-run capture: `run-ilune-1600.jpg` (the smoke test's own screenshot, 1600×900). |
| S5 | **Done.** `select-ilune-focused-1920.jpg`: with every hero unlocked, the focused Ilunë is the skinned LOD0 0.7 s into `select`, the veiled face turned to the viewer and the weft drawn taut and wide; `select-all-unlocked-1920.jpg`. |
| S6 | **Partial.** Contact sheets `clip-entrance.jpg`, `clip-idle.jpg`, `clip-idle_flourish.jpg`, `clip-victory.jpg`, `clip-defeat.jpg`, `clip-select.jpg` (and `clip-run.jpg`, `clip-dash.jpg`, `clip-death.jpg`, `overlays.jpg`). Acted out: Ilunë rises from a low fold with the arms crossed in to her full height while the four arms unfold and the wheel spins up two turns; at rest the lower hands pass the weft from side to side, the upper hands beat lightly at the end of each pass and the wheel turns slowly; the flourish raises the upper hands to draw warp threads apart overhead while the lower hands throw the weft wide; in victory all four hands gather in, then open wide with the palms up, the weft drawn to its full width, while the wheel turns and the veil and the wheel's beads brighten (the joy level, ramped); in defeat the wheel winds down and stops, the upper arms fold across the chest and the lower ones across the waist, and she sinks under the gown with the veil bowed; in select the veil's thread lights, she lifts the veiled face and draws the weft taut, and the wheel turns once. `run` is a quick glide with short steps under the gown; `dash` is a long low glide; in `death` the weft runs back into its shuttle and she kneels and folds forward. Not done: the entrance's "threads weave her from the hem upward" is an effect, not animation, and is not made; the veil thread brightens and dims but does not form patterns (the sheet's "Expressions" row); no hero-specific sounds. |
| S7 | **Done**, with the cultural review still open. Design guidelines §8: the four arms read as loom machinery (the lower pair holds two wooden shuttles and passes a glowing weft between them in every clip); no lotus, no mudras (the hands keep working shapes: relaxed, cradling, open palms up; no raised palm faces the viewer), no deity attributes (no crown, jewels, weapons or third eye). Added here: the sheet's "loom-wheel halo" is built as a loom wheel, a dark wooden rim with six spokes (not eight, so it is not a wheel-of-teaching emblem) on a visible wooden mast from the girdle, whose only light is six small beads; the veil's crown is round and its drape soft and uneven, so the veiled head reads as a weaver's veil and not as a pointed penitent's hood (`head.jpg`, `turnaround-idle.jpg`, `lod0-lod1-procedural.jpg`). The profile icon is a spinning wheel on its stand; a first draft, with the spokes running past the rim as handles, read as a ship's helm and was redrawn. The design guidelines ask for a review with people from the cultures concerned (risk Medium); it has not happened and is the owner's to arrange. |
| S8 | **Done.** Clip lengths are checked by the validator; build report: `sole_check_min_z` 0.0005–0.0032 m on every base clip, `floor_lift_max` lifts `death` 0.016 m, `defeat` 0.018 m, `entrance` 0.018 m, the others 0 (well inside the Kaizz precedent of 0.29 / 0.17 / 0.03). Knees and shins stay inside the gown (§13.1, Ilunë's post pass: at most 7.3 mm past the inner surface of the 1 cm cloth). The veil's glow turns at most once every 0.2 s (under 3 Hz, tested, §13.2) and is constant under Reduce flashing; the weft is a constant accent; nothing flashes. |
| S9 | **Done.** `public/portraits/ilune.png` (front view, yaw 0°, 0.7 s into `select`, the veil at the joy level with weight 0.4, the veil and the wheel behind it centred, lit from the head socket so the thread reads gold: `lightSocket: 'socket_head'`), `HERO_ICON['char.ilune']` (a spinning wheel on its stand; the accent thread runs round the wheel's rim to the spindle post, like a drive band); `tests/hero-portrait.test.ts`, `tests/ui-data.test.ts`. Re-rendering the portraits left the other five byte for byte unchanged. |
| S10 | **Done.** `node e2e/renderstats.mjs --check --hero char.ilune`: 12 scenes within budget, every scene measured the authored Ilunë (Low 23–88 draws, High 48–148 against 180/195/280/280). Select with every hero unlocked (1920×1080): Low 34, Medium 47, High 71, Ultra 71 draws (default profile: 47, 60, 126, 126). `PERFORMANCE_REPORT.md` §7.25. |

The owner's quality review (Stage 4 style) of each hero is not part of these criteria and has not happened yet for Brann, Vessa, Orin, Sefa or Ilunë.

## 14. Sculpted heroes (hero overhaul, `docs/hero-overhaul/`)

All six heroes are sculpted: no body is a set of palette-colored pieces any more. Sections 4–6, 8 and 10–13 still hold (same skeletons, clips, sockets, face shapes, LOD names, fallback); this section replaces §7 and §9 for a hero whose entry in `src/data/heroAssets.ts` says `surface: 'sculpted'`. The validator still accepts a palette hero; `tests/fixtures/hero/flat.glb` (Ilunë's file from before) keeps that path tested.

| Step | File | What it does |
|---|---|---|
| Volumes | `art/blender/kzs/clay.py` | Distance fields in numpy (balls, limbs, boxes that melt into each other), turned into a mesh with surface nets. |
| Head | `kzs/head.py` | A head built from measures (skull, brow, cheekbones, jaw, nose, lips, lids, ears), and the seven face shapes as movements of the same measures. |
| Parts | `kzs/part.py` | Each part has a light mesh for the game and a `truth` function: position, slope, color, roughness and metal of the sculpture behind it. Cloth is a surface with folds, tears, mends and stitches written as numbers. Faces that would point inwards are turned over, or stop the build. |
| Figure | `kzs/figure.py` | What the heroes share: head and eyes of a `Person` (skin, lips, brows, lashes, iris as data), hands, boots, trousers, belts, plaits, cut gems, linings, wood, metal and leather. |
| Slimming | `kzs/slim.py` | Reduces a sculpted mesh to its budget and keeps triangles where the part's `dense` asks for them (eyes, mouth, fingers). |
| Baking | `kzs/bake.py` | Writes `truth` into three pictures over the light mesh: color, relief (1024²) and shade/roughness/metal (512²). Shade is counted with rays against the whole hero. |
| The hero | `heroes/sculpt/<hero>.py` | Only this hero's shapes, cloth and paint. `heroes/<hero>.py` keeps the skeleton, the clips and the per-frame pass. |
| Preview | `kzs/look.py` | A quick Cycles picture of a part, for work only. |

Ceilings (`SCULPTED_HERO_BUDGET`): LOD0 34,000 triangles, LOD1 12,000, 3 MB, three materials. Measured on Kaizz: 33,811 / 10,289 triangles, 2,807,412 bytes, 3 draw calls. The pictures take about 12.6 MB of video memory with their mipmaps (computed from their sizes, not measured on a GPU).

In the engine: the scene has no surroundings to reflect, so painted metal is scaled down (`HERO_ASSETS.sculpted.metalness`); the drawn edge light takes a share, small in close views and larger in play (`sculpted.rim`); a hero's own light hangs 0.35 m above the head, so the actor shader never treats a light as nearer than `ACTOR_LOOK.nearestLight` on these bodies; the hit flash goes through the paint instead of replacing it.

### 14.1 Rules learned on six heroes

- **Faces.** `Face(smooth=True)` builds the face from human proportions in one smooth form. Few hard creases, lips with a bow, a small spark in the eye. `dome=True` rounds the crown of a shaved head.
- **The face follows the skull whole** (`figure.skull_weights`). With weights by distance, the skin round the eyes followed the neck a little, and covered the eyeballs when the head bowed.
- **Weights** can be one bone, a list weighed by distance, fixed shares, or a function of the vertex.
- **Which side is out.** The game draws one side of a face only. Closed parts are checked by the build; open cloth says where it is seen from with `figure.seen_from`.
- **Cloth over cloth** needs room for the folds under it, not only for the flat shape: Ilunë's train stands 46 mm off her skirts.
- **Look at the light body too.** Play uses LOD1. Thin iron over a light (Brann's lantern) and pierced plates (his helm) need a larger share there, or the light sinks behind the bars.
- **A chin over a scarf** takes the scarf's baked shade. `Person.clear` sets the least light painted on the face.
- **Ilunë has no face.** Her veil is a sheet dropped by numbers over a head with closed eyes. It bridges hollows and hangs from the lips down.

| Hero | LOD0 / LOD1 triangles | Bones | Bytes |
|---|---|---|---|
| Kaizz | 33 811 / 10 290 | 43 | 2 326 668 |
| Brann | 33 421 / 11 792 | 44 | 2 860 436 |
| Vessa | 33 444 / 9 811 | 54 | 2 944 776 |
| Orin | 33 703 / 10 282 | 47 | 2 668 680 |
| Sefa | 30 926 / 8 799 | 49 | 2 464 256 |
| Ilunë | 33 289 / 11 078 | 55 | 2 911 312 |
