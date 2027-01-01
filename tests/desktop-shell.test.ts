import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contentPolicy, mimeOf, resolveAsset } from '../desktop/src/assets';
import { Log } from '../desktop/src/log';
import { SaveFiles, SESSION_COPIES, type SaveIo } from '../desktop/src/saveFiles';
import { DEFAULT_WINDOW, readWindow, sizesFor, startBounds, type DisplayArea } from '../desktop/src/windowState';
import { defaultProfile, SaveStore } from '../src/save/save';

let dir = '';
beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), 'kzs-desktop-')); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

const MAIN = 'kaizzescape.profile';
const BAK = `${MAIN}.bak`;
const file = (key: string) => path.join(dir, `${key}.json`);
/** Plays one session: opens the folder as the shell does, then lets the game load and save. */
function session(echoes: number, now = new Date()): SaveStore {
  const files = new SaveFiles(dir);
  files.openSession(now);
  const store = new SaveStore(files);
  const p = store.load();
  p.echoes = echoes;
  expect(store.save(p)).toBe(true);
  return store;
}

describe('Desktop saves', () => {
  it('keeps the game\'s own save format, one file per key', () => {
    session(7);
    session(9);
    expect(readdirSync(dir).filter((f) => f.endsWith('.json')).sort()).toEqual([`${BAK}.json`, `${MAIN}.json`].sort());
    const again = new SaveStore(new SaveFiles(dir));
    expect(again.load().echoes).toBe(9);
    expect(again.lastLoadSource).toBe('main');
  });

  it('accepts only the keys the game uses, so a page can never write elsewhere', () => {
    const s = new SaveFiles(dir);
    for (const key of ['../x', 'other', 'kaizzescape.', 'kaizzescape.profile/../../x', 'kaizzescape.profile.exe', 'CON', '']) {
      expect(() => s.setItem(key, 'x'), key).toThrow();
      expect(() => s.getItem(key), key).toThrow();
    }
    expect(readdirSync(path.dirname(dir)).includes('x.json')).toBe(false);
  });

  it('a write that dies halfway leaves the old save whole', () => {
    session(5);
    const before = readFileSync(file(MAIN), 'utf8');
    const io: Partial<SaveIo> = { rename: () => { throw Object.assign(new Error('power cut'), { code: 'EIO' }); } };
    const broken = new SaveStore(new SaveFiles(dir, io));
    const p = broken.load();
    p.echoes = 6;
    expect(broken.save(p)).toBe(false);
    expect(broken.lastError).toContain('power cut');
    expect(readFileSync(file(MAIN), 'utf8')).toBe(before);
    expect(new SaveStore(new SaveFiles(dir)).load().echoes).toBe(5);
  });

  it('tries again while another program holds the file, and gives up with an error', () => {
    const pause = vi.fn();
    let locked = 3;
    const busy = Object.assign(new Error('locked'), { code: 'EPERM' });
    const s = new SaveFiles(dir, { pause, rename: (a, b) => { if (locked-- > 0) throw busy; writeFileSync(b, readFileSync(a)); rmSync(a); } });
    s.setItem(MAIN, 'hello');
    expect(s.getItem(MAIN)).toBe('hello');
    expect(pause).toHaveBeenCalledTimes(3);
    const never = new SaveFiles(dir, { pause, rename: () => { throw busy; } });
    expect(() => never.setItem(MAIN, 'x')).toThrow('locked');
    expect(s.getItem(MAIN)).toBe('hello');
    expect(existsSync(`${file(MAIN)}.tmp`)).toBe(false);
  });

  it('copies the save at each start, only when it changed, and keeps the last five', () => {
    const copies = () => readdirSync(path.join(dir, 'backups')).sort();
    for (let i = 0; i < 8; i++) session(i + 1, new Date(Date.UTC(2027, 0, i + 1)));
    expect(copies().length).toBe(SESSION_COPIES);
    const last = copies();
    new SaveFiles(dir).openSession(new Date(Date.UTC(2027, 1, 1)));
    new SaveFiles(dir).openSession(new Date(Date.UTC(2027, 1, 2)));
    expect(copies().filter((c) => !last.includes(c)).length).toBe(1); // the eighth save, copied once
  });

  it('comes back from a session copy when both saves are unreadable, and the damaged text is kept', () => {
    session(41, new Date(Date.UTC(2027, 0, 1)));
    session(42, new Date(Date.UTC(2027, 0, 2)));
    session(43, new Date(Date.UTC(2027, 0, 3))); // its copy at start holds 42
    writeFileSync(file(MAIN), '{"format":"kzs","ver');
    writeFileSync(file(BAK), '');
    const files = new SaveFiles(dir);
    expect(files.openSession(new Date(Date.UTC(2027, 0, 4)))).toBe('restored');
    const store = new SaveStore(files);
    expect(store.load().echoes).toBe(42);
    expect(store.lastLoadSource).toBe('backup');
    expect(files.getItem(`${MAIN}.damaged`)).toBe('{"format":"kzs","ver');
  });

  it('never brings back a save that was deleted on purpose, nor replaces a readable one', () => {
    session(1, new Date(Date.UTC(2027, 0, 1)));
    session(2, new Date(Date.UTC(2027, 0, 2)));
    rmSync(file(MAIN)); rmSync(file(BAK));
    expect(new SaveFiles(dir).openSession(new Date())).toBe('new');
    expect(new SaveStore(new SaveFiles(dir)).load().echoes).toBe(0);
    session(8);
    expect(new SaveFiles(dir).openSession(new Date())).toBe('ready');
  });

  it('a save from a newer version is whole: it is copied, not treated as damage', () => {
    session(3);
    const store = new SaveStore({ getItem: () => null, setItem: (k, v) => { if (k === MAIN) writeFileSync(file(MAIN), v.replace(/"version":\d+/, '"version":99')); }, removeItem: () => {} });
    store.save(defaultProfile());
    rmSync(file(BAK), { force: true });
    const files = new SaveFiles(dir);
    expect(files.openSession(new Date())).toBe('ready');
    const game = new SaveStore(files);
    game.load();
    expect(game.newerSaveKept).toBe(true);
  });

  it('a save the system will not let us read is not a new game', () => {
    mkdirSync(file(MAIN)); // reads fail, as with a file another program locked
    expect(new SaveFiles(dir).openSession(new Date())).toBe('held');
    rmSync(file(MAIN), { recursive: true });
    session(4);
    writeFileSync(path.join(dir, 'backups'), ''); // copies impossible: the save still opens
    expect(new SaveFiles(dir).openSession(new Date())).toBe('ready');
  });

  it('a folder that cannot be written is reported, not thrown at start', () => {
    writeFileSync(path.join(dir, 'file'), '');
    const files = new SaveFiles(path.join(dir, 'file', 'saves'));
    expect(files.openSession(new Date())).toBe('new');
    expect(new SaveStore(files).save(defaultProfile())).toBe(false);
  });
});

