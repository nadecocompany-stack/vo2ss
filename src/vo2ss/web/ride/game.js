// One ride: listens to the trainer, moves the rider, tells the trainer about the road, and shows it all.
// Speed is worked out here from your power, 120 times a second, so the picture never waits for Bluetooth.

import * as keep from "../keep.js";
import { FIRST_GEAR, GEARS, Rider, TYRES, airAt, gradeForGear, shelter } from "./physics.js";
import { KITS } from "./cyclist.js";
import { Hud } from "./hud.js";
import { Record } from "./record.js";
import { Scene } from "./scene.js";
import { Workout } from "./workout.js";
import { spot } from "./route.js";

const TICK = 1 / 120;
const TELL_MS = 250; // how often the trainer can hear something new
const BIKE_M = 1.68; // from the front of one wheel to the back of the other
const COG = 14; // teeth of the one sprocket on a Zwift Cog
const STILL_S = 4; // after this the clock waits for you
const KEEP_EVERY = 10; // seconds. A closed laptop never costs more than this
const FLATTEST = -0.01; // your limit makes a hill this flat at most
const CAMERAS = ["behind", "eyes", "side"];
const toward = (now, want, dt, seconds) => now + (want - now) * (1 - Math.exp(-dt / seconds));

export class Ride {
  distance = 0;
  before = 0;
  clock = 0; // time that you ride
  left = 0;
  still = 0;
  gear = FIRST_GEAR;
  view = 0;
  paused = false;
  going = false;
  power = 0;
  relief = 0; // how much flatter a hill is, to stay under your limit
  body = { crank: 0, wheel: 0, lean: 0, standing: 0, tuck: 0, side: 1.6, cadence: 0 };
  frames = { list: [], ceiling: 1 };

  constructor({ root, trainer, heart, road, workout, setup, done }) {
    Object.assign(this, { root, trainer, heart, road, setup, done });
    this.workout = workout ? new Workout({ ...workout, auto: setup.auto !== "off", most: setup.most, cadence: setup.cadence, loop: true }) : null;
    this.rider = new Rider({ weight: setup.weight, bike: setup.bike });
    if (setup.pace) this.pace = { rider: new Rider({ weight: 72 }), distance: 7, before: 7, crank: 1, wheel: 0, side: 1.6, lean: 0 };
    const wind = (setup.wind ?? 0) / 3.6;
    this.wind = [wind * 0.8, wind * 0.6];
    this.record = new Record({ name: [workout?.title, road.name].filter(Boolean).join(" on ") });
    this.hud = new Hud(this);
  }

  async start() {
    try {
      this.scene = new Scene(this.hud.canvas);
      await this.scene.open(this.road, this.setup.light);
    } catch (problem) {
      // Without a picture the numbers and the trainer still work.
      console.warn("No picture:", problem.message);
      this.scene = null;
      this.hud.flat(problem.message);
    }
    if (this.over) return this.scene?.close();
    this.last = performance.now();
    const turn = (now) => {
      if (this.over) return;
      this.next = requestAnimationFrame(turn);
      this.tick(now, true);
    };
    this.next = requestAnimationFrame(turn);
    // A hidden tab gets no pictures, but the ride goes on.
    this.beat = setInterval(() => performance.now() - this.last > 200 && this.tick(performance.now(), false), 250);
    this.awake();
    this.onVisible = () => document.visibilityState === "visible" && this.awake();
    document.addEventListener("visibilitychange", this.onVisible);
    this.hud.ready();
  }

  async awake() {
    this.lock = await navigator.wakeLock?.request("screen").catch(() => null);
  }

