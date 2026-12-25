import * as THREE from 'three';
import type { EventDef } from '../data/events';
import { buildProp, hewn, magicMat, paintedMat, piece, polar, ROOT, smooth, tone, warp, wood } from './interactables';
import { mesh, rig, track, type ModelRig } from './models';
import { blob, block, Hand, join, leaves, limb, noise3, put, rock, sculpted, surface, turned, type Pieces, type SurfacePaint, type Vec3 } from './sculpt';

/**
 * The places that ask the hero something (data/events.ts), one model per presentation. Each tells its own small story
 * without the text: a hook worn bright by hands, a list cut in stone, a wall with a slot left open. A rig's parts named
 * `after.<answer>` appear, and `before.<answer>` disappear, once that answer was given (settleAnswer).
 */
export type EventPlace = Exclude<EventDef['presentation'], 'gate'>;

const STONE: SurfacePaint = { base: 0xa3aa92, mottle: 0x6d755f, mottleSize: 4, moss: 0x4e6638, mossCover: 0.5, foot: 0x263027, footHeight: 0.2, edge: 0.4 };
/** Parts turned to the camera are turned from the key light: a trace of their own color keeps them readable. */
const FILL = 0.16;
const MOSSY = { light: 0x6f8a4a, dark: 0x24341f };

export function buildEventPlace(kind: EventPlace, color: number): ModelRig {
  if (kind === 'shrine') return buildProp('shrine', color);
  const r = rig(kind === 'lampPost' ? 2.2 : 1.6);
  const [painted, glow] = [paintedMat(), magicMat(color, 2.2)];
  track(r, painted, glow);
  r.glow.push(glow);
  const g = sculpted(`event.${kind}`, MAKE[kind]);
  r.body.add(mesh(g.painted, painted), mesh(g.glow, glow));
  for (const name of Object.keys(g)) {
    if (name === 'painted' || name === 'glow') continue;
    const part = new THREE.Group();
    // What an answer lights stays lit: its material is not among the ones the view dims.
    const steady = name.startsWith('after.') ? magicMat(color, 2.6) : glow;
    if (steady !== glow) track(r, steady);
    part.add(mesh(g[name], name.startsWith('before.') ? painted : steady));
    part.visible = !name.startsWith('after.');
    if (name === 'float') part.position.y = 1;
    r.parts[name] = part;
    r.body.add(part);
  }
  return r;
}

/** Shows what the given answer changed about the place. */
export function settleAnswer(r: ModelRig, answer: string): void {
  if (r.parts[`after.${answer}`]) r.parts[`after.${answer}`].visible = true;
  if (r.parts[`before.${answer}`]) r.parts[`before.${answer}`].visible = false;
}

const flameTone = (p: THREE.Vector3, _n: THREE.Vector3, out: THREE.Color) => { out.setScalar(0.75 + 0.5 * smooth(0.5 - p.y * 4)); };
const moss = (at: Vec3, size: Vec3, seed: number) => piece(leaves(size, 12, 0.13, MOSSY, { seed, droop: 0.4 }), (_p, n, out) => out.set(MOSSY.dark).lerp(tone(MOSSY.light), smooth(0.3 + n.y * 0.7))).translate(...at);

// ---------------------------------------------------------------- a lamp for the road

