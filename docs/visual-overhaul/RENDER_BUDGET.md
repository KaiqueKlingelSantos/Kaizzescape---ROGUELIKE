# Render Budget

> Counts of submitted work per frame, all passes. They do not depend on the GPU. **No frame rate was measured: there is no real GPU here.**

## 1. Limits (`src/data/quality.ts`, checked by `renderstats --check`)

| Preset | Draw calls | Triangles | Aim |
|---|---|---|---|
| Low | 180 | 220,000 | Stability and reading; same gameplay detail |
| Medium | 195 | 340,000 | Balance |
| High, Ultra | 280 | 500,000 | Richness |

The triangle limit is new. When the thornbramble passed it on Medium (383,961), the piece was made lighter; the limit did not move.

## 2. Forest, before → after

| Preset | Scene | Draws | Triangles |
|---|---|---|---|
| Low | Empty room | 29 → 29 | 47,885 → 119,333 |
| Low | 10 enemies | 94 → 85 | 57,557 → 139,921 |
| Low | Boss, phase 3 | 62 → 62 | 58,549 → 197,075 |
| Medium | Empty room | 45 → 47 | 65,767 → 257,809 |
| Medium | 10 enemies | 110 → 103 | 74,107 → 276,813 |
| Medium | Boss, phase 3 | 78 → 80 | 72,192 → 303,321 |
| High, Ultra | Empty room | 57 → 66 | 80,789 → 391,261 |
| High, Ultra | 10 enemies | 157 → 147 | 92,467 → 411,786 |
| High, Ultra | Boss, phase 3 | 95 → 101 | 88,060 → 494,460 |

The Hearth after its gates and plaza (four views): Low 27–36 draws and 101,895–107,271 triangles; Medium 42–51 and 177,887–189,190; High and Ultra 56–65 and 264,209–280,612.

Draw calls stayed level. Triangles rose 2.5 to 5.6 times: this is the price of the new look, and the first thing to check on a Steam Deck. The boss on High is 1 % under its limit, so nothing more fits there.

### 2.1 Catacombs, after

| Preset | Empty room | 10 enemies | Boss, phase 3 |
|---|---|---|---|
| Low | 31 / 122,726 | 106 / 146,866 | 49 / 138,977 |
| Medium | 48 / 257,454 | 123 / 280,838 | 66 / 256,454 |
| High, Ultra | 67 / 401,555 | 169 / 441,959 | 88 / 389,221 |

Draw calls / triangles. All 12 scenes are within the limits of §1.

### 2.2 Citadel, after

| Preset | Empty room | 10 enemies | Boss, phase 3 |
|---|---|---|---|
| Low | 27 / 129,166 | 110 / 163,168 | 65 / 182,746 |
| Medium | 44 / 226,921 | 127 / 260,138 | 82 / 269,728 |
| High, Ultra | 61 / 340,450 | 178 / 388,983 | 109 / 420,368 |

All 12 scenes are within the limits of §1. The paving and pool code is shared, so the Forest and the Catacombs were measured again on Low and Medium: within the limits.

### 2.3 Ruins, after

| Preset | Empty room | 10 enemies | Boss, phase 3 |
|---|---|---|---|
| Low | 27 / 92,953 | 132 / 111,440 | 50 / 114,367 |
| Medium | 45 / 211,756 | 150 / 231,089 | 68 / 220,146 |
| High, Ultra | 63 / 314,558 | 218 / 344,590 | 89 / 319,646 |

All 12 scenes are within the limits of §1. Ten Ruins enemies cost more draws than ten of any biome above, because their parts float apart and each keeps its own mesh.

### 2.4 Void, after

| Preset | Empty room | 10 enemies | Boss, phase 3 | Your Echo, phase 3 |
|---|---|---|---|---|
| Low | 31 / 90,541 | 152 / 112,973 | 57 / 101,062 | 57 / 88,727 |
| Medium | 46 / 149,314 | 167 / 169,448 | 72 / 171,094 | 72 / 173,969 |
| High, Ultra | 59 / 221,185 | 226 / 253,515 | 134 / 259,196 | 94 / 240,526 |

All 16 scenes are within the limits of §1. Ten Void enemies are the most draws of any biome (84 to 86 % of the limit on Low and Medium): their parts drift, so each keeps its own mesh. The Null Rift and the chasm cost two draws each, as before. Opening a chasm of 76 tiles took 3 to 8 ms of main-thread time on this machine, with other jobs running; a first version took 13 to 48 ms.

### 2.5 Prison Heart, after

| Preset | Antechamber | Boss, phase 1 | Boss, phase 3, hand closed |
|---|---|---|---|
| Low | 26 / 87,799 | 61 / 115,270 | 60 / 165,834 |
| Medium | 41 / 199,834 | 78 / 222,195 | 77 / 272,817 |
| High, Ultra | 52 / 275,870 | 102 / 316,254 | 103 / 410,592 |

All 12 scenes are within the limits of §1. The closed hand is one of the scenes with the most triangles (Thornveil's phase 3 has more, §2): 340 blocks of thread on top of over a thousand machines around the arena. A first version reached 491,016 (98 % of the High limit). The machines were cut to at most 470 triangles each, and a test holds them there; the scene is now at 82 %.

### 2.6 The boss arenas' floors

No draw call and no triangle: Thornveil's phase 3 on High is 101 / 494,460, the very numbers of §2. That scene is at 98.9 % of the High limit, from the Forest slice and not from the floor; nothing can be added to it before something is cut. 60 scenes of the five biomes were measured on four presets, all within the limits of §1.

The cost is per pixel, in the ground's own program. Software renderer, boss room, median of 11 frames, old build then new, High: Forest 241 → 250 ms, Catacombs 244 → 270, Citadel 287 → 299, Ruins 253 → 246, Void 236 → 214; Forest on Low 123 → 131. That is 9 % less to 11 % more, and says nothing about a real GPU.

## 3. Where the cost goes

- **One material per surface.** Kit pieces are merged per chunk and share one program. Small lights are baked into the ground map, not drawn as real lights.
- **Fetches per pixel:** ground 3 (5 with relief, off on Low), painted pieces 2.
- **Textures added:** one 512×512 grain texture for the session and one small ground map per floor.
- **Program pins** (`src/render/programPins.ts`): programs live as long as the session. Without them, entering the Hearth compiled 12 programs; now none. Live programs on Low: 50 → 65.
- **Low and Medium** use lighter thorns; Low also uses lighter leaves, rocks and scenery with the same silhouettes.

## 4. Not measured

Frame time, GPU time, memory and loading on a real GPU or Steam Deck.
