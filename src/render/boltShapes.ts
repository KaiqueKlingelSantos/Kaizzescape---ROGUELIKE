import { BOLT } from '../data/boltVfx';
import { defineIds, LETTER, NOISE, WEAVES } from './blastShapes';
import { LOOK_READ, LOOK_VARYINGS } from './lookTexture';
import { JOIN } from './unionShapes';

/**
 * The player's shots, painted on one sheet each that lies along the flight and faces the camera (boltView.ts). All of them
 * are one instanced draw: `vLook` holds the matter and the one that lives inside it, and the colors of the pair come with them. Units are collision radii, +x is forward.
 * Premultiplied color: `rgb` is added, `a` covers what is behind.
 */
export const BOLT_VERT = /* glsl */ `
attribute vec3 aAt;           // x, height, z
attribute vec4 aFlight;       // cos and sin of the heading, curl of the path (1/m), length of the tail (m)
attribute vec4 aLook;         // build, matter, second matter (0: none), seed
attribute vec4 aState;        // radius (m), way flown in radii, end (0 flying, then 0 to 1), fade
varying vec2 vQ;
varying float vTail;
varying float vRun;
varying float vEnd;
varying float vFade;
varying float vSeed;
varying float vFloor;
flat varying ivec3 vLook;
${LOOK_VARYINGS}
${LOOK_READ}
void main() {
  vec3 dir = vec3( aFlight.x, 0.0, aFlight.y ), side = vec3( -aFlight.y, 0.0, aFlight.x );
  vec3 eye = vec3( viewMatrix[ 0 ][ 2 ], viewMatrix[ 1 ][ 2 ], viewMatrix[ 2 ][ 2 ] );
  float r = aState.x;
  vRun = aState.y; vEnd = aState.z; vFade = aState.w; vSeed = aLook.w;
  vTail = max( 0.001, aFlight.w / r );
  vLook = ivec3( aLook.xyz + 0.5 );
  readLook( vLook.y, vLook.z );
  vFloor = position.z;
  vec3 p;
  if ( position.z > 0.5 ) {
    // The light it lays on the floor under it: where the shot is, told by the ground.
    vQ = position.xy * 2.0 - vec2( 1.0, 0.0 );
    float s = aState.z > 0.0 ? r * 1.25 : r * 2.6 + 0.25;
    p = vec3( aAt.x + vQ.x * s, 0.045, aAt.z + vQ.y * s );
  } else if ( aState.z > 0.0 ) {
    vQ = vec2( position.x * 2.0 - 1.0, position.y ) * 1.15;
    p = aAt + ( dir * vQ.x + normalize( cross( dir, eye ) ) * vQ.y ) * r + eye * 0.9;
  } else {
    float front = ${BOLT.sheet.toFixed(2)};
    float s = mix( -aFlight.w - r, front * r, position.x ), back = max( 0.0, -s );
    vec3 along = dir - side * ( 2.0 * aFlight.z * back );
    vQ = vec2( s / r, position.y * ${BOLT.sheet.toFixed(2)} );
    p = aAt + dir * s + side * ( aFlight.z * back * back ) + normalize( cross( along, eye ) ) * ( vQ.y * r ) + eye * 0.25;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`;

