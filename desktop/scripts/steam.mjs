// Prepares the SteamPipe script for a verified Windows package. It uploads nothing and knows no account.
// Usage: STEAM_APP_ID=<app id> STEAM_DEPOT_ID=<depot id> npm run desktop:steam
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DESKTOP, json, OUT } from './common.mjs';
import { verify } from './verify.mjs';

const app = process.env.STEAM_APP_ID ?? '';
const depot = process.env.STEAM_DEPOT_ID ?? '';
const stop = (why) => { console.error(why); process.exit(1); };
if (![app, depot].every((id) => /^[1-9]\d{2,9}$/.test(id))) stop('Set STEAM_APP_ID and STEAM_DEPOT_ID with the numbers from the project owner\'s Steamworks page. They are not invented here.');
if (app === '480') stop('480 is Valve\'s example application, not this game.');
if (!(await verify('win-x64'))) stop('The package did not pass. Build it again: npm run desktop:build');
const info = json(path.join(OUT, 'win-x64', 'build-info.json'));
if (info.uncommittedChanges) stop('This package was built with uncommitted changes, so nobody could rebuild it. Commit, then build again.');

const dir = path.join(OUT, 'steam');
mkdirSync(path.join(dir, 'output'), { recursive: true });
const values = { APP_ID: app, DEPOT_ID: depot, DESCRIPTION: `${info.version} ${info.commit.slice(0, 10)}`, CONTENT_ROOT: '../win-x64', BUILD_OUTPUT: './output' };
const text = readFileSync(path.join(DESKTOP, 'steam', 'app_build.template.vdf'), 'utf8').replace(/^\/\/.*\n/gm, '').replace(/\{([A-Z_]+)\}/g, (_m, k) => values[k]);
const file = path.join(dir, `app_build_${app}.vdf`);
writeFileSync(file, text);
console.log(`\n${file}\nNothing was sent. Check the field names in Valve's page first: docs/desktop/STEAM_PUBLISHING.md`);
