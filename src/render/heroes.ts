import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHARACTER_BY_ID } from '../data/characters';
import { glowMat, mesh, rig, std, track, type ModelRig } from './models';

/**
 * The six hero models (docs/specs/CONTENT_EXPANSION.md §3.1), procedural low-poly like every other model:
 * no third-party assets. Every hero keeps the part names the entity view animates (`handL`, `handR`, and
 * optionally `cape`, `halo`), stands about 2 m tall, and wears an accent-colored inverted-hull rim on its main
 * masses so the player reads first in any fight (art bible §5). Silhouettes differ in grayscale: short coat
 * and staff (Kaizz), wide armored block with a back lantern (Brann), tall needle (Vessa), armillary rings
 * (Orin), floating flared robe with an orbiting anchor (Sefa), veiled four-armed figure under a wheel (Ilunë).
 */
export function buildHero(characterId: string): ModelRig {
  const c = CHARACTER_BY_ID.get(characterId) ?? CHARACTER_BY_ID.get('char.kaizz')!;
  let r: ModelRig;
  switch (c.id) {
    case 'char.brann': r = buildBrann(c.color, c.accent); break;
    case 'char.vessa': r = buildVessa(c.color, c.accent); break;
    case 'char.orin': r = buildOrin(c.color, c.accent); break;
    case 'char.sefa': r = buildSefa(c.color, c.accent); break;
    case 'char.ilune': r = buildIlune(c.color, c.accent); break;
    default: r = buildKaizz(c.color, c.accent);
  }
  return mergeStatic(r);
}

/**
 * Draw-call budget: the body's static pieces (direct children that are plain meshes, not animated parts)
 * are merged into one mesh per material and shadow flag. Animated parts and their children stay separate.
 * A hero goes from ~45 meshes to ~15 (docs/PERFORMANCE_REPORT.md §7.6).
 */
export function mergeStatic(r: ModelRig): ModelRig {
  const animated = new Set(Object.values(r.parts));
  // The body and every group under it (staff, loom frame, lantern, rings...): a group moves as one.
  const groups: THREE.Object3D[] = [];
  r.body.traverse((o) => { if (o === r.body || (o as THREE.Group).isGroup) groups.push(o); });
  for (const g of groups) mergeChildren(g, animated);
  return r;
}

function mergeChildren(container: THREE.Object3D, animated: ReadonlySet<THREE.Object3D>): void {
  const buckets = new Map<string, THREE.Mesh[]>();
  for (const child of container.children) {
    const m = child as THREE.Mesh;
    if (!m.isMesh || animated.has(m) || m.children.length > 0 || Array.isArray(m.material)) continue;
    const key = `${(m.material as THREE.Material).uuid}|${m.castShadow ? 1 : 0}`;
    const list = buckets.get(key);
    if (list) list.push(m);
    else buckets.set(key, [m]);
  }
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const geos: THREE.BufferGeometry[] = [];
    for (const m of list) {
      m.updateMatrix();
      const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
      // Keep only the attributes every primitive has, so the merge never fails on a missing uv.
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
      geos.push(g);
    }
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const out = new THREE.Mesh(merged, list[0].material);
    out.castShadow = list[0].castShadow;
    for (const m of list) {
      container.remove(m);
      m.geometry.dispose();
    }
    container.add(out);
  }
}

function rimMaterial(accent: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(0.75), side: THREE.BackSide });
}

/** Back-face shell around a body mass, in the accent color. */
function rimShell(r: ModelRig, geo: THREE.BufferGeometry, rim: THREE.Material, x: number, y: number, z: number, scale?: THREE.Vector3Tuple): THREE.Mesh {
  const m = new THREE.Mesh(geo, rim);
  m.position.set(x, y, z);
  if (scale) m.scale.set(...scale);
  r.body.add(m);
  return m;
}

function tube(points: number[][], radius: number, mat: THREE.Material, segments = 32): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 5), mat);
}

function hand(r: ModelRig, side: 'L' | 'R', mat: THREE.Material, x: number, size = 0.06): THREE.Mesh {
  // The entity view drives y (1.0 ± bob, + cast lift) and handR.z (0.12 + cast reach).
  const m = mesh(new THREE.SphereGeometry(size, 8, 6), mat, x, 1.0, side === 'R' ? 0.12 : 0.18);
  r.body.add(m);
  r.parts[side === 'L' ? 'handL' : 'handR'] = m;
  return m;
}

