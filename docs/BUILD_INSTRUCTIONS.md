# KAIZZESCAPE — Build Instructions

## Requirements

- Node.js 22 LTS (tested with v22.23.5) and npm.
- A browser with WebGL 2 for playing: current Chrome, Edge, Firefox or Safari.
- Optional:
  - Bun, for `scripts/*.ts` (soak test, floor dump);
  - Playwright with Chromium, for the E2E smoke test.

## Install

```bash
npm ci
```

## Play (development server with hot reload)

```bash
npm run dev
```

Open the printed URL (default `http://localhost:5173`). Dev builds enable the debug hooks: `window.__kzs.state()` and the model gallery at `/gallery.html`.

## Production build

```bash
npm run build
```

This runs `tsc --noEmit`, then `vite build`, and writes `dist/` (about 1.7 MB) with relative asset paths (`base: './'`), so the folder can be served from any static host or loaded by a desktop wrapper. Third-party license texts are copied to `dist/licenses/`.

Single self-contained HTML file (JS, CSS and woff2 fonts inlined; about 1.3 MB):

```bash
npm run build:single
```

This writes `dist-single/index.html`, for hosts that accept one document or sandbox the page with an opaque origin. It was verified in a `sandbox="allow-scripts"` iframe under a CSP that allows only inline scripts and styles and `data:` fonts. There `localStorage` is blocked: the game keeps the profile in memory for the session and shows a "save failed" notice.

Preview the production bundle locally:

```bash
npm run preview
```

This serves `http://localhost:4173`. Vite 8 allows only one `vite preview` per project at a time.

## Playtest build

Records how a person plays, on their own computer and only after they agree. The normal build contains none of it. Create `.env.playtest.local` (ignored by git) with `VITE_PLAYTEST_NAME` and `VITE_PLAYTEST_CONTACT`, who receives the files; `VITE_PLAYTEST_DAYS` is optional (90). The build stops without them.

```bash
npm run build:playtest
```

This writes `dist-playtest/`, with the organizer's dashboard at `playtest.html`. Protocol, dashboard guide and limits: `docs/playtest/`. Checks:

```bash
npm run e2e:playtest
```

## Tests

```bash
npm run typecheck
```

```bash
npm test
```

This runs the unit and simulation tests: compiler, dungeon (500 seeds), combat, rooms, full autopilot floors, determinism, meta/save, i18n, icons and run tracker.

```bash
npm run bench
```

This runs the simulation benchmark with CPU budgets and prints a table.

```bash
npm run probe:alloc
```

This is the opt-in V8 allocation profile of the combat simulation. It sets an environment variable inline, so on Windows use Git Bash or WSL.

```bash
npm run build && npm run e2e
```

This is the E2E smoke test on the production bundle in headless Chromium. It covers the keyboard/mouse flow, a virtual gamepad flow and a full autopilot run. It takes about 2 minutes; add `--fast` to skip the full run (`node e2e/smoke.mjs --fast`). Screenshots go to `e2e/artifacts/`. By default the E2E uses SwiftShader (software GL); set `E2E_GPU=1` to use the machine's GPU.

## Visual capture (art audit and before/after sheets)

```bash
npm run build && npm run capture -- --label baseline
```

This drives the production bundle through the debug stage API (`window.__kzs.stage`, see `src/dev/stage.ts`) to produce 31 fixed scenes: menus, combat, enemies, all 10 elements, reactions, the 3 boss phases and the result screens. PNGs go to `e2e/artifacts/capture/<label>/` (ignored by git). Contact sheets go to `docs/visual/<label>/` as JPEG: color, grayscale (value structure) and a color-vision deficiency simulation (Machado et al. 2009). It takes about 5 minutes with SwiftShader. Add `--only name1,name2` to recapture single scenes.

Render workload per preset (draw calls, triangles, programs; GPU-independent counters, not frame times):

```bash
npm run build && node e2e/renderstats.mjs
```

## Debug URL parameters (dev builds, or any build with `?debug=1`)

| Parameter | Effect |
|---|---|
| `debug=1` | Enables `window.__kzs.state()` in production builds |
| `seed=N` | Fixed run seed |
| `autopilot=1` | A bot plays the run through the real input path |
| `god=1` | Autopilot only: player is invulnerable |
| `speed=N` | Simulation time scale (for example 4) |

Runs driven by the autopilot or touched by the debug stage update the local profile (useful for QA) but never report achievements to the platform layer.

## Headless tools

```bash
bun scripts/soak.ts 10
```

Plays 10 full floors headless and prints throughput. Add `--god` for invulnerability.

```bash
bun scripts/print-floor.ts 1234
```

Prints an ASCII dump of a generated floor for the given seed.

## Desktop build (Windows)

```bash
npm run desktop:install
npm run desktop:build
```

This writes `dist-desktop/win-x64/`, checks it, and leaves `dist/` alone. Commands, contents and known problems: `desktop/BUILD_GUIDE.md` (in Portuguese). The package has not been opened on Windows yet: `desktop/TEST_REPORT.md`.

`npm run e2e:desktop` drives the shell and the Linux package on a private display. Nothing in this repository talks to Steam; that needs the owner's App ID (`STEAM_PREP.md`).
