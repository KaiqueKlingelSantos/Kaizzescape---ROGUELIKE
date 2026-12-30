import * as THREE from 'three';
import { GEAR, getGear, type GearSlot, type WeaponClass } from '../data/gear';
import { CARRY } from '../data/gearVfx';
import { metalMat, paintedMat, piece as painted, smooth } from './interactables';
import { mesh, rig, track, type ModelRig } from './models';
import { blob, block, join, limb, plate, put, sculpted, surface, turned, type Paint, type Pieces, type SurfacePaint, type Vec3 } from './sculpt';

/**
 * Weapons and equipment in the world: what lies on the floor, hangs from the hero and goes through a strike. One form to
 * a weapon class and to a slot, in the color of the very piece; a legendary keeps a light in it. A weapon is held at its
 * origin and points along +y; the rest stand on the origin. One mesh, one material: a piece costs one draw.
 */
const DARK: SurfacePaint = { base: 0x4a3626, mottle: 0x22180f, mottleSize: 9 };
const WOOD: SurfacePaint = { base: 0x7c5a3a, mottle: 0x3c2817, mottleSize: 6 };
const GOLD: SurfacePaint = { base: 0xc79a4a, mottle: 0x72501f, mottleSize: 8, edge: 0.4 };
const PAPER: SurfacePaint = { base: 0xd8c8a0, mottle: 0xa08c62, mottleSize: 12 };

/** Small things seen from above, half of them turned from the light: each keeps a trace of its own color. */
const FILL = 0.2;
const piece = (g: THREE.BufferGeometry, how: Paint | number, glow = 0, crease = 32): THREE.BufferGeometry => painted(g, how, Math.max(FILL, glow), crease);

const deeper = (hex: number, k: number) => new THREE.Color(hex).multiplyScalar(k).getHex();

function grip(from: number, to: number, r: number): THREE.BufferGeometry[] {
  const n = 5;
  return [
    piece(limb([[0, from, 0], [0, to, 0]], [r, r], { sides: 6, rings: 2 }), surface(DARK)),
    ...Array.from({ length: n }, (_, i) => piece(put(new THREE.TorusGeometry(r * 1.05, r * 0.22, 3, 7), [0, from + ((i + 0.5) / n) * (to - from), 0], [Math.PI / 2, 0, 0]), surface(PAPER))),
  ];
}

type Maker = (main: SurfacePaint, glow: number) => THREE.BufferGeometry[];

const knife: Maker = (m, g) => [
  piece(put(plate(0.62, [0.045, 0.06, 0.045, 0.003], 0.035, { cols: 2 }), [0, 0.08, 0]), surface(m), g),
  piece(put(limb([[-0.09, 0, 0], [0, -0.02, 0], [0.09, 0, 0]], [0.012, 0.025, 0.012], { sides: 4, rings: 4 }), [0, 0.07, 0]), surface(GOLD)),
  piece(put(limb([[0, -0.15, 0], [0, 0.05, 0]], [0.026, 0.022], { sides: 6, rings: 2 }), [0, 0, 0]), surface(DARK)),
  piece(put(blob([0.03, 0.03, 0.03], { detail: 1, lump: 0.05 }), [0, -0.16, 0]), surface(GOLD), g),
];
/** Two covers and two leaves of pages about a spine that runs along +y; the writing faces +z. */
const openBook: Maker = (m, g) => [
  ...[-1, 1].flatMap((s) => [
    piece(put(block(0.36, 0.5, 0.035, { chamfer: 0.01, wear: 0.005, seed: s + 2 }), [s * 0.19, 0, 0.03], [0, -s * 0.28, 0]), surface(m)),
    piece(put(block(0.32, 0.45, 0.05, { chamfer: 0.012, wear: 0 }), [s * 0.17, 0.025, 0.068], [0, -s * 0.24, 0]), surface(PAPER), 0.3),
    ...[0.1, 0.17, 0.24, 0.31, 0.38].map((y, i) => piece(put(block(0.2 - 0.03 * ((i * 7 + s) & 3), 0.014, 0.006, { chamfer: 0, wear: 0 }), [s * 0.17, y, 0.1], [0, -s * 0.24, 0]), 0x4a3340)),
    piece(put(block(0.07, 0.07, 0.05, { chamfer: 0.01, wear: 0 }), [s * 0.34, 0.44, 0.075], [0, -s * 0.28, 0]), surface(GOLD), g),
  ]),
  piece(limb([[0, -0.01, 0], [0, 0.51, 0]], [0.035, 0.035], { sides: 6, rings: 1 }), surface(m), g),
];

