// What the graphics chip draws. Light, sky and haze are shared, so everything stands in the same air.

import { FIND } from "./air.js";

const FRAME = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube; precision highp sampler2DArrayShadow; precision highp sampler2DArray;
layout(std140) uniform Frame {
  mat4 camera; mat4 near; mat4 wide;
  vec4 eye;      // w: seconds
  vec4 sun;      // where it is, w: how much dust hangs in the air
  vec4 sunlight;
  vec4 place;    // x: snow from here, y: sea, z: wind, w: full detail
};`;

/** Clouds as a layer above you. The box of surroundings uses the same ones. */
export const CLOUDS = `
  float cloud(vec2 p, float t) {
    float a = texture(grain, p * 0.045 + t).r * 0.55 + texture(grain, p * 0.13 + t * 1.7).g * 0.28 + texture(grain, p * 0.37 + t * 2.0).b * 0.12 + texture(grain, p * 1.1).r * 0.05;
    return smoothstep(0.48, 0.7, a);
  }
  vec3 withClouds(vec3 c, vec3 d) {
    if (d.y < 0.01) return c;
    vec2 p = d.xz / (d.y + 0.09); float t = now * 0.0009, m = max(dot(d, sun.xyz), 0.0);
    float here = cloud(p, t), toward = cloud(p + sun.xz * 0.16, t);
    vec3 above = texture(air, vec2(0.5, 0.98)).rgb, side = texture(air, inSky(vec3(d.x, 0.12, d.z))).rgb;
    vec3 white = sunlight.rgb * (0.12 + 0.42 * exp(-toward * 2.2) + 0.5 * pow(m, 9.0) * (1.0 - here)) + above * 0.7 + side * 0.25;
    return mix(c, white, here * 0.92 * smoothstep(0.02, 0.2, d.y));
  }`;

const AIR = `
uniform sampler2DArrayShadow shades;
uniform sampler2DArray depths; // the same shadows, as distances
uniform sampler2D grain;
uniform sampler2D air;
uniform samplerCube soft;
uniform samplerCube shine;
${FIND}
vec3 skyIn(vec3 d) { return texture(air, inSky(d)).rgb; }
float covered(vec3 p) { // shade of the clouds, drifting over the land
  float c = texture(grain, p.xz / 2600.0 + eye.w * 0.0011).r;
  return mix(1.0, 0.3, smoothstep(0.53, 0.7, c));
}
float dither() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
vec2 spread(int i, float count, float turn) { float r = sqrt((float(i) + 0.5) / count), a = float(i) * 2.399963 + turn * 6.2831853; return r * vec2(cos(a), sin(a)); }
// Sharp where something touches the ground, softer further away, because the sun is not a point.
float shadowed(vec3 p, vec3 n, bool gentle) {
  vec4 c = near * vec4(p + n * 0.03, 1.0);
  float layer = 0.0, reach = 14.0, deep = 204.0;
  if (any(greaterThan(abs(c.xyz), vec3(0.94)))) {
    c = wide * vec4(p + n * 0.28, 1.0); layer = 1.0; reach = 150.0; deep = 1020.0;
    if (any(greaterThan(abs(c.xyz), vec3(0.97)))) return 1.0;
  }
  vec3 u = c.xyz * 0.5 + 0.5;
  float point = 1.0 / float(textureSize(shades, 0).x), turn = dither();
  if (!gentle || place.w < 0.5) {
    float s = 0.0;
    for (int i = 0; i < 4; i++) s += texture(shades, vec4(u.xy + spread(i, 4.0, 0.1) * point * 1.4, layer, u.z));
    return s * 0.25;
  }
  float look = (layer < 0.5 ? 0.35 : 1.6) / (2.0 * reach), sum = 0.0, found = 0.0;
  for (int i = 0; i < 7; i++) {
    float d = texture(depths, vec3(u.xy + spread(i, 7.0, turn) * look, layer)).r;
    if (d < u.z - 0.00005) { sum += d; found += 1.0; }
  }
  if (found < 0.5) return 1.0;
  float gap = (u.z - sum / found) * deep; // metres between the thing and its shadow
  float r = clamp(gap * 0.021 / (2.0 * reach), point * 1.1, look);
  float s = 0.0;
  for (int i = 0; i < 9; i++) s += texture(shades, vec4(u.xy + spread(i, 9.0, turn) * r, layer, u.z - r * reach * 0.25 / deep));
  return s / 9.0;
}
float lit(vec3 p, vec3 n) { return shadowed(p, n, true) * covered(p); }
float litLeaf(vec3 p, vec3 n) { return shadowed(p, n, false) * covered(p); } // thousands of leaves hide how soft it is

// Light on a real surface: a part goes in and comes out with the colour, a part mirrors off tiny slopes (GGX).
// A leaf is dull, with a weak shine, and light comes through it: more yellow, most when you look at the sun.
vec3 leafLight(vec3 a, vec3 n, vec3 v, float s, float inside) {
  float nl = dot(n, sun.xyz), through = max(-nl * 0.55 + 0.45, 0.0) * 0.36 + 0.8 * pow(max(dot(-v, sun.xyz), 0.0), 5.0);
  return sunlight.rgb * s * inside * (a * max(nl * 0.8 + 0.2, 0.0) + a * vec3(1.3, 1.4, 0.4) * through)
    + a * texture(soft, n).rgb * inside * inside;
}
struct Stuff { vec3 color; vec3 n; float rough; float metal; float gap; };
vec3 mirrored(vec3 f0, float rough, float nv) { // how much of the surroundings comes back (Karis 2014)
  vec4 r = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  return f0 * (-1.04 * a + r.z) + (1.04 * a + r.w);
}
vec3 glint(vec3 n, vec3 v, vec3 l, vec3 f0, float rough) {
  vec3 h = normalize(v + l);
  float a = rough * rough, a2 = a * a, nh = max(dot(n, h), 0.0), nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 0.001), k = nh * nh * (a2 - 1.0) + 1.0;
  float seen = 0.5 / (nl * (nv * (1.0 - a) + a) + nv * (nl * (1.0 - a) + a) + 1e-4);
  return (f0 + (1.0 - f0) * pow(1.0 - max(dot(v, h), 0.0), 5.0)) * a2 / (k * k) * seen * nl;
}
vec3 lightOn(Stuff m, vec3 v, float s) {
  vec3 f0 = mix(vec3(0.04), m.color, m.metal), dull = m.color * (1.0 - m.metal);
  float nv = max(dot(m.n, v), 0.001);
  vec3 r = reflect(-v, m.n);
  float open = clamp(pow(nv + m.gap, exp2(-16.0 * m.rough - 1.0)) - 1.0 + m.gap, 0.0, 1.0) * smoothstep(-0.35, 0.15, r.y);
  return sunlight.rgb * s * (dull * max(dot(m.n, sun.xyz), 0.0) + glint(m.n, v, sun.xyz, f0, max(m.rough, 0.045)))
    + dull * texture(soft, m.n).rgb * m.gap
    + textureLod(shine, r, m.rough * 5.0).rgb * mirrored(f0, m.rough, nv) * open;
}

