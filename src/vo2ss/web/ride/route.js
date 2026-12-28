// The roads: five made-up ones, and any GPX file. Everything is in metres, with y up.

import { noise } from "./noise.js";

export const STEP = 2.5; // metres between two points of a road
export const HALF = 3.3; // half the width of the road
const LANE = 1.6; // you ride on the right
const SIDEWAYS = 4; // m/s², how hard people lean into a corner: about 22 degrees
const BRAKES = 2.5;
const TURN = 5; // metres before and after the end of a road, to turn around
const TURN_SPEED = 3;
const TAU = Math.PI * 2;

const smooth = (values, reach, loop) => {
  if (reach < 1) return values;
  const n = values.length;
  // Twice a moving average is close to a bell curve, and takes the same time for every reach.
  let from = values;
  for (let round = 0; round < 2; round++) {
    const to = new Float64Array(n);
    const at = (i) => from[loop ? (i + n * 8) % n : Math.max(0, Math.min(n - 1, i))];
    let sum = 0;
    for (let i = -reach; i <= reach; i++) sum += at(i);
    for (let i = 0; i < n; i++) {
      to[i] = sum / (2 * reach + 1);
      sum += at(i + reach + 1) - at(i - reach);
    }
    from = to;
  }
  return from;
};

/** Points at the same distance from each other, out of any row of [x, height, z]. */
function even(points, loop) {
  const row = loop ? [...points, points[0]] : points;
  let length = 0;
  const at = [0];
  for (let i = 1; i < row.length; i++) at.push((length += Math.hypot(row[i][0] - row[i - 1][0], row[i][2] - row[i - 1][2])));
  const count = Math.max(8, Math.round(length / STEP));
  const [x, y, z] = [0, 0, 0].map(() => new Float64Array(loop ? count : count + 1));
  for (let i = 0, k = 0; i < x.length; i++) {
    const want = (i / count) * length;
    while (k < row.length - 2 && at[k + 1] < want) k++;
    const part = (want - at[k]) / (at[k + 1] - at[k] || 1);
    [x, y, z].forEach((to, axis) => (to[i] = row[k][axis] + (row[k + 1][axis] - row[k][axis]) * part));
  }
  return { x, y, z };
}

/** A road out of points. "bend" and "hill" are how many metres to smooth over. */
export function build({ points, loop, bend = 0, hill = 0, ...about }) {
  let { x, y, z } = even(points, loop);
  if (bend) {
    const [sx, sz] = [smooth(x, Math.round(bend / STEP), loop), smooth(z, Math.round(bend / STEP), loop)];
    ({ x, y, z } = even(Array.from(sx, (v, i) => [v, y[i], sz[i]]), loop));
  }
  y = smooth(y, Math.round(hill / STEP), loop);
  const n = x.length;
  const near = (i) => (loop ? (i + n) % n : Math.max(0, Math.min(n - 1, i)));
  const span = (i, k) => (loop ? 2 * k : near(i + k) - near(i - k)) * STEP;
  const grade = Float32Array.from(y, (_, i) => (y[near(i + 3)] - y[near(i - 3)]) / span(i, 3));
  // How sharp the road turns: to the right is above zero.
  const turn = Float32Array.from(x, (_, i) => {
    const [a, b, c] = [near(i - 3), i, near(i + 3)];
    const [ux, uz, vx, vz] = [x[b] - x[a], z[b] - z[a], x[c] - x[b], z[c] - z[b]];
    const angle = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz);
    return angle / Math.max(STEP, span(i, 3) / 2);
  });
  let up = 0;
  for (let i = 0; i < n - (loop ? 0 : 1); i++) up += Math.max(0, y[near(i + 1)] - y[i]);
  return {
    ...about, loop, n, up,
    x: Float32Array.from(x), y: Float32Array.from(y), z: Float32Array.from(z), grade, turn,
    length: (loop ? n : n - 1) * STEP,
    most: fastest(turn, loop, 1),
    back: loop ? null : fastest(turn, loop, -1),
  };
}

/** The speed that still makes it around every corner, with braking in time. */
function fastest(turn, loop, way) {
  const n = turn.length;
  const most = Float32Array.from(turn, (k) => Math.min(40, Math.sqrt(SIDEWAYS / Math.max(Math.abs(k), 1e-4))));
  if (!loop) most[way > 0 ? n - 1 : 0] = TURN_SPEED;
  for (let i = 0, rounds = loop ? 2 * n : n; i < rounds; i++) {
    const here = way > 0 ? (((n - 1 - i) % n) + n) % n : i % n;
    const next = here + way;
    if (!loop && (next < 0 || next >= n)) continue;
    most[here] = Math.min(most[here], Math.sqrt(most[(next + n) % n] ** 2 + 2 * BRAKES * STEP));
  }
  return most;
}

