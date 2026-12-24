import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, screen, session, type IpcMainEvent, type Rectangle } from 'electron';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { WindowInfo } from '../../src/platform/desktop';
import { contentPolicy, mimeOf, resolveAsset, SCHEME, START_URL } from './assets';
import { Log } from './log';
import { SaveFiles } from './saveFiles';
import { shellText } from './text';
import { MIN_WINDOW, readWindow, sizesFor, startBounds, type DisplayArea, type Size, type WindowState } from './windowState';

/**
 * Desktop shell of KAIZZESCAPE: a window, the player's files and a way out. It holds no game rule. It opens no
 * network connection and needs neither Steam nor an account (docs/desktop/MIGRATION_PLAN.md).
 */
const WEB = path.join(__dirname, 'web');
/** Reopening after a crash is offered this many times, so a broken start cannot loop. */
const MAX_REOPENS = 2;
/** How long a closing window waits for the game to save. */
const CLOSE_WAIT_MS = 3000;

protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
// A laptop with two graphics cards should use the fast one.
app.commandLine.appendSwitch('force_high_performance_gpu');
// The finished game opens no debugging port, whatever the command line says.
if (app.isPackaged) for (const s of ['remote-debugging-port', 'remote-debugging-pipe', 'remote-debugging-address']) app.commandLine.removeSwitch(s);
app.setAppUserModelId('Kaizzescape.Game');

// Everything the player owns is under one folder of theirs, apart from the browser engine's own files.
const HOME = path.join(app.getPath('appData'), 'Kaizzescape');
app.setPath('userData', HOME);
app.setPath('sessionData', path.join(HOME, 'engine'));
app.setPath('crashDumps', path.join(HOME, 'engine', 'crashes'));
const WINDOW_FILE = path.join(HOME, 'window.json');
const log = new Log(path.join(HOME, 'logs'));
const saves = new SaveFiles(path.join(HOME, 'saves'));

let win: BrowserWindow | null = null;
let reopens = 0;
/** Bounds outside full screen, in display units. */
let windowed: WindowState = readWindow(null);

process.on('uncaughtException', (e) => { log.write(`shell error: ${e.stack ?? e.message}`); fail(e.message); });
process.on('unhandledRejection', (e) => log.write(`shell rejection: ${String(e)}`));

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win?.isMinimized()) win.restore(); win?.focus(); });
  app.on('window-all-closed', () => { log.write('closed'); app.quit(); });
  app.on('child-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') log.write(`${d.type} process gone: ${d.reason} (${d.exitCode})`); });
  // Whatever page might appear, it opens no window and goes nowhere.
  app.on('web-contents-created', (_e, contents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    contents.on('will-navigate', (e) => { if (app.isPackaged || !e.url.startsWith(`${SCHEME}://`)) e.preventDefault(); });
    contents.on('will-attach-webview', (e) => e.preventDefault());
  });
  void app.whenReady().then(start);
}

function start(): void {
  log.write(`start ${app.getVersion()} · ${process.platform} ${process.getSystemVersion()} · Electron ${process.versions.electron}`);
  Menu.setApplicationMenu(null); // no reload, zoom or developer shortcuts
  const text = shellText(app.getLocale());
  if (!existsSync(path.join(WEB, 'index.html'))) return fail(text.missing);
  while (saves.openSession(new Date()) === 'held') {
    log.write('save held by the system');
    if (dialog.showMessageBoxSync({ type: 'warning', title: 'KAIZZESCAPE', message: text.held, buttons: [text.retry, text.close], defaultId: 0, cancelId: 1, noLink: true }) !== 0) return app.quit();
  }
  serveGame();
  listen();
  open();
}

/** Tells the player and leaves. */
function fail(message: string): void {
  log.write(`fatal: ${message}`);
  const text = shellText(app.isReady() ? app.getLocale() : '');
  dialog.showErrorBox('KAIZZESCAPE', `${message === text.missing ? message : `${text.failed}\n${message}`}\n\n${text.log.replace('{file}', path.join(HOME, 'logs', 'game.log'))}`);
  app.exit(1);
}

