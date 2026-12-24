// Runs the game in its desktop window from the source, without packaging. Usage: npm run desktop:dev
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { DESKTOP, STAGE, stage } from './common.mjs';

await stage();
const electron = createRequire(path.join(DESKTOP, 'package.json'))('electron');
spawn(electron, [STAGE, ...process.argv.slice(2)], { stdio: 'inherit' }).on('exit', (code) => process.exit(code ?? 0));
