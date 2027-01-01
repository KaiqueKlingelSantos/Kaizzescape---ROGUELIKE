/**
 * The brush of the relic paintings, the biome key art and the Chronicles' plates. Offline only (dev pages and
 * `e2e/key-art.mjs`); none of it ships. All of it is
 * written for this project: noise, light and shapes, no texture. Its one-line hash is a formula common in public tutorials
 * (docs/compliance/INTELLECTUAL_PROPERTY_REGISTER.md, §4).
 *
 * Space: `p` is centered, y up, the frame's half-height is 1. Scenes add light to `col` (HDR), then `finish` tone-maps.
 */
export const BRUSH = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform vec2 uJitter;
uniform vec3 uDeep, uMid, uHot, uCore;   // palette A: background, body, light, white-hot
uniform vec3 uMid2, uHot2;               // palette B: the second voice of a scene
uniform vec3 uBack;                      // smoke and rays behind the subject
const float PI = 3.14159265;
const float TAU = 6.2831853;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 17.17)); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * noise(p); p = rot(0.6) * p * 2.03 + 11.7; a *= 0.5; } return s; }
float ridge(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { float n = 1.0 - abs(noise(p) * 2.0 - 1.0); s += a * n * n; p = rot(0.7) * p * 2.1 + 5.3; a *= 0.5; } return s; }
/** Smoke-like noise: noise that bends its own coordinates. */
float warp(vec2 p, float k) { vec2 q = vec2(fbm(p), fbm(p + 5.2)); return fbm(p + k * q); }
float sat(float x) { return clamp(x, 0.0, 1.0); }
/** Color of light of strength t: body, light, then white-hot. */
vec3 heatOf(float t, vec3 mid, vec3 hot) { t = max(t, 0.0); return mid * t + hot * t * t * 1.4 + uCore * pow(t, 4.0) * 0.8; }
vec3 heat(float t) { return heatOf(t, uMid, uHot); }
vec3 heat2(float t) { return heatOf(t, uMid2, uHot2); }
/** Light of a thin source at distance d. */
float glow(float d, float r) { d = max(abs(d), 1e-4); return min(r / d, 6.0) * exp(-d * 2.2); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * sat(dot(pa, ba) / dot(ba, ba))); }

