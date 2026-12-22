/** One painting per sigil: a palette and the GLSL that lays the scene down (`sigilPaint.ts` is the brush). */
export interface SigilScene {
  /** Palette A and, for a second voice, palette B: background, body, light. */
  pal: PaletteId;
  pal2?: PaletteId;
  body: string;
}

export type PaletteId = 'weave' | 'fire' | 'ice' | 'lightning' | 'poison' | 'arcane' | 'shadow' | 'light' | 'nature' | 'blood' | 'gravity' | 'gold' | 'steel';

/** Linear-light colors: deep background, body, light. Warm palettes stand on a cold `back`, so the light reads as light. */
export const PALETTES: Record<PaletteId, { deep: number[]; mid: number[]; hot: number[]; back?: number[] }> = {
  weave: { deep: [0.008, 0.03, 0.06], mid: [0.04, 0.42, 0.62], hot: [0.25, 1.0, 1.05] },
  fire: { deep: [0.06, 0.012, 0.004], mid: [0.95, 0.12, 0.01], hot: [1.3, 0.55, 0.08] },
  ice: { deep: [0.006, 0.03, 0.075], mid: [0.05, 0.32, 0.78], hot: [0.4, 0.95, 1.2] },
  lightning: { deep: [0.022, 0.012, 0.07], mid: [0.62, 0.42, 0.04], hot: [1.25, 1.05, 0.3], back: [0.3, 0.1, 0.62] },
  poison: { deep: [0.01, 0.035, 0.012], mid: [0.12, 0.5, 0.02], hot: [0.65, 1.2, 0.12] },
  arcane: { deep: [0.03, 0.008, 0.07], mid: [0.42, 0.09, 0.85], hot: [1.0, 0.45, 1.3] },
  shadow: { deep: [0.012, 0.005, 0.035], mid: [0.2, 0.06, 0.7], hot: [0.5, 0.28, 1.25] },
  light: { deep: [0.012, 0.014, 0.06], mid: [0.85, 0.5, 0.14], hot: [1.25, 1.02, 0.6], back: [0.12, 0.16, 0.6] },
  nature: { deep: [0.006, 0.03, 0.018], mid: [0.03, 0.46, 0.17], hot: [0.3, 1.1, 0.42] },
  blood: { deep: [0.045, 0.003, 0.01], mid: [0.7, 0.01, 0.05], hot: [1.15, 0.12, 0.16] },
  gravity: { deep: [0.008, 0.01, 0.05], mid: [0.08, 0.13, 0.85], hot: [0.4, 0.55, 1.35] },
  gold: { deep: [0.014, 0.012, 0.055], mid: [0.75, 0.36, 0.05], hot: [1.25, 0.85, 0.25], back: [0.2, 0.1, 0.52] },
  steel: { deep: [0.01, 0.018, 0.045], mid: [0.22, 0.28, 0.42], hot: [0.75, 0.88, 1.1], back: [0.05, 0.17, 0.42] },
};

