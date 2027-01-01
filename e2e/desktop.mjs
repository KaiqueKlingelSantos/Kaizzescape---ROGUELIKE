// The desktop shell with the real game inside, on Linux under a private X display. It proves the shell, not Windows:
// nothing here replaces playing the package on a Windows PC (docs/desktop/TEST_REPORT.md).
// Usage: npm run desktop:build -- --platform linux && node e2e/desktop.mjs [--only shell|saves|worlds|package] [--out folder]
// `shell`, `saves` and `worlds` drive the unpackaged app through the debugging port, which the package refuses;
// `package` drives the finished package with keys and pictures only. ELECTRON_BIN: an Electron binary other than desktop/'s own.
// Needs Playwright, xvfb-run, openbox, xdotool, xterm and ImageMagick.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const self = fileURLToPath(import.meta.url);
if (!process.env.KZS_PRIVATE_DISPLAY) { // its own screen, so parts can run side by side and nobody's windows are touched
  const inner = 'openbox >/dev/null 2>&1 & sleep 1; "$@"; code=$?; kill %1 2>/dev/null; exit $code';
  process.exit(spawnSync('xvfb-run', ['-a', '-s', '-screen 0 1920x1080x24', 'sh', '-c', inner, 'sh', process.execPath, self, ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, KZS_PRIVATE_DISPLAY: '1' } }).status ?? 1);
}

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const ROOT = path.resolve(path.dirname(self), '..');
const OUT = path.resolve(arg('out', path.join(ROOT, 'e2e', 'artifacts', 'desktop')));
mkdirSync(OUT, { recursive: true });
const only = arg('only', '');
const runs = (part) => !only || only === part;
const STAGE = path.join(ROOT, 'desktop', '.stage');
const PACKAGE = path.join(ROOT, 'dist-desktop', 'linux-x64', 'Kaizzescape');
const GL = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0, failed = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== '' ? ` — ${detail}` : ''}`); ok ? passed++ : failed++; };
const until = async (f, ms = 20000) => { const end = Date.now() + ms; for (;;) { let v = false; try { v = await f(); } catch { /* not yet */ } if (v || Date.now() > end) return v; await sleep(150); } };
const x = (...a) => execFileSync('xdotool', a, { encoding: 'utf8' }).trim();
const activate = () => until(() => { x('search', '--onlyvisible', '--name', '^KAIZZESCAPE$', 'windowactivate', '--sync'); return true; }, 5000);
const press = async (key) => { await activate(); x('key', key); };
const homes = [];
const newHome = () => { const d = mkdtempSync(path.join(tmpdir(), 'kzs-home-')); homes.push(d); return d; };
const data = (home, ...p) => path.join(home, 'Kaizzescape', ...p);
const logOf = (home) => { try { return readFileSync(data(home, 'logs', 'game.log'), 'utf8'); } catch { return ''; } };
const profileOf = (home) => JSON.parse(readFileSync(data(home, 'saves', 'kaizzescape.profile.json'), 'utf8')).data;
const children = [];

function launch(home, bin, args) {
  const env = { ...process.env, XDG_CONFIG_HOME: home, LANG: 'en_US.UTF-8', LANGUAGE: 'en' };
  for (const k of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy']) delete env[k];
  const p = spawn(bin, args, { env, stdio: 'ignore' });
  children.push(p);
  return { p, home, exit: new Promise((r) => p.on('exit', (code, signal) => r(signal ?? code))) };
}
const ended = (a, ms = 20000) => Promise.race([a.exit, sleep(ms).then(() => 'still running')]);

/** A port nobody uses, so parts can run side by side. */
const freePort = () => new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
/** A window of 1024 x 576, unless the person already has one: a small picture keeps software drawing quick. */
const small = (home) => { if (!existsSync(data(home, 'window.json'))) { mkdirSync(data(home), { recursive: true }); writeFileSync(data(home, 'window.json'), '{"fullscreen":false,"width":1024,"height":576}'); } };
async function open(home, windowed = true) {
  if (windowed) small(home);
  const bin = process.env.ELECTRON_BIN ?? createRequire(path.join(ROOT, 'desktop', 'package.json'))('electron');
  const port = await freePort();
  const a = launch(home, bin, [STAGE, ...GL, `--remote-debugging-port=${port}`]);
  const browser = await until(() => chromium.connectOverCDP(`http://127.0.0.1:${port}`), 30000);
  a.browser = browser;
  a.port = port;
  a.page = await until(() => browser.contexts()[0].pages().find((q) => q.url().startsWith('kaizz://')));
  a.errors = [];
  a.page.on('console', (m) => { if (m.type() === 'error') a.errors.push(m.text()); });
  a.page.on('pageerror', (e) => a.errors.push(e.message));
  await a.page.waitForSelector('#btn-new-run', { state: 'attached', timeout: 60000 });
  await a.page.waitForFunction(() => !document.getElementById('loading'));
  // A player without a save answers the photosensitivity warning first.
  a.warned = await a.page.locator('.warning-screen').count() === 1;
  if (a.warned) await a.page.click('#btn-warning-continue');
  // Then the opening, once per player (docs/opening).
  a.opened = await a.page.waitForSelector('.opening', { timeout: a.warned ? 15000 : 1500 }).then(() => true, () => false);
  if (a.opened) { await a.page.keyboard.press('Escape'); await a.page.waitForFunction(() => !document.querySelector('.opening') && document.activeElement?.closest('.menu-screen'), null, { timeout: 60000 }); }
  return a;
}
/** The unpackaged shell lets the test go to its own debug address; the package goes nowhere (`package` checks it). */
async function debug(a, query = '') {
  await a.page.goto(`kaizz://game/index.html?debug=1&seed=8919${query}`);
  await a.page.waitForFunction(() => !!window.__kzs);
}
const state = (a) => a.page.evaluate(() => window.__kzs.state());
const picture = (a, name) => a.page.screenshot({ path: path.join(OUT, `${name}.png`) });
const inside = (a) => a.page.evaluate(() => `${innerWidth}x${innerHeight}`);

