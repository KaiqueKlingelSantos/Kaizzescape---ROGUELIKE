import * as THREE from 'three';
import type { BiomeLook } from '../data/artDirection';

/**
 * The flooded hazards (docs/visual-overhaul/BIOME_REDESIGN.md §6–7): Black Water in the Catacombs, dark and glassy
 * over drowned slabs, and the Bloodfont in the Citadel, thick and slow. The lit border (LevelView) still says where it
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

export const blackWater = (look: BiomeLook, calm: boolean): Pool => pool(look, calm, BLACK_WATER);
export const bloodfont = (look: BiomeLook, calm: boolean): Pool => pool(look, calm, BLOODFONT);

/** The liquid of a flooded biome. */
export const hazardPool = (biomeId: string, look: BiomeLook, calm: boolean): Pool => (biomeId === 'biome.crimson_citadel' ? bloodfont : blackWater)(look, calm);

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
