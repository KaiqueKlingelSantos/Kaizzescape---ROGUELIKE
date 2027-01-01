# A copy of the progress, and a page that only loads its own files

**Pillar:** fair and respectful · **Why:** `docs/compliance/SECURITY_AUDIT.md` SEC-01 to SEC-05 (REC-01, 02, 03, 04, 11)

## Problem

The web version keeps the progress in the browser alone: clearing its data loses everything, and there is no way to take it to another browser or to the Windows version. "Erase all progress" left older copies behind. The page set no limit on what it may load, and the test tools opened with `?debug` for anyone.

## Rules

1. **Save a copy** (Settings → Gameplay, browser only): downloads the save as it is, `kaizzescape-<date>.json`. The Windows version keeps its files in a folder of the player's and needs no button.
2. **Use a copy** (both versions): reads a file the player picks, never larger than 1 MB. It goes through the same check, migration and cleaning as a save being loaded.
   - A file that is not a whole KAIZZESCAPE save, or one from a newer version, changes nothing and says why.
   - Nothing is replaced before a confirmation that says what is in the file (Echoes, journeys) and that the present progress goes.
   - The settings of this machine stay: a copy brings progress, not the volume of another computer.
   - The progress replaced stays as the backup, as in any save.
   - Opening a file needs a mouse, a key or a touch: browsers refuse it to a controller. With one, the row says so.
   - Not offered in a playtest build: a participant's progress is theirs from the first minute.
3. **Erase all progress** erases every copy the game keeps, those from newer or damaged saves included. The playtest log is separate and has its own button; the confirmation says so there.
4. A run record keeps only the fields the game knows.
5. **Page policy.** The built page carries a content policy: its own files, its own inline script by hash, no other address. One list serves the web page and the Windows shell.
6. **Public build.** `npm run build:public` writes `dist-public/` without the test tools: `?debug` does nothing there. The single file is made from it. `npm run build` keeps them, because the browser tests need them.

## Acceptance

- `tests/progress-copy.test.ts`: there and back is equal; a changed, foreign, newer or too large file is refused with its reason; settings stay; erasing leaves no key; an unknown field in a record does not survive.
- `tests/page-policy.test.ts`: the policy names no outside address and holds the hash of the inline script; the shell uses the same list.
- `e2e/copy.mjs`: a real download and a real file, in two browsers; refusals leave the progress as it was; no policy violation from the menu to a fight; `?debug=1` on the public build gives no test tools.
