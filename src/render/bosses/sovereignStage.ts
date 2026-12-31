import * as THREE from 'three';
import { BOSS_RULES } from '../../data/balance';
import type { SimEvents } from '../../sim/types';
import type { World } from '../../sim/world';
import { Tile } from '../../world/tilemap';
import { finish, strand } from '../creatures/anatomy';
import { disposeTree } from '../dispose';
import type { BossStage, StageTools } from './bossStage';

/**
 * The Hollow Sovereign's room (docs/enemy-boss-overhaul/SOBERANO.md §4): the threads in the floor that stand up when an order is
 * carried out; the hand of cable that comes down from the throne, drawn over exactly the ground it strikes; the knots the
 * reel has swallowed; and, at the end, what it all was: one warm room, a chair, and a crown nobody wears.
 */
const ID = 'enemy.sovereign', S = BOSS_RULES.sovereign, H = S.hand;
const LINEN = 0xb8aca4, PLUM = 0x5a3a60, IRON = 0x575468, WOOD = 0x8a5a34;
const IDLE = new THREE.Color(0x9a8fa0), LIVE = new THREE.Color(0xb8ffc8).multiplyScalar(1.5), HOT = new THREE.Color(0xffc0a0).multiplyScalar(1.5);
/** Threads in the floor: how many can show, and how far one stands (m) while warned and as it strikes. */
const NEEDLES = { cap: 520, low: 0.3, high: 1.9, rise: 0.09, stand: 0.16, sink: 0.45 } as const;
/** The hand: from how high it falls (m), how long before the blow (s), how long it lies there and how long it takes to leave. */
const HAND = { from: 9, fall: 0.3, lie: 0.4, leave: 0.55 } as const;
/** The end: when the chair comes down (s after the blow), for how long, and when the lamp is lit. */
const HOME = { wait: 1.1, down: 0.6, lit: 2.0, glow: 1.6, /** Behind the way out and what the fight left (m from the middle of the room). */ back: 3.1, reach: 4.6, light: 0.42 } as const;

const ease = (t: number): number => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const hash = (x: number, y: number): number => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

/** One loose thread standing in the floor, 1 m tall, drawn to a point. */
const needle = (): THREE.BufferGeometry => finish(strand([[0, -0.05, 0], [0.05, 0.3, 0.02], [-0.02, 0.68, -0.02], [0.03, 1, 0.01]], [0.075, 0.06, 0.035, 0.004], { sides: 4, rings: 4 }), 0xffffff, 40);

/** The hand, palm on the origin, pointing at +x: every finger as long and as wide as the ground it strikes. */
function hand(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const cable = (path: Array<[number, number, number]>, r: number[], color: number, seed: number) => parts.push(finish(strand(path, r, { sides: 10, rings: 20, twist: 3, flute: 0.13 }), color, 40 + seed));
  H.fingers.forEach((deg, i) => {
    const t = (deg * Math.PI) / 180, at = (d: number, y: number): [number, number, number] => [Math.cos(t) * d, y, Math.sin(t) * d], end = H.palm + H.length, r = H.width / 2;
    cable([at(H.palm * 0.45, 0.42), at(H.palm + H.length * 0.25, 0.62), at(H.palm + H.length * 0.62, 0.42), at(end, 0.05)], [r * 0.9, r * 0.92, r * 0.75, 0.06], i % 2 ? PLUM : LINEN, i);
    // An iron ring at the knuckle.
    const k = at(H.palm + H.length * 0.3, 0.61);
    parts.push(finish(new THREE.TorusGeometry(r * 0.98, 0.07, 5, 12).rotateY(Math.PI / 2 - t).translate(k[0], k[1], k[2]), IRON, 30));
  });
  // The palm: cable wound flat, and the wrist going up and back.
  for (let i = 0; i < 3; i++) parts.push(finish(new THREE.TorusGeometry(H.palm * (0.3 + i * 0.28), 0.24, 6, 20).rotateX(Math.PI / 2).translate(0, 0.42 - i * 0.05, 0), i % 2 ? LINEN : PLUM, 36));
  cable([[-0.3, 0.45, 0], [-H.palm * 1.1, 1.0, 0], [-H.palm * 1.9, 2.4, 0]], [0.62, 0.42, 0.3], LINEN, 9);
  return merge(parts);
}

