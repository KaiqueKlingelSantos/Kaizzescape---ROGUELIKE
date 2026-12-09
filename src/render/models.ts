import * as THREE from 'three';
import type { EnemyShape } from '../data/enemies';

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

function std(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...opts });
  m.userData.baseEmissive = (m.emissive as THREE.Color).clone();
  m.userData.baseIntensity = m.emissiveIntensity;
  return m;
}

function glowMat(color: number, intensity = 2.5): THREE.MeshStandardMaterial {
  return std(0x000000, { emissive: new THREE.Color(color), emissiveIntensity: intensity, roughness: 0.4 });
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function rig(top: number): ModelRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  return { root, body, materials: [], glow: [], parts: {}, outlines: [], top };
}

function track(r: ModelRig, ...mats: THREE.MeshStandardMaterial[]): void {
  for (const m of mats) if (!r.materials.includes(m)) r.materials.push(m);
}

/** Kaizz, the Last Weaver: hooded robe, floating Loom halo, glowing hands. */
export function buildWeaver(color: number, accent: number): ModelRig {
  const r = rig(2.0);
  const robe = std(color, { roughness: 0.75, emissive: new THREE.Color(accent), emissiveIntensity: 0.06 });
  const trim = std(0x1a2440);
  const glow = glowMat(accent, 3);
  const skin = std(0x0a0d14);
  track(r, robe, trim, skin, glow);
  r.glow.push(glow);
  const robeGeo = new THREE.ConeGeometry(0.46, 1.25, 8, 1, true);
  r.body.add(mesh(robeGeo, robe, 0, 0.62, 0));
  // Inverted-hull rim in the accent color: the player silhouette must read first in any fight.
  const rim = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(0.75), side: THREE.BackSide });
  const robeRim = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.33, 8, 1, false), rim);
  robeRim.position.set(0, 0.6, 0);
  r.body.add(robeRim);
  const hoodRim = new THREE.Mesh(new THREE.ConeGeometry(0.31, 0.63, 8), rim);
  hoodRim.position.set(0, 1.61, -0.03);
  r.body.add(hoodRim);
  r.body.add(mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.45, 8), trim, 0, 1.15, 0));
  const hood = mesh(new THREE.ConeGeometry(0.27, 0.55, 8), robe, 0, 1.62, -0.03);
  r.body.add(hood);
  r.body.add(mesh(new THREE.SphereGeometry(0.17, 10, 8), skin, 0, 1.43, 0.06));
  const eyes = new THREE.Group();
  for (const s of [-1, 1]) eyes.add(mesh(new THREE.SphereGeometry(0.035, 6, 4), glow, 0.06 * s, 1.46, 0.2));
  r.body.add(eyes);
  const halo = mesh(new THREE.TorusGeometry(0.34, 0.03, 6, 32), glow, 0, 1.55, -0.32);
  r.body.add(halo);
  r.parts.halo = halo;
  for (const s of [-1, 1]) {
    const hand = mesh(new THREE.SphereGeometry(0.09, 8, 6), glow, 0.42 * s, 1.0, 0.12);
    r.body.add(hand);
    r.parts[s < 0 ? 'handL' : 'handR'] = hand;
  }
  const cape = mesh(new THREE.PlaneGeometry(0.62, 1.0), std(0x162241, { side: THREE.DoubleSide }), 0, 0.85, -0.3);
  cape.rotation.x = 0.18;
  r.body.add(cape);
  r.parts.cape = cape;
  return r;
}

const ENEMY_OUTLINE = new THREE.MeshBasicMaterial({ color: 0x07060c, side: THREE.BackSide });

/**
 * Inverted-hull outline: a dark back-face shell on every sizeable mesh, parented to the mesh so it
 * follows animated parts. Gives enemies a crisp silhouette against any floor color.
 */
