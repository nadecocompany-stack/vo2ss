// Chance that is the same every time, so a place always looks the same.

const mix = (x, z) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const chance = mix;

/** Smooth hills between 0 and 1. */
export function noise(x, z) {
  const [ix, iz] = [Math.floor(x), Math.floor(z)];
  const [fx, fz] = [x - ix, z - iz];
  const [ux, uz] = [fx * fx * fx * (fx * (fx * 6 - 15) + 10), fz * fz * fz * (fz * (fz * 6 - 15) + 10)];
  const [a, b, c, d] = [mix(ix, iz), mix(ix + 1, iz), mix(ix, iz + 1), mix(ix + 1, iz + 1)];
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function layers(x, z, count) {
  let [sum, size, all] = [0, 0.5, 0];
  for (let i = 0; i < count; i++) {
    sum += size * noise(x, z);
    all += size;
    size *= 0.5;
    [x, z] = [x * 1.6 + z * 1.2 + 17.3, z * 1.6 - x * 1.2 + 9.1]; // turned, so no straight lines show
  }
  return sum / all;
}

/** Hills with how steep they are: [height, slope in x, slope in z]. */
function slopes(x, z) {
  const [ix, iz] = [Math.floor(x), Math.floor(z)];
  const [fx, fz] = [x - ix, z - iz];
  const [ux, uz] = [fx * fx * fx * (fx * (fx * 6 - 15) + 10), fz * fz * fz * (fz * (fz * 6 - 15) + 10)];
  const [dx, dz] = [30 * fx * fx * (fx * (fx - 2) + 1), 30 * fz * fz * (fz * (fz - 2) + 1)];
  const [a, b, c, d] = [mix(ix, iz), mix(ix + 1, iz), mix(ix, iz + 1), mix(ix + 1, iz + 1)];
  const k = a - b - c + d;
  return [a + (b - a) * ux + (c - a) * uz + k * ux * uz, dx * (b - a + k * uz), dz * (c - a + k * ux)];
}

/** Grooves that run down a slope, as water cuts them: a height between -1 and 1, and its own slope. */
function grooves(x, z, sx, sz) {
  const [cx, cz] = [Math.floor(x), Math.floor(z)];
  let [sum, gx, gz, all] = [0, 0, 0, 0.02];
  for (let i = -1; i <= 1; i++)
    for (let k = -1; k <= 1; k++) {
      const [px, pz] = [x - cx - i - mix(cx + i, cz + k) * 0.8 - 0.1, z - cz - k - mix(cz + k + 57, cx + i) * 0.8 - 0.1];
      const near = 1 - (px * px + pz * pz) / 1.21; // nothing from further than 1.1, so no edges show
      if (near <= 0) continue;
      const w = near * near * near;
      const wave = (px * sz - pz * sx) * 6.2832; // across the slope
      const down = -Math.sin(wave) * 6.2832 * w;
      sum += Math.cos(wave) * w;
      gx += down * sz;
      gz -= down * sx;
      all += w;
    }
  return [sum / all, gx / all, gz / all];
}

/**
 * Mountains after a very long time of rain. Steep parts get less detail, as loose stone does not stay there,
 * and then water cuts valleys along the slope, and smaller ones into those. Between 0 and about 1.
 */
export function eroded(x, z) {
  let [height, sx, sz, size] = [0, 0, 0, 0.56];
  let [px, pz, turnA, turnB] = [x, z, 1, 0]; // the noise turns each time, and the slope has to turn back
  for (let i = 0; i < 6; i++) {
    const [v, dx, dz] = slopes(px, pz);
    sx += dx * turnA + dz * turnB;
    sz += -dx * turnB + dz * turnA;
    height += (size * v) / (1 + 0.55 * (sx * sx + sz * sz));
    size *= 0.48;
    [px, pz] = [px * 1.6 + pz * 1.2 + 17.3, pz * 1.6 - px * 1.2 + 9.1];
    [turnA, turnB] = [turnA * 0.8 - turnB * 0.6, turnB * 0.8 + turnA * 0.6];
  }
  height = Math.max(0, height * 1.35 - 0.12);
  // The slope of the large shape shows which way the water goes.
  const step = 0.07;
  const big = (a, b) => noise(a, b) * 0.6 + noise(a * 2.1 + 5.2, b * 2.1 + 1.3) * 0.3;
  const here = big(x, z);
  let [wx, wz] = [(big(x + step, z) - here) / step, (big(x, z + step) - here) / step];
  let [cut, often] = [0.085 * Math.min(1, height * 2.4), 3.4];
  for (let i = 0; i < 4; i++) {
    const long = Math.hypot(wx, wz) + 0.25;
    const [g, gx, gz] = grooves(x * often, z * often, wx / long, wz / long);
    height += g * cut;
    wx += gx * cut * often * 0.5;
    wz += gz * cut * often * 0.5;
    cut *= 0.5;
    often *= 2.03;
  }
  return Math.max(0, height);
}