// The air between here and there takes light away and adds its own: blue from the air, white from dust.
vec3 haze(vec3 c, vec3 p) {
  vec3 v = p - eye.xyz;
  float d = length(v), mean = max(0.0, (p.y + eye.y) * 0.5 - min(eye.y, 400.0));
  vec3 through = exp(-d * (vec3(5.8e-6, 13.5e-6, 33.1e-6) * 2.4 * exp(-mean / 8000.0) + vec3(2.1e-5) * sun.w * exp(-mean / 1100.0)));
  vec3 w = v / max(d, 0.001);
  return c * through + skyIn(normalize(vec3(w.x, max(w.y, 0.0) + 0.035, w.z))) * (1.0 - through);
}`;

const program = (vertex, fragment) => [FRAME + vertex, `${FRAME}${AIR}\nout vec4 color;\n${fragment}`];
const shadow = (vertex, fragment = "void main() {}") => [FRAME + vertex, `#version 300 es\nprecision highp float;\n${fragment}`];

// The materials, by number: see materials.js. Colours there are changes around a half.
const MATERIAL = `
uniform sampler2DArray paints;
uniform sampler2DArray shapes;
struct Layer { vec3 tint; float high; vec2 bump; float rough; float gap; };
Layer layer(float kind, vec2 u, vec2 dx, vec2 dy) {
  vec4 a = textureGrad(paints, vec3(u, kind), dx, dy), b = textureGrad(shapes, vec3(u, kind), dx, dy);
  return Layer(a.rgb * 2.0, a.a, b.xy * 2.0 - 1.0, b.z, b.w);
}
// Two copies that lie differently, and slow noise that chooses, so the eye does not see it repeat (Quilez).
Layer mixed(Layer a, Layer b, float t) { return Layer(mix(a.tint, b.tint, t), mix(a.high, b.high, t), mix(a.bump, b.bump, t), mix(a.rough, b.rough, t), mix(a.gap, b.gap, t)); }
Layer loose(float kind, vec2 p, float size, vec2 px, vec2 py) {
  float k = texture(grain, p / size / 23.0).g * 14.0, i = floor(k), f = k - i;
  vec2 u = p / size;
  Layer a = layer(kind, u + sin(vec2(3.0, 7.0) * i), px / size, py / size), b = layer(kind, u + sin(vec2(3.0, 7.0) * (i + 1.0)), px / size, py / size);
  return mixed(a, b, smoothstep(0.2, 0.8, f - 0.25 * (a.high - b.high)));
}
// Rock looks rough from every distance: small stones close by, whole walls far away.
Layer rock(vec2 p, float d, vec2 px, vec2 py) {
  float far = smoothstep(120.0, 420.0, d), wall = smoothstep(350.0, 1500.0, d);
  Layer l = loose(2.0, p, 63.0, px, py);
  if (far < 0.99) { Layer a = loose(2.0, p, 8.0, px, py); a.bump += l.bump * 0.6; a.tint *= mix(vec3(1.0), l.tint, 0.6); a.gap *= l.gap; l = mixed(a, l, far); }
  if (wall > 0.01) { Layer c = layer(2.0, p / 610.0, px / 610.0, py / 610.0); l.bump += c.bump * wall * 1.1; l.tint *= mix(vec3(1.0), c.tint, wall * 0.7); l.gap *= mix(1.0, c.gap, wall * 0.8); }
  return l;
}`;

// --- the land

