// The body of a rider, made in its own worker. A body is described by how far each point in space is from the skin
// (a distance field): bones with muscles around them, that flow into each other. A net is then drawn over that skin.

import { ARM, BONES, FOREARM, REST, SHIN, THIGH, unit } from "./skeleton.js";

export const PARTS = { body: 0, head: 1, helmet: 2, lens: 3, frame: 4, shoe: 5, hand: 6 };
export const LAYOUT = [3, 3, 4, 4, 3]; // for each point: place, direction, clothes, three bones and the part, two weights and how open it is
const ALL = LAYOUT.reduce((a, b) => a + b);

const { min, max, abs, sqrt, hypot } = Math;
const clamp = (v, a, b) => min(b, max(a, v));
const ease = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Two shapes that flow together over a distance k. */
const join = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
};
const cut = (a, b, k) => -join(-a, b, k);
const ball = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const [a, b, c] = [(x - cx) / rx, (y - cy) / ry, (z - cz) / rz];
  const k0 = sqrt(a * a + b * b + c * c);
  const k1 = hypot(a / rx, b / ry, c / rz);
  return k1 < 1e-6 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
const stick = (x, y, z, ax, ay, az, bx, by, bz, ra, rb = ra) => {
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  const t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - ra - (rb - ra) * t;
};

/** A smooth line through a few rows of numbers; the first number says where. */
function curve(rows) {
  const n = rows[0].length;
  const out = new Float64Array(n);
  const slope = rows.map((row, i) => {
    const [a, b] = [rows[max(0, i - 1)], rows[min(rows.length - 1, i + 1)]];
    return row.map((_, k) => (b[k] - a[k]) / (b[0] - a[0]));
  });
  return (at) => {
    const t = clamp(at, rows[0][0], rows.at(-1)[0]);
    let i = 0;
    while (i < rows.length - 2 && t > rows[i + 1][0]) i++;
    const [a, b] = [rows[i], rows[i + 1]];
    const w = b[0] - a[0];
    const u = (t - a[0]) / w;
    const [h1, h2] = [u * u * (3 - 2 * u), u * u * u - 2 * u * u + u];
    const h3 = u * u * u - u * u;
    for (let k = 0; k < n; k++) out[k] = a[k] * (1 - h1) + b[k] * h1 + w * (h2 * slope[i][k] + h3 * slope[i + 1][k]);
    return out;
  };
}

/** A limb: at each length its middle (to the front, to the outside) and its half thickness (front, side). */
function limb({ at, axes: [u, f, s] }, rows) {
  const [shape, last] = [curve(rows), rows.at(-1)[0]];
  const self = (x, y, z) => {
    const [dx, dy, dz] = [x - at[0], y - at[1], z - at[2]];
    self.t = dx * u[0] + dy * u[1] + dz * u[2];
    self.f = dx * f[0] + dy * f[1] + dz * f[2];
    self.s = dx * s[0] + dy * s[1] + dz * s[2];
    const [, mf, ms, a, b] = shape(self.t);
    return ball(self.t - clamp(self.t, 0, last), self.f, self.s, 0, mf, ms, min(a, b), a, b);
  };
  /** A muscle on this limb. */
  self.muscle = (t, front, side, long, thickF, thickS) => ball(self.t, self.f, self.s, t, front, side, long, thickF, thickS);
  return self;
}

// --- the body, for the right half: the left one is its mirror

const { thighR, shinR, armR, forearmR, footR, handR, chest } = REST.frames;

const thigh = limb(thighR, [[0, 0, 0, 0.084, 0.076], [0.1, 0.006, 0.004, 0.087, 0.076], [0.2, 0.008, 0.005, 0.077, 0.069], [0.3, 0.006, 0, 0.061, 0.056], [0.38, 0.002, 0, 0.049, 0.048], [THIGH, 0, 0, 0.044, 0.046]]);
const shin = limb(shinR, [[0, 0, 0, 0.044, 0.046], [0.05, -0.006, 0, 0.044, 0.044], [0.12, -0.006, 0, 0.041, 0.039], [0.19, -0.006, 0, 0.037, 0.035], [0.27, -0.005, 0, 0.03, 0.0275], [0.35, -0.003, 0, 0.0245, 0.022], [SHIN, -0.002, 0, 0.029, 0.024]]);
const upper = limb(armR, [[0, 0.002, 0, 0.049, 0.048], [0.06, 0.002, 0, 0.044, 0.043], [0.14, 0.003, 0, 0.041, 0.037], [0.22, 0.001, 0, 0.036, 0.034], [ARM, 0, 0, 0.033, 0.036]]);
const lower = limb(forearmR, [[0, 0, 0, 0.033, 0.036], [0.05, 0.002, 0.002, 0.037, 0.039], [0.1, 0.002, 0.001, 0.035, 0.037], [0.17, 0, 0, 0.027, 0.03], [FOREARM, 0, 0, 0.0195, 0.026]]);

