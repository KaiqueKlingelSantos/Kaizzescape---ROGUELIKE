import { STRAND } from '../data/boltVfx';
import { defineIds, LETTER, NOISE, WEAVES } from './blastShapes';
import { LOOK_READ, LOOK_VARYINGS } from './lookTexture';
import { JOIN } from './unionShapes';

/**
 * Lances and chains (strandView.ts): one sheet from point to point, facing the camera. `vQ.x` runs in meters along it and
 * `vQ.y` in half widths across: 1 is where the simulation stops hitting. Premultiplied color, like every painted shape.
 */
export const STRAND_VERT = /* glsl */ `
attribute vec4 aWay;          // from x, z, to x, z
attribute vec4 aLook;         // matter, second matter (0: none), seed, 1 for a chain
attribute vec4 aState;        // half width (m), what is left of it (1 to 0), meters before this piece, strength
varying vec2 vQ;
varying float vLong;
varying float vHalf;
varying float vLeft;
varying float vGain;
varying float vSeed;
varying float vFloor;
flat varying ivec3 vLook;
${LOOK_VARYINGS}
${LOOK_READ}
void main() {
  vec3 from = vec3( aWay.x, 0.9, aWay.y ), to = vec3( aWay.z, 0.9, aWay.w ), dir = to - from;
  vec3 eye = vec3( viewMatrix[ 0 ][ 2 ], viewMatrix[ 1 ][ 2 ], viewMatrix[ 2 ][ 2 ] );
  vLong = max( 0.01, length( dir ) ); dir /= vLong;
  vHalf = aState.x; vLeft = aState.y; vGain = aState.w; vSeed = aLook.z; vFloor = position.z;
  vLook = ivec3( aLook.x + 0.5, aLook.y + 0.5, aLook.w + 0.5 );
  readLook( vLook.x, vLook.y );
  float s = position.x * vLong;
  vec3 p;
  if ( position.z > 0.5 ) {
    vQ = vec2( s, position.y );
    p = vec3( from.x, 0.045, from.z ) + dir * s + vec3( -dir.z, 0.0, dir.x ) * position.y * ( vHalf * 1.6 + 0.4 );
  } else {
    float side = position.y * ${STRAND.sheet.toFixed(2)};
    vQ = vec2( s + aState.z, side );
    p = from + dir * s + normalize( cross( dir, eye ) ) * side * vHalf + eye * 0.25;
  }
  vLong += aState.z;
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`;

