import * as THREE from 'three';
import { STRIKE_KIND, STRIKE_KIND_BARE, STRIKE_VFX as S } from '../data/gearVfx';
import type { SimEvents } from '../sim/types';

/**
 * The mark of a blow (docs/equipment/MAESTRIA_PROJETO.md): drawn over exactly the ground the blow covers, as it covers it, with the
 * same reach, angle, width and time the simulation uses. One look to a kind of weapon and shape of blow. All marks are one
 * instanced draw in fixed arrays; nothing is allocated per blow. The weapon itself is in the hero's hands (heroWeapon.ts).
 */
const CAP = S.cap, COLS = 40;

const VERT = /* glsl */ `
attribute vec4 aAt;      // x, z, facing, kind
attribute vec4 aForm;    // reach, half angle (rad) or half width (m), how far through it is 0..1, side it comes from (1, -1, 0)
attribute vec4 aAge;     // how far gone 0..1, a number of its own, force 0..1, 1 when it ends a sequence
attribute vec4 aTint;    // color, 1 when readied
varying vec2 vQ;
varying vec4 vForm;
varying vec4 vAge;
varying vec4 vTint;
flat varying int vKind;
void main() {
  vKind = int( aAt.w + 0.5 ); vForm = aForm; vAge = aAge; vTint = aTint;
  float u = position.x, v = position.y;
  vec2 p;                                       // along the facing, across it
  bool line = vKind == 4 || vKind == 5;
  if ( line ) p = vec2( v * aForm.x, u * aForm.y );
  else p = vec2( cos( u * aForm.y ), sin( u * aForm.y ) ) * v * aForm.x;
  vQ = vec2( line ? u : -u * ( aForm.w == 0.0 ? 1.0 : aForm.w ), v );
  float c = cos( aAt.z ), s = sin( aAt.z ), h = vKind == 7 ? 0.09 : ${S.height.toFixed(2)} - 0.28 * v * v;
  gl_Position = projectionMatrix * viewMatrix * vec4( aAt.x + p.x * c - p.y * s, h, aAt.y + p.x * s + p.y * c, 1.0 );
}`;