export const SIGIL_SCENES: Record<string, SigilScene> = {
  'sigil.spark_bolt': { pal: 'weave', body: `
    col = backdrop(p, vec2(0.25, 0.25), 1.0, 1.0);
    col += comet(p, vec2(0.36, 0.34), 0.75, 0.22, 1.9, 2.0, uMid, uHot);
    col += bolt(p, vec2(0.3, 0.3), vec2(-0.8, 0.1), 4.0, 0.3, 0.006, uMid, uHot) + bolt(p, vec2(0.3, 0.3), vec2(0.0, -0.9), 7.0, 0.3, 0.006, uMid, uHot);
    col += sparks(p, 1.0, 0.3);` },
  'sigil.heavy_orb': { pal: 'weave', body: `
    col = backdrop(p, vec2(0.0, 0.05), 1.0, 3.0);
    for (int i = 0; i < 9; i++) { float a = float(i) * 0.71 + 0.4; vec2 c = vec2(cos(a), sin(a)) * (0.86 + 0.1 * hash(vec2(a))); over(col, crystal(p, c, a + 1.2, 0.2, 0.06, a, uMid * 0.35, uHot * 0.25)); }
    col += orb(p, vec2(0.0, 0.02), 0.62, 2.0, uMid, uHot);
    col += heat(ring(p, 0.8, 0.004)) + sparks(p, 3.0, 0.25);` },
  'sigil.prism_lance': { pal: 'light', body: `
    col = backdrop(p, vec2(-0.05, 0.0), 0.7, 17.0);
    vec2 q = rot(0.52) * p; float n = fbm(vec2(q.x * 2.4, q.y * 9.0));
    col += step(q.x, 0.02) * (uCore * smoothstep(0.045, 0.0, abs(q.y)) * 1.7 + heat(glow(q.y, 0.03) * (0.6 + n)));
    for (int i = 0; i < 6; i++) { float k = float(i) / 5.0; vec2 d = rot(0.52 + (k - 0.5) * 0.95) * p; vec3 hue = clamp(abs(fract(k * 0.82 + vec3(0.0, 0.66, 0.33)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); float l = step(0.0, d.x) * (glow(d.y, 0.018) + smoothstep(0.035, 0.0, abs(d.y)) * 0.9) * (0.7 + 0.6 * fbm(vec2(d.x * 3.0, k * 9.0))); col += (hue * hue * 1.4 + 0.06) * l; }
    over(col, crystal(p, vec2(0.0, -0.66), 1.57, 1.32, 0.27, 6.0, vec3(0.09, 0.12, 0.22), vec3(0.5, 0.62, 0.85)));
    col += uCore * star(p - vec2(-0.02, 0.02), 0.5) * 0.8;` },
  'sigil.rune_burst': { pal: 'arcane', body: `
    vec2 g = (p + vec2(0.0, 0.52)) * vec2(1.0, 2.7);
    col = backdrop(p, vec2(0.0, -0.4), 1.1, 21.0);
    col += heat(runes(rot(0.3) * g, 0.92, 18.0, 3.0) * 0.8 + runes(rot(-0.2) * g, 0.54, 9.0, 8.0) * 0.65);
    float up = p.y + 0.52, w = 0.24 + 0.36 * sat(up);
    float plume = smoothstep(w, 0.0, abs(p.x + (fbm(vec2(p.x * 2.0, up * 2.2)) - 0.5) * 0.6 * sat(up))) * smoothstep(-0.05, 0.1, up) * smoothstep(1.7, 0.2, up);
    float st = ridge(vec2(p.x * 3.4, up * 1.1 + 2.0));
    col += heat(plume * (0.25 + 1.9 * st * st) * 1.35) + heat(glow(length(p * vec2(1.0, 2.2) + vec2(0.0, 1.14)), 0.12));
    for (int i = 0; i < 6; i++) { float f = float(i); over(col, crystal(p, vec2(sin(f * 2.4) * (0.45 + 0.08 * f), -0.2 + 0.19 * f), 1.57 + sin(f * 3.0) * 0.8, 0.22, 0.055, f, uMid * 1.1, uHot * 0.8)); }
    col += sparks(p, 21.0, 0.35);` },
  'sigil.mire_field': { pal: 'arcane', body: `
    col = backdrop(p, vec2(0.0, -0.3), 0.9, 24.0);
    vec2 g = (p + vec2(0.0, 0.34)) * vec2(1.0, 2.1); float r = length(g), a = atan(g.y, g.x);
    float sw = warp(vec2(a * 1.4 + r * 3.2, r * 2.6), 1.6), pool = smoothstep(1.02, 0.78, r + 0.12 * fbm(g * 4.0));
    col = mix(col, uDeep * 0.6 + heat(pow(ridge(vec2(a * 1.6 + r * 4.0, r * 3.0) + sw), 2.4) * 1.5), pool);
    col += heat(glow(r + 0.12 * fbm(g * 4.0) - 0.92, 0.02));
    for (int i = 0; i < 7; i++) { float f = float(i), x = -0.72 + 0.24 * f, h = 0.45 + 0.5 * hash(vec2(f, 2.0)); vec2 q = p - vec2(x, -0.35); float k = sat(q.y / h); q.x += 0.12 * sin(q.y * 7.0 + f * 2.0) * k; col += heat(smoothstep(0.075 * (1.0 - k), 0.0, abs(q.x)) * step(0.0, q.y) * step(q.y, h) * (1.0 - k) * 0.9); }
    col += sparks(p, 24.0, 0.4);` },
  'sigil.wisp_familiar': { pal: 'weave', body: `
    col = backdrop(p, vec2(0.0, -0.05), 1.0, 27.0);
    vec2 q = p - vec2(0.0, -0.18);
    float tail = sat(1.0 - length(vec2(q.x + 0.25 * sin(q.y * 2.6) * smoothstep(0.0, 1.0, q.y), max(q.y * 0.52, -q.y)) ) / 0.5);
    col += heat(pow(tail, 1.1) * (0.35 + 1.3 * ridge(vec2(q.x * 3.0, q.y * 1.2 - 1.0) + fbm(q * 3.0))) * 1.5);
    col += orb(p, vec2(0.0, -0.22), 0.36, 6.0, uMid * 0.75, uHot * 0.8);
    float e = max(eye(p, vec2(-0.13, -0.2), 0.062), eye(p, vec2(0.13, -0.2), 0.062));
    col = mix(col, vec3(0.0, 0.015, 0.04), e) + uCore * (glow(length(p - vec2(-0.115, -0.165)), 0.006) + glow(length(p - vec2(0.145, -0.165)), 0.006)) * 0.6;
    col += heat(ring(rot(0.35) * p * vec2(1.0, 2.6) + vec2(0.0, 0.5), 0.72, 0.006)) + sparks(p, 27.0, 0.5);` },
  'sigil.glyph_mine': { pal: 'fire', body: `
    vec2 g = (p + vec2(0.0, 0.3)) * vec2(1.0, 1.9);
    col = backdrop(p, vec2(0.0, -0.2), 1.0, 30.0);
    float r = length(g); float stone = smoothstep(0.87, 0.85, r);
    col = mix(col, vec3(0.035, 0.03, 0.035) * (0.5 + 1.6 * fbm(g * 6.0)) + vec3(0.12, 0.09, 0.08) * smoothstep(0.78, 0.86, r), stone);
    col += heat(pow(ridge(g * 2.3 + 4.0), 7.0) * 1.7 * stone) + heat(runes(g, 0.74, 14.0, 5.0) * 0.9);
    for (int i = 0; i < 3; i++) { vec2 q = rot(float(i) * TAU / 3.0 + 0.5) * g; col += heat(glow(seg(q, vec2(0.0, 0.42), vec2(0.36, -0.21)), 0.014)); }
    col += orb(p, vec2(0.0, 0.0), 0.2, 3.0, uMid, uHot) + heat(smoothstep(0.35, 0.0, abs(p.x)) * smoothstep(1.0, -0.2, p.y) * step(-0.3, p.y) * 0.35 * fbm(p * vec2(6.0, 1.5))) + sparks(p, 30.0, 0.6);` },
  'sigil.orbit_shards': { pal: 'ice', body: `
    col = backdrop(p, vec2(0.0), 1.0, 33.0) + heat(ring(p, 0.66, 0.006) + ring(p, 0.7, 0.003));
    col += orb(p, vec2(0.0), 0.2, 4.0, uMid, uHot);
    for (int i = 0; i < 6; i++) { float a = float(i) * TAU / 6.0 + 0.3; vec2 c = vec2(cos(a), sin(a)) * 0.66; for (int k = 1; k < 7; k++) { float b = a - float(k) * 0.075; col += heat(glow(length(p - vec2(cos(b), sin(b)) * 0.66), 0.022 * (1.0 - float(k) / 7.0)) * 0.35); } vec2 t = vec2(-sin(a), cos(a)); over(col, crystal(p, c - t * 0.2, a + PI * 0.5, 0.44, 0.09, float(i), uMid, uHot)); }
    col += sparks(p, 33.0, 0.3);` },
  'sigil.boomerang_blade': { pal: 'steel', pal2: 'weave', body: `
    col = backdrop(p, vec2(0.0), 1.0, 36.0); float a = atan(p.y, p.x), r = length(p);
    col += heat2(pow(ridge(vec2(a * 1.2 - r * 0.6, r * 9.0)), 2.0) * smoothstep(1.0, 0.8, r) * smoothstep(0.3, 0.7, r) * 1.1) + heat2(ring(p, 0.9, 0.01));
    for (int i = 0; i < 3; i++) { float b = float(i) * TAU / 3.0 + 0.5; vec2 d = vec2(cos(b), sin(b)); over(col, crescent(p, d * 0.3 + vec2(-d.y, d.x) * 0.1, 0.5, b + 0.9, 0.82, uMid, uHot)); }
    col += orb(p, vec2(0.0), 0.15, 2.0, uMid2, uHot2) + uCore * star(p - vec2(0.42, 0.62), 0.4) * 0.8;` },
  'sigil.coil_bolt': { pal: 'arcane', pal2: 'weave', body: `
    col = backdrop(p, vec2(0.3, 0.3), 1.0, 39.0); vec2 q = rot(0.75) * p;
    for (int k = 0; k < 3; k++) { float ph = float(k) * TAU / 3.0, y = 0.24 * sin(q.x * 7.0 + ph) * smoothstep(1.0, 0.2, q.x + 0.3), z = cos(q.x * 7.0 + ph); float fade = smoothstep(-1.4, 0.4, q.x) * smoothstep(0.62, 0.45, q.x); col += heatOf(glow(q.y - y, 0.02 + 0.012 * z) * fade * (0.7 + 0.3 * z), k == 1 ? uMid2 : uMid, k == 1 ? uHot2 : uHot); }
    col += orb(p, vec2(0.38, 0.35), 0.19, 5.0, uMid, uHot) + heat(glow(length(p - vec2(0.38, 0.35)), 0.09)) + sparks(p, 39.0, 0.35);` },
  'sigil.meteor_rune': { pal: 'fire', body: `
    col = backdrop(p, vec2(-0.1, -0.1), 1.0, 42.0);
    vec2 g = (p + vec2(0.1, 0.78)) * vec2(1.0, 3.2); col += heat(runes(g, 0.7, 16.0, 2.0) * 0.6);
    col += comet(p, vec2(-0.08, -0.16), -2.2, 0.46, 1.9, 6.0, uMid, uHot) * 0.7;
    vec2 q = p - vec2(-0.08, -0.16); float rr = length(q) + 0.13 * (fbm(q * 5.0 + 2.0) - 0.5); float rock = smoothstep(0.34, 0.325, rr);
    float lit = sat(dot(normalize(q + 1e-4), vec2(-0.5, -0.7)) * 0.6 + 0.5);
    col = mix(col, vec3(0.05, 0.028, 0.022) * (0.4 + 1.6 * fbm(q * 8.0)) + heat(pow(ridge(q * 3.2 + 1.0), 6.0) * 1.8) + uHot * pow(lit, 3.0) * smoothstep(0.18, 0.34, rr) * 0.8, rock);
    col += sparks(p, 42.0, 0.7);` },
  'sigil.gravity_well': { pal: 'gravity', pal2: 'fire', body: `
    vec2 q = rot(-0.32) * p; float r = length(q), bend = 0.1 / (r + 0.1); vec2 lens = p * (1.0 - bend * 0.8);
    col = backdrop(lens * 1.2, vec2(0.0), 1.0, 14.0) + sparks(lens, 14.0, 0.6);
    vec2 e = q * vec2(1.0, 3.4); float er = length(e), a = atan(e.y, e.x);
    float disk = smoothstep(0.36, 0.46, er) * smoothstep(1.12, 0.5, er);
    float streak = 0.3 + 1.6 * pow(fbm(vec2(er * 11.0, a * 1.4 + er * 5.0)), 1.6) + 0.5 * ridge(vec2(er * 6.0, a + er * 4.0));
    vec3 dc = mix(heat2(disk * streak * 1.1), heat(disk * streak * 1.35), smoothstep(0.42, 0.85, er)) * (1.0 + 0.7 * cos(a - 2.6));
    float hole = smoothstep(0.335, 0.32, r); col *= 1.0 - hole;
    col += heat2(glow(r - 0.345, 0.012) * (1.0 - hole)) * 0.8 + heat(glow(r - 0.42, 0.006) * step(0.34, r));
    float front = step(q.y, 0.0); col = mix(col + dc * (1.0 - front) * (1.0 - hole), col * (1.0 - 0.75 * disk) + dc, front);` },
  'sigil.thread_snare': { pal: 'weave', pal2: 'gold', body: `
    col = backdrop(p, vec2(0.0, 0.0), 0.9, 45.0); float r = length(p), a = atan(p.y, p.x), l = 0.0;
    for (int i = 0; i < 6; i++) { float rr = 0.18 + 0.15 * float(i), s = abs(fract(a / TAU * 8.0) - 0.5) * 2.0; l += glow(r * (0.9 + 0.1 * (1.0 - s * s)) - rr * 0.9, 0.0045); }
    for (int i = 0; i < 8; i++) { float b = (float(i) + 0.5) * TAU / 8.0; l += glow(seg(p, vec2(0.0), vec2(cos(b), sin(b)) * 1.3), 0.005); }
    col += heat(l * 0.75) + heat2(glow(r, 0.09)) + orb(p, vec2(0.0), 0.13, 2.0, uMid2, uHot2);
    for (int i = 0; i < 7; i++) { float f = float(i); vec2 c = vec2(cos(f * 2.1), sin(f * 2.1)) * (0.33 + 0.075 * f); col += uCore * star(p - c, 0.09) * 0.5; }` },
  'sigil.bramble_totem': { pal: 'nature', body: `
    col = backdrop(p, vec2(0.0, 0.1), 1.0, 48.0);
    float hw = 0.27 + 0.07 * sin(p.y * 6.0) + 0.05 * p.y, body = smoothstep(0.01, -0.01, abs(p.x) - hw) * smoothstep(-1.1, -1.0, p.y) * smoothstep(0.62, 0.58, p.y + 0.5 * abs(p.x));
    float bark = ridge(vec2(p.x * 7.0 + fbm(p * 3.0), p.y * 1.4)), rim = smoothstep(0.55, 1.0, abs(p.x) / hw);
    col = mix(col, vec3(0.045, 0.03, 0.018) * (0.4 + 1.8 * bark) + uHot * rim * 0.32, body);
    over(col, vine(p, -0.55, 0.12, 4.0, 0.5, 0.04, uMid * 0.7, uHot * 0.7)); over(col, vine(rot(0.5) * p, -0.12, 0.1, 5.0, 2.0, 0.035, uMid * 0.7, uHot * 0.7)); over(col, vine(rot(-0.6) * p, 0.45, 0.09, 5.0, 1.0, 0.03, uMid * 0.7, uHot * 0.7));
    for (int i = 0; i < 7; i++) { float b = 0.35 + float(i) * 0.41; over(col, leaf(p, vec2(cos(b) * 0.1, 0.5), b, 0.5, 0.1, uMid, uHot * 0.8)); }
    vec2 e = vec2(abs(p.x), p.y); float ey = smoothstep(0.02, -0.02, max(abs(rot(-0.35) * (e - vec2(0.12, 0.14))).y - 0.045, abs(e.x - 0.12) - 0.085)); col = mix(col, uHot * 1.5 + uCore * 0.5, ey) + heat(glow(length(e - vec2(0.12, 0.14)), 0.03)) + sparks(p, 48.0, 0.5);` },
  'sigil.crown_of_sparks': { pal: 'lightning', pal2: 'weave', body: `
    col = backdrop(p, vec2(0.0, 0.05), 1.0, 51.0);
    vec2 g = (p + vec2(0.0, 0.2)) * vec2(1.0, 2.8); float back = ring(g, 0.66, 0.016); col += heat(back);
    for (int i = 0; i < 5; i++) { float k = float(i) - 2.0, h = 0.78 - 0.11 * abs(k); vec2 b = vec2(k * 0.29, -0.2 - 0.05 * (2.0 - abs(k)) * 1.6), t = vec2(k * 0.36, h - 0.15); col += bolt(p, b, t, float(i) + 2.0, 0.14, 0.014, uMid, uHot); col += orb(p, t, 0.085, float(i), uMid, uHot) + uCore * star(p - t, 0.22) * 0.55; }
    col += bolt(p, vec2(-0.66, -0.2), vec2(0.0, -0.45), 8.0, 0.1, 0.012, uMid2, uHot2) + bolt(p, vec2(0.0, -0.45), vec2(0.66, -0.2), 9.0, 0.1, 0.012, uMid2, uHot2) + sparks(p, 51.0, 0.6);` },
  'sigil.weave_lash': { pal: 'weave', pal2: 'gold', body: `
    col = backdrop(p, vec2(0.2, 0.1), 1.0, 54.0);
    for (int k = 0; k < 5; k++) { float f = float(k) - 2.0; vec2 q = rot(0.45) * p; float s = sat((q.x + 1.1) / 2.2), y = 0.5 * sin(q.x * 3.4 + 0.6) * (0.35 + s) + f * 0.05 * (1.0 - s) * 1.5 + 0.02 * sin(q.x * 30.0 + f); float slope = cos(q.x * 3.4 + 0.6) * 1.7 * (0.35 + s); col += heatOf(glow((q.y - y) / sqrt(1.0 + slope * slope), 0.013 - 0.002 * abs(f)), k == 2 ? uMid2 : uMid, k == 2 ? uHot2 : uHot) * (0.5 + 0.7 * s); }
    vec2 tip = rot(-0.45) * vec2(0.72, 0.5 * sin(0.72 * 3.4 + 0.6) * 1.18); col += uCore * star(p - tip, 0.5) + heat(glow(length(p - tip), 0.09)) + sparks(p - tip, 54.0, 0.6);` },
  'sigil.arc_chain': { pal: 'lightning', pal2: 'arcane', body: `
    col = backdrop(p, vec2(0.0), 1.0, 57.0); vec2 n0 = vec2(-0.72, -0.5), n1 = vec2(-0.2, 0.42), n2 = vec2(0.3, -0.32), n3 = vec2(0.72, 0.56);
    col += bolt(p, n0, n1, 2.0, 0.24, 0.014, uMid, uHot) + bolt(p, n1, n2, 4.0, 0.24, 0.014, uMid, uHot) + bolt(p, n2, n3, 6.0, 0.24, 0.014, uMid, uHot);
    col += orb(p, n0, 0.11, 1.0, uMid2, uHot2) + orb(p, n1, 0.15, 2.0, uMid2, uHot2) + orb(p, n2, 0.15, 3.0, uMid2, uHot2) + orb(p, n3, 0.11, 4.0, uMid2, uHot2) + sparks(p, 57.0, 0.5);` },
  'sigil.multishot': { pal: 'gold', pal2: 'weave', body: `
    col = backdrop(p, vec2(0.0, -0.7), 1.2, 60.0);
    for (int i = 0; i < 3; i++) { float k = float(i) - 1.0, a = PI * 0.5 - k * 0.48; vec2 h = vec2(0.0, -0.95) + vec2(cos(a), sin(a)) * (k == 0.0 ? 1.45 : 1.3); col += comet(p, h, a, k == 0.0 ? 0.17 : 0.13, 1.3, float(i) + 3.0, uMid2, uHot2); }
    col += heat(glow(length(p - vec2(0.0, -0.95)), 0.14)) + heat(ring(p - vec2(0.0, -0.95), 0.62, 0.006) + ring(p - vec2(0.0, -0.95), 0.95, 0.004)) + sparks(p, 60.0, 0.4);` },
  'sigil.ricochet': { pal: 'gold', pal2: 'weave', body: `
    col = backdrop(p, vec2(0.1, 0.0), 0.8, 63.0);
    float wL = smoothstep(-0.78, -0.8, p.x + 0.05 * fbm(p * 5.0)), wR = smoothstep(0.78, 0.8, p.x + 0.05 * fbm(p * 5.0 + 7.0)); col = mix(col, vec3(0.05, 0.05, 0.065) * (0.4 + 1.6 * fbm(p * 5.0)), max(wL, wR));
    vec2 a = vec2(-0.3, -1.1), b = vec2(0.76, -0.55), c = vec2(-0.76, 0.12), d = vec2(0.45, 0.68);
    col += heat2(glow(seg(p, a, b), 0.018) * 0.6 + glow(seg(p, b, c), 0.022) * 0.85 + glow(seg(p, c, d), 0.03)) + comet(p, d, 0.43, 0.14, 0.9, 2.0, uMid2, uHot2);
    col += uCore * star(p - b, 0.35) + uCore * star(p - c, 0.4) + heat(glow(length(p - b), 0.07) + glow(length(p - c), 0.08) + ring(p - c, 0.2, 0.008) + ring(p - b, 0.17, 0.007)) + sparks(p, 63.0, 0.6);` },
  'sigil.piercing': { pal: 'steel', pal2: 'weave', body: `
    col = backdrop(p, vec2(0.0), 0.8, 66.0); vec2 q = rot(0.6) * p;
    for (int i = 0; i < 3; i++) { vec2 e = (q - vec2(-0.5 + 0.42 * float(i), 0.0)) * vec2(3.2, 1.0); float r = length(e); col += heat2(glow(r - 0.4 - 0.05 * float(i), 0.014) + 0.25 * smoothstep(0.42, 0.0, r) * ridge(e * 3.0)); }
    over(col, crystal(p, rot(-0.6) * vec2(-1.3, 0.0), 0.6, 2.25, 0.075, 3.0, uMid, uHot)); over(col, crystal(p, rot(-0.6) * vec2(0.4, 0.0), 0.6, 0.62, 0.15, 5.0, uMid * 1.4, uHot * 1.2));
    for (int i = 0; i < 2; i++) { vec2 e = (q - vec2(-0.5 + 0.42 * float(i), 0.0)) * vec2(3.2, 1.0); col += heat2(glow(length(e) - 0.4 - 0.05 * float(i), 0.012) * step(e.y, 0.0)); }
    col += uCore * star(p - rot(-0.6) * vec2(1.0, 0.0), 0.4) + sparks(p, 66.0, 0.4);` },
  'sigil.homing': { pal: 'gold', pal2: 'weave', body: `
    col = backdrop(p, vec2(0.35, 0.3), 1.0, 69.0); vec2 t = vec2(0.36, 0.32), q = p - t; float a = atan(q.y, q.x);
    col += heat(ring(q, 0.4, 0.012) * step(0.18, abs(fract(a / TAU * 4.0) - 0.5) * 2.0) + ring(q, 0.27, 0.005)) + heat(smoothstep(0.016, 0.0, min(abs(q.x), abs(q.y))) * step(0.33, length(q)) * step(length(q), 0.52) * 1.2);
    over(col, crystal(p, t - vec2(0.0, 0.17), PI * 0.5, 0.34, 0.1, 1.0, vec3(0.6, 0.03, 0.04), vec3(1.2, 0.2, 0.14)));
    for (int i = 0; i < 3; i++) { float f = float(i), l = 9.0, sm = 0.0; vec2 A = vec2(-1.0 + 0.55 * f, -0.75 - 0.25 * f), M = f == 0.0 ? vec2(-0.9, 0.75) : f == 1.0 ? vec2(0.1, -0.5) : vec2(1.0, -0.75); for (int k = 0; k < 22; k++) { float s = float(k) / 22.0 * 0.8, s2 = s + 0.0364; vec2 x0 = mix(mix(A, M, s), mix(M, t, s), s), x1 = mix(mix(A, M, s2), mix(M, t, s2), s2); float d = seg(p, x0, x1); if (d < l) { l = d; sm = s; } } col += heat2(glow(l, 0.008 + 0.028 * sm) * (0.3 + sm)); vec2 e = mix(mix(A, M, 0.8), mix(M, t, 0.8), 0.8); col += heat2(glow(length(p - e), 0.07)) + uCore * star(p - e, 0.2) * 0.6; }
    col += sparks(p, 69.0, 0.35);` },
  'sigil.splitting': { pal: 'gold', pal2: 'weave', body: `
    col = backdrop(p, vec2(-0.1, -0.1), 1.0, 72.0); vec2 c = vec2(-0.15, -0.15);
    for (int i = 0; i < 3; i++) { float a = 0.78 + (float(i) - 1.0) * 0.72; vec2 h = c + vec2(cos(a), sin(a)) * 0.98; col += comet(p, h, a, 0.12, 0.85, float(i) + 1.0, uMid2, uHot2); }
    col += heat2(glow(seg(p, vec2(-1.2, -1.2), c), 0.035)); for (int i = 0; i < 9; i++) { float a = float(i) * 0.7 + 0.2, l = 0.2 + 0.2 * hash(vec2(a, 1.0)); over(col, crystal(p, c + vec2(cos(a), sin(a)) * 0.1, a, l, 0.045, a, uMid, uHot)); }
    col += heat(glow(length(p - c), 0.11)) + uCore * star(p - c, 0.5) * 0.8 + sparks(p, 72.0, 0.6);` },
  'sigil.delayed_detonation': { pal: 'fire', body: `
    col = backdrop(p, vec2(0.0), 1.2, 75.0); float a = atan(p.x, p.y) / TAU + 0.5, r = length(p);
    col += heat(ring(p, 0.8, 0.008) * 0.6 + smoothstep(0.035, 0.0, abs(r - 0.72)) * step(a, 0.72) * 1.2) + heat(smoothstep(0.02, 0.0, abs(fract(a * 24.0) - 0.5) * r * 0.26) * step(0.62, r) * step(r, 0.68));
    float ang = PI - 0.72 * TAU; vec2 tip = vec2(sin(0.72 * TAU - PI), cos(0.72 * TAU - PI)) * 0.72; col += uCore * star(p - tip, 0.35) + heat(glow(length(p - tip), 0.05));
    col += orb(p, vec2(0.0), 0.44, 9.0, uMid * 0.8, uHot) + heat(pow(ridge(p * 3.0 + 2.0), 8.0) * smoothstep(0.44, 0.2, r) * 1.6) + sparks(p, 75.0, 0.6);` },
  'sigil.quickening': { pal: 'gold', pal2: 'weave', body: `
    vec2 c = vec2(0.42, 0.3), q = p - c; float a = atan(q.y, q.x), r = length(q); col = backdrop(p, c, 0.8, 78.0);
    float ln = pow(noise(vec2(a * 16.0, 1.0)), 5.0) * smoothstep(0.25, 1.2, r) * 2.2; col += heat(ln);
    for (int i = 0; i < 4; i++) { float k = float(i); vec2 s = rot(0.62) * (p - vec2(-0.62 + 0.3 * k, -0.45 + 0.215 * k)); float ch = abs(s.x + abs(s.y) * 0.9 - 0.12); col += heat(smoothstep(0.05, 0.0, ch) * step(abs(s.y), 0.3) * (0.25 + 0.28 * k) + glow(ch, 0.01) * step(abs(s.y), 0.3) * 0.4); }
    col += comet(p, vec2(0.56, 0.4), 0.62, 0.17, 2.0, 5.0, uMid2, uHot2) + sparks(p, 78.0, 0.4);` },
  'sigil.expansion': { pal: 'gold', pal2: 'weave', body: `
    col = backdrop(p, vec2(0.0), 1.2, 81.0); for (int i = 0; i < 5; i++) { float r = 0.3 + 0.17 * float(i); float wob = r + 0.035 * (fbm(vec2(atan(p.y, p.x) * 2.0, float(i) * 3.0)) - 0.5); col += heat(ring(p, wob, 0.017 - 0.002 * float(i))); }
    for (int i = 0; i < 4; i++) { vec2 d = rot(float(i) * PI * 0.5 + PI * 0.25) * p; float tri = max(abs(d.y) + (d.x - 0.92) * 0.8, 0.78 - d.x); over(col, vec4(uHot * 1.1 + uCore * 0.3, smoothstep(0.008, -0.008, tri))); }
    col += orb(p, vec2(0.0), 0.22, 4.0, uMid2, uHot2) + sparks(p, 81.0, 0.4);` },
  'sigil.echo': { pal: 'weave', body: `
    col = backdrop(p, vec2(0.2, 0.0), 1.0, 84.0); for (int i = 3; i >= 0; i--) { float k = float(i); vec2 c = vec2(0.42 - 0.34 * k, 0.24 - 0.2 * k); float f = 1.0 / (1.0 + k * 0.9); col = col * (1.0 - 0.25 * smoothstep(0.42, 0.38, length(p - c))) + orb(p, c, 0.38 - 0.035 * k, 3.0, uMid * f, uHot * f); }
    col += heat(ring(p - vec2(0.42, 0.24), 0.55, 0.007) + ring(p - vec2(0.42, 0.24), 0.75, 0.005) + ring(p - vec2(0.42, 0.24), 0.97, 0.003)) + sparks(p, 84.0, 0.3);` },
  'sigil.conversion': { pal: 'fire', pal2: 'ice', body: `
    float a = atan(p.y, p.x), r = length(p); col = backdrop(p, vec2(0.0), 0.6, 87.0) * 0.6; float s = sin(a - r * 3.6 + 0.6 * fbm(p * 3.0)); float m = smoothstep(-0.25, 0.25, s);
    float st = 0.25 + 1.5 * pow(ridge(vec2(a * 0.95 - r * 3.4, r * 2.4)), 2.0); float env = smoothstep(1.05, 0.55, r);
    col += mix(heat2(st * env), heat(st * env), m) + uCore * glow(s * r * 0.45, 0.006) * env * 0.9; col += uCore * glow(r, 0.1) + uCore * star(p, 0.45) * 0.7 + sparks(p, 87.0, 0.4);` },
  'sigil.blood_tithe': { pal: 'blood', pal2: 'gold', body: `
    col = backdrop(p, vec2(0.0, 0.1), 1.1, 90.0); over(col, drop(p, vec2(0.0, 0.06), 0.36, uMid, uHot));
    vec2 g = (p + vec2(0.0, 0.72)) * vec2(1.0, 3.2); float r = length(g); col = mix(col, uMid * 0.5 + heat(pow(ridge(vec2(r * 6.0, 1.0)), 3.0) * smoothstep(0.95, 0.3, r)), smoothstep(0.97, 0.9, r)); col += heat(ring(g, 0.5, 0.012) + ring(g, 0.78, 0.009));
    for (int i = 0; i < 5; i++) { float a = 0.5 + float(i) * 0.54; vec2 d = vec2(cos(a), sin(a)); col += heat2(glow(seg(p, vec2(0.0, 0.3) + d * 0.62, vec2(0.0, 0.3) + d * (0.8 + 0.08 * float(i % 2))), 0.012)); }
    col += sparks(p, 90.0, 0.35);` },
  'sigil.overcharge': { pal: 'lightning', pal2: 'fire', body: `
    col = backdrop(p, vec2(0.0), 1.3, 93.0); for (int i = 0; i < 8; i++) { float a = float(i) * TAU / 8.0 + 0.25; vec2 d = vec2(cos(a), sin(a)); col += bolt(p, d * 0.35, d * (0.9 + 0.25 * hash(vec2(a, 3.0))), float(i) * 1.7 + 1.0, 0.2, 0.011, i % 2 == 0 ? uMid : uMid2, i % 2 == 0 ? uHot : uHot2); }
    col += orb(p, vec2(0.0), 0.4, 7.0, uMid, uHot) + heat(pow(ridge(p * 3.6 + 6.0), 7.0) * smoothstep(0.42, 0.3, length(p)) * 2.0) + uCore * glow(length(p), 0.05) + sparks(p, 93.0, 0.7);` },
  'sigil.long_fuse': { pal: 'gold', pal2: 'fire', body: `
    col = backdrop(p, vec2(0.6, 0.45), 1.0, 96.0); float l = 9.0, s1 = 0.0; for (int k = 0; k < 40; k++) { float s = float(k) / 40.0 * 5.4, t = s + 0.135; float r0 = 0.12 + 0.13 * s, r1 = 0.12 + 0.13 * t; vec2 A = vec2(cos(s * 2.2), sin(s * 2.2)) * r0 - vec2(0.12), B = vec2(cos(t * 2.2), sin(t * 2.2)) * r1 - vec2(0.12); float d = seg(p, A, B); if (d < l) { l = d; s1 = s; } }
    float rope = smoothstep(0.05, 0.042, l); vec2 tip = vec2(cos(5.5 * 2.2), sin(5.5 * 2.2)) * (0.12 + 0.13 * 5.5) - vec2(0.12);
    col = mix(col, vec3(0.75, 0.42, 0.14) * (0.3 + 0.9 * step(0.5, fract(s1 * 7.0 + l * 9.0))) * (1.25 - l * 14.0) + uHot * smoothstep(1.6, 0.0, length(p - tip) * 2.0) * 0.7, rope);
    col += heat2(glow(length(p - tip), 0.12)) + uCore * star(p - tip, 0.6) + sparks((p - tip) * 1.3, 96.0, 1.1) * exp(-length(p - tip) * 1.4) * 2.5;` },
  'sigil.quick_hands': { pal: 'gold', pal2: 'weave', body: `
    col = backdrop(p, vec2(0.0, -0.1), 1.0, 99.0);
    for (int h = 3; h >= 0; h--) { float k = float(h), f = 1.0 / (1.0 + 1.3 * k); vec2 q = rot(-0.3 * k + 0.25) * (p + vec2(0.0, 0.55)); float d = length((q - vec2(0.0, 0.24)) * vec2(1.0, 0.8)) - 0.22; for (int i = 0; i < 5; i++) { float j = float(i) - 2.0, L = i == 0 ? 0.36 : 0.62 - 0.05 * abs(j - 0.4); vec2 a = vec2(j * 0.088, 0.34), b = a + vec2(sin(j * 0.2 - (i == 0 ? 0.55 : 0.0)), cos(j * 0.2)) * L; d = min(d, seg(q, a, b) - 0.045); } d = min(d, seg(q, vec2(0.0, 0.1), vec2(0.0, -0.6)) - 0.13); vec3 m = h == 0 ? uMid2 : uMid; vec3 t = h == 0 ? uHot2 : uHot; col = mix(col, m * 0.35 * f, smoothstep(0.006, -0.006, d) * 0.9 * f) + heatOf(glow(d, 0.011) * f, m, t); }
    col += sparks(p, 99.0, 0.45);` },
  'sigil.mirror_shard': { pal: 'ice', pal2: 'weave', body: `
    col = backdrop(p, vec2(0.0), 0.9, 102.0); vec2 m = vec2(abs(p.x), p.y); col += comet(m, vec2(0.78, 0.0), 0.0, 0.14, 0.72, 4.0, uMid2, uHot2);
    float edge = max(abs(p.x) * 2.7 + abs(p.y) * 0.95 - 0.86, abs(p.x) - 0.3 + 0.06 * sin(p.y * 9.0)); float in0 = smoothstep(0.01, -0.01, edge); float streak = smoothstep(0.1, 0.0, abs(fract((p.x + p.y * 0.5) * 2.2 + 0.2) - 0.5) - 0.12);
    col = mix(col, uMid * (0.35 + 0.6 * streak) + uHot * (0.18 + 0.4 * streak) + uCore * pow(ridge(p * 2.0 + 8.0), 9.0), in0) + heat(glow(edge * 0.4, 0.012)) + uCore * star(p - vec2(0.0, 0.0), 0.4) * 0.6 + sparks(p, 102.0, 0.3);` },
  'sigil.wave_path': { pal: 'weave', body: `
    col = backdrop(p, vec2(0.4, 0.0), 0.9, 105.0); for (int k = 0; k < 7; k++) { float f = float(k) - 3.0, y = 0.4 * sin(p.x * 4.2 + 0.5) + f * 0.085, sl = 1.68 * cos(p.x * 4.2 + 0.5); col += heatOf(glow((p.y - y) / sqrt(1.0 + sl * sl), 0.013 / (1.0 + abs(f) * 0.7)), k == 3 ? uMid : uMid * 0.8, uHot) * smoothstep(0.75, 0.55, p.x); }
    vec2 h = vec2(0.66, 0.4 * sin(0.66 * 4.2 + 0.5)); col += orb(p, h, 0.18, 2.0, uMid, uHot) + heat(glow(length(p - h), 0.08)) + sparks(p, 105.0, 0.4);` },
  'sigil.keen_weave': { pal: 'gold', pal2: 'weave', body: `
    col = backdrop(p, vec2(0.0), 0.9, 108.0); float b = abs(p.y) + 0.62 * p.x * p.x - 0.42; float in0 = smoothstep(0.01, -0.01, b); float r = length(p);
    vec3 iris = heatOf(0.25 + 1.1 * pow(ridge(vec2(atan(p.y, p.x) * 5.0, r * 2.0)), 2.0), uMid2, uHot2); vec3 ball = mix(vec3(0.02, 0.03, 0.05), iris, smoothstep(0.36, 0.34, r)); ball = mix(ball, vec3(0.0), smoothstep(0.02, 0.0, max(abs(p.x) * 3.0 + abs(p.y) * 0.75 - 0.24, 0.0)));
    col = mix(col, ball, in0) + heat(glow(b, 0.018)) + heat2(ring(p, 0.35, 0.007) * in0); for (int i = 0; i < 7; i++) { float a = PI * 0.5 + (float(i) - 3.0) * 0.33; vec2 d = vec2(cos(a), sin(a)); over(col, crystal(p, d * 0.56, a, 0.34 - 0.03 * abs(float(i) - 3.0), 0.045, float(i), uMid, uHot)); }
    col += uCore * star(p - vec2(0.1, 0.12), 0.25) + sparks(p, 108.0, 0.35);` },
  'sigil.inward_pull': { pal: 'gravity', pal2: 'gold', body: `
    float r = length(p), a = atan(p.y, p.x); col = backdrop(p, vec2(0.0), 0.9, 111.0); float s = a + 2.4 * log(r + 0.05); float arms = pow(0.5 + 0.5 * cos(s * 3.0), 5.0); col += heat(arms * (0.3 + ridge(vec2(s * 2.0, r * 3.0))) * smoothstep(1.3, 0.3, r) * 1.1);
    for (int i = 0; i < 8; i++) { float b = float(i) * TAU / 8.0 + 0.2; vec2 d = vec2(cos(b), sin(b)); over(col, crystal(p, d * (0.92 - 0.1 * float(i % 3)), b + PI + 0.5, 0.24, 0.05, b, uMid2, uHot2)); }
    col = mix(col, vec3(0.0), smoothstep(0.17, 0.15, r)) + heat(ring(p, 0.18, 0.02)) + sparks(p, 111.0, 0.5);` },
  'sigil.empower': { pal: 'gold', pal2: 'fire', body: `
    col = backdrop(p, vec2(0.0, -0.1), 1.4, 114.0); col += flame((p + vec2(0.0, 0.95)) / vec2(1.5, 1.9), 4.0, uMid, uHot) * 0.55;
    vec2 q = p + vec2(0.0, 0.08); float up = max(abs(q.x) * 0.95 + q.y - 0.62, -(abs(q.x) * 0.95 + q.y - 0.16)); up = max(up, abs(q.x) - 0.52); float dn = max(max(abs(q.x) * 0.95 + q.y - 0.04, -(abs(q.x) * 0.95 + q.y + 0.42)), abs(q.x) - 0.52);
    float d = min(up, dn); col = mix(col, uMid * 0.8 + uHot * (0.35 + 0.6 * sat(q.y + 0.4)), smoothstep(0.008, -0.008, d)) + uCore * glow(d, 0.007) * 0.8 + uCore * star(p - vec2(0.0, 0.52), 0.4) * 0.7 + sparks(p, 114.0, 0.5);` },
  'sigil.twin_cast': { pal: 'arcane', pal2: 'weave', body: `
    col = backdrop(p, vec2(0.0), 1.0, 117.0); vec2 A = vec2(-0.36, 0.22), B = vec2(0.36, -0.22); col += comet(p, A, 2.4, 0.2, 1.1, 2.0, uMid2, uHot2) * 0.7 + comet(p, B, -0.74, 0.2, 1.1, 6.0, uMid, uHot) * 0.7;
    col += orb(p, A, 0.33, 2.0, uMid2, uHot2) + orb(p, B, 0.33, 5.0, uMid, uHot) + heat(ring(p, 0.86, 0.007)) + bolt(p, A * 0.3, B * 0.3, 3.0, 0.2, 0.01, uMid, uHot) + sparks(p, 117.0, 0.4);` },
  'sigil.triple_cast': { pal: 'arcane', pal2: 'weave', body: `
    col = backdrop(p, vec2(0.0), 1.0, 120.0); col += heat(runes(p, 0.9, 21.0, 4.0) * 0.55); vec2 A = vec2(0.0, 0.44), B = vec2(-0.4, -0.26), C = vec2(0.4, -0.26);
    col += heat(glow(seg(p, A, B), 0.012) + glow(seg(p, B, C), 0.012) + glow(seg(p, C, A), 0.012)) + orb(p, A, 0.27, 1.0, uMid, uHot) + orb(p, B, 0.27, 2.0, uMid2, uHot2) + orb(p, C, 0.27, 3.0, vec3(0.75, 0.36, 0.05), vec3(1.25, 0.85, 0.25)) + sparks(p, 120.0, 0.3);` },
  'sigil.element.fire': { pal: 'fire', body: `
    col = backdrop(p, vec2(0.0, -0.4), 1.1, 5.0);
    col += flame((p + vec2(0.0, 0.88)) / vec2(1.75, 1.75), 3.0, uMid, uHot) * 0.7 + flame((p + vec2(-0.28, 0.9)) / vec2(0.9, 1.2), 8.0, uMid, uHot) * 0.5 + flame((p + vec2(0.34, 0.9)) / vec2(0.9, 1.05), 13.0, uMid, uHot) * 0.5;
    col += heat(glow(length(p * vec2(1.0, 2.0) + vec2(0.0, 1.5)), 0.16)) + sparks(p + vec2(0.0, 0.1), 5.0, 1.0);` },
  'sigil.element.ice': { pal: 'ice', body: `
    col = backdrop(p, vec2(0.0, -0.5), 1.0, 9.0); vec3 m = uMid * 0.55, h = uHot * 0.42;
    over(col, crystal(p, vec2(-0.18, -0.95), 2.15, 1.25, 0.15, 1.0, m * 0.6, h * 0.6)); over(col, crystal(p, vec2(0.2, -0.95), 1.0, 1.3, 0.16, 2.0, m * 0.6, h * 0.6));
    over(col, crystal(p, vec2(-0.12, -0.98), 1.86, 1.55, 0.19, 3.0, m, h)); over(col, crystal(p, vec2(0.14, -0.98), 1.3, 1.45, 0.18, 4.0, m, h)); over(col, crystal(p, vec2(0.0, -1.0), 1.58, 1.78, 0.25, 5.0, m * 1.4, h * 1.4));
    col += uHot * pow(fbm(p * vec2(1.4, 3.0) + 4.0), 2.0) * smoothstep(-0.2, -1.0, p.y) * 1.1 + uCore * star(p - vec2(0.02, 0.72), 0.3) * 0.7 + sparks(p, 9.0, 0.5);` },
  'sigil.element.lightning': { pal: 'lightning', pal2: 'arcane', body: `
    col = backdrop(p, vec2(0.1, 0.4), 0.7, 12.0) + uMid2 * pow(warp(p * 1.3 + 3.0, 2.0), 2.4) * smoothstep(-0.4, 1.0, p.y) * 1.1;
    col += bolt(p, vec2(0.3, 1.05), vec2(-0.12, -0.82), 2.0, 0.5, 0.017, uMid, uHot) + bolt(p, vec2(-0.55, 1.0), vec2(-0.8, -0.4), 5.0, 0.35, 0.005, uMid2, uHot2) + bolt(p, vec2(0.75, 0.9), vec2(0.62, -0.55), 9.0, 0.35, 0.005, uMid2, uHot2);
    col += heat(glow(length((p - vec2(-0.12, -0.84)) * vec2(1.0, 3.2)), 0.1)) + sparks(p, 12.0, 0.4);` },
  'sigil.element.poison': { pal: 'poison', body: `
    col = backdrop(p, vec2(0.0, -0.3), 1.0, 15.0) + uMid * pow(warp(p * 1.6 + 7.0, 2.2), 2.0) * 1.1; float s = p.y + 0.38 + 0.05 * sin(p.x * 5.0) + 0.05 * fbm(p * 4.0);
    col = mix(col, uMid * 0.35 + heat(pow(warp(p * vec2(1.6, 3.4), 1.6), 2.2) * 1.5), smoothstep(0.02, -0.02, s)) + heat(glow(s, 0.02));
    for (int i = 0; i < 9; i++) { float f = float(i); vec2 c = vec2(sin(f * 2.3) * 0.7, -0.42 + 0.15 * f); float r = 0.24 - 0.02 * f, d = length(p - c) / r; col = mix(col, col * 0.7 + uMid * 0.35 + uHot * pow(sat(d), 5.0) * 0.9 + uCore * pow(sat(1.0 - length((p - c) / r - vec2(-0.4, 0.42)) * 2.6), 2.0), smoothstep(1.02, 0.98, d)); }
    col += sparks(p, 15.0, 0.5);` },
  'sigil.element.arcane': { pal: 'arcane', pal2: 'weave', body: `
    col = backdrop(p, vec2(0.0), 1.1, 18.0); col += heat(runes(rot(0.2) * p, 0.9, 20.0, 1.0) * 0.8 + runes(rot(-0.3) * p, 0.6, 12.0, 6.0) * 0.7);
    for (int i = 0; i < 2; i++) for (int k = 0; k < 3; k++) { float a = float(k) * TAU / 3.0 + float(i) * PI / 3.0 + 0.2, b = a + TAU / 3.0; col += heat2(glow(seg(p, vec2(cos(a), sin(a)) * 0.45, vec2(cos(b), sin(b)) * 0.45), 0.009)); }
    col += orb(p, vec2(0.0), 0.2, 3.0, uMid, uHot) + uCore * star(p, 0.5) * 0.7 + sparks(p, 18.0, 0.4);` },
  'sigil.element.shadow': { pal: 'shadow', body: `
    col = backdrop(p, vec2(0.0), 1.2, 20.0); float r = length(p), a = atan(p.y, p.x); float ten = 0.5 + 0.22 * ridge(vec2(a * 2.0, 2.0)) + 0.34 * pow(noise(vec2(a * 3.2 + 1.0, r * 1.2)), 3.0);
    col += heat(smoothstep(ten + 0.35, ten - 0.05, r) * (0.3 + ridge(vec2(a * 2.4, r * 2.0 - 1.0))) * 1.1); col = mix(col, vec3(0.002, 0.0, 0.008), smoothstep(ten, ten - 0.14, r)); col += heat(glow(r - ten + 0.05, 0.016));
    vec2 e = vec2(abs(p.x), p.y); float ey = max(abs((rot(0.45) * (e - vec2(0.17, 0.05))).y) - 0.045 * (1.0 - abs(e.x - 0.17) * 6.0), abs(e.x - 0.17) - 0.13); col += (uHot * 1.6 + uCore) * smoothstep(0.012, -0.008, ey) + heat(glow(max(ey, 0.0) + 0.01, 0.008)) + sparks(p, 20.0, 0.35);` },
  'sigil.element.light': { pal: 'light', body: `
    float r = length(p), a = atan(p.y, p.x); col = backdrop(p, vec2(0.0), 1.2, 23.0); float ray = pow(0.5 + 0.5 * cos(a * 12.0), 14.0) * 0.9 + pow(0.5 + 0.5 * cos(a * 12.0 + PI), 30.0) * 0.6 + pow(noise(vec2(a * 12.0, 4.0)), 4.0); col += heat(ray * smoothstep(1.4, 0.3, r) * smoothstep(0.2, 0.4, r) * 0.95);
    col += heat(ring(p, 0.74, 0.012) + ring(p, 0.8, 0.004) + ring(p, 0.44, 0.01)); for (int i = 0; i < 12; i++) { float b = float(i) * TAU / 12.0; over(col, leaf(p, vec2(cos(b), sin(b)) * 0.3, b, 0.36, 0.06, uMid * 0.9, uHot)); }
    col += orb(p, vec2(0.0), 0.28, 5.0, uMid, uHot) + uCore * glow(r, 0.08) + sparks(p, 23.0, 0.4);` },
  'sigil.element.nature': { pal: 'nature', pal2: 'gold', body: `
    col = backdrop(p, vec2(0.0, 0.0), 1.1, 26.0) + uHot * smoothstep(0.5, 0.0, length(p - vec2(0.0, 0.1))) * 0.25; over(col, vine(rot(0.7) * p, -0.62, 0.1, 5.0, 1.0, 0.04, uMid * 0.4, uHot * 0.4)); over(col, vine(rot(-0.7) * p, -0.62, 0.1, 5.0, 3.0, 0.04, uMid * 0.4, uHot * 0.4));
    for (int i = 0; i < 9; i++) { float a = PI * 0.5 + (float(i) - 4.0) * 0.52; over(col, leaf(p, vec2(0.0, -0.12), a, 0.92, 0.17, uMid * 0.55, uHot * 0.5)); } for (int i = 0; i < 7; i++) { float a = PI * 0.5 + (float(i) - 3.0) * 0.5; over(col, leaf(p, vec2(0.0, -0.12), a, 0.62, 0.14, uMid, uHot * 0.85)); }
    col += orb(p, vec2(0.0, -0.08), 0.17, 3.0, uMid2, uHot2) + sparks(p, 26.0, 0.8);` },
  'sigil.element.blood': { pal: 'blood', body: `
    col = backdrop(p, vec2(0.0), 1.1, 29.0); float r = length(p), a = atan(p.y, p.x); float s = a + r * 2.6; col += heat(pow(0.5 + 0.5 * cos(s * 2.0), 3.0) * (0.25 + 1.1 * pow(ridge(vec2(s * 1.6, r * 3.4)), 2.0)) * smoothstep(1.1, 0.45, r) * 1.2);
    over(col, drop(p, vec2(0.0, -0.18), 0.4, uMid, uHot)); for (int i = 0; i < 6; i++) { float b = float(i) * 1.05 + 0.5; over(col, drop(p, vec2(cos(b), sin(b)) * 0.78, 0.05 + 0.03 * hash(vec2(b, 1.0)), uMid, uHot)); }
    col += sparks(p, 29.0, 0.4);` },
  'sigil.element.gravity': { pal: 'gravity', body: `
    col = backdrop(p, vec2(0.0), 1.1, 32.0); float r = length(p); for (int i = 0; i < 4; i++) { vec2 q = rot(float(i) * PI / 4.0 + 0.3) * p; col += heat(ring(q * vec2(1.0, 2.7), 0.84, 0.007) * 0.8); }
    for (int i = 0; i < 9; i++) { float a = float(i) * 0.7; vec2 c = vec2(cos(a), sin(a)) * (0.56 + 0.3 * hash(vec2(a, 5.0))); over(col, crystal(p, c, a + 2.0, 0.17, 0.06, a, vec3(0.05, 0.05, 0.09), uHot * 0.35)); }
    col += orb(p, vec2(0.0), 0.4, 8.0, uMid * 0.5, uHot * 0.8); col = mix(col, vec3(0.0, 0.0, 0.01), smoothstep(0.3, 0.12, r) * 0.9) + heat(ring(p, 0.4, 0.014)) + sparks(p, 32.0, 0.4);` },
  'sigil.fusion.spark_volley': { pal: 'weave', pal2: 'gold', body: `
    col = backdrop(p, vec2(-0.8, -0.8), 1.4, 130.0); for (int i = 0; i < 5; i++) { float k = float(i) - 2.0, a = 0.785 + k * 0.27; vec2 h = vec2(-1.0) + vec2(cos(a), sin(a)) * (1.95 - 0.13 * abs(k)); col += comet(p, h, a, 0.125, 1.5, float(i) + 2.0, abs(k) == 1.0 ? uMid2 : uMid, abs(k) == 1.0 ? uHot2 : uHot); }
    col += heat2(glow(length(p + 1.0), 0.3)) + sparks(p, 130.0, 0.6);` },
  'sigil.fusion.thunderthread': { pal: 'lightning', pal2: 'arcane', body: `
    col = backdrop(p, vec2(0.0), 0.9, 133.0) + uMid2 * pow(warp(p * 1.4, 2.0), 2.4) * 0.9; float s = 0.0; for (int k = 0; k < 6; k++) { float a = float(k) * TAU / 6.0 + 0.3, b = a + TAU * 2.0 / 6.0; vec2 A = vec2(cos(a), sin(a)) * 0.78, B = vec2(cos(b), sin(b)) * 0.78; col += bolt(p, A, B, float(k) + 1.0, 0.16, 0.009, uMid, uHot); col += orb(p, A, 0.09, float(k), uMid2, uHot2) + uCore * star(p - A, 0.16) * 0.5; }
    col += heat(glow(length(p), 0.08)) + sparks(p, 133.0, 0.5);` },
  'sigil.fusion.shatter_orb': { pal: 'weave', pal2: 'gold', body: `
    col = backdrop(p, vec2(0.0), 1.2, 136.0); for (int i = 0; i < 5; i++) { float a = float(i) * TAU / 5.0 + 0.35; vec2 d = vec2(cos(a), sin(a)); col += heat2(glow(seg(p, d * 0.3, d * 0.8), 0.022)); over(col, crystal(p, d * 0.5, a, 0.52, 0.15, float(i), uMid, uHot * 0.8)); }
    col += orb(p, vec2(0.0), 0.42, 4.0, uMid, uHot); col += heat2(pow(ridge(p * 2.6 + 3.0), 9.0) * smoothstep(0.44, 0.38, length(p)) * 2.4) + sparks(p, 136.0, 0.7);` },
  'sigil.fusion.collapsar': { pal: 'gravity', pal2: 'fire', body: `
    vec2 q = rot(0.5) * p; float r = length(q); col = backdrop(p * (1.0 - 0.08 / (r + 0.1)), vec2(0.0), 1.2, 139.0) + sparks(p, 139.0, 0.7); vec2 e = q * vec2(1.0, 2.6); float er = length(e), a = atan(e.y, e.x);
    col += mix(heat2(1.0), heat(1.0), smoothstep(0.3, 0.8, er)) * smoothstep(0.24, 0.34, er) * smoothstep(1.2, 0.4, er) * pow(ridge(vec2(a + er * 5.0, er * 5.0)), 1.6) * 1.4;
    float jet = smoothstep(0.1 + 0.05 * abs(q.y), 0.0, abs(q.x)); col += heat(jet * smoothstep(1.4, 0.1, abs(q.y)) * (0.5 + fbm(vec2(q.x * 9.0, q.y * 2.0)))) + uCore * glow(q.x, 0.007) * smoothstep(1.3, 0.0, abs(q.y)); col = mix(col, vec3(0.0), smoothstep(0.22, 0.2, r)) + heat2(ring(q, 0.225, 0.02));` },
  'sigil.fusion.mirror_lance': { pal: 'light', pal2: 'ice', body: `
    col = backdrop(p, vec2(0.0), 0.8, 142.0); vec2 P0 = vec2(-1.2, -0.75), P1 = vec2(0.62, -0.5), P2 = vec2(-0.6, 0.02), P3 = vec2(0.6, 0.45), P4 = vec2(-0.5, 1.2);
    float l = min(min(seg(p, P0, P1), seg(p, P1, P2)), min(seg(p, P2, P3), seg(p, P3, P4))); over(col, crystal(p, P1 + vec2(0.1, -0.32), 1.45, 0.66, 0.1, 1.0, uMid2 * 0.5, uHot2 * 0.6)); over(col, crystal(p, P2 + vec2(-0.1, -0.32), 1.7, 0.66, 0.1, 2.0, uMid2 * 0.5, uHot2 * 0.6)); over(col, crystal(p, P3 + vec2(0.1, -0.32), 1.45, 0.66, 0.1, 3.0, uMid2 * 0.5, uHot2 * 0.6));
    col += uCore * smoothstep(0.03, 0.0, l) * 1.4 + heat(glow(l, 0.026)) + uCore * (star(p - P1, 0.35) + star(p - P2, 0.35) + star(p - P3, 0.35)) * 0.8 + sparks(p, 142.0, 0.4);` },
  'sigil.fusion.prism_fan': { pal: 'light', body: `
    vec2 o = vec2(0.0, -0.72); col = backdrop(p, o, 1.1, 145.0); for (int i = 0; i < 3; i++) { float k = float(i) - 1.0; vec2 q = rot(PI * 0.5 - k * 0.5) * (p - o); vec3 h = i == 0 ? vec3(1.2, 0.16, 0.3) : i == 1 ? vec3(0.9, 0.8, 0.3) : vec3(0.12, 0.55, 1.3); float w = 0.045 + 0.05 * q.x; float b = step(0.0, q.x); col += b * (h * (smoothstep(w, 0.0, abs(q.y)) * (0.5 + 0.9 * fbm(vec2(q.x * 2.0, q.y * 14.0 + float(i)))) + glow(q.y, 0.035)) + uCore * smoothstep(w * 0.35, 0.0, abs(q.y)) * 0.9); }
    over(col, crystal(p, o - vec2(0.0, 0.36), PI * 0.5, 0.82, 0.24, 4.0, vec3(0.1, 0.13, 0.24), vec3(0.6, 0.7, 0.95))); col += uCore * star(p - o - vec2(0.0, 0.1), 0.5) + sparks(p, 145.0, 0.5);` },
  'sigil.fusion.twin_rune': { pal: 'arcane', pal2: 'fire', body: `
    col = backdrop(p, vec2(0.0), 1.1, 148.0); vec2 A = p - vec2(-0.3, 0.26), B = p - vec2(0.3, -0.26); col += heat(runes(A, 0.62, 14.0, 2.0) * 0.8 + glow(length(A), 0.07)) + heat2(runes(rot(0.4) * B, 0.62, 14.0, 7.0) * 0.8 + glow(length(B), 0.07));
    for (int i = 0; i < 8; i++) { float a = float(i) * TAU / 8.0 + 0.2; vec2 d = vec2(cos(a), sin(a)); over(col, crystal(A, d * 0.08, a, 0.3, 0.045, a, uMid, uHot)); over(col, crystal(B, d * 0.08, a + 0.2, 0.3, 0.045, a + 3.0, uMid2, uHot2)); } col += uCore * (star(A, 0.35) + star(B, 0.35)) * 0.7 + sparks(p, 148.0, 0.5);` },
  'sigil.fusion.starfall': { pal: 'light', pal2: 'gravity', body: `
    col = backdrop(p, vec2(-0.2, -0.2), 1.0, 151.0) + uMid2 * pow(warp(p * 1.2 + 9.0, 2.0), 2.5) * 0.7; vec2 h = vec2(-0.2, -0.22);
    for (int i = 0; i < 4; i++) { float f = float(i); vec2 c = vec2(-0.66 + 0.47 * f, 0.42 - 0.3 * f + 0.2 * sin(f * 2.2)); col += comet(p, c, -2.3, 0.045, 0.75, f, uMid2, uHot2) * 0.8; }
    col += comet(p, h, -2.3, 0.3, 2.1, 7.0, uMid, uHot) * 0.42; vec2 q = rot(0.3) * (p - h); float a = atan(q.x, q.y), sec = abs(mod(a + TAU / 10.0, TAU / 5.0) - TAU / 10.0), r = length(q);
    float s5 = r * cos(sec) + r * sin(sec) * 1.55 - 0.36; float facet = step(0.0, mod(a + TAU / 10.0, TAU / 5.0) - TAU / 10.0);
    col = mix(col, uMid * (0.7 + 0.8 * facet) + uHot * (0.25 + 0.5 * facet), smoothstep(0.01, -0.01, s5)) + heat(glow(max(s5, 0.0) + 0.012, 0.012)) + uCore * star(p - h - vec2(0.0, 0.06), 0.5) * 0.5 + sparks(p, 151.0, 0.9);` },
  'sigil.fusion.creeping_bog': { pal: 'poison', body: `
    col = backdrop(p, vec2(0.0, -0.2), 1.0, 154.0) + uMid * pow(warp(p * 1.5 + 2.0, 2.2), 2.2); vec2 g = (p + vec2(0.0, 0.42)) * vec2(1.0, 1.9); float a = atan(g.y, g.x), r = length(g), e = 0.8 + 0.22 * sin(a * 7.0 + 1.0) * noise(vec2(a * 2.0, 3.0)); col = mix(col, uMid * 0.2 + heat(pow(warp(g * 2.0, 2.0), 2.4) * 1.6), smoothstep(e, e - 0.05, r)) + heat(glow(r - e, 0.02));
    for (int i = 0; i < 5; i++) { float f = float(i), x = -0.62 + 0.31 * f, h = 0.75 + 0.3 * sin(f * 2.0); vec2 q = p - vec2(x, -0.4); float k = sat(q.y / h); q.x -= 0.2 * sin(k * 3.6 + f) * k; float d = abs(q.x) - 0.075 * (1.0 - k * 0.85); float in0 = smoothstep(0.008, -0.008, d) * step(0.0, q.y) * step(q.y, h); over(col, vec4(uMid * (0.15 + 0.5 * sat(0.5 + q.x * 9.0)) + uHot * smoothstep(-0.03, 0.0, d) * 0.7, in0)); }
    for (int i = 0; i < 3; i++) { vec2 c = vec2(-0.3 + 0.3 * float(i), -0.42 + 0.06 * float(i % 2)); col = mix(col, uHot * 1.3 + uCore * 0.4, eye(p.yx, c.yx, 0.055)); col = mix(col, vec3(0.0), eye(p, c, 0.024)); } col += sparks(p, 154.0, 0.6);` },
  'sigil.fusion.cluster_mine': { pal: 'fire', body: `
    col = backdrop(p, vec2(0.0), 1.2, 157.0); for (int i = 0; i < 4; i++) { float a = float(i) * PI * 0.5 + 0.5; vec2 c = vec2(cos(a), sin(a)) * 0.62; col += heat(glow(seg(p, vec2(0.0), c), 0.014)) + orb(p, c, 0.21, float(i) + 1.0, uMid, uHot); float rr = length(p - c); col += heat(pow(ridge(vec2(atan(p.y - c.y, p.x - c.x) * 2.0, rr * 2.0)), 3.0) * smoothstep(0.5, 0.2, rr) * 0.8); }
    float r = length(p); col = mix(col, vec3(0.03, 0.026, 0.03) * (0.6 + 1.8 * fbm(p * 7.0)) + uHot * smoothstep(0.24, 0.31, r) * 0.4, smoothstep(0.32, 0.31, r)); col += heat(pow(ridge(p * 3.4 + 4.0), 8.0) * step(r, 0.31) * 2.0) + heat(runes(p, 0.27, 8.0, 3.0) * 0.6) + uCore * star(p, 0.4) * 0.7 + sparks(p, 157.0, 0.9);` },
  'sigil.fusion.binding_glyph': { pal: 'nature', pal2: 'gold', body: `
    col = backdrop(p, vec2(0.0), 1.1, 160.0); col += heat2(runes(p, 0.86, 18.0, 5.0) * 0.75); for (int i = 0; i < 4; i++) { vec2 q = rot(float(i) * PI * 0.25 + 0.2) * p; vec4 v = vine(q, 0.0, 0.13, 5.0, float(i) * 1.7, 0.045, uMid * 0.75, uHot * 0.7); v.a *= smoothstep(0.98, 0.9, length(p)); over(col, v); }
    col += orb(p, vec2(0.0), 0.25, 2.0, uMid, uHot); float k = max(abs(p.x), abs(p.y) * 0.8); col += uCore * star(p, 0.35) * 0.6 + sparks(p, 160.0, 0.5);` },
  'sigil.fusion.halo_of_blades': { pal: 'steel', pal2: 'gold', body: `
    col = backdrop(p, vec2(0.0), 1.2, 163.0) + heat2(ring(p, 0.6, 0.014) + ring(p, 0.9, 0.006)); for (int i = 0; i < 6; i++) { float a = float(i) * TAU / 6.0 + 0.26; vec2 d = vec2(cos(a), sin(a)); over(col, crystal(p, d * 0.3, a, 0.66, 0.095, float(i), uMid, uHot)); over(col, crystal(p, d * 0.36 - vec2(-d.y, d.x) * 0.12, a + PI * 0.5, 0.24, 0.026, 2.0, vec3(0.6, 0.3, 0.05), vec3(1.2, 0.8, 0.25))); col += uCore * star(p - d * 0.95, 0.13) * 0.6; }
    col += orb(p, vec2(0.0), 0.22, 3.0, uMid2, uHot2) + sparks(p, 163.0, 0.4);` },
  'sigil.fusion.grove_warden': { pal: 'nature', body: `
    col = backdrop(p, vec2(0.0, 0.1), 1.2, 166.0); for (int s = -1; s <= 1; s += 2) for (int i = 0; i < 4; i++) { float f = float(i), sg = float(s); vec2 b = vec2(sg * (0.16 + 0.12 * f), 0.32 + 0.12 * f), t = b + vec2(sg * (0.2 - 0.05 * f), 0.3 + 0.05 * f); float d = seg(p, b, t); over(col, vec4(vec3(0.07, 0.045, 0.022) + uHot * 0.25 * sat(p.y), smoothstep(0.05, 0.035, d))); float d2 = seg(p, vec2(sg * 0.1, 0.24), vec2(sg * 0.62, 0.78)); over(col, vec4(vec3(0.07, 0.045, 0.022) + uHot * 0.25 * sat(p.y), smoothstep(0.055, 0.04, d2))); }
    for (int i = 0; i < 9; i++) { float a = -PI * 0.5 + (float(i) - 4.0) * 0.36; over(col, leaf(p, vec2(0.0, -0.05), a, 0.92, 0.15, uMid * 0.5, uHot * 0.45)); } vec2 q = p - vec2(0.0, 0.02); float face = max(abs(q.x) * (1.1 + 0.6 * sat(-q.y)) - 0.36 - 0.1 * q.y, abs(q.y) - 0.46); col = mix(col, vec3(0.06, 0.038, 0.02) * (0.5 + 1.7 * ridge(vec2(q.x * 7.0, q.y * 1.5))) + uHot * smoothstep(-0.09, 0.0, face) * 0.4, smoothstep(0.008, -0.008, face));
    vec2 e = vec2(abs(q.x), q.y); float ey = max(abs((rot(0.4) * (e - vec2(0.16, 0.1))).y) - 0.04, abs(e.x - 0.16) - 0.09); col = mix(col, uHot * 1.5 + uCore * 0.5, smoothstep(0.01, -0.01, ey)) + heat(glow(length(e - vec2(0.16, 0.1)), 0.03)) + heat(glow(seg(q, vec2(0.0, 0.42), vec2(0.0, 0.2)), 0.01)) + sparks(p, 166.0, 0.8);` },
  'sigil.fusion.storm_loom': { pal: 'arcane', pal2: 'lightning', body: `
    col = backdrop(p, vec2(0.0, 0.1), 1.0, 169.0) + uMid * pow(warp(p * 1.3 + 5.0, 2.2), 2.2) * 0.9; for (int i = 0; i < 8; i++) { float x = -0.63 + 0.18 * float(i); col += bolt(p, vec2(x, 0.72), vec2(x + 0.05 * sin(float(i)), -0.72), float(i) + 1.0, 0.09, 0.0065, i % 2 == 0 ? uMid : uMid2, i % 2 == 0 ? uHot : uHot2); }
    for (int i = 0; i < 2; i++) { float y = i == 0 ? 0.76 : -0.76; float b = max(abs(p.y - y) - 0.065, abs(p.x) - 0.85); over(col, vec4(vec3(0.16, 0.08, 0.03) * (0.5 + 1.4 * ridge(vec2(p.x * 1.6, p.y * 12.0))) + vec3(0.9, 0.55, 0.16) * smoothstep(-0.02, 0.0, b) * 0.7, smoothstep(0.006, -0.006, b))); }
    col += bolt(p, vec2(-0.95, -0.12), vec2(0.95, 0.16), 21.0, 0.26, 0.017, uMid2, uHot2) + sparks(p, 169.0, 0.6);` },
  'sigil.fusion.reaping_crescent': { pal: 'shadow', body: `
    col = backdrop(p, vec2(0.1, 0.0), 1.1, 172.0); float a = atan(p.y, p.x); for (int k = 4; k >= 1; k--) { float f = float(k); vec4 c = crescent(p, vec2(-0.02 - 0.13 * f, -0.02 - 0.09 * f), 0.72 - 0.03 * f, 0.6, 0.86, uMid * 0.7, uHot * 0.5); c.a *= 0.42 / f; over(col, c); }
    over(col, crescent(p, vec2(-0.02, -0.02), 0.78, 0.6, 0.85, uMid * 1.2, uHot * 1.1)); float d = abs(length(p + 0.02) - 0.78); col += heat(glow(d, 0.02) * smoothstep(-0.1, 0.7, dot(normalize(p + 1e-4), vec2(0.825, 0.565)))) + uCore * star(p - vec2(0.62, 0.42), 0.45) + sparks(p, 172.0, 0.5);` },
  'sigil.fusion.seeker_coil': { pal: 'weave', pal2: 'gold', body: `
    col = backdrop(p, vec2(0.3, 0.3), 1.0, 175.0); float l = 9.0, lz = 0.0; for (int k = 0; k < 46; k++) { float s = float(k) / 46.0, t = s + 0.0217; vec2 A = mix(vec2(-0.85, -0.8), vec2(0.42, 0.42), s) + rot(-0.77) * vec2(0.0, 0.34 * sin(s * 13.0) * (1.0 - 0.5 * s)), B = mix(vec2(-0.85, -0.8), vec2(0.42, 0.42), t) + rot(-0.77) * vec2(0.0, 0.34 * sin(t * 13.0) * (1.0 - 0.5 * t)); float d = seg(p, A, B); if (d < l) { l = d; lz = s; } }
    float w = 0.03 + 0.075 * lz; col = mix(col, uMid * (0.3 + 0.7 * step(0.5, fract(lz * 22.0))) + uHot * smoothstep(w * 0.4, w, l) * 0.8, smoothstep(w, w - 0.012, l)) + heat(glow(max(l - w, 0.0) + 0.02, 0.008)) * step(w, l); vec2 h = p - vec2(0.44, 0.44); over(col, leaf(p, vec2(0.28, 0.28), 0.785, 0.56, 0.2, uMid, uHot)); vec2 q = rot(0.785) * h; col = mix(col, uHot2 * 1.4 + uCore * 0.4, smoothstep(0.045, 0.03, length(vec2(q.x - 0.04, abs(q.y) - 0.075)))) + heat2(glow(length(vec2(q.x - 0.04, abs(q.y) - 0.075)), 0.014)) + sparks(p, 175.0, 0.4);` },
};