// ------------------------------------------------------------------ Kaizz (concept H1, approved)
/** Open coat with a jagged, asymmetric hem (longer on the staff side, notched every other panel). */
function coatGeometry(rTop: number, rBottom: number, h: number, segs: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, segs, 1, true);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 0) continue;
    const k = i % (segs + 1);
    const notch = k % 2 === 0 ? 0 : 0.1;
    const side = p.getX(i) > 0 ? 0.14 : 0;
    p.setY(i, p.getY(i) - side + notch);
  }
  g.computeVertexNormals();
  return g;
}

/** Kaizz, the Last Weaver: short asymmetric coat, loom-frame forearm, spindle staff, glowing thread scarf. */
function buildKaizz(color: number, accent: number): ModelRig {
  const r = rig(2.0);
  const coat = std(color, { roughness: 0.75, emissive: new THREE.Color(accent), emissiveIntensity: 0.06, side: THREE.DoubleSide });
  const lapel = std(0x4a66a6, { roughness: 0.6 });
  const under = std(0x1a2440);
  const legs = std(0x17223b);
  const boots = std(0x2a2420);
  const skin = std(0x0a0d14);
  const wood = std(0xc9b98f, { roughness: 0.65 });
  const metal = std(0x7d8aa1, { roughness: 0.35, metalness: 0.6 });
  const brass = std(0xc9a85a, { roughness: 0.35, metalness: 0.7 });
  const collar = std(0x22355c);
  const bobbin = std(0xa7eef7, { emissive: new THREE.Color(accent), emissiveIntensity: 0.18, roughness: 0.5 });
  const glow = glowMat(accent, 2.2);
  const thread = glowMat(accent, 1.3);
  const whorl = glowMat(accent, 1.4);
  track(r, coat, lapel, under, legs, boots, skin, wood, metal, brass, collar, bobbin, glow, thread, whorl);
  r.glow.push(glow, thread, whorl);
  const rim = rimMaterial(accent);
  const b = r.body;

  for (const s of [-1, 1]) {
    b.add(mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.5, 6), legs, 0.12 * s, 0.3, 0));
    b.add(mesh(new THREE.BoxGeometry(0.15, 0.1, 0.24), boots, 0.12 * s, 0.05, 0.04));
  }
  b.add(mesh(coatGeometry(0.22, 0.44, 0.8, 10), coat, 0, 0.92, 0));
  rimShell(r, coatGeometry(0.25, 0.48, 0.86, 10), rim, 0, 0.91, 0);
  b.add(mesh(new THREE.CylinderGeometry(0.19, 0.27, 0.62, 8), under, 0, 1.0, 0));
  for (const s of [-1, 1]) {
    const l = mesh(new THREE.BoxGeometry(0.055, 0.52, 0.03), lapel, 0.085 * s, 1.03, 0.27);
    l.rotation.set(-0.24, 0, -0.38 * s);
    b.add(l);
  }
  const spool = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 8), wood, 0.3, 0.86, 0.12);
  spool.rotation.z = Math.PI / 2;
  b.add(spool);
  const wound = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.07, 8), thread, 0.3, 0.86, 0.12);
  wound.rotation.z = Math.PI / 2;
  b.add(wound);
  b.add(mesh(new THREE.TorusGeometry(0.17, 0.06, 6, 12).rotateX(Math.PI / 2), collar, 0, 1.33, 0));
  // Rounded cowl with a long tail down the back (no pointed wizard hat).
  rimShell(r, new THREE.SphereGeometry(0.27, 8, 6), rim, 0, 1.52, -0.09, [1, 1.05, 1.1]);
  const cowl = mesh(new THREE.SphereGeometry(0.24, 8, 6), coat, 0, 1.52, -0.09);
  cowl.scale.set(1, 1.05, 1.1);
  b.add(cowl);
  const tail = mesh(new THREE.ConeGeometry(0.11, 0.62, 6), coat, 0, 1.36, -0.36);
  tail.rotation.x = -2.55;
  b.add(tail);
  b.add(mesh(new THREE.SphereGeometry(0.17, 10, 8), skin, 0, 1.43, 0.07));
  for (const s of [-1, 1]) b.add(mesh(new THREE.SphereGeometry(0.035, 6, 4), glow, 0.06 * s, 1.46, 0.21));
  const needle = mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.34, 4), metal, 0.12, 1.66, -0.1);
  needle.rotation.z = 0.9;
  b.add(needle);
  b.add(tube([[0.14, 1.34, 0.14], [0.24, 1.3, -0.02], [0.18, 1.26, -0.22], [0.0, 1.18, -0.42], [-0.22, 1.06, -0.6], [-0.38, 0.92, -0.74], [-0.5, 0.84, -0.84]], 0.02, thread, 40));
  b.add(tube([[0.1, 1.3, 0.16], [0.2, 1.24, 0.0], [0.12, 1.16, -0.24], [-0.06, 1.06, -0.42], [-0.22, 0.96, -0.56]], 0.012, thread, 40));
  // Left arm: sleeve + loom-frame forearm with glowing warp threads.
  const sleeve = mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.34, 6), coat, -0.33, 1.16, 0.02);
  sleeve.rotation.z = -0.35;
  b.add(sleeve);
  b.add(mesh(new THREE.BoxGeometry(0.18, 0.08, 0.2), metal, -0.27, 1.3, 0));
  const loom = new THREE.Group();
  loom.position.set(-0.44, 1.02, 0.06);
  loom.rotation.x = 0.5;
  for (const s of [-1, 1]) loom.add(mesh(new THREE.BoxGeometry(0.04, 0.42, 0.04), brass, 0.08 * s, 0, 0));
  for (const y of [-0.2, 0.2]) loom.add(mesh(new THREE.BoxGeometry(0.22, 0.04, 0.045), metal, 0, y, 0));
  for (const x of [-0.04, 0, 0.04]) loom.add(mesh(new THREE.BoxGeometry(0.01, 0.36, 0.01), thread, x, 0, 0));
  b.add(loom);
  r.parts.loom = loom;
  hand(r, 'L', glow, -0.46);
  const sleeveR = mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.34, 6), coat, 0.33, 1.16, 0.04);
  sleeveR.rotation.z = 0.35;
  b.add(sleeveR);
  const handR = hand(r, 'R', glow, 0.42);
  const staff = new THREE.Group();
  staff.rotation.z = -0.08;
  staff.add(mesh(new THREE.CylinderGeometry(0.024, 0.03, 1.9, 6), wood, 0, -0.05, 0));
  staff.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 14), whorl, 0, 0.55, 0));
  const bob = mesh(new THREE.SphereGeometry(0.08, 10, 8), bobbin, 0, 0.72, 0);
  bob.scale.set(1, 1.8, 1);
  staff.add(bob);
  staff.add(mesh(new THREE.ConeGeometry(0.035, 0.12, 6), brass, 0, 0.94, 0));
  handR.add(staff);
  r.parts.staff = staff;
  const cape = mesh(new THREE.PlaneGeometry(0.5, 0.72), std(0x22355c, { side: THREE.DoubleSide }), 0, 0.82, -0.33);
  cape.rotation.x = 0.18;
  track(r, cape.material as THREE.MeshStandardMaterial);
  b.add(cape);
  r.parts.cape = cape;
  return r;
}

