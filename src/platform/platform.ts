/**
 * Platform services boundary (Steam, other stores). Gameplay and UI talk only to this interface.
 *
 * The vertical slice ships the NullPlatform: achievements and stats live in the local profile and
 * nothing is sent anywhere. A Steamworks implementation (desktop wrapper + steamworks.js or the
 * native SDK) needs the project owner's App ID and partner credentials; it must not be faked.
 */
export interface PlatformServices {
  readonly name: string;
  /** True when a real storefront backend is connected. */
  readonly online: boolean;
  unlockAchievement(id: string): void;
  setStat(name: string, value: number): void;
  /** Rich presence / status line (no-op without a backend). */
  setPresence(text: string): void;
}

export class NullPlatform implements PlatformServices {
  readonly name = 'local';
  readonly online = false;
  /** Recorded for tests and the debug overlay; the profile remains the source of truth. */
  readonly unlocked: string[] = [];

  unlockAchievement(id: string): void {
    if (!this.unlocked.includes(id)) this.unlocked.push(id);
  }

  setStat(): void {
    // Stats are kept in the local profile.
  }

  setPresence(): void {
    // No storefront presence without a backend.
  }
}
