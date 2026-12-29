import { FIELD } from '../data/boltVfx';
import { JOIN, KIN_UNIFORMS } from './unionShapes';
import { defineIds, LETTER, NOISE, PLATES, REACH, WEAVES } from './blastShapes';

/**
 * Standing magic, painted on the floor (fieldView.ts): the ground of each matter, and the traps. Premultiplied color, so two
 * areas in one place never add up to a white dome. `vP` is −1 to 1 across the sheet, `m` the same in meters.
 */
export const FIELD_VERT = /* glsl */ `
varying vec2 vP;
void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`;

const COMMON = /* glsl */ `
varying vec2 vP;
uniform int uWeave;
uniform float uSeed;
uniform float uTime;
uniform float uRadius;
uniform float uOpen;          // 0 to 1 while it opens
uniform float uLeft;          // 1, then to 0 while it fades
uniform vec3 uHot;
uniform vec3 uBody;
uniform vec3 uEdge;
${defineIds(WEAVES)}
${NOISE}
vec3 color = vec3( 0.0 );
float cover = 0.0;
vec3 paint( float heat ) { return mix( mix( uEdge, uBody, smoothstep( 0.12, 0.3, heat ) ), uHot, smoothstep( 0.55, 0.78, heat ) ); }
void lay( vec3 c, float a, float dark ) { color = mix( color, c, a ); cover = max( cover, a * dark ); }
mat2 rot( float a ) { float c = cos( a ), s = sin( a ); return mat2( c, -s, s, c ); }`;

