// Leads somebody through the steps of a workout, and says which power the trainer has to hold.

const EARLY_S = 1; // a trainer needs a moment, so it hears about the next step a little sooner
const STUCK = 55; // turns per minute. Under this the pedals of a trainer that holds a power get stuck
const FREE = 72;
const SLOW_S = 12; // this long with slow legs, and the target eases by 5%
const BACK_S = 60; // this long turning well again, and it comes back
const EASIEST = 0.75;
const RAMP_PART = 0.75; // of the best minute of a ramp test
const RAMP_LEAST_S = 240; // a shorter ramp says nothing
const TWENTY_PART = 0.95; // of the mean of 20 minutes

export class Workout {
  time = 0;
  round = 1;
  part = 1; // 1 is as planned, 0.95 is 5% easier
  help = 1;
  usual = null; // how fast your legs like to turn, from the warm-up
  grind = 0;
  fine = 0;
  taken = 0; // what the app eased off by itself, and may give back
  eased = -Infinity; // when that happened last
  result = null; // the FTP from a test, in watts

  constructor({ title, steps, test = null, auto = false, most = null, cadence = null, loop = false }) {
    this.title = title;
    this.steps = steps;
    this.test = test;
    this.auto = auto;
    this.loop = loop && !test; // after the last part it starts again. A test is over when it is over
    this.most = most; // your own limit in watts
    this.cadence = cadence; // to aim for in a part that does not say it
    if (test) this.effort = { seconds: 0, work: 0, window: [], best: 0, weak: 0, short: 0 };
    this.seconds = steps.reduce((sum, step) => sum + step.seconds, 0);
  }

  get done() {
    return this.time >= this.seconds;
  }

  at(time) {
    let end = 0;
    for (const [index, step] of this.steps.entries()) if (time < (end += step.seconds)) return { index, step, left: end - time, next: this.steps[index + 1] ?? (this.loop ? this.steps[0] : null) };
    return null;
  }

  /** Back to the first part after the last one. */
  turn() {
    if (!this.loop || !this.seconds) return;
    while (this.time >= this.seconds) {
      this.time -= this.seconds;
      this.eased -= this.seconds;
      this.round++;
    }
  }

  /** The watts of a part, after what was eased and never over your own limit. A test has no limit. */
  watts(step) {
    if (!step.watts) return null;
    return this.test ? step.watts : Math.min(step.watts * this.part, this.most ?? Infinity);
  }

  /** How fast to turn the pedals in a part, or null. In a test you choose. */
  aim(step) {
    return this.test ? null : (step?.cadence ?? this.cadence);
  }

  change(by) {
    this.part = Math.min(1.3, Math.max(0.5, Math.round((this.part + by) * 100) / 100));
    this.grind = this.fine = this.taken = 0; // your own choice counts from here
  }

  /** On to the next part. In the ramp of a test this means: I cannot go on. */
  skip() {
    const now = this.at(this.time);
    if (!now) return;
    if (now.step.name === "ramp") this.stopRamp();
    else this.time += now.left;
    this.turn();
  }

  stopRamp() {
    const { best, seconds } = this.effort;
    this.result = best && seconds >= RAMP_LEAST_S ? Math.round(best * RAMP_PART) : null;
    this.time = this.steps.slice(0, this.steps.findLastIndex((step) => step.name === "ramp") + 1).reduce((sum, step) => sum + step.seconds, 0);
  }

  /** Watch the part of a test that counts. */
  measure(dt, cadence, power) {
    const now = this.at(this.time - dt);
    const { effort } = this;
    if (now?.step.name === "test") {
      effort.seconds += dt;
      effort.work += power * dt;
      if (effort.seconds >= now.step.seconds - 1) this.result = Math.round((effort.work / effort.seconds) * TWENTY_PART);
    }
    if (now?.step.name !== "ramp") return;
    effort.seconds += dt;
    effort.window.push([dt, power]);
    let [long, work] = effort.window.reduce(([t, w], [d, p]) => [t + d, w + d * p], [0, 0]);
    while (long - effort.window[0][0] >= 60) {
      const [d, p] = effort.window.shift();
      [long, work] = [long - d, work - d * p];
    }
    if (long >= 59.5) effort.best = Math.max(effort.best, work / long);
    // The end of a ramp test: the legs stop, or the power stays well under what is asked.
    effort.weak = (cadence !== null && cadence < STUCK) || power < now.step.watts * 0.5 ? effort.weak + dt : 0;
    effort.short = power < now.step.watts * 0.85 ? effort.short + dt : 0;
    const last = now.next?.name !== "ramp" && now.left <= dt;
    if ((effort.seconds > 60 && (effort.weak > 3 || effort.short > 10)) || last) this.stopRamp();
  }

  /** Ease off when the legs slow down under a hard part, and give it back when they recover. */
  adjust(dt, cadence, step) {
    if (cadence === null || cadence < 30) return; // no sensor, or not pedalling
    if (step.name === "warm-up") this.usual = this.usual === null ? cadence : this.usual + (cadence - this.usual) * Math.min(1, dt / 30);
    if (step.level < 0.6 || step.name === "warm-up") return void (this.grind = this.fine = 0);
    const aim = this.aim(step);
    // Somebody who wants to turn slowly is not slow.
    const slow = aim ? Math.min(75, Math.max(57, aim * 0.85)) : this.usual === null ? 70 : Math.min(75, Math.max(60, this.usual * 0.8));
    this.grind = cadence < slow ? this.grind + dt : 0;
    this.fine = cadence >= (aim ? Math.min(slow + 8, aim - 2) : slow + 8) ? this.fine + dt : 0;
    const set = (part) => (this.part = Math.round(part * 1000) / 1000);
    if (this.grind > SLOW_S && this.part > EASIEST) {
      const to = Math.max(EASIEST, this.part - 0.05);
      this.taken += this.part - to;
      set(to);
      this.grind = 0;
      this.eased = this.time;
    } else if (this.fine > BACK_S && this.taken > 0.001) {
      const back = Math.min(0.025, this.taken);
      this.taken -= back;
      set(this.part + back);
      this.fine = 0;
    }
  }

  /** Go on, and give the power to hold now. Null when the workout is over, or has no watts. */
  step(dt, cadence, power = 0) {
    this.time += dt;
    this.turn();
    if (this.test) this.measure(dt, cadence, power);
    const soon = this.time + EARLY_S;
    const now = this.at(this.loop ? soon % this.seconds : Math.min(soon, this.seconds - 0.001));
    if (this.done || !now?.step.watts) return null;
    if (now.step.name === "ramp") return now.step.watts; // no help here: the point is to find the end
    if (this.auto && !this.test) this.adjust(dt, cadence, now.step);
    // Slower legs mean more force for the same power, which makes the legs slower again. Break that circle:
    // let go when somebody gets stuck, and come back in a few seconds once the legs turn again.
    if (cadence !== null && cadence < STUCK) this.slow = (this.slow ?? 0) + dt;
    else this.slow = 0;
    const aim = this.aim(now.step);
    if (this.slow > 2.5) this.help = Math.max(0.4, this.help - dt * 0.4);
    else if (cadence === null || cadence > (aim ? Math.min(FREE, aim - 3) : FREE)) this.help = Math.min(1, this.help + dt * 0.12);
    return this.watts(now.step) * this.help;
  }

  get stuck() {
    return this.help < 0.98;
  }
}
