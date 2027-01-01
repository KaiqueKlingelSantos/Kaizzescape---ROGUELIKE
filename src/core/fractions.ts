/**
 * Tells V8 which numbers of a shape take fractions, before anything that reads it is optimized.
 *
 * A field born 0 is stored as an integer. Its first fraction changes the object's hidden shape, and every optimized function that
 * reads the object is thrown away; until they are built again, each fraction they compute is an object for the collector. A dozen
 * such fields, each turning at its own moment, kept the first half minute of a fight in that state. One discarded sample settles
 * them all at load time. No value in the game changes.
 */
export function declareFractions<T extends object>(make: () => T, fields: ReadonlyArray<keyof T>): void {
  const sample = make() as Record<keyof T, unknown>;
  for (const f of fields) sample[f] = 0.5;
}
