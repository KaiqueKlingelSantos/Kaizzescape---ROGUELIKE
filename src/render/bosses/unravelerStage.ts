import * as THREE from 'three';
import { BOSS_RULES } from '../../data/balance';
import { TEAM_ENEMY, type Actor } from '../../sim/types';
import type { World } from '../../sim/world';
import { Tile } from '../../world/tilemap';
import { finish, strand } from '../creatures/anatomy';
import { disposeTree } from '../dispose';
import type { BossStage, StageTools } from './bossStage';

/**
 * The Unraveler's thread (docs/enemy-boss-overhaul/DESFIADOR.md §4): snapped stitches down both sides of every cut, which
 * cross over and shut it when they are drawn; the line it goes through the floor on; the piece of ground that falls away;
 * and, at the end, every seam in the room sewn shut without a knot.
 */
const ID = 'enemy.unraveler', U = BOSS_RULES.unraveler;
const PALE = new THREE.Color(0xd8c8ff).multiplyScalar(1.15), TIGHT = new THREE.Color(0xffa088).multiplyScalar(1.7), DONE = new THREE.Color(0xf2e6c8).multiplyScalar(1.35);
/** Pieces of thread that can show at once, how far apart stitches stand along a cut (m) and how wide they are drawn. */
const THREAD = { cap: 320, apart: 0.7, across: 1.5, thick: 1 } as const;
/** How far (m) the body goes under the floor in a passage, and how fast it comes out (s). */
const DEEP = 5.2, OUT = 0.26;
/** Seconds a drawn seam takes to run shut and then to fade; the fall of the patch; the last sewing. */
const RUN = 0.3, FADE = 0.7, FALL = 0.85, LAST = 2.6;

const ease = (t: number): number => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** How far under the floor the Unraveler is: into one seam while its exit stirs, out of the other as the cone is warned. */
export function passageDepth(a: Actor): number {
  const ai = a.ai, exit = a.rule?.exit;
  if (!ai || !exit || ai.attack?.kind !== 'seam' || ai.state !== 'windup') return 0;
  if (exit.at <= 0) return DEEP * (1 - ease((-exit.at - ai.timer) / OUT));
  const share = U.passage.sign / ai.attack.telegraph, whole = exit.at / (1 - share);
  return DEEP * Math.min(1, ((whole - ai.timer) / (whole * share)) ** 2);
}

/** One stitch: a thread 1 m along x, a little proud of the cloth in the middle. */
const stitch = (): THREE.BufferGeometry => finish(strand([[-0.5, 0, 0], [-0.2, 0.06, 0.01], [0.2, 0.06, -0.01], [0.5, 0, 0]], [0.012, 0.03, 0.03, 0.012], { sides: 4, rings: 4 }), 0xffffff, 40);
/** The ground cut out: a sheet with a pale hem. */
const sheet = (): THREE.BufferGeometry => {
  const n = 2 * U.patch.half + 1, g = new THREE.PlaneGeometry(n, n, 20, 20), at = g.getAttribute('position'), c = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), hem = Math.max(Math.abs(x), Math.abs(y)) > n / 2 - 0.3, weave = 0.85 + 0.15 * Math.sin(x * 9) * Math.sin(y * 9);
    c.set(hem ? [0.62, 0.5, 0.95] : [0.13 * weave, 0.085 * weave, 0.3 * weave], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g.rotateX(-Math.PI / 2);
};
/** The slit it goes in by: a dark lens. */
const slit = (): THREE.BufferGeometry => {
  const g = new THREE.CircleGeometry(1, 24), at = g.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) * (1 - Math.abs(at.getX(i)) * 0.6));
  return g.rotateX(-Math.PI / 2);
};

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();

interface Zip { x: number; y: number; angle: number; length: number; t: number; run: number; color: THREE.Color }

export class UnravelerStage implements BossStage {
  readonly group = new THREE.Group();
  private readonly threads: THREE.InstancedMesh;
  private readonly slits: THREE.InstancedMesh;
  private readonly cloth: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly zips: Zip[] = [];
  private boss: Actor | null = null;
  private clock = 0;
  private n = 0;
  private readonly dive = { t: 9, x: 0, y: 0, toX: 0, toY: 0 };
  private readonly drop = { t: -1, gateX: 1, gateY: 1 };
  /** The last gate seen (the patch is gone from the rule when it falls). */
  private readonly gate = { x: 1, y: 1 };
  private readonly subs: Array<() => void> = [];

