import * as THREE from 'three';
import { ACTOR_LOOK } from '../data/artDirection';

/**
 * Actor master shader (art bible §6): extends MeshStandardMaterial through `onBeforeCompile` with
 * - a stylized light ramp mixed into the direct diffuse term only (graphic low-poly forms, lifted dark
 *   side); the specular keeps the physical irradiance;
 * - a fresnel rim added as emission (separates every actor from the floor in value, audit R2);
 * - a status overlay: rim tint + a small body tint + a moving band pattern, so the albedo and the
 *   silhouette stay visible (audit C4) and the status reads by motion as well as hue;
 * - a noise dissolve with an HDR edge, used for spawns and deaths.
 * Every actor material uses the same program (one compile, shared cache key); each rig owns one
 * `ActorUniforms` object shared by all of its materials, so one write updates the whole model.
 */
export interface ActorUniforms {
  uKzsRimColor: { value: THREE.Color };
  uKzsRimStrength: { value: number };
  uKzsStatusColor: { value: THREE.Color };
  uKzsStatusAmount: { value: number };
  uKzsStatusSpeed: { value: number };
  uKzsDissolve: { value: number };
  uKzsDissolveColor: { value: THREE.Color };
  /** How a body comes undone (data/undoing.ts): way, blocks a meter, the ground's height (m), one over the body's height. */
  uKzsUndoing: { value: THREE.Vector4 };
  /** The open place of a boss's last blow: where (world) and 1 / its radius; 0: none. */
  uKzsStruck: { value: THREE.Vector4 };
  /** Its color, by how open it is. */
  uKzsStruckColor: { value: THREE.Color };
}

/** Presentation time shared by every actor material (one plain object, never cloned). */
const timeUniform = { value: 0 };
export function setActorShaderTime(t: number): void {
  timeUniform.value = t;
}

export function createActorUniforms(rimColor: number, rimStrength: number): ActorUniforms {
  return {
    uKzsRimColor: { value: new THREE.Color(rimColor) },
    uKzsRimStrength: { value: rimStrength },
    uKzsStatusColor: { value: new THREE.Color(0, 0, 0) },
    uKzsStatusAmount: { value: 0 },
    uKzsStatusSpeed: { value: 0 },
    uKzsDissolve: { value: 0 },
    uKzsDissolveColor: { value: new THREE.Color(1, 1, 1) },
    uKzsUndoing: { value: new THREE.Vector4() },
    uKzsStruck: { value: new THREE.Vector4() },
    uKzsStruckColor: { value: new THREE.Color(0, 0, 0) },
  };
}

const f = (n: number): string => n.toFixed(4);
const R = ACTOR_LOOK.ramp;
const S = ACTOR_LOOK.status;
const D = ACTOR_LOOK.dissolve;

/**
 * The exact three.js lines the ramp hooks; tests/actor-shader.test.ts fails if three.js changes them.
 * The ramp feeds the direct DIFFUSE term only. three.js multiplies the GGX specular by the same
 * `irradiance`; a lifted irradiance at dotNL = 0 un-zeroes the specular on silhouette edges facing away
 * from the light, where the GGX visibility term tends to infinity: the bloom spread those pixels into
 * white blobs (KZS-030).
 */
export const RAMP_TARGET = 'vec3 irradiance = dotNL * directLight.color;';
/** Where three.js measures how far a light is; the first place is the point light's. */
export const LIGHT_REACH_TARGET = 'float lightDistance = length( lVector );';
export const DIFFUSE_TARGET = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';

const FRAG_PARS = /* glsl */ `
uniform vec3 uKzsRimColor;
uniform float uKzsRimStrength;
uniform vec3 uKzsStatusColor;
uniform float uKzsStatusAmount;
uniform float uKzsStatusSpeed;
uniform float uKzsDissolve;
uniform vec3 uKzsDissolveColor;
uniform vec4 uKzsUndoing;
uniform vec4 uKzsStruck;
uniform vec3 uKzsStruckColor;
uniform float uKzsTime;
varying vec3 vKzsWorld;
varying vec3 vKzsLocal;
float kzsHash( vec3 p ) {
  p = fract( p * 0.3183099 + 0.1 );
  p *= 17.0;
  return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
float kzsNoise( vec3 x ) {
  vec3 i = floor( x );
  vec3 w = fract( x );
  w = w * w * ( 3.0 - 2.0 * w );
  return mix(
    mix( mix( kzsHash( i ), kzsHash( i + vec3( 1, 0, 0 ) ), w.x ), mix( kzsHash( i + vec3( 0, 1, 0 ) ), kzsHash( i + vec3( 1, 1, 0 ) ), w.x ), w.y ),
    mix( mix( kzsHash( i + vec3( 0, 0, 1 ) ), kzsHash( i + vec3( 1, 0, 1 ) ), w.x ), mix( kzsHash( i + vec3( 0, 1, 1 ) ), kzsHash( i + vec3( 1, 1, 1 ) ), w.x ), w.y ),
    w.z );
}
float kzsRamp( float x ) {
  float stepped = ${f(R.shadowLevel)} + ${f(1 - R.shadowLevel)} * smoothstep( ${f(R.threshold - R.softness)}, ${f(R.threshold + R.softness)}, x );
  return mix( x, stepped, ${f(R.mix)} );
}`;