const FRAG = /* glsl */ `
varying vec2 vQ;         // -1..1 along the way of the blow, 0..1 from its middle to the end of its reach
varying vec4 vForm;
varying vec4 vAge;
varying vec4 vTint;
flat varying int vKind;
uniform float uHdr;
uniform float uStrong;
float hash( float n ) { return fract( sin( n * 127.1 ) * 43758.5453 ); }
float grain( float x ) { float i = floor( x ), f = fract( x ); return mix( hash( i ), hash( i + 1.0 ), f * f * ( 3.0 - 2.0 * f ) ); }
void main() {
  float u = vQ.x, v = vQ.y, t = vForm.z, old = vAge.x, seed = vAge.y, body = 0.0, edge = 0.0, m = v * vForm.x;
  float gone = pow( 1.0 - old, 1.4 );
  float past = ( -1.0 + 2.0 * t - u ) * vForm.y;           // rad since the edge went by here
  float went = step( 0.0, past );
  vec3 deep = vTint.rgb * vTint.rgb * 0.5;
  if ( vKind == 1 || vKind == 6 ) {                         // sword: a crescent, whole at the rim, torn toward the hand
    float trail = went * exp( -past * ( vKind == 6 ? 0.55 : 0.85 ) - old * past * 2.2 );
    // It opens where the blade's point went by and is brightest where the blow ends.
    float from = ( vKind == 6 ? 0.52 : 0.46 ) + 0.34 * ( 1.0 - trail ) + 0.2 * old, inn = smoothstep( from, 0.97, v );
    float lines = 0.45 + 0.55 * smoothstep( 0.3, 0.7, grain( v * 30.0 + seed * 9.0 ) );
    body = trail * ( inn * lines * 0.85 + 0.35 * inn * inn );
    edge = trail * ( smoothstep( 0.93, 0.965, v ) * smoothstep( 1.0, 0.985, v ) + 0.45 * smoothstep( 0.16, 0.0, past ) * smoothstep( from, 0.8, v ) * smoothstep( 1.0, 0.96, v ) );
  } else if ( vKind == 2 ) {                                // daggers: a thin quick line, bent to the reach
    float at = 0.86 - 0.16 * u * u + 0.05 * sin( seed * 20.0 ), w = 0.055 * ( 1.0 - u * u ) + 0.004;
    float trail = went * exp( -past * 0.9 );
    body = smoothstep( w, w * 0.2, abs( v - at ) ) * trail; edge = smoothstep( w * 0.5, 0.0, abs( v - at ) ) * trail;
    body = max( body, 0.35 * smoothstep( w, w * 0.2, abs( v - at + 0.13 ) ) * trail );
  } else if ( vKind == 3 ) {                                // axe: a heavy mass of air behind the head, torn as it falls apart
    float trail = went * exp( -past * 0.95 - old * 0.7 ), tear = grain( u * 8.0 + seed * 13.0 ) - 0.5;
    float from = 0.36 + 0.2 * past + 0.22 * tear * min( 1.0, past * 2.0 ) + 0.3 * old, inn = smoothstep( from, from + 0.12, v );
    float flow = grain( v * 9.0 + 1.6 * grain( u * 2.5 + seed * 7.0 ) + seed * 3.0 );
    body = trail * inn * ( 0.3 + 0.7 * smoothstep( 0.25, 0.75, flow ) ) * smoothstep( 1.0, 0.985, v );
    edge = trail * smoothstep( 1.0, 0.985, v ) * ( smoothstep( 0.88, 0.95, v + 0.05 * tear ) * exp( -past * 0.8 ) + 0.55 * smoothstep( 0.2, 0.0, past ) * inn );
  } else if ( vKind == 4 ) {                                // spear: a line, and a point where it tells
    float taper = v > 0.65 ? ( 1.0 - v ) / 0.35 : 0.3 + 0.3 * v;
    float w = max( 0.02, taper * ( 0.95 - 0.6 * old ) ), in_ = smoothstep( w, w * 0.45, abs( u ) ) * step( v, t );
    body = in_ * mix( 0.25, 1.0, smoothstep( 0.3, 0.7, v ) ) * ( 0.6 + 0.4 * grain( u * 14.0 + seed * 5.0 ) );
    edge = max( in_ * smoothstep( 0.63, 0.7, v ) * smoothstep( 0.34, 0.1, abs( u ) ), smoothstep( 0.09, 0.0, abs( abs( u ) - w * 0.8 ) ) * step( v, t ) * 0.35 );
  } else if ( vKind == 5 ) {                                // a rush with two knives: two lines that run together
    for ( int k = 0; k < 2; k++ ) {
      float g = k == 0 ? 1.0 : -1.0, line = abs( u - g * ( 0.62 - 0.5 * v ) ), w = 0.12 * ( 1.0 - 0.6 * old );
      float c = smoothstep( w, w * 0.2, line ) * step( v, t ) * smoothstep( 0.0, 0.35, v );
      body = max( body, c ); edge = max( edge, smoothstep( w * 0.45, 0.0, line ) * c );
    }
  } else if ( vKind == 7 ) {                                // a blow on the ground: it cracks, and dust runs out
    float a = u * 3.14159, r = t < 1.0 ? t * 0.5 : 0.5 + 0.5 * ( 1.0 - pow( 1.0 - old, 3.0 ) ), cells = 9.0, id = floor( ( u * 0.5 + 0.5 ) * cells ), x = fract( ( u * 0.5 + 0.5 ) * cells ) - 0.5;
    float len = 0.55 + 0.45 * hash( id + seed * 31.0 ), bend = 0.22 * ( grain( v * 9.0 + id * 5.0 ) - 0.5 ) + 0.3 * ( hash( id * 7.0 + seed ) - 0.5 );
    float crack = smoothstep( 0.055 / max( v, 0.12 ) * ( 1.0 - v / len ), 0.0, abs( x + bend ) * vForm.x * 0.7 ) * step( v, min( len, r * 1.6 ) );
    float dust = smoothstep( 0.16, 0.0, abs( v - r ) ) * ( 0.45 + 0.55 * grain( a * 6.0 + seed * 11.0 ) ) * step( v, 1.0 );
    // Broken stone is dark; only its heart is lit, and the air that leaves is a pale ring.
    float heart = smoothstep( 0.4, 0.0, v ) * ( 1.0 - smoothstep( 0.0, 0.45, old ) );
    float haze = smoothstep( 0.34, 0.0, r - v ) * step( v, r ) * ( 0.35 + 0.65 * grain( a * 4.0 + seed * 11.0 ) );
    body = max( dust, haze * 0.55 ) * ( 1.0 - old ); edge = max( crack * heart, dust * 0.4 * ( 1.0 - old ) );
    float dark = crack * ( 1.0 - heart ) * ( 1.0 - old * old );
    if ( dark > body ) { gl_FragColor = vec4( vec3( 0.03, 0.022, 0.018 ) * dark, dark * 0.9 ); return; }
  } else if ( vKind == 8 ) {                                // staff: the air is pushed, in rings that leave
    for ( int k = 0; k < 3; k++ ) {
      float r = clamp( ( t + old * 0.4 ) - 0.2 * float( k ), 0.0, 1.0 ), d = v - r, w = 0.055 - 0.012 * float( k );
      float ring = smoothstep( w, 0.0, abs( d ) + 0.03 * grain( u * 26.0 + float( k ) * 7.0 ) * step( 0.0, -d ) ) * step( 0.02, r );
      body = max( body, ring * ( 1.0 - 0.28 * float( k ) ) ); if ( k == 0 ) edge = ring;
    }
    body = max( body, 0.18 * smoothstep( t - 0.5, t, v ) * step( v, t ) );
  } else {                                                  // bare hands: three loose threads whip across
    for ( int k = 0; k < 3; k++ ) {
      float f = float( k ), at = 0.9 - 0.15 * f + 0.05 * sin( u * 5.0 + f * 2.0 + old * 7.0 ), p = past - 0.12 * f;
      float w = smoothstep( 0.03, 0.008, abs( v - at ) ) * step( 0.0, p ) * exp( -p * 1.3 );
      body = max( body, w * ( 1.0 - 0.22 * f ) ); if ( k == 0 ) edge = w * 0.8;
    }
    body = max( body, went * exp( -past ) * 0.16 * smoothstep( 0.55, 1.0, v ) );
  }
  body *= gone * ( 0.7 + 0.3 * vAge.z ); edge *= gone * ( 0.75 + 0.25 * vAge.w );
  float a = clamp( body * 0.82 + edge, 0.0, 1.0 );
  if ( a < 0.01 ) discard;
  vec3 col = mix( deep, vTint.rgb, smoothstep( 0.2, 0.8, body ) );
  col = mix( col, mix( vTint.rgb, vec3( 1.0, 0.97, 0.9 ), 0.45 ) * mix( uHdr, uStrong, vTint.w ), edge );
  gl_FragColor = vec4( col * a, a * 0.8 );
  #include <colorspace_fragment>
}`;

