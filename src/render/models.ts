import * as THREE from 'three';
import type { EnemyShape } from '../data/enemies';
import { mergeStaticOutlined } from './meshMerge';

/**
 * Procedural low-poly models built from primitives (no third-party assets). Each model exposes named
 * parts for animation and a list of materials for hit flash / status tint. Silhouettes are distinct
 * per archetype so enemies read at a glance from the isometric camera.
 */
export interface ModelRig {
  root: THREE.Group;
  body: THREE.Object3D;
  materials: THREE.MeshStandardMaterial[];
  glow: THREE.MeshStandardMaterial[];
  parts: Record<string, THREE.Object3D>;
  /** Inverted-hull outline shells (hidden while the model dissolves in or out). */
  outlines: THREE.Mesh[];
  /** Height of the model's top (health bar anchor). */
  top: number;
}

export function std(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...opts });
  m.userData.baseEmissive = (m.emissive as THREE.Color).clone();
  m.userData.baseIntensity = m.emissiveIntensity;
  return m;
}

export function glowMat(color: number, intensity = 2.5): THREE.MeshStandardMaterial {
  return std(0x000000, { emissive: new THREE.Color(color), emissiveIntensity: intensity, roughness: 0.4 });
}

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

export function rig(top: number): ModelRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  return { root, body, materials: [], glow: [], parts: {}, outlines: [], top };
}

export function track(r: ModelRig, ...mats: THREE.MeshStandardMaterial[]): void {
  for (const m of mats) if (!r.materials.includes(m)) r.materials.push(m);
}

export const ENEMY_OUTLINE = new THREE.MeshBasicMaterial({ color: 0x07060c, side: THREE.BackSide });

/**
 * Inverted-hull outline: a dark back-face shell on every sizeable piece gives enemies a crisp silhouette
 * against any floor color. Returns the shell scale for a piece, or 0 when it gets none.
 */
export function outlineScale(m: THREE.Mesh, thickness = 0.07): number {
  const geo = m.geometry;
  // Flat or double-sided meshes (wings, capes) have no "inside": a back-face shell would show as a solid black copy.
  const mat0 = Array.isArray(m.material) ? m.material[0] : m.material;
  if (geo.type === 'PlaneGeometry' || geo.type === 'ShapeGeometry' || mat0.side === THREE.DoubleSide) return 0;
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const radius = geo.boundingSphere!.radius;
  if (radius < 0.07) return 0;
  // Thin pieces (glow edges, trims, rune rings): a uniformly scaled shell would hide them and overshoot their ends.
  if (!geo.boundingBox) geo.computeBoundingBox();
  const size = geo.boundingBox!.getSize(new THREE.Vector3());
  if (Math.min(size.x, size.y, size.z) < 0.05) return 0;
  return 1 + thickness / radius;
}

/**
 * Enemy models: outlines, then static pieces merged per container (one mesh per material, one outline mesh),
 * which keeps per-enemy draw calls low (docs/PERFORMANCE_REPORT.md §7.7). Animated parts stay separate.
 */
export function buildEnemy(shape: EnemyShape, color: number, accent: number): ModelRig {
  return mergeStaticOutlined(buildEnemyBody(shape, color, accent), ENEMY_OUTLINE, (m) => outlineScale(m));
}

function buildEnemyBody(shape: EnemyShape, color: number, accent: number): ModelRig {
  switch (shape) {
    case 'thornling': return thornling(color, accent);
    case 'sporecaster': return sporecaster(color, accent);
    case 'duskstalker': return duskstalker(color, accent);
    case 'barkhide': return barkhide(color, accent);
    case 'shaman': return shaman(color, accent);
    case 'gloomwing': return gloomwing(color, accent);
    case 'bramblebomb': return bramblebomb(color, accent);
    case 'warden': return warden(color, accent);
    case 'lanternStag': return lanternStag(color, accent);
    case 'lamplighter': return lamplighter(color, accent);
    case 'carillon': return carillon(color, accent);
    case 'crawler': return crawler(color, accent, 6);
    case 'crawlerHalf': return crawler(color, accent, 3);
    case 'echoThief': return echoThief(color, accent);
    case 'morvane': return morvane(color, accent);
    case 'waxTwin': return waxTwin(color, accent);
    case 'standardBearer': return standardBearer(color, accent);
    case 'shieldbearer': return shieldbearer(color, accent);
    case 'executioner': return executioner(color, accent);
    case 'gargoyle': return gargoyle(color, accent);
    case 'bloodHound': return bloodHound(color, accent);
    case 'hemora': return hemora(color, accent);
    case 'wanderingGlyph': return wanderingGlyph(color, accent);
    case 'prismSentinel': return prismSentinel(color, accent);
    case 'bibliophage': return bibliophage(color, accent);
    case 'paperBird': return paperBird(color, accent);
    case 'scribe': return scribe(color, accent);
    case 'archivist': return archivist(color, accent);
    case 'inverseShard': return inverseShard(color, accent);
    case 'lightDevourer': return lightDevourer(color, accent);
    case 'unthreadedWeaver': return unthreadedWeaver(color, accent);
    case 'brokenHourglass': return brokenHourglass(color, accent);
    case 'unraveler': return unraveler(color, accent);
    case 'sovereignCrown': return sovereignCrown(color, accent);
    case 'sovereignMantle': return sovereignMantle(color, accent);
    case 'echo': throw new Error('Your Echo is drawn from the player\'s hero: build it with buildActorModel (render/actorModels.ts)');
  }
}

function eyes(r: ModelRig, glow: THREE.MeshStandardMaterial, y: number, z: number, spread: number, size = 0.05): void {
  for (const s of [-1, 1]) r.body.add(mesh(new THREE.SphereGeometry(size, 6, 4), glow, spread * s, y, z));
}

/**
 * Moves a group's children into the body, keeping their world transforms, and drops the group: pieces that were
 * only grouped to place them (not to animate them) then merge with the body's other static pieces.
 */
function flatten(r: ModelRig, group: THREE.Group): void {
  r.root.updateMatrixWorld(true);
  for (const c of [...group.children]) r.body.attach(c);
  group.removeFromParent();
}

/** Thornling (C8 model pass): a seed pod on root legs with a crown of thorns, two leaf ears and a lit eye slit. */
function thornling(color: number, accent: number): ModelRig {
  const r = rig(1.15);
  const skin = std(color);
  const spike = std(0x2b3d1f);
  const leaf = std(0x7aa548, { roughness: 0.7 });
  const glow = glowMat(accent);
  track(r, skin, spike, leaf, glow);
  r.glow.push(glow);
  const pod = mesh(new THREE.SphereGeometry(0.36, 9, 7), skin, 0, 0.56, 0);
  pod.scale.set(1, 1.2, 0.95);
  r.body.add(pod);
  // Pod seams: two darker ridges from crown to base.
  for (const s of [-1, 1]) {
    const seam = mesh(new THREE.TorusGeometry(0.37, 0.025, 3, 10, Math.PI), spike, 0.12 * s, 0.56, 0);
    seam.rotation.set(0, Math.PI / 2 + 0.35 * s, Math.PI / 2);
    seam.scale.set(1.2, 1, 1);
    r.body.add(seam);
  }
  // The lit eye slit, across the front of the pod.
  r.body.add(mesh(new THREE.BoxGeometry(0.28, 0.045, 0.03), glow, 0, 0.62, 0.34));
  // Crown of thorns: a ring of cones tipped up and out.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const t = mesh(new THREE.ConeGeometry(0.06, 0.32 + (i % 2) * 0.1, 4), spike, Math.cos(a) * 0.2, 0.96, Math.sin(a) * 0.2);
    t.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
    r.body.add(t);
  }
  // Leaf ears: flattened cones swept out to the sides.
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.11, 0.36, 5), leaf, 0.36 * s, 0.82, -0.02);
    ear.scale.set(1, 1, 0.3);
    ear.rotation.z = -1.05 * s;
    r.body.add(ear);
  }
  // Root legs: four bent roots splayed under the pod.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = mesh(new THREE.CylinderGeometry(0.055, 0.025, 0.4, 5), spike, Math.cos(a) * 0.2, 0.16, Math.sin(a) * 0.2);
    leg.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    r.body.add(leg);
  }
  return r;
}

/** Sporecaster (C8 model pass): a spotted cap with gills underneath and glowing spots, a stalk veil and root feet. */
function sporecaster(color: number, accent: number): ModelRig {
  const r = rig(1.5);
  const stem = std(0xcdbfa3);
  const cap = std(color);
  const gill = std(0x8c6f86, { roughness: 0.9 });
  const glow = glowMat(accent, 2.2);
  track(r, stem, cap, gill, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.CylinderGeometry(0.15, 0.22, 0.8, 8), stem, 0, 0.42, 0));
  // The veil: a skirt ring around the upper stalk.
  r.body.add(mesh(new THREE.CylinderGeometry(0.18, 0.3, 0.1, 10), stem, 0, 0.62, 0));
  const capMesh = mesh(new THREE.SphereGeometry(0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), cap, 0, 0.8, 0);
  capMesh.scale.y = 0.75;
  r.body.add(capMesh);
  r.parts.cap = capMesh;
  // Gills: a dark disc under the cap with radial ridges.
  r.body.add(mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.05, 14), gill, 0, 0.79, 0));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const ridge = mesh(new THREE.BoxGeometry(0.34, 0.035, 0.025), gill, Math.cos(a) * 0.3, 0.765, Math.sin(a) * 0.3);
    ridge.rotation.y = -a;
    r.body.add(ridge);
  }
  // Glowing spots over the cap (on the squashed hemisphere: r 0.55, height 0.41).
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.3;
    const polar = i % 2 ? 0.95 : 0.55;
    const x = Math.sin(polar) * Math.cos(a) * 0.55;
    const z = Math.sin(polar) * Math.sin(a) * 0.55;
    const y = 0.8 + Math.cos(polar) * 0.41;
    r.body.add(mesh(new THREE.SphereGeometry(0.055 + (i % 3) * 0.012, 6, 4), glow, x, y, z));
  }
  r.body.add(mesh(new THREE.SphereGeometry(0.075, 6, 4), glow, 0, 1.21, 0));
  eyes(r, glow, 0.5, 0.2, 0.07, 0.04);
  // Root feet: four short splayed roots.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const foot = mesh(new THREE.ConeGeometry(0.06, 0.32, 4), gill, Math.cos(a) * 0.2, 0.06, Math.sin(a) * 0.2);
    foot.rotation.set(Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25);
    r.body.add(foot);
  }
  return r;
}

