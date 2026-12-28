// The words a smart trainer speaks: Bluetooth Fitness Machine Service 1.0.1, from the official text.
// Only bytes in and numbers out, so every line of this can be tested without a trainer.

export const FITNESS = 0x1826;
export const BIKE_DATA = 0x2ad2;
export const CONTROL = 0x2ad9;
export const STATUS = 0x2ada;
export const FEATURES = 0x2acc;
export const POWER = 0x1818;
export const POWER_DATA = 0x2a63;
export const HEART = 0x180d;
export const HEART_DATA = 0x2a37;

export const RESULTS = { 1: "done", 2: "not supported", 3: "wrong value", 4: "failed", 5: "no control" };
export const NO_CONTROL = 5;
export const CONTROL_LOST = 0xff;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// Every optional part of a message, in the order it is sent: [bit, name, bytes].
const PARTS = [
  [1, "averageSpeed", 2], [2, "cadence", 2], [3, "averageCadence", 2], [4, "distance", 3], [5, "resistance", 2],
  [6, "power", 2], [7, "averagePower", 2], [8, "energy", 5], [9, "heart", 1], [10, "met", 1], [11, "elapsed", 2], [12, "remaining", 2],
];

/** Indoor Bike Data. Only what this message holds is in the answer. */
export function readBike(view) {
  const flags = view.getUint16(0, true);
  const parts = PARTS.filter(([bit]) => flags & (1 << bit));
  const hasSpeed = !(flags & 1); // this bit is the other way around
  const length = 2 + (hasSpeed ? 2 : 0) + parts.reduce((sum, [, , size]) => sum + size, 0);
  // Trainers do not agree on the size of the resistance. The length of the message tells which one it is,
  // and a mistake here would move the power, which comes right after it.
  const short = length - view.byteLength === 1;
  const found = {};
  let at = 2;
  if (hasSpeed) {
    found.speed = view.getUint16(at, true) / 100 / 3.6;
    at += 2;
  }
  for (const [, name, full] of parts) {
    const size = name === "resistance" && short ? 1 : full;
    if (at + size > view.byteLength) break; // a broken message gives less, never nonsense
    if (name === "cadence") found.cadence = view.getUint16(at, true) / 2;
    if (name === "power") found.power = view.getInt16(at, true);
    if (name === "heart") found.heart = view.getUint8(at) || undefined;
    at += size;
  }
  return found;
}

/** Cycling Power Measurement. The cadence has to come from two messages, so this gives the raw turns. */
export function readPower(view) {
  const flags = view.getUint16(0, true);
  const found = { power: view.getInt16(2, true) };
  const at = 4 + (flags & 1 ? 1 : 0) + (flags & 4 ? 2 : 0) + (flags & 16 ? 6 : 0);
  if (flags & 32 && at + 4 <= view.byteLength) found.crank = { turns: view.getUint16(at, true), time: view.getUint16(at + 2, true) };
  return found;
}

/** Turns per minute between two crank readings. Both counters start again at 65536. */
export function cadenceBetween(before, now) {
  const time = (now.time - before.time) & 0xffff;
  const turns = (now.turns - before.turns) & 0xffff;
  return time ? (turns * 1024 * 60) / time : null;
}

export const readHeart = (view) => (view.getUint8(0) & 1 ? view.getUint16(1, true) : view.getUint8(1)) || undefined;

/** What the trainer can do, as far as this app needs it. */
export function readFeatures(view) {
  const targets = view.getUint32(4, true);
  return { erg: Boolean(targets & (1 << 3)), hills: Boolean(targets & (1 << 13)) };
}

/** The answer to a command: which command, and how it went. */
export const readAnswer = (view) => (view.byteLength >= 3 && view.getUint8(0) === 0x80 ? { command: view.getUint8(1), result: view.getUint8(2) } : null);

// --- commands

export const takeControl = () => new Uint8Array([0x00]);
export const start = () => new Uint8Array([0x07]);

/** ERG: the trainer holds this power, whatever the cadence. */
export function setPower(watts) {
  const view = new DataView(new ArrayBuffer(3));
  view.setUint8(0, 0x05);
  view.setInt16(1, Math.round(clamp(watts, 0, 2000)), true);
  return new Uint8Array(view.buffer);
}

/** The road under the wheels. Grade as a part (0.08 is 8%), wind against you in m/s, drag in kg/m. */
export function setRoad({ grade, wind = 0, rolling = 0.004, drag = 0.19 }) {
  const view = new DataView(new ArrayBuffer(7));
  view.setUint8(0, 0x11);
  view.setInt16(1, Math.round(clamp(wind, -30, 30) * 1000), true);
  view.setInt16(3, Math.round(clamp(grade, -0.4, 0.4) * 10000), true);
  view.setUint8(5, Math.round(clamp(rolling, 0, 0.0254) * 10000));
  view.setUint8(6, Math.round(clamp(drag, 0, 2.54) * 100));
  return new Uint8Array(view.buffer);
}
