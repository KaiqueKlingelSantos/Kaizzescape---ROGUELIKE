/**
 * Key art of every biome: a sky, silhouettes from far to near (`sil`) and the light between them (`air`). The painter
 * (`biomeArt.ts`) puts the biome's guardian (`figure`) between the far and the near layers. Offline only, like the
 * sigil paintings; `p` is centered, y up, half-height 1, x from -1.78 to 1.78. The left third stays calm: the UI's text
 * stands on it.
 */
export interface BiomeScene {
  biome: string;
  /** The guardian, painted in GLSL: `fig` is its signed distance, `figGlow` its own lights. */
  figure?: string;
  /** Linear-light colors: far air, near darkness, the light, a second light. */
  air: number[]; dark: number[]; light: number[]; light2: number[];
  /** Where the light stands. */
  from: [number, number];
  /** Layers in all, and how many of them stand in front of the guardian. */
  layers: number; front: number;
  glsl: string;
}

/** Shape helpers of the painted figures: a tapering limb and a soft union. */
const SHAPES = `float limb(vec2 p, vec2 a, vec2 b, float ra, float rb) { vec2 ab = b - a; float t = sat(dot(p - a, ab) / dot(ab, ab)); return length(p - a - ab * t) - mix(ra, rb, t); }
    float blend(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }`;

