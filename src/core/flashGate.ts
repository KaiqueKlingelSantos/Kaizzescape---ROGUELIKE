/**
 * Keeps a bright signal that repeats under the three flashes a second of WCAG 2.3.1. Each time it lights, the next light has
 * to wait. What asks meanwhile is not lost for the player: the blow has its sound, its number and the health bar.
 */
export class FlashGate {
  /** Less than the 0.5 s a wounded hero cannot be hurt again, so every blow still lights. Poison and fire ask more often. */
  static readonly REST = 0.4;
  private next = -Infinity;

  open(now: number): boolean {
    if (now < this.next) return false;
    this.next = now + FlashGate.REST;
    return true;
  }

  reset(): void { this.next = -Infinity; }
}
