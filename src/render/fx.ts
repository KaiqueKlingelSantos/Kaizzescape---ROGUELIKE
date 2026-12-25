import * as THREE from 'three';
import { throneModel } from './kits/prisonKit';
import { BOSS_SHOTS, hdrFor, ROLE_COLORS } from '../data/artDirection';
import { bossShotGeometry } from './bossShots';
import { BOSS_RULES, COMBAT, ENEMY_RULES, SYNERGY } from '../data/balance';
import { SYNERGY_VFX } from '../data/spellVfx';
import { ISO } from './isoCamera';
import { TEAM_ENEMY, type BeamSegment } from '../sim/types';
import type { World } from '../sim/world';
import type { ParticleSystem } from './particles';
import { disposeTree } from './dispose';
import { fieldSheet, fxClock, fxMaterial, glyphSheet, tailCone, waveSheet } from './fxMaterials';

/**
 * Pooled, allocation-free (per frame) views for transient magic: projectiles (instanced, HDR cores
 * with additive halos), beams, chain arcs, shock rings, flash lights, ground areas, traps, orbitals,
 * summons and pickups. Hostile projectiles use a reserved look (dark core, hot magenta rim) so they
 * never read like player spells.
 */
const HOSTILE_RIM = new THREE.Color(...ROLE_COLORS.hostileRim);
/** Radii of a hostile shot's core, of the bright edge around it and of its glow, as multiples of the collision radius. */
const HOSTILE_SHOT = { core: 0.8, edge: 1.04, glow: 1.9 } as const;
/** Half width (m) up to which a beam glows at full strength. */
const BEAM_FULL_WIDTH = 0.3;
const EMBER_COLOR = SYNERGY_VFX['syn.ashen_mirror'].color;
const tmpColor = new THREE.Color();
const tmpObj = new THREE.Object3D();
/** A bolt's tail: how much of its path it still holds, in seconds, and its length limits (m). */
const BOLT_TAIL = { seconds: 0.09, min: 0.25, max: 1.5 } as const;
/** Points per weaver thread (a gentle sag). */
const THREAD_POINTS = 9;

/**
 * Every lazily pooled transient (beam, arc, ring, flash, zone) is built from these factories, so the
 * shader prewarm can compile the exact same program variants before combat (`shaderSamples`).
 */
function additiveMaterial(side: THREE.Side = THREE.FrontSide): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side });
}
/** Dark, normally blended core of hostile beams (drawn over their additive magenta rim). */
function hostileCoreMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: 0x12030a, transparent: true, opacity: 0.9, depthWrite: false });
}
function arcMaterial(): THREE.LineBasicMaterial {
  return new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
}

/** HDR color, always capped for its hue (art bible §8.1: near-white blooms the most). */
function hdr(hex: number, k: number): THREE.Color {
  return tmpColor.setHex(hex).multiplyScalar(hdrFor(hex, k));
}