export const land = program(
  `layout(location=0) in vec3 at; layout(location=1) in vec3 normal; layout(location=2) in float far;
  uniform vec2 hole; // the finer land lies inside this distance
  out vec3 p; out vec3 n; out float road;
  void main() {
    p = at; n = normal; road = far;
    float d = distance(at.xz, eye.xz);
    if (hole.x > 0.0) p.y -= 14.0 * (1.0 - smoothstep(hole.x * 0.8, hole.x + 10.0, d));
    gl_Position = camera * vec4(p, 1.0);
  }`,
  `in vec3 p; in vec3 n; in float road;
  uniform vec2 hole;
  ${MATERIAL}
  void main() {
    float d = distance(p.xz, eye.xz);
    vec3 px = dFdx(p), py = dFdy(p);
    if (d < hole.x || d > hole.y) discard;
    vec3 big = texture(grain, p.xz / 710.0).rgb, mid = texture(grain, p.xz / 67.0).rgb, small = texture(grain, p.xz / 7.3).rgb;
    vec3 up = normalize(n);
    float steep = 1.0 - up.y, high = smoothstep(place.x - 650.0, place.x - 150.0, p.y + mid.r * 180.0);
    // what lies here, and how much of it
    float stone = smoothstep(0.2, 0.36, steep + (mid.r - 0.5) * 0.24 + (small.g - 0.5) * 0.1 + high * 0.12);
    float verge = 1.0 - smoothstep(3.6, 5.2, road + (small.r - 0.5) * 2.4);
    float beach = place.y * (1.0 - smoothstep(1.4, 3.6, p.y + mid.r * 2.0)) * (1.0 - stone * 0.6);
    float snow = smoothstep(-70.0, 70.0, p.y - place.x + (mid.r - 0.5) * 260.0) * (1.0 - smoothstep(0.26, 0.46, steep + (small.g - 0.5) * 0.14));

    Layer g = loose(1.0, p.xz, 2.1, px.xz, py.xz);
    vec3 green = mix(vec3(0.05, 0.085, 0.018), vec3(0.135, 0.14, 0.045), smoothstep(0.34, 0.68, big.r * 0.55 + mid.g * 0.45));
    vec3 c = mix(green, green * vec3(1.35, 1.1, 0.95), high) * g.tint * g.tint * 1.15;
    vec3 bump = vec3(g.bump.x, 0.0, g.bump.y) * 0.75;
    float rough = g.rough, gap = g.gap, top = g.high;
    if (verge > 0.01) {
      Layer l = loose(3.0, p.xz, 1.1, px.xz, py.xz);
      float w = smoothstep(-0.12, 0.12, verge * 1.5 - 0.75 + (l.high - top) * 0.55);
      c = mix(c, vec3(0.17, 0.152, 0.125) * l.tint * l.tint, w); bump = mix(bump, vec3(l.bump.x, 0.0, l.bump.y), w); rough = mix(rough, l.rough, w); gap = mix(gap, l.gap, w);
    }
    if (beach > 0.01) {
      Layer l = loose(4.0, p.xz, 3.4, px.xz, py.xz);
      float wet = 1.0 - smoothstep(0.25, 1.1, p.y + small.r * 0.4);
      c = mix(c, vec3(0.43, 0.365, 0.26) * l.tint * mix(1.0, 0.42, wet), beach); bump = mix(bump, vec3(l.bump.x, 0.0, l.bump.y) * 0.8, beach); rough = mix(rough, mix(l.rough, 0.28, wet), beach); gap = mix(gap, l.gap, beach);
    }
    if (stone > 0.01) {
      // From the side that the rock faces, so nothing is stretched on a wall.
      vec3 w = pow(abs(up), vec3(5.0)); w /= w.x + w.y + w.z;
      vec3 q = p + (mid - 0.5) * 3.0, t = vec3(0.0), b = vec3(0.0); float r = 0.0, o = 0.0, h = 0.0;
      if (w.y > 0.06) { Layer l = rock(q.xz, d, px.xz, py.xz); t += l.tint * w.y; b += vec3(l.bump.x, 0.0, l.bump.y) * w.y; r += l.rough * w.y; o += l.gap * w.y; h += l.high * w.y; }
      if (w.x > 0.06) { Layer l = rock(q.zy, d, px.zy, py.zy); t += l.tint * w.x; b += vec3(0.0, l.bump.y, l.bump.x) * w.x; r += l.rough * w.x; o += l.gap * w.x; h += l.high * w.x; }
      if (w.z > 0.06) { Layer l = rock(q.xy, d, px.xy, py.xy); t += l.tint * w.z; b += vec3(l.bump.x, l.bump.y, 0.0) * w.z; r += l.rough * w.z; o += l.gap * w.z; h += l.high * w.z; }
      float bands = texture(grain, vec2((p.y + mid.g * 14.0) / 41.0, 0.3)).r;
      float s = smoothstep(-0.15, 0.15, stone * 1.6 - 0.8 + (h - top) * 0.6);
      c = mix(c, mix(vec3(0.19, 0.175, 0.16), vec3(0.3, 0.285, 0.265), bands * 0.6 + mid.b * 0.4) * t, s); bump = mix(bump, b * 1.15, s); rough = mix(rough, r, s); gap = mix(gap, o, s);
    }
    if (snow > 0.01) {
      Layer l = loose(5.0, p.xz, 9.0, px.xz, py.xz);
      c = mix(c, vec3(0.8, 0.83, 0.88) * l.tint, snow); bump = mix(bump, vec3(l.bump.x, 0.0, l.bump.y) * 0.5, snow); rough = mix(rough, l.rough, snow); gap = mix(gap, 1.0, snow);
    }
    vec3 m = normalize(up + bump);
    vec3 v = normalize(eye.xyz - p);
    float s = lit(p, up);
    vec3 o = lightOn(Stuff(c, m, rough, 0.0, gap), v, s);
    // Snow lets light in and gives it back a bit further, a little blue.
    o += snow * c * sunlight.rgb * s * vec3(0.05, 0.075, 0.11) * smoothstep(-0.4, 0.3, dot(m, sun.xyz)) * (1.0 - max(dot(m, sun.xyz), 0.0));
    color = vec4(haze(o, p), 1.0);
  }`,
);

export const road = program(
  `layout(location=0) in vec3 at; layout(location=1) in vec3 normal; layout(location=2) in vec2 where;
  out vec3 p; out vec3 n; out vec2 uv;
  void main() {
    p = at; n = normal; uv = where;
    vec3 q = at;
    float d = distance(at, eye.xyz);
    // Far away the land has less detail than the road, so lift the road out of it.
    q += (normalize(eye.xyz - at) * d * 0.035 + vec3(0.0, 1.2, 0.0)) * smoothstep(250.0, 420.0, d);
    gl_Position = camera * vec4(q, 1.0);
  }`,
  `in vec3 p; in vec3 n; in vec2 uv;
  ${MATERIAL}
  float line(float from, float to, float x, float w) { return smoothstep(from - w, from + w, x) - smoothstep(to - w, to + w, x); }
  void main() {
    vec3 px = dFdx(p), py = dFdy(p), mid = texture(grain, p.xz / 6.1).rgb, big = texture(grain, p.xz / 47.0).rgb, t = texture(grain, p.xz / 0.83).rgb;
    float d = distance(p, eye.xyz), x = abs(uv.x);
    Layer l = layer(0.0, p.xz / 0.62, px.xz / 0.62, py.xz / 0.62);
    // Tyres polish the tops of the stones, so the wheel tracks are darker and smoother.
    float track = smoothstep(0.55, 0.0, abs(x - 1.0)) + smoothstep(0.5, 0.0, abs(x - 2.3));
    vec3 c = vec3(0.088, 0.0865, 0.084) * l.tint * (1.0 + 0.45 * (big.r - 0.5) + 0.14 * (mid.g - 0.5)) * (1.0 - 0.13 * track);
    float rough = l.rough - 0.09 * track, gap = l.gap;
    float crack = (1.0 - smoothstep(0.0, 0.01, abs(mid.b - 0.5 + (t.g - 0.5) * 0.05))) * step(0.6, big.g) * (1.0 - smoothstep(20.0, 60.0, d));
    c *= 1.0 - 0.5 * crack; gap *= 1.0 - 0.5 * crack;
    float w = max(fwidth(uv.x), 0.004), worn = smoothstep(0.12, 0.42, l.high * 0.7 + mid.r * 0.45 - 0.1);
    float middle = line(-0.055, 0.055, uv.x, w) * line(0.0, 3.0, mod(uv.y, 9.0), max(fwidth(uv.y), 0.02));
    float paint = max(line(2.98, 3.1, x, w), middle) * mix(0.35, 0.95, worn);
    c = mix(c, vec3(0.56), paint); rough = mix(rough, 0.55, paint);
    vec2 bump = l.bump * mix(0.9, 0.45, paint);
    float side = smoothstep(3.12, 3.34, x + (mid.r - 0.5) * 0.3);
    if (side > 0.01) { Layer e = layer(3.0, p.xz / 1.1, px.xz / 1.1, py.xz / 1.1); c = mix(c, vec3(0.13, 0.12, 0.1) * e.tint * e.tint, side); bump = mix(bump, e.bump, side); rough = mix(rough, e.rough, side); gap = mix(gap, e.gap, side); }
    vec3 up = normalize(n), v = normalize(eye.xyz - p);
    vec3 o = lightOn(Stuff(c, normalize(up + vec3(bump.x, 0.0, bump.y) * 0.55), rough, 0.0, gap), v, lit(p, up));
    color = vec4(haze(o, p), 1.0);
  }`,
);

// --- what grows

