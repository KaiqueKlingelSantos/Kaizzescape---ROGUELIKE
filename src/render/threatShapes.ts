import { MATTERS } from '../data/threatVfx';
import { defineIds, HELPERS, PAINT } from './blastShapes';
import type { BlastShapes } from './blastView';

/**
 * The enemies' blows drawn (docs/combat-overhaul/COMBAT_ART_DIRECTION.md, "O golpe inimigo é matéria"): what a slam does to
 * the floor and throws up from it, and the strokes a claw, a blade or a body leaves in the air. Same helpers and the same
 * premultiplied color as the player's (blastShapes.ts), other shapes: matter first, dark; the hot wire only while it lands.
 */
const COMMON = `${defineIds(MATTERS)}\n${HELPERS}`;

const FLOOR = /* glsl */ `
varying vec2 vP;
uniform float uMark;
uniform float uPush;
uniform float uSketch;
${COMMON}
${PAINT}
vec3 color = vec3( 0.0 );
float cover = 0.0;
void lay( vec3 c, float a, float dark ) { color = mix( color, c, a ); cover = max( cover, a * dark ); }
/** Roots: the floor breaks along crooked lines that thin outward, and clods lift beside them. */
void rootFloor( float r, float ang ) {
  float crack = 0.0, lip = 0.0;
  for ( int k = 0; k < 2; k++ ) {
    float n = k == 0 ? 7.0 : 5.0;
    float a = ang / TURN * n + uSeed + float( k ) * 0.43, cell = mod( floor( a ), n ), h = hash( vec3( cell, uSeed, float( k ) + 3.0 ) );
    float to = ( 0.62 + 0.38 * h ) * uFront;
    float off = ( zig( r * 6.0 + h * 9.0, cell + uSeed ) - 0.5 ) * 0.6 * smoothstep( 0.0, 0.25, r );
    float l = abs( fract( a ) - 0.5 - off ) * r * TURN / n, w = 0.05 * ( 1.1 - r / to );
    crack = max( crack, smoothstep( w, w * 0.6, l ) * step( r, to ) );
    lip = max( lip, smoothstep( w * 3.6, w * 1.6, l ) * step( r, to * 1.02 ) );
  }
  vec3 c = plates( vP * 5.5 );
  float clod = lip * step( 0.25, c.z ) * smoothstep( 0.05, 0.12, c.y );
  float fade = smoothstep( 0.0, 0.35, uMark );
  lay( paint( 0.12 + 0.24 * c.z ) * 0.7, clod * fade, 0.85 );
  lay( uEdge * 0.25, crack * fade, 0.92 );
  lay( paint( 0.45 + 0.5 * uPush ), crack * uPush * uPush * 0.75, 0.8 );
}
/** Gloom: claws that close from the edge on a hole. */
void gloomFloor( float r, vec2 d, float ang ) {
  float n = 9.0, claw = 0.0, wire = 0.0;
  float a = ang / TURN * n + uSeed + ( 1.0 - r ) * 0.85, cell = mod( floor( a ), n ), h = hash( vec3( cell, uSeed, 3.0 ) );
  float from = mix( 0.95, 0.24 + 0.24 * h, uFront );
  float l = abs( fract( a ) - 0.5 ) * r * TURN / n, w = 0.13 * smoothstep( from - 0.02, 1.0, r ) * ( 0.7 + 0.6 * h ) * smoothstep( 1.0, 0.86, r );
  claw = smoothstep( w, w - 0.012, l ) * step( from, r );
  wire = claw * smoothstep( w - 0.03, w - 0.005, l );
  float hole = smoothstep( 0.0, 0.08, 0.5 * uFront * ( 0.7 + 0.5 * noise( vec3( d * 3.0, uSeed ) ) ) - r );
  float fade = smoothstep( 0.0, 0.3, uMark );
  lay( uEdge * 0.5, hole * fade, 0.8 );
  lay( paint( 0.1 ), claw * fade, 0.9 );
  lay( paint( 0.3 + 0.6 * uPush ), wire * fade * ( 0.35 + 0.65 * uPush ), 0.8 );
}
/** Bone: the slabs of the floor break and tilt; each keeps one lit edge. */
void boneFloor( float r ) {
  vec3 c = plates( vP * 3.0 );
  vec2 from = vP * 3.0 - plateAt;
  float far = length( plateAt ) / 3.0, wild = fract( c.z * 13.0 );
  float on = step( far, uFront * ( 0.98 - 0.42 * wild ) ) * step( far, 0.86 ) * smoothstep( 0.0, 0.2, uMark - 0.25 * wild );
  float tilt = dot( from, vec2( cos( c.z * 40.0 ), sin( c.z * 40.0 ) ) );
  float split = smoothstep( 0.09, 0.03, c.y );
  lay( paint( 0.2 + 0.24 * smoothstep( -0.35, 0.35, tilt ) ) * 0.62, on * step( 0.09, c.y ) * smoothstep( 0.05, 0.4, uMark ) * 0.85, 0.85 );
  lay( uEdge * 0.3, on * split, 0.9 );
  lay( paint( 0.4 + 0.6 * uPush ), on * split * uPush * smoothstep( 0.75, 0.2, r ), 0.8 );
}
/** Drowned bronze: a toll standing in the water, two rings of waves that cross and break each other. */
void bronzeFloor( float r, vec2 d ) {
  vec2 other = vP - vec2( cos( uSeed ), sin( uSeed ) ) * 0.3;
  float w1 = sin( r * 26.0 - uTime * 17.0 ), w2 = sin( length( other ) * 21.0 - uTime * 13.0 );
  float swell = ( w1 + w2 * 0.8 ) * 0.5 + ( noise( vec3( vP * 5.0, uTime * 1.5 + uSeed ) ) - 0.5 ) * 0.8;
  float edge = uFront * ( 0.84 + 0.16 * noise( vec3( d * 2.4, uSeed ) ) );
  float in_ = smoothstep( edge, edge - 0.06, r ) * smoothstep( 0.0, 0.4, uMark );
  float crest = smoothstep( 0.25, 0.6, swell ) * smoothstep( 0.05, 0.3, r );
  lay( uEdge * 0.7, in_ * 0.75, 0.7 );
  lay( paint( 0.22 + 0.24 * uMark ), in_ * crest * 0.8, 0.7 );
  lay( paint( 1.0 ), in_ * crest * smoothstep( edge - 0.22, edge - 0.05, r ) * uPush * 0.8, 0.6 );
}
/** Wax: a thick splat of round lobes, its lip still soft, that skins over and dulls. */
void waxFloor( float r, vec2 d, float ang ) {
  float n = 10.0, a = ang / TURN * n + uSeed, cell = mod( floor( a ), n ), h = hash( vec3( cell, uSeed, 3.0 ) );
  float lobe = sqrt( max( 0.0, 1.0 - pow( abs( fract( a ) - 0.5 ) * 2.0, 2.0 ) ) );
  float left = uFront * ( 0.4 + 0.2 * noise( vec3( d * 2.0, uSeed ) ) + lobe * ( 0.1 + 0.3 * h * h ) ) * ( 0.35 + 0.65 * smoothstep( 0.0, 0.75, uMark ) ) - r;
  float in_ = smoothstep( 0.0, 0.02, left ) * smoothstep( 0.0, 0.3, uMark );
  float lit = 0.5 + 0.5 * dot( d, vec2( -0.7, -0.7 ) );
  float lip = smoothstep( 0.1, 0.03, left );
  float skin = smoothstep( 0.05, 0.0, abs( noise( vec3( vP * 6.0, uSeed ) ) - 0.5 ) ) * ( 1.0 - uPush );
  lay( paint( 0.16 + 0.14 * lit ) * ( 0.3 + 0.5 * uMark * uMark ), in_, 0.9 );
  lay( paint( 0.3 + 0.2 * lit ) * ( 0.3 + 0.6 * uMark * uMark ), in_ * lip * 0.9, 0.9 );
  lay( uEdge, in_ * skin * 0.45, 0.9 );
  lay( paint( 1.0 ), in_ * smoothstep( 0.06, 0.02, left ) * uPush * 0.9, 0.8 );
}
/** Steel: straight cuts across the floor, none through the middle, with the edge of the cut thrown up. */
void steelFloor( float r ) {
  float cut = 0.0, burr = 0.0;
  for ( int k = 0; k < 7; k++ ) {
    float h = hash( vec3( float( k ), uSeed, 2.0 ) ), g = hash( vec3( float( k ), uSeed, 5.0 ) );
    float a = ( float( k ) + 0.6 * h ) / 7.0 * TURN;
    vec2 u = vec2( cos( a ), sin( a ) ), q = vec2( dot( vP, u ), dot( vP, vec2( -u.y, u.x ) ) - ( g - 0.5 ) * 0.34 );
    float from = 0.08 + 0.2 * g, to = ( 0.6 + 0.36 * h ) * uFront;
    float w = 0.03 * smoothstep( from, from + 0.12, q.x ) * smoothstep( to, to - 0.4, q.x );
    cut = max( cut, smoothstep( w, w * 0.5, abs( q.y ) ) * step( 0.001, w ) );
    burr = max( burr, smoothstep( w * 0.7, 0.0, abs( q.y - w * 1.5 ) ) * step( 0.001, w ) );
  }
  float fade = smoothstep( 0.0, 0.4, uMark );
  lay( paint( 0.4 ) * 0.7, burr * fade * 0.8, 0.7 );
  lay( uEdge * 0.25, cut * fade, 0.92 );
  lay( paint( 1.0 ), cut * uPush * 0.9, 0.85 );
}
/** Blood: thrown out in long spikes that end in a bead. */
void bloodFloor( float r, vec2 d, float ang ) {
  float wet = smoothstep( 0.0, 0.03, uFront * ( 0.16 + 0.24 * noise( vec3( d * 3.4, uSeed ) ) ) - r ), bead = 0.0;
  for ( int k = 0; k < 2; k++ ) {
    float n = 13.0 + 8.0 * float( k ), a = ang / TURN * n + uSeed + float( k ) * 0.3, cell = mod( floor( a ), n );
    float h = hash( vec3( cell, uSeed, float( k ) + 8.0 ) );
    float to = uFront * ( 0.34 + 0.6 * h ), l = abs( fract( a ) - 0.5 - ( h - 0.5 ) * 0.4 ) * r * TURN / n;
    float w = ( 0.018 + 0.03 * fract( h * 31.0 ) ) * ( 1.0 - 0.85 * r / to );
    if ( fract( h * 5.0 ) < 0.38 ) continue;
    wet = max( wet, smoothstep( w, w * 0.6, l ) * step( r, to ) );
    float b = length( vec2( ( r - to ) * 0.7, l ) ) - 0.012 - 0.034 * fract( h * 9.0 );
    bead = max( bead, smoothstep( 0.006, -0.006, b ) );
  }
  wet = max( wet, bead ) * smoothstep( 0.0, 0.3, uMark - 0.2 * noise( vec3( vP * 6.0, uSeed ) ) );
  lay( paint( 0.14 + 0.18 * uMark ) * ( 0.4 + 0.45 * uMark ), wet, 0.92 );
  lay( paint( 1.0 ), wet * uPush * smoothstep( uFront - 0.35, uFront, r ), 0.8 );
}
/** Ink: one dry turn of the brush around a blot, and the words it was about to say. */
void inkFloor( float r, vec2 d, float ang ) {
  float way = fract( ang / TURN + uSeed ), run = uFront * 1.15 - way;
  float bristle = noise( vec3( way * 7.0, r * 46.0, uSeed ) );
  float half_ = 0.15 * smoothstep( 0.0, 0.08, way ) * ( 1.0 - 0.55 * way );
  float band = smoothstep( half_, half_ - 0.025, abs( r - 0.68 - 0.1 * way ) ) * step( 0.0, run ) * smoothstep( way * 0.95, way * 0.95 - 0.12, 1.0 - bristle * 0.75 );
  float blot = smoothstep( 0.0, 0.025, uFront * ( 0.2 + 0.2 * noise( vec3( d * 2.6, uSeed ) ) ) - r );
  float words = 0.0;
  vec2 g = vP * 7.0, i = floor( g );
  float h = hash( vec3( i, uSeed ) );
  if ( r > 0.34 && r < 0.6 * uFront && h > 0.35 ) words = letter( ( fract( g ) - 0.5 ) * 1.15, h ) * smoothstep( 0.0, 0.1, uMark - 0.5 * h );
  float fade = smoothstep( 0.0, 0.35, uMark );
  lay( uEdge * 0.8, max( blot, band ) * fade, 0.93 );
  lay( uEdge, words * 0.8, 0.85 );
  lay( paint( 1.0 ), band * smoothstep( 0.16, 0.0, run ) * smoothstep( 0.0, 0.3, uPush ), 0.8 );
}
/** Rift: a star torn in the floor, nothing under it; it closes to a hair. */
void riftFloor( float r, float ang ) {
  float n = 14.0, a = ang / TURN * n + floor( uSeed ), cell = floor( a ), f = fract( a );
  float p = hash( vec3( mod( cell, n ), uSeed, 3.0 ) ), q = hash( vec3( mod( cell + 1.0, n ), uSeed, 3.0 ) );
  // Points and notches by turns, straight between them.
  float even = mod( cell, 2.0 ), at = 1.0 / mix( 1.0 / mix( 0.2 + 0.12 * p, 0.45 + 0.55 * p, even ), 1.0 / mix( 0.45 + 0.55 * q, 0.2 + 0.12 * q, even ), f );
  float open_ = uFront * smoothstep( 0.0, 0.75, uMark );
  float left = at * ( 0.12 + 0.88 * open_ ) - r;
  float in_ = smoothstep( 0.0, 0.015, left );
  vec2 g = vP * 13.0;
  float star = step( 0.9, hash( vec3( floor( g ), uSeed ) ) ) * smoothstep( 0.2, 0.05, length( fract( g ) - 0.5 ) );
  lay( uEdge * 0.3, in_, 0.97 );
  lay( paint( 0.5 ), in_ * star, 0.9 );
  lay( paint( 0.36 + 0.64 * uPush ), in_ * smoothstep( 0.045, 0.01, left ) * ( 0.4 + 0.6 * uPush ) * smoothstep( 0.0, 0.2, uMark ), 0.9 );
}
/** Cable: the marks of lashes that crossed, each with the twist of the strand pressed in it. */
void cableFloor( float r ) {
  float lash = 0.0, twist = 0.0;
  for ( int k = 0; k < 5; k++ ) {
    float h = hash( vec3( float( k ), uSeed, 2.0 ) ), g = hash( vec3( float( k ), uSeed, 5.0 ) );
    float a = ( float( k ) + h * 0.7 ) / 5.0 * TURN, big = 0.7 + 0.8 * g;
    vec2 q = vP - vec2( cos( a ), sin( a ) ) * ( big - 0.1 + 0.3 * h );
    float l = length( q ) - big, along = atan( q.y, q.x ) * big;
    float w = 0.05 * smoothstep( 1.0, 0.55, r / max( uFront, 0.05 ) );
    float in_ = smoothstep( w, w * 0.7, abs( l ) ) * step( 0.004, w );
    lash = max( lash, in_ );
    twist = max( twist, in_ * smoothstep( 0.3, 0.6, fract( along * 9.0 + l * 11.0 ) ) );
  }
  float fade = smoothstep( 0.0, 0.4, uMark );
  lay( uEdge * 0.5, lash * fade, 0.92 );
  lay( paint( 0.24 ) * 0.7, twist * fade * 0.7, 0.85 );
  lay( paint( 1.0 ), lash * uPush * uPush * 0.8, 0.8 );
}
void main() {
  if ( uSketch > 0.0 ) discard;
  float r = length( vP );
  vec2 d = vP / max( r, 0.0001 );
  float stop = min( 1.0, reach( d ) ), ang = atan( vP.y, vP.x );
  if ( uWeave == ROOT ) rootFloor( r, ang );
  else if ( uWeave == GLOOM ) gloomFloor( r, d, ang );
  else if ( uWeave == BONE ) boneFloor( r );
  else if ( uWeave == BRONZE ) bronzeFloor( r, d );
  else if ( uWeave == WAX ) waxFloor( r, d, ang );
  else if ( uWeave == STEEL ) steelFloor( r );
  else if ( uWeave == BLOOD ) bloodFloor( r, d, ang );
  else if ( uWeave == INK ) inkFloor( r, d, ang );
  else if ( uWeave == RIFT ) riftFloor( r, ang );
  else cableFloor( r );
  float inside = smoothstep( stop, stop - 0.02, r );
  if ( inside * max( cover, color.r + color.g + color.b ) < 0.004 ) discard;
  gl_FragColor = vec4( color * cover * inside, cover * inside );
}`;