// ---------------------------------------------------------------- window, keys, focus, isolation, crash
async function shell() {
  const home = newHome();
  let a = await open(home, false);
  check('the first start fills the screen', (await inside(a)) === '1920x1080', await inside(a));
  check('a new player answers the photosensitivity warning first', a.warned);
  check('then sees the opening, over the whole screen, and leaves it with Esc', a.opened);
  check('the menu can close the game', await a.page.locator('.menu-item', { hasText: 'Quit' }).count() === 1);
  await sleep(800);
  await picture(a, 'menu');

  await a.page.locator('.menu-item', { hasText: 'Credits' }).click();
  await a.page.locator('.credits-tab', { hasText: 'Electron' }).click();
  check('the credits name the desktop engine and say where its licenses are', /LICENSES\.chromium\.html/.test(await a.page.locator('#credits-page').textContent()));
  await sleep(400);
  await picture(a, 'credits');
  await a.page.keyboard.press('Escape');
  await sleep(400);

  const page = await a.page.evaluate(async () => ({
    node: typeof window.require + typeof window.process + typeof window.module, bridge: Object.keys(window.kzsDesktop).sort().join(),
    outside: await fetch('https://example.com').then(() => 'reached', () => 'stopped'), file: await fetch('file:///etc/hostname').then(() => 'reached', () => 'stopped'),
    beyond: await fetch('kaizz://game/%2e%2e%2fmain.cjs').then((r) => r.status, () => 'stopped'), code: (() => { try { return (0, eval)('1'); } catch { return 'stopped'; } })(),
    popup: window.open('https://example.com') === null,
  }));
  check('the page has no access to the system', page.node === 'undefined'.repeat(3) && page.bridge === 'log,quit,saves,window', page.bridge);
  check('it reaches no address, no file outside the game and opens no window', page.outside === 'stopped' && page.file === 'stopped' && page.beyond !== 200 && page.popup, JSON.stringify(page));
  check('a text cannot become code', page.code === 'stopped');
  const key = await a.page.evaluate(() => { try { window.kzsDesktop.saves.setItem('../escape', 'x'); return 'written'; } catch (e) { return e.message; } });
  check('the page can write its saves and nothing else', key !== 'written' && !existsSync(data(home, 'escape.json')), key);

  await press('F11');
  check('F11 leaves full screen', !!(await until(async () => (await inside(a)) !== '1920x1080')), await inside(a));
  await a.page.locator('.menu-item', { hasText: 'Settings' }).click();
  await a.page.locator('.tab', { hasText: 'Video' }).click();
  const row = () => a.page.locator('.setting', { hasText: 'Window size' }).locator('.value').textContent();
  const first = await row();
  await a.page.click('#set-windowSize-next');
  const next = await until(async () => { const v = await row(); return v !== first && v; });
  check('Settings changes the window size, and the picture follows', !!next && next.replace(' × ', 'x') === (await inside(a)), `${first} to ${next}`);
  await picture(a, 'settings');
  check('the picture is drawn at the window\'s size', await a.page.evaluate(() => { const c = document.getElementById('game'); return Math.abs(c.clientWidth - innerWidth) < 2 && c.width >= innerWidth * 0.5; }));
  await press('alt+Return');
  check('Alt+Enter fills the screen, and an open Settings page notices', !!(await until(async () => (await inside(a)) === '1920x1080' && (await a.page.locator('#set-fullscreen').getAttribute('aria-pressed')) === 'true' && (await a.page.locator('#set-windowSize-next').count()) === 0)));
  await a.page.click('#set-fullscreen');
  check('the same switch leaves it', !!(await until(async () => (await inside(a)) !== '1920x1080')));
  const last = await inside(a);

  const second = launch(home, a.p.spawnfile, a.p.spawnargs.slice(1, -1));
  check('a second start goes back to the open game', (await ended(second)) === 0 && a.p.exitCode === null);

  await debug(a);
  await a.page.evaluate(() => window.__kzs.startRun('char.kaizz'));
  await until(async () => (await state(a)).state === 'run');
  await a.page.waitForTimeout(500);
  const other = spawn('xterm', [], { stdio: 'ignore' }); // another window takes the focus, as alt-tab does
  const paused = await until(() => a.page.evaluate(() => /Paused/.test(document.querySelector('.panel')?.textContent ?? '')));
  check('a run pauses when the player goes to another window', !!paused);
  other.kill();
  await sleep(300);

  // The game's process dies: the shell offers to open it again, and the save is as it was.
  const renderers = execFileSync('ps', ['-eo', 'pid,args'], { encoding: 'utf8' }).split('\n').filter((l) => l.includes('--type=renderer') && l.includes(home));
  check('the game runs in its own process', renderers.length === 1);
  process.kill(Number(renderers[0].trim().split(/\s+/)[0]), 'SIGKILL');
  check('a crash is written in the log', !!(await until(() => /game process gone/.test(logOf(home)))));
  await sleep(1500);
  execFileSync('import', ['-window', 'root', '-resize', '50%', path.join(OUT, 'crash.png')]);
  const box = x('search', '--onlyvisible', '--name', '^KAIZZESCAPE$').split('\n').at(-1); // the message is the newest window
  x('windowactivate', '--sync', box, 'key', 'Return');
  // A page that died stays dead for the old connection, so look through a new one.
  const back = await until(async () => {
    const fresh = await chromium.connectOverCDP(`http://127.0.0.1:${a.port}`, { timeout: 5000 });
    const q = fresh.contexts()[0].pages().find((g) => g.url().startsWith('kaizz://') && !g.url().includes('debug'));
    return q && (await q.locator('#btn-new-run').count()) === 1 && q;
  }, 30000);
  check('Reopen brings the menu back', !!back);
  if (back) await back.locator('.menu-item', { hasText: 'Quit' }).click();
  check('Quit closes the game', (await ended(a)) === 0);

  a = await open(home);
  check('the next start goes straight to the menu', !a.warned);
  check('the window comes back as it was', (await inside(a)) === last, `${last}`);
  await press('alt+F4');
  check('Alt+F4 closes it', (await ended(a)) === 0);
  check('no page errors', a.errors.length === 0, a.errors.slice(0, 2).join(' | '));
}