const WEAPONS: Record<WeaponClass, Maker> = {
  sword: (m, g) => [
    piece(put(plate(1.12, [0.075, 0.085, 0.08, 0.072, 0.05, 0.004], 0.045, { cols: 2 }), [0, 0.14, 0]), surface(m), g),
    piece(limb([[-0.24, 0.17, 0], [-0.1, 0.12, 0], [0, 0.11, 0], [0.1, 0.12, 0], [0.24, 0.17, 0]], [0.018, 0.032, 0.04, 0.032, 0.018], { sides: 5, rings: 6 }), surface(GOLD)),
    ...grip(-0.16, 0.1, 0.028),
    piece(put(blob([0.05, 0.05, 0.05], { detail: 1, lump: 0.05 }), [0, -0.2, 0]), surface(GOLD), g),
  ],
  dagger: (m, g) => [-1, 1].flatMap((s) => [
    piece(put(plate(0.62, [0.045, 0.06, 0.045, 0.003], 0.035, { cols: 2 }), [s * 0.11, 0.08, s * 0.03], [0, 0, -s * 0.2]), surface(m), g),
    piece(put(limb([[-0.09, 0, 0], [0, -0.02, 0], [0.09, 0, 0]], [0.012, 0.025, 0.012], { sides: 4, rings: 4 }), [s * 0.1, 0.07, s * 0.03], [0, 0, -s * 0.2]), surface(GOLD)),
    piece(put(limb([[0, -0.17, 0], [0, 0.05, 0]], [0.026, 0.022], { sides: 6, rings: 2 }), [s * 0.1, 0.02, s * 0.03], [0, 0, -s * 0.2]), surface(DARK)),
  ]),
  axe: (m, g) => [
    piece(limb([[0, -0.62, 0], [0.012, 0, 0], [0, 0.78, 0]], [0.026, 0.03, 0.036], { sides: 6, rings: 6, knots: 0.06, seed: 9 }), surface(WOOD)),
    // The blade hangs to one side of the shaft, wide at its edge; a short beak answers it on the other.
    piece(put(plate(0.36, [0.1, 0.12, 0.19, 0.27, 0.3, 0.27], 0.07, { cols: 3 }), [0.02, 0.6, 0], [0, 0, -Math.PI / 2]), surface(m), g),
    piece(put(plate(0.2, [0.07, 0.05, 0.004], 0.06, { cols: 2 }), [-0.02, 0.6, 0], [0, 0, Math.PI / 2]), surface(m), g),
    piece(put(turned([[0.045, -0.13], [0.06, -0.06], [0.06, 0.06], [0.045, 0.13], [0.02, 0.2]], 7), [0, 0.6, 0]), surface(GOLD)),
    ...grip(-0.5, -0.24, 0.032),
    piece(put(blob([0.045, 0.04, 0.045], { detail: 1, lump: 0.05 }), [0, -0.64, 0]), surface(GOLD), g),
  ],
  staff: (m, g) => [
    piece(limb([[0, -0.75, 0], [0.015, -0.2, 0], [-0.012, 0.3, 0], [0, 0.7, 0]], [0.026, 0.032, 0.034, 0.042], { sides: 6, rings: 10, knots: 0.12, seed: 4 }), surface(WOOD)),
    ...[-1, 1].map((s) => piece(limb([[0, 0.66, 0], [s * 0.16, 0.78, 0], [s * 0.18, 0.98, 0], [s * 0.05, 1.12, 0]], [0.036, 0.034, 0.026, 0.006], { sides: 5, rings: 8 }), surface(WOOD))),
    piece(put(turned([[0, -0.12], [0.075, -0.02], [0.075, 0.03], [0, 0.12]], 7), [0, 0.92, 0]), surface(m), Math.max(0.35, g), 20),
    piece(put(new THREE.TorusGeometry(0.045, 0.016, 4, 9), [0, 0.6, 0], [Math.PI / 2, 0, 0]), surface(GOLD)),
  ],
  grimoire: (m, g) => [
    piece(put(block(0.4, 0.5, 0.045, { chamfer: 0.012, wear: 0.006 }), [0, 0, 0.065]), surface(m)),
    piece(put(block(0.4, 0.5, 0.045, { chamfer: 0.012, wear: 0.006, seed: 2 }), [0, 0, -0.065]), surface(m)),
    piece(put(block(0.35, 0.44, 0.1, { chamfer: 0.004, wear: 0 }), [0.012, 0.03, 0]), surface(PAPER)),
    piece(put(limb([[0, 0, 0], [0, 0.5, 0]], [0.065, 0.065], { sides: 7, rings: 1 }), [-0.19, 0, 0], [0, 0, 0], [0.6, 1, 1.15]), surface(m)),
    piece(put(turned([[0, -0.07], [0.055, 0], [0, 0.07]], 4), [0.02, 0.25, 0.09], [0, 0, 0], [1, 1, 0.45]), surface(GOLD), Math.max(0.5, g), 10),
    ...([[0.19, 0.03], [0.19, 0.47], [-0.17, 0.03], [-0.17, 0.47]] as const).map(([x, y]) => piece(put(block(0.07, 0.07, 0.155, { chamfer: 0.012, wear: 0 }), [x * 0.94, y - 0.035, 0]), surface(GOLD))),
  ],
  spear: (m, g) => [
    piece(limb([[0, -0.8, 0], [0, 0.72, 0]], [0.022, 0.028], { sides: 6, rings: 3 }), surface(WOOD)),
    piece(put(plate(0.52, [0.03, 0.095, 0.07, 0.035, 0.002], 0.05, { cols: 2 }), [0, 0.76, 0]), surface(m), g),
    piece(put(turned([[0.03, -0.1], [0.05, -0.02], [0.045, 0.05], [0.02, 0.08]], 7), [0, 0.74, 0]), surface(GOLD)),
    piece(limb([[-0.14, 0.7, 0], [0, 0.66, 0], [0.14, 0.7, 0]], [0.006, 0.022, 0.006], { sides: 4, rings: 4 }), surface(m)),
    ...grip(-0.16, 0.12, 0.03),
  ],
};