class InstancedPool {
  readonly mesh: THREE.InstancedMesh;
  n = 0;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, readonly cap: number) {
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  }
  begin(): void {
    this.n = 0;
  }
  push(obj: THREE.Object3D, color?: THREE.Color): void {
    if (this.n >= this.cap) return;
    obj.updateMatrix();
    this.mesh.setMatrixAt(this.n, obj.matrix);
    if (color) this.mesh.setColorAt(this.n, color);
    this.n++;
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

interface Transient {
  obj: THREE.Mesh | THREE.Line;
  life: number;
  maxLife: number;
  kind: 'beam' | 'arc' | 'ring' | 'flash' | 'glyph' | 'ripple';
  radius: number;
}

export class FxView {
  readonly group = new THREE.Group();
  private readonly orbs: InstancedPool;
  private readonly shards: InstancedPool;
  private readonly halos: InstancedPool;
  /** What bolts drag behind them (as long as they are fast). */
  private readonly tails: InstancedPool;
  private readonly hostileCores: InstancedPool;
  private readonly hostileHalos: InstancedPool;
  private readonly hostileEdges: InstancedPool;
  /** The boss's own shots, in its own shape; made for the first one it fires. */
  private bossShots: { cores: InstancedPool; edges: InstancedPool } | null = null;
  private readonly coins: InstancedPool;
  private readonly healOrbs: InstancedPool;
  private readonly manaMotes: InstancedPool;
  private readonly boonRings: InstancedPool;
  private readonly orbitals: InstancedPool;
  private readonly wisps: InstancedPool;
  private readonly areaPool: THREE.Mesh[] = [];
  private readonly linePool: THREE.Mesh[] = [];
  private readonly trapPool: THREE.Mesh[] = [];
  /** Hostile floor glyphs (Ruins scribes, Archivist): dark core disc + magenta hex rim, one pair per glyph. */
  private readonly glyphCorePool: THREE.Mesh[] = [];
  private readonly glyphRimPool: THREE.Mesh[] = [];
  private readonly transients: Transient[] = [];
  private readonly beamPool: THREE.Mesh[] = [];
  private readonly hostileBeamPool: THREE.Mesh[] = [];
  private readonly arcPool: THREE.Line[] = [];
  private readonly ringPool: THREE.Mesh[] = [];
  private readonly flashPool: THREE.Mesh[] = [];
  private readonly hexPool: THREE.Mesh[] = [];
  private readonly lights: Array<{ light: THREE.PointLight; life: number; peak: number }> = [];
  /** Hourglass time bubbles: a faint sand-pale dome over a hostile rim, one pair per bubble. */
  private readonly bubbleDomePool: THREE.Mesh[] = [];
  private readonly bubbleRimPool: THREE.Mesh[] = [];
  /** Weaver links: one sagging thread line per linked enemy. */
  private readonly threadPool: THREE.Line[] = [];
  /**
   * The Hollow Sovereign's throne (phase 2+): an empty seat of bound cable hung on four strands, built once and shown while
   * `world.heart` has an owner; the reel ring and absorb ring are additive floor rings around its foot.
   */
  private throne: THREE.Group | null = null;
  private reelRing: THREE.Mesh | null = null;
  private absorbRing: THREE.Mesh | null = null;
  private time = 0;
  private trailToggle = false;
  lightScale = 1;

  constructor(private readonly particles: ParticleSystem) {
    const sphere = new THREE.SphereGeometry(1, 12, 8);
    const shardGeo = new THREE.OctahedronGeometry(1, 0);
    shardGeo.scale(1.9, 0.55, 0.55);
    this.orbs = new InstancedPool(sphere, new THREE.MeshBasicMaterial({ color: 0xffffff }), 1024);
    this.shards = new InstancedPool(shardGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), 512);
    this.halos = new InstancedPool(sphere, fxMaterial('halo', 0.75), 1024);
    this.tails = new InstancedPool(tailCone(), fxMaterial('tail', 0.8), 1024);
    this.hostileCores = new InstancedPool(sphere, new THREE.MeshBasicMaterial({ color: ROLE_COLORS.hostileCore }), 512);
    this.hostileEdges = new InstancedPool(sphere, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide }), 512);
    this.hostileHalos = new InstancedPool(sphere, fxMaterial('threat', 0.6), 512);
    const coinGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.04, 10);
    coinGeo.rotateX(Math.PI / 2);
    this.coins = new InstancedPool(coinGeo, new THREE.MeshStandardMaterial({ color: 0xffc94a, emissive: new THREE.Color(0xffb020), emissiveIntensity: 1.4, metalness: 0.8, roughness: 0.3 }), 256);
    this.healOrbs = new InstancedPool(sphere, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.4, 0.9) }), 64);
    this.manaMotes = new InstancedPool(new THREE.OctahedronGeometry(0.2, 0).scale(0.75, 1.25, 0.75), new THREE.MeshBasicMaterial({ color: new THREE.Color(...ROLE_COLORS.pickupMana) }), 32);
    this.boonRings = new InstancedPool(new THREE.TorusGeometry(0.2, 0.05, 6, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color(...ROLE_COLORS.pickupBoon) }), 16);
    this.orbitals = new InstancedPool(shardGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), COMBAT.orbitalCap);
    this.wisps = new InstancedPool(sphere, new THREE.MeshBasicMaterial({ color: 0xffffff }), 16);
    for (const p of [this.halos, this.tails, this.orbs, this.shards, this.hostileHalos, this.hostileEdges, this.hostileCores, this.coins, this.healOrbs, this.manaMotes, this.boonRings, this.orbitals, this.wisps]) this.group.add(p.mesh);
    for (let i = 0; i < 4; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 9, 2);
      light.position.set(0, -100, 0);
      this.lights.push({ light, life: 0, peak: 0 });
      this.group.add(light);
    }
  }

  /**
   * Shader prewarm samples: one object per lazily created transient material variant (front-sided and
   * double-sided additive meshes, additive lines). The caller compiles them with the floor and keeps them
   * alive while the floor is played (three.js releases a program when its last material is disposed).
   */
  shaderSamples(): THREE.Object3D[] {
    const g = new THREE.PlaneGeometry(0.01, 0.01);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0.01, 0, 0)]);
    // The throne's two materials (built lazily at the Sovereign's phase 2).
    const throne = new THREE.MeshStandardMaterial({ vertexColors: true }), throneLight = new THREE.MeshBasicMaterial({ vertexColors: true });
    return [new THREE.Mesh(g, additiveMaterial()), new THREE.Mesh(g, additiveMaterial(THREE.DoubleSide)), ...(['wave', 'field', 'glyph'] as const).map((k) => new THREE.Mesh(g, fxMaterial(k))), new THREE.Mesh(g, hostileCoreMaterial()), new THREE.Line(lineGeo, arcMaterial()), new THREE.Mesh(g, throne), new THREE.Mesh(g, throneLight)];
  }

  // ------------------------------------------------------------------ transients
  private take<T extends THREE.Object3D>(pool: T[], make: () => T): T {
    const o = pool.find((p) => !p.visible) ?? (() => { const m = make(); pool.push(m); this.group.add(m); return m; })();
    o.visible = true;
    return o;
  }

  beam(segments: BeamSegment[], color: number, width: number, gain = 1): void {
    // A wide lance spreads the light of a narrow one: at full strength it whited out the foes it struck.
    const spread = Math.min(1, BEAM_FULL_WIDTH / width);
    for (const s of segments) {
      const len = Math.hypot(s.x1 - s.x0, s.y1 - s.y0);
      if (len < 0.05) continue;
      for (const layer of [0, 1]) {
        const m = this.take(this.beamPool, () => {
          const g = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
          g.rotateZ(Math.PI / 2);
          return new THREE.Mesh(g, additiveMaterial());
        });
        const w = layer === 0 ? width : Math.min(width, BEAM_FULL_WIDTH) * 0.35;
        m.position.set((s.x0 + s.x1) / 2, 0.9, (s.y0 + s.y1) / 2);
        m.rotation.set(0, -Math.atan2(s.y1 - s.y0, s.x1 - s.x0), 0);
        m.scale.set(len, w, w);
        (m.material as THREE.MeshBasicMaterial).color.copy(layer === 0 ? hdr(color, 2.2 * gain * spread * spread) : hdr(0xffffff, 3 * gain * spread));
        this.transients.push({ obj: m, life: 0.16, maxLife: 0.16, kind: 'beam', radius: w });
      }
      this.particles.burst(s.x1, s.y1, 0.9, color, { count: 5, speed: 4, life: 0.25, size: 0.2, drag: 3 });
    }
  }

  /**
   * Hostile beam (lantern sweep, vine lash): the enemy threat language, a dark core drawn over a hot
   * magenta rim, whatever the attack's element (`rim` recolors it for Your Echo's copied beams; the core stays dark).
   * Re-emitted every other sim tick while the beam lives, so each piece is very short-lived and the beam follows
   * the sweep without trailing copies.
   */
  hostileBeam(x0: number, y0: number, x1: number, y1: number, width: number, rim?: number): void {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 0.05) return;
    for (const layer of [0, 1]) {
      const core = layer === 1;
      const m = this.take(core ? this.hostileBeamPool : this.beamPool, () => {
        const g = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
        g.rotateZ(Math.PI / 2);
        const mesh = new THREE.Mesh(g, core ? hostileCoreMaterial() : additiveMaterial());
        if (core) mesh.renderOrder = 1;
        return mesh;
      });
      const w = core ? width * 0.42 : width;
      m.position.set((x0 + x1) / 2, 0.75, (y0 + y1) / 2);
      m.rotation.set(0, -Math.atan2(y1 - y0, x1 - x0), 0);
      m.scale.set(len, w, w);
      if (!core) (m.material as THREE.MeshBasicMaterial).color.copy(rim === undefined ? HOSTILE_RIM : hdr(rim, 2.2));
      this.transients.push({ obj: m, life: 0.07, maxLife: 0.07, kind: 'beam', radius: w });
    }
  }

  arc(points: Array<{ x: number; y: number }>, color: number): void {
    if (points.length < 2) return;
    const line = this.take(this.arcPool, () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 3), 3).setUsage(THREE.DynamicDrawUsage));
      const l = new THREE.Line(g, arcMaterial());
      l.frustumCulled = false;
      return l;
    });
    const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    let n = 0;
    for (let i = 0; i < points.length - 1 && n < 60; i++) {
      const a = points[i];
      const b = points[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const steps = Math.min(8, Math.max(2, Math.round(len / 0.6)));
      for (let k = 0; k <= steps && n < 63; k++) {
        if (i > 0 && k === 0) continue;
        const t = k / steps;
        const off = k === 0 || k === steps ? 0 : (Math.random() - 0.5) * 0.7;
        arr[n * 3] = a.x + dx * t - (dy / len) * off;
        arr[n * 3 + 1] = 0.9 + (k === 0 || k === steps ? 0 : (Math.random() - 0.5) * 0.4);
        arr[n * 3 + 2] = a.y + dy * t + (dx / len) * off;
        n++;
      }
      this.particles.burst(b.x, b.y, 0.9, color, { count: 4, speed: 6, life: 0.18, size: 0.16, drag: 4 }, 3);
    }
    line.geometry.setDrawRange(0, n);
    attr.needsUpdate = true;
    (line.material as THREE.LineBasicMaterial).color.copy(hdr(color, 3.2));
    this.transients.push({ obj: line, life: 0.14, maxLife: 0.14, kind: 'arc', radius: 0 });
  }

  /**
   * Expanding shock ring + optional floor flash disc + optional light. Reactions pass `flash = false`:
   * a filled bright disc hid the boss (audit R1).
   */
  shockwave(x: number, y: number, radius: number, color: number, hostile: boolean, big: boolean, flash = true, ringHdr = 1.5): void {
    const ring = this.take(this.ringPool, () => new THREE.Mesh(waveSheet(), fxMaterial('wave')));
    ring.position.set(x, 0.06, y);
    // No two blasts tear the same way.
    ring.rotation.y = Math.random() * Math.PI * 2;
    (ring.material as THREE.MeshBasicMaterial).color.copy(hostile ? HOSTILE_RIM : hdr(color, ringHdr));
    this.transients.push({ obj: ring, life: 0.32, maxLife: 0.32, kind: 'ring', radius: Math.max(0.4, radius) });
    if (flash && radius >= 1.2) {
      const disc = this.take(this.flashPool, () => {
        const g = new THREE.CircleGeometry(1, 32);
        g.rotateX(-Math.PI / 2);
        return new THREE.Mesh(g, additiveMaterial());
      });
      disc.position.set(x, 0.04, y);
      disc.scale.setScalar(radius);
      (disc.material as THREE.MeshBasicMaterial).color.copy(hostile ? HOSTILE_RIM : hdr(color, 0.9));
      this.transients.push({ obj: disc, life: 0.12, maxLife: 0.12, kind: 'flash', radius });
    }
    if (big) this.flashLight(x, y, color, radius);
  }

  /**
   * Hexagonal outline on the ground: `glyph` spins and settles (arcane impact, Arcane Detonation),
   * `ripple` expands fast (immune shield). Same material variant as the shock ring (prewarmed).
   */
  hexMark(x: number, y: number, radius: number, color: number, wantedHdr: number, life: number, kind: 'glyph' | 'ripple'): void {
    const m = this.take(this.hexPool, () => new THREE.Mesh(glyphSheet(), fxMaterial('glyph')));
    if (kind === 'glyph') {
      m.position.set(x, 0.07, y);
      m.rotation.set(0, Math.random() * Math.PI, 0, 'XYZ');
    } else {
      // Shield ripple at body height, facing the isometric camera (tilt by 90° − pitch, then yaw).
      m.position.set(x, 0.6, y);
      m.rotation.set(THREE.MathUtils.degToRad(90 - ISO.pitchDeg), THREE.MathUtils.degToRad(ISO.yawDeg), 0, 'YXZ');
    }
    (m.material as THREE.MeshBasicMaterial).color.copy(hdr(color, wantedHdr));
    this.transients.push({ obj: m, life, maxLife: life, kind, radius });
  }

  flashLight(x: number, y: number, color: number, radius: number): void {
    let slot = this.lights[0];
    for (const l of this.lights) if (l.life < slot.life) slot = l;
    slot.light.color.setHex(color);
    slot.light.position.set(x, 1.6, y);
    slot.light.distance = 4 + radius * 3;
    slot.peak = (6 + radius * 4) * this.lightScale;
    slot.life = 0.22;
  }

  // ------------------------------------------------------------------ per frame
  update(dt: number, world: World): void {
    this.time += dt;
    fxClock.value = this.time;
    this.trailToggle = !this.trailToggle;
    this.updateProjectiles(world);
    this.updateZones(world);
    this.updatePickups(world);
    for (let i = this.transients.length - 1; i >= 0; i--) {
      const t = this.transients[i];
      t.life -= dt;
      const k = Math.max(0, t.life / t.maxLife);
      const mat = t.obj.material as THREE.MeshBasicMaterial;
      mat.opacity = t.kind === 'ring' ? k * 0.9 : k;
      if (t.kind === 'ring') t.obj.scale.setScalar(t.radius * (0.25 + 0.75 * (1 - k * k)));
      else if (t.kind === 'glyph') { t.obj.scale.setScalar(t.radius * (1.15 - 0.15 * (1 - k))); t.obj.rotation.y += dt * 2.4; }
      else if (t.kind === 'ripple') t.obj.scale.setScalar(t.radius * (0.7 + 0.3 * (1 - k)));
      if (t.kind === 'beam') t.obj.scale.set(t.obj.scale.x, t.radius * (0.6 + 0.4 * k), t.radius * (0.6 + 0.4 * k));
      if (t.life <= 0) {
        t.obj.visible = false;
        this.transients.splice(i, 1);
      }
    }
    for (const l of this.lights) {
      if (l.life <= 0) { l.light.intensity = 0; continue; }
      l.life -= dt;
      l.light.intensity = l.peak * Math.max(0, l.life / 0.22);
    }
  }

  private updateProjectiles(world: World): void {
    this.orbs.begin(); this.shards.begin(); this.halos.begin(); this.tails.begin(); this.hostileCores.begin(); this.hostileEdges.begin(); this.hostileHalos.begin(); this.bossShots?.cores.begin(); this.bossShots?.edges.begin();
    for (const p of world.projectiles) {
      if (!p.active) continue;
      const h = p.team === TEAM_ENEMY ? 0.8 : 0.95;
      tmpObj.position.set(p.x, h, p.y);
      tmpObj.rotation.set(0, -Math.atan2(p.vy, p.vx), 0);
      const r = p.radius;
      if (p.team === TEAM_ENEMY) {
        const rim = p.tint ? hdr(p.color, 2.2) : HOSTILE_RIM;
        // Your Echo throws the player's own magic back, so its (tinted) copies keep the plain shape.
        const own = p.boss && !p.tint ? this.bossShotPools(world) : null;
        tmpObj.scale.setScalar(r * HOSTILE_SHOT.core);
        (own?.cores ?? this.hostileCores).push(tmpObj);
        tmpObj.scale.setScalar(r * HOSTILE_SHOT.edge);
        (own?.edges ?? this.hostileEdges).push(tmpObj, rim);
        tmpObj.scale.setScalar(r * HOSTILE_SHOT.glow);
        this.hostileHalos.push(tmpObj, rim);
        continue;
      }
      const core = hdr(p.color, 2.6);
      if (p.shape === 'shard') {
        tmpObj.scale.setScalar(r * 0.9);
        this.shards.push(tmpObj, core);
      } else {
        const k = r * (p.shape === 'heavyOrb' ? 0.85 : 0.62);
        tmpObj.scale.set(k * 1.35, k, k);
        this.orbs.push(tmpObj, core);
      }
      tmpObj.scale.setScalar(r * (p.shape === 'heavyOrb' ? 2.6 : 2.3));
      this.halos.push(tmpObj, hdr(p.color, 1.2));
      const length = Math.min(BOLT_TAIL.max, Math.hypot(p.vx, p.vy) * BOLT_TAIL.seconds);
      if (length < BOLT_TAIL.min) continue;
      tmpObj.scale.set(length, r * 0.95, r * 0.95);
      this.tails.push(tmpObj, hdr(p.color, 1.5));
    }
    this.orbs.end(); this.shards.end(); this.halos.end(); this.tails.end(); this.hostileCores.end(); this.hostileEdges.end(); this.hostileHalos.end(); this.bossShots?.cores.end(); this.bossShots?.edges.end();
  }

  private bossShotPools(world: World): { cores: InstancedPool; edges: InstancedPool } | null {
    const shot = BOSS_SHOTS[world.biome.id];
    if (this.bossShots || !shot) return this.bossShots;
    const geo = bossShotGeometry(shot);
    this.bossShots = {
      cores: new InstancedPool(geo, new THREE.MeshBasicMaterial({ color: ROLE_COLORS.hostileCore }), 256),
      edges: new InstancedPool(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide }), 256),
    };
    this.group.add(this.bossShots.cores.mesh, this.bossShots.edges.mesh);
    return this.bossShots;
  }

  private zoneMesh(pool: THREE.Mesh[], i: number, trap: boolean): THREE.Mesh {
    if (pool[i]) return pool[i];
    const m = trap ? new THREE.Mesh(glyphSheet(), fxMaterial('glyph')) : new THREE.Mesh(fieldSheet(), fxMaterial('field'));
    pool[i] = m;
    this.group.add(m);
    return m;
  }

  private updateZones(world: World): void {
    world.areas.forEach((a, i) => {
      const m = this.zoneMesh(this.areaPool, i, false);
      m.visible = true;
      m.position.set(a.x, 0.035 + i * 0.001, a.y);
      m.scale.setScalar(a.radius);
      const fadeIn = Math.min(1, (a.maxLife - a.life) * 6);
      const fadeOut = Math.min(1, a.life * 2);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.copy(hdr(a.color, 0.95));
      mat.opacity = 0.7 * fadeIn * fadeOut;
      if (Math.random() < 0.35) {
        const ang = Math.random() * Math.PI * 2;
        const rr = Math.sqrt(Math.random()) * a.radius;
        this.particles.emit(a.x + Math.cos(ang) * rr, a.y + Math.sin(ang) * rr, 0.1, 0, 0, 0.8 + Math.random(), a.color, 0.8, 0.22, 0.05, -0.5, 1, 1.6);
      }
    });
    for (let i = world.areas.length; i < this.areaPool.length; i++) this.areaPool[i].visible = false;
    // Burning lines (Ashen Mirror): the field sheet stretched along the lance's path, with a few rising embers.
    world.weave.lines.forEach((l, i) => {
      const m = this.zoneMesh(this.linePool, i, false);
      const dx = l.x1 - l.x0;
      const dy = l.y1 - l.y0;
      m.visible = true;
      m.position.set((l.x0 + l.x1) / 2, 0.04 + i * 0.001, (l.y0 + l.y1) / 2);
      m.rotation.y = -Math.atan2(dy, dx);
      m.scale.set(Math.hypot(dx, dy) / 2 + 0.2, 1, SYNERGY.lineWidth * 1.25);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.copy(hdr(EMBER_COLOR, 1.3));
      mat.opacity = 0.8 * Math.min(1, l.life * 1.5);
      if (Math.random() < 0.5) {
        const k = Math.random();
        this.particles.emit(l.x0 + dx * k, l.y0 + dy * k, 0.1, 0, 0, 0.9 + Math.random(), EMBER_COLOR, 0.6, 0.14, 0.03, -1, 1, 1.7);
      }
    });
    for (let i = world.weave.lines.length; i < this.linePool.length; i++) this.linePool[i].visible = false;
    world.traps.forEach((t, i) => {
      const m = this.zoneMesh(this.trapPool, i, true);
      m.visible = true;
      m.position.set(t.x, 0.05, t.y);
      m.rotation.y = this.time * (t.armTime > 0 ? 0.6 : 2.2);
      const armed = t.armTime <= 0;
      m.scale.setScalar(armed ? 0.85 + Math.sin(this.time * 6) * 0.04 : 0.6);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.copy(hdr(t.color, armed ? 1.25 : 0.7));
      mat.opacity = armed ? 0.8 : 0.45;
    });
    for (let i = world.traps.length; i < this.trapPool.length; i++) this.trapPool[i].visible = false;
    this.updateGlyphs(world);
    this.updateBubbles(world);
    this.updateThreads(world);
    this.updateThrone(world);

    this.orbitals.begin();
    for (const o of world.orbitals) {
      tmpObj.position.set(o.x, 1.0, o.y);
      tmpObj.rotation.set(0, -o.angle - Math.PI / 2, 0);
      tmpObj.scale.setScalar(o.radius * 0.9);
      this.orbitals.push(tmpObj, hdr(o.color, 2.6));
    }
    this.orbitals.end();
    this.wisps.begin();
    for (const s of world.summons) {
      const bob = Math.sin(this.time * 4 + s.index) * 0.15;
      tmpObj.position.set(s.x, 1.5 + bob, s.y);
      tmpObj.rotation.set(0, 0, 0);
      tmpObj.scale.setScalar(0.2);
      this.wisps.push(tmpObj, hdr(s.color, 3));
      if (this.trailToggle) this.particles.emit(s.x, s.y, 1.5 + bob, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, -0.3, s.color, 0.5, 0.2, 0, 0, 1, 1.8);
    }
    this.wisps.end();
  }

  /**
   * Hostile glyph traps read in the enemy threat language (dark core, magenta rim) at their trigger
   * radius: dim while drawn, brighter and slowly breathing (< 1 Hz) once armed, spinning while the
   * fuse burns (the blast radius itself is the circle telegraph). Prewarmed material variants only.
   */
  private updateGlyphs(world: World): void {
    world.glyphs.forEach((g, i) => {
      if (!this.glyphCorePool[i]) {
        const cg = new THREE.CircleGeometry(1, 24);
        cg.rotateX(-Math.PI / 2);
        const core = new THREE.Mesh(cg, hostileCoreMaterial());
        const rg = new THREE.RingGeometry(0.78, 1, 6, 1);
        rg.rotateX(-Math.PI / 2);
        const rim = new THREE.Mesh(rg, additiveMaterial(THREE.DoubleSide));
        this.glyphCorePool[i] = core;
        this.glyphRimPool[i] = rim;
        this.group.add(core, rim);
      }
      const core = this.glyphCorePool[i];
      const rim = this.glyphRimPool[i];
      const armed = g.arm <= 0;
      const fused = g.fuse >= 0;
      core.visible = rim.visible = true;
      core.position.set(g.x, 0.045 + i * 0.0005, g.y);
      rim.position.set(g.x, 0.055 + i * 0.0005, g.y);
      core.scale.setScalar(g.trigger * 0.92);
      rim.scale.setScalar(g.trigger);
      rim.rotation.y = g.id + this.time * (fused ? 3 : armed ? 0.5 : 0.2);
      (core.material as THREE.MeshBasicMaterial).opacity = armed ? 0.6 : 0.35;
      const breathe = armed ? 0.75 + Math.sin(this.time * 4 + g.id) * 0.15 : 0.35;
      (rim.material as THREE.MeshBasicMaterial).color.copy(HOSTILE_RIM).multiplyScalar(fused ? 1 : breathe);
    });
    for (let i = world.glyphs.length; i < this.glyphCorePool.length; i++) this.glyphCorePool[i].visible = this.glyphRimPool[i].visible = false;
  }

  /**
   * Time bubbles slow the player, so their edge speaks the threat language (magenta rim on the floor, breathing
   * well under 1 Hz); the dome itself is a faint additive sand tint that never hides what is inside it.
   */
  private updateBubbles(world: World): void {
    const B = ENEMY_RULES.bubble;
    world.bubbles.forEach((b, i) => {
      if (!this.bubbleDomePool[i]) {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), additiveMaterial(THREE.DoubleSide));
        const rg = new THREE.RingGeometry(0.95, 1, 48);
        rg.rotateX(-Math.PI / 2);
        const rim = new THREE.Mesh(rg, additiveMaterial(THREE.DoubleSide));
        this.bubbleDomePool[i] = dome;
        this.bubbleRimPool[i] = rim;
        this.group.add(dome, rim);
      }
      const dome = this.bubbleDomePool[i];
      const rim = this.bubbleRimPool[i];
      dome.visible = rim.visible = true;
      const fade = Math.min(1, (B.life - b.life) * 4) * Math.min(1, b.life * 2);
      dome.position.set(b.x, 0, b.y);
      dome.scale.set(b.radius, b.radius * 0.7, b.radius);
      dome.rotation.y = this.time * 0.3 + b.id;
      (dome.material as THREE.MeshBasicMaterial).color.copy(hdr(0xd8c4a0, 0.35));
      (dome.material as THREE.MeshBasicMaterial).opacity = 0.22 * fade;
      rim.position.set(b.x, 0.05, b.y);
      rim.scale.setScalar(b.radius);
      (rim.material as THREE.MeshBasicMaterial).color.copy(HOSTILE_RIM).multiplyScalar((0.55 + Math.sin(this.time * 3 + b.id) * 0.1) * fade);
      if (Math.random() < 0.3) {
        const ang = Math.random() * Math.PI * 2;
        const rr = Math.sqrt(Math.random()) * b.radius;
        // Sand grains hang in the slowed air: barely moving.
        this.particles.emit(b.x + Math.cos(ang) * rr, b.y + Math.sin(ang) * rr, 0.3 + Math.random() * 1.4, 0, 0, 0.05, 0xd8c4a0, 1.2, 0.12, 0, 0, 0.5, 1.2);
      }
    });
    for (let i = world.bubbles.length; i < this.bubbleDomePool.length; i++) this.bubbleDomePool[i].visible = this.bubbleRimPool[i].visible = false;
  }

  private buildThrone(accent: number): void {
    const T = BOSS_RULES.sovereign.throne;
    const model = throneModel(accent);
    // Painted, and faintly lit from within: it hangs in the dark above the room's lamps.
    const seat = new THREE.Mesh(model.seat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
    // The strands stay dim (C7b capture review: at full glow they cut bright vertical lines across the arena and
    // competed with telegraphs); the crest is the throne's one bright point. Both levels are painted on the form.
    const light = new THREE.Mesh(model.light, new THREE.MeshBasicMaterial({ vertexColors: true }));
    const g = new THREE.Group();
    seat.position.y = light.position.y = T.height;
    seat.castShadow = true;
    g.add(seat, light);
    this.throne = g;
    const ring = (inner: number) => {
      const rg = new THREE.RingGeometry(inner, 1, 64);
      rg.rotateX(-Math.PI / 2);
      return new THREE.Mesh(rg, additiveMaterial(THREE.DoubleSide));
    };
    this.reelRing = ring(0.97);
    this.absorbRing = ring(0.8);
    this.group.add(g, this.reelRing, this.absorbRing);
  }

  /**
   * Throne and reel: the throne sways slowly while lowered. During the reel a weave-green ring marks how far the
   * pull reaches (breathing well under 1 Hz) and threads of light run inward to the absorb ring under the seat.
   */
  private updateThrone(world: World): void {
    const h = world.heart;
    if (!h.ownerId) {
      if (this.throne) this.throne.visible = this.reelRing!.visible = this.absorbRing!.visible = false;
      return;
    }
    const owner = world.actorById(h.ownerId);
    const accent = owner?.def?.accent ?? 0xb8ffc8;
    if (!this.throne) this.buildThrone(accent);
    const T = BOSS_RULES.sovereign.throne;
    const throne = this.throne!;
    throne.visible = true;
    throne.position.set(h.x, 0, h.y);
    throne.rotation.set(0, 0, Math.sin(this.time * 0.6) * 0.03);
    const reeling = h.reel > 0;
    const reel = this.reelRing!;
    const absorb = this.absorbRing!;
    reel.visible = absorb.visible = reeling;
    if (!reeling) return;
    reel.position.set(h.x, 0.05, h.y);
    reel.scale.setScalar(T.reelRadius);
    (reel.material as THREE.MeshBasicMaterial).color.copy(hdr(accent, 1.1)).multiplyScalar(0.7 + Math.sin(this.time * 2) * 0.15);
    absorb.position.set(h.x, 0.06, h.y);
    absorb.scale.setScalar(T.absorbRadius);
    (absorb.material as THREE.MeshBasicMaterial).color.copy(hdr(accent, 1.6));
    for (let i = 0; i < 2; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = T.reelRadius * (0.7 + Math.random() * 0.3);
      const sp = 5 + Math.random() * 2;
      this.particles.emit(h.x + Math.cos(ang) * r, h.y + Math.sin(ang) * r, 0.5 + Math.random(), -Math.cos(ang) * sp, -Math.sin(ang) * sp, 0.6, accent, r / sp, 0.12, 0.04, 0, 0, 1.6);
    }
  }

  /** Weaver links: a pale thread sags from each weaver to every enemy it shields (lines reuse one material variant). */
  private updateThreads(world: World): void {
    let n = 0;
    for (const a of world.actors) {
      const ownerId = a.rule?.linkOwner;
      if (!a.alive || !ownerId) continue;
      const o = world.actorById(ownerId);
      if (!o || !o.alive) continue;
      let line = this.threadPool[n];
      if (!line) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(THREAD_POINTS * 3), 3).setUsage(THREE.DynamicDrawUsage));
        line = new THREE.Line(g, arcMaterial());
        line.frustumCulled = false;
        this.threadPool[n] = line;
        this.group.add(line);
      }
      line.visible = true;
      const attr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const sway = Math.sin(this.time * 1.7 + a.id) * 0.06;
      for (let k = 0; k < THREAD_POINTS; k++) {
        const t = k / (THREAD_POINTS - 1);
        arr[k * 3] = o.x + (a.x - o.x) * t;
        arr[k * 3 + 1] = 1.25 - Math.sin(t * Math.PI) * (0.35 + sway);
        arr[k * 3 + 2] = o.y + (a.y - o.y) * t;
      }
      attr.needsUpdate = true;
      (line.material as THREE.LineBasicMaterial).color.copy(hdr(o.def?.accent ?? 0xe8dcff, 1.5));
      n++;
    }
    for (let i = n; i < this.threadPool.length; i++) this.threadPool[i].visible = false;
  }

  private updatePickups(world: World): void {
    this.coins.begin();
    this.healOrbs.begin();
    this.manaMotes.begin();
    this.boonRings.begin();
    for (const k of world.pickups) {
      const bob = 0.35 + Math.sin(this.time * 5 + k.id) * 0.08;
      tmpObj.position.set(k.x, bob, k.y);
      if (k.kind === 'gold') {
        tmpObj.rotation.set(0, this.time * 5 + k.id, 0);
        tmpObj.scale.setScalar(1);
        this.coins.push(tmpObj);
      } else if (k.kind === 'mana' || k.kind === 'boon') {
        tmpObj.rotation.set(0, this.time * 2.5 + k.id, 0);
        tmpObj.scale.setScalar(1);
        (k.kind === 'mana' ? this.manaMotes : this.boonRings).push(tmpObj);
      } else {
        tmpObj.rotation.set(0, 0, 0);
        tmpObj.scale.setScalar(0.2 + Math.sin(this.time * 6) * 0.02);
        this.healOrbs.push(tmpObj);
      }
    }
    this.coins.end();
    this.healOrbs.end();
    this.manaMotes.end();
    this.boonRings.end();
  }

  clear(): void {
    for (const t of this.transients) t.obj.visible = false;
    this.transients.length = 0;
    for (const l of this.lights) { l.life = 0; l.light.intensity = 0; }
  }

  /**
   * End of the floor (KZS-032): every pool lives in `group` (instanced projectile pools, lazily grown transient
   * pools, zone decals, the throne), and every geometry and material in it was built by this view.
   */
  dispose(): void {
    this.clear();
    disposeTree(this.group);
  }
}
