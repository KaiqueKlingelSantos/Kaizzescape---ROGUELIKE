import { closeSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isWholeSave } from '../../src/save/envelope';
import type { KeyValueStore } from '../../src/save/save';

/** Copies of the save kept from the start of past sessions. */
export const SESSION_COPIES = 5;
const MAIN = 'kaizzescape.profile';
const BACKUP = `${MAIN}.bak`;
const DAMAGED = `${MAIN}.damaged`;
const KEYS: ReadonlySet<string> = new Set([MAIN, BACKUP, DAMAGED, `${MAIN}.newer`]);
/** Waits between tries while an antivirus or a sync program holds the file: about 0.6 s in all. */
const RETRY_MS = [10, 25, 50, 100, 200, 200];
const HELD = new Set(['EPERM', 'EACCES', 'EBUSY']);

export interface SaveIo {
  rename(from: string, to: string): void;
  pause(ms: number): void;
}

const NODE_IO: SaveIo = {
  rename: renameSync,
  pause: (ms) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); },
};

/**
 * The game's saves as files in the player's own folder, outside the installation, so an update or a reinstall never
 * touches them. The game keeps its format, versions and checks (`src/save/save.ts`); this class only stores text safely:
 * a new file is written whole, flushed to the disk and then takes the old one's name.
 */
export class SaveFiles implements KeyValueStore {
  private readonly io: SaveIo;
  /** Text already read or written this session: the game asks for the same save again before each write. */
  private readonly cache = new Map<string, string | null>();

  constructor(private readonly dir: string, io: Partial<SaveIo> = {}) {
    this.io = { ...NODE_IO, ...io };
  }

  getItem(key: string): string | null {
    const file = this.fileOf(key);
    if (!this.cache.has(key)) this.cache.set(key, read(file));
    return this.cache.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    const file = this.fileOf(key);
    mkdirSync(this.dir, { recursive: true });
    this.replace(file, value);
    this.cache.set(key, value);
  }

  removeItem(key: string): void {
    rmSync(this.fileOf(key), { force: true });
    this.cache.delete(key);
  }

  /**
   * Once per start, before the game reads anything. Copies the save as this session found it. If a save exists but
   * neither it nor its backup can be read, the newest session copy becomes the backup, which the game then loads.
   * `held`: the file is there and the system will not let it be read. The game must not start as if it were new.
   */
  openSession(now: Date): 'ready' | 'restored' | 'new' | 'held' {
    let main: string | null;
    let backup: string | null;
    try {
      main = this.getItem(MAIN);
      backup = this.getItem(BACKUP);
    } catch {
      return 'held';
    }
    const whole = isWholeSave(main) ? main : isWholeSave(backup) ? backup : null;
    if (whole) {
      try { this.keepCopy(whole, now); } catch { /* no room for a copy: the save itself is fine */ }
      return 'ready';
    }
    // Nothing at all: a new player, or one who deleted the save. An old copy must not come back uninvited.
    if (main === null && backup === null) return 'new';
    try {
      for (const copy of this.copies().reverse()) {
        const raw = read(copy);
        if (!isWholeSave(raw)) continue;
        this.setItem(DAMAGED, main || backup || '');
        this.setItem(BACKUP, raw);
        return 'restored';
      }
    } catch { /* nothing could be brought back: the game sets the damaged text aside itself */ }
    return 'new';
  }

  private fileOf(key: string): string {
    if (!KEYS.has(key)) throw new Error(`unknown save "${key.slice(0, 40)}"`);
    return path.join(this.dir, `${key}.json`);
  }

  private replace(file: string, value: string): void {
    const tmp = `${file}.tmp`;
    try {
      const fd = openSync(tmp, 'w');
      try {
        writeFileSync(fd, value);
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      for (let i = 0; ; i++) {
        try {
          this.io.rename(tmp, file);
          return;
        } catch (e) {
          if (i >= RETRY_MS.length || !HELD.has((e as NodeJS.ErrnoException).code ?? '')) throw e;
          this.io.pause(RETRY_MS[i]);
        }
      }
    } catch (e) {
      try { rmSync(tmp, { force: true }); } catch { /* the leftover is overwritten next time */ }
      throw e;
    }
  }

  private get copyDir(): string {
    return path.join(this.dir, 'backups');
  }

  /** Oldest first: the names are dates. */
  private copies(): string[] {
    try {
      return readdirSync(this.copyDir).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(this.copyDir, f));
    } catch {
      return [];
    }
  }

  private keepCopy(raw: string, now: Date): void {
    const list = this.copies();
    if (list.length && read(list[list.length - 1]) === raw) return;
    mkdirSync(this.copyDir, { recursive: true });
    const file = path.join(this.copyDir, `${now.toISOString().replace(/[:.]/g, '-')}.json`);
    this.replace(file, raw);
    if (!list.includes(file)) list.push(file);
    for (const old of list.slice(0, -SESSION_COPIES)) rmSync(old, { force: true });
  }
}

function read(file: string): string | null {
  try {
    return readFileSync(file, 'utf8');
  } catch (e) {
    // Not there is an answer; there but unreadable (a lock, a permission) must not look like a new player.
    if ((e as NodeJS.ErrnoException).code === 'ENOENT' || (e as NodeJS.ErrnoException).code === 'ENOTDIR') return null;
    throw e;
  }
}
