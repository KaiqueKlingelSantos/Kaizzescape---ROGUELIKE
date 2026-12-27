import { DOORS } from '../src/data/doors';
import { describe, expect, it } from 'vitest';
import { MATTERS } from '../src/data/threatVfx';
import { ELEMENT_IDS } from '../src/data/elements';
import { SYNERGIES } from '../src/data/synergies';
import { TRACES } from '../src/data/traces';
import { AudioEngine } from '../src/audio/audio';
import type { Voices } from '../src/audio/blastSounds';
import { BOSS_VOICES } from '../src/audio/bossVoices';
import { getEnemy } from '../src/data/enemies';

// Regression (KZS-022): event-driven sounds that skip voice limiting called tone()/hiss() on a null
// AudioContext. A player who never clicked or pressed a key (gamepad only) crashed on the first
// cleared room or on the boss intro. Before unlock() every sound must be a silent no-op.
describe('AudioEngine before unlock', () => {
  it('every event sound is a no-op while no AudioContext exists', () => {
    const a = new AudioEngine();
    expect(a.ready).toBe(false);
    expect(() => {
      a.roomCleared();
      a.bossIntro();
      a.bossPhase();
      a.secret();
      a.loot(3);
      for (const d of Object.values(DOORS)) for (const closing of [true, false]) a.doors(closing, d.voice);
      a.telegraph(true);
      a.pickup('gold');
      a.pickup('boon');
      for (const m of ['silk', 'sap', 'spore'] as const) for (const c of ['hit', 'fuse', 'break'] as const) a.prop(m, c);
      for (const s of SYNERGIES) a.synergy(s.id);
      for (const e of [null, ...ELEMENT_IDS]) a.explosion(2.2, e);
      for (const m of MATTERS) { for (const what of ['swing', 'loose', 'burst'] as const) a.threat(what, m); a.threatBeam(m, 1); }
      for (const id in BOSS_VOICES) { a.bossWarns(id, 'swipe', 1); a.bossPhase(id, 2); a.kill(false, true, id); a.bossCounts(id, 1); }
      for (const k of new Set(TRACES.map((t) => t.kind))) a.trace(k);
      a.gather(1, 'fire');
      a.noMana();
      a.ui('confirm');
      a.stinger(true);
      a.setMusic('boss', 50, 92);
      for (const k of ['implode', 'swallow', 'spit', 'link', 'bubble', 'bubblePop', 'cut', 'riftClose', 'severMark', 'severCut', 'severRestore'] as const) a.voidCue(k);
      for (const k of ['mantleOpen', 'mantleKnit', 'throneDown', 'throneFall', 'reel', 'absorb', 'handWarn', 'handLand'] as const) a.heartCue(k);
      for (const k of ['rift', 'dash', 'hesitate'] as const) a.echoCue(k);
      for (const k of ['mendStart', 'mendHeal', 'mendSnuff', 'rootRise', 'rootWither', 'cageOpen', 'uproot'] as const) a.forestCue(k);
    }).not.toThrow();
  });
});

describe('boss voices (docs/enemy-boss-overhaul)', () => {
  /** What a voice plays, without an audio device: [starts, ends, gain] of every sound. */
  const heard = (play: (v: Voices) => void): Array<[number, number, number]> => {
    const out: Array<[number, number, number]> = [];
    const put = (dur: number, o: { gain?: number; delay?: number } = {}): void => { out.push([o.delay ?? 0, (o.delay ?? 0) + dur, o.gain ?? 0.1]); };
    play({ tone: (_f, dur, o) => put(dur, o), hiss: (dur, o) => put(dur, o) });
    return out;
  };

  it.each(Object.keys(BOSS_VOICES))('%s warns of each of its blows in its own way, over by the time it lands', (id) => {
    const kinds = [...new Set(getEnemy(id).attacks.map((a) => a.kind))], said = new Set<string>();
    for (const kind of kinds) {
      const warn = BOSS_VOICES[id].warn[kind];
      expect(warn, kind).toBeDefined();
      const sounds = heard((v) => warn!(v, 1));
      expect(sounds.length, kind).toBeGreaterThan(0);
      // A warning may ring on, but nothing new begins once the blow has landed; and it never buries the danger beep.
      for (const [from, , gain] of sounds) { expect(from, kind).toBeLessThan(1); expect(gain, kind).toBeLessThanOrEqual(0.36); }
      said.add(JSON.stringify(sounds));
    }
    expect(said.size).toBe(kinds.length);
    expect(heard((v) => BOSS_VOICES[id].fall(v)).length).toBeGreaterThan(3);
    expect(heard((v) => BOSS_VOICES[id].phase(v, 2)).length).toBeGreaterThan(1);
  });
});