export const FIELD_FRAG = /* glsl */ `
${COMMON}
uniform float uBeat;          // 0 to 1 after each tick of damage, 1 at rest
uniform float uPull;          // 1 when it drags what stands in it to the middle
${PLATES}
${LETTER}
${KIN_UNIFORMS}
${JOIN}
${REACH}
void main() {
  float r = length( vP ), t = uTime;
  vec2 d = vP / max( r, 0.001 ), m = vP * uRadius;
  // The edge is torn, never a clean circle: that is how a warning looks. Its tips reach the radius.
  float lobes = noise( vec3( d * 2.6, t * 0.22 ) ) * 0.6 + noise( vec3( d * 8.0, t * 0.35 + 3.0 ) ) * 0.4;
  float full = min( uOpen, reach( d ) ), rim = full - 0.15 * lobes, in_ = smoothstep( rim, rim - 0.035, r );
  if ( r > full ) discard;
  float border = smoothstep( rim - 0.17 - 0.1 * lobes, rim, r ) * in_;
  // Every tick of damage leaves the middle as a low swell.
  float at_ = uBeat * 1.05, swell = smoothstep( 0.2, 0.0, abs( r - at_ ) ) * ( 1.0 - uBeat ) * in_;
  float calm = 0.35 + 0.65 * smoothstep( 0.15, 0.85, r );
  // The ground it wets, burns or freezes.
  float wet = noise( vec3( m * 0.9, 5.0 ) );
  float soil = uWeave == RAY ? 0.12 : uWeave == THREAD || uWeave == RUNE || uWeave == BRANCH ? 0.5 : 0.85;
  lay( uEdge * ( 0.5 + 0.5 * wet ), in_ * soil * ( 0.7 + 0.3 * wet ), 0.92 );
  if ( uPull > 0.5 || uWeave == COIL ) {
    // The current: arms that run to the middle.
    float arm = fract( ( atan( vP.y, vP.x ) + log( r + 0.05 ) * 2.6 ) / TURN * 5.0 + t * 0.75 );
    float n = noise( vec3( d * 4.0, r * 5.0 + t * 2.4 ) );
    lay( paint( 0.34 + 0.32 * n ), smoothstep( 0.2, 0.02, abs( arm - 0.5 ) - 0.12 * n ) * smoothstep( 0.35, 0.6, n ) * in_ * 0.75 * smoothstep( 0.04, 0.3, r ), 0.4 );
    lay( uEdge * 0.35, smoothstep( 0.24, 0.08, r ) * 0.85, 0.9 );
    lay( paint( 0.45 ), smoothstep( 0.03, 0.0, abs( r - 0.17 - 0.09 * lobes ) ) * smoothstep( 0.35, 0.6, n ) * 0.7, 0.4 );
  }
  if ( uWeave == THREAD ) {
    // Loose cloth over the floor: warp and weft with holes.
    vec2 q = rot( 0.4 + uSeed ) * m * 2.3;
    q += ( vec2( noise( vec3( q * 0.5, t * 0.4 ) ), noise( vec3( q * 0.5 + 9.0, t * 0.4 ) ) ) - 0.5 ) * 1.1;
    vec2 g = abs( fract( q ) - 0.5 ), hole = vec2( hash( vec3( floor( q.x ), floor( q.y * 0.35 ), 1.0 ) ), hash( vec3( floor( q.x * 0.35 ), floor( q.y ), 2.0 ) ) );
    float l = max( smoothstep( 0.42, 0.47, g.x ) * step( 0.42, hole.x ), smoothstep( 0.42, 0.47, g.y ) * step( 0.42, hole.y ) );
    lay( paint( 0.35 + 0.3 * border + 0.4 * swell ), l * in_ * calm * 0.8, 0.4 );
  } else if ( uWeave == FLAME ) {
    float n = noise( vec3( m * 1.5 - vec2( t * 0.5, -t * 0.7 ), t * 1.7 ) ) * 0.6 + noise( vec3( m * 3.7 + t * 0.8, t * 2.9 ) ) * 0.4;
    float heat = n - 0.6 + 0.24 * border + 0.12 * swell;
    lay( paint( heat * 1.7 + 0.18 ), smoothstep( 0.0, 0.06, heat ) * in_ * 0.9, 0.5 );
    float vein = abs( noise( vec3( m * 2.4, 2.0 ) ) - 0.5 );
    lay( uBody, smoothstep( 0.035, 0.0, vein ) * in_ * 0.55 * ( 0.6 + 0.4 * sin( t * 2.0 + wet * 9.0 ) ), 0.3 );
  } else if ( uWeave == CRYSTAL ) {
    vec3 c = plates( m * 1.15 );
    lay( paint( 0.14 + 0.2 * c.z ) * 0.75, in_ * 0.75, 0.55 );
    lay( paint( 0.5 + 0.35 * border + 0.4 * swell ), smoothstep( 0.09, 0.02, c.y ) * in_ * ( 0.4 + 0.6 * calm ), 0.45 );
    // Light that slides over the ice as the eye would move.
    lay( uBody, smoothstep( 0.1, 0.0, abs( fract( ( m.x + m.y ) * 0.16 + c.z * 0.4 + t * 0.05 ) - 0.5 ) ) * in_ * 0.35, 0.2 );
  } else if ( uWeave == BRANCH ) {
    // Sparks crawl from the middle to the edge at every tick, and rest in between.
    for ( int k = 0; k < 5; k++ ) {
      float f = float( k ), tick = floor( t * 2.5 ), a = ( f + hash( vec3( f, tick, uSeed ) ) ) / 5.0 * TURN;
      vec2 p = rot( a ) * m;
      float y = ( zig( p.x * 2.2, uSeed + f * 5.0 + tick ) - 0.5 ) * 1.1 * smoothstep( 0.0, 0.5, p.x ), l = abs( p.y - y ), on = step( 0.0, p.x ) * in_ * ( 0.3 + 0.7 * ( 1.0 - uBeat ) );
      lay( paint( 0.25 ), smoothstep( 0.2, 0.04, l ) * on * 0.6, 0.4 );
      lay( paint( 0.95 ), smoothstep( 0.05, 0.02, l ) * on, 0.4 );
    }
    float a = atan( vP.y, vP.x ), y = ( zig( a * 5.0, uSeed + floor( t * 5.0 ) ) - 0.5 ) * 0.12;
    lay( paint( 0.6 ), smoothstep( 0.03, 0.01, abs( r - rim + 0.09 - y ) ) * in_ * step( 0.3, lobes ) * 0.8, 0.3 );
  } else if ( uWeave == BUBBLE ) {
    // A mire: slow folds of two greens, and bubbles that swell and break.
    vec2 q = m * 0.8 + vec2( noise( vec3( m * 0.7, t * 0.25 ) ), noise( vec3( m * 0.7 + 7.0, t * 0.25 ) ) ) * 1.6;
    float n = noise( vec3( q * 1.5, t * 0.2 ) );
    lay( paint( 0.1 + 0.13 * smoothstep( 0.35, 0.65, n ) + 0.08 * border ) * 0.55, in_ * 0.92, 0.55 );
    lay( paint( 0.36 + 0.25 * swell ), smoothstep( 0.03, 0.0, abs( n - 0.5 ) - 0.012 ) * in_ * calm * 0.75, 0.4 );
    vec2 g = m * 1.25, cell = floor( g );
    float h = hash( vec3( cell, uSeed ) ), life = fract( t * ( 0.45 + 0.4 * h ) + h * 9.0 ), s = 0.36 * h * smoothstep( 0.0, 0.7, life );
    float l = length( fract( g ) - 0.5 - ( vec2( h, fract( h * 7.0 ) ) - 0.5 ) * 0.4 ), open = smoothstep( 0.72, 0.78, life );
    float ring = smoothstep( s, s - 0.03, l ) * mix( 1.0, smoothstep( s - 0.1, s - 0.04, l ) * smoothstep( 1.0, 0.8, life ), open );
    lay( paint( mix( 0.26 + 0.7 * smoothstep( 0.12, 0.02, length( fract( g ) - 0.5 - ( vec2( h, fract( h * 7.0 ) ) - 0.5 ) * 0.4 + s * 0.35 ) ), 0.5, open ) ), ring * step( 0.35, h ) * in_ * smoothstep( rim, rim - 0.12, r ), 0.6 );
  } else if ( uWeave == RUNE ) {
    float a = atan( vP.y, vP.x );
    for ( int k = 0; k < 2; k++ ) {
      float f = float( k ), at2 = 0.84 - 0.36 * f, count = 16.0 - 7.0 * f, x = fract( ( a + t * ( k == 0 ? 0.18 : -0.26 ) ) / TURN ) * count, id = floor( x );
      vec2 p = vec2( ( fract( x ) - 0.5 ) * TURN * at2 / count, r - at2 ) * 7.5;
      lay( paint( 0.5 + 0.4 * swell ), letter( p, hash( vec3( id, f, uSeed ) ) ) * step( abs( p.y ), 0.7 ) * in_ * ( 0.85 - 0.35 * f ), 0.4 );
    }
    float s = 1.0471976, hx = r * cos( mod( a - t * 0.2, s ) - s * 0.5 ) / 0.8660254;
    lay( paint( 0.45 + 0.4 * swell ), ( smoothstep( 0.016, 0.004, abs( hx - 0.66 ) ) + smoothstep( 0.014, 0.004, abs( hx - 0.3 ) ) * 0.7 ) * in_, 0.35 );
    lay( paint( 0.4 ), border * 0.4 * step( 0.45, lobes ), 0.3 );
  } else if ( uWeave == HOLLOW ) {
    float a = atan( vP.y, vP.x ), n = noise( vec3( rot( r * 2.2 - t * 0.5 ) * m * 1.3, t * 0.3 ) );
    lay( mix( uEdge * 0.6, uBody, 0.25 * n + 0.25 * border ), in_ * ( 0.62 + 0.38 * n ), 0.9 );
    lay( paint( 0.45 + 0.3 * swell ), smoothstep( 0.05, 0.0, abs( n - 0.52 ) - 0.008 ) * in_ * calm * 0.8, 0.4 );
    lay( paint( 0.6 ), smoothstep( 0.03, 0.0, abs( r - rim + 0.03 ) ) * step( 0.38, lobes ) * 0.8, 0.3 );
  } else if ( uWeave == RAY ) {
    float a = atan( vP.y, vP.x ) + t * 0.12, x = a / TURN * 14.0, id = floor( x ), h = hash( vec3( mod( id, 14.0 ), uSeed, 2.0 ) );
    float ray = smoothstep( 0.5, 0.15, abs( fract( x ) - 0.5 ) / ( 0.35 + 0.5 * h ) ) * smoothstep( 0.45 + 0.5 * h, 0.2, r ) * smoothstep( 0.05, 0.3, r );
    lay( paint( 0.3 + 0.2 * h + 0.3 * swell ), ray * in_ * 0.55, 0.15 );
    lay( paint( 0.5 ), smoothstep( 0.02, 0.0, abs( r - rim + 0.05 ) ) * step( 0.3, lobes ) * 0.8 + swell * 0.3, 0.2 );
  } else if ( uWeave == SPLASH ) {
    float n = noise( vec3( m * 1.1 + vec2( t * 0.12, 0.0 ), t * 0.25 ) );
    lay( paint( 0.13 + 0.1 * border ) * 0.75, in_ * 0.95, 0.6 );
    lay( paint( 0.36 + 0.3 * swell ), smoothstep( 0.028, 0.0, abs( fract( n * 5.0 - t * 0.12 ) - 0.5 ) * 0.2 ) * in_ * calm * 0.7, 0.4 );
    lay( paint( 0.42 ), smoothstep( 0.66, 0.74, noise( vec3( m * vec2( 1.2, 3.4 ), t * 0.15 + 8.0 ) ) ) * in_ * 0.5, 0.3 );
  } else if ( uWeave == SPROUT ) {
    // Moss, tendrils that curl outward, and small leaves in their crooks.
    lay( paint( 0.13 + 0.1 * wet ) * 0.7, in_ * smoothstep( 0.3, 0.55, wet + 0.25 * border ) * 0.85, 0.55 );
    float a = atan( vP.y, vP.x ), x = ( a + sin( r * 6.0 + uSeed ) * 0.35 ) / TURN * 9.0, id = floor( x ), h = hash( vec3( mod( id, 9.0 ), uSeed, 3.0 ) );
    float y = ( fract( x ) - 0.5 ) * r * TURN / 9.0 * uRadius, grown = smoothstep( 0.0, 0.05, uOpen * ( 0.6 + 0.4 * h ) - r );
    lay( paint( 0.33 ), smoothstep( 0.07, 0.03, abs( y ) ) * grown * in_, 0.6 );
    float along = r * uRadius / 0.55, up = mod( floor( along ), 2.0 ) * 2.0 - 1.0;
    vec2 p = rot( -up * 0.9 ) * vec2( ( fract( along ) - 0.2 ) * 0.55, y );
    float k = clamp( p.x / 0.36, 0.0, 1.0 ), f = 0.1 * pow( 4.0 * k * ( 1.0 - k ), 0.7 ) - abs( p.y );
    lay( paint( 0.34 + 0.18 * step( 0.0, p.y ) + 0.3 * swell ), smoothstep( 0.0, 0.015, f ) * grown * in_ * step( 0.25, r ), 0.65 );
  }
  lay( paint( 0.32 + 0.3 * lobes ), border * ( uWeave == FLAME || uWeave == BUBBLE || uWeave == SPLASH || uWeave == SPROUT ? 0.35 : 0.3 ), 0.45 );
  lay( paint( 0.55 ), swell * 0.22, 0.15 );
  join( m * 2.3, t * 0.8, 1.0 );
  // It goes away in patches, not all at once.
  float keep = smoothstep( 0.0, 0.25, uLeft * 1.25 - noise( vec3( m * 1.4, 11.0 ) ) );
  // The middle, where the foes stand, stays clearer than the edge.
  keep *= mix( ${FIELD.middle.toFixed(2)}, 1.0, smoothstep( 0.35, 0.95, r ) );
  gl_FragColor = vec4( color, cover * ${(FIELD.cover / 0.92).toFixed(3)} ) * keep;
}`;

