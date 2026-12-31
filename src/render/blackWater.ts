import * as THREE from 'three';
import type { BiomeLook } from '../data/artDirection';

/**
 * The flooded hazards (docs/visual-overhaul/BIOME_REDESIGN.md §6–9): Black Water in the Catacombs, dark and glassy
 * over drowned slabs, the Bloodfont in the Citadel, thick and slow, the Unstable Glyph in the Ruins, ink that
 * writes, and the Null Rift in the Void, a hole with a sky in it. The lit border (LevelView) still says where it
 * hurts; the surface never outshines it.
 */

/** One tile of water, just above the floor. */
export const waterTile = (): THREE.BufferGeometry => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

export interface Pool { material: THREE.MeshStandardMaterial; time: { value: number } }

interface Liquid {
  key: string;
  roughness: number;
  /** GLSL that colors the surface from the ripple `kR`, and the light it gives. */
  color: string;
  light: string;
  /** Strength of the moving normals. */
  slope: string;
}

const BLACK_WATER: Liquid = {
  key: 'black-water', roughness: 0.16, slope: '0.09',
  color: /* glsl */ `// Drowned slabs: their joints, bent by the surface above them.
vec2 kP = ( vKzsAt + kR.yz * 0.035 + vec2( 0.21, 0.13 ) ) * vec2( 0.86, 1.1 );
kP.x += step( 1.0, mod( kP.y, 2.0 ) ) * 0.5;
vec2 kJ = abs( fract( kP ) - 0.5 );
float kJoint = smoothstep( 0.42, 0.5, max( kJ.x, kJ.y ) );
float kStone = fract( sin( dot( floor( kP ), vec2( 12.99, 78.23 ) ) ) * 437.6 );
diffuseColor.rgb = mix( diffuseColor.rgb * ( 2.6 + 2.8 * kStone ), diffuseColor.rgb * 0.8, kJoint ) * ( 1.0 + 0.28 * kR.x );`,
  // Thin lines of light where crests meet, and a breath of the water's own color.
  light: 'totalEmissiveRadiance *= 0.012 + 0.1 * smoothstep( 0.93, 1.0, 1.0 - abs( kR.x - 0.28 ) ) * smoothstep( -0.2, 0.5, kR.y );',
};

const BLOODFONT: Liquid = {
  key: 'bloodfont', roughness: 0.2, slope: '0.13',
  color: /* glsl */ `// Marbling: paler threads drawn out by the slow turn, and skins of clot between them.
vec2 kQ = vKzsAt * 2.3 + kR.yz * 0.22 + vec2( sin( vKzsAt.y * 1.1 + kzsWater * 0.11 ), cos( vKzsAt.x * 0.9 - kzsWater * 0.09 ) ) * 0.8;
float kVein = abs( sin( kQ.x * 1.7 + 1.3 * sin( kQ.y * 1.9 ) ) );
float kThread = 1.0 - smoothstep( 0.0, 0.2, kVein );
float kClot = smoothstep( 0.1, 0.75, sin( kQ.x * 0.9 - 1.7 ) * sin( kQ.y * 1.1 + 0.6 ) );
diffuseColor.rgb = mix( diffuseColor.rgb * 4.2, diffuseColor.rgb * 1.6, kClot ) * ( 1.0 + 1.3 * kThread * ( 1.0 - kClot ) + 0.3 * kR.x );`,
  // The wet shine is drawn, not reflected: the scene has nothing for it to mirror.
  light: 'totalEmissiveRadiance = totalEmissiveRadiance * ( 0.02 + 0.03 * kThread * ( 1.0 - kClot ) ) + vec3( 0.2, 0.075, 0.085 ) * smoothstep( 0.75, 1.5, kR.y + 0.5 * kR.z ) * ( 0.35 + 0.65 * kClot );',
};

