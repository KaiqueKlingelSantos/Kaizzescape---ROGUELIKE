import * as THREE from 'three';
import { BIOME_SCENES } from './biomeScenes';
import { BRUSH } from './sigilPaint';

/**
 * Dev page `biome-art.html`: paints one biome's key art per call (`e2e/key-art.mjs` writes `public/keyart/*.webp`).
 * Back layers, then the painted guardian, then front layers and drifting light.
 */
const VERT = `#version 300 es
in vec2 a; out vec2 vUv; void main() { vUv = a; gl_Position = vec4(a, 0.0, 1.0); }`;
const MAIN = `
uniform vec3 uAir, uDark, uLight, uLight2; uniform vec2 uFrom; uniform float uAspect; uniform int uPass, uLayers, uFront;
vec3 sky(vec2 p); float sil(vec2 p, int k); vec3 air(vec2 p);
//SCENE
/** Shafts of light from the source, as seen on a circle of noise (no seam). */
float shafts(vec2 p) { vec2 q = p - uFrom; float d = length(q); vec2 u = q / max(d, 1e-4); return pow(fbm(u * 5.0 + 3.0), 3.0) * smoothstep(0.05, 0.4, d) * exp(-d * 1.0); }
vec3 body(vec2 p, int k, float d) {
  float near = float(k) / float(max(uLayers - 1, 1)); vec2 L = normalize(uFrom - p + 1e-4);
  float toward = exp(-length(p - uFrom) * 1.1);
  vec3 c = mix(uAir * (0.55 + 0.9 * toward) + uLight * toward * 0.16, uDark, pow(near, 0.6));
  c *= 0.55 + 0.9 * fbm(p * (5.0 + 3.0 * near) + float(k) * 3.0);
  float lit = sat((sil(p + L * 0.02, k) - d) / 0.02);
  c += uLight * lit * exp(d * (30.0 - 12.0 * near)) * (0.12 + 0.75 * toward) * (0.45 + 0.55 * noise(p * 30.0));
  return c + uAir * smoothstep(-0.2, -1.0, p.y) * (1.0 - near) * 0.6;
}
float mist(vec2 p, int k) { return pow(warp(vec2(p.x * 0.9 + float(k) * 2.3, p.y * 2.2), 1.6), 1.7) * smoothstep(0.55, -0.75, p.y); }
void main() {
  vec2 p = (vUv + uJitter) * vec2(uAspect, 1.0); int split = uLayers - uFront;
  if (uPass == 0) {
    vec3 col = sky(p);
    for (int k = 0; k < split; k++) { float d = sil(p, k); col = mix(col, body(p, k, d), smoothstep(0.004, -0.004, d)); col = mix(col, uAir * 0.9 + uLight * 0.1 * exp(-length(p - uFrom)), mist(p, k) * 0.42); }
    outColor = vec4(col + uLight * shafts(p) * 1.5, 1.0);
  } else if (uPass == 1) {
    vec4 col = vec4(uAir * 0.8, 1.0) * mist(p, 9) * 0.5;
    for (int k = split; k < uLayers; k++) { float d = sil(p, k); float in0 = smoothstep(0.004, -0.004, d); col = mix(col, vec4(body(p, k, d), 1.0), in0); }
    outColor = col;
  } else outColor = vec4(air(p) + uLight * shafts(p) * 0.12, 0.0);
}`;
/** A painted guardian (`BiomeScene.figure`): bark in shadow, its edge burning toward the light, its own lights inside. */
const FIGURE = `
uniform vec3 uAir, uDark, uLight, uLight2; uniform vec2 uFrom; uniform float uAspect;
//SCENE
void main() {
  vec2 p = (vUv + uJitter) * vec2(uAspect, 1.0); float d = fig(p), in0 = smoothstep(0.0025, -0.0025, d);
  if (in0 <= 0.0) { outColor = vec4(0.0); return; }
  vec2 e = vec2(0.004, 0.0), L = normalize(uFrom - p + 1e-4); vec2 n = vec2(fig(p + e.xy) - d, fig(p + e.yx) - d) / e.x; n /= max(length(n), 0.6);
  float bark = ridge(p * vec2(34.0, 9.0) + 2.0 * fbm(p * 6.0)), deep = sat(-d / 0.09), facing = sat(dot(n, L) * 0.6 + 0.4);
  vec3 c = uDark * 2.0 + uAir * (0.1 + 0.34 * bark * bark) * (1.0 - 0.55 * deep);
  c += uLight * exp(d * 95.0) * facing * (0.55 + 0.6 * bark) + uLight * exp(d * 26.0) * facing * 0.16 * bark;
  outColor = vec4(c + figGlow(p), 1.0) * in0;
}`;
const FINISH = `
uniform sampler2D uBackTex, uGuardTex, uFrontTex, uAirTex; uniform vec3 uHalo, uFog;
void main() {
  vec2 t = vUv * 0.5 + 0.5; vec3 col = texture(uBackTex, t).rgb; vec4 g = texture(uGuardTex, t);
  float halo = 0.0; for (int i = 0; i < 24; i++) { float a = float(i) * TAU / 24.0; halo += texture(uGuardTex, t + vec2(cos(a) * 0.5625, sin(a)) * 0.03).a + texture(uGuardTex, t + vec2(cos(a) * 0.5625, sin(a)) * 0.012).a; }
  col += uHalo * (halo / 48.0) * (1.0 - g.a) * 0.5;
  // The guardian stands against the light, its feet in mist.
  g.rgb = mix(g.rgb, uFog * g.a, 0.75 * smoothstep(0.42, 0.06, t.y + 0.05 * fbm(vUv * 4.0)));
  col = col * (1.0 - g.a) + g.rgb; vec4 f = texture(uFrontTex, t); col = col * (1.0 - f.a) + f.rgb; col += texture(uAirTex, t).rgb;
  col += (hash(vUv * 917.0) - 0.5) * 0.004; col *= mix(0.42, 1.0, smoothstep(-0.95, 0.15, vUv.x)); finish(col * 0.9, vUv * vec2(1.0, 0.95));
}`;