/** A crooked post with one iron arm. The hook is empty and bright from use; the jar of oil and the coins wait below. */
function lampPost(): Pieces {
  const hand = new Hand(31);
  const HOOK: Vec3 = [0.53, 1.52, 0.1];
  const iron: SurfacePaint = { base: 0x85807a, mottle: 0x5a4538, mottleSize: 9, edge: 0.5 };
  const painted = [
    piece(limb([[0, -0.05, 0], [0.05, 0.55, 0.02], [-0.04, 1.15, 0], [0.03, 1.72, 0.01], [-0.02, 2.12, 0]], [0.2, 0.15, 0.135, 0.13, 0.1], { sides: 7, rings: 12, ridge: 0.14, ridges: 3, twist: 0.5, knots: 0.16, seed: 31 }), surface({ ...ROOT, base: 0x9a7b58, moss: 0x4e6638, mossCover: 0.3, footHeight: 0.35 }), FILL),
    // The arm goes through the post, wedged; the hook turns up at its end.
    piece(limb([[-0.17, 1.83, -0.03], [0.05, 1.86, 0.01], [0.32, 1.93, 0.06], [0.52, 1.85, 0.1], [0.56, 1.66, 0.1], [HOOK[0], HOOK[1], HOOK[2]], [0.44, 1.52, 0.09], [0.41, 1.6, 0.09]], [0.045, 0.055, 0.05, 0.046, 0.04, 0.04, 0.034, 0.018], { sides: 6, rings: 20 }),
      (p, n, out) => { surface(iron)(p, n, out); out.lerp(tone(0xf0dcae), smooth((1.72 - p.y) * 9)); }, (p) => FILL + 0.3 * smooth((1.72 - p.y) * 9)),
    piece(limb([[0.04, 1.42, 0.02], [0.2, 1.62, 0.05], [0.34, 1.9, 0.07]], [0.035, 0.042, 0.03], { sides: 5, rings: 5 }), surface(iron), FILL),
    piece(put(block(0.11, 0.2, 0.05, { taper: 0.5, wear: 0.01, seed: 5 }), [-0.13, 1.76, 0.05], [0, 0, 0.5]), wood(0.2, 'y', 5)),
    // The jar: a clay belly with a broken lip.
    piece(warp(turned([[0.1, 0], [0.18, 0.08], [0.2, 0.2], [0.14, 0.32], [0.1, 0.36], [0.125, 0.41], [0.09, 0.415], [0.08, 0.36], [0, 0.345]], 11, { wobble: 0.04, seed: 7 }), (p) => { if (p.y > 0.38 && p.x > 0.05) p.y -= 0.045; }).translate(0.5, 0, 0.26),
      surface({ base: 0xa8714c, mottle: 0x5f3b2a, mottleSize: 6, foot: 0x2a201a, footHeight: 0.12, edge: 0.3 }), FILL, 26),
    // Tallies cut in the post, one for every lamp that hung here, and a rag tied by somebody.
    ...Array.from({ length: 7 }, (_, i) => piece(put(block(0.09, 0.018, 0.016, { chamfer: 0.002, seed: i }), [0.012 - i * 0.008 + hand.off(0.006), 0.8 + i * 0.05, 0.142], [0, 0, 0.35 + hand.off(0.1)]), 0xd9c69a, 0.25)),
    piece(limb(Array.from({ length: 12 }, (_, i) => polar(i * 1.1, 0.15, 1.27 + i * 0.012)), [0.022, 0.03, 0.022], { sides: 4, rings: 22 }), 0xb8604e, FILL),
    piece(limb([polar(0.2, 0.15, 1.32), polar(0.1, 0.23, 1.18), polar(0.3, 0.2, 1.0), polar(0.1, 0.25, 0.84)], [0.03, 0.055, 0.05, 0.01], { sides: 4, rings: 6, flat: 0.35 }), 0xa8553f, FILL),
  ];
  for (let i = 0; i < 6; i++) {
    const a = 0.3 + (i / 6) * Math.PI * 2;
    painted.push(piece(rock(hand.range(0.13, 0.2), { seed: 40 + i, cuts: 8, detail: 1 }), surface({ ...STONE, seed: 40 + i }), 0, 16).translate(...polar(a, 0.23, -0.02)));
  }
  painted.push(moss([-0.2, 0.12, 0.14], [0.17, 0.07, 0.13], 51));
  // Coins nobody came back for, around the jar.
  const coins = Array.from({ length: 13 }, (_, i) => {
    const at = polar(i * 2.4, 0.2 + (i % 4) * 0.055, 0.004 + (i % 3) * 0.012);
    return piece(put(turned([[0.05, 0], [0.05, 0.014], [0, 0.017]], 7), [0.5 + at[0], at[1], 0.3 + at[2]], [hand.off(0.35), 0, hand.off(0.35)]), (_p, n, out) => out.set(0xffb648).multiplyScalar(n.y > 0.5 ? 1 : 0.45), 0.55, 30);
  });
  // Oil in the jar: the one light until a lamp hangs.
  const oil = piece(turned([[0.085, 0.366], [0.04, 0.37], [0, 0.372]], 9).translate(0.5, 0, 0.26), (p, _n, out) => out.setScalar(0.5 + 0.4 * noise3(p.x * 30, 0, p.z * 30, 2)), 1, 60);
  const [hx, hy, hz] = HOOK;
  const cage = (p: Vec3[], w: number) => piece(limb(p.map(([x, y, z]): Vec3 => [hx + x, hy + y, hz + z]), [w, w], { sides: 4, rings: p.length * 2 }), (_p, _n, out) => out.setScalar(0.02), 1);
  const lamp = [
    cage([[0, 0, 0], [0, -0.09, 0]], 0.012),
    ...[0, 1, 2, 3].map((i) => { const [x, , z] = polar(0.4 + i * (Math.PI / 2), 1, 0); return cage([[x * 0.04, -0.09, z * 0.04], [x * 0.165, -0.2, z * 0.165], [x * 0.165, -0.52, z * 0.165], [x * 0.08, -0.6, z * 0.08]], 0.016); }),
    piece(turned([[0.15, -0.19], [0.05, -0.1], [0, -0.08]], 8).translate(hx, hy, hz), (_p, _n, out) => out.setScalar(0.03), 1),
    piece(turned([[0, -0.62], [0.13, -0.6], [0.18, -0.53], [0, -0.52]], 8).translate(hx, hy, hz), (_p, _n, out) => out.setScalar(0.03), 1),
    piece(turned([[0, -0.17], [0.1, -0.13], [0.145, -0.03], [0.11, 0.08], [0.04, 0.16], [0, 0.19]], 9), flameTone, 1, 60).translate(hx, hy - 0.36, hz),
  ];
  return { painted: join(painted), glow: oil, 'before.coins': join(coins), 'after.hang': join(lamp) };
}

