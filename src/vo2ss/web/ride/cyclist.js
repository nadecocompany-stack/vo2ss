// A road bike, made of tubes: [from, to, radius, radius, colour, stuff, flat side, how wide]. A width below zero makes a disc.
// First everything in the bike's own space (forward, up, right), then put on the road. Who sits on it is in person.js.

// What a part is made of: before the point cloth (0), lacquer (1), metal (2) or skin (3); after it how rough it is.
const [CLOTH, TAPE, TYRE, LACQUER, SATIN, GLASS, STEEL] = [0.72, 0.85, 0.82, 1.32, 1.5, 1.06, 2.24];

const TAU = Math.PI * 2;
const WHEEL = 0.336;
const CRANK = 0.172;

export const KITS = {
  you: { jersey: [0.5, 0.04, 0.018], band: [0.6, 0.6, 0.57], shorts: [0.012, 0.013, 0.015], helmet: [0.58, 0.59, 0.58], shoes: [0.66, 0.66, 0.64], hair: [0.035, 0.02, 0.011], frame: [0.03, 0.033, 0.036], skin: [0.45, 0.255, 0.17] },
  pace: { jersey: [0.6, 0.61, 0.58], band: [0.03, 0.05, 0.075], shorts: [0.02, 0.024, 0.03], helmet: [0.03, 0.03, 0.035], shoes: [0.03, 0.03, 0.033], hair: [0.012, 0.009, 0.007], frame: [0.4, 0.42, 0.42], skin: [0.26, 0.135, 0.08] },
};
const [RUBBER, CARBON, METAL, WHITE] = [[0.012, 0.012, 0.012], [0.02, 0.021, 0.023], [0.62, 0.62, 0.64], [0.7, 0.7, 0.68]];

const SIDE = [0, 0, 1];
const UP = [0, 1, 0];

