/**
 * The cast button as the game reads it: held down, or, with "Cast with a tap", on from one press to the next
 * (docs/specs/ACCESSIBILITY_OPTIONS.md). The answer is one object, written over at each reading.
 */
export class CastHold {
  private on = false;
  private readonly out = { held: false, pressed: false };

  read(down: boolean, pressed: boolean, tap: boolean): Readonly<{ held: boolean; pressed: boolean }> {
    const was = this.on;
    this.on = tap && (pressed ? !was : was);
    this.out.held = tap ? this.on : down;
    // The press that stops is not one more spell.
    this.out.pressed = pressed && !(tap && was);
    return this.out;
  }

  /** Whatever takes the hero out of the player's hands stops it. */
  release(): void {
    this.on = false;
  }
}