// The back is one arch from the saddle to the neck: x, y, half as deep, half as wide.
const SPINE = [[-0.222, 0.965, 0.07, 0.112], [-0.168, 1.045, 0.097, 0.141], [-0.086, 1.158, 0.094, 0.14], [0, 1.25, 0.095, 0.138], [0.082, 1.32, 0.107, 0.15], [0.148, 1.366, 0.111, 0.163], [0.203, 1.405, 0.09, 0.15], [0.236, 1.437, 0.068, 0.084], [0.252, 1.453, 0.0625, 0.07]];
const spine = (() => {
  let long = 0;
  const shape = curve(SPINE.map((row, i) => {
    if (i) long += hypot(row[0] - SPINE[i - 1][0], row[1] - SPINE[i - 1][1]);
    return [long, ...row];
  }));
  const count = 40;
  const points = Array.from({ length: count + 1 }, (_, i) => Array.from(shape((i / count) * long)));
  const self = (x, y, z) => {
    let [best, at, where] = [1e9, 0, 0];
    for (let i = 0; i < count; i++) {
      const [a, b] = [points[i], points[i + 1]];
      const [dx, dy] = [b[1] - a[1], b[2] - a[2]];
      const t = clamp(((x - a[1]) * dx + (y - a[2]) * dy) / (dx * dx + dy * dy), 0, 1);
      const d = (x - a[1] - dx * t) ** 2 + (y - a[2] - dy * t) ** 2;
      if (d < best) [best, at, where] = [d, i, t];
    }
    const [a, b] = [points[at], points[at + 1]];
    const m = (k) => a[k] + (b[k] - a[k]) * where;
    const [tx, ty] = unit([b[1] - a[1], b[2] - a[2], 0]);
    const [dx, dy] = [x - m(1), y - m(2)];
    self.t = m(0);
    self.deep = dy * tx - dx * ty; // above zero: the side of the back
    const [deep, wide] = [m(3), m(4)];
    // A little flatter than an oval at the sides, as ribs are.
    return ball(dx * tx + dy * ty, self.deep, z * (1 - 0.05 * ease(0.03, 0.12, z)), 0, 0, 0, min(deep, wide), deep, wide);
  };
  self.long = long;
  return self;
})();

const near = { torso: 0, arm: 0, leg: 0 };
function body(x, y, z) {
  z = abs(z);
  let torso = spine(x, y, z);
  // seat muscles, shoulder blades, and the muscle from the neck to the shoulder
  torso = join(torso, ball(x, y, z, -0.204, 1.03, 0.064, 0.08, 0.088, 0.068), 0.05);
  torso = join(torso, ball(x, y, z, 0.115, 1.425, 0.082, 0.075, 0.04, 0.05), 0.045);
  torso = join(torso, stick(x, y, z, 0.215, 1.447, 0.03, 0.198, 1.41, 0.15, 0.04, 0.036), 0.05);
  torso = join(torso, ball(x, y, z, 0.2, 1.335, 0.075, 0.06, 0.07, 0.075), 0.05); // chest

  const hx = x - REST.joints.hipR[0];
  let leg = 1;
  if (hypot(hx, y - 0.62, z - 0.1) < 0.72 && y < 1.2) {
    leg = thigh(x, y, z);
    leg = join(leg, thigh.muscle(0.2, 0.034, 0.03, 0.15, 0.042, 0.036), 0.03); // outside of the thigh
    leg = join(leg, thigh.muscle(0.35, 0.026, -0.024, 0.055, 0.026, 0.024), 0.018); // the drop above the knee
    leg = join(leg, thigh.muscle(0.36, 0.022, 0.024, 0.06, 0.022, 0.02), 0.02);
    leg = join(leg, thigh.muscle(0.2, -0.036, 0, 0.17, 0.038, 0.046), 0.03); // back of the thigh
    let calf = shin(x, y, z);
    calf = join(calf, shin.muscle(-0.002, 0.026, 0, 0.034, 0.022, 0.026), 0.022); // kneecap
    calf = join(calf, shin.muscle(0.055, 0.03, 0, 0.022, 0.012, 0.014), 0.025);
    // The calf: two heads with a groove between them. The inner one is larger and reaches lower.
    calf = join(calf, shin.muscle(0.138, -0.034, -0.0225, 0.092, 0.036, 0.0295), 0.011);
    calf = join(calf, shin.muscle(0.118, -0.032, 0.0235, 0.078, 0.033, 0.0285), 0.011);
    calf = join(calf, shin.muscle(0.245, -0.014, 0, 0.09, 0.021, 0.028), 0.018); // the flat muscle below it
    calf = join(calf, shin.muscle(0.15, 0.014, 0.021, 0.125, 0.024, 0.018), 0.016); // beside the shinbone
    calf = join(calf, shin.muscle(0.365, -0.022, 0, 0.085, 0.0095, 0.009), 0.016); // the tendon to the heel
    calf = join(calf, shin.muscle(0.422, 0, 0.022, 0.017, 0.012, 0.011), 0.014); // ankle bones
    calf = join(calf, shin.muscle(0.415, 0.002, -0.022, 0.017, 0.012, 0.011), 0.014);
    leg = join(leg, calf, 0.022);
  }
  let arm = 1;
  if (x > 0.05 && y > 0.8) {
    arm = join(upper(x, y, z), upper.muscle(0.035, 0, 0.012, 0.075, 0.052, 0.046), 0.03); // the round of the shoulder
    arm = join(arm, upper.muscle(0.165, 0.017, 0, 0.08, 0.029, 0.028), 0.02); // biceps
    arm = join(arm, upper.muscle(0.13, -0.018, 0.004, 0.1, 0.03, 0.032), 0.02); // triceps
    let fore = lower(x, y, z);
    fore = join(fore, lower.muscle(0.055, 0.008, 0.016, 0.085, 0.029, 0.024), 0.02);
    fore = join(fore, lower.muscle(0.07, -0.006, -0.012, 0.085, 0.029, 0.027), 0.02);
    arm = join(arm, fore, 0.02);
  }
  Object.assign(near, { torso, arm, leg });
  return join(join(torso, leg, 0.055), arm, 0.045);
}