  constructor(private readonly tools: StageTools) {
    const { events } = tools.world;
    this.threads = new THREE.InstancedMesh(stitch(), new THREE.MeshBasicMaterial({ color: 0xffffff }), THREAD.cap);
    this.threads.setColorAt(0, PALE);
    this.threads.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.slits = new THREE.InstancedMesh(slit(), new THREE.MeshBasicMaterial({ color: 0x05030a, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 2);
    this.cloth = new THREE.Mesh(sheet(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
    this.cloth.visible = false;
    this.cloth.renderOrder = 3;
    for (const m of [this.threads, this.slits]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
    this.group.add(this.threads, this.slits, this.cloth);
    this.subs.push(
      events.on('seam', (e) => {
        if (e.state === 'dive') Object.assign(this.dive, { t: 0, x: e.fromX, y: e.fromY, toX: e.x, toY: e.y });
        else tools.particles.burst(e.x, e.y, 0.3, 0xd8c8ff, { count: 26, speed: 4.5, life: 0.45, size: 0.14, drag: 3, up: 4, gravity: 6 }, 1.6);
      }),
      events.on('patch', (e) => {
        if (e.state !== 'fall') return;
        Object.assign(this.drop, { t: 0, gateX: this.gate.x, gateY: this.gate.y });
        this.cloth.position.set(e.x + 0.5, 0.07, e.y + 0.5);
      }),
      events.on('lineStrike', (e) => {
        if (e.by !== ID) return;
        this.zips.push({ x: e.x, y: e.y, angle: e.angle, length: e.length, t: 0, run: RUN, color: PALE });
        for (let d = 0.5; d < e.length; d += 1) for (const s of [-1, 1]) {
          const x = e.x + Math.cos(e.angle) * d, y = e.y + Math.sin(e.angle) * d, w = (e.width / 2) * s;
          tools.particles.emit(x - Math.sin(e.angle) * w, y + Math.cos(e.angle) * w, 0.15, Math.sin(e.angle) * s * 6, -Math.cos(e.angle) * s * 6, 0.8, 0xcabdf0, 0.24, 0.16, 0.05, 1, 2, 1.4);
        }
      }),
      events.on('kill', (e) => { if (e.enemyId === ID) this.sewRoom(); }),
    );
  }

  /** Everything still open is sewn shut from end to end, one seam after another: the cross, then the cuts. */
  private sewRoom(): void {
    const { world } = this.tools, room = this.boss && world.floor.rooms[this.boss.roomIndex];
    if (!room) return;
    const add = (x: number, y: number, angle: number, length: number, wait: number): void => { this.zips.push({ x, y, angle, length, t: -wait, run: LAST * 0.45, color: DONE }); };
    if (this.boss!.phase >= 2) {
      add(room.x + 0.5, room.cy, 0, room.w - 1, 0);
      add(room.cx, room.y + 0.5, Math.PI / 2, room.h - 1, LAST * 0.4);
    }
    (this.boss!.rule?.seams ?? []).slice(-4).forEach((s, i) => { if (s.until > world.time) add(s.x, s.y, s.angle, s.length, LAST * 0.55 + i * 0.15); });
  }

  private thread(x: number, h: number, y: number, yaw: number, pitch: number, length: number, thick: number, color: THREE.Color): void {
    if (this.n >= THREAD.cap) return;
    M.compose(P.set(x, h, y), Q.setFromEuler(E.set(0, yaw, pitch, 'YXZ')), S.set(length, thick, thick));
    this.threads.setMatrixAt(this.n, M);
    this.threads.setColorAt(this.n++, color);
  }

  /** A thread from one point in the air to another. */
  private line(x0: number, h0: number, y0: number, x1: number, h1: number, y1: number, thick: number, color: THREE.Color): void {
    const dx = x1 - x0, dy = y1 - y0, dh = h1 - h0, flat = Math.hypot(dx, dy);
    this.thread((x0 + x1) / 2, (h0 + h1) / 2, (y0 + y1) / 2, -Math.atan2(dy, dx), Math.atan2(dh, flat), Math.hypot(flat, dh), thick, color);
  }

  update(dt: number, world: World): void {
    this.clock += dt;
    this.n = 0;
    if (!this.boss?.alive || this.boss.def?.id !== ID) this.boss = world.actors.find((a) => a.alive && a.def?.id === ID) ?? (this.boss?.alive ? this.boss : null);
    const a = this.boss;
    if (a) {
      this.cuts(world, a);
      this.needles(world, a);
      if (a.phase >= 3) this.inside(a);
      if (a.rule?.patch) { this.gate.x = a.rule.patch.gateX; this.gate.y = a.rule.patch.gateY; }
    }
    this.sew(dt);
    this.pass(dt, a);
    this.fall(dt);
    this.threads.count = this.n;
    if (this.n) this.threads.instanceMatrix.needsUpdate = this.threads.instanceColor!.needsUpdate = true;
  }

  /** Snapped stitches along both lips of a cut. When they are being drawn they reach across, cross and pull tight. */
  private cuts(world: World, a: Actor): void {
    const st = a.rule;
    if (!st) return;
    const ai = a.ai!, pulling = ai.state === 'windup' && ai.attack?.kind === 'stitch', pull = pulling ? ease(1.25 * (1 - ai.timer / ai.attack!.telegraph)) : 0;
    for (const s of st.seams) {
      if (s.until <= world.time) continue;
      const k = pulling && st.sewn.includes(s) ? pull : 0, cos = Math.cos(s.angle), sin = Math.sin(s.angle);
      for (let d = 0.5, i = 0; d < s.length; d += THREAD.apart, i++) {
        const x = s.x + cos * d, y = s.y + sin * d;
        if (world.map.get(Math.floor(x), Math.floor(y)) !== Tile.Rift) continue;
        // A stub lies on its own lip, frayed end up; tight, it spans the gap aslant, one over the other.
        const side = i % 2 ? 1 : -1, lip = 0.62 * side * (1 - k), long = 0.5 + (THREAD.across - 0.5) * k, tremble = k * (1 - k) * 0.6 * Math.sin(this.clock * 38 + i);
        this.thread(x - sin * lip, 0.1 + 0.06 * (1 - k), y + cos * lip, -(s.angle + Math.PI / 2 + side * (0.5 - 0.05 * k) + 0.4 * Math.sin(i * 2.7) * (1 - k)) + tremble, 0.5 * Math.sin(i * 1.9) * (1 - k), long, THREAD.thick * (1 + 0.8 * k), k > 0.02 ? TIGHT : PALE);
      }
    }
  }

  /** Seams running shut: a stitch every so often, from one end to the other. */
  private sew(dt: number): void {
    for (let i = this.zips.length - 1; i >= 0; i--) {
      const z = this.zips[i];
      z.t += dt;
      if (z.t >= z.run + FADE * (z.color === DONE ? 3 : 1)) { this.zips.splice(i, 1); continue; }
      if (z.t < 0) continue;
      const cos = Math.cos(z.angle), sin = Math.sin(z.angle), done = Math.min(1, z.t / z.run) * z.length, fade = 1 - Math.max(0, z.t - z.run) / (FADE * (z.color === DONE ? 3 : 1));
      const fine = z.color === DONE, apart = fine ? 0.45 : THREAD.apart;
      for (let d = 0.3, k = 0; d < done; d += apart, k++) {
        const fresh = Math.max(0, 1 - (done - d) / 2.5);
        this.thread(z.x + cos * d, 0.06 + 0.25 * fresh, z.y + sin * d, -(z.angle + Math.PI / 2 + (k % 2 ? 0.45 : -0.45)), 0, (fine ? 0.62 : 1) * (1 + fresh) * fade, (fine ? 1 : 1.5) * fade, z.color);
      }
      if (fine && z.t < z.run) this.tools.particles.emit(z.x + cos * done, z.y + sin * done, 0.4, 0, 0, 0.8, 0xfff0d0, 0.4, 0.16, 0.03, 1, 1, 2);
    }
  }

  /** Each needle draws its thread out of the wheel until it runs out. */
  private needles(world: World, a: Actor): void {
    const color = a.def!.attacks.find((x) => x.kind === 'radial')!.projectile!.color;
    for (const p of world.projectiles) {
      if (!p.active || p.team !== TEAM_ENEMY || p.color !== color) continue;
      const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy), len = Math.min(d - 0.9, 2.6);
      if (len <= 0.2) continue;
      this.line(p.x - (dx / d) * len, 0.75 + 0.5 * Math.max(0, 1 - d / 5), p.y - (dy / d) * len, p.x, 0.8, p.y, 0.6, PALE);
    }
  }

  /** The wrong side of the cloth: its loose threads stand up, held by a ceiling that is not there. */
  private inside(a: Actor): void {
    const deep = passageDepth(a);
    for (let i = 0; i < 7; i++) {
      const ang = i * 0.9 + a.facing + Math.PI * 0.55, r = 0.5 + 0.28 * (i % 3), sway = 0.18 * Math.sin(this.clock * 0.9 + i * 1.7);
      this.line(a.x + Math.cos(ang) * r, 2.6 + 0.3 * (i % 2) - deep, a.y + Math.sin(ang) * r, a.x + Math.cos(ang) * (r + 0.5) + sway, 7.4 + 0.5 * (i % 3), a.y + Math.sin(ang) * (r + 0.5) - sway, 1.1, PALE);
    }
  }

  /** In by one slit, out by another, a tight line between the two. */
  private pass(dt: number, a: Actor | null): void {
    const d = this.dive, ai = a?.ai, on = ai?.attack?.kind === 'seam' && (ai.state === 'windup' || ai.state === 'active');
    this.slits.count = 0;
    if (d.t > 8) return;
    d.t = on ? d.t + dt : Math.max(d.t + dt, 1);
    const before = on && ai!.state === 'windup' && a!.rule!.exit.at > 0, inn = Math.min(1, d.t / 0.15) * (before ? 1 : 1 - ease((d.t - U.passage.sign) / 0.35)), out = on ? Math.min(1, d.t / 0.2) : 1 - ease((d.t - 1) / 0.4);
    if (inn <= 0 && out <= 0) { d.t = 9; return; }
    const yaw = -Math.atan2(d.toY - d.y, d.toX - d.x);
    for (const [x, y, k] of [[d.x, d.y, inn], [d.toX, d.toY, out]] as const) {
      const w = Math.max(0.001, k);
      M.compose(P.set(x, 0.06, y), Q.setFromEuler(E.set(0, yaw, 0)), S.set(1.7 * w, 1, 1.15 * w));
      this.slits.setMatrixAt(this.slits.count++, M);
      for (let i = 0; i < 8 && k > 0.05; i++) {
        const t = -0.8 + (i / 7) * 1.6, side = i % 2 ? 1 : -1, off = side * 1.15 * (1 - Math.abs(t) * 0.6), lx = t * 1.7 * k, lz = off * k, shake = before ? 0.12 * Math.sin(this.clock * 34 + i * 2) : 0;
        this.thread(x + Math.cos(yaw) * lx + Math.sin(yaw) * lz, 0.16 + shake, y - Math.sin(yaw) * lx + Math.cos(yaw) * lz, yaw + Math.PI / 2 + side * 0.3, 0.4 * side + shake, 0.55 * k, 1.2, PALE);
      }
    }
    this.slits.instanceMatrix.needsUpdate = true;
    if (before && d.t > 0.1) this.line(d.x, 0.14, d.y, d.toX, 0.14, d.toY, 1.6, PALE);
  }

  /** The patch gives at the corner that held, folds towards it and is gone into the dark. */
  private fall(dt: number): void {
    const d = this.drop, m = this.cloth;
    m.visible = d.t >= 0;
    if (d.t < 0) return;
    d.t += dt;
    if (d.t >= FALL) { d.t = -1; m.visible = false; return; }
    const k = d.t / FALL, g = k * k, half = U.patch.half + 0.5;
    m.position.x += (d.gateX * half * 0.35 * dt) / FALL;
    m.position.z += (d.gateY * half * 0.35 * dt) / FALL;
    m.rotation.set(-0.7 * g * d.gateY, 0.35 * g, 0.7 * g * d.gateX);
    m.scale.setScalar(1 - 0.62 * g);
    m.position.y = 0.07 + 0.9 * g * (1 - g);
    m.material.color.setScalar(1 - 0.9 * k);
    m.material.opacity = Math.min(1, (1 - k) * 2.5);
  }

  prewarm(on: boolean): void {
    this.threads.count = this.slits.count = on ? 1 : 0;
    this.cloth.visible = on;
  }

  dispose(): void {
    for (const u of this.subs) u();
    this.threads.dispose();
    this.slits.dispose();
    disposeTree(this.group);
  }
}
