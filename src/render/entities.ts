import * as THREE from 'three';
import { pulse } from '../data/artDirection';
import { ELEMENTS, STATUS_INDEX, type StatusId } from '../data/elements';
import { getRelic } from '../data/relics';
import { getSigil, RARITIES, type Rarity } from '../data/sigils';
import { TEAM_ENEMY, type Actor, type Interactable } from '../sim/types';
import type { World } from '../sim/world';
import { buildEnemy, buildProp, buildWeaver, type ModelRig } from './models';
import type { ParticleSystem } from './particles';

/**
 * Binds simulation actors and interactables to procedural models. Reads sim state (never writes):
 * locomotion bob and lean, facing, attack anticipation glow, hit flash, status tints, spawn grow-in,
 * death sink with element burst, elite aura, boss weak-point glow, floating health bars.
 */
const STATUS_TINT: Array<[StatusId, number]> = [
  ['frozen', 0x8fe8ff], ['stunned', 0xfff35c], ['burning', 0xff6a1f], ['shocked', 0xfff35c], ['poisoned', 0x8cff3a],
  ['bleeding', 0xe0123f], ['cursed', 0x7b4dff], ['vulnerable', 0xff8a3d], ['marked', 0xc77dff], ['exposed', 0xfff1c1],
  ['rooted', 0x3ddc84], ['heavy', 0x4b6bff], ['chilled', 0x6fd8ff],
];

export const RARITY_HEX: Record<Rarity, number> = { common: 0xc9d1d9, uncommon: 0x5cff8a, rare: 0x4aa8ff, epic: 0xc77dff, legendary: 0xffb347 };

interface ActorView {
  actor: Actor;
  rig: ModelRig;
  shadow: THREE.Mesh;
  bar: THREE.Group | null;
  barFill: THREE.Mesh | null;
  aura: THREE.Mesh | null;
  dying: number;
  phase: number;
  lastX: number;
  lastY: number;
  speed: number;
}

interface PropView {
  it: Interactable;
  rig: ModelRig;
  opened: number;
}

const white = new THREE.Color(1, 1, 1);
const tmp = new THREE.Color();