// --- the head. Its own space: zero between the ears, x to the face.

const HEAD = [0.338, 1.536, 0];
export const skull = (x, y, z) => ball(x, y, z, -0.013, 0.043, 0, 0.099, 0.084, 0.0765);
function head(wx, wy, wz) {
  const [x, y, z] = [wx - HEAD[0], wy - HEAD[1], abs(wz)];
  let d = skull(x, y, z);
  if (d < 0.2) {
    d = join(d, ball(x, y, z, 0.036, 0.034, 0, 0.055, 0.058, 0.061), 0.03); // forehead
    d = join(d, ball(x, y, z, 0.029, -0.03, 0, 0.056, 0.072, 0.053), 0.03); // face
    d = join(d, stick(x, y, z, 0.004, -0.053, 0.0495, 0.068, -0.089, 0.013, 0.0135, 0.0135), 0.028); // jaw
    d = join(d, ball(x, y, z, 0.076, -0.09, 0, 0.0165, 0.0155, 0.02), 0.016); // chin
    d = join(d, ball(x, y, z, 0.058, -0.019, 0.044, 0.023, 0.0135, 0.019), 0.02); // cheekbone
    d = join(d, stick(x, y, z, 0.086, 0.024, 0.008, 0.071, 0.023, 0.044, 0.0095, 0.008), 0.014); // brow
    d = cut(d, ball(x, y, z, 0.096, 0.002, 0.0315, 0.017, 0.0125, 0.0165), 0.016); // eye socket
    d = join(d, ball(x, y, z, 0.0725, 0.0015, 0.031, 0.0135, 0.0125, 0.0135), 0.004); // eye
    d = join(d, stick(x, y, z, 0.0735, 0.0085, 0.02, 0.073, 0.0095, 0.042, 0.0085, 0.0075), 0.005); // eyelids
    d = join(d, stick(x, y, z, 0.086, 0.012, 0, 0.1105, -0.028, 0, 0.0068, 0.0092), 0.011); // nose
    d = join(d, ball(x, y, z, 0.1, -0.034, 0.0105, 0.0115, 0.0078, 0.0068), 0.008);
    d = cut(d, ball(x, y, z, 0.1025, -0.0425, 0.0068, 0.006, 0.0045, 0.0036), 0.004);
    d = join(d, ball(x, y, z, 0.0825, -0.0605, 0, 0.0145, 0.0165, 0.026), 0.012); // the round behind the lips
    d = join(d, ball(x, y, z, 0.0935, -0.0565, 0.0065, 0.0065, 0.0046, 0.0135), 0.005); // upper lip
    d = join(d, ball(x, y, z, 0.0925, -0.0665, 0, 0.007, 0.0054, 0.0165), 0.005); // lower lip
    d = cut(d, stick(x, y, z, 0.1025, -0.0613, 0, 0.0855, -0.0622, 0.0225, 0.0024, 0.0024), 0.005); // mouth
    d = cut(d, ball(x, y, z, 0.099, -0.0775, 0, 0.0085, 0.005, 0.016), 0.01); // below the lips
    // ear: a bowl with an edge
    let ear = ball(x + 0.16 * (y + 0.004), y, z - 0.18 * (-x + 0.01), -0.008, -0.002, 0.0765, 0.0175, 0.031, 0.0085);
    ear = cut(ear, ball(x, y, z, -0.004, 0.001, 0.0885, 0.0095, 0.019, 0.009), 0.006);
    d = join(d, ear, 0.007);
    // neck, with the two strong bands from behind the ear to the front
    d = join(d, stick(x, y, z, -0.026, -0.03, 0, -0.116, -0.112, 0, 0.0545, 0.062), 0.035);
    d = join(d, stick(x, y, z, -0.022, -0.035, 0.05, -0.08, -0.118, 0.026, 0.0125, 0.011), 0.02);
    d = join(d, ball(x, y, z, 0.008, -0.105, 0, 0.012, 0.014, 0.01), 0.022); // throat
  }
  return d;
}

