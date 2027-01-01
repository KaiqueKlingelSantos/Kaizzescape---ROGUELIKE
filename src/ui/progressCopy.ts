import type { CopyRefusal, Profile } from '../save/save';
import { h } from './dom';

/** The progress as a file in the player's hands (docs/specs/PROGRESS_COPY_AND_PAGE_SAFETY.md). */
export interface ProgressCopy {
  /** Hands the file out; false when there is nothing saved yet. Null where the saves already are files. */
  readonly save: (() => boolean) | null;
  read(text: string): { profile: Profile } | { refused: CopyRefusal };
  bring(from: Profile): void;
}

export function downloadText(text: string, name: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h('a', { href: url, download: name }).click();
  // The browser reads the address after this turn.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Asks for a file and hands over its text. A player who gives up is not answered. */
export function pickText(onText: (text: string) => void): void {
  const input = h('input', { type: 'file', accept: '.json,application/json' }) as HTMLInputElement;
  input.addEventListener('change', () => { void input.files?.[0]?.text().then(onText); });
  input.click();
}