const boot = (x: number, z: number, m: SurfacePaint, g: number): THREE.BufferGeometry[] => [
  piece(put(turned([[0.075, 0.1], [0.075, 0.22], [0.092, 0.4], [0.1, 0.42], [0.08, 0.425], [0.07, 0.4]], 9), [x, 0, z]), surface(m)),
  piece(put(turned([[0.074, 0], [0, -0.02]], 9), [x, 0.405, z]), 0x0c0a0e),
  piece(put(blob([0.082, 0.068, 0.16], { detail: 1, lump: 0.04 }), [x, 0.085, z + 0.06]), surface(m)),
  piece(put(block(0.16, 0.035, 0.32, { chamfer: 0.01, wear: 0.004 }), [x, 0, z + 0.055]), surface(DARK)),
  piece(put(new THREE.TorusGeometry(0.088, 0.016, 4, 10), [x, 0.3, z], [Math.PI / 2, 0, 0]), surface(GOLD), g),
];

const WORN: Record<Exclude<GearSlot, 'weapon'>, Maker> = {
  head: (m, g) => [
    piece(turned([[0.2, 0], [0.225, 0.12], [0.215, 0.24], [0.14, 0.36], [0, 0.4]], 12), surface(m), 0, 40),
    piece(turned([[0.2, 0.17], [0.243, 0.18], [0.243, 0.225], [0.2, 0.24]], 12), surface(GOLD)),
    piece(put(block(0.3, 0.05, 0.06, { chamfer: 0.01, wear: 0 }), [0, 0.1, 0.19]), 0x08080c),
    piece(limb([[0, 0.2, 0.235], [0, 0.34, 0.17], [0, 0.42, 0], [0, 0.35, -0.16]], [0.018, 0.024, 0.024, 0.01], { sides: 4, rings: 8 }), surface(GOLD), g),
  ],
  body: (m, g) => [
    // Skirt, waist, chest and a dark collar; the shoulders lie on it like plates, not beside it.
    piece(put(turned([[0.235, 0], [0.19, 0.1], [0.155, 0.17], [0.2, 0.3], [0.215, 0.4], [0.15, 0.49], [0.095, 0.52], [0.085, 0.56], [0.07, 0.56]], 14), [0, 0, 0], [0, 0, 0], [1, 1, 0.66]), surface(m), 0, 40),
    piece(put(turned([[0.072, 0], [0, -0.03]], 10), [0, 0.55, 0], [0, 0, 0], [1, 1, 0.66]), 0x0c0a0e),
    ...[-1, 1].flatMap((s) => [
      piece(put(turned([[0.13, 0], [0.12, 0.04], [0.07, 0.085], [0, 0.1]], 9), [s * 0.185, 0.385, 0], [0, 0, -s * 0.95], [0.72, 0.8, 0.92]), surface(m)),
      piece(put(turned([[0.13, 0], [0.12, 0.04], [0.07, 0.085], [0, 0.1]], 9), [s * 0.225, 0.3, 0], [0, 0, -s * 1.1], [0.6, 0.6, 0.8]), surface(m)),
      piece(put(plate(0.2, [0.05, 0.045, 0.02], 0.02, { cols: 2 }), [s * 0.1, 0.02, 0.15], [0.12, 0, s * 0.08]), surface(DARK)),
    ]),
    piece(put(turned([[0.155, 0], [0.175, 0.01], [0.175, 0.045], [0.155, 0.055]], 14), [0, 0.145, 0], [0, 0, 0], [1, 1, 0.7]), surface(DARK)),
    piece(put(turned([[0, -0.06], [0.05, 0], [0, 0.06]], 4), [0, 0.36, 0.145], [-0.15, 0, 0], [1, 1, 0.5]), surface(GOLD), Math.max(0.35, g), 10),
  ],
  hands: (m, g) => [
    piece(put(turned([[0.12, 0], [0.105, 0.05], [0.075, 0.18], [0.07, 0.22]], 9), [0, 0, 0]), surface(m)),
    piece(put(turned([[0.11, 0], [0.13, 0.01], [0.12, 0.045], [0.1, 0.05]], 9), [0, 0, 0]), surface(GOLD), g),
    piece(put(blob([0.095, 0.1, 0.055], { detail: 1, lump: 0.05 }), [0, 0.29, 0]), surface(m)),
    ...[-0.065, -0.022, 0.022, 0.065].map((x, i) => piece(limb([[x, 0.34, 0], [x * 1.25, 0.44, 0.015], [x * 1.35, [0.49, 0.53, 0.52, 0.47][i], 0.045]], [0.025, 0.023, 0.015], { sides: 5, rings: 4 }), surface(m))),
    piece(limb([[0.07, 0.26, 0], [0.13, 0.32, 0.02], [0.15, 0.39, 0.04]], [0.03, 0.026, 0.016], { sides: 5, rings: 4 }), surface(m)),
  ],
  feet: (m, g) => [...boot(-0.12, -0.04, m, g), ...boot(0.12, 0.05, m, g)],
  neck: (m, g) => [
    piece(limb(Array.from({ length: 13 }, (_, i): Vec3 => { const a = -2.5 + (i / 12) * 5; return [Math.sin(a) * 0.17, 0.38 + Math.cos(a) * 0.17, 0]; }), [0.013, 0.013], { sides: 4, rings: 24 }), surface(GOLD)),
    piece(put(turned([[0, -0.13], [0.085, -0.04], [0.09, 0.02], [0.035, 0.1], [0, 0.11]], 8), [0, 0.13, 0], [0, 0, 0], [1, 1, 0.6]), surface(m), Math.max(0.4, g), 25),
    piece(put(new THREE.TorusGeometry(0.095, 0.014, 4, 12), [0, 0.13, 0]), surface(GOLD)),
  ],
  ring: (m, g) => [
    piece(put(new THREE.TorusGeometry(0.15, 0.035, 6, 20), [0, 0.18, 0]), surface(GOLD), 0, 50),
    piece(put(turned([[0, -0.07], [0.075, 0.01], [0.055, 0.05], [0, 0.06]], 7), [0, 0.4, 0]), surface(m), Math.max(0.4, g), 12),
    ...[0, 1, 2, 3].map((i) => piece(put(limb([[0.03, 0, 0], [0.085, 0.05, 0], [0.06, 0.1, 0]], [0.016, 0.014, 0.004], { sides: 4, rings: 4 }), [0, 0.33, 0], [0, (i / 4) * Math.PI * 2, 0]), surface(GOLD))),
  ],
};

