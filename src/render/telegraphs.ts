import * as THREE from 'three';
import type { TelegraphShape } from '../sim/types';
import type { World } from '../sim/world';
import { shelteredReach } from '../sim/motion';
import { disposeTree } from './dispose';

/**
 * Ground telegraph decals. The outline appears instantly at full size; the inner fill grows to the
 * edge exactly when the attack lands (driven by the attack's data duration, not by the effect).
 * Shapes match the hit tests in enemyAI (same radius/arc/width data). A colorblind-safe mode swaps
 * to a high-contrast yellow-white palette with stripes. Support casts (shape.support) are pale green.
 */
const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAG = /* glsl */ `
varying vec2 vUv;
uniform vec3 uColor;
uniform float uProgress;
uniform float uKind;
uniform float uArc;
uniform float uAlpha;
uniform float uLanded;        // 1 once the blow has landed: the inside gives way to the blow, only the outline lingers
uniform float uStripes;
uniform float uTime;
uniform float uSoft;
uniform float uBand;             // a ring's inner edge, share of the radius
uniform float uRim;               // a line's rim, share of its half width
uniform float uGlow;             // a ring around the caster's feet is dimmer: its bloom hid the body it stands under
uniform float uInside;           // how strong the inside is drawn
uniform float uGapCount;         // a ring broken where the wave it announces will open: evenly spaced, the first at uGap
uniform float uGap;
uniform float uGapHalf;
uniform float uSheltered;
uniform vec4 uWithin;             // the room a beyond shape stops at, in the shape's own frame
uniform float uSweep;             // 1 or -1: a beam will run across the cone this way; 0: it lands all at once
uniform vec4 uReach[16];      // 64 directions, 4 to a vector: how far the attack gets before a wall (share of the radius)
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p);
  float inside; float edge; float fill;
  if (uKind < 0.5) {            // circle
    inside = step(d, 1.0);
    edge = smoothstep(0.86, 0.94, d) * inside;
    fill = step(d, uProgress);
  } else if (uKind < 1.5) {     // cone, +x forward
    float a = abs(atan(p.y, p.x));
    inside = step(d, 1.0) * step(a, uArc);
    edge = max(smoothstep(0.88, 0.96, d), smoothstep(uArc - 0.06, uArc, a)) * inside;
    fill = step(d, uProgress);
    if (uSweep != 0.0) {
      // Fills from the edge the blow starts at, with chevrons running the way it will turn.
      float k = (atan(-p.y, p.x) * uSweep + uArc) / (2.0 * uArc);
      fill = step(k, uProgress);
      float run = fract(k * uArc * 2.6 + abs(d - 0.62) * 1.5 - uTime * 0.9);
      fill = max(fill * 0.7, step(run, 0.2) * step(0.3, d) * step(d, 0.92) * 1.5);
      edge = max(edge, (1.0 - smoothstep(0.0, 0.035, k)) * inside);
    }
  } else if (uKind < 2.5) {     // line, grows from origin (-x) forward
    inside = step(abs(p.y), 1.0) * step(abs(p.x), 1.0);
    edge = max(smoothstep(1.0 - uRim, 1.0 - uRim * 0.36, abs(p.y)), smoothstep(0.94, 0.99, abs(p.x))) * inside;
    fill = step((p.x + 1.0) * 0.5, uProgress);
  } else if (uKind > 3.5) {     // beyond: all of the room but this circle; it closes in from the walls to the circle's edge
    inside = step(uBand, d) * step(uWithin.x, p.x) * step(uWithin.y, -p.y) * step(p.x, uWithin.z) * step(-p.y, uWithin.w);
    edge = (1.0 - smoothstep(0.004, 0.011, d - uBand)) * inside;
    // From the room's farthest corner, so the light moves as soon as the warning starts.
    fill = step(mix(length(max(abs(uWithin.xy), abs(uWithin.zw))), uBand, uProgress), d);
  } else {                      // ring: angular sweep around the actor (support rings are a thin band)
    inside = step(uBand, d) * step(d, 1.0);
    if (uGapCount > 0.5) {
      float g = abs(mod((atan(-p.y, p.x) - uGap) * uGapCount + 3.14159265, 6.2831853) - 3.14159265);
      inside *= step(uGapHalf * uGapCount, g);
    }
    float ang = (atan(p.y, p.x) + 3.14159265) / 6.2831853;
    edge = inside;
    fill = step(ang, uProgress);
  }
  if (uSheltered > 0.5) {
    int i = int(floor(atan(-p.y, p.x) / 6.2831853 * 64.0 + 64.5)) % 64;
    inside *= step(d, uReach[i / 4][i % 4]);
  }
  if (inside < 0.5) discard;
  float stripes = uStripes > 0.5 ? step(0.5, fract((p.x + p.y) * 4.0 - uTime * 2.0)) * 0.5 + 0.5 : 1.0;
  // Never over 1: in the HDR buffer the rest would be taken off what lies below (a blue ring under it turned magenta).
  float a = min(1.0, edge * 0.95 + (fill * 0.42 * stripes + 0.1) * uInside * (1.0 - uLanded)) * uAlpha * (uSoft > 0.5 ? 0.55 : 1.0);
  // The fill does not add to the outline: where both met, its bloom whited out whoever stood there as the blow landed.
  gl_FragColor = vec4(uColor * uGlow * (0.6 + edge * 0.8 + fill * 0.5 * uInside * (1.0 - edge)), a);
}`;