// ---------------------------------------------------------------- a voice calling names

/** Three leaning stones with a list cut in them; most names are struck out. What reads them hangs in the gap. */
function callingStone(): Pieces {
  const hand = new Hand(47);
  const painted: THREE.BufferGeometry[] = [];
  const lines: THREE.BufferGeometry[] = [];
  const SLABS = [
    { at: [-0.44, -0.06, -0.1], turn: 0.32, lean: 0.05, w: 0.52, h: 1.42, rows: 5 },
    { at: [0.42, -0.06, -0.16], turn: -0.3, lean: -0.08, w: 0.46, h: 1.12, rows: 4 },
    { at: [0.02, -0.06, -0.52], turn: 0.04, lean: 0.03, w: 0.62, h: 1.68, rows: 0 },
  ] as const;
  SLABS.forEach((s, k) => {
    const set = (g: THREE.BufferGeometry) => put(g, [...s.at], [-0.05, s.turn, s.lean]);
    painted.push(set(piece(block(s.w, s.h, 0.2, { chamfer: 0.045, wear: 0.05, taper: 0.22, seed: 60 + k }), surface({ ...STONE, base: 0xb4b9a0, seed: 60 + k, mossCover: 0.35 }), 0.34)));
    for (let row = 0; row < s.rows; row++) {
      const y = s.h * 0.84 - row * 0.2;
      const half = s.w * 0.33 * (0.75 + 0.25 * noise3(row * 3, k, 0, 9));
      // A name is three or four short strokes; the list still waits for one answer on each stone.
      const waiting = row === (k ? 2 : 3);
      let x = -half;
      while (x < half - 0.03) {
        const l = hand.range(0.07, 0.13);
        const stroke = put(limb([[-l / 2, 0, 0], [l / 2, 0, 0]], [0.03, 0.022], { sides: 4, rings: 1 }), [x + l / 2, y + hand.off(0.012), 0.102], [0, 0, hand.off(0.25)]);
        if (waiting) lines.push(set(piece(stroke, 0xffffff, 1)));
        else painted.push(set(piece(stroke, 0x20261f)));
        x += l + 0.05;
      }
      if (!waiting) painted.push(set(piece(put(limb([[-half, 0, 0], [half, 0, 0]], [0.012, 0.007], { sides: 3, rings: 1 }), [0, y + 0.006, 0.132], [0, 0, hand.off(0.06)]), 0xb9b190, 0.1)));
    }
  });
  // The step where people stood to answer, hollowed by feet.
  painted.push(piece(warp(block(0.84, 0.13, 0.46, { chamfer: 0.04, wear: 0.03, seed: 71 }), (p) => { if (p.y > 0.1) p.y -= 0.045 * Math.exp(-(p.x * p.x + p.z * p.z) * 14); }).translate(0, -0.01, 0.34), surface({ ...STONE, base: 0x979d86, seed: 71 }), FILL * 0.5));
  for (let i = 0; i < 6; i++) painted.push(piece(rock(hand.range(0.08, 0.15), { seed: 80 + i, cuts: 7, detail: 1 }), surface({ ...STONE, seed: 80 + i }), 0, 16).translate(...polar(1.1 + i * 0.86, 0.68 + hand.off(0.07), -0.02)));
  painted.push(
    piece(limb([[-0.86, -0.02, 0.1], [-0.66, 0.1, 0.16], [-0.62, 0.42, 0.06], [-0.5, 0.78, 0.05], [-0.56, 1.05, 0.0], [-0.42, 1.24, 0.02]], [0.02, 0.055, 0.045, 0.036, 0.026, 0.006], { sides: 5, rings: 11, knots: 0.2, seed: 8 }), surface({ ...ROOT, seed: 8 }), FILL),
    moss([0.46, 1.05, -0.15], [0.2, 0.07, 0.12], 91), moss([0, 1.6, -0.55], [0.26, 0.09, 0.13], 92), moss([-0.72, 0.06, 0.26], [0.17, 0.08, 0.14], 93),
  );
  // The voice: three arcs of breath leaving the gap between the stones.
  const ring = (rad: number, y: number, open: number) => piece(limb(Array.from({ length: 11 }, (_, i) => { const a = open - 0.75 + (i / 10) * 1.5; return [Math.cos(a) * rad, y + Math.sin(a) * rad, 0.02 * Math.sin(a * 3)] as Vec3; }), [0.004, 0.022, 0.028, 0.022, 0.004], { sides: 4, rings: 12 }), (_p, _n, out) => out.setScalar(0.7), 1, 60);
  return { painted: join(painted), glow: join(lines), float: join([ring(0.1, 0, 0), ring(0.21, 0, 0), ring(0.32, 0, 0), ring(0.1, 0, Math.PI), ring(0.21, 0, Math.PI), ring(0.32, 0, Math.PI)]) };
}