/** The helmet: a smooth shell with long openings, that follow the wind. */
const SHELL = [-0.026, 0.05, 0.146, 0.103, 0.0985];
function edge(x) { // how low it reaches: above the eyes, over the ears, and deep behind the head
  return 0.049 - 0.017 * ease(0.09, 0.02, x) - 0.05 * ease(-0.045, -0.13, x) + 0.006 * ease(-0.02, 0.02, x) * ease(0.06, 0.02, x);
}
const shell = (x, y, z) => ball(x, y, z, SHELL[0], SHELL[1], 0, SHELL[2] * (x < SHELL[0] ? 1.1 : 1), SHELL[3], SHELL[4]);
function helmet(wx, wy, wz) {
  const [x, y, z] = [wx - HEAD[0], wy - HEAD[1], abs(wz)];
  const outer = shell(x, y, z);
  if (outer > 0.05) return outer;
  let d = cut(outer, skull(x, y, z) - 0.006, 0.004);
  // openings: three rows on each side of the middle, short at the front and long behind
  const across = Math.atan2(z / SHELL[4], max(0.02, (y - SHELL[1] + 0.02) / SHELL[3]));
  for (const [angle, from, to, wide] of [[0, 0.016, 0.092, 0.0105], [0, -0.16, -0.008, 0.0085], [0.46, 0.012, 0.082, 0.0115], [0.5, -0.158, -0.012, 0.0095], [0.98, -0.006, 0.066, 0.0105], [0.98, -0.142, -0.03, 0.0095]]) {
    const middle = (from + to) / 2;
    const pinch = 1 - 0.5 * ease(0.02, 0.14, abs(x + 0.02));
    const slot = hypot(max(abs(x - middle) - (to - from) / 2 + wide, 0), abs(across - angle * (0.72 + 0.28 * pinch)) * 0.094) - wide * (0.75 + 0.35 * pinch);
    d = cut(d, max(slot, -outer - 0.019), 0.006);
  }
  return -join(-d, y - edge(x), 0.007);
}

// --- hand and shoe, in the space of their bone

const FINGERS = [[0.034, 0.0092], [0.0155, 0.0098], [-0.0035, 0.0094], [-0.0215, 0.0082]];
function hand(x, y, z) {
  let d = ball(x, y, z, -0.022, 0.0265, 0.004, 0.05, 0.0155, 0.036);
  d = join(d, ball(x, y, z, -0.05, 0.0235, 0, 0.036, 0.0165, 0.027), 0.02);
  d = join(d, ball(x, y, z, -0.028, 0.017, -0.02, 0.034, 0.015, 0.014), 0.014); // the ball of the thumb
  for (const [at, r] of FINGERS) {
    const finger = join(stick(x, y, z, at - 0.006, 0.0255, 0.026, at + 0.004, 0.009, 0.0385, r, r * 0.95), stick(x, y, z, at + 0.004, 0.009, 0.0385, at + 0.003, -0.021, 0.021, r * 0.95, r * 0.82), 0.004);
    d = join(d, finger, 0.005);
  }
  return join(d, join(stick(x, y, z, -0.028, 0.017, -0.026, 0.008, 0.007, -0.0325, 0.0125, 0.0108), stick(x, y, z, 0.008, 0.007, -0.0325, 0.035, -0.002, -0.0245, 0.0105, 0.0088), 0.005), 0.01);
}
const last = curve([[-0.062, -0.054, 0.03, 0.022, 0], [-0.035, -0.045, 0.042, 0.031, 0], [0.005, -0.043, 0.045, 0.034, 0], [0.05, -0.053, 0.035, 0.037, 0], [0.1, -0.061, 0.026, 0.046, 0], [0.14, -0.065, 0.021, 0.044, -0.002], [0.18, -0.068, 0.0165, 0.033, -0.006], [0.2, -0.069, 0.012, 0.02, -0.009]]);
function shoe(x, y, z) {
  const [, my, tall, wide, side] = last(x);
  let d = ball(x - clamp(x, -0.05, 0.185), y, z, 0, my, side, 0.02, tall, wide);
  d = join(d, stick(x, y, z, 0.004, -0.045, 0, -0.004, 0.0, 0, 0.037, 0.0345), 0.03);
  d = max(d, y - 0.012 - 0.12 * abs(x + 0.01)); // the opening
  d = join(d, ball(x, y, z, 0.066, -0.0275, 0.012, 0.0105, 0.0075, 0.0105), 0.003); // the dial
  d = join(d, ball(x, y, z, 0.105, -0.0425, 0.012, 0.0105, 0.0075, 0.0105), 0.003);
  return -join(-d, y + 0.0865, 0.008); // flat below
}