/** A child's chair, 0.8 m tall, and the crown on its seat. */
function chair(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [], wood = (g: THREE.BufferGeometry) => p.push(finish(g, WOOD, 30));
  wood(new THREE.BoxGeometry(0.86, 0.09, 0.8).translate(0, 0.62, 0));
  for (const x of [-1, 1]) for (const z of [-1, 1]) wood(new THREE.CylinderGeometry(0.05, 0.04, z < 0 ? 1.55 : 0.62, 6).translate(x * 0.36, z < 0 ? 0.775 : 0.31, z * 0.33));
  for (const y of [0.95, 1.2, 1.46]) wood(new THREE.BoxGeometry(0.74, 0.12, 0.05).translate(0, y, -0.33));
  for (const x of [-1, 1]) wood(new THREE.CylinderGeometry(0.03, 0.03, 0.66, 5).rotateX(Math.PI / 2).translate(x * 0.36, 0.25, 0));
  p.push(finish(new THREE.TorusGeometry(0.24, 0.05, 6, 16).rotateX(Math.PI / 2).translate(0.03, 0.72, 0.03), IRON, 30));
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; p.push(finish(new THREE.ConeGeometry(0.035, 0.2 + 0.07 * (i % 3), 4).translate(0.03 + Math.cos(a) * 0.25, 0.84, 0.03 + Math.sin(a) * 0.25), 0xd8ccc0, 30)); }
  return merge(p);
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g)), out = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3]] as const) {
    const all = new Float32Array(flat.reduce((n, g) => n + g.getAttribute(name).count * size, 0));
    let at = 0;
    for (const g of flat) { all.set(g.getAttribute(name).array as Float32Array, at); at += g.getAttribute(name).count * size; }
    out.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  for (const g of new Set([...parts, ...flat])) g.dispose();
  return out;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), V = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();
type Order = SimEvents['order'];

export class SovereignStage implements BossStage {
  readonly group = new THREE.Group();
  private readonly needles: THREE.InstancedMesh;
  private readonly knots: THREE.InstancedMesh;
  private readonly hand: THREE.Mesh;
  private readonly chair: THREE.Mesh;
  private readonly warmth: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private order: Order | null = null;
  /** Seconds since it was given, and since it was carried out or withdrawn (-1 before). */
  private given = 0;
  private struck = -1;
  private carried = false;
  private readonly fist = { t: 9, whole: 1, left: -1, x: 0, y: 0, angle: 0 };
  private end = -1;
  private clock = 0;
  private readonly subs: Array<() => void> = [];