const target = (w: number, h: number) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace });

/** No guardian in this scene. */
function blank(r: THREE.WebGLRenderer, w: number, h: number): THREE.WebGLRenderTarget {
  const rt = target(w, h);
  r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear();
  return rt;
}

function paint(biome: string, w: number, h: number): string {
  const s = BIOME_SCENES.find((b) => b.biome === biome)!;
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  r.setSize(w, h, false);
  r.autoClear = false;
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('a', new THREE.BufferAttribute(new Float32Array([-1, -1, 3, -1, -1, 3]), 2)));
  quad.frustumCulled = false;
  quad.geometry.setDrawRange(0, 3);
  const cam = new THREE.Camera();
  const v = (a: number[]) => ({ value: new THREE.Vector3(...(a as [number, number, number])) });
  const shader = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.RawShaderMaterial({
    vertexShader: VERT.replace('#version 300 es\n', ''), fragmentShader: frag.replace('#version 300 es\n', ''), glslVersion: THREE.GLSL3, uniforms: {
      uDeep: v(s.dark), uMid: v(s.light), uHot: v(s.light), uCore: v([1.25, 1.22, 1.15]), uMid2: v(s.light2), uHot2: v(s.light2), uBack: v(s.air), uJitter: { value: new THREE.Vector2() }, ...uniforms,
    }, depthTest: false, depthWrite: false, transparent: true,
  });
  const AA = 2;
  const layer = (pass: number, main = MAIN.replace('//SCENE', s.glsl)): THREE.WebGLRenderTarget => {
    const rt = target(w, h);
    const m = shader(BRUSH + main, { uAir: v(s.air), uDark: v(s.dark), uLight: v(s.light), uLight2: v(s.light2), uFrom: { value: new THREE.Vector2(...s.from) }, uAspect: { value: w / h }, uPass: { value: pass }, uLayers: { value: s.layers }, uFront: { value: s.front } });
    m.blending = THREE.CustomBlending; m.blendSrc = THREE.ConstantAlphaFactor; m.blendDst = THREE.OneMinusConstantAlphaFactor;
    quad.material = m;
    r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear();
    for (let i = 0; i < AA * AA; i++) {
      m.blendAlpha = 1 / (i + 1);
      (m.uniforms.uJitter.value as THREE.Vector2).set(((i % AA) - 0.5) / w, (Math.floor(i / AA) - 0.5) / h);
      r.render(quad, cam);
    }
    m.dispose();
    return rt;
  };
  const back = layer(0); const front = layer(1); const air = layer(2); const guard = s.figure ? layer(3, FIGURE.replace('//SCENE', s.figure)) : blank(r, w, h);
  quad.material = shader(BRUSH + FINISH, { uBackTex: { value: back.texture }, uGuardTex: { value: guard.texture }, uFrontTex: { value: front.texture }, uAirTex: { value: air.texture }, uHalo: v(s.light), uFog: v(s.air) });
  r.setRenderTarget(null); r.setClearColor(0, 1); r.clear();
  r.render(quad, cam);
  const err = r.getContext().getError();
  if (err) throw new Error(`${biome}: GL error ${err}`);
  const url = canvas.toDataURL('image/webp', 0.92);
  r.dispose(); r.forceContextLoss();
  return url;
}

(window as unknown as { __kzsArt: unknown }).__kzsArt = { ids: BIOME_SCENES.map((s) => s.biome), paint };