// ---------------------------------------------------------------- saves
async function saves() {
  const home = newHome();
  let a = await open(home);
  await debug(a);
  await a.page.evaluate(() => { window.__kzs.patchProfile({ echoes: 321 }); return window.__kzs.startRun('char.kaizz'); });
  await until(async () => (await state(a)).state === 'run');
  await a.page.waitForTimeout(600);
  await press('alt+F4');
  const end = await ended(a);
  check('closing the window in the middle of a run ends the process', end === 0, end === 0 ? '' : `${end} · ${logOf(home).trim().split('\n').at(-1)}`);
  const one = profileOf(home);
  // Since UX-2 a journey left in the middle stays open, unpaid: the menu offers to continue it (the browser's half is in recover.mjs).
  check('that journey stays open in the player\'s folder, unpaid', !!one.openRun?.start && one.runs === 0 && one.echoes === 321, `open ${!!one.openRun}, ${one.runs} run, ${one.echoes} Echoes`);

  a = await open(home);
  await debug(a);
  check('the next start offers to continue it', (await a.page.locator('#btn-continue').count()) === 1);
  check('the next start finds it', (await a.page.evaluate(() => window.__kzs.profile().echoes)) === one.echoes);
  check('and keeps a copy of how it was', readdirSync(data(home, 'saves', 'backups')).length === 1);
  a.p.kill('SIGKILL');
  await ended(a);
  check('killing the program loses nothing saved', profileOf(home).echoes === one.echoes);

  for (const f of ['kaizzescape.profile.json', 'kaizzescape.profile.bak.json']) writeFileSync(data(home, 'saves', f), '{"format":"kzs","da');
  rmSync(data(home, 'engine'), { recursive: true, force: true }); // the killed program's lock
  a = await open(home);
  check('with both saves damaged, the copy from the last session comes back', /Loaded|backup/i.test(await a.page.locator('.toast').first().textContent().catch(() => '')) || existsSync(data(home, 'saves', 'kaizzescape.profile.damaged.json')));
  await debug(a);
  check('with the same progress', (await a.page.evaluate(() => window.__kzs.profile().echoes)) === one.echoes);
  await press('alt+F4');
  await ended(a);
  check('the saves use only the player\'s folder', !existsSync(path.join(STAGE, 'saves')) && readdirSync(data(home)).sort().join() === 'engine,logs,saves,window.json', readdirSync(data(home)).join());
  check('no page errors', a.errors.length === 0, a.errors.slice(0, 2).join(' | '));

  // The save of one computer, which is a file here, brought into another (docs/specs/PROGRESS_COPY_AND_PAGE_SAFETY.md).
  const other = newHome();
  a = await open(other);
  await a.page.locator('.menu-item', { hasText: /^(Settings|Configurações)/ }).click();
  await a.page.click('.tabs .tab:nth-child(2)');
  check('here the saves are files already, so the game offers only to bring one', await a.page.locator('#set-copyUse').count() === 1 && await a.page.locator('#set-copySave').count() === 0);
  const [chooser] = await Promise.all([a.page.waitForEvent('filechooser'), a.page.click('#set-copyUse')]);
  await chooser.setFiles(data(home, 'saves', 'kaizzescape.profile.json'));
  await a.page.locator('.modal .btn', { hasText: /^(Use a copy|Usar cópia)$/ }).click();
  check('a save from another computer comes in', !!(await until(() => profileOf(other).echoes === one.echoes)), `${profileOf(other).echoes} Echoes`);
  await a.page.waitForTimeout(1500);
  await press('alt+F4');
  await ended(a);
  check('and stays after the game closes', profileOf(other).echoes === one.echoes);
}

