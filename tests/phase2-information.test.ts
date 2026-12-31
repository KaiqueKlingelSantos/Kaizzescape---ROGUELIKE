import { ringGlow, ringInner } from '../src/render/telegraphs';
import { CHARGED_GLOW, chargedGlow } from '../src/render/procAnim';
import { describe, expect, it } from 'vitest';
import { BIOMES } from '../src/data/biomes';
import { FEEDBACK } from '../src/data/artDirection';
import { BossFraming } from '../src/render/bossFraming';
import { CAMERA_DISTANCES, CAMERA_VIEW } from '../src/data/artDirection';
import { ISO, IsoCamera } from '../src/render/isoCamera';
import { ViewDistance } from '../src/render/viewDistance';
import { MemoryStore, SaveStore } from '../src/save/save';
import { SIGILS } from '../src/data/sigils';
import { joinText, offerNotes } from '../src/ui/offers';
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

describe('how much the camera takes in (ART-1)', () => {
  it('stands closer in the rooms, as the player chose, and shows a whole arena while a boss stands', () => {
    const w = makeWorld(5), view = new ViewDistance();
    const height = (seconds: number) => { let z = 1; for (let t = 0; t < seconds; t += DT) z = view.update(DT, w); return ISO.viewHeight / z; };
    expect(height(DT)).toBeCloseTo(CAMERA_VIEW.normal, 6);
    view.distance = 'near';
    expect(height(3)).toBeCloseTo(CAMERA_VIEW.near, 1);
    const boss = readyEnemy(w, BIOMES[0].bossId, 6, 0);
    // It opens over about a second, never in a jump.
    expect(height(DT)).toBeLessThan(CAMERA_VIEW.near + 0.3);
    expect(height(3)).toBeCloseTo(CAMERA_VIEW.boss, 1);
    boss.alive = false;
    expect(height(4)).toBeCloseTo(CAMERA_VIEW.near, 1);
  });

  it('leans toward the middle of the room that is being fought in, and lets go after it', () => {
    const w = makeWorld(5), view = new ViewDistance(), room = w.floor.rooms.find((r) => r.type === 'combat')!;
    w.player.x = room.cx + 6;
    w.player.y = room.cy;
    const run = (s: number) => { for (let t = 0; t < s; t += DT) view.update(DT, w); };
    run(1);
    expect(view.x).toBe(0);
    w.rooms.current = room.index;
    w.rooms.state[room.index].phase = 'active';
    run(5);
    expect(view.x).toBeCloseTo(-6 * CAMERA_VIEW.lean.fraction, 1);
    expect(view.y).toBeCloseTo(0, 1);
    w.rooms.state[room.index].phase = 'cleared';
    run(5);
    expect(Math.abs(view.x)).toBeLessThan(0.05);
  });

  it('never closer in a boss fight than the widest choice', () => {
    expect(CAMERA_VIEW.boss).toBeGreaterThanOrEqual(Math.max(...CAMERA_DISTANCES.map((d) => CAMERA_VIEW[d])));
  });

  it('is kept with the settings; a save from before has the normal distance', () => {
    const store = new MemoryStore(), saves = new SaveStore(store), p = saves.load();
    p.settings.cameraDistance = 'far';
    saves.save(p);
    expect(new SaveStore(store).load().settings.cameraDistance).toBe('far');
    (p.settings as { cameraDistance?: unknown }).cameraDistance = 'moon';
    saves.save(p);
    expect(new SaveStore(store).load().settings.cameraDistance).toBe('normal');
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
    // Also when the sigil has to go before the one already there.
    run.loom.fill(null);
    run.loom[0] = 'sigil.rune_burst';
    run.recompile();
    expect(offerNotes(run, ice.id).synergy).toBe('syn.frost_nova');
    expect(joinText(run, ice.id)).toContain('Rune Burst');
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

describe('the light of a warning leaves the body readable (CV-11)', () => {
  it('dims only the ring around a caster\'s feet, never one that marks ground', () => {
    expect(ringGlow({ kind: 'ring', radius: 1.2, actorId: 7 })).toBeLessThan(0.6);
    expect(ringGlow({ kind: 'ring', radius: 1.4, actorId: 0 })).toBe(1);
    expect(ringGlow({ kind: 'ring', radius: 1.2, actorId: 7, hold: true })).toBe(1);
    expect(ringGlow({ kind: 'ring', radius: 5, actorId: 7 })).toBe(1);
    expect(ringGlow({ kind: 'circle', radius: 1.2, actorId: 7 })).toBe(1);
  });
  it('lets a dim body charge fully and a bright one hardly more', () => {
    expect(chargedGlow(0.4, 1)).toBeCloseTo(1, 5);
    expect(chargedGlow(2, 1)).toBeLessThanOrEqual(CHARGED_GLOW.ceiling);
    expect(chargedGlow(3, 1)).toBeLessThan(3.6);
    expect(chargedGlow(3, 0)).toBe(3);
    for (const r of [0.2, 1, 2, 4]) expect(chargedGlow(r, 1)).toBeGreaterThan(r);
  });
});