/** Everything about one spot. On a road with an end, you turn around there and ride back. */
export function spot(road, distance, side = LANE) {
  const { loop, length, n } = road;
  const whole = loop ? length : 2 * length;
  let s = ((distance % whole) + whole) % whole;
  const way = loop || s < length ? 1 : -1;
  let around = 0;
  if (!loop) {
    // Half a circle around the end, so nobody jumps to the other side of the road.
    const end = s > length / 2 && s < 1.5 * length;
    const past = end ? s - length : s > length ? s - whole : s;
    if (Math.abs(past) < TURN) around = (past / TURN + 1) * 90 + (end ? 0 : 180);
    else around = s < length ? 0 : 180;
    if (s > length) s = whole - s;
  }
  const at = Math.min(s / STEP, loop ? n : n - 1);
  const i = Math.floor(at) % n;
  const j = loop ? (i + 1) % n : Math.min(i + 1, n - 1);
  const part = at - Math.floor(at);
  const mix = (values) => values[i] + (values[j] - values[i]) * part;
  // The direction comes from points further apart, so it turns smoothly too.
  const far = (k) => (loop ? (k + n) % n : Math.max(0, Math.min(n - 1, k)));
  const side1 = (values) => values[far(i + 2)] - values[far(i - 1)];
  const side2 = (values) => values[far(j + 2)] - values[far(j - 1)];
  let [fx, fz] = [side1(road.x) * (1 - part) + side2(road.x) * part, side1(road.z) * (1 - part) + side2(road.z) * part];
  const long = Math.hypot(fx, fz) || 1;
  fx /= long;
  fz /= long;
  const [rx, rz] = [-fz, fx]; // to the right of the way the road was drawn
  const angle = (around * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return {
    x: mix(road.x) + (rx * cos + fx * sin) * side,
    y: mix(road.y),
    z: mix(road.z) + (rz * cos + fz * sin) * side,
    fx: fx * cos - rx * sin,
    fz: fz * cos - rz * sin,
    grade: mix(road.grade) * (around > 0 && around < 180 ? cos : way),
    turn: mix(road.turn) * way,
    most: mix(way > 0 ? road.most : road.back),
    along: s,
  };
}

// --- the made-up roads

/** A closed road around the middle, as a circle that is pushed in and out. */
function around(radius, bumps, height, hills) {
  const rough = [];
  const count = 1440;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU;
    const r = radius * (1 + bumps.reduce((sum, [k, size, from]) => sum + size * Math.cos(k * a + from), 0));
    rough.push([r * Math.cos(a), 0, r * Math.sin(a)]);
  }
  const { x, z } = even(rough, true);
  return Array.from(x, (_, i) => [x[i], height + hills.reduce((sum, [k, size, from]) => sum + size * Math.sin((k * TAU * i) / x.length + from), 0), z[i]]);
}

/** A climb with hairpins, drawn as somebody walking it with a compass. */
function climb({ start, hairpins, leg, grade }) {
  const points = [];
  let [x, y, z, heading, s] = [0, start, 0, 0, 0];
  const go = (metres, toward, radius, grade) => {
    for (let gone = 0; gone < metres || Math.abs(toward - heading) > 0.02; gone += STEP) {
      const bent = toward + 0.16 * Math.sin(s / 61) + 0.1 * Math.sin(s / 23);
      heading += Math.max(-STEP / radius, Math.min(STEP / radius, bent - heading));
      x += Math.cos(heading) * STEP;
      z += Math.sin(heading) * STEP;
      y += (grade + 0.016 * Math.sin(s / 170) + 0.008 * Math.sin(s / 71)) * STEP;
      s += STEP;
      points.push([x, y, z]);
      if (gone > metres + 400) break;
    }
  };
  go(700, 0.2, 60, 0.03);
  for (let i = 0; i < hairpins; i++) {
    const side = i % 2 ? -1 : 1;
    go(46, side * 1.22, 15, grade * 0.55);
    go(leg + 190 * noise(i * 7.3, 2.1), side * 1.2, 40, grade);
  }
  go(420, 0.1, 40, grade * 0.73);
  return points;
}

