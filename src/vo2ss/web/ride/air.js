// Light and air. The blue of the sky, the red of the evening and the haze over far hills all come from the
// same sums: how air (Rayleigh), dust (Mie) and ozone scatter and hold back sunlight, over a round earth.
// The result is a sky with real brightness (HDR), which then lights everything else.

const EARTH = 6360e3;
const TOP = 6460e3;
const RAYLEIGH = [5.802e-6, 13.558e-6, 33.1e-6]; // for red, green and blue
const MIE = 3.996e-6;
const MIE_ALL = 4.44e-6;
const OZONE = [0.65e-6, 1.881e-6, 0.085e-6];
const SUN = 10.5; // how strong the sun is above the air, in the units of this app

/** What is left of the sunlight down here: orange when the sun is low. */
export function sunlight([, up], height, dust) {
  const steps = 48;
  const start = EARTH + height;
  const long = -start * up + Math.sqrt((start * up) ** 2 - start * start + TOP * TOP);
  const sum = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const t = ((i + 0.5) / steps) * long;
    const h = Math.max(0, Math.sqrt(start * start + t * t + 2 * start * t * up) - EARTH);
    const [air, dirt, ozone] = [Math.exp(-h / 8000), Math.exp(-h / 1200) * dust, Math.max(0, 1 - Math.abs(h - 25e3) / 15e3)];
    sum.forEach((_, c) => (sum[c] += ((RAYLEIGH[c] * air + MIE_ALL * dirt + OZONE[c] * ozone) * long) / steps));
  }
  return sum.map((v) => (Math.exp(-v) * SUN) / Math.PI);
}

const vec = (values) => `vec3(${values.map((v) => v.toExponential(4)).join(", ")})`;

/** Where a direction lies on the picture of the sky. More points close to the horizon, where most happens. */
export const FIND = `
vec2 inSky(vec3 d) {
  float e = asin(clamp(d.y, -1.0, 1.0)) / 1.5707963;
  return vec2(atan(d.z, d.x) / 6.2831853 + 0.5, 0.5 + 0.5 * sign(e) * sqrt(abs(e)));
}`;

const HEAD = "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube;\n";
const FULL = `${HEAD}out vec2 at; void main() { at = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0; gl_Position = vec4(at, 1.0, 1.0); }`;

/** The whole sky once, as a flat picture. */
export const scatter = [
  FULL,
  `${HEAD}
  in vec2 at; out vec4 color;
  uniform vec3 sun; uniform float high; uniform float dust;
  const vec3 R = ${vec(RAYLEIGH)}, O = ${vec(OZONE)};
  const float M = ${MIE.toExponential(4)}, MA = ${MIE_ALL.toExponential(4)};
  float reach(vec3 o, vec3 d, float r, float way) { float b = dot(o, d), h = b * b - dot(o, o) + r * r; return h < 0.0 ? -1.0 : -b + way * sqrt(h); }
  vec3 dense(vec3 p) { float h = max(0.0, length(p) - ${EARTH.toExponential(4)}); return vec3(exp(-h / 8000.0), exp(-h / 1200.0) * dust, max(0.0, 1.0 - abs(h - 25e3) / 15e3)); }
  vec3 lost(vec3 d) { return R * d.x + vec3(MA * d.y) + O * d.z; }
  vec3 through(vec3 o) {
    float l = reach(o, sun, ${TOP.toExponential(4)}, 1.0) / 8.0; vec3 s = vec3(0.0);
    for (int i = 0; i < 8; i++) s += lost(dense(o + sun * l * (float(i) + 0.5))) * l;
    return exp(-s) * step(reach(o, sun, ${EARTH.toExponential(4)}, -1.0), 0.0);
  }
  void main() {
    float a = at.x * 3.14159265, e = sign(at.y) * at.y * at.y * 1.5707963;
    vec3 d = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a)), o = vec3(0.0, ${EARTH.toExponential(4)} + high + 2.0, 0.0);
    float ground = reach(o, d, ${EARTH.toExponential(4)}, -1.0), l = ground > 0.0 ? ground : reach(o, d, ${TOP.toExponential(4)}, 1.0);
    float m = dot(d, sun), g = 0.8;
    float pr = 0.0596831 * (1.0 + m * m), pm = 0.1193662 * (1.0 - g * g) * (1.0 + m * m) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * m, 1.5));
    float more = 0.022 + 0.062 * smoothstep(-0.05, 0.6, sun.y); // light that bounced more than once
    vec3 left = vec3(1.0), sum = vec3(0.0); float before = 0.0;
    for (int i = 0; i < 40; i++) {
      float t = (float(i) + 1.0) / 40.0; t *= t * l; float dt = t - before; vec3 p = o + d * (before + dt * 0.5); before = t;
      vec3 n = dense(p), s = exp(-lost(n) * dt), lit = through(p);
      vec3 in_ = lit * (R * n.x * pr + M * n.y * pm) + (lit * 0.7 + 0.3) * more * (R * n.x + M * n.y);
      sum += left * in_ * dt; left *= s;
    }
    color = vec4(sum * ${SUN.toFixed(1)}, 1.0);
  }`,
];