// --- a net over the skin (surface nets)

/** Points and triangles where the field is zero. Only looks closely where the skin can be. */
function net(field, [x0, y0, z0], [x1, y1, z1], step) {
  const size = [x1 - x0, y1 - y0, z1 - z0].map((v) => Math.ceil(v / step / 4) * 4 + 1);
  const [nx, ny, nz] = size;
  const values = new Float32Array(nx * ny * nz).fill(1);
  const live = [];
  const reach = step * 2 * sqrt(3) * 1.35 + step;
  for (let k = 0; k < nz - 1; k += 4)
    for (let j = 0; j < ny - 1; j += 4)
      for (let i = 0; i < nx - 1; i += 4) {
        if (abs(field(x0 + (i + 2) * step, y0 + (j + 2) * step, z0 + (k + 2) * step)) > reach) continue;
        live.push([i, j, k]);
        for (let c = k; c <= k + 4; c++)
          for (let b = j; b <= j + 4; b++)
            for (let a = i; a <= i + 4; a++) {
              const o = (c * ny + b) * nx + a;
              if (values[o] === 1) values[o] = field(x0 + a * step, y0 + b * step, z0 + c * step);
            }
      }
  const [points, index, at] = [[], [], new Map()];
  const across = [1, nx, nx * ny];
  for (const [i, j, k] of live)
    for (let c = k; c < k + 4; c++)
      for (let b = j; b < j + 4; b++)
        for (let a = i; a < i + 4; a++) {
          const o = (c * ny + b) * nx + a;
          let [inside, count, sx, sy, sz] = [0, 0, 0, 0, 0];
          for (let q = 0; q < 8; q++) if (values[o + (q & 1) + ((q >> 1) & 1) * nx + (q >> 2) * across[2]] < 0) inside |= 1 << q;
          if (inside === 0 || inside === 255) continue;
          for (let q = 0; q < 8; q++)
            for (let e = 0; e < 3; e++) {
              if (q & (1 << e)) continue;
              const r = q | (1 << e);
              if (((inside >> q) & 1) === ((inside >> r) & 1)) continue;
              const [u, v] = [q, r].map((w) => values[o + (w & 1) + ((w >> 1) & 1) * nx + (w >> 2) * across[2]]);
              const t = u / (u - v);
              sx += (q & 1) + (e === 0 ? t : 0);
              sy += ((q >> 1) & 1) + (e === 1 ? t : 0);
              sz += (q >> 2) + (e === 2 ? t : 0);
              count++;
            }
          at.set(o, points.length / 3);
          points.push(x0 + (a + sx / count) * step, y0 + (b + sy / count) * step, z0 + (c + sz / count) * step);
        }
  for (const o of at.keys())
    for (let e = 0; e < 3; e++) {
      if (values[o] < 0 === values[o + across[e]] < 0) continue;
      const [u, v] = [across[(e + 1) % 3], across[(e + 2) % 3]];
      const corners = [at.get(o - u - v), at.get(o - v), at.get(o), at.get(o - u)];
      if (corners.includes(undefined)) continue;
      const [p, q, r, s] = values[o] < 0 ? corners : corners.toReversed();
      index.push(p, q, r, p, r, s);
    }
  return { points, index };
}

const bone = (name) => BONES.indexOf(name);
const three = (all) => {
  const best = Object.entries(all).filter(([, w]) => w > 0.002).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const sum = best.reduce((total, [, w]) => total + w, 0);
  while (best.length < 3) best.push([best[0][0], 0]);
  return [best.map(([name]) => bone(name)), best.map(([, w]) => w / sum)];
};
/** From one bone to the next, with the half one in between. t runs from -1 to 1. */
const pass = (t, first, middle, second) => {
  const v = clamp(t, -1, 1);
  return { [first]: max(0, -v), [middle]: 1 - abs(v), [second]: max(0, v) };
};