const tmp = new THREE.Color();

type Swung = SimEvents['playerSwing'];

export class StrikeView {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly at = new Float32Array(CAP * 4);
  private readonly form = new Float32Array(CAP * 4);
  private readonly age = new Float32Array(CAP * 4);
  private readonly tint = new Float32Array(CAP * 4);
  /** Seconds the blow deals damage for, and 1 while the mark goes with the hero. */
  private readonly own = new Float32Array(CAP * 2);
  private readonly parts: THREE.InstancedBufferAttribute[];
  private n = 0;
  private count = 0;

  constructor() {
    const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= COLS; i++) pos.push((i / COLS) * 2 - 1, 0.04, 0, (i / COLS) * 2 - 1, 1, 0);
    for (let i = 0; i < COLS; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.parts = ([['aAt', this.at], ['aForm', this.form], ['aAge', this.age], ['aTint', this.tint]] as const).map(([name, array]) => {
      const a = new THREE.InstancedBufferAttribute(array, 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: { uHdr: { value: S.hdr.edge }, uStrong: { value: S.hdr.strong } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  set reduceFlashing(on: boolean) {
    this.mesh.material.uniforms.uHdr.value = on ? S.hdr.reduced : S.hdr.edge;
    this.mesh.material.uniforms.uStrong.value = on ? S.hdr.reduced : S.hdr.strong;
  }

  /** A blow begins to land. What is let go (a bolt, a rune, a circle) has a look of its own elsewhere and leaves no mark here. */
  swing(e: Swung, color: number): void {
    const kind = e.weapon ? STRIKE_KIND[e.weapon][e.shape] : STRIKE_KIND_BARE;
    if (kind === undefined) return;
    if (this.n >= CAP) this.drop(0);
    const i = this.n++ * 4, c = tmp.set(color);
    this.at[i] = e.x + Math.cos(e.angle) * e.ahead; this.at[i + 1] = e.y + Math.sin(e.angle) * e.ahead; this.at[i + 2] = e.angle; this.at[i + 3] = kind;
    this.form[i] = e.reach; this.form[i + 1] = e.shape === 'line' ? e.width : (e.arcDeg * Math.PI) / 360; this.form[i + 2] = 0; this.form[i + 3] = e.side;
    this.age[i] = 0; this.age[i + 1] = (this.count++ * 0.618) % 1; this.age[i + 2] = e.power; this.age[i + 3] = e.ender ? 1 : 0;
    this.tint[i] = c.r; this.tint[i + 1] = c.g; this.tint[i + 2] = c.b; this.tint[i + 3] = e.strong ? 1 : 0;
    this.own[i / 2] = e.active || S.bare; this.own[i / 2 + 1] = e.ahead > 0 ? 0 : 1;
  }

  private drop(i: number): void {
    this.n--;
    for (const a of [this.at, this.form, this.age, this.tint]) a.copyWithin(i * 4, (i + 1) * 4, (this.n + 1) * 4);
    this.own.copyWithin(i * 2, (i + 1) * 2, (this.n + 1) * 2);
  }

  update(dt: number, x: number, y: number): void {
    for (let i = this.n - 1; i >= 0; i--) {
      const left = 1 - this.form[i * 4 + 2], took = left * this.own[i * 2];
      this.form[i * 4 + 2] = Math.min(1, this.form[i * 4 + 2] + dt / this.own[i * 2]);
      if (dt > took && (this.age[i * 4] += (dt - took) / S.life) >= 1) { this.drop(i); continue; }
      // It goes with the hero: it is their arm. What strikes the ground stays there.
      if (this.own[i * 2 + 1]) { this.at[i * 4] = x; this.at[i * 4 + 1] = y; }
    }
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    for (const a of this.parts) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 4);
      a.needsUpdate = this.n > 0;
    }
  }

  beginPrewarm(): void { this.mesh.visible = true; }
  endPrewarm(): void { this.mesh.visible = this.n > 0; }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