export const BIOME_SCENES: BiomeScene[] = [
  { biome: 'biome.forgotten_forest', figure: `
    // Thornveil: a stag skull under a crown of branches, a rib cage around a living heart, a mantle of roots.
    ${SHAPES}
    vec2 local(vec2 p) { vec2 q = (p - vec2(0.7, -0.1)) / 1.02; return q + 0.022 * (vec2(fbm(q * 5.0), fbm(q * 5.0 + 9.0)) - 0.5); }
    float fig(vec2 p) {
      vec2 q = local(p), a = vec2(abs(q.x), q.y); float side = step(0.0, q.x);
      float d = limb(q, vec2(0.0, 0.2), vec2(0.0, -0.4), 0.17, 0.1);
      d = blend(d, limb(a, vec2(0.05, 0.27), vec2(0.27, 0.22), 0.07, 0.075), 0.1);
      for (int i = 0; i < 5; i++) { float f = float(i), h = hash(vec2(f, side + 3.0)); vec2 s = vec2(0.2 + 0.035 * f, 0.27 - 0.02 * f), e = s + vec2(0.05 + 0.06 * h, 0.12 + 0.07 * h - 0.03 * f); d = blend(d, limb(a, s, e, 0.022, 0.001), 0.03); }
      vec2 el = vec2(0.41, -0.06 + 0.05 * side), wr = vec2(0.37 + 0.05 * side, -0.38 + 0.06 * side);
      d = blend(d, limb(a, vec2(0.28, 0.2), el, 0.055, 0.036), 0.05); d = blend(d, limb(a, el, wr, 0.036, 0.024), 0.03);
      for (int i = 0; i < 4; i++) { float f = float(i); vec2 k = wr + vec2(-0.055 + 0.04 * f, -0.1 - 0.02 * sin(f * 2.0)), t = k + vec2(-0.035 + 0.012 * f, -0.12); d = blend(d, min(limb(a, wr, k, 0.016, 0.009), limb(a, k, t, 0.009, 0.001)), 0.012); }
      for (int i = 0; i < 6; i++) { float f = float(i), h = hash(vec2(f, side + 8.0)); vec2 k = vec2(0.03 + 0.055 * f, -0.56 - 0.03 * h), e = vec2(0.05 + 0.13 * f + 0.05 * h, -0.86); d = blend(d, min(limb(a, vec2(0.02 + 0.012 * f, -0.24), k, 0.05, 0.034), limb(a, k, e, 0.034, 0.014)), 0.04); }
      float skull = blend(length((q - vec2(0.0, 0.445)) * vec2(1.0, 0.82)) - 0.068, limb(q, vec2(0.0, 0.42), vec2(0.0, 0.31), 0.045, 0.026), 0.04);
      d = blend(d, limb(q, vec2(0.0, 0.24), vec2(0.0, 0.38), 0.075, 0.035), 0.06); d = min(d, skull);
      d = min(d, limb(a, vec2(0.05, 0.47), vec2(0.13, 0.5), 0.017, 0.002));
      vec2 b0 = vec2(0.035, 0.5), b1 = vec2(0.13, 0.61), b2 = vec2(0.27, 0.7 + 0.02 * side), b3 = vec2(0.36 - 0.02 * side, 0.85), b4 = vec2(0.33, 1.0);
      float an = min(min(limb(a, b0, b1, 0.022, 0.019), limb(a, b1, b2, 0.019, 0.015)), min(limb(a, b2, b3, 0.015, 0.009), limb(a, b3, b4, 0.009, 0.001)));
      an = min(an, min(limb(a, b1, vec2(0.11, 0.75), 0.013, 0.002), limb(a, vec2(0.2, 0.655), vec2(0.21, 0.86), 0.013, 0.002)));
      an = min(an, min(limb(a, b2, vec2(0.44, 0.74), 0.012, 0.002), limb(a, b3, vec2(0.47, 0.95), 0.009, 0.001)));
      an = min(an, min(limb(a, vec2(0.21, 0.78), vec2(0.15, 0.87), 0.007, 0.001), limb(a, vec2(0.36, 0.72), vec2(0.43, 0.64), 0.008, 0.001)));
      for (int i = 0; i < 4; i++) { float f = float(i), h = hash(vec2(f, side + 14.0)); vec2 s = vec2(0.17 + 0.075 * f, 0.64 + 0.045 * f); an = min(an, limb(a, s, s - vec2(0.008 * sin(f * 3.0), 0.1 + 0.16 * h), 0.004, 0.0015)); }
      d = blend(d, an, 0.02);
      return d - 0.007 * (noise(q * vec2(46.0, 16.0)) - 0.5) - 0.005 * noise(q * 60.0);
    }
    vec3 figGlow(vec2 p) {
      vec2 q = local(p); vec2 h = q - vec2(0.0, 0.03); float cage = length(h * vec2(1.25, 0.72)) - 0.115;
      float rib = smoothstep(0.17, 0.3, abs(fract(h.y * 11.0 + 5.0 * h.x * h.x * 4.0) - 0.5)) * smoothstep(0.006, 0.016, abs(h.x + 0.006 * sin(h.y * 40.0)));
      vec3 c = uLight2 * exp(-length(h) * 15.0) * 0.7 * (0.35 + 0.65 * rib);
      float skull = blend(length((q - vec2(0.0, 0.445)) * vec2(1.0, 0.82)) - 0.062, limb(q, vec2(0.0, 0.42), vec2(0.0, 0.3), 0.043, 0.022), 0.04), sock = length((vec2(abs(q.x) - 0.031, q.y - 0.45)) * vec2(1.0, 1.4)) - 0.021;
      float nose = length((vec2(abs(q.x) - 0.009, q.y - 0.325)) * vec2(1.6, 0.8)) - 0.01;
      c += (uLight * 0.24 + uLight2 * 0.06) * smoothstep(0.004, -0.006, skull) * smoothstep(-0.004, 0.012, min(sock, nose)) * (0.35 + 0.9 * sat((q.y - 0.27) * 4.0)) * (0.6 + 0.6 * fbm(q * vec2(30.0, 14.0)));
      c += (uLight2 * 1.5 + vec3(0.6, 0.9, 0.2) * pow(ridge(h * 9.0), 2.0)) * rib * smoothstep(0.0, -0.05, cage) * (0.35 + exp(-length(h) * 9.0) * 2.4);
      vec2 e = vec2(abs(q.x) - 0.031, q.y - 0.452); e = rot(-0.5) * e; float eye = length(e * vec2(1.0, 2.3));
      return c + uLight2 * (smoothstep(0.018, 0.008, eye) * 3.4 + glow(eye, 0.007) * 0.5);
    }`,
    air: [0.05, 0.2, 0.17], dark: [0.002, 0.007, 0.007], light: [0.62, 1.15, 0.85], light2: [0.95, 0.75, 0.25], from: [0.7, 0.38], layers: 6, front: 2, glsl: `
    ${SHAPES}
    float trunk(vec2 p, float x, float w, float s, float open) {
      float bend = 0.16 * sin(p.y * 1.7 + s * 9.0) + 0.05 * sin(p.y * 6.0 + s * 20.0);
      float base = w * (1.0 + 1.6 * exp(-(p.y + 1.0) * 3.2) + 0.5 * exp((p.y - 0.8) * 2.5)), d = abs(p.x - x - bend) - base * (0.85 + 0.3 * noise(p * vec2(9.0, 3.0) + s));
      for (int i = 0; i < 4; i++) { float f = float(i), h = hash(vec2(s, f)), y0 = -0.1 + 0.3 * f, sg = h > 0.5 ? 1.0 : -1.0; vec2 a = vec2(x + 0.16 * sin(y0 * 1.7 + s * 9.0), y0), b = a + vec2(sg * (0.3 + 0.4 * h), 0.22 + 0.25 * h); vec2 c = b + vec2(sg * 0.18, 0.02 + 0.3 * h); if (abs(b.x - open) < 0.62 || abs(c.x - open) < 0.62) continue; vec2 o = p + 0.05 * (vec2(fbm(p * 4.0 + s), fbm(p * 4.0 + s + 7.0)) - 0.5), t = mix(a, b, 0.6); d = min(d, min(min(limb(o, a, b, w * 0.36, w * 0.13), limb(o, b, c, w * 0.13, 0.001)), limb(o, t, t + vec2(sg * 0.05, 0.2), w * 0.12, 0.001))); }
      return d;
    }
    float sil(vec2 p, int k) {
      float f = float(k), fr = 1.15 + 1.6 / (1.0 + f), d = 9.0, w = 0.03 + 0.024 * f; vec2 q = p + vec2(f * 3.17, 0.0);
      float c = floor(q.x * fr); for (int i = -1; i <= 1; i++) { float id = c + float(i), h = hash(vec2(id, f + 1.0)); float x = (id + 0.5 + (h - 0.5) * 0.7) / fr; if (k >= 3 && abs(x - f * 3.17 - 0.62) < 0.62) continue; d = min(d, trunk(q, x, w * (0.7 + 0.6 * h), h * 7.0 + f, k >= 2 ? 0.7 + f * 3.17 : 99.0)); }
      float ground = p.y + 0.82 - 0.05 * f * 0.0 - 0.16 * fbm(vec2(q.x * 1.5, f)) + 0.055 * f - 0.05 * smoothstep(0.0, 0.05, abs(fract(q.x * 14.0 + 3.0 * noise(q * 7.0)) - 0.5)) * noise(q * 13.0);
      float canopy = 0.98 - 0.5 * fbm(vec2(q.x * 1.4, f + 3.0)) - 0.12 * noise(q * 9.0) - 0.08 * noise(q * 23.0) + 0.1 * f * 0.0 - p.y;
      return min(d, min(ground, canopy * 0.7 + (k >= 3 ? 0.12 * smoothstep(1.0, 0.3, abs(p.x - 0.62)) : 0.0)));
    }
    vec3 sky(vec2 p) { float d = length(p - uFrom); float cloud = warp(p * 1.1 + 2.0, 1.8); return uAir * (0.5 + 1.1 * cloud) + uLight * smoothstep(0.34, 0.325, d) * (0.55 + 0.5 * fbm(p * 4.0)) + uLight * exp(-d * 2.6) * 0.5; }
    vec3 air(vec2 p) { vec3 c = vec3(0.0); for (int i = 0; i < 46; i++) { vec2 h = hash2(vec2(float(i), 3.0)); vec2 q = vec2(h.x * 3.5 - 1.75, h.y * 1.5 - 0.95); c += mix(uLight2, uLight, step(0.7, h.y)) * glow(length(p - q), 0.0035 + 0.005 * hash(h)) * 0.5; } return c; }` },
  { biome: 'biome.abyssal_catacombs', figure: `
    // Morvane, the Drowned Bellringer: a hooded giant bent under a yoke, a cracked bell in her hands, weeds everywhere.
    ${SHAPES}
    vec2 local(vec2 p) { vec2 q = (p - vec2(0.62, -0.02)) / 1.06; return q + 0.018 * (vec2(fbm(q * 5.0), fbm(q * 5.0 + 9.0)) - 0.5); }
    float bell(vec2 q, float s) { q /= s; float y = q.y, w = 0.36 + 0.16 * smoothstep(0.35, -0.35, y) + 0.24 * pow(sat(-y - 0.02) / 0.48, 2.6); float d = max(abs(q.x) - w * sqrt(sat((0.52 - y) / 0.22)), max(-y - 0.5, y - 0.52)); return min(d * 0.8, abs(length(q - vec2(0.0, 0.58)) - 0.09) - 0.03) * s; }
    float yokeY(float x) { return 0.45 - 0.09 * x * x + 0.03 * x; }
    float fig(vec2 p) {
      vec2 q = local(p), a = vec2(abs(q.x), q.y); float side = step(0.0, q.x);
      float d = blend(limb(q, vec2(0.0, 0.25), vec2(0.0, -0.45), 0.17, 0.25), limb(q, vec2(0.0, -0.45), vec2(0.0, -0.95), 0.25, 0.4), 0.1);
      d = blend(d, limb(a, vec2(0.0, 0.32), vec2(0.27, 0.24), 0.13, 0.1), 0.12);
      vec2 el = vec2(0.45, -0.02 + 0.03 * side), wr = vec2(0.235, -0.2);
      d = blend(d, limb(a, vec2(0.3, 0.22), el, 0.085, 0.055), 0.06); d = blend(d, limb(a, el, wr, 0.055, 0.032), 0.03);
      float hood = blend(length((q - vec2(0.0, 0.54)) * vec2(1.0, 0.8)) - 0.092, limb(q, vec2(0.0, 0.6), vec2(0.03, 0.72), 0.05, 0.004), 0.06); d = blend(d, blend(hood, limb(a, vec2(0.03, 0.5), vec2(0.13, 0.36), 0.08, 0.05), 0.05), 0.03);
      d = min(d, max(abs(q.y - yokeY(q.x)) - 0.027 - 0.008 * noise(vec2(q.x * 20.0, 1.0)), abs(q.x) - 0.74));
      for (int i = 0; i < 2; i++) { float x = 0.52 + 0.17 * float(i), len = 0.16 + 0.12 * hash(vec2(float(i), side + 5.0)), top = yokeY(x * (side * 2.0 - 1.0)); vec2 c = q - vec2(x * (side * 2.0 - 1.0), top); d = min(d, max(abs(c.x) - 0.004 - 0.005 * step(0.5, fract(c.y * 24.0)), max(c.y, -c.y - len))); d = min(d, bell(c + vec2(0.0, len + 0.05), 0.085)); }
      for (int i = 0; i < 12; i++) { float f = float(i), h = hash(vec2(f, side + 14.0)), x = 0.04 + 0.058 * f; float top = i % 2 == 0 ? yokeY(x) : mix(0.24, -0.04, sat((x - 0.2) * 3.0)); if (i % 2 == 1 && x > 0.5) continue; vec2 s = vec2(x, top); d = min(d, limb(a + vec2(0.008 * sin(q.y * 24.0 + f), 0.0), s, s - vec2(0.0, 0.1 + 0.2 * h), 0.009, 0.001)); }
      return d - 0.008 * (noise(q * vec2(40.0, 12.0)) - 0.5) - 0.004 * noise(q * 60.0);
    }
    vec3 figGlow(vec2 p) {
      vec2 q = local(p), b = q - vec2(0.0, -0.2); float bd = bell(b, 0.42); vec3 c = vec3(0.0);
      float in0 = smoothstep(0.004, -0.004, bd), u = b.x / 0.24, band = smoothstep(0.012, 0.004, abs(b.y + 0.12)) + smoothstep(0.01, 0.003, abs(b.y - 0.07)) + smoothstep(0.02, 0.008, abs(b.y + 0.195));
      float sheen = pow(sat(1.0 - abs(u + 0.55) * 2.2), 2.0) + 0.6 * pow(sat(1.0 - abs(u - 0.75) * 4.0), 2.0);
      c += in0 * (uLight2 * vec3(0.5, 0.55, 0.6) * (0.05 + 0.5 * sheen + 0.12 * band) * (0.45 + 0.8 * fbm(b * vec2(16.0, 22.0))) + uLight * 0.35 * exp(bd * 90.0));
      float cx = b.x - 0.045 - 0.05 * (abs(fract(b.y * 9.0) - 0.5) - 0.25) - 0.12 * b.y - 0.02 * noise(vec2(b.y * 40.0, 2.0)), cw = 0.011 * sat((0.1 - b.y) * 5.0);
      float crack = abs(cx) - cw; c += in0 * smoothstep(0.13, 0.04, b.y) * (uLight * (smoothstep(0.003, -0.003, crack) * 3.0 + exp(-max(crack, 0.0) * 30.0) * 0.55));
      c += uLight * exp(-length(b + vec2(0.0, 0.24)) * 9.0) * 0.5 * (1.0 - in0);
      vec2 f = (q - vec2(0.0, 0.52)) * vec2(1.0, 0.85); float face = length(f) - 0.056; c += uLight * 0.1 * smoothstep(0.012, 0.0, abs(face)) * sat(0.6 + f.y * 8.0);
      float eye = length(vec2(abs(q.x) - 0.024, q.y - 0.52) * vec2(1.0, 1.5)); return c + uLight * (smoothstep(0.012, 0.006, eye) * 3.0 + glow(eye, 0.006) * 0.5);
    }`,
    air: [0.03, 0.12, 0.15], dark: [0.004, 0.005, 0.009], light: [0.35, 0.95, 1.05], light2: [1.3, 0.62, 0.18], from: [0.62, 0.1], layers: 5, front: 1, glsl: `
    float sil(vec2 p, int k) {
      float f = float(k), z = 0.42 + 0.3 * f * (1.0 + 0.16 * f); vec2 q = (p - vec2(0.62, -0.1)) / z; float wob = 0.05 * (fbm(q * 5.0 + f) - 0.5) + 0.02 * noise(q * 18.0);
      float hw = 0.62, side = abs(q.x) - hw, arch = q.y < 0.35 ? side : length(vec2(q.x, (q.y - 0.35) * 0.72)) - hw; float d = -(arch + wob);
      float ax = abs(q.x) - 1.55; float a2 = q.y < 0.3 ? abs(ax) - 0.42 : length(vec2(ax, (q.y - 0.3) * 0.8)) - 0.42; d = max(d, -(a2 + wob));
      float drip = q.y - (0.98 - 0.42 * pow(noise(vec2(q.x * 7.0, f * 3.0)), 3.0) - 0.1 * noise(vec2(q.x * 26.0, f))); d = min(d, -drip * 0.6);
      float skulls = 9.0; vec2 g = vec2(q.x * 8.0 + f * 3.0, 0.0); float id = floor(g.x); for (int i = -1; i <= 1; i++) { float h = hash(vec2(id + float(i), f)); vec2 c = vec2((id + float(i) + 0.5) / 8.0 - f * 0.375, -0.74 + 0.1 * h); skulls = min(skulls, length((q - c) * vec2(1.0, 0.9)) - 0.055 - 0.03 * h); }
      return min(min(d, skulls), q.y + 0.76 - 0.08 * fbm(q * 3.0 + f)) * z;
    }
    vec3 sky(vec2 p) { vec2 q = p - uFrom; float d = length(q * vec2(1.0, 0.8)); float a = atan(q.y, q.x); return uAir * 0.6 + uLight * exp(-d * 2.6) * (0.6 + 0.8 * pow(fbm(vec2(a * 4.0, 1.0)), 2.0)) + uLight * pow(warp(p * 2.0, 2.0), 3.0) * 0.5; }
    vec3 air(vec2 p) { vec3 c = vec3(0.0); for (int i = 0; i < 26; i++) { vec2 h = hash2(vec2(float(i), 9.0)); float x = h.x * 3.5 - 1.75, y = -0.98 + 0.42 * h.y * smoothstep(0.2, 1.0, abs(x - 0.62)); float s = 0.5 + 0.6 * hash(h); vec2 q = (p - vec2(x, y)) / s; float wax = max(abs(q.x) - 0.022 - 0.008 * noise(vec2(q.y * 20.0, h.x * 9.0)), q.y); c += vec3(0.42, 0.3, 0.19) * smoothstep(0.004, -0.004, wax) * (0.25 + 0.9 * sat(1.0 + q.y * 7.0)); vec2 fl = (q - vec2(0.0, 0.035)) * vec2(2.4, 1.0); c += uLight2 * (smoothstep(0.036, 0.0, length(fl)) * 2.0 + glow(length(fl), 0.012) * 0.7); } return c; }` },
  { biome: 'biome.crimson_citadel', figure: `
    // Lady Hemora, the Crimson Chatelaine: a fan collar, a crown of thorns, a gown that pours like blood.
    ${SHAPES}
    vec2 local(vec2 p) { vec2 q = (p - vec2(0.62, -0.02)) / 1.0; return q + 0.012 * (vec2(fbm(q * 5.0), fbm(q * 5.0 + 9.0)) - 0.5); }
    float gownW(float y) { float t = sat((0.1 - y) / 1.05); return 0.055 + 0.17 * pow(t, 0.7) + 0.42 * pow(t, 2.6); }
    float fig(vec2 p) {
      vec2 q = local(p), a = vec2(abs(q.x), q.y); float side = step(0.0, q.x);
      float d = blend(limb(q, vec2(0.0, 0.28), vec2(0.0, 0.08), 0.082, 0.05), limb(a, vec2(0.0, 0.3), vec2(0.13, 0.285), 0.045, 0.036), 0.05);
      d = blend(d, max((a.x - gownW(q.y) - 0.012 * sin(q.x * 60.0) * sat(-q.y)) * 0.72, q.y - 0.1), 0.04);
      d = blend(d, limb(q, vec2(0.0, 0.32), vec2(0.0, 0.43), 0.03, 0.022), 0.03); d = blend(d, length((q - vec2(0.0, 0.485)) * vec2(1.0, 0.74)) - 0.05, 0.02);
      vec2 f = q - vec2(0.0, 0.29); float an = atan(abs(f.x), f.y), r = length(f), lobe = abs(sin(an * 6.0 + 0.4)); d = min(d, max((r - 0.2 - 0.085 * lobe * lobe) * 0.6, max((an - 1.28) * r, max(0.06 - r, 0.32 * exp(-an * 9.0) - an * 0.0 - 0.1))));
      for (int i = 0; i < 4; i++) { float t = 0.13 + 0.36 * float(i); vec2 u = vec2(sin(t), cos(t)); d = min(d, limb(a, vec2(0.0, 0.29) + u * 0.1, vec2(0.0, 0.29) + u * (0.36 - 0.02 * float(i)), 0.007, 0.001)); }
      for (int i = 0; i < 3; i++) { float x = 0.021 * float(i); d = min(d, limb(a, vec2(x, 0.535), vec2(x * 1.9, 0.67 - 0.024 * float(i)), 0.01, 0.0008)); }
      vec2 el = vec2(0.3, 0.1 + 0.03 * side), wr = vec2(0.43, 0.29 + 0.05 * side);
      d = blend(d, limb(a, vec2(0.15, 0.275), el, 0.034, 0.024), 0.03); d = blend(d, limb(a, el, wr, 0.024, 0.012), 0.02);
      d = blend(d, min(limb(a, el, el + vec2(0.03, -0.3), 0.04, 0.001), limb(a, mix(el, wr, 0.35), mix(el, wr, 0.35) + vec2(0.05, -0.24), 0.026, 0.001)), 0.03);
      for (int i = 0; i < 4; i++) { float t = -0.35 + 0.33 * float(i); vec2 k = wr + 0.05 * vec2(sin(t), cos(t)); d = blend(d, min(limb(a, wr, k, 0.009, 0.006), limb(a, k, k + 0.055 * vec2(sin(t + 0.4), cos(t + 0.4)), 0.006, 0.0008)), 0.008); }
      return d - 0.003 * noise(q * 50.0);
    }
    vec3 figGlow(vec2 p) {
      vec2 q = local(p); float w = gownW(q.y), u = q.x / w, t = sat((0.1 - q.y) / 1.05), in0 = smoothstep(0.1, 0.02, q.y) * smoothstep(1.02, 0.96, abs(u));
      float fold = pow(0.5 + 0.5 * sin(u * 15.0 + 1.6 * fbm(vec2(u * 3.0, q.y * 4.0))), 4.0); vec3 c = uLight * vec3(0.6, 0.35, 0.5) * in0 * fold * (0.08 + 0.3 * t);
      float hem = abs(fract((q.y + 0.03 * cos(u * 15.0)) * 5.0) - 0.5); c += uLight2 * in0 * smoothstep(0.03, 0.008, hem) * 0.16 * t * (0.3 + fold);
      vec2 g = q - vec2(0.0, 0.225); float gem = max(abs(g.x) * 1.5 + abs(g.y) - 0.036, 0.0); c += uLight * vec3(1.5, 1.2, 1.6) * (smoothstep(0.004, 0.0, gem) * 2.2 + exp(-length(g) * 26.0) * 0.7);
      vec2 f = q - vec2(0.0, 0.29); float an = atan(abs(f.x), f.y), r = length(f); c += uLight * 0.45 * smoothstep(0.13, 0.27, r) * step(0.02, f.y) * step(abs(q.y - 0.42), 0.35) * step(0.075, abs(q.x) + step(0.3, r)) * pow(abs(cos(an * 14.0)), 6.0) * step(an, 1.3);
      float face = length((q - vec2(0.0, 0.485)) * vec2(1.0, 0.74)) - 0.05; c = mix(c, uDark, smoothstep(0.004, -0.002, face)); c += uLight * vec3(0.9, 0.8, 0.9) * smoothstep(-0.02, 0.0, face) * smoothstep(0.004, 0.0, face) * 0.55; c += uLight2 * smoothstep(0.535, 0.55, q.y) * smoothstep(0.09, 0.05, abs(q.x)) * smoothstep(0.05, 0.02, abs(fract(abs(q.x) * 24.0) - 0.5) * 0.12) * 0.8; vec2 e = rot(0.35) * vec2(abs(q.x) - 0.02, q.y - 0.492); float eye = length(e * vec2(1.0, 2.6));
      return c + uLight * vec3(1.6, 2.4, 2.2) * (smoothstep(0.011, 0.006, eye) * 2.2 + glow(eye, 0.004) * 0.4);
    }`,
    air: [0.13, 0.012, 0.03], dark: [0.008, 0.002, 0.004], light: [1.25, 0.2, 0.12], light2: [1.3, 0.75, 0.3], from: [0.62, 0.32], layers: 6, front: 1, glsl: `
    float spire(vec2 q, float w, float h) { float body = max(abs(q.x) - w, q.y - h); float roof = max(abs(q.x) - (w * 1.25) * sat(1.0 - (q.y - h) / (w * 6.0)), h - q.y); float cren = max(abs(q.x) - w * 1.35, abs(q.y - h) - w * 0.3); return min(min(body, roof), cren); }
    float sil(vec2 p, int k) {
      float f = float(k), d = 9.0;
      if (k < 5) { float fr = 4.4 - 0.62 * f; float x = p.x + f * 1.31, c = floor(x * fr); for (int i = -1; i <= 1; i++) { float id = c + float(i), h = hash(vec2(id, f + 4.0)); vec2 q = vec2(x - (id + 0.5 + 0.3 * (h - 0.5)) / fr, p.y); float cx = (id + 0.5) / fr - f * 1.31, open = smoothstep(0.75, 0.0, abs(cx - 0.62)); d = min(d, spire(q, (0.16 + 0.16 * h) / fr, -0.55 + 0.72 * h + 0.42 * abs(cx - 0.62) * 0.8 - 0.55 * open * step(2.5, f) + 0.06 * f)); } return min(d, p.y + 0.72 - 0.03 * f); }
      vec2 q = vec2(abs(p.x - 0.62), p.y); float gate = q.y < 0.1 ? q.x - 1.04 : max(length(vec2(q.x + 0.6, q.y - 0.1)) - 1.64, 0.0) + (length(vec2(q.x + 0.6, q.y - 0.1)) - 1.64) * step(length(vec2(q.x + 0.6, q.y - 0.1)), 1.64); float rib = 0.03 * step(0.5, fract(q.y * 7.0)); return min(-(gate + rib), p.y + 0.88 - 0.03 * step(0.5, fract(p.x * 2.2)));
    }
    vec3 sky(vec2 p) { vec2 q = p - uFrom; float d = length(q), a = atan(q.y, q.x); float cloud = pow(ridge(p * vec2(0.8, 1.8) + warp(p, 1.5)), 2.0); vec3 c = uAir * (0.35 + 1.3 * cloud) + uLight * exp(-abs(d - 0.44) * 5.0) * 0.55; c += (uLight * 1.2 + uLight2) * glow(d - 0.44, 0.012) + uLight * pow(fbm(vec2(a * 5.0, 2.0)), 3.0) * smoothstep(0.44, 0.5, d) * exp(-(d - 0.44) * 2.0) * 4.0; return mix(c, uLight * (0.32 + 0.75 * fbm(q * 5.0 + 2.0)) + uLight2 * 0.3 * smoothstep(0.3, 0.44, d), smoothstep(0.44, 0.425, d)); }
    vec3 air(vec2 p) { vec3 c = vec3(0.0); for (int i = 0; i < 40; i++) { vec2 h = hash2(vec2(float(i), 5.0)); vec2 q = p - vec2(h.x * 3.6 - 1.8, h.y * 2.0 - 1.0); q = rot(0.7 + h.y) * q; c += uLight * glow(length(q * vec2(0.35, 1.0)), 0.0028) * 0.9; } float x = abs(p.x - 0.62); for (int i = 0; i < 2; i++) { vec2 t = vec2(1.0 - 0.0 * float(i), -0.2 - 0.0); vec2 q = vec2(x, p.y) - t; c += uLight2 * glow(length(q * vec2(1.6, 0.8)), 0.022) * 0.4; } return c; }` },
  { biome: 'biome.arcane_ruins', figure: `
    // The Archivist of a Thousand Hands: a hooded reader under a wheel of arms, a burning book open before the chest.
    ${SHAPES}
    vec2 local(vec2 p) { vec2 q = (p - vec2(0.62, -0.04)) / 1.0; return q + 0.012 * (vec2(fbm(q * 5.0), fbm(q * 5.0 + 9.0)) - 0.5); }
    float hand(vec2 q, float k) { float d = length((q - vec2(0.0, 0.028)) * vec2(1.15, 0.9)) - 0.023; for (int i = 0; i < 4; i++) { float t = (float(i) - 1.5) * 0.24 * k; vec2 u = vec2(sin(t), cos(t)); d = min(d, limb(q, vec2(0.0, 0.035) + u * 0.012, vec2(0.0, 0.035) + u * (0.085 - 0.008 * abs(float(i) - 1.3)), 0.0068, 0.004)); } return min(d, limb(q, vec2(0.012, 0.02), vec2(0.05, 0.05), 0.008, 0.004)); }
    float fig(vec2 p) {
      vec2 q = local(p), a = vec2(abs(q.x), q.y); float t = sat((0.3 - q.y) / 1.15);
      float d = max((a.x - 0.12 - 0.14 * t - 0.3 * t * t - 0.01 * sin(q.x * 50.0) * t) * 0.8, q.y - 0.24); d = blend(d, limb(a, vec2(0.0, 0.25), vec2(0.17, 0.2), 0.07, 0.055), 0.08);
      d = blend(d, limb(q, vec2(0.0, 0.3), vec2(0.0, 0.42), 0.085, 0.08), 0.05); d = blend(d, limb(q, vec2(0.0, 0.44), vec2(0.035, 0.62), 0.07, 0.003), 0.06);
      vec2 c = q - vec2(0.0, 0.16); for (int ring = 0; ring < 2; ring++) { float n = ring == 0 ? 0.36 : 0.36, off = ring == 0 ? 0.0 : 0.18, ang = atan(c.x, c.y), id = floor((ang + off) / n + 0.5), b = id * n - off; if (abs(b) > 2.05) continue; float R = (ring == 0 ? 0.52 : 0.38) + 0.035 * sin(id * 5.0); vec2 u = rot(b) * c; u = vec2(dot(c, vec2(cos(b), -sin(b))), dot(c, vec2(sin(b), cos(b)))); float bend = 0.03 * sin(id * 3.0 + float(ring)); d = blend(d, min(limb(u, vec2(0.0, 0.1), vec2(bend, R * 0.62), 0.024, 0.017), limb(u, vec2(bend, R * 0.62), vec2(0.0, R), 0.017, 0.01)), 0.012); d = blend(d, hand(vec2(u.x * (hash(vec2(id, 1.0)) > 0.5 ? 1.0 : -1.0), u.y - R), 1.0), 0.01); }
      d = blend(d, limb(a, vec2(0.2, 0.19), vec2(0.27, -0.06), 0.055, 0.045), 0.04); d = blend(d, limb(a, vec2(0.27, -0.06), vec2(0.15, -0.1), 0.05, 0.02), 0.03);
      vec2 bk = vec2(a.x, q.y + 0.045 - 0.16 * a.x + 0.35 * a.x * a.x); d = min(d, max(a.x - 0.19, abs(bk.y) - 0.045));
      return d - 0.004 * noise(q * vec2(50.0, 20.0));
    }
    vec3 figGlow(vec2 p) {
      vec2 q = local(p), a = vec2(abs(q.x), q.y); float y = q.y + 0.045 - 0.16 * a.x + 0.35 * a.x * a.x; float page = smoothstep(0.003, -0.003, max(a.x - 0.18, abs(y) - 0.036)) * smoothstep(0.002, 0.008, a.x);
      vec3 c = uLight * page * (1.2 - 2.4 * a.x) * (0.55 + 0.45 * smoothstep(0.2, 0.32, abs(fract(y * 95.0) - 0.5)) + 0.4 * step(0.15, a.x)); c += uLight * exp(-length((q - vec2(0.0, 0.0)) * vec2(1.0, 1.5)) * 8.0) * 0.4 * (1.0 - page);
      float t = sat((0.3 - q.y) / 1.15), w = 0.12 + 0.14 * t + 0.3 * t * t, u = q.x / w; c += (uLight * 0.35 + uAir * 0.3) * smoothstep(-0.12, -0.2, q.y) * (smoothstep(0.03, 0.012, abs(abs(u) - 0.18)) + 0.5 * pow(0.5 + 0.5 * sin(u * 17.0), 6.0) * 0.5) * 0.7; c += uLight * smoothstep(-0.14, -0.2, q.y) * smoothstep(0.15, 0.14, abs(u)) * step(0.62, noise(vec2(floor(u * 24.0), floor(q.y * 34.0)))) * 0.28;
      vec2 f = (q - vec2(0.0, 0.395)) * vec2(1.0, 0.76); float face = length(f) - 0.05; c = mix(c, vec3(0.0), smoothstep(0.004, -0.002, face)); c += uLight * 0.35 * smoothstep(0.006, 0.0, abs(face));
      for (int i = 0; i < 3; i++) { vec2 e = q - vec2(0.0, 0.43 - 0.03 * float(i)); e.x = i == 1 ? abs(e.x) - 0.021 : e.x; float eye = length(e * vec2(1.0, 1.9)); c += uLight2 * vec3(1.6, 1.3, 1.1) * (smoothstep(0.0095, 0.005, eye) * 2.0 + glow(eye, 0.003) * 0.4); } return c;
    }`,
    air: [0.09, 0.12, 0.32], dark: [0.006, 0.005, 0.012], light: [1.25, 0.85, 0.42], light2: [0.35, 0.6, 1.4], from: [0.62, 0.22], layers: 5, front: 1, glsl: `
    float column(vec2 q, float w, float h) { float fl = 0.06 * w * sin(q.x / w * 16.0); float cap = min(max(abs(q.x) - w * 1.45, abs(q.y - h) - w * 0.32), max(abs(q.x) - w * 1.5, abs(q.y + 0.78) - w * 0.4)); return min(max(abs(q.x) - w * (1.0 - 0.1 * q.y) - fl * 0.3, q.y - h), cap); }
    float sil(vec2 p, int k) {
      float f = float(k), d = 9.0, fr = 2.9 - 0.5 * f, x = p.x + f * 0.83 + 0.1, c = floor(x * fr);
      for (int i = -1; i <= 1; i++) { float id = c + float(i), h = hash(vec2(id, f + 8.0)), cx = (id + 0.5) / fr - f * 0.83 - 0.1; if (k >= 2 && abs(cx - 0.62) < 0.55 + 0.12 * f) continue; float top = h < 0.45 ? -0.3 + 1.1 * h : 0.62 + 0.09 * f; vec2 q = vec2(p.x - cx, p.y); float col0 = column(q, 0.15 / fr + 0.02, top); if (h < 0.45) col0 = max(col0, q.y - top + 0.12 * fbm(q * 14.0 + h) - 0.02); d = min(d, col0); }
      float beam = max(abs(p.y - 0.72 - 0.09 * f) - 0.055, 0.55 + 0.3 * f - abs(p.x - 0.62) + 0.2 * fbm(p * 5.0 + f)); d = min(d, beam);
      for (int i = 0; i < 5; i++) { vec2 h = hash2(vec2(float(i), f + 20.0)); vec2 q = rot(h.x * 3.0) * (p - vec2(h.x * 3.4 - 1.7, -0.1 + 0.95 * h.y)); float s = 0.03 + 0.012 * f; if (length(p - vec2(0.62, 0.0)) > 0.85) d = min(d, max(abs(q.x) - s * 1.5, abs(q.y - 0.25 * abs(q.x)) - s * 0.28)); }
      return min(d, p.y + 0.8 - 0.1 * step(0.5, noise(vec2(floor(p.x * 5.0 + f * 7.0), f))) * 0.6 - 0.02 * f);
    }
    vec3 sky(vec2 p) { vec2 q = p - uFrom; float d = length(q); vec3 c = uAir * (0.4 + 1.2 * warp(p * 1.0 + 6.0, 2.0)) + uLight * exp(-d * 2.4) * 0.7 + uLight * pow(warp(p * 1.4 + 1.0, 2.0), 4.0) * 1.2; for (int i = 0; i < 4; i++) { vec2 e = rot(float(i) * 0.75 + 0.2) * q * vec2(1.0, 1.0 + 0.9 * float(i)); c += uLight * (glow(length(e) - 0.78 + 0.05 * float(i), 0.0075) + 0.5 * glow(length(e) - 0.74 + 0.05 * float(i), 0.003)); } c += uLight * runes(q, 0.98, 26.0, 4.0) * 0.45; return c + sparks(p, 3.0, 0.7) * 0.4; }
    vec3 air(vec2 p) { vec3 c = vec3(0.0); for (int i = 0; i < 30; i++) { vec2 h = hash2(vec2(float(i), 11.0)); vec2 q = rot(h.y * 6.0) * (p - vec2(h.x * 3.6 - 1.8, h.y * 1.8 - 0.9)); float s = 0.012 + 0.018 * hash(h); c += mix(uLight, uLight2, step(0.6, h.x)) * (smoothstep(0.003, -0.003, max(abs(q.x) - s, abs(q.y + 0.4 * q.x * q.x / s) - s * 0.65)) * 0.55 + glow(length(q), 0.002)); } return c; }` },
  { biome: 'biome.void_dimension', figure: `
    // The Unraveler: a hollow-faced seamstress, needles for fingers, a wheel of needles, a body coming apart in ribbons.
    ${SHAPES}
    vec2 local(vec2 p) { vec2 q = (p - vec2(0.62, 0.0)) / 1.0; return q + 0.012 * (vec2(fbm(q * 5.0), fbm(q * 5.0 + 9.0)) - 0.5); }
    float fig(vec2 p) {
      vec2 q = local(p), a = vec2(abs(q.x), q.y); float side = step(0.0, q.x);
      float d = blend(limb(q, vec2(0.0, 0.26), vec2(0.0, -0.08), 0.085, 0.045), limb(a, vec2(0.0, 0.27), vec2(0.15, 0.27), 0.045, 0.035), 0.06);
      d = blend(d, limb(q, vec2(0.0, 0.3), vec2(0.0, 0.42), 0.034, 0.03), 0.04); float hood = blend(length((q - vec2(0.0, 0.48)) * vec2(1.0, 0.78)) - 0.078, limb(q, vec2(0.0, 0.52), vec2(0.0, 0.66), 0.05, 0.002), 0.05); d = blend(d, hood, 0.03);
      for (int i = 0; i < 9; i++) { float f = float(i), h = hash(vec2(f, 3.0)), x0 = (f - 4.0) * 0.012, sp = (f - 4.0) * 0.085; float t = sat((0.0 - q.y) / (0.62 + 0.3 * h)); float cx = x0 + sp * pow(t, 1.3) + 0.05 * t * sin(q.y * (9.0 + 4.0 * h) + f * 2.0), w = mix(0.04, 0.001, t) * (0.75 + 0.35 * sin(q.y * 14.0 + f)); d = blend(d, max((abs(q.x - cx) - w) * 0.75, max(q.y, -q.y - 0.62 - 0.3 * h)), 0.018); }
      vec2 el = vec2(0.36, 0.38 + 0.05 * side), wr = vec2(0.5, 0.14 + 0.1 * side); d = blend(d, limb(a, vec2(0.16, 0.265), el, 0.032, 0.018), 0.03); d = blend(d, limb(a, el, wr, 0.018, 0.012), 0.015);
      for (int i = 0; i < 4; i++) { float t = -0.42 + 0.27 * float(i); d = blend(d, limb(a, wr, wr + (0.2 - 0.03 * abs(float(i) - 1.5)) * vec2(sin(t), -cos(t)), 0.009, 0.0008), 0.01); }
      for (int i = 0; i < 4; i++) { float x = 0.18 + 0.05 * float(i); vec2 s = vec2(x, mix(0.27, el.y, (x - 0.16) / 0.2)); d = blend(d, limb(a + vec2(0.012 * sin(q.y * 20.0 + float(i)), 0.0), s, s - vec2(0.0, 0.14 + 0.1 * hash(vec2(float(i), side))), 0.012, 0.001), 0.012); }
      vec2 c = q - vec2(0.0, 0.48); float r = length(c), ang = atan(c.x, c.y), n = TAU / 14.0, b = floor(ang / n + 0.5) * n; d = min(d, abs(r - 0.27) - 0.007); d = min(d, abs(r - 0.235) - 0.0025); vec2 u = vec2(dot(c, vec2(cos(b), -sin(b))), dot(c, vec2(sin(b), cos(b)))); d = min(d, limb(u, vec2(0.0, 0.21), vec2(0.0, 0.37 + 0.05 * cos(b * 7.0)), 0.006, 0.0008));
      return d - 0.003 * noise(q * 50.0);
    }
    vec3 figGlow(vec2 p) {
      vec2 q = local(p); vec2 f = (q - vec2(0.0, 0.475)) * vec2(1.0, 0.72); float face = length(f) - 0.048; vec3 c = uLight * 0.7 * smoothstep(0.007, 0.0, abs(face)); float slit = length((q - vec2(0.0, 0.475)) * vec2(1.0, 0.13)); c += vec3(1.3, 1.1, 1.5) * (smoothstep(0.0075, 0.003, slit) * 2.6 + glow(slit, 0.003) * 0.5);
      float seam = smoothstep(0.0035, 0.001, abs(q.x + 0.004 * sin(q.y * 50.0))) + smoothstep(0.022, 0.016, abs(q.x)) * smoothstep(0.1, 0.03, abs(fract(q.y * 26.0) - 0.5)); c += uLight2 * seam * smoothstep(0.31, 0.27, q.y) * smoothstep(-0.12, 0.0, q.y) * 1.5;
      float ca = length(q - vec2(0.0, 0.16)); c += uLight * exp(-ca * 14.0) * 0.55; float t = sat(-q.y / 0.8); c += mix(uLight, uLight2, step(0.5, noise(vec2(q.x * 14.0, 2.0)))) * t * pow(ridge(vec2(q.x * 30.0, q.y * 5.0)), 4.0) * 0.55; vec2 w = q - vec2(0.0, 0.48); c += uLight * 0.5 * smoothstep(0.004, 0.001, abs(length(w) - 0.27)); return c;
    }`,
    air: [0.07, 0.03, 0.24], dark: [0.004, 0.002, 0.012], light: [0.85, 0.4, 1.4], light2: [0.25, 0.95, 1.2], from: [0.62, 0.25], layers: 5, front: 1, glsl: `
    float island(vec2 q, float w, float s) { float top = q.y - 0.05 * fbm(vec2(q.x * 6.0, s)) * w * 3.0, u = q.x / w; float depth = w * 0.95 * (1.0 - u * u) * (0.45 + 1.1 * fbm(vec2(q.x * 7.0 / (w * 3.0), s + 2.0))); float d = max(top, -q.y - depth); d = max(d, abs(q.x) - w); float cr = 9.0; for (int i = 0; i < 4; i++) { float h = hash(vec2(s, float(i))); vec2 c = q - vec2((h - 0.5) * 1.5 * w, 0.0); cr = min(cr, max(abs(c.x + c.y * (h - 0.5)) - w * 0.07 * sat(1.0 - c.y / (w * 0.6)), max(-c.y - 0.02, c.y - w * (0.25 + 0.4 * h)))); } return min(d, cr); }
    float sil(vec2 p, int k) {
      float f = float(k), d = 9.0; for (int i = 0; i < 5; i++) { vec2 h = hash2(vec2(float(i) + 1.0, f + 31.0)); vec2 c = vec2((float(i) + 0.2 + 0.6 * h.x) / 5.0 * 3.7 - 1.85, 0.75 - 1.35 * h.y); if (k >= 1 && length((c - vec2(0.62, 0.1)) * vec2(1.0, 0.8)) < 0.78) continue; d = min(d, island(p - c, (0.09 + 0.055 * f) * (0.7 + 0.6 * h.y), h.x * 9.0)); }
      if (k == 3) d = min(d, island(p - vec2(0.62, -0.66), 0.86, 5.0)); if (k == 4) d = min(d, min(island(p - vec2(-1.35, -0.78), 0.75, 2.0), island(p - vec2(1.95, -0.7), 0.6, 8.0))); return d;
    }
    vec3 sky(vec2 p) { vec2 q = p - uFrom; float neb = warp(p * 0.9 + 3.0, 2.6); vec3 c = uAir * (0.2 + 1.7 * neb * neb) + uLight2 * pow(warp(p * 1.2 + 8.0, 2.2), 5.0) * 1.8; float x = q.x + 0.12 * sin(q.y * 3.0) + 0.09 * (fbm(vec2(q.y * 5.0, 2.0)) - 0.5); float w = 0.24 * pow(sat(1.0 - abs(q.y) / 1.3), 1.3) * (0.7 + 0.6 * noise(vec2(q.y * 7.0, 4.0))); float e = abs(x) - w; c += uLight * (glow(e, 0.03) + exp(-max(e, 0.0) * 4.0) * 0.55); vec3 in0 = uLight * 0.5 + vec3(1.2, 1.0, 1.3) * pow(ridge(vec2(x * 5.0, q.y * 2.0)), 3.0); c = mix(c, in0, smoothstep(0.01, -0.03, e)); return c + sparks(p, 8.0, 1.4) * 0.8; }
    vec3 air(vec2 p) { vec3 c = vec3(0.0); for (int i = 0; i < 9; i++) { float f = float(i), y = -0.9 + 0.24 * f + 0.3 * sin(p.x * (1.1 + 0.2 * f) + f * 2.0); float sl = 0.35; c += mix(uLight, uLight2, step(0.5, hash(vec2(f, 2.0)))) * glow((p.y - y) / (1.0 + sl), 0.0011) * smoothstep(0.2, 0.9, noise(vec2(p.x * 1.4 + f * 4.0, f))) * 1.2; } return c + sparks(p, 21.0, 0.5) * uLight * 0.7; }` },
  { biome: 'biome.prison_heart', figure: `
    // The Hollow Sovereign: a crown on threads over an empty mantle; the heart of the prison shines through the chest.
    ${SHAPES}
    vec2 local(vec2 p) { vec2 q = (p - vec2(0.62, -0.1)) / 1.04; return q + 0.012 * (vec2(fbm(q * 5.0), fbm(q * 5.0 + 9.0)) - 0.5); }
    float hollow(vec2 q) { vec2 h = q - vec2(0.0, 0.0); return blend(length(h * vec2(1.25, 0.8)) - 0.125, limb(h, vec2(0.0, -0.1), vec2(0.0, -0.32), 0.05, 0.004), 0.06) + 0.012 * noise(q * 22.0); }
    float fig(vec2 p) {
      vec2 q = local(p), a = vec2(abs(q.x), q.y); float side = step(0.0, q.x), t = sat((0.2 - q.y) / 1.1);
      float d = max((a.x - 0.27 - 0.07 * t - 0.26 * t * t - 0.014 * sin(q.x * 42.0) * t) * 0.8, q.y - 0.14); d = blend(d, limb(a, vec2(0.06, 0.17), vec2(0.33, 0.12), 0.055, 0.095), 0.08);
      d = min(d, max(d - 0.02, abs(a.x - 0.36) - 0.004)); for (int i = 0; i < 4; i++) { float f = float(i); vec2 s = vec2(0.24 + 0.055 * f, 0.19 - 0.012 * f); d = blend(d, limb(a, s, s + vec2(0.03 + 0.035 * f, 0.17 - 0.03 * f), 0.026, 0.001), 0.02); }
      d = blend(d, limb(a, vec2(0.09, 0.17), vec2(0.17, 0.4), 0.05, 0.004), 0.03);
      d = max(d, -(length((q - vec2(0.0, 0.3)) * vec2(1.25, 0.62)) - 0.1)); d = max(d, -hollow(q));
      for (int i = 0; i < 5; i++) { float f = float(i); d = min(d, max(abs(q.y - 0.1 + 0.052 * f + 1.6 * q.x * q.x) - 0.0075, max(a.x - 0.16, 0.012 * f - a.x + 0.012))); } 
      vec2 c = q - vec2(0.0, 0.5 + 0.5 * q.x * q.x); d = min(d, max(abs(c.x) - 0.165, abs(c.y) - 0.025)); for (int i = 0; i < 4; i++) { float x = 0.05 * float(i); d = blend(d, limb(vec2(abs(c.x), c.y), vec2(x, 0.015), vec2(x * 1.35, 0.23 - 0.03 * float(i) - 0.03 * float(i % 2)), 0.019, 0.001), 0.012); }
      for (int i = 0; i < 4; i++) { float x = 0.04 + 0.12 * float(i); float y0 = i < 2 ? 0.52 : 0.2; d = min(d, max(abs(a.x - x) - 0.0022, y0 - q.y)); } d = min(d, length((a - vec2(0.037, 0.36)) * vec2(1.0, 1.7)) - 0.018);
      return d - 0.004 * noise(q * vec2(40.0, 16.0));
    }
    vec3 figGlow(vec2 p) {
      vec2 q = local(p), a = vec2(abs(q.x), q.y); float eye = length((a - vec2(0.037, 0.36)) * vec2(1.0, 1.7)); vec3 c = vec3(1.2, 1.5, 1.25) * smoothstep(0.022, 0.012, eye) * 2.4; float hd = hollow(q); c += uLight2 * exp(-max(hd, 0.0) * 26.0) * 0.75 * step(q.y, 0.17);
      vec2 k = q - vec2(0.0, 0.5 + 0.5 * q.x * q.x); float band = smoothstep(0.03, 0.02, abs(k.y)); c += band * uLight * 0.1; for (int i = 0; i < 4; i++) { vec2 g = vec2(abs(k.x) - 0.05 * float(i), k.y); float jd = abs(g.x) + abs(g.y); c += (i % 2 == 0 ? uLight2 * 1.6 : uLight) * (smoothstep(0.013, 0.008, jd) * 1.7 + exp(-jd * 70.0) * 0.4); }
      float t = sat((0.2 - q.y) / 1.1), w = 0.27 + 0.07 * t + 0.26 * t * t, u = q.x / w; c += uLight * smoothstep(-0.05, -0.3, q.y) * (pow(0.5 + 0.5 * sin(u * 19.0 + 2.0 * fbm(q * 4.0)), 7.0) * 0.16 + smoothstep(0.02, 0.008, abs(abs(u) - 0.9)) * 0.45); return c + uLight * smoothstep(0.6, 0.72, q.y) * step(a.x, 0.45) * step(0.2, abs(q.x) + step(0.76, q.y)) * 0.5;
    }`,
    air: [0.02, 0.06, 0.06], dark: [0.003, 0.004, 0.005], light: [0.35, 1.05, 0.62], light2: [1.3, 0.16, 0.2], from: [0.62, 0.42], layers: 4, front: 1, glsl: `
    float sil(vec2 p, int k) {
      float f = float(k), z = 0.55 + 0.27 * f; vec2 q = (p - vec2(0.62, 0.12)) / z; float grain = 0.008 * noise(q * vec2(6.0, 40.0)); vec2 a = abs(q);
      float post = min(abs(a.x - 1.0) - 0.075, abs(a.x - 1.62) - 0.05), beam = min(abs(q.y - 1.35) - 0.07, abs(q.y - 1.13) - 0.02), brace = max(abs(a.x * 0.7 + q.y - 1.65) * 0.82 - 0.03, max(a.x - 1.0, 0.88 - q.y));
      float peg = 9.0; vec2 g = vec2(abs(fract(q.x * 6.0) - 0.5) / 6.0, q.y - 1.24); peg = length(g) - 0.022; float th = max(abs(fract(q.x * 9.0 + 0.5) - 0.5) / 9.0 - 0.0035, max(q.y - 1.3, 1.02 - a.x)); float floor0 = q.y + 0.95 - 0.03 * step(0.5, fract(q.x * 3.0));
      return min(min(min(post, beam), min(brace, peg)), min(th, floor0)) * z - grain;
    }
    vec3 sky(vec2 p) { vec2 q = p - uFrom; float d = length(q), a = atan(q.y, q.x); vec3 c = uAir * (0.4 + 1.1 * warp(p * 1.3, 2.0)); float th = 0.0; for (int i = 0; i < 26; i++) { float b = float(i) * TAU / 26.0 + 0.1 * hash(vec2(float(i), 2.0)); float dd = abs(sin(a - b)) * d + step(cos(a - b), 0.0) * 9.0; th += glow(dd + 0.0008, 0.0016 + 0.0014 * hash(vec2(float(i), 7.0))); } c += uLight * th * 0.65; vec2 h = q * vec2(1.0, 0.92); h.y -= 0.35 * abs(h.x) - 0.03; float hd = length(h) - 0.42; vec3 heart = uLight2 * (0.12 + 1.4 * pow(ridge(q * 4.0 + warp(q * 3.0, 1.5)), 3.0)) + uLight * pow(ridge(q * 6.0 + 4.0), 9.0) * 1.4; c = mix(c + uLight2 * exp(-max(hd, 0.0) * 4.0) * 0.55 + uLight2 * glow(hd, 0.02), heart + uLight2 * smoothstep(-0.12, 0.0, hd) * 0.9, smoothstep(0.005, -0.005, hd)); return c; }
    vec3 air(vec2 p) { vec3 c = vec3(0.0); for (int i = 0; i < 14; i++) { float f = float(i); vec2 h = hash2(vec2(f, 14.0)); vec2 a = vec2(h.x * 3.8 - 1.9, h.y > 0.5 ? 1.05 : -1.05), b = vec2(0.62, 0.42); vec2 ba = b - a; float t = sat(dot(p - a, ba) / dot(ba, ba)); vec2 m = a + ba * t + vec2(0.0, -0.16 * sin(t * PI)); c += uLight * glow(length(p - m), 0.0013) * (1.0 - 0.8 * smoothstep(0.45, 0.8, t)); } return c + sparks(p, 27.0, 0.4) * uLight * 0.7; }` },
  { biome: 'biome.hearth',
    air: [0.028, 0.034, 0.12], dark: [0.003, 0.003, 0.008], light: [1.35, 0.62, 0.2], light2: [0.4, 0.85, 1.3], from: [0.62, -0.42], layers: 5, front: 0, glsl: `
    float sil(vec2 p, int k) {
      float f = float(k), d = p.y - (0.18 - 0.17 * f + 0.36 * (1.0 - 0.16 * f) * fbm(vec2(p.x * (1.6 - 0.2 * f) + f * 5.0, f))); 
      if (k > 0) { float fr = 7.0 - 1.1 * f, x = p.x + f * 2.3, c = floor(x * fr); for (int i = -1; i <= 1; i++) { float id = c + float(i), h = hash(vec2(id, f)), cx = (id + 0.5 + 0.4 * (h - 0.5)) / fr; if (k > 1 && abs(cx - f * 2.3 - 0.62) < 0.95) continue; float g = 0.18 - 0.17 * f + 0.2, H = (0.42 + 0.35 * h) * (0.5 + 0.2 * f); vec2 q = vec2(x - cx, p.y - g + 0.25); float u = q.y / H; float tier = 1.0 - fract(u * 6.0); float tree = abs(q.x) - (1.0 - u) * 0.26 * H * (0.5 + 0.6 * tier) - 0.012 * (noise(q * 40.0) - 0.5); d = min(d, max(tree, max(q.y - H, -q.y)) * 0.7); } }
      if (k == 3) { vec2 q = p - vec2(1.42, -0.5); float house = min(max(abs(q.x) - 0.2, abs(q.y) - 0.18), max(abs(q.x) * 0.85 + q.y - 0.42, 0.12 - q.y)); d = min(d, house); q = p - vec2(-0.1, -0.56); d = min(d, max(abs(q.x) * 0.9 + q.y - 0.24, -q.y - 0.12)); }
      return d;
    }
    vec3 sky(vec2 p) { vec3 c = uAir * (0.35 + 1.2 * warp(p * 0.9, 2.0)) * (0.7 + 0.5 * p.y) + sparks(p, 5.0, 1.4) * 0.6; for (int i = 0; i < 6; i++) { float x = p.x * 0.8 + float(i) * 2.0; float y = 0.56 + 0.1 * float(i) + 0.13 * sin(x * 1.7 + float(i)); vec3 h = i % 2 == 0 ? uLight2 : vec3(0.7, 0.35, 1.2); float d = p.y - y; c += h * exp(-abs(d) * (d > 0.0 ? 5.0 : 16.0)) * 0.2 * (0.4 + fbm(vec2(p.x * 9.0, float(i)))); } return c; }
    vec3 air(vec2 p) { vec3 c = vec3(0.0); vec3 hues[6] = vec3[6](vec3(0.3, 1.1, 0.5), vec3(0.3, 0.9, 1.1), vec3(1.2, 0.12, 0.16), vec3(1.2, 0.8, 0.3), vec3(0.75, 0.35, 1.3), vec3(1.2, 0.3, 0.45)); for (int i = 0; i < 6; i++) { float a = float(i) - 2.5; vec2 q = (p - vec2(0.62 + a * 0.36, -0.12 - 0.03 * a * a * 0.6)) * vec2(1.55, 1.0); float r = length(q) - 0.2; float in0 = smoothstep(0.0, -0.03, r); c += hues[i] * (glow(r, 0.014) + in0 * (0.18 + 0.9 * pow(ridge(q * 5.0 + float(i) * 3.0), 3.0))); } vec2 f = p - vec2(0.62, -0.72); c += uLight * exp(-length(f * vec2(0.9, 2.2)) * 3.4) * 0.5; float b = blaze((f + vec2(0.0, 0.05)) / vec2(0.24, 0.36), 4.0); c += heatOf(b * 0.8, uLight * vec3(0.75, 0.3, 0.1), uLight); return c + sparks(p - vec2(0.0, 0.2), 33.0, 0.5) * uLight * exp(-length(f) * 1.2) * 2.0; }` },
];
