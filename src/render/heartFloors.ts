import type { HeartFigure } from '../data/surfaces';
import { MAX_HEARTS } from './roomHearts';

/**
 * The figures in the fight rooms' floors (docs/visual-overhaul/BIOME_REDESIGN.md §12), as shader code. Each gives
 * `kzsHeartAt`, a stone of the figure, and `kzsHeartLines`, its light (0–1). `v`: meters from the middle, x to the
 * right and y up on the screen; `R`: outer radius; `d`: length of v; `t`: its turn (0–1). A figure may give the ground
 * back to the world's own paving with `kzsBare`, `gap` meters away from its edge. Uses the helpers of arenaFloors.ts.
 */
const PARS = /* glsl */ `uniform vec4 kzsHearts[ ${MAX_HEARTS} ];
// The nearest figure: its middle, its radius, its light (0-1).
vec4 kzsHere = vec4( - 1e3, - 1e3, 0.0, 0.0 );
void kzsFindHeart( vec2 p ) {
  float best = 1e6;
  for ( int i = 0; i < ${MAX_HEARTS}; i ++ ) {
    vec2 o = p - kzsHearts[ i ].xy;
    float q = dot( o, o );
    if ( q < best ) { best = q; kzsHere = kzsHearts[ i ]; }
  }
}
// To the screen's own axes: the camera looks along the diagonal of the grid.
vec2 kzsUpright( vec2 o ) { return vec2( o.x - o.y, - o.x - o.y ) * 0.70711; }
vec2 kzsBare( vec4 a, vec2 p, float gap ) {
  vec2 f = kzsBaseAt( a, p );
  kzsIn = 0.0;
  return vec2( f.x, min( f.y, gap * 4.2 ) );
}
`;