/** Which bones a point of the body follows. */
function follows(x, y, z) {
  const side = z < 0 ? "L" : "R";
  body(x, y, z);
  const { torso, arm, leg } = near;
  const all = {};
  const give = (weights, share) => Object.entries(weights).forEach(([name, w]) => w > 0 && (all[name] = (all[name] ?? 0) + w * share));
  const legs = min(ease(-0.05, 0.045, torso - leg), ease(-0.03, 0.09, thigh.t)) * ease(0, 0.04, abs(z));
  const arms = ease(-0.035, 0.035, torso - arm) * (arm < leg ? 1 : 0);
  give(pass((spine.t / spine.long - 0.52) / 0.36, "pelvis", "waist", "chest"), (1 - legs) * (1 - arms));
  if (legs > 0) {
    const low = pass(planeOf(thighR, shinR, x, y, abs(z)) / 0.05, `thigh${side}`, `knee${side}`, `shin${side}`);
    const foot = ease(SHIN - 0.03, SHIN + 0.02, shin.t);
    const upperPart = pass(legs * 2 - 1, "pelvis", `hip${side}`, `thigh${side}`);
    for (const [name, w] of Object.entries(low)) if (!name.startsWith("thigh")) give({ [name]: w * (1 - foot), [`foot${side}`]: w * foot }, legs * (1 - arms));
    give(upperPart, low[`thigh${side}`] * (1 - arms) * legs);
  }
  if (arms > 0) {
    const low = pass(planeOf(armR, forearmR, x, y, abs(z)) / 0.04, `arm${side}`, `elbow${side}`, `forearm${side}`);
    const wrist = ease(FOREARM - 0.03, FOREARM + 0.015, lower.t);
    for (const [name, w] of Object.entries(low)) if (!name.startsWith("arm")) give({ [name]: w * (1 - wrist), [`hand${side}`]: w * wrist }, arms);
    give(pass(arms * 2 - 1, "chest", `shoulder${side}`, `arm${side}`), low[`arm${side}`] * arms);
  }
  return three(all);
}
/** How far past the joint, measured from the plane that cuts it in half. */
function planeOf(first, second, x, y, z) {
  const n = unit([0, 1, 2].map((i) => first.axes[0][i] + second.axes[0][i]));
  return (x - second.at[0]) * n[0] + (y - second.at[1]) * n[1] + (z - second.at[2]) * n[2];
}

/** How far inside each piece of clothing: jersey, shorts, socks, and where the sleeve leaves the body. */
export const [SLEEVE, HEM, LEGS, SOCK] = [0.2, 0.135, 0.27, 0.285];
function clothes(x, y, z) {
  body(x, y, z);
  const { torso, arm, leg } = near;
  const armed = ease(-0.02, 0.03, torso - arm) * (y > 0.8 && x > 0.05 ? 1 : 0);
  const legged = ease(-0.02, 0.03, torso - leg);
  const sleeve = planeOf(armR, forearmR, x, y, abs(z)) > 0 ? -0.1 : SLEEVE - upper.t;
  const hem = spine.t - HEM - 0.012 * ease(0.02, -0.08, spine.deep);
  const jersey = armed > 0.5 ? sleeve : hem - 0.05 * legged;
  const legsOf = planeOf(thighR, shinR, x, y, abs(z)) > 0 ? -0.1 : LEGS - thigh.t;
  return [clamp(jersey, -0.1, 0.4), clamp(armed > 0.5 ? -0.1 : legged > 0.5 ? legsOf : 0.1, -0.1, 0.1), clamp(legged > 0.5 ? shin.t - SOCK : -0.1, -0.1, 0.1), clamp(spine.deep, -0.12, 0.12) + armed * 0.5];
}

const line = (x, y, ax, ay, bx, by) => {
  const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1);
  return hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t);
};
/** On the head: hair, lips, straps of the helmet, and eyebrows. */
function features(wx, wy, wz) {
  const [x, y, z] = [wx - HEAD[0], wy - HEAD[1], abs(wz)];
  const hair = y - (-0.052 + 0.075 * ease(-0.06, 0.012, x) + 0.05 * ease(0.03, 0.06, x));
  const lips = (1 - hypot((y + 0.0615) / (0.0105 * (1 - 0.35 * min(1, z / 0.024))), z / 0.0245)) * 0.008;
  const straps = 0.0052 - min(line(x, y, 0.034, 0.05, 0.004, -0.05), line(x, y, -0.05, 0.03, 0.004, -0.05), line(x, y, 0.004, -0.05, 0.03, -0.12));
  const brows = 0.0043 - 0.0026 * ease(0.026, 0.046, z) - line(z, y, 0.014, 0.0245, 0.043, 0.0285);
  return [clamp(hair, -0.02, 0.02), x > 0.06 ? lips : -0.01, z > 0.02 || y < -0.08 ? straps : -0.02, x > 0.055 ? brows : -0.02];
}

