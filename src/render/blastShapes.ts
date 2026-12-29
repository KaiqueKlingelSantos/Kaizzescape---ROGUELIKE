import type { BlastWeave } from '../data/blastVfx';
import { JOIN, KIN_UNIFORMS } from './unionShapes';

/**
 * What each element's thread looks like when it bursts (docs/combat-overhaul/COMBAT_ART_DIRECTION.md): the drawing half of
 * `blastView.ts`. One floor and one crown program for all of them, so ten elements cost two shader compiles; `uWeave` picks
 * the branch and is the same for the whole mesh. All write premultiplied color: `rgb` is added, `a` covers what is behind.
 */
export const WEAVES: readonly BlastWeave[] = ['thread', 'flame', 'crystal', 'branch', 'bubble', 'rune', 'hollow', 'ray', 'coil', 'splash', 'sprout'];

/** The floor sheet reaches a little past the radius, for the dust the front pushes. */
export const SHEET = 1.12;

export const defineIds = (names: readonly string[]): string => names.map((w, i) => `#define ${w.toUpperCase()} ${i}`).join('\n');

/** The parts every painted shape is drawn with (here, threatShapes.ts, boltShapes.ts, fieldShapes.ts). `uSeed` is a uniform or a define. */
export const NOISE = /* glsl */ `
// A different factor and offset per axis: with the same one, x and y can be swapped, and every blast was a mirror image of
// itself across the camera's own axis (KZS-093).
float hash( vec3 p ) { p = fract( p * vec3( 0.3183099, 0.3678794, 0.2971411 ) + vec3( 0.1, 0.37, 0.71 ) ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float noise( vec3 x ) {
  x.xy += uSeed * vec2( 1.37, -2.11 );
  vec3 i = floor( x ), w = fract( x );
  w = w * w * ( 3.0 - 2.0 * w );
  return mix(
    mix( mix( hash( i ), hash( i + vec3( 1, 0, 0 ) ), w.x ), mix( hash( i + vec3( 0, 1, 0 ) ), hash( i + vec3( 1, 1, 0 ) ), w.x ), w.y ),
    mix( mix( hash( i + vec3( 0, 0, 1 ) ), hash( i + vec3( 1, 0, 1 ) ), w.x ), mix( hash( i + vec3( 0, 1, 1 ) ), hash( i + vec3( 1, 1, 1 ) ), w.x ), w.y ),
    w.z );
}
const float TURN = 6.2831853;
/** Straight steps between random heights: the zigzag of a spark. */
float zig( float x, float s ) { float i = floor( x ); return mix( hash( vec3( i, s, 1.7 ) ), hash( vec3( i + 1.0, s, 1.7 ) ), fract( x ) ); }`;

export const LETTER = /* glsl */ `
float stroke( vec2 p, vec2 a, vec2 b ) { vec2 q = p - a, e = b - a; return length( q - e * clamp( dot( q, e ) / dot( e, e ), 0.0, 1.0 ) ); }
/** A letter of the Loom: stitches between six pins, three to five of them chosen by the number. */
float letter( vec2 p, float h ) {
  float l = stroke( p, vec2( 0.0, -0.42 ), vec2( 0.0, 0.42 ) ) + step( h, 0.35 ) * 9.0;
  l = min( l, stroke( p, vec2( -0.3, 0.3 ), vec2( 0.3, -0.05 ) ) + step( fract( h * 7.0 ), 0.4 ) * 9.0 );
  l = min( l, stroke( p, vec2( 0.3, 0.38 ), vec2( -0.3, 0.02 ) ) + step( fract( h * 13.0 ), 0.5 ) * 9.0 );
  l = min( l, stroke( p, vec2( -0.3, -0.4 ), vec2( 0.3, -0.18 ) ) + step( fract( h * 29.0 ), 0.35 ) * 9.0 );
  l = min( l, stroke( p, vec2( -0.3, -0.4 ), vec2( -0.3, 0.3 ) ) + step( fract( h * 41.0 ), 0.6 ) * 9.0 );
  return smoothstep( 0.11, 0.05, l );
}`;

export const PLATES = /* glsl */ `
vec2 plateAt;
/** Uneven plates: distance to the nearest center (left in plateAt), how far the second one is behind it, and the plate's own number. */
vec3 plates( vec2 p ) {
  vec2 i = floor( p );
  float f1 = 9.0, f2 = 9.0, id = 0.0;
  for ( int y = -1; y <= 1; y++ ) for ( int x = -1; x <= 1; x++ ) {
    vec2 c = i + vec2( float( x ), float( y ) );
    float h = hash( vec3( c, uSeed ) );
    vec2 o = c + vec2( h, hash( vec3( c, uSeed + 5.0 ) ) ) * 0.8 + 0.1;
    float l = length( o - p );
    if ( l < f1 ) { f2 = f1; f1 = l; id = h; plateAt = o; } else f2 = min( f2, l );
  }
  return vec3( f1, f2 - f1, id );
}`;

