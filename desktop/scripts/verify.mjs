// Checks a package in dist-desktop/ before anyone receives it: complete, unchanged since the build, nothing that must stay home.
// Usage: npm run desktop:verify [-- --platform linux]
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { arg, DESKTOP, json, OUT, ROOT, VERSION } from './common.mjs';

/** Every file with its size and SHA-256, by path. */
export function filesOf(dir) {
  const out = {};
  for (const f of readdirSync(dir, { recursive: true }).map((p) => p.split(path.sep).join('/')).sort()) {
    const full = path.join(dir, f);
    if (statSync(full).isFile()) out[f] = { bytes: statSync(full).size, sha256: createHash('sha256').update(readFileSync(full)).digest('hex') };
  }
  return out;
}

/** Names that may never leave this computer: Steam's development file, secrets, maps, tests, saves, the playtest dashboard. */
const FORBIDDEN = /(^|\/)(steam_appid\.txt|\.env[^/]*|playtest\.html|kaizzescape\.profile[^/]*|node_modules|\.git)(\/|$)|\.(map|pdb|pem|pfx|p12|key|log|ts)$/i;
const SECRET = /-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{36}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9]{32}/;

export async function verify(name) {
  const dir = path.join(OUT, name);
  const windows = name.startsWith('win');
  let ok = true;
  const check = (what, pass, detail = '') => { if (!pass) ok = false; console.log(`${pass ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`); };
  if (!existsSync(dir)) { check('the package exists', false, dir); return false; }
  const asar = await import(pathToFileURL(createRequire(path.join(DESKTOP, 'package.json')).resolve('@electron/asar')).href);
  const { getCurrentFuseWire, FuseV1Options, FuseState } = await import('@electron/fuses');

  const files = filesOf(dir);
  const listed = json(path.join(OUT, `${name}.files.json`));
  const changed = [...new Set([...Object.keys(files), ...Object.keys(listed)])].filter((f) => files[f]?.sha256 !== listed[f]?.sha256);
  check('every file is as built', changed.length === 0, changed.slice(0, 4).join(', ') || `${Object.keys(files).length} files`);

  const exe = windows ? 'Kaizzescape.exe' : 'Kaizzescape';
  const needed = [exe, 'resources/app.asar', 'resources.pak', 'icudtl.dat', 'LICENSE', 'LICENSES.chromium.html', 'licenses/THIRD_PARTY_NOTICES.txt', 'build-info.json', 'locales/en-US.pak', ...(windows ? ['ffmpeg.dll', 'd3dcompiler_47.dll', 'dxcompiler.dll', 'vk_swiftshader.dll'] : [])];
  const missing = needed.filter((f) => !files[f]);
  check('what the game needs to start is there, with the licences', missing.length === 0, missing.join(', '));

  const pack = path.join(dir, 'resources', 'app.asar');
  const inside = asar.listPackage(pack).map((f) => f.replace(/\\/g, '/').replace(/^\//, ''));
  const read = (f) => asar.extractFile(pack, path.normalize(f));
  const shell = ['main.cjs', 'preload.cjs', 'package.json', 'icon.png'];
  const strange = inside.filter((f) => !shell.includes(f) && !/^web(\/|$)/.test(f));
  check('the app file holds the shell and the game only', shell.every((f) => inside.includes(f)) && strange.length === 0, strange.slice(0, 4).join(', '));
  const media = readdirSync(path.join(ROOT, 'public'), { recursive: true }).map((p) => p.split(path.sep).join('/')).filter((p) => statSync(path.join(ROOT, 'public', p)).isFile());
  const lost = media.filter((f) => !inside.includes(`web/${f}`));
  check('every model, picture and licence of the game is inside', lost.length === 0, lost.slice(0, 4).join(', ') || `${media.length} files`);

  const bad = [...Object.keys(files), ...inside].filter((f) => FORBIDDEN.test(f));
  check('nothing that must stay home', bad.length === 0, bad.slice(0, 4).join(', '));
  const code = inside.filter((f) => /\.(cjs|js|html|json)$/.test(f)).map((f) => [f, read(f).toString('utf8')]);
  const leaks = code.filter(([, t]) => SECRET.test(t) || t.includes('kaizzescape.playtest')).map(([f]) => f);
  check('no secret and no playtest recorder in the code', leaks.length === 0, leaks.join(', '));

  const info = json(path.join(dir, 'build-info.json'));
  check('one version everywhere', info.version === VERSION && JSON.parse(read('package.json')).version === VERSION, `${info.version}, commit ${info.commit.slice(0, 7)}${info.uncommittedChanges ? ' + uncommitted changes' : ''}`);

  const fuses = await getCurrentFuseWire(path.join(dir, exe));
  const off = (o) => fuses[o] === FuseState.DISABLE;
  check('the executable runs only this game, without debug options', off(FuseV1Options.RunAsNode) && off(FuseV1Options.EnableNodeOptionsEnvironmentVariable) && off(FuseV1Options.EnableNodeCliInspectArguments) && fuses[FuseV1Options.OnlyLoadAppFromAsar] === FuseState.ENABLE && (!windows || fuses[FuseV1Options.EnableEmbeddedAsarIntegrityValidation] === FuseState.ENABLE));

  if (windows) {
    const { NtExecutable, NtExecutableResource, Resource } = await import('resedit');
    const res = NtExecutableResource.from(NtExecutable.from(readFileSync(path.join(dir, exe)), { ignoreCert: true }));
    const v = Resource.VersionInfo.fromEntries(res.entries)[0];
    const s = v.getStringValues(v.getAllLanguagesForStringValues()[0]);
    check('Windows shows the game\'s name and version', s.ProductName === 'KAIZZESCAPE' && s.FileVersion?.startsWith(VERSION), `${s.ProductName} ${s.FileVersion}`);
    const icons = Resource.IconGroupEntry.fromEntries(res.entries).map((g) => g.icons.length);
    check('the game\'s icon, at every size', icons.includes(9), `${icons} pictures`);
    const manifest = res.entries.filter((e) => e.type === 24).map((e) => Buffer.from(e.bin).toString()).join('');
    check('no administrator rights asked', /level="asInvoker"/.test(manifest));
    check('the app file is sealed in the executable', res.entries.some((e) => String(e.type).toUpperCase() === 'INTEGRITY'));
  }
  const total = Object.values(files).reduce((n, f) => n + f.bytes, 0);
  console.log(`${name}: ${Object.keys(files).length} files, ${(total / 1e6).toFixed(0)} MB. ${ok ? 'Package complete.' : 'DO NOT HAND OUT.'}`);
  return ok;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit((await verify(arg('platform', 'win32') === 'win32' ? 'win-x64' : 'linux-x64')) ? 0 : 1);