const UNSTABLE_GLYPH: Liquid = {
  key: 'unstable-glyph', roughness: 0.3, slope: '0.05',
  color: /* glsl */ `// One letter a tile, turning in the ink: a broken ring, a second one inside, and three strokes.
vec2 kT = floor( vKzsAt );
float kH = fract( sin( dot( kT, vec2( 12.99, 78.23 ) ) ) * 437.58 );
float kS = ( kH > 0.5 ? 1.0 : -1.0 ) * ( 0.16 + 0.12 * kH ), kC = kzsWater * kS + kH * 6.28;
vec2 kL = mat2( cos( kC ), - sin( kC ), sin( kC ), cos( kC ) ) * ( vKzsAt - kT - 0.5 + kR.yz * 0.012 );
float kD = length( kL ), kA0 = atan( kL.y, kL.x );
float kW = 0.022;
float kRune = ( 1.0 - smoothstep( kW, kW + 0.02, abs( kD - 0.36 ) ) ) * step( - 0.55, sin( kA0 * 3.0 + kH * 9.0 ) );
kRune = max( kRune, ( 1.0 - smoothstep( kW, kW + 0.02, abs( kD - 0.13 - 0.08 * kH ) ) ) * step( - 0.2, sin( kA0 * 2.0 ) ) );
vec2 kQ = abs( vec2( kL.x + kL.y * ( kH - 0.5 ), kL.y ) );
kRune = max( kRune, ( 1.0 - smoothstep( kW, kW + 0.02, kQ.x ) ) * step( kQ.y, 0.31 ) );
kRune = max( kRune, ( 1.0 - smoothstep( kW, kW + 0.02, abs( kL.y - 0.16 + kH * 0.3 ) ) ) * step( kQ.x, 0.2 ) );
// The writing comes and goes, slowly and never all at once.
kRune *= 0.55 + 0.45 * sin( kzsWater * 0.9 + kH * 20.0 );
diffuseColor.rgb *= 0.75 + 0.5 * kR.x;`,
  light: 'totalEmissiveRadiance = totalEmissiveRadiance * 0.012 + vec3( 0.42, 0.24, 0.72 ) * kRune * 0.75;',
};

const NULL_RIFT: Liquid = {
  key: 'null-rift', roughness: 0.55, slope: '0.03',
  color: /* glsl */ `// Two layers of stars at different depths: the far one slides with the view's own axis, slowly.
float kStar = 0.0;
for ( int i = 0; i < 2; i ++ ) {
  float kF = float( i );
  vec2 kP = vKzsAt * ( 2.6 + 1.7 * kF ) + vec2( 0.05, - 0.03 ) * kzsWater * ( 1.0 + kF ) + kR.yz * 0.03 + kF * 7.3;
  vec2 kC = floor( kP );
  vec2 kH = fract( sin( vec2( dot( kC, vec2( 12.99, 78.23 ) ), dot( kC, vec2( 39.35, 11.14 ) ) ) ) * 437.58 );
  float kD = length( kP - kC - 0.2 - 0.6 * kH );
  kStar += step( 0.42, kH.x ) * ( 1.0 - smoothstep( 0.03, 0.03 + 0.09 * kH.y, kD ) ) * ( 0.9 - 0.4 * kF ) * ( 0.7 + 0.3 * sin( kzsWater * 0.7 + kH.x * 30.0 ) );
}
// The same violet cloud that lies beyond the rooms, seen through the floor: no tile repeats.
vec2 kQ = vKzsAt * 0.55 + kR.yz * 0.05;
float kCloud = 0.5 + 0.25 * ( sin( kQ.x * 1.7 + 1.9 * sin( kQ.y * 1.3 + kzsWater * 0.05 ) ) + sin( kQ.y * 2.3 - 1.4 * sin( kQ.x * 1.1 - kzsWater * 0.04 ) + 2.0 ) );
// Long arms of light being drawn round, wider apart than any hole, so no two holes show the same.
vec2 kV = vKzsAt * 0.62 + vec2( sin( vKzsAt.y * 0.7 ), cos( vKzsAt.x * 0.6 ) ) * 0.9;
float kArm = 0.5 + 0.5 * sin( kV.x * 1.9 + 2.2 * sin( kV.y * 1.2 + kzsWater * 0.16 ) - kzsWater * 0.22 + kR.x * 0.7 );
kArm = smoothstep( 0.72, 1.0, kArm ) * smoothstep( 0.3, 0.7, kCloud );
diffuseColor.rgb *= 0.4;`,
  light: 'totalEmissiveRadiance = totalEmissiveRadiance * 0.004 + vec3( 0.045, 0.02, 0.125 ) * smoothstep( 0.3, 0.85, kCloud ) + vec3( 0.2, 0.035, 0.2 ) * kArm + vec3( 0.66, 0.5, 0.82 ) * kStar * 0.8;',
};

export const blackWater = (look: BiomeLook, calm: boolean): Pool => pool(look, calm, BLACK_WATER);
export const bloodfont = (look: BiomeLook, calm: boolean): Pool => pool(look, calm, BLOODFONT);
export const unstableGlyph = (look: BiomeLook, calm: boolean): Pool => pool(look, calm, UNSTABLE_GLYPH);
export const nullRift = (look: BiomeLook, calm: boolean): Pool => pool(look, calm, NULL_RIFT);

const POOLS: Record<string, typeof blackWater> = { 'biome.crimson_citadel': bloodfont, 'biome.arcane_ruins': unstableGlyph, 'biome.void_dimension': nullRift };