/** Duskstalker (C8 model pass): digitigrade legs, a spine ridge and two scarf strips added to its mask and blades. */
function duskstalker(color: number, accent: number): ModelRig {
  const r = rig(1.2);
  const skin = std(color, { roughness: 0.5 });
  const blade = std(0x16101f, { metalness: 0.6, roughness: 0.3 });
  const bone = std(0xcfc6e0, { roughness: 0.6 });
  const scarfMat = std(0x5a3f8a, { side: THREE.DoubleSide, roughness: 0.8 });
  const glow = glowMat(accent, 3);
  track(r, skin, blade, bone, scarfMat, glow);
  r.glow.push(glow);
  const torso = mesh(new THREE.ConeGeometry(0.3, 0.8, 5), skin, 0, 0.72, 0);
  torso.rotation.x = 0.35;
  r.body.add(torso);
  r.body.add(mesh(new THREE.OctahedronGeometry(0.2, 0), skin, 0, 1.1, 0.18));
  // Secondary form (Phase 4, audit R2): a pale bone mask gives the dark assassin a light shape that
  // reads against the floor in grayscale.
  const mask = mesh(new THREE.ConeGeometry(0.13, 0.3, 4), bone, 0, 1.12, 0.33);
  mask.rotation.x = Math.PI / 2;
  r.body.add(mask);
  eyes(r, glow, 1.14, 0.42, 0.06, 0.035);
  // Spine ridge: a row of blade-dark spikes down the back.
  for (let i = 0; i < 4; i++) {
    const sp = mesh(new THREE.ConeGeometry(0.045, 0.2 - i * 0.025, 4), blade, 0, 1.02 - i * 0.16, -0.08 - i * 0.07);
    sp.rotation.x = -0.6;
    r.body.add(sp);
  }
  // Digitigrade legs: thigh back, shin forward, a long foot.
  for (const s of [-1, 1]) {
    const thigh = mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.36, 5), skin, 0.14 * s, 0.42, -0.04);
    thigh.rotation.x = -0.6;
    r.body.add(thigh);
    const shin = mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.32, 5), skin, 0.14 * s, 0.18, -0.06);
    shin.rotation.x = 0.55;
    r.body.add(shin);
    r.body.add(mesh(new THREE.BoxGeometry(0.07, 0.04, 0.2), blade, 0.14 * s, 0.02, 0.04));
  }
  for (const s of [-1, 1]) {
    const b = mesh(new THREE.BoxGeometry(0.05, 0.08, 0.7), blade, 0.32 * s, 0.7, 0.3);
    b.rotation.y = -0.3 * s;
    r.body.add(b);
    // Glowing cutting edge along each blade.
    const edge = mesh(new THREE.BoxGeometry(0.018, 0.02, 0.66), glow, 0.32 * s + 0.03 * s, 0.66, 0.31);
    edge.rotation.y = -0.3 * s;
    r.body.add(edge);
  }
  // Two trailing scarf strips from the neck: one pivot, so the lunge read still swings them together.
  const scarf = new THREE.Group();
  scarf.position.set(0, 1.0, -0.2);
  for (const s of [-1, 1]) {
    const strip = mesh(new THREE.PlaneGeometry(0.13, 0.62 + (s > 0 ? 0.12 : 0)), scarfMat, 0.07 * s, -0.33, 0);
    strip.rotation.y = 0.18 * s;
    scarf.add(strip);
  }
  r.body.add(scarf);
  r.parts.cape = scarf;
  return r;
}

/**
 * Barkhide Brute (C8 model pass): a stump golem. A tapered trunk with bark plates and lit cracks, mossy shoulders,
 * shelf fungus, a stump head under a moss cap, and stone fists on root arms.
 */
function barkhide(color: number, accent: number): ModelRig {
  const r = rig(2.05);
  const bark = std(color);
  const moss = std(0x3f6b2e);
  const fungus = std(0xd8c595, { roughness: 0.7 });
  const stone = std(0x6c6f68, { roughness: 0.9 });
  const glow = glowMat(accent, 1.8);
  track(r, bark, moss, fungus, stone, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.CylinderGeometry(0.52, 0.7, 1.3, 8), bark, 0, 0.85, 0));
  // Bark plates standing off the trunk.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const plate = mesh(new THREE.BoxGeometry(0.34, 0.5, 0.08), bark, Math.sin(a) * 0.62, 0.7 + (i % 2) * 0.35, Math.cos(a) * 0.62);
    plate.rotation.set(-0.12, a, (i % 2 ? 0.1 : -0.1));
    r.body.add(plate);
  }
  // Lit cracks: a zigzag down the front of the trunk.
  const crack: Array<[number, number, number, number]> = [[0.05, 1.32, -0.1, 1.05], [-0.1, 1.05, 0.08, 0.78], [0.08, 0.78, -0.04, 0.5]];
  for (const [x0, y0, x1, y1] of crack) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const seg = mesh(new THREE.BoxGeometry(0.045, len, 0.02), glow, (x0 + x1) / 2, (y0 + y1) / 2, 0.62 - ((y0 + y1) / 2 - 0.5) * 0.12);
    seg.rotation.set(-0.12, 0, Math.atan2(x1 - x0, y0 - y1) * -1);
    r.body.add(seg);
  }
  // Mossy shoulders and the stump head under a moss cap.
  for (const s of [-1, 1]) {
    const sh = mesh(new THREE.SphereGeometry(0.34, 7, 5), moss, 0.56 * s, 1.5, 0);
    sh.scale.set(1.1, 0.6, 1);
    r.body.add(sh);
  }
  r.body.add(mesh(new THREE.CylinderGeometry(0.4, 0.48, 0.36, 8), bark, 0, 1.68, 0.06));
  const cap = mesh(new THREE.SphereGeometry(0.42, 8, 5), moss, 0, 1.86, 0.06);
  cap.scale.set(1, 0.45, 1);
  r.body.add(cap);
  eyes(r, glow, 1.7, 0.47, 0.13, 0.05);
  // Shelf fungus on the trunk's sides: light half-discs for the grayscale read.
  for (const [x, y, z, a] of [[-0.5, 1.0, 0.25, -0.8], [0.55, 0.62, 0.2, 0.9], [-0.42, 0.55, -0.4, -2.2]] as const) {
    const f = mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.05, 8, 1, false, 0, Math.PI), fungus, x, y, z);
    f.rotation.y = a;
    r.body.add(f);
  }
  // Root arms ending in stone fists (pivots at the shoulders for the swing).
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(0.8 * s, 1.42, 0.06);
    const upper = mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.85, 6), bark, 0.05 * s, -0.4, 0);
    upper.rotation.z = 0.12 * s;
    arm.add(upper);
    arm.add(mesh(new THREE.DodecahedronGeometry(0.3, 0), stone, 0.1 * s, -0.92, 0.04));
    r.body.add(arm);
    r.parts[s < 0 ? 'armL' : 'armR'] = arm;
  }
  return r;
}

/** Hollow Shaman (C8 model pass): hanging charms, a ragged hem and a carved mask added. */
function shaman(color: number, accent: number): ModelRig {
  const r = rig(2.1);
  const robe = std(color);
  const mask = std(0xd8d2c0);
  const wood = std(0x4a3526);
  const bone = std(0xb8ab90, { roughness: 0.7 });
  const glow = glowMat(accent, 2.6);
  track(r, robe, mask, wood, bone, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.ConeGeometry(0.42, 1.3, 7), robe, 0, 0.75, 0));
  // Ragged hem: torn flaps hanging below the robe.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const flap = mesh(new THREE.ConeGeometry(0.09, 0.26 + (i % 3) * 0.06, 3), robe, Math.cos(a) * 0.38, 0.1, Math.sin(a) * 0.38);
    flap.rotation.set(Math.PI + Math.sin(a) * 0.2, a, Math.cos(a) * 0.2);
    r.body.add(flap);
  }
  // Collar mantle with a glowing trim: breaks the plain cone (secondary form, Phase 4).
  r.body.add(mesh(new THREE.ConeGeometry(0.4, 0.32, 7), robe, 0, 1.2, 0));
  const trim = mesh(new THREE.TorusGeometry(0.33, 0.018, 4, 21), glow, 0, 1.08, 0);
  trim.rotation.x = Math.PI / 2;
  r.body.add(trim);
  // Hanging charms: bone and wood tokens on cords below the collar, two with glowing beads.
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + (i / 4) * 1.8;
    const x = Math.sin(a) * 0.36;
    const z = Math.cos(a) * 0.3;
    r.body.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 3), wood, x, 0.98, z));
    const token = mesh(i % 2 ? new THREE.OctahedronGeometry(0.045, 0) : new THREE.BoxGeometry(0.07, 0.09, 0.02), i % 2 ? glow : bone, x, 0.85, z + 0.01);
    token.rotation.y = a;
    r.body.add(token);
  }
  // The carved mask: a board with a brow ridge, a nose wedge and lit grooves.
  r.body.add(mesh(new THREE.BoxGeometry(0.34, 0.44, 0.1), mask, 0, 1.45, 0.16));
  r.body.add(mesh(new THREE.BoxGeometry(0.36, 0.06, 0.08), mask, 0, 1.55, 0.21));
  r.body.add(mesh(new THREE.ConeGeometry(0.05, 0.16, 3), mask, 0, 1.43, 0.24).rotateX(Math.PI));
  for (const s of [-1, 1]) r.body.add(mesh(new THREE.BoxGeometry(0.02, 0.16, 0.012), glow, 0.12 * s, 1.36, 0.215));
  eyes(r, glow, 1.5, 0.22, 0.07, 0.04);
  // Antler headdress: a light, branching top that no other enemy has (flattened into the body: it never moves).
  for (const s of [-1, 1]) {
    const antler = new THREE.Group();
    antler.position.set(0.12 * s, 1.64, 0.08);
    antler.rotation.z = -0.55 * s;
    antler.add(mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.46, 5), bone, 0, 0.23, 0));
    const tine = mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.22, 5), bone, 0.06 * s, 0.3, 0);
    tine.rotation.z = 0.8 * s;
    antler.add(tine);
    r.body.add(antler);
    flatten(r, antler);
  }
  const staff = new THREE.Group();
  staff.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 5), wood, 0, 0.85, 0));
  const orb = mesh(new THREE.SphereGeometry(0.12, 8, 6), glow, 0, 1.75, 0);
  staff.add(orb);
  // Rune ring orbiting the orb (summoner read).
  const rune = mesh(new THREE.TorusGeometry(0.22, 0.014, 4, 24), glow, 0, 1.75, 0);
  rune.rotation.x = 1.2;
  staff.add(rune);
  staff.position.set(0.45, 0, 0.15);
  r.body.add(staff);
  r.parts.staff = staff;
  return r;
}

/** Gloomwing (C8 model pass): a fur ruff, feathered antennae and a segmented abdomen added. */
function gloomwing(color: number, accent: number): ModelRig {
  const r = rig(2.3);
  const skin = std(color);
  const fur = std(0x8496a8, { roughness: 0.95 });
  const wing = std(0x46698c, { side: THREE.DoubleSide, transparent: true, opacity: 0.92, emissive: new THREE.Color(accent), emissiveIntensity: 0.12 });
  const glow = glowMat(accent, 2.8);
  track(r, skin, fur, wing, glow);
  r.glow.push(glow);
  r.body.position.y = 1.4;
  r.body.add(mesh(new THREE.SphereGeometry(0.24, 8, 6), skin, 0, 0, 0.04));
  eyes(r, glow, 0.07, 0.24, 0.08, 0.045);
  // Fur ruff: a collar of pale tufts between head and body.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tuft = mesh(new THREE.ConeGeometry(0.07, 0.2, 4), fur, Math.cos(a) * 0.2, -0.04 + Math.sin(a) * 0.05, -0.08 + Math.sin(a) * 0.12);
    tuft.rotation.set(Math.PI / 2 + Math.sin(a) * 0.4, 0, -Math.cos(a) * 1.1);
    r.body.add(tuft);
  }
  // Feathered antennae: two thin stalks swept back, each with a row of small vanes.
  for (const s of [-1, 1]) {
    const stalk = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 3), fur, 0.1 * s, 0.32, 0.12);
    stalk.rotation.set(-0.5, 0, -0.45 * s);
    r.body.add(stalk);
    for (let k = 0; k < 3; k++) {
      const vane = mesh(new THREE.ConeGeometry(0.035, 0.12, 3), fur, (0.13 + k * 0.05) * s, 0.36 + k * 0.08, 0.08 - k * 0.06);
      vane.scale.set(1, 1, 0.25);
      vane.rotation.z = -1.0 * s;
      r.body.add(vane);
    }
  }
  // Segmented abdomen: three shrinking segments, then the tail spike.
  for (let k = 0; k < 3; k++) r.body.add(mesh(new THREE.SphereGeometry(0.17 - k * 0.035, 7, 5), skin, 0, -0.04 - k * 0.02, -0.28 - k * 0.2));
  const tail = mesh(new THREE.ConeGeometry(0.05, 0.42, 4), skin, 0, -0.1, -0.95);
  tail.rotation.x = -Math.PI / 2;
  r.body.add(tail);
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.18 * s, 0.05, 0);
    // Scalloped membrane wing (bat-like silhouette reads as "flyer" from the iso camera).
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.08);
    shape.lineTo(0.62, 0.3);
    shape.lineTo(0.95, 0.12);
    shape.quadraticCurveTo(0.78, 0.0, 0.8, -0.2);
    shape.quadraticCurveTo(0.62, -0.08, 0.5, -0.28);
    shape.quadraticCurveTo(0.36, -0.12, 0.22, -0.26);
    shape.quadraticCurveTo(0.12, -0.08, 0, -0.1);
    const w = mesh(new THREE.ShapeGeometry(shape, 4), wing, 0.02 * s, 0, 0);
    w.rotation.x = -Math.PI / 2;
    if (s < 0) w.scale.x = -1;
    pivot.add(w);
    // Glowing leading edge (Phase 4): the wing span reads even over a dark floor. Shape point (x, y)
    // maps to (x, 0, -y) after the -90° turn.
    const edgePts: Array<[number, number]> = [[0, 0.08], [0.62, 0.3], [0.95, 0.12]];
    for (let e = 0; e < edgePts.length - 1; e++) {
      const [x0, y0] = edgePts[e];
      const [x1, y1] = edgePts[e + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      const seg = mesh(new THREE.BoxGeometry(len, 0.02, 0.025), glow, (0.02 + (x0 + x1) / 2) * s, 0.005, -(y0 + y1) / 2);
      seg.rotation.y = Math.atan2(y1 - y0, (x1 - x0) * s);
      pivot.add(seg);
    }
    r.body.add(pivot);
    r.parts[s < 0 ? 'wingL' : 'wingR'] = pivot;
  }
  return r;
}