const LEAF = `layout(location=0) in vec3 at; layout(location=1) in vec3 normal; layout(location=2) in vec2 where;
  layout(location=3) in vec4 spot; layout(location=4) in vec2 self;
  vec3 stand(vec3 v) { float c = cos(self.x), s = sin(self.x); return vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x); }
  vec3 sway(vec3 v) { float t = eye.w * 1.4 + spot.x * 0.21 + spot.z * 0.13; return v + vec3(sin(t), 0.0, cos(t * 0.8)) * 0.0011 * place.z * v.y * v.y + sin(t * 3.1 + v.x * 4.0 + v.y * 3.0) * 0.004 * place.z * step(where.x, 1.0); }`;
export const tree = program(
  `${LEAF}
  uniform vec2 show; // from here to there
  out vec3 p; out vec3 n; out vec2 uv; out float tone; out float deep;
  void main() {
    float d = distance(spot.xz, eye.xz);
    vec3 v = sway(at) * spot.w * step(show.x, d) * step(d, show.y);
    p = spot.xyz + stand(v); n = stand(normal); uv = where; tone = self.y; deep = clamp(length(at.xz) / 2.2 + (at.y - 4.0) * 0.06, 0.0, 1.0);
    gl_Position = camera * vec4(p, 1.0);
  }`,
  `in vec3 p; in vec3 n; in vec2 uv; in float tone; in float deep;
  uniform sampler2D leaves;
  ${MATERIAL}
  void main() {
    vec3 up = normalize(n), v = normalize(eye.xyz - p), dx = dFdx(p), dy = dFdy(p);
    vec2 ux = dFdx(uv), uy = dFdy(uv);
    if (uv.x > 1.5) {
      float s = lit(p, up);
      vec2 k = vec2((uv.x - 2.0) * 2.0, p.y * 0.55);
      Layer l = layer(6.0, k, vec2(ux.x * 2.0, dx.y * 0.55), vec2(uy.x * 2.0, dy.y * 0.55));
      vec3 m = normalize(up + (cross(vec3(0.0, 1.0, 0.0), up) * l.bump.x + vec3(0.0, l.bump.y, 0.0)) * 1.1);
      color = vec4(haze(lightOn(Stuff(vec3(0.15, 0.118, 0.09) * l.tint * l.tint, m, l.rough, 0.0, l.gap * 0.8), v, s), p), 1.0);
      return;
    }
    vec4 t = texture(leaves, uv);
    float alpha = clamp((t.a - 0.42) / max(fwidth(t.a), 0.0001) + 0.5, 0.0, 1.0);
    // A picture seen from its side looks like a flap, so let it go.
    if (uv.x < 0.5) alpha *= smoothstep(0.06, 0.34, abs(dot(normalize(cross(dx, dy)), v)));
    if (alpha < 0.05) discard;
    vec3 a = t.rgb / max(t.a, 0.2);
    a *= a * 1.05 * mix(vec3(0.78, 0.88, 0.8), vec3(1.25, 1.06, 0.85), tone); // drawn for a screen, so back to real light
    // Every leaf is turned a little differently, which the picture tells by its brightness.
    vec3 m = normalize(up + (vec3(t.r, t.g, t.b) / max(t.a, 0.2) - 0.25) * 0.8);
    float inside = mix(0.3, 1.0, deep * deep), s = litLeaf(p, up);
    vec3 o = leafLight(a, m, v, s, inside) + sunlight.rgb * s * inside * glint(m, v, sun.xyz, vec3(0.03), 0.6) * 0.5;
    color = vec4(haze(o, p), alpha);
  }`,
);
export const treeShade = shadow(
  `${LEAF}
  uniform int layer; out vec2 uv;
  void main() { uv = where; vec4 q = vec4(spot.xyz + stand(sway(at) * spot.w), 1.0); gl_Position = layer == 0 ? near * q : wide * q; }`,
  `in vec2 uv; uniform sampler2D leaves; void main() { if (uv.x <= 1.0 && texture(leaves, uv).a < 0.42) discard; }`,
);

export const grass = program(
  `layout(location=0) in vec3 at; layout(location=1) in vec2 where; layout(location=2) in vec4 spot; layout(location=3) in float turn;
  out vec3 p; out vec2 uv; out float tone;
  void main() {
    float d = distance(spot.xyz, eye.xyz), c = cos(turn * 6.28), s = sin(turn * 6.28);
    vec3 v = vec3(c * at.x + s * at.z, at.y, c * at.z - s * at.x) * spot.w * (1.0 - smoothstep(62.0, 88.0, d));
    v.x += sin(eye.w * 2.1 + spot.x * 0.6 + spot.z * 0.4) * 0.025 * place.z * at.y;
    p = spot.xyz + v; uv = where; tone = turn;
    gl_Position = camera * vec4(p, 1.0);
  }`,
  `in vec3 p; in vec2 uv; in float tone;
  uniform sampler2D leaves;
  void main() {
    vec4 t = texture(leaves, uv);
    float alpha = clamp((t.a - 0.4) / max(fwidth(t.a), 0.0001) + 0.5, 0.0, 1.0);
    if (alpha < 0.05) discard;
    float up = clamp((0.98 - uv.y) * 1.1, 0.0, 1.0), deep = mix(0.3, 1.0, up);
    // The same dry and green places as the ground below, so it grows out of it.
    float dry = smoothstep(0.34, 0.68, texture(grain, p.xz / 710.0).r * 0.55 + texture(grain, p.xz / 67.0).g * 0.45);
    vec3 a = t.rgb / max(t.a, 0.2);
    a *= a * mix(vec3(0.7, 0.92, 0.6), vec3(1.35, 1.12, 0.85), clamp(dry * 0.75 + tone * 0.35, 0.0, 1.0));
    vec3 v = normalize(eye.xyz - p), n = normalize(vec3(v.x * 0.25, 1.0, v.z * 0.25));
    float s = litLeaf(p, n);
    vec3 o = leafLight(a * 0.94, n, v, s, deep);
    color = vec4(haze(o, p), alpha);
  }`,
);

// --- people, bikes and posts: all made of round tubes from one point to another

const TUBE = `layout(location=0) in vec4 at; // a direction, and which end
  layout(location=1) in vec4 from; layout(location=2) in vec4 to; layout(location=3) in vec4 paint; layout(location=4) in vec4 flat_;
  vec3 n0;
  vec3 tube() {
    vec3 along = to.xyz - from.xyz; float l = length(along);
    along = l > 1e-5 ? along / l : vec3(0.0, 1.0, 0.0);
    vec3 side = flat_.xyz - along * dot(flat_.xyz, along);
    side = dot(side, side) > 1e-6 ? normalize(side) : normalize(cross(along, abs(along.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 up = cross(along, side);
    float wide = abs(flat_.w), cap = flat_.w < 0.0 ? 0.03 : 1.0; // below zero: a disc, without round ends
    n0 = normalize(side * at.x / wide + up * at.y + along * at.z / cap);
    return mix(from.xyz, to.xyz, at.w) + (side * at.x * wide + up * at.y + along * at.z * cap) * mix(from.w, to.w, at.w);
  }`;