// ------------------------------------------------------------------ Brann
/** Brann, the Repentant Jailer: broad armored block, iron visor, chains across the chest, lantern on the back. */
function buildBrann(color: number, accent: number): ModelRig {
  const r = rig(2.1);
  const coat = std(color, { roughness: 0.85, emissive: new THREE.Color(accent), emissiveIntensity: 0.04 });
  const iron = std(0x5b616b, { roughness: 0.4, metalness: 0.65 });
  const darkIron = std(0x2b2e34, { roughness: 0.5, metalness: 0.5 });
  const leather = std(0x4a3524, { roughness: 0.9 });
  const glow = glowMat(accent, 2.4);
  const flame = glowMat(accent, 3.2);
  track(r, coat, iron, darkIron, leather, glow, flame);
  r.glow.push(glow, flame);
  const rim = rimMaterial(accent);
  const b = r.body;

  for (const s of [-1, 1]) {
    b.add(mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.5, 6), leather, 0.15 * s, 0.3, 0));
    b.add(mesh(new THREE.BoxGeometry(0.2, 0.14, 0.3), darkIron, 0.15 * s, 0.07, 0.04));
  }
  // Heavy coat: a wide, almost square block that reads as "tank" from any angle.
  const coatGeo = new THREE.CylinderGeometry(0.36, 0.48, 0.95, 6);
  b.add(mesh(coatGeo, coat, 0, 0.98, 0));
  rimShell(r, new THREE.CylinderGeometry(0.39, 0.52, 1.0, 6), rim, 0, 0.97, 0);
  b.add(mesh(new THREE.BoxGeometry(0.62, 0.1, 0.5), leather, 0, 0.62, 0)); // belt
  b.add(mesh(new THREE.BoxGeometry(0.14, 0.12, 0.06), iron, 0, 0.62, 0.26)); // buckle
  for (const s of [-1, 1]) {
    const pauldron = mesh(new THREE.SphereGeometry(0.2, 7, 5, 0, Math.PI * 2, 0, Math.PI / 2), iron, 0.4 * s, 1.42, 0);
    pauldron.scale.set(1.15, 0.8, 1);
    b.add(pauldron);
  }
  // Chain across the chest: a diagonal of interlocking links.
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const link = mesh(new THREE.TorusGeometry(0.045, 0.014, 4, 8), iron, -0.3 + 0.6 * t, 1.38 - 0.62 * t, 0.36 + Math.sin(t * Math.PI) * 0.05);
    link.rotation.set(0, i % 2 ? Math.PI / 2 : 0, -0.8);
    b.add(link);
  }
  // Head: hood + iron visor with a lantern-colored slit.
  rimShell(r, new THREE.SphereGeometry(0.27, 8, 6), rim, 0, 1.66, -0.02);
  b.add(mesh(new THREE.SphereGeometry(0.24, 8, 6), coat, 0, 1.66, -0.03));
  const visor = mesh(new THREE.BoxGeometry(0.3, 0.2, 0.12), darkIron, 0, 1.64, 0.16);
  b.add(visor);
  b.add(mesh(new THREE.BoxGeometry(0.22, 0.03, 0.02), glow, 0, 1.66, 0.225));
  // Lantern on the back, hung from a yoke.
  b.add(mesh(new THREE.BoxGeometry(0.08, 0.5, 0.08), darkIron, 0, 1.55, -0.4));
  const lantern = new THREE.Group();
  lantern.position.set(0, 1.25, -0.5);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) lantern.add(mesh(new THREE.BoxGeometry(0.025, 0.32, 0.025), iron, 0.1 * sx, 0, 0.1 * sz));
  lantern.add(mesh(new THREE.ConeGeometry(0.17, 0.14, 4).rotateY(Math.PI / 4), darkIron, 0, 0.23, 0));
  lantern.add(mesh(new THREE.BoxGeometry(0.22, 0.04, 0.22), darkIron, 0, -0.17, 0));
  lantern.add(mesh(new THREE.OctahedronGeometry(0.08), flame, 0, 0, 0));
  b.add(lantern);
  r.parts.lantern = lantern;
  // Arms: gauntlets; the right fist carries the old warden key.
  for (const s of [-1, 1]) {
    const arm = mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.42, 6), coat, 0.44 * s, 1.18, 0.02);
    arm.rotation.z = 0.25 * s;
    b.add(arm);
  }
  hand(r, 'L', glow, -0.5, 0.075);
  const handR = hand(r, 'R', glow, 0.5, 0.075);
  const key = new THREE.Group();
  key.rotation.z = -0.1;
  key.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6), iron, 0, 0.1, 0));
  key.add(mesh(new THREE.TorusGeometry(0.12, 0.03, 5, 10), iron, 0, 0.78, 0));
  key.add(mesh(new THREE.BoxGeometry(0.18, 0.06, 0.04), iron, 0.08, -0.42, 0));
  key.add(mesh(new THREE.BoxGeometry(0.06, 0.12, 0.04), iron, 0.15, -0.38, 0));
  handR.add(key);
  r.parts.staff = key;
  const tabard = mesh(new THREE.PlaneGeometry(0.46, 0.62), std(0x2a2118, { side: THREE.DoubleSide }), 0, 0.68, -0.42);
  tabard.rotation.x = 0.18;
  track(r, tabard.material as THREE.MeshStandardMaterial);
  b.add(tabard);
  r.parts.cape = tabard;
  return r;
}

