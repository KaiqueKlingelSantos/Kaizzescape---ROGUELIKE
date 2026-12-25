# Learning by playing (UX-1, NAR-3)

Status: implemented; whether people learn from it is **not verified** (needs the playtest of Phase 6).

**Problem.** Nothing in the game says how to move, cast, strike or dash, that a strike gives mana back, that a dash cannot
be hit, or that elements react, which is the idea the game stands on. The keys are named only in Settings.

**Player experience.** One sentence at a time, low on the screen, with the key of the device in the player's hands. It comes
when the action would help, never stops the game, and goes once the action was done. Whoever does it unprompted never sees it.

| Lesson | Comes when | Learned when |
|---|---|---|
| `move` | the first world is on screen | 3 m walked |
| `seam` | in the Hearth, before the first expedition | the hero leaves through a seam |
| `cast` | a foe is awake | 3 casts |
| `dash` | casting is learned and an attack is being announced nearby | one dash |
| `strike` | casting is learned and a foe is within 4.5 m | one strike that lands |
| `reaction` | the first elemental reaction goes off | read for 7 s (names the reaction that happened) |
| `loom` | the first fight is over, a sigil waits in the bag and a Loom slot is empty | a slot is filled |
| `map` | a room was cleared | the map is opened |

Rules
1. Data in `src/data/lessons.ts`; the logic (`src/app/coach.ts`) knows no DOM and changes nothing in the simulation.
2. One lesson at a time, in the table's order of urgency: a fight's lessons before the quiet ones.
3. Keys come from the live bindings, and change with the last device used.
4. `profile.lessons` keeps what was learned. A profile with runs from before this field counts as having learned them all.
5. Settings → Gameplay → "Show the hints again" starts over.
6. The very first portal opens on one page of its chronicle; the whole chapter opens on the next visit, and waits in the codex.

Out of scope: a training dummy in the Hearth. The Hearth has no casting by design (HUB_AND_PROGRESSION D8).

Acceptance: `tests/coach.test.ts` (each rule), `e2e/lessons.mjs` (a new player's first fight, keyboard and gamepad glyphs).
With people: 4 of 5 who never saw the game cast, strike, dash and place a sigil within 5 minutes, unaided.
