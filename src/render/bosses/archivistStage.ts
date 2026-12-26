import * as THREE from 'three';
import { BOSS_RULES } from '../../data/balance';
import type { Actor, PageTurn } from '../../sim/types';
import type { World } from '../../sim/world';
import { finish, strand } from '../creatures/anatomy';
import { paperHand } from '../creatures/ruinsBoss';
import { disposeTree } from '../dispose';
import { ISO } from '../isoCamera';
import { join } from '../sculpt';
import type { BossStage, StageTools } from './bossStage';

/**
 * The Archivist's library around the body (docs/enemy-boss-overhaul/ARQUIVISTA.md §4): three loose pages, one a school,
 * that fall when they are torn; the hand with the quill and the ink it leaves; the page as wide as the room; and at the
 * end one blank page, handed over.
 */
const ID = 'enemy.archivist', L = BOSS_RULES.archivist;
const CAMERA_YAW = THREE.MathUtils.degToRad(ISO.yawDeg), RIGHT = [Math.cos(CAMERA_YAW), -Math.sin(CAMERA_YAW)] as const, NEAR = [Math.sin(CAMERA_YAW), Math.cos(CAMERA_YAW)] as const;
const PARCHMENT = 0xe8dcc0;
/** Ink of each school, dark enough to read on parchment from across the room. */
const INK = [0xc23a10, 0x1166b8, 0x4632b4] as const;
/** Loose pages: the three schools first, then the ones that come home at the end. */
const LOOSE = { cap: 22, high: 4.85, apart: 1.35, size: 1.4, fall: 0.8, /** Its curl dips this far below its middle: a page on the floor lies this high. */ lie: 0.2 } as const;
/** The great page: how tall it stands (m) and how far its top leans the way it goes. */
const GREAT = { tall: 2.6, lean: 0.9, drop: 0.35 } as const;
/** Marks on the floor: a Storm line is gone at once, the ink of a correction dries slowly (s). */
const MARKS = { cap: 16, bolt: 0.32, ink: 1.5 } as const;
/** Seconds the last pages take to come home, and the blank one to reach the player. */
const END = { gather: 1.7, give: 2.6 } as const;