/** Depth behind the subject: folded smoke lit from \`c\`, with rays of light coming out of it. */
vec3 backdrop(vec2 p, vec2 c, float power, float seed) {
  vec2 q = p - c;
  float d = length(q);
  float smoke = warp(p * 1.5 + seed, 1.8);
  float folds = pow(ridge(p * 1.1 + smoke + seed * 2.0), 2.0);
  vec2 u = q / max(d, 1e-4); // a circle in noise space: no seam where the angle wraps
  float rays = pow(fbm(u * 1.9 + seed), 2.0) * pow(fbm(u * 6.0 + seed + 3.0), 1.2) * 4.0;
  vec3 col = uDeep * (0.15 + 1.3 * smoke);
  col += uBack * folds * exp(-d * 1.7) * 0.42 * power;
  col += uBack * rays * exp(-d * 1.8) * 0.42 * power;
  col += uBack * exp(-d * 3.4) * 0.5 * power;
  return col;
}
/** Drifting sparks: small, sharp ones and a few large soft ones near the lens. */
vec3 sparks(vec2 p, float seed, float density) {
  vec3 col = vec3(0);
  for (int k = 0; k < 3; k++) {
    float s = 3.0 + float(k) * 3.0;
    vec2 g = p * s + seed * 7.0 + float(k) * 3.7, id = floor(g), f = fract(g) - 0.5;
    vec2 h = hash2(id + seed);
    if (h.x > density * 0.55) continue;
    float d = length(f - (hash2(id + 9.1) - 0.5) * 0.7);
    float r = 0.008 + 0.026 * h.y * h.y;
    col += mix(uHot, uCore, h.y) * (smoothstep(r * 2.0, 0.0, d) * 2.0 + glow(d, r * 0.35) * 0.35);
  }
  return col;
}
/** A ball of energy: a lit, churning sphere with a bright rim. */
vec3 orb(vec2 p, vec2 c, float r, float seed, vec3 mid, vec3 hot) {
  vec2 q = (p - c) / r;
  float d = length(q);
  vec3 col = heatOf(glow(d - 1.0, 0.05) * step(1.0, d) * 0.9, mid, hot) + mid * exp(-max(d - 1.0, 0.0) * 2.6) * 0.5;
  if (d < 1.0) {
    vec3 n = vec3(q, sqrt(1.0 - d * d));
    float swirl = warp(n.xy * (1.6 / (0.5 + n.z)) + seed, 2.4);
    float veins = pow(ridge(n.xy * (1.5 / (0.45 + n.z)) + swirl * 1.5 + seed), 3.0);
    float rim = pow(1.0 - n.z, 2.5);
    float lit = sat(dot(n, normalize(vec3(-0.5, 0.65, 0.6))));
    col = mid * (0.12 + 0.55 * swirl * (0.4 + lit)) + heatOf(veins * 1.5, mid, hot) + hot * rim * 1.1;
    col += uCore * pow(sat(dot(n, normalize(vec3(-0.35, 0.5, 0.8)))), 40.0) * 1.2;
  }
  return col;
}
/** A flying bolt: white-hot head, a tail torn by the wind of its own speed. \`ang\` = heading. */
vec3 comet(vec2 p, vec2 head, float ang, float size, float len, float seed, vec3 mid, vec3 hot) {
  vec2 q = rot(ang) * (p - head);              // +x is ahead
  float t = -q.x / len;
  float turb = fbm(vec2(q.x * 3.0 / size * 0.14 + seed, q.y * 1.1 / size * 0.5)) - 0.5;
  float w = size * (t < 0.0 ? 1.0 : pow(sat(1.0 - t), 0.75));
  float y = abs(q.y + turb * size * 1.7 * smoothstep(0.0, 0.5, t));
  float strands = pow(ridge(vec2(q.x * 1.6 / size * 0.12 + seed * 3.0, q.y / size * 1.3)), 2.0);
  float tail = step(0.0, t) * step(t, 1.0) * smoothstep(w, 0.0, y) * (0.35 + 1.6 * strands) * pow(sat(1.0 - t), 1.2);
  float hd = length(q * vec2(0.72, 1.0));
  float headLight = smoothstep(size, size * 0.15, hd) * 1.5 + glow(hd, size * 0.22);
  float bow = glow(length(q + vec2(size * 0.9, 0.0)) - size * 1.75, 0.012) * smoothstep(-0.2 * size, size, q.x);
  return heatOf(tail * 1.25 + headLight * 0.9 + bow * 0.8, mid, hot);
}
/** A forked arc between two points. */
float arcD(vec2 p, vec2 a, vec2 b, float seed, float amp) {
  vec2 ba = b - a; float L = length(ba); vec2 u = ba / L, n = vec2(-u.y, u.x);
  float x = dot(p - a, u) / L, y = dot(p - a, n);
  float env = pow(sat(4.0 * x * (1.0 - x)), 0.5);
  float o = ((fbm(vec2(x * 4.0 * L + seed * 13.0, seed)) - 0.5) * 1.6 + (noise(vec2(x * 26.0 * L, seed * 5.0)) - 0.5) * 0.28) * amp * env;
  float out0 = max(-x, x - 1.0) * L;
  return length(vec2(max(out0, 0.0), y - o));
}
vec3 bolt(vec2 p, vec2 a, vec2 b, float seed, float amp, float w, vec3 mid, vec3 hot) {
  float l = glow(arcD(p, a, b, seed, amp), w);
  for (int k = 0; k < 4; k++) {
    float t = 0.18 + 0.2 * float(k), s = hash(vec2(seed, float(k)));
    vec2 from = mix(a, b, t), dir = rot((s - 0.5) * 2.6) * (b - a);
    vec2 u = normalize(b - a), n = vec2(-u.y, u.x);
    float L = length(b - a), env = pow(sat(4.0 * t * (1.0 - t)), 0.5);
    from += n * ((fbm(vec2(t * 4.0 * L + seed * 13.0, seed)) - 0.5) * 1.6 + (noise(vec2(t * 26.0 * L, seed * 5.0)) - 0.5) * 0.28) * amp * env;
    l += glow(arcD(p, from, from + dir * (0.22 + 0.2 * s), seed + float(k) + 3.0, amp * 0.6), w * 0.38);
  }
  return heatOf(l, mid, hot);
}
/** A faceted crystal standing at \`base\`, pointing along \`ang\`. Returns color and coverage. */
vec4 crystal(vec2 p, vec2 base, float ang, float len, float w, float seed, vec3 mid, vec3 hot) {
  vec2 q = rot(ang - PI * 0.5) * (p - base);    // +y along the crystal
  float y = q.y / len;
  float shoulder = 0.72 + 0.1 * hash(vec2(seed, 1.0));
  float hw = w * (y < shoulder ? mix(0.62, 1.0, sat(y / shoulder)) : sat((1.0 - y) / (1.0 - shoulder)));
  float inside = step(0.0, y) * step(y, 1.0) * smoothstep(0.004, -0.004, abs(q.x) - hw);
  float edge = abs(abs(q.x) - hw);
  float split = (hash(vec2(seed, 2.0)) - 0.5) * 0.5 * w * (y < shoulder ? 1.0 : sat((1.0 - y) / (1.0 - shoulder)));
  float side = step(split, q.x);
  float veins = pow(ridge(q * 3.5 + seed), 3.0);
  float t = mix(0.62, 0.2, side) + 0.35 * veins + 0.45 * sat(y) * (1.0 - side);
  vec3 c = mid * t + hot * t * t * 0.9;
  c += uCore * (glow(q.x - split, 0.0035) * 0.5 + glow(edge, 0.004) * 0.7);
  c += hot * exp(-y * 4.0) * 0.8;
  return vec4(c, inside);
}
void over(inout vec3 col, vec4 s) { col = mix(col, s.rgb, s.a); }
/** A circle of runes seen flat; tilt it by scaling p.y before the call. */
float runes(vec2 p, float r, float n, float seed) {
  float d = length(p), a = atan(p.y, p.x) / TAU + 0.5;
  float l = glow(d - r, 0.007) + glow(d - r * 0.78, 0.004) * 0.8;
  float cell = floor(a * n), f = fract(a * n) - 0.5;
  vec2 g = vec2(f * TAU * r * 0.89 / n, d - r * 0.89) / (r * 0.085);
  vec2 h = hash2(vec2(cell, seed));
  float mark = seg(g, vec2(-0.5, -0.8), vec2(h.x - 0.5, 0.8));
  mark = min(mark, seg(g, vec2(0.5, h.y * 1.6 - 0.8), vec2(h.x - 0.5, 0.1)));
  if (h.y > 0.45) mark = min(mark, abs(length(g - vec2(0.0, 0.25)) - 0.35));
  return l + smoothstep(0.2, 0.05, mark) * 1.1 + glow(mark, 0.03) * 0.25;
}
/** Fire rising from a base line at y = 0, about 1 tall and 1 wide. */
float blaze(vec2 p, float seed) {
  float rise = sat(p.y);
  vec2 q = vec2(p.x * (1.0 + rise * 0.8), p.y);
  q.x += (fbm(vec2(p.x * 1.8 + seed, p.y * 1.6 - 3.0)) - 0.5) * 0.9 * rise;
  float n = fbm(vec2(q.x * 3.2 + seed, q.y * 1.7 - 2.0)) + 0.5 * ridge(vec2(q.x * 2.4 - seed, q.y * 1.2));
  float body = 1.0 - pow(abs(q.x) * 1.35, 1.7) - p.y * 0.95;
  return sat((body + (n - 0.55) * 1.15) * 1.25) * smoothstep(-0.18, 0.06, p.y);
}
/** Fire with its tongues kept apart from its heart. */
vec3 flame(vec2 p, float seed, vec3 mid, vec3 hot) {
  float b = blaze(p, seed), t = ridge(vec2(p.x * 3.2 + seed, p.y * 1.3 - 1.0) + 0.5 * fbm(p * 3.0 + seed));
  return heatOf(pow(b, 1.4) * (0.35 + 1.15 * t) * 1.25, mid, hot);
}
float ring(vec2 p, float r, float w) { return glow(length(p) - r, w); }
/** A curved blade: the part of a disc that a second, shifted disc does not cover. */
vec4 crescent(vec2 p, vec2 c, float r, float ang, float bite, vec3 mid, vec3 hot) {
  vec2 q = rot(ang) * (p - c);
  float outer = length(q) - r, inner = r * bite - length(q + vec2(r * (1.14 - bite) + 0.02, 0.0));
  float d = max(outer, inner);
  float in0 = smoothstep(0.006, -0.006, d);
  float t = sat(1.0 + outer / (r * 0.4));
  vec3 col = mid * (0.25 + 0.7 * t) + hot * t * t * t + uCore * smoothstep(-0.035, 0.0, outer) * 0.9;
  col += hot * pow(ridge(vec2(atan(q.y, q.x) * 1.5, length(q) * 9.0)), 3.0) * 0.5;
  return vec4(col, in0);
}
/** A leaf-shaped blade with a lit vein: thorns, leaves, feathers of light. */
vec4 leaf(vec2 p, vec2 base, float ang, float len, float w, vec3 mid, vec3 hot) {
  vec2 q = rot(ang) * (p - base);
  float x = q.x / len, hw = w * sin(PI * pow(sat(x), 0.7));
  float in0 = step(0.0, x) * step(x, 1.0) * smoothstep(0.006, -0.006, abs(q.y) - hw);
  float vein = glow(q.y, 0.004) + 0.4 * glow(sin((q.x - abs(q.y) * 1.2) * 34.0 / (len * 3.0)) * 0.03, 0.003);
  return vec4(mid * (0.3 + 0.7 * sat(0.5 + q.y / w)) + hot * (vein * 0.5 + 0.35 * x), in0);
}
/** A thorned vine along a sine path. */
vec4 vine(vec2 p, float y0, float amp, float freq, float phase, float w, vec3 mid, vec3 hot) {
  float y = y0 + amp * sin(p.x * freq + phase), d = abs(p.y - y) * 0.85;
  float cell = fract(p.x * 3.4 + phase) - 0.5, side = sign(p.y - y);
  float thorn = max(abs(cell) / 3.4 * 1.0 - 0.055 * (1.0 - d / (w * 3.2)), d - w * 3.2);
  float in0 = max(smoothstep(0.006, -0.006, d - w), smoothstep(0.004, -0.004, thorn));
  float lit = sat(0.5 + (p.y - y) / w * 0.5);
  return vec4(mid * (0.15 + 0.6 * lit) + hot * pow(lit, 3.0) * 0.7 + hot * side * 0.0, in0);
}
/** A closed-over eye of light, for things that are alive. */
float eye(vec2 p, vec2 c, float r) { vec2 q = (p - c) * vec2(1.0, 0.62); return smoothstep(r, r * 0.55, length(q)); }
/** A drop, tip up. */
vec4 drop(vec2 p, vec2 c, float r, vec3 mid, vec3 hot) {
  vec2 q = (p - c) / r; float k = q.y > 0.0 ? sat(1.0 - q.y / 2.2) : 1.0;
  float d = q.y > 0.0 ? abs(q.x) - pow(k, 1.4) : length(q) - 1.0;
  d = q.y > 0.0 ? max(d, q.y - 2.2) : d;
  float rim = smoothstep(-0.5, 0.0, d);
  vec3 col = mid * (0.18 + 0.5 * fbm(q * 1.6 + 3.0)) + hot * rim * 0.75 + uCore * pow(sat(1.0 - length((q - vec2(-0.36, 0.1)) * vec2(1.6, 0.8))), 3.0) * 1.3;
  return vec4(col, smoothstep(0.02, -0.02, d));
}
/** Star glint. */
float star(vec2 p, float r) { float d = length(p); return glow(d, r * 0.35) + glow(p.x, r * 0.016) * exp(-abs(p.y) * 3.0 / r) + glow(p.y, r * 0.016) * exp(-abs(p.x) * 3.0 / r); }

void finish(vec3 col, vec2 p) {
  col *= 1.0 - 0.6 * smoothstep(0.7, 1.4, length(p));
  col = max(col, 0.0);
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  float l = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(vec3(l), col, 1.16);
  outColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}
`;
