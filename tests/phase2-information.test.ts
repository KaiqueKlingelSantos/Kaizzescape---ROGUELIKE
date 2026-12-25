import { ringInner } from '../src/render/telegraphs';
import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { FEEDBACK } from '../src/data/artDirection';
import { BossFraming } from '../src/render/bossFraming';
import { ISO, IsoCamera } from '../src/render/isoCamera';
import { SIGILS } from '../src/data/sigils';
import { offerNotes } from '../src/ui/offers';
import { DT, makeWorld, readyEnemy } from './helpers';

/** Phase 2B of the 10/10 plan: the game says what a choice holds before the player pays for it. */

describe('boss framing (BOS-1)', () => {
  it('keeps the head of a boss within nine metres clear of its bar, wherever the two stand and the hero aims', () => {
    const w = makeWorld(7);
    const boss = readyEnemy(w, BIOMES[0].bossId, 0, 0);
    const iso = new IsoCamera();
    iso.resize(1280, 800);
    const at = { x: 0, y: 0 };
    let highest = Infinity;
    for (let k = 0; k < 16; k++) for (const aim of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const a = (k / 16) * Math.PI * 2;
      boss.x = w.player.x + Math.cos(a) * 9;
      boss.y = w.player.y + Math.sin(a) * 9;
      const frame = new BossFraming();
      iso.snap(w.player.x, w.player.y);
      for (let i = 0; i < 240; i++) {
        frame.update(DT, w);
        const ax = w.player.x + Math.cos(a + aim) * 25, ay = w.player.y + Math.sin(a + aim) * 25;
        iso.update(DT, w.player.x + frame.x, w.player.y + frame.y, ax + frame.x, ay + frame.y, frame.lookAhead);
      }
      expect(iso.toScreen(w.player.x, w.player.y, 1, 1280, 800, at)).toBe(true);
      expect(at.y).toBeGreaterThan(800 * 0.12);
      expect(at.y).toBeLessThan(800 * 0.86);
      iso.toScreen(boss.x, boss.y, 3.6, 1280, 800, at);
      highest = Math.min(highest, at.y);
    }
    // The bar, its name and its phase end above this line (measured in the build: e2e/quality-tour.mjs --parts boss).
    expect(highest).toBeGreaterThan(800 * FEEDBACK.bossFrame.clearLine);
  });

  it('leaves the camera alone without a boss and returns to it after the fight', () => {
    const w = makeWorld(7);
    const frame = new BossFraming();
    for (let i = 0; i < 60; i++) frame.update(DT, w);
    expect([frame.x, frame.y, frame.lookAhead]).toEqual([0, 0, 1]);
    const boss = readyEnemy(w, BIOMES[0].bossId, 6, 0);
    boss.x = w.player.x + 6;
    boss.y = w.player.y;
    for (let i = 0; i < 300; i++) frame.update(DT, w);
    expect(frame.x).toBeCloseTo(3, 1);
    boss.alive = false;
    for (let i = 0; i < 300; i++) frame.update(DT, w);
    expect(Math.abs(frame.x)).toBeLessThan(0.05);
    expect(ISO.viewHeight).toBe(18);
  });
});

describe('what an offer says (UX-3)', () => {
  it('counts the copies already held and names the synergy one move would weave', () => {
    const run = makeWorld(5).run;
    run.loom.fill(null);
    run.loom[1] = 'sigil.rune_burst';
    run.bag.push('sigil.rune_burst');
    run.recompile();
    const ice = SIGILS.find((x) => x.kind === 'element' && x.element === 'ice')!;
    expect(offerNotes(run, 'sigil.rune_burst').owned).toBe(2);
    expect(offerNotes(run, ice.id)).toEqual({ owned: 0, synergy: 'syn.frost_nova' });
    // A sigil the Loom has no use for says nothing.
    run.loom.fill(null);
    run.recompile();
    expect(offerNotes(run, ice.id).synergy).toBeNull();
  });
});

describe('KZS-091: a warning never whites out the room', () => {
  it('a ring is as wide as before around a foe, and no wider than 0.35 m however large it is', () => {
    expect(ringInner(1.2, false)).toBeCloseTo(0.78, 5);
    for (const r of [2, 3, 5, 8]) expect(r * (1 - ringInner(r, false))).toBeLessThanOrEqual(0.3501);
    expect(ringInner(5, true)).toBeCloseTo(0.95, 5);
  });
});