/** The authored models (`gearFile.ts`), once their file is here. Until then, and without it, the forms above stand in. */
let authored: ReadonlyMap<string, THREE.BufferGeometry> | null = null;
export function useGearFile(models: ReadonlyMap<string, THREE.BufferGeometry> | null): void {
  authored = models;
}
/** Whether the caller's piece can be drawn as it was painted. */
export const gearAuthored = (): boolean => authored !== null;

/** The form of a piece, as a copy of the caller's own. */
export function gearGeometry(id: string): THREE.BufferGeometry {
  const own = authored?.get(id);
  if (own) return own.clone();
  const def = getGear(id);
  const main: SurfacePaint = { base: def.color, mottle: deeper(def.color, 0.45), mottleSize: 7, edge: 0.55 };
  const glow = def.legendary ? 0.16 : 0;
  return sculpted(id, (): Pieces => ({ all: join(def.weapon ? WEAPONS[def.weapon](main, glow) : WORN[def.slot as Exclude<GearSlot, 'weapon'>](main, glow)) })).all;
}

/** The form at rest on the hero: a book is shut. */
function restGeometry(id: string): THREE.BufferGeometry {
  return authored?.get(`${id}/shut`)?.clone() ?? gearGeometry(id);
}

/** The form in the hand: one knife of a pair, a book lying open; the others as they are. Held at the origin, along +y. */
export function handGeometry(id: string): THREE.BufferGeometry {
  const def = getGear(id);
  if (def.weapon !== 'dagger' && def.weapon !== 'grimoire') return gearGeometry(id);
  const own = authored?.get(`${id}/hand`);
  if (own) return own.clone();
  const main: SurfacePaint = { base: def.color, mottle: deeper(def.color, 0.45), mottleSize: 7, edge: 0.55 };
  const glow = def.legendary ? 0.16 : 0;
  return sculpted(`${id}/hand`, (): Pieces => ({ all: join(def.weapon === 'dagger' ? knife(main, glow) : openBook(main, glow)) })).all;
}

