import * as THREE from 'three';
import { getGear, type WeaponClass } from '../data/gear';
import { STRIKE_KIND, STRIKE_VFX as S } from '../data/gearVfx';
import type { SimEvents } from '../sim/types';
import { gearGeometry, gearMaterial } from './gearModels';

/**
 * The Weave Strike (docs/equipment/PROJETO.md §10): one mark to a weapon class, drawn over exactly the ground the strike covers (the
 * same reach, angle and width the simulation used), and the weapon itself going through it. All marks are one instanced
 * draw in fixed arrays; the weapon is one more while it moves. Nothing is allocated per strike.
 */
const CAP = S.cap, COLS = 24;

const VERT = /* glsl */ `
attribute vec4 aAt;      // x, z, facing, kind
attribute vec4 aForm;    // reach, half angle (rad) or half width (m), age 0..1, side of the swing (1 or -1)
attribute vec4 aTint;    // color, 1 when readied
varying vec2 vQ;
varying vec4 vForm;
varying vec4 vTint;
flat varying int vKind;
void main() {
  vKind = int( aAt.w + 0.5 ); vForm = aForm; vTint = aTint;
  float u = position.x, v = position.y;
  vec2 p;                                       // along the facing, across it
  if ( vKind == 5 ) p = vec2( v * aForm.x, u * aForm.y );
  else p = vec2( cos( u * aForm.y ), sin( u * aForm.y ) ) * v * aForm.x;
  vQ = vec2( u * aForm.w, v );
  float c = cos( aAt.z ), s = sin( aAt.z );
  gl_Position = projectionMatrix * viewMatrix * vec4( aAt.x + p.x * c - p.y * s, ${S.height.toFixed(2)} - 0.25 * v * v, aAt.y + p.x * s + p.y * c, 1.0 );
}`;