const CROWN_VERT = /* glsl */ `
attribute float aRing;
varying vec2 vDir;
varying float vUp;
varying float vRing;
uniform float uHeight;
uniform float uLean;
${COMMON}
/** Every vertex of a piece moves with the piece: base, height and lean are the cell's. */
void main() {
  vec2 d = position.xz;
  float v = position.y, n = aRing > 0.5 ? 5.0 : 12.0;
  float cell = floor( mod( atan( d.y, d.x ) / TURN * n + n + 0.01, n ) );
  float h = hash( vec3( cell, uSeed, 5.0 + aRing ) ), g = hash( vec3( cell, uSeed, 11.0 + aRing ) );
  float stop = min( 1.0, reach( d ) );
  float base = aRing > 0.5 ? 0.08 + 0.14 * h * uFront : uFront * ( 0.4 + 0.42 * h );
  float tall = ( aRing > 0.5 ? 1.0 + 0.3 * g : 0.5 + 0.6 * g ) * uHeight * clamp( uFront * 1.8 - 0.6 * h, 0.05, 1.0 );
  float lean = v * ( 0.5 + 0.8 * h ), up = v;
  if ( uWeave == ROOT ) lean = v * v * ( 0.4 + 1.1 * h );
  else if ( uWeave == GLOOM ) { base = uFront * ( aRing > 0.5 ? 0.5 : 0.82 ); lean = v * v * 1.3; }
  else if ( uWeave == BLOOD || uWeave == BRONZE || uWeave == WAX ) { lean = v * ( 0.6 + 0.8 * h ) * ( 0.35 + uFront ); up = v * 1.5 - v * v * min( 1.5, 0.5 + uTime * 2.6 ); }
  // Pages and glass leave the floor: they hang and drift apart.
  else if ( uWeave == INK ) { base += uTime * 0.25 * h; up = v + uTime * ( 0.7 + g ); }
  else if ( uWeave == RIFT ) up = v + 0.12 + uTime * 0.35 * g;
  else if ( uWeave == CABLE ) { base = uFront * ( aRing > 0.5 ? 0.25 : 0.62 ); lean = 4.0 * v * ( 1.0 - v ) * 0.5 + v * 0.4; }
  float out_ = clamp( base + ( aRing > 0.5 ? 0.35 : 1.0 ) * uLean * lean, 0.02, stop * 0.98 );
  vDir = d; vUp = v; vRing = aRing;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( d.x * out_, tall * max( up, 0.0 ), d.y * out_, 1.0 );
}`;

