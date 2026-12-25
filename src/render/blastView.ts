import * as THREE from 'three';
import { hdrFor } from '../data/artDirection';
import { BLAST, BLAST_VFX, type BlastVfx } from '../data/blastVfx';
import { ELEMENTS, type ElementId } from '../data/elements';
import { shelteredReach } from '../sim/motion';
import type { World } from '../sim/world';
import { disposeTree } from './dispose';
import { SHAPE, type ParticleSystem } from './particles';

/**
 * The player's explosions (docs/combat-overhaul/COMBAT_ART_DIRECTION.md). Two meshes per blast: the floor (torn front, then
 * the mark it leaves) and the crown (threads or tongues of fire that stand up behind the front). Both write premultiplied
 * color, so a shape can darken what is behind it before it glows. The front ends where the damage ends: at the radius the
 * simulation used, or at the wall that stopped it. Pooled; nothing is allocated per blast after the pool has grown.
 */
const REACH_DIRS = 64;
const SEGMENTS = 72;
const ROWS = 6;
/** The floor sheet reaches a little past the radius, for the dust the front pushes. */
const SHEET = 1.12;

/** The front's place (share of the radius) after `t` seconds: most of the way at once, the rest slowly. */
export function frontAt(t: number, front: number): number {
  const k = Math.min(1, Math.max(0, t / front));
  return 0.22 + 0.78 * (1 - (1 - k) ** 3);
}

/** The crown's height, 0 to 1: up within a tenth of its life, then sinking as it is torn. */
export function crownAt(t: number, life: number): number {
  const k = t / life;
  if (k <= 0 || k >= 1) return k <= 0 ? 0.35 : 0;
  return k < 0.16 ? 0.35 + 0.65 * Math.sin((k / 0.16) * (Math.PI / 2)) : 1 - 0.45 * ((k - 0.16) / 0.84) ** 1.6;
}

const COMMON = /* glsl */ `
uniform float uFront;
uniform float uSeed;
uniform float uTime;
uniform vec4 uReach[16];      // 64 directions, 4 to a vector: how far the blast gets before a wall (share of the radius)
float hash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float noise( vec3 x ) {
  vec3 i = floor( x ), w = fract( x );
  w = w * w * ( 3.0 - 2.0 * w );
  return mix(
    mix( mix( hash( i ), hash( i + vec3( 1, 0, 0 ) ), w.x ), mix( hash( i + vec3( 0, 1, 0 ) ), hash( i + vec3( 1, 1, 0 ) ), w.x ), w.y ),
    mix( mix( hash( i + vec3( 0, 0, 1 ) ), hash( i + vec3( 1, 0, 1 ) ), w.x ), mix( hash( i + vec3( 0, 1, 1 ) ), hash( i + vec3( 1, 1, 1 ) ), w.x ), w.y ),
    w.z );
}
float reach( vec2 d ) {
  float a = atan( d.y, d.x ) / 6.2831853 * 64.0 + 64.0;
  int i = int( floor( a ) ) % 64, j = ( i + 1 ) % 64;
  return mix( uReach[ i / 4 ][ i % 4 ], uReach[ j / 4 ][ j % 4 ], fract( a ) );
}`;

const PAINT = /* glsl */ `
uniform vec3 uHot;
uniform vec3 uBody;
uniform vec3 uEdge;
/** Three flat tones with short steps between them, like the painted creatures. */
vec3 paint( float heat ) { return mix( mix( uEdge, uBody, smoothstep( 0.12, 0.3, heat ) ), uHot, smoothstep( 0.55, 0.78, heat ) ); }`;