// ---------------------------------------------------------------- a stone for the wall

/** A dry-stone wall that stops at the knee, one slot open on top, and the things people gave when stones ran out. */
function openWall(): Pieces {
  const hand = new Hand(83);
  const painted: THREE.BufferGeometry[] = [];
  const bend = (x: number) => -0.3 + 0.22 * x * x;
  const COURSES = [{ n: 5, y: 0, h: 0.24, from: -0.95 }, { n: 5, y: 0.22, h: 0.2, from: -0.88 }, { n: 4, y: 0.4, h: 0.2, from: -0.92 }, { n: 2, y: 0.58, h: 0.19, from: -0.86 }];
  COURSES.forEach((c, row) => {
    let x = c.from;
    for (let i = 0; i < c.n; i++) {
      const w = hand.range(0.3, 0.42);
      // The slot: the third stone of the third course was never laid.
      if (!(row === 2 && i === 2)) painted.push(put(hewn(w - 0.012, c.h + hand.off(0.015), 0.34 + hand.off(0.03), { chamfer: 0.035, wear: 0.035, seed: 100 + row * 9 + i }, { ...STONE, foot: 0x263027, footHeight: row ? 0 : 0.2, mossCover: row > 1 ? 0.6 : 0.25, seed: 100 + row * 9 + i }, (row * 3 + i) % 5 === 1), [x + w / 2, c.y, bend(x + w / 2)], [hand.off(0.03), -0.4 * (x + w / 2), hand.off(0.03)]));
      x += w;
    }
  });
  painted.push(moss([-0.66, 0.78, -0.2], [0.22, 0.08, 0.15], 111), moss([0.74, 0.44, -0.16], [0.18, 0.07, 0.14], 112));
  // The pile: a boot, a bowl, a spoon, a wooden horse, a comb, folded cloth.
  const plank = (l: number, seed: number) => wood(l, 'x', seed);
  painted.push(
    piece(limb([[0.18, 0.3, 0.3], [0.19, 0.16, 0.3], [0.2, 0.06, 0.32], [0.24, 0.045, 0.45], [0.25, 0.04, 0.52]], [0.075, 0.07, 0.075, 0.06, 0.03], { sides: 7, rings: 9 }), surface({ base: 0x6b4630, mottle: 0x2f1d14, mottleSize: 8, foot: 0x1c130e, footHeight: 0.05 }), FILL),
    piece(warp(turned([[0.06, 0], [0.13, 0.05], [0.16, 0.12], [0.14, 0.12], [0.1, 0.06], [0, 0.04]], 10, { wobble: 0.03, seed: 3 }), (p) => { p.y += p.x * 0.25; }).translate(0.53, 0.02, 0.36), plank(0.3, 3), FILL, 40),
    piece(limb([[0.46, 0.1, 0.4], [0.58, 0.17, 0.42], [0.74, 0.24, 0.46]], [0.045, 0.014, 0.016], { sides: 5, rings: 6, flat: 0.5 }), 0xc79c6a, FILL),
    // The horse: a body, a neck, four legs, one short.
    piece(put(block(0.24, 0.1, 0.09, { chamfer: 0.025, wear: 0.012, seed: 6 }), [-0.24, 0.11, 0.36], [0, 0.5, 0.05]), plank(0.24, 6), FILL),
    piece(limb([[-0.32, 0.18, 0.41], [-0.38, 0.3, 0.44], [-0.44, 0.3, 0.48]], [0.045, 0.036, 0.022], { sides: 5, rings: 5 }), plank(0.2, 7), FILL),
    ...[[-0.33, 0.44], [-0.36, 0.38], [-0.16, 0.34]].map(([x, z], i) => piece(limb([[x, 0.14, z], [x + 0.005 * i, 0, z]], [0.022, 0.017], { sides: 4, rings: 1 }), 0x8a5c38, FILL)),
    piece(put(block(0.3, 0.06, 0.24, { chamfer: 0.025, wear: 0.02, seed: 9 }), [0.02, 0, 0.5], [0, -0.3, 0]), 0x7e4b52, FILL), piece(put(block(0.27, 0.05, 0.21, { chamfer: 0.022, wear: 0.02, seed: 10 }), [0.03, 0.058, 0.5], [0, -0.2, 0]), 0x9a6a5c, FILL),
    piece(put(new THREE.TorusGeometry(0.05, 0.014, 5, 12), [0.03, 0.125, 0.51], [1.3, 0, 0.3]), 0xe8b75a, 0.35, 60),
  );
  // Script left behind on two scraps among the things: what the wall takes.
  const scrap = (at: Vec3, turn: Vec3, s: number) => piece(put(block(0.13, 0.17, 0.035, { chamfer: 0.012, wear: 0.012, taper: 0.2, seed: 12 }), at, turn, s), (_p, n, out) => out.setScalar(Math.abs(n.z) > 0.6 ? 0.35 : 0.9), 1);
  const tablet = [
    piece(put(block(0.24, 0.24, 0.13, { chamfer: 0.035, wear: 0.02, taper: 0.12, seed: 13 }), [0.02, 0.41, -0.2], [0, 0, 0.06]), (p, _n, out) => out.setScalar(0.12 + 0.12 * noise3(p.x * 14, p.y * 14, p.z * 14, 3)), 1),
    ...([[[0.02, 0.6], [0.03, 0.46]], [[0.02, 0.6], [0.09, 0.55]], [[0.09, 0.55], [-0.04, 0.5]]] as const).map(([a, b]) => piece(limb([[a[0], a[1], -0.13], [b[0], b[1], -0.13]], [0.016, 0.012], { sides: 4, rings: 1 }), 0xffffff, 1)),
    piece(blob([0.05, 0.05, 0.05], { detail: 0, seed: 2 }).translate(0.02, 0.72, -0.2), 0xffffff, 0.9, 60),
  ];
  return { painted: join(painted), glow: join([scrap([0.38, 0.05, 0.56], [-0.9, 0.3, 0.2], 1), scrap([-0.06, 0.13, 0.42], [-1.2, -0.5, 0.5], 0.85)]), 'after.leave': join(tablet) };
}

const MAKE: Record<Exclude<EventPlace, 'shrine'>, () => Pieces> = { lampPost, callingStone, openWall };
