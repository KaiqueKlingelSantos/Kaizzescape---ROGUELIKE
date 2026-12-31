/**
 * What the game and the desktop shell share about saves. Alone in this file, with no imports, so the shell can tell a whole
 * save from a damaged one without the rest of the game.
 */
/** Where saves are kept. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The wrapper of every save on disk. */
export interface Envelope {
  format: 'kzs';
  version: number;
  savedAt: string;
  checksum: string;
  data: unknown;
}

/** FNV-1a 32-bit over the serialized data (detects truncation and accidental edits). */
export function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** A complete save of any version, older or newer than this game. */
export function isWholeSave(raw: string | null): raw is string {
  if (!raw) return false;
  try {
    const env = JSON.parse(raw) as Envelope;
    return env.format === 'kzs' && typeof env.version === 'number' && checksum(JSON.stringify(env.data)) === env.checksum;
  } catch {
    return false;
  }
}