const MADE_UP = {
  flats: {
    name: "The flats", text: "Level all the way, with long bends", land: { hills: 70, forest: 0.3, snow: 9999 },
    make: () => build({ points: around(1900, [[2, 0.24, 0.6], [3, 0.07, 2.9], [5, 0.02, 1.7]], 30, [[2, 0.5, 0]]), loop: true, bend: 12, hill: 40 }),
  },
  island: {
    name: "The island", text: "Around the coast, almost flat", land: { sea: true, hills: 190, forest: 0.45, snow: 9999 },
    make: () => build({ points: around(1650, [[2, 0.2, 1], [3, 0.11, 2.2], [5, 0.05, 0.4], [9, 0.024, 1], [23, 0.011, 0.6], [41, 0.007, 2]], 21, [[3, 6, 0], [7, 5, 1.3], [13, 2.4, 0.5]]), loop: true, bend: 12, hill: 20 }),
  },
  valley: {
    name: "The valley", text: "Rolling hills, up to 7%", land: { hills: 330, forest: 0.55, snow: 9999 },
    make: () => build({ points: around(2350, [[2, 0.17, 0.3], [3, 0.13, 1.9], [7, 0.035, 2], [13, 0.02, 0], [31, 0.01, 1.1], [59, 0.0055, 2.6]], 240, [[1, 40, 0], [3, 27, 0.8], [5, 14, 2], [11, 4.5, 1]]), loop: true, bend: 12, hill: 20 }),
  },
  pass: {
    name: "The pass", text: "15 hairpins to above the trees, and back down", land: { hills: 900, forest: 0.6, trees: 1560, snow: 1950 },
    make: () => build({ points: climb({ start: 1050, hairpins: 15, leg: 300, grade: 0.082 }), loop: false, bend: 4, hill: 30 }),
  },
  summit: {
    name: "The summit", text: "Steep, with ramps of 12%, into the snow", land: { hills: 1000, forest: 0.5, trees: 1750, snow: 2000 },
    make: () => build({ points: climb({ start: 1250, hairpins: 11, leg: 560, grade: 0.102 }), loop: false, bend: 4, hill: 30 }),
  },
};
export const ROADS = Object.keys(MADE_UP);

export const about = (id) => ({ id, name: MADE_UP[id].name, text: MADE_UP[id].text });
const made = new Map();
export function road(id) {
  if (!made.has(id)) made.set(id, { ...MADE_UP[id].make(), id, name: MADE_UP[id].name, land: MADE_UP[id].land });
  return made.get(id);
}

// --- your own roads

export class RoadProblem extends Error {}

/** [latitude, longitude, height] for every point of a GPX file. */
export function readGpx(text) {
  if (/<!(DOCTYPE|ENTITY)/i.test(text)) throw new RoadProblem("This file is not allowed");
  const file = new DOMParser().parseFromString(text, "text/xml");
  if (file.querySelector("parsererror")) throw new RoadProblem("This is not a GPX file");
  const all = (tag) => [...file.getElementsByTagNameNS("*", tag)];
  const points = (all("trkpt").length ? all("trkpt") : all("rtept"))
    .map((p) => [Number(p.getAttribute("lat")), Number(p.getAttribute("lon")), Number(p.getElementsByTagNameNS("*", "ele")[0]?.textContent ?? NaN)])
    .filter(([lat, lon]) => Math.abs(lat) < 85 && Math.abs(lon) <= 180 && (lat || lon));
  const name = [...all("trk"), ...all("rte"), ...all("metadata")].flatMap((e) => [...e.children]).find((e) => e.localName === "name")?.textContent.trim();
  return { points, name: name?.slice(0, 60) };
}

const LONGEST_M = 300_000;

export function fromPoints({ points, name }) {
  if (points.length < 10) throw new RoadProblem("There is no road in this file");
  if (points.filter(([, , h]) => Number.isFinite(h)).length < points.length * 0.9) throw new RoadProblem("This file has no heights. Export the route again, with elevation");
  const [lat0, lon0] = points[0];
  const [north, east] = [111_132, 111_320 * Math.cos((lat0 * Math.PI) / 180)];
  let height = points.find(([, , h]) => Number.isFinite(h))[2];
  const flat = [];
  for (const [lat, lon, h] of points) {
    if (Number.isFinite(h)) height = h;
    const next = [(lon - lon0) * east, height, -(lat - lat0) * north];
    const last = flat.at(-1);
    if (!last || Math.hypot(next[0] - last[0], next[2] - last[2]) > 1) flat.push(next);
  }
  let length = 0;
  for (let i = 1; i < flat.length; i++) length += Math.hypot(flat[i][0] - flat[i - 1][0], flat[i][2] - flat[i - 1][2]);
  if (length < 500) throw new RoadProblem("This road is shorter than 500 metres");
  if (length > LONGEST_M) throw new RoadProblem("This road is longer than 300 km");
  const [a, b] = [flat[0], flat.at(-1)];
  const loop = Math.hypot(a[0] - b[0], a[2] - b[2]) < 80 && length > 1000;
  // Start and end never have exactly the same height, so spread the difference out.
  if (loop) flat.forEach((p, i) => (p[1] += ((a[1] - b[1]) * i) / (flat.length - 1)));
  // Heights from a watch or a map are rough. Without this the trainer would shake.
  const made = build({ points: flat, loop, bend: 10, hill: 45 });
  const top = made.y.reduce((most, h) => Math.max(most, h), -Infinity);
  const low = made.y.reduce((least, h) => Math.min(least, h), Infinity);
  return { ...made, name: name || "My road", land: { hills: Math.max(60, Math.min(700, (top - low) * 1.2)), forest: 0.5, trees: 1900, snow: 2600, floor: low } };
}