export const BOLT_FRAG = /* glsl */ `
varying vec2 vQ;
varying float vTail;
varying float vRun;
varying float vEnd;
varying float vFade;
varying float vSeed;
varying float vFloor;
flat varying ivec3 vLook;
uniform float uTime;
uniform float uJump;          // how often a spark finds a new way (per second)
${LOOK_VARYINGS}
#define KIN vLook.z
#define KIN_COLOR vKin
#define BOND_COLOR vBond
#define uSeed vSeed
#define HEAVY 1
#define BLADE 2
#define ORBIT 3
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
float leaf( vec2 p, float l, float w ) { float k = clamp( p.x / l, 0.0, 1.0 ); return w * pow( 4.0 * k * ( 1.0 - k ), 0.7 ) * ( 1.0 - 0.35 * k ) * step( 0.0, p.x ) * step( p.x, l ) - abs( p.y ); }

/** What the shot leaves behind: b runs from 0 at the head to 1 at the end. Pieces that stay in the air use the way flown. */
void tail( vec2 q ) {
  if ( q.x > 0.2 ) return;
  float b = clamp( -q.x / vTail, 0.0, 1.0 ), still = q.x + vRun, t = uTime, thin = 1.0 - b;
  float mouth = smoothstep( 0.2, -0.3, q.x ) * smoothstep( 1.0, 0.86, b );
  if ( matter == THREAD ) {
    for ( int k = 0; k < 4; k++ ) {
      float f = float( k ), y = ( f - 1.5 ) * 0.36 * ( 0.5 + b ) + sin( q.x * 1.1 + t * 8.0 + f * 2.1 + vSeed ) * 0.34 * b;
      float l = smoothstep( 0.12, 0.05, abs( q.y - y ) ) * mouth * step( b, 0.55 + 0.45 * hash( vec3( f, vSeed, 2.0 ) ) );
      lay( paint( 0.75 - 0.5 * b ), l * ( 0.95 - 0.5 * b ), 0.5 );
    }
  } else if ( matter == FLAME ) {
    float n = noise( vec3( q.x * 0.85 + t * 9.0, q.y * 1.5, t * 1.5 ) ) * 0.65 + noise( vec3( q.x * 2.0 + t * 15.0, q.y * 3.2, 4.0 ) ) * 0.35;
    float heat = ( 1.0 - abs( q.y + ( n - 0.5 ) * 0.9 * b ) / mix( 1.0, 0.45, b ) ) * 0.95 - b * 0.55 + ( n - 0.5 ) * ( 0.5 + 0.9 * b );
    lay( paint( heat ), smoothstep( 0.02, 0.1, heat ) * mouth, 0.6 );
  } else if ( matter == CRYSTAL ) {
    // Needles of frost that stay where the lance passed.
    float cell = floor( still / 0.95 ), h = hash( vec3( cell, vSeed, 1.0 ) );
    vec2 p = vec2( fract( still / 0.95 ) - 0.5, q.y - ( h - 0.5 ) * 1.5 ) * vec2( 0.95, 1.0 );
    p = rot( ( h - 0.5 ) * 1.6 ) * p;
    float k = smoothstep( 0.04, 0.0, abs( p.x ) * 0.32 + abs( p.y ) - 0.14 * thin );
    lay( paint( p.y > 0.0 ? 0.85 : 0.3 ), k * mouth * 0.95, 0.5 );
    lay( paint( 0.5 ), smoothstep( 0.1, 0.02, abs( q.y ) ) * mouth * thin * 0.7, 0.4 );
  } else if ( matter == BRANCH ) {
    float jump = floor( t * uJump );
    for ( int k = 0; k < 2; k++ ) {
      float f = float( k ), y = ( zig( q.x * ( 0.9 + 0.7 * f ), vSeed + jump * 3.0 + f * 7.0 ) - 0.5 ) * ( 1.5 + f ) * smoothstep( 0.0, 0.25, b );
      float d = abs( q.y - y );
      lay( paint( 0.2 ), smoothstep( 0.26, 0.1, d ) * mouth * 0.5 * thin, 0.4 );
      lay( paint( 1.0 - 0.45 * f ), smoothstep( 0.11 - 0.03 * f, 0.03, d ) * mouth * ( 1.0 - 0.5 * b ), 0.4 );
    }
  } else if ( matter == BUBBLE || matter == SPLASH ) {
    // Drops that fall behind, smaller and smaller.
    bool blood = matter == SPLASH;
    for ( int k = 0; k < 2; k++ ) {
      float w = blood ? 1.25 : 1.0, x = still / w + float( k ) * 0.5, cell = floor( x ), h = hash( vec3( cell, vSeed, float( k ) ) );
      vec2 p = vec2( ( fract( x ) - 0.5 ) * w, q.y - ( h - 0.5 ) * ( 0.5 + 1.1 * b ) );
      float s = ( blood ? 0.3 : 0.4 ) * ( 0.5 + 0.7 * h ) * thin;
      float d = length( p * vec2( blood ? 0.55 : 1.0, 1.0 ) ) / max( 0.02, s );
      lay( paint( 0.55 - 0.35 * d + 0.4 * smoothstep( 0.35, 0.1, length( p / max( 0.02, s ) - vec2( 0.25, -0.3 ) ) ) ), smoothstep( 1.0, 0.82, d ) * mouth, 0.75 );
    }
    lay( paint( 0.34 ), smoothstep( 0.06, 0.0, abs( q.y ) - 0.42 * pow( thin, 3.0 ) ) * mouth, 0.7 );
  } else if ( matter == RUNE ) {
    float w = 1.7, cell = floor( still / w ), h = hash( vec3( cell, vSeed, 6.0 ) );
    vec2 p = vec2( ( fract( still / w ) - 0.5 ) * w, q.y - ( h - 0.5 ) * 0.9 );
    lay( paint( 0.75 - 0.3 * b ), letter( rot( ( h - 0.5 ) * 0.8 ) * p * 0.85, h ) * mouth * step( b, 0.35 + 0.65 * fract( h * 7.0 ) ), 0.45 );
    lay( paint( 0.4 ), smoothstep( 0.09, 0.03, abs( q.y ) ) * mouth * thin * 0.6, 0.3 );
  } else if ( matter == HOLLOW ) {
    float n = noise( vec3( q.x * 0.7 + t * 5.0, q.y * 1.3, t ) );
    float y = abs( q.y + sin( q.x * 0.8 + t * 5.0 + vSeed ) * 0.3 * b ), w = mix( 0.95, 0.5, b );
    float veil = smoothstep( 0.0, 0.2, 1.0 - y / w - b * 0.35 + ( n - 0.55 ) * ( 0.4 + 1.4 * b ) );
    lay( mix( vEdge, vBody, 0.25 + 0.5 * n * thin ), veil * mouth, 0.75 );
    lay( paint( 0.6 ), smoothstep( 0.12, 0.02, abs( y - w * 0.82 * thin ) ) * mouth * thin * 0.8, 0.4 );
  } else if ( matter == RAY ) {
    float row = floor( q.y * 4.0 ), h = hash( vec3( row, vSeed, 3.0 ) );
    float l = smoothstep( 0.5, 0.2, abs( fract( q.y * 4.0 ) - 0.5 ) * ( 1.0 + b ) ) * step( abs( q.y ), 1.0 ) * smoothstep( 0.0, -0.25, b - ( 0.25 + 0.75 * h ) * ( 1.15 - 0.7 * abs( q.y ) ) );
    lay( paint( 0.8 - 0.55 * b - 0.3 * abs( q.y ) ), l * mouth * 0.85, 0.25 );
  } else if ( matter == COIL ) {
    // The air is pinched toward the stone: lines far apart behind it, together at it.
    float open = 0.35 + 1.5 * b, y = q.y / open * 3.0;
    float l = smoothstep( 0.2, 0.06, abs( fract( y ) - 0.5 ) * open * 0.6 ) * step( abs( y ), 3.0 ) * step( 0.35, noise( vec3( still * 0.0 + q.x * 0.8 + t * 7.0, floor( y ) * 3.7, 1.0 ) ) );
    lay( paint( 0.7 - 0.45 * b ), l * mouth * thin * 0.9, 0.35 );
  } else {
    // A tendril with small leaves along it.
    float y = sin( still * 0.9 + vSeed ) * 0.38 * smoothstep( 0.0, 0.3, b );
    lay( paint( 0.3 ), smoothstep( 0.13, 0.05, abs( q.y - y ) - 0.05 * thin ) * mouth, 0.7 );
    float w = 1.3, cell = floor( still / w ), up = mod( cell, 2.0 ) * 2.0 - 1.0;
    vec2 p = rot( -up * 0.9 ) * vec2( ( fract( still / w ) - 0.25 ) * w, q.y - y );
    float f = leaf( p, 0.95 * thin + 0.15, 0.3 );
    lay( paint( 0.35 + 0.3 * step( 0.0, p.y ) ), smoothstep( 0.0, 0.05, f ) * mouth, 0.8 );
  }
}

/** The body of the shot. It fills the collision circle. */
void head( vec2 q ) {
  q /= ${BOLT.head.toFixed(2)};
  float t = uTime, r = length( q ), n;
  if ( matter == THREAD ) {
    float d = length( vec2( q.x / 1.25, q.y ) );
    // A ball of thread: strands wound one way over strands wound the other.
    float bulge = sqrt( max( 0.0, 1.0 - d * d ) ), over = q.x * 0.55 + q.y * 0.8 + 0.35 * bulge, under = q.x * 0.75 - q.y * 0.6 + 0.35 * bulge;
    float top = step( 0.0, sin( ( q.x * 0.8 - q.y * 0.55 ) * 3.0 + vSeed - t * 5.0 ) );
    float strand = abs( fract( mix( under, over, top ) * 3.2 - t * 1.6 ) - 0.5 ) * 2.0;
    float lit = 0.17 + 0.1 * smoothstep( 1.0, 0.25, strand ) + 0.05 * top - 0.09 * d * d + 0.42 * smoothstep( 0.55, 0.0, length( q - vec2( 0.4, 0.4 ) ) );
    lay( paint( mix( 0.1, lit, smoothstep( 1.0, 0.7, strand ) ) ), smoothstep( 1.0, 0.93, d ), 0.9 );
  } else if ( matter == FLAME ) {
    n = noise( vec3( q.x * 1.6 + t * 8.0, q.y * 2.2, t * 2.0 ) );
    float d = length( vec2( q.x > 0.0 ? q.x : q.x * 0.6, q.y ) ) + ( n - 0.5 ) * 0.35;
    lay( paint( 1.05 - d * 1.05 ), smoothstep( 1.08, 0.98, d ), 0.85 );
  } else if ( matter == CRYSTAL ) {
    float w = q.x > 0.1 ? ( 1.9 - q.x ) * 0.55 : ( q.x + 1.35 ) * 0.68, d = abs( q.y ) - max( 0.0, w );
    float ridge = q.y - 0.22 * ( q.x > 0.1 ? 1.0 - ( q.x - 0.1 ) / 1.8 : ( q.x + 1.35 ) / 1.45 );
    float tone = ridge > 0.0 ? 0.42 : ( q.x > 0.1 ? 0.62 : 0.24 );
    lay( paint( tone ), smoothstep( 0.03, -0.03, d ), 0.85 );
    lay( paint( 1.0 ), smoothstep( 0.09, 0.03, min( abs( ridge ), abs( q.x - 0.1 - q.y * 0.2 ) * 1.3 ) ) * step( d, 0.0 ) * 0.85, 0.6 );
    lay( paint( 0.66 ), smoothstep( 0.1, 0.03, abs( d + 0.04 ) ), 0.6 );
  } else if ( matter == BRANCH ) {
    float jump = floor( t * uJump ), a = atan( q.y, q.x );
    float spike = 0.5 + 0.75 * hash( vec3( floor( ( a / TURN + 0.5 ) * 7.0 ), jump, vSeed ) ), cell = abs( fract( ( a / TURN + 0.5 ) * 7.0 ) - 0.5 ) * 2.0;
    float d = r / mix( spike * 1.25, 0.42, smoothstep( 0.0, 0.85, cell ) );
    lay( paint( 0.2 ), smoothstep( 1.35, 0.9, d ) * 0.6, 0.55 );
    lay( paint( 1.05 - 0.85 * d ), smoothstep( 1.0, 0.8, d ), 0.7 );
  } else if ( matter == BUBBLE ) {
    float a = atan( q.y, q.x ), d = r + 0.1 * sin( a * 3.0 + t * 11.0 + vSeed ) + 0.07 * sin( a * 2.0 - t * 7.0 );
    lay( paint( 0.36 - 0.24 * d * d - 0.1 * q.y + 0.1 * smoothstep( 0.86, 0.95, d ) ), smoothstep( 1.02, 0.95, d ), 0.85 );
    for ( int k = 0; k < 3; k++ ) {
      float f = float( k ), s = 0.2 + 0.09 * f;
      float l = length( q - vec2( cos( t * 3.0 + f * 2.1 ), sin( t * 4.0 + f * 2.6 ) ) * 0.45 ) / s;
      lay( paint( 0.62 - 0.35 * l ), smoothstep( 1.0, 0.85, l ) * step( d, 0.95 ), 0.6 );
    }
    lay( paint( 1.0 ), smoothstep( 0.24, 0.14, length( ( q - vec2( 0.25, 0.42 ) ) * vec2( 0.7, 1.2 ) ) ), 0.5 );
  } else if ( matter == RUNE ) {
    float a = atan( q.y, q.x ) + t * 2.5, s = 1.0471976, hx = r * cos( mod( a, s ) - s * 0.5 ) / 0.8660254;
    lay( paint( 0.2 ), smoothstep( 1.05, 0.98, hx ) * 0.8, 0.85 );
    lay( paint( 0.62 ), smoothstep( 0.12, 0.06, abs( hx - 0.95 ) ), 0.7 );
    lay( paint( 1.0 ), letter( q * 0.72, hash( vec3( vSeed, 3.0, 1.0 ) ) ), 0.7 );
  } else if ( matter == HOLLOW ) {
    n = noise( vec3( q * 1.8 + vec2( t * 3.0, 0.0 ), t ) );
    lay( mix( vEdge, vBody, 0.3 + 0.4 * n ), smoothstep( 1.0, 0.9, r + ( n - 0.5 ) * 0.25 ), 0.85 );
    float moon = smoothstep( 1.04, 0.97, r ) * smoothstep( 0.9, 1.0, length( q + vec2( 0.42, 0.0 ) ) );
    lay( paint( 0.55 + 0.45 * smoothstep( 0.2, 0.9, q.x ) ), moon, 0.7 );
  } else if ( matter == RAY ) {
    float d = abs( q.y ) / 0.62 + abs( q.x - 0.2 ) / 1.75, star = abs( q.x ) / 0.2 + abs( q.y ) / 1.5;
    lay( paint( 0.3 ), smoothstep( 1.05, 0.7, r ) * 0.55, 0.35 );
    lay( paint( 0.6 ), smoothstep( 1.0, 0.8, star ) * 0.8, 0.35 );
    lay( paint( 1.0 - 0.95 * d ), smoothstep( 1.0, 0.9, d ), 0.7 );
  } else if ( matter == COIL ) {
    float a = atan( q.y, q.x );
    lay( paint( 0.12 + 0.2 * noise( vec3( q * 3.0, 2.0 ) ) + 0.12 * step( 0.25, q.y + q.x * 0.4 ) ), smoothstep( 0.86, 0.8, r + 0.05 * sin( a * 5.0 + vSeed ) ), 0.95 );
    for ( int k = 0; k < 2; k++ ) {
      vec2 p = rot( 0.5 - float( k ) * 1.2 ) * q;
      float o = length( p / vec2( 1.45, 0.5 ) );
      lay( paint( 0.9 ), smoothstep( 0.14, 0.05, abs( o - 0.95 ) ) * smoothstep( 0.15, 0.6, 0.5 + 0.5 * sin( atan( p.y * 2.9, p.x ) - t * ( 11.0 + 3.0 * float( k ) ) ) ) * ( p.y > 0.0 && r < 0.82 ? 0.0 : 1.0 ), 0.4 );
    }
  } else if ( matter == SPLASH ) {
    float w = q.x > 0.0 ? sqrt( max( 0.0, 1.0 - q.x * q.x ) ) : pow( clamp( 1.0 + q.x / 2.0, 0.0, 1.0 ), 1.4 );
    float d = abs( q.y + sin( q.x * 2.4 + t * 12.0 ) * 0.1 * max( 0.0, -q.x ) ) - w * 0.96;
    lay( paint( 0.13 + 0.17 * smoothstep( 0.0, -0.75, d ) + 0.1 * q.y ), smoothstep( 0.03, -0.03, d ), 0.9 );
    lay( paint( 0.95 ), smoothstep( 0.17, 0.08, length( ( q - vec2( 0.3, 0.42 ) ) * vec2( 0.55, 1.2 ) ) ), 0.5 );
  } else {
    // Two leaves around a seed, tumbling: they are seen flat, then almost from the side.
    float turn = sin( t * 9.0 + vSeed );
    for ( int k = 0; k < 2; k++ ) {
      float s = k == 0 ? 1.0 : -1.0;
      vec2 p = rot( -s * ( 0.35 + 0.25 * turn ) ) * ( q + vec2( 1.05, 0.0 ) );
      float f = leaf( p, 2.35, 0.78 * ( 0.55 + 0.45 * abs( turn * 0.5 + s * 0.5 ) ) );
      lay( paint( 0.18 + ( p.y * s > 0.0 ? 0.2 : 0.0 ) + 0.1 * smoothstep( 0.0, 1.6, p.x ) ), smoothstep( 0.0, 0.04, f ), 0.9 );
      lay( paint( 0.75 ), smoothstep( 0.07, 0.02, abs( p.y ) ) * step( 0.02, f ), 0.6 );
    }
    lay( paint( 0.9 ), smoothstep( 0.34, 0.24, length( q ) ), 0.8 );
  }
}

/** A thrown edge: a curved blade, in the grain of its matter. */
void blade( vec2 q ) {
  float r = length( q ), in_ = length( q - vec2( -0.62, 0.0 ) ), d = max( r - 1.12, 0.95 - in_ );
  float grain = matter == CRYSTAL || matter == RUNE ? step( 0.5, fract( atan( q.y, q.x ) * 2.2 ) ) * 0.25 : noise( vec3( q * 2.6 + vec2( uTime * 5.0, 0.0 ), 1.0 ) ) * 0.4;
  lay( paint( 0.2 + grain + 0.16 * smoothstep( 0.6, 1.1, r ) ), smoothstep( 0.04, -0.04, d ), 0.9 );
  lay( paint( 0.82 ), smoothstep( 0.07, 0.02, abs( r - 1.07 ) ) * step( d, 0.03 ) * smoothstep( -0.5, 0.6, q.x ), 0.6 );
}

/** The end of a shot, in its own matter: k runs from 0 to 1, +x is where it was going, the sheet's edge is the reach. */
void ending( vec2 q, float k ) {
  float out_ = 1.0 - ( 1.0 - k ) * ( 1.0 - k ) * ( 1.0 - k ), left = 1.0 - k, r = length( q ), a = atan( q.y, q.x );
  float many = matter == RAY ? 8.0 : matter == BRANCH ? 5.0 : matter == SPROUT ? 6.0 : 9.0;
  float at_ = ( a / TURN + 0.5 ) * many, id = floor( at_ ), h = hash( vec3( id, vSeed, 8.0 ) ), h2 = fract( h * 17.0 );
  // Every piece has its own direction and reach.
  float turn = ( ( id + 0.5 + ( h - 0.5 ) * 0.5 ) / many - 0.5 ) * TURN;
  vec2 p = rot( turn ) * q;
  float far = out_ * ( 0.5 + 0.48 * h2 );
  if ( matter == FLAME || matter == HOLLOW ) {
    float n = noise( vec3( q * 3.4 - normalize( q + 0.001 ) * k * 2.0, uTime * 3.0 ) ) * 0.65 + noise( vec3( q * 8.0, uTime * 5.0 ) ) * 0.35;
    float edge = matter == FLAME ? 0.3 + 0.62 * out_ : 0.85 - 0.6 * out_;
    float heat = ( 1.0 - r / edge ) * 0.75 + ( n - 0.5 ) * 1.1 + 0.2 - k * 0.75;
    lay( paint( heat ), smoothstep( 0.05, 0.13, heat ) * smoothstep( 1.0, 0.85, r ), 0.65 );
    if ( matter == HOLLOW ) lay( paint( 0.8 ), smoothstep( 0.06, 0.02, abs( r - edge * ( 0.72 + 0.5 * n ) ) ) * smoothstep( 0.4, 0.55, n ) * left, 0.4 );
  } else if ( matter == CRYSTAL || matter == RUNE || matter == SPROUT ) {
    vec2 c = p - vec2( far * 0.75, 0.0 );
    if ( matter == SPROUT ) {
      float f = leaf( p - vec2( far * 0.35, 0.0 ), 0.2 + 0.34 * left, 0.11 );
      lay( paint( 0.36 + 0.2 * step( 0.0, p.y ) ), smoothstep( 0.0, 0.02, f ) * smoothstep( 0.0, 0.25, left ), 0.85 );
    } else if ( matter == CRYSTAL ) {
      float f = abs( c.x ) * 0.4 + abs( c.y ) - 0.095 * sqrt( left ) * ( 0.6 + 0.8 * h );
      lay( paint( c.y > 0.0 ? 0.9 : 0.35 ), smoothstep( 0.015, -0.01, f ), 0.75 );
      float hair = abs( p.y ) - 0.012;
      lay( paint( 0.55 ), smoothstep( 0.012, 0.0, hair ) * step( far * 0.2, p.x ) * step( p.x, far * 0.7 ) * left * left * 0.8, 0.3 );
    } else {
      float s = 1.0471976, hx = r * cos( mod( a, s ) - s * 0.5 ) / 0.8660254, piece = floor( ( a / TURN + 0.5 ) * 6.0 );
      float gone = step( k, 0.35 + 0.6 * hash( vec3( piece, vSeed, 4.0 ) ) );
      lay( paint( 0.75 ), smoothstep( 0.05, 0.015, abs( hx - 0.25 - 0.55 * out_ ) ) * gone * step( 0.12 * k * 3.0, abs( fract( ( a / TURN + 0.5 ) * 6.0 ) - 0.5 ) * -1.0 + 0.5 ), 0.5 );
      lay( paint( 0.95 ), letter( q * 2.1 / ( 0.7 + 0.5 * out_ ), hash( vec3( vSeed, 3.0, 1.0 ) ) ) * left, 0.4 );
    }
  } else if ( matter == BRANCH ) {
    float y = ( zig( p.x * 6.0, vSeed + id + floor( uTime * uJump ) ) - 0.5 ) * 0.22 * smoothstep( 0.0, 0.2, p.x );
    float on = step( 0.0, p.x ) * smoothstep( far + 0.12, far, p.x ) * smoothstep( 0.0, 0.35, left - 0.25 * h );
    lay( paint( 0.2 ), smoothstep( 0.08, 0.02, abs( p.y - y ) ) * on * 0.6, 0.45 );
    lay( paint( 0.95 ), smoothstep( 0.03, 0.01, abs( p.y - y ) ) * on, 0.4 );
  } else if ( matter == BUBBLE || matter == SPLASH ) {
    if ( matter == SPLASH ) far *= 0.55 + 0.45 * smoothstep( -0.6, 0.8, cos( turn ) );
    float s = ( 0.05 + 0.06 * h ) * ( matter == BUBBLE ? 1.4 : 1.0 ) * sqrt( left );
    vec2 c = ( p - vec2( far * 0.85, 0.0 ) ) * vec2( matter == SPLASH ? 0.5 : 0.9, 1.0 );
    float blob = 0.34 * left + 0.05 * sin( a * 4.0 + vSeed ) - r, hole = noise( vec3( q * 7.0, 3.0 ) ) - 0.25 - left * 0.8;
    lay( paint( 0.38 + 0.3 * smoothstep( 0.0, 0.1, blob ) ), smoothstep( 0.0, 0.03, blob ) * smoothstep( 0.05, -0.05, hole ), 0.8 );
    lay( paint( 0.45 + 0.4 * step( length( c + vec2( 0.0, -s * 0.3 ) ), s * 0.4 ) ), smoothstep( 0.015, 0.0, length( c ) - s ), 0.8 );
  } else if ( matter == COIL ) {
    float in_ = 0.95 - 0.8 * out_, arm = fract( ( a + r * 5.0 ) / TURN * 4.0 + uTime * 2.0 );
    lay( paint( 0.36 + 0.4 * noise( vec3( q * 5.0, 2.0 ) ) ), smoothstep( 0.12, 0.03, abs( arm - 0.5 ) * ( 0.3 + r ) ) * smoothstep( in_, in_ - 0.35 * h, r ) * smoothstep( 0.0, 0.3, left ), 0.45 );
    lay( vEdge, smoothstep( 0.2, 0.05, r ) * left, 0.9 );
  } else {
    // Threads whip out and curl; rays run straight.
    float y = matter == RAY ? 0.0 : sin( p.x * 6.0 - k * 7.0 + h * 6.0 ) * 0.09 * smoothstep( 0.1, 0.6, p.x );
    float from = far * smoothstep( 0.2, 1.0, k ) * 0.8, w = ( matter == RAY ? 0.035 : 0.026 ) * smoothstep( far, far * 0.3, p.x );
    lay( paint( 0.95 - 0.5 * k - 0.3 * p.x ), smoothstep( w + 0.012, w - 0.004, abs( p.y - y ) ) * step( from, p.x ) * step( p.x, far ), 0.4 );
  }
  // The knot of the blow, only for the first instant.
  lay( vHot, smoothstep( 0.26, 0.08, r ) * smoothstep( 0.22, 0.0, k ) * 0.9, 0.5 );
}

void main() {
  matter = vLook.y;
  if ( vFloor > 0.5 ) {
    float d = 1.0 - min( 1.0, length( vQ ) ), on = d * d * ( vEnd > 0.0 ? ( 1.0 - vEnd ) * 1.3 : 1.0 ) * vFade;
    if ( on < 0.01 ) discard;
    gl_FragColor = vec4( vBody * on * 0.2, 0.0 );
  } else {
    if ( vEnd > 0.0 ) { ending( vQ, vEnd ); join( vQ * 4.0, uTime, 1.0 ); }
    else {
      tail( vQ );
      vec2 q = vQ;
      if ( vLook.x == BLADE ) blade( rot( uTime * 19.0 + vSeed ) * q );
      else if ( vLook.x == ORBIT ) blade( q * 1.05 );
      else {
        float glow = exp( -dot( q, q ) * 0.75 ) * 0.22;
        color += vBody * glow * ( 1.0 - cover );
        head( q );
        if ( vLook.x == HEAVY ) {
          // What a heavy thing pushes: a bow of pressed air, torn at the ends.
          float a = abs( atan( q.y, q.x ) ), n = noise( vec3( a * 5.0, uTime * 9.0, vSeed ) );
          float bow = smoothstep( 0.1, 0.03, abs( length( q + vec2( 0.25, 0.0 ) ) - 1.72 + 0.12 * a ) ) * smoothstep( 1.15, 0.35, a + n * 0.5 );
          lay( paint( 0.6 ), bow * 0.75, 0.35 );
        }
      }
    }
    // It streams back along the shot.
    if ( vEnd <= 0.0 ) join( vQ * vec2( 1.15, 1.5 ) + vec2( uTime * 5.0 + vSeed, vSeed ), uTime, 1.0 );
    if ( cover < 0.01 && color.r + color.g + color.b < 0.01 ) discard;
    gl_FragColor = vec4( color, cover ) * vFade;
  }
}`;