export const REACH = /* glsl */ `
uniform vec4 uReach[16];      // 64 directions, 4 to a vector: how far it gets before a wall (share of the radius)
float reach( vec2 d ) {
  float a = atan( d.y, d.x ) / 6.2831853 * 64.0 + 64.0;
  int i = int( floor( a ) ) % 64, j = ( i + 1 ) % 64;
  return mix( uReach[ i / 4 ][ i % 4 ], uReach[ j / 4 ][ j % 4 ], fract( a ) );
}`;

export const HELPERS = /* glsl */ `
uniform int uWeave;
uniform float uFront;
uniform float uSeed;
uniform float uTime;
${NOISE}
${REACH}
${PLATES}
${LETTER}`;

const COMMON = `${defineIds(WEAVES)}
${HELPERS}`;

export const PAINT = /* glsl */ `
uniform vec3 uHot;
uniform vec3 uBody;
uniform vec3 uEdge;
/** Three flat tones with short steps between them, like the painted creatures. */
vec3 paint( float heat ) { return mix( mix( uEdge, uBody, smoothstep( 0.12, 0.3, heat ) ), uHot, smoothstep( 0.55, 0.78, heat ) ); }`;

export const FLOOR_VERT = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xz * ${SHEET.toFixed(2)}; gl_Position = projectionMatrix * modelViewMatrix * vec4( position.x * ${SHEET.toFixed(2)}, 0.0, position.z * ${SHEET.toFixed(2)}, 1.0 ); }`;

export const FLOOR_FRAG = /* glsl */ `
varying vec2 vP;
uniform float uMark;          // 1 when it bursts, 0 when the floor has forgotten it
uniform float uPush;          // 1 while the front runs, 0 after
uniform float uSketch;        // above 0: the preparation, 0 to 1, instead of a blast
${COMMON}
${PAINT}
vec3 color = vec3( 0.0 );
float cover = 0.0;
void lay( vec3 c, float a, float dark ) { color = mix( color, c, a ); cover = max( cover, a * dark ); }
${KIN_UNIFORMS}
${JOIN}
/** Raw Weave and fire: a torn front, then fallen threads or a burning floor and its scorch. */
void weaveFloor( float r, vec2 d ) {
  // The front: lobes of different lengths, torn behind, darker where it lifts the floor.
  float lobes = noise( vec3( d * 2.1, uSeed ) ) * 0.62 + noise( vec3( d * 6.3, uSeed + 9.0 ) ) * 0.38;
  float edge = uFront * mix( 1.0, 0.72 + 0.28 * lobes, smoothstep( 0.25, 0.7, uFront ) );
  float wide = mix( 0.2, 0.34, lobes ) * ( 1.0 - 0.35 * uFront );
  float body = smoothstep( edge, edge - 0.03, r ) * smoothstep( edge - wide, edge - wide * 0.25, r );
  float torn = noise( vec3( d * ( uWeave == FLAME ? 9.0 : 17.0 ), r * ( uWeave == FLAME ? 5.0 : 2.0 ) + uSeed ) );
  float bite = smoothstep( 0.0, 0.18, torn - ( 1.0 - uPush ) * 1.05 - ( uWeave == FLAME ? 0.45 * smoothstep( 0.55, 0.35, lobes ) : 0.0 ) );
  float front = body * bite;
  if ( front > 0.003 ) {
    float heat = smoothstep( edge - wide, edge, r ) * ( 0.45 + 0.55 * torn ) * ( 0.55 + 0.45 * uPush );
    color += paint( heat ) * front * ( 0.45 + 0.75 * heat );
    cover = max( cover, front * 0.6 );
  }
  // The knot where it burst, gone within the first instants.
  float core = smoothstep( 0.42, 0.0, r + ( torn - 0.5 ) * 0.22 ) * smoothstep( uWeave == FLAME ? 0.15 : 0.55, 1.0, uPush );
  color += uHot * core * 0.7;
  cover = max( cover, core * 0.5 );
  // What stays.
  float away = noise( vec3( vP * 3.4, uSeed ) ) * 0.55 + noise( vec3( vP * 8.5, uSeed + 4.0 ) ) * 0.45;
  if ( uWeave == FLAME ) {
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
}
/** Ice: plates of frost lock into place one after another, bright along the cracks, and let go one by one. */
void crystalFloor( float r, vec2 d ) {
  vec3 c = plates( vP * 4.2 );
  // Whole plates or none: the edge is broken glass, never a circle, and the middle melts first.
  float far = length( plateAt ) / 4.2, wild = fract( c.z * 13.0 );
  float here = smoothstep( 0.0, 0.05, uFront * 0.98 - far - 0.3 * wild * smoothstep( 0.35, 0.8, far ) ) * smoothstep( 0.0, 0.1, uMark * 1.5 - 0.15 - 0.55 * wild - 0.5 * ( 1.0 - far ) );
  float crack = smoothstep( 0.1, 0.03, c.y );
  float rays = smoothstep( 0.1, 0.0, abs( noise( vec3( d * 5.0, uSeed ) ) - 0.5 ) ) * smoothstep( 0.9, 0.2, r );
  lay( paint( 0.1 + 0.26 * c.z + 0.15 * rays ) * 0.42, here, 0.55 );
  lay( paint( 0.5 + 0.5 * uPush ), here * crack * ( 0.35 + 0.65 * smoothstep( 0.2, 0.9, uMark ) ), 0.6 );
}
/** Lightning: jagged branches that jump twice, then hold still and burn into the floor. */
void branchFloor( float r, float ang ) {
  float strike = floor( min( uTime, 0.13 ) / 0.06 ) + uSeed;
  float light = smoothstep( 0.35, 1.0, uMark ), near = 0.0, thin = 0.0;
  for ( int k = 0; k < 2; k++ ) {
    float n = k == 0 ? 7.0 : 15.0, s = strike + float( k ) * 17.0;
    float a = ang / TURN * n + s, cell = floor( a ), h = hash( vec3( mod( cell, n ), s, 2.0 ) );
    float from = k == 0 ? 0.0 : 0.3 + 0.3 * h, to = k == 0 ? 0.75 + 0.25 * h : from + 0.2 + 0.25 * h;
    if ( k == 1 && h < 0.35 ) continue;
    float off = ( zig( r * 8.0 + h * 9.0, cell + s ) - 0.5 ) * 0.7 + ( zig( r * 21.0, cell + s + 3.0 ) - 0.5 ) * 0.22 + ( k == 1 ? ( r - from ) * ( h - 0.6 ) * 2.0 : 0.0 );
    float l = abs( fract( a ) - 0.5 - off * smoothstep( 0.0, 0.2, r ) ) * r * TURN / n;
    float on = step( from, r ) * smoothstep( to, to - 0.06, r ) * step( r, uFront );
    float w = ( k == 0 ? 0.03 : 0.018 ) * ( 1.15 - r * 0.7 );
    near = max( near, on * smoothstep( w * 4.0, 0.0, l ) );
    thin = max( thin, on * smoothstep( w, w * 0.45, l ) );
  }
  float burnt = smoothstep( 0.0, 0.35, uMark );
  lay( uEdge * 0.35, near * burnt * 0.8, 0.75 );
  lay( paint( 0.4 ) * 0.8, near * light * 0.7, 0.35 );
  lay( paint( 0.25 + 0.75 * light ), thin * burnt * ( 0.3 + 0.7 * light ), 0.8 );
}
/** Poison: a thick pool with a raised lip; bubbles swell in it and pop while it draws back. */
void bubbleFloor( float r, vec2 d ) {
  float lip = 0.5 + 0.55 * noise( vec3( d * 2.1, uSeed ) ) - 0.1 * noise( vec3( d * 4.0, uSeed + uTime * 0.7 ) );
  float left = min( uFront, 0.3 + uMark * 1.3 ) * lip - r;
  float pool = smoothstep( 0.0, 0.025, left ) * smoothstep( 0.0, 0.22, uMark );
  vec3 c = plates( vP * 5.0 );
  float age = fract( c.z * 7.0 + uTime * ( 0.8 + c.z ) );
  float size = 0.42 * sqrt( age ) * step( 0.35, fract( c.z * 11.0 ) );
  float ball = smoothstep( size, size - 0.05, c.x ) * step( age, 0.9 );
  float skin = smoothstep( 0.1, 0.0, abs( c.x - size + 0.05 ) ) * step( 0.05, size ) * step( age, 0.9 );
  float swirl = noise( vec3( vP * 3.0 + d * uTime * 0.3, uSeed ) );
  lay( paint( 0.08 + 0.16 * swirl ) * 0.55, pool, 0.7 );
  lay( paint( 0.34 ), pool * smoothstep( 0.09, 0.02, left ) * 0.9, 0.8 );
  lay( paint( 0.2 ), pool * ball * 0.7, 0.8 );
  lay( paint( 0.62 ), pool * skin * 0.8, 0.6 );
}
/** Arcane: three bands of letters written around the burst, each turning at its own pace, unwritten letter by letter. */
void runeFloor( float r, float ang ) {
  for ( int k = 0; k < 3; k++ ) {
    float f = float( k ), at = uFront * ( 0.3 + 0.29 * f ), n = 8.0 + 7.0 * f, wide = 0.095;
    float a = ( ang + ( uTime + 0.35 * uPush ) * ( k == 1 ? -0.9 : 0.55 + 0.2 * f ) ) / TURN * n;
    float cell = mod( floor( a ), n ), h = hash( vec3( cell, uSeed + f * 3.0, 4.0 ) );
    float on = smoothstep( 0.0, 0.06, uMark * 1.25 - 0.1 - h * 0.85 ) * step( 0.14, h );
    float v = ( r - at ) / wide;
    float ink = letter( vec2( ( fract( a ) - 0.5 ) * r * TURN / n / wide, v ) * 0.62, h ) * step( abs( v ), 0.8 );
    float line = smoothstep( 0.13, 0.05, abs( abs( v ) - 0.95 ) ) * step( 0.3, fract( h * 5.0 ) );
    lay( uEdge * 0.5, on * smoothstep( 1.05, 0.9, abs( v ) ) * 0.45, 0.8 );
    lay( paint( 0.36 + 0.3 * uPush ), on * max( ink, line * 0.6 ), 0.75 );
  }
  float knot = smoothstep( 0.2, 0.0, r ) * uPush * uPush;
  lay( uHot, knot * 0.6, 0.5 );
}
/** Shadow: the light is taken away first, out to the edge, and the hole then closes from outside. */
void hollowFloor( float r, vec2 d ) {
  float pull = noise( vec3( d * 4.5, r * 2.2 + uTime * 1.6 + uSeed ) ) * 0.65 + noise( vec3( d * 11.0, r * 3.0 + uTime * 2.4 + uSeed ) ) * 0.35;
  float rim = min( uFront, pow( uMark, 0.7 ) * 1.15 ) * ( 0.72 + 0.5 * pull ) - r;
  float hole = smoothstep( 0.0, 0.05, rim );
  lay( uEdge * 0.3, hole * ( 0.6 + 0.4 * smoothstep( 0.0, 0.3, rim ) ), 0.88 );
  float vein = smoothstep( 0.12, 0.0, abs( pull - 0.5 ) ) * smoothstep( 0.1, 0.6, r );
  lay( paint( 0.3 ), hole * vein * 0.45, 0.6 );
  lay( paint( 0.35 + 0.4 * uPush ), smoothstep( 0.0, 0.02, rim ) * smoothstep( 0.075, 0.02, rim ) * smoothstep( 0.0, 0.15, uMark ), 0.6 );
}
/** Light: fine rays of uneven length that open like a fan and thin out to threads of gold. */
void rayFloor( float r, float ang ) {
  float body = 0.0, heart = 0.0;
  for ( int k = 0; k < 2; k++ ) {
    float n = k == 0 ? 11.0 : 19.0;
    float a = ( ang + ( k == 0 ? 0.22 : -0.3 ) * ( 1.0 - uPush ) ) / TURN * n + uSeed;
    float h = hash( vec3( mod( floor( a ), n ), uSeed, float( k ) + 6.0 ) ), g = fract( h * 17.0 );
    float to = uFront * ( 0.5 + 0.5 * h );
    float w = ( 0.12 + 0.3 * g ) * max( 0.0, 1.0 - r / to ) * ( 0.12 + 0.88 * uMark * uMark ) + 0.008 / ( r + 0.1 );
    float l = abs( fract( a ) - 0.5 );
    float on = step( r, to ) * smoothstep( 0.05, 0.16, r ) * smoothstep( 0.0, 0.3, uMark - 0.25 * g );
    body = max( body, on * smoothstep( w, w * 0.7, l ) );
    heart = max( heart, on * smoothstep( w * 0.5, w * 0.1, l ) * smoothstep( to, to * 0.4, r ) );
  }
  lay( paint( 0.12 ) * 0.8, body, 0.35 );
  lay( paint( 0.4 + 0.35 * uPush ), heart * ( 0.3 + 0.7 * uMark ), 0.45 );
  float arc = smoothstep( 0.016, 0.005, abs( r - uFront * 0.86 ) ) * step( 0.56, noise( vec3( cos( ang ) * 3.0, sin( ang ) * 3.0, uSeed ) ) );
  lay( paint( 0.5 ), arc * smoothstep( 0.35, 0.9, uMark ), 0.4 );
}
/** Gravity: the floor dents, and everything on it winds inward, faster toward the middle. */
void coilFloor( float r, float ang ) {
  float size = min( uFront, 0.12 + 1.05 * uMark );
  float in_ = smoothstep( size, size - 0.12, r );
  float wind = ( ang + 2.6 * log( r + 0.06 ) + uTime * 4.2 ) / TURN * 4.0;
  float uneven = noise( vec3( cos( ang ) * 1.5, sin( ang ) * 1.5, uSeed + uTime ) );
  float arm = smoothstep( 0.34, 0.08, abs( fract( wind ) - 0.5 ) + 0.16 * uneven );
  float hair = smoothstep( 0.2, 0.06, abs( fract( wind * 3.0 + uneven ) - 0.5 ) );
  float fade = smoothstep( 0.0, 0.3, uMark );
  lay( uEdge * 0.35, in_ * fade * ( 0.35 + 0.5 * smoothstep( 0.7, 0.0, r ) ), 0.85 );
  lay( paint( 0.22 ), in_ * hair * fade * 0.5, 0.5 );
  lay( paint( 0.3 + 0.35 * uPush + 0.25 * smoothstep( 0.5, 0.1, r ) ), in_ * arm * fade * smoothstep( 0.02, 0.15, r ) * 0.85, 0.6 );
  lay( uEdge * 0.1, smoothstep( 0.13, 0.08, r ) * fade, 0.95 );
}
/** Blood: a burst of drops, long ones first, wet at once and dark as they dry. */
void splashFloor( float r, vec2 d, float ang ) {
  float wet = 0.0, shine = 0.0;
  for ( int k = 0; k < 3; k++ ) {
    float n = 9.0 + 6.0 * float( k );
    float a = ang / TURN * n + uSeed + float( k ) * 0.37, cell = mod( floor( a ), n );
    float h = hash( vec3( cell, uSeed, float( k ) + 8.0 ) ), g = fract( h * 23.0 );
    float at = ( 0.3 + 0.62 * h ) * uFront, size = ( 0.075 - 0.016 * float( k ) ) * ( 0.6 + 0.8 * g );
    vec2 q = vec2( ( r - at ) * ( r < at ? 0.42 : 1.0 ), ( fract( a ) - 0.5 - ( g - 0.5 ) * 0.4 ) * r * TURN / n );
    float drop = length( q );
    float tail = r < at ? abs( q.y ) + 0.012 * ( 1.0 - r / at ) : 9.0;
    float in_ = max( smoothstep( size, size - 0.018, drop ), smoothstep( size * 0.34, size * 0.2, tail ) * step( 0.4, g ) );
    wet = max( wet, in_ );
    shine = max( shine, smoothstep( size * 0.35, size * 0.15, length( q - vec2( 0.0, size * 0.35 ) ) ) );
  }
  float lobes = noise( vec3( d * 2.6, uSeed ) );
  wet = max( wet, smoothstep( 0.0, 0.03, uFront * ( 0.2 + 0.26 * lobes ) - r ) );
  wet *= smoothstep( 0.0, 0.25, uMark - 0.3 * noise( vec3( vP * 5.0, uSeed ) ) );
  lay( paint( 0.08 + 0.2 * uMark * uMark ) * ( 0.45 + 0.5 * uMark ), wet, 0.9 );
  lay( paint( 0.7 ), wet * shine * smoothstep( 0.45, 0.9, uMark ), 0.7 );
}
/** Nature: runners creep out from the seed and unfold leaves left and right; they wither from the tip. */
void sproutFloor( float r, float ang ) {
  float grown = uFront * 1.05, stem = 0.0, leaf = 0.0, rib = 0.0;
  for ( int k = 0; k < 2; k++ ) {
    float n = k == 0 ? 6.0 : 5.0;
    float a = ang / TURN * n + uSeed + float( k ) * 0.5, cell = mod( floor( a ), n );
    float h = hash( vec3( cell, uSeed, float( k ) + 9.0 ) );
    float to = ( k == 0 ? 0.78 + 0.22 * h : 0.4 + 0.25 * h ) * min( grown, 0.25 + uMark * 1.6 );
    float side = ( fract( a ) - 0.5 - sin( r * 7.0 + h * TURN ) * 0.15 * smoothstep( 0.05, 0.4, r ) ) * r * TURN / n;
    stem = max( stem, smoothstep( 0.022, 0.012, abs( side ) - 0.006 * ( 1.0 - r ) ) * step( r, to ) );
    float step_ = 0.13, i = floor( r / step_ ), hand = mod( i, 2.0 ) * 2.0 - 1.0;
    vec2 q = vec2( r - ( i + 0.35 ) * step_, side * hand );
    q = vec2( q.x * 0.6 + q.y * 0.8, q.y * 0.6 - q.x * 0.8 );
    float open_ = smoothstep( 0.0, 0.15, to - ( i + 0.5 ) * step_ ) * step( 0.5, i );
    float along = clamp( q.x / ( 0.135 * open_ + 0.001 ), 0.0, 1.0 );
    float half_ = 0.042 * open_ * sin( 3.14159 * pow( along, 0.75 ) );
    leaf = max( leaf, smoothstep( half_, half_ - 0.008, abs( q.y ) ) * step( 0.0, q.x ) * step( along, 0.999 ) );
    rib = max( rib, smoothstep( 0.009, 0.003, abs( q.y ) ) * step( 0.0, q.x ) * step( along, 0.9 ) );
  }
  float live = smoothstep( 0.15, 0.7, uMark ), fade = smoothstep( 0.0, 0.2, uMark );
  lay( uEdge * 0.4, smoothstep( 0.5, 0.0, r ) * fade * 0.35, 0.6 );
  lay( paint( 0.12 + 0.12 * live ), stem * fade, 0.9 );
  lay( paint( 0.14 + 0.2 * live + 0.25 * uPush ), leaf * fade, 0.92 );
  lay( paint( 0.4 + 0.3 * live ), leaf * rib * fade * 0.7, 0.8 );
}
void main() {
  float r = length( vP );
  vec2 d = vP / max( r, 0.0001 );
  float stop = min( 1.0, reach( d ) );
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
  float ang = atan( vP.y, vP.x );
  if ( uWeave <= FLAME ) weaveFloor( r, d );
  else if ( uWeave == CRYSTAL ) crystalFloor( r, d );
  else if ( uWeave == BRANCH ) branchFloor( r, ang );
  else if ( uWeave == BUBBLE ) bubbleFloor( r, d );
  else if ( uWeave == RUNE ) runeFloor( r, ang );
  else if ( uWeave == HOLLOW ) hollowFloor( r, d );
  else if ( uWeave == RAY ) rayFloor( r, ang );
  else if ( uWeave == COIL ) coilFloor( r, ang );
  else if ( uWeave == SPLASH ) splashFloor( r, d, ang );
  else sproutFloor( r, ang );
  // Thin things take it whole, a branch or a ray at a time.
  join( vP * ( uWeave == BRANCH || uWeave == RAY ? 2.6 : 5.0 ), uTime, smoothstep( 0.0, 0.25, uMark ) );
  float inside = smoothstep( stop, stop - 0.02, r );
  if ( inside * max( cover, color.r + color.g + color.b ) < 0.004 ) discard;
  gl_FragColor = vec4( color * inside, cover * inside );
}`;

export const CROWN_VERT = /* glsl */ `
attribute float aRing;        // 0: the crown behind the front, 1: the plume in the middle
varying vec2 vDir;
varying float vUp;
varying float vRing;
varying float vTall;
uniform float uHeight;        // now, in shares of the radius
uniform float uLean;
${COMMON}
void main() {
  vec2 d = position.xz;
  float v = position.y;
  float lobe = noise( vec3( d * 2.6 + aRing * 7.0, uSeed + 3.0 ) );
  float stop = min( 1.0, reach( d ) );
  float base = aRing > 0.5 ? 0.12 + 0.1 * uFront : uFront * ( 0.62 + 0.16 * lobe );
  if ( uWeave == FLAME ) {
    // Flames gather in clumps at uneven distances, a second, shorter row of them inside the first.
    float clump = noise( vec3( d * 1.7, uSeed + 21.0 ) );
    base = aRing > 0.5 ? uFront * ( 0.1 + 0.42 * clump ) : uFront * ( 0.42 + 0.5 * clump );
  }
  float tall = ( aRing > 0.5 ? ( uWeave == FLAME ? 1.0 : 1.45 ) : 0.55 + 0.75 * lobe ) * uHeight;
  // Licks of flame bend and straighten; a snapped thread whips over and falls outward.
  float sway = ( noise( vec3( d * 3.1, uTime * ( uWeave == FLAME ? 5.5 : 3.0 ) + uSeed ) ) - 0.5 ) * v;
  float whip = uWeave == FLAME ? v * v : v * v * ( 0.4 + 1.5 * uFront * lobe );
  float up = uWeave == FLAME ? v : v - 0.35 * v * v * uFront;
  float turn = 0.0;
  if ( uWeave >= CRYSTAL ) {
    // Pieces that keep their own shape: every vertex of a piece moves with the piece, not with its neighbor.
    float n = aRing > 0.5 ? 5.0 : ( uWeave == RUNE ? 18.0 : 12.0 );
    float cell = floor( mod( atan( d.y, d.x ) / TURN * n + n + 0.01, n ) );
    float h = hash( vec3( cell, uSeed, 5.0 + aRing ) ), g = hash( vec3( cell, uSeed, 11.0 + aRing ) );
    base = aRing > 0.5 ? 0.1 + 0.12 * h * uFront : uFront * ( 0.4 + 0.42 * h );
    tall = ( aRing > 0.5 ? 1.0 + 0.3 * g : 0.5 + 0.6 * g ) * uHeight * clamp( uFront * 1.7 - 0.6 * h, 0.05, 1.0 );
    whip = v * ( 0.5 + 0.8 * h );
    up = v;
    if ( uWeave == RUNE ) { base = aRing > 0.5 ? 0.16 : uFront * 0.8; tall = ( aRing > 0.5 ? 1.25 : 0.62 ) * uHeight; whip = 0.0; turn = uTime * ( aRing > 0.5 ? -1.1 : 0.7 ); sway = 0.0; }
    else if ( uWeave == HOLLOW ) { base = uFront * ( aRing > 0.5 ? 0.45 : 0.72 + 0.2 * lobe ); tall = ( 0.6 + 0.7 * lobe ) * uHeight; whip = v * v; sway *= 0.7; }
    else if ( uWeave == COIL ) { base = uFront * ( aRing > 0.5 ? 0.4 : 0.85 ); whip = v; turn = v * 1.5 + uTime * 3.0; tall = uHeight * ( aRing > 0.5 ? 1.2 : 0.8 ); sway = 0.0; }
    else if ( uWeave == SPLASH ) { whip = v * ( 0.6 + 0.8 * h ) * ( 0.35 + uFront ); up = v * 1.5 - v * v * min( 1.5, 0.5 + uTime * 2.6 ); sway = 0.0; }
    else if ( uWeave == SPROUT ) { whip = v * v * ( 0.6 + 0.8 * h ); up = v - 0.3 * v * v; sway *= 0.5; }
    else if ( uWeave != BUBBLE ) sway = 0.0;
  }
  float out_ = clamp( base + ( aRing > 0.5 ? 0.35 : 1.0 ) * uLean * whip + sway * 0.12, 0.02, stop * 0.98 );
  vec2 side = vec2( -d.y, d.x ) * sway * ( uWeave == FLAME ? 0.24 : 0.34 );
  vDir = d; vUp = v; vRing = aRing; vTall = lobe;
  vec2 o = mat2( cos( turn ), sin( turn ), -sin( turn ), cos( turn ) ) * d * out_ + side;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( o.x, tall * max( up, 0.0 ), o.y, 1.0 );
}`;

export const CROWN_FRAG = /* glsl */ `
varying vec2 vDir;
varying float vUp;
varying float vRing;
varying float vTall;
uniform float uTorn;          // 0 whole, 1 gone
${COMMON}
${PAINT}
vec3 color = vec3( 0.0 );
float cover = 0.0;
${KIN_UNIFORMS}
${JOIN}
/** One standing piece of the crown: x runs across it (-0.5 to 0.5), h and g are its own two numbers. */
void piece( float x, float h, float g, out float heat ) {
  float v = vUp;
  heat = 0.0;
  cover = 0.0;
  if ( uWeave == CRYSTAL ) {
    // A leaning splinter with a ridge: one face in the light, one in the shade. It cracks apart from the tip.
    float half_ = ( 0.2 + 0.16 * g ) * ( 1.0 - v );
    float bit = hash( vec3( floor( x * 9.0 + v * 4.0 ), floor( v * 6.0 - x * 5.0 ), h + uSeed ) );
    if ( abs( x ) > half_ || g < 0.12 || bit * 0.75 + ( 1.0 - v ) * 0.3 < uTorn * 1.1 ) discard;
    float ridge = ( h - 0.5 ) * 0.22 * ( 1.0 - v );
    heat = x > ridge ? 0.44 + 0.3 * v : 0.16 + 0.1 * v;
    heat += 0.4 * smoothstep( 0.03, 0.0, abs( x - ridge ) ) + 0.25 * smoothstep( 0.05, 0.0, half_ - abs( x ) );
    cover = 0.92;
  } else if ( uWeave == BRANCH ) {
    // A spark climbing: straight steps, thin, gone all at once.
    float s = h * 9.0 + floor( min( uTime, 0.13 ) / 0.06 ) * 5.0 + uSeed;
    float l = abs( x - ( zig( v * 5.0, s ) - 0.5 ) * 0.75 - ( zig( v * 13.0, s + 2.0 ) - 0.5 ) * 0.2 );
    float w = ( vRing > 0.5 ? 0.07 : 0.1 ) * ( 1.1 - v );
    if ( g < 0.25 || uTorn > 0.3 + 0.6 * h || l > w * 2.6 ) discard;
    float thin = smoothstep( w, w * 0.5, l );
    heat = mix( 0.3, 1.0, thin );
    cover = mix( 0.22 * smoothstep( w * 2.6, w, l ), 0.9, thin );
  } else if ( uWeave == BUBBLE ) {
    // Thick drops thrown up on a neck that thins until the head lets go.
    float top = 0.62 + 0.33 * h, size = 0.15 + 0.11 * g;
    float neck = ( 0.1 - 0.3 * uTorn ) * ( 1.0 - 0.5 * v ) + 0.16 * smoothstep( 0.3, 0.0, v );
    vec2 q = vec2( x, ( v - top + 0.15 ) * 1.1 );
    float head = length( q ) - size * ( 1.0 - 0.8 * smoothstep( 0.55, 1.0, uTorn ) );
    if ( g < 0.15 || ( head > 0.0 && ( abs( x ) > neck || v > top ) ) ) discard;
    float shine = smoothstep( 0.1, 0.04, length( q - vec2( -0.06, 0.05 ) ) );
    heat = 0.2 + 0.22 * smoothstep( 0.1, -0.05, x ) + 0.6 * shine;
    cover = 0.88;
  } else if ( uWeave == RUNE ) {
    // Letters that stand up from the band, and a column of them climbing in the middle.
    float line = vRing > 0.5 ? v * 3.0 - uTime * 1.6 : v;
    float id = fract( h * 3.7 + floor( line ) * 0.37 );
    vec2 q = vec2( x * ( vRing > 0.5 ? 1.5 : 0.95 ), fract( line ) - 0.5 );
    float ink = letter( q, id );
    if ( ink < 0.05 || id < uTorn * 1.15 || ( vRing < 0.5 && g < 0.3 ) ) discard;
    heat = 0.58 - 0.25 * uTorn;
    cover = ink * 0.85 * ( vRing > 0.5 ? smoothstep( 1.0, 0.7, v ) : 1.0 );
  } else if ( uWeave == HOLLOW ) {
    // Tongues with nothing in them: dark inside, violet only where they end.
    if ( vRing > 0.5 ) discard;
    float n = noise( vec3( vDir * 4.4, v * 1.5 - uTime * 2.4 + uSeed ) ) * 0.65 + noise( vec3( vDir * 10.0, v * 3.2 - uTime * 3.8 + uSeed ) ) * 0.35;
    float left = n - v * 0.55 + 0.08 - ( 1.0 - vTall ) * 0.15 - uTorn * 0.75 - 0.35 * smoothstep( 0.55, 0.35, noise( vec3( vDir * 2.4, uSeed + 13.0 ) ) );
    if ( left < 0.0 ) discard;
    float rim = smoothstep( 0.075, 0.015, left );
    heat = 0.62 * rim;
    cover = 0.85 * smoothstep( 0.0, 0.25, v + 0.1 );
  } else if ( uWeave == RAY ) {
    // Blades of light standing on their point of departure, soft at the top.
    float half_ = ( 0.08 + 0.2 * g ) * smoothstep( -0.05, 0.35, v ) * ( 1.0 - 0.75 * v ) * ( 1.0 - 0.8 * uTorn );
    if ( abs( x ) > half_ || h < 0.2 ) discard;
    heat = 0.25 + 0.6 * smoothstep( half_, 0.0, abs( x ) ) * ( 1.0 - 0.6 * uTorn );
    cover = 0.55 * smoothstep( 0.55 + 0.45 * h, 0.1, v ) * ( 1.0 - uTorn );
  } else if ( uWeave == COIL ) {
    // Ribbons wound around the dent, thin at both ends.
    float half_ = 0.2 * sin( 3.14159 * min( 1.0, v * 1.02 ) ) * ( 1.0 - 0.6 * uTorn );
    if ( abs( x ) > half_ || g < 0.35 || uTorn > 0.5 + 0.5 * h ) discard;
    heat = 0.2 + 0.5 * smoothstep( half_, 0.0, abs( x + half_ * 0.4 ) );
    cover = 0.8;
  } else if ( uWeave == SPLASH ) {
    // A strand with a heavy head, torn into beads as it falls.
    float top = 0.95, size = 0.13 + 0.12 * g;
    vec2 q = vec2( x, ( v - 0.8 ) * 0.9 );
    float strand = ( 0.05 + 0.09 * v ) * ( 1.0 - 1.1 * uTorn ) * step( 0.25 + 0.5 * uTorn, 0.5 + 0.5 * sin( v * 17.0 + h * 20.0 ) + 0.3 );
    if ( g < 0.15 || v > top || ( length( q ) > size * ( 1.0 - 0.6 * uTorn ) && abs( x ) > strand ) ) discard;
    heat = 0.2 + 0.18 * smoothstep( 0.05, -0.1, x ) + 0.6 * smoothstep( 0.07, 0.02, length( q - vec2( -0.05, 0.05 ) ) );
    cover = 0.92;
  } else {
    // A young leaf with its rib, bent outward by its own weight; it is eaten from the edge as it withers.
    float top = 0.7 + 0.3 * h, t = v / top;
    float half_ = ( 0.18 + 0.16 * g ) * sin( 3.14159 * pow( min( t, 1.0 ), 0.65 ) ) + 0.03 * step( t, 0.4 );
    float bite = noise( vec3( x * 7.0, v * 6.0, h * 30.0 ) );
    if ( t > 1.0 || g < 0.12 || abs( x ) > half_ || bite + 0.25 < uTorn * 1.25 ) discard;
    float rib = smoothstep( 0.035, 0.01, abs( x ) );
    heat = ( x > 0.0 ? 0.32 : 0.18 ) + 0.35 * rib + 0.2 * smoothstep( 0.6, 1.0, t ) - 0.15 * uTorn;
    cover = 0.94;
  }
}
void main() {
  float heat;
  if ( uWeave == FLAME ) {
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
  } else if ( uWeave == THREAD ) {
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
  } else {
    float n = vRing > 0.5 ? 5.0 : ( uWeave == RUNE ? 18.0 : 12.0 );
    float a = mod( atan( vDir.y, vDir.x ) / TURN * n + n, n ), cell = floor( mod( a + 0.01, n ) ), x = a - cell - 0.5;
    float h = hash( vec3( cell, uSeed, 5.0 + vRing ) ), g = hash( vec3( cell, uSeed, 11.0 + vRing ) );
    piece( x, h, g, heat );
  }
  color = paint( heat ) * cover * ( 0.75 + 0.35 * heat );
  join( vec2( atan( vDir.y, vDir.x ) * 3.2, vUp * 3.4 ), uTime, 1.0 );
  gl_FragColor = vec4( color, cover );
}`;

