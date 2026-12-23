import * as THREE from 'three';
import type { BiomeLook } from '../data/artDirection';

/**
 * Black Water, the Catacombs' hazard (docs/visual-overhaul/BIOME_REDESIGN.md §6): a dark, glassy surface with slow
 * ripples over drowned slabs. The lit border (LevelView) still says where it hurts; the water never outshines it.
 */

/** One tile of water, just above the floor. */
export const waterTile = (): THREE.BufferGeometry => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

export interface BlackWater { material: THREE.MeshStandardMaterial; time: { value: number } }

/** `calm`: no moving normals (Low preset). */
export function blackWater(look: BiomeLook, calm: boolean): BlackWater {
  const time = { value: 0 };
  const m = new THREE.MeshStandardMaterial({ color: look.materials.hazardTile, emissive: new THREE.Color(look.materials.hazardEdge), emissiveIntensity: 1, roughness: 0.16, metalness: 0.2 });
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
// Drowned slabs: their joints, bent by the surface above them.
vec2 kP = ( vKzsAt + kR.yz * 0.035 + vec2( 0.21, 0.13 ) ) * vec2( 0.86, 1.1 );
kP.x += step( 1.0, mod( kP.y, 2.0 ) ) * 0.5;
vec2 kJ = abs( fract( kP ) - 0.5 );
float kJoint = smoothstep( 0.42, 0.5, max( kJ.x, kJ.y ) );
float kStone = fract( sin( dot( floor( kP ), vec2( 12.99, 78.23 ) ) ) * 437.6 );
diffuseColor.rgb = mix( diffuseColor.rgb * ( 2.6 + 2.8 * kStone ), diffuseColor.rgb * 0.8, kJoint ) * ( 1.0 + 0.28 * kR.x );`)
      .replace('#include <normal_fragment_maps>', calm ? '#include <normal_fragment_maps>' : /* glsl */ `#include <normal_fragment_maps>
normal = normalize( ( viewMatrix * vec4( normalize( vec3( - kR.y * 0.09, 1.0, - kR.z * 0.09 ) ), 0.0 ) ).xyz );`)
      // Thin lines of light where crests meet, and a breath of the water's own color.
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 0.012 + 0.1 * smoothstep( 0.93, 1.0, 1.0 - abs( kR.x - 0.28 ) ) * smoothstep( -0.2, 0.5, kR.y );');
  };
  m.customProgramCacheKey = () => `kzs-black-water-${calm}`;
  return { material: m, time };
}