/** Sculpts every form while a floor loads, so no first find pays for it in the middle of play. */
export function sculptGear(): void {
  if (authored) return;
  for (const g of GEAR) {
    gearGeometry(g.id).dispose();
    if (g.weapon) handGeometry(g.id).dispose();
  }
}

export const gearMaterial = (): THREE.MeshStandardMaterial => metalMat(0.35);

/** The square of cloth a found piece lies on, a corner folded over: it was laid down by someone. */
const wrap = (): Pieces => {
  const weave: Paint = (p, n, out) => {
    const hem = Math.max(Math.abs(p.x), Math.abs(p.z)) > 0.31;
    out.set(hem ? 0x80693f : 0x40323c).multiplyScalar(0.7 + 0.45 * smooth(Math.sin(p.x * 19 + Math.sin(p.z * 7) * 2) * 0.5 + 0.5) * smooth(n.y));
  };
  // A quarter turn off the rig's: from the camera it lies as a diamond, like something dropped, not like a tile.
  const q = Math.PI / 4;
  return {
    cloth: join([
      piece(put(plate(0.72, [0.36, 0.33, 0.35, 0.32, 0.35, 0.33, 0.36], 0.018, { cols: 8 }), [0, 0.022, 0.36], [-Math.PI / 2, 0, 0]), weave).rotateY(q),
      piece(put(plate(0.2, [0.15, 0.08, 0.003], 0.016, { cols: 2 }), [0.2, 0.04, 0.24], [-Math.PI / 2, 0, 0]), 0x4c3c46).rotateY(q),
    ]),
  };
};

/**
 * One piece, or the two a boss leaves, over a cloth on the floor (`stand` null) or over the shop's pedestal (`stand` its rig). The part
 * `float` turns and bobs like every other offer.
 */
export function buildGearDrop(items: ReadonlyArray<{ def: string }>, stand: ModelRig | null): ModelRig {
  const r = stand ?? rig(1.2);
  const mat = gearMaterial();
  track(r, mat);
  if (!stand) {
    const cloth = paintedMat();
    track(r, cloth);
    const under = mesh(sculpted('gearWrap', wrap).cloth, cloth);
    under.castShadow = false;
    r.body.add(under);
  }
  const float = new THREE.Group();
  float.position.y = 1;
  items.forEach((it, i) => {
    const def = getGear(it.def);
    const m = mesh(gearGeometry(it.def), mat);
    // Weapons hang point up through their middle; the rest are centered on what they are.
    const long = def.weapon && def.weapon !== 'grimoire' && def.weapon !== 'dagger';
    m.scale.setScalar(def.weapon ? (long ? 0.86 : 1.1) : 1.25);
    m.geometry.computeBoundingBox();
    const box = m.geometry.boundingBox!;
    m.position.y = -((box.min.y + box.max.y) / 2) * m.scale.y;
    m.rotation.z = long ? 0.35 : 0;
    // The camera looks down on it: what is worn leans back, so its front is seen and not its top.
    if (!def.weapon || def.weapon === 'grimoire') m.rotation.x = -0.6;
    const side = new THREE.Group();
    side.position.x = items.length > 1 ? (i ? 0.42 : -0.42) : 0;
    side.add(m);
    float.add(side);
  });
  r.body.add(float);
  r.parts.float = float;
  return r;
}

/** The weapon as it hangs on the hero, to be added to the bone its class rests on. */
export function carried(def: string): { mesh: THREE.Mesh; socket: string } {
  const c = CARRY[getGear(def).weapon!];
  const m = new THREE.Mesh(restGeometry(def), gearMaterial());
  m.position.set(...c.pos);
  m.rotation.set(...c.rot);
  m.scale.setScalar(c.scale);
  m.castShadow = true;
  return { mesh: m, socket: `socket_${c.at}` };
}
