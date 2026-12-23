import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PropKindId, PropMaterial } from '../data/props';
import type { Prop } from '../sim/props';
import type { World } from '../sim/world';
import { disposeTree } from './dispose';
import type { ParticleSystem } from './particles';

/** Seconds of the wobble after a hit that did not break the object. */
const WOBBLE = 0.32;
/** Seconds for a broken object to collapse into its husk. */
const COLLAPSE = 0.16;
/** Height and width of the husk left on the floor, as shares of the standing model, and how dark it gets. */
const HUSK = { height: 0.1, width: 1.12, shade: 0.34 } as const;
/** Solid chips thrown by a break: how many per object, the pool, and how long they live. */
const CHIPS = { perBreak: 9, max: 54, life: 0.75, gravity: 11 } as const;

const CHIP_COLORS: Readonly<Record<PropMaterial, readonly number[]>> = {
  silk: [0xb9ad8c, 0x8f8468, 0x5a4430],
  sap: [0x2f5a34, 0x3f7a42, 0x7fd99a],
  spore: [0x7a2f3c, 0xb79c78, 0xffb35c],
  clay: [0xb87f66, 0x8f5f4c, 0xd8b06a],
  wax: [0xe6d8b4, 0xb9a47c, 0x5b5674],
  bronze: [0x6fb0a2, 0xc09a52, 0x8a6c58],
};

// ---------------------------------------------------------------- models

/** `geo` as a part of one flat color; `glow` (0–1) is the share of that color it gives off as light. */
function part(geo: THREE.BufferGeometry, hex: number, glow = 0): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  const n = g.getAttribute('position').count;
  const c = new THREE.Color(hex);
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n).fill(glow), 1));
  return g;
}

function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return out;
}

const around = (n: number, f: (a: number, i: number) => THREE.BufferGeometry) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i));

/** A bundle wound in pale thread, tied at the crown and held by roots; a buckle and a boot tip still show. */
function cocoonGeometry(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(0.36, 9, 7).scale(1, 1.36, 0.92).translate(0, 0.5, 0);
  const band = (y: number, r: number, tilt: number, hex: number) => part(new THREE.TorusGeometry(r, 0.032, 4, 12).rotateX(Math.PI / 2 + tilt).scale(1, 1, 0.94).translate(0, y, 0), hex);
  return merged([
    part(body, 0xaca288),
    band(0.24, 0.33, 0.22, 0xd2c8a8), band(0.42, 0.375, -0.18, 0xc4b996), band(0.58, 0.37, 0.26, 0xd2c8a8), band(0.76, 0.29, -0.2, 0xc4b996),
    part(new THREE.ConeGeometry(0.12, 0.3, 6).translate(0.02, 1.06, 0), 0xc4b996),
    part(new THREE.TorusGeometry(0.09, 0.03, 4, 8).rotateX(Math.PI / 2).translate(0.02, 0.98, 0), 0x7c5a34),
    part(new THREE.BoxGeometry(0.13, 0.13, 0.05).rotateY(0.7).translate(0.25, 0.5, 0.24), 0xc99a4a, 0.25),
    ...around(5, (a) => part(new THREE.ConeGeometry(0.085, 0.62, 4).rotateZ(Math.PI / 2 - 0.42).rotateY(-a).translate(Math.cos(a) * 0.33, 0.13, Math.sin(a) * 0.33), 0x4a3524)),
  ]);
}

/** A closed flower: thick dark petals around a bulb of glowing sap, on a rosette of leaves. */
function sapBloomGeometry(): THREE.BufferGeometry {
  return merged([
    part(new THREE.SphereGeometry(0.25, 10, 8).scale(1, 1.2, 1).translate(0, 0.52, 0), 0x6dff9a, 0.85),
    part(new THREE.CylinderGeometry(0.1, 0.2, 0.3, 7).translate(0, 0.15, 0), 0x3a5a34),
    ...around(5, (a) => part(new THREE.SphereGeometry(0.2, 5, 5).scale(0.42, 1.75, 0.95).translate(0.27, 0.46, 0).rotateZ(-0.12).rotateY(-a), 0x2f6b40)),
    ...around(5, (a) => part(new THREE.ConeGeometry(0.045, 0.2, 4).rotateZ(-0.5).translate(0.33, 0.86, 0).rotateY(-a), 0x9be8a8, 0.3)),
    ...around(6, (a) => part(new THREE.ConeGeometry(0.13, 0.5, 4).scale(1, 1, 0.4).rotateZ(-Math.PI / 2 + 0.25).translate(0.34, 0.08, 0).rotateY(-a - 0.5), 0x24502f)),
  ]);
}

