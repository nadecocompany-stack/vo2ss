// The runner from the brand kit: drawn from numbers, no photo. A body in grain, with exact points on top.
// The frames on the head, the heart and the knee hold real readings. It stays dark, also in the light look.

import { h } from "./ui.js";

const INK = "#e9ebe8", SOFT = "#a3a8a5", SIGNAL = "#ff4a2a", BLACK = [5, 6, 6];
const HEADER = 72;

// Where the joints are, in a square of 1 by 1.
const J = {
  head: [0.563, 0.083], neck: [0.533, 0.163], shoulder: [0.512, 0.213], hip: [0.452, 0.435],
  elbow1: [0.637, 0.325], hand1: [0.742, 0.232], elbow2: [0.358, 0.305], hand2: [0.36, 0.442],
  knee1: [0.622, 0.578], ankle1: [0.607, 0.782], toe1: [0.678, 0.806],
  knee2: [0.402, 0.645], ankle2: [0.222, 0.622], toe2: [0.172, 0.688],
  finger1: [0.765, 0.211], finger2: [0.356, 0.474],
};
const CHEST = [0.503, 0.268];
/** From one joint to the next, with how thick it is at both ends. */
const PARTS = [["head", "head", 0.05, 0.05], ["head", "neck", 0.03, 0.029], ["neck", "shoulder", 0.036, 0.06], ["shoulder", "hip", 0.068, 0.054]];
const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);

// An arm or a leg. The joint in the middle is a short bend, not a corner.
for (const [from, joint, to, r1, r2, r3] of [
  ["shoulder", "elbow1", "hand1", 0.036, 0.0255, 0.0165],
  ["shoulder", "elbow2", "hand2", 0.036, 0.0255, 0.0165],
  ["hip", "knee1", "ankle1", 0.06, 0.0375, 0.02],
  ["hip", "knee2", "ankle2", 0.06, 0.0375, 0.02],
]) {
  const [before, after] = [mix(J[joint], J[from], 0.15), mix(J[joint], J[to], 0.15)];
  const [thick, thin] = [r1 + (r2 - r1) * 0.85 - 0.0015, r2 + (r3 - r2) * 0.15 - 0.0015];
  let [last, radius] = [from, r1];
  for (const t of [0, 0.5, 1]) {
    const name = `${joint}-${t}`;
    J[name] = mix(mix(before, J[joint], t), mix(J[joint], after, t), t);
    const now = thick + (thin - thick) * t;
    PARTS.push([last, name, radius, now]);
    [last, radius] = [name, now];
  }
  PARTS.push([last, to, radius, r3]);
}
PARTS.push(["ankle1", "toe1", 0.022, 0.015], ["ankle2", "toe2", 0.022, 0.015], ["hand1", "finger1", 0.0165, 0.0215], ["hand2", "finger2", 0.0165, 0.021]);

/** How far a point is from the edge of the body. Inside it is below zero. */
function edge(x, y) {
  let nearest = 9;
  for (const [a, b, r1, r2] of PARTS) {
    const [A, B] = [J[a], J[b]];
    const [dx, dy] = [B[0] - A[0], B[1] - A[1]];
    const long = dx * dx + dy * dy;
    const t = long ? Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / long)) : 0;
    const d = Math.hypot(x - A[0] - t * dx, y - A[1] - t * dy) - (r1 + (r2 - r1) * t);
    const melt = Math.max(0.022 - Math.abs(nearest - d), 0) / 0.022;
    nearest = Math.min(nearest, d) - melt * melt * 0.0055;
  }
  return nearest;
}

