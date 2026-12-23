# UI and UX audit: the Weaver's tool

Scope: main menu, combat HUD, Loom, hero select. Other screens share the same tokens and panel style.
Evidence: screenshots at 1280x720 before the change, checked again after it at 1280x720, 1280x800, 1920x1080 and 2560x1080.

## The idea

The interface is something the hero carries: dark cloth, bone needles, knots and one taut cyan thread.
Cyan now means one thing: the live thread (focus, the next cast, "ready"). Frames and labels are bone or pale metal.

## Main menu

| Problem | Evidence | Decision |
|---|---|---|
| The title could belong to any game | Glowing cyan letters over a gradient underline | Bone letters. One thread passes over one letter and under the next, and a needle leads it into the scene |
| Focus is a glowing pill | Outlined box and diamond around "Play" | The cord that holds the menu is pulled aside and a taut thread runs under the item |
| Text sits on the scene through a plain fade | The left half is a flat dark gradient | A torn cloth with loose threads covers the text side and leaves the rest of the scene clean |
| Profile numbers are far from everything else | Run totals alone in the bottom right corner | Moved to the foot of the cloth, with the build number |

## Combat HUD

| Problem | Evidence | Decision |
|---|---|---|
| Too many boxes for a fight | Bars, trait, minimap, gold, relics, key hints and a framed Loom bar, all at full strength | Gold, minimap, relics and hints fade out while a room is locked and return when it is clear. The map key still works |
| Numbers are hard to read | Small text printed on top of the colored bar | Numbers stand beside the bar. The current value is large and the maximum is small |
| Bars look generic | Two gradient strips | Two bone spindles with wound thread that unwinds (replaced, see "Bars") |
| The Loom bar does not look like the Loom | Square icons in a dark box | Eyelets on one thread, grouped by cast. A needle marks the next cast and recharge winds a new thread |
| Trait name with nothing to say | "Threads" is always on screen | The trait line shows only while it has a state |
| "Recharging" and status names stayed in English with a Portuguese save | Portuguese screenshot | The words are written when the run starts, after the language is known |

## Bars

The owner asked for better health and mana bars (2026-12-23). The spindles were thin, said nothing about the hero, and the boss bar was the same strip made longer.

| Part | Decision |
|---|---|
| Medallion | The hero's portrait, cropped to the face (`HeroPortraitSpec.face`), in a pale metal ring held by four pins. Under a quarter of health the ring turns red and pulses at the low-health period; with Reduce flashing it stays steady |
| Health and mana | They grow out of the medallion: a bevelled metal frame cut like a needle around a dark channel. The wound thread stays, with quarter marks and a bright last turn that shows where the value stands. Health is the longer and taller one |
| Numbers | Back on the bar, which is now twice as tall. The reason they had left it was contrast, so the thread's tones were deepened and a test holds every tone at 4.5:1 or more against the text |
| Boss | A wider frame pointed at both ends, the name between two rules, a stud where each phase begins that goes dark once the phase is reached, the phase under the middle |

Same data, same events, no new write per frame. Files: `src/ui/hud.ts`, `src/ui/styles.css`.

## The Loom

| Problem | Evidence | Decision |
|---|---|---|
| It reads as an inventory grid | Slots and bag are the same row of squares | Slots are pegs on a warp under a bone beam. The bag is a cloth below it |
| The main rule is invisible | Nothing shows which modifier feeds which delivery | A thread runs from each modifier, element or multicast to the deliveries it changes. The data comes from the spell compiler |
| Deliveries and modifiers look equal | Same size, same frame | Deliveries are larger pegs |
| A wasted sigil is only explained in text | Warning list at the bottom | Its thread ends in a loose, frayed end in the warning color |
| The tooltip would hide the threads | It opened above the slot | Tooltips for Loom slots open below |
| Rarity frames were cut at the corners | Rare and legendary borders had gaps | Each rarity has its own closed shape: circle, octagon, hexagon, cut diamond |

## Hero select

| Problem | Evidence | Decision |
|---|---|---|
| The hero competes with boxes | A floating panel and six framed cards around the model | One cloth on the right edge and a low roster on a thread. No boxes over the stage |
| Cards differ only by a colored line | Six identical rectangles | Each hero has a drawn sign and a knot in the hero's color |
| The trait, the reason to pick a hero, comes after eight stat bars | Panel order | Name, trait, complexity, then stats |

## Rules kept

- Same ids, data attributes, keys, buttons and settings. Focus always draws the shared ring; some items show only its lower edge.
- No text is smaller than before. Reduced motion stops every UI animation. The Reduce flashing rules are kept.
- No loop is faster than 3 Hz, and the HUD gets no new per-frame page writes.

## Open points

- A Loom slot tooltip covers part of the bag while it is open.
- Reaction names such as "Steam Burst" can still cover the hero for a moment. They were not part of this pass.