/** Bramblebomb (C8 model pass): a bramble ball under seed-pod plates, with a glowing sprout for a fuse. */
function bramblebomb(color: number, accent: number): ModelRig {
  const r = rig(1.05);
  const skin = std(color);
  const bramble = std(0x2a1a10, { roughness: 0.9 });
  const sprout = std(0x6f9a3c, { roughness: 0.7 });
  const glow = glowMat(accent, 2.2);
  track(r, skin, bramble, sprout, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.DodecahedronGeometry(0.34, 0), bramble, 0, 0.42, 0));
  // Bramble twigs crossing the ball, thorns sticking out between the plates.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const twig = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.86, 4), bramble, 0, 0.42, 0);
    twig.rotation.set(a, 0, 0.9 + (i % 3) * 0.5);
    r.body.add(twig);
    r.body.add(mesh(new THREE.ConeGeometry(0.05, 0.2, 4), bramble, Math.cos(a) * 0.38, 0.3 + (i % 2) * 0.22, Math.sin(a) * 0.38).rotateZ(Math.PI / 2 * (i % 2 ? 1 : -1)));
  }
  // Seed-pod plates: four curved shells over the upper half.
  for (let i = 0; i < 4; i++) {
    const plate = mesh(new THREE.SphereGeometry(0.4, 8, 5, (i / 4) * Math.PI * 2 + 0.1, Math.PI / 2 - 0.2, 0.15, Math.PI / 2.4), skin, 0, 0.4, 0);
    r.body.add(plate);
  }
  // The fuse: a sprout (stem and two leaves) holding a glowing bud; the view swells it as the fuse burns.
  const fuse = new THREE.Group();
  fuse.position.set(0, 0.78, 0);
  fuse.add(mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.16, 4), sprout, 0, 0.0, 0));
  for (const s of [-1, 1]) {
    const lf = mesh(new THREE.ConeGeometry(0.06, 0.16, 4), sprout, 0.07 * s, 0.04, 0);
    lf.scale.set(1, 1, 0.3);
    lf.rotation.z = -1.1 * s;
    fuse.add(lf);
  }
  fuse.add(mesh(new THREE.SphereGeometry(0.09, 8, 6), glow, 0, 0.12, 0));
  r.body.add(fuse);
  r.parts.fuse = fuse;
  return r;
}

/**
 * Thornveil (C8 model pass): a trunk of twisted root ribs around its glowing heart (the cage: two rib halves on hinges
 * that swing open while it casts), an antler-branch crown, long root arms ending in claws, and root tendrils spread
 * from its base that pull up when it uproots in phase 3. Parts: cageL/cageR, armL/armR, tendrils, core.
 */
function warden(color: number, accent: number): ModelRig {
  const r = rig(4.9);
  const bark = std(color);
  const moss = std(0x355e2a);
  const glow = glowMat(accent, 2.2);
  const core = glowMat(accent, 3.5);
  track(r, bark, moss, glow, core);
  r.glow.push(glow);
  // Root mass at the base and the trunk behind the cage.
  r.body.add(mesh(new THREE.CylinderGeometry(1.25, 1.6, 0.6, 9), bark, 0, 0.3, 0));
  r.body.add(mesh(new THREE.CylinderGeometry(0.72, 1.1, 2.5, 9), bark, 0, 1.75, -0.55));
  // Twisted root strands up the trunk's back and sides.
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * 0.55 + (i / 4) * Math.PI * 0.9;
    const strand = mesh(new THREE.CylinderGeometry(0.14, 0.2, 2.7, 5), bark, Math.cos(a) * 0.95, 1.6, Math.sin(a) * 0.75 - 0.5);
    strand.rotation.set(Math.sin(a) * 0.12, 0, (i % 2 ? 0.16 : -0.16));
    r.body.add(strand);
  }
  // Mossy shoulders, the head and lit eyes.
  r.body.add(mesh(new THREE.CylinderGeometry(1.2, 0.95, 0.9, 9), moss, 0, 3.2, -0.25));
  r.body.add(mesh(new THREE.DodecahedronGeometry(0.72, 0), bark, 0, 3.85, 0.05));
  eyes(r, glow, 3.9, 0.68, 0.28, 0.1);
  // Antler-branch crown: two great branches with tines, and a few leaf tufts.
  for (const s of [-1, 1]) {
    const main = mesh(new THREE.CylinderGeometry(0.07, 0.14, 1.5, 5), bark, 0.55 * s, 4.75, -0.05);
    main.rotation.z = -0.62 * s;
    r.body.add(main);
    for (let k = 0; k < 3; k++) {
      const tine = mesh(new THREE.ConeGeometry(0.06, 0.6 - k * 0.1, 4), bark, (0.42 + k * 0.28) * s, 4.7 + k * 0.28, (k % 2 ? 0.18 : -0.12));
      tine.rotation.set(k % 2 ? 0.3 : -0.25, 0, (0.25 - k * 0.15) * s);
      r.body.add(tine);
    }
    const tuft = mesh(new THREE.DodecahedronGeometry(0.22, 0), moss, 1.05 * s, 5.05, 0);
    r.body.add(tuft);
  }
  // The heart, hanging inside the cage (its glow and scale follow the shared core exposure in the view).
  const C = { y: 1.95, z: 0.45 };
  const coreMesh = mesh(new THREE.IcosahedronGeometry(0.4, 1), core, 0, C.y, C.z);
  r.body.add(coreMesh);
  r.parts.core = coreMesh;
  r.parts.coreMat = coreMesh;
  r.glow.push(core);
  // The cage: two halves of curved root ribs, each on a hinge at its side. Closed, they meet at the front.
  for (const s of [-1, 1]) {
    const half = new THREE.Group();
    half.position.set(0.62 * s, C.y, C.z);
    for (let k = 0; k < 5; k++) {
      const y = (k - 2) * 0.36;
      const rad = 0.62 - Math.abs(k - 2) * 0.06;
      const geo = new THREE.TorusGeometry(rad, 0.08, 5, 7, Math.PI / 2).rotateX(Math.PI / 2);
      if (s < 0) geo.rotateY(-Math.PI / 2);
      const rib = mesh(geo, bark, -0.62 * s, y, 0);
      rib.rotation.z = (k % 2 ? 0.06 : -0.06) * s;
      half.add(rib);
    }
    // The front strand where the halves meet.
    half.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.6, 5), bark, -0.62 * s + 0.05 * s, 0, 0.6));
    r.body.add(half);
    r.parts[s < 0 ? 'cageL' : 'cageR'] = half;
  }
  // Long root arms ending in three claws.
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(1.32 * s, 2.95, -0.1);
    arm.add(mesh(new THREE.CylinderGeometry(0.26, 0.36, 1.5, 6), bark, 0.08 * s, -0.7, 0.1));
    const fore = mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.3, 6), bark, 0.12 * s, -1.75, 0.45);
    fore.rotation.x = 0.55;
    arm.add(fore);
    for (let k = 0; k < 3; k++) {
      const claw = mesh(new THREE.ConeGeometry(0.09, 0.55, 4), bark, (0.12 + (k - 1) * 0.16) * s, -2.35, 0.82);
      claw.rotation.set(1.9, 0, (k - 1) * 0.3);
      arm.add(claw);
    }
    r.body.add(arm);
    r.parts[s < 0 ? 'armL' : 'armR'] = arm;
  }
  // Root tendrils spreading from the base along the ground (they pull up in phase 3: the view scales them in).
  const tendrils = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const len = 1.2 + (i % 3) * 0.25;
    const t = mesh(new THREE.ConeGeometry(0.16, len, 5), bark, Math.cos(a) * (1.35 + len / 2), 0.1, Math.sin(a) * (1.35 + len / 2));
    t.rotation.set(0, -a, -Math.PI / 2);
    t.rotateX(i % 2 ? 0.25 : -0.25);
    tendrils.add(t);
  }
  r.body.add(tendrils);
  r.parts.tendrils = tendrils;
  return r;
}

/**
 * Lantern Stag (spec C8): a tall stag of bark and moss on thin legs, branching pale antlers, and a lantern hanging from
 * a crossbar between them. The lantern is its own part: it sways as it walks and brightens through a Mend's windup.
 */
function lanternStag(color: number, accent: number): ModelRig {
  const r = rig(2.45);
  const bark = std(color, { roughness: 0.85 });
  const moss = std(0x3d6a32, { roughness: 0.95 });
  const horn = std(0xcdbf9c, { roughness: 0.55 });
  const hoof = std(0x1e1610, { roughness: 0.7 });
  const glow = glowMat(accent, 2.2);
  const light = glowMat(accent, 2.6);
  track(r, bark, moss, horn, hoof, glow, light);
  r.glow.push(glow, light);
  // Barrel body under a mossy mantle, a deep chest and a short tail.
  r.body.add(mesh(new THREE.CylinderGeometry(0.25, 0.3, 1.05, 7), bark, 0, 1.0, -0.05).rotateX(Math.PI / 2));
  const mantle = mesh(new THREE.SphereGeometry(0.3, 7, 5), moss, 0, 1.2, -0.1);
  mantle.scale.set(1.05, 0.45, 1.8);
  r.body.add(mantle);
  r.body.add(mesh(new THREE.SphereGeometry(0.27, 7, 5), bark, 0, 1.0, 0.42));
  const tail = mesh(new THREE.ConeGeometry(0.07, 0.24, 5), moss, 0, 1.12, -0.62);
  tail.rotation.x = -2.2;
  r.body.add(tail);
  // Neck rising forward, a long head with a muzzle, ears and lit eyes.
  const neck = mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.62, 6), bark, 0, 1.42, 0.55);
  neck.rotation.x = 0.55;
  r.body.add(neck);
  r.body.add(mesh(new THREE.SphereGeometry(0.15, 7, 5), bark, 0, 1.76, 0.7));
  r.body.add(mesh(new THREE.ConeGeometry(0.11, 0.36, 6), bark, 0, 1.7, 0.92).rotateX(Math.PI / 2 + 0.35));
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.045, 0.2, 4), moss, 0.14 * s, 1.86, 0.64);
    ear.rotation.z = -0.9 * s;
    r.body.add(ear);
  }
  eyes(r, glow, 1.8, 0.82, 0.085, 0.026);
  // Four thin legs with dark hooves.
  for (const s of [-1, 1]) {
    for (const z of [0.36, -0.4]) {
      r.body.add(mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.82, 5), bark, 0.15 * s, 0.43, z));
      r.body.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 5), hoof, 0.15 * s, 0.04, z));
    }
  }
  // Branching antlers: a main beam per side with three tines, joined by a horn crossbar that holds the lantern.
  for (const s of [-1, 1]) {
    const beam = mesh(new THREE.CylinderGeometry(0.025, 0.045, 0.7, 5), horn, 0.27 * s, 2.12, 0.62);
    beam.rotation.z = -0.55 * s;
    r.body.add(beam);
    for (let k = 0; k < 3; k++) {
      const tine = mesh(new THREE.ConeGeometry(0.022, 0.26 - k * 0.04, 4), horn, (0.2 + k * 0.1) * s, 2.0 + k * 0.16, 0.66 + (k % 2) * 0.06);
      tine.rotation.z = (0.35 - k * 0.3) * s;
      tine.rotation.x = 0.25;
      r.body.add(tine);
    }
  }
  r.body.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 4), horn, 0, 2.36, 0.62).rotateZ(Math.PI / 2));
  // A forward tine from the crossbar carries the lantern out past the muzzle, so the head never hides it from the
  // camera (the first C8 capture lost it behind the head of a stag facing away) and the silhouette reads as a lure.
  const lure = mesh(new THREE.CylinderGeometry(0.016, 0.026, 0.62, 4), horn, 0, 2.42, 0.9);
  lure.rotation.x = Math.PI / 2 - 0.35;
  r.body.add(lure);
  // The lantern hangs from the lure's tip: a pivoting group so it sways and swings on its chain, sized to read.
  const lantern = new THREE.Group();
  lantern.position.set(0, 2.52, 1.18);
  // A small cap and foot only: from the high camera a wide hood covered the flame (second C8 capture).
  lantern.add(mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 3), hoof, 0, -0.07, 0));
  lantern.add(mesh(new THREE.ConeGeometry(0.06, 0.07, 6), hoof, 0, -0.16, 0));
  lantern.add(mesh(new THREE.ConeGeometry(0.07, 0.06, 6), hoof, 0, -0.5, 0).rotateX(Math.PI));
  const flame = mesh(new THREE.OctahedronGeometry(0.17, 0), light, 0, -0.33, 0);
  flame.scale.set(0.9, 1.2, 0.9);
  lantern.add(flame);
  r.body.add(lantern);
  r.parts.lantern = lantern;
  r.parts.lanternLight = flame;
  return r;
}