const FLOOR_VERT = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xz * ${SHEET.toFixed(2)}; gl_Position = projectionMatrix * modelViewMatrix * vec4( position.x * ${SHEET.toFixed(2)}, 0.0, position.z * ${SHEET.toFixed(2)}, 1.0 ); }`;

const FLOOR_FRAG = /* glsl */ `
varying vec2 vP;
uniform float uMark;          // 1 when it bursts, 0 when the floor has forgotten it
uniform float uPush;          // 1 while the front runs, 0 after
uniform float uSketch;        // above 0: the preparation, 0 to 1, instead of a blast
uniform float uFlame;
${COMMON}
${PAINT}
void main() {
  float r = length( vP );
  vec2 d = vP / max( r, 0.0001 );
  float stop = min( 1.0, reach( d ) );
  vec3 color = vec3( 0.0 );
  float cover = 0.0;
  if ( uSketch > 0.0 ) {
    // Loose threads drawn together into a knot: five arms that turn at their own pace, closing as the spell gets ready.
    float a = atan( vP.y, vP.x );
    float lines = 0.0;
    for ( int k = 0; k < 5; k++ ) {
      float h = hash( vec3( float( k ), 3.0, 7.0 ) );
      float turn = a - float( k ) * 1.2566 - uTime * ( 0.5 + h * 0.9 ) - r * ( 3.5 + h * 2.5 );
      float off = abs( sin( turn * 0.5 ) ) * r;
      float from = 0.1 + h * 0.08, to = mix( 0.98, 0.42 + h * 0.15, uSketch );
      lines = max( lines, smoothstep( 0.05, 0.015, off ) * smoothstep( from, from + 0.12, r ) * smoothstep( to, to - 0.25, r ) );
    }
    float knot = smoothstep( 0.17, 0.05, r ) * uSketch * uSketch;
    float ink = max( lines * ( 0.25 + 0.6 * uSketch ), knot );
    if ( r > stop || ink < 0.01 ) discard;
    gl_FragColor = vec4( mix( uBody, uHot, knot ) * ink * 0.9, ink * 0.35 );
    return;
  }
  // The front: lobes of different lengths, torn behind, darker where it lifts the floor.
  float lobes = noise( vec3( d * 2.1, uSeed ) ) * 0.62 + noise( vec3( d * 6.3, uSeed + 9.0 ) ) * 0.38;
  float edge = uFront * mix( 1.0, 0.72 + 0.28 * lobes, smoothstep( 0.25, 0.7, uFront ) );
  float wide = mix( 0.2, 0.34, lobes ) * ( 1.0 - 0.35 * uFront );
  float body = smoothstep( edge, edge - 0.03, r ) * smoothstep( edge - wide, edge - wide * 0.25, r );
  float torn = noise( vec3( d * ( uFlame > 0.5 ? 9.0 : 17.0 ), r * ( uFlame > 0.5 ? 5.0 : 2.0 ) + uSeed ) );
  float bite = smoothstep( 0.0, 0.18, torn - ( 1.0 - uPush ) * 1.05 - ( uFlame > 0.5 ? 0.45 * smoothstep( 0.55, 0.35, lobes ) : 0.0 ) );
  float front = body * bite;
  if ( front > 0.003 ) {
    float heat = smoothstep( edge - wide, edge, r ) * ( 0.45 + 0.55 * torn ) * ( 0.55 + 0.45 * uPush );
    color += paint( heat ) * front * ( 0.45 + 0.75 * heat );
    cover = max( cover, front * 0.6 );
  }
  // The knot where it burst, gone within the first instants.
  float core = smoothstep( 0.42, 0.0, r + ( torn - 0.5 ) * 0.22 ) * smoothstep( uFlame > 0.5 ? 0.15 : 0.55, 1.0, uPush );
  color += uHot * core * 0.7;
  cover = max( cover, core * 0.5 );
  // What stays.
  float away = noise( vec3( vP * 3.4, uSeed ) ) * 0.55 + noise( vec3( vP * 8.5, uSeed + 4.0 ) ) * 0.45;
  if ( uFlame > 0.5 ) {
    // The floor inside the front burns first, in patches that shrink; the scorch comes out from under them.
    float lick = noise( vec3( vP * 4.2 - d * uTime * 1.6, uSeed + uTime * 3.2 ) ) * 0.6 + noise( vec3( vP * 10.0 - d * uTime * 2.4, uSeed + uTime * 5.0 ) ) * 0.4;
    float alight = lick - 0.2 - 0.62 * ( 1.0 - uPush ) - 0.22 * r;
    float patch_ = smoothstep( 0.0, 0.07, alight ) * smoothstep( edge, edge - 0.12, r );
    color = max( color, paint( alight * 1.7 + 0.12 ) * patch_ * 0.95 );
    cover = max( cover, patch_ * 0.8 );
    float burnt = ( 1.0 - 0.75 * uPush ) * smoothstep( 0.78, 0.25, r + ( away - 0.5 ) * 1.1 ) * smoothstep( 0.0, 0.5, uMark ) * smoothstep( 0.05, 0.5, uFront - r * 0.5 );
    float vein = abs( noise( vec3( vP * 5.5, uSeed + 2.0 ) ) - 0.5 );
    float glow = smoothstep( 0.028, 0.0, vein ) * smoothstep( 0.3, 0.95, uMark + away * 0.25 - 0.12 ) * burnt;
    color = color * ( 1.0 - 0.3 * burnt ) + uBody * glow * 0.8;
    cover = max( cover, burnt * 0.55 );
  } else {
    // Threads fallen every which way, thinning out one by one.
    float hair = 0.0;
    for ( int k = 0; k < 3; k++ ) {
      float t = 1.1 + float( k ) * 2.2 + uSeed;
      vec2 q = mat2( cos( t ), -sin( t ), sin( t ), cos( t ) ) * vP * 4.2;
      q.y += ( noise( vec3( q * 0.9, uSeed + float( k ) ) ) - 0.5 ) * 1.3;
      float cell = hash( vec3( floor( q.y ), floor( q.x * 0.55 + float( k ) * 0.37 ), float( k ) + uSeed ) );
      hair = max( hair, smoothstep( 0.07, 0.025, abs( fract( q.y ) - 0.5 ) ) * step( 1.0 - uMark * 0.62, cell ) );
    }
    hair *= smoothstep( 0.95, 0.6, r ) * smoothstep( 0.0, 0.2, uFront - r ) * smoothstep( 0.0, 0.35, uMark );
    color += mix( uEdge, uBody, 0.75 ) * hair * 0.6;
    cover = max( cover, hair * 0.45 );
  }
  float inside = smoothstep( stop, stop - 0.02, r );
  if ( inside * max( cover, color.r + color.g + color.b ) < 0.004 ) discard;
  gl_FragColor = vec4( color * inside, cover * inside );
}`;

const CROWN_VERT = /* glsl */ `
attribute float aRing;        // 0: the crown behind the front, 1: the plume in the middle
varying vec2 vDir;
varying float vUp;
varying float vRing;
varying float vTall;
uniform float uHeight;        // now, in shares of the radius
uniform float uLean;
uniform float uFlame;
${COMMON}
void main() {
  vec2 d = position.xz;
  float v = position.y;
  float lobe = noise( vec3( d * 2.6 + aRing * 7.0, uSeed + 3.0 ) );
  float stop = min( 1.0, reach( d ) );
  float base = aRing > 0.5 ? 0.12 + 0.1 * uFront : uFront * ( 0.62 + 0.16 * lobe );
  if ( uFlame > 0.5 ) {
    // Flames gather in clumps at uneven distances, a second, shorter row of them inside the first.
    float clump = noise( vec3( d * 1.7, uSeed + 21.0 ) );
    base = aRing > 0.5 ? uFront * ( 0.1 + 0.42 * clump ) : uFront * ( 0.42 + 0.5 * clump );
  }
  float tall = ( aRing > 0.5 ? ( uFlame > 0.5 ? 1.0 : 1.45 ) : 0.55 + 0.75 * lobe ) * uHeight;
  // Licks of flame bend and straighten; a snapped thread whips over and falls outward.
  float sway = ( noise( vec3( d * 3.1, uTime * ( uFlame > 0.5 ? 5.5 : 3.0 ) + uSeed ) ) - 0.5 ) * v;
  float whip = uFlame > 0.5 ? v * v : v * v * ( 0.4 + 1.5 * uFront * lobe );
  float out_ = min( base + ( aRing > 0.5 ? 0.35 : 1.0 ) * uLean * whip + sway * 0.12, stop * 0.98 );
  vec2 side = vec2( -d.y, d.x ) * sway * ( uFlame > 0.5 ? 0.24 : 0.34 );
  vDir = d; vUp = v; vRing = aRing; vTall = lobe;
  vec3 p = vec3( d.x * out_ + side.x, tall * ( uFlame > 0.5 ? v : v - 0.35 * v * v * uFront ), d.y * out_ + side.y );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 );
}`;

const CROWN_FRAG = /* glsl */ `
varying vec2 vDir;
varying float vUp;
varying float vRing;
varying float vTall;
uniform float uTorn;          // 0 whole, 1 gone
uniform float uFlame;
${COMMON}
${PAINT}
void main() {
  float heat, cover;
  if ( uFlame > 0.5 ) {
    // Tongues: noise that climbs, cut higher and higher, so each one narrows to a tip and lets go.
    float wide = vRing > 0.5 ? 3.4 : 5.2, climb = 1.7;
    float n = noise( vec3( vDir * wide, vUp * climb - uTime * 4.6 + uSeed ) ) * 0.62 + noise( vec3( vDir * wide * 2.3, vUp * climb * 2.1 - uTime * 7.5 + uSeed ) ) * 0.38;
    float left = n - vUp * 0.62 + 0.12 - ( 1.0 - vTall ) * 0.12;
    // Gaps between the clumps, so the fire never closes into a hoop; and it lets go of the floor from below.
    float gap = smoothstep( 0.56, 0.36, noise( vec3( vDir * 2.7, uSeed + 13.0 ) ) );
    left += 0.05 - gap * 0.5 - uTorn * ( vRing > 0.5 ? 1.15 : 0.72 );
    left -= smoothstep( 0.04, 0.75, uTorn ) * 0.75 * ( 1.0 - smoothstep( 0.0, 0.55, vUp ) );
    if ( left < 0.0 ) discard;
    heat = left * 1.85 * ( 1.0 - 0.35 * uTorn ) - vUp * 0.12 + 0.4 * ( 1.0 - uFront );
    // No hem: at the foot the tongues melt into the burning floor.
    cover = ( 0.5 + 0.45 * smoothstep( 0.0, 0.1, left ) ) * smoothstep( 0.02, 0.4, vUp + ( n - 0.5 ) * 0.35 );
  } else {
    // Threads: one to a cell, each with its own width, length and moment to break.
    float a = atan( vDir.y, vDir.x ) / 6.2831853 * ( vRing > 0.5 ? 9.0 : 44.0 );
    float cell = floor( a ), h = hash( vec3( cell, uSeed, 5.0 + vRing ) ), g = hash( vec3( cell, uSeed, 11.0 ) );
    float bend = ( noise( vec3( cell * 3.7, vUp * 2.2, uTime * 2.4 + uSeed ) ) - 0.5 ) * 0.55 * vUp;
    float off = abs( fract( a ) - 0.5 - ( h - 0.5 ) * 0.35 - bend );
    float thick = ( 0.1 + 0.13 * g ) * ( 1.0 - 0.72 * vUp );
    float end = 0.4 + 0.6 * h;
    if ( off > thick || vUp > end || uTorn > 0.35 + 0.65 * g || g < 0.18 ) discard;
    heat = 1.0 - off / thick * 0.75 - uTorn * 0.35 - vUp * 0.2;
    cover = 0.9 * smoothstep( thick, thick * 0.7, off ) * ( 1.0 - smoothstep( 0.6, 1.0, uTorn ) );
  }
  gl_FragColor = vec4( paint( heat ) * cover * ( 0.75 + 0.35 * heat ), cover );
}`;

function crownGeometry(): THREE.BufferGeometry {
  const position: number[] = [];
  const ring: number[] = [];
  const index: number[] = [];
  for (let which = 0; which < 2; which++) {
    const segments = which === 0 ? SEGMENTS : 20;
    const start = ring.length;
    for (let s = 0; s <= segments; s++) for (let r = 0; r <= ROWS; r++) {
      const a = (s / segments) * Math.PI * 2;
      position.push(Math.cos(a), r / ROWS, Math.sin(a));
      ring.push(which);
    }
    for (let s = 0; s < segments; s++) for (let r = 0; r < ROWS; r++) {
      const i = start + s * (ROWS + 1) + r;
      index.push(i, i + 1, i + ROWS + 1, i + 1, i + ROWS + 2, i + ROWS + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aRing', new THREE.Float32BufferAttribute(ring, 1));
  g.setIndex(index);
  return g;
}

/** Premultiplied: `rgb` is added, `a` is how much of the picture behind is covered. */
const PREMULTIPLIED = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

interface Blast {
  floor: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  crown: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  shared: Record<string, THREE.IUniform>;
  vfx: BlastVfx | null;
  t: number;
  radius: number;
}

const DARK = new THREE.Color();
const TRACED = new Float32Array(REACH_DIRS);

export class BlastView {
  readonly group = new THREE.Group();
  private readonly pool: Blast[] = [];
  private readonly sheet = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  private readonly tongues = crownGeometry();
  /** The preparation of the next blast, drawn where it will land. */
  private readonly sketch: Blast;
  private sketchShown = 0;
  reduceFlashing = false;

  constructor(private readonly particles: ParticleSystem) {
    this.sketch = this.make();
    this.sketch.shared.uReach.value.fill(1);
  }

  /** Blasts still on screen. */
  get live(): number {
    return this.pool.reduce((n, b) => n + (b.vfx ? 1 : 0), 0);
  }

  private make(): Blast {
    const shared: Record<string, THREE.IUniform> = {
      uFront: { value: 0 }, uSeed: { value: 0 }, uTime: { value: 0 }, uReach: { value: new Float32Array(REACH_DIRS) }, uFlame: { value: 0 },
      uHot: { value: new THREE.Color() }, uBody: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() },
    };
    const floor = new THREE.Mesh(this.sheet, new THREE.ShaderMaterial({ vertexShader: FLOOR_VERT, fragmentShader: FLOOR_FRAG, uniforms: { ...shared, uMark: { value: 0 }, uPush: { value: 0 }, uSketch: { value: 0 } }, ...PREMULTIPLIED }));
    const crown = new THREE.Mesh(this.tongues, new THREE.ShaderMaterial({ vertexShader: CROWN_VERT, fragmentShader: CROWN_FRAG, uniforms: { ...shared, uHeight: { value: 0 }, uLean: { value: 0 }, uTorn: { value: 0 } }, ...PREMULTIPLIED }));
    floor.visible = crown.visible = false;
    floor.frustumCulled = crown.frustumCulled = false;
    // The mark lies under everything else that glows; the crown stands before it, and both stay under the telegraphs.
    floor.renderOrder = -1;
    crown.renderOrder = 1;
    this.group.add(floor, crown);
    return { floor, crown, shared, vfx: null, t: 0, radius: 1 };
  }

  private dress(b: Blast, vfx: BlastVfx, hot: number): void {
    (b.shared.uHot.value as THREE.Color).setHex(vfx.hot).multiplyScalar(hdrFor(vfx.hot, hot));
    (b.shared.uBody.value as THREE.Color).setHex(vfx.body).multiplyScalar(Math.max(1, hot * 0.75));
    (b.shared.uEdge.value as THREE.Color).setHex(vfx.edge);
    b.shared.uFlame.value = vfx.weave === 'flame' ? 1 : 0;
  }

  /** Bursts at (x, y). False when this element has no blast of its own yet, it is small, or too many are alive. */
  burst(world: World, x: number, y: number, radius: number, element: ElementId | null): boolean {
    const vfx = BLAST_VFX[element ?? 'raw'];
    if (!vfx || radius < BLAST.minRadius) return false;
    let b = this.pool.find((p) => !p.vfx);
    if (!b) {
      if (this.pool.length >= BLAST.cap) return false;
      this.pool.push((b = this.make()));
    }
    b.vfx = vfx;
    b.t = 0;
    b.radius = radius;
    b.shared.uSeed.value = Math.random() * 40;
    shelteredReach(world.map, x, y, radius, TRACED);
    (b.shared.uReach.value as Float32Array).set(TRACED);
    b.floor.position.set(x, 0.05, y);
    b.crown.position.set(x, 0.03, y);
    b.floor.scale.set(radius, 1, radius);
    b.crown.scale.setScalar(radius);
    b.floor.visible = b.crown.visible = true;
    this.pose(b);
    this.throwDebris(vfx, x, y, radius);
    return true;
  }

  private throwDebris(vfx: BlastVfx, x: number, y: number, radius: number): void {
    const P = this.particles;
    const between = (r: readonly [number, number]): number => r[0] + (r[1] - r[0]) * Math.random();
    // A bigger blast throws farther, not only more.
    const reach = Math.sqrt(radius / 2.2);
    for (const d of vfx.debris) {
      const n = Math.max(1, Math.round(d.count * P.density * Math.min(1.5, radius / 2.2)));
      DARK.setHex(d.color);
      for (let i = 0; i < n; i++) {
        const a = ((i + Math.random()) / n) * Math.PI * 2;
        const c = Math.cos(a), s = Math.sin(a);
        const dir = Math.min(REACH_DIRS - 1, Math.floor((a / (Math.PI * 2)) * REACH_DIRS));
        const from = between(d.from) * radius * TRACED[dir];
        const speed = between(d.speed) * reach * TRACED[dir];
        const size = between(d.size);
        P.emit(x + c * from, y + s * from, 0.15 + Math.random() * 0.3, c * speed, s * speed, between(d.up), DARK, between(d.life), size, size * d.grow, d.gravity, d.drag,
          d.shape === 'smoke' ? d.hdr : hdrFor(d.color, d.hdr), SHAPE[d.shape]);
      }
    }
  }

  /** The next blast, being prepared: `ready` 0 to 1. Call every frame; `null` lets it fade. */
  prepare(at: { x: number; y: number; radius: number; element: ElementId | null; ready: number } | null, dt: number): void {
    const vfx = at ? BLAST_VFX[at.element ?? 'raw'] : undefined;
    this.sketchShown += ((at && vfx ? 1 : 0) - this.sketchShown) * Math.min(1, dt * 14);
    const s = this.sketch;
    s.floor.visible = this.sketchShown > 0.03;
    if (!at || !vfx) {
      s.floor.material.uniforms.uSketch.value = Math.max(0.001, s.floor.material.uniforms.uSketch.value * (1 - Math.min(1, dt * 14)));
      return;
    }
    this.dress(s, vfx, 1);
    s.shared.uTime.value += dt;
    s.floor.position.set(at.x, 0.055, at.y);
    const size = at.radius * BLAST.sketch;
    s.floor.scale.set(size, 1, size);
    s.floor.material.uniforms.uSketch.value = Math.max(0.001, at.ready * this.sketchShown);
  }

  private pose(b: Blast): void {
    const v = b.vfx!;
    const t = b.t;
    const k = Math.min(1, t / v.crown);
    const first = this.reduceFlashing ? 0 : Math.max(0, 1 - t / 0.07);
    const hot = (v.hdr[1] + (v.hdr[0] - v.hdr[1]) * first) * (this.reduceFlashing ? BLAST.reducedHdr : 1);
    this.dress(b, v, hot);
    b.shared.uFront.value = frontAt(t, v.front);
    b.shared.uTime.value = t;
    const f = b.floor.material.uniforms;
    f.uPush.value = Math.max(0, 1 - t / (v.front * 1.7));
    f.uMark.value = Math.max(0, 1 - t / v.mark);
    const c = b.crown.material.uniforms;
    // In shares of the radius: a wide blast stands higher, but not in proportion, or it would hide the fight.
    c.uHeight.value = (v.height * Math.sqrt(b.radius) * crownAt(t, v.crown)) / b.radius;
    c.uLean.value = v.lean;
    c.uTorn.value = k < 0.2 ? 0 : (k - 0.2) / 0.8;
    b.crown.visible = k < 1;
  }

  update(dt: number): void {
    for (const b of this.pool) {
      if (!b.vfx) continue;
      b.t += dt;
      if (b.t >= Math.max(b.vfx.mark, b.vfx.crown)) {
        b.vfx = null;
        b.floor.visible = b.crown.visible = false;
      } else this.pose(b);
    }
  }

  /** One of each mesh for the shader prewarm: a first explosion must not compile anything. */
  beginPrewarm(): void {
    this.sketch.floor.visible = this.sketch.crown.visible = true;
  }

  endPrewarm(): void {
    this.sketch.floor.visible = this.sketch.crown.visible = false;
  }

  clear(): void {
    for (const b of this.pool) { b.vfx = null; b.floor.visible = b.crown.visible = false; }
    this.sketch.floor.visible = false;
    this.sketchShown = 0;
  }

  dispose(): void {
    this.clear();
    disposeTree(this.group);
  }
}

/** The color an element's blow leaves on the body it strikes. */
export const blowColor = (element: ElementId | null): number => (element ? ELEMENTS[element].color : 0xdff6ff);