function addOutline(r: ModelRig, mat: THREE.Material, thickness = 0.07): ModelRig {
  const meshes: THREE.Mesh[] = [];
  r.body.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  for (const m of meshes) {
    const geo = m.geometry;
    // Flat or double-sided meshes (wings, capes) have no "inside": a back-face shell would show as a solid black copy.
    const mat0 = Array.isArray(m.material) ? m.material[0] : m.material;
    if (geo.type === 'PlaneGeometry' || geo.type === 'ShapeGeometry' || mat0.side === THREE.DoubleSide) continue;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const radius = geo.boundingSphere!.radius;
    if (radius < 0.07) continue;
    // Thin pieces (glow edges, trims, rune rings): a uniformly scaled shell would hide them and overshoot their ends.
    if (!geo.boundingBox) geo.computeBoundingBox();
    const size = geo.boundingBox!.getSize(new THREE.Vector3());
    if (Math.min(size.x, size.y, size.z) < 0.05) continue;
    const shell = new THREE.Mesh(geo, mat);
    shell.scale.setScalar(1 + thickness / radius);
    shell.castShadow = false;
    m.add(shell);
    r.outlines.push(shell);
  }
  return r;
}

export function buildEnemy(shape: EnemyShape, color: number, accent: number): ModelRig {
  return addOutline(buildEnemyBody(shape, color, accent), ENEMY_OUTLINE);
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
  }
}

function eyes(r: ModelRig, glow: THREE.MeshStandardMaterial, y: number, z: number, spread: number, size = 0.05): void {
  for (const s of [-1, 1]) r.body.add(mesh(new THREE.SphereGeometry(size, 6, 4), glow, spread * s, y, z));
}

function thornling(color: number, accent: number): ModelRig {
  const r = rig(1.1);
  const skin = std(color);
  const spike = std(0x2b3d1f);
  const glow = glowMat(accent);
  track(r, skin, spike, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.IcosahedronGeometry(0.42, 0), skin, 0, 0.5, 0));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const s = mesh(new THREE.ConeGeometry(0.08, 0.4, 4), spike, Math.cos(a) * 0.36, 0.62 + (i % 2) * 0.12, Math.sin(a) * 0.36);
    s.lookAt(Math.cos(a) * 2, 1.2, Math.sin(a) * 2);
    s.rotateX(Math.PI / 2);
    r.body.add(s);
  }
  eyes(r, glow, 0.58, 0.36, 0.13);
  for (const s of [-1, 1]) r.body.add(mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.3, 4), spike, 0.2 * s, 0.12, 0));
  return r;
}

function sporecaster(color: number, accent: number): ModelRig {
  const r = rig(1.5);
  const stem = std(0xcdbfa3);
  const cap = std(color);
  const glow = glowMat(accent, 2.2);
  track(r, stem, cap, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.8, 8), stem, 0, 0.4, 0));
  const capMesh = mesh(new THREE.SphereGeometry(0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), cap, 0, 0.78, 0);
  capMesh.scale.y = 0.75;
  r.body.add(capMesh);
  r.parts.cap = capMesh;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    r.body.add(mesh(new THREE.SphereGeometry(0.07, 6, 4), glow, Math.cos(a) * 0.36, 1.0, Math.sin(a) * 0.36));
  }
  eyes(r, glow, 0.62, 0.2, 0.07, 0.04);
  return r;
}

