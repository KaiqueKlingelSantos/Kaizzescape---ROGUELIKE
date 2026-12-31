import type { ArenaFloor, HeartFigure } from '../data/surfaces';
import { heartFloorCode } from './heartFloors';

/**
 * The great figure set into a boss room's floor (docs/visual-overhaul/BIOME_REDESIGN.md §11), as shader code. Every
 * figure gives `kzsSlabAt` (which stone a point is on, how far in from its joints) and `kzsInlay` (its light, 0–1)
 * and wraps the biome's own paving, `kzsFieldAt`, which goes on outside it. No geometry and no texture.
 */
const f1 = (v: number): string => v.toFixed(3);

const PARS = /* glsl */ `uniform vec2 kzsDais;
// 1 while the last point asked for lies on the figure: it has tones of its own.
float kzsIn = 0.0;
float kzsH( float x, float y ) { return fract( sin( x * 12.99 + y * 78.23 + 1.7 ) * 437.58 ); }
// The id's fraction after the tone scale of groundColor picks the tone (0–1). e: meters to the nearest joint; cut: 0 in an engraved line, 1 off it.
vec2 kzsStone( vec4 a, float tone, float h, float e, float cut ) {
  kzsIn = 1.0;
  float g = clamp( ( e + ( a.b - 0.5 ) * 0.04 ) * 4.2, 0.0, 1.0 );
  return vec2( ( 1.0 + clamp( tone + 0.18 * ( h - 0.5 ), 0.02, 0.98 ) ) / 7.31, min( g, 0.13 + 0.87 * cut ) );
}
float kzsCut( float dist, float w ) { return smoothstep( w * 0.4, w, dist ); }
`;

/** A slab function: `v` from the middle, `d` its length, `t` its turn (0–1). Past `radius` the biome's paving goes on. */
const slabs = (radius: number, body: string): string => /* glsl */ `vec2 kzsSlabAt( vec4 a, vec2 p ) {
  vec2 v = p - kzsDais;
  float d = length( v );
  kzsIn = 0.0;
  if ( d > ${f1(radius)} ) return kzsFieldAt( a, p );
  float t = atan( v.y, v.x ) / 6.2832 + 0.5;
${body}}
`;
const inlay = (radius: number, body: string): string => /* glsl */ `float kzsInlay( vec2 p ) {
  vec2 v = p - kzsDais;
  float d = length( v );
  if ( d > ${f1(radius)} || d < 0.5 ) return 0.0;
  float t = atan( v.y, v.x ) / 6.2832 + 0.5;
${body}}`;

type Reel = Extract<ArenaFloor, { figure: 'reel' }>;

