import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

/**
 * Last post-processing pass (replaces three's OutputPass): ACES tonemapping and sRGB encoding,
 * then a per-biome grade in display space (lift / gamma / gain, contrast, saturation, mood tint),
 * a soft vignette and an optional reactive chromatic aberration (art bible §4).
 *
 * The grade is a set of analytic curves evaluated per pixel, which is equivalent to a LUT generated
 * in code without the texture fetch. Aberration is radial and zero at the screen center, so the
 * reticle, the player and nearby telegraphs never split; it is only set when "Reduce flashing" is off.
 */
const VERT = /* glsl */ `
precision highp float;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
attribute vec3 position;
attribute vec2 uv;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;

export const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform vec3 uLift;
uniform vec3 uGamma;
uniform vec3 uGain;
uniform float uContrast;
uniform float uSaturation;
uniform float uVignette;
uniform float uVignetteSoftness;
uniform float uAberration;
uniform float uAspect;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
varying vec2 vUv;

vec3 tonemapAndEncode( vec3 hdr ) {
  return sRGBTransferOETF( vec4( ACESFilmicToneMapping( hdr ), 1.0 ) ).rgb;
}

void main() {
  vec2 c = vUv - 0.5;
  vec3 col;
  if ( uAberration > 0.0 ) {
    vec2 off = c * uAberration;
    col = vec3( texture2D( tDiffuse, vUv + off ).r, texture2D( tDiffuse, vUv ).g, texture2D( tDiffuse, vUv - off ).b );
  } else {
    col = texture2D( tDiffuse, vUv ).rgb;
  }
  vec3 g = tonemapAndEncode( col );
  // Gain scales the whites, gamma bends the mids, contrast pivots at 0.5 (per channel). Lift comes last and sets
  // the real black level: before contrast it was pushed back below 0 and crushed every dark tone to pure black
  // (docs/world/WORLD_BOUNDARY_SYSTEM.md §1.3, cause 5).
  g = uGain * g;
  g = pow( max( g, vec3( 0.0 ) ), 1.0 / uGamma );
  g = max( ( g - 0.5 ) * uContrast + 0.5, vec3( 0.0 ) );
  g = g + uLift * ( 1.0 - g );
  float luma = dot( g, vec3( 0.2126, 0.7152, 0.0722 ) );
  g = mix( vec3( luma ), g, uSaturation );
  // Vignette: 0 at the center, 1 at the corners, independent of aspect ratio.
  float r = length( c * vec2( uAspect, 1.0 ) ) / length( vec2( uAspect, 1.0 ) * 0.5 );
  g *= 1.0 - uVignette * smoothstep( 1.0 - uVignetteSoftness, 1.0, r );
  gl_FragColor = vec4( clamp( g, 0.0, 1.0 ), 1.0 );
}`;

export interface GradeParams {
  lift: readonly [number, number, number];
  gamma: readonly [number, number, number];
  gain: readonly [number, number, number];
  contrast: number;
  saturation: number;
  vignette: number;
  vignetteSoftness: number;
}

export class FinalPass extends Pass {
  readonly uniforms = {
    tDiffuse: { value: null as THREE.Texture | null },
    toneMappingExposure: { value: 1 },
    uLift: { value: new THREE.Vector3() },
    uGamma: { value: new THREE.Vector3(1, 1, 1) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uContrast: { value: 1 },
    uSaturation: { value: 1 },
    uVignette: { value: 0 },
    uVignetteSoftness: { value: 0.5 },
    uAberration: { value: 0 },
    uAspect: { value: 16 / 9 },
  };
  private readonly material: THREE.RawShaderMaterial;
  private readonly quad: FullScreenQuad;

  constructor() {
    super();
    this.material = new THREE.RawShaderMaterial({
      name: 'KzsFinalPass',
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      // The renderer is configured once (ACES + sRGB output) in GameRenderer, so the defines are static.
      defines: { ACES_FILMIC_TONE_MAPPING: '', SRGB_TRANSFER: '' },
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  /** Writes a grade into the uniforms. `tint` (linear 0–1 RGB) multiplies the gain by `tintAmount`. */
  setGrade(p: GradeParams, saturationMul: number, vignetteMul: number, tint: THREE.Color, tintAmount: number): void {
    const u = this.uniforms;
    u.uLift.value.set(p.lift[0], p.lift[1], p.lift[2]);
    u.uGamma.value.set(p.gamma[0], p.gamma[1], p.gamma[2]);
    u.uGain.value.set(
      p.gain[0] * (1 + (tint.r - 1) * tintAmount),
      p.gain[1] * (1 + (tint.g - 1) * tintAmount),
      p.gain[2] * (1 + (tint.b - 1) * tintAmount),
    );
    u.uContrast.value = p.contrast;
    u.uSaturation.value = p.saturation * saturationMul;
    u.uVignette.value = Math.min(0.85, p.vignette * vignetteMul);
    u.uVignetteSoftness.value = p.vignetteSoftness;
  }

  override setSize(width: number, height: number): void {
    this.uniforms.uAspect.value = width / Math.max(1, height);
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    if (!this.renderToScreen && this.clear) renderer.clear();
    this.quad.render(renderer);
  }

  override dispose(): void {
    this.material.dispose();
    this.quad.dispose();
  }
}