export const STRAND_FRAG = /* glsl */ `
varying vec2 vQ;
varying float vLong;
varying float vHalf;
varying float vLeft;
varying float vGain;
varying float vSeed;
varying float vFloor;
flat varying ivec3 vLook;
${LOOK_VARYINGS}
uniform float uTime;
uniform float uJump;
#define uSeed vSeed
#define KIN vLook.y
#define KIN_COLOR vKin
#define BOND_COLOR vBond
${defineIds(WEAVES)}
${NOISE}
${LETTER}
vec3 color = vec3( 0.0 );
float cover = 0.0;
int matter = 0;
vec3 paint( float heat ) { return mix( mix( vEdge, vBody, smoothstep( 0.12, 0.3, heat ) ), vHot, smoothstep( 0.55, 0.78, heat ) ); }
void lay( vec3 c, float a, float dark ) { color = mix( color, c, a ); cover = max( cover, a * dark ); }
${JOIN}
mat2 rot( float a ) { float c = cos( a ), s = sin( a ); return mat2( c, -s, s, c ); }
float leaf( vec2 p, float l, float w ) { float k = clamp( p.x / l, 0.0, 1.0 ); return w * pow( 4.0 * k * ( 1.0 - k ), 0.7 ) * step( 0.0, p.x ) * step( p.x, l ) - abs( p.y ); }

/** The strand itself: x in half widths along (it streams toward the foe), y across. */
void strand( vec2 q, float x, float t ) {
  float y = abs( q.y );
  if ( matter == THREAD ) {
    for ( int k = 0; k < 4; k++ ) {
      float f = float( k ), ph = x * 1.4 + f * 1.5708, at_ = sin( ph ) * 0.72;
      lay( paint( 0.42 + 0.32 * cos( ph ) ), smoothstep( 0.27, 0.17, abs( q.y - at_ ) ) * ( 0.6 + 0.4 * step( 0.0, cos( ph ) ) ), 0.75 );
    }
  } else if ( matter == FLAME ) {
    float n = noise( vec3( x * 0.55, q.y * 1.1, t * 2.0 ) ) * 0.62 + noise( vec3( x * 1.4, q.y * 2.6, t * 3.0 + 4.0 ) ) * 0.38;
    float heat = 1.02 - y * 0.62 + ( n - 0.5 ) * 1.25;
    lay( paint( heat - 0.3 ), smoothstep( 0.3, 0.4, heat ), 0.8 );
  } else if ( matter == CRYSTAL ) {
    // One long prism grown in lengths: two faces, a ridge, and the flaws where a length met the next.
    float w = 2.6, i = floor( x / w ), h = hash( vec3( i, vSeed, 1.0 ) ), cut = fract( x / w ) * w - 0.25 - q.y * ( h - 0.5 ) * 1.3;
    float edge = 0.78 + 0.2 * h - y, ridge = q.y - ( h - 0.5 ) * 0.5;
    lay( paint( ridge > 0.0 ? 0.4 + 0.12 * h : 0.2 ), smoothstep( 0.0, 0.05, edge ), 0.75 );
    lay( paint( 0.72 ), smoothstep( 0.1, 0.03, min( abs( ridge ), abs( cut ) * 0.9 ) ) * step( 0.0, edge ), 0.6 );
    lay( paint( 0.7 ), smoothstep( 0.1, 0.03, abs( edge - 0.05 ) ), 0.6 );
  } else if ( matter == BRANCH ) {
    float jump = floor( t * uJump );
    for ( int k = 0; k < 3; k++ ) {
      float f = float( k ), at_ = ( zig( x * ( 0.45 + 0.35 * f ), vSeed + jump * 3.0 + f * 7.0 ) - 0.5 ) * 1.7, d = abs( q.y - at_ );
      lay( paint( 0.2 ), smoothstep( 0.42, 0.12, d ) * 0.5, 0.4 );
      lay( paint( 1.0 - 0.3 * f ), smoothstep( 0.17 - 0.04 * f, 0.06, d ) * ( f < 0.5 ? 1.0 : step( 0.35, hash( vec3( floor( x * 0.5 ), jump, f ) ) ) ), 0.45 );
    }
  } else if ( matter == BUBBLE || matter == SPLASH ) {
    bool blood = matter == SPLASH;
    float w = 0.72 + 0.2 * sin( x * 0.9 + vSeed ) + 0.16 * sin( x * 2.3 ) + ( blood ? 0.0 : 0.1 ) - y, n = noise( vec3( x * ( blood ? 0.35 : 0.7 ), q.y * 1.8, t ) );
    // Round: dark along both sides, a wet line of light along the upper one.
    lay( paint( 0.3 - 0.2 * y * y + 0.16 * ( n - 0.5 ) + 0.06 * q.y ), smoothstep( 0.0, 0.08, w ), 0.88 );
    lay( paint( 0.72 ), smoothstep( 0.09, 0.02, abs( w - 0.3 ) ) * step( 0.0, q.y ) * smoothstep( 0.35, 0.6, n ), 0.6 );
    float s = x * ( blood ? 0.5 : 0.75 ), h = hash( vec3( floor( s ), vSeed, 4.0 ) );
    vec2 p = vec2( fract( s ) - 0.5, ( q.y - ( h - 0.5 ) * 1.0 ) * ( blood ? 1.4 : 0.75 ) );
    float l = length( p * vec2( blood ? 0.8 : 1.35, 1.0 ) ) - 0.3 * h;
    if ( blood ) lay( paint( 0.8 ), smoothstep( 0.03, -0.03, l + 0.12 ) * step( 0.0, w ) * 0.8, 0.5 );
    else { lay( paint( 0.42 ), smoothstep( 0.02, -0.02, l ) * step( 0.0, w ), 0.7 ); lay( paint( 0.85 ), smoothstep( 0.07, 0.02, abs( l + 0.05 ) ) * step( 0.0, w ) * step( p.y, 0.05 ), 0.5 ); }
  } else if ( matter == RUNE ) {
    lay( vEdge, smoothstep( 1.0, 0.9, y ) * 0.75, 0.75 );
    lay( paint( 0.55 ), smoothstep( 0.12, 0.05, abs( y - 0.92 ) ) * step( 0.2, fract( x * 0.22 + step( 0.0, q.y ) * 0.4 ) ), 0.6 );
    float s = x * 0.55, h = hash( vec3( floor( s ), vSeed, 6.0 ) );
    lay( paint( 0.9 ), letter( vec2( ( fract( s ) - 0.5 ) * 1.05, q.y * 0.62 ), h ), 0.6 );
  } else if ( matter == HOLLOW ) {
    float n = noise( vec3( x * 0.5, q.y * 1.4, t * 1.4 ) ), w = 0.95 - 0.5 * n - y;
    lay( mix( vEdge, vBody, 0.18 + 0.3 * n ), smoothstep( -0.12, 0.12, w + 0.2 ), 0.9 );
    lay( paint( 0.72 ), smoothstep( 0.1, 0.02, abs( w ) ), 0.55 );
  } else if ( matter == RAY ) {
    float row = floor( q.y * 4.0 ), h = hash( vec3( row, vSeed, 3.0 ) );
    float l = smoothstep( 0.5, 0.42 - 0.3 * h, abs( fract( q.y * 4.0 ) - 0.5 ) ) * step( y, 1.0 ) * ( 0.45 + 0.55 * step( h * 0.6, fract( x * 0.06 + h ) ) );
    lay( paint( 0.66 - 0.45 * y + 0.2 * h ), l * ( 1.0 - 0.8 * y * h ) * step( 0.18, h ) * 0.8, 0.35 );
    lay( paint( 0.95 ), smoothstep( 0.13, 0.04, y ), 0.55 );
  } else if ( matter == COIL ) {
    lay( vEdge * 0.6, smoothstep( 0.42, 0.3, y ), 0.95 );
    for ( int k = 0; k < 2; k++ ) {
      float ph = x * 1.1 + float( k ) * 3.14159, at_ = sin( ph ) * 0.85;
      lay( paint( 0.45 + 0.35 * cos( ph ) ), smoothstep( 0.2, 0.09, abs( q.y - at_ ) ) * ( cos( ph ) > 0.0 ? 1.0 : 0.45 * step( 0.4, y ) ), 0.6 );
    }
  } else {
    for ( int k = 0; k < 2; k++ ) {
      float ph = x * 0.75 + float( k ) * 3.14159, at_ = sin( ph ) * 0.6;
      lay( paint( 0.24 + 0.16 * cos( ph ) ), smoothstep( 0.24, 0.15, abs( q.y - at_ ) ), 0.85 );
    }
    float w = 2.2, i = floor( x / w ), up = mod( i, 2.0 ) * 2.0 - 1.0;
    vec2 p = rot( -up * 0.55 ) * vec2( ( fract( x / w ) - 0.12 ) * w, q.y - up * 0.3 );
    float f = leaf( p, 1.35, 0.36 );
    lay( paint( 0.38 + 0.2 * step( 0.0, p.y ) ), smoothstep( 0.0, 0.06, f ), 0.85 );
    lay( paint( 0.75 ), smoothstep( 0.08, 0.02, abs( p.y ) ) * step( 0.05, f ), 0.5 );
  }
}

void main() {
  matter = vLook.x;
  if ( vFloor > 0.5 ) {
    float d = 1.0 - abs( vQ.y ), on = d * d * vLeft * vGain;
    gl_FragColor = vec4( vBody * on * 0.16, 0.0 );
    return;
  }
  float x = vQ.x / vHalf, t = uTime, ends = smoothstep( 0.0, 0.5, vQ.x ) * smoothstep( 0.0, 0.35, vLong - vQ.x );
  vec2 q = vQ;
  if ( vLook.z == 1 ) {
    // A chain wanders between the bodies it joins: in straight steps when it is a spark, slowly when it is anything else.
    float jump = floor( t * uJump * 0.7 ), way = matter == BRANCH ? zig( vQ.x * 1.7, vSeed + jump ) : noise( vec3( vQ.x * 0.9, vSeed, t * 2.0 ) );
    q.y -= ( way - 0.5 ) * 2.0 * ${STRAND.wander.toFixed(2)} * smoothstep( 0.0, 0.6, vQ.x ) * smoothstep( 0.0, 0.6, vLong - vQ.x );
  }
  // Both ends are pointed: it leaves the hand thin and lands thin.
  q.y /= 0.35 + 0.65 * ends;
  strand( q, x - t * ${STRAND.stream.toFixed(1)} * ( matter == CRYSTAL || matter == SPROUT ? 0.0 : 1.0 ), t );
  join( vec2( x * 0.8 - t * 4.0, q.y * 1.7 ), t, 1.0 );
  // It breaks along its length and the pieces go out one by one.
  float whole = smoothstep( -0.05, 0.12, vLeft * 1.25 - noise( vec3( vQ.x * 2.2, vQ.y * 0.6, 9.0 ) ) );
  gl_FragColor = vec4( color, cover ) * whole * vGain;
  if ( gl_FragColor.a + color.r + color.g + color.b < 0.01 ) discard;
}`;
