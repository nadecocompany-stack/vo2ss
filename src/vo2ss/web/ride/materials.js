// What things are made of, worked out from noise: asphalt, grass, stone, gravel, sand, snow and bark.
// Each one gets two pictures that repeat without a seam: colour with height, and the bumps (normal map),
// how rough it is, and how deep the small gaps are (ambient occlusion).

export const MATERIALS = ["asphalt", "grass", "stone", "gravel", "sand", "snow", "bark"];
export const MATERIAL_SIZE = 512;

const HEAD = "#version 300 es\nprecision highp float; precision highp int;\n";
export const weave = [
  `${HEAD}out vec2 at; void main() { at = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(at * 2.0 - 1.0, 1.0, 1.0); }`,
  `${HEAD}
  uniform int kind; in vec2 at;
  layout(location=0) out vec4 paint; layout(location=1) out vec4 shape;
  uvec2 mixed(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; return v ^ (v >> 16u); }
  vec2 luck(ivec2 c, int seed) { return vec2(mixed(uvec2(c) + uint(seed) * 7919u)) * 2.3283064e-10; }
  ivec2 wrap(ivec2 c, ivec2 n) { return ((c % n) + n) % n; }
  // Hills that repeat after n steps, so left fits right.
  float hills(vec2 u, ivec2 n, int seed) {
    vec2 p = u * vec2(n), f = fract(p); ivec2 c = ivec2(floor(p)); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(luck(wrap(c, n), seed).x, luck(wrap(c + ivec2(1, 0), n), seed).x, f.x), mix(luck(wrap(c + ivec2(0, 1), n), seed).x, luck(wrap(c + ivec2(1, 1), n), seed).x, f.x), f.y);
  }
  float layers(vec2 u, ivec2 n, int seed, int count) { float s = 0.0, a = 0.5, t = 0.0; for (int i = 0; i < count; i++) { s += a * hills(u, n, seed + i); t += a; a *= 0.5; n *= 2; } return s / t; }
  // Pebbles: how far to the closest one, to the second, and a number of its own.
  vec3 pebbles(vec2 u, ivec2 n, int seed) {
    vec2 p = u * vec2(n); ivec2 c = ivec2(floor(p)); vec3 b = vec3(9.0, 9.0, 0.0);
    for (int i = -1; i <= 1; i++) for (int k = -1; k <= 1; k++) {
      ivec2 q = c + ivec2(i, k); vec2 r = luck(wrap(q, n), seed); float d = length(vec2(q) + 0.1 + 0.8 * r - p);
      if (d < b.x) b = vec3(d, b.x, fract(r.x * 57.3 + r.y * 13.1)); else if (d < b.y) b.y = d;
    }
    return b;
  }
  float high(vec2 u) {
    if (kind == 0) { vec3 a = pebbles(u, ivec2(64), 3), b = pebbles(u, ivec2(140), 9); return 0.62 * smoothstep(0.62, 0.12, a.x) * (0.55 + 0.45 * a.z) + 0.2 * smoothstep(0.6, 0.1, b.x) * b.z + 0.1 * hills(u, ivec2(230), 22) + 0.08 * layers(u, ivec2(9), 21, 4); }
    if (kind == 1) { vec2 w = u + 0.035 * vec2(hills(u, ivec2(12), 5), hills(u, ivec2(12), 6)); float a = 1.0 - abs(hills(w, ivec2(90, 26), 1) * 2.0 - 1.0), b = 1.0 - abs(hills(w, ivec2(30, 96), 2) * 2.0 - 1.0), c = 1.0 - abs(hills(w + w.yx, ivec2(60), 4) * 2.0 - 1.0); return 0.3 * a * a + 0.3 * b * b + 0.2 * c * c + 0.2 * layers(u, ivec2(6), 11, 4); }
    if (kind == 2) { vec2 w = u + 0.05 * vec2(layers(u, ivec2(5), 31, 3), layers(u, ivec2(5), 32, 3)); vec3 a = pebbles(w, ivec2(6, 9), 7), b = pebbles(w, ivec2(17, 23), 8); float r = 0.0, s = 0.5; ivec2 n = ivec2(5); for (int i = 0; i < 6; i++) { r += s * (1.0 - abs(hills(w, n, 40 + i) * 2.0 - 1.0)); s *= 0.5; n *= 2; } return clamp(0.2 * a.z + 0.13 * b.z + 0.78 * r - 0.06 - 0.07 * smoothstep(0.14, 0.0, a.y - a.x) - 0.04 * smoothstep(0.1, 0.0, b.y - b.x), 0.0, 1.0); }
    if (kind == 3) { vec3 a = pebbles(u, ivec2(22), 13), b = pebbles(u, ivec2(52), 14); float d = sqrt(max(0.0, 1.0 - pow(a.x * (1.35 + a.z * 0.9), 2.0))), e = sqrt(max(0.0, 1.0 - pow(b.x * 1.6, 2.0))); return max(d * (0.55 + 0.45 * a.z), e * 0.42) * 0.88 + 0.12 * layers(u, ivec2(20), 15, 3); }
    if (kind == 4) { float w = layers(u, ivec2(4), 17, 3); return 0.5 + 0.2 * sin(6.2831853 * (u.y * 11.0 + w * 2.6)) + 0.2 * (hills(u, ivec2(180), 18) - 0.5) + 0.3 * (w - 0.5); }
    if (kind == 5) return 0.7 * layers(u, ivec2(4), 19, 5) + 0.3 * hills(u, ivec2(200), 20) * 0.5;
    vec2 w = u + vec2(0.05 * layers(u, ivec2(3, 5), 23, 3), 0.0); float a = 1.0 - abs(hills(w, ivec2(13, 3), 24) * 2.0 - 1.0), b = 1.0 - abs(hills(w, ivec2(29, 8), 25) * 2.0 - 1.0); return clamp(0.62 * pow(a, 1.5) + 0.25 * b + 0.13 * layers(u, ivec2(20, 30), 26, 3), 0.0, 1.0);
  }
  void main() {
    vec2 u = at; float e = 1.0 / ${MATERIAL_SIZE}.0, h = high(u);
    float deep[7] = float[7](3.2, 9.0, 16.0, 13.0, 6.0, 4.0, 15.0);
    vec2 slope = vec2(high(u - vec2(e, 0.0)) - high(u + vec2(e, 0.0)), high(u - vec2(0.0, e)) - high(u + vec2(0.0, e))) * deep[kind];
    vec3 n = normalize(vec3(slope, 1.0));
    float around = 0.0; // lower than its surroundings means less light gets in
    for (int i = 0; i < 16; i++) { float a = float(i) * 2.399963, r = sqrt(float(i) + 0.5) * 3.4 * e; around += max(0.0, high(u + r * vec2(cos(a), sin(a))) - h); }
    float gap = clamp(1.0 - around / 16.0 * 4.2, 0.12, 1.0);
    vec3 c = vec3(0.5); float rough = 0.9;
    float slow = layers(u, ivec2(5), 60, 4), fine = hills(u, ivec2(170), 61);
    if (kind == 0) { vec3 a = pebbles(u, ivec2(64), 3); c = mix(vec3(0.3, 0.3, 0.31), mix(vec3(0.42, 0.41, 0.4), vec3(0.78, 0.75, 0.7), a.z * a.z), smoothstep(0.3, 0.62, h)); rough = mix(0.96, 0.66, smoothstep(0.45, 0.75, h)); }
    if (kind == 1) { c = mix(vec3(0.3, 0.32, 0.26), vec3(0.66, 0.68, 0.52), smoothstep(0.25, 0.85, h)) * (0.8 + 0.4 * fine); rough = 0.86; }
    if (kind == 2) { c = mix(vec3(0.34, 0.33, 0.32), vec3(0.63, 0.61, 0.58), h) * (0.75 + 0.5 * slow) + vec3(0.03, 0.012, -0.012) * smoothstep(0.5, 0.75, slow); rough = 0.72 + 0.22 * fine; }
    if (kind == 3) { vec3 a = pebbles(u, ivec2(22), 13); c = mix(vec3(0.26, 0.23, 0.19), mix(vec3(0.44, 0.42, 0.39), vec3(0.7, 0.64, 0.56), a.z), smoothstep(0.15, 0.5, h)); rough = 0.84; }
    if (kind == 4) { c = vec3(0.5, 0.49, 0.47) * (0.82 + 0.36 * fine) * (0.9 + 0.2 * slow); rough = 0.93; }
    if (kind == 5) { c = vec3(0.5, 0.505, 0.51) * (0.94 + 0.1 * slow); rough = 0.5 + 0.35 * fine; }
    if (kind == 6) { c = mix(vec3(0.2, 0.185, 0.17), vec3(0.62, 0.56, 0.5), h) * (0.8 + 0.4 * slow); rough = 0.93; }
    paint = vec4(c, h); shape = vec4(n.xy * 0.5 + 0.5, rough, gap);
  }`,
];