/** All of it: points with everything the graphics chip needs, and where each part starts. */
export function person(rough = 1) {
  const [numbers, index, parts] = [[], [], {}];
  const push = (part, { points, index: own }, field, { weights, zones, block = field, swell = 0 }) => {
    const first = numbers.length / ALL;
    const from = index.length;
    const e = 0.0015;
    for (let i = 0; i < points.length; i += 3) {
      let [x, y, z] = [points[i], points[i + 1], points[i + 2]];
      const slope = (g, h) => {
        const [a, b, c, d] = [g(x + h, y - h, z - h), g(x - h, y - h, z + h), g(x - h, y + h, z - h), g(x + h, y + h, z + h)];
        return unit([a - b - c + d, -a - b + c + d, -a + b - c + d]);
      };
      const n = slope(field, e);
      const zone = zones(x, y, z);
      const [bones, share] = weights(x, y, z);
      // How open it is around this point: less light gets into an armpit.
      const open = clamp(0.25 + 0.75 * min(block(x + n[0] * 0.02, y + n[1] * 0.02, z + n[2] * 0.02) / 0.02, block(x + n[0] * 0.05, y + n[1] * 0.05, z + n[2] * 0.05) / 0.05 + 0.1), 0.15, 1);
      if (swell) {
        const thick = swell * (ease(-0.003, 0.003, zone[0]) + ease(-0.003, 0.003, max(zone[1], zone[2])) * (zone[0] < 0 ? 0.7 : 0));
        [x, y, z] = [x + n[0] * thick, y + n[1] * thick, z + n[2] * thick];
      }
      numbers.push(x, y, z, ...n, ...zone, ...bones, PARTS[part], share[0], share[1], open);
    }
    for (const i of own) index.push(first + i);
    parts[part] = [from, index.length - from];
  };
  const whole = (name) => () => [[bone(name), bone(name), bone(name)], [1, 0, 0]];
  /** A shape in the space of a bone, made on the right and mirrored to the left. */
  const inBone = ({ at, axes }, field) => (x, y, z) => {
    const d = [x - at[0], y - at[1], abs(z) - at[2]];
    return field(...axes.map((axis) => d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2]));
  };
  const sided = (name) => (x, y, z) => whole(name + (z < 0 ? "L" : "R"))();
  const none = () => [0, 0, 0, 0];

  // The lower arms come last, as they are all you see of the body through your own eyes.
  const made = net(body, [-0.36, 0.12, -0.32], [0.62, 1.56, 0.32], 0.0096 * rough);
  const isArm = (i) => {
    const [x, y, z] = [made.points[i * 3], made.points[i * 3 + 1], abs(made.points[i * 3 + 2])];
    return x > 0.2 && y > 0.85 && y < 1.33 && z > 0.13 && planeOf(armR, forearmR, x, y, z) > 0.03;
  };
  const [others, arms] = [[], []];
  for (let i = 0; i < made.index.length; i += 3) (made.index.slice(i, i + 3).every(isArm) ? arms : others).push(...made.index.slice(i, i + 3));
  made.index = [...others, ...arms];
  push("body", made, body, { weights: follows, zones: clothes, swell: 0.0028 });
  parts.arms = [parts.body[0] + others.length, arms.length];

  const palm = inBone(handR, hand);
  const [hx, hy, hz] = handR.at;
  for (const s of [1, -1]) {
    const start = index.length;
    push("hand", net(palm, [hx - 0.12, hy - 0.08, s * hz - 0.066], [hx + 0.09, hy + 0.08, s * hz + 0.066], 0.0042 * rough), palm, {
      weights: sided("hand"),
      zones: (x, y, z) => {
        const d = [x - hx, y - hy, abs(z) - hz];
        const [a, b, c] = handR.axes.map((axis) => d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2]);
        return [c > 0 ? b - 0.0035 : a < 0.008 ? 0.02 : 0.012 - a, 0, 0, 0]; // gloves without finger tips
      },
    });
    parts[`hand${s}`] = [start, index.length - start];
  }
  parts.hand = [parts["hand1"][0], parts["hand1"][1] + parts["hand-1"][1]];

  const face = net(head, [HEAD[0] - 0.19, HEAD[1] - 0.17, -0.1], [HEAD[0] + 0.13, HEAD[1] + 0.135, 0.1], 0.0042 * rough);
  push("head", face, head, {
    weights: (x, y) => {
      const t = ease(1.44, 1.5, y + (x - 0.24) * 0.35);
      return [[bone("head"), bone("chest"), bone("chest")], [t, 1 - t, 0]];
    },
    zones: features,
    block: (x, y, z) => min(head(x, y, z), helmet(x, y, z), body(x, y, z) + 0.004),
  });
  push("helmet", net(helmet, [HEAD[0] - 0.2, HEAD[1] - 0.04, -0.115], [HEAD[0] + 0.14, HEAD[1] + 0.17, 0.115], 0.0046 * rough), helmet, {
    weights: whole("head"),
    zones: (wx, wy, wz) => {
      const [x, y, z] = [wx - HEAD[0], wy - HEAD[1], abs(wz)];
      return [-shell(x, y, z) - 0.0042, y - edge(x) - 0.012, x, y];
    },
  });
  const sole = inBone(footR, shoe);
  const [ax, ay, az] = footR.at;
  const from = index.length;
  for (const s of [1, -1])
    push("shoe", net(sole, [ax - 0.1, ay - 0.15, s * az - 0.06], [ax + 0.23, ay + 0.06, s * az + 0.06], 0.0055 * rough), sole, {
      weights: sided("foot"),
      zones: (x, y, z) => {
        const d = [x - ax, y - ay, abs(z) - az];
        const [a, b, c] = footR.axes.map((axis) => d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2]);
        return [-0.0755 - b, a, b, c];
      },
    });
  parts.shoe = [from, index.length - from];

  glasses({ push, whole, none });
  return { numbers: Float32Array.from(numbers), index: Uint32Array.from(index), parts };
}