  tick(now, picture) {
    const passed = Math.min(5, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const { trainer, heart } = this;
    this.power = trainer.now("power") ?? 0;
    this.cadence = trainer.now("cadence");
    this.beats = heart?.now("heart") ?? trainer.now("heart");
    this.shown = toward(this.shown ?? 0, this.power, passed, 0.5);

    if (!this.going && this.power > 15) this.going = true;
    const moving = this.going && !this.paused;
    this.still = this.power > 0 || this.rider.speed > 0.4 ? 0 : this.still + passed;
    const counts = moving && this.still < STILL_S;
    if (moving) {
      this.left += passed;
      while (this.left >= TICK) {
        this.move(TICK);
        this.left -= TICK;
      }
    }
    if (counts) {
      this.clock += passed;
      const target = this.workout?.step(passed, this.cadence, this.power) ?? null;
      this.target = target;
      this.work = (this.work ?? 0) + this.power * passed;
      this.worked = (this.worked ?? 0) + passed;
      this.write();
    }
    if (now - (this.told ?? 0) > TELL_MS) {
      this.told = now;
      this.tell(moving);
    }
    if (picture) this.show(now, passed, moving);
    if (now - (this.words ?? 0) > 200) {
      this.words = now;
      this.hud.update();
    }
  }

  /** One small step of the world. */
  move(dt) {
    const { rider, road, pace } = this;
    const here = spot(road, this.distance);
    this.before = this.distance;
    this.air = airAt(here.y, 18);
    const against = -(this.wind[0] * here.fx + this.wind[1] * here.fz);
    let cover = 1;
    if (pace) {
      const gap = pace.distance - this.distance;
      cover = shelter(gap - BIKE_M);
      const there = spot(road, pace.distance);
      // Your partner waits when you fall behind, and comes back when you ride away.
      const watts = this.setup.pace * (gap > 14 ? 0.5 : gap > 8 ? 0.85 : gap < -1 ? 1.3 : 1);
      const blows = -(this.wind[0] * there.fx + this.wind[1] * there.fz);
      pace.before = pace.distance;
      pace.watts = watts;
      pace.distance += pace.rider.step(dt, watts, { grade: there.grade, wind: blows, air: this.air, cover: shelter(-gap - BIKE_M) }, there.most);
      const beside = gap > -2.6 && gap < 2.3;
      pace.side = toward(pace.side, beside ? 2.35 : 1.6, dt, 0.6);
      this.body.side = toward(this.body.side, beside ? 0.75 : 1.6, dt, 0.6);
    }
    this.conditions = { grade: here.grade, wind: against, air: this.air, cover };
    this.distance += rider.step(dt, this.power, this.conditions, here.most);
    this.here = here;
  }

  /** What the trainer has to do now. It hears about a hill a moment early, as it needs time to react. */
  tell(moving) {
    const { trainer, rider, setup } = this;
    if (trainer.state !== "on") return;
    if (this.target && moving && trainer.can.erg) return trainer.hold(this.target);
    if (!trainer.can.hills) return;
    const drag = 0.5 * (this.air ?? 1.2) * rider.area * (this.conditions?.cover ?? 1);
    if (!moving) return trainer.road({ grade: 0, drag, rolling: TYRES });
    const early = 0.4 + Math.min(1, (trainer.delay ?? 100) / 1000);
    const ahead = spot(this.road, this.distance + rider.speed * early);
    let grade = ahead.grade;
    let wind = this.conditions?.wind ?? 0;
    if (setup.gears === "virtual") {
      grade = gradeForGear({ rider, road: { ...this.conditions, grade: grade * setup.feel }, gear: GEARS[this.gear], real: setup.ring / COG, cadence: this.cadence ?? 80, drag });
      wind = 0; // it is in the grade already
    } else grade *= setup.feel;
    this.limit();
    if (grade > FLATTEST) grade = Math.max(FLATTEST, grade - this.relief);
    // Steps of 0.1%: finer than legs can feel, and it saves many messages.
    trainer.road({ grade: Math.round(grade * 1000) / 1000, wind: Math.round(wind * 2) / 2, drag, rolling: TYRES });
  }

  /** On a hill only you decide the power. Over your limit the hill gets flatter, until you are under it. */
  limit() {
    const { most } = this.setup;
    if (!most || this.workout?.test) return;
    const over = (this.shown ?? 0) / most - 1;
    this.relief = Math.min(0.15, Math.max(0, this.relief + (over > 0 ? over * 0.02 : over < -0.1 ? -0.001 : 0)));
  }

  shift(by) {
    if (this.setup.gears !== "virtual") return;
    this.gear = Math.min(GEARS.length - 1, Math.max(0, this.gear + by));
    this.told = 0; // now, not at the next turn
    this.hud.update();
  }

  write() {
    const now = Date.now();
    if (now - (this.noted ?? 0) < 1000) return;
    this.noted = this.noted && now - this.noted < 2000 ? this.noted + 1000 : now;
    const power = this.work / this.worked; // the mean of this second
    this.work = this.worked = 0;
    this.record.add({ time: this.noted, power, cadence: this.cadence, heart: this.beats, speed: this.rider.speed, distance: this.distance, height: (this.here ?? spot(this.road, this.distance)).y });
    if (this.record.points.length % KEEP_EVERY === 0) keep.put("ride", { name: this.record.name, points: this.record.points }).catch((problem) => console.warn(problem));
  }

  show(now, passed, moving) {
    if (!this.scene) return;
    const { body, rider, road, pace } = this;
    const part = this.left / TICK;
    const at = this.before + (this.distance - this.before) * part;
    const you = spot(road, at, body.side);
    // Some trainers send no cadence. Legs that turn are better than legs that stand still.
    const cadence = this.cadence ?? (this.power > 10 ? 84 : 0);
    body.cadence = toward(body.cadence, moving ? cadence : 0, passed, 0.25);
    body.crank += (body.cadence / 60) * Math.PI * 2 * passed;
    body.wheel += (rider.speed / 0.336) * passed;
    body.lean = toward(body.lean, Math.max(-0.55, Math.min(0.55, Math.atan((rider.speed ** 2 * you.turn) / 9.81))), passed, 0.25);
    body.standing = toward(body.standing, you.grade > 0.055 && cadence > 20 && cadence < 66 && this.power > 150 ? 1 : 0, passed, 0.5);
    body.tuck = toward(body.tuck, rider.area < 0.28 ? 1 : 0, passed, 0.6);
    const riders = [{ ...you, ...body, y: you.y + 0.03, pitch: Math.atan(you.grade), speed: rider.speed, kit: KITS.you }];
    if (pace) {
      const s = pace.before + (pace.distance - pace.before) * part;
      const p = spot(road, s, pace.side);
      const v = pace.rider.speed;
      if (moving) pace.crank += (pace.rider.braking || p.grade < -0.04 ? 0 : p.grade > 0.05 ? 78 : 90) * ((Math.PI * 2) / 60) * passed;
      pace.wheel += (moving ? v / 0.336 : 0) * passed;
      pace.lean = toward(pace.lean, Math.max(-0.55, Math.min(0.55, Math.atan((v * v * p.turn) / 9.81))), passed, 0.25);
      riders.push({ ...p, y: p.y + 0.03, pitch: Math.atan(p.grade), crank: pace.crank, wheel: pace.wheel, lean: pace.lean, speed: v, tuck: pace.rider.area < 0.28 ? 1 : 0, kit: KITS.pace });
    }
    this.scene.draw({ riders, camera: this.camera(you, at, passed), time: now / 1000 });
    this.measure(passed);
  }

  camera(you, at, passed) {
    const { fx, fz } = you;
    const c = (this.look ??= { fx, fz, y: you.y });
    const kind = CAMERAS[this.view];
    [c.fx, c.fz] = [toward(c.fx, fx, passed, 0.45), toward(c.fz, fz, passed, 0.45)];
    const long = Math.hypot(c.fx, c.fz) || 1;
    const [lx, lz] = [c.fx / long, c.fz / long];
    const wind = 0.7 + Math.hypot(...this.wind) * 0.25;
    if (kind === "eyes") {
      const eye = [you.x - fx * 0.14, you.y + 1.53, you.z - fz * 0.14];
      const lean = this.body.lean * 0.55;
      return { eye, to: [eye[0] + lx * 10, eye[1] - 2 + you.grade * 10, eye[2] + lz * 10], up: [-fz * Math.sin(lean), Math.cos(lean), fx * Math.sin(lean)], angle: 74, eyes: true, wind };
    }
    if (kind === "side") return { eye: [you.x - lz * 3.7 + lx * 2.1, you.y + 1.25, you.z + lx * 3.7 + lz * 2.1], to: [you.x + lx * 0.25, you.y + 0.88, you.z + lz * 0.25], angle: 45, wind };
    // The camera follows the height of the road behind you, so it does not sink into a steep hill.
    const back = 4.7 + Math.min(1.6, this.rider.speed * 0.07);
    const low = spot(this.road, Math.max(this.road.loop ? -Infinity : 0, at - back)).y;
    c.y = toward(c.y, Math.max(low, you.y - 1.2), passed, 0.12);
    return { eye: [you.x - lx * back, c.y + 2.05, you.z - lz * back], to: [you.x + lx * 5, you.y + 1.05 + you.grade * 4, you.z + lz * 5], angle: 55, wind };
  }

  /** Fewer points when the computer cannot keep up: a smooth picture matters more than a sharp one. */
  measure(passed) {
    const { list } = this.frames;
    list.push(passed * 1000);
    if (list.length < 90) return;
    const mean = list.reduce((a, b) => a + b, 0) / list.length;
    this.frames.list = [];
    this.fps = 1000 / mean;
    const { scene, frames } = this;
    if (mean > 19 && scene.full && scene.scale < 0.8) scene.full = false; // first fewer points, then simpler light
    else if (mean > 19 && scene.scale > 0.4) {
      frames.ceiling = scene.scale * 0.95; // what was too much stays too much
      scene.scale *= 0.85;
    } else if (mean < 17.3 && scene.scale < frames.ceiling * 0.95) scene.scale = Math.min(frames.ceiling, scene.scale * 1.06);
  }

  turnCamera() {
    this.view = (this.view + 1) % CAMERAS.length;
    this.look = null;
  }

  pause(on = !this.paused) {
    this.paused = on;
    this.told = 0;
    this.hud.update();
  }

  stop() {
    if (this.over) return;
    this.over = true;
    cancelAnimationFrame(this.next);
    clearInterval(this.beat);
    document.removeEventListener("visibilitychange", this.onVisible);
    this.lock?.release().catch(() => {});
    this.trainer.road({ grade: 0, rolling: TYRES }); // leave no hill behind on the trainer
    this.scene?.close();
    this.hud.close();
    this.done(this.record, this.workout);
  }
}
