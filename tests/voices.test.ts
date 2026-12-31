import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../src/data/characters';
import { bossTitleOf, ENEMIES } from '../src/data/enemies';
import { HEARTH_UPGRADES } from '../src/data/hearth';
import { BOSS_VOICES, KEEPER_VOICES, voiceIdOf, type BossMoment, type Line } from '../src/data/voices';
import { applyRun } from '../src/meta/progression';
import { bossGreeting, bossLine, keeperLines, keeperThanks } from '../src/narrative/voices';
import { defaultProfile, SaveStore, type Profile, type RunRecord } from '../src/save/save';
import { VoiceClock } from '../src/ui/voice';
import { RunState } from '../src/sim/run';

const all = (x: unknown): Line[] => (Array.isArray(x) && typeof x[0] === 'string' ? [x as unknown as Line] : Object.values(x as object).flatMap(all));
const run = (o: Partial<RunRecord>): RunRecord => ({ character: 'char.kaizz', victory: false, time: 1, kills: 0, rooms: 1, echoes: 0, seed: 1, biome: 'biome.forgotten_forest', ...o });
const after = (...history: RunRecord[]): Profile => ({ ...defaultProfile(), history, runs: history.length });

describe('voices', () => {
  const everyone = [...Object.values(BOSS_VOICES), ...Object.values(KEEPER_VOICES)].flatMap(all);

  it('gives every boss at least six lines and each keeper at least twenty', () => {
    for (const e of ENEMIES.filter((e) => e.boss)) expect(voiceIdOf(e.id), e.id).toBe(bossTitleOf(e).id);
    for (const [id, v] of Object.entries(BOSS_VOICES)) expect(all(v).length, id).toBeGreaterThanOrEqual(6);
    for (const [id, v] of Object.entries(KEEPER_VOICES)) expect(all(v).length, id).toBeGreaterThanOrEqual(20);
  });

  it('is short, said once, and written in both languages', () => {
    for (const [en, pt] of everyone) {
      expect(Math.max(en.length, pt.length), en).toBeLessThanOrEqual(90);
      expect(en).not.toBe(pt);
      expect(`${en} ${pt}`).not.toMatch(/ancient evil|mal antigo|destin|chosen one|escolhid|legend|lenda|santuário|\brun\b.*\brun\b/i);
    }
    for (const i of [0, 1]) expect(new Set(everyone.map((l) => l[i])).size).toBe(everyone.length);
  });

  it('has something to say at every moment of every fight', () => {
    const moments: BossMoment[] = ['meet', 'again', 'rematch', 'phase2', 'phase3', 'fall', 'win'];
    for (const id of Object.keys(BOSS_VOICES)) for (const m of moments) for (const n of [0, 1, 7]) expect(bossLine(id, m, n), `${id} ${m}`).toBeTruthy();
    expect(bossLine('boss.wax_twins', 'snuffed', 0)).toBeTruthy();
    expect(bossLine('enemy.warden', 'snuffed', 0)).toBeNull();
    expect(bossLine(null, 'win', 0)).toBeNull();
    expect(voiceIdOf('enemy.thornling')).toBeNull();
  });

  it('knows a stranger, a loser and a winner', () => {
    const p = defaultProfile(), v = BOSS_VOICES['enemy.warden'].lines;
    expect(bossGreeting('enemy.warden', p, 'char.kaizz')).toBe(v.meet![0]);
    p.chronicles.creatures.push('enemy.warden');
    p.runs = 1;
    expect(bossGreeting('enemy.warden', p, 'char.kaizz')).toBe(v.again![1]);
    p.chronicles.bosses.push('enemy.warden');
    p.runs = 2;
    expect(bossGreeting('enemy.warden', p, 'char.kaizz')).toBe(v.rematch![0]);
  });

  it('knows a pair by either of the two', () => {
    const p = defaultProfile();
    p.chronicles.creatures.push('enemy.wax_tallow');
    expect(bossGreeting('boss.wax_twins', p, 'char.kaizz')).toBe(BOSS_VOICES['boss.wax_twins'].lines.again![0]);
  });

  it('greets an old acquaintance at once, and then every other journey, without losing a line', () => {
    const v = BOSS_VOICES['enemy.hemora'], p = defaultProfile();
    p.runs = 3;
    expect(bossGreeting('enemy.hemora', p, 'char.vessa')).toBe(v.heroes!['char.vessa']);
    p.chronicles.creatures.push('enemy.hemora');
    const heard = new Set<Line | null>();
    for (p.runs = 4; p.runs < 8; p.runs++) heard.add(bossGreeting('enemy.hemora', p, 'char.vessa'));
    expect(heard).toEqual(new Set([v.heroes!['char.vessa'], ...v.lines.again!]));
  });

  it('names only heroes that exist', () => {
    const ids = CHARACTERS.map((c) => c.id);
    for (const v of Object.values(BOSS_VOICES)) for (const id of Object.keys(v.heroes ?? {})) expect(ids).toContain(id);
    for (const v of Object.values(KEEPER_VOICES)) {
      expect(Object.keys(v.heroes).sort()).toEqual([...ids].sort());
      expect(Object.keys(v.lostTo).sort()).toEqual(Object.keys(BOSS_VOICES).sort());
    }
  });
});

