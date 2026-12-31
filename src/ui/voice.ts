import { VOICE_TIME, type Line } from '../data/voices';
import { h } from './dom';
import { language } from './i18n';

/** When a line shows and for how long, kept apart from the DOM so tests can drive it. A new line replaces the last. */
export class VoiceClock {
  private wait = 0;
  private left = 0;
  private text = '';

  say(text: string, wait = 0): void {
    this.text = text;
    this.wait = wait;
    this.left = VOICE_TIME.least + text.length / VOICE_TIME.lettersPerSecond;
  }

  hush(): void {
    this.left = 0;
  }

  /** What is being said after `dt` more seconds; null while nothing is. */
  update(dt: number): string | null {
    if (this.wait > 0) { this.wait -= dt; return null; }
    if (this.left <= 0) return null;
    this.left -= dt;
    return this.left > 0 ? this.text : null;
  }
}

/** A boss's words over the fight (docs/quality-audit/VOZES.md): they stop nothing and leave by themselves. */
export class VoiceLine {
  readonly root = h('div', { class: 'voice', role: 'status' });
  private readonly clock = new VoiceClock();
  private shown: string | null = null;

  say(line: Line | null, wait = 0): void {
    if (line) this.clock.say(spoken(line), wait);
  }

  hush(): void {
    this.clock.hush();
    this.update(0);
  }

  update(dt: number): void {
    const now = this.clock.update(dt);
    if (now === this.shown) return;
    this.shown = now;
    if (now !== null) this.root.textContent = now;
    this.root.classList.toggle('visible', now !== null);
  }
}

/** The line in the player's language, in the marks that say somebody is speaking. */
export const spoken = (line: Line): string => `“${line[language() === 'pt' ? 1 : 0]}”`;
