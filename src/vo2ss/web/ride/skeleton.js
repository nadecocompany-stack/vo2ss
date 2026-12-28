// The bones of a rider: where they are for each moment of pedalling, and how they moved from the pose of the model.
// Everything in the bike's own space: x forward, y up, z to the right. Metres.

const CRANK = 0.172;
export const AXLE = 0.268; // height of the pedals' axle
export const [THIGH, SHIN, ARM, FOREARM] = [0.425, 0.435, 0.302, 0.264];
const ANKLE = [-0.112, 0.105]; // from the pedal, when the foot is flat

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** The knee or elbow between two points, bent toward "way". */
function bend(a, b, first, second, way) {
  const d = add(b, a, -1);
  const long = Math.min(Math.hypot(...d), (first + second) * 0.9995);
  const u = unit(d);
  const along = (first * first - second * second + long * long) / (2 * long);
  const out = Math.sqrt(Math.max(0, first * first - along * along));
  return add(add(a, u, along), unit(add(way, u, -dot(way, u))), out);
}

/** A place with three directions: along the bone, to its front, and to the outside. */
const frame = (at, along, front, out) => {
  const u = unit(along);
  const f = unit(add(front, u, -dot(front, u)));
  const s = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]];
  return { at, axes: [u, f, dot(s, out) < 0 ? s.map((v) => -v) : s] };
};
const turned = (at, angle) => ({ at, axes: [[Math.cos(angle), Math.sin(angle), 0], [-Math.sin(angle), Math.cos(angle), 0], [0, 0, 1]] });

/**
 * The same leg twice ("both") is only for the model; a rider has one up and one down.
 * With "eyes" the arms come from below, as you see your own: the elbows stay out of the picture.
 */
export function pose({ crank = 0, standing = 0, tuck = 0, both = false, eyes = false } = {}) {
  const rock = Math.sin(crank) * (0.004 + 0.045 * standing) * (both ? 0 : 1);
  const lift = both ? 0 : Math.cos(crank * 2) * (0.002 + 0.006 * standing);
  const hips = [-0.165 + 0.13 * standing, 1.03 + 0.018 * standing + lift, rock];
  const chest = [0.205 + 0.13 * standing + tuck * 0.035, 1.4 + 0.03 * standing - tuck * 0.1 + lift * 0.6, rock * 0.7];
  const slope = Math.atan2(chest[1] - hips[1], chest[0] - hips[0]) - Math.PI / 4;
  const frames = {
    pelvis: turned(hips, slope * 0.8),
    chest: turned(chest, slope),
    head: turned(add(chest, [0.055 * Math.cos(slope) - 0.055 * Math.sin(slope), 0.055 * Math.cos(slope) + 0.055 * Math.sin(slope), 0]), -0.12 * standing + rock * 0.3),
  };
  const joints = {};
  for (const [name, z] of [["R", 1], ["L", -1]]) {
    const angle = crank + (z < 0 && !both ? Math.PI : 0);
    const pedal = [Math.sin(angle) * CRANK, AXLE + Math.cos(angle) * CRANK, 0.125 * z];
    const dip = 0.2 - 0.2 * Math.cos(angle - 0.5); // the heel goes up and down
    const [c, s] = [Math.cos(dip), Math.sin(dip)];
    const ankle = [pedal[0] + ANKLE[0] * c + ANKLE[1] * s, pedal[1] - ANKLE[0] * s + ANKLE[1] * c, 0.118 * z];
    const hip = add(hips, [0, 0, 0.085 * z]);
    const knee = bend(hip, ankle, THIGH, SHIN, [1, 0.35, 0.06 * z]);
    const ahead = [1, 0.35, 0.06 * z];
    frames[`thigh${name}`] = frame(hip, add(knee, hip, -1), ahead, [0, 0, z]);
    frames[`shin${name}`] = frame(knee, add(ankle, knee, -1), ahead, [0, 0, z]);
    frames[`foot${name}`] = { at: ankle, axes: [[c, -s, 0], [s, c, 0], [0, 0, z]] };

    const shoulder = add(chest, [-0.004, -0.016, 0.163 * z]);
    // On the hoods, or low in the drops.
    const low = tuck > 0.5;
    const grip = low ? [0.548, 0.812, 0.205 * z] : [0.562, 0.932, 0.205 * z];
    const way = low ? -0.75 : 0.42;
    const hand = { at: grip, axes: [[Math.cos(way), Math.sin(way), 0], [-Math.sin(way), Math.cos(way), 0], [0, 0, z]] };
    const wrist = add(add(grip, hand.axes[0], -0.078), hand.axes[1], 0.026);
    const elbow = eyes ? add(wrist, unit([-0.92, -0.24, 0.24 * z]), FOREARM) : bend(shoulder, wrist, ARM, FOREARM, [-0.55, -0.6, 0.55 * z]);
    const inside = [0.55, 0.6, -0.55 * z]; // the side of the biceps
    frames[`arm${name}`] = frame(shoulder, add(elbow, shoulder, -1), inside, [0, 0, z]);
    frames[`forearm${name}`] = frame(elbow, add(wrist, elbow, -1), inside, [0, 0, z]);
    frames[`hand${name}`] = hand;
    Object.assign(joints, { [`knee${name}`]: knee, [`elbow${name}`]: elbow, [`hip${name}`]: hip, [`shoulder${name}`]: shoulder });
  }
  joints.waist = [(hips[0] + chest[0]) / 2 - 0.03, (hips[1] + chest[1]) / 2 + 0.03, (hips[2] + chest[2]) / 2];
  return { frames, joints };
}

