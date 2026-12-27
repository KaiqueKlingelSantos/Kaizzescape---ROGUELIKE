/**
 * What people left along the way (docs/world-interaction/NARRATIVE_DISCOVERIES.md): five per world, written into the
 * world's chapter of the Chronicles. Nothing here pays, costs or changes a run. Words: `narrative/chapters/*`.
 */
export type TraceKind =
  | 'message' // writing that shows only to who comes near
  | 'record' // a book, a list, a slip
  | 'keepsake' // a hero's
  | 'echo' // someone who tried to leave; takes one of two answers
  | 'chamber'; // in the room before the boss

export interface TraceDef {
  id: string;
  biome: string;
  kind: TraceKind;
  /** Whose it is: found by that hero, it has one more line. */
  hero?: string;
  /** `echo` only: what one can answer. */
  answers?: readonly [string, string];
}

const FOREST = 'biome.forgotten_forest', CRYPT = 'biome.abyssal_catacombs', CITADEL = 'biome.crimson_citadel', RUINS = 'biome.arcane_ruins', VOID = 'biome.void_dimension';

export const TRACES: readonly TraceDef[] = [
  { id: 'trace.forest.tally', biome: FOREST, kind: 'message' },
  { id: 'trace.forest.ledger', biome: FOREST, kind: 'record' },
  { id: 'trace.forest.lamp', biome: FOREST, kind: 'keepsake', hero: 'char.orin' },
  { id: 'trace.forest.echo', biome: FOREST, kind: 'echo', answers: ['way', 'knot'] },
  { id: 'trace.forest.chips', biome: FOREST, kind: 'chamber' },
  { id: 'trace.crypt.step', biome: CRYPT, kind: 'message' },
  { id: 'trace.crypt.metal', biome: CRYPT, kind: 'record' },
  { id: 'trace.crypt.register', biome: CRYPT, kind: 'keepsake', hero: 'char.brann' },
  { id: 'trace.crypt.echo', biome: CRYPT, kind: 'echo', answers: ['note', 'song'] },
  { id: 'trace.crypt.rope', biome: CRYPT, kind: 'chamber' },
  { id: 'trace.citadel.names', biome: CITADEL, kind: 'message' },
  { id: 'trace.citadel.lots', biome: CITADEL, kind: 'record' },
  { id: 'trace.citadel.bowl', biome: CITADEL, kind: 'keepsake', hero: 'char.vessa' },
  { id: 'trace.citadel.echo', biome: CITADEL, kind: 'echo', answers: ['relieve', 'word'] },
  { id: 'trace.citadel.cups', biome: CITADEL, kind: 'chamber' },
  { id: 'trace.ruins.margin', biome: RUINS, kind: 'message', hero: 'char.ilune' },
  { id: 'trace.ruins.overdue', biome: RUINS, kind: 'record' },
  { id: 'trace.ruins.drawer', biome: RUINS, kind: 'keepsake', hero: 'char.sefa' },
  { id: 'trace.ruins.echo', biome: RUINS, kind: 'echo', answers: ['ask', 'wait'] },
  { id: 'trace.ruins.gloves', biome: RUINS, kind: 'chamber' },
  { id: 'trace.void.arrows', biome: VOID, kind: 'message' },
  { id: 'trace.void.slip', biome: VOID, kind: 'record' },
  { id: 'trace.void.spool', biome: VOID, kind: 'keepsake', hero: 'char.kaizz' },
  { id: 'trace.void.echo', biome: VOID, kind: 'echo', answers: ['count', 'sit'] },
  { id: 'trace.void.buttons', biome: VOID, kind: 'chamber' },
];

export const TRACE_RULES = {
  /** Share of floors with one on the way, and with one before the boss. */
  onTheWay: 0.8,
  beforeBoss: 0.7,
  /** Tiles kept clear between a trace and the parts of a mechanism. */
  fromMechanism: 2.5,
  /** Hidden writing is full at the first distance and gone at the second (tiles). */
  shows: 2.2,
  fades: 4.2,
  /** Seconds an echo takes to go once answered. */
  leaving: 1.8,
} as const;

export const tracesOf = (biome: string): readonly TraceDef[] => TRACES.filter((t) => t.biome === biome);

const BY_ID = new Map(TRACES.map((t) => [t.id, t]));
export const isTrace = (id: string): boolean => BY_ID.has(id);
export function getTrace(id: string): TraceDef {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`Unknown trace ${id}`);
  return def;
}

/** Its own hero found it. */
export const OWN = 'own';

/**
 * Found traces are kept as `<id>` or `<id>:<mark>`, the mark being the answer an echo was given or `OWN`.
 * Returns the mark ('' for none), or null when it was never found.
 */
export function traceMark(notes: readonly string[], id: string): string | null {
  for (const n of notes) if (n === id) return ''; else if (n.startsWith(`${id}:`)) return n.slice(id.length + 1);
  return null;
}

/** Writes a find down. What was answered stays answered; only its own hero adds to a hero's trace. */
export function noteTrace(notes: string[], id: string, mark: string): void {
  const had = traceMark(notes, id);
  if (had === null) notes.push(mark ? `${id}:${mark}` : id);
  else if (mark === OWN && had !== OWN) notes[notes.indexOf(had ? `${id}:${had}` : id)] = `${id}:${OWN}`;
}

/** A note as a save may hold it. */
export function knownNote(note: string): boolean {
  const cut = note.indexOf(':'), def = BY_ID.get(cut < 0 ? note : note.slice(0, cut));
  if (!def) return false;
  if (cut < 0) return !def.answers;
  const mark = note.slice(cut + 1);
  return def.answers ? def.answers.includes(mark) : mark === OWN && def.hero !== undefined;
}

/** There is still something to find in it for this hero. */
export function traceLeft(def: TraceDef, notes: readonly string[], hero: string): boolean {
  const mark = traceMark(notes, def.id);
  return mark === null || (def.hero === hero && mark !== OWN);
}

/** How long the words of a find stay on screen: reading aloud, not skimming. */
export const TRACE_SLIP = { least: 2.5, lettersPerSecond: 15 } as const;