/** A swollen mushroom about to give: a taut spotted cap with glowing gills, and two small ones at its foot. */
function sporeswellGeometry(): THREE.BufferGeometry {
  const spot = (a: number, tilt: number, r: number) => part(new THREE.SphereGeometry(r, 5, 4).scale(1, 0.45, 1).translate(0, 0.415, 0).rotateZ(-tilt).rotateY(-a).translate(0, 0.6, 0), 0xffb35c, 0.9);
  const bud = (x: number, z: number, s: number) => [
    part(new THREE.CylinderGeometry(0.06, 0.08, 0.2, 5).scale(s, s, s).translate(x, 0.1 * s, z), 0xb79c78),
    part(new THREE.SphereGeometry(0.14, 7, 5).scale(s, s * 0.85, s).translate(x, 0.24 * s, z), 0x7a2f3c),
  ];
  return merged([
    part(new THREE.CylinderGeometry(0.17, 0.25, 0.42, 8).translate(0, 0.21, 0), 0xb79c78),
    part(new THREE.CylinderGeometry(0.36, 0.2, 0.1, 10).translate(0, 0.42, 0), 0xff9a3c, 0.8),
    part(new THREE.SphereGeometry(0.42, 10, 7).scale(1, 0.92, 1).translate(0, 0.6, 0), 0x7a2f3c),
    spot(0.4, 0.62, 0.13), spot(1.7, 0.85, 0.11), spot(3, 0.6, 0.12), spot(4.2, 0.9, 0.11), spot(5.4, 0.8, 0.12), spot(2.4, 0.08, 0.11),
    ...bud(0.36, 0.2, 1), ...bud(-0.3, 0.3, 0.75),
  ]);
}

/** `profile` ([radius, height] from the bottom up, so its faces look outward) turned around the vertical axis. */
function lathe(profile: ReadonlyArray<readonly [number, number]>, segments: number): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), segments);
}

/** A tall lidded clay jar with two handles, its glazed bands still faintly lit by what was wished into it. */
function votiveJarGeometry(): THREE.BufferGeometry {
  const band = (y: number, r: number, hex: number, glow = 0) => part(new THREE.TorusGeometry(r, 0.03, 4, 14).rotateX(Math.PI / 2).translate(0, y, 0), hex, glow);
  const handle = (side: number) => part(new THREE.TorusGeometry(0.14, 0.036, 4, 8, Math.PI).rotateZ((-Math.PI / 2) * side).translate(0.18 * side, 0.92, 0), 0x8f5f4c);
  return merged([
    part(lathe([[0.001, 0], [0.2, 0], [0.17, 0.08], [0.29, 0.34], [0.36, 0.62], [0.32, 0.78], [0.15, 0.92], [0.13, 1.04], [0.2, 1.1], [0.001, 1.11]], 11), 0xb87f66),
    band(0.52, 0.345, 0x9fc4ff, 0.6), band(0.7, 0.35, 0x9fc4ff, 0.6), band(0.98, 0.15, 0xd8b06a, 0.15),
    ...around(6, (a) => part(new THREE.OctahedronGeometry(0.055).scale(1, 1.3, 0.5).translate(0, 0.61, 0.365).rotateY(a), 0xcfe2ff, 0.8)),
    part(new THREE.ConeGeometry(0.19, 0.12, 9).translate(0, 1.16, 0), 0x8f5f4c),
    part(new THREE.SphereGeometry(0.055, 6, 4).translate(0, 1.24, 0), 0xd8b06a, 0.2),
    handle(1), handle(-1),
  ]);
}

