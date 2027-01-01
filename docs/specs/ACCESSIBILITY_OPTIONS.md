# Accessibility options (ACC-03, 04, 05, 07)

> What the accessibility audit (`docs/compliance/ACCESSIBILITY_AUDIT.md`) left open and does not need the owner's decision. ACC-06 (difficulty or assistance) is the owner's; ACC-08 (rebinding menu navigation) is not done.
> No person with a disability has tried any of this. It is built from written guidance, not from their use.

All five live in Settings. Every one is off by default, except the labels, and a profile saved before them loads with them off.

## Rules

1. **Cast with a tap** (`castToggle`). One press starts casting, the next one stops it: nothing has to be held. Timing, mana and damage are the same as holding. Opening any screen, falling, and a new floor stop it, so the hero never casts by surprise. The press that stops does not send one more spell.
   While it is on, the Loom bar is lit, because no finger says so any more.
2. **Sound captions** (`soundCaptions`). A short line for the sounds that tell something: who arrives, a fuse, a foe that mends, steps in the shadow, a hollow wall, a draft from a hidden room, doors, the bell's silence, the floor about to change, the hero's heart. To one side of the hero, the line says which. At most three at once; the same sound is not repeated within its own gap. Sounds already told by words or by a mark on the edge of the screen get no line.
3. **Text size** (`textScale`: 100, 115, 130 %). Grows the four reading sizes (caption, small, body, lead). Titles, icons and the layout stay, which is what the interface scale is for; the smallest heading moves only to stay over the text below it.
4. **High contrast** (`highContrast`). Panels lose their transparency, secondary text and lines get brighter, and words over the scene stand on a dark plate. It changes the interface, not the scene: enemy warnings have the colorblind option.
5. **Labels.** Every control in Settings is announced with the name of its row.

## Acceptance

- `tests/accessibility.test.ts`: the tap's rules, the feed's gap, side and limit, an old profile, a damaged value, a caption in both languages for every sound on the list, contrast of the high-contrast palette ≥ 7:1 for text and ≥ 4.5:1 for faint text.
- `e2e/access.mjs`: with real keys, one tap casts on, the next stops it, and the pause stops it; a caption shows; each control in Settings has a name.
- `e2e/uimatrix.mjs --only 1280x800-ptbr-text130`: with text at 130 % and high contrast, in Portuguese at 1280×800, nothing is cut, overlaps or leaves the screen on the 24 main screens, and the main action is in view.