const CROWN = /* glsl */ `
varying vec2 vDir;
varying float vUp;
varying float vRing;
uniform float uTorn;
${COMMON}
${PAINT}
/** One standing piece: x across it (-0.5 to 0.5), h and g its own numbers. */
void piece( float x, float h, float g, out float heat, out float cover ) {
  float v = vUp;
  cover = 0.95;
  if ( g < 0.12 ) discard;
  if ( uWeave == ROOT ) {
    // A thorn: thick at the foot, hooked, with a ridge that catches the light.
    float half_ = ( 0.2 + 0.12 * g ) * pow( max( 0.0, 1.0 - v ), 0.8 ), bent = x - ( h - 0.5 ) * 0.5 * v * v;
    if ( abs( bent ) > half_ || v > 1.0 - uTorn * 1.1 ) discard;
    float grain = noise( vec3( bent * 16.0, v * 5.0, h * 20.0 ) );
    heat = ( bent > 0.0 ? 0.3 : 0.14 ) + 0.14 * grain + 0.5 * smoothstep( 0.75, 1.0, v ) * smoothstep( 0.5, 0.0, uTorn );
  } else if ( uWeave == GLOOM ) {
    float half_ = 0.24 * ( 1.0 - v ) * ( 0.5 + 0.5 * sin( min( 1.0, v * 2.4 + 0.3 ) * 3.14159 * 0.5 ) ), bent = x - 0.3 * v * v;
    if ( abs( bent ) > half_ || noise( vec3( x * 5.0, v * 4.0, h * 9.0 ) ) + 0.2 < uTorn * 1.2 ) discard;
    heat = 0.06 + 0.75 * smoothstep( half_ - 0.05, half_, bent ) * ( 1.0 - 0.6 * uTorn );
  } else if ( uWeave == BONE ) {
    // A splintered long bone: a shaft, a knob at the top, a jagged foot.
    float knob = length( vec2( abs( x ) - 0.07, ( v - 0.88 ) * 1.1 ) ), half_ = 0.075 + 0.05 * pow( abs( v - 0.45 ) * 2.0, 2.0 );
    if ( ( abs( x ) > half_ && knob > 0.13 ) || v > 0.98 || v < 0.12 * hash( vec3( floor( x * 22.0 ), h, 1.0 ) ) || uTorn > 0.55 + 0.45 * h ) discard;
    heat = 0.2 + 0.28 * smoothstep( 0.1, -0.12, x );
  } else if ( uWeave == BRONZE ) {
    // A sheet of water with a ragged crest, seen through.
    float crest = 0.55 + 0.45 * noise( vec3( x * 5.0 + h * 9.0, uTime * 5.0, h * 11.0 ) );
    float half_ = 0.4 * ( 1.0 - 0.6 * v );
    if ( abs( x ) > half_ || v > crest || noise( vec3( x * 7.0, v * 5.0 - uTime * 6.0, h * 9.0 ) ) + 0.12 < uTorn * 1.1 ) discard;
    heat = 0.16 + 0.34 * smoothstep( crest - 0.2, crest, v ) + 0.12 * smoothstep( 0.1, -0.2, x );
    cover = 0.62 + 0.3 * smoothstep( crest - 0.2, crest, v );
  } else if ( uWeave == WAX ) {
    // A fat drip pulled up on its neck; it slumps instead of breaking.
    float top = 0.66 + 0.26 * h, size = 0.17 + 0.09 * g, neck = 0.12 * ( 1.0 - 0.4 * v ) + 0.16 * smoothstep( 0.35, 0.0, v ) - 0.12 * uTorn;
    float head = length( vec2( x, ( v - top + size ) * 1.15 ) ) - size * ( 1.0 - 0.7 * smoothstep( 0.5, 1.0, uTorn ) );
    if ( ( head > 0.0 && ( abs( x ) > neck || v > top - size ) ) || v > 1.25 - 1.3 * uTorn ) discard;
    heat = 0.26 + 0.24 * smoothstep( 0.12, -0.12, x ) + 0.3 * smoothstep( 0.35, 0.0, uTorn ) * smoothstep( 0.6, 1.0, v / top );
  } else if ( uWeave == STEEL ) {
    // Slivers, thin and straight, lit on one side.
    float half_ = 0.07 * ( 1.0 - v ) + 0.012, bent = x - ( h - 0.5 ) * 0.5 * v;
    if ( abs( bent ) > half_ || uTorn > 0.45 + 0.5 * h ) discard;
    heat = bent > 0.0 ? 0.48 : 0.18;
    heat += 0.5 * smoothstep( 0.35, 0.0, uTorn ) * smoothstep( 0.4, 0.0, v );
  } else if ( uWeave == BLOOD ) {
    float size = 0.12 + 0.1 * g, strand = ( 0.05 + 0.08 * v ) * ( 1.0 - 1.1 * uTorn ) * step( 0.25 + 0.5 * uTorn, 0.8 + 0.5 * sin( v * 17.0 + h * 20.0 ) );
    vec2 q = vec2( x, ( v - 0.8 ) * 0.9 );
    if ( v > 0.95 || ( length( q ) > size * ( 1.0 - 0.6 * uTorn ) && abs( x ) > strand ) ) discard;
    heat = 0.2 + 0.16 * smoothstep( 0.05, -0.1, x ) + 0.3 * smoothstep( 0.07, 0.02, length( q - vec2( -0.05, 0.05 ) ) );
  } else if ( uWeave == INK ) {
    // Pages: four-cornered, turning, written on, burnt away from a corner by the ink.
    float t = h * 6.0 + uTime * ( 2.0 + 3.0 * g ), wide = 0.32 * ( 0.35 + 0.65 * abs( cos( t ) ) );
    vec2 q = vec2( x / wide, ( v - 0.45 + 0.35 * x * ( h - 0.5 ) ) / 0.34 );
    float bite = noise( vec3( q * 2.3, h * 20.0 ) );
    if ( max( abs( q.x ), abs( q.y ) ) > 1.0 || bite + 0.3 < uTorn * 1.3 ) discard;
    float line = step( 0.45, fract( q.y * 3.2 ) ) * step( abs( q.x ), 0.72 ) * step( q.x, 0.72 - 0.7 * hash( vec3( floor( q.y * 3.2 ), h, 2.0 ) ) );
    heat = mix( cos( t ) > 0.0 ? 0.4 : 0.27, 0.08, line );
    heat = mix( 0.06, heat, smoothstep( 0.0, 0.1, bite + 0.3 - uTorn * 1.3 ) );
  } else if ( uWeave == RIFT ) {
    // Splinters of nothing: three flat faces, one of them bright.
    float half_ = ( 0.16 + 0.12 * g ) * ( v < 0.35 ? v / 0.35 : ( 1.0 - v ) / 0.65 ), ridge = ( h - 0.5 ) * 0.2;
    if ( abs( x ) > half_ || uTorn > 0.4 + 0.6 * h ) discard;
    heat = x > ridge ? ( v > 0.35 + x ? 0.46 : 0.2 ) : 0.04;
    heat += 0.45 * smoothstep( 0.03, 0.0, half_ - abs( x ) ) * smoothstep( 0.5, 0.0, uTorn );
  } else {
    // A strand thrown up in a loop; its twist runs around it.
    float ring = abs( length( vec2( x * 1.15, ( v - 0.42 ) * 0.92 ) ) - 0.36 ), half_ = 0.075 * ( 1.0 - 0.5 * uTorn );
    float way = atan( v - 0.42, x );
    if ( ring > half_ || fract( way / TURN + h ) < uTorn * 0.95 ) discard;
    heat = 0.13 + 0.17 * step( 0.5, fract( way * 3.2 + ring * 7.0 ) );
  }
}
void main() {
  float heat, cover, n = vRing > 0.5 ? 5.0 : 12.0;
  float a = mod( atan( vDir.y, vDir.x ) / TURN * n + n, n ), cell = floor( mod( a + 0.01, n ) );
  piece( a - cell - 0.5, hash( vec3( cell, uSeed, 5.0 + vRing ) ), hash( vec3( cell, uSeed, 11.0 + vRing ) ), heat, cover );
  gl_FragColor = vec4( paint( heat ) * cover, cover );
}`;

