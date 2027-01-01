# Photosensitivity warning, credits and licenses

> Asked by the compliance audit: REC-05, REC-06 and REC-07 in `docs/compliance/RELEASE_COMPLIANCE_CHECKLIST.md`.
> The warning's text is a **draft for professional review** (medical and legal). It makes no promise of safety.

## 1. The warning

**Goal.** A person who may react to flashing light knows it before the first bright picture, and can lower the flashes with one press.

| Rule | |
|---|---|
| When | Once, when the game opens and finds no save to read. A player with a save does not see it |
| In a playtest build | Also for each new participant, always before the consent screen: the person changes, the computer does not |
| Over what | A full, dark, still screen. The world behind is not drawn |
| Answers | *Continue* (focused) and *Reduce flashing and continue*. Back is not an answer |
| After the answer | The profile is saved, so the warning does not come back. Closing the game before answering brings it back |
| Later | Settings → Accessibility → Photosensitivity warning → Read |
| With `?debug` in the address | Not shown at start: tests and captures begin at the menu |

The text says what "Reduce flashing" does and that it does not remove every flash. The setting stays off by default: turning it on is the player's choice.

## 2. Credits and licenses

**Goal.** The licenses of three.js and of the fonts ask that their text travels with the game. The player can read them without a connection, in every build.

- Main menu → **Credits**. A list on the left, the chosen entry on the right.
- First entry: the game itself, its version, and how its content was made.
- One entry per third-party component that ships: name, version, use, copyright, license, source and the full license text, in its original language.
- The Windows version adds Electron. Its texts are long and already at the root of the package, so the entry says where.
- The texts are the files of `public/licenses/`, read into the game's code when it is built. The single-file build therefore carries them too, and `scripts/build-single.mjs` refuses to write a file without them.

**No author is named yet.** The owner has not said which name should appear, and the game does not invent one.

## 3. Acceptance

- [x] A new profile sees the warning before the menu; keyboard, mouse and gamepad can answer it; after a reload it does not return.
- [x] An existing profile and a `?debug` address go straight to the menu.
- [x] Every production dependency has an entry, with the version installed. A test fails when one is added or updated without its entry.
- [x] English and Portuguese; nothing cut at 1280×800, with the interface at 80 % and at 150 %.
- [x] No more than three flashes in any second, light or red, in the filmed fights and at the red edge of a wounded hero (WCAG 2.3.1, strict reading): `e2e/flashes.mjs`, `docs/compliance/FOTOSSENSIBILIDADE.md`.
- [x] The red edge cannot light more than three times in a second however often the hero is hurt; "Reduce flashing" softens the shake.
- [ ] Professional review of the warning's text and of the flash measurement; the author's name.

Evidence: `tests/notices.test.ts`, `e2e/notices.mjs`, `e2e/playtest-game.mjs`, `e2e/desktop.mjs`.