/** Interactable props. */
export function buildProp(kind: string, color: number): ModelRig {
  const r = rig(1.4);
  const stone = std(0x4b5552);
  const gold = std(0xc9a24a, { metalness: 0.7, roughness: 0.35 });
  const glow = glowMat(color, 2.6);
  track(r, stone, gold, glow);
  r.glow.push(glow);
  switch (kind) {
    case 'chest': {
      const wood = std(0x5a3a22);
      track(r, wood);
      r.body.add(mesh(new THREE.BoxGeometry(0.9, 0.5, 0.6), wood, 0, 0.25, 0));
      const lid = new THREE.Group();
      lid.position.set(0, 0.5, -0.3);
      lid.add(mesh(new THREE.BoxGeometry(0.92, 0.18, 0.62), wood, 0, 0.09, 0.3));
      lid.add(mesh(new THREE.BoxGeometry(0.94, 0.06, 0.08), gold, 0, 0.1, 0.6));
      r.body.add(lid);
      r.parts.lid = lid;
      r.body.add(mesh(new THREE.BoxGeometry(0.16, 0.18, 0.04), glow, 0, 0.42, 0.31));
      break;
    }
    case 'shrine': {
      const blood = glowMat(0xff2a55, 2.4);
      track(r, blood);
      r.glow.push(blood);
      r.body.add(mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.5, 6), stone, 0, 0.25, 0));
      r.body.add(mesh(new THREE.CylinderGeometry(0.4, 0.45, 0.25, 6), stone, 0, 0.62, 0));
      const flame = mesh(new THREE.OctahedronGeometry(0.22, 0), blood, 0, 1.05, 0);
      r.body.add(flame);
      r.parts.float = flame;
      break;
    }
    case 'exitPortal': {
      const ring = mesh(new THREE.TorusGeometry(1.0, 0.08, 8, 40), glow, 0, 1.3, 0);
      r.body.add(ring);
      const inner = mesh(new THREE.CircleGeometry(0.92, 32), std(0x050812, { emissive: new THREE.Color(color), emissiveIntensity: 0.6, side: THREE.DoubleSide }), 0, 1.3, 0);
      r.body.add(inner);
      r.parts.float = ring;
      r.parts.spin = inner;
      r.top = 2.5;
      break;
    }
    case 'fusionLoom': {
      // Fusion Loom: an upright frame of two posts and a beam; two thread spools feed a floating knot,
      // read as "two threads become one". The knot hangs at the shared float height of 1.0 m.
      const thread = glowMat(0xffffff, 1.6);
      track(r, thread);
      r.glow.push(thread);
      r.body.add(mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.2, 8), stone, 0, 0.1, 0));
      for (const s of [-1, 1]) {
        r.body.add(mesh(new THREE.BoxGeometry(0.14, 1.5, 0.14), stone, 0.5 * s, 0.9, 0));
        r.body.add(mesh(new THREE.TorusGeometry(0.12, 0.045, 6, 16), gold, 0.5 * s, 1.3, 0.1));
        const strand = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 4), thread, 0.25 * s, 1.18, 0.06);
        strand.rotation.z = s * 1.05;
        r.body.add(strand);
      }
      r.body.add(mesh(new THREE.BoxGeometry(1.2, 0.12, 0.16), gold, 0, 1.68, 0));
      const knot = mesh(new THREE.TorusKnotGeometry(0.16, 0.05, 48, 6, 2, 3), glow, 0, 1.0, 0);
      r.body.add(knot);
      r.parts.float = knot;
      r.top = 2.0;
      break;
    }
    default: {
      // Pedestal with a floating crystal (sigil/relic choices, shop items).
      r.body.add(mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.55, 8), stone, 0, 0.27, 0));
      r.body.add(mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 8), gold, 0, 0.57, 0));
      const crystal = mesh(kind === 'relicChoice' || kind === 'shopRelic' ? new THREE.IcosahedronGeometry(0.2, 0) : kind === 'shopHeal' ? new THREE.SphereGeometry(0.18, 10, 8) : new THREE.OctahedronGeometry(0.22, 0), glow, 0, 1.0, 0);
      r.body.add(crystal);
      r.parts.float = crystal;
    }
  }
  return r;
}


// ---------------------------------------------------------------- Abyssal Catacombs (content step C4)

/** Drowned Lamplighter: a hunched, dripping coat and a tall crook pole whose lantern casts the sweeping beam. */
function lamplighter(color: number, accent: number): ModelRig {
  const r = rig(2.1);
  const coat = std(color, { roughness: 0.55 });
  const skin = std(0x9aa8a0, { roughness: 0.7 });
  const iron = std(0x1d2226, { metalness: 0.5, roughness: 0.45 });
  const weed = std(0x2f4a3a, { roughness: 0.9 });
  const glow = glowMat(accent, 2.6);
  track(r, coat, skin, iron, weed, glow);
  r.glow.push(glow);
  const body = mesh(new THREE.ConeGeometry(0.46, 1.35, 7), coat, 0, 0.68, 0);
  body.rotation.x = 0.18;
  r.body.add(body);
  // Drooping hood over a pale drowned face, strands of weed hanging from the brim.
  const hood = mesh(new THREE.ConeGeometry(0.28, 0.5, 6), coat, 0, 1.45, 0.12);
  hood.rotation.x = 0.55;
  r.body.add(hood);
  r.body.add(mesh(new THREE.SphereGeometry(0.15, 7, 5), skin, 0, 1.33, 0.26));
  eyes(r, glow, 1.35, 0.39, 0.06, 0.03);
  for (const s of [-1, 0, 1]) r.body.add(mesh(new THREE.CylinderGeometry(0.018, 0.01, 0.42, 4), weed, 0.12 * s, 1.08, 0.3));
  const pole = new THREE.Group();
  pole.add(mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.0, 5), iron, 0, 1.0, 0));
  const crook = mesh(new THREE.TorusGeometry(0.16, 0.025, 4, 10, Math.PI), iron, 0.16, 2.0, 0);
  pole.add(crook);
  // Caged lantern hanging from the crook: the brightest point of the silhouette.
  const lantern = new THREE.Group();
  lantern.position.set(0.32, 1.72, 0);
  lantern.add(mesh(new THREE.SphereGeometry(0.11, 8, 6), glow, 0, 0, 0));
  lantern.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 6), iron, 0, 0.14, 0));
  lantern.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 6), iron, 0, -0.14, 0));
  pole.add(lantern);
  pole.position.set(0.42, 0, 0.22);
  r.body.add(pole);
  r.parts.staff = pole;
  return r;
}

/** Bone Carillon: a three-legged bone frame carrying three hanging bells under a skull. */
function carillon(color: number, accent: number): ModelRig {
  const r = rig(2.3);
  const bone = std(color, { roughness: 0.7 });
  const bronze = std(0x4a3d2a, { metalness: 0.55, roughness: 0.4, side: THREE.DoubleSide });
  const glow = glowMat(accent, 2.4);
  track(r, bone, bronze, glow);
  r.glow.push(glow);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const leg = mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.9, 5), bone, Math.cos(a) * 0.42, 0.9, Math.sin(a) * 0.42);
    leg.rotation.set(Math.sin(a) * 0.24, 0, -Math.cos(a) * 0.24);
    r.body.add(leg);
  }
  r.body.add(mesh(new THREE.TorusGeometry(0.34, 0.05, 5, 12), bone, 0, 1.8, 0).rotateX(Math.PI / 2));
  const skull = mesh(new THREE.DodecahedronGeometry(0.22, 0), bone, 0, 2.05, 0.05);
  r.body.add(skull);
  eyes(r, glow, 2.07, 0.24, 0.08, 0.04);
  // The bells swing as one group (anticipation before a toll).
  const swing = new THREE.Group();
  swing.position.y = 1.72;
  const sizes: Array<[number, number, number]> = [[0, 0.26, 0.5], [0.24, 0.17, 0.36], [-0.24, 0.17, 0.36]];
  for (const [x, rad, h] of sizes) {
    const bell = mesh(new THREE.CylinderGeometry(rad * 0.45, rad, h, 9, 1, true), bronze, x, -0.18 - h / 2, x === 0 ? 0 : -0.06);
    swing.add(bell);
    swing.add(mesh(new THREE.SphereGeometry(rad * 0.3, 6, 4), glow, x, -0.2 - h, x === 0 ? 0 : -0.06));
  }
  r.body.add(swing);
  r.parts.swing = swing;
  return r;
}

/** Vertebra Crawler: a long, low spine of vertebrae on rib legs; the half keeps three segments and no skull. */
function crawler(color: number, accent: number, segments: number): ModelRig {
  const full = segments >= 5;
  const r = rig(full ? 0.8 : 0.6);
  const bone = std(color, { roughness: 0.75 });
  const dark = std(0x2a241c, { roughness: 0.9 });
  const glow = glowMat(accent, 2.2);
  track(r, bone, dark, glow);
  r.glow.push(glow);
  const spacing = 0.26;
  for (let i = 0; i < segments; i++) {
    const z = (segments / 2 - i) * spacing;
    const scale = 1 - i * (full ? 0.08 : 0.12);
    r.body.add(mesh(new THREE.CylinderGeometry(0.17 * scale, 0.19 * scale, 0.16, 6), bone, 0, 0.32, z).rotateX(Math.PI / 2));
    r.body.add(mesh(new THREE.ConeGeometry(0.05, 0.22 * scale, 4), dark, 0, 0.5, z));
    for (const s of [-1, 1]) {
      const rib = mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.5 * scale, 4), bone, 0.22 * s, 0.2, z);
      rib.rotation.z = 1.0 * s;
      r.body.add(rib);
    }
  }
  const front = (segments / 2) * spacing + 0.2;
  if (full) {
    r.body.add(mesh(new THREE.DodecahedronGeometry(0.22, 0), bone, 0, 0.36, front));
    eyes(r, glow, 0.4, front + 0.17, 0.08, 0.04);
  } else {
    // The broken end glows where it tore apart.
    r.body.add(mesh(new THREE.SphereGeometry(0.11, 6, 4), glow, 0, 0.32, front - 0.1));
  }
  return r;
}