// ---------------------------------------------------------------- the game itself
async function worlds() {
  const home = newHome();
  const a = await open(home);
  await debug(a);
  await a.page.evaluate(() => window.__kzs.startHearth('char.kaizz'));
  check('the Hearth, with the authored hero', !!(await until(async () => { const s = await state(a); return s.hub && s.heroModel === 'authored'; }, 40000)), (await state(a)).heroModel);
  await a.page.waitForTimeout(800);
  await picture(a, 'hearth');
  for (const b of ['forgotten_forest', 'abyssal_catacombs', 'crimson_citadel', 'arcane_ruins', 'void_dimension', 'prison_heart']) {
    await debug(a, `&floors=1&biome=biome.${b}`);
    await a.page.evaluate(() => window.__kzs.startRun('char.kaizz'));
    const on = await until(async () => { const s = await state(a); return s.state === 'run' && !s.hub && s.biome === `biome.${b}` && s.heroModel === 'authored'; }, 40000);
    await a.page.waitForTimeout(500);
    await picture(a, b);
    check(b, !!on);
  }
  await press('alt+F4');
  await ended(a);
  const missing = logOf(home).split('\n').filter((l) => /not served|blocked|error/.test(l));
  check('every file was found, nothing tried to reach the network', missing.length === 0, missing.slice(0, 2).join(' | '));
  check('no page errors', a.errors.length === 0, a.errors.slice(0, 2).join(' | '));
}