/** Writing: rows of signs in one of three hands (tongues, shards, forks); 3 is a page with nothing on it. */
const WRITING = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.7, 289.3))) * 43758.5453); }
float sign_(vec2 c, float hand) {
  if (hand < 0.5) return step(abs(c.x - 0.46 - 0.2 * c.y * sin(c.y * 6.0)), 0.36 * pow(1.0 - c.y, 0.75) * smoothstep(-0.05, 0.3, c.y)) * step(0.03, c.y);
  if (hand < 1.5) return step(abs(c.x - 0.5) * 1.5 + abs(c.y - 0.5), 0.46);
  return step(abs(c.x - 0.5 + (c.y > 0.5 ? 0.24 : -0.24) * (1.0 - 2.0 * abs(fract(c.y * 2.0) - 0.5))), 0.11) * step(0.06, c.y) * step(c.y, 0.94);
}
float writing(vec2 uv, vec2 cells, float hand) {
  vec2 g = uv * cells, id = floor(g), c = fract(g);
  c.y = clamp((c.y - 0.2) / 0.6, 0.0, 1.0);
  return sign_(c, hand) * step(0.24, hash(id)) * step(0.001, c.y) * step(c.y, 0.999);
}`;

const LOOSE_VERT = /* glsl */ `
attribute vec4 aInk;
attribute float aHand;
varying vec2 vUv; varying vec4 vInk; varying float vHand; varying float vShade;
void main() {
  vUv = uv; vInk = aInk; vHand = aHand;
  vec4 at = instanceMatrix * vec4(position, 1.0);
  vShade = 0.78 + 0.22 * normalize((instanceMatrix * vec4(normal, 0.0)).xyz).y;
  gl_Position = projectionMatrix * modelViewMatrix * at;
}`;
const LOOSE_FRAG = /* glsl */ `
varying vec2 vUv; varying vec4 vInk; varying float vHand; varying float vShade;
${WRITING}
void main() {
  float torn = 0.03 * hash(floor(vUv.xx * 14.0) + vHand);
  if (vUv.y < torn || vUv.y > 1.0 - torn * 0.6) discard;
  vec3 paper = vec3(0.62, 0.52, 0.36) * vShade * (0.92 + 0.12 * hash(floor(vUv * 20.0)));
  float ink = 0.0;
  if (vHand < 2.5) {
    vec2 big = (vUv - vec2(0.2, 0.3)) / vec2(0.6, 0.46);
    bool in_ = all(greaterThan(big, vec2(0.0))) && all(lessThan(big, vec2(1.0)));
    ink = in_ ? sign_(big, vHand) : (vUv.y < 0.26 || vUv.y > 0.8 ? 0.7 : 0.0) * writing(vUv, vec2(7.0, 12.0), vHand) * step(0.1, vUv.x) * step(vUv.x, 0.9);
  }
  float edge = step(min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)), 0.045);
  // While it is read (a > 1) its ink burns and the paper around it warms.
  float lit = max(0.0, vInk.a - 1.0), a = min(1.0, vInk.a);
  gl_FragColor = vec4(mix(paper * (1.0 - 0.45 * edge + 0.5 * lit), vInk.rgb * (1.0 + 2.2 * lit), max(ink, edge * 0.7) * a), 1.0);
}`;

const GREAT_VERT = /* glsl */ `
uniform float uBreadth; uniform float uRise; uniform float uDir; uniform float uAlongX; uniform float uTime;
varying vec2 vAt;
void main() {
  float h = position.y, x = position.x * uBreadth;
  vAt = vec2(x, h * ${GREAT.tall.toFixed(2)});
  float lean = (h * h * ${GREAT.lean.toFixed(2)} + 0.1 * h * sin(x * 1.3 + uTime * 3.0)) * uDir * uRise + (1.0 - uRise) * h * -uDir * 1.2;
  vec3 at = uAlongX > 0.5 ? vec3(lean, vAt.y * uRise, x) : vec3(x, vAt.y * uRise, lean);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
}`;
const GREAT_FRAG = /* glsl */ `
uniform vec3 uGaps; uniform float uCount; uniform float uAlpha; uniform float uTime;
varying vec2 vAt;
${WRITING}
void main() {
  float away = 1e3;
  for (int i = 0; i < 3; i++) if (float(i) < uCount) away = min(away, abs(vAt.x - uGaps[i]) - ${(L.page.gap / 2).toFixed(2)});
  // The tear is ragged, but never narrower at the foot than the hole the blow leaves.
  float rag = 0.16 * hash(vec2(floor(vAt.y * 7.0), floor(vAt.x * 0.3))) * smoothstep(0.1, 0.7, vAt.y);
  if (away < rag) discard;
  float ink = writing(vec2(vAt.x, vAt.y - 0.3) * 0.5, vec2(4.4, 5.6), mod(floor(vAt.x / 3.0), 3.0)) * step(0.42, vAt.y) * step(vAt.y, 2.35);
  vec3 c = mix(vec3(0.6, 0.5, 0.34) * (0.55 + 0.2 * vAt.y), vec3(0.05, 0.04, 0.09), ink * 0.85);
  float danger = max(1.0 - smoothstep(0.05, 0.3, vAt.y), 1.0 - smoothstep(0.0, 0.16, away - rag));
  c = mix(c, vec3(1.5, 0.28, 0.12), danger * 0.85);
  gl_FragColor = vec4(c, uAlpha * (0.46 + 0.45 * danger + 0.18 * ink));
}`;

const MARK_VERT = /* glsl */ `
attribute vec3 aMark;
varying vec2 vUv; varying vec3 vMark;
void main() { vUv = uv; vMark = aMark; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;
/** vMark: share of its life gone, 1 for ink and 0 for lightning, length in meters. */
const MARK_FRAG = /* glsl */ `
varying vec2 vUv; varying vec3 vMark;
${WRITING}
void main() {
  float x = vUv.x * vMark.z, y = abs(vUv.y - 0.5) * 2.0, k = vMark.x;
  if (vMark.y > 0.5) {
    float bristle = hash(vec2(floor(vUv.y * 22.0), 3.0)), run = hash(vec2(floor(vUv.y * 22.0), floor(x * 0.8)));
    float ends = smoothstep(0.0, 0.7 + bristle, x) * smoothstep(0.0, 0.4 + 1.6 * bristle, vMark.z - x);
    float a = step(y, 0.82 + 0.18 * bristle) * ends * (0.35 + 0.65 * step(k * 0.9, run)) * (1.0 - k);
    gl_FragColor = vec4(vec3(0.02, 0.018, 0.05), a * 0.85);
  } else {
    float fork = (abs(fract(x * 0.55) - 0.5) - 0.25) * 1.3 + (hash(vec2(floor(x * 1.1), floor(k * 3.0))) - 0.5) * 0.35;
    float d = abs((vUv.y - 0.5) * 2.0 - fork);
    float core = 1.0 - smoothstep(0.05, 0.16, d), halo = (1.0 - smoothstep(0.1, 0.8, d)) * 0.3;
    gl_FragColor = vec4(mix(vec3(0.3, 0.55, 1.1), vec3(1.3, 1.45, 1.6), core), (core + halo) * (1.0 - k));
  }
}`;

/**
 * This stage is on one floor of the run only. three.js tells a shader by the materials alive that use it, so these stay
 * alive between runs: made anew each visit, they would compile (and the pinned programs pile up) every time.
 */
const LOOSE_INK = new THREE.ShaderMaterial({ vertexShader: LOOSE_VERT, fragmentShader: LOOSE_FRAG, side: THREE.DoubleSide });
const GREAT_INK = new THREE.ShaderMaterial({
  vertexShader: GREAT_VERT, fragmentShader: GREAT_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uBreadth: { value: 22 }, uRise: { value: 1 }, uDir: { value: 1 }, uAlongX: { value: 1 }, uGaps: { value: new THREE.Vector3() }, uCount: { value: 0 }, uAlpha: { value: 1 }, uTime: { value: 0 } },
});
const MARK_INK = new THREE.ShaderMaterial({ vertexShader: MARK_VERT, fragmentShader: MARK_FRAG, transparent: true, depthWrite: false });
const KEPT: ReadonlySet<THREE.Material> = new Set([LOOSE_INK, GREAT_INK, MARK_INK]);