/** A stepped stone altar buried in melted wax, with a crown of lit candles at different heights. */
function candleShrineGeometry(): THREE.BufferGeometry {
  const candle = (x: number, z: number, base: number, h: number, r = 0.055) => [
    part(new THREE.CylinderGeometry(r, r * 1.25, h, 6).translate(x, base + h / 2, z), 0xf0cf96, 0.3),
    part(new THREE.SphereGeometry(0.05, 5, 4).scale(1, 2, 1).translate(x, base + h + 0.1, z), 0xffc46a, 1),
  ];
  return merged([
    part(new THREE.CylinderGeometry(0.4, 0.44, 0.16, 8).translate(0, 0.08, 0), 0x77709a),
    part(new THREE.CylinderGeometry(0.25, 0.32, 0.26, 8).translate(0, 0.29, 0), 0x8f88b2),
    part(new THREE.CylinderGeometry(0.3, 0.2, 0.09, 9).translate(0, 0.46, 0), 0xe0bd86, 0.18),
    ...around(5, (a, i) => part(new THREE.ConeGeometry(0.05, 0.16 + (i % 3) * 0.05, 4).rotateX(Math.PI).translate(0.26, 0.38 - (i % 3) * 0.02, 0).rotateY(-a), 0xe0bd86, 0.18)),
    ...candle(0, 0, 0.5, 0.42, 0.075), ...candle(0.17, 0.06, 0.5, 0.24), ...candle(-0.13, 0.13, 0.5, 0.17), ...candle(-0.08, -0.17, 0.5, 0.29),
    ...candle(0.34, -0.14, 0.16, 0.18), ...candle(-0.33, -0.1, 0.16, 0.13), ...candle(0.1, 0.36, 0.16, 0.12),
  ]);
}

/** A verdigris bell in a squat timber frame; light leaks through the crack that runs up its side. */
function crackedBellGeometry(): THREE.BufferGeometry {
  const post = (side: number) => part(new THREE.BoxGeometry(0.09, 1.08, 0.11).rotateZ(0.1 * side).translate(0.45 * side, 0.54, 0), 0x8a6c58);
  const crack = (y: number, r: number, turn: number, h: number) => part(new THREE.BoxGeometry(0.035, h, 0.05).rotateZ(turn).translate(0, y, r).rotateY(0.75), 0x9ffff0, 1);
  return merged([
    part(lathe([[0.001, 0.3], [0.31, 0.25], [0.36, 0.26], [0.3, 0.36], [0.25, 0.54], [0.22, 0.76], [0.15, 0.88], [0.001, 0.91]], 12), 0x6fb0a2),
    part(new THREE.TorusGeometry(0.35, 0.035, 4, 14).rotateX(Math.PI / 2).translate(0, 0.27, 0), 0xc09a52),
    part(new THREE.TorusGeometry(0.235, 0.026, 4, 12).rotateX(Math.PI / 2).translate(0, 0.68, 0), 0xc09a52),
    crack(0.34, 0.31, 0.25, 0.15), crack(0.46, 0.275, -0.35, 0.16), crack(0.58, 0.245, 0.3, 0.14),
    part(new THREE.SphereGeometry(0.075, 6, 5).translate(0, 0.21, 0), 0x35302c),
    part(new THREE.BoxGeometry(1.02, 0.1, 0.13).translate(0, 1.06, 0), 0xa07f66),
    part(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 5).translate(0, 0.93, 0), 0x8a7446),
    post(1), post(-1),
    ...[1, -1].map((side) => part(new THREE.BoxGeometry(0.12, 0.09, 0.5).translate(0.5 * side, 0.045, 0), 0x8a6c58)),
  ]);
}

const MODELS: Readonly<Record<PropKindId, () => THREE.BufferGeometry>> = {
  'prop.forest.cocoon': cocoonGeometry,
  'prop.forest.sap_bloom': sapBloomGeometry,
  'prop.forest.sporeswell': sporeswellGeometry,
  'prop.catacombs.votive_jar': votiveJarGeometry,
  'prop.catacombs.candle_shrine': candleShrineGeometry,
  'prop.catacombs.cracked_bell': crackedBellGeometry,
};

