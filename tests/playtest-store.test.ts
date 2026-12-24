import { describe, expect, it } from 'vitest';
import { defaultProfile, SaveStore } from '../src/save/save';
import { CONSENT_VERSION } from '../src/playtest/consent';
import { Playtest, type PlaytestEnv } from '../src/playtest/playtest';
import { PlaytestStore, PREFIX } from '../src/playtest/store';
import { FakeKv, fakeRun, fakeSession } from './playtest-fixture.test';

function boot(kv: FakeKv, over: Partial<PlaytestEnv> = {}, profile = defaultProfile('pt')) {
  let ms = 0;
  const day = Date.UTC(2026, 0, 2) + ++boots * 3_600_000;
  const env: PlaytestEnv = {
    store: kv, now: () => ms, iso: () => new Date(day + ms).toISOString(), id: () => `id-${++ids}`, gameVersion: '0.1.0', automated: false,
    device: () => ({ platform: 'desktop', width: 1920, height: 1080, pixelRatio: 1 }), ...over,
  };
  const p = new Playtest(env);
  p.open(profile);
  return { p, profile, wait: (s: number) => { for (let i = 0; i < s; i++) { ms += 1000; p.tick(); } } };
}
let ids = 0;
let boots = 0;

describe('Playtest consent', () => {
  it('writes nothing before an answer, whatever the game reports', () => {
    const kv = new FakeKv();
    const { p, wait, profile } = boot(kv);
    expect(p.consent).toBe('unasked');
    p.phase('hearth'); p.input('pad'); wait(30); p.progress(profile); p.close();
    expect(p.recording).toBe(false);
    expect(kv.writes).toBe(0);
  });

  it('a refusal is remembered without any identifier, and nothing is recorded', () => {
    const kv = new FakeKv();
    boot(kv).p.decline();
    const { p, wait } = boot(kv);
    expect(p.consent).toBe('declined');
    wait(30);
    expect(p.recording).toBe(false);
    expect(kv.keys()).toEqual([`${PREFIX}index`]);
    expect(JSON.parse(kv.getItem(`${PREFIX}index`)!).ledger).toBeNull();
  });

  it('consent starts the recording and lasts until the text changes', () => {
    const kv = new FakeKv();
    const first = boot(kv);
    first.p.grant(first.profile, 'B');
    first.p.phase('hearth'); first.wait(10); first.p.close();
    const { p } = boot(kv);
    expect(p.consent).toBe('granted');
    expect(p.recording).toBe(true);
    expect(p.group).toBe('B');
    const index = JSON.parse(kv.getItem(`${PREFIX}index`)!);
    index.consent.text = CONSENT_VERSION - 1;
    kv.setItem(`${PREFIX}index`, JSON.stringify(index));
    expect(boot(kv).p.consent).toBe('unasked');
  });

  it('turning it off stops at once and keeps the data until the player erases it', () => {
    const kv = new FakeKv();
    const { p, profile, wait } = boot(kv);
    p.grant(profile); p.phase('hearth'); wait(10);
    p.turnOff();
    const writes = kv.writes;
    p.phase('play'); wait(60);
    expect(kv.writes).toBe(writes);
    expect(p.sessions()).toHaveLength(1);
    expect(p.sessions()[0].end).toBe('stopped');
    p.erase();
    expect(kv.keys()).toEqual([`${PREFIX}index`]);
    expect(p.sessions()).toEqual([]);
    expect(p.participant).toBeNull();
  });

  it('erasing while it records starts again with a new anonymous id', () => {
    const { p, profile, wait } = boot(new FakeKv());
    p.grant(profile); wait(10);
    const old = p.participant;
    p.erase(profile);
    expect(p.recording).toBe(true);
    expect(p.participant).not.toBe(old);
    expect(p.sessions()).toHaveLength(1);
  });
});

