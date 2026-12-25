import { describe, expect, it } from 'vitest';
import { MATTERS } from '../src/data/threatVfx';
import { ELEMENT_IDS } from '../src/data/elements';
import { SYNERGIES } from '../src/data/synergies';
import { AudioEngine } from '../src/audio/audio';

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
      a.doors(true);
      a.telegraph(true);
      a.pickup('gold');
      a.pickup('boon');
      for (const m of ['silk', 'sap', 'spore'] as const) for (const c of ['hit', 'fuse', 'break'] as const) a.prop(m, c);
      for (const s of SYNERGIES) a.synergy(s.id);
      for (const e of [null, ...ELEMENT_IDS]) a.explosion(2.2, e);
      for (const m of MATTERS) { for (const what of ['swing', 'loose', 'burst'] as const) a.threat(what, m); a.threatBeam(m, 1); }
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
