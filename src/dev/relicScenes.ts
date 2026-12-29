import type { PaletteId } from './paintPalettes';

/** One painting per relic: the object as a distance function (`relicPaint.ts`), its light, and what surrounds it. */
export interface RelicScene {
  pal: PaletteId;
  pal2?: PaletteId;
  /** The object: GLSL statements that call `A(distance, material)`. */
  map: string;
  /** Turn and tilt of the object, in radians. */
  yaw?: number;
  pitch?: number;
  /** Light behind the object and in front of it, added to `col`. */
  back?: string;
  front?: string;
}

export const RELIC_SCENES: Record<string, RelicScene> = {
  'relic.ember_heart': { pal: 'fire', yaw: 0.35, pitch: 0.1, map: `
    float d = heart(p * 1.12) / 1.12; A(d + 0.03 * fbm3(p * 5.0) - 0.012, M_MAGMA)`,
    back: `col += flame((p + vec2(0.0, 0.25)) / vec2(0.95, 1.15), 3.0, uMid, uHot) * 0.8;` },
  'relic.frost_lattice': { pal: 'ice', yaw: 0.35, pitch: 0.2, map: `
    vec3 q = fan(p, 6.0); A(rod(q, vec3(0.0), vec3(0.0, 0.82, 0.0), 0.06, 0.035), M_CRYSTAL)
    q.x = abs(q.x); for (int i = 0; i < 3; i++) { float y = 0.28 + 0.2 * float(i), l = 0.27 - 0.06 * float(i); A(rod(q, vec3(0.0, y, 0.0), vec3(l * 0.8, y + l * 0.62, 0.0), 0.038, 0.014), M_CRYSTAL) }
    A(gem((q - vec3(0.0, 0.86, 0.0)), 6.0, 0.075, 0.14, 0.14), M_CRYSTAL) A(gem(p.xzy, 6.0, 0.24, 0.17, 0.17), M_LIGHT)` },
  'relic.stormglass_lens': { pal: 'lightning', pal2: 'arcane', yaw: -0.4, pitch: 0.12, map: `
    vec3 c = p - vec3(-0.08, 0.16, 0.0); A(ell(c, vec3(0.55, 0.55, 0.17)), M_CRYSTAL2) A(hoop(c.xzy, 0.59, 0.065), M_GOLD) A(hoop(c.xzy - vec3(0.0, 0.055, 0.0), 0.655, 0.02), M_GOLD)
    vec3 q = fan(c, 8.0); A(ball(q - vec3(0.0, 0.67, 0.0), 0.05), M_GOLD) vec3 h = c; h.xy = rot(-0.7) * h.xy;
    A(cyl(h + vec3(0.0, 0.74, 0.0), 0.08, 0.05, 0.02), M_GOLD) A(cyl(h + vec3(0.0, 0.96, 0.0), 0.055 + 0.008 * sin(h.y * 60.0), 0.2, 0.02), M_LEATHER) A(ball(h + vec3(0.0, 1.18, 0.0), 0.08), M_GOLD)`,
    front: `col += bolt(p, vec2(-0.42, 0.52), vec2(0.28, -0.2), 5.0, 0.24, 0.007, uMid, uHot) + bolt(p, vec2(0.22, 0.58), vec2(-0.3, -0.12), 9.0, 0.2, 0.004, uMid, uHot);` },
  'relic.leech_fang': { pal: 'blood', yaw: 0.3, pitch: 0.05, map: `
    float d = 9.0; vec3 a = vec3(-0.2, 0.42, 0.0); for (int i = 0; i < 9; i++) { float t = float(i + 1) / 9.0; vec3 b = vec3(-0.2 + 0.62 * t * t - 0.14 * t, 0.42 - 1.18 * t, 0.0); d = smin(d, rod(p, a, b, 0.25 * (1.0 - t + 0.111) , 0.25 * (1.0 - t) + 0.004), 0.03); a = b; } A(d, M_BONE)
    vec3 c = p - vec3(-0.2, 0.5, 0.0); A(cyl(c, 0.285, 0.1, 0.04), M_GOLD) A(hoop(c - vec3(0.0, 0.1, 0.0), 0.27, 0.035), M_GOLD) A(hoop(c + vec3(0.0, 0.1, 0.0), 0.28, 0.03), M_GOLD) A(ell(c - vec3(0.0, 0.12, 0.0), vec3(0.25, 0.12, 0.25)), M_GOLD) A(hoop((c - vec3(0.0, 0.31, 0.0)).xzy, 0.09, 0.028), M_GOLD) vec3 g = fanY(c, 5.0); A(ball(g - vec3(0.0, 0.0, 0.28), 0.06), M_CRYSTAL)
    A(smin(ball(p - vec3(0.3, -0.86, 0.0), 0.075), rod(p, vec3(0.3, -0.86, 0.0), vec3(0.29, -0.7, 0.0), 0.05, 0.005), 0.05), M_CRYSTAL)` },
  'relic.hungering_crown': { pal: 'blood', yaw: 0.3, pitch: 0.42, map: `
    float r = length(p.xz); A(max(abs(r - 0.68 - 0.06 * p.y) - 0.035, abs(p.y + 0.3) - 0.15), M_IRON) A(hoop(p + vec3(0.0, 0.45, 0.0), 0.67, 0.05), M_GOLD) A(hoop(p + vec3(0.0, 0.15, 0.0), 0.69, 0.035), M_GOLD)
    vec3 q = fanY(p, 9.0); A(rod(q, vec3(0.0, -0.2, 0.69), vec3(0.0, 0.62, 0.84), 0.1, 0.004), M_IRON) A(gem(q - vec3(0.0, -0.3, 0.73), 6.0, 0.085, 0.12, 0.12), M_CRYSTAL)
    vec3 k = fanY(vec3(rot(0.35) * p.xz, p.y).xzy, 9.0); A(rod(k, vec3(0.0, -0.18, 0.7), vec3(0.0, 0.14, 0.6), 0.055, 0.003), M_BONE)` },
  'relic.crimson_grail': { pal: 'blood', pal2: 'gold', yaw: 0.2, pitch: 0.36, map: `
    vec3 c = p - vec3(0.0, 0.34, 0.0); float cup = max(abs(ell(c, vec3(0.52, 0.62, 0.52))) - 0.03, c.y - 0.2); A(cup, M_GOLD) A(hoop(c - vec3(0.0, 0.2, 0.0), 0.5, 0.04), M_GOLD) A(max(ell(c, vec3(0.49, 0.59, 0.49)), c.y - 0.1 - 0.012 * sin(c.x * 22.0) * sin(c.z * 19.0)), M_CRYSTAL)
    A(rod(p, vec3(0.0, -0.25, 0.0), vec3(0.0, -0.78, 0.0), 0.075, 0.06), M_GOLD) A(ball(p + vec3(0.0, 0.46, 0.0), 0.14), M_CRYSTAL) A(hoop(p + vec3(0.0, 0.46, 0.0), 0.14, 0.03), M_GOLD) A(cone(p + vec3(0.0, 0.84, 0.0), 0.42, 0.08, 0.08, 0.03), M_GOLD)
    vec3 q = fanY(c, 6.0); A(gem(q - vec3(0.0, -0.08, 0.53), 5.0, 0.075, 0.13, 0.13), M_CRYSTAL) A(rod(q, vec3(0.17, 0.14, 0.44), vec3(0.0, -0.45, 0.34), 0.022, 0.014), M_GOLD)` },
  'relic.wanderer_soles': { pal: 'steel', pal2: 'weave', yaw: 0.35, pitch: 0.18, map: `
    vec3 b = p - vec3(0.08, -0.08, 0.0); float up = cone(b - vec3(-0.2, 0.06, 0.0), 0.23, 0.31, 0.46, 0.06), foot = ell(b - vec3(0.16, -0.46, 0.0), vec3(0.52, 0.22, 0.23));
    A(max(max(smin(up, foot, 0.22), -(b.y + 0.62)), -cyl(b - vec3(-0.2, 0.6, 0.0), 0.25, 0.3, 0.02)), M_LEATHER) A(box(b - vec3(0.14, -0.66, 0.0), vec3(0.55, 0.05, 0.22), 0.05), M_WOOD) A(box(b - vec3(-0.27, -0.75, 0.0), vec3(0.14, 0.07, 0.19), 0.03), M_WOOD)
    A(hoop(b - vec3(-0.2, 0.52, 0.0), 0.31, 0.045), M_GOLD) A(hoop(b - vec3(-0.2, -0.16, 0.0), 0.255, 0.035), M_GOLD) for (int i = 0; i < 4; i++) A(rod(b, vec3(-0.02 + 0.1 * float(i), -0.2 - 0.05 * float(i), 0.13), vec3(-0.02 + 0.1 * float(i), -0.2 - 0.05 * float(i), -0.13), 0.024, 0.024), M_GOLD)
    vec3 w = b; w.z = abs(w.z) - 0.27; for (int i = 0; i < 5; i++) { float f = float(i); A(plume(w - vec3(0.0, 0.0, 0.03 * f), vec3(-0.12 - 0.02 * f, -0.12, 0.0), -0.35 - 0.27 * f, 0.98 - 0.13 * f, 0.085, 0.022), M_STEEL) } A(ball(w - vec3(-0.12, -0.1, 0.02), 0.09), M_CRYSTAL2)`,
    front: `for (int i = 0; i < 5; i++) { float f = float(i); vec2 q = p - vec2(-0.75 + 0.05 * f, -0.62 + 0.09 * f); col += heat2(glow(q.y, 0.003) * smoothstep(0.35, 0.0, abs(q.x)) * 0.7); }` },
  'relic.second_breath': { pal: 'light', yaw: 0.22, pitch: 0.06, map: `
    A(heart(p * 1.95 + vec3(0.0, 0.1, 0.0)) / 1.95, M_GOLD) vec3 q = p; q.x = abs(q.x); A(gem((p - vec3(0.0, 0.02, 0.24)), 6.0, 0.12, 0.17, 0.2), M_LIGHT)
    for (int i = 0; i < 6; i++) { float f = float(i); A(plume(q + vec3(0.0, 0.0, 0.06 + 0.022 * f), vec3(0.18 + 0.03 * f, 0.02 - 0.03 * f, 0.0), 0.42 + 0.24 * f, 0.98 - 0.09 * f, 0.09, 0.022), M_STEEL) A(plume(q + vec3(0.0, 0.0, 0.02 + 0.02 * f), vec3(0.17, 0.0 - 0.03 * f, 0.0), 0.5 + 0.26 * f, 0.55 - 0.05 * f, 0.07, 0.022), M_GOLD) }
    A(hoop((p - vec3(0.0, 0.62, 0.0)).xzy, 0.17, 0.022), M_LIGHT)`,
    back: `col += heat(star(p - vec2(0.0, 0.05), 1.0) * 0.55);` },
  'relic.mana_lotus': { pal: 'gravity', pal2: 'weave', yaw: 0.2, pitch: 0.42, map: `
    vec3 c = p + vec3(0.0, 0.36, 0.0); for (int k = 0; k < 3; k++) { float f = float(k), a = 1.22 - 0.42 * f, l = 0.98 - 0.08 * f; vec3 r = c; r.xz = rot(f * 0.39) * r.xz; vec3 q = fanY(r, 8.0); vec3 u = vec3(0.0, cos(a), sin(a)), n = vec3(0.0, sin(a), -cos(a)); float y = dot(q, u) / l, z = dot(q, n) - 0.2 * y * y + 1.1 * q.x * q.x; float w = 0.27 * pow(sat(sin(PI * pow(sat(y), 0.75))), 0.8);
      A(max(max(abs(q.x) - w, abs(z) - 0.028 * (1.2 - y)), max(-y, y - 1.0) * l) * 0.6, k == 1 ? M_CRYSTAL2 : M_CRYSTAL) }
    A(ball(c - vec3(0.0, 0.3, 0.0), 0.13), M_LIGHT) vec3 g = fanY(c, 9.0); A(rod(g, vec3(0.0, 0.2, 0.06), vec3(0.0, 0.52, 0.17), 0.014, 0.008), M_GOLD) A(ball(g - vec3(0.0, 0.54, 0.18), 0.032), M_GOLD)`,
    back: `vec2 g = (p + vec2(0.0, 0.42)) * vec2(1.0, 2.0); for (int i = 0; i < 2; i++) col += heat2(ring(g, 0.92 + 0.16 * float(i), 0.006) * (0.8 - 0.3 * float(i)));` },
  'relic.glass_focus': { pal: 'steel', pal2: 'ice', yaw: 0.25, pitch: 0.3, map: `
    vec3 c = p - vec3(0.0, 0.16, 0.0); float d = max(gem(c, 8.0, 0.74, 0.62, 0.95), c.y - 0.26); A(max(d, gem(vec3(rot(0.39) * c.xz, c.y).xzy, 8.0, 0.8, 0.52, 1.0)), M_CRYSTAL2)
    vec3 q = fanY(c, 4.0); A(rod(q, vec3(0.0, -0.98, 0.05), vec3(0.0, -0.1, 0.72), 0.035, 0.045), M_GOLD) A(ball(q - vec3(0.0, 0.02, 0.73), 0.065), M_GOLD) A(cone(c + vec3(0.0, 1.0, 0.0), 0.2, 0.09, 0.09, 0.03), M_GOLD)`,
    back: `col += heat2(star(p - vec2(0.0, 0.12), 0.9) * 0.6);`, front: `col += uCore * star(p - vec2(-0.3, 0.36), 0.35) * 0.9;` },
  'relic.echo_chime': { pal: 'arcane', pal2: 'gold', yaw: 0.3, pitch: 0.2, map: `
    A(cyl(p - vec3(0.0, 0.52, 0.0), 0.52, 0.055, 0.03), M_GOLD) A(cone(p - vec3(0.0, 0.62, 0.0), 0.36, 0.1, 0.06, 0.03), M_GOLD) A(hoop((p - vec3(0.0, 0.84, 0.0)).xzy, 0.11, 0.028), M_GOLD) A(gem((p + vec3(0.0, 0.5, 0.0)), 6.0, 0.15, 0.2, 0.32), M_LIGHT) A(rod(p, vec3(0.0, 0.5, 0.0), vec3(0.0, -0.4, 0.0), 0.012, 0.012), M_GOLD)
    for (int i = 0; i < 6; i++) { float f = float(i), a = f * TAU / 6.0 + 0.3; vec3 c = p - vec3(cos(a) * 0.4, 0.0, sin(a) * 0.4); float l = 0.34 + 0.055 * f; A(rod(c, vec3(0.0, 0.5, 0.0), vec3(0.0, 0.34, 0.0), 0.01, 0.01), M_GOLD) A(max(cyl(c - vec3(0.0, 0.34 - l, 0.0), 0.075, l, 0.02), -cyl(c - vec3(0.0, 0.3 - 2.0 * l, 0.0), 0.05, 0.2, 0.01)), M_STEEL) }`,
    back: `for (int i = 0; i < 4; i++) col += heat(ring(p + vec2(0.0, 0.3), 0.55 + 0.19 * float(i), 0.006) * (0.9 - 0.18 * float(i)));` },
  'relic.prism_shard': { pal: 'weave', yaw: 0.5, pitch: 0.12, map: `
    vec3 q = fan(vec3(p.x, -p.y - 0.1, p.z), 3.0); A(slab(q.y - 0.44, p.z, 0.2, 0.02), M_CRYSTAL)`,
    back: `vec2 l = rot(0.28) * (p - vec2(-0.2, 0.0)); col += step(l.x, 0.0) * (uCore * smoothstep(0.035, 0.0, abs(l.y)) * 1.2 + heat(glow(l.y, 0.02)));
    for (int i = 0; i < 7; i++) { float k = float(i) / 6.0; vec2 d = rot(-0.34 + (k - 0.5) * 0.62) * (p - vec2(0.12, 0.0)); vec3 hue = clamp(abs(fract(k * 0.8 + vec3(0.0, 0.66, 0.33)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); col += (hue * hue * 1.5 + 0.04) * step(0.0, d.x) * (glow(d.y, 0.02) + smoothstep(0.045, 0.0, abs(d.y))) * 0.8; }`,
    front: `col += uCore * star(p - vec2(-0.05, 0.42), 0.5) * 0.7;` },
  'relic.hoarders_purse': { pal: 'gold', yaw: 0.25, pitch: 0.25, map: `
    vec3 c = p - vec3(-0.08, 0.06, 0.0); float a = atan(c.x, c.z), wr = 0.018 * sin(a * 11.0); float bag = smin(ell(c + vec3(0.0, 0.3, 0.0), vec3(0.6, 0.5, 0.52)), cone(c - vec3(0.0, 0.18, 0.0), 0.36, 0.15, 0.17, 0.04), 0.18) + wr * sat(c.y * 1.6 + 0.6); A(max(bag, -c.y - 0.74) * 0.8, M_LEATHER)
    A((max(abs(length(c.xz) - 0.13 - 0.55 * (c.y - 0.34) - 0.05 * sin(a * 7.0)) - 0.025, abs(c.y - 0.5) - 0.17)) * 0.6, M_LEATHER) A(hoop(c - vec3(0.0, 0.34, 0.0), 0.18, 0.04), M_GOLD) A(ball(c - vec3(0.04, 0.33, 0.22), 0.065), M_GOLD) A(rod(c, vec3(0.05, 0.32, 0.23), vec3(0.18, 0.05, 0.46), 0.022, 0.022), M_GOLD) A(gem(c - vec3(0.19, -0.02, 0.5), 6.0, 0.06, 0.09, 0.12), M_CRYSTAL)
    for (int i = 0; i < 9; i++) { float f = float(i); vec3 q = p - vec3(-0.5 + 0.145 * f, -0.7 + 0.05 * mod(f, 3.0), 0.5 + 0.14 * sin(f * 2.0)); q.xy = rot(0.5 * sin(f * 2.3)) * q.xy; q.yz = rot(-0.5 + 0.35 * cos(f * 3.1)) * q.yz; A(max(cyl(q, 0.17, 0.03, 0.012), -cyl(q - vec3(0.0, 0.04, 0.0), 0.12, 0.022, 0.005)), M_GOLD) }`,
    front: `col += uCore * star(p - vec2(0.44, -0.34), 0.16) * 0.5;` },
  'relic.swift_weave': { pal: 'nature', pal2: 'gold', yaw: 0.3, pitch: 0.75, map: `
    float a = atan(p.x, p.z), r = length(p.xz); for (int i = 0; i < 3; i++) { float f = a * 3.0 + float(i) * TAU / 3.0; vec2 c = vec2(0.68 + 0.13 * sin(f), 0.12 * cos(f)); A((length(vec2(r, p.y) - c) - 0.088 - 0.007 * sin(a * 44.0 + f * 3.0 + 9.0 * (p.y - c.y))) * 0.6, i == 0 ? M_CRYSTAL : i == 1 ? M_CLOTH : M_GOLD) }
    vec3 k = p - vec3(0.0, 0.0, 0.7); A(gem(k.xzy, 6.0, 0.2, 0.16, 0.16), M_CRYSTAL) A(hoop(k.xzy, 0.19, 0.035), M_GOLD)`,
    back: `for (int i = 0; i < 3; i++) { float f = float(i); vec2 q = rot(0.4 + 0.2 * f) * p; col += heat(glow(q.y + 0.25 * sin(q.x * 3.0 + f * 2.0), 0.005) * 0.8); }` },
  'relic.thorn_mantle': { pal: 'poison', pal2: 'nature', yaw: 0.3, pitch: 0.15, map: `
    vec3 c = p; float a = atan(c.x, c.z), r = length(c.xz * vec2(1.0, 1.25)), rr = 0.24 + 0.5 * pow(sat((0.42 - c.y) / 1.25), 0.62) + 0.04 * sin(a * 9.0) * sat(0.5 - c.y); float cape = max(abs(r - rr) - 0.03, max(c.y - 0.42, -c.y - 0.82 - 0.07 * sin(a * 9.0 + 1.0))); cape = max(cape, 0.2 * sat(0.5 - c.y) + 0.02 - length(vec2(a, 0.0)) * r); A(cape * 0.6, M_CLOTH)
    float n = length(vec2(length(c.xz) - 0.33 - 0.04 * sin(a * 4.0), c.y - 0.44 - 0.04 * cos(a * 4.0))); A((n - 0.06) * 0.8, M_WOOD) A((length(vec2(length(c.xz) - 0.33 + 0.05 * sin(a * 4.0), c.y - 0.44 + 0.05 * cos(a * 5.0))) - 0.045) * 0.8, M_WOOD)
    vec3 q = fanY(c, 11.0); A(rod(q, vec3(0.0, 0.46, 0.34), vec3(0.04, 0.86, 0.56), 0.055, 0.003), M_BONE) vec3 q2 = fanY(vec3(rot(0.28) * c.xz, c.y).xzy, 11.0); A(rod(q2, vec3(0.0, 0.42, 0.34), vec3(-0.03, 0.44, 0.64), 0.045, 0.003), M_BONE) A(gem(c - vec3(0.0, 0.28, 0.4), 6.0, 0.1, 0.14, 0.18), M_LIGHT)` },
  'relic.titan_heart': { pal: 'blood', pal2: 'gold', yaw: 0.35, pitch: 0.08, map: `
    vec3 c = p * 1.02 + vec3(0.0, 0.04, 0.0); float d = heart(c); A(d, M_CRYSTAL) A(max(d - 0.045, abs(c.x) - 0.06), M_IRON) A(max(d - 0.045, abs(c.y - 0.12) - 0.06), M_IRON) A(max(d - 0.06, abs(abs(c.x) - 0.075) - 0.014), M_GOLD) A(max(d - 0.06, abs(abs(c.y - 0.12) - 0.075) - 0.014), M_GOLD)
    vec3 q = vec3(abs(c.x), c.y, abs(c.z)); A(ball(q - vec3(0.42, 0.12, 0.42), 0.045), M_GOLD) A(cyl((c - vec3(0.0, 0.12, 0.45)).xzy, 0.17, 0.05, 0.025), M_GOLD) A(ball(c - vec3(0.0, 0.12, 0.48), 0.11), M_LIGHT) A(hoop((c - vec3(0.0, 0.72, 0.0)).xzy, 0.12, 0.035), M_GOLD)`,
    back: `for (int i = 0; i < 3; i++) col += heat(ring(p, 0.86 + 0.13 * float(i), 0.006) * (0.8 - 0.22 * float(i)));` },
  'relic.void_battery': { pal: 'shadow', pal2: 'arcane', yaw: 0.35, pitch: 0.22, map: `
    vec3 c = p; c.y = abs(c.y); A(cyl(c - vec3(0.0, 0.66, 0.0), 0.46, 0.1, 0.04), M_IRON) A(hoop(c - vec3(0.0, 0.56, 0.0), 0.44, 0.035), M_GOLD) A(cone(c - vec3(0.0, 0.83, 0.0), 0.3, 0.14, 0.08, 0.03), M_IRON) A(hoop(c - vec3(0.0, 0.77, 0.0), 0.3, 0.03), M_GOLD)
    vec3 q = fanY(p, 5.0); A(rod(q, vec3(0.0, -0.6, 0.42), vec3(0.0, 0.6, 0.42), 0.035, 0.035), M_GOLD) A(rod(c, vec3(0.0, 0.6, 0.0), vec3(0.0, 0.36, 0.0), 0.1, 0.015), M_STEEL) A(ball(p, 0.27), M_VOID)
    vec3 r = p; r.xy = rot(0.5) * r.xy; A(hoop(r, 0.35, 0.016), M_LIGHT) r.yz = rot(1.1) * r.yz; A(hoop(r, 0.32, 0.012), M_LIGHT)`,
    front: `for (int i = 0; i < 4; i++) { float f = float(i); col += bolt(p, vec2(0.18 * sin(f * 2.4), 0.24 * cos(f * 2.4)), vec2(0.2 * sin(f * 5.0), f < 2.0 ? 0.5 : -0.52), f + 2.0, 0.14, 0.003, uMid2, uHot2) * 0.7; }` },
  'relic.phase_anklet': { pal: 'weave', pal2: 'ice', yaw: 0.3, pitch: 0.55, map: `
    A(hoop(p - vec3(0.0, 0.1, 0.0), 0.72, 0.075), M_STEEL) A(hoop(p - vec3(0.0, 0.2, 0.0), 0.73, 0.022), M_LIGHT) A(hoop(p - vec3(0.0, 0.0, 0.0), 0.73, 0.022), M_LIGHT) vec3 q = fanY(p, 8.0); A(hoop((q - vec3(0.0, -0.06, 0.74)).xzy, 0.05, 0.015), M_GOLD) A(gem(q - vec3(0.0, -0.33, 0.75), 6.0, 0.095, 0.13, 0.26), M_CRYSTAL) A(gem((q - vec3(0.0, 0.1, 0.78)), 4.0, 0.075, 0.09, 0.09), M_CRYSTAL2)`,
    back: `vec2 g = p * vec2(1.0, 1.75); for (int i = 1; i < 5; i++) { float f = float(i); col += heat2(ring(g - vec2(0.11 * f, 0.17 * f), 0.7, 0.007) * (0.9 - 0.18 * f)); }` },
  'relic.weaver_spindle': { pal: 'weave', pal2: 'gold', yaw: 0.2, pitch: 0.12, map: `
    vec3 c = p; c.xy = rot(0.42) * c.xy; A(rod(c, vec3(0.0, -0.95, 0.0), vec3(0.0, 0.9, 0.0), 0.03, 0.05), M_WOOD) A(ell(c - vec3(0.0, 0.16, 0.0), vec3(0.3, 0.46, 0.3)) - 0.014 * abs(sin(c.y * 62.0 + atan(c.x, c.z))), M_CRYSTAL)
    A(cyl(c + vec3(0.0, 0.42, 0.0), 0.38, 0.055, 0.03), M_GOLD) A(hoop(c + vec3(0.0, 0.42, 0.0), 0.39, 0.035), M_GOLD) vec3 q = fanY(c, 6.0); A(ball(q - vec3(0.0, -0.36, 0.25), 0.05), M_CRYSTAL2) A(cone(c - vec3(0.0, 0.88, 0.0), 0.08, 0.02, 0.09, 0.02), M_GOLD) A(cone(c + vec3(0.0, 0.85, 0.0), 0.02, 0.07, 0.12, 0.02), M_STEEL)`,
    back: `col += heat(glow(p.y - 0.32 * sin(p.x * 2.6 + 0.6) - 0.1, 0.008) + glow(p.y + 0.3 * sin(p.x * 2.1 + 1.6), 0.004));`,
    front: `col += heat(glow(length(vec2(max(abs(p.x - 0.66) - 0.34, 0.0), p.y - 0.12 - 0.22 * sin((p.x - 0.3) * 4.6))), 0.007));` },
  'relic.weaver_shuttle': { pal: 'weave', pal2: 'gold', yaw: 0.25, pitch: 0.7, map: `
    vec3 c = p; c.xz = rot(-0.45) * c.xz; float t = sat(1.0 - abs(c.x) / 1.0); float hull = max(length(vec2(c.y * 1.2, c.z)) - 0.31 * pow(t, 0.6), abs(c.x) - 0.99); A(max(max(hull * 0.7, c.y - 0.13), -box(c - vec3(0.0, 0.1, 0.0), vec3(0.42, 0.2, 0.15), 0.06)), M_WOOD)
    vec3 e = vec3(abs(c.x), c.yz); A(rod(e, vec3(0.8, 0.0, 0.0), vec3(1.04, 0.0, 0.0), 0.115, 0.01), M_STEEL) A(max(max(abs(hull) - 0.02, abs(e.x - 0.56) - 0.03), c.y - 0.14) * 0.7, M_GOLD) A(cyl(c.yxz, 0.125 + 0.008 * sin(c.x * 90.0), 0.3, 0.02), M_LIGHT) A(cyl(c.yxz, 0.03, 0.44, 0.01), M_GOLD) A(cyl(e.yxz - vec3(0.0, 0.32, 0.0), 0.15, 0.02, 0.01), M_GOLD)`,
    back: `for (int i = 0; i < 7; i++) { float f = float(i); col += heat(glow((rot(1.15) * p).y - 0.9 + 0.3 * f, 0.0035) * 0.7); }` },
  'relic.weaver_thimble': { pal: 'weave', pal2: 'gold', yaw: 0.3, pitch: 0.28, map: `
    vec3 c = p - vec3(-0.06, -0.06, 0.0); float d = smin(cone(c, 0.5, 0.38, 0.45, 0.05), ell(c - vec3(0.0, 0.42, 0.0), vec3(0.385, 0.24, 0.385)), 0.06); float row = floor(c.y / 0.13); vec3 k = c; k.xz = rot(row * 0.14) * k.xz; vec3 q = fanY(k, 16.0); float pit = length(vec3(q.x, mod(c.y, 0.13) - 0.065, length(c.xz) - 0.5 + 0.13 * (c.y + 0.45))) - 0.045; if (c.y > -0.13 && c.y < 0.5) d = max(d, -pit); A(d * 0.8, M_GOLD)
    A(hoop(c + vec3(0.0, 0.42, 0.0), 0.5, 0.05), M_GOLD) A(hoop(c + vec3(0.0, 0.2, 0.0), 0.475, 0.022), M_LIGHT) vec3 g = fanY(c, 8.0); A(gem(g - vec3(0.0, -0.31, 0.49), 4.0, 0.045, 0.06, 0.06), M_CRYSTAL)
    A(max(rod(p, vec3(0.95, 0.9, 0.35), vec3(-0.72, -0.8, 0.75), 0.05, 0.004), -ell(p - vec3(0.86, 0.81, 0.37), vec3(0.03, 0.06, 0.2))), M_STEEL)`,
    front: `vec2 q = p - vec2(0.82, 0.78); col += heat(glow(q.y + 0.35 * sin(q.x * 3.6), 0.006) * smoothstep(0.15, -0.1, q.x) * smoothstep(-1.9, -0.6, q.x));` },
  'relic.pilgrim_censer': { pal: 'fire', pal2: 'gold', yaw: 0.25, pitch: 0.12, map: `
    vec3 c = p + vec3(0.0, 0.32, 0.0); float s = abs(ball(c, 0.44)) - 0.025; vec3 q = fanY(c, 7.0); s = max(s, -rod(q, vec3(0.0, 0.1, 0.2), vec3(0.0, 0.1, 0.8), 0.095, 0.095)); vec3 q2 = fanY(vec3(rot(0.45) * c.xz, c.y).xzy, 7.0); s = max(s, -rod(q2, vec3(0.0, 0.2, 0.1), vec3(0.0, 0.7, 0.5), 0.05, 0.05)); A(s * 0.9, M_GOLD)
    A(ball(c + vec3(0.0, 0.06, 0.0), 0.27), M_LIGHT) A(hoop(c + vec3(0.0, 0.05, 0.0), 0.46, 0.035), M_GOLD) A(cone(c + vec3(0.0, 0.52, 0.0), 0.24, 0.1, 0.07, 0.02), M_GOLD) A(cone(c - vec3(0.0, 0.52, 0.0), 0.16, 0.03, 0.11, 0.02), M_GOLD) A(ball(c - vec3(0.0, 0.66, 0.0), 0.05), M_GOLD)
    vec3 t = fanY(c, 3.0); vec3 a = vec3(0.0, 0.0, 0.46), b = vec3(0.0, 1.2, 0.04), u = normalize(b - a); float l = dot(t - a, u); if (l > -0.1 && l < 1.35) { float i = floor(l / 0.1); vec3 m = t - a - u * (i + 0.5) * 0.1; vec3 n = normalize(vec3(mod(i, 2.0), 0.0, 1.0 - mod(i, 2.0))); float h = dot(m, u), w = mod(i, 2.0) < 0.5 ? m.x : dot(m, normalize(cross(u, vec3(1.0, 0.0, 0.0)))), o = mod(i, 2.0) < 0.5 ? dot(m, normalize(cross(u, vec3(1.0, 0.0, 0.0)))) : m.x; A(length(vec2(length(vec2(h * 0.75, w)) - 0.045, o)) - 0.013, M_GOLD) } A(hoop((c - vec3(0.0, 1.26, 0.0)).xzy, 0.08, 0.022), M_GOLD)`,
    front: `float n = fbm(vec2(p.x * 2.2 + 0.6 * sin(p.y * 3.0), p.y * 1.3 - 2.0)); col += (uMid * 0.25 + 0.05) * pow(n, 2.0) * smoothstep(0.7, 0.1, abs(p.x - 0.2 * sin(p.y * 4.0))) * smoothstep(-0.2, 0.6, p.y) * 2.2;` },
  'relic.pilgrim_staff': { pal: 'fire', pal2: 'gold', yaw: 0.2, pitch: 0.08, map: `
    vec3 c = p; c.xy = rot(0.36) * c.xy; c.x += 0.02 * sin(c.y * 7.0); A(rod(c, vec3(0.0, -1.05, 0.0), vec3(0.0, 0.42, 0.0), 0.05, 0.068) * 0.9, M_WOOD) vec3 k = c - vec3(0.24, 0.42, 0.0); float h = length(vec2(length(k.xy) - 0.24, k.z)) - 0.066; vec2 u = k.xy; h = max(h, dot(u, vec2(0.45, -0.9))); A(h, M_WOOD) A(ball(k - vec3(0.21, 0.09, 0.0), 0.085), M_GOLD)
    A(cyl(c - vec3(0.0, 0.3, 0.0), 0.085, 0.07, 0.02), M_GOLD) A(cyl(c - vec3(0.0, -0.1, 0.0), 0.078, 0.16, 0.02) - 0.008 * sin(c.y * 70.0), M_LEATHER) A(cone(c + vec3(0.0, 0.98, 0.0), 0.02, 0.085, 0.1, 0.02), M_STEEL)
    vec3 l = p - vec3(0.6, 0.02, 0.0); A(rod(l, vec3(0.0, 0.62, 0.0), vec3(0.0, 0.3, 0.0), 0.014, 0.014), M_GOLD) A(ball(l, 0.13), M_LIGHT) A(cone(l - vec3(0.0, 0.25, 0.0), 0.2, 0.05, 0.07, 0.02), M_GOLD) A(cyl(l + vec3(0.0, 0.22, 0.0), 0.17, 0.03, 0.015), M_GOLD) vec3 q = fanY(l, 5.0); A(rod(q, vec3(0.0, -0.2, 0.16), vec3(0.0, 0.2, 0.16), 0.016, 0.016), M_GOLD)` },
  'relic.pilgrim_cowl': { pal: 'fire', pal2: 'gold', yaw: 0.35, pitch: 0.05, map: `
    vec3 c = p - vec3(0.0, 0.2, 0.0); float a = atan(c.x, c.z); vec3 h = c; h.z += 0.12 * sat(c.y); float hood = smin(ell(h, vec3(0.47, 0.6, 0.52)), rod(c, vec3(0.0, 0.4, -0.15), vec3(0.05, 0.66, -0.42), 0.25, 0.05), 0.2); float cape = ell(c + vec3(0.0, 0.95, 0.0), vec3(0.86, 0.62, 0.6)) + 0.02 * sin(a * 13.0); float d = smin(hood, cape, 0.24) + 0.012 * sin(c.y * 13.0 + 5.0 * abs(c.x)); float hole = ell(c - vec3(0.0, -0.03, 0.42), vec3(0.3, 0.44, 0.5));
    A(max(max(d, -hole), -c.y - 1.12) * 0.75, M_CLOTH) A(max(abs(d) - 0.03, abs(hole) - 0.035) * 0.7, M_GOLD) A(ball(vec3(abs(c.x), c.yz) - vec3(0.105, 0.0, 0.06), 0.034), M_LIGHT) A(gem(c - vec3(0.0, -0.52, 0.5), 6.0, 0.11, 0.13, 0.16), M_CRYSTAL) A(hoop((c - vec3(0.0, -0.52, 0.5)).xzy, 0.12, 0.028), M_GOLD)` },
  'relic.chorus_bell': { pal: 'ice', pal2: 'steel', yaw: 0.3, pitch: 0.08, map: `
    vec3 c = p; c.xy = rot(-0.22) * c.xy; float y = sat((0.42 - c.y) / 0.95), rr = 0.27 + 0.15 * y + 0.24 * pow(y, 4.0); float d = max(abs(length(c.xz) - rr) - 0.035, max(c.y - 0.42, -c.y - 0.53)); d = min(d, max(ell(c - vec3(0.0, 0.41, 0.0), vec3(0.305, 0.2, 0.305)), 0.41 - c.y)); A(d * 0.7, M_STEEL)
    A(hoop(c + vec3(0.0, 0.5, 0.0), 0.67, 0.045), M_GOLD) A(hoop(c + vec3(0.0, 0.16, 0.0), 0.43, 0.024), M_GOLD) A(hoop(c - vec3(0.0, 0.3, 0.0), 0.315, 0.024), M_GOLD) A(hoop((c - vec3(0.0, 0.72, 0.0)).xzy, 0.13, 0.04), M_GOLD) A(ball(c + vec3(0.0, 0.68, 0.0), 0.13), M_LIGHT)
    vec3 q = fanY(c, 12.0); A(rod(q, vec3(0.0, -0.5, 0.67), vec3(0.0, -0.8, 0.68), 0.05, 0.003), M_CRYSTAL) vec3 g = fanY(c, 6.0); A(gem(g - vec3(0.0, 0.07, 0.37), 4.0, 0.065, 0.13, 0.13), M_CRYSTAL)`,
    back: `for (int i = 0; i < 3; i++) col += heat(ring(p + vec2(0.0, 0.35), 0.75 + 0.2 * float(i), 0.005) * (0.8 - 0.22 * float(i)));` },
  'relic.chorus_horn': { pal: 'ice', pal2: 'lightning', yaw: 0.25, pitch: 0.2, map: `
    float d = 9.0, ri = 0.0; p = p * 1.3 + vec3(0.36, -0.02, 0.0); vec3 a = vec3(-0.88, 0.5, 0.0); for (int i = 1; i <= 12; i++) { float t = float(i) / 12.0, g = 2.75 + 2.7 * t; vec3 b = vec3(0.1 + 0.95 * cos(g) * (1.0 - 0.18 * t), 0.32 + 0.86 * sin(g) * 1.0, 0.16 * t); float r0 = 0.05 + 0.2 * pow(t, 1.5), r1 = r0 + 0.02; if (i > 1) d = smin(d, rod(p, a, b, 0.05 + 0.2 * pow(t - 0.083, 1.5), r0), 0.02); if (i == 5 || i == 8 || i == 11) A(rod(p, mix(a, b, 0.45), b, r0 + 0.018, r0 + 0.026), M_GOLD) a = b; }
    vec3 m = p - a; vec3 u = normalize(vec3(0.52, 0.85, 0.06)); float h = dot(m, u), r = length(m - u * h), w = 0.25 + 0.28 * pow(sat(h / 0.32), 2.0); A(max(abs(r - w) - 0.022, abs(h - 0.13) - 0.19) * 0.7, M_BONE) A(length(vec2(r - 0.53, h - 0.32)) - 0.035, M_GOLD) A(d, M_BONE) gDist /= 1.3;`,
    front: `vec2 m = vec2(0.4, 0.42); for (int i = 0; i < 4; i++) { float f = float(i); col += bolt(p, m - vec2(0.1, 0.05), m + vec2(cos(0.1 + 0.5 * f), sin(0.1 + 0.5 * f)) * 0.75, f + 3.0, 0.2, 0.005, uMid2, uHot2); }` },
  'relic.chorus_drum': { pal: 'ice', pal2: 'shadow', yaw: 0.3, pitch: 0.55, map: `
    vec3 c = p + vec3(0.0, 0.06, 0.0); A(cyl(c, 0.6 + 0.05 * (1.0 - c.y * c.y * 4.0), 0.44, 0.03), M_WOOD) A(cyl(c, 0.64, 0.47, 0.02), abs(c.y) < 0.4 ? M_WOOD : M_PAPER) vec3 e = vec3(c.x, abs(c.y), c.z); A(hoop(e - vec3(0.0, 0.42, 0.0), 0.67, 0.05), M_STEEL) vec3 q = fanY(c, 10.0); q.x = abs(q.x); A(rod(q, vec3(0.0, 0.38, 0.7), vec3(0.215, -0.38, 0.67), 0.02, 0.02), M_GOLD) A(ball(q - vec3(0.0, 0.42, 0.72), 0.045), M_GOLD)
    float s = length(c.xz); vec3 t = fanY(c, 6.0); A(max(min(abs(s - 0.42) - 0.014, min(abs(s - 0.13) - 0.014, max(abs(t.x) - 0.013, abs(t.z - 0.27) - 0.12))), abs(c.y - 0.47) - 0.012), M_LIGHT)`,
    front: `vec2 g = (p - vec2(0.0, 0.32)) * vec2(1.0, 1.85); for (int i = 0; i < 3; i++) col += heat(ring(g - vec2(0.0, 0.14 + 0.2 * float(i)), 0.42 + 0.13 * float(i), 0.006) * (0.75 - 0.2 * float(i)));` },
  'relic.hoard_coin': { pal: 'gold', pal2: 'blood', yaw: 0.5, pitch: 0.12, map: `
    float r = length(p.xy); vec3 q = fan(p, 5.0); float edge = 0.012 * cos(atan(p.x, p.y) * 60.0); float d = slab(r - 0.8 + edge, p.z, 0.1, 0.02); d = max(d, -slab(abs(r - 0.6) - 0.1, abs(p.z) - 0.1, 0.03, 0.01)); d = max(d, -slab(r - 0.44, abs(p.z) - 0.1, 0.03, 0.01)); A(d, M_GOLD)
    float st = dot(vec2(abs(q.x), q.y), normalize(vec2(0.8, 0.36))) - 0.15; A(slab(st, abs(p.z) - 0.08, 0.045, 0.015), M_GOLD) A(gem((p - vec3(0.0, 0.0, 0.12)).xzy, 6.0, 0.13, 0.08, 0.08), M_CRYSTAL2) vec3 k = fan(vec3(rot(0.31) * p.xy, p.z), 10.0); A(ball(vec3(k.xy, abs(p.z)) - vec3(0.0, 0.6, 0.075), 0.045), M_GOLD)`,
    front: `col += uCore * star(p - vec2(-0.36, 0.52), 0.22) * 0.55;` },
  'relic.hoard_ledger': { pal: 'gold', pal2: 'blood', yaw: 0.55, pitch: 0.35, map: `
    vec3 c = p * 1.08; c.xy = rot(-0.14) * c.xy; vec3 e = vec3(c.xy, abs(c.z)); A(box(e - vec3(0.0, 0.0, 0.21), vec3(0.62, 0.8, 0.045), 0.03), M_LEATHER) A(box(c + vec3(0.6, 0.0, 0.0), vec3(0.05, 0.8, 0.24), 0.05), M_LEATHER) A(box(c - vec3(0.0, 0.0, 0.0), vec3(0.58, 0.75, 0.18), 0.01) + 0.004 * sin(c.z * 150.0), M_PAPER)
    vec3 k = vec3(abs(c.x - 0.02) - 0.48, abs(c.y) - 0.67, e.z - 0.23); A(max(box(k, vec3(0.17, 0.17, 0.045), 0.02), -(k.x + k.y) * 0.7), M_GOLD) A(box(vec3(c.x + 0.62, abs(c.y) - 0.42, c.z), vec3(0.06, 0.04, 0.27), 0.02), M_GOLD)
    vec3 f = c - vec3(0.02, 0.0, 0.26); A(hoop(f.xzy, 0.3, 0.025), M_GOLD) A(gem(f.xzy, 6.0, 0.17, 0.09, 0.09), M_CRYSTAL2) vec3 g = fan(f, 8.0); A(rod(g, vec3(0.0, 0.18, 0.0), vec3(0.0, 0.42, 0.0), 0.022, 0.005), M_GOLD) A(box(c - vec3(0.62, 0.0, 0.0), vec3(0.035, 0.12, 0.29), 0.02), M_GOLD) A(ball(c - vec3(0.62, 0.0, 0.29), 0.075), M_GOLD) A(box(c - vec3(-0.2, -0.82, 0.02), vec3(0.05, 0.16, 0.008), 0.005), M_CLOTH)` },
  'relic.hoard_scale': { pal: 'gold', pal2: 'weave', yaw: 0.25, pitch: 0.16, map: `
    A(rod(p, vec3(0.0, -0.8, 0.0), vec3(0.0, 0.62, 0.0), 0.05, 0.04), M_GOLD) A(cone(p + vec3(0.0, 0.84, 0.0), 0.36, 0.1, 0.07, 0.02), M_GOLD) A(ball(p + vec3(0.0, 0.25, 0.0), 0.1), M_GOLD) A(ball(p - vec3(0.0, 0.62, 0.0), 0.09), M_GOLD) A(gem(p - vec3(0.0, 0.84, 0.0), 6.0, 0.07, 0.15, 0.12), M_CRYSTAL2)
    vec3 b = p - vec3(0.0, 0.6, 0.0); b.xy = rot(0.2) * b.xy; b.y -= 0.06 * cos(b.x * 3.6); A(rod(b, vec3(-0.72, 0.0, 0.0), vec3(0.72, 0.0, 0.0), 0.034, 0.034) * 0.9, M_GOLD)
    for (int i = 0; i < 2; i++) { float s = i == 0 ? -1.0 : 1.0; vec3 t = vec3(0.7 * s, 0.6 - 0.145 * s - 0.05, 0.0), c = p - t; A(ball(c, 0.055), M_GOLD) vec3 q = fanY(c, 3.0); A(rod(q, vec3(0.0), vec3(0.0, -0.56, 0.27), 0.01, 0.01), M_GOLD) vec3 l = c + vec3(0.0, 0.5, 0.0); A(max(abs(ell(l, vec3(0.3, 0.2, 0.3))) - 0.014, l.y + 0.05), M_GOLD) A(hoop(l + vec3(0.0, 0.05, 0.0), 0.29, 0.022), M_GOLD)
      if (i == 1) { for (int j = 0; j < 4; j++) { vec3 k = l - vec3(0.1 * sin(float(j) * 2.4), -0.1 + 0.045 * float(j), 0.1 * cos(float(j) * 2.4)); A(cyl(k, 0.13, 0.02, 0.008), M_GOLD) } } else A(gem(l - vec3(0.0, 0.06, 0.0), 6.0, 0.13, 0.2, 0.2), M_LIGHT2) }`,
    front: `col += heat2(star(p - vec2(-0.62, 0.14), 0.4) * 0.7);` },
  'relic.bleeding_quill': { pal: 'blood', pal2: 'gold', yaw: 0.35, pitch: 0.06, map: `
    vec3 c = p; c.xy = rot(0.52) * c.xy; c.x += 0.16 * c.y * c.y - 0.05; float y = (c.y + 0.32) / 1.3, w = 0.27 * pow(sat(y * 3.0), 0.6) * pow(sat(1.05 - y), 0.55); float barb = 0.028 * sin((c.y - abs(c.x) * 0.8) * 46.0) * sat(abs(c.x) * 9.0); float cut = 0.05 * smoothstep(0.6, 1.0, sin((c.y - abs(c.x) * 0.8) * 11.0 + step(0.0, c.x) * 2.0));
    float d = max(max(abs(c.x) - w + cut + barb * 0.6, abs(c.z + 0.35 * abs(c.x) * abs(c.x)) - 0.02 - barb * 0.12), max(-y, y - 1.03)); A(d * 0.5, y < 0.3 + 0.12 * sin(c.x * 30.0) ? M_CRYSTAL : M_PAPER) A(rod(c, vec3(0.0, -0.72, 0.0), vec3(0.0, 0.94, 0.0), 0.036, 0.008) * 0.9, M_BONE)
    A(cyl(c + vec3(0.0, 0.62, 0.0), 0.06, 0.09, 0.02), M_GOLD) vec3 n = c + vec3(0.0, 0.84, 0.0); A(max(max(cone(n, 0.006, 0.075, 0.15, 0.004), -abs(n.x) + 0.004 - step(0.02, n.y)), -(n.z + 0.03)) * 0.8, M_GOLD)`,
    front: `over(col, drop(p, vec2(-0.6, -0.86), 0.055, uMid, uHot)); col += heat(glow(length(p - vec2(-0.6, -0.86)), 0.03) * 0.5); vec2 q = p + vec2(0.1, 0.92); col += heat(glow(q.y - 0.05 * sin(q.x * 9.0), 0.006) * smoothstep(0.0, 0.3, q.x + 0.4) * smoothstep(0.9, 0.2, q.x));` },
  'relic.hollow_lantern': { pal: 'shadow', pal2: 'blood', yaw: 0.35, pitch: 0.16, map: `
    vec3 c = p + vec3(0.0, 0.12, 0.0); vec3 q = fanY(c, 6.0); A(cone(c + vec3(0.0, 0.64, 0.0), 0.5, 0.4, 0.08, 0.03), M_IRON) A(cone(c - vec3(0.0, 0.52, 0.0), 0.52, 0.12, 0.14, 0.03), M_IRON) A(cone(c - vec3(0.0, 0.74, 0.0), 0.14, 0.05, 0.09, 0.02), M_IRON) A(hoop((c - vec3(0.0, 0.94, 0.0)).xzy, 0.13, 0.032), M_IRON)
    A(rod(q, vec3(0.0, -0.58, 0.41), vec3(0.0, 0.42, 0.41), 0.032, 0.032), M_IRON) A(rod(q, vec3(0.0, 0.42, 0.48), vec3(0.0, 0.6, 0.66), 0.045, 0.004), M_IRON) A(hoop(c + vec3(0.0, 0.08, 0.0), 0.41, 0.018), M_IRON)
    vec3 f = c + vec3(0.0, 0.2, 0.0); float fl = smin(ball(f, 0.17), rod(f, vec3(0.0), vec3(0.03 + 0.05 * sin(f.y * 9.0), 0.46, 0.0), 0.15, 0.008), 0.08); vec3 e = vec3(abs(f.x), f.yz); fl = max(fl, -ell(e - vec3(0.065, 0.03, 0.17), vec3(0.035, 0.05, 0.12))); fl = max(fl, -ell(f - vec3(0.0, -0.08, 0.17), vec3(0.03, 0.045, 0.12))); A(fl * 0.8, M_LIGHT)`,
    front: `for (int i = 0; i < 3; i++) { float f = float(i); vec2 q = p - vec2(-0.5 + 0.5 * f, 0.55); col += heat(pow(sat(1.0 - length(vec2(q.x + 0.13 * sin(q.y * 6.0 + f * 2.0), q.y * 0.4)) / 0.17), 2.0) * 0.35 * fbm(q * 5.0 + f)); }` },
  'relic.debtors_chain': { pal: 'blood', pal2: 'gold', yaw: 0.35, pitch: 0.2, map: `
    vec3 c = p; c.xy = rot(-0.72) * c.xy; for (int i = 0; i < 6; i++) { float f = float(i); vec3 q = c - vec3(-0.98 + 0.27 * f, 0.03 * sin(f * 2.0), 0.0); if (mod(f, 2.0) > 0.5) q = q.xzy; q.yz = rot(0.25) * q.yz; vec2 u = vec2(max(abs(q.x) - 0.1, 0.0), q.y); A(length(vec2(length(u) - 0.12, q.z)) - 0.05, i == 3 ? M_GOLD : M_IRON) }
    vec3 s = c - vec3(0.72, 0.0, 0.0); vec3 sf = s; sf.yz = rot(0.5) * sf.yz; float r = length(sf.xy); A(slab(abs(r - 0.33) - 0.055, sf.z, 0.12, 0.03), M_IRON) A(slab(abs(r - 0.33) - 0.07, abs(sf.z) - 0.1, 0.022, 0.01), M_GOLD) vec3 k = fan(sf, 8.0); A(rod(k, vec3(0.0, 0.32, 0.0), vec3(0.0, 0.17, 0.0), 0.05, 0.003), M_STEEL) A(rod(k, vec3(0.0, 0.36, 0.0), vec3(0.0, 0.5, 0.0), 0.05, 0.003), M_IRON) A(ball(sf - vec3(0.0, 0.0, 0.0), 0.09), M_LIGHT)` },
  'relic.split_mirror': { pal: 'blood', pal2: 'ice', yaw: 0.3, pitch: 0.06, map: `
    vec3 c = p - vec3(0.0, 0.2, 0.0); float crack = c.x + 0.1 * sin(c.y * 9.0) + 0.05 * sin(c.y * 23.0) + 0.12 * c.y; float s = crack > 0.0 ? 1.0 : -1.0; c.x -= 0.055 * s; c.y -= 0.045 * s; c.xz = rot(0.13 * s) * c.xz; float gap = 0.02 - abs(crack), r = length(c.xy * vec2(1.22, 1.0));
    A(max(slab(r - 0.62, c.z, 0.05, 0.015), gap) * 0.7, M_CRYSTAL2) A(max(length(vec2(r - 0.65, c.z)) - 0.075, gap) * 0.7, M_IRON) A(max(length(vec2(r - 0.65, c.z - 0.07)) - 0.022, gap) * 0.7, M_GOLD) vec3 q = fan(c * vec3(1.22, 1.0, 1.0), 9.0); A(max(rod(q, vec3(0.0, 0.68, 0.0), vec3(0.0, 0.88, 0.0), 0.055, 0.004), gap) * 0.7, M_IRON)
    vec3 h = p + vec3(0.02, 0.78, 0.0); A(rod(h, vec3(0.0, 0.3, 0.0), vec3(0.0, -0.18, 0.0), 0.06, 0.075) - 0.008 * sin(h.y * 55.0), M_IRON) A(ball(h + vec3(0.0, 0.24, 0.0), 0.09), M_GOLD)`,
    front: `vec2 o = vec2(0.02, 0.25); for (int i = 0; i < 6; i++) { float a = float(i) * 1.05 + 0.4; col += heat(glow(arcD(p, o, o + vec2(cos(a) * 0.45, sin(a) * 0.55), float(i) + 1.0, 0.12), 0.0025) * 0.7); } col += uHot2 * star(p - vec2(-0.26, 0.55), 0.35) * 0.7;` },
  'relic.ashen_vow': { pal: 'blood', pal2: 'fire', yaw: 0.4, pitch: 0.16, map: `
    vec3 c = p - vec3(0.0, 0.04, 0.0); c.xy = rot(-0.3) * c.xy; float y = (0.3 - c.y) / 1.25, w = 0.125 * (1.0 - pow(sat(y), 3.0)); float bl = max(abs(c.x) * 0.45 + abs(c.z) - w * 0.45, max(-y, y - 1.0)); bl = max(bl, 0.022 - length(vec2(c.x, max(abs(c.y + 0.05) - 0.22, 0.0)))); A(bl * 0.8, M_STEEL)
    vec3 g = c - vec3(0.0, 0.34, 0.0); g.y += 0.5 * g.x * g.x; A(rod(g, vec3(-0.34, 0.0, 0.0), vec3(0.34, 0.0, 0.0), 0.05, 0.05) * 0.9, M_GOLD) A(ball(vec3(abs(g.x), g.yz) - vec3(0.36, 0.0, 0.0), 0.07), M_GOLD) A(cyl(c - vec3(0.0, 0.58, 0.0), 0.06 + 0.008 * sin(c.y * 80.0), 0.2, 0.02), M_LEATHER) A(ball(c - vec3(0.0, 0.84, 0.0), 0.095), M_GOLD) A(gem(c - vec3(0.0, 0.35, 0.07), 4.0, 0.085, 0.1, 0.1), M_CRYSTAL)
    vec3 r = c + vec3(0.0, 0.32, 0.0); r.yz = rot(0.35) * r.yz; r.xy = rot(0.22) * r.xy; A(length(vec2(length(r.xz) - 0.4, r.y * 0.8)) - 0.06, M_GOLD) A(hoop(r, 0.462, 0.014), M_LIGHT2)`,
    back: `col += flame((p + vec2(0.0, 0.85)) / vec2(1.1, 1.35), 7.0, uMid2, uHot2) * 0.45;`,
    front: `for (int i = 0; i < 18; i++) { float f = float(i); vec2 h = hash2(vec2(f, 5.0)) * 2.0 - 1.0; col += heat2(glow(length((p - h * vec2(0.9, 0.85)) * vec2(1.0, 0.7)), 0.004 + 0.005 * abs(h.x)) * 0.7); }` },
  'relic.thornheart': { pal: 'nature', pal2: 'blood', yaw: 0.35, pitch: 0.1, map: `
    vec3 c = p * 1.12 + vec3(0.0, 0.02, 0.0); float d = heart(c); A(d / 1.12, M_CRYSTAL2) for (int i = 0; i < 3; i++) { float f = float(i), k = f < 1.0 ? c.y + 0.5 * c.x + 0.2 * sin(c.x * 4.0 + c.z * 3.0) : f < 2.0 ? c.y - 0.75 * c.x - 0.1 + 0.15 * sin(c.z * 5.0) : c.x * 0.9 + 0.25 * c.y + 0.12 * sin(c.y * 7.0); A((length(vec2(d - 0.035, k * 0.75)) - 0.062) * 0.6 / 1.12, M_WOOD) }
    for (int i = 0; i < 12; i++) { float f = float(i), a = f * 2.4, h = -0.62 + 0.095 * f; vec3 n = normalize(vec3(sin(a), 0.25, cos(a))); float r = 0.16 + 0.42 * pow(sat((h + 0.72) / 0.85), 0.7); vec3 b = vec3(n.x * r * 1.12, h, n.z * r * 0.72); A(rod(c, b, b + n * vec3(0.32, 0.4, 0.32), 0.055, 0.003) / 1.12, M_BONE) }
    vec3 g = c - vec3(0.06, 0.62, 0.05); for (int i = 0; i < 2; i++) A(plume(g, vec3(0.0), i == 0 ? -1.15 : 0.95, 0.42, 0.075, 0.025) / 1.12, M_CLOTH) A(rod(c, vec3(0.0, 0.36, 0.0), vec3(0.06, 0.7, 0.05), 0.07, 0.04), M_WOOD)` },
  'relic.loomkeeper_seal': { pal: 'weave', pal2: 'gold', yaw: 0.42, pitch: 0.12, map: `
    vec3 q = fan(p, 6.0); A(slab(abs(q.y - 0.7) - 0.075, p.z, 0.09, 0.025), M_GOLD) A(slab(abs(q.y - 0.7) - 0.03, abs(p.z) - 0.09, 0.03, 0.01), M_STEEL) vec3 k = fan(vec3(rot(PI / 6.0) * p.xy, p.z), 6.0); A(gem((k - vec3(0.0, 0.8, 0.0)), 4.0, 0.1, 0.17, 0.13), M_CRYSTAL) A(rod(k, vec3(0.0, 0.2, 0.0), vec3(0.0, 0.72, 0.0), 0.016, 0.016), M_LIGHT) A(rod(q, vec3(-0.33, 0.56, 0.0), vec3(0.33, 0.56, 0.0), 0.0, 0.0) - 0.0, M_GOLD)
    for (int i = 0; i < 3; i++) { float y = 0.26 + 0.12 * float(i); A(rod(q, vec3(-y * 0.577, y, 0.0), vec3(y * 0.577, y, 0.0), 0.011, 0.011), M_LIGHT) } A(hoop(p.xzy, 0.2, 0.04), M_GOLD) A(ell(p, vec3(0.17, 0.17, 0.13)), M_VOID) A(ell(p - vec3(0.0, 0.0, 0.1), vec3(0.035, 0.12, 0.05)), M_LIGHT)`,
    back: `col += heat(runes(rot(0.2) * p, 1.02, 24.0, 6.0) * 0.55);` },
  'relic.star_anvil': { pal: 'gold', pal2: 'fire', yaw: 0.45, pitch: 0.24, map: `
    vec3 c = p + vec3(0.0, 0.42, 0.0); float top = box(c - vec3(-0.08, 0.2, 0.0), vec3(0.5, 0.12, 0.22), 0.03); vec3 h = c - vec3(0.4, 0.22, 0.0); float horn = rod(h, vec3(0.0), vec3(0.52, 0.07, 0.0), 0.12, 0.012); float d = smin(top, horn, 0.06); d = smin(d, box(c + vec3(0.05, 0.08, 0.0), vec3(0.2 + 0.35 * pow(c.y + 0.08, 2.0), 0.2, 0.13), 0.03), 0.1); d = smin(d, box(c + vec3(0.05, 0.34, 0.0), vec3(0.44, 0.09, 0.27), 0.03), 0.08); A(d * 0.85, M_IRON) A(box(c - vec3(-0.08, 0.33, 0.0), vec3(0.5, 0.018, 0.225), 0.01), M_GOLD) A(box(c + vec3(0.05, 0.27, 0.0), vec3(0.455, 0.018, 0.28), 0.01), M_GOLD) A(gem((c - vec3(-0.05, -0.05, 0.15)).xzy, 4.0, 0.09, 0.05, 0.05), M_CRYSTAL2)
    vec3 s = p - vec3(-0.02, 0.44, 0.0); vec3 q = fan(vec3(rot(0.12) * s.xy, s.z), 5.0); q.x = abs(q.x); A((dot(q, normalize(vec3(0.82, 0.34, 0.0))) - 0.14 + abs(q.z) * 0.8) * 0.7, M_GOLD)`,
    back: `col += heat(star(p - vec2(-0.02, 0.42), 1.1) * 0.32);`,
    front: `for (int i = 0; i < 16; i++) { float f = float(i), a = 0.15 + 2.85 * hash(vec2(f, 2.0)), l = 0.3 + 0.6 * hash(vec2(f, 7.0)); vec2 o = vec2(-0.02, 0.0), d = vec2(cos(a), sin(a)); col += heat2(glow(seg(p, o + d * l, o + d * (l + 0.1)), 0.004) * 0.8); }` },
  'relic.wraith_mantle': { pal: 'shadow', pal2: 'light', yaw: 0.3, pitch: 0.04, map: `
    vec3 c = p - vec3(0.0, 0.3, 0.0); float a = atan(c.x, c.z), low = sat(-c.y / 1.1); c.x += 0.14 * low * low * sin(c.y * 3.0 + 1.0); float hood = smin(ell(c - vec3(0.0, 0.16, 0.0), vec3(0.31, 0.42, 0.34)), rod(c, vec3(0.0, 0.42, -0.1), vec3(-0.06, 0.62, -0.32), 0.15, 0.02), 0.14); float rr = 0.26 + 0.44 * pow(low, 0.7) + 0.055 * sin(a * 8.0 + low * 3.0) * low; float cl = max((length(c.xz * vec2(1.0, 1.3)) - rr), c.y + 0.12); float d = smin(hood, cl, 0.16); d = max(d, -c.y - 0.98 - 0.13 * sin(a * 5.0) - 0.07 * sin(a * 13.0)); float hole = ell(c - vec3(0.0, 0.12, 0.3), vec3(0.2, 0.3, 0.34)); d = max(d, -hole); d = max(d, -max(length(c.xz * vec2(1.0, 1.3)) - rr + 0.06, c.y + 0.3)); float open = 0.03 + 0.2 * low - abs(c.x + 0.03 * sin(c.y * 6.0)); d = max(d, min(open, min(c.z + 0.05, -c.y - 0.34))); A(d * 0.55, M_CLOTH)
    A(ball(vec3(abs(c.x), c.yz) - vec3(0.075, 0.14, 0.1), 0.026), M_LIGHT) vec3 m = c - vec3(0.0, -0.26, 0.34); A(max(slab(length(m.xy) - 0.13, m.z, 0.03, 0.012), 0.115 - length(m.xy - vec2(0.05, 0.03))), M_GOLD) A(ball(c - vec3(0.0, -0.62, 0.0), 0.08), M_LIGHT)`,
    back: `col += heat(smoothstep(0.012, -0.012, length(p - vec2(0.38, 0.5)) - 0.42) * smoothstep(-0.02, 0.02, length(p - vec2(0.54, 0.6)) - 0.38) * 0.75) + heat(glow(length(p - vec2(0.38, 0.5)) - 0.42, 0.01) * 0.4);`,
    front: `col += heat(pow(warp(p * 2.0 + 4.0, 1.6), 2.5) * smoothstep(-0.35, -1.0, p.y) * 1.2);` },
  'relic.prism_core': { pal: 'weave', pal2: 'gold', yaw: 0.3, pitch: 0.25, map: `
    vec3 c = p; float d = gem(c, 5.0, 0.52, 0.6, 0.6); d = max(d, gem(c.yzx, 6.0, 0.6, 0.62, 0.62)); A(max(d, ball(c, 0.49)), M_CRYSTAL)
    vec3 r = p; r.xy = rot(0.55) * r.xy; A(max(abs(length(r.xz) - 0.72) - 0.03, abs(r.y) - 0.045), M_GOLD) vec3 q = fanY(r, 6.0); A(gem(q - vec3(0.0, 0.0, 0.76), 4.0, 0.06, 0.1, 0.1), M_CRYSTAL2) r = p; r.xy = rot(-0.75) * r.xy; r.yz = rot(0.5) * r.yz; A(max(abs(length(r.xz) - 0.88) - 0.022, abs(r.y) - 0.032), M_STEEL) q = fanY(r, 4.0); A(ball(q - vec3(0.0, 0.0, 0.88), 0.055), M_GOLD)`,
    back: `for (int i = 0; i < 9; i++) { float k = float(i) / 9.0; vec2 d = rot(k * TAU + 0.3) * p; vec3 hue = clamp(abs(fract(k + vec3(0.0, 0.66, 0.33)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); col += (hue * hue * 1.3 + 0.03) * step(0.0, d.x) * smoothstep(0.02 + d.x * 0.16, 0.0, abs(d.y)) * exp(-d.x * 0.9) * 0.55; }`,
    front: `col += uCore * star(p - vec2(-0.16, 0.22), 0.25) * 0.6;` },
  'relic.void_compass': { pal: 'shadow', pal2: 'gold', yaw: 0.4, pitch: 0.42, map: `
    vec3 c = p; c.yz = c.zy * vec2(-1.0, 1.0); c = vec3(p.x, p.z, -p.y); float r = length(c.xz); A(max(cyl(c, 0.74, 0.13, 0.04), -cyl(c - vec3(0.0, 0.13, 0.0), 0.6, 0.08, 0.01)), M_GOLD) A(cyl(c, 0.6, 0.06, 0.01), M_VOID) A(hoop(c - vec3(0.0, 0.12, 0.0), 0.67, 0.035), M_GOLD)
    vec3 q = fanY(c, 8.0); A(ball(q - vec3(0.0, 0.12, 0.67), 0.05), M_CRYSTAL) A(box(q - vec3(0.0, 0.065, 0.5), vec3(0.012, 0.008, 0.055), 0.004), M_LIGHT) A(hoop(c - vec3(0.0, 0.065, 0.0), 0.4, 0.008), M_LIGHT) vec3 s = fanY(c, 4.0); s.x = abs(s.x); A(max(dot(s.xz, normalize(vec2(0.9, 0.22))) - 0.075, abs(c.y - 0.07) - 0.012), M_GOLD)
    vec3 n = c - vec3(0.0, 0.14, 0.0); n.xz = rot(0.55) * n.xz; float nd = max((abs(n.x) / 0.085 + abs(n.z) / 0.5 - 1.0) * 0.08, abs(n.y) - 0.02); if (n.z < 0.0) A(nd, M_LIGHT) else A(nd, M_STEEL) A(ball(n, 0.065), M_GOLD) A(hoop((p - vec3(0.0, 0.88, 0.0)).xzy, 0.1, 0.035), M_GOLD) A(cyl(p - vec3(0.0, 0.77, 0.0), 0.06, 0.05, 0.02), M_GOLD)`,
    back: `col += heat(runes(rot(0.4) * p, 1.0, 20.0, 9.0) * 0.5);` },
  'relic.echo_choir': { pal: 'arcane', pal2: 'gold', yaw: 0.12, pitch: 0.04, map: `
    for (int i = 0; i < 3; i++) { float s = float(i) - 1.0; vec3 c = p - vec3(0.56 * s, i == 1 ? 0.12 : -0.16, i == 1 ? 0.22 : -0.12); c.xz = rot(-0.4 * s) * c.xz; c.xy = rot(0.16 * s) * c.xy; float k = i == 1 ? 1.0 : 0.86; c /= k; float d = max(abs(ell(c, vec3(0.34, 0.5, 0.26))) - 0.022, -c.z - 0.02); d = smin(d, ell(c - vec3(0.0, -0.02, 0.27), vec3(0.045, 0.15, 0.07)), 0.05);
      vec3 e = vec3(abs(c.x), c.yz); vec3 y = e - vec3(0.14, 0.09, 0.22); y.xy = rot(-0.25) * y.xy; y.y += 1.8 * y.x * y.x; d = max(d, -ell(y, vec3(0.085, 0.032, 0.2))); d = max(d, -ell(c - vec3(0.0, -0.26, 0.2), vec3(0.075, 0.105 + 0.03 * s, 0.2))); A(d * k * 0.7, i == 1 ? M_GOLD : M_STEEL) A(ell(c - vec3(0.0, -0.06, -0.02), vec3(0.24, 0.36, 0.08)) * k, M_LIGHT)
      vec3 q = c - vec3(0.0, 0.38, 0.08); for (int j = 0; j < 5; j++) A(plume(q, vec3(0.05 * (float(j) - 2.0), 0.0, 0.0), 0.36 * (float(j) - 2.0), 0.36 - 0.04 * abs(float(j) - 2.0), 0.042, 0.02) * k, i == 1 ? M_GOLD : M_STEEL) A(gem((c - vec3(0.0, 0.29, 0.22)).xzy, 6.0, 0.05, 0.05, 0.05) * k, M_CRYSTAL) }`,
    back: `for (int i = 0; i < 4; i++) col += heat(ring(p - vec2(0.0, -0.15), 0.5 + 0.2 * float(i), 0.006) * (0.9 - 0.18 * float(i)));` },
};