/** All tubes of one bike. "crank" and "wheel" are angles. */
export function bike({ crank, wheel, speed, steer = 0, kit }) {
  const parts = [];
  const tube = (a, b, ra, rb, colour, stuff = CLOTH, side = SIDE, wide = 1) => parts.push([a, b, ra, rb, colour, stuff, side, wide]);
  const { jersey, frame } = kit;

  // wheels
  for (const x of [-0.41, 0.58]) {
    const turn = x > 0 ? steer : 0;
    const on = (r, angle, z = 0) => [x + Math.cos(angle) * r * Math.cos(turn) - z * Math.sin(turn), WHEEL + Math.sin(angle) * r, Math.cos(angle) * r * Math.sin(turn) + z * Math.cos(turn)];
    const pieces = 44;
    for (let i = 0; i < pieces; i++) {
      const [a, b] = [(i / pieces) * TAU, ((i + 1) / pieces) * TAU];
      tube(on(0.322, a), on(0.322, b), 0.014, 0.014, RUBBER, TYRE);
      tube(on(0.292, a), on(0.292, b), 0.022, 0.022, CARBON, SATIN, SIDE, 0.42);
    }
    // At speed the eye sees no single spokes, and drawing them would flicker.
    const spokes = speed < 6 ? 20 : 0;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * TAU - wheel;
      tube(on(0.02, a + (i % 2 ? 0.5 : -0.5), i % 4 < 2 ? 0.03 : -0.03), on(0.275, a), 0.0014, 0.0014, METAL, STEEL);
    }
    tube(on(0, 0, -0.045), on(0, 0, 0.045), 0.018, 0.018, CARBON, SATIN);
    tube(on(0, 0, -0.024), on(0, 0, -0.02), 0.07, 0.07, METAL, STEEL, UP, -1);
  }

  // frame
  const [rear, middle, front] = [[-0.41, WHEEL, 0], [0, 0.268, 0], [0.58, WHEEL, 0]];
  const [seat, headTop, headLow] = [[-0.15, 0.79, 0], [0.385, 0.83, 0], [0.425, 0.69, 0]];
  tube(middle, headLow, 0.027, 0.03, frame, LACQUER, SIDE, 0.8);
  tube(seat, headTop, 0.018, 0.021, frame, LACQUER);
  tube(middle, [-0.185, 0.9, 0], 0.021, 0.014, frame, LACQUER, SIDE, 0.7);
  tube(headTop, headLow, 0.024, 0.027, frame, LACQUER);
  for (const z of [-1, 1]) {
    tube([-0.03, 0.27, 0.03 * z], [-0.41, WHEEL, 0.062 * z], 0.014, 0.009, frame, LACQUER);
    tube([-0.135, 0.7, 0.015 * z], [-0.41, WHEEL, 0.062 * z], 0.009, 0.008, frame, LACQUER);
    tube([0.43, 0.68, 0.035 * z], [0.58, WHEEL, 0.05 * z], 0.016, 0.009, frame, LACQUER);
  }
  tube([-0.3, 0.945, 0], [-0.21, 0.94, 0], 0.03, 0.026, CARBON, TAPE, SIDE, 2.2);
  tube([-0.21, 0.94, 0], [-0.03, 0.938, 0], 0.024, 0.014, CARBON, TAPE, SIDE, 1.3);
  tube([0.375, 0.87, 0], [0.47, 0.895, 0], 0.017, 0.016, CARBON, SATIN);
  tube([0.47, 0.895, -0.2], [0.47, 0.895, 0.2], 0.014, 0.014, CARBON, SATIN);
  tube([0.475, 0.925, -0.018], [0.535, 0.935, -0.018], 0.012, 0.012, CARBON, GLASS, SIDE, 2.6); // the computer
  for (const z of [-0.205, 0.205]) {
    const curve = [[0.47, 0.895], [0.535, 0.885], [0.56, 0.84], [0.535, 0.785], [0.46, 0.77]];
    for (let i = 1; i < curve.length; i++) tube([...curve[i - 1], z], [...curve[i], z], 0.015, 0.015, CARBON, TAPE);
    tube([0.53, 0.895, z], [0.6, 0.945, z], 0.018, 0.015, CARBON, TAPE);
  }
  // bottles, chain and rings
  tube([0.07, 0.36, 0], [0.19, 0.49, 0], 0.036, 0.036, WHITE, LACQUER);
  tube([-0.045, 0.42, 0], [-0.075, 0.58, 0], 0.036, 0.036, jersey, SATIN);
  tube([0, 0.268, 0.043], [0, 0.268, 0.047], 0.1, 0.1, CARBON, SATIN, UP, -1);
  tube([0, 0.366, 0.045], [-0.41, 0.385, 0.045], 0.0045, 0.0045, METAL, STEEL);
  tube([0, 0.17, 0.045], [-0.39, 0.2, 0.045], 0.0045, 0.0045, METAL, STEEL);
  tube([-0.41, 0.3, 0.05], [-0.385, 0.2, 0.05], 0.014, 0.012, CARBON, SATIN);

  // cranks and pedals
  for (const z of [-1, 1]) {
    const angle = crank + (z < 0 ? Math.PI : 0);
    const pedal = [Math.sin(angle) * CRANK, 0.268 + Math.cos(angle) * CRANK];
    tube([0, 0.268, 0.065 * z], [...pedal, 0.078 * z], 0.015, 0.012, CARBON, SATIN);
    tube([pedal[0] - 0.02, pedal[1] + 0.004, 0.122 * z], [pedal[0] + 0.03, pedal[1] + 0.004, 0.122 * z], 0.011, 0.009, CARBON, SATIN, SIDE, 2.6);
  }
  return parts;
}

/** Put a rider on the road: 16 numbers for each tube. */
export function put(parts, { x, y, z, fx, fz, pitch = 0, lean = 0 }, to, start) {
  const [cp, sp, cl, sl] = [Math.cos(pitch), Math.sin(pitch), Math.cos(lean), Math.sin(lean)];
  const F = [fx * cp, sp, fz * cp];
  const flat = [-fz, 0, fx];
  const up = [-fx * sp, cp, -fz * sp];
  // Lean to the right: up tips over toward the right side.
  const U = up.map((v, i) => v * cl + flat[i] * sl);
  const R = flat.map((v, i) => v * cl - up[i] * sl);
  let o = start * 16;
  for (const [a, b, ra, rb, colour, stuff, side, wide] of parts) {
    for (let i = 0; i < 3; i++) {
      const base = i === 0 ? x : i === 1 ? y : z;
      to[o + i] = base + a[0] * F[i] + a[1] * U[i] + a[2] * R[i];
      to[o + 4 + i] = base + b[0] * F[i] + b[1] * U[i] + b[2] * R[i];
      to[o + 8 + i] = colour[i];
      to[o + 12 + i] = side[0] * F[i] + side[1] * U[i] + side[2] * R[i];
    }
    to[o + 3] = ra;
    to[o + 7] = rb;
    to[o + 11] = stuff;
    to[o + 15] = wide;
    o += 16;
  }
  return start + parts.length;
}