export const TRAP_FRAG = /* glsl */ `
${COMMON}
uniform float uArmed;         // 0 to 1 while it arms, 1 when it is ready
uniform float uNet;           // 1 when it holds what it catches
${LETTER}
${KIN_UNIFORMS}
${JOIN}
void main() {
  float r = length( vP ), t = uTime, a = atan( vP.y, vP.x ) + uSeed, s = TURN / 6.0;
  vec2 m = vP * uRadius;
  float knot = 0.36 / uRadius, id = floor( a / s ), turn = ( id + 0.5 ) * s - uSeed;
  vec2 p = rot( turn ) * m;
  float ready = step( 1.0, uArmed ), out_ = mix( knot, 0.97, uArmed ) * uRadius;
  // Slack while it arms, straight and faintly trembling once it is ready.
  float y = ( 1.0 - uArmed ) * sin( p.x * 5.0 + id * 2.0 ) * 0.14 + ready * sin( p.x * 9.0 - t * 14.0 ) * 0.008;
  float on = step( knot * uRadius * 0.8, p.x ) * step( p.x, out_ ), l = abs( p.y - y );
  lay( uEdge * 0.6, smoothstep( 0.12, 0.03, l ) * on * 0.75, 0.7 );
  float glint = smoothstep( 0.25, 0.0, abs( fract( p.x / uRadius * 0.7 - t * 0.45 ) - 0.5 ) ) * ready;
  lay( paint( 0.35 + 0.4 * glint ), smoothstep( 0.045, 0.02, l ) * on, 0.5 );
  // The pins at the end of every thread: where it triggers.
  float pin = length( p - vec2( 0.93 * uRadius, 0.0 ) );
  lay( paint( 0.4 + 0.25 * ready ), smoothstep( 0.085, 0.05, pin ) * uArmed, 0.7 );
  if ( uNet > 0.5 ) for ( int k = 1; k < 3; k++ ) {
    float w = ( 0.36 + 0.27 * float( k ) ) * uRadius, sag = p.x - w * ( 0.86 + 0.14 * abs( p.y ) / ( w * 0.52 ) );
    lay( uEdge * 0.6, smoothstep( 0.1, 0.03, abs( sag ) ) * step( w, out_ ) * 0.6, 0.6 );
    lay( paint( 0.38 ), smoothstep( 0.035, 0.015, abs( sag ) ) * step( w, out_ ), 0.5 );
  }
  // The knot: the letter of the spell in six sides.
  float hx = r * cos( mod( a + t * 0.25 * ( 1.0 - ready ), s ) - s * 0.5 ) / 0.8660254 / knot;
  lay( uEdge * 0.7, smoothstep( 1.0, 0.94, hx ) * 0.85, 0.9 );
  lay( paint( 0.45 + 0.3 * ready ), smoothstep( 0.14, 0.06, abs( hx - 0.92 ) ), 0.6 );
  lay( paint( 0.55 + 0.2 * ready ), letter( m / 0.36 * 0.8, hash( vec3( uSeed, 3.0, 1.0 ) ) ) * step( hx, 0.9 ), 0.5 );
  join( m * 3.4, t * 0.8, 1.0 );
  lay( uBody, exp( -r * r * 9.0 ) * 0.05 * ready * ( 0.8 + 0.2 * sin( t * 3.0 ) ), 0.0 );
  gl_FragColor = vec4( color, cover ) * uOpen * uLeft;
}`;