// Between two bones lies one that turns half as far, so a knee stays round when it bends.
const HALVES = { waist: ["pelvis", "chest"] };
for (const s of ["R", "L"]) Object.assign(HALVES, { [`hip${s}`]: ["pelvis", `thigh${s}`], [`knee${s}`]: [`thigh${s}`, `shin${s}`], [`shoulder${s}`]: ["chest", `arm${s}`], [`elbow${s}`]: [`arm${s}`, `forearm${s}`] });
export const REST = pose({ crank: 2, both: true });
export const BONES = [...Object.keys(REST.frames), ...Object.keys(HALVES)];

/** How each bone turned and moved since the pose of the model: 12 numbers for each, in rows. */
export function moved(now, rider, to) {
  const { x, y, z, fx, fz, pitch = 0, lean = 0 } = rider;
  const [cp, sp, cl, sl] = [Math.cos(pitch), Math.sin(pitch), Math.cos(lean), Math.sin(lean)];
  const F = [fx * cp, sp, fz * cp];
  const flat = [-fz, 0, fx];
  const up = [-fx * sp, cp, -fz * sp];
  const U = up.map((v, i) => v * cl + flat[i] * sl);
  const R = flat.map((v, i) => v * cl - up[i] * sl);
  const turns = {};
  BONES.forEach((name, b) => {
    let turn; // rows
    let [from, at] = [REST.joints[name], now.joints[name]];
    if (HALVES[name]) {
      const [a, c] = HALVES[name].map((other) => turns[other]);
      const first = unit(add(a[0], c[0]));
      let second = add(a[1], c[1]);
      second = unit(add(second, first, -dot(first, second)));
      turn = [first, second, [first[1] * second[2] - first[2] * second[1], first[2] * second[0] - first[0] * second[2], first[0] * second[1] - first[1] * second[0]]];
    } else {
      const [old, here] = [REST.frames[name], now.frames[name]];
      [from, at] = [old.at, here.at];
      turn = [0, 1, 2].map((i) => [0, 1, 2].map((k) => here.axes[0][i] * old.axes[0][k] + here.axes[1][i] * old.axes[1][k] + here.axes[2][i] * old.axes[2][k]));
    }
    turns[name] = turn;
    const shift = turn.map((row, i) => at[i] - dot(row, from));
    for (let i = 0; i < 3; i++) {
      const o = b * 12 + i * 4;
      for (let k = 0; k < 3; k++) to[o + k] = F[i] * turn[0][k] + U[i] * turn[1][k] + R[i] * turn[2][k];
      to[o + 3] = [x, y, z][i] + F[i] * shift[0] + U[i] * shift[1] + R[i] * shift[2];
    }
  });
  return to;
}