const DRESS = `
vec3 skinLight(vec3 c, vec3 m, vec3 v, float rough, float s, float open) { // light goes in, mixes with blood and comes out red just past the edge of the shade
  float nl = dot(m, sun.xyz);
  vec3 w = vec3(0.15, 0.09, 0.07), in_ = clamp((nl + w) / ((1.0 + w) * (1.0 + w)), 0.0, 1.0), shade = pow(vec3(s), vec3(0.94, 0.98, 1.0));
  return c * (sunlight.rgb * in_ * shade + texture(soft, m).rgb * mix(vec3(open), pow(vec3(open), vec3(0.6, 0.95, 1.0)), 0.8) * vec3(1.06, 1.0, 0.97))
    + sunlight.rgb * s * glint(m, v, sun.xyz, vec3(0.028), rough) + textureLod(shine, reflect(-v, m), rough * 5.0).rgb * mirrored(vec3(0.028), rough, max(dot(m, v), 0.001)) * open;
}
vec3 lacquer(vec3 c, vec3 m, vec3 v, float rough, float s, float open) { // paint with a clear layer on top
  return lightOn(Stuff(c, m, rough, 0.0, open), v, s) + sunlight.rgb * s * glint(m, v, sun.xyz, vec3(0.04), 0.09)
    + textureLod(shine, reflect(-v, m), 0.3).rgb * mirrored(vec3(0.04), 0.08, max(dot(m, v), 0.001)) * open;
}
vec3 cloth(vec3 c, vec3 m, vec3 v, float rough, float s, float open) { // with a soft edge of light from the threads
  return lightOn(Stuff(c, m, rough, 0.0, open), v, s) + c * pow(1.0 - max(dot(m, v), 0.0), 3.0) * texture(soft, m).rgb * 0.7 * open;
}`;

export const tube = program(
  `${TUBE}
  uniform float moves; // the first ones ride along with the camera
  out vec3 p; out vec3 n; out vec2 on; flat out vec4 c; flat out float still;
  void main() { p = tube(); n = n0; c = paint; on = vec2(atan(at.y, at.x) * mix(from.w, to.w, at.w), at.w * distance(from.xyz, to.xyz)); still = float(gl_InstanceID) < moves ? 0.0 : 1.0; gl_Position = camera * vec4(p, 1.0); }`,
  `in vec3 p; in vec3 n; in vec2 on; flat in vec4 c; flat in float still;
  ${DRESS}
  void main() {
    vec3 up = normalize(n), v = normalize(eye.xyz - p), m = up;
    float kind = floor(c.a + 0.001), rough = fract(c.a + 0.001), low = 0.5 + 0.5 * smoothstep(-0.7, 0.5, up.y);
    float s = lit(p, up);
    vec3 o;
    if (kind > 1.5) o = lightOn(Stuff(c.rgb, up, rough, 1.0, low), v, s); // metal
    else if (kind > 0.5) o = lacquer(c.rgb, up, v, rough, s, low);
    else { // rubber and tape: small folds
      float fold = texture(grain, on * vec2(1.7, 0.9)).r - 0.5, near = 1.0 - smoothstep(3.0, 14.0, distance(p, eye.xyz));
      o = cloth(c.rgb, normalize(up + fold * 0.3 * near * cross(up, v)), v, rough, s, low * (1.0 + fold * 0.3 * near));
    }
    color = vec4(haze(o, p), still);
  }`,
);
export const tubeShade = shadow(`${TUBE}\n uniform int layer; void main() { vec4 q = vec4(tube(), 1.0); gl_Position = layer == 0 ? near * q : wide * q; }`);

// --- who rides: one skin over a skeleton of 24 bones

const SKIN = `layout(location=0) in vec3 at; layout(location=1) in vec3 normal; layout(location=2) in vec4 wear; layout(location=3) in vec4 bones; layout(location=4) in vec3 share;
  uniform vec4 moved[72]; // three rows for each bone
  vec4 row(int r) { return moved[int(bones.x) * 3 + r] * share.x + moved[int(bones.y) * 3 + r] * share.y + moved[int(bones.z) * 3 + r] * (1.0 - share.x - share.y); }`;
