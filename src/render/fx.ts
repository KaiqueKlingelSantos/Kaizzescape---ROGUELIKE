import { glyphTurn } from './struck';
import * as THREE from 'three';
import { throneModel } from './kits/prisonKit';
import { hdrFor, ROLE_COLORS } from '../data/artDirection';
import { shotOf, type ThreatShot } from '../data/threatVfx';
import { threatShotGeometry } from './threatShots';
import { BOSS_RULES, ENEMY_RULES, SYNERGY } from '../data/balance';
import { SPLINTER } from '../data/boltVfx';
import { DEED_VFX } from '../data/relicVfx';
import { SYNERGY_VFX } from '../data/spellVfx';
import { ISO } from './isoCamera';
import { TEAM_ENEMY } from '../sim/types';
import { bondOf } from '../sim/eliteTraits';
import type { World } from '../sim/world';
import { SHAPE, type ParticleSystem } from './particles';
import { disposeTree } from './dispose';
import { fieldSheet, fxClock, fxMaterial, glyphSheet, waveSheet } from './fxMaterials';

/**
 * Pooled, allocation-free (per frame) views for transient magic: enemy shots, shock rings,
 * flash lights, burning lines and pickups (the player's shots and familiars, areas and traps, lances and chains: boltView.ts, fieldView.ts,
 * strandView.ts). Hostile projectiles use a reserved look (dark core, hot magenta rim) so they
 * never read like player spells.
 */
const HOSTILE_RIM = new THREE.Color(...ROLE_COLORS.hostileRim);
/** Radii of a hostile shot's core, of the bright edge around it and of its glow, as multiples of the collision radius. */
const HOSTILE_SHOT = { core: 0.8, edge: 1.04, glow: 1.55 } as const;
const EMBER_COLOR = SYNERGY_VFX['syn.ashen_mirror'].color;
const tmpColor = new THREE.Color();
const tmpObj = new THREE.Object3D();
/** Points per weaver thread (a gentle sag). */
const THREAD_POINTS = 9;

/**
 * Every lazily pooled transient (ring, flash, zone, thread) is built from these factories, so the
 * shader prewarm can compile the exact same program variants before combat (`shaderSamples`).
 */
function additiveMaterial(side: THREE.Side = THREE.FrontSide): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side });
}
/** Dark, normally blended core of hostile beams (drawn over their additive magenta rim). */
function hostileCoreMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: 0x12030a, transparent: true, opacity: 0.9, depthWrite: false });
}
/** The dark body of a hostile shot and the bright outline behind it. */
const shotCoreMaterial = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: ROLE_COLORS.hostileCore });
const shotEdgeMaterial = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });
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
  kind: 'ring' | 'flash' | 'glyph' | 'ripple';
  radius: number;
}

export class FxView {
  readonly group = new THREE.Group();
  private readonly hostileHalos: InstancedPool;
  /** Enemy shots, a pair of pools (dark core, hot edge) for each outline; made for the first one fired. */
  private readonly shots = new Map<ThreatShot, { cores: InstancedPool; edges: InstancedPool }>();
  private readonly linePool: THREE.Mesh[] = [];
  /** Hostile floor glyphs (Ruins scribes, Archivist): dark core disc + magenta hex rim, one pair per glyph. */
  private readonly glyphCorePool: THREE.Mesh[] = [];
  private readonly glyphRimPool: THREE.Mesh[] = [];
  private readonly transients: Transient[] = [];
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
  lightScale = 1;