describe('Desktop files', () => {
  it('serves what is inside the game folder and nothing else', () => {
    const root = path.resolve('/game/web');
    const inside = (u: string) => resolveAsset(root, u);
    expect(inside('kaizz://game/')).toBe(path.join(root, 'index.html'));
    expect(inside('kaizz://game/models/kaizz.glb?v=2')).toBe(path.join(root, 'models', 'kaizz.glb'));
    expect(inside('kaizz://game/a%20b.png')).toBe(path.join(root, 'a b.png'));
    for (const bad of ['kaizz://other/index.html', 'kaizz://game/%2e%2e%2f%2e%2e%2fetc/passwd', 'kaizz://game/..%5c..%5csecret', 'kaizz://game/%00', 'kaizz://game/%E0%A4%A', 'kaizz://game/C:%5Cwindows', 'https://game/index.html', 'not a url']) expect(inside(bad), bad).toBeNull();
  });

  it('knows the type of every kind of file the game ships', () => {
    for (const ext of ['html', 'js', 'css', 'webp', 'png', 'jpg', 'glb', 'woff', 'woff2', 'txt', 'json', 'svg']) expect(mimeOf(`x.${ext}`), ext).not.toBe('application/octet-stream');
  });

  it('the page may run its own scripts only, and reach no other address', () => {
    const html = readFileSync('index.html', 'utf8');
    const csp = contentPolicy(html);
    const rule = (name: string) => csp.split('; ').find((r) => r.startsWith(`${name} `))!;
    expect(rule('script-src')).toMatch(/^script-src 'self' 'sha256-[^']+'$/); // the loading line's inline script
    expect(csp).toContain("default-src 'none'");
    expect(rule('connect-src')).toBe("connect-src 'self' blob:");
    expect(csp).not.toMatch(/https?:|unsafe-eval|\*/);
  });
});

