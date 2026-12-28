// How fast a rider goes. The forces are those of Martin et al. 1998, "Validation of a mathematical model for
// road cycling power" (doi 10.1123/jab.14.3.276): gravity, tyres, air, bearings, chain and the turning wheels.

const G = 9.80665;
const CHAIN = 0.976; // part of the power that reaches the wheel
const WHEELS_KG = 1.2; // turning wheels feel this much heavier when speeding up
const SPOKES = 0.0044; // extra drag area of the wheels, m²
export const WHEEL_M = 2.105; // around a 700 × 25 tyre
export const TYRES = 0.004;

/** Drag area for each way of sitting, m². */
const SEATS = { climbing: 0.36, normal: 0.32, tucked: 0.25 };

export const airAt = (height, celsius) => 1.225 * Math.exp(-height / 8400) * (288.15 / (273.15 + celsius));

/** How much of the air is left behind somebody else. The gap is from wheel to wheel, in metres. */
export function shelter(gap) {
  if (gap < 0 || gap > 15) return 1;
  return 1 - 0.36 * Math.exp(-gap / 4.5);
}

export class Rider {
  speed = 0;
  area = SEATS.normal;
  braking = false;

  constructor({ weight, bike = 8 }) {
    this.mass = weight + bike;
  }

  /** People sit up to climb and get low to descend, without thinking about it. */
  sit(dt, power, grade) {
    const want = grade > 0.04 && this.speed < 6 ? SEATS.climbing : this.speed > 11 && power < 80 && grade < -0.02 ? SEATS.tucked : SEATS.normal;
    this.area += (want - this.area) * Math.min(1, dt / 1.2);
  }

  /** Everything that holds the rider back at this speed, in newton. Downhill it can be below zero. */
  against(speed, { grade, wind = 0, air = 1.2, cover = 1 }) {
    const slope = Math.atan(grade);
    const flow = speed + wind;
    return (
      this.mass * G * (Math.sin(slope) + TYRES * Math.cos(slope)) +
      0.5 * air * (this.area * cover + SPOKES) * flow * Math.abs(flow) +
      (speed > 0.05 ? 0.091 + 0.0087 * speed : 0)
    );
  }

  /** Go on for a moment. Gives the metres. */
  step(dt, power, road, limit = Infinity) {
    this.sit(dt, power, road.grade);
    // Under walking speed the force cannot keep growing: nobody pushes harder than about their own weight.
    const push = Math.min((Math.max(0, power) * CHAIN) / Math.max(this.speed, 0.6), this.mass * G * 0.5);
    let gain = (push - this.against(this.speed, road)) / (this.mass + WHEELS_KG);
    this.braking = this.speed > limit;
    if (this.braking) gain = Math.min(gain, -Math.min(4, (this.speed - limit) * 4));
    const before = this.speed;
    // Without power on a climb a rider stops and puts a foot down, and does not roll back.
    this.speed = Math.max(0, before + gain * dt);
    return ((before + this.speed) / 2) * dt;
  }
}

// --- virtual gears, for a trainer with one sprocket

export const GEARS = Array.from({ length: 24 }, (_, n) => 0.9 * (5 / 0.9) ** (n / 23));
export const FIRST_GEAR = 11;
const STEEPEST = 0.2;

/**
 * The grade that makes one real sprocket feel like another gear.
 * Pushing a gear twice as big asks twice the force on the pedals, so the trainer has to hold twice as hard.
 */
export function gradeForGear({ rider, road, gear, real, cadence, drag }) {
  const wheel = ((cadence || 0) / 60) * real * WHEEL_M; // how fast the trainer itself turns
  const hold = (rider.against(rider.speed, road) * gear) / real;
  const grade = (hold - drag * wheel * wheel) / (rider.mass * G) - TYRES;
  return Math.min(STEEPEST, Math.max(-0.1, grade));
}
