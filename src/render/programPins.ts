/**
 * Keeps every compiled shader program for the session. three.js counts a program's materials and deletes it with the
 * last one, so floors that share few programs would compile theirs again on every visit; a pin is one more use that
 * nobody releases. Bounded: programs differ only by material kind, light count and preset (about 60 per preset).
 */
export class ProgramPins {
  private readonly pinned = new Set<object>();

  /** Pins the programs not seen before (`renderer.info.programs`). */
  keep(programs: ReadonlyArray<{ usedTimes: number }> | null): void {
    for (const p of programs ?? []) {
      if (this.pinned.has(p)) continue;
      this.pinned.add(p);
      p.usedTimes++;
    }
  }

  get count(): number {
    return this.pinned.size;
  }
}
