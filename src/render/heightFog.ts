import * as THREE from 'three';

/**
 * World-space height fog for every built-in lit material (art bible §4).
 *
 * three.js only offers depth fog. This patches the four fog shader chunks so fragments below
 * `top` also blend toward a mist color: `density * (1 - exp(-(top - y) * falloff))`. The play
 * floor sits at y = 0 = top, so gameplay stays crisp; cliffs, the ground plane and tree trunks
 * sink into the mist.
 *
 * The parameters are shared plain objects placed in every built-in ShaderLib uniform table.
 * `UniformsUtils.clone` copies three.js math objects but keeps plain objects by reference, so
 * every material reads the same values and a biome or mood change needs no shader recompile.
 * Custom ShaderMaterials (particles, telegraphs) never use fog, so magic is never fogged.
 * Must run before the first material compiles (GameRenderer's constructor calls it).
 */
const params = { x: 0, y: 1, z: 0 }; // density, falloff, top
const color = { r: 0, g: 0, b: 0 };
let installed = false;

export function installHeightFog(): void {
  if (installed) return;
  installed = true;
  for (const shader of Object.values(THREE.ShaderLib)) {
    if (!('fogColor' in shader.uniforms)) continue;
    shader.uniforms.kzsHeightFog = { value: params };
    shader.uniforms.kzsHeightFogColor = { value: color };
  }
  const chunks = THREE.ShaderChunk as Record<string, string>;
  chunks.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying float vKzsWorldY;
#endif`;
  // World height from the view-space position: the view matrix is rigid, so its inverse is
  // R^T (p - t). Works for every material that includes fog (meshes, instanced meshes, points).
  chunks.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vKzsWorldY = ( transpose( mat3( viewMatrix ) ) * ( mvPosition.xyz - viewMatrix[ 3 ].xyz ) ).y;
#endif`;
  chunks.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform vec3 kzsHeightFog;
  uniform vec3 kzsHeightFogColor;
  varying float vFogDepth;
  varying float vKzsWorldY;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
  chunks.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  float kzsBelow = max( kzsHeightFog.z - vKzsWorldY, 0.0 );
  float kzsHeightFactor = kzsHeightFog.x * ( 1.0 - exp( - kzsBelow * kzsHeightFog.y ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, kzsHeightFogColor, kzsHeightFactor );
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`;
}

const tmp = new THREE.Color();

/** Updates the shared height-fog parameters (color in sRGB hex; stored in linear working space). */
export function setHeightFog(hex: number, density: number, falloff: number, top: number): void {
  tmp.setHex(hex);
  color.r = tmp.r; color.g = tmp.g; color.b = tmp.b;
  params.x = density; params.y = falloff; params.z = top;
}