  constructor(private readonly tools: StageTools) {
    const { events } = tools.world, painted = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    this.needles = new THREE.InstancedMesh(needle(), new THREE.MeshBasicMaterial({ color: 0xffffff }), NEEDLES.cap);
    this.needles.setColorAt(0, IDLE);
    this.needles.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.knots = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.17, 0), new THREE.MeshBasicMaterial({ color: LIVE }), S.throne.backMost);
    for (const m of [this.needles, this.knots]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
    this.hand = new THREE.Mesh(hand(), painted());
    this.chair = new THREE.Mesh(chair(), painted());
    this.hand.castShadow = this.chair.castShadow = true;
    // Lamplight on the floor: strongest under the chair, gone before the walls.
    const disc = new THREE.CircleGeometry(HOME.reach, 40).rotateX(-Math.PI / 2), at = disc.getAttribute('position'), c = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) c.set(i ? [0, 0, 0] : [1, 0.62, 0.28], i * 3);
    disc.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.warmth = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.hand.visible = this.chair.visible = this.warmth.visible = false;
    this.group.add(this.needles, this.knots, this.hand, this.chair, this.warmth);
    this.subs.push(
      events.on('order', (e) => {
        if (e.state === 'given') { this.order = { ...e }; this.given = 0; this.struck = -1; return; }
        this.struck = 0;
        this.carried = e.state === 'carried';
      }),
      events.on('grasp', (e) => {
        if (e.state === 'comes') Object.assign(this.fist, { t: 0, whole: e.seconds, left: -1, x: e.x, y: e.y, angle: e.angle });
        else if (e.state === 'closes') { this.fist.left = 0; tools.particles.burst(e.x, e.y, 0.3, LINEN, { count: 30, speed: 5, life: 0.5, size: 0.2, drag: 4, up: 1.5 }, 1); }
        else this.fist.t = 9;
      }),
      events.on('wear', (e) => { if (e.state !== 'tug') tools.particles.burst(e.x, e.y, 1.2, LINEN, { count: 18, speed: 3.2, life: 0.5, size: 0.14, drag: 3, up: 1 }, 1.1); }),
      events.on('kill', (e) => {
        if (e.enemyId !== ID) return;
        const room = tools.world.floor.rooms[tools.world.floor.bossRoom];
        this.end = 0;
        this.order = null;
        this.fist.t = 9;
        this.chair.position.set(room.cx + 0.5 - HOME.back, 0, room.cy + 0.5 - HOME.back);
        this.chair.rotation.y = Math.PI / 4;
        this.warmth.position.set(this.chair.position.x, 0.07, this.chair.position.z);
      }),
    );
  }

  update(dt: number, world: World): void {
    this.clock += dt;
    this.stand(dt, world);
    this.reach(dt);
    this.swallowed(world);
    this.home(dt);
  }

  /** The floor's threads: they stir and lean in while the word hangs in the air, and stand up as it is carried out. */
  private stand(dt: number, world: World): void {
    const o = this.order, N = NEEDLES;
    this.needles.count = 0;
    if (!o) return;
    this.given += dt;
    if (this.struck >= 0) this.struck += dt;
    const old = this.struck, gone = this.carried ? N.rise + N.stand + N.sink : 0.3;
    if (old >= gone) { this.order = null; return; }
    const wind = ease(this.given / Math.max(0.01, o.seconds));
    let tall = 0.08 + (N.low - 0.08) * wind;
    if (old >= 0) tall = !this.carried ? tall * (1 - old / gone) : old < N.rise ? N.low + (N.high - N.low) * (old / N.rise) : N.high * (1 - ease((old - N.rise - N.stand) / N.sink));
    const [x0, y0, x1, y1] = o.within, hot = old >= 0 && this.carried;
    let n = 0;
    for (let ty = Math.ceil(y0); ty < y1; ty++) for (let tx = Math.ceil(x0); tx < x1 && n < N.cap; tx++) {
      if (world.map.get(tx, ty) !== Tile.Floor) continue;
      const k = hash(tx, ty), x = tx + 0.2 + 0.6 * k, y = ty + 0.2 + 0.6 * hash(ty, tx), d = Math.hypot(x - o.x, y - o.y);
      // None stands in the clear place, nor on its line.
      if (o.word === 'go' ? d > o.radius - 0.15 : d < o.radius + 0.15) continue;
      const shake = old < 0 ? 0.25 * wind * Math.sin(this.clock * (18 + 14 * k) + k * 40) : 0;
      M.compose(P.set(x, 0, y), Q.setFromEuler(E.set(0.35 * (k - 0.5) + shake, k * 6.28, 0.35 * (0.5 - k) + shake)), V.set(1.25, tall * (0.75 + 0.5 * k), 1.25));
      this.needles.setMatrixAt(n, M);
      this.needles.setColorAt(n++, hot ? C.copy(HOT).lerp(IDLE, Math.min(1, old / gone)) : C.copy(IDLE).multiplyScalar(0.7 + 0.5 * k));
    }
    this.needles.count = n;
    if (n) this.needles.instanceMatrix.needsUpdate = this.needles.instanceColor!.needsUpdate = true;
  }

  private reach(dt: number): void {
    const f = this.fist, m = this.hand;
    m.visible = false;
    if (f.t > 8) return;
    f.t += dt;
    const until = f.whole - f.t;
    if (f.left >= 0) { f.left += dt; if (f.left > HAND.lie + HAND.leave) { f.t = 9; return; } }
    // Out of sight until it falls: its place is on the floor already.
    if (f.left < 0 && until > HAND.fall) return;
    const up = f.left < 0 ? (Math.max(0, until) / HAND.fall) ** 1.6 : ease((f.left - HAND.lie) / HAND.leave);
    m.visible = true;
    m.position.set(f.x, up * HAND.from, f.y);
    m.rotation.set(0, -f.angle, 0);
    m.scale.set(1, f.left >= 0 && f.left < 0.12 ? 0.8 + f.left * 1.7 : 1, 1);
  }

  /** What the reel has eaten hangs under the throne as knots, and shakes loose before it comes back. */
  private swallowed(world: World): void {
    const h = world.heart, n = Math.min(S.throne.backMost, Math.max(h.eaten, h.owed));
    this.knots.count = h.ownerId ? n : 0;
    if (!this.knots.count) return;
    const loose = h.owed ? 1 - h.backTimer / S.throne.backWarn : 0;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + this.clock * (0.4 + loose * 5), r = 0.35 + 0.06 * i + loose * 0.8;
      M.compose(P.set(h.x + Math.cos(a) * r, S.throne.height - 0.45 - 0.05 * i - loose * 1.1, h.y + Math.sin(a) * r), Q.setFromEuler(E.set(a, a * 0.7, 0)), V.setScalar(1 + 0.4 * loose));
      this.knots.setMatrixAt(i, M);
    }
    this.knots.instanceMatrix.needsUpdate = true;
  }

  /** "Warm. It was... one warm room." */
  private home(dt: number): void {
    if (this.end < 0) return;
    this.end += dt;
    const k = ease((this.end - HOME.wait) / HOME.down), lit = ease((this.end - HOME.lit) / HOME.glow);
    this.chair.visible = k > 0;
    this.chair.position.y = (1 - k) * 3;
    this.warmth.visible = lit > 0;
    this.warmth.material.color.setScalar(lit * HOME.light * (1 + 0.05 * Math.sin(this.clock * 5.1) + 0.04 * Math.sin(this.clock * 8.7)));
    if (lit > 0.4 && Math.random() < dt * 6) this.tools.particles.emit(this.chair.position.x + (Math.random() - 0.5) * 5, this.chair.position.z + (Math.random() - 0.5) * 5, 0.2, 0, 0, 0.35, 0xffc070, 2.4, 0.07, 0.02, 0, 0.5, 1.6);
  }

  prewarm(on: boolean): void {
    this.needles.count = this.knots.count = on ? 1 : 0;
    this.hand.visible = this.chair.visible = this.warmth.visible = on;
  }

  dispose(): void {
    for (const u of this.subs) u();
    this.needles.dispose();
    this.knots.dispose();
    disposeTree(this.group);
  }
}