describe('keepers react to the last journey', () => {
  const v = KEEPER_VOICES.forge, news = (p: Profile) => keeperLines('forge', p, 'char.orin')[0];

  it('says first what is news', () => {
    expect(news(after())).toBe(v.first[0]);
    expect(news(after(run({ by: 'enemy.sovereign_mantle' })))).toBe(v.lostTo['boss.hollow_sovereign']);
    expect(v.lost).toContain(news(after(run({ by: 'enemy.thornling' }))));
    expect(news(after(run({}), run({}), run({})))).toBe(v.streak[0]);
    expect(v.lost).toContain(news(after(run({}), run({ victory: true }), run({}), run({}))));
    expect(v.won).toContain(news(after(run({ victory: true }))));
    expect(news(after(run({ victory: true, biome: undefined })))).toBe(v.escaped[0]);
  });

  it('then the hero, the purse and small talk', () => {
    const p = after(run({}));
    expect(keeperLines('forge', p, 'char.orin').slice(1)).toEqual([v.heroes['char.orin'], v.poor[0], ...v.idle]);
    p.echoes = 1e6;
    expect(keeperLines('forge', p, 'char.orin')).not.toContain(v.poor[0]);
    for (const u of HEARTH_UPGRADES) p.hearth[u.id] = u.costs.length;
    expect(keeperLines('forge', p, 'char.orin')).toContain(v.soldOut[0]);
    expect(keeperThanks('forge', 0)).not.toBe(keeperThanks('forge', 1));
  });
});

describe('the journey remembers who ended it', () => {
  const facts = (extra: object) => ({ run: new RunState(1, 'char.kaizz', [], []), victory: false, secretsFound: 0, flawlessRooms: 0, shrinesAccepted: 0, maxGold: 0, loomFilled: false, ...extra });

  it('keeps the enemy, and nothing when there was none', () => {
    const p = defaultProfile();
    applyRun(p, facts({ felledBy: 'enemy.hemora' }));
    applyRun(p, facts({}));
    expect(p.history.map((r) => r.by)).toEqual(['enemy.hemora', undefined]);
    expect('by' in p.history[1]).toBe(false);
  });

  it('drops an unknown name from a save, not the journey', () => {
    const kept = new Map<string, string>();
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    new SaveStore(store).save({ ...defaultProfile(), history: [run({ by: 'enemy.nobody' }), run({ by: 'enemy.hemora' })] });
    const p = new SaveStore(store).load();
    expect(p.history.map((r) => r.by)).toEqual([undefined, 'enemy.hemora']);
  });
});

describe('VoiceClock', () => {
  it('waits, shows for as long as it takes to read, and leaves', () => {
    const c = new VoiceClock(), line = 'x'.repeat(30);
    expect(c.update(1)).toBeNull();
    c.say(line, 1);
    expect(c.update(0.6)).toBeNull();
    expect(c.update(0.6)).toBeNull();
    expect(c.update(3.9)).toBe(line);
    expect(c.update(0.2)).toBeNull();
  });

  it('is replaced by the next line, and hushed', () => {
    const c = new VoiceClock();
    c.say('first');
    c.say('second');
    expect(c.update(0.1)).toBe('second');
    c.hush();
    expect(c.update(0.1)).toBeNull();
  });
});