const DISSOLVE_CLIP = /* glsl */ `
float kzsN = 1.0;
if ( uKzsDissolve > 0.0 ) {
  kzsN = uKzsUndoing.y > 0.0 ? kzsHash( floor( vKzsLocal * uKzsUndoing.y ) ) : kzsNoise( vKzsLocal * ${f(D.noiseScale)} );
  float kzsUp = clamp( ( vKzsWorld.y - uKzsUndoing.z ) * uKzsUndoing.w, 0.0, 1.0 );
  kzsN = mix( kzsN, uKzsUndoing.x > 0.0 ? kzsUp : 1.0 - kzsUp, abs( uKzsUndoing.x ) );
  if ( kzsN < uKzsDissolve ) discard;
}`;

const EMISSIVE_ADD = /* glsl */ `
{
  vec3 kzsView = isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : normalize( vViewPosition );
  // A painted creature flashes and takes a status through its paint, so its forms survive a hit; a plain material
  // (glows, older models) keeps the full light.
  float kzsPaint = 1.0;
  #ifdef USE_COLOR
    #define KZS_PAINTED
    vec3 kzsOwn = vColor.rgb;
  #elif defined( USE_NORMALMAP )
    #define KZS_PAINTED
    vec3 kzsOwn = diffuseColor.rgb;
  #endif
  #ifdef KZS_PAINTED
    vec3 kzsTone = clamp( kzsOwn * ${f(ACTOR_LOOK.paintedFlash)}, 0.12, 1.2 );
    kzsPaint = max( kzsTone.r, max( kzsTone.g, kzsTone.b ) );
    totalEmissiveRadiance *= kzsTone;
  #endif
  // The edge follows the form, never the painted relief on it: otherwise every fold and thread would glow.
  float kzsFres = smoothstep( ${f(ACTOR_LOOK.rim.start)}, 1.0, 1.0 - saturate( dot( nonPerturbedNormal, kzsView ) ) );
  vec3 kzsEdge = uKzsRimColor;
  #ifdef USE_NORMALMAP
    // Painted cloth hangs edge-on over whole panels: only its very outline, and in the cloth's own color.
    kzsFres *= kzsFres * kzsFres;
    kzsEdge *= mix( vec3( 1.0 ), kzsOwn * ${f(ACTOR_LOOK.rim.ownGain)}, ${f(ACTOR_LOOK.rim.ownColor)} );
  #endif
  totalEmissiveRadiance += kzsEdge * ( uKzsRimStrength * kzsFres );
  if ( uKzsStatusAmount > 0.0 ) {
    float kzsBand = step( 0.62, fract( vKzsWorld.y * ${f(S.patternScale * 0.5)} + ( vKzsWorld.x + vKzsWorld.z ) * 0.35 - uKzsTime * uKzsStatusSpeed ) );
    totalEmissiveRadiance += uKzsStatusColor * uKzsStatusAmount * ( ${f(S.rimStrength)} * kzsFres + ( ${f(S.bodyTint)} + ${f(S.bandStrength)} * kzsBand ) * kzsPaint );
  }
  if ( uKzsStruck.w > 0.0 ) {
    float kzsNear = 1.0 - smoothstep( 0.15, 1.0, distance( vKzsWorld, uKzsStruck.xyz ) * uKzsStruck.w );
    float kzsVein = 1.0 - smoothstep( 0.02, 0.14, abs( kzsNoise( vKzsWorld * 4.0 ) - 0.5 ) );
    totalEmissiveRadiance += uKzsStruckColor * ( kzsNear * ( 0.1 + kzsVein ) );
  }
  if ( uKzsDissolve > 0.0 ) {
    float kzsEdge = 1.0 - smoothstep( uKzsDissolve, uKzsDissolve + ${f(D.edgeWidth)}, kzsN );
    totalEmissiveRadiance += uKzsDissolveColor * ( ${f(D.edgeHdr)} * kzsEdge );
  }
}`;

/** Turns a MeshStandardMaterial into an actor material bound to `u`. */
export function applyActorShader(m: THREE.MeshStandardMaterial, u: ActorUniforms): void {
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u, { uKzsTime: timeUniform });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKzsWorld;\nvarying vec3 vKzsLocal;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{
  vec4 kzsW = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    kzsW = instanceMatrix * kzsW;
  #endif
  kzsW = modelMatrix * kzsW;
  vKzsWorld = kzsW.xyz;
  vKzsLocal = kzsW.xyz - modelMatrix[ 3 ].xyz;
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${DISSOLVE_CLIP}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${EMISSIVE_ADD}`)
      .replace('#include <lights_pars_begin>', THREE.ShaderChunk.lights_pars_begin.replace(LIGHT_REACH_TARGET,
        `${LIGHT_REACH_TARGET}\n#ifdef USE_NORMALMAP\n\t\tlightDistance = max( lightDistance, ${f(ACTOR_LOOK.nearestLight)} );\n#endif`))
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment
        .replace(RAMP_TARGET, `${RAMP_TARGET}\n\tvec3 kzsRampIrradiance = kzsRamp( dotNL ) * directLight.color;`)
        .replace(DIFFUSE_TARGET, 'reflectedLight.directDiffuse += kzsRampIrradiance * diffuseBRDF * ( 1.0 - F );'));
  };
  m.customProgramCacheKey = () => 'kzs-actor-5';
}