/** Echo Thief: a slim hooded runner with a white slit mask and a glowing sack of stolen echoes on its back. */
function echoThief(color: number, accent: number): ModelRig {
  const r = rig(1.3);
  const cloth = std(color, { roughness: 0.6 });
  const mask = std(0xd8d4e8, { roughness: 0.5 });
  const sackMat = std(0x3a2f52, { roughness: 0.9 });
  const scarfMat = std(0x4a3a6e, { side: THREE.DoubleSide, roughness: 0.8 });
  const glow = glowMat(accent, 2.8);
  track(r, cloth, mask, sackMat, scarfMat, glow);
  r.glow.push(glow);
  const torso = mesh(new THREE.ConeGeometry(0.26, 0.95, 6), cloth, 0, 0.55, 0);
  torso.rotation.x = 0.4;
  r.body.add(torso);
  r.body.add(mesh(new THREE.ConeGeometry(0.2, 0.42, 6), cloth, 0, 1.08, 0.12).rotateX(0.5));
  const face = mesh(new THREE.BoxGeometry(0.2, 0.22, 0.06), mask, 0, 1.02, 0.3);
  r.body.add(face);
  r.body.add(mesh(new THREE.BoxGeometry(0.15, 0.022, 0.02), glow, 0, 1.04, 0.335));
  // The sack: dark cloth with the stolen glow showing through its mouth.
  r.body.add(mesh(new THREE.SphereGeometry(0.24, 7, 5), sackMat, 0, 0.8, -0.3));
  r.body.add(mesh(new THREE.SphereGeometry(0.1, 6, 4), glow, 0, 1.0, -0.34));
  const claw = mesh(new THREE.ConeGeometry(0.05, 0.55, 4), mask, 0.3, 0.62, 0.3);
  claw.rotation.x = Math.PI / 2 + 0.3;
  r.body.add(claw);
  const scarf = mesh(new THREE.PlaneGeometry(0.18, 0.75), scarfMat, 0, 0.95, -0.2);
  scarf.rotation.x = 0.9;
  r.body.add(scarf);
  r.parts.cape = scarf;
  return r;
}

/**
 * Morvane, the Drowned Bellringer: a hunched, weed-hung giant carrying a cracked bronze bell on a yoke.
 * The clapper inside the bell is the weak point (`core`): it swings into view and glows while exposed.
 */
function morvane(color: number, accent: number): ModelRig {
  const r = rig(4.8);
  const robe = std(color, { roughness: 0.5 });
  const skin = std(0x8c9a94, { roughness: 0.7 });
  const bronze = std(0x5a4a2e, { metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide });
  const weed = std(0x2c4636, { roughness: 0.9 });
  const glow = glowMat(accent, 2.4);
  const core = glowMat(accent, 3.5);
  track(r, robe, skin, bronze, weed, glow, core);
  r.glow.push(glow, core);
  r.body.add(mesh(new THREE.CylinderGeometry(0.9, 1.5, 2.6, 9), robe, 0, 1.3, 0));
  const hunch = mesh(new THREE.SphereGeometry(1.0, 9, 7), robe, 0, 2.7, -0.15);
  hunch.scale.set(1, 0.8, 0.9);
  r.body.add(hunch);
  // Pale drowned face under a deep hood, and weed hanging off the shoulders.
  r.body.add(mesh(new THREE.ConeGeometry(0.62, 0.9, 7), robe, 0, 3.1, 0.55).rotateX(0.9));
  r.body.add(mesh(new THREE.SphereGeometry(0.34, 8, 6), skin, 0, 2.95, 0.85));
  eyes(r, glow, 3.0, 1.15, 0.14, 0.07);
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.45;
    r.body.add(mesh(new THREE.CylinderGeometry(0.05, 0.02, 1.2, 4), weed, Math.sin(a) * 1.0, 2.2, Math.cos(a) * 0.55));
  }
  // Yoke and the great bell over the back, cracked down one side (a glowing seam).
  const bell = new THREE.Group();
  bell.position.set(0, 3.55, -0.55);
  bell.add(mesh(new THREE.BoxGeometry(2.4, 0.16, 0.2), bronze, 0, 0.75, 0));
  const shell = mesh(new THREE.CylinderGeometry(0.55, 1.05, 1.3, 12, 1, true), bronze, 0, 0, 0);
  bell.add(shell);
  bell.add(mesh(new THREE.SphereGeometry(0.55, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), bronze, 0, 0.62, 0));
  bell.add(mesh(new THREE.BoxGeometry(0.05, 1.0, 0.03), glow, 0.62, -0.05, 0.62).rotateY(-0.8));
  const clapper = mesh(new THREE.IcosahedronGeometry(0.3, 1), core, 0, -0.45, 0);
  bell.add(clapper);
  r.body.add(bell);
  r.parts.core = clapper;
  r.parts.swing = bell;
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(1.15 * s, 2.7, 0.2);
    arm.add(mesh(new THREE.CylinderGeometry(0.24, 0.3, 2.0, 6), robe, 0, -0.9, 0.2));
    arm.add(mesh(new THREE.SphereGeometry(0.3, 7, 5), skin, 0, -1.95, 0.35));
    r.body.add(arm);
    r.parts[s < 0 ? 'armL' : 'armR'] = arm;
  }
  return r;
}

/**
 * Wax Twin: a giant living candle with dripping shoulders, a carved face and a wick flame. The flame is the
 * weak point (`core`) and goes out while the twin is snuffed.
 */
function waxTwin(color: number, accent: number): ModelRig {
  const r = rig(3.0);
  const wax = std(color, { roughness: 0.45 });
  const dark = std(0x1a120c, { roughness: 0.9 });
  const glow = glowMat(accent, 2.2);
  const core = glowMat(accent, 3.5);
  track(r, wax, dark, glow, core);
  r.glow.push(glow, core);
  r.body.add(mesh(new THREE.CylinderGeometry(0.62, 0.78, 2.1, 10), wax, 0, 1.05, 0));
  // Drips over the rim and down the sides.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const len = 0.35 + (i % 3) * 0.2;
    r.body.add(mesh(new THREE.CylinderGeometry(0.08, 0.05, len, 5), wax, Math.cos(a) * 0.64, 2.05 - len / 2, Math.sin(a) * 0.64));
  }
  r.body.add(mesh(new THREE.CylinderGeometry(0.66, 0.62, 0.14, 10), wax, 0, 2.12, 0));
  // Carved face: two dark eye holes and a mouth glowing from inside.
  for (const s of [-1, 1]) r.body.add(mesh(new THREE.BoxGeometry(0.14, 0.18, 0.05), dark, 0.2 * s, 1.55, 0.66));
  r.body.add(mesh(new THREE.BoxGeometry(0.34, 0.08, 0.05), glow, 0, 1.25, 0.68));
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(0.72 * s, 1.5, 0);
    arm.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.9, 6), wax, 0, -0.4, 0.15));
    r.body.add(arm);
    r.parts[s < 0 ? 'armL' : 'armR'] = arm;
  }
  r.body.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 4), dark, 0, 2.32, 0));
  const flame = mesh(new THREE.ConeGeometry(0.2, 0.62, 7), core, 0, 2.72, 0);
  r.body.add(flame);
  r.parts.core = flame;
  return r;
}

// ---------------------------------------------------------------- Crimson Citadel (content step C5)

/** Standard-Bearer: a narrow armored herald under a banner pole twice its height (the tallest common silhouette). */
function standardBearer(color: number, accent: number): ModelRig {
  const r = rig(2.7);
  const cloth = std(color, { roughness: 0.7 });
  const iron = std(0x2a2628, { metalness: 0.55, roughness: 0.4 });
  const flag = std(0x8a1e2c, { roughness: 0.8, side: THREE.DoubleSide });
  const glow = glowMat(accent, 2.2);
  track(r, cloth, iron, flag, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.ConeGeometry(0.42, 1.1, 6), cloth, 0, 0.55, 0));
  r.body.add(mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.5, 6), iron, 0, 1.25, 0));
  // Crested helm: a tall fin reads from any side.
  r.body.add(mesh(new THREE.SphereGeometry(0.17, 7, 5), iron, 0, 1.66, 0));
  r.body.add(mesh(new THREE.BoxGeometry(0.05, 0.26, 0.3), cloth, 0, 1.86, -0.02));
  eyes(r, glow, 1.66, 0.15, 0.06, 0.03);
  const pole = new THREE.Group();
  pole.add(mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.6, 5), iron, 0, 1.3, 0));
  pole.add(mesh(new THREE.ConeGeometry(0.06, 0.2, 4), glow, 0, 2.7, 0));
  pole.add(mesh(new THREE.BoxGeometry(0.62, 0.04, 0.04), iron, 0.31, 2.48, 0));
  // The banner hangs from the crossbar; its brass sigil is the bearer's glow.
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.9), flag);
  banner.position.set(0.31, 2.02, 0);
  banner.rotation.y = Math.PI / 2;
  pole.add(banner);
  pole.add(mesh(new THREE.CircleGeometry(0.11, 8), glow, 0.31, 2.06, 0.012).rotateY(Math.PI / 2));
  pole.position.set(0.36, 0, 0.1);
  r.body.add(pole);
  r.parts.staff = pole;
  return r;
}

/** Bolt Shieldbearer: a squat, wide soldier behind a tower shield, a crossbow on its hip. */
function shieldbearer(color: number, accent: number): ModelRig {
  const r = rig(1.8);
  const iron = std(color, { metalness: 0.5, roughness: 0.45 });
  const dark = std(0x1a1618, { roughness: 0.8 });
  const trim = std(0x7a1a26, { roughness: 0.6 });
  const glow = glowMat(accent, 2.4);
  track(r, iron, dark, trim, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.BoxGeometry(0.8, 0.8, 0.6), dark, 0, 0.6, -0.05));
  r.body.add(mesh(new THREE.BoxGeometry(0.9, 0.3, 0.66), iron, 0, 1.08, -0.05));
  // Bucket helm with a glowing visor slit, just above the shield's rim.
  r.body.add(mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.36, 8), iron, 0, 1.42, 0));
  r.body.add(mesh(new THREE.BoxGeometry(0.3, 0.04, 0.05), glow, 0, 1.45, 0.22));
  for (const s of [-1, 1]) r.body.add(mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.5, 6), dark, 0.22 * s, 0.25, 0));
  const bow = new THREE.Group();
  bow.add(mesh(new THREE.BoxGeometry(0.08, 0.08, 0.6), dark, 0, 0, 0));
  bow.add(mesh(new THREE.BoxGeometry(0.6, 0.05, 0.06), iron, 0, 0, 0.24));
  bow.position.set(-0.5, 0.85, 0.05);
  r.body.add(bow);
  // The shield is its own part: the view lowers it while the guard is down (reload, stagger).
  const shield = new THREE.Group();
  shield.add(mesh(new THREE.BoxGeometry(1.1, 1.4, 0.12), iron, 0, 0, 0));
  shield.add(mesh(new THREE.BoxGeometry(0.16, 1.3, 0.04), trim, 0, 0, 0.07));
  shield.add(mesh(new THREE.BoxGeometry(1.0, 0.12, 0.04), trim, 0, 0.3, 0.07));
  shield.position.set(0, 0.82, 0.48);
  r.body.add(shield);
  r.parts.shield = shield;
  return r;
}

