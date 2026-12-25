import * as THREE from 'three';

/**
 * Surfaces of the game's magic (docs/visual-overhaul/ART_DIRECTION_2.md §10): everything the Weavers do is made of
 * threads, so rings tear into strands, fields drift like loose weave and halos fall off softly instead of ending in a
 * hard disc. Each is a basic material with a small patch: color, opacity and fog work as before, and opacity doubles
 * as how much of the weave is left.
 */
export type FxSurface = 'wave' | 'field' | 'glyph' | 'halo' | 'threat' | 'tail';

/** Seconds, shared by every patched material (frozen with the simulation). */
export const fxClock = { value: 0 };

const NOISE = /* glsl */ `
uniform float uFxTime;
varying vec2 vFxP;
float fxHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float fxNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( fxHash( i ), fxHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( fxHash( i + vec2( 0.0, 1.0 ) ), fxHash( i + vec2( 1.0 ) ), f.x ), f.y );
}
`;

/** Patch of `diffuseColor.a`. `vFxP`: the shape's own plane, radius 1 at the rim; `opacity`: what is left of it (0–1). */
const BODY: Record<FxSurface, string> = {
  // A front of torn strands: sharp and bright outside, thinning into threads behind it, eaten away as it fades.
  wave: /* glsl */ `
float r = length( vFxP );
vec2 d = vFxP / max( r, 0.001 );
float n = fxNoise( d * 5.0 + vec2( r * 3.0, 0.0 ) ) * 0.6 + fxNoise( d * 13.0 + r * 9.0 ) * 0.4;
float front = smoothstep( 1.0, 0.965, r ) * smoothstep( 0.86, 0.965, r );
float strands = smoothstep( 0.5, 0.95, r ) * smoothstep( 0.55, 0.8, fxNoise( vec2( atan( d.y, d.x ) * 11.0, r * 2.2 ) ) );
float left = smoothstep( 0.0, 0.25, opacity * 1.25 - n );
diffuseColor.a = max( front * ( 0.55 + 0.45 * n ), strands * 0.55 * step( r, 0.985 ) ) * left;`,
  // A standing field: a woven rim, and slow drifting weave inside that never fills the ground.
  field: /* glsl */ `
float r = length( vFxP );
vec2 q = vFxP * 3.2;
float w = fxNoise( q + vec2( uFxTime * 0.35, -uFxTime * 0.2 ) );
float t = fxNoise( q * 1.9 + w * 2.2 - uFxTime * 0.25 );
float veins = smoothstep( 0.16, 0.0, abs( t - 0.5 ) );
float a = atan( vFxP.y, vFxP.x );
float weave = 0.62 + 0.38 * sin( a * 28.0 + sin( a * 7.0 - uFxTime * 0.8 ) * 2.0 );
float rim = smoothstep( 1.0, 0.985, r ) * smoothstep( 0.9, 0.97, r );
diffuseColor.a = opacity * max( rim * weave * 1.5, ( 0.14 + 0.62 * veins * ( 0.35 + 0.65 * r ) ) * smoothstep( 1.0, 0.94, r ) );`,
  // An unfinished knot: two hexagons, a ring of ticks and six threads that meet in the middle.
  glyph: /* glsl */ `
float r = length( vFxP );
float a = atan( vFxP.y, vFxP.x );
float s = 1.0471976;
float hx = r * cos( mod( a, s ) - s * 0.5 ) / 0.8660254;
float h2 = r * cos( mod( a + s * 0.5, s ) - s * 0.5 ) / 0.8660254;
float lines = smoothstep( 0.035, 0.012, abs( hx - 0.93 ) ) + smoothstep( 0.03, 0.01, abs( h2 - 0.62 ) ) * 0.8;
float ticks = step( 0.68, hx ) * step( hx, 0.84 ) * smoothstep( 0.75, 0.95, abs( sin( a * 18.0 ) ) ) * 0.7;
float spokes = smoothstep( 0.03, 0.008, abs( sin( a * 3.0 ) ) * r * 0.33 ) * step( 0.2, r ) * step( h2, 0.62 ) * 0.7;
diffuseColor.a = opacity * min( 1.0, lines + ticks + spokes );`,
  // Soft light around a bolt: full toward the eye, gone at the outline.
  halo: /* glsl */ `diffuseColor.a = opacity * pow( clamp( vFxP.x, 0.0, 1.0 ), 2.2 );`,
  // The glow around a hostile shot. Only the far side of the sphere is drawn, so the dark core in the middle hides it: a
  // near side would be added over the core and turn the whole shot into a flat pink disc (KZS-085).
  threat: /* glsl */ `diffuseColor.a = opacity * pow( clamp( -vFxP.x, 0.0, 1.0 ), 1.5 );`,
  // What a bolt drags behind it: frayed toward the end.
  tail: /* glsl */ `
float f = fxNoise( vec2( vFxP.x * 5.0 - uFxTime * 9.0, vFxP.y * 4.0 ) );
diffuseColor.a = opacity * pow( clamp( vFxP.x, 0.0, 1.0 ), 1.6 ) * smoothstep( 0.0, 0.35, vFxP.x + f - 0.35 );`,
};

/** How far the surface turns to the camera, in view space: 1 toward it, −1 away. */
const FACING = /* glsl */ `
{
  vec3 n = normal;
  #ifdef USE_INSTANCING
    n = mat3( instanceMatrix ) * n;
  #endif
  vFxP = vec2( normalize( normalMatrix * n ).z, 0.0 );
}`;

/** The plane coordinates each shape hands to its fragment patch. */
const COORD: Record<FxSurface, string> = {
  wave: 'vFxP = position.xz;',
  field: 'vFxP = position.xz;',
  glyph: 'vFxP = position.xz;',
  halo: FACING,
  threat: FACING,
  tail: 'vFxP = vec2( position.x + 1.0, position.y + position.z );',
};

export function fxMaterial(surface: FxSurface, opacity = 1): THREE.MeshBasicMaterial {
  const flat = surface === 'wave' || surface === 'field' || surface === 'glyph';
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: flat ? THREE.DoubleSide : surface === 'threat' ? THREE.BackSide : THREE.FrontSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFxTime = fxClock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFxP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${COORD[surface]}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <alphatest_fragment>', `{${BODY[surface]}\n}\n#include <alphatest_fragment>`);
  };
  m.customProgramCacheKey = () => `kz-fx-${surface}`;
  return m;
}

/** A disc sheet for `wave`: only the outer part, so the middle of a blast costs nothing and hides nothing. */
export const waveSheet = (): THREE.BufferGeometry => new THREE.RingGeometry(0.5, 1, 56).rotateX(-Math.PI / 2);
export const fieldSheet = (): THREE.BufferGeometry => new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
export const glyphSheet = (): THREE.BufferGeometry => new THREE.RingGeometry(0.15, 1, 24).rotateX(-Math.PI / 2);
/** A bolt's tail along −x: one meter long, a hand wide at the bolt. */
export const tailCone = (): THREE.BufferGeometry => new THREE.ConeGeometry(1, 1, 8, 4, true).rotateZ(Math.PI / 2).translate(-0.5, 0, 0);