function serveGame(): void {
  const policy = contentPolicy(readFileSync(path.join(WEB, 'index.html'), 'utf8'));
  protocol.handle(SCHEME, async (request) => {
    const file = resolveAsset(WEB, request.url);
    try {
      if (!file) throw new Error('outside the game');
      const body = await readFile(file);
      return new Response(new Uint8Array(body), { headers: { 'content-type': mimeOf(file), 'content-security-policy': policy, 'x-content-type-options': 'nosniff' } });
    } catch (e) {
      log.write(`file not served: ${request.url} (${(e as Error).message.slice(0, 120)})`);
      return new Response(null, { status: 404 });
    }
  });
  const s = session.defaultSession;
  // The game asks for nothing outside itself. Anything that does is stopped and written down.
  s.webRequest.onBeforeRequest((d, done) => {
    const local = /^(kaizz|blob|data):/.test(d.url) || (!app.isPackaged && d.url.startsWith('devtools:'));
    if (!local) log.write(`blocked: ${d.url.slice(0, 200)}`);
    done({ cancel: !local });
  });
  // Otherwise the engine downloads dictionaries at start.
  s.setSpellCheckerEnabled(false);
  s.setSpellCheckerLanguages([]);
  s.setPermissionRequestHandler((_w, _permission, done) => done(false));
  s.setPermissionCheckHandler(() => false);
}

const own = (e: IpcMainEvent): boolean => e.senderFrame?.url.startsWith(`${SCHEME}://`) ?? false;

function listen(): void {
  ipcMain.on('saves', (e, op: unknown, key: unknown, value: unknown) => {
    try {
      if (!own(e) || typeof key !== 'string') throw new Error('refused');
      let out: string | null = null;
      if (op === 'get') out = saves.getItem(key);
      else if (op === 'set' && typeof value === 'string') saves.setItem(key, value);
      else if (op === 'remove') saves.removeItem(key);
      else throw new Error('refused');
      e.returnValue = { value: out };
    } catch (x) {
      log.write(`save ${String(op)} failed: ${(x as Error).message}`);
      e.returnValue = { error: (x as NodeJS.ErrnoException).code ?? (x as Error).message };
    }
  });
  ipcMain.on('window:info', (e) => { e.returnValue = info(); });
  ipcMain.on('window:fullscreen', (e, on: unknown) => { if (own(e)) win?.setFullScreen(on === true); });
  ipcMain.on('window:size', (e, size: unknown) => { if (own(e) && typeof size === 'string') resize(size); });
  ipcMain.on('window:done', (e) => { if (own(e)) win?.destroy(); });
  ipcMain.on('quit', (e) => { if (own(e)) win?.close(); });
  ipcMain.on('log', (e, message: unknown) => { if (own(e)) log.write(`game: ${String(message)}`); });
}

