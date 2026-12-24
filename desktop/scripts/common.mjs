// Shared by the desktop scripts: where things are, and the two bundles (the game and the shell) in one folder.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DESKTOP = path.join(ROOT, 'desktop');
/** The app as Electron loads it, before packaging. Not the web build's `dist/`, which this never touches. */
export const STAGE = path.join(DESKTOP, '.stage');
export const OUT = path.join(ROOT, 'dist-desktop');
export const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
export const VERSION = json(path.join(ROOT, 'package.json')).version;
export const ELECTRON = json(path.join(DESKTOP, 'package.json')).devDependencies.electron;
export const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };

const git = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return ''; } };

/** What this build is. Taken from the commit, not from the clock, so the same source gives the same file. */
export function buildInfo(platform) {
  return { game: 'KAIZZESCAPE', version: VERSION, platform, electron: ELECTRON, commit: git('rev-parse', 'HEAD') || 'unknown', committedAt: git('log', '-1', '--format=%cI') || 'unknown', uncommittedChanges: git('status', '--porcelain') !== '' };
}

export async function stage() {
  const node = (file, ...a) => execFileSync(process.execPath, [file, ...a], { cwd: ROOT, stdio: 'inherit' });
  const tsc = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
  node(tsc, '--noEmit');
  node(tsc, '-p', path.join(DESKTOP, 'tsconfig.json'));
  rmSync(STAGE, { recursive: true, force: true });
  mkdirSync(STAGE, { recursive: true });
  const { build } = createRequire(path.join(ROOT, 'package.json'))('vite');
  await build({ root: ROOT, logLevel: 'error', build: { outDir: path.join(STAGE, 'web'), emptyOutDir: true } });
  for (const entry of ['main', 'preload']) {
    await build({
      root: DESKTOP, configFile: false, logLevel: 'error', publicDir: false,
      ssr: { noExternal: true, external: ['electron'], target: 'node' },
      build: { ssr: path.join(DESKTOP, 'src', `${entry}.ts`), outDir: STAGE, emptyOutDir: false, minify: false, target: 'node22', rolldownOptions: { external: ['electron', /^node:/], output: { format: 'cjs', entryFileNames: `${entry}.cjs`, codeSplitting: false } } },
    });
  }
  cpSync(path.join(DESKTOP, 'icon', 'icon.png'), path.join(STAGE, 'icon.png'));
  writeFileSync(path.join(STAGE, 'package.json'), JSON.stringify({ name: 'kaizzescape', productName: 'Kaizzescape', version: VERSION, main: 'main.cjs' }, null, 2));
}