describe('Playtest storage', () => {
  it('a run left open by a closed tab is found at the next boot and ends as abandoned (closed)', () => {
    const kv = new FakeKv();
    const s = fakeSession({ participant: 'p1', end: 'open', runs: [fakeRun({ result: 'running', endedAt: null, bosses: [{ id: 'enemy.warden', biome: 'biome.forgotten_forest', floor: 1, outcome: 'fighting', seconds: 9, damage: 1 }] })] });
    new PlaytestStore(kv).saveSession(s);
    const { p } = boot(kv);
    p.grant(defaultProfile());
    const old = p.sessions().find((x) => x.id === s.id)!;
    expect(old.end).toBe('closed');
    expect(old.runs[0]).toMatchObject({ result: 'abandoned', reason: 'closed', bosses: [{ outcome: 'left' }] });
    expect(old.revision).toBeGreaterThan(s.revision);
  });

  it('loses at most a checkpoint when the page dies without warning', () => {
    const kv = new FakeKv();
    const { p, profile, wait } = boot(kv);
    p.grant(profile); p.phase('hearth'); p.input('kbm'); wait(33);
    const kept = new PlaytestStore(kv).sessions()[0];
    expect(33 - kept.time.hearth).toBeLessThanOrEqual(5);
  });

  it('survives corrupted text, foreign keys and a newer version', () => {
    const kv = new FakeKv();
    kv.setItem(`${PREFIX}index`, '{"v":1,"consent"');
    kv.setItem(`${PREFIX}s.aaa`, 'not json');
    kv.setItem(`${PREFIX}s.bbb`, JSON.stringify({ ...fakeSession(), v: 99 }));
    const { p } = boot(kv);
    expect(p.consent).toBe('unasked');
    expect(p.sessions()).toEqual([]);
    expect(() => p.grant(defaultProfile())).not.toThrow();
    expect(p.recording).toBe(true);
  });

  it('an index from a newer version is left alone and nothing is recorded over it', () => {
    const kv = new FakeKv();
    const raw = JSON.stringify({ v: 99, consent: { state: 'granted' } });
    kv.setItem(`${PREFIX}index`, raw);
    const { p } = boot(kv);
    p.grant(defaultProfile());
    expect(p.recording).toBe(false);
    expect(kv.getItem(`${PREFIX}index`)).toBe(raw);
  });

  it('trims the oldest sessions to stay under the cap and says how many', () => {
    const kv = new FakeKv();
    const one = JSON.stringify(fakeSession()).length;
    const store = new PlaytestStore(kv, one * 3.5);
    for (let i = 1; i <= 6; i++) store.saveSession(fakeSession({ id: `s${i}`, startedAt: `2026-01-0${i}T00:00:00.000Z` }));
    expect(store.sessions().map((s) => s.id)).toEqual(['s4', 's5', 's6']);
    expect(store.trimmed).toBe(3);
  });

  it('one session larger than the cap loses its oldest room lists, never the runs', () => {
    const kv = new FakeKv();
    const rooms = Array.from({ length: 40 }, (_, index) => ({ floor: 1, index, biome: 'biome.void_dimension', type: 'combat', seconds: 20, cleared: true, damage: 3 }));
    const s = fakeSession({ runs: [fakeRun({ rooms }), fakeRun({ rooms }), fakeRun({ rooms })] });
    new PlaytestStore(kv, JSON.stringify(s).length - 1000).saveSession(s);
    const kept = new PlaytestStore(kv).sessions()[0];
    expect(kept.roomsTrimmed).toBe(true);
    expect(kept.runs.map((r) => r.rooms.length)).toEqual([0, 40, 40]);
    expect(s.runs[0].rooms).toHaveLength(40);
  });

  it('on a full storage it frees its own old sessions; if that is not enough it stops quietly', () => {
    const kv = new FakeKv();
    const store = new PlaytestStore(kv);
    for (let i = 1; i <= 4; i++) store.saveSession(fakeSession({ id: `s${i}`, startedAt: `2026-01-0${i}T00:00:00.000Z` }));
    kv.quota = [...kv.data.values()].reduce((n, v) => n + v.length, 0) + 10;
    expect(store.saveSession(fakeSession({ id: 's5', startedAt: '2026-01-05T00:00:00.000Z' }))).toBe(true);
    expect(store.sessions().at(-1)!.id).toBe('s5');
    const full = new FakeKv(20);
    const { p, wait, profile } = boot(full);
    expect(() => { p.grant(profile); wait(30); }).not.toThrow();
    expect(p.recording).toBe(false);
    expect(p.problem).toBe('storage');
  });

  it('never touches the save, and erasing leaves it as it was', () => {
    const kv = new FakeKv();
    const saves = new SaveStore(kv);
    const profile = defaultProfile('pt');
    profile.echoes = 77;
    saves.save(profile);
    const before = kv.getItem('kaizzescape.profile');
    const { p, wait } = boot(kv, {}, profile);
    p.grant(profile); wait(20); p.close(); p.turnOff(); p.erase();
    expect(kv.getItem('kaizzescape.profile')).toBe(before);
    expect(saves.load().echoes).toBe(77);
  });
});

describe('Playtest participant', () => {
  it('a profile played before, or outside the recording, is not used for times to a milestone', () => {
    const old = defaultProfile();
    old.runs = 4;
    const a = boot(new FakeKv(), {}, old);
    a.p.grant(old);
    expect(a.p.sessions()[0].clean).toBe(false);

    const kv = new FakeKv();
    const b = boot(kv);
    b.p.grant(b.profile); b.p.close();
    const c = boot(kv, {}, b.profile);
    expect(c.p.sessions().at(-1)!.clean).toBe(true);
    c.p.close();
    b.profile.runs = 2; // played with the recording off
    expect(boot(kv, {}, b.profile).p.sessions().at(-1)!.clean).toBe(false);
  });

  it('resetting the progress starts a second, unclean session and leaves the first one valid', () => {
    const { p, profile } = boot(new FakeKv());
    p.grant(profile); profile.runs = 3; p.progress(profile);
    p.progress(defaultProfile());
    expect(p.sessions().map((s) => [s.clean, s.end])).toEqual([[true, 'closed'], [false, 'open']]);
    expect(p.recording).toBe(true);
  });

  it('a new participant on the same computer gets a new id and new counters', () => {
    const { p, profile } = boot(new FakeKv());
    p.grant(profile, 'A');
    const first = p.participant;
    p.newParticipant();
    // The last person's yes is not the next person's.
    expect([p.recording, p.participant, p.shouldAsk]).toEqual([false, null, true]);
    expect(p.sessions().length).toBe(1);
    p.grant(defaultProfile(), 'C');
    expect(p.participant).not.toBe(first);
    expect(p.group).toBe('C');
    expect(new Set(p.sessions().map((s) => s.participant)).size).toBe(2);
  });

  it('an automated build is marked, never asks, and does not count as the participant', () => {
    const kv = new FakeKv();
    const a = boot(kv);
    a.p.grant(a.profile); a.p.close();
    const bot = boot(kv, { automated: true }, a.profile);
    expect(bot.p.shouldAsk).toBe(false);
    expect(bot.p.sessions().map((s) => s.build)).toEqual(['human', 'automated']);
    expect(boot(new FakeKv(), { automated: true }).p.shouldAsk).toBe(false);
  });
});