/** Gear Executioner: a hulking hooded headsman with a toothed gear on its back and a cleaver arm. */
function executioner(color: number, accent: number): ModelRig {
  const r = rig(2.3);
  const hide = std(color, { roughness: 0.75 });
  const iron = std(0x2c2a2c, { metalness: 0.6, roughness: 0.4 });
  const hood = std(0x1c1012, { roughness: 0.85 });
  const glow = glowMat(accent, 2.2);
  track(r, hide, iron, hood, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.BoxGeometry(1.2, 1.0, 0.8), hide, 0, 1.15, 0));
  r.body.add(mesh(new THREE.BoxGeometry(0.9, 0.6, 0.7), hood, 0, 0.45, 0));
  r.body.add(mesh(new THREE.ConeGeometry(0.34, 0.62, 4), hood, 0, 1.9, 0.08).rotateY(Math.PI / 4));
  eyes(r, glow, 1.82, 0.32, 0.09, 0.035);
  // The gear turns while it charges (view: spin part).
  const gear = new THREE.Group();
  gear.add(mesh(new THREE.TorusGeometry(0.46, 0.09, 5, 14), iron, 0, 0, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    gear.add(mesh(new THREE.BoxGeometry(0.14, 0.14, 0.12), iron, Math.cos(a) * 0.58, Math.sin(a) * 0.58, 0).rotateZ(a));
  }
  gear.add(mesh(new THREE.SphereGeometry(0.12, 6, 4), glow, 0, 0, 0));
  gear.position.set(0, 1.35, -0.5);
  r.body.add(gear);
  r.parts.spin = gear;
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(0.72 * s, 1.5, 0);
    arm.add(mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.9, 6), hide, 0, -0.45, 0));
    if (s > 0) {
      // Cleaver: a broad blade on a short haft, the widest shape in its silhouette.
      arm.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 5), iron, 0, -0.9, 0.25).rotateX(Math.PI / 2));
      arm.add(mesh(new THREE.BoxGeometry(0.08, 0.7, 0.5), iron, 0, -1.0, 0.6));
    }
    r.body.add(arm);
    r.parts[s < 0 ? 'armL' : 'armR'] = arm;
  }
  return r;
}

/** Bloodletter Gargoyle: a crouched stone imp with horns, bat wings and a hooked tail. */
function gargoyle(color: number, accent: number): ModelRig {
  const r = rig(1.0);
  const stone = std(color, { roughness: 0.85, flatShading: true });
  const wingMat = std(0x2c2628, { roughness: 0.8, side: THREE.DoubleSide });
  const glow = glowMat(accent, 2.6);
  track(r, stone, wingMat, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.DodecahedronGeometry(0.3, 0), stone, 0, 0.1, 0));
  r.body.add(mesh(new THREE.DodecahedronGeometry(0.2, 0), stone, 0, 0.42, 0.18));
  for (const s of [-1, 1]) {
    const horn = mesh(new THREE.ConeGeometry(0.05, 0.28, 4), stone, 0.12 * s, 0.62, 0.12);
    horn.rotation.z = -0.5 * s;
    r.body.add(horn);
    const claw = mesh(new THREE.ConeGeometry(0.05, 0.22, 4), stone, 0.16 * s, -0.2, 0.18);
    claw.rotation.x = Math.PI;
    r.body.add(claw);
  }
  eyes(r, glow, 0.46, 0.36, 0.07, 0.035);
  const tail = mesh(new THREE.ConeGeometry(0.06, 0.6, 4), stone, 0, 0, -0.42);
  tail.rotation.x = -1.2;
  r.body.add(tail);
  // Bat wings: a fan of two triangles per side, pivoting at the shoulder (flap animation).
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(0.75, 0.25);
  wingShape.lineTo(0.62, -0.1);
  wingShape.lineTo(0.38, -0.02);
  wingShape.lineTo(0.2, -0.22);
  wingShape.lineTo(0, 0);
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.16 * s, 0.32, -0.06);
    const wing = new THREE.Mesh(new THREE.ShapeGeometry(wingShape), wingMat);
    wing.rotation.x = -Math.PI / 2;
    wing.scale.x = s;
    pivot.add(wing);
    r.body.add(pivot);
    r.parts[s < 0 ? 'wingL' : 'wingR'] = pivot;
  }
  return r;
}

/** Blood Hound: a low, long hound torn from Hemora's cape, with a ragged cloth fringe along its back. */
function bloodHound(color: number, accent: number): ModelRig {
  const r = rig(0.95);
  const hide = std(color, { roughness: 0.6 });
  const dark = std(0x1c060a, { roughness: 0.8 });
  const glow = glowMat(accent, 2.4);
  track(r, hide, dark, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.95, 7), hide, 0, 0.5, 0).rotateX(Math.PI / 2));
  r.body.add(mesh(new THREE.BoxGeometry(0.26, 0.24, 0.34), hide, 0, 0.62, 0.58));
  r.body.add(mesh(new THREE.ConeGeometry(0.11, 0.28, 5), dark, 0, 0.56, 0.84).rotateX(Math.PI / 2));
  for (const s of [-1, 1]) {
    r.body.add(mesh(new THREE.ConeGeometry(0.05, 0.16, 4), hide, 0.09 * s, 0.8, 0.52));
    for (const z of [0.3, -0.3]) r.body.add(mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.42, 5), dark, 0.13 * s, 0.21, z));
  }
  eyes(r, glow, 0.66, 0.75, 0.08, 0.03);
  for (let i = 0; i < 4; i++) r.body.add(mesh(new THREE.ConeGeometry(0.06, 0.2, 4), dark, 0, 0.74, 0.3 - i * 0.2));
  const tail = mesh(new THREE.ConeGeometry(0.05, 0.4, 4), hide, 0, 0.6, -0.6);
  tail.rotation.x = -2.1;
  r.body.add(tail);
  return r;
}

/** Lady Hemora: a tall duelist in a crimson gown, high collar and spiked crown, a flared cape and a rapier. */
function hemora(color: number, accent: number): ModelRig {
  const r = rig(3.6);
  const gown = std(color, { roughness: 0.55 });
  const capeMat = std(0x5a0f1e, { roughness: 0.7, side: THREE.DoubleSide });
  // Ice coagulates the cape: the view tints it toward frost with the charges (entities.ts).
  capeMat.userData.frost = true;
  capeMat.userData.baseColor = capeMat.color.clone();
  const steel = std(0xb8b4bc, { metalness: 0.8, roughness: 0.25 });
  const skin = std(0xd8c8c4, { roughness: 0.6 });
  const glow = glowMat(accent, 2.6);
  track(r, gown, capeMat, steel, skin, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.ConeGeometry(0.85, 1.9, 9), gown, 0, 0.95, 0));
  r.body.add(mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.8, 8), gown, 0, 2.2, 0));
  r.body.add(mesh(new THREE.SphereGeometry(0.2, 8, 6), skin, 0, 2.86, 0.02));
  eyes(r, glow, 2.88, 0.18, 0.07, 0.03);
  // High collar and a crown of five spikes: the silhouette's top reads as a spiked fan.
  r.body.add(mesh(new THREE.CylinderGeometry(0.42, 0.22, 0.5, 9, 1, true), capeMat, 0, 2.7, -0.08));
  for (let i = 0; i < 5; i++) {
    const a = ((i - 2) / 2) * 0.7;
    const spike = mesh(new THREE.ConeGeometry(0.035, 0.26, 4), glow, Math.sin(a) * 0.16, 3.12, Math.cos(a) * 0.05);
    spike.rotation.z = -a * 0.6;
    r.body.add(spike);
  }
  // Weak point: a blood gem at the heart, exposed after the lunge chain or a guard break.
  const core = mesh(new THREE.OctahedronGeometry(0.16, 0), glowMat(accent, 2.5), 0, 2.25, 0.32);
  r.body.add(core);
  track(r, core.material as THREE.MeshStandardMaterial);
  r.parts.core = core;
  // The cape: a wide flared cone behind her (frost tints it as ice coagulates it).
  const cape = new THREE.Group();
  cape.position.set(0, 2.55, -0.18);
  cape.add(mesh(new THREE.ConeGeometry(1.15, 2.5, 10, 1, true, Math.PI * 0.15, Math.PI * 1.7), capeMat, 0, -1.25, -0.25));
  r.body.add(cape);
  r.parts.cape = cape;
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(0.36 * s, 2.45, 0);
    arm.add(mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.8, 6), gown, 0, -0.4, 0));
    if (s > 0) {
      // Rapier held forward: a long needle with a cup guard.
      arm.add(mesh(new THREE.SphereGeometry(0.09, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2), steel, 0, -0.82, 0.08).rotateX(Math.PI / 2));
      arm.add(mesh(new THREE.BoxGeometry(0.03, 0.03, 1.5), steel, 0, -0.82, 0.85));
    }
    r.body.add(arm);
    r.parts[s < 0 ? 'armL' : 'armR'] = arm;
  }
  return r;
}

// ---------------------------------------------------------------- Arcane Ruins (C6)
/**
 * Wandering Glyph: a hovering rune ring (it turns slowly) with three ink strokes across it and a core that takes
 * the color of the element it has adopted (entities.ts recolors the `adopt` part).
 */
function wanderingGlyph(color: number, accent: number): ModelRig {
  const r = rig(2.0);
  const ink = std(color, { roughness: 0.5 });
  const glow = glowMat(accent, 2.2);
  track(r, ink, glow);
  r.glow.push(glow);
  const ring = new THREE.Group();
  ring.position.set(0, 1.15, 0);
  ring.add(mesh(new THREE.TorusGeometry(0.5, 0.07, 6, 18), ink));
  for (const [a, len] of [[0.3, 0.8], [-0.9, 0.6], [1.7, 0.55]] as const) {
    ring.add(mesh(new THREE.BoxGeometry(len, 0.06, 0.06), glow).rotateZ(a));
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    ring.add(mesh(new THREE.OctahedronGeometry(0.09, 0), ink, Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0));
  }
  r.body.add(ring);
  r.parts.halo = ring;
  const coreMat = glowMat(accent, 2.4);
  coreMat.userData.adopt = true;
  track(r, coreMat);
  const core = mesh(new THREE.IcosahedronGeometry(0.17, 0), coreMat, 0, 1.15, 0);
  r.body.add(core);
  r.parts.adopt = core;
  // A faint ink drip under the ring anchors it to the floor at the isometric angle.
  r.body.add(mesh(new THREE.ConeGeometry(0.08, 0.5, 5), ink, 0, 0.45, 0).rotateX(Math.PI));
  return r;
}

/** Prismatic Sentinel: a tall crystal prism on a slate plinth, a lens eye and a slowly turning ring of shards. */
function prismSentinel(color: number, accent: number): ModelRig {
  const r = rig(2.2);
  const slate = std(color, { roughness: 0.75 });
  const crystal = std(0x8fb8e8, { roughness: 0.2, metalness: 0.1, emissive: new THREE.Color(accent), emissiveIntensity: 0.25 });
  const glow = glowMat(accent, 2.6);
  track(r, slate, crystal, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.CylinderGeometry(0.5, 0.58, 0.3, 6), slate, 0, 0.15, 0));
  r.body.add(mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.4, 6), slate, 0, 0.5, 0));
  r.body.add(mesh(new THREE.OctahedronGeometry(0.36, 0).scale(1, 2.4, 1), crystal, 0, 1.45, 0));
  r.body.add(mesh(new THREE.SphereGeometry(0.11, 8, 6), glow, 0, 1.5, 0.3));
  // Four shards circle the prism horizontally: the tilt turns the `halo` spin (about local z) into a turn about up.
  const tilt = new THREE.Group();
  tilt.position.set(0, 1.45, 0);
  tilt.rotation.x = -Math.PI / 2;
  const spin = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    spin.add(mesh(new THREE.OctahedronGeometry(0.1, 0).scale(1, 1, 1.8), crystal, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0));
  }
  tilt.add(spin);
  r.body.add(tilt);
  r.parts.halo = spin;
  return r;
}