/** Six sides of a box around you. */
const SIDE = `uniform int side;
vec3 toward(vec2 a) {
  if (side == 0) return vec3(1.0, -a.y, -a.x); if (side == 1) return vec3(-1.0, -a.y, a.x);
  if (side == 2) return vec3(a.x, 1.0, a.y); if (side == 3) return vec3(a.x, -1.0, -a.y);
  if (side == 4) return vec3(a.x, -a.y, 1.0); return vec3(-a.x, -a.y, -1.0);
}`;

/** The sky with its clouds, and the land under it, seen from where you are. */
export const surround = (clouds) => [
  FULL,
  `${HEAD}${SIDE}${FIND}
  uniform sampler2D air; uniform sampler2D grain; uniform vec3 sun; uniform vec3 sunlight; uniform vec3 land;
  in vec2 at; out vec4 color;
  const float now = 0.0;
  ${clouds}
  void main() {
    vec3 d = normalize(toward(at)), c = texture(air, inSky(vec3(d.x, max(d.y, 0.0), d.z))).rgb;
    c = withClouds(c, d);
    vec3 low = land * (sunlight * max(sun.y, 0.0) + texture(air, vec2(0.5, 0.95)).rgb + texture(air, inSky(vec3(0.7, 0.2, 0.7))).rgb);
    color = vec4(mix(c, low, smoothstep(0.02, -0.08, d.y)), 1.0);
  }`,
];

/** The surroundings as a rougher and rougher surface mirrors them, and as a dull surface receives them. */
export const soften = [
  FULL,
  `${HEAD}${SIDE}
  uniform samplerCube around; uniform float rough;
  in vec2 at; out vec4 color;
  float turned(uint b) { b = (b << 16u) | (b >> 16u); b = ((b & 0x55555555u) << 1u) | ((b & 0xAAAAAAAAu) >> 1u); b = ((b & 0x33333333u) << 2u) | ((b & 0xCCCCCCCCu) >> 2u); b = ((b & 0x0F0F0F0Fu) << 4u) | ((b & 0xF0F0F0F0u) >> 4u); b = ((b & 0x00FF00FFu) << 8u) | ((b & 0xFF00FF00u) >> 8u); return float(b) * 2.3283064e-10; }
  void main() {
    vec3 n = normalize(toward(at)), x = normalize(cross(abs(n.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), n)), z = cross(n, x);
    vec3 sum = vec3(0.0); float all = 0.0; const int COUNT = 96;
    for (int i = 0; i < COUNT; i++) {
      vec2 u = vec2((float(i) + 0.5) / float(COUNT), turned(uint(i)));
      float a = u.x * 6.2831853;
      if (rough < 0.0) { // dull: every side counts, most from straight ahead
        float s = sqrt(u.y);
        sum += min(textureLod(around, x * cos(a) * s + z * sin(a) * s + n * sqrt(1.0 - u.y), 4.0).rgb, 30.0); all += 1.0;
      } else {
        float r = rough * rough, c = sqrt((1.0 - u.y) / (1.0 + (r * r - 1.0) * u.y)), s = sqrt(1.0 - c * c);
        vec3 h = x * cos(a) * s + z * sin(a) * s + n * c, l = 2.0 * dot(n, h) * h - n; float w = dot(n, l);
        if (w > 0.0) { sum += min(textureLod(around, l, rough * 5.0).rgb, 30.0) * w; all += w; }
      }
    }
    color = vec4(sum / all, 1.0);
  }`,
];
