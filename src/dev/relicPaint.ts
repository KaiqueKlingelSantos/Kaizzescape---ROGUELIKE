/**
 * The brush of the relic paintings: relics are objects, so each one is a small 3D shape (a distance function) lit like a
 * jewel on a dark stage. It extends the sigil brush (`sigilPaint.ts`). Offline only; original code, no texture.
 *
 * A scene writes `map(p)`: `A(distance, material)` adds a part. The object fits in a sphere of radius 1; +y is up and +z
 * faces the viewer. Materials: see `M_*`. Glowing parts (`M_LIGHT`, `M_LIGHT2`) also light the air around them.
 */
export const RELIC_BRUSH = /* glsl */ `
#define M_GOLD 1
#define M_STEEL 2
#define M_IRON 3
#define M_BRONZE 4
#define M_BONE 5
#define M_LEATHER 6
#define M_WOOD 7
#define M_CLOTH 8
#define M_CRYSTAL 9
#define M_LIGHT 10
#define M_CRYSTAL2 11
#define M_LIGHT2 12
#define M_STONE 13
#define M_VOID 14
#define M_PAPER 15
#define M_MAGMA 16
#define A(dist, mat) { float d_ = (dist); if ((mat) == M_LIGHT || (mat) == M_LIGHT2) gAir = min(gAir, d_); if (d_ < gDist) { gDist = d_; gMat = mat; } }
float gDist, gAir; int gMat;

float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.11369, 0.13787)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0); i += 40.0;
  return mix(mix(mix(hash3(i), hash3(i + e.yxx), f.x), mix(hash3(i + e.xyx), hash3(i + e.yyx), f.x), f.y), mix(mix(hash3(i + e.xxy), hash3(i + e.yxy), f.x), mix(hash3(i + e.xyy), hash3(i + e.yyy), f.x), f.y), f.z);
}
float fbm3(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise3(p); p = p.yzx * 2.05 + 3.1; a *= 0.5; } return s; }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float ball(vec3 p, float r) { return length(p) - r; }
float ell(vec3 p, vec3 r) { float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.0) / max(b, 1e-3); }
float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
/** Upright cylinder, half-height h. */
float cyl(vec3 p, float r, float h, float e) { vec2 d = vec2(length(p.xz) - r, abs(p.y) - h) + e; return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - e; }
/** Upright cone cut flat: radius a at the bottom, b at the top. */
float cone(vec3 p, float a, float b, float h, float e) { float r = mix(a, b, sat(p.y / (2.0 * h) + 0.5)), k = h * 2.0 / length(vec2(h * 2.0, a - b)); vec2 d = vec2((length(p.xz) - r) * k, abs(p.y) - h) + e; return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - e; }
/** Ring lying flat. */
float hoop(vec3 p, float r, float w) { return length(vec2(length(p.xz) - r, p.y)) - w; }
/** Rod from a to b, its radius going from ra to rb. */
float rod(vec3 p, vec3 a, vec3 b, float ra, float rb) { vec3 q = p - a, u = b - a; float t = sat(dot(q, u) / dot(u, u)); return length(q - u * t) - mix(ra, rb, t); }
/** Double pyramid with n sides: gem cuts and crystal points. */
float gem(vec3 p, float n, float r, float up, float down) { float a = atan(p.x, p.z), s = TAU / n; a = mod(a + s * 0.5, s) - s * 0.5; float x = length(p.xz) * cos(a), h = p.y > 0.0 ? up : down; return (x / r + abs(p.y) / h - 1.0) * r * h / length(vec2(r, h)); }
/** Folds space into n equal sectors around z; +y runs out of the center. */
vec3 fan(vec3 p, float n) { float s = TAU / n, a = atan(p.x, p.y); a = mod(a + s * 0.5, s) - s * 0.5; return vec3(sin(a) * length(p.xy), cos(a) * length(p.xy), p.z); }
/** The same around y; +z runs out of the center. */
vec3 fanY(vec3 p, float n) { vec3 q = fan(p.xzy, n); return vec3(q.x, q.z, q.y); }
/** Extrudes a flat shape (a 2D distance) along z, with a rounded edge. */
float slab(float d2, float z, float h, float e) { vec2 w = vec2(d2, abs(z) - h) + e; return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - e; }
/** A feather or petal from \`base\`, leaning \`ang\` away from +y (positive to the right). */
float plume(vec3 p, vec3 base, float ang, float len, float w, float thick) { vec3 q = p - base; q.xy = rot(-ang) * q.xy; return ell(q - vec3(0.0, len * 0.5, 0.0), vec3(w * mix(0.8, 1.2, sat(q.y / len)), len * 0.5, thick)); }
float heart(vec3 p) { p.x = abs(p.x); return smin(rod(p, vec3(0.31, 0.27, 0.0), vec3(0.0, -0.72, 0.0), 0.42, 0.05), ell(p - vec3(0.14, -0.02, 0.0), vec3(0.42, 0.46, 0.4)), 0.12); }

void map(vec3 p);
float dist(vec3 p) { gDist = 9.0; gMat = 0; gAir = 9.0; map(p); return gDist; }

/** The studio: a dark room, a large soft lamp at the upper left, a strip at the right, the palette's light behind. */
vec3 studio(vec3 r) {
  vec3 c = mix(vec3(0.012, 0.014, 0.03), vec3(0.09, 0.12, 0.2), sat(r.y * 0.5 + 0.5));
  c += vec3(1.75, 1.6, 1.4) * smoothstep(0.72, 0.95, dot(r, normalize(vec3(-0.55, 0.7, 0.55))));
  c += vec3(0.55, 0.65, 0.9) * smoothstep(0.1, 0.0, abs(r.x - 0.72)) * smoothstep(-0.6, 0.1, r.y);
  c += (uMid * 0.9 + uHot * 0.5) * smoothstep(0.1, -0.7, r.z) + uMid2 * 0.5 * smoothstep(-0.2, -0.95, r.y);
  return c * (0.75 + 0.5 * noise3(r * 3.0));
}
vec3 metal(vec3 n, vec3 v, vec3 f0, float occ) { vec3 r = reflect(-v, n); return (f0 + (1.0 - f0) * pow(sat(1.0 - dot(n, v)), 5.0)) * studio(r) * 1.5 * occ + f0 * sat(dot(n, normalize(vec3(-0.5, 0.8, 0.5)))) * 0.16; }
vec3 matte(vec3 n, vec3 v, vec3 c, float occ, float shadow) { float k = sat(dot(n, normalize(vec3(-0.55, 0.7, 0.55)))); return c * (vec3(1.5, 1.38, 1.2) * k * shadow + vec3(0.1, 0.13, 0.22) * (0.6 + 0.4 * n.y) * occ + (uMid + uHot * 0.4) * pow(sat(1.0 - dot(n, v)), 2.5) * 0.9 * occ); }
vec3 jewel(vec3 p, vec3 n, vec3 v, vec3 mid, vec3 hot, float occ) {
  float f = pow(sat(1.0 - dot(n, v)), 3.0); vec3 in0 = refract(-v, n, 0.7); float depth = fbm3(p * 2.2 + in0 * 1.4), vein = pow(1.0 - abs(noise3(p * 4.0 + in0 * 2.0) * 2.0 - 1.0), 5.0);
  vec3 c = mid * (0.1 + 0.75 * depth * depth * 1.6) + hot * (vein * 0.32 + 0.5 * f + 0.3 * sat(-in0.y) * depth);
  return c + studio(reflect(-v, n)) * (0.22 + 0.78 * f) + hot * smoothstep(0.75, 0.98, dot(in0, normalize(vec3(0.5, -0.6, -0.6)))) * 0.7 * occ;
}
vec3 material(int m, vec3 p, vec3 n, vec3 v, float occ, float shadow) {
  float grain = fbm3(p * 9.0);
  if (m == M_GOLD || m == M_STEEL || m == M_IRON || m == M_BRONZE) {
    vec3 b = vec3(noise3(p * 14.0), noise3(p * 14.0 + 7.0), noise3(p * 14.0 + 13.0)) - 0.5; n = normalize(n + b * (m == M_IRON ? 0.32 : 0.13));
    vec3 f0 = m == M_GOLD ? vec3(1.0, 0.6, 0.2) : m == M_STEEL ? vec3(0.66, 0.72, 0.8) : m == M_IRON ? vec3(0.2, 0.21, 0.26) : vec3(0.75, 0.38, 0.17);
    return metal(n, v, f0, occ) * (0.72 + 0.5 * grain);
  }
  if (m == M_BONE) return matte(n, v, vec3(0.62, 0.52, 0.38) * (0.55 + 0.75 * fbm3(p * vec3(12.0, 3.0, 12.0))), occ, shadow) + studio(reflect(-v, n)) * 0.07;
  if (m == M_LEATHER) return matte(n, v, vec3(0.26, 0.11, 0.05) * (0.45 + 1.1 * grain), occ, shadow) + studio(reflect(-v, n)) * 0.09 * grain;
  if (m == M_WOOD) return matte(n, v, mix(vec3(0.17, 0.07, 0.03), vec3(0.42, 0.21, 0.09), noise3(vec3(p.x * 14.0, p.y * 1.6, p.z * 14.0) + 2.0 * noise3(p * 3.0))), occ, shadow) + studio(reflect(-v, n)) * 0.07;
  if (m == M_CLOTH) return matte(n, v, (uMid * 0.32 + 0.02) * (0.6 + 0.5 * grain) * (0.85 + 0.15 * sin(p.y * 160.0) * sin(p.x * 160.0)), occ, shadow);
  if (m == M_STONE) return matte(n, v, vec3(0.16, 0.15, 0.17) * (0.5 + grain), occ, shadow);
  if (m == M_PAPER) return matte(n, v, vec3(0.72, 0.64, 0.5) * (0.75 + 0.4 * grain), occ, shadow);
  if (m == M_VOID) return studio(reflect(-v, n)) * (0.05 + 0.5 * pow(sat(1.0 - dot(n, v)), 4.0)) + uMid * pow(1.0 - abs(noise3(p * 5.0) * 2.0 - 1.0), 12.0) * 0.8;
  if (m == M_MAGMA) { float k = pow(1.0 - abs(fbm3(p * 2.6) * 2.0 - 0.96), 16.0); return matte(n, v, vec3(0.055, 0.04, 0.045) * (0.6 + grain), occ, shadow) + heatOf(k * 1.5, uMid, uHot) + uMid * exp(-abs(fbm3(p * 2.6) * 2.0 - 0.96) * 12.0) * 0.5; }
  if (m == M_CRYSTAL2) return jewel(p, n, v, uMid2, uHot2, occ);
  if (m == M_LIGHT) return uHot * 1.1 + uCore * pow(sat(dot(n, v)), 2.0) * 1.3;
  if (m == M_LIGHT2) return uHot2 * 1.1 + uCore * pow(sat(dot(n, v)), 2.0) * 1.3;
  return jewel(p, n, v, uMid, uHot, occ);
}
/** Draws the object over \`col\`; returns its coverage. */
float relic(inout vec3 col, vec2 p, float yaw, float pitch) {
  mat2 ry = rot(yaw), rx = rot(pitch);
  vec3 o = vec3(0.0, 0.0, 4.6), d = normalize(vec3(p * 0.98, -4.0));
  o.yz = rx * o.yz; d.yz = rx * d.yz; o.xz = ry * o.xz; d.xz = ry * d.xz;
  float t = 3.0, air = 0.0; bool hit = false;
  for (int i = 0; i < 170; i++) {
    float h = dist(o + d * t); air += min(h, 0.05) * exp(-gAir * 7.0);
    if (h < 0.0009) { hit = true; break; }
    t += h * 0.72; if (t > 6.6) break;
  }
  col += (uMid * 1.3 + uHot * 0.7) * air * 1.6;
  if (!hit) return 0.0;
  vec3 q = o + d * t; dist(q); int m = gMat; vec2 e = vec2(0.0012, -0.0012);
  vec3 n = normalize(e.xyy * dist(q + e.xyy) + e.yyx * dist(q + e.yyx) + e.yxy * dist(q + e.yxy) + e.xxx * dist(q + e.xxx));
  float occ = 0.0, w = 1.0; for (int i = 1; i <= 5; i++) { float h = 0.045 * float(i); occ += (h - dist(q + n * h)) * w; w *= 0.72; } occ = sat(1.0 - 2.4 * occ);
  // Shade in the viewer's frame, so the studio stays put while the object turns.
  vec3 L = normalize(vec3(-0.55, 0.7, 0.55)); L.yz = rx * L.yz; L.xz = ry * L.xz; float sh = 1.0, s = 0.03; for (int i = 0; i < 30; i++) { float h = dist(q + n * 0.004 + L * s); sh = min(sh, 9.0 * h / s); s += clamp(h, 0.02, 0.14); if (sh < 0.01 || s > 2.4) break; } sh = sat(sh);
  dist(q + n * 0.02); float lamp = exp(-gAir * 6.0);
  vec3 nv = n, vv = -d; nv.xz = nv.xz * ry; nv.yz = nv.yz * rx; vv.xz = vv.xz * ry; vv.yz = vv.yz * rx;
  col = material(m, q, nv, vv, occ, sh); if (m != M_LIGHT && m != M_LIGHT2) col += (uHot * 0.22 + uMid * 0.25) * lamp * lamp * occ;
  col += (uMid * 1.3 + uHot * 0.7) * air * 0.16; return 1.0;
}
`;