/** Threat telegraphs: hot red (colorblind: yellow-white with stripes). */
const THREAT = new THREE.Color(1.5, 0.28, 0.12);
const THREAT_CB = new THREE.Color(1.6, 1.5, 0.9);
/**
 * Support casts (a Lantern Stag's Mend: no damage, interruptible): pale green, a thin translucent band (uSoft),
 * kept below the threat red's luminance (green weighs ~3.4× red in luminance: an HDR green ring of the threat's
 * width bloomed over the whole room in the first C8 capture), so threats stay on top of the hierarchy. In colorblind
 * mode a cool blue without stripes (every threat there is striped): hue, width and pattern all differ.
 */
const SUPPORT = new THREE.Color(0.3, 0.55, 0.35);
const SUPPORT_CB = new THREE.Color(0.35, 0.6, 0.95);

/**
 * Where a ring's band begins, as a share of its radius. A small ring (around a foe's feet) is 22 % of its radius wide;
 * a large one keeps the width in meters: at 5 m a share would be over a meter of HDR light, and its bloom whited out
 * the room for the whole warning (KZS-091).
 */
export const RING_BAND = { share: 0.22, meters: 0.35, support: 0.05 } as const;
export const ringInner = (radius: number, support: boolean): number =>
  1 - (support ? RING_BAND.support : Math.min(RING_BAND.share, RING_BAND.meters / Math.max(0.01, radius)));

/** The inside of a warning that covers much of the room, against that of any other: at full strength it washed the whole screen. */
const WIDE_INSIDE = 0.42;

/**
 * Brightness of a ring no wider than a caster's feet (CV-11). Such a ring marks no ground, it says "this one is about to":
 * at full strength its bloom whited out the caster, and with it the pose that tells which blow is coming.
 */
export const FEET_RING = { radius: 2.2, glow: 0.45 } as const;
export const ringGlow = (s: Pick<TelegraphShape, 'kind' | 'radius' | 'actorId' | 'hold'>): number =>
  s.kind === 'ring' && s.actorId && !s.hold && s.radius <= FEET_RING.radius ? FEET_RING.glow : 1;

/** Seconds the outline lingers after the blow. */
const LINGER = 0.1;

/** Beyond: how far the drawn square reaches from the circle's middle (m), more than any boss room is wide. */
const FAR = 24;

/** Lady Hemora's guard: cold white, the one mark on her that does not say "move" but "hold". */
const HOLD = new THREE.Color(0.36, 0.42, 0.56);

/** Directions sampled around a sheltered shape (the shader's 16 vectors of 4). */
const REACH_DIRS = 64;
/** The shape follows its attacker: its reach is traced again once that has moved this far (m). */
const REACH_MOVED = 0.15;
const TRACED = new Float32Array(REACH_DIRS);

interface Live {
  id: number;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  shape: TelegraphShape;
  elapsed: number;
  flash: number;
  /** Where the reach was last traced (NaN before the first time). */
  tracedX: number;
  tracedY: number;
}

export class TelegraphView {
  readonly group = new THREE.Group();
  private readonly pool: Array<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>> = [];
  private readonly live: Live[] = [];
  private time = 0;
  colorblind = false;

