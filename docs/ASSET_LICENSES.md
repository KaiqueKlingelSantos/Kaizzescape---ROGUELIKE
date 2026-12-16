# KAIZZESCAPE — Asset Licenses and Sources

> Rule: no copyrighted asset is used without authorization. Every shipped third-party component is listed here with its license, and its license text ships in `public/licenses/` (copied into every build as `dist/licenses/`).

## 1. Original content (owned by the project)

All of the following is made by this repository's own code: at runtime, or offline by its scripts, whose outputs are committed (the authored hero models and portraits below). **No third-party art, model, texture, animation, sound effect or music file is included.** This table is the project's provenance register: every generated file names the script that makes it.

| Content | Where it is made | Notes |
|---|---|---|
| 3D models (Weavers, 7 enemies, boss, props including the Fusion Loom, level geometry) | `src/render/models.ts`, `src/render/level.ts` | Built from three.js primitive geometry in code |
| VFX (projectiles, beams, explosions, areas, particles, telegraphs, outlines) | `src/render/fx.ts`, `particles.ts`, `telegraphs.ts` | Procedural meshes and shaders |
| Icons (sigils, elements, UI glyphs, hero profile icons) | `src/ui/icons.ts` | Hand-written 24×24 SVG paths |
| Authored hero model: Kaizz (mesh, two LODs, skeleton, weights, face shapes, 12 animation clips, palette texture) | Python scripts in `art/blender/`, run in Blender → `public/models/heroes/kaizz.glb` | Generated entirely by the project's scripts from shapes and numbers written for this project: no imported mesh, scan, motion capture, texture or AI-generated content. Rebuilt byte-identically (`art/blender/check_determinism.py`). Pipeline: `docs/characters/CHARACTER_ASSET_PIPELINE.md`. |
| Hero portrait: Kaizz | `src/dev/heroPortrait.ts` via `e2e/portraits.mjs` → `public/portraits/kaizz.png` | Rendered from the model above with three.js; not painted, not AI-generated |
| Authored hero model: Brann (mesh, two LODs, skeleton with lantern, coat-tail and key bones, weights, face shapes, 12 animation clips, palette texture) | `art/blender/heroes/brann.py` with the shared `art/blender/kzs/` modules, run in Blender → `public/models/heroes/brann.glb` | Generated entirely by the project's scripts from shapes and numbers written for this project (design: `docs/characters/CHARACTER_ROSTER.md` §2.2): no imported mesh, scan, motion capture, texture or AI-generated content. Rebuilt byte-identically (`check_determinism.py brann`). |
| Hero portrait: Brann | `src/dev/heroPortrait.ts` via `e2e/portraits.mjs` → `public/portraits/brann.png` | Rendered from the Brann model with three.js; not painted, not AI-generated |
| UI art (panels, frames, ornaments) | `src/ui/styles.css` | CSS only |
| Sound effects and music | `src/audio/audio.ts` | WebAudio synthesis at runtime |
| Names, lore, characters, creatures, sigils, fusions, relics, relic sets, PT-BR text | `src/data/*.ts`, `docs/GDD.md` | Original IP. Reference games inspired mechanics only. |

## 2. Third-party components shipped in the game

| Component | Version | License | Use | License text |
|---|---|---|---|---|
| three.js | 0.187.0 | MIT | 3D rendering | `public/licenses/three.js-MIT.txt` |
| Cinzel (600, 700) via @fontsource/cinzel | 5.3.0 | SIL OFL 1.1 | Display typeface (titles) | `public/licenses/Cinzel-OFL-1.1.txt` |
| Inter (400, 600, 800) via @fontsource/inter | 5.3.0 | SIL OFL 1.1 | UI typeface | `public/licenses/Inter-OFL-1.1.txt` |

OFL 1.1 allows bundling and redistributing the fonts with software, including commercial software, provided the license accompanies them. The fonts must not be sold on their own. A combined notice is in `public/licenses/THIRD_PARTY_NOTICES.txt`.

## 3. Development-only tools (not shipped)

| Tool | Version | License |
|---|---|---|
| TypeScript | 7.0.2 | Apache-2.0 |
| Vite | 8.4.1 | MIT |
| Vitest | 5.1.2 | MIT |
| @types/three | 0.187.0 | MIT |
| @types/node | 22.x | MIT |
| Playwright (pre-installed in the environment, used by `e2e/smoke.mjs`) | – | Apache-2.0 |
| Blender as a Python module (`bpy`, from PyPI), with its bundled glTF exporter (glTF-Blender-IO), used offline by `art/blender/` to build hero files | 5.3.1 | Blender: GPL-2.0-or-later; glTF-Blender-IO: Apache-2.0 |

Blender runs only in the development environment; no Blender code ships in the game, which loads the exported `.glb` with three.js. Two points are left for human legal review against Blender's licence FAQ (blender.org/about/license), not claimed here: that the generated `.glb` files are the project's own work, outside the GPL; and whether the scripts in `art/blender/`, which call Blender's Python API, need a GPL-compatible licence if the repository itself is ever distributed.

Color-vision deficiency simulation in `e2e/capture.mjs` (dev tool, not shipped) uses the published coefficient matrices from Machado, Oliveira & Fernandes, "A Physiologically-based Model for Simulation of Color Vision Deficiency", IEEE TVCG 15(6), 2009. These are numeric results from a paper, cited here; no code or asset was copied.