export const body = program(
  `${SKIN}
  out vec3 p; out vec3 n; out vec3 rest; out vec3 restN; out vec4 zone; out float part; out float open;
  void main() {
    vec4 a = row(0), b = row(1), c = row(2), q = vec4(at, 1.0);
    p = vec3(dot(a, q), dot(b, q), dot(c, q)); n = vec3(dot(a.xyz, normal), dot(b.xyz, normal), dot(c.xyz, normal));
    rest = at; restN = normal; zone = wear; part = bones.w; open = share.z;
    gl_Position = camera * vec4(p, 1.0);
  }`,
  `in vec3 p; in vec3 n; in vec3 rest; in vec3 restN; in vec4 zone; in float part; in float open;
  uniform vec3 kit[7]; // jersey, band, shorts, helmet, shoes, hair, skin
  ${DRESS}
  float in_(float d) { return clamp(d / max(fwidth(d), 1e-5) + 0.5, 0.0, 1.0); } // a sharp edge at every distance
  float seam(float d, float w) { return 1.0 - smoothstep(w * 0.4, w + fwidth(d), abs(d)); }
  // Height to bumps, without needing directions on the skin (Mikkelsen).
  vec3 bumped(vec3 m, float h) {
    vec3 x = dFdx(p), y = dFdy(p), a = cross(y, m), b = cross(m, x); float k = dot(x, a);
    return normalize(abs(k) * m - sign(k) * (dFdx(h) * a + dFdy(h) * b));
  }
  // Noise from the side that the skin faces.
  float woven(vec3 q, float size) {
    vec3 w = pow(abs(restN), vec3(4.0)); w /= w.x + w.y + w.z;
    return texture(grain, q.zy / size).g * w.x + texture(grain, q.xz / size).g * w.y + texture(grain, q.xy / size).g * w.z;
  }
  void main() {
    vec3 up = normalize(n), v = normalize(eye.xyz - p), o;
    if (dot(up, v) < -0.15 && part < 2.5) up = -up;
    float d = distance(p, eye.xyz), close = 1.0 - smoothstep(4.0, 16.0, d), s = lit(p, up), around = open * (0.6 + 0.4 * smoothstep(-0.8, 0.4, up.y));
    vec3 skin = kit[6] * (0.93 + 0.14 * woven(rest, 0.3));
    float pores = woven(rest, 0.02) * 0.00009 * close;
    if (part < 0.5) {
      float jersey = in_(zone.x), shorts = in_(zone.y) * (1.0 - jersey), sock = in_(zone.z), sleeve = smoothstep(0.2, 0.42, zone.w), trunk = 1.0 - sleeve;
      float along = dot(rest, vec3(0.72, 0.69, 0.0)), wide = abs(rest.z), back = smoothstep(0.015, 0.035, zone.w) * step(along, 1.0);
      // Folds: across the belly where the back bends, and around the inside of the elbow and the armpit.
      vec3 slow = vec3(texture(grain, rest.xy * 1.3).r, texture(grain, rest.zy * 1.1).g, texture(grain, rest.xz * 1.2).b);
      float belly = smoothstep(0.03, -0.05, zone.w) * smoothstep(0.7, 0.8, along) * smoothstep(1.05, 0.95, along) * trunk;
      float folds = sin(along * 105.0 + slow.x * 13.0 + wide * 14.0) * belly * 0.0013 + sin(rest.y * 105.0 - rest.x * 40.0 + slow.y * 12.0) * sleeve * 0.0006 + (slow.z - 0.5) * 0.004 + (woven(rest, 0.45) - 0.5) * 0.0012;
      // Three pockets low on the back, and the zip in front.
      float lines = back * max(seam(zone.x - 0.135, 0.002), step(zone.x, 0.135) * seam(wide - 0.045, 0.0016)) + trunk * step(zone.w, -0.03) * seam(rest.z, 0.002);
      float hem = in_(0.03 - zone.y) * step(zone.x, -0.05); // the wide elastic band around the thigh
      float high = jersey * (folds - lines * 0.001 + woven(rest, 0.02) * 0.0001) + shorts * ((woven(rest, 0.5) - 0.5) * 0.002 - seam(zone.y - 0.03, 0.002) * step(zone.x, -0.05) * 0.0006)
        + sock * sin((rest.x + rest.z) * 900.0) * 0.0002 + (1.0 - max(max(jersey, shorts), sock)) * pores;
      vec3 m = bumped(up, high * close);
      if (jersey > 0.5) {
        float side = in_(wide - 0.088 + zone.w * 0.45) * step(zone.w, 0.035) * step(along, 1.11);
        vec3 c = mix(kit[0], kit[0] * 0.35, side);
        c = mix(c, kit[1], max(in_(min(0.024 - abs(along - 1.09), 0.148 - wide)) * step(zone.w, 0.25), sleeve * in_(0.012 - abs(zone.x - 0.045))));
        c = mix(c, kit[2] * 1.5, in_(0.01 - zone.x)); // the edge that keeps it in place
        o = cloth(c * (1.0 - 0.4 * lines) * (0.96 + 0.08 * woven(rest, 0.011)), m, v, 0.74, s, around * (1.0 - 0.3 * lines));
      } else if (shorts > 0.5) o = cloth(mix(kit[2], kit[2] * 2.2 + 0.003, hem), m, v, 0.6, s, around);
      else if (sock > 0.5) o = cloth(mix(kit[4], kit[1], 0.5) * mix(1.0, 0.75, in_(0.012 - zone.z)), m, v, 0.9, s, around);
      else {
        // A shadow under the edge of the clothes, and skin that is not the same everywhere.
        float edge = max(max(zone.x, zone.y), zone.z);
        vec3 c = mix(skin, skin * vec3(1.08, 0.9, 0.87), smoothstep(0.4, 0.7, woven(rest, 0.45)) * 0.5);
        o = skinLight(c * mix(0.6, 1.0, smoothstep(0.0, -0.008, edge)), m, v, 0.44, s, around);
      }
    } else if (part < 1.5) {
      vec3 q = rest - vec3(0.338, 1.536, 0.0);
      float hair = in_(zone.x), lips = in_(zone.y) * 0.85, strap = in_(zone.z), brow = smoothstep(-0.0012, 0.0016, zone.w);
      float red = exp(-dot(q - vec3(0.062, -0.02, 0.046 * sign(q.z)), q - vec3(0.062, -0.02, 0.046 * sign(q.z))) * 1500.0) + exp(-dot(q - vec3(0.112, -0.03, 0.0), q - vec3(0.112, -0.03, 0.0)) * 5000.0) + smoothstep(0.07, 0.085, abs(q.z)) * 0.8;
      float beard = smoothstep(-0.035, -0.06, q.y) * smoothstep(-0.135, -0.1, q.y) * smoothstep(-0.02, 0.02, q.x) * (1.0 - lips) * (0.35 + 0.9 * woven(rest, 0.012) * close);
      vec3 c = mix(skin, skin * vec3(1.1, 0.8, 0.77), min(red, 1.0) * 0.5);
      c = mix(c, skin * vec3(0.55, 0.56, 0.6), beard * 0.55);
      c = mix(c, skin * vec3(1.0, 0.52, 0.5), lips);
      c = mix(c, kit[5], brow * (0.45 + 0.6 * woven(rest * vec3(1.0, 0.6, 1.0), 0.012)));
      float strands = woven(rest * vec3(1.0, 2.6, 1.0), 0.02);
      vec3 m = bumped(up, mix(pores, strands * 0.0016 * close, hair) + strap * 0.0011 * close);
      if (strap > 0.5) o = cloth(vec3(0.014), m, v, 0.7, s, around);
      else if (hair > 0.5) o = cloth(kit[5] * (0.6 + 0.9 * strands), m, v, 0.55, s, around * 0.8);
      else o = skinLight(c, m, v, mix(0.42, 0.38, lips), s, around);
    } else if (part < 2.5) {
      // Smooth paint outside, black foam inside the openings and below, and a line where the two shells meet.
      float inside = in_(zone.x), lower = in_(-zone.y), rim = in_(-zone.y - 0.0085);
      vec3 c = mix(kit[3], vec3(0.016), lower);
      if (inside > 0.5 || rim > 0.5) o = cloth(vec3(0.011), up, v, 0.85, s, around * around);
      else o = lacquer(c, bumped(up, -seam(zone.y, 0.0012) * 0.0008 * close), v, 0.4, s, around);
    } else if (part < 3.5) {
      // A dark lens with a thin mirror on it, that turns from orange to blue at the sides.
      if (dot(up, v) < 0.0) up = -up;
      float f = 1.0 - max(dot(up, v), 0.0);
      vec3 tint = mix(vec3(0.62, 0.24, 0.07), vec3(0.16, 0.22, 0.5), smoothstep(0.25, 0.85, f));
      o = vec3(0.004) + textureLod(shine, reflect(-v, up), 0.0).rgb * mix(tint * 0.42, vec3(1.0), pow(f, 5.0)) + sunlight.rgb * s * glint(up, v, sun.xyz, tint * 0.5, 0.07);
    } else if (part < 4.5) o = lacquer(vec3(0.012), up, v, 0.4, s, 1.0);
    else if (part < 5.5) {
      float sole = in_(zone.x), dial = max(in_(0.0098 - length(zone.yw - vec2(0.066, 0.012))), in_(0.0098 - length(zone.yw - vec2(0.105, 0.012)))) * step(-0.045, zone.z);
      float wires = max(seam(zone.y - 0.066 - 0.12 * abs(zone.w - 0.012), 0.0011), seam(zone.y - 0.105 - 0.1 * abs(zone.w - 0.012), 0.0011)) * step(-0.055, zone.z) * (1.0 - dial);
      float holes = smoothstep(0.62, 0.5, length(fract(zone.yz * vec2(150.0, 150.0)) - 0.5) * 2.0) * smoothstep(0.1, 0.12, zone.y) * step(-0.07, zone.z) * close;
      if (sole > 0.5) o = lacquer(vec3(0.014), up, v, 0.35, s, around);
      else o = lacquer(mix(kit[4] * (1.0 - 0.5 * wires) * (1.0 - 0.35 * holes), vec3(0.02), dial), bumped(up, (wires * 0.0006 - holes * 0.0003) * close), v, 0.5, s, around);
    } else {
      float glove = in_(zone.x);
      if (glove > 0.5) o = cloth(vec3(0.016, 0.016, 0.018), bumped(up, (woven(rest, 0.05) - 0.5) * 0.0006 * close), v, 0.75, s, around);
      else o = skinLight(skin * vec3(1.04, 0.92, 0.88), bumped(up, pores), v, 0.45, s, around);
    }
    color = vec4(haze(o, p), 0.0);
  }`,
);
export const bodyShade = shadow(`${SKIN}\n uniform int layer; void main() { vec4 q = vec4(at, 1.0); q = vec4(dot(row(0), q), dot(row(1), q), dot(row(2), q), 1.0); gl_Position = layer == 0 ? near * q : wide * q; }`);