const leafShape = (): THREE.BufferGeometry => {
  const g = new THREE.PlaneGeometry(0.72, 0.96, 6, 6), at = g.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setZ(i, 0.12 * (at.getX(i) / 0.36) ** 2 - 0.08 * Math.sin((at.getY(i) / 0.96 + 0.5) * Math.PI));
  g.computeVertexNormals();
  return g;
};
const handShape = (quill: boolean): THREE.BufferGeometry => {
  const parts = paperHand(quill ? 'reach' : 'open', quill ? 71 : 74);
  if (quill) parts.push(finish(strand([[0.02, 0.62, 0.3], [0, 0.42, 0.16], [-0.04, 0.12, -0.12], [-0.1, -0.12, -0.42]], [0.006, 0.022, 0.03, 0.09], { sides: 4, rings: 8, flat: 0.3 }), 0xbfd8f0, 30));
  return join(parts);
};

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();
const ease = (t: number): number => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

interface Leaf { down: number; torn: boolean; x: number; y: number; lift: number }
interface Mark { x: number; y: number; angle: number; length: number; width: number; ink: boolean; t: number }

export class ArchivistStage implements BossStage {
  readonly group = new THREE.Group();
  private readonly loose: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly inks: THREE.InstancedBufferAttribute;
  private readonly hands_: THREE.InstancedBufferAttribute;
  readonly great: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly marks: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly markData: THREE.InstancedBufferAttribute;
  private readonly pen: THREE.Mesh;
  private readonly hands: THREE.InstancedMesh;
  private readonly leaves: Leaf[] = [0, 1, 2].map(() => ({ down: 0, torn: false, x: 0, y: 0, lift: 0 }));
  private readonly live: Mark[] = [];
  private boss: Actor | null = null;
  private reading = -1;
  private clock = 0;
  private falling = 0;
  private readonly end = { t: -1, x: 0, y: 0 };
  private readonly subs: Array<() => void> = [];