/** Bibliophage: a squat devouring book on stubby legs; its upper cover is a toothed jaw that gapes on the windup. */
function bibliophage(color: number, accent: number): ModelRig {
  const r = rig(1.3);
  const cover = std(color, { roughness: 0.7 });
  const pages = std(0xd8ccb0, { roughness: 0.9 });
  const tooth = std(0xe8e0c8, { roughness: 0.5 });
  const glow = glowMat(accent, 2.2);
  track(r, cover, pages, tooth, glow);
  r.glow.push(glow);
  for (const s of [-1, 1]) for (const z of [0.3, -0.3]) r.body.add(mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.3, 5), cover, 0.32 * s, 0.15, z));
  r.body.add(mesh(new THREE.BoxGeometry(1.0, 0.12, 0.9), cover, 0, 0.36, 0));
  r.body.add(mesh(new THREE.BoxGeometry(0.92, 0.2, 0.82), pages, 0, 0.52, 0));
  // Upper cover hinged at the spine (left edge): the `swing` part opens it.
  const jaw = new THREE.Group();
  jaw.position.set(-0.5, 0.64, 0);
  jaw.add(mesh(new THREE.BoxGeometry(1.0, 0.1, 0.9), cover, 0.5, 0.05, 0));
  for (let i = 0; i < 5; i++) jaw.add(mesh(new THREE.ConeGeometry(0.05, 0.16, 4), tooth, 0.96, -0.06, -0.32 + i * 0.16).rotateX(Math.PI));
  jaw.add(mesh(new THREE.SphereGeometry(0.06, 6, 4), glow, 0.8, 0.12, 0.2));
  jaw.add(mesh(new THREE.SphereGeometry(0.06, 6, 4), glow, 0.8, 0.12, -0.2));
  jaw.rotation.z = 0.25;
  r.body.add(jaw);
  r.parts.swing = jaw;
  for (let i = 0; i < 5; i++) r.body.add(mesh(new THREE.ConeGeometry(0.05, 0.16, 4), tooth, 0.46, 0.66, -0.32 + i * 0.16));
  return r;
}

/** Paper Bird: an origami bird with two flat flapping wings. */
function paperBird(color: number, accent: number): ModelRig {
  const r = rig(0.5);
  const paper = std(color, { roughness: 0.9, side: THREE.DoubleSide });
  const body = std(color, { roughness: 0.9 });
  const glow = glowMat(accent, 1.8);
  track(r, paper, body, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.ConeGeometry(0.1, 0.5, 4), body, 0, 0.1, 0).rotateX(Math.PI / 2));
  r.body.add(mesh(new THREE.ConeGeometry(0.05, 0.22, 4), body, 0, 0.18, 0.26).rotateX(-0.4));
  r.body.add(mesh(new THREE.SphereGeometry(0.025, 4, 3), glow, 0, 0.22, 0.3));
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.14);
  wingShape.lineTo(0.48, -0.04);
  wingShape.lineTo(0, -0.16);
  wingShape.lineTo(0, 0.14);
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.04 * s, 0.14, 0);
    const wing = new THREE.Mesh(new THREE.ShapeGeometry(wingShape), paper);
    wing.rotation.x = -Math.PI / 2;
    wing.scale.x = s;
    pivot.add(wing);
    r.body.add(pivot);
    r.parts[s < 0 ? 'wingL' : 'wingR'] = pivot;
  }
  return r;
}

/** Faceless Scribe: a tall robed figure with a blank oval mask, a floating ledger and a long quill. */
function scribe(color: number, accent: number): ModelRig {
  const r = rig(2.1);
  const robe = std(color, { roughness: 0.85 });
  const mask = std(0xd8d4cc, { roughness: 0.35 });
  const ledger = std(0x4a3a2c, { roughness: 0.8 });
  const quill = std(0xe8e4dc, { roughness: 0.6 });
  const glow = glowMat(accent, 2.4);
  track(r, robe, mask, ledger, quill, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.ConeGeometry(0.5, 1.5, 8), robe, 0, 0.75, 0));
  r.body.add(mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.5, 8), robe, 0, 1.6, 0));
  r.body.add(mesh(new THREE.ConeGeometry(0.26, 0.45, 8), robe, 0, 2.02, -0.04));
  // Faceless: a smooth mask with one ink line where a mouth would be.
  r.body.add(mesh(new THREE.SphereGeometry(0.16, 10, 8).scale(0.85, 1.1, 0.6), mask, 0, 1.86, 0.12));
  r.body.add(mesh(new THREE.BoxGeometry(0.12, 0.012, 0.02), glow, 0, 1.8, 0.21));
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(0.24 * s, 1.72, 0);
    arm.add(mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.6, 6), robe, 0, -0.3, 0.06));
    if (s > 0) {
      // The quill: a long feather whose glowing nib draws the glyphs.
      arm.add(mesh(new THREE.ConeGeometry(0.06, 0.7, 4), quill, 0, -0.5, 0.35).rotateX(Math.PI / 2 + 0.5));
      arm.add(mesh(new THREE.SphereGeometry(0.035, 5, 4), glow, 0, -0.66, 0.62));
    } else {
      arm.add(mesh(new THREE.BoxGeometry(0.34, 0.06, 0.26), ledger, 0, -0.62, 0.2));
    }
    r.body.add(arm);
    r.parts[s < 0 ? 'armL' : 'armR'] = arm;
  }
  return r;
}

/**
 * The Archivist of a Thousand Hands: a hunched, hooded scholar with a fan of paper hands behind it (it turns
 * slowly), a lectern-like grimoire held out in front (the weak point: entities.ts lights it as a read fills) and an
 * exposed ink core at the chest.
 */
function archivist(color: number, accent: number): ModelRig {
  const r = rig(4.0);
  const robe = std(color, { roughness: 0.8 });
  const trim = std(0x6a5a3a, { roughness: 0.6, metalness: 0.3 });
  const paper = std(0xd8ccb0, { roughness: 0.9 });
  const glow = glowMat(accent, 2.4);
  track(r, robe, trim, paper, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.ConeGeometry(1.15, 2.4, 10), robe, 0, 1.2, 0));
  r.body.add(mesh(new THREE.SphereGeometry(0.62, 10, 8).scale(1, 0.8, 1), robe, 0, 2.55, -0.12));
  r.body.add(mesh(new THREE.ConeGeometry(0.5, 0.9, 10), robe, 0, 3.15, 0.05).rotateX(0.35));
  r.body.add(mesh(new THREE.TorusGeometry(0.42, 0.05, 5, 14), trim, 0, 2.95, 0.28).rotateX(1.2));
  eyes(r, glow, 2.92, 0.5, 0.12, 0.045);
  // The fan of paper hands: thin palms with three fingers, around a ring behind the shoulders.
  const fan = new THREE.Group();
  fan.position.set(0, 2.6, -0.65);
  // Every palm and finger sits directly in the fan group (no group per hand), so the whole fan merges into one
  // paper mesh plus one outline (draw-call budget, PERFORMANCE_REPORT §7.7).
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const rot = a - Math.PI / 2;
    const hx = Math.cos(a) * 1.25;
    const hy = Math.sin(a) * 1.25;
    fan.add(mesh(new THREE.BoxGeometry(0.24, 0.3, 0.04), paper, hx, hy, 0).rotateZ(rot));
    for (let f = 0; f < 3; f++) {
      const ox = -0.08 + f * 0.08;
      const oy = 0.24;
      fan.add(mesh(new THREE.BoxGeometry(0.05, 0.2, 0.04), paper, hx + ox * Math.cos(rot) - oy * Math.sin(rot), hy + ox * Math.sin(rot) + oy * Math.cos(rot), 0).rotateZ(rot));
    }
  }
  fan.add(mesh(new THREE.TorusGeometry(1.25, 0.04, 4, 24), trim));
  r.body.add(fan);
  r.parts.halo = fan;
  // The grimoire (weak point): an open book held out on two arms; its pages glow as a read fills.
  const pageMat = glowMat(accent, 0.6);
  pageMat.userData.grimoire = true;
  track(r, pageMat);
  const grimoire = new THREE.Group();
  grimoire.position.set(0, 2.0, 0.95);
  grimoire.add(mesh(new THREE.BoxGeometry(0.9, 0.06, 0.6), trim).rotateX(-0.5));
  for (const s of [-1, 1]) grimoire.add(mesh(new THREE.BoxGeometry(0.4, 0.04, 0.52), pageMat, 0.21 * s, 0.05, 0.02).rotateX(-0.5).rotateZ(0.12 * s));
  r.body.add(grimoire);
  r.parts.grimoire = grimoire;
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(0.7 * s, 2.45, 0.2);
    arm.add(mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.9, 6), robe, 0, -0.35, 0.3).rotateX(-0.9));
    r.body.add(arm);
    r.parts[s < 0 ? 'armL' : 'armR'] = arm;
  }
  const core = mesh(new THREE.OctahedronGeometry(0.18, 0), glowMat(accent, 2.5), 0, 2.3, 0.62);
  r.body.add(core);
  track(r, core.material as THREE.MeshStandardMaterial);
  r.parts.core = core;
  return r;
}

/** A group whose `halo` spin (about local z, entities.ts) turns about the up axis: tilted flat at height `y`. */
function flatSpinner(r: ModelRig, y: number): THREE.Group {
  const tilt = new THREE.Group();
  tilt.position.set(0, y, 0);
  tilt.rotation.x = -Math.PI / 2;
  const spin = new THREE.Group();
  tilt.add(spin);
  r.body.add(tilt);
  r.parts.halo = spin;
  return spin;
}

/**
 * Inverse Shard: a floating obsidian crystal with one pale slit, circled by a ring of spikes that all point inward
 * (the pull reads in the silhouette before the windup does).
 */
function inverseShard(color: number, accent: number): ModelRig {
  const r = rig(1.6);
  const obsidian = std(color, { roughness: 0.25, metalness: 0.3 });
  const spike = std(0xbfb4d8, { roughness: 0.4 });
  const glow = glowMat(accent, 2.4);
  track(r, obsidian, spike, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.OctahedronGeometry(0.34, 0).scale(1, 1.7, 1), obsidian, 0, 0.98, 0));
  r.body.add(mesh(new THREE.BoxGeometry(0.05, 0.42, 0.04), glow, 0, 1.0, 0.27));
  // A short inverted shard under the body anchors the float at the isometric angle.
  r.body.add(mesh(new THREE.ConeGeometry(0.1, 0.36, 4), obsidian, 0, 0.3, 0).rotateX(Math.PI));
  const ring = flatSpinner(r, 0.98);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    // Each cone points at the centre: the tip faces inward, the base outward.
    ring.add(mesh(new THREE.ConeGeometry(0.08, 0.34, 4), spike, Math.cos(a) * 0.66, Math.sin(a) * 0.66, 0).rotateZ(a + Math.PI / 2));
  }
  return r;
}

/**
 * Light Devourer: a squat dark sphere that is mostly mouth: a ring of teeth around a lightless disc with a violet
 * rim. The rim (`maw`) brightens steadily with every swallowed charge (entities.ts), never flashing.
 */
function lightDevourer(color: number, accent: number): ModelRig {
  const r = rig(1.6);
  const hide = std(color, { roughness: 0.6 });
  const tooth = std(0xd8d0e8, { roughness: 0.45 });
  const voidMat = std(0x020104, { roughness: 1 });
  const glow = glowMat(accent, 2.2);
  const rim = glowMat(accent, 1.2);
  rim.userData.maw = true;
  track(r, hide, tooth, voidMat, glow, rim);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.SphereGeometry(0.72, 12, 9).scale(1, 0.85, 1), hide, 0, 0.78, 0));
  for (const s of [-1, 1]) for (const z of [0.3, -0.3]) r.body.add(mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.26, 5), hide, 0.4 * s, 0.13, z));
  r.body.add(mesh(new THREE.CircleGeometry(0.44, 14), voidMat, 0, 0.8, 0.62));
  const maw = mesh(new THREE.TorusGeometry(0.46, 0.05, 5, 18), rim, 0, 0.8, 0.6);
  r.body.add(maw);
  r.parts.maw = maw;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    r.body.add(mesh(new THREE.ConeGeometry(0.06, 0.2, 4), tooth, Math.cos(a) * 0.42, 0.8 + Math.sin(a) * 0.42, 0.6).rotateZ(a + Math.PI / 2));
  }
  for (const x of [-0.2, 0, 0.2]) r.body.add(mesh(new THREE.SphereGeometry(0.045, 6, 4), glow, x, 1.38 - Math.abs(x) * 0.4, 0.42));
  return r;
}

/**
 * Unthreaded Weaver: a thin, tattered figure with a pale needle mask, a spindle in one hand and loose glowing
 * threads in the other, under a slowly turning crown of needles.
 */