// --- sky and sea

export const sky = program(
  `uniform mat3 look; out vec3 way; void main() { vec2 at = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0; way = look * vec3(at, 1.0); gl_Position = vec4(at, 1.0, 1.0); }`,
  `in vec3 way;
  #define now eye.w
  ${CLOUDS}
  void main() {
    vec3 d = normalize(way), c = skyIn(vec3(d.x, max(d.y, 0.006), d.z)); // no ground under the horizon: the sea ends there
    float m = max(dot(d, sun.xyz), 0.0);
    vec3 disc = sunlight.rgb * (smoothstep(0.99985, 0.99997, m) * 14.0 + pow(m, 900.0) * 0.5);
    vec2 p = d.xz / (max(d.y, 0.0) + 0.09);
    c += disc * (1.0 - cloud(p, eye.w * 0.0009)) * step(-0.01, d.y);
    color = vec4(withClouds(c, d), 1.0);
  }`,
);

// Waves as they are at sea: round valleys and sharp tops, each one a circle the water moves in (Gerstner).
const WAVES = `
  const int COUNT = 7;
  const vec4 WAVE[7] = vec4[7]( // direction, length in metres, height
    vec4(0.80, 0.60, 41.0, 0.34), vec4(0.97, 0.26, 26.0, 0.22), vec4(0.51, 0.86, 17.0, 0.145), vec4(0.88, -0.47, 10.3, 0.085),
    vec4(0.26, 0.97, 6.4, 0.052), vec4(0.99, 0.1, 3.9, 0.031), vec4(0.67, -0.74, 2.5, 0.019));
  // Moves p, and gives the slope and how pressed together the water is.
  vec3 wave(inout vec3 p, float points, float strong) {
    vec3 at = p, tilt = vec3(0.0); 
    for (int i = 0; i < COUNT; i++) {
      vec4 w = WAVE[i]; float k = 6.2831853 / w.z, a = w.w * strong * (1.0 - smoothstep(0.16, 0.42, points / w.z));
      float f = k * dot(w.xy, at.xz) - sqrt(9.81 * k) * eye.w, c = cos(f), s = sin(f);
      p += vec3(-w.x * a * 0.8 * s, a * c, -w.y * a * 0.8 * s);
      tilt += vec3(w.x * k * a * s, k * a * 0.8 * c, w.y * k * a * s);
    }
    return tilt;
  }`;
export const sea = program(
  `layout(location=0) in vec2 at; out vec3 p; out vec3 from; out float strong;
  ${WAVES}
  void main() {
    p = vec3(at.x + eye.x, 0.0, at.y + eye.z); from = p; strong = 0.55 + 0.25 * place.z;
    wave(p, length(at) * 0.045, strong);
    gl_Position = camera * vec4(p, 1.0);
  }`,
  `in vec3 p; in vec3 from; in float strong;
  uniform sampler2D depth; uniform vec2 lens;
  ${WAVES}
  float away(float z) { return lens.x * lens.y * 2.0 / (lens.y + lens.x - (z * 2.0 - 1.0) * (lens.y - lens.x)); }
  void main() {
    float t = eye.w, d = distance(p, eye.xyz), wide = length(fwidth(from.xz));
    vec3 q = from, tilt = wave(q, wide * 1.5, strong);
    vec2 a = texture(grain, from.xz / 9.0 + t * vec2(0.021, 0.013)).gb - 0.5, b = texture(grain, from.xz / 2.9 - t * vec2(0.045, -0.034)).gb - 0.5, far = texture(grain, from.xz / 310.0 + t * 0.002).gb - 0.5;
    vec2 s = tilt.xz + (a * 0.3 + b * 0.22) * exp(-d / 260.0) + far * 0.05;
    vec3 n = normalize(vec3(s.x, 1.0, s.y)), v = normalize(eye.xyz - p);
    // How much water lies in front of the bottom.
    vec3 ndc = vec3(gl_FragCoord.xy / vec2(textureSize(depth, 0)), gl_FragCoord.z);
    float behind = max(0.0, away(texture(depth, ndc.xy).r) - away(ndc.z)), under = behind * clamp(v.y * 1.4 + 0.06, 0.05, 1.0);
    float shade = covered(p), rough = mix(0.07, 0.3, smoothstep(30.0, 900.0, d));
    vec3 l = sunlight.rgb * max(sun.y, 0.05) * shade + texture(soft, vec3(0.0, 1.0, 0.0)).rgb;
    vec3 left = exp(-under * vec3(0.62, 0.17, 0.12));
    vec3 deep = mix(vec3(0.007, 0.042, 0.052), vec3(0.3, 0.27, 0.2) * vec3(0.7, 0.95, 0.9), left) * l;
    // The sun shines through the thin top of a wave when it is behind it.
    float top = clamp(p.y * 0.9 + 0.25, 0.0, 1.0);
    deep += vec3(0.03, 0.17, 0.14) * sunlight.rgb * shade * top * top * (0.12 + 0.8 * pow(max(dot(-v, normalize(sun.xyz + vec3(0.0, 0.12, 0.0))), 0.0), 4.0));
    vec3 r = reflect(-v, n); r.y = abs(r.y);
    float f = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0) / (1.0 + 2.2 * rough);
    vec3 c = mix(deep, textureLod(shine, r, rough * 5.0).rgb, clamp(f, 0.0, 1.0)) + sunlight.rgb * shade * glint(n, v, sun.xyz, vec3(0.02), rough);
    // White where waves break: on their tops, and where the water gets thin.
    float bubbles = texture(grain, from.xz / 3.1 + t * 0.012).r * 0.6 + texture(grain, from.xz / 0.9 - t * 0.02).g * 0.4;
    float edge = (1.0 - smoothstep(0.0, 1.5, under)) * (0.65 + 0.35 * sin(under * 5.0 - t * 1.3 + bubbles * 5.0));
    float foam = smoothstep(0.42, 0.72, max(edge, smoothstep(0.34, 0.66, tilt.y) * 0.85) + (bubbles - 0.5) * 1.1);
    c = mix(c, vec3(0.72) * l, foam * 0.85 * exp(-d / 900.0));
    color = vec4(haze(c, p), 1.0);
  }`,
);

