import type { InputManager } from '../input/input';
import type { Profile } from '../save/save';
import type { ScreenStack, UiSound } from './dom';

/** Services the UI screens need from the application (implemented by the composition root). */
export interface UiContext {
  readonly profile: Profile;
  readonly input: InputManager;
  readonly stack: ScreenStack;
  readonly sound: UiSound;
  readonly version: string;
  /** Persists the profile (settings, unlocks). */
  saveProfile(): void;
  /** Re-applies profile.settings to renderer, audio, input, language and UI scale. */
  applySettings(): void;
  startRun(characterId: string): void;
  goToMenu(): void;
  openSettings(): void;
  openSanctum(tab?: 'constellation' | 'collection' | 'achievements' | 'history'): void;
  openCharacterSelect(): void;
  resetProgress(): void;
  /** Desktop builds only (browser tabs cannot close themselves). */
  readonly quit: (() => void) | null;
}
