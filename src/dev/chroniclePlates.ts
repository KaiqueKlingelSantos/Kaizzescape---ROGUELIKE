import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { BRUSH } from './sigilPaint';
import { PLATES, type PlateScene } from './chronicleScenes';

/**
 * Dev page `chronicle-art.html` (docs/chronicles/CHRONICLES_SPEC.md §6): stages the game's own models for one page of
 * the Chronicles and draws the picture as ink and wash on parchment. `e2e/chronicle-art.mjs` writes the results to
 * `public/chronicles`. Offline only; none of it ships.
 *
 * Every plate gives two pictures: the drawing, whose edge dissolves into the page, and its lights alone, which the
 * book breathes over the drawing.
 */
/** The light above paper white, in the light's own hue: cutting each channel alone turns a warm lamp pink. */
const OVER = 'vec3 over(vec3 c) { float m = max(c.r, max(c.g, c.b)); return c * (max(m - 1.0, 0.0) / max(m, 1e-3)); }\n';
const RAW = (body: string) => new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3,
  vertexShader: 'in vec3 position; in vec2 uv; out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: BRUSH.replace('#version 300 es\n', '') + OVER + body,
  uniforms: {
    uJitter: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2() }, uColor: { value: null }, uForm: { value: null }, uBlur: { value: null },
    uInk: { value: new THREE.Color() }, uPaper: { value: new THREE.Color() }, uWash: { value: new THREE.Color() }, uLight: { value: new THREE.Color() },
    uFrom: { value: new THREE.Vector2() }, uFar: { value: 40 }, uSeed: { value: 1 }, uHaze: { value: 1 }, uShafts: { value: 1 }, uDisc: { value: 0 }, uExposure: { value: 1 }, uTint: { value: 0.35 }, uBleed: { value: 1 }, uDir: { value: new THREE.Vector2() },
  },
  depthTest: false, depthWrite: false, transparent: true, blending: THREE.NoBlending,
});