// ------------------------------------------------------------------ Vessa
/** Vessa, the Bloodbinder: tall slim gown and high collar, a needle taller than she is, a red thread spiralling round her. */
function buildVessa(color: number, accent: number): ModelRig {
  const r = rig(2.1);
  const gown = std(color, { roughness: 0.6, emissive: new THREE.Color(accent), emissiveIntensity: 0.07, side: THREE.DoubleSide });
  const bodice = std(0x2a0a12, { roughness: 0.5 });
  const skin = std(0x1a0c10);
  const hair = std(0x120608, { roughness: 0.9 });
  const steel = std(0xb8c0cc, { roughness: 0.25, metalness: 0.8 });
  const glow = glowMat(accent, 2.3);
  const thread = glowMat(accent, 1.5);
  track(r, gown, bodice, skin, hair, steel, glow, thread);
  r.glow.push(glow, thread);
  const rim = rimMaterial(accent);
  const b = r.body;

  // Narrow-waisted gown flaring to the floor, split at the front hem.
  const skirt = new THREE.CylinderGeometry(0.16, 0.46, 1.05, 10, 1, true, 0.35, Math.PI * 2 - 0.7);
  const sk = mesh(skirt, gown, 0, 0.53, 0);
  b.add(sk);
  rimShell(r, new THREE.CylinderGeometry(0.19, 0.5, 1.1, 10), rim, 0, 0.53, 0);
  b.add(mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.5, 8), bodice, 0, 1.25, 0));
  // High standing collar: a flared ring behind the head.
  const collar = mesh(new THREE.CylinderGeometry(0.26, 0.14, 0.32, 10, 1, true, Math.PI * 0.75, Math.PI * 1.5), gown, 0, 1.58, -0.02);
  b.add(collar);
  b.add(mesh(new THREE.SphereGeometry(0.15, 10, 8), skin, 0, 1.66, 0.03));
  rimShell(r, new THREE.SphereGeometry(0.18, 8, 6), rim, 0, 1.72, -0.04);
  const bun = mesh(new THREE.SphereGeometry(0.13, 8, 6), hair, 0, 1.84, -0.08);
  b.add(bun);
  b.add(mesh(new THREE.SphereGeometry(0.16, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), hair, 0, 1.69, -0.02));
  const pin = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 4), steel, 0, 1.88, -0.08);
  pin.rotation.z = 1.2;
  b.add(pin);
  for (const s of [-1, 1]) b.add(mesh(new THREE.SphereGeometry(0.025, 6, 4), glow, 0.055 * s, 1.68, 0.16));
  // Sleeves: long and narrow, ending in the glowing hands.
  for (const s of [-1, 1]) {
    const sl = mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.46, 6), gown, 0.27 * s, 1.18, 0.04);
    sl.rotation.z = 0.32 * s;
    b.add(sl);
  }
  hand(r, 'L', glow, -0.38);
  const handR = hand(r, 'R', glow, 0.38);
  // The needle: a steel shaft taller than her, the thread running through its eye.
  const needle = new THREE.Group();
  needle.rotation.z = -0.06;
  needle.add(mesh(new THREE.CylinderGeometry(0.035, 0.008, 2.1, 6), steel, 0, 0.0, 0));
  const eye = mesh(new THREE.TorusGeometry(0.05, 0.016, 4, 10), steel, 0, 0.92, 0);
  eye.scale.set(0.7, 1.4, 1);
  needle.add(eye);
  needle.add(mesh(new THREE.SphereGeometry(0.03, 6, 4), glow, 0, 0.92, 0));
  handR.add(needle);
  r.parts.staff = needle;
  // The red thread: from the needle's eye, spiralling down around her.
  const pts: number[][] = [[0.38, 1.92, 0.12]];
  for (let i = 0; i <= 14; i++) {
    const a = 0.4 + i * 0.75;
    const rad = 0.42 + i * 0.012;
    pts.push([Math.cos(a) * rad, 1.7 - i * 0.1, Math.sin(a) * rad]);
  }
  b.add(tube(pts, 0.012, thread, 80));
  const ribbon = mesh(new THREE.PlaneGeometry(0.22, 0.95), std(0x3a0712, { side: THREE.DoubleSide }), 0, 1.05, -0.24);
  ribbon.rotation.x = 0.12;
  track(r, ribbon.material as THREE.MeshStandardMaterial);
  b.add(ribbon);
  r.parts.cape = ribbon;
  return r;
}