export const THREAT_SHAPES: BlastShapes = { names: MATTERS, floorFrag: FLOOR, crownVert: CROWN_VERT, crownFrag: CROWN };

/**
 * What a blow leaves in the air: a swipe (`uKind` 0, from one side of its arc to the other, falling from shoulder to knee),
 * a body that lunges (1) and a beam (2). `position.x` runs along it, `position.z` across it.
 */
export const STROKE_VERT = /* glsl */ `
uniform int uKind;
uniform float uArc;
uniform float uLength;
uniform float uWide;
uniform float uFan;           // a sweeping beam opens with the distance, as its hit does: meters of width per meter
varying vec2 vS;              // along (0 to 1) and across (0 to 1)
varying vec2 vAt;             // where on the floor, in shares of the reach
void main() {
  float u = position.x, v = position.z;
  vec3 at;
  if ( uKind == 0 ) {
    float a = mix( -uArc, uArc, u ), r = mix( 0.3, 1.0, v );
    vAt = vec2( cos( a ), sin( a ) ) * r;
    at = vec3( vAt.x * uLength, 0.85 - 0.72 * u, vAt.y * uLength );
  } else {
    vAt = vec2( 0.0 );
    at = vec3( u * uLength, uKind == 1 ? 0.4 : 0.75, ( v - 0.5 ) * max( uWide, uFan * u * uLength ) );
  }
  vS = vec2( u, v );
  vec4 eye = modelViewMatrix * vec4( at, 1.0 );
  // A swipe passes in front of whoever it hits: nearer to the (orthographic) camera, so nothing moves on screen.
  if ( uKind == 0 ) eye.z += 1.6;
  gl_Position = projectionMatrix * eye;
}`;