**Visual mastering pass (2026-12):** no external asset (model, texture, font, sound, shader, LUT, HDRI) has been added. Every new visual is procedural code in `src/`. This line is updated in each phase. Checked after Phase 2: still none (the height fog, grade and final pass are original shader code; the ACES curve and sRGB encoding come from three.js, MIT, already listed). Checked after Phase 3: still none. The actor shader extends three.js's own `MeshStandardMaterial` chunks (MIT, already listed). The decal atlas (moss, dirt, leaf litter, cracks) is generated in code at load from seeded value noise, and no texture file ships. Checked after Phase 4: still none. The flagstones and pebbles are three.js primitive geometry (box, dodecahedron) placed by a seeded planner in code. The new silhouette parts (mask, scarf, antlers, collar, wing edges, tail) are primitives in `render/models.ts`, designed for this project. The animation is procedural curves; no motion capture or animation file is used. Checked after Phase 5: still none. The spell VFX (cast flares, trails, impacts, residue, reaction shapes) are procedural particles driven by `data/spellVfx.ts`; no flipbook, texture or sound file was added. Checked after content step C3: still none. The six hero models are three.js primitives in `render/heroes.ts`, designed for this project. The trait cues are procedural Web Audio tones. Checked after content step C4: still none. The catacomb environment kit (pillars, bones, candles, coffins, Black Water pools, wax walls), the eight catacomb enemy and boss models and the ring-wave shader are three.js primitives and original shader code in `src/render/`. The bell, echo, flame and wax cues are procedural Web Audio. Checked after content step C5: still none. The citadel kit (spire towers with banners, braziers, masonry blocks, Bloodfont pools, blood maze walls), the six citadel enemy and boss models and the rally ring are three.js primitives in `src/render/`, designed for this project. The clang, wall slam, latch, drain, rally, coagulation, guard break, hounds and maze cues are procedural Web Audio. Checked after content step C6: still none. The ruins kit (bookshelf ring, pages, crystal clusters and pylons, shelf walls), the six ruins enemy and boss models and the floor glyph traps are three.js primitives in `src/render/`, designed for this project. The adoption, prism, swarm, glyph, read, interrupt, copy and shelf cues are procedural Web Audio. Checked after content step C7a: still none. The void kit (shard ring, void crystals, chasm cover and edge strips), the five void enemy and boss models, the time-bubble dome and the weaver threads are three.js primitives in `src/render/`, designed for this project. The implode, swallow, spit, link, bubble, cut, chasm and sever cues are procedural Web Audio. The scissors icon is an original SVG path in `src/ui/icons.ts`. Checked after content step C7b: still none. The Heart kit (spool ring, woven thread walls), the Crown and Mantle models and the hanging throne are three.js primitives in `src/render/`, designed for this project. The Mantle, throne, reel, absorb and hand cues are procedural Web Audio. Checked after content step C7c: still none. Your Echo is the player's own hero model (`render/heroes.ts`) with swapped procedural materials; the rift seam, afterimage and hesitation motes are three.js primitives and pooled particles. The rift, dash and hesitation cues are procedural Web Audio. Checked after content step C8: still none. The Forest model pass (the seven Forest enemies, the Lantern Stag and Thornveil), the root wall columns and the root patch clusters are three.js primitives in `src/render/`, designed for this project. The Mend, snuff, root, cage and uproot cues are procedural Web Audio. Checked after Phase 6: still none. The reward pillars and rings are three.js primitives (an open cylinder and a torus), the death pop, soul motes and relief motes are pooled particles, and the boss card is HTML and CSS using the already listed Cinzel and Inter fonts. No sound, texture or font was added. Checked after Phase 7: still none. The type scale, spacing grid, focus ring and loading screen are CSS in `src/ui/styles.css` and HTML in `index.html`, using the already listed Cinzel and Inter fonts; the loading thread is a CSS gradient. No sound, texture, icon set or font was added. Checked after Phase 8: still none. The Ultra preset, the draw-call ceilings, the particle live range, the disposal helpers and the debug performance overlay are code in `src/`; the overlay uses the system monospace font stack. No sound, texture, icon set or font was added. Checked after hub step H2: still none. The select stage (floor, thread rings, hexagonal pedestals, accent rings, focus beam) is three.js primitives in `src/render/heroLineup.ts`; the statues reuse the six hero models with procedural stone materials; the stat bars, complexity diamonds and lock box are CSS. No sound, texture, icon set or font was added. Checked after character step K (Kaizz reference): still no third-party file. The authored Kaizz model, its portrait and its profile icon are generated by the project's own scripts and code (rows in §1); Blender is a development-only tool (§3). Checked after Stage 5 Brann: still no third-party file. The Brann model and portrait are generated the same way (rows in §1); his profile icon (a lantern inside a key's bow) is an original SVG path in `src/ui/icons.ts`.

## 4. Before adding any external asset

1. Confirm the license allows commercial use and redistribution inside a game. Prefer CC0, CC-BY, MIT or OFL. Avoid "personal use only" and NC licenses.
2. Record source URL, author, license, version and date in §2, and add the license text to `public/licenses/`.
3. Never use assets ripped from other games, including the reference titles.
4. Store-page capsule art and trailer music follow the same rule (see `STEAM_PREP.md`).