/** The same start always gives the same picture. */
const chance = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The body and the light behind it, in grain. */
function grain(W, H, size, left, top, lift) {
  const pixel = 1.35, step = 3;
  const [w, hh] = [Math.ceil(W / pixel), Math.ceil(H / pixel)];
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [w, hh];
  const g = canvas.getContext("2d");
  const image = g.createImageData(w, hh);
  const random = chance(5);
  // The body on a coarse grid first. Six moments of the same step give the blur.
  const [gw, gh] = [Math.ceil(w / step) + 2, Math.ceil(hh / step) + 2];
  const grid = new Float32Array(gw * gh);
  const weights = [0.46, 0.18, 0.13, 0.1, 0.08, 0.05];
  for (let j = 0; j < gh; j++)
    for (let i = 0; i < gw; i++) {
      const [x, y] = [(i * step * pixel - left) / size, (j * step * pixel - top) / size];
      if (x < -0.25 || x > 1.1 || y < -0.1 || y > 1) continue;
      let sum = 0;
      weights.forEach((weight, k) => {
        const d = edge(x + k * 0.021 * (1 + 0.9 * Math.abs(y - 0.4)), y + k * 0.0025);
        sum += (1 - smooth(-0.017 - k * 0.004, 0.019 + k * 0.009, d)) * weight;
      });
      grid[j * gw + i] = sum;
    }
  for (let j = 0; j < hh; j++) {
    const y = (j * pixel - top) / size;
    const floor = smooth(0.8, 0.835, y);
    const band = 0.035 + 0.235 * smooth(0, 0.1, y) * (1 - floor) + 0.095 * floor;
    for (let i = 0; i < w; i++) {
      const x = (i * pixel - left) / size;
      const [ci, cj] = [(i / step) | 0, (j / step) | 0];
      const [u, v, p] = [i / step - ci, j / step - cj, cj * gw + ci];
      const body = (grid[p] * (1 - u) + grid[p + 1] * u) * (1 - v) + (grid[p + gw] * (1 - u) + grid[p + gw + 1] * u) * v;
      let light = band * (0.3 + 0.95 * Math.exp(-((x - 0.5) ** 2) / 0.34)) + 0.0063 * Math.sin(j * 0.9);
      light *= 1 - smooth(0.8, 0.84, y) * (1 - smooth(0, 0.35, Math.abs(x - 0.42))) * 0.45;
      let value = light * (1 - body) + 0.012 * body;
      value = Math.max(0, value + (random() + random() - 1) * (0.05 + value * 0.75)) + lift;
      const shade = Math.min(1, value) * 255;
      const at = (j * w + i) * 4;
      image.data[at] = shade * 0.99;
      image.data[at + 1] = shade;
      image.data[at + 2] = shade * 0.985;
      image.data[at + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

function draw(canvas, text, readings) {
  const [W, H, dpr] = [canvas.clientWidth, canvas.clientHeight, Math.min(2, devicePixelRatio || 1)];
  if (!W || !H) return;
  [canvas.width, canvas.height] = [W * dpr, H * dpr];
  const g = canvas.getContext("2d");
  const lift = document.documentElement.dataset.theme === "light" ? 0.07 : 0;
  const phone = W < 720;
  const box = text.getBoundingClientRect();
  const [words, right] = [box.top - canvas.getBoundingClientRect().top, box.right - canvas.getBoundingClientRect().left];
  // On a phone the runner stands above the words, on a computer next to them.
  const size = phone ? Math.max(200, Math.min(W * 1.45, (words - HEADER - 4) / 0.84)) : Math.min(H * 0.93, (W - right - 130) / 0.53);
  const left = phone ? W / 2 - size / 2 : Math.max(Math.min(W * 0.66 - size * 0.48, W - 136 - size * 0.71), right - size * 0.12);
  const top = phone ? words - size * 0.84 : H * 0.89 - size * 0.84;
  g.drawImage(grain(W, H, size, left, top, lift), 0, 0, W * dpr, H * dpr);
  g.scale(dpr, dpr);

  const back = BLACK.map((v) => Math.round(v + lift * 255)).join(" ");
  const fade = (from, to, strength) => {
    const colour = g.createLinearGradient(0, from, 0, to);
    colour.addColorStop(0, `rgb(${back} / 0)`);
    colour.addColorStop(1, `rgb(${back} / ${strength})`);
    g.fillStyle = colour;
    g.fillRect(0, from, W, H - from);
  };
  fade(H * 0.72, H, 1);
  if (phone) fade(words - 60, words + 40, 0.9);

  const P = ([x, y]) => [left + x * size, top + y * size];
  g.strokeStyle = g.fillStyle = g.shadowColor = SIGNAL;
  g.lineWidth = 1;
  const dot = (point, wide) => {
    const [x, y] = P(point);
    g.shadowBlur = 7;
    g.fillRect(x - wide / 2, y - wide / 2, wide, wide);
    g.shadowBlur = 0;
  };
  // Points on the edge of the body, on the joints and on the ground.
  const random = chance(31);
  for (const [a, b] of PARTS)
    for (let k = 0; k < 3; k++) {
      const [t, angle] = [random(), random() * 6.283];
      let point = mix(J[a], J[b], t);
      for (let n = 0; n < 60 && edge(...point) < -0.002; n++) point = [point[0] + Math.cos(angle) * 0.0025, point[1] + Math.sin(angle) * 0.0025];
      if (random() < 0.62) dot(point, random() < 0.2 ? 4 : 2.6);
    }
  for (const name of ["shoulder", "hip", "knee1", "knee2", "elbow1", "elbow2", "ankle1", "ankle2"]) dot(J[name], 4);
  for (let k = 0; k < 70; k++) {
    const point = [Math.round((random() * 1.2 - 0.1) * 90) / 90, [0.842, 0.862, 0.905][(random() * 3) | 0]];
    const [x, y] = P(point);
    if (y < words - 6 || x > right + 16) dot(point, 2.4);
  }

  // A frame, and a line to what was read there.
  g.font = `400 ${phone ? 11 : 12}px "DM Mono", monospace`;
  g.textBaseline = "middle";
  const frame = (point, wide, reading, to) => {
    const [x, y] = P([point[0] - wide / 2, point[1] - wide / 2]);
    const side = wide * size;
    g.fillStyle = SIGNAL;
    g.shadowBlur = 5;
    g.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, side, side);
    g.fillRect(x - 1, y - 1, 7, 7);
    if (reading) {
      const [name, value] = reading;
      const [cx, cy] = P(point);
      g.strokeRect(Math.round(cx) - 4.5, Math.round(cy) - 4.5, 9, 9);
      let [ex, ey] = P(to);
      const [toRight, room] = [to[0] > point[0], Math.max(g.measureText(name).width, g.measureText(value).width) + 8 + (phone ? 16 : 24)];
      ex = toRight ? Math.min(ex, W - room) : Math.max(ex, room);
      ey = Math.max(ey, HEADER + 18);
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(ex, ey);
      g.stroke();
      g.shadowBlur = 0;
      g.textAlign = toRight ? "left" : "right";
      g.fillStyle = lift ? INK : SOFT;
      g.fillText(name, ex + (toRight ? 8 : -8), ey - 8);
      g.fillStyle = INK;
      g.fillText(value, ex + (toRight ? 8 : -8), ey + 8);
    }
    g.shadowBlur = 0;
  };
  frame(J.head, 0.17, readings.head, phone ? [0.7, 0.03] : [0.86, 0.05]);
  frame(CHEST, 0.15, readings.heart, phone ? [0.3, 0.12] : [0.16, 0.13]);
  frame(J.knee1, 0.13, readings.leg, phone ? [0.72, 0.51] : [0.9, 0.555]);
}

/** The top of a page. readings: { head, heart, leg }, each [name, value] or nothing. */
export function hero(readings, ...inside) {
  const seen = Object.values(readings).filter(Boolean).map(([name, value]) => `${name}: ${value}`.toLowerCase());
  const canvas = h("canvas", { role: "img", "aria-label": `A grainy black and white figure of a runner. Thin frames mark the head, the heart and the knee.${seen.length ? ` ${seen.join(". ")}.` : ""}` });
  const text = h("div.words", {}, inside);
  const root = h("div.hero", { "data-theme": "dark" }, canvas, h("div.wrap", {}, text));
  let size = "";
  const again = () => root.isConnected && draw(canvas, text, readings);
  new ResizeObserver(() => {
    const now = `${canvas.clientWidth} ${canvas.clientHeight}`;
    if (now !== size) (size = now), again();
  }).observe(canvas);
  document.fonts.ready.then(again);
  const theme = () => (root.isConnected ? again() : removeEventListener("theme", theme));
  addEventListener("theme", theme);
  return root;
}