// ------------------------------------------------------------------ Orin
/** Orin, the Starwright: scholar's robe with a star-chart mantle, glowing lenses, an armillary sphere on the back. */
function buildOrin(color: number, accent: number): ModelRig {
  const r = rig(2.05);
  const robe = std(color, { roughness: 0.7, emissive: new THREE.Color(accent), emissiveIntensity: 0.06 });
  const mantle = std(0x1a1538, { roughness: 0.6 });
  const skin = std(0x0d0a18);
  const brass = std(0xd2b06a, { roughness: 0.3, metalness: 0.75 });
  const paper = std(0xe8dcc0, { roughness: 0.9 });
  const glow = glowMat(accent, 2.4);
  const star = glowMat(0xfff1c1, 2.8);
  track(r, robe, mantle, skin, brass, paper, glow, star);
  r.glow.push(glow, star);
  const rim = rimMaterial(accent);
  const b = r.body;

  b.add(mesh(new THREE.ConeGeometry(0.42, 1.3, 9, 1, true), robe, 0, 0.65, 0));
  rimShell(r, new THREE.ConeGeometry(0.46, 1.38, 9), rim, 0, 0.63, 0);
  // Star-chart mantle over the shoulders, dotted with small stars.
  const m = mesh(new THREE.ConeGeometry(0.4, 0.42, 9, 1, true), mantle, 0, 1.28, 0);
  b.add(m);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    b.add(mesh(new THREE.OctahedronGeometry(0.022), star, Math.cos(a) * 0.3, 1.16 + (i % 2) * 0.08, Math.sin(a) * 0.3));
  }
  b.add(mesh(new THREE.SphereGeometry(0.16, 10, 8), skin, 0, 1.6, 0.03));
  // Tall cap with a brass band.
  rimShell(r, new THREE.CylinderGeometry(0.16, 0.2, 0.32, 8), rim, 0, 1.82, -0.02, [1.08, 1.05, 1.08]);
  b.add(mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.3, 8), mantle, 0, 1.82, -0.02));
  b.add(mesh(new THREE.TorusGeometry(0.165, 0.018, 4, 12).rotateX(Math.PI / 2), brass, 0, 1.72, -0.02));
  // Lenses: two glowing rings over the eyes.
  for (const s of [-1, 1]) b.add(mesh(new THREE.TorusGeometry(0.035, 0.009, 4, 10), glow, 0.06 * s, 1.62, 0.17));
  // Armillary sphere: three crossed rings around a glowing core, rotating as one (`halo`).
  const sphere = new THREE.Group();
  sphere.position.set(0, 1.55, -0.42);
  const rings = new THREE.Group();
  for (const [rx, ry] of [[0, 0], [Math.PI / 2, 0], [Math.PI / 4, Math.PI / 3]]) {
    const ring = mesh(new THREE.TorusGeometry(0.3, 0.014, 4, 28), brass, 0, 0, 0);
    ring.rotation.set(rx, ry, 0);
    rings.add(ring);
  }
  rings.add(mesh(new THREE.IcosahedronGeometry(0.08, 0), glow, 0, 0, 0));
  sphere.add(rings);
  b.add(sphere);
  r.parts.halo = rings;
  b.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 4).rotateX(Math.PI / 2), brass, 0, 1.45, -0.24));
  for (const s of [-1, 1]) {
    const sl = mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.4, 7), robe, 0.3 * s, 1.17, 0.04);
    sl.rotation.z = 0.35 * s;
    b.add(sl);
  }
  const handL = hand(r, 'L', glow, -0.42);
  hand(r, 'R', glow, 0.42);
  // An open star book in the left hand.
  const book = new THREE.Group();
  book.position.set(0.02, -0.06, 0.08);
  for (const s of [-1, 1]) {
    const page = mesh(new THREE.BoxGeometry(0.15, 0.01, 0.2), paper, 0.075 * s, 0, 0);
    page.rotation.z = 0.25 * s;
    book.add(page);
  }
  book.add(mesh(new THREE.OctahedronGeometry(0.025), star, 0.06, 0.04, 0));
  handL.add(book);
  const cape = mesh(new THREE.PlaneGeometry(0.56, 0.9), std(0x1a1538, { side: THREE.DoubleSide }), 0, 0.85, -0.32);
  cape.rotation.x = 0.18;
  track(r, cape.material as THREE.MeshStandardMaterial);
  b.add(cape);
  r.parts.cape = cape;
  return r;
}