/** One object on its own, for the model gallery (tools/gallery.ts). */
export function propModel(kind: PropKindId): THREE.Mesh {
  return new THREE.Mesh(MODELS[kind](), propMaterial());
}

/** Standard shading plus the per-vertex glow; the instance color dims both, the glow much faster, so a husk goes dark. */
function propMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vKzsGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKzsGlow = aGlow;\n#ifdef USE_INSTANCING_COLOR\nvKzsGlow *= min(1.0, instanceColor.r * instanceColor.r * instanceColor.r);\n#endif');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vKzsGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vKzsGlow;');
  };
  m.customProgramCacheKey = () => 'kzs-prop';
  return m;
}

// ---------------------------------------------------------------- view

interface KindMesh { mesh: THREE.InstancedMesh; props: Prop[] }
interface Chip { life: number; x: number; y: number; h: number; vx: number; vy: number; vh: number; spin: number; size: number }

/**
 * Draws the floor's destructible objects (sim/props.ts): one instanced mesh per kind present plus one for the chips of
 * a break, no shadow pass. Instances are rewritten only while one of them moves. A broken object leaves a dark husk,
 * so an explored room shows what was already taken. Reads the simulation only.
 */
export class PropView {
  readonly group = new THREE.Group();
  private readonly kinds: KindMesh[] = [];
  /** Per object index: seconds left of the hit wobble, and seconds since it broke (−1 while standing). */
  private readonly wobble: number[];
  private readonly collapse: number[];
  private readonly chips: THREE.InstancedMesh | null = null;
  private readonly chipState: Chip[] = [];
  private nextChip = 0;
  private moving = false;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor(private readonly world: World, private readonly particles: ParticleSystem) {
    const props = world.props;
    this.wobble = props.map(() => 0);
    this.collapse = props.map(() => -1);
    if (props.length === 0) return;
    const material = propMaterial();
    for (const kind of new Set(props.map((p) => p.kind))) {
      const mine = props.filter((p) => p.kind === kind);
      const mesh = new THREE.InstancedMesh(MODELS[kind](), material, mine.length);
      mesh.name = `props.${kind}`;
      mesh.receiveShadow = true;
      const entry = { mesh, props: mine };
      mine.forEach((_, i) => this.write(entry, i));
      mesh.computeBoundingSphere();
      this.kinds.push(entry);
      this.group.add(mesh);
    }
    this.chips = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.1), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), CHIPS.max);
    this.chips.name = 'props.chips';
    this.chips.frustumCulled = false;
    this.chips.count = 0;
    this.chips.setColorAt(0, this.color.set(0xffffff));
    for (let i = 0; i < CHIPS.max; i++) this.chipState.push({ life: 0, x: 0, y: 0, h: 0, vx: 0, vy: 0, vh: 0, spin: 0, size: 1 });
    this.group.add(this.chips);
  }

  onHit(index: number): void {
    this.wobble[index] = WOBBLE;
    this.moving = true;
    const p = this.world.props[index];
    this.particles.burst(p.x, p.y, 0.6, p.def.accent, { count: 5, speed: 2, life: 0.3, size: 0.13, drag: 3 }, 1.2);
  }

  onFuse(): void {
    this.moving = true;
  }

  onBreak(index: number): void {
    const p = this.world.props[index];
    this.collapse[index] = 0;
    this.moving = true;
    this.particles.burst(p.x, p.y, 0.6, p.def.accent, { count: p.def.material === 'sap' ? 26 : 16, speed: 3, life: 0.55, size: 0.17, up: 1.6, gravity: 5, drag: 2.2 }, p.def.material === 'silk' ? 1 : 1.8);
    if (!this.chips) return;
    const colors = CHIP_COLORS[p.def.material];
    for (let i = 0; i < CHIPS.perBreak; i++) {
      const slot = this.nextChip++ % CHIPS.max;
      const c = this.chipState[slot];
      const a = (i / CHIPS.perBreak) * Math.PI * 2 + Math.random();
      const s = 1.4 + Math.random() * 2.2;
      c.life = CHIPS.life * (0.75 + Math.random() * 0.25);
      c.x = p.x; c.y = p.y; c.h = 0.3 + Math.random() * 0.5;
      c.vx = Math.cos(a) * s; c.vy = Math.sin(a) * s; c.vh = 2 + Math.random() * 2.4;
      c.spin = Math.random() * 6; c.size = 0.7 + Math.random() * 0.9;
      this.chips.setColorAt(slot, this.color.set(colors[i % colors.length]));
    }
    this.chips.count = CHIPS.max;
    this.chips.instanceColor!.needsUpdate = true;
  }

  update(dt: number): void {
    if (!this.moving) return;
    this.moving = this.updateChips(dt);
    const props = this.world.props;
    for (let i = 0; i < props.length; i++) {
      if (this.wobble[i] > 0) this.wobble[i] = Math.max(0, this.wobble[i] - dt);
      const c = this.collapse[i];
      if (c >= 0 && c < COLLAPSE) this.collapse[i] = Math.min(COLLAPSE, c + dt);
      if (this.wobble[i] > 0 || props[i].fuse >= 0 || (c >= 0 && this.collapse[i] < COLLAPSE)) this.moving = true;
    }
    for (const k of this.kinds) {
      for (let i = 0; i < k.props.length; i++) this.write(k, i);
      k.mesh.instanceMatrix.needsUpdate = true;
      k.mesh.instanceColor!.needsUpdate = true;
    }
  }

  private write(k: KindMesh, i: number): void {
    const p = k.props[i];
    const d = this.dummy;
    const w = this.wobble[p.index] / WOBBLE;
    const sway = w > 0 ? Math.sin(w * 16) * 0.2 * w : 0;
    let height = 1;
    let width = 1;
    let shade = 1 + 0.9 * w * w;
    let swing = 0;
    if (p.fuse >= 0 && p.def.material === 'bronze') {
      // Metal does not swell: it rocks harder and harder, brightening, until it rings.
      const f = 1 - p.fuse / p.def.blast!.fuse;
      swing = Math.sin(f * 14) * 0.24 * f;
      shade = 1 + 0.9 * f;
    } else if (p.fuse >= 0) {
      // Swelling, not blinking: it grows and brightens steadily until it gives.
      const f = 1 - p.fuse / p.def.blast!.fuse;
      width = 1 + 0.32 * f * f;
      height = 1 + 0.22 * f * f;
      shade = 1 + 1.3 * f;
    } else if (p.broken) {
      const f = Math.min(1, Math.max(0, this.collapse[p.index]) / COLLAPSE);
      height = 1 + (HUSK.height - 1) * f;
      width = 1 + (HUSK.width - 1) * f;
      shade = 1 + (HUSK.shade - 1) * f;
    }
    d.position.set(p.x, 0, p.y);
    d.rotation.set(sway + swing, p.angle, sway * 0.6);
    d.scale.set(width, height, width);
    d.updateMatrix();
    k.mesh.setMatrixAt(i, d.matrix);
    k.mesh.setColorAt(i, this.color.setScalar(shade));
  }

  /** Returns true while a chip is in the air. */
  private updateChips(dt: number): boolean {
    const mesh = this.chips;
    if (!mesh || mesh.count === 0) return false;
    const d = this.dummy;
    let alive = false;
    for (let i = 0; i < CHIPS.max; i++) {
      const c = this.chipState[i];
      if (c.life > 0) {
        c.life -= dt;
        c.vh -= CHIPS.gravity * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.h = Math.max(0.05, c.h + c.vh * dt);
        if (c.h <= 0.05) { c.vx *= 0.8; c.vy *= 0.8; }
        alive = true;
      }
      d.position.set(c.x, c.h, c.y);
      d.rotation.set(c.spin + c.life * 9, c.spin * 2, c.life * 7);
      d.scale.setScalar(c.life > 0 ? c.size * Math.min(1, c.life * 4) : 0);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (!alive) mesh.count = 0;
    return alive;
  }

  dispose(): void {
    disposeTree(this.group);
  }
}