const FIGURES: Record<HeartFigure, { at: string; lines: string; pars?: string }> = {
  /** Seven leaves around a hub, each with a midrib and veins; ground between them. */
  wreath: {
    pars: /* glsl */ `// x: meters inside the leaf (negative outside), y: across it, z: along it (0 at the hub, 1 at the tip), w: which leaf.
vec4 kzsLeaf( float d, float t, float R ) {
  float q = t * 7.0 + 0.18 * d / R, i = floor( q ), s = ( q - i - 0.5 ) * 0.8976 * d;
  float x = ( d / R - 0.2 ) / 0.78;
  float w = R * 0.215 * sin( 3.1416 * pow( clamp( x, 0.0, 1.0 ), 0.8 ) );
  return vec4( w - abs( s ) - ( x > 1.0 ? d - 0.98 * R : 0.0 ), s, x, i );
}
`,
    at: /* glsl */ `  if ( d < 0.17 * R ) return kzsStone( a, 0.9, 0.5, 0.17 * R - d, kzsCut( abs( d - 0.09 * R ), 0.07 ) );
  vec4 k = kzsLeaf( d, t, R );
  if ( k.x < 0.0 || k.z < 0.0 ) return kzsBare( a, p, k.z < 0.0 ? d - 0.17 * R : - k.x );
  float vein = abs( fract( k.z * 6.0 - abs( k.y ) * 5.0 / R ) - 0.5 ) * R * 0.13;
  return kzsStone( a, k.y > 0.0 ? 0.92 : 0.62, kzsH( k.w, 2.0 ), min( k.x, abs( k.y ) - 0.01 ), kzsCut( vein, 0.05 ) );`,
    lines: /* glsl */ `  vec4 k = kzsLeaf( d, t, R );
  return ( 1.0 - smoothstep( 0.015, 0.06, abs( k.y ) ) ) * step( 0.0, k.x ) * smoothstep( 0.0, 0.1, k.z ) * smoothstep( 1.0, 0.6, k.z );`,
  },

  /** A bell of pale stone on dark, inside a band of writing and a rim of short stones. */
  knell: {
    pars: /* glsl */ `// Meters inside the bell's outline (negative outside), clapper included. u: in radii.
float kzsBell( vec2 u, float R ) {
  float y = u.y;
  float w = y > 0.3 ? 0.07 : 0.17 + 0.05 * smoothstep( 0.3, - 0.1, y ) + 0.2 * pow( smoothstep( 0.0, - 0.34, y ), 1.6 ) - 0.1 * smoothstep( 0.2, 0.3, y );
  float body = min( ( w - abs( u.x ) ) * 0.85, min( 0.42 - y, y + 0.34 ) );
  return max( body, 0.085 - length( u - vec2( 0.0, - 0.42 ) ) ) * R;
}
`,
    at: /* glsl */ `  if ( d > 0.86 * R ) {
    float q = t * 32.0, k = fract( q ), i = floor( q );
    return kzsStone( a, 0.55, kzsH( i, 4.0 ), min( min( k, 1.0 - k ) * d * 0.196, min( d - 0.86 * R, R - d ) ), 1.0 );
  }
  if ( d > 0.7 * R ) {
    float q = t * 56.0, h = kzsH( floor( q ), 6.0 );
    vec2 b = vec2( abs( fract( q ) - 0.5 ) * 0.1122 * d, abs( d - 0.78 * R ) - R * ( 0.02 + 0.03 * fract( h * 13.0 ) ) );
    return kzsStone( a, 0.1, 0.5, min( d - 0.7 * R, 0.86 * R - d ), h < 0.2 ? 1.0 : kzsCut( length( max( b, 0.0 ) ), 0.05 ) );
  }
  float k = kzsBell( v / R, R );
  if ( k > 0.0 ) return kzsStone( a, 0.98, a.a, k, kzsCut( min( abs( v.y + 0.2 * R ), abs( v.y - 0.16 * R ) ), 0.05 ) );
  return kzsStone( a, 0.16, a.a, min( - k, 0.7 * R - d ), 1.0 );`,
    lines: /* glsl */ `  return ( 1.0 - smoothstep( 0.02, 0.07, abs( kzsBell( v / R, R ) ) ) );`,
  },

  /** A shield quartered light and dark, on courses of stone, in a ring of voussoirs. */
  muster: {
    pars: /* glsl */ `// Meters inside the shield: straight shoulders, sides that close to a point. u: in radii.
float kzsShield( vec2 u, float R ) {
  float w = 0.5 * sqrt( clamp( ( u.y + 0.66 ) / 0.78, 0.0, 1.0 ) );
  return min( ( w - abs( u.x ) ) * 0.86, 0.5 - u.y + 0.1 * abs( u.x ) - 0.03 ) * R;
}
`,
    at: /* glsl */ `  if ( d > 0.84 * R ) {
    float q = t * 24.0, k = fract( q ), i = floor( q );
    return kzsStone( a, mod( i, 2.0 ) > 0.5 ? 0.2 : 0.72, kzsH( i, 5.0 ), min( min( k, 1.0 - k ) * d * 0.2618, min( d - 0.84 * R, R - d ) ), 1.0 );
  }
  float k = kzsShield( v / R, R );
  if ( k < 0.0 ) return kzsBare( a, p, min( - k, 0.84 * R - d ) );
  if ( k < 0.07 * R ) return kzsStone( a, 0.05, 0.5, min( k, 0.07 * R - k ), 1.0 );
  bool light = ( v.x > 0.0 ) == ( v.y > - 0.02 * R );
  return kzsStone( a, light ? 0.97 : 0.2, kzsH( step( 0.0, v.x ), step( 0.0, v.y ) ), min( k - 0.07 * R, min( abs( v.x ), abs( v.y + 0.02 * R ) ) ), 1.0 );`,
    lines: /* glsl */ `  return ( 1.0 - smoothstep( 0.02, 0.06, abs( kzsShield( v / R, R ) - 0.035 * R ) ) );`,
  },

  /** A sun of sixteen rays; around it the moon in its eight phases. */
  moons: {
    pars: /* glsl */ `// Which moon a point is nearest to: xy from its middle (m, y outward), z: which.
vec3 kzsMoon( float d, float t, float R ) {
  float q = t * 8.0, i = floor( q );
  return vec3( ( q - i - 0.5 ) * 0.7854 * d, d - 0.76 * R, i );
}
// Meters inside the lit part of a moon of radius r: the shadow is a second circle that slides across.
float kzsPhase( vec3 m, float r ) {
  float disc = r - length( m.xy ), k = m.z / 4.0 - 1.0;
  float cover = length( m.xy - vec2( 2.1 * r * k, 0.0 ) ) - r;
  return min( disc, k == 0.0 ? - 1.0 : cover );
}
`,
    at: /* glsl */ `  if ( d > 0.96 * R ) return kzsStone( a, 0.1, 0.5, R - d, 1.0 );
  if ( d > 0.56 * R ) {
    vec3 m = kzsMoon( d, t, R );
    float r = 0.155 * R, disc = r - length( m.xy ), lit = kzsPhase( m, r );
    if ( disc > 0.0 ) return kzsStone( a, lit > 0.0 ? 0.98 : 0.02, 0.5, min( disc, max( abs( lit ), 0.03 ) ), 1.0 );
    return kzsStone( a, 0.46, a.a, min( - disc, min( d - 0.56 * R, 0.96 * R - d ) ), 1.0 );
  }
  if ( d < 0.14 * R ) return kzsStone( a, 0.98, 0.5, 0.14 * R - d, 1.0 );
  // Rays, long and short by turns.
  float q = t * 16.0, i = floor( q ), s = abs( q - i - 0.5 ) * 0.3927 * d, tip = mod( i, 2.0 ) > 0.5 ? 0.53 * R : 0.38 * R;
  float ray = ( tip - d ) * 0.2 * smoothstep( 0.0, 0.3 * R, d ) - s;
  if ( ray > 0.0 ) return kzsStone( a, 0.94, kzsH( i, 3.0 ), min( ray, d - 0.14 * R ), 1.0 );
  return kzsStone( a, 0.14, a.a, min( - ray, min( d - 0.14 * R, 0.56 * R - d ) ), 1.0 );`,
    lines: /* glsl */ `  float r = 0.155 * R;
  return d > 0.56 * R ? smoothstep( 0.03, 0.09, kzsPhase( kzsMoon( d, t, R ), r ) ) * 0.7 : 0.0;`,
  },

  /** Three rings of a plate, broken into arcs that slid out and turned; some are gone. */
  shards: {
    pars: /* glsl */ `// x: meters inside the arc (negative in a gap), y: ring, z: which arc of it.
vec3 kzsArc( float d, float t, float R ) {
  float ring = d < 0.34 * R ? 0.0 : d < 0.66 * R ? 1.0 : 2.0;
  float n = 3.0 + 2.0 * ring, q = t * n + 0.37 * ring, i = floor( q ), f = q - i;
  float h = kzsH( mod( i, n ), ring + 11.0 );
  float r0 = ( ring * 0.32 + 0.05 + 0.05 * h ) * R, r1 = ( ring * 0.32 + 0.3 + 0.04 * h ) * R;
  float side = min( f, 1.0 - f ) * 6.2832 * d / n - 0.06 - 0.2 * h;
  return vec3( min( side, min( d - r0, r1 - d ) ), ring, mod( i, n ) );
}
`,
    at: /* glsl */ `  vec3 k = kzsArc( d, t, R );
  float h = kzsH( k.z, k.y + 11.0 );
  if ( k.x < 0.0 || h < 0.16 ) return kzsBare( a, p, k.x < 0.0 ? - k.x : 0.4 );
  // A groove along the middle of every arc: the plate was one drawing.
  float groove = abs( d - ( k.y * 0.32 + 0.19 ) * R );
  return kzsStone( a, k.y == 1.0 ? 0.98 : 0.02, 0.5, k.x, kzsCut( groove, 0.07 ) );`,
    lines: /* glsl */ `  vec3 k = kzsArc( d, t, R );
  return ( 1.0 - smoothstep( 0.02, 0.1, abs( k.x + 0.05 ) ) ) * ( 0.35 + 0.65 * kzsH( k.z, k.y + 5.0 ) );`,
  },
};

/** Code that lays the figures over `kzsBaseAt` and answers as the world's own paving, `kzsFieldAt`. */
export function heartFloorCode(figure: HeartFigure): string {
  const { pars = '', at, lines } = FIGURES[figure];
  return /* glsl */ `${PARS}${pars}vec2 kzsHeartAt( vec4 a, vec2 p, vec2 v, float d, float R ) {
  float t = atan( v.y, v.x ) / 6.2832 + 0.5;
${at}
}
float kzsHeartLine( vec2 v, float d, float t, float R ) {
${lines}
}
float kzsHeartLight( vec2 p ) {
  float R = kzsHere.z;
  vec2 v = kzsUpright( p - kzsHere.xy );
  float d = length( v );
  if ( d > R || d < 0.05 ) return 0.0;
  float t = atan( v.y, v.x ) / 6.2832 + 0.5;
  return kzsHere.w * kzsHeartLine( v, d, t, R );
}
vec2 kzsFieldAt( vec4 a, vec2 p ) {
  float R = kzsHere.z;
  vec2 o = p - kzsHere.xy;
  float d = length( o );
  return d > R ? kzsBaseAt( a, p ) : kzsHeartAt( a, p, kzsUpright( o ), d, R );
}
`;
}