  constructor(private readonly particles: ParticleSystem) {
    const sphere = new THREE.SphereGeometry(1, 12, 8);
    this.hostileHalos = new InstancedPool(sphere, fxMaterial('threat', 0.42), 512);
    for (const p of [this.hostileHalos]) this.group.add(p.mesh);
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
    // A creature's shots are pooled by silhouette when the first one flies: their two bodies are shown here instead (KZS-099).
    const shots = [shotCoreMaterial(), shotEdgeMaterial()].map((m) => { const p = new InstancedPool(g, m, 1); p.push(tmpObj); p.end(); return p.mesh; });
    return [...shots, new THREE.Mesh(g, additiveMaterial()), new THREE.Mesh(g, additiveMaterial(THREE.DoubleSide)), ...(['wave', 'field', 'glyph'] as const).map((k) => new THREE.Mesh(g, fxMaterial(k))), new THREE.Mesh(g, hostileCoreMaterial()), new THREE.Line(lineGeo, arcMaterial()), new THREE.Mesh(g, throne), new THREE.Mesh(g, throneLight)];
  }

  // ------------------------------------------------------------------ transients
  private take<T extends THREE.Object3D>(pool: T[], make: () => T): T {
    const o = pool.find((p) => !p.visible) ?? (() => { const m = make(); pool.push(m); this.group.add(m); return m; })();
    o.visible = true;
    return o;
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
    this.updateHostileShots(world);
    this.updateZones(world);
    this.updateThrone(world, dt);
    for (let i = this.transients.length - 1; i >= 0; i--) {
      const t = this.transients[i];
      t.life -= dt;
      const k = Math.max(0, t.life / t.maxLife);
      const mat = t.obj.material as THREE.MeshBasicMaterial;
      mat.opacity = t.kind === 'ring' ? k * 0.9 : k;
      if (t.kind === 'ring') t.obj.scale.setScalar(t.radius * (0.25 + 0.75 * (1 - k * k)));
      else if (t.kind === 'glyph') { t.obj.scale.setScalar(t.radius * (1.15 - 0.15 * (1 - k))); t.obj.rotation.y += dt * 2.4; }
      else if (t.kind === 'ripple') t.obj.scale.setScalar(t.radius * (0.7 + 0.3 * (1 - k)));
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

  /** The enemies' shots; the player's are drawn by boltView.ts. */
  private updateHostileShots(world: World): void {
    this.hostileHalos.begin();
    for (const s of this.shots.values()) { s.cores.begin(); s.edges.begin(); }
    for (const p of world.projectiles) {
      if (!p.active || p.team !== TEAM_ENEMY) continue;
      const rim = p.tint ? hdr(p.color, 2.2) : HOSTILE_RIM;
      const own = this.shotPools(shotOf(p.by));
      tmpObj.position.set(p.x, 0.8, p.y);
      // It rocks as it flies, each in its own time: thrown things are not on rails. Never edge-on: the outline is the warning.
      tmpObj.rotation.set(Math.sin(world.time * 7 + p.id * 2.4) * 0.4, -Math.atan2(p.vy, p.vx), 0, 'YXZ');
      tmpObj.scale.setScalar(p.radius * HOSTILE_SHOT.core);
      own.cores.push(tmpObj);
      tmpObj.scale.setScalar(p.radius * HOSTILE_SHOT.edge);
      own.edges.push(tmpObj, rim);
      tmpObj.scale.setScalar(p.radius * HOSTILE_SHOT.glow);
      this.hostileHalos.push(tmpObj, rim);
    }
    this.hostileHalos.end();
    for (const s of this.shots.values()) { s.cores.end(); s.edges.end(); }
  }

  private shotPools(shot: ThreatShot): { cores: InstancedPool; edges: InstancedPool } {
    let own = this.shots.get(shot);
    if (own) return own;
    const geo = threatShotGeometry(shot);
    own = {
      cores: new InstancedPool(geo, shotCoreMaterial(), 256),
      edges: new InstancedPool(geo, shotEdgeMaterial(), 256),
    };
    this.shots.set(shot, own);
    this.group.add(own.cores.mesh, own.edges.mesh);
    return own;
  }

  private lineMesh(i: number): THREE.Mesh {
    if (this.linePool[i]) return this.linePool[i];
    const m = new THREE.Mesh(fieldSheet(), fxMaterial('field'));
    this.linePool[i] = m;
    this.group.add(m);
    return m;
  }

  private updateZones(world: World): void {
    // Burning lines (Ashen Mirror, Ember Heart): the field sheet stretched along the lance's path, with a few rising embers.
    world.weave.lines.forEach((l, i) => {
      const m = this.lineMesh(i);
      const dx = l.x1 - l.x0;
      const dy = l.y1 - l.y0;
      m.visible = true;
      m.position.set((l.x0 + l.x1) / 2, 0.04 + i * 0.001, (l.y0 + l.y1) / 2);
      m.rotation.y = -Math.atan2(dy, dx);
      m.scale.set(Math.hypot(dx, dy) / 2 + 0.2, 1, SYNERGY.lineWidth * 1.25);
      const mat = m.material as THREE.MeshBasicMaterial;
      const color = l.trail ? DEED_VFX.emberTrail.color : EMBER_COLOR;
      mat.color.copy(hdr(color, 1.3));
      mat.opacity = 0.8 * Math.min(1, l.life * 1.5);
      if (Math.random() < 0.5) {
        const k = Math.random();
        this.particles.emit(l.x0 + dx * k, l.y0 + dy * k, 0.1, 0, 0, 0.9 + Math.random() * (l.trail ? 2 : 1), color, 0.6, l.trail ? 0.3 : 0.14, 0.03, -1, 1, 1.7, l.trail ? SHAPE[SPLINTER.fire] : 0);
      }
    });
    for (let i = world.weave.lines.length; i < this.linePool.length; i++) this.linePool[i].visible = false;
    this.updateGlyphs(world);
    this.updateBubbles(world);
    this.updateThreads(world);
  }

  /**
   * Hostile glyph traps read in the enemy threat language (dark core, magenta rim) at their trigger
   * radius: dim while drawn, brighter and slowly breathing (< 1 Hz) once armed, spinning faster and faster
   * while the fuse burns (the blast radius itself is the circle telegraph). Prewarmed material variants only.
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
      rim.rotation.y = glyphTurn(g.id, this.time, fused ? ENEMY_RULES.glyph.fuse - g.fuse : 0);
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

  /** How far down the throne has come for an order (0–1). */
  private seated = 0;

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
  private updateThrone(world: World, dt: number): void {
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
    // An order brings the seat down for whoever is not there to sit in it.
    this.seated += ((h.order ? 1 : 0) - this.seated) * Math.min(1, dt * 7);
    throne.position.set(h.x, -this.seated * T.sits, h.y);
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

  /** Weaver links and an elite's bond: a pale thread sags from its owner to every enemy it shields (lines reuse one material variant). */
  private updateThreads(world: World): void {
    let n = 0;
    for (const a of world.actors) {
      if (!a.alive || a.ai?.state === 'spawning') continue;
      const ownerId = a.rule?.linkOwner;
      const o = ownerId ? world.actorById(ownerId) : bondOf(world, a);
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
      // The thread she pulls an ally by is drawn tight.
      const tight = o.rule?.tugId === a.id;
      const sag = tight ? 0.03 : 0.35 + Math.sin(this.time * 1.7 + a.id) * 0.06;
      for (let k = 0; k < THREAD_POINTS; k++) {
        const t = k / (THREAD_POINTS - 1);
        arr[k * 3] = o.x + (a.x - o.x) * t;
        arr[k * 3 + 1] = 1.25 - Math.sin(t * Math.PI) * sag;
        arr[k * 3 + 2] = o.y + (a.y - o.y) * t;
      }
      attr.needsUpdate = true;
      (line.material as THREE.LineBasicMaterial).color.copy(hdr(o.elite ? ROLE_COLORS.spawnPortalElite : o.def?.accent ?? 0xe8dcff, tight ? 3 : 1.5));
      n++;
    }
    for (let i = n; i < this.threadPool.length; i++) this.threadPool[i].visible = false;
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