// ------------------------------------------------------------------ Sefa
/** Sefa, the Inverted Anchor: a hovering monk whose robe flares upward, an anchor orbiting her on a chain of light. */
function buildSefa(color: number, accent: number): ModelRig {
  const r = rig(2.0);
  const robe = std(color, { roughness: 0.75, emissive: new THREE.Color(accent), emissiveIntensity: 0.07, side: THREE.DoubleSide });
  const sash = std(0xc9b48a, { roughness: 0.7 });
  const skin = std(0x2a2430);
  const stone = std(0x6c7080, { roughness: 0.9 });
  const anchorMat = std(0x9aa3b8, { roughness: 0.35, metalness: 0.7 });
  const glow = glowMat(accent, 2.4);
  const beads = glowMat(accent, 1.4);
  track(r, robe, sash, skin, stone, anchorMat, glow, beads);
  r.glow.push(glow, beads);
  const rim = rimMaterial(accent);
  const b = r.body;

  // She hovers: bare feet point down 15 cm above the floor; a gravity ring glows beneath her.
  for (const s of [-1, 1]) {
    const foot = mesh(new THREE.ConeGeometry(0.05, 0.22, 5), skin, 0.08 * s, 0.24, 0);
    foot.rotation.x = Math.PI;
    b.add(foot);
  }
  b.add(mesh(new THREE.TorusGeometry(0.28, 0.015, 4, 24).rotateX(Math.PI / 2), glow, 0, 0.06, 0));
  // Inverted robe: narrow at the knees, flaring wide toward the chest as if falling upward.
  b.add(mesh(new THREE.CylinderGeometry(0.42, 0.16, 0.8, 9, 1, true), robe, 0, 0.75, 0));
  rimShell(r, new THREE.CylinderGeometry(0.46, 0.19, 0.86, 9), rim, 0, 0.75, 0);
  b.add(mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.42, 8), robe, 0, 1.3, 0));
  b.add(mesh(new THREE.TorusGeometry(0.22, 0.04, 5, 14).rotateX(Math.PI / 2), sash, 0, 1.12, 0));
  // Shaved head with a glowing ring that floats above it, and a scarf streaming upward.
  b.add(mesh(new THREE.SphereGeometry(0.16, 10, 8), skin, 0, 1.68, 0.02));
  rimShell(r, new THREE.SphereGeometry(0.19, 8, 6), rim, 0, 1.68, 0.0);
  b.add(mesh(new THREE.TorusGeometry(0.17, 0.012, 4, 20).rotateX(Math.PI / 2), glow, 0, 1.95, 0));
  for (const s of [-1, 1]) b.add(mesh(new THREE.SphereGeometry(0.025, 6, 4), glow, 0.055 * s, 1.7, 0.16));
  b.add(tube([[0.12, 1.45, -0.1], [0.2, 1.65, -0.22], [0.12, 1.9, -0.3], [-0.05, 2.1, -0.28], [-0.15, 2.25, -0.2]], 0.03, robe, 24));
  // Wide sleeves hanging upward-out, prayer beads between the hands.
  for (const s of [-1, 1]) {
    const sl = mesh(new THREE.CylinderGeometry(0.14, 0.07, 0.38, 7, 1, true), robe, 0.32 * s, 1.22, 0.04);
    sl.rotation.z = -0.5 * s;
    b.add(sl);
  }
  hand(r, 'L', glow, -0.4);
  hand(r, 'R', glow, 0.4);
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    b.add(mesh(new THREE.SphereGeometry(0.022, 5, 4), beads, -0.3 + 0.6 * t, 0.86 - Math.sin(t * Math.PI) * 0.12, 0.22));
  }
  // Orbiting anchor and two pebbles: `halo` spins about the vertical axis (its local z after the tilt).
  const orbit = new THREE.Group();
  orbit.position.set(0, 1.1, 0);
  const spin = new THREE.Group();
  spin.rotation.x = -Math.PI / 2;
  const anchor = new THREE.Group();
  anchor.position.set(0.8, 0, 0);
  anchor.rotation.x = Math.PI / 2;
  anchor.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.44, 6), anchorMat, 0, 0, 0));
  anchor.add(mesh(new THREE.TorusGeometry(0.05, 0.015, 4, 10), anchorMat, 0, -0.25, 0));
  const arms = mesh(new THREE.TorusGeometry(0.17, 0.025, 4, 12, Math.PI), anchorMat, 0, 0.12, 0);
  arms.rotation.z = Math.PI;
  anchor.add(arms);
  anchor.add(mesh(new THREE.BoxGeometry(0.2, 0.03, 0.03), anchorMat, 0, -0.14, 0));
  anchor.rotation.z = Math.PI; // upside down, flukes up
  spin.add(anchor);
  for (const a of [2.2, 4.1]) spin.add(mesh(new THREE.DodecahedronGeometry(0.06), stone, Math.cos(a) * 0.7, Math.sin(a) * 0.7, 0.05));
  orbit.add(spin);
  b.add(orbit);
  r.parts.halo = spin;
  return r;
}