  constructor(private readonly tools: StageTools) {
    const { events } = tools.world;
    const leaf = leafShape();
    leaf.setAttribute('aInk', this.inks = new THREE.InstancedBufferAttribute(new Float32Array(LOOSE.cap * 4), 4));
    leaf.setAttribute('aHand', this.hands_ = new THREE.InstancedBufferAttribute(new Float32Array(LOOSE.cap), 1));
    this.loose = new THREE.InstancedMesh(leaf, LOOSE_INK, LOOSE.cap);
    const wide = new THREE.PlaneGeometry(1, 1, 66, 8);
    wide.translate(0.5, 0.5, 0);
    this.great = new THREE.Mesh(wide, GREAT_INK);
    const strip = new THREE.PlaneGeometry(1, 1);
    strip.rotateX(-Math.PI / 2);
    strip.translate(0.5, 0, 0);
    strip.setAttribute('aMark', this.markData = new THREE.InstancedBufferAttribute(new Float32Array(MARKS.cap * 3), 3));
    this.marks = new THREE.InstancedMesh(strip, MARK_INK, MARKS.cap);
    const paper = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    this.pen = new THREE.Mesh(handShape(true), paper);
    this.hands = new THREE.InstancedMesh(handShape(false), paper, 2);
    for (const m of [this.loose, this.marks, this.hands]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
    this.great.frustumCulled = false;
    this.great.visible = this.pen.visible = false;
    this.great.renderOrder = 6;
    this.marks.renderOrder = 4;
    this.group.add(this.loose, this.great, this.marks, this.pen, this.hands);
    this.subs.push(
      events.on('grimoire', (e) => {
        if (e.state === 'read' || e.state === 'note') this.reading = e.school;
        else if (e.state === 'cast' || e.state === 'noteCast') this.reading = -1;
        else if (e.state === 'interrupted') { this.reading = -1; this.tear(e.school, e.x, e.y); } else if (e.state === 'rewritten') for (const l of this.leaves) l.torn = false;
      }),
      events.on('lineStrike', (e) => {
        if (e.by !== ID) return;
        const ink = Math.abs(e.width - L.ruled.width) > 1e-6;
        if (this.live.length === MARKS.cap) this.live.shift();
        this.live.push({ x: e.x, y: e.y, angle: e.angle, length: e.length, width: e.width, ink, t: 0 });
        const step = ink ? 0.7 : 1.7;
        for (let d = 0.4; d < e.length; d += step) tools.particles.burst(e.x + Math.cos(e.angle) * d, e.y + Math.sin(e.angle) * d, 0.2, ink ? 0x14122a : 0xcfe6ff, { count: 2, speed: 2.4, life: 0.35, size: ink ? 0.2 : 0.12, gravity: 7, up: 2.2 }, ink ? 1 : 2);
      }),
      events.on('kill', (e) => { if (e.enemyId === ID) { Object.assign(this.end, { t: 0, x: e.x, y: e.y }); this.reading = -1; } }),
    );
  }

  private tear(school: number, x: number, y: number): void {
    const l = this.leaves[school], side = (school - 1) * 1.5;
    l.torn = true;
    l.x = x + RIGHT[0] * side + NEAR[0] * 2.1;
    l.y = y + RIGHT[1] * side + NEAR[1] * 2.1;
  }

  private leaf(i: number, x: number, high: number, y: number, pitch: number, yaw: number, roll: number, size: number, hand: number, color: number, ink: number): void {
    M.compose(P.set(x, high, y), Q.setFromEuler(E.set(pitch, yaw, roll, 'YXZ')), S.setScalar(size));
    this.loose.setMatrixAt(i, M);
    C.setHex(color);
    this.inks.setXYZW(i, C.r, C.g, C.b, ink);
    this.hands_.setX(i, hand);
  }

  update(dt: number, world: World): void {
    this.clock += dt;
    if (!this.boss?.alive || this.boss.def?.id !== ID) this.boss = world.actors.find((a) => a.alive && a.def?.id === ID) ?? null;
    const a = this.boss;
    this.loose.count = a ? this.floatPages(dt, a) : this.comeHome(dt, world);
    if (this.loose.count) this.loose.instanceMatrix.needsUpdate = this.inks.needsUpdate = this.hands_.needsUpdate = true;
    this.hands.count = 0;
    this.turn(dt, a);
    this.write(dt, a);
    if (this.hands.count) this.hands.instanceMatrix.needsUpdate = true;
  }

  private floatPages(dt: number, a: Actor): number {
    for (let i = 0; i < 3; i++) {
      const l = this.leaves[i];
      l.down = Math.min(1, Math.max(0, l.down + (l.torn ? dt : -dt) / LOOSE.fall));
      l.lift += ((this.reading === i ? 1 : 0) - l.lift) * Math.min(1, dt * 9);
      const side = (i - 1) * LOOSE.apart, bob = Math.sin(this.clock * 1.3 + i * 2.1) * 0.08, k = ease(l.down), sway = Math.sin(k * Math.PI * 2) * 0.35 * (1 - k);
      const x = a.x + RIGHT[0] * side + NEAR[0] * l.lift * 0.8, y = a.y + RIGHT[1] * side + NEAR[1] * l.lift * 0.8;
      this.leaf(i, x + (l.x - x) * k + RIGHT[0] * sway, (LOOSE.high + bob - l.lift * 0.15) * (1 - k) + LOOSE.lie, y + (l.y - y) * k + RIGHT[1] * sway,
        -0.35 - (Math.PI / 2 - 0.35) * k, CAMERA_YAW + (i - 1) * 0.12 * (1 - k) + k * (i * 1.4 - 1), (i - 1) * -0.08 + sway * 0.6, LOOSE.size + l.lift * 0.7, i, INK[i], (1 - 0.8 * k) * (1 + 1.4 * l.lift));
    }
    return 3;
  }

  /** The pages come home, the book shuts, and one with nothing on it goes to the player. */
  private comeHome(dt: number, world: World): number {
    const e = this.end;
    if (e.t < 0) return 0;
    const before = e.t;
    e.t += dt;
    if (e.t < END.gather) {
      const n = LOOSE.cap - 1;
      for (let i = 0; i < n; i++) {
        const k = ease((e.t - (i / n) * 0.5) / (END.gather - 0.5)), ang = i * 2.4 + k * 5, r = (1.4 + (i % 5) * 0.55) * (1 - k);
        this.leaf(i, e.x + Math.cos(ang) * r, 1.1 + (1 - k) * (0.4 + (i % 4) * 0.7), e.y + Math.sin(ang) * r, 0.6 * (1 - k) - 1.3 * k, ang, 0.7 * (1 - k), (0.9 - 0.45 * k) * Math.min(1, e.t * 5), i % 3, INK[i % 3], 1);
      }
      return n;
    }
    if (before < END.gather) {
      this.tools.particles.burst(e.x, e.y, 1.1, PARCHMENT, { count: 22, speed: 2.4, life: 0.8, size: 0.16, drag: 2, up: 1 }, 1);
      this.tools.trauma(0.25);
    }
    const k = Math.min(1, (e.t - END.gather) / END.give), g = ease(k), p = world.player, sway = Math.sin(k * 9) * (1 - k);
    const x = e.x + (p.x + NEAR[0] * 0.9 - e.x) * g + RIGHT[0] * sway * 0.7, y = e.y + (p.y + NEAR[1] * 0.9 - e.y) * g + RIGHT[1] * sway * 0.7;
    this.leaf(0, x, LOOSE.lie + (1 - g) * 1.2 + Math.sin(k * Math.PI) * 1.5, y, -0.5 - 1.07 * g, CAMERA_YAW, sway * 0.5, 1 - Math.max(0, e.t - END.gather - END.give - 2.5), 3, 0xffffff, 0);
    if (e.t > END.gather + END.give + 3.4) e.t = -1;
    return 1;
  }

  /** The great page, drawn from the numbers it strikes with; two hands hold it by the top. */
  private turn(dt: number, a: Actor | null): void {
    const page = a?.rule?.page ?? null, u = this.great.material.uniforms;
    u.uTime.value = this.clock;
    if (page) {
      this.falling = GREAT.drop;
      this.place(page);
      const rise = page.warn > 0 ? ease(1 - page.warn / page.warning) : 1, along = page.axis === 'x';
      u.uRise.value = 0.06 + 0.94 * rise;
      u.uAlpha.value = 0.25 + 0.75 * rise;
      for (const [i, share] of [0.27, 0.73].entries()) {
        let at = share * page.breadth;
        for (const g of page.gaps) if (Math.abs(page.across + at - g) < L.page.gap / 2 + 0.4) at = g - page.across + (share < 0.5 ? 1 : -1) * (L.page.gap / 2 + 0.6);
        // They hang over its top edge on the side the camera sees, fingers down the paper.
        const lean = page.pos + page.dir * GREAT.lean * 0.8 * rise + 0.22, high = GREAT.tall * rise + 0.35;
        M.compose(P.set(along ? lean : page.across + at, high, along ? page.across + at : lean), Q.setFromEuler(E.set(Math.PI - page.dir * 0.5, along ? Math.PI / 2 : 0, 0, 'YXZ')), S.setScalar(2.8));
        this.hands.setMatrixAt(i, M);
      }
      this.hands.count = 2;
    } else if (this.falling > 0) {
      this.falling -= dt;
      u.uRise.value = Math.max(0.02, this.falling / GREAT.drop);
      u.uAlpha.value = Math.max(0, this.falling / GREAT.drop);
    }
    this.great.visible = page !== null || this.falling > 0;
  }

  private place(page: PageTurn): void {
    const u = this.great.material.uniforms, along = page.axis === 'x', gaps = u.uGaps.value as THREE.Vector3;
    this.great.position.set(along ? page.pos : page.across, 0.02, along ? page.across : page.pos);
    u.uBreadth.value = page.breadth;
    u.uDir.value = page.dir;
    u.uAlongX.value = along ? 1 : 0;
    u.uCount.value = page.gaps.length;
    for (let i = 0; i < page.gaps.length; i++) gaps.setComponent(i, page.gaps[i] - page.across);
  }

  /** Marks on the floor, the quill that makes them and the two hands of the push. */
  private write(dt: number, a: Actor | null): void {
    for (let i = this.live.length - 1; i >= 0; i--) if ((this.live[i].t += dt) >= (this.live[i].ink ? MARKS.ink : MARKS.bolt)) this.live.splice(i, 1);
    for (const [i, m] of this.live.entries()) {
      M.compose(P.set(m.x, m.ink ? 0.035 : 0.09, m.y), Q.setFromEuler(E.set(0, -m.angle, 0)), S.set(m.length, 1, m.width));
      this.marks.setMatrixAt(i, M);
      this.markData.setXYZ(i, m.t / (m.ink ? MARKS.ink : MARKS.bolt), m.ink ? 1 : 0, m.length);
    }
    this.marks.count = this.live.length;
    if (this.live.length) this.marks.instanceMatrix.needsUpdate = this.markData.needsUpdate = true;
    const ai = a?.ai, atk = ai?.attack, winding = ai?.state === 'windup', kind = atk?.kind;
    this.pen.visible = kind === 'correction' && (winding || ai!.state === 'active');
    if (this.pen.visible) {
      // It waits over the start of the stroke, shaking a little, and is at the end of it when the blow lands.
      const l = a!.rule!.line, ready = winding ? 1 - ai!.timer / atk!.telegraph : 1, go = winding ? 0 : ease(1.6 * (1 - ai!.timer / atk!.active));
      const d = l.length * go;
      this.pen.position.set(l.x + Math.cos(l.angle) * d, 0.5 + 1.5 * (1 - ease(ready * 2.5)) + 0.35 * (winding ? 1 : 0), l.y + Math.sin(l.angle) * d);
      this.pen.rotation.set(2.2, Math.PI / 2 - l.angle, 0.25 * Math.sin(this.clock * 21) * (winding ? ready * 0.35 : 0), 'YXZ');
      this.pen.scale.setScalar(4.2 * Math.min(1, ready * 5));
    }
    if (kind === 'swipe' && (winding || ai!.state === 'active' || (ai!.state === 'recover' && ai!.timer > atk!.recovery - 0.25))) {
      // Two open hands drawn back beside the body, then pushed out across the whole cone.
      const out = winding ? 0 : ai!.state === 'active' ? 1 - ai!.timer / atk!.active : 1, ready = winding ? ease((1 - ai!.timer / atk!.telegraph) * 3) : 1, half = (atk!.arcDeg * Math.PI) / 360;
      for (const s of [-1, 1]) {
        const ang = Math.atan2(ai!.dirY, ai!.dirX) + s * half * (0.86 - 0.5 * ease(out)), r = a!.radius + 0.2 + (atk!.radius - a!.radius - 0.7) * ease(out);
        M.compose(P.set(a!.x + Math.cos(ang) * r, 1 - 0.25 * out, a!.y + Math.sin(ang) * r), Q.setFromEuler(E.set(0.25, Math.PI / 2 - ang + Math.PI, 0, 'YXZ')), S.setScalar(3.1).multiplyScalar(ready * (ai!.state === 'recover' ? Math.max(0.05, (ai!.timer - atk!.recovery + 0.25) / 0.25) : 1)));
        this.hands.setMatrixAt(s < 0 ? 0 : 1, M);
      }
      this.hands.count = 2;
    }
  }

  prewarm(on: boolean): void {
    this.loose.count = this.marks.count = this.hands.count = on ? 1 : 0;
    this.great.visible = this.pen.visible = on;
  }

  dispose(): void {
    for (const u of this.subs) u();
    for (const m of [this.loose, this.marks, this.hands]) m.dispose();
    disposeTree(this.group, KEPT);
  }
}