export class EntityView {
  readonly group = new THREE.Group();
  private readonly actors = new Map<number, ActorView>();
  private readonly props = new Map<number, PropView>();
  private readonly shadowGeo = new THREE.CircleGeometry(1, 20);
  private readonly shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
  private readonly barBg = new THREE.MeshBasicMaterial({ color: 0x120a0a, transparent: true, opacity: 0.8, depthWrite: false });
  private readonly barFg = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.25, 0.25), depthWrite: false });
  private readonly barGeo = new THREE.PlaneGeometry(1, 1);
  private readonly playerRing: THREE.Mesh;
  private readonly reticle: THREE.Mesh;
  private readonly playerLight: THREE.PointLight;
  private time = 0;
  playerId = 0;
  /** "Reduce flashing": pulses become steady (art bible §11). */
  reduceFlashing = false;

  constructor(private readonly particles: ParticleSystem, private readonly camera: THREE.Camera, playerColor: number, playerAccent: number) {
    this.shadowGeo.rotateX(-Math.PI / 2);
    const ringGeo = new THREE.RingGeometry(0.5, 0.6, 40);
    ringGeo.rotateX(-Math.PI / 2);
    this.playerRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(playerAccent).multiplyScalar(1.4), transparent: true, opacity: 0.7, depthWrite: false }));
    const retGeo = new THREE.ConeGeometry(0.16, 0.42, 3);
    retGeo.rotateZ(-Math.PI / 2);
    retGeo.rotateX(-Math.PI / 2);
    this.reticle = new THREE.Mesh(retGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(playerAccent).multiplyScalar(2), transparent: true, opacity: 0.85, depthWrite: false }));
    this.playerLight = new THREE.PointLight(playerAccent, 6, 7, 2);
    this.group.add(this.playerRing, this.reticle, this.playerLight);
    this.playerColor = playerColor;
    this.playerAccent = playerAccent;
  }

  private readonly playerColor: number;
  private readonly playerAccent: number;

  private create(a: Actor, world: World): ActorView {
    const isPlayer = a.id === world.player.id;
    const rig = isPlayer ? buildWeaver(this.playerColor, this.playerAccent) : buildEnemy(a.def!.shape, a.def!.color, a.def!.accent);
    const scale = isPlayer ? 1 : a.radius / a.def!.radius;
    rig.root.scale.setScalar(scale);
    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.scale.setScalar(a.radius * 1.15);
    this.group.add(rig.root, shadow);
    let bar: THREE.Group | null = null;
    let barFill: THREE.Mesh | null = null;
    let aura: THREE.Mesh | null = null;
    if (!isPlayer && a.def!.archetype !== 'boss') {
      bar = new THREE.Group();
      const bg = new THREE.Mesh(this.barGeo, this.barBg);
      bg.scale.set(0.9, 0.09, 1);
      barFill = new THREE.Mesh(this.barGeo, this.barFg);
      barFill.scale.set(0.86, 0.06, 1);
      barFill.position.z = 0.001;
      bar.add(bg, barFill);
      bar.visible = false;
      this.group.add(bar);
    }
    if (a.elite) {
      const g = new THREE.RingGeometry(a.radius * 1.1, a.radius * 1.35, 32);
      g.rotateX(-Math.PI / 2);
      aura = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 0.4), transparent: true, opacity: 0.8, depthWrite: false }));
      this.group.add(aura);
    }
    const v: ActorView = { actor: a, rig, shadow, bar, barFill, aura, dying: 0, phase: 1, lastX: a.x, lastY: a.y, speed: 0 };
    this.actors.set(a.id, v);
    return v;
  }

  private remove(v: ActorView): void {
    this.group.remove(v.rig.root, v.shadow);
    if (v.bar) this.group.remove(v.bar);
    if (v.aura) this.group.remove(v.aura);
    v.rig.root.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
    for (const m of v.rig.materials) m.dispose();
    this.actors.delete(v.actor.id);
  }

  /** Called on kill events: the view plays its death instead of vanishing. */
  onKill(actorId: number, color: number): void {
    const v = this.actors.get(actorId);
    if (!v) return;
    v.dying = 0.45;
    this.particles.burst(v.actor.x, v.actor.y, 0.8, color, { count: 26, speed: 5, life: 0.6, size: 0.26, gravity: 6, up: 2.5, drag: 2 }, 2.2);
  }

  private statusTint(a: Actor): number | null {
    for (const [id, hex] of STATUS_TINT) if (a.status.time[STATUS_INDEX[id]] > 0) return hex;
    return null;
  }

  update(dt: number, world: World): void {
    this.time += dt;
    for (const a of world.actors) {
      if (!this.actors.has(a.id) && a.alive) this.create(a, world);
    }
    for (const v of this.actors.values()) {
      const a = v.actor;
      if (!a.alive && v.dying <= 0 && a.id !== world.player.id) v.dying = 0.45;
      this.animate(v, dt, world);
      if (v.dying > 0) {
        v.dying -= dt;
        const k = Math.max(0, v.dying / 0.45);
        v.rig.root.scale.multiplyScalar(0.92);
        v.rig.root.position.y = -(1 - k) * 0.6;
        if (v.dying <= 0) this.remove(v);
      }
    }
    for (const it of world.interactables) if (!this.props.has(it.id)) this.createProp(it);
    for (const p of this.props.values()) this.animateProp(p, dt);
    // Player readability: ground ring, aim reticle, warm light.
    const p = world.player;
    this.playerRing.position.set(p.x, 0.03, p.y);
    this.playerRing.visible = p.alive;
    const ax = world.ps.aimDirX;
    const ay = world.ps.aimDirY;
    this.reticle.position.set(p.x + ax * 1.15, 0.05, p.y + ay * 1.15);
    this.reticle.rotation.set(0, -Math.atan2(ay, ax), 0);
    this.reticle.visible = p.alive;
    this.playerLight.position.set(p.x, 2.2, p.y);
  }

  private animate(v: ActorView, dt: number, world: World): void {
    const a = v.actor;
    const rig = v.rig;
    const isPlayer = a.id === world.player.id;
    const moved = Math.hypot(a.x - v.lastX, a.y - v.lastY) / Math.max(dt, 1e-4);
    v.speed += (moved - v.speed) * Math.min(1, dt * 12);
    v.lastX = a.x;
    v.lastY = a.y;
    rig.root.position.set(a.x, rig.root.position.y, a.y);
    if (v.dying <= 0) rig.root.position.y = 0;
    // Facing: models are authored facing +z; sim facing is an angle in the x/y plane.
    const targetYaw = Math.PI / 2 - a.facing;
    let dy = targetYaw - rig.root.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    rig.root.rotation.y += dy * Math.min(1, dt * 16);
    const frozen = a.status.time[STATUS_INDEX.frozen] > 0;
    const t = frozen ? 0 : this.time;
    const moving = Math.min(1, v.speed / 4);
    rig.body.position.y = (rig.parts.wingL ? 0 : Math.abs(Math.sin(t * 10)) * 0.08 * moving) + (rig.parts.wingL ? Math.sin(t * 3) * 0.12 : 0);
    rig.body.rotation.x = moving * 0.12;
    const ai = a.ai;
    let anticipation = 0;
    if (ai && ai.state === 'windup' && ai.attack) anticipation = 1 - Math.max(0, ai.timer) / Math.max(0.01, ai.attack.telegraph);
    // Spawn grow-in.
    const spawnK = ai && ai.state === 'spawning' ? 1 - Math.max(0, ai.timer) / 0.8 : 1;
    const base = isPlayer ? 1 : a.radius / a.def!.radius;
    if (v.dying <= 0) rig.root.scale.setScalar(base * (0.2 + 0.8 * spawnK) * (1 + anticipation * 0.08));
    if (rig.parts.halo) rig.parts.halo.rotation.z = this.time * 1.6;
    if (rig.parts.wingL) {
      const flap = Math.sin(t * 16) * 0.7;
      rig.parts.wingL.rotation.z = flap;
      rig.parts.wingR.rotation.z = -flap;
    }
    if (rig.parts.armL && ai) {
      const swing = ai.state === 'active' ? -1.2 : ai.state === 'windup' ? 0.6 * anticipation : Math.sin(t * 5) * 0.15 * moving;
      rig.parts.armL.rotation.x = swing;
      rig.parts.armR.rotation.x = ai.state === 'windup' ? 0.6 * anticipation : -swing * 0.5;
    }
    if (rig.parts.fuse) rig.parts.fuse.scale.setScalar(1 + (anticipation > 0 ? Math.sin(this.time * 40) * 0.4 : Math.sin(this.time * 6) * 0.1));
    if (rig.parts.staff && ai?.state === 'windup') rig.parts.staff.rotation.z = -0.4 * anticipation;
    if (rig.parts.cape) rig.parts.cape.rotation.x = 0.18 + moving * 0.5 + Math.sin(this.time * 8) * 0.05 * moving;
    if (rig.parts.handL) {
      rig.parts.handL.position.y = 1.0 + Math.sin(this.time * 3) * 0.05;
      rig.parts.handR.position.y = 1.0 + Math.cos(this.time * 3) * 0.05;
    }

    // Materials: hit flash > status tint > anticipation glow.
    const flash = Math.max(0, a.flash) / 0.1;
    const tint = this.statusTint(a);
    // I-frames: a smooth 2.5 Hz glow instead of the old 6.4 Hz white blink (photosensitivity, art bible §11).
    const invulnGlow = isPlayer && a.invuln > 0 && world.ps.dashTime <= 0;
    for (const m of rig.materials) {
      const baseE = m.userData.baseEmissive as THREE.Color;
      const baseI = m.userData.baseIntensity as number;
      if (flash > 0) {
        m.emissive.copy(white);
        m.emissiveIntensity = 1.8 * flash;
      } else if (tint !== null && !rig.glow.includes(m)) {
        m.emissive.setHex(tint);
        m.emissiveIntensity = 0.55 * (1 + (tint === 0xff6a1f || tint === 0xfff35c ? pulse(this.time, 'statusFlicker', this.reduceFlashing) : 0));
      } else if (invulnGlow) {
        m.emissive.copy(white);
        m.emissiveIntensity = 0.3 * (1 + pulse(this.time, 'playerIframes', this.reduceFlashing));
      } else {
        m.emissive.copy(baseE);
        m.emissiveIntensity = baseI * (1 + anticipation * 1.5);
      }
    }
    // Boss phase/core.
    if (rig.parts.core) {
      const exposed = a.coreExposed > 0;
      const s = exposed ? 1.35 * (1 + pulse(this.time, 'bossCoreExposed', this.reduceFlashing)) : 1;
      rig.parts.core.scale.setScalar(s);
      const coreMat = (rig.parts.core as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (flash <= 0) coreMat.emissiveIntensity = exposed ? 7 : 2.5 + a.phase;
    }
    if (a.phase !== v.phase) {
      v.phase = a.phase;
      this.particles.burst(a.x, a.y, 2.5, a.def?.accent ?? 0xffffff, { count: 80, speed: 9, life: 1, size: 0.4, drag: 2, up: 3, gravity: 4 }, 2.5);
    }
    v.shadow.position.set(a.x, 0.02, a.y);
    v.shadow.visible = v.dying <= 0;
    if (v.aura) {
      v.aura.position.set(a.x, 0.04, a.y);
      v.aura.rotation.y = this.time;
      v.aura.visible = a.alive;
    }
    if (v.bar && v.barFill) {
      const show = a.alive && a.hp < a.maxHp && a.team === TEAM_ENEMY;
      v.bar.visible = show;
      if (show) {
        v.bar.position.set(a.x, rig.top * rig.root.scale.y + 0.35, a.y);
        v.bar.quaternion.copy(this.camera.quaternion);
        const k = Math.max(0, a.hp / a.maxHp);
        v.barFill.scale.x = 0.86 * k;
        v.barFill.position.x = -0.43 * (1 - k);
      }
    }
  }

  private propColor(it: Interactable): number {
    switch (it.kind) {
      case 'sigilChoice': {
        const best = it.choices.reduce((m, id) => Math.max(m, RARITIES.indexOf(getSigil(id).rarity)), 0);
        return RARITY_HEX[RARITIES[best]];
      }
      case 'relicChoice': return 0xffd27a;
      case 'shopSigil': return it.itemId ? sigilColor(it.itemId) : 0xffffff;
      case 'shopRelic': return it.itemId ? parseInt(getRelic(it.itemId).color.slice(1), 16) : 0xffd27a;
      case 'shopHeal': return 0x5cff8a;
      case 'shrine': return 0xff2a55;
      case 'exitPortal': return 0x7cf3ff;
      default: return 0xffd27a;
    }
  }

  private createProp(it: Interactable): void {
    const rig = buildProp(it.kind, this.propColor(it));
    rig.root.position.set(it.x, 0, it.y);
    rig.root.rotation.y = Math.PI / 4;
    this.group.add(rig.root);
    this.props.set(it.id, { it, rig, opened: 0 });
    this.particles.burst(it.x, it.y, 0.8, this.propColor(it), { count: 30, speed: 4, life: 0.8, size: 0.3, up: 2, gravity: 2, drag: 2 }, 2.4);
  }

  private animateProp(p: PropView, dt: number): void {
    const rig = p.rig;
    const used = p.it.used;
    if (rig.parts.float) {
      rig.parts.float.position.y = (p.it.kind === 'exitPortal' ? 1.3 : 1.0) + Math.sin(this.time * 2 + p.it.id) * 0.08;
      rig.parts.float.rotation.y = this.time * 1.5;
      rig.parts.float.visible = !used || p.it.kind === 'exitPortal';
    }
    if (rig.parts.spin) rig.parts.spin.rotation.z = this.time * 2;
    if (rig.parts.lid) {
      if (used) p.opened = Math.min(1, p.opened + dt * 3);
      rig.parts.lid.rotation.x = -p.opened * 1.9;
    }
    if (!used && Math.random() < dt * 6) {
      const c = this.propColor(p.it);
      this.particles.emit(p.it.x + (Math.random() - 0.5) * 0.6, p.it.y + (Math.random() - 0.5) * 0.6, 0.6, 0, 0, 1.2, c, 0.9, 0.16, 0, -0.5, 1, 1.8);
    }
    for (const m of rig.glow) m.emissiveIntensity = used && p.it.kind !== 'exitPortal' ? 0.2 : 2.2 + Math.sin(this.time * 3) * 0.5;
  }

  clear(): void {
    for (const v of [...this.actors.values()]) this.remove(v);
    for (const p of this.props.values()) this.group.remove(p.rig.root);
    this.props.clear();
  }
}

export function sigilColor(id: string): number {
  const s = getSigil(id);
  if (s.kind === 'element' && s.element) return ELEMENTS[s.element].color;
  return RARITY_HEX[s.rarity];
}

/** Color for a tint without allocation (exported for UI parity). */
export function hexToCss(hex: number): string {
  return `#${tmp.setHex(hex).getHexString()}`;
}
