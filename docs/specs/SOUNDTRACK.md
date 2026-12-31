# Soundtrack and ambience (AUD-1, AUD-2, AUD-3, AUD-4)

**Problem.** One four-chord loop of 18 to 27 s plays everywhere, on bare oscillators; a world only changes its key and
speed. A quiet room has no sound but that loop. A third of the simulation's events are silent, among them dying and
losing health to poison. Nobody has ever listened to any of it.

**Rule 1: one theme per world.** `src/data/music.ts` holds hand-written themes: the Hearth and the menu, five worlds, the
Prison's Heart. Each has its own mode, meter, instruments, two or three melodies of eight bars over their own chords, a
fight pattern and a boss section. All melodies are original, written for this game as scale degrees. The **Thread**, a
six-note figure, opens the menu and comes back changed in every world.

| World | Meter | Mode | Leading voice | Character |
|---|---|---|---|---|
| Menu, Hearth | 3/4 | mixolydian | dulcimer, harp | a lullaby by a fire |
| Forest | 4/4 | dorian | wooden flute over a lute | lanterns, walking |
| Catacombs | 4/4, half speed | phrygian | voices and bells | wax, stone, breath |
| Citadel | 4/4 march | harmonic minor | low strings and harpsichord | parade gone wrong |
| Ruins | 7/8 | lydian | glass and clockwork | a mind that still counts |
| Void | 5/4 | locrian colors | piano far away | things missing |
| Prison | 6/8 | minor | strings, voices, all of the above | the Thread undone |

**Rule 2: it does not repeat.** A pure function (`src/audio/score.ts`) turns theme, state and bar number into notes. The
form is longer than 90 s, and each return of a melody changes who plays it, what surrounds it or leaves it out.

**Rule 3: the state is heard on the next bar, not cut.** Calm: pad, plucked figure, sparse melody. Fight: bass, fight
pattern, drums. Boss: the world's boss section, faster, its phase adding a layer. Layers fade; the grid never stops.

**Rule 4: instruments are made by the game** (`src/audio/instruments.ts`): plucked strings, struck glass, bells, voices,
bowed strings, skins and metal, computed as short buffers a little at a time so that no frame waits. No samples, no
network, no files.

**Rule 5: ambience.** `src/data/ambience.ts`: per world a bed (wind, damp stone, embers, still air) and at least three
occasional sounds from places around the player, with their own volume in Settings. It dips under a fight. *In the game
since the opening (docs/opening), for the Hearth and the six worlds; not yet listened to by anyone.*

**Rule 6: silence is a decision.** Every simulation event has a sound or a written reason to have none; a test fails
otherwise.

**Rule 7: a person decides.** `npm run listen` opens a page (not part of any build of the game) that plays every theme,
state, bed and effect, and keeps a verdict and a note for each. AUD-2 closes with that list, never with a test.

**Acceptance (automatic).** Every bar adds up to its meter; strong beats are mostly chord tones; no two 8-bar passages
within 90 s are the same; worlds differ in meter, mode or instruments; buffers are finite, peak below 1 and in tune;
the same bar is always the same notes. In a browser, rendered offline: no clipping, themes within 3 dB of each other,
at most 64 voices. **Acceptance (people).** Listeners tell the six worlds apart without the picture, and the owner signs
the listening list.
