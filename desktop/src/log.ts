import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs';
import path from 'node:path';

/** What went wrong, in a small file on the player's own computer. Nothing is sent. Two files at most: the present and the last. */
export class Log {
  private readonly file: string;

  private last = '';
  private repeats = 0;

  constructor(private readonly dir: string, private readonly maxBytes = 256 * 1024) {
    this.file = path.join(dir, 'game.log');
  }

  write(message: string): void {
    // The same thing over and over says nothing new and would push the first lines out.
    this.repeats = message === this.last ? this.repeats + 1 : 0;
    this.last = message;
    if (this.repeats > 3) return;
    try {
      mkdirSync(this.dir, { recursive: true });
      let size = 0;
      try { size = statSync(this.file).size; } catch { /* first line ever */ }
      if (size > this.maxBytes) renameSync(this.file, path.join(this.dir, 'game.old.log'));
      appendFileSync(this.file, `${new Date().toISOString()} ${message.slice(0, 2000).replace(/\s*\n\s*/g, ' | ')}\n`);
    } catch { /* a log that cannot be written must not stop the game */ }
  }
}