function duskstalker(color: number, accent: number): ModelRig {
  const r = rig(1.2);
  const skin = std(color, { roughness: 0.5 });
  const blade = std(0x16101f, { metalness: 0.6, roughness: 0.3 });
  const bone = std(0xcfc6e0, { roughness: 0.6 });
  const scarfMat = std(0x5a3f8a, { side: THREE.DoubleSide, roughness: 0.8 });
  const glow = glowMat(accent, 3);
  track(r, skin, blade, bone, scarfMat, glow);
  r.glow.push(glow);
  const torso = mesh(new THREE.ConeGeometry(0.3, 1.0, 5), skin, 0, 0.6, 0);
  torso.rotation.x = 0.35;
  r.body.add(torso);
  r.body.add(mesh(new THREE.OctahedronGeometry(0.2, 0), skin, 0, 1.1, 0.18));
  // Secondary form (Phase 4, audit R2): a pale bone mask gives the dark assassin a light shape that
  // reads against the floor in grayscale.
  const mask = mesh(new THREE.ConeGeometry(0.13, 0.3, 4), bone, 0, 1.12, 0.33);
  mask.rotation.x = Math.PI / 2;
  r.body.add(mask);
  eyes(r, glow, 1.14, 0.42, 0.06, 0.035);
  for (const s of [-1, 1]) {
    const b = mesh(new THREE.BoxGeometry(0.05, 0.08, 0.7), blade, 0.32 * s, 0.7, 0.3);
    b.rotation.y = -0.3 * s;
    r.body.add(b);
    // Glowing cutting edge along each blade.
    const edge = mesh(new THREE.BoxGeometry(0.018, 0.02, 0.66), glow, 0.32 * s + 0.03 * s, 0.66, 0.31);
    edge.rotation.y = -0.3 * s;
    r.body.add(edge);
  }
  // Trailing scarf: motion read when the assassin lunges.
  const scarf = mesh(new THREE.PlaneGeometry(0.2, 0.7), scarfMat, 0, 0.95, -0.28);
  scarf.rotation.x = 0.9;
  r.body.add(scarf);
  r.parts.cape = scarf;
  return r;
}

function barkhide(color: number, accent: number): ModelRig {
  const r = rig(2.0);
  const bark = std(color);
  const moss = std(0x3f6b2e);
  const glow = glowMat(accent, 1.8);
  track(r, bark, moss, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.BoxGeometry(1.2, 1.25, 0.95), bark, 0, 0.85, 0));
  r.body.add(mesh(new THREE.BoxGeometry(1.25, 0.25, 1.0), moss, 0, 1.55, 0));
  r.body.add(mesh(new THREE.BoxGeometry(0.5, 0.42, 0.45), bark, 0, 1.8, 0.15));
  r.body.add(mesh(new THREE.BoxGeometry(0.8, 0.06, 0.02), glow, 0, 1.0, 0.49));
  r.body.add(mesh(new THREE.BoxGeometry(0.06, 0.6, 0.02), glow, -0.2, 0.8, 0.49));
  eyes(r, glow, 1.85, 0.38, 0.12, 0.05);
  for (const s of [-1, 1]) {
    const arm = mesh(new THREE.BoxGeometry(0.38, 1.1, 0.4), bark, 0.82 * s, 0.75, 0.1);
    r.body.add(arm);
    r.parts[s < 0 ? 'armL' : 'armR'] = arm;
  }
  return r;
}

function shaman(color: number, accent: number): ModelRig {
  const r = rig(2.1);
  const robe = std(color);
  const mask = std(0xd8d2c0);
  const wood = std(0x4a3526);
  const bone = std(0xb8ab90, { roughness: 0.7 });
  const glow = glowMat(accent, 2.6);
  track(r, robe, mask, wood, bone, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.ConeGeometry(0.42, 1.4, 7), robe, 0, 0.7, 0));
  // Collar mantle with a glowing trim: breaks the plain cone (secondary form, Phase 4).
  r.body.add(mesh(new THREE.ConeGeometry(0.4, 0.32, 7), robe, 0, 1.2, 0));
  const trim = mesh(new THREE.TorusGeometry(0.33, 0.018, 4, 21), glow, 0, 1.08, 0);
  trim.rotation.x = Math.PI / 2;
  r.body.add(trim);
  r.body.add(mesh(new THREE.BoxGeometry(0.34, 0.42, 0.12), mask, 0, 1.45, 0.16));
  eyes(r, glow, 1.5, 0.23, 0.07, 0.04);
  // Antler headdress: a light, branching top that no other enemy has.
  for (const s of [-1, 1]) {
    const antler = new THREE.Group();
    antler.position.set(0.12 * s, 1.62, 0.08);
    antler.rotation.z = -0.55 * s;
    antler.add(mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.46, 5), bone, 0, 0.23, 0));
    const tine = mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.22, 5), bone, 0.06 * s, 0.3, 0);
    tine.rotation.z = 0.8 * s;
    antler.add(tine);
    r.body.add(antler);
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