// ------------------------------------------------------------------ Ilunë
/** Ilunë, the First Weaver: tall veiled figure with four arms and a spinning loom-wheel halo; threads run between the lower hands. */
function buildIlune(color: number, accent: number): ModelRig {
  const r = rig(2.2);
  const robe = std(color, { roughness: 0.55, emissive: new THREE.Color(accent), emissiveIntensity: 0.05, side: THREE.DoubleSide });
  const veil = std(0xf4f0fa, { roughness: 0.4, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.08 });
  const gold = std(0xd8b25a, { roughness: 0.3, metalness: 0.8 });
  const shadow = std(0x1c1826, { roughness: 0.8 });
  const glow = glowMat(accent, 2.4);
  const thread = glowMat(accent, 1.6);
  track(r, robe, veil, gold, shadow, glow, thread);
  r.glow.push(glow, thread);
  const rim = rimMaterial(accent);
  const b = r.body;

  // Long gown with a gold hem and a train behind.
  b.add(mesh(new THREE.ConeGeometry(0.44, 1.4, 12, 1, true), robe, 0, 0.7, 0));
  rimShell(r, new THREE.ConeGeometry(0.48, 1.48, 12), rim, 0, 0.68, 0);
  b.add(mesh(new THREE.TorusGeometry(0.42, 0.02, 4, 24).rotateX(Math.PI / 2), gold, 0, 0.06, 0));
  b.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.45, 9), shadow, 0, 1.35, 0));
  b.add(mesh(new THREE.TorusGeometry(0.17, 0.025, 4, 14).rotateX(Math.PI / 2), gold, 0, 1.15, 0));
  // Faceless veil: a smooth tall dome with a single gold thread down its front.
  const head = mesh(new THREE.SphereGeometry(0.18, 12, 10), veil, 0, 1.76, 0.0);
  head.scale.set(1, 1.35, 1);
  b.add(head);
  rimShell(r, new THREE.SphereGeometry(0.21, 10, 8), rim, 0, 1.76, -0.01, [1, 1.35, 1]);
  b.add(mesh(new THREE.BoxGeometry(0.012, 0.36, 0.012), glow, 0, 1.74, 0.18));
  const drape = mesh(new THREE.ConeGeometry(0.26, 0.5, 10, 1, true), veil, 0, 1.6, -0.02);
  b.add(drape);
  // Loom-wheel halo: a gold rim with warp spokes, spinning slowly behind the head.
  const wheel = new THREE.Group();
  wheel.position.set(0, 1.8, -0.3);
  wheel.add(mesh(new THREE.TorusGeometry(0.46, 0.025, 5, 36), gold, 0, 0, 0));
  for (let i = 0; i < 8; i++) {
    const spoke = mesh(new THREE.BoxGeometry(0.012, 0.88, 0.012), i % 2 ? thread : gold, 0, 0, 0);
    spoke.rotation.z = (i / 8) * Math.PI;
    wheel.add(spoke);
  }
  wheel.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), glow, 0, 0, 0));
  b.add(wheel);
  r.parts.halo = wheel;
  // Four arms: the upper pair casts (handL/handR); the lower pair holds a glowing weft between them.
  for (const s of [-1, 1]) {
    const upper = mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.42, 6), robe, 0.28 * s, 1.24, 0.04);
    upper.rotation.z = 0.42 * s;
    b.add(upper);
    const lower = mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.36, 6), robe, 0.22 * s, 0.98, 0.1);
    lower.rotation.set(-0.6, 0, 0.3 * s);
    b.add(lower);
    b.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), glow, 0.24 * s, 0.82, 0.24));
  }
  hand(r, 'L', glow, -0.4);
  hand(r, 'R', glow, 0.4);
  for (const dy of [-0.03, 0.0, 0.03]) b.add(mesh(new THREE.BoxGeometry(0.46, 0.008, 0.008), thread, 0, 0.82 + dy, 0.24));
  const train = mesh(new THREE.PlaneGeometry(0.6, 1.1), std(0xbfb3d4, { side: THREE.DoubleSide }), 0, 0.62, -0.38);
  train.rotation.x = 0.28;
  track(r, train.material as THREE.MeshStandardMaterial);
  b.add(train);
  r.parts.cape = train;
  return r;
}