describe('Desktop window', () => {
  const full: DisplayArea = { x: 0, y: 0, width: 1920, height: 1040, scale: 1 };

  it('starts in full screen, and reads back only sane values', () => {
    expect(readWindow(null)).toEqual(DEFAULT_WINDOW);
    expect(DEFAULT_WINDOW.fullscreen).toBe(true);
    expect(readWindow('{broken')).toEqual(DEFAULT_WINDOW);
    expect(readWindow('{"width":-4,"height":"x","fullscreen":1,"x":1e999}')).toEqual(DEFAULT_WINDOW);
    const w = { width: 1600, height: 900, x: 10, y: 20, fullscreen: false, maximized: true };
    expect(readWindow(JSON.stringify(w))).toEqual(w);
  });

  it('comes back where it was, unless that screen is gone or too small', () => {
    const at = { ...DEFAULT_WINDOW, width: 1280, height: 720, x: 100, y: 50 };
    expect(startBounds(at, [full])).toEqual({ width: 1280, height: 720, x: 100, y: 50 });
    expect(startBounds({ ...at, x: 5000 }, [full])).toEqual({ width: 1280, height: 720 });
    expect(startBounds({ ...at, width: 3840, height: 2160 }, [full])).toMatchObject({ width: 1920, height: 1040 });
  });

  it('offers window sizes in real pixels that fit the screen, with the present one', () => {
    const list = sizesFor(full, [1280, 720], [16, 39]);
    expect(list).toContainEqual([1280, 720]);
    expect(list).toContainEqual([1600, 900]);
    expect(list).not.toContainEqual([1920, 1080]); // the title bar would not fit
    // At 150 % the same screen has 1280 x 693 units, still 1920 x 1040 pixels.
    expect(sizesFor({ x: 0, y: 0, width: 1280, height: 693, scale: 1.5 }, [1600, 900], [16, 39])).toContainEqual([1600, 900]);
    expect(sizesFor(full, [1333, 777], [16, 39])).toContainEqual([1333, 777]);
    const widths = list.map((s) => s[0]);
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
  });
});

describe('Desktop log', () => {
  it('writes lines, starts a new file when the old one is big, and never throws', () => {
    const log = new Log(dir, 200);
    for (let i = 0; i < 12; i++) log.write(`line ${i}\nsecond`);
    const names = readdirSync(dir).filter((f) => f.endsWith('.log')).sort();
    expect(names).toEqual(['game.log', 'game.old.log']);
    expect(readFileSync(path.join(dir, 'game.log'), 'utf8')).toMatch(/Z line 11 \| second\n$/);
    for (let i = 0; i < 50; i++) log.write('again');
    expect(readFileSync(path.join(dir, 'game.log'), 'utf8').match(/again/g)!.length).toBeLessThanOrEqual(4);
    mkdirSync(path.join(dir, 'd'));
    writeFileSync(path.join(dir, 'd', 'f'), '');
    expect(() => new Log(path.join(dir, 'd', 'f', 'x')).write('lost')).not.toThrow();
  });
});

describe('what the shell takes from the game', () => {
  // Types count too: one `import type` from the save once pulled the whole game into the shell's build and broke it.
  it('is a handful of small files that need nothing else', () => {
    const seen = new Set<string>();
    const visit = (from: string): void => {
      for (const [, to] of readFileSync(from, 'utf8').matchAll(/from '(\.[^']+)'/g)) {
        const next = path.resolve(path.dirname(from), `${to}.ts`);
        if (!existsSync(next) || seen.has(next)) continue;
        seen.add(next);
        visit(next);
      }
    };
    for (const f of readdirSync('desktop/src')) if (f.endsWith('.ts')) visit(path.resolve('desktop/src', f));
    expect([...seen].filter((f) => f.includes(`${path.sep}src${path.sep}`) && !f.includes(`desktop${path.sep}src`)).map((f) => path.relative('.', f)).sort()).toEqual(['src/platform/desktop.ts', 'src/platform/pagePolicy.ts', 'src/save/envelope.ts']);
  });
});