function open(): void {
  windowed = readWindow(readText(WINDOW_FILE));
  const screens = [screen.getPrimaryDisplay(), ...screen.getAllDisplays()].map(area);
  const w = new BrowserWindow({
    ...startBounds(windowed, screens), useContentSize: true, minWidth: MIN_WINDOW.width, minHeight: MIN_WINDOW.height,
    title: 'KAIZZESCAPE', backgroundColor: '#07080f', show: false, fullscreen: windowed.fullscreen,
    webPreferences: {
      // The only window there is, so the page always runs in the engine's sandbox.
      preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false,
      spellcheck: false, devTools: !app.isPackaged, autoplayPolicy: 'no-user-gesture-required',
    },
  });
  win = w;
  if (windowed.maximized) w.maximize();
  w.once('ready-to-show', () => { w.show(); w.focus(); });
  w.on('page-title-updated', (e) => e.preventDefault());

  const contents = w.webContents;
  // A window loses the focus while it closes, too, and by then there may be no page to tell.
  const tell = (what: string) => { if (!w.isDestroyed() && !contents.isDestroyed() && !contents.isCrashed()) contents.send(what); };
  contents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && !input.isAutoRepeat && (input.key === 'F11' || (input.key === 'Enter' && input.alt))) {
      e.preventDefault();
      w.setFullScreen(!w.isFullScreen());
    }
  });
  contents.on('did-finish-load', () => void contents.setVisualZoomLevelLimits(1, 1));
  contents.on('did-fail-load', (_e, code, why, url, mainFrame) => { if (mainFrame && code !== -3) fail(`${why} (${url})`); });
  contents.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') void crashed(w, `${d.reason} (${d.exitCode})`); });
  w.on('blur', () => tell('window:blur'));
  w.on('unresponsive', () => log.write('not responding'));
  w.on('responsive', () => log.write('responding again'));

  let timer: NodeJS.Timeout | undefined;
  const changed = () => {
    remember(w);
    clearTimeout(timer);
    timer = setTimeout(() => { if (!w.isDestroyed()) { keepWindow(); tell('window:changed'); } }, 150);
  };
  for (const name of ['resized', 'moved', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen', 'resize'] as const) w.on(name as 'resize', changed);
  // The game settles and saves the run in progress before the window goes. One that does not answer is not waited for,
  // and closing a second time closes at once.
  let leaving = false;
  w.on('close', (e) => {
    remember(w);
    keepWindow();
    if (leaving || contents.isCrashed() || contents.isLoadingMainFrame()) return;
    leaving = true;
    e.preventDefault();
    tell('window:close');
    setTimeout(() => { if (!w.isDestroyed()) { log.write('closed without an answer from the game'); w.destroy(); } }, CLOSE_WAIT_MS);
  });
  w.on('closed', () => { clearTimeout(timer); win = null; });
  void w.loadURL(START_URL);
}

/** The page is gone, the window is not: offer to open it again. */
async function crashed(w: BrowserWindow, why: string): Promise<void> {
  log.write(`game process gone: ${why}`);
  const text = shellText(app.getLocale());
  const again = reopens++ < MAX_REOPENS;
  const { response } = await dialog.showMessageBox(w, {
    type: 'error', title: 'KAIZZESCAPE', message: text.crashed, detail: text.log.replace('{file}', path.join(HOME, 'logs', 'game.log')),
    buttons: again ? [text.reopen, text.close] : [text.close], defaultId: 0, cancelId: again ? 1 : 0, noLink: true,
  });
  if (again && response === 0) void w.loadURL(START_URL);
  else w.destroy();
}

// ---------------------------------------------------------------- the window
function area(d: Electron.Display): DisplayArea {
  return { ...d.workArea, scale: d.scaleFactor };
}

function remember(w: BrowserWindow): void {
  if (w.isDestroyed() || w.isMinimized()) return;
  windowed.fullscreen = w.isFullScreen();
  if (windowed.fullscreen) return;
  windowed.maximized = w.isMaximized();
  if (windowed.maximized) return;
  const size = w.getContentBounds();
  const at = w.getBounds();
  windowed = { ...windowed, width: size.width, height: size.height, x: at.x, y: at.y };
}

function keepWindow(): void {
  try {
    mkdirSync(HOME, { recursive: true });
    writeFileSync(WINDOW_FILE, JSON.stringify(windowed));
  } catch (e) {
    log.write(`window not kept: ${(e as Error).message}`);
  }
}

function geometry(w: BrowserWindow): { display: DisplayArea; now: Size; frame: Size } {
  const display = area(screen.getDisplayMatching(w.getBounds()));
  const inside: Rectangle = w.getContentBounds();
  const outside = w.getBounds();
  const px = (n: number) => Math.round(n * display.scale);
  return { display, now: [px(inside.width), px(inside.height)], frame: [outside.width - inside.width, outside.height - inside.height] };
}

function info(): WindowInfo {
  if (!win) return { fullscreen: false, size: '', sizes: [] };
  const { display, now, frame } = geometry(win);
  return { fullscreen: win.isFullScreen(), size: now.join('x'), sizes: sizesFor(display, now, frame).map((s) => s.join('x')) };
}

function resize(size: string): void {
  if (!win || win.isFullScreen()) return;
  const { display, now, frame } = geometry(win);
  const target = sizesFor(display, now, frame).find((s) => s.join('x') === size);
  if (!target) return;
  if (win.isMaximized()) win.unmaximize();
  win.setContentSize(Math.round(target[0] / display.scale), Math.round(target[1] / display.scale));
  win.center();
}

function readText(file: string): string | null {
  try { return readFileSync(file, 'utf8'); } catch { return null; }
}
