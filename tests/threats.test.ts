import { describe, expect, it } from 'vitest';
import { ENEMIES, TRAVELLING_KINDS, type AttackKind } from '../src/data/enemies';
import { IsoCamera } from '../src/render/isoCamera';
import { echoState } from '../src/sim/bossRules';
import type { Actor } from '../src/sim/types';
import type { World } from '../src/sim/world';
import { MAX_THREATS, findThreats, makeThreats, type EdgeBox } from '../src/ui/threats';
import { makeWorld, readyEnemy } from './helpers';

const W = 1280;
const H = 800;
const BOX: EdgeBox = { left: 40, right: W - 40, top: 190, bottom: H - 110 };

function scene() {
  const w = makeWorld(4242);
  const cam = new IsoCamera();
  cam.resize(W, H);
  cam.snap(w.player.x, w.player.y);
  return { w, cam, out: makeThreats() };
}

/** A foe `m` metres up (or down) the screen from the hero, in its attack of that kind, `left` of its windup to go. */
function foe(w: World, cam: IsoCamera, id: string, kind: AttackKind, m: number, left = 0.5, state: 'windup' | 'active' | 'chase' = 'windup'): Actor {
  const a = readyEnemy(w, id, cam.forward.x * m, cam.forward.y * m);
  const attack = a.def!.attacks.find((x) => x.kind === kind)!;
  Object.assign(a.ai!, { state, attack, timer: attack.telegraph * left });
  return a;
}

describe('Marks for threats outside the screen', () => {
  it('marks a travelling attack begun off the screen, on the edge and on its side, filling with the windup', () => {
    const { w, cam, out } = scene();
    const a = foe(w, cam, 'enemy.sporecaster', 'volley', 14, 0.75);
    expect(findThreats(w, cam, W, H, BOX, out)).toBe(1);
    expect(out[0].id).toBe(a.id);
    expect(out[0].progress).toBeCloseTo(0.25, 5);
    expect(out[0].y).toBeCloseTo(BOX.top, 3);
    expect(Math.abs(out[0].x - W / 2)).toBeLessThan(5);
    expect(Math.cos(out[0].angle - -Math.PI / 2)).toBeGreaterThan(0.99);
    a.x = w.player.x - cam.forward.x * 14;
    a.y = w.player.y - cam.forward.y * 14;
    findThreats(w, cam, W, H, BOX, out);
    expect(out[0].y).toBeCloseTo(BOX.bottom, 3);
    a.x = w.player.x + cam.right.x * 30;
    a.y = w.player.y + cam.right.y * 30;
    findThreats(w, cam, W, H, BOX, out);
    expect(out[0].x).toBeCloseTo(BOX.right, 3);
  });

  it('marks nothing on the screen, nothing that only walks, nothing that cannot travel, nothing cancelled or dead', () => {
    const { w, cam, out } = scene();
    foe(w, cam, 'enemy.sporecaster', 'volley', 5);
    foe(w, cam, 'enemy.sporecaster', 'volley', 14, 0.5, 'chase');
    foe(w, cam, 'enemy.barkhide', 'slam', 14);
    foe(w, cam, 'enemy.shaman', 'summon', 14);
    foe(w, cam, 'enemy.sporecaster', 'volley', 14).alive = false;
    expect(findThreats(w, cam, W, H, BOX, out)).toBe(0);
  });

  it('keeps the mark, full, while the attack is live', () => {
    const { w, cam, out } = scene();
    foe(w, cam, 'enemy.executioner', 'charge', 14, 0.5, 'active');
    expect(findThreats(w, cam, W, H, BOX, out)).toBe(1);
    expect(out[0].progress).toBe(1);
  });

  it('for the shades of Your Echo it marks the shade that will throw, not the Echo', () => {
    const { w, cam, out } = scene();
    const a = foe(w, cam, 'enemy.echo', 'hands', 3), hand = (m: number, up: boolean) => ({ x: w.player.x + cam.right.x * m, y: w.player.y + cam.right.y * m, element: null, fireAt: w.time + 0.5, angle: 0, id: 0, up });
    const st = echoState(w, a);
    st.hands = [hand(4, true), hand(30, false)];
    expect(findThreats(w, cam, W, H, BOX, out)).toBe(0);
    st.hands = [hand(4, true), hand(30, true)];
    expect(findThreats(w, cam, W, H, BOX, out)).toBe(1);
    expect(out[0].x).toBeCloseTo(BOX.right, 3);
  });

  it('shows the four most urgent, most urgent first', () => {
    const { w, cam, out } = scene();
    const left = [0.9, 0.2, 0.7, 0.1, 0.5, 0.4];
    for (const l of left) foe(w, cam, 'enemy.sporecaster', 'volley', 14, l);
    expect(findThreats(w, cam, W, H, BOX, out)).toBe(MAX_THREATS);
    expect(out.map((t) => +(1 - t.progress).toFixed(2))).toEqual([0.1, 0.2, 0.4, 0.5]);
  });

  it('every damaging attack is either marked, near its owner, or drawn on the ground where it lands', () => {
    const near = new Set<AttackKind>(['swipe', 'slam', 'implode', 'explode']);
    const atPlayer = new Set<AttackKind>(['rootSlam', 'echoReplay', 'glyph', 'rootwall', 'surge', 'ruled', 'correction', 'seam', 'patch', 'stitch', 'order', 'grasp', 'weapon']);
    for (const e of ENEMIES) for (const atk of e.attacks) {
      if (atk.damage <= 0) continue;
      expect([TRAVELLING_KINDS.has(atk.kind), near.has(atk.kind), atPlayer.has(atk.kind)].filter(Boolean), `${e.id} ${atk.id} (${atk.kind})`).toHaveLength(1);
    }
  });
});