/** One large lens bent around the face, with an edge above it and arms to the ears. */
function glasses({ push, whole, none }) {
  const strip = (rows) => {
    const [points, index, w] = [[], [], rows[0].length];
    rows.forEach((row, r) => row.forEach((p, i) => {
      points.push(p[0] + HEAD[0], p[1] + HEAD[1], p[2]);
      if (r && i) index.push(r * w + i, r * w + i - 1, (r - 1) * w + i - 1, r * w + i, (r - 1) * w + i - 1, (r - 1) * w + i);
    }));
    return { points, index };
  };
  const bent = (a, y, out = 0) => [0.024 + (0.085 + out) * Math.cos(a) - 0.05 * max(0, -y), y, (0.078 + out) * Math.sin(a)];
  const smooth = (x, y, z) => ball(x, y, z, HEAD[0] + 0.022, HEAD[1] - 0.002, 0, 0.082, 0.13, 0.075);
  const WIDE = 1.12;
  const top = (a) => 0.0265 - 0.004 * (a / WIDE) ** 2;
  const under = (a) => -0.027 + 0.021 * Math.exp(-((a / 0.17) ** 2)) + 0.02 * abs(a / WIDE) ** 4;
  const lens = Array.from({ length: 9 }, (_, r) => Array.from({ length: 41 }, (_, i) => {
    const a = (i / 20 - 1) * WIDE;
    return bent(a, under(a) + ((top(a) - under(a)) * r) / 8);
  }));
  push("lens", strip(lens), smooth, { weights: whole("head"), zones: none });
  // The frame: a thin oval bar along a line.
  const bar = (line, tall, thick) => strip(line.map((p, i) => {
    const [a, b] = [line[max(0, i - 1)], line[min(line.length - 1, i + 1)]];
    const u = unit([b[0] - a[0], 0, b[2] - a[2]]);
    return Array.from({ length: 9 }, (_, k) => {
      const t = (k / 8) * 6.2832;
      return [p[0] + u[2] * Math.cos(t) * thick, p[1] + Math.sin(t) * tall, p[2] - u[0] * Math.cos(t) * thick];
    });
  }));
  const rim = Array.from({ length: 41 }, (_, i) => bent((i / 20 - 1) * WIDE, top((i / 20 - 1) * WIDE), 0.0008));
  const side = (s) => [[0.0605, 0.0225, 0.0705 * s], [0.047, 0.021, 0.0752 * s], [0.025, 0.02, 0.0775 * s], [0, 0.019, 0.0785 * s], [-0.018, 0.013, 0.0795 * s]];
  const all = { points: [], index: [] };
  for (const [points, tall, thick] of [[rim, 0.0026, 0.0019], [side(1), 0.0036, 0.0016], [side(-1), 0.0036, 0.0016]]) {
    const made = bar(points, tall, thick);
    const first = all.points.length / 3;
    all.points.push(...made.points);
    all.index.push(...made.index.map((i) => first + i));
  }
  push("frame", all, smooth, { weights: whole("head"), zones: none });
}

if (typeof WorkerGlobalScope !== "undefined" && globalThis instanceof WorkerGlobalScope) {
  const both = [1, 2].map((rough) => person(rough));
  postMessage(both, both.flatMap(({ numbers, index }) => [numbers.buffer, index.buffer]));
}
