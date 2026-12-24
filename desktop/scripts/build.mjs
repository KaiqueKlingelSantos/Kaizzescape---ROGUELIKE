// Builds the desktop package: dist-desktop/<system>-x64/, ready to run, with nothing else to install.
// Usage: npm run desktop:build            Windows 10/11, 64 bits (also from Linux or macOS)
//        npm run desktop:build -- --platform linux
// Electron is downloaded once and checked against the sums published in its npm package. With ELECTRON_ZIP_DIR the
// zip is taken from that folder instead, and checked the same way.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { arg, buildInfo, DESKTOP, ELECTRON, json, OUT, ROOT, STAGE, stage, VERSION } from './common.mjs';
import { filesOf, verify } from './verify.mjs';

const platform = arg('platform', 'win32');
if (!['win32', 'linux'].includes(platform)) throw new Error(`unknown platform ${platform}`);
const name = platform === 'win32' ? 'win-x64' : 'linux-x64';
const require = createRequire(path.join(DESKTOP, 'package.json'));
const { packager } = await import('@electron/packager');
const { flipFuses, FuseV1Options, FuseVersion } = await import('@electron/fuses');

const checksums = json(require.resolve('electron/checksums.json'));
const zipDir = process.env.ELECTRON_ZIP_DIR;
if (zipDir) {
  const zip = `electron-v${ELECTRON}-${platform}-x64.zip`;
  const sum = createHash('sha256').update(readFileSync(path.join(zipDir, zip))).digest('hex');
  if (sum !== checksums[zip]) throw new Error(`${zip} is not the published file`);
}

console.log(`Building ${name}, version ${VERSION}, Electron ${ELECTRON}`);
await stage();
const work = path.join(OUT, '.work');
rmSync(work, { recursive: true, force: true });
const [made] = await packager({
  dir: STAGE, out: work, platform, arch: 'x64', name: 'Kaizzescape', executableName: 'Kaizzescape', appVersion: VERSION, buildVersion: VERSION,
  electronVersion: ELECTRON, ...(zipDir ? { electronZipDir: zipDir } : { download: { checksums } }), asar: true, prune: false, overwrite: true, quiet: true,
  icon: path.join(DESKTOP, 'icon', 'icon.ico'),
  win32metadata: { ProductName: 'KAIZZESCAPE', FileDescription: 'KAIZZESCAPE', CompanyName: 'KAIZZESCAPE', InternalName: 'Kaizzescape', OriginalFilename: 'Kaizzescape.exe', 'requested-execution-level': 'asInvoker' },
});

// The executable runs this game and nothing else: not as Node, not with debug options, not with a changed app file.
await flipFuses(path.join(made, platform === 'win32' ? 'Kaizzescape.exe' : 'Kaizzescape'), {
  version: FuseVersion.V1, strictlyRequireAllFuses: false,
  [FuseV1Options.RunAsNode]: false,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
  [FuseV1Options.EnableNodeCliInspectArguments]: false,
  [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: platform === 'win32',
  [FuseV1Options.OnlyLoadAppFromAsar]: true,
  [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
});

// The engine's own menus come in 50 languages; the game shows none of them.
const locales = path.join(made, 'locales');
for (const f of readdirSync(locales)) if (!['en-US.pak', 'pt-BR.pak'].includes(f)) rmSync(path.join(locales, f));

// Licences where a person can find them, besides the engine's LICENSE files at the root.
mkdirSync(path.join(made, 'licenses'), { recursive: true });
cpSync(path.join(ROOT, 'public', 'licenses'), path.join(made, 'licenses'), { recursive: true });
writeFileSync(path.join(made, 'build-info.json'), `${JSON.stringify(buildInfo(name), null, 2)}\n`);
rmSync(path.join(made, 'version'), { force: true }); // Electron's version, already in build-info.json

const out = path.join(OUT, name);
if (existsSync(out)) rmSync(out, { recursive: true, force: true });
renameSync(made, out);
rmSync(work, { recursive: true, force: true });
writeFileSync(path.join(OUT, `${name}.files.json`), `${JSON.stringify(filesOf(out), null, 1)}\n`);
console.log(`\n${out}`);
process.exit((await verify(name)) ? 0 : 1);
