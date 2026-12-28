// The land around the road, in its own worker, so making hills never makes the picture stutter.

import { HALF, STEP } from "./route.js";
import { chance, eroded, layers, noise } from "./noise.js";

// Close by with much detail, far away with little: the size of a piece, and the squares in it.
export const SIZES = [
  { size: 192, cells: 64, reach: 380 },
  { size: 768, cells: 48, reach: 2300 },
  { size: 3072, cells: 40, reach: 9500 },
];
export const TREE = 7; // numbers for each tree: x, y, z, size, turn, colour, kind
export const TUFT = 5;

const NEAR = 64; // metres in which the road shapes the land
const SHELF = 8; // flat next to the middle of the road, so no grass comes through it
const ease = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Land {
  constructor({ x, y, z, n, loop, land }) {
    this.about = land;
    this.squares = new Map();
    const key = (v) => Math.floor(v / NEAR);
    for (let i = 0; i < n; i += 2) {
      const name = key(x[i]) * 65536 + key(z[i]);
      if (!this.squares.has(name)) this.squares.set(name, []);
      this.squares.get(name).push(x[i], y[i], z[i]);
    }
    // The large shape of the land follows a few hundred points of the road.
    const every = Math.max(1, Math.ceil(n / 420));
    this.rough = [];
    for (let i = 0; i < n; i += every) this.rough.push([x[i], y[i], z[i]]);
    this.wide = (every * STEP) ** 2 * 0.5 + 900;
    this.loop = loop;
  }

  /** The road close to here: its height, and how far it is. */
  road(x, z) {
    const [cx, cz] = [Math.floor(x / NEAR), Math.floor(z / NEAR)];
    let [sum, all, near] = [0, 0, NEAR * NEAR];
    for (let i = -1; i <= 1; i++)
      for (let k = -1; k <= 1; k++) {
        const found = this.squares.get((cx + i) * 65536 + cz + k);
        if (!found) continue;
        for (let p = 0; p < found.length; p += 3) {
          const d = (found[p] - x) ** 2 + (found[p + 2] - z) ** 2;
          if (d > NEAR * NEAR) continue;
          if (d < near) near = d;
          const w = 1 / (d * d * d + 1e-3); // the closest wins, and between two roads it is a slope
          sum += w * found[p + 1];
          all += w;
        }
      }
    return { height: all ? sum / all : 0, far: Math.sqrt(near) };
  }

  /** The land without the road cut into it. */
  hill(x, z) {
    let [sum, all, near] = [0, 0, Infinity];
    for (const [px, py, pz] of this.rough) {
      const d = (px - x) ** 2 + (pz - z) ** 2;
      if (d < near) near = d;
      const w = 1 / (d + this.wide) ** 2;
      sum += w * py;
      all += w;
    }
    const [base, far] = [sum / all, Math.sqrt(near)];
    const { hills, sea } = this.about;
    let height = base + (layers(x / 90, z / 90, 3) - 0.5) * 16 * ease(10, 120, far);
    const tops = eroded(x / 1900 + 3.1, z / 1900 + 8.7);
    if (!sea) return height + (tops * 1.5 - 0.3) * hills * ease(60, 1900, far);
    if (this.inside(x, z)) return height + tops * 1.3 * hills * ease(40, 900, far);
    // On an island the land ends soon after the road, with a coast that goes in and out.
    const coast = 30 + 130 * noise(x / 210, z / 210);
    return height - (height + 14) * ease(coast * 0.35, coast, far);
  }

  inside(x, z) {
    let is = false;
    for (let i = 0, k = this.rough.length - 1; i < this.rough.length; k = i++) {
      const [ax, , az] = this.rough[i];
      const [bx, , bz] = this.rough[k];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) is = !is;
    }
    return is;
  }

  at(x, z) {
    const { height, far } = this.road(x, z);
    if (far >= NEAR) return { height: this.hill(x, z), far };
    const low = height - 0.3; // the sloping edge of the road reaches a little deeper
    return { height: far <= SHELF ? low : low + (this.hill(x, z) - low) * ease(SHELF, NEAR, far), far };
  }

  /** One square piece of land, with what grows on it. */
  piece(level, ix, iz) {
    const { size, cells } = SIZES[level];
    const [x0, z0, step, row] = [ix * size, iz * size, size / cells, cells + 1];
    // One more row on every side, to know how steep the edge is.
    const wide = row + 2;
    const heights = new Float32Array(wide * wide);
    const fars = new Float32Array(wide * wide);
    for (let k = 0; k < wide; k++)
      for (let i = 0; i < wide; i++) {
        const { height, far } = this.at(x0 + (i - 1) * step, z0 + (k - 1) * step);
        heights[k * wide + i] = height;
        fars[k * wide + i] = far;
      }
    const points = new Float32Array(row * row * 7);
    let [o, low, high] = [0, Infinity, -Infinity];
    for (let k = 1; k <= row; k++)
      for (let i = 1; i <= row; i++) {
        const c = k * wide + i;
        const [nx, nz] = [(heights[c - 1] - heights[c + 1]) / (2 * step), (heights[c - wide] - heights[c + wide]) / (2 * step)];
        const long = Math.hypot(nx, 1, nz);
        points.set([x0 + (i - 1) * step, heights[c], z0 + (k - 1) * step, nx / long, 1 / long, nz / long, fars[c]], o);
        o += 7;
        low = Math.min(low, heights[c]);
        high = Math.max(high, heights[c]);
      }
    // Between the points, quick and good enough to stand on.
    const ground = (x, z) => {
      const [gx, gz] = [(x - x0) / step, (z - z0) / step];
      const [i, k] = [Math.min(cells - 1, Math.floor(gx)), Math.min(cells - 1, Math.floor(gz))];
      const c = (k + 1) * wide + i + 1;
      const [fx, fz] = [gx - i, gz - k];
      const mix = (v) => (v[c] * (1 - fx) + v[c + 1] * fx) * (1 - fz) + (v[c + wide] * (1 - fx) + v[c + wide + 1] * fx) * fz;
      return { height: mix(heights), far: mix(fars), steep: Math.hypot(heights[c + 1] - heights[c], heights[c + wide] - heights[c]) / step };
    };
    return { level, ix, iz, points, low, high, trees: level < 2 ? this.trees(x0, z0, size, ground, level) : null, grass: level ? null : this.grass(x0, z0, size, ground) };
  }

  trees(x0, z0, size, ground, level) {
    const every = 8; // the same places on both levels, so a tree stays where it was
    const found = [];
    const { forest, trees: line = 1e9, sea } = this.about;
    for (let k = Math.ceil(z0 / every); k * every < z0 + size; k++)
      for (let i = Math.ceil(x0 / every); i * every < x0 + size; i++) {
        const luck = chance(i, k);
        const thick = layers((i * every) / 260 + 40, (k * every) / 260, 3) + forest - 0.98;
        if (luck > (thick > 0 ? 0.25 + thick * 3 : 0.012)) continue;
        // Far away one tree stands for a few.
        if (level && chance(i + 91, k) > 0.55) continue;
        const [x, z] = [(i + chance(i, k + 7919) * 0.9) * every, (k + chance(i + 7919, k) * 0.9) * every];
        if (x < x0 || z < z0 || x >= x0 + size || z >= z0 + size) continue;
        const { height, far, steep } = ground(x, z);
        if (far < HALF + 5.2 || steep > 0.85 || (sea && height < 3.5) || height > line - 160 * chance(k, i)) continue;
        const cold = (height - line + 700) / 700; // needles higher up
        const kind = noise(x / 140 + 9, z / 140) + (line < 1e9 ? cold * 0.5 : -0.12) > 0.5 ? 1 : 0;
        found.push(x, height - 0.15, z, (0.7 + 0.65 * chance(i, k + 31)) * (level ? 1.12 : 1), chance(i + 31, k) * 6.28, chance(k, i + 77), kind);
      }
    // One kind after the other, so each is drawn in one go.
    const rows = [];
    for (let i = 0; i < found.length; i += TREE) rows.push(found.slice(i, i + TREE));
    rows.sort((a, b) => a[6] - b[6]);
    return { data: Float32Array.from(rows.flat()), leafy: rows.filter((r) => r[6] === 0).length, needles: rows.filter((r) => r[6] === 1).length };
  }

  grass(x0, z0, size, ground) {
    const every = 0.6;
    const found = [];
    const { trees: line = 1e9 } = this.about;
    // Only squares of 6 metres that touch the side of the road are worth looking at.
    for (let bz = 0; bz < size; bz += 6)
      for (let bx = 0; bx < size; bx += 6) {
        const { far } = ground(x0 + bx + 3, z0 + bz + 3);
        if (far > 24 || far < 1) continue;
        for (let k = 0; k < 6; k += every)
          for (let i = 0; i < 6; i += every) {
            const [cx, cz] = [Math.round((x0 + bx + i) / every), Math.round((z0 + bz + k) / every)];
            const [x, z] = [x0 + bx + i + chance(cx, cz) * every, z0 + bz + k + chance(cz, cx) * every];
            const here = ground(Math.min(x, x0 + size), Math.min(z, z0 + size));
            const thin = here.far < 6 ? 0.45 : 0.85 - here.far * 0.022;
            if (here.far < HALF + 0.55 || here.steep > 0.9 || here.height < 1.5 || chance(cx + 5, cz) > thin * (here.height > line ? 0.4 : 1)) continue;
            found.push(x, here.height, z, (0.5 + 0.5 * chance(cx, cz + 5)) * (0.45 + noise(x / 9, z / 9)), chance(cx + 9, cz + 9));
          }
      }
    return Float32Array.from(found);
  }
}

if (typeof WorkerGlobalScope !== "undefined" && globalThis instanceof WorkerGlobalScope) {
  let land;
  onmessage = ({ data }) => {
    if (data.road) land = new Land(data.road);
    else {
      const piece = land.piece(...data.want);
      postMessage(piece, [piece.points.buffer, ...(piece.trees ? [piece.trees.data.buffer] : []), ...(piece.grass ? [piece.grass.buffer] : [])]);
    }
  };
}