  private take(): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
    const free = this.pool.find((m) => !m.visible);
    if (free) { free.visible = true; return free; }
    const geo = new THREE.PlaneGeometry(2, 2);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.NormalBlending,
      uniforms: { uColor: { value: new THREE.Color() }, uProgress: { value: 0 }, uKind: { value: 0 }, uArc: { value: 1 }, uAlpha: { value: 1 }, uLanded: { value: 0 }, uStripes: { value: 0 }, uTime: { value: 0 }, uSoft: { value: 0 }, uSweep: { value: 0 }, uBand: { value: 0.78 }, uInside: { value: 1 }, uGlow: { value: 1 }, uRim: { value: 0.22 }, uGapCount: { value: 0 }, uGap: { value: 0 }, uGapHalf: { value: 0 }, uSheltered: { value: 0 }, uWithin: { value: new THREE.Vector4() }, uReach: { value: new Float32Array(REACH_DIRS).fill(1) } },
    });
    const mesh = new THREE.Mesh(geo, mat);
    // Telegraphs draw after every player effect (particles 10, transients 0): a spell never covers a threat (§8).
    mesh.renderOrder = 20;
    this.pool.push(mesh);
    this.group.add(mesh);
    return mesh;
  }

  /** Makes one pooled decal visible so a scene compile covers the telegraph shader (shader prewarm). */
  beginPrewarm(): void {
    this.take();
  }

  endPrewarm(): void {
    for (const m of this.pool) if (!this.live.some((l) => l.mesh === m)) m.visible = false;
  }

  add(shape: TelegraphShape): void {
    const mesh = this.take();
    const u = mesh.material.uniforms;
    const kind = shape.kind === 'circle' ? 0 : shape.kind === 'cone' ? 1 : shape.kind === 'line' ? 2 : shape.kind === 'beyond' ? 4 : 3;
    u.uKind.value = kind;
    u.uArc.value = ((shape.arcDeg || 360) * Math.PI) / 360;
    u.uProgress.value = 0;
    u.uAlpha.value = 1;
    u.uLanded.value = 0;
    const support = shape.support === true;
    u.uStripes.value = this.colorblind && !support && !shape.hold ? 1 : 0;
    u.uSoft.value = support ? 1 : 0;
    u.uBand.value = shape.kind === 'beyond' ? shape.radius / FAR : shape.hold ? 0.94 : ringInner(shape.radius, support);
    if (shape.within) (u.uWithin.value as THREE.Vector4).set(shape.within[0] - shape.x, shape.within[1] - shape.y, shape.within[2] - shape.x, shape.within[3] - shape.y).divideScalar(FAR);
    u.uSheltered.value = shape.sheltered ? 1 : 0;
    u.uSweep.value = shape.sweep ?? 0;
    u.uGlow.value = ringGlow(shape);
    u.uInside.value = shape.wide ? WIDE_INSIDE : 1;
    // A very wide strip keeps a rim in meters, or its light would wash out whoever stands by it.
    u.uRim.value = Math.min(0.22, 0.44 / Math.max(0.01, shape.width));
    u.uGapCount.value = shape.gaps?.length ?? 0;
    if (shape.gaps?.length) { u.uGap.value = shape.gaps[0] - shape.angle; u.uGapHalf.value = shape.gapHalf ?? 0; }
    (u.uColor.value as THREE.Color).copy(shape.hold ? HOLD : support ? (this.colorblind ? SUPPORT_CB : SUPPORT) : this.colorblind ? THREAT_CB : THREAT);
    this.live.push({ id: shape.id, mesh, shape: { ...shape }, elapsed: 0, flash: 0, tracedX: NaN, tracedY: NaN });
    this.place(this.live[this.live.length - 1], shape.x, shape.y);
  }

  cancel(id: number): void {
    const i = this.live.findIndex((l) => l.id === id);
    if (i < 0) return;
    this.live[i].mesh.visible = false;
    this.live.splice(i, 1);
  }

  private place(l: Live, x: number, y: number): void {
    const s = l.shape;
    const m = l.mesh;
    m.rotation.set(0, -s.angle, 0);
    if (s.kind === 'line') {
      const len = s.radius;
      m.position.set(x + Math.cos(s.angle) * len * 0.5, 0.045, y + Math.sin(s.angle) * len * 0.5);
      m.scale.set(len / 2, 1, s.width / 2);
    } else {
      m.position.set(x, 0.045 + (s.kind === 'ring' ? 0.01 : 0), y);
      m.scale.set(s.kind === 'beyond' ? FAR : s.radius, 1, s.kind === 'beyond' ? FAR : s.radius);
    }
  }

  /** Cuts the shape where walls shelter: the same rays as the hit test, turned into the shape's own frame. */
  private trace(l: Live, world: World, x: number, y: number): void {
    if (Math.hypot(x - l.tracedX, y - l.tracedY) < REACH_MOVED) return;
    l.tracedX = x;
    l.tracedY = y;
    shelteredReach(world.map, x, y, l.shape.radius, TRACED, l.shape.angle);
    (l.mesh.material.uniforms.uReach.value as Float32Array).set(TRACED);
  }

  update(dt: number, world: World): void {
    this.time += dt;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const l = this.live[i];
      const u = l.mesh.material.uniforms;
      u.uTime.value = this.time;
      if (l.flash > 0) {
        l.flash -= dt;
        u.uAlpha.value = Math.max(0, l.flash / LINGER) * 0.7;
        if (l.flash <= 0) { l.mesh.visible = false; this.live.splice(i, 1); }
        continue;
      }
      l.elapsed += dt;
      const t = Math.min(1, l.elapsed / Math.max(0.01, l.shape.duration));
      u.uProgress.value = l.shape.falling ? 1 : t;
      if (l.shape.actorId) {
        const a = world.actorById(l.shape.actorId);
        if (a) this.place(l, a.x, a.y);
        if (a && l.shape.sheltered) this.trace(l, world, a.x, a.y);
      } else if (l.shape.sheltered) this.trace(l, world, l.shape.x, l.shape.y);
      if (t >= 1) { l.flash = LINGER; u.uLanded.value = 1; }
    }
  }

  clear(): void {
    for (const l of this.live) l.mesh.visible = false;
    this.live.length = 0;
  }

  /** End of the floor (KZS-032): each pooled decal owns its plane and its shader material. */
  dispose(): void {
    this.clear();
    disposeTree(this.group);
    this.pool.length = 0;
  }
}