export const STROKE_FRAG = /* glsl */ `
uniform int uKind;
uniform float uArc;
uniform float uLength;
uniform float uWide;
uniform float uSweep;         // how much of the way is behind it
uniform float uTorn;          // 0 while it lands, 1 when it is gone
uniform vec2 uStroke;         // how many strokes, and the thickness of each
varying vec2 vS;
varying vec2 vAt;
${COMMON}
${PAINT}
void main() {
  float u = vS.x, v = vS.y;
  // Meters along and across, so a wide swipe is not a stretched small one.
  float s = uKind == 0 ? u * uArc * 1.3 * uLength : u * uLength;
  float across = uKind == 0 ? 0.7 * uLength : uWide;
  if ( uKind == 0 && length( vAt ) > reach( vAt / max( length( vAt ), 0.001 ) ) ) discard;
  if ( uKind != 2 && u > uSweep ) discard;
  // A wide body leaves more tears, not wider ones.
  float count = uKind == 2 ? 1.0 : uKind == 1 ? max( uStroke.x, floor( uWide / 0.55 ) ) : uStroke.x, half_ = uKind == 0 ? uStroke.y / 0.7 * 0.5 : uKind == 1 ? 0.3 / count : 0.5;
  // The nearest stroke: claws are not parallel, they open toward the end.
  float room = 1.0 / count, k = clamp( floor( v / room ), 0.0, count - 1.0 ), h = hash( vec3( k, uSeed, 3.0 ) );
  float mid = count < 1.5 ? ( uKind == 0 ? 0.72 : 0.5 ) : ( k + 0.5 + ( h - 0.5 ) * 0.25 ) * room;
  if ( uKind == 0 ) mid += 0.16 * ( u - 0.5 ) * ( u - 0.5 ) * 4.0 * ( count > 1.5 ? 0.35 : -1.0 );
  float taper = uKind == 2 ? 1.0 : uKind == 1 ? smoothstep( 0.0, 0.5, u ) * smoothstep( 1.0, 0.93, u ) : pow( sin( 3.14159 * clamp( pow( u, 0.8 ), 0.0, 1.0 ) ), 0.7 );
  float w = half_ * taper, off = v - mid, cover = 0.92, heat;
  float n = noise( vec3( s * 3.0, v * across * 6.0, uSeed + k ) );
  // What it is made of changes its outline first.
  if ( uWeave == ROOT ) { float barb = fract( s * 2.6 + k * 0.37 ); w *= 0.55 + 0.75 * barb * step( 0.0, off ) + 0.25 * n; }
  else if ( uWeave == GLOOM ) off -= w * 0.5 * smoothstep( 0.2, 0.8, u );
  else if ( uWeave == BONE ) { float seg = abs( fract( s * 2.4 ) - 0.5 ) * 2.0; w *= 0.34 + 0.66 * smoothstep( 0.95, 0.55, seg ); }
  else if ( uWeave == WAX ) w *= 0.55 + 0.7 * noise( vec3( s * 2.2, 1.0, uSeed ) ) * ( off > 0.0 ? 1.35 : 0.8 );
  else if ( uWeave == BLOOD ) w *= 0.45 + 0.9 * noise( vec3( s * 5.0, k * 7.0, uSeed ) );
  else if ( uWeave == RIFT ) off += ( zig( s * 3.4, uSeed + k ) - 0.5 ) * half_ * 1.3;
  else if ( uWeave == STEEL && uKind == 1 ) w *= 0.42;
  else if ( uWeave == CABLE ) off += sin( s * 5.0 + k * 2.4 ) * half_ * 0.45;
  if ( uKind == 2 ) w = 0.42 * ( uWeave == RIFT ? 0.8 : 0.86 + 0.28 * ( noise( vec3( s * 2.6 - uTime * 11.0, off > 0.0 ? 3.0 : 7.0, uSeed ) ) - 0.5 ) )
    // Thin where it leaves the hand, torn where it ends; the last hand's breadth is only the tatters.
    * smoothstep( -0.25, 0.7, s ) * ( 1.0 - 0.75 * smoothstep( 0.22, 0.0, uLength - s - 0.16 * noise( vec3( off * 24.0, uTime * 17.0, uSeed ) ) ) );
  float e = abs( off ) / max( w, 0.0001 );
  if ( e > 1.0 ) discard;
  float rim = smoothstep( 0.5, 0.85, e );
  // Then its inside.
  if ( uWeave == INK && uKind != 2 ) { if ( noise( vec3( s * 1.3, v * across * 34.0, uSeed ) ) < 0.18 + 0.5 * u + 0.5 * uTorn ) discard; heat = 0.03; rim *= 0.5; }
  else if ( uWeave == BRONZE ) { float wave = sin( e * 15.0 - uTime * 26.0 ); heat = 0.16 + 0.2 * smoothstep( 0.0, 0.8, wave ); cover = 0.7; }
  else if ( uWeave == STEEL ) heat = off > 0.0 ? 0.48 : 0.2;
  else if ( uWeave == RIFT ) { heat = 0.02; cover = 0.96; }
  else if ( uWeave == CABLE ) heat = 0.13 + 0.19 * step( 0.5, fract( s * 3.0 + off / half_ * 0.6 ) );
  else if ( uWeave == BONE ) heat = 0.2 + 0.26 * smoothstep( 0.5, -0.5, off / half_ );
  else if ( uWeave == GLOOM ) heat = 0.05;
  else heat = 0.14 + 0.22 * n;
  if ( uKind == 2 ) {
    // A beam keeps its dark heart and its hot rim to the end; the matter runs along inside it.
    float run = noise( vec3( s * 3.2 - uTime * 14.0, off * across * 9.0, uSeed ) );
    heat = max( mix( heat * 0.5, 0.4, smoothstep( 0.55, 0.8, run ) * smoothstep( 0.75, 0.2, e ) ), 0.95 * smoothstep( 0.42, 0.72, e ) );
    cover = 0.95;
  } else {
    // The wire: at the leading edge, while it lands.
    float lead = smoothstep( 0.7, 0.0, uSweep - u );
    heat = max( heat, ( 0.42 + 0.58 * lead ) * rim * ( 1.0 - 0.6 * uTorn ) );
    // It comes apart from where it began.
    if ( noise( vec3( s * 4.5, v * across * 8.0, uSeed + 9.0 ) ) * 0.7 + 0.45 * u + 0.12 < uTorn * 1.25 ) discard;
  }
  gl_FragColor = vec4( paint( heat ) * cover, cover );
}`;