const FIGURES: { [F in ArenaFloor['figure']]: (d: F extends 'reel' ? Reel : ArenaFloor) => string } = {
  /** Rings of curved plates, iron and timber by turns, and the threads of light drawn over them in long spirals. */
  reel: (d) => {
    const last = d.rings.length - 1;
    const rings = d.rings.map((r, i) =>
      `  if ( d < ${f1(r)} ) return kzsRing( a, d, t, ${f1(i ? d.rings[i - 1] : 0)}, ${f1(r)}, ${f1(d.plates[i])}, ${f1(i % 2 ? 0.62 : 0.14)}, ${f1(d.wound.includes(i) ? 1 : 0)} );\n`).join('');
    return /* glsl */ `vec2 kzsRing( vec4 a, float d, float t, float r0, float r1, float n, float tone, float wound ) {
  float q = t * n, k = fract( q );
  float e = min( min( k, 1.0 - k ) * 6.2832 * d / n, min( r0 > 0.0 ? d - r0 : 9.0, r1 - d ) );
  float h = fract( sin( floor( q ) * 12.99 + r1 * 7.7 ) * 437.58 );
  e = ( e + ( a.b - 0.5 ) * 0.04 ) * 4.2;
  // Cable wound round the hub: seven turns to the meter.
  e = mix( e, min( e, 0.42 + 0.2 * cos( ( d - r0 ) * 43.98 ) ), wound );
  kzsIn = 1.0;
  return vec2( ( 1.0 + clamp( tone + 0.24 * ( h - 0.5 ), 0.02, 0.98 ) ) / 7.31, clamp( e, 0.0, 1.0 ) );
}
${slabs(d.radius, `${rings}  return kzsFieldAt( a, p );\n`)}${inlay(d.radius, `  float k = abs( fract( 12.0 * ( t + 0.075 * log( d ) ) ) - 0.5 ) * 6.2832 * d / 12.0;
  float line = 1.0 - smoothstep( 0.012, 0.045, k );
  float hub = 1.0 - smoothstep( 0.015, 0.05, abs( d - ${f1(d.rings[0])} ) );
  return max( line * smoothstep( ${f1(d.rings[last])}, ${f1(d.rings[last - 2])}, d ), hub );
`)}`;
  },

  /** The stump of the first tree, turned to stone: uneven growth rings, five cracks that widen outward, a rim of bark. */
  heartwood: (d) => /* glsl */ `// How far out in the wood a point lies: the rings are neither round nor centered.
float kzsAge( vec2 v, float d ) {
  vec2 o = v - vec2( 0.9, - 0.6 ) * ( 1.0 - d / ${f1(d.radius)} );
  float t = atan( o.y, o.x );
  return length( o ) * ( 1.02 + 0.035 * sin( 3.0 * t + 0.6 ) + 0.022 * sin( 5.0 * t + 2.1 ) + 0.01 * sin( 11.0 * t + 4.0 ) );
}
// Meters to the nearest crack, negative inside it.
float kzsCrack( vec2 v, float d ) {
  float t = atan( v.y, v.x ), e = 9.0;
  for ( int i = 0; i < 5; i ++ ) {
    float j = float( i ), from = 1.1 + 2.6 * fract( j * 0.37 );
    float k = t - ( j * 1.2566 - 2.7 + 0.42 * sin( j * 7.1 ) ) - 0.05 * sin( d * 1.7 + j * 2.0 ) - 0.02 * sin( d * 5.3 + j );
    k = abs( mod( k + 3.1416, 6.2832 ) - 3.1416 ) * d;
    e = min( e, k - 0.028 * ( d - from ) );
  }
  return e;
}
${slabs(d.radius, `  float r = kzsAge( v, d ), rim = ${f1(d.radius - 0.35)};
  if ( r > rim ) return kzsFieldAt( a, p );
  float e = min( kzsCrack( v, d ), rim - r );
  if ( r > rim - 0.8 ) {
    float q = t * 64.0 + 0.5 * sin( t * 88.0 ), k = fract( q );
    return kzsStone( a, 0.03, kzsH( floor( q ), 3.0 ), min( e, min( min( k, 1.0 - k ) * 0.8, r - rim + 0.8 ) ), 1.0 );
  }
  // Good years and lean ones.
  float q = r * 1.25 + 0.42 * sin( r * 1.9 ), i = floor( q ), k = q - i;
  float tone = 0.2 + 0.62 * k + 0.2 * ( kzsH( i, 1.0 ) - 0.5 );
  return kzsStone( a, tone, 0.5 + 0.4 * sin( r * 21.0 ), min( e, 0.05 + min( k, 1.0 - k ) * 0.5 ), 1.0 );
`)}${inlay(d.radius, `  float e = kzsCrack( v, d );
  return ( 1.0 - smoothstep( - 0.12, 0.03, e ) ) * smoothstep( ${f1(d.radius - 1.2)}, 3.0, d );
`)}`,

  /** A wheel of tombs, heads outward, around the lip of a bell; two bands of inscription. */
  graves: (d) => /* glsl */ `// A band of writing: strokes of uneven height, some missing. x: distance to a stroke, y: its lot.
vec2 kzsScript( float d, float t, float r0, float r1, float n ) {
  float q = t * n, h = kzsH( floor( q ), r1 );
  vec2 b = vec2( abs( fract( q ) - 0.5 ) * 6.2832 * d / n, abs( d - 0.5 * ( r0 + r1 ) - 0.1 * ( fract( h * 7.0 ) - 0.5 ) ) - ( 0.08 + 0.13 * fract( h * 13.0 ) ) );
  return vec2( h < 0.2 ? 9.0 : length( max( b, 0.0 ) ), h );
}
vec2 kzsTomb( vec4 a, float d, float t, float r0, float r1, float n, float turn ) {
  float q = t * n + turn, i = floor( q );
  float s = ( q - i - 0.5 ) * 6.2832 * d / n;
  float e = min( 3.1416 * d / n - abs( s ), min( d - r0, r1 - d ) ) - 0.03;
  // Carved on the lid: a border, and a sleeper wound in cloth, hood toward the rim. Feet have worn some of it away.
  float x = r1 - 0.5 - d, len = r1 - r0 - 1.0, k = clamp( x / len, 0.0, 1.0 );
  float w = 0.21 * sqrt( smoothstep( 0.0, 0.16, k ) ) + 0.17 * smoothstep( 0.14, 0.34, k ) - 0.24 * smoothstep( 0.34, 1.0, k );
  float body = max( abs( s ) - w, max( - x, x - len ) );
  float wrap = abs( fract( ( x + 0.35 * s * ( mod( floor( x / 0.42 ), 2.0 ) - 0.5 ) ) / 0.42 ) - 0.5 ) * 0.42;
  float face = abs( length( vec2( ( x - 0.12 * len - 0.06 ) * 0.8, s ) ) - 0.1 );
  float carve = min( abs( e - 0.17 ), min( abs( body ), body < 0.0 ? min( face, k > 0.3 ? wrap : 9.0 ) : 9.0 ) ) + 0.09 * smoothstep( 0.5, 0.75, a.a );
  float h = kzsH( i, n );
  return kzsStone( a, 0.35 + 0.5 * h, 0.5, e, kzsCut( carve, 0.06 ) );
}
${slabs(d.radius, `  if ( d < 1.3 ) return kzsStone( a, 0.1, 0.5, 1.3 - d, kzsCut( abs( d - 0.7 ), 0.07 ) );
  if ( d < 1.8 ) { float q = t * 8.0, k = fract( q ); return kzsStone( a, 0.9, kzsH( floor( q ), 2.0 ), min( min( k, 1.0 - k ) * d * 0.785, min( d - 1.3, 1.8 - d ) ), 1.0 ); }
  if ( d < 2.5 ) return kzsStone( a, 0.06, 0.5, min( d - 1.8, 2.5 - d ), kzsCut( kzsScript( d, t, 1.8, 2.5, 44.0 ).x, 0.05 ) );
  if ( d < 5.9 ) return kzsTomb( a, d, t, 2.5, 5.9, 12.0, 0.0 );
  if ( d < 6.6 ) return kzsStone( a, 0.06, 0.5, min( d - 5.9, 6.6 - d ), kzsCut( kzsScript( d, t, 5.9, 6.6, 124.0 ).x, 0.05 ) );
  return kzsTomb( a, d, t, 6.6, ${f1(d.radius)}, 24.0, 0.5 );
`)}${inlay(d.radius, `  vec2 k = d < 4.0 ? kzsScript( d, t, 1.8, 2.5, 44.0 ) : kzsScript( d, t, 5.9, 6.6, 124.0 );
  // Only some of the words still answer.
  return ( 1.0 - smoothstep( 0.015, 0.05, k.x ) ) * smoothstep( 0.45, 0.7, 0.5 + 0.5 * sin( t * 18.85 + d ) );
`)}`,

  /** The court's rose: eight points, each split into a light and a dark half, edged in brass, in a border of cut stone. */
  rose: (d) => /* glsl */ `// x: meters inside the outline (negative outside), y: signed turn from the point's axis, z: long point (0) or short (1).
vec3 kzsPoint( float d, float t ) {
  float q = t * 8.0 + 0.5, i = floor( q ), s = ( q - i - 0.5 ) * 0.7854, odd = mod( i, 2.0 );
  float tip = mix( ${f1(d.radius - 1.3)}, 6.0, odd );
  vec2 dir = normalize( vec2( 2.75 - tip, 1.14 ) );
  return vec3( dir.x * d * abs( sin( s ) ) - dir.y * ( d * cos( s ) - tip ), s, odd );
}
${slabs(d.radius, `  float edge = ${f1(d.radius)};
  if ( d > edge - 0.9 ) {
    float q = t * 40.0, k = fract( q ), i = floor( q );
    return kzsStone( a, mod( i, 2.0 ) > 0.5 ? 0.16 : 0.74, kzsH( i, 5.0 ), min( min( k, 1.0 - k ) * d * 0.157, min( d - edge + 0.9, edge - d ) ), 1.0 );
  }
  if ( d < 1.75 ) {
    // The seat's own seal: eight petals.
    float s = abs( fract( t * 8.0 ) - 0.5 ) * 0.7854 * d;
    return kzsStone( a, 0.82, 0.5, 1.75 - d, kzsCut( min( abs( d - 1.4 ), max( s, 0.4 - d ) + max( d - 1.1, 0.0 ) ), 0.06 ) );
  }
  vec3 k = kzsPoint( d, t );
  if ( k.x < 0.0 ) {
    vec2 f = kzsFieldAt( a, p );
    kzsIn = 0.0;
    return vec2( f.x, min( f.y, - k.x * 4.2 ) );
  }
  // Cut from courses of stone, a joint every meter and a half.
  float c = fract( d * cos( k.y ) / 1.5 );
  float e = min( min( k.x, d * abs( sin( k.y ) ) ), min( min( c, 1.0 - c ) * 1.5, d - 1.75 ) );
  return kzsStone( a, k.y > 0.0 ? 0.92 : 0.1, kzsH( floor( t * 8.0 + 0.5 ), floor( d / 1.5 ) ), e, 1.0 );
`)}${inlay(d.radius, `  vec3 k = kzsPoint( d, t );
  return ( 1.0 - smoothstep( 0.03, 0.06, abs( k.x + 0.05 ) ) ) * step( 1.8, d ) * step( d, ${f1(d.radius - 1)} );
`)}`,

  /** An instrument the size of a hall: graduated rim, twelve signs, an off-center scale, a pointer across it all. */
  astrolabe: (d) => /* glsl */ `// The pointer: x along it, y across it, z meters inside it (negative outside).
vec3 kzsHand( vec2 v ) {
  vec2 q = vec2( 0.85 * v.x + 0.527 * v.y, 0.85 * v.y - 0.527 * v.x );
  return vec3( q, min( 0.42 - 0.045 * abs( q.x ), 7.3 - abs( q.x ) ) - abs( q.y ) );
}
${slabs(d.radius, `  float edge = ${f1(d.radius)};
  if ( d > edge - 0.75 ) {
    float q = t * 72.0, k = fract( q ), i = floor( q );
    return kzsStone( a, mod( i, 2.0 ) > 0.5 ? 0.05 : 0.9, 0.5, min( min( k, 1.0 - k ) * d * 0.0873, min( d - edge + 0.75, edge - d ) ), 1.0 );
  }
  if ( d > 7.6 ) {
    // A sign in every house: a ring, and a stroke of its own tilt through it.
    float q = t * 12.0, i = floor( q ), k = q - i, m = 0.5 * ( edge - 0.75 + 7.6 ), h = kzsH( i, 9.0 ) * 6.2832;
    vec2 u = vec2( ( k - 0.5 ) * d * 0.5236, d - m );
    float carve = min( abs( length( u ) - 0.3 ), max( abs( u.x * cos( h ) + u.y * sin( h ) ), length( u ) - 0.55 ) );
    return kzsStone( a, 0.3, kzsH( i, 4.0 ), min( min( k, 1.0 - k ) * d * 0.5236, min( d - 7.6, edge - 0.75 - d ) ), kzsCut( carve, 0.07 ) );
  }
  vec3 k = kzsHand( v );
  if ( d < 0.85 ) return kzsStone( a, 0.05, 0.5, 0.85 - d, kzsCut( abs( d - 0.45 ), 0.07 ) );
  if ( k.z > 0.0 ) return kzsStone( a, 0.84, 0.5, k.z, 1.0 );
  float out0 = - k.z;
  vec2 u = v - vec2( - 1.35, 1.25 );
  float r = length( u );
  if ( r > 4.55 && r < 5.35 ) {
    float q = ( atan( u.y, u.x ) / 6.2832 + 0.5 ) * 48.0, i = floor( q ), f = q - i;
    return kzsStone( a, mod( i, 2.0 ) > 0.5 ? 0.04 : 0.26, 0.5, min( out0, min( min( f, 1.0 - f ) * r * 0.1309, min( r - 4.55, 5.35 - r ) ) ), 1.0 );
  }
  // The heavens of one city, engraved: circles of height and lines of the hours.
  float up = fract( length( v - vec2( 1.2, - 3.4 ) ) / 1.45 ), hour = fract( length( v - vec2( 8.5, 5.2 ) ) / 2.9 );
  float carve = min( min( up, 1.0 - up ) * 1.45, min( hour, 1.0 - hour ) * 2.9 );
  return kzsStone( a, r < 4.55 ? 0.66 : 0.52, a.a, min( out0, min( 7.6 - d, abs( r - 4.95 ) - 0.4 ) ), kzsCut( carve, 0.055 ) );
`)}${inlay(d.radius, `  vec3 k = kzsHand( v );
  float line = ( 1.0 - smoothstep( 0.012, 0.045, abs( k.y ) ) ) * step( 0.1, k.z ) * step( 0.85, d );
  // Stars: one pin at the heart of every sign.
  float s = ( fract( t * 12.0 ) - 0.5 ) * d * 0.5236;
  return max( line, 1.0 - smoothstep( 0.05, 0.12, length( vec2( s, d - ${f1((d.radius - 0.75 + 7.6) / 2)} ) ) ) );
`)}`,

  /** The slab in long curved shards that turn around one point and part more the farther out they lie. */
  whirl: (d) => /* glsl */ `// x: meters inside a shard (negative in the gap), y and z: which shard, w: where its arm ends.
vec4 kzsShard( float d, float t ) {
  float q = t * 11.0 + 1.7 * log( d ), i = floor( q ), f = q - i;
  i = mod( i, 11.0 );
  float h = kzsH( i, 1.0 ), l = log( d ) * 1.9 + h * 3.0, j = floor( l );
  l -= j;
  float side = min( f, 1.0 - f ) * d * 0.41, cut = min( l, 1.0 - l ) * d * 0.38;
  return vec4( min( side, cut ) - ( 0.012 + 0.017 * d ) * ( 0.5 + kzsH( i, j ) ), i, j, ${f1(d.radius)} - 1.5 * fract( h * 5.0 ) );
}
${slabs(d.radius, `  if ( d < 0.95 ) return kzsStone( a, 0.95, 0.5, 0.95 - d, kzsCut( abs( fract( t + 0.6 * d ) - 0.5 ) * d * 6.2832, 0.06 ) );
  vec4 k = kzsShard( d, t );
  if ( d > k.w ) return kzsFieldAt( a, p );
  return kzsStone( a, 0.1 + 0.8 * kzsH( k.y + 3.0, k.z ), 0.5, min( k.x, min( d - 0.95, k.w - d ) ), 1.0 );
`)}${inlay(d.radius, `  vec4 k = kzsShard( d, t );
  return ( 1.0 - smoothstep( - 0.03, 0.04, k.x ) ) * step( 0.95, d ) * smoothstep( k.w, k.w - 2.0, d ) * ( 0.35 + 0.65 * kzsH( k.y, 7.0 ) );
`)}`,
};

/** With a `heart`, the world's own paving is `kzsBaseAt` and the fight rooms' figures come between it and the arena's. */
export function arenaFloorCode(d: ArenaFloor, heart?: HeartFigure): string {
  return `${PARS}${heart ? heartFloorCode(heart) : ''}${(FIGURES[d.figure] as (d: ArenaFloor) => string)(d)}`;
}