const FRAG = /* glsl */ `
varying vec2 vQ;         // -1..1 along the swing, 0..1 from the hero to the end of the reach
varying vec4 vForm;
varying vec4 vTint;
flat varying int vKind;
uniform float uHdr;
uniform float uStrong;
float hash( float n ) { return fract( sin( n * 127.1 ) * 43758.5453 ); }
float grain( float x ) { float i = floor( x ), f = fract( x ); return mix( hash( i ), hash( i + 1.0 ), f * f * ( 3.0 - 2.0 * f ) ); }
void main() {
  float u = vQ.x, v = vQ.y, t = vForm.z, m = v * vForm.x, body = 0.0, edge = 0.0;
  float gone = 1.0 - smoothstep( 0.45, 1.0, t );
  float head = -1.15 + 2.3 * ( 1.0 - pow( 1.0 - min( t / ${S.sweep.toFixed(2)}, 1.0 ), 2.2 ) );   // where the weapon is now
  float past = head - u;                                                                          // how long ago it passed here
  float trail = step( 0.0, past ) * exp( -past * ( 1.1 + 2.0 * t ) );
  if ( vKind == 1 ) {                                       // sword: a crescent, whole at the rim, torn toward the hand
    float thick = 0.42 * ( 1.0 - 0.75 * u * u ) * ( 1.0 - 0.45 * t );
    float inn = smoothstep( 1.0 - thick, 1.0 - thick * 0.25, v );
    body = trail * inn * ( 0.55 + 0.45 * smoothstep( 0.3, 0.7, grain( v * 34.0 ) ) );
    edge = trail * smoothstep( 0.93, 0.965, v ) * smoothstep( 1.0, 0.985, v );
  } else if ( vKind == 2 ) {                                // daggers: two short cuts, crossed
    for ( int k = 0; k < 2; k++ ) {
      float g = k == 0 ? 1.0 : -1.0, w = clamp( t * 3.4 - float( k ) * 0.7, 0.0, 1.0 );
      float line = v - 0.68 - g * u * 0.42, along = u * g;
      float fall = 1.0 - along * along, cut = smoothstep( 0.075 * fall + 0.005, 0.0, abs( line ) ) * step( along, -1.0 + 2.2 * w ) * smoothstep( 0.0, 0.25, fall );
      body = max( body, cut ); edge = max( edge, smoothstep( 0.55, 1.0, cut ) );
    }
  } else if ( vKind == 3 ) {                                // staff: the air is pushed, in rings that leave
    float r = 1.0 - pow( 1.0 - min( t * 1.5, 1.0 ), 2.0 ), side = 1.0 - smoothstep( 0.72, 1.0, abs( u ) );
    for ( int k = 0; k < 3; k++ ) {
      float d = v - r * ( 1.0 - 0.24 * float( k ) ), w = 0.05 - 0.012 * float( k );
      float ring = smoothstep( w, 0.0, abs( d ) + 0.03 * grain( u * 9.0 + float( k ) * 7.0 ) * step( 0.0, -d ) );
      body = max( body, ring * side * ( 1.0 - 0.28 * float( k ) ) ); if ( k == 0 ) edge = ring * side;
    }
    body = max( body, 0.22 * side * smoothstep( r - 0.5, r, v ) * step( v, r ) );
  } else if ( vKind == 4 ) {                                // grimoire: lines of writing thrown open like a fan
    float r = 1.0 - pow( 1.0 - min( t * 1.7, 1.0 ), 2.5 );
    float row = u * 4.5, lane = abs( fract( row ) - 0.5 ), id = floor( row );
    float word = step( 0.34, fract( m * 2.6 - t * 3.0 + hash( id ) * 5.0 ) ) * step( 0.18, hash( id * 3.0 + floor( m * 2.6 - t * 3.0 + hash( id ) * 5.0 ) ) );
    float far = r * ( 0.86 + 0.14 * hash( id + 9.0 ) );
    body = word * smoothstep( 0.24, 0.12, lane ) * smoothstep( 0.12, 0.3, v ) * step( v, far ) * step( abs( u ), 0.98 );
    edge = body * smoothstep( far - 0.22, far, v );
  } else if ( vKind == 5 ) {                                // spear: a line, and a point where it tells
    float r = 1.0 - pow( 1.0 - min( t * 2.4, 1.0 ), 3.0 ), taper = v > 0.65 ? ( 1.0 - v ) / 0.35 : 0.35 + 0.3 * v;
    float w = max( 0.02, taper * ( 0.95 - 0.5 * t ) );
    float in_ = smoothstep( w, w * 0.45, abs( u ) ) * step( v, r );
    body = in_ * mix( 0.35, 1.0, smoothstep( 0.3, 0.7, v ) ) * ( 0.65 + 0.35 * grain( u * 14.0 ) );
    edge = max( in_ * smoothstep( 0.63, 0.7, v ) * smoothstep( 0.34, 0.1, abs( u ) ), smoothstep( 0.09, 0.0, abs( abs( u ) - w * 0.8 ) ) * step( v, r ) * 0.35 );
  } else {                                                  // bare hands: three loose threads whip across
    for ( int k = 0; k < 3; k++ ) {
      float f = float( k ), at = 0.9 - 0.15 * f + 0.05 * sin( u * 5.0 + f * 2.0 + t * 9.0 );
      float w = smoothstep( 0.03, 0.008, abs( v - at ) ) * step( 0.0, past - 0.12 * f ) * exp( -( past - 0.12 * f ) * 1.5 );
      body = max( body, w * ( 1.0 - 0.22 * f ) ); if ( k == 0 ) edge = w * 0.8;
    }
    body = max( body, trail * 0.16 * smoothstep( 0.55, 1.0, v ) );
  }
  body *= gone; edge *= gone;
  float strong = vTint.w, a = clamp( body * 0.82 + edge, 0.0, 1.0 );
  if ( a < 0.01 ) discard;
  vec3 deep = vTint.rgb * vTint.rgb * 0.5, col = mix( deep, vTint.rgb, smoothstep( 0.2, 0.8, body ) );
  col = mix( col, mix( vTint.rgb, vec3( 1.0, 0.97, 0.9 ), 0.45 ) * mix( uHdr, uStrong, strong ), edge );
  gl_FragColor = vec4( col * a, a * 0.8 );
  #include <colorspace_fragment>
}`;

const tmp = new THREE.Color();

export class StrikeView {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly at = new Float32Array(CAP * 4);
  private readonly form = new Float32Array(CAP * 4);
  private readonly tint = new Float32Array(CAP * 4);
  private readonly parts: THREE.InstancedBufferAttribute[];
  private readonly steel = gearMaterial();
  /** The weapon in the swing. */
  private readonly held = new THREE.Mesh(new THREE.BufferGeometry(), this.steel);
  private weapon: string | null = null;
  private kind: WeaponClass | null = null;
  private color = 0xffffff;
  private n = 0;
  private side = 1;