/** The liquid of a flooded biome. */
export const hazardPool = (biomeId: string, look: BiomeLook, calm: boolean): Pool => (POOLS[biomeId] ?? blackWater)(look, calm);

/** Lets the pieces with an `aFloat` phase rise and sink slowly over the hole; the rest stay where they are. */
export function applyDrift(m: THREE.MeshStandardMaterial, time: { value: number }): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.kzsWater = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFloat;\nuniform float kzsWater;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += step( 0.001, aFloat ) * 0.05 * sin( kzsWater * 0.9 + aFloat * 40.0 );');
  };
  m.customProgramCacheKey = () => 'kzs-drift';
  return m;
}

/**
 * What lies under a chasm (Tile.Rift): the sky beyond the rooms, far down. It slides behind the floor as the camera
 * moves, which is what makes it deep. Dark, blue and still: the Null Rift, which hurts, has the pink light and the arms.
 */
export function skyBelow(cover: number, time: { value: number }): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: cover });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.kzsWater = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vKzsAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvKzsAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vKzsAt;\nuniform float kzsWater;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
{
  vec2 kFar = vKzsAt - cameraPosition.xz * 0.45;
  vec2 kQ = kFar * 0.34;
  float kCloud = 0.5 + 0.25 * ( sin( kQ.x * 1.7 + 1.9 * sin( kQ.y * 1.3 + kzsWater * 0.03 ) ) + sin( kQ.y * 2.3 - 1.4 * sin( kQ.x * 1.1 ) + 2.0 ) );
  diffuseColor.rgb += mix( vec3( 0.006, 0.007, 0.03 ), vec3( 0.05, 0.032, 0.17 ), smoothstep( 0.25, 0.9, kCloud ) );
  for ( int i = 0; i < 2; i ++ ) {
    float kF = float( i );
    vec2 kP = ( vKzsAt - cameraPosition.xz * ( 0.45 + 0.2 * kF ) ) * ( 1.9 + 1.3 * kF ) + kF * 7.3;
    vec2 kC = floor( kP );
    vec2 kH = fract( sin( vec2( dot( kC, vec2( 12.99, 78.23 ) ), dot( kC, vec2( 39.35, 11.14 ) ) ) ) * 437.58 );
    float kD = length( kP - kC - 0.2 - 0.6 * kH );
    diffuseColor.rgb += step( 0.55, kH.x ) * ( 1.0 - smoothstep( 0.02, 0.03 + 0.06 * kH.y, kD ) ) * ( 0.55 - 0.25 * kF ) * vec3( 0.72, 0.8, 1.0 );
  }
}`);
  };
  m.customProgramCacheKey = () => 'kzs-sky-below';
  return m;
}

/** `calm`: no moving normals (Low preset). */
function pool(look: BiomeLook, calm: boolean, liquid: Liquid): Pool {
  const time = { value: 0 };
  const m = new THREE.MeshStandardMaterial({ color: look.materials.hazardTile, emissive: new THREE.Color(look.materials.hazardEdge), emissiveIntensity: 1, roughness: liquid.roughness, metalness: 0.2 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.kzsWater = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vKzsAt;')
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
{
  vec4 kW = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    kW = instanceMatrix * kW;
  #endif
  vKzsAt = ( modelMatrix * kW ).xz;
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec2 vKzsAt;
uniform float kzsWater;
// Four slow waves crossing: height in x, slope in yz.
vec3 kzsRipple( vec2 p ) {
  vec3 o = vec3( 0.0 );
  vec2 d = vec2( 0.8, 0.6 );
  float f = 1.7, a = 0.5;
  for ( int i = 0; i < 4; i ++ ) {
    float s = dot( p, d ) * f + kzsWater * ( 0.5 + 0.13 * float( i ) ) + float( i ) * 1.9 + 0.8 * sin( dot( p, vec2( - d.y, d.x ) ) * f * 0.45 );
    o += vec3( a * sin( s ), a * f * cos( s ) * d );
    d = vec2( d.x * 0.36 - d.y * 0.93, d.x * 0.93 + d.y * 0.36 );
    f *= 1.62; a *= 0.55;
  }
  return o;
}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
vec3 kR = kzsRipple( vKzsAt );
${liquid.color}`)
      .replace('#include <normal_fragment_maps>', calm ? '#include <normal_fragment_maps>' : /* glsl */ `#include <normal_fragment_maps>
normal = normalize( ( viewMatrix * vec4( normalize( vec3( - kR.y * ${liquid.slope}, 1.0, - kR.z * ${liquid.slope} ) ), 0.0 ) ).xyz );`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${liquid.light}`);
  };
  m.customProgramCacheKey = () => `kzs-${liquid.key}-${calm}`;
  return { material: m, time };
}
