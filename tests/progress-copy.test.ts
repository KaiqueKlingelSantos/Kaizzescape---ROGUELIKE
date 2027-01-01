import { describe, expect, it } from 'vitest';
import { checksum } from '../src/save/envelope';
import { COPY_LIMIT, defaultProfile, MemoryStore, readCopy, SAVE_VERSION, SaveStore, withProgress } from '../src/save/save';

const wrap = (data: unknown, version = SAVE_VERSION) => JSON.stringify({ format: 'kzs', version, savedAt: '', checksum: checksum(JSON.stringify(data)), data });

/** docs/specs/PROGRESS_COPY_AND_PAGE_SAFETY.md */
describe('a copy of the progress', () => {
  it('goes out and comes back the same', () => {
    const saves = new SaveStore(new MemoryStore());
    const p = { ...defaultProfile(), echoes: 321, runs: 4, achievements: ['ach.first_boss'] };
    saves.save(p);
    const got = readCopy(saves.copy()!);
    expect(got).toEqual({ profile: p });
  });

  it('has nothing to hand out before the first save', () => {
    expect(new SaveStore(new MemoryStore()).copy()).toBeNull();
  });

  it.each([
    ['text that is no save', 'hello', 'unreadable'],
    ['another game\'s file', JSON.stringify({ format: 'other', version: 1, data: {} }), 'unreadable'],
    ['a save changed by hand', wrap({ ...defaultProfile(), echoes: 5 }).replace('"echoes":5', '"echoes":99999'), 'unreadable'],
    ['a save from a newer version', wrap({ echoes: 1 }, SAVE_VERSION + 1), 'newer'],
    ['a file too large', `${wrap(defaultProfile())}${' '.repeat(COPY_LIMIT)}`, 'large'],
  ])('refuses %s', (_, text, why) => expect(readCopy(text)).toEqual({ refused: why }));

  it('brings the progress and leaves this machine\'s settings', () => {
    const here = defaultProfile('pt'), there = { ...defaultProfile('en'), echoes: 50 };
    here.settings.master = 0.3;
    there.settings.master = 0.9;
    const got = withProgress(here, there);
    expect(got.echoes).toBe(50);
    expect(got.settings).toEqual(here.settings);
  });

  it('erasing leaves no copy behind', () => {
    const store = new MemoryStore();
    for (const key of ['', '.bak', '.newer', '.damaged']) store.setItem(`kaizzescape.profile${key}`, 'old');
    new SaveStore(store).reset();
    expect([...store.data.keys()]).toEqual([]);
  });

  it('a field the game does not know does not stay in a run record', () => {
    const run = { character: 'char.kaizz', victory: true, time: 10, kills: 1, rooms: 1, echoes: 2, seed: 3, floor: 2, loom: ['sig.bolt'], biome: 'biome.void_dimension' };
    const got = readCopy(wrap({ ...defaultProfile(), history: [{ ...run, note: 'x'.repeat(50), floor: 2 }, { ...run, floor: 'two' }] }));
    const { floor: _, ...noFloor } = run;
    expect('profile' in got && got.profile.history).toEqual([run, noFloor]);
  });
});