  constructor() {
    const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= COLS; i++) pos.push((i / COLS) * 2 - 1, 0.04, 0, (i / COLS) * 2 - 1, 1, 0);
    for (let i = 0; i < COLS; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.parts = ([['aAt', this.at], ['aForm', this.form], ['aTint', this.tint]] as const).map(([name, array]) => {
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
    this.held.visible = false;
    this.held.frustumCulled = false;
    this.group.add(this.mesh, this.held);
  }

  set reduceFlashing(on: boolean) {
    this.mesh.material.uniforms.uHdr.value = on ? S.hdr.reduced : S.hdr.edge;
    this.mesh.material.uniforms.uStrong.value = on ? S.hdr.reduced : S.hdr.strong;
  }

  /** The weapon worn from now on (null: none), and the hero's own color for bare hands. */
  wield(def: string | null, accent: number): void {
    this.color = accent;
    if (def === this.weapon) return;
    this.weapon = def;
    this.kind = def ? getGear(def).weapon ?? null : null;
    this.held.geometry.dispose();
    this.held.geometry = def ? gearGeometry(def) : new THREE.BufferGeometry();
  }

  /** The weapon is in the swing: the one on the hero's back is not there. */
  get swinging(): boolean { return this.held.visible; }

  strike(e: SimEvents['playerStrike']): void {
    if (this.n >= CAP) this.drop(0);
    this.side = -this.side;
    const i = this.n++ * 4, line = e.width > 0;
    const c = tmp.set(this.weapon ? getGear(this.weapon).color : this.color);
    this.at[i] = e.x; this.at[i + 1] = e.y; this.at[i + 2] = e.angle; this.at[i + 3] = STRIKE_KIND[e.weapon ?? 'bare'];
    this.form[i] = e.reach; this.form[i + 1] = line ? e.width : (e.arcDeg * Math.PI) / 360; this.form[i + 2] = 0; this.form[i + 3] = this.side;
    this.tint[i] = c.r; this.tint[i + 1] = c.g; this.tint[i + 2] = c.b; this.tint[i + 3] = e.strong ? 1 : 0;
  }

  private drop(i: number): void {
    this.n--;
    for (const a of [this.at, this.form, this.tint]) a.copyWithin(i * 4, (i + 1) * 4, (this.n + 1) * 4);
  }

  update(dt: number, x: number, y: number): void {
    for (let i = this.n - 1; i >= 0; i--) if ((this.form[i * 4 + 2] += dt / S.life) >= 1) this.drop(i);
    // The mark goes with the hero: it is their arm.
    for (let i = 0; i < this.n; i++) { this.at[i * 4] = x; this.at[i * 4 + 1] = y; }
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    for (const a of this.parts) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 4);
      a.needsUpdate = this.n > 0;
    }
    this.pose(x, y);
  }

  /** Puts the weapon where the newest mark says it is. */
  private pose(x: number, y: number): void {
    const i = (this.n - 1) * 4, k = this.n > 0 ? this.form[i + 2] / S.sweep : 2;
    this.held.visible = this.kind !== null && k < 1;
    if (!this.held.visible) return;
    const h = this.held, facing = this.at[i + 2], reach = this.form[i], half = this.form[i + 1], ease = 1 - (1 - k) ** 2.2;
    let turn = this.form[i + 3] * half * (-1.15 + 2.3 * ease), out = 0.3, tip = Math.PI / 2, scale = reach - 0.35;
    switch (this.kind) {
      case 'sword': scale /= 1.26; break;
      case 'dagger': turn = this.form[i + 3] * half * (0.9 - 1.8 * ease); out = 0.55 + 0.35 * Math.sin(ease * Math.PI); scale = (reach - 0.9) / 0.7; break;
      case 'staff': turn = this.form[i + 3] * 0.9 * (1 - ease); out = 0.9; scale = (reach - 0.95) / 1.12; break;
      case 'grimoire': turn = 0; out = 0.85; tip = 0.35; scale = 0.95; break;
      case 'spear': turn = 0; scale = 1.25; out = 0.1 + (reach - 0.1 - 1.28 * scale) * Math.sin(Math.min(1, k * 1.5) * Math.PI * 0.5); break;
    }
    const a = facing + turn;
    h.position.set(x + Math.cos(a) * out, S.height + 0.08, y + Math.sin(a) * out);
    // The blade (+y) lies down along the way it points.
    h.rotation.set(0, Math.PI / 2 - a, 0);
    h.rotateX(tip);
    h.scale.setScalar(scale);
  }

  beginPrewarm(): void { this.mesh.visible = true; }
  endPrewarm(): void { this.mesh.visible = this.n > 0; }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.held.geometry.dispose();
    this.steel.dispose();
  }
}
