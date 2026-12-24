import { describe, expect, it } from 'vitest';
import { groupFromUrl, isAutomated } from '../src/playtest/browser';
import { Playtest } from '../src/playtest/playtest';
import { organizerReady, PLAYTEST_EN, PLAYTEST_PT } from '../src/playtest/text';
import { defaultProfile } from '../src/save/save';
import { FakeKv } from './playtest-fixture.test';

const marks = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe('Playtest texts', () => {
  it('both languages have the same keys and the same values to fill in', () => {
    expect(Object.keys(PLAYTEST_PT)).toEqual(Object.keys(PLAYTEST_EN));
    for (const k of Object.keys(PLAYTEST_EN) as Array<keyof typeof PLAYTEST_EN>) expect(marks(PLAYTEST_PT[k]), k).toEqual(marks(PLAYTEST_EN[k]));
  });

  it('never calls the data anonymous, and says that turning off does not erase', () => {
    for (const table of [PLAYTEST_EN, PLAYTEST_PT]) for (const s of Object.values(table)) expect(s).not.toMatch(/an[oôó]n[yi]m/i);
    expect(PLAYTEST_PT['playtest.rights']).toContain('não apaga');
    expect(PLAYTEST_EN['playtest.rights']).toContain('does not erase');
  });

  it('nobody is asked, and nothing is written, until the organizer is named', () => {
    expect(organizerReady({ name: 'Estúdio', contact: '', retentionDays: 90 })).toBe(false);
    expect(organizerReady({ name: 'Estúdio', contact: 'contato', retentionDays: 90 })).toBe(true);
    const kv = new FakeKv();
    const p = new Playtest({ store: kv, now: () => 0, iso: () => '2026-01-01T00:00:00.000Z', id: () => 'x', gameVersion: '1', automated: false, canAsk: false, device: () => ({ platform: 'desktop', width: 1, height: 1, pixelRatio: 1 }) });
    expect(p.shouldAsk).toBe(false);
    p.grant(defaultProfile());
    expect(p.recording).toBe(false);
    expect(kv.writes).toBe(0);
  });
});

describe('Playtest page settings', () => {
  it('debug, the dev server and driven browsers are automation', () => {
    expect(isAutomated('', false, false)).toBe(false);
    expect(isAutomated('?grupo=A', false, false)).toBe(false);
    expect(isAutomated('?debug=1&autopilot', false, false)).toBe(true);
    expect(isAutomated('', true, false)).toBe(true);
    expect(isAutomated('', false, true)).toBe(true);
  });

  it('reads the group from the link, and nothing else', () => {
    expect(groupFromUrl('?grupo=b')).toBe('B');
    expect(groupFromUrl('?grupo=Maria')).toBeNull();
    expect(groupFromUrl('')).toBeNull();
  });
});
