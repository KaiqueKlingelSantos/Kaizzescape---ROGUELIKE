/**
 * Two matters in one shape (docs/spell-art/HARMONY.md): the first element draws everything, and `join` then lets the second
 * grow inside it: ember veins, frozen facets, sparks, bubbles, letters. Where the two meet runs the energy of the pair.
 * Nothing is added outside the first one's silhouette, so the edge of a blast and the size of a shot stay what they were.
 * Needs NOISE, LETTER and the ids of WEAVES before it, and `color` and `cover` (premultiplied) in the program.
 */
export const GRAIN = /* glsl */ `
/** How deep a point lies in the second matter: over 0.5 inside, just under it the seam. */
float grain( int kin, vec2 p, float t ) {
  if ( kin == FLAME ) return 1.0 - abs( noise( vec3( p * 0.95 - vec2( 0.0, t * 0.7 ), t * 0.6 + 3.0 ) ) - 0.5 ) * 7.5;
  if ( kin == CRYSTAL ) {
    vec2 w = p + ( vec2( noise( vec3( p * 0.45, 2.0 ) ), noise( vec3( p * 0.45, 8.0 ) ) ) - 0.5 ) * 2.6;
    vec2 q = w * mat2( 0.62, 0.36, 0.0, 0.72 ), i = floor( q ), f = q - i;
    float up = step( f.y, f.x ), id = hash( vec3( i, up + 4.0 ) );
    float d = up > 0.5 ? min( min( 1.0 - f.x, f.y ), f.x - f.y ) : min( min( f.x, 1.0 - f.y ), f.y - f.x );
    return id > 0.56 ? 0.42 + d * 1.2 + id * 0.25 * smoothstep( 0.0, 0.12, d ) : 0.42 - d * 5.0;
  }
  if ( kin == BRANCH ) {
    float y = p.y * 0.5, row = floor( y ), jump = floor( t * 7.0 );
    return ( 1.0 - abs( fract( y ) - 0.5 - ( zig( p.x * 1.5, row * 3.0 + jump ) - 0.5 ) * 0.55 ) * 7.0 ) * step( 0.25, hash( vec3( row, floor( p.x * 0.35 ), jump ) ) );
  }
  if ( kin == BUBBLE ) {
    vec2 q = p * 0.85, i = floor( q );
    float h = hash( vec3( i, 7.0 ) ), s = 0.44 * h * sqrt( fract( t * 0.55 + h * 5.0 ) );
    return 0.5 + ( s - length( q - i - 0.5 - ( vec2( h, fract( h * 7.0 ) ) - 0.5 ) * 0.4 ) ) * 4.0;
  }
  if ( kin == RUNE ) {
    vec2 q = p * 0.7, i = floor( q );
    float h = hash( vec3( i, 5.0 ) );
    return letter( ( q - i - 0.5 ) * 1.15, h ) * step( 0.22, h );
  }
  if ( kin == HOLLOW ) return 0.5 + ( noise( vec3( p * 0.8 - vec2( t * 0.4, 0.0 ), t * 0.5 + 6.0 ) ) - 0.64 ) * 4.5;
  if ( kin == RAY ) {
    // Glints with four long points, breathing one by one.
    vec2 q = p * 0.55, i = floor( q );
    float h = hash( vec3( i, 9.0 ) );
    q = abs( q - i - 0.5 - ( vec2( h, fract( h * 13.0 ) ) - 0.5 ) * 0.3 );
    return 0.95 - ( sqrt( q.x ) + sqrt( q.y ) ) / ( 0.8 * h * ( 0.8 + 0.2 * sin( t * 5.0 + h * 40.0 ) ) + 0.2 ) * 0.62;
  }
  if ( kin == COIL ) return 1.0 - abs( fract( noise( vec3( p * 0.5, t * 0.25 + 1.0 ) ) * 4.5 - t * 0.6 ) - 0.5 ) * 4.6;
  if ( kin == SPLASH ) return 0.5 + ( noise( vec3( p * vec2( 0.55, 1.5 ) - vec2( t * 0.6, 0.0 ), t * 0.3 + 8.0 ) ) - 0.63 ) * 5.0;
  // Stems with a leaf in every crook.
  float y = p.y * 0.5 + sin( p.x * 0.9 ) * 0.2, side = fract( y ) - 0.5, along = p.x * 0.9, up = mod( floor( along ), 2.0 ) * 2.0 - 1.0;
  vec2 q = vec2( fract( along ) - 0.1, side * up * 2.0 );
  q = vec2( q.x * 0.72 + q.y * 0.69, q.y * 0.72 - q.x * 0.69 );
  float k = clamp( q.x / 0.8, 0.0, 1.0 );
  return max( 1.0 - abs( side ) * 9.0, 0.42 + ( 0.25 * sqrt( k * ( 1.0 - k ) ) * 2.0 - abs( q.y ) ) * 3.0 * step( 0.001, k ) );
}`;

/** `p`: in units of about one feature; `much`: 0 to 1. `KIN`, `KIN_COLOR` and `BOND_COLOR` are uniforms or varyings. */
export const JOIN = /* glsl */ `
${GRAIN}
void join( vec2 p, float t, float much ) {
  if ( KIN <= 0 ) return;
  float light = max( color.r, max( color.g, color.b ) ), on = min( 1.0, max( cover, light ) );
  if ( on < 0.01 ) return;
  // It takes hold in some places and leaves others whole: most of the shape stays the first element's.
  float hold = smoothstep( 0.26, 0.5, noise( vec3( p * 0.33, 4.0 + t * 0.12 ) ) );
  float g = grain( KIN, p, t ) - ( 1.0 - hold ) * 0.42, in_ = smoothstep( 0.44, 0.58, g ), seam = smoothstep( 0.2, 0.44, g ) * ( 1.0 - in_ );
  // Lit by the first matter, and never flat: deep at its rim, clear in the middle.
  float lit = ( 0.4 + 0.8 * min( 1.0, light ) ) * ( 0.68 + 0.5 * smoothstep( 0.5, 1.0, g ) );
  color = mix( color, KIN_COLOR * on * lit, in_ * much * 0.86 );
  color = mix( color, BOND_COLOR * on * ( 0.55 + 0.65 * min( 1.0, light ) ), seam * much );
  cover = max( cover, on * much * ( 0.75 * in_ + 0.35 * seam ) );
}`;
/** The names JOIN reads, where one mesh is one cast. `uKin` is the number of the second matter in WEAVES, 0 for none. */
export const KIN_UNIFORMS = /* glsl */ `
uniform int uKin;
uniform vec3 uKinColor;
uniform vec3 uBond;
#define KIN uKin
#define KIN_COLOR uKinColor
#define BOND_COLOR uBond`;