function gloomwing(color: number, accent: number): ModelRig {
  const r = rig(2.3);
  const skin = std(color);
  const wing = std(0x46698c, { side: THREE.DoubleSide, transparent: true, opacity: 0.92, emissive: new THREE.Color(accent), emissiveIntensity: 0.12 });
  const glow = glowMat(accent, 2.8);
  track(r, skin, wing, glow);
  r.glow.push(glow);
  r.body.position.y = 1.4;
  r.body.add(mesh(new THREE.SphereGeometry(0.26, 8, 6), skin, 0, 0, 0));
  r.body.add(mesh(new THREE.ConeGeometry(0.12, 0.4, 5), skin, 0, -0.05, -0.3).rotateX(-Math.PI / 2));
  eyes(r, glow, 0.05, 0.22, 0.08, 0.045);
  // Tail: a thin trailing spike lengthens the flyer's silhouette.
  const tail = mesh(new THREE.ConeGeometry(0.05, 0.5, 4), skin, 0, -0.02, -0.55);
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

function bramblebomb(color: number, accent: number): ModelRig {
  const r = rig(1.0);
  const skin = std(color);
  const glow = glowMat(accent, 2.2);
  track(r, skin, glow);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.DodecahedronGeometry(0.38, 0), skin, 0, 0.42, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    r.body.add(mesh(new THREE.ConeGeometry(0.06, 0.22, 4), skin, Math.cos(a) * 0.36, 0.42, Math.sin(a) * 0.36).rotateZ(Math.PI / 2 * (i % 2 ? 1 : -1)));
  }
  const fuse = mesh(new THREE.SphereGeometry(0.11, 8, 6), glow, 0, 0.86, 0);
  r.body.add(fuse);
  r.parts.fuse = fuse;
  return r;
}

function warden(color: number, accent: number): ModelRig {
  const r = rig(4.6);
  const bark = std(color);
  const moss = std(0x355e2a);
  const glow = glowMat(accent, 2.2);
  const core = glowMat(accent, 3.5);
  track(r, bark, moss, glow, core);
  r.glow.push(glow);
  r.body.add(mesh(new THREE.CylinderGeometry(1.0, 1.45, 2.8, 9), bark, 0, 1.4, 0));
  r.body.add(mesh(new THREE.CylinderGeometry(1.15, 1.0, 0.9, 9), moss, 0, 3.1, 0));
  const head = mesh(new THREE.DodecahedronGeometry(0.75, 0), bark, 0, 3.75, 0.2);
  r.body.add(head);
  eyes(r, glow, 3.8, 0.85, 0.28, 0.1);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const b = mesh(new THREE.ConeGeometry(0.12, 1.4, 4), bark, Math.cos(a) * 0.7, 4.4, Math.sin(a) * 0.5);
    b.rotation.z = Math.cos(a) * 0.6;
    b.rotation.x = Math.sin(a) * 0.4;
    r.body.add(b);
  }
  const coreMesh = mesh(new THREE.IcosahedronGeometry(0.42, 1), core, 0, 1.9, 1.05);
  r.body.add(coreMesh);
  r.parts.core = coreMesh;
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(1.35 * s, 2.6, 0);
    arm.add(mesh(new THREE.CylinderGeometry(0.28, 0.4, 2.4, 6), bark, 0, -1.1, 0.2));
    arm.add(mesh(new THREE.DodecahedronGeometry(0.45, 0), moss, 0, -2.3, 0.35));
    r.body.add(arm);
    r.parts[s < 0 ? 'armL' : 'armR'] = arm;
  }
  r.parts.coreMat = coreMesh;
  r.glow.push(core);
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