// ---------------------------------------------------------------- the finished package, by hand as it were
async function finished() {
  if (!existsSync(PACKAGE)) { check('the Linux package exists (npm run desktop:build -- --platform linux)', false); return; }
  const home = newHome();
  small(home);
  const [debugPort, inspectPort] = [await freePort(), await freePort()];
  const a = launch(home, PACKAGE, [...GL, `--remote-debugging-port=${debugPort}`, `--inspect=${inspectPort}`]);
  check('it opens a window', !!(await until(() => x('search', '--onlyvisible', '--name', '^KAIZZESCAPE$'), 30000)));
  const shot = (name) => execFileSync('import', ['-window', 'root', path.join(OUT, `${name}.png`)]);
  const colors = (name) => Number(execFileSync('identify', ['-format', '%k', path.join(OUT, `${name}.png`)], { encoding: 'utf8' }));
  const drawn = (name) => until(() => { shot(name); return colors(name) > 5000; }, 30000);
  // The warning comes first. Below the window's center it has text and a pale button, where the loading screen has nothing;
  // it is flat, unlike the menu; and it is mostly dark, unlike the window before its first picture.
  let blank = 0;
  const warning = () => {
    const center = execFileSync('xdotool', ['getwindowgeometry', '--shell', x('search', '--onlyvisible', '--name', '^KAIZZESCAPE$').split('\n').at(-1)], { encoding: 'utf8' });
    const at = (k) => Number(center.match(new RegExp(`${k}=(-?\\d+)`))[1]);
    const crop = `600x110+${at('X') + at('WIDTH') / 2 - 300}+${at('Y') + at('HEIGHT') / 2 + 80}`;
    shot('package-warning');
    const lit = Number(execFileSync('convert', [path.join(OUT, 'package-warning.png'), '-crop', crop, '-colorspace', 'Gray', '-threshold', '50%', '-format', '%[fx:mean]', 'info:'], { encoding: 'utf8' }));
    if (lit > 0.9) blank++;
    return lit > 0.02 && lit < 0.5 && colors('package-warning') < 5000;
  };
  check('the photosensitivity warning comes first', !!(await until(warning, 30000)), `pictures of a still blank window before it: ${blank}`);
  await sleep(700);
  await activate();
  x('keydown', 'Return'); await sleep(250); x('keyup', 'Return');
  check('the menu is drawn', await drawn('package-menu'), `${colors('package-menu')} colors`);
  const answers = async (p) => { try { return (await fetch(`http://127.0.0.1:${p}/json/version`, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
  check('the debugging doors are shut', !(await answers(debugPort)) && !(await answers(inspectPort)));
  await press('ctrl+shift+i'); await press('ctrl+r'); await press('F12');
  await sleep(1000);
  // The menu's dark cloth covers this part of the window; the Hearth has lit ground there.
  const light = (name) => Number(execFileSync('convert', [path.join(OUT, `${name}.png`), '-crop', '90x90+710+480', '-colorspace', 'Gray', '-format', '%[fx:mean]', 'info:'], { encoding: 'utf8' }));
  const before = light('package-menu');
  await activate();
  x('keydown', 'Return'); await sleep(250); x('keyup', 'Return');
  const there = await until(() => { shot('package-hearth'); return light('package-hearth') > before + 0.08; }, 30000);
  check('Play leaves the menu for the Hearth', !!there, `brightness ${before.toFixed(2)} to ${light('package-hearth').toFixed(2)}`);
  await press('alt+F4');
  check('it closes cleanly', (await ended(a)) === 0);
  check('it kept its files with the player, not beside the program', existsSync(data(home, 'logs', 'game.log')) && existsSync(data(home, 'window.json')) && !existsSync(path.join(path.dirname(PACKAGE), 'saves')));
  const strange = logOf(home).split('\n').filter((l) => /not served|blocked|error|gone/.test(l));
  check('nothing strange in its log', strange.length === 0, strange.slice(0, 2).join(' | '));
}

try {
  if (runs('shell')) await shell();
  if (runs('saves')) await saves();
  if (runs('worlds')) await worlds();
  if (runs('package')) await finished();
} catch (e) {
  check('the check itself ran to the end', false, e.stack?.split('\n').slice(0, 3).join(' '));
}
for (const p of children) if (p.exitCode === null) p.kill('SIGKILL');
await sleep(300);
for (const h of homes) rmSync(h, { recursive: true, force: true });
console.log(`\n${passed}/${passed + failed} checks passed. Pictures: ${OUT}`);
process.exit(failed ? 1 : 0);