/** Wash, hatching and contour. Tones are decided in light, then laid down as strokes of ink over paper. */
const INK = /* glsl */ `
uniform sampler2D uColor, uForm, uBlur; uniform vec2 uSize, uFrom; uniform vec3 uInk, uPaper, uWash, uLight;
uniform float uFar, uSeed, uHaze, uShafts, uDisc, uExposure, uTint, uBleed;
float depthAt(vec2 t) { return texture(uForm, t).a; }
vec3 normalAt(vec2 t) { return texture(uForm, t).rgb * 2.0 - 1.0; }
/** One family of pen strokes: 1 on a stroke. \`w\` is how much of the spacing the stroke fills. */
float strokes(vec2 q, float a, float gap, float w, float s) {
  q = rot(a) * q; q.y += (fbm(q * 0.012 + s) - 0.5) * gap * 5.0;
  float row = floor(q.y / gap), v = fract(q.y / gap) - 0.5;
  float press = 0.55 + 0.75 * noise(vec2(q.x * 0.018 + row * 7.1, row + s)) - 0.5 * step(0.8, noise(vec2(q.x * 0.03 + row * 3.3, row * 1.7 + s)));
  float k = w * press * 0.5; return smoothstep(k + 0.9 / gap, k - 0.2 / gap, abs(v));
}
void main() {
  vec2 px = vUv * uSize, p = (vUv * 2.0 - 1.0) * vec2(uSize.x / uSize.y, 1.0);
  float unit = uSize.y / 1200.0;
  vec2 wob = (vec2(fbm(px / unit * 0.02 + uSeed), fbm(px / unit * 0.02 + 9.0 + uSeed)) - 0.5) * 5.0 * unit / uSize;
  vec2 t = vUv + wob * 0.6;
  vec4 raw = texture(uColor, t); float dist = depthAt(t);
  vec3 lit = min(raw.rgb, vec3(1.0)) * uExposure; float covered = raw.a;
  float lum = dot(lit, vec3(0.3, 0.55, 0.15)); lum = lum / (lum + 0.36) * 1.36;
  // Air: distance is paper showing through, and the source of light is where the paper is barest.
  float toward = exp(-length(p - uFrom) * 1.25);
  float air = 1.0 - exp(-max(dist, 0.0) * uFar * uHaze * 0.03);
  vec2 q = p - uFrom; float far = length(q); vec2 u = q / max(far, 1e-3);
  float shafts = pow(fbm(u * 5.0 + 3.0 + uSeed), 2.4) * 3.2 * exp(-far * 0.9) * uShafts;
  float skyTone = 0.2 + 0.62 * toward + 0.24 * (warp(p * 1.1 + uSeed, 1.6) - 0.45) + shafts * 0.24;
  float disc = uDisc > 0.0 ? smoothstep(uDisc + 0.008, uDisc - 0.004, far) : 0.0;
  skyTone = mix(skyTone, 1.0, disc);
  float tone = mix(skyTone, mix(lum, 0.24 + 0.55 * toward, air), covered);
  tone += shafts * 0.1 * covered * air;
  tone = sat(tone) * mix(0.72, 1.0, smoothstep(-1.05, -0.35, p.y));
  // Contour: where the form breaks in depth or turns away.
  float edge = 0.0; vec3 n0 = normalAt(t); float reach = (1.0 + 0.9 * noise(px / unit * 0.03)) * unit;
  for (int i = 0; i < 8; i++) {
    vec2 o = vec2(cos(float(i) * TAU / 8.0), sin(float(i) * TAU / 8.0)) * reach * 1.25 / uSize;
    float d = depthAt(t + o); vec3 n = normalAt(t + o);
    edge += smoothstep(0.012, 0.05, abs(d - dist) / max(min(d, dist), 0.05)) + 0.5 * smoothstep(0.35, 1.0, length(n - n0)) * covered;
  }
  edge = sat(edge / 3.2) * mix(1.0, 0.25, air * covered) * mix(1.0, 0.5, 1.0 - covered);
  // Hatching follows the form a little: three families, each for a darker tone.
  vec2 hq = px / unit; float turn = (n0.x * 0.5 + n0.y * 0.25) * covered;
  float h = strokes(hq, 0.78 + turn, 7.0, sat((0.66 - tone) * 1.9), 1.0) * step(tone, 0.66);
  h = max(h, strokes(hq, -0.62 + turn, 7.5, sat((0.42 - tone) * 2.2), 4.0) * step(tone, 0.42));
  h = max(h, strokes(hq, 1.7, 6.0, sat((0.2 - tone) * 3.4), 8.0) * step(tone, 0.2));
  float blot = warp(p * 2.2 + uSeed * 3.0, 1.4), grain = noise(px / unit * 0.9) * 0.5 + noise(px / unit * 0.35) * 0.5;
  float wash = smoothstep(0.0, 1.0, tone + (blot - 0.5) * 0.16 + (grain - 0.5) * 0.1);
  vec3 body = mix(uInk, uWash, smoothstep(0.02, 0.42, wash)); body = mix(body, uPaper, smoothstep(0.4, 0.95, wash));
  vec3 hue = lit / max(max(lit.r, max(lit.g, lit.b)), 0.05);
  body *= mix(vec3(1.0), 0.45 + 0.75 * hue, uTint * covered * (1.0 - 0.6 * air));
  vec3 col = mix(body, uInk, sat(h * 0.62 + edge * 0.92));
  // Lights stay clean: no pen crosses them.
  vec3 glowIn = over(raw.rgb); float g = max(glowIn.r, max(glowIn.g, glowIn.b));
  vec3 halo = texture(uBlur, t).rgb; float hal = max(halo.r, max(halo.g, halo.b));
  col = mix(col, mix(glowIn / max(g, 1e-3) * 0.85 + 0.1, vec3(1.0, 0.96, 0.86), sat(g * 0.42 - 0.1)), sat(g * 2.2) * covered);
  col += halo * 0.5 * (1.0 - sat(g));
  col = mix(col, uPaper, disc * (1.0 - covered) * 0.6);
  col *= 0.955 + 0.09 * grain;
  // The wash runs out before the edge of the page, in brush strokes.
  vec2 e = 1.0 - abs(vUv * 2.0 - 1.0); e *= uSize / min(uSize.x, uSize.y);
  float rim = min(e.x, e.y) + (fbm(p * 3.2 + uSeed * 5.0) - 0.5) * 0.2 + (noise(vec2(p.x * 3.0, p.y * 42.0) + uSeed) - 0.5) * 0.05;
  float alpha = uBleed > 0.5 ? smoothstep(0.02, 0.12, rim) : 1.0;
  outColor = vec4(pow(max(col, 0.0), vec3(1.0 / 2.2)), alpha);
}`;
/** The lights alone, on black. */
const GLOW = /* glsl */ `
uniform sampler2D uColor, uBlur; uniform vec2 uSize; uniform float uBleed;
void main() {
  vec3 g = over(texture(uColor, vUv).rgb) * 0.5 + texture(uBlur, vUv).rgb * 1.5;
  vec2 e = 1.0 - abs(vUv * 2.0 - 1.0); g *= uBleed > 0.5 ? smoothstep(0.02, 0.2, min(e.x, e.y)) : 1.0;
  outColor = vec4(pow(sat(1.0) * min(g, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;
const BRIGHT = `uniform sampler2D uColor; void main() { vec4 c = texture(uColor, vUv); outColor = vec4(min(over(c.rgb), 1.5) * c.a, 1.0); }`;
const BLUR = `uniform sampler2D uColor; uniform vec2 uDir; void main() { vec3 s = vec3(0); float w = 0.0; for (int i = -16; i <= 16; i++) { float k = exp(-float(i * i) / 90.0); s += texture(uColor, vUv + uDir * float(i)).rgb * k; w += k; } outColor = vec4(s / w, 1.0); }`;

/** Under the 260 KB the test allows. */
const PLATE_BYTES = 250_000;
const linear = (hex: number) => new THREE.Color(hex);

export async function paintPlate(def: PlateScene, w: number, h: number): Promise<{ plate: string; glow: string | null }> {
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: false });
  r.setSize(w, h, false);
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(def.camera.fov, w / h, 0.1, 200);
  camera.position.set(...def.camera.at);
  camera.lookAt(...def.camera.to);
  camera.rotateZ(def.camera.roll ?? 0);
  camera.updateMatrixWorld();
  const key = new THREE.DirectionalLight(def.key.color, def.key.power);
  key.position.set(...def.key.from);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 0.1, far: 80 });
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.04;
  scene.add(key, new THREE.HemisphereLight(def.fill.sky, def.fill.ground, def.fill.power));
  await def.build({ scene, camera });
  scene.updateMatrixWorld(true);

  const rt = (tw: number, th: number, samples = 0) => new THREE.WebGLRenderTarget(tw, th, { type: THREE.HalfFloatType, samples });
  const color = rt(w, h, 4), form = rt(w, h), bright = rt(w >> 2, h >> 2), blurA = rt(w >> 2, h >> 2), blurB = rt(w >> 2, h >> 2);
  r.setClearColor(0x000000, 0);
  r.setRenderTarget(color);
  r.clear();
  r.render(scene, camera);
  // View normal and distance in one pass; the hero's skinning and every rig's pose hold because the same objects draw.
  const formMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: ['#include <common>', '#include <skinning_pars_vertex>', 'varying vec3 vN; varying float vZ;', 'void main() {',
      '#include <beginnormal_vertex>', '#include <skinbase_vertex>', '#include <skinnormal_vertex>', '#include <begin_vertex>', '#include <skinning_vertex>',
      'vec4 mv = modelViewMatrix * vec4(transformed, 1.0); vN = normalize(normalMatrix * objectNormal); vZ = -mv.z; gl_Position = projectionMatrix * mv; }'].join('\n'),
    fragmentShader: 'varying vec3 vN; varying float vZ; uniform float uFar; void main() { vec3 n = normalize(vN); gl_FragColor = vec4(n * 0.5 + 0.5, min(vZ / uFar, 1.0)); }',
    uniforms: { uFar: { value: def.far ?? 40 } },
  });
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (o.visible && (o.userData.noForm || (m && !Array.isArray(m) && (m.transparent || m.side === THREE.BackSide)))) { o.visible = false; hidden.push(o); }
  });
  scene.overrideMaterial = formMat;
  r.setClearColor(0x8080ff, 1);
  r.setRenderTarget(form);
  r.clear();
  r.render(scene, camera);
  scene.overrideMaterial = null;
  for (const o of hidden) o.visible = true;

  const quad = new FullScreenQuad();
  const pass = (body: string, target: THREE.WebGLRenderTarget | null, set: Record<string, unknown>) => {
    const m = RAW(body);
    for (const [k, v] of Object.entries({ uSize: new THREE.Vector2(w, h), ...set })) m.uniforms[k].value = v;
    quad.material = m;
    r.setRenderTarget(target);
    quad.render(r);
    m.dispose();
  };
  pass(BRIGHT, bright, { uColor: color.texture });
  const k = h / 1200;
  let from = bright;
  for (const s of [2.2, 5, 9]) {
    pass(BLUR, blurA, { uColor: from.texture, uDir: new THREE.Vector2((s * k) / w, 0) });
    pass(BLUR, blurB, { uColor: blurA.texture, uDir: new THREE.Vector2(0, (s * k) / h) });
    if (s === 9) break;
    from = bright;
    if (s !== 2.2) from = blurB;
  }
  const bleed = def.bleed === false ? 0 : 1;
  pass(INK, null, {
    uColor: color.texture, uForm: form.texture, uBlur: blurB.texture, uInk: linear(def.ink), uPaper: linear(def.paper), uWash: linear(def.wash), uLight: linear(def.light),
    uFrom: new THREE.Vector2(...def.from), uFar: def.far ?? 40, uSeed: def.seed ?? 1, uHaze: def.haze ?? 1, uShafts: def.shafts ?? 1, uDisc: def.disc ?? 0, uExposure: def.exposure ?? 1, uTint: def.tint ?? 0.35, uBleed: bleed,
  });
  // A busy picture gives up a little fineness rather than pass the page's weight limit (tests/chronicles.test.ts).
  let plate = canvas.toDataURL('image/webp', 0.58);
  for (let q = 0.53; plate.length * 0.75 > PLATE_BYTES && q > 0.2; q -= 0.04) plate = canvas.toDataURL('image/webp', q);
  let glow: string | null = null;
  if (def.glow !== false) {
    // Soft by nature, so a third of the size is enough.
    const gw = Math.round(w / 3), gh = Math.round(h / 3);
    r.setSize(gw, gh, false);
    pass(GLOW, null, { uColor: color.texture, uBlur: blurB.texture, uSize: new THREE.Vector2(gw, gh), uBleed: bleed });
    glow = canvas.toDataURL('image/webp', 0.7);
  }
  r.dispose();
  r.forceContextLoss();
  return { plate, glow };
}

/** The book's own materials: a sheet of parchment and the leather of its boards. */
const PARCHMENT = /* glsl */ `
void main() {
  vec2 p = vUv * vec2(3.0, 4.0);
  float broad = warp(p * 0.55 + 3.0, 1.5), fibre = noise(vec2(p.x * 9.0, p.y * 70.0)) * 0.5 + noise(p * 46.0) * 0.5;
  float vein = pow(ridge(p * 0.7 + 9.0), 6.0);
  vec2 e = min(vUv, 1.0 - vUv) * vec2(3.0, 4.0);
  float worn = exp(-min(e.x, e.y) * 5.5 + (fbm(p * 2.4) - 0.5) * 3.2);
  vec3 col = mix(vec3(0.80, 0.68, 0.46), vec3(0.90, 0.81, 0.62), smoothstep(0.25, 0.7, broad));
  col *= 0.965 + 0.07 * fibre; col = mix(col, vec3(0.62, 0.46, 0.27), vein * 0.12);
  float spots = smoothstep(0.62, 0.74, fbm(p * 5.0 + 31.0)) * smoothstep(0.45, 0.7, fbm(p * 1.3 + 5.0));
  col = mix(col, vec3(0.60, 0.42, 0.24), spots * 0.22 + sat(worn) * 0.55);
  outColor = vec4(col, 1.0);
}`;
const LEATHER = /* glsl */ `
void main() {
  vec2 p = vUv * vec2(3.0, 4.0);
  float a = 9.0, cells = 0.0; // pores: the distance to the nearest of a jittered lattice
  vec2 g = p * 26.0, id = floor(g), f = fract(g);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); a = min(a, length(o + hash2(id + o) - f)); }
  cells = smoothstep(0.0, 0.55, a);
  float worn = warp(p * 0.9, 1.6);
  vec2 e = min(vUv, 1.0 - vUv) * vec2(3.0, 4.0); float rub = exp(-min(e.x, e.y) * 3.5);
  vec3 col = mix(vec3(0.075, 0.055, 0.052), vec3(0.20, 0.125, 0.095), smoothstep(0.2, 0.8, worn));
  col *= 0.7 + 0.42 * cells; col += vec3(0.16, 0.10, 0.06) * rub * (0.4 + worn);
  outColor = vec4(col, 1.0);
}`;
function paintSheet(body: string, w: number, h: number, quality: number): string {
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true });
  r.setSize(w, h, false);
  const quad = new FullScreenQuad(RAW(body));
  quad.render(r);
  const url = canvas.toDataURL('image/webp', quality);
  r.dispose();
  r.forceContextLoss();
  return url;
}
const SHEETS: Record<string, () => string> = {
  'book/parchment': () => paintSheet(PARCHMENT, 900, 1200, 0.72),
  'book/leather': () => paintSheet(LEATHER, 900, 1200, 0.72),
};

(window as unknown as { __kzsPlates: unknown }).__kzsPlates = {
  ids: [...PLATES.map((p) => p.id), ...Object.keys(SHEETS)],
  paint: (id: string, k: number) => { if (SHEETS[id]) return { plate: SHEETS[id](), glow: null }; const d = PLATES.find((p) => p.id === id)!; return paintPlate(d, Math.round(d.size[0] * k), Math.round(d.size[1] * k)); },
};