function unthreadedWeaver(color: number, accent: number): ModelRig {
  const r = rig(1.9);
  const robe = std(color, { roughness: 0.85 });
  const mask = std(0xdcd6e6, { roughness: 0.35 });
  const glow = glowMat(accent, 2.2);
  track(r, robe, mask, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.ConeGeometry(0.36, 1.35, 6), robe, 0, 0.68, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    r.body.add(mesh(new THREE.ConeGeometry(0.07, 0.3, 3), robe, Math.cos(a) * 0.32, 0.08, Math.sin(a) * 0.32).rotateX(Math.PI));
  }
  r.body.add(mesh(new THREE.OctahedronGeometry(0.16, 0).scale(0.8, 1.5, 0.7), mask, 0, 1.5, 0.04));
  r.body.add(mesh(new THREE.BoxGeometry(0.1, 0.014, 0.02), glow, 0, 1.52, 0.15));
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(0.2 * s, 1.26, 0);
    arm.add(mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.56, 5), robe, 0, -0.26, 0.08));
    if (s > 0) {
      arm.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 6), mask, 0, -0.56, 0.16));
      arm.add(mesh(new THREE.SphereGeometry(0.1, 8, 6).scale(1, 0.6, 1), glow, 0, -0.56, 0.16));
    } else {
      for (const dx of [-0.05, 0.05]) arm.add(mesh(new THREE.BoxGeometry(0.012, 0.5, 0.012), glow, dx, -0.74, 0.12));
    }
    r.body.add(arm);
    r.parts[s < 0 ? 'armL' : 'armR'] = arm;
  }
  const crown = flatSpinner(r, 1.82);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    crown.add(mesh(new THREE.BoxGeometry(0.02, 0.02, 0.3), glow, Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.1));
  }
  return r;
}

/**
 * Broken Hourglass: a stone frame on three stubby legs holding two glass bulbs; the upper bulb is cracked open
 * and a thin stream of glowing sand falls into the heap below. Grains of sand drift around it.
 */
function brokenHourglass(color: number, accent: number): ModelRig {
  const r = rig(1.9);
  const stone = std(color, { roughness: 0.85 });
  const glass = std(0x8a849c, { roughness: 0.15, metalness: 0.2 });
  const sand = std(0xd8c4a0, { roughness: 0.95 });
  const glow = glowMat(accent, 1.8);
  track(r, stone, glass, sand, glow);
  r.glow.push(glow);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    r.body.add(mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.3, 5), stone, Math.cos(a) * 0.5, 0.15, Math.sin(a) * 0.5));
  }
  r.body.add(mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.14, 8), stone, 0, 0.36, 0));
  r.body.add(mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.12, 8), stone, 0, 1.78, 0));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 3;
    r.body.add(mesh(new THREE.BoxGeometry(0.12, 1.32, 0.12), stone, Math.cos(a) * 0.58, 1.07, Math.sin(a) * 0.58));
  }
  r.body.add(mesh(new THREE.ConeGeometry(0.46, 0.66, 8), glass, 0, 0.76, 0));
  // The upper bulb is broken: fewer, jagged facets with a glowing crack.
  r.body.add(mesh(new THREE.ConeGeometry(0.46, 0.66, 5, 1, true, 0.4, Math.PI * 1.5), glass, 0, 1.39, 0).rotateX(Math.PI));
  r.body.add(mesh(new THREE.ConeGeometry(0.32, 0.26, 8), sand, 0, 0.56, 0));
  r.body.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 4), glow, 0, 0.98, 0));
  const grains = flatSpinner(r, 1.1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    grains.add(mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), glow, Math.cos(a) * 0.95, Math.sin(a) * 0.95, (i % 2) * 0.3 - 0.15));
  }
  return r;
}

/**
 * The Unraveler: a hovering length of fraying cloth with a needle-shaped mask, two long shear blades held crossed
 * in front of it (the arms swing them on the windup), the pin where they cross as its weak point, and a wheel of
 * needles turning behind it. Loose threads hang to the floor under the float.
 */
function unraveler(color: number, accent: number): ModelRig {
  const r = rig(4.2);
  const cloth = std(color, { roughness: 0.85 });
  const mask = std(0xe4def0, { roughness: 0.3 });
  const blade = std(0x9a94b0, { roughness: 0.25, metalness: 0.6 });
  const glow = glowMat(accent, 2.2);
  track(r, cloth, mask, blade, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.ConeGeometry(1.0, 2.4, 9, 1, true), cloth, 0, 2.2, 0));
  r.body.add(mesh(new THREE.SphereGeometry(0.5, 10, 8).scale(1, 0.8, 1), cloth, 0, 3.35, -0.05));
  r.body.add(mesh(new THREE.OctahedronGeometry(0.3, 0).scale(0.7, 1.9, 0.5), mask, 0, 3.45, 0.38));
  r.body.add(mesh(new THREE.BoxGeometry(0.16, 0.02, 0.02), glow, 0, 3.5, 0.55));
  // Loose threads under the hem: they read as the cloth coming undone and mark the float height.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const len = 0.6 + (i % 3) * 0.25;
    r.body.add(mesh(new THREE.BoxGeometry(0.02, len, 0.02), glow, Math.cos(a) * 0.8, 1.0 - len / 2, Math.sin(a) * 0.8));
  }
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(0.75 * s, 3.0, 0.15);
    arm.add(mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.8, 6), cloth, 0, -0.3, 0.25).rotateX(-0.9));
    // A long single-edged blade, tilted so the pair crosses in front of the chest.
    arm.add(mesh(new THREE.ConeGeometry(0.16, 2.0, 4).scale(1, 1, 0.18), blade, -0.55 * s, -0.55, 0.75).rotateZ(0.95 * s));
    r.body.add(arm);
    r.parts[s < 0 ? 'armL' : 'armR'] = arm;
  }
  const wheel = new THREE.Group();
  wheel.position.set(0, 3.0, -0.8);
  wheel.add(mesh(new THREE.TorusGeometry(1.15, 0.05, 4, 24), blade));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    wheel.add(mesh(new THREE.BoxGeometry(0.03, 0.5, 0.03), glow, Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0).rotateZ(a - Math.PI / 2));
  }
  r.body.add(wheel);
  r.parts.halo = wheel;
  const core = mesh(new THREE.OctahedronGeometry(0.2, 0), glowMat(accent, 2.5), 0, 2.55, 0.95);
  r.body.add(core);
  track(r, core.material as THREE.MeshStandardMaterial);
  r.parts.core = core;
  return r;
}

// ---------------------------------------------------------------- The Prison's Heart (C7b)
/**
 * The Hollow Crown: a floating crown with nothing under it. A dark band with seven upward thread-spikes, a
 * pale weave-green gem hanging in the empty middle (its weak point, `core`, swells while the Mantle lies open),
 * a slowly turning halo of needles above it and loose glowing strands trailing down toward the floor.
 */
function sovereignCrown(color: number, accent: number): ModelRig {
  const r = rig(3.4);
  const band = std(color, { roughness: 0.4, metalness: 0.5 });
  const bone = std(0xd8d0c4, { roughness: 0.45 });
  const glow = glowMat(accent, 2.2);
  track(r, band, bone, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.TorusGeometry(0.78, 0.13, 6, 14).rotateX(Math.PI / 2), band, 0, 2.4, 0));
  r.body.add(mesh(new THREE.CylinderGeometry(0.82, 0.74, 0.22, 14, 1, true), band, 0, 2.52, 0));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const tall = i % 2 === 0 ? 0.62 : 0.42;
    r.body.add(mesh(new THREE.ConeGeometry(0.09, tall, 4), bone, Math.cos(a) * 0.78, 2.62 + tall / 2, Math.sin(a) * 0.78));
    // A small glowing bead caps each spike: the crown's outline reads at a distance.
    r.body.add(mesh(new THREE.OctahedronGeometry(0.06, 0), glow, Math.cos(a) * 0.78, 2.66 + tall, Math.sin(a) * 0.78));
  }
  // Strands hang from the band: they mark the float height over the floor.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    const len = 0.9 + (i % 3) * 0.35;
    r.body.add(mesh(new THREE.BoxGeometry(0.025, len, 0.025), glow, Math.cos(a) * 0.7, 2.3 - len / 2, Math.sin(a) * 0.7));
  }
  const core = mesh(new THREE.OctahedronGeometry(0.24, 0).scale(1, 1.4, 1), glowMat(accent, 2.5), 0, 2.45, 0);
  r.body.add(core);
  track(r, core.material as THREE.MeshStandardMaterial);
  r.parts.core = core;
  const halo = flatSpinner(r, 3.25);
  halo.add(mesh(new THREE.TorusGeometry(0.5, 0.025, 4, 20), band));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    halo.add(mesh(new THREE.BoxGeometry(0.02, 0.22, 0.02), glow, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0).rotateZ(a - Math.PI / 2));
  }
  return r;
}

/**
 * The Hollow Mantle: a tall empty robe that walks with nobody inside it. A faceless hood over a dark face disc,
 * two long sleeves (the arms swing them on the sweep) and a robe made of two halves (`robeL`, `robeR`) that swing
 * apart when it falls open (entities.ts), showing the hollow glow inside (`hollow`, visible only while open).
 */
function sovereignMantle(color: number, accent: number): ModelRig {
  const r = rig(3.8);
  const cloth = std(color, { roughness: 0.9 });
  // Back faces only: from outside the lining shows its far inner wall, so the hollow glow reads inside it.
  const lining = std(0x3c2a3e, { roughness: 0.8, side: THREE.BackSide });
  const voidMat = std(0x030205, { roughness: 1 });
  const glow = glowMat(accent, 2.0);
  track(r, cloth, lining, voidMat, glow);
  r.glow.push(glow);
  // Shoulders and hood stay put. The hood is open at the front over a lightless face.
  r.body.add(mesh(new THREE.CylinderGeometry(0.62, 0.8, 0.5, 10), cloth, 0, 3.0, 0));
  r.body.add(mesh(new THREE.SphereGeometry(0.5, 10, 8, Math.PI * 0.7, Math.PI * 1.6, 0, Math.PI * 0.62), cloth, 0, 3.25, -0.04));
  r.body.add(mesh(new THREE.CircleGeometry(0.3, 12), voidMat, 0, 3.3, 0.3));
  r.body.add(mesh(new THREE.BoxGeometry(0.4, 0.03, 0.03), glow, 0, 3.0, 0.66));
  // The lining and a glowing seam down its front are only seen while the halves stand apart.
  r.body.add(mesh(new THREE.CylinderGeometry(0.55, 0.95, 2.5, 10, 1, true), lining, 0, 1.4, -0.1));
  r.body.add(mesh(new THREE.BoxGeometry(0.05, 2.3, 0.05), glow, 0, 1.4, 0.62).rotateX(-0.16));
  for (const s of [-1, 1]) {
    // Each robe half hinges at the shoulder: s > 0 is the right half (+x), s < 0 the left one.
    const half = new THREE.Group();
    half.position.set(0.04 * s, 2.85, 0.1);
    half.add(mesh(new THREE.CylinderGeometry(0.7, 1.2, 2.8, 8, 1, true, s > 0 ? 0 : Math.PI, Math.PI), cloth, 0, -1.4, -0.1));
    r.body.add(half);
    r.parts[s < 0 ? 'robeL' : 'robeR'] = half;
    const arm = new THREE.Group();
    arm.position.set(1.0 * s, 2.95, 0);
    arm.add(mesh(new THREE.CylinderGeometry(0.16, 0.3, 1.5, 7), cloth, 0, -0.7, 0.1));
    r.body.add(arm);
    r.parts[s < 0 ? 'armL' : 'armR'] = arm;
  }
  // The hollow glow inside (double-sided so it gets no outline shell): shown only while the Mantle lies open.
  const hollowMat = glowMat(accent, 3.2);
  hollowMat.side = THREE.DoubleSide;
  const hollow = mesh(new THREE.OctahedronGeometry(0.42, 0).scale(1, 1.7, 1), hollowMat, 0, 1.6, 0);
  hollow.visible = false;
  r.body.add(hollow);
  r.parts.hollow = hollow;
  return r;
}