// --- from the drawn picture to your screen

const PLAIN = "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n";
const FULL = `${PLAIN}out vec2 at; void main() { at = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0; gl_Position = vec4(at, 1.0, 1.0); }`;
const AWAY = `uniform sampler2D depth; uniform vec2 lens; uniform mat3 look;
  float away(vec2 uv) { float z = texture(depth, uv).r * 2.0 - 1.0; return 2.0 * lens.x * lens.y / (lens.y + lens.x - z * (lens.y - lens.x)); }`;

/** Ambient occlusion: how much of the light from around is blocked by what stands close, from distances only. */
export const gaps = [
  FULL,
  `${PLAIN}${AWAY}
  in vec2 at; out vec4 color;
  // Exactly on a point of the picture, or a flat road would seem to have steps.
  vec3 place(vec2 uv) { vec2 s = vec2(textureSize(depth, 0)); uv = (clamp(floor(uv * s), vec2(0.0), s - 1.0) + 0.5) / s; return look * vec3(uv * 2.0 - 1.0, 1.0) * away(uv); }
  void main() {
    vec2 step_ = 1.0 / vec2(textureSize(depth, 0)), uv = (floor(gl_FragCoord.xy) * 2.0 + 0.5) * step_;
    float d = away(uv);
    if (d > 160.0) { color = vec4(1.0); return; }
    vec3 p = place(uv);
    vec3 r = place(uv + vec2(step_.x, 0.0)) - p, l = p - place(uv - vec2(step_.x, 0.0)), t = place(uv + vec2(0.0, step_.y)) - p, b = p - place(uv - vec2(0.0, step_.y));
    vec3 n = normalize(cross(dot(r, r) < dot(l, l) ? r : l, dot(t, t) < dot(b, b) ? t : b));
    if (dot(n, p) > 0.0) n = -n;
    float reach = mix(0.45, 2.2, smoothstep(4.0, 60.0, d)), size = reach / d / length(look[1]) * 0.5;
    float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853, sum = 0.0;
    float wide = length(look[1]) / length(look[0]);
    for (int i = 0; i < 14; i++) {
      float k = (float(i) + 0.5) / 14.0, a = float(i) * 2.399963 + turn;
      vec3 v = place(uv + vec2(cos(a) * wide, sin(a)) * k * min(size, 0.12)) - p;
      float q = dot(v, v);
      sum += max(0.0, dot(v, n) - 0.012 * d * 0.12 - 0.01) / (q + 0.02 * reach) * smoothstep(reach * reach * 2.5, 0.0, q);
    }
    color = vec4(mix(clamp(1.0 - sum * reach * 0.2, 0.0, 1.0), 1.0, smoothstep(90.0, 160.0, d)));
  }`,
];
/** Takes the grain out, but not across an edge. */
export const calm = [
  FULL,
  `${PLAIN}${AWAY}
  uniform sampler2D gap; in vec2 at; out vec4 color;
  void main() {
    vec2 uv = at * 0.5 + 0.5, s = 1.0 / vec2(textureSize(gap, 0)); float d = away(uv), sum = 0.0, all = 0.0;
    for (int i = -2; i < 2; i++) for (int k = -2; k < 2; k++) {
      vec2 q = uv + (vec2(float(i), float(k)) + 0.5) * s; float w = exp(-abs(away(q) - d) / (0.02 * d + 0.02)) + 1e-4;
      sum += texture(gap, q).r * w; all += w;
    }
    color = vec4(sum / all);
  }`,
];

export const finish = [
  FULL,
  `${PLAIN}${AWAY}
  uniform sampler2D picture; uniform sampler2D gap; uniform float light; uniform float shutter; uniform vec3 stand; uniform mat4 last; uniform float full;
  in vec2 at; out vec4 color;
  vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  vec3 seen(vec2 uv) { return texture(picture, uv).rgb * (full > 0.5 ? mix(0.12, 1.0, texture(gap, uv).r) : 1.0); }
  void main() {
    vec2 uv = at * 0.5 + 0.5, r = 1.0 / vec2(textureSize(picture, 0));
    vec4 here = texture(picture, uv);
    vec3 c = seen(uv);
    vec3 near = (texture(picture, uv + vec2(r.x, 0.0)).rgb + texture(picture, uv - vec2(r.x, 0.0)).rgb + texture(picture, uv + vec2(0.0, r.y)).rgb + texture(picture, uv - vec2(0.0, r.y)).rgb) * 0.25;
    c = max(c + clamp(here.rgb - near, -0.05, 0.05) * 0.4, 0.0); // a little sharper
    // Motion blur: where was this spot a moment ago? Riders move along with the camera, so they stay sharp.
    if (shutter > 0.0 && here.a > 0.2) {
      vec4 q = last * vec4(stand + look * vec3(at, 1.0) * away(uv), 1.0);
      vec2 v = (uv - (q.xy / q.w * 0.5 + 0.5)) * shutter;
      float l = length(v); v *= min(1.0, 0.045 / max(l, 1e-6));
      if (length(v / r) > 1.0) {
        float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5, all = 1.0;
        for (int i = 0; i < 8; i++) {
          vec2 w = uv + v * ((float(i) + 0.5 + turn) / 8.0 - 0.5);
          if (texture(picture, w).a > 0.2) { c += seen(w); all += 1.0; }
        }
        c /= all;
      }
    }
    c = film(c * light * (1.0 - 0.22 * dot(at, at) * 0.5));
    c = pow(c, vec3(1.0 / 2.2));
    color = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - 0.5) / 255.0, 1.0);
  }`,
];
